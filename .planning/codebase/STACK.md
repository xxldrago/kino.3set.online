# Technology Stack

**Analysis Date:** 2026-09-18

## Languages

**Primary:**
- C# (latest, `net10.0` target) - all server code in `Core/`, `Shared/`, `SISI/`, `Online/`, `Modules/`
- JavaScript (vanilla, browser plugins) - Lampa/SISI client plugins, e.g. `Online/plugin.js`, `SISI/plugins/sisi.js`, `SISI/plugins/startpage.js`, `Modules/Proxy/TmdbProxy/plugin.js`

**Secondary:**
- TypeScript / Astro - docs/dev site only in `site/` (see `site/package.json`, `site/astro.config.*`)
- Bash / Make - build and install automation: `build.sh`, `build-docker.sh`, `install.sh`, `Makefile`
- Helm templating (Go templates + YAML) - K8s chart in `charts/lampac/`
- SQL (SQLite dialect via EF Core migrations/code-first) - `Shared/Models/SQL/PlaywrightContext.cs`, `Modules/Telemetry/` models

## Runtime

**Environment:**
- .NET 10 / ASP.NET Core 10 (`Microsoft.NET.Sdk.Web`), framework-dependent deployment (`--self-contained false` in `Makefile`, `build.sh`)
- CI SDK: `10.0.x` (see `.github/workflows/reusable-build.yml`, `vars.DOTNET_VERSION`)
- Docker pins: `ARG DOTNET_VERSION=10.0.12` runtime, `ARG DOTNET_SDK_VERSION=10.0.401` SDK in `Dockerfile`
- Kestrel standalone (no IIS/Nginx required); optional `listen.sock` unix socket in `Core/Program.cs`

**Package Manager:**
- NuGet for .NET - restore via `dotnet restore NextGen.slnx` (`Makefile: restore` target)
- Lockfile: missing (no `packages.lock.json`; versions pinned per-`.csproj` `PackageReference`)
- npm for docs site only - `site/package.json` + `site/package-lock.json`, engines `node >= 22`

## Frameworks

**Core:**
- ASP.NET Core 10 MVC + ControllersWithViews - wired in `Core/Startup.cs` (`AddControllersWithViews`, `MapControllers`, `MapRchApi`)
- Razor-less JSON API + static files - `Core/Startup.cs` (`UseStaticFiles`, `UseRouting`, `UseEndpoints`)
- Entity Framework Core 10.0.7 - `Shared/Shared.csproj`; SQLite provider `Microsoft.EntityFrameworkCore.Sqlite 10.0.7`
- Roslyn runtime module compiler - `Microsoft.CodeAnalysis.CSharp 5.0.0` + `Microsoft.CodeAnalysis.CSharp.Scripting 5.0.0` in `Shared/Shared.csproj`, used by `Shared/Services/CSharpEval.cs` to compile `Modules/*/`, `Online/`, `SISI/` at startup

**Testing:**
- No test runner detected (no `*.Tests.csproj`, no `jest/vitest/xunit/nunit` configs, no `*.test.*` files). Use `make check` (`format-check` + `build`) as the quality gate.

**Build/Dev:**
- .NET SDK CLI - `dotnet build/publish/format/restore` (see `Makefile`, `build.sh`)
- `dotnet format NextGen.slnx` - enforced in CI (`Makefile: format-check`, `.github/workflows/reusable-build.yml: verify_format`)
- Docker Buildx multi-arch - `Dockerfile`, `Makefile: docker-build*`, `.github/workflows/reusable-docker-build.yml`
- Helm 3 - `charts/lampac/` (`helm lint/template/dry-run` targets in `Makefile`)
- Astro 7 + `@astrojs/check` + TypeScript 6 - docs site only (`site/package.json`)

## Key Dependencies

**Critical:**
- `Newtonsoft.Json 13.0.4` - primary JSON serialization everywhere (`Shared/Shared.csproj`, `Core/Startup.cs`, all modules). Use `JsonConvertPool` / `Shared/Services/Pools/Json/` helpers for hot paths, not raw `JsonConvert`.
- `Microsoft.Playwright 1.61.0` - headless Chromium + Firefox scraping (`Shared/PlaywrightCore/`). Use `Shared.PlaywrightCore.Chromium` / `Firefox` / `PlaywrightBrowser` wrappers; never instantiate `Playwright.CreateAsync()` directly.
- `Serilog.AspNetCore 10.0.0` + `Serilog.Sinks.File 7.0.0` - logging. Configure via `CoreInit.serilog` flag and `Core/Program.cs` `LoggerConfiguration`; obtain loggers via `Serilog.Log.ForContext<T>()`.
- `Microsoft.IO.RecyclableMemoryStream 3.0.1` - pooled buffers for proxy paths. Use `Shared/Services/Pools/PoolInvk.msm` and `OwnerTo` helpers, not `new MemoryStream()` in proxy code.
- `YamlDotNet 18.1.0` - `init.yaml` config parsing (`Shared/CoreInit.cs: updateYamlConf`, `Shared/Services/Module/ModuleRepository.cs`).

**Infrastructure:**
- `Microsoft.EntityFrameworkCore.Sqlite 10.0.7` + `SQLitePCLRaw.bundle_e_sqlite3 2.1.12` + `Microsoft.EntityFrameworkCore.Design 10.0.7` - local SQLite persistence. See `Shared/Models/SQL/PlaywrightContext.cs`.
- `MaxMind.GeoIP2 6.0.0` - IP geolocation for WAF/country rules. Use `Shared/Services/Utilities/GeoIP2.cs`.
- `HtmlAgilityPack 1.12.4` + `HtmlKit 1.2.0` - torrent-tracker HTML scraping. Use `Shared/Services/HTML/HtmlCommon.cs`, `Shared/Services/HTML/HtmlParse.cs`.
- `Jint 4.10.0` - server-side JS evaluation for online sources. Use existing JS-engine helpers; do not add new JS runtimes.
- `NetVips 3.2.0` + `NetVips.Native 8.18.4` - image resize/proxy (default `CoreInit.imagelibrary = "NetVips"` in `Shared/CoreInit.cs`). Fallback is ImageMagick binary in `Dockerfile` runner.
- `YoutubeExplode 6.6.2` - YouTube extraction. Reuse existing invocation patterns; do not add alternate YouTube libs.
- `System.Management 10.0.7`, `Microsoft.Extensions.DependencyModel 10.0.7` - runtime assembly resolution for plugin model (`Core/Program.cs`, `Core/Startup.cs`).
- `Telegram.Bot 22.4.4` - only in `Modules/Community/TelegramAuthBot/TelegramAuthBot.csproj` and `Modules/Tg-notify.bot/Tg-notify.bot.csproj`. Do not add Telegram deps to `Shared/`.
- `MonoTorrent 3.0.2` + `BencodeNET 5.0.0` - only in `Modules/DLNA/DLNA.csproj` and `Modules/JacRed/JacRed.csproj` for torrent parsing. Keep torrent logic inside those modules.
- `GirCore.GLib-2.0 / GObject-2.0 / Gst-1.0 / GstApp-1.0 / GstBase-1.0 0.8.0-preview.1` - only in `Modules/GStreamer/GStreamer.csproj` for native transcoding bindings.

## Configuration

**Environment:**
- File-based JSON/YAML config, hot-reloaded every second by watcher in `Shared/CoreInit.cs` (`updateConf` + `updateYamlConf`, `EventListener.UpdateInitFile`):
  - `init.conf` (runtime, gitignored) ← copy from `config/example.init.conf`
  - `init.yaml` (runtime, gitignored) ← copy from `config/example.init.yaml`
  - Defaults merged from `config/base.conf` + `Shared/CoreInit.cs` field initializers
- `Core/appsettings.Production.json` - only ASP.NET `Logging`/`DetailedErrors`; do not put secrets or module settings here
- `passwd` file at publish root (`/lampac/passwd` in container) - root password for `WebLog` etc.; created via `printf '%s' 'pw' > .../passwd` per `docker-compose.yaml` header and `Makefile: dev-setup`
- No `.env` usage detected. Do not introduce dotenv; follow `init.conf` pattern and document new keys in `config/example.init.conf`.

**Build:**
- `NextGen.slnx` - solution (Core + Shared + SISI + Online + ~100 `Modules/*` projects)
- `Core/Core.csproj` - publish root; embeds `Modules/**`, `Online/**`, `SISI/**`, `config/**` as publish content and relocates dependency DLLs to `runtimes/references/` (`LayoutManagedReferencesInRuntimeFolder` target)
- `Shared/Shared.csproj` - shared library + all core NuGet deps listed above
- `Dockerfile` (multi-stage, `linux/amd64` + `linux/arm64`), `docker-compose.yaml`, `docker-compose.dev.yaml`, `charts/lampac/values.yaml`
- `Makefile` / `build.sh` / `build-docker.sh` / `install.sh` - canonical build/publish/install entry points. Prefer `make build`, `make publish OUTPUT=publish`, `make check` over raw `dotnet` invocations.

## Platform Requirements

**Development:**
- .NET SDK 10.0.x, `make restore && make build` (or `dotnet restore NextGen.slnx` + `dotnet build Core/Core.csproj -c Release`)
- Node >= 22 only if working on `site/` (`npm --prefix site install`, `npm --prefix site run dev`)
- Optional: Docker + Buildx for image builds; Helm for chart work (`make helm-lint`, `make helm-template`)
- Default dev port `9118` (`Shared/CoreInit.cs: listen.port`, `config/example.init.conf`); dev compose overrides to `29118` per `Makefile: _dev-setup-config`

**Production:**
- Deployment targets (all equivalent, pick one):
  - Docker image `ghcr.io/lampac-nextgen/lampac` via `docker-compose.yaml` (port `9118:9118`, `HEALTHCHECK pgrep -x dotnet` in `Dockerfile`)
  - systemd native install via `install.sh` (installs ASP.NET Core 10 runtime channel `10.0` to `/usr/share/dotnet`, app to `/opt/lampac`)
  - Helm chart `charts/lampac` (appVersion pinned in `charts/lampac/Chart.yaml`)
- Native OS deps (already in `Dockerfile` runner and `install.sh`): `libicu76`, GStreamer plugins (`gstreamer1.0-*`), `imagemagick`, `libjpeg/png/webp`, Google Chrome (+ `xvfb`), FFmpeg/FFprobe binaries downloaded at build time into `data/`
- No external database/cache server required; SQLite + filesystem cache ship with the app

---
*Stack analysis: 2026-09-18*
