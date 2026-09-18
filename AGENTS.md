<!-- GSD:project-start source:PROJECT.md -->

## Project

**Lampac Full-Stack Config: 14 модулей + dual-auth + Tg-notify**

Рабочий Lampac NextGen backend в Docker Compose (порт 9118) с включёнными 14 модулями, двойным входом (accsdb логин/пароль + Telegram через TelegramAuth/TelegramAuthBot с Auth Gate на боте kino3set_bot) и Tg-notify.bot для уведомлений о новых сериях. Для личного использования с публичным доступом (VPS), поэтому WAF и защита админок обязательны.

**Core Value:** Сервер поднимается по `docker compose up` с нужными модулями, оба способа входа работают, подписки Tg-notify присылают уведомления — без ручной доводки конфига напильником.

### Constraints

- **Tech stack**: Конфигурация только через `init.conf` (+ копии модулей в `mods/`), без правок встроенных манифестов в образе — так требуют docs
- **Security**: AdminPanel/DatabaseEditor не публиковать без auth — предупреждение docs; `bot_token` и `mutations_api_secret` не коммитить
- **Compatibility**: Telegram Auth Gate активируется только при `accsdb.enable: true` + `telegramAuthGate.enabled: true` + непустой `botUsername`, иначе тихий откат на `deny.js`
- **Compatibility**: `mutations_api_secret` обязан совпадать в TelegramAuth и TelegramAuthBot и быть ненулевым в проде
- **Dependencies**: Tg-notify без `bot_token` не стартует (long polling молча не поднимается); без `tmdb_api_key` нет обложек/описаний

<!-- GSD:project-end -->

<!-- GSD:stack-start source:codebase/STACK.md -->

## Technology Stack

## Languages

- C# (latest, `net10.0` target) - all server code in `Core/`, `Shared/`, `SISI/`, `Online/`, `Modules/`
- JavaScript (vanilla, browser plugins) - Lampa/SISI client plugins, e.g. `Online/plugin.js`, `SISI/plugins/sisi.js`, `SISI/plugins/startpage.js`, `Modules/Proxy/TmdbProxy/plugin.js`
- TypeScript / Astro - docs/dev site only in `site/` (see `site/package.json`, `site/astro.config.*`)
- Bash / Make - build and install automation: `build.sh`, `build-docker.sh`, `install.sh`, `Makefile`
- Helm templating (Go templates + YAML) - K8s chart in `charts/lampac/`
- SQL (SQLite dialect via EF Core migrations/code-first) - `Shared/Models/SQL/PlaywrightContext.cs`, `Modules/Telemetry/` models

## Runtime

- .NET 10 / ASP.NET Core 10 (`Microsoft.NET.Sdk.Web`), framework-dependent deployment (`--self-contained false` in `Makefile`, `build.sh`)
- CI SDK: `10.0.x` (see `.github/workflows/reusable-build.yml`, `vars.DOTNET_VERSION`)
- Docker pins: `ARG DOTNET_VERSION=10.0.12` runtime, `ARG DOTNET_SDK_VERSION=10.0.401` SDK in `Dockerfile`
- Kestrel standalone (no IIS/Nginx required); optional `listen.sock` unix socket in `Core/Program.cs`
- NuGet for .NET - restore via `dotnet restore NextGen.slnx` (`Makefile: restore` target)
- Lockfile: missing (no `packages.lock.json`; versions pinned per-`.csproj` `PackageReference`)
- npm for docs site only - `site/package.json` + `site/package-lock.json`, engines `node >= 22`

## Frameworks

- ASP.NET Core 10 MVC + ControllersWithViews - wired in `Core/Startup.cs` (`AddControllersWithViews`, `MapControllers`, `MapRchApi`)
- Razor-less JSON API + static files - `Core/Startup.cs` (`UseStaticFiles`, `UseRouting`, `UseEndpoints`)
- Entity Framework Core 10.0.7 - `Shared/Shared.csproj`; SQLite provider `Microsoft.EntityFrameworkCore.Sqlite 10.0.7`
- Roslyn runtime module compiler - `Microsoft.CodeAnalysis.CSharp 5.0.0` + `Microsoft.CodeAnalysis.CSharp.Scripting 5.0.0` in `Shared/Shared.csproj`, used by `Shared/Services/CSharpEval.cs` to compile `Modules/*/`, `Online/`, `SISI/` at startup
- No test runner detected (no `*.Tests.csproj`, no `jest/vitest/xunit/nunit` configs, no `*.test.*` files). Use `make check` (`format-check` + `build`) as the quality gate.
- .NET SDK CLI - `dotnet build/publish/format/restore` (see `Makefile`, `build.sh`)
- `dotnet format NextGen.slnx` - enforced in CI (`Makefile: format-check`, `.github/workflows/reusable-build.yml: verify_format`)
- Docker Buildx multi-arch - `Dockerfile`, `Makefile: docker-build*`, `.github/workflows/reusable-docker-build.yml`
- Helm 3 - `charts/lampac/` (`helm lint/template/dry-run` targets in `Makefile`)
- Astro 7 + `@astrojs/check` + TypeScript 6 - docs site only (`site/package.json`)

## Key Dependencies

- `Newtonsoft.Json 13.0.4` - primary JSON serialization everywhere (`Shared/Shared.csproj`, `Core/Startup.cs`, all modules). Use `JsonConvertPool` / `Shared/Services/Pools/Json/` helpers for hot paths, not raw `JsonConvert`.
- `Microsoft.Playwright 1.61.0` - headless Chromium + Firefox scraping (`Shared/PlaywrightCore/`). Use `Shared.PlaywrightCore.Chromium` / `Firefox` / `PlaywrightBrowser` wrappers; never instantiate `Playwright.CreateAsync()` directly.
- `Serilog.AspNetCore 10.0.0` + `Serilog.Sinks.File 7.0.0` - logging. Configure via `CoreInit.serilog` flag and `Core/Program.cs` `LoggerConfiguration`; obtain loggers via `Serilog.Log.ForContext<T>()`.
- `Microsoft.IO.RecyclableMemoryStream 3.0.1` - pooled buffers for proxy paths. Use `Shared/Services/Pools/PoolInvk.msm` and `OwnerTo` helpers, not `new MemoryStream()` in proxy code.
- `YamlDotNet 18.1.0` - `init.yaml` config parsing (`Shared/CoreInit.cs: updateYamlConf`, `Shared/Services/Module/ModuleRepository.cs`).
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

- File-based JSON/YAML config, hot-reloaded every second by watcher in `Shared/CoreInit.cs` (`updateConf` + `updateYamlConf`, `EventListener.UpdateInitFile`):
- `Core/appsettings.Production.json` - only ASP.NET `Logging`/`DetailedErrors`; do not put secrets or module settings here
- `passwd` file at publish root (`/lampac/passwd` in container) - root password for `WebLog` etc.; created via `printf '%s' 'pw' > .../passwd` per `docker-compose.yaml` header and `Makefile: dev-setup`
- No `.env` usage detected. Do not introduce dotenv; follow `init.conf` pattern and document new keys in `config/example.init.conf`.
- `NextGen.slnx` - solution (Core + Shared + SISI + Online + ~100 `Modules/*` projects)
- `Core/Core.csproj` - publish root; embeds `Modules/**`, `Online/**`, `SISI/**`, `config/**` as publish content and relocates dependency DLLs to `runtimes/references/` (`LayoutManagedReferencesInRuntimeFolder` target)
- `Shared/Shared.csproj` - shared library + all core NuGet deps listed above
- `Dockerfile` (multi-stage, `linux/amd64` + `linux/arm64`), `docker-compose.yaml`, `docker-compose.dev.yaml`, `charts/lampac/values.yaml`
- `Makefile` / `build.sh` / `build-docker.sh` / `install.sh` - canonical build/publish/install entry points. Prefer `make build`, `make publish OUTPUT=publish`, `make check` over raw `dotnet` invocations.

## Platform Requirements

- .NET SDK 10.0.x, `make restore && make build` (or `dotnet restore NextGen.slnx` + `dotnet build Core/Core.csproj -c Release`)
- Node >= 22 only if working on `site/` (`npm --prefix site install`, `npm --prefix site run dev`)
- Optional: Docker + Buildx for image builds; Helm for chart work (`make helm-lint`, `make helm-template`)
- Default dev port `9118` (`Shared/CoreInit.cs: listen.port`, `config/example.init.conf`); dev compose overrides to `29118` per `Makefile: _dev-setup-config`
- Deployment targets (all equivalent, pick one):
- Native OS deps (already in `Dockerfile` runner and `install.sh`): `libicu76`, GStreamer plugins (`gstreamer1.0-*`), `imagemagick`, `libjpeg/png/webp`, Google Chrome (+ `xvfb`), FFmpeg/FFprobe binaries downloaded at build time into `data/`
- No external database/cache server required; SQLite + filesystem cache ship with the app

<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

## Naming Patterns

- Use PascalCase for C# files: `Controller.cs`, `ModInit.cs`, `ModuleConf.cs`, `Model.cs` (see `Modules/OnlineRUS/HDVB/`, `Modules/OnlineRUS/Collaps/`)
- Utility/service files use PascalCase matching the class: `Shared/Services/Utilities/CrypTo.cs` → `class CrypTo`, `Shared/Services/Utilities/AesTo.cs` → `static class AesTo`
- Template types use `*Tpl` suffix: `Shared/Models/Templates/MovieTpl.cs`, `SeasonTpl.cs`, `SimilarTpl.cs`, `VideoTpl.cs`, `VoiceTpl.cs`, `EpisodeTpl.cs`, `SegmentTpl.cs`, `SubtitleTpl.cs`, `StreamQualityTpl.cs`, `UtilsTpl.cs`
- Cache/result wrappers use descriptive names: `Shared/Models/CacheResult.cs`, `Shared/Services/Hybrid/HybridCache.cs`, `Shared/Services/ProxyManager.cs`, `Shared/Services/SemaphorManager.cs`
- Use file-scoped namespaces matching the folder or plugin name, not the folder path. Shared code lives in `namespace Shared;` or `namespace Shared.Services;` / `namespace Shared.Services.Utilities;` (see `Shared/Services/Utilities/CrypTo.cs`, `Shared/Extensions.cs`)
- Module plugins use a flat namespace matching the plugin directory: `namespace PizdatoeHD;` in `Modules/OnlineRUS/PizdatoeHD/Controller.cs`, `namespace HDVB;` in `Modules/OnlineRUS/HDVB/Controller.cs`, `namespace SISI;` in `SISI/Controllers/`
- Always use the file-scoped form (`namespace X;`), never block-scoped `namespace X { ... }`
- Use PascalCase for types and public members: `PizdatoeHDController`, `BaseOnlineController<T>`, `InvokeCacheResult<Tresut>`, `HostStreamProxy`, `IsRequestBlocked`
- Exception: `BaseController`/`BaseOnlineController` expose camelCase helper properties and methods that read like request-scoped keywords. Reuse them as-is, do not rename: `requestInfo`, `memoryCache`, `hybridCache`, `host`, `httpHeaders(...)`, `loadKit(...)`, `accsArgs(...)`, `ipkey(...)`, `headerKeys(...)`, `cacheTime(...)` (see `Shared/Controllers/BaseController.cs`, `Shared/Controllers/BaseOnlineController.cs`)
- Private backing fields use `_camelCase` with a same-name-different-case lazy property: `_rch` / `rch`, `_httpHydra` / `httpHydra`, `_proxyManager` / `proxyManager`, `_memoryCache` / `memoryCache` (see `Shared/Controllers/BaseOnlineController.cs:31-75`)
- Async helpers that are truly async end in `Async`: `CreatePageAsync`, `CheckAnubisAsync`, `WaitForAnubisAsync`, `ApplyAnubisCookiesAsync` (see `Modules/OnlineRUS/PizdatoeHD/Controller.cs:364-519`)
- Controller actions use PascalCase domain names: `Index`, `Movie`, `GotoLinkAsync`, `AdsBlockRouteAsync`
- Use camelCase locals; short names (`sb`, `em`, `rch`, `tpl`, `stpl`) are normal in this codebase
- Cache keys are colon-delimited lowercase strings: `$"pizdatoehd:search:{title}:{original_title}:{clarification}:{year}"`, `$"pizdatoehd:movie:{voice}:{href}:{t}:{s}:{e}"`, `$"ipkey:{key}:{proxy?.CurrentProxyIp}"` (see `Modules/OnlineRUS/PizdatoeHD/Controller.cs`, `Shared/Controllers/BaseController.cs:1390-1426`)
- `Serilog` catch-correlation ids use the form `id_<8 alnum chars>`: `"id_gfjonbxq"`, `"id_b0raq9ux"` (see `Shared/Controllers/BaseController.cs:66`, `Shared/CoreInit.cs:144`)
- Use lowercase `lite/<plugin>` route prefixes with one action per suffix: `[Route("lite/hdvb")]`, `[Route("lite/hdvb/video")]`, `[Route("lite/hdvb/video.m3u8")]`, `[Route("lite/collaps-search")]` (see `Modules/OnlineRUS/HDVB/Controller.cs`, `Modules/OnlineRUS/Collaps/Controller.cs`)

## Code Style

- Formatter is `dotnet format` on `NextGen.slnx` — enforced by CI (`.github/workflows/format-code.yml` auto-commits `style: format code`; `Makefile` target `format-check` runs `dotnet format NextGen.slnx --verify-no-changes`)
- Indent with 4 spaces, final newline, trim trailing whitespace (`.editorconfig` — the only style config; applies to `*.cs`)
- Run `dotnet format NextGen.slnx` before pushing; never hand-format around it
- Organize large classes with `#region <Name>` blocks, one per concern, `#endregion`-closed. A controller has 15–30 regions: `#region static`, `#region hybridCache`, `#region HostStreamProxy`, `#region InvokeBaseCache` (see `Shared/Controllers/BaseController.cs`). New code in an existing class goes inside the matching region or a new region — never as loose members between regions
- Keep `using` directives explicit per file; `Shared/GlobalUsings.cs` already provides `System`, `System.Threading.Tasks`, `System.Collections.Generic`, `System.IO`, `System.Linq`, plus `Shared.Services.Hybrid`, `Shared.Services.Utilities`, `Shared.Services.Pools`, `Shared.Models.Base` — do not re-add those
- This codebase writes `async public Task<...>` (modifier before visibility), e.g. `async public Task<ActionResult> Index(...)` in `Modules/OnlineRUS/PizdatoeHD/Controller.cs:53`. `dotnet format` tolerates it. Match the surrounding file: use `async public` in controllers, standard `public async` is also present in services — be consistent within the file you edit

## Import Organization

- No C# using-aliases except `using IO = System.IO;` in `Shared/Controllers/BaseController.cs:28` and `using BrowserCookie = Microsoft.Playwright.Cookie;` in `Modules/OnlineRUS/PizdatoeHD/Controller.cs:18`. Use these only to disambiguate a real collision; otherwise use the full type name

## Error Handling

- Every remote fetch inside a controller action goes through `InvokeCacheResult<T>` / `InvokeCache<T>` with an `e.Success(...)` / `e.Fail(msg, refresh_proxy: ...)` callback. Never call `Http.Get` and return raw data directly from an action
- Check the result with `cache.IsSuccess` / `cache.ErrorMsg` / `cache.Value`, then return `OnError(cache.ErrorMsg)` or `ShowError(...)` on failure (see `Modules/OnlineRUS/HDVB/Controller.cs:57-68`)
- `OnError(msg, statusCode, refresh_proxy)` — sets `HttpContext.Response.StatusCode` (default 503), writes an error-cache entry for 15s via `ResponseCache.ErrorKey`, optionally refreshes the proxy. Defined in `Shared/Controllers/BaseOnlineController.cs` (`OnError` region) and `Shared/Controllers/BaseSisiController.cs:266-288`
- `ShowError(msg)` — returns `Json(new OnlineErrorPayload(msg))` without touching status code or proxy state (`Shared/Controllers/BaseOnlineController.cs:408-415`). Use for "no results" / user-facing messages; use `OnError` for upstream failures
- `ContentTo(htmlOrSb)` — writes through the staticache `BodyWriter` when enabled, returns 503 on empty input (`Shared/Controllers/BaseController.cs:1268-1388`)
- `ContentTpl(cache, () => ...)` — renders `*Tpl` template objects to JSON (`Modules/OnlineRUS/HDVB/Controller.cs:68`)
- Always call `IsRequestBlocked` first and return `badInitMsg`. Pass `rch: true` when the source requires RCH connectivity, `rch: false` otherwise. This single call covers disable flags, group access (`NoAccessGroup`), working hours, RCH state, and cached error responses (see `Shared/Controllers/BaseOnlineController.cs:150-260`)
- Swallow-and-convert at integration boundaries: `catch { return e.Fail("catch"); }` for page fetches, `catch { return false; }` for Playwright navigation helpers like `GotoLinkAsync` (`Modules/OnlineRUS/PizdatoeHD/Controller.cs:524-556`), bare `catch { }` inside Playwright route handlers (`Modules/OnlineRUS/PizdatoeHD/Controller.cs:558-575`)
- Do NOT swallow in low-level pool/buffer code — throw `ArgumentNullException` / `InvalidOperationException` there (see `Shared/Services/Pools/Json/JsonStreamReaderPool.cs:39-42`, `Shared/Services/Pools/Buffer/BufferWriterPool.cs:88`)
- `ConfigureAwait(false)` is required in library/service code (`Shared/Services/HTTP/Http.cs`, `Shared/Controllers/BaseController.cs`) but NOT used in controllers — match the layer you are in

## Logging

- One-off errors: `Serilog.Log.Error(ex, "CatchId={CatchId}", "id_<8chars>")` — every catch that logs must include a unique `CatchId` literal so log lines are greppable (see `Shared/CoreInit.cs:144`, `Shared/Controllers/BaseController.cs:66`)
- Hot-path classes: create a per-class logger once — `static readonly Serilog.ILogger Log = Serilog.Log.ForContext<Firefox>();` (see `Shared/PlaywrightCore/Firefox.cs:12`, `Shared/PlaywrightCore/PlaywrightBrowser.cs:7`, `Shared/PlaywrightCore/Chromium.cs:13`, `Shared/Services/HTTP/Http.cs:22-23`) — then `Log.Error(ex, "CatchId={CatchId}", "id_...")`
- Log only failures and infrastructure events (browser launch, cache errors). Never log per-request success, user IPs, or response bodies
- When generating a new `CatchId`, use 8 lowercase alphanumeric chars prefixed with `id_` and keep it unique per call site

## Comments

- Almost never with prose — `#region` names and descriptive identifiers carry the structure. New regions get a one-word or short-phrase name (`#region Anubis`, `#region Movie`), not a sentence
- `/// <summary>` XML docs are rare (a handful in `Shared/Models/Base/BaseSettings.cs`, `Shared/Models/Base/VastConf.cs`, `Shared/Models/Base/PosterApiConf.cs`, `Shared/Extensions.cs:18-21`). Add XML docs only on public utility methods with non-obvious contracts (encoding rules, header constraints)
- Russian-language inline comments are normal in this repo (e.g. `// ← заменить, а не дополнять` in `Shared/Models/Base/BaseSettings.cs`, `// ВАЖНО: iv вторым параметром` in `Shared/Services/Utilities/AesTo.cs`). Match the surrounding file's language; do not translate existing comments
- No TODO/FIXME convention is enforced; `//CronParse.PizdaBobra();`-style commented-out calls exist (see `Modules/OnlineRUS/PizdatoeHD/ModInit.cs:66`) — do not leave commented-out code in new work

## Function Design

- Controllers are large by design (`Shared/Controllers/BaseController.cs` — 1516 lines, `Shared/Services/HTTP/Http.cs` — 1584 lines). Keep actions focused but do not split a controller across files — split by module (new directory under `Modules/`) instead
- Extract private helpers per sub-task once an action exceeds ~100 lines: `CreatePageAsync`, `CheckAnubisAsync`, `WaitForAnubisAsync`, `SaveAnubisCookiesAsync` in `Modules/OnlineRUS/PizdatoeHD/Controller.cs:363-522` is the model
- Hot paths must avoid allocations: use `ReadOnlySpan<char>`/`Span<byte>`, `stackalloc` for small buffers, and the pooled builders (`BufferWriterPool`, `BufferCharPool`, `BufferBytePool`, `StringBuilderPool`) — see `Shared/Controllers/BaseController.cs:336-416`, `Shared/Services/Utilities/CrypTo.cs:9-60`, `Shared/Services/Utilities/AesTo.cs`
- Actions bind query params directly with defaults: `Index(string imdb_id, long kinopoisk_id, ..., short s = -1, bool rjson = false, bool similar = false, ...)` (`Modules/OnlineRUS/PizdatoeHD/Controller.cs:53`). Use `short s = -1` (-1 = "not specified") for season/episode selectors, `bool rjson = false` for JSON-vs-HTML output
- Pass `init` (the module's `ModuleConf`) plus `requestInfo`/`rch`/`proxy` explicitly into service constructors: `new HttpHydra(init, httpHeaders(init), requestInfo, rch, proxy)` (`Shared/Controllers/BaseOnlineController.cs:56`)
- Prefer `IReadOnlyList<HeadersModel>` / `IReadOnlyDictionary<string,string>` over `Dictionary` in signatures (see `Shared/Controllers/BaseController.cs:196-320`)
- Actions always return `Task<ActionResult>` and end in exactly one of: `ContentTo(...)`, `ContentTpl(...)`, `OnError(...)`, `ShowError(...)`, `RedirectToPlay(...)`, `Content(...)`, `Json(...)`, or `badInitMsg`
- Fetch helpers return `CacheResult<T>` (with `IsSuccess`, `Value`, `ErrorMsg`, `ISingleCache`) or `ValueTask<T>` for cache wrappers (`Shared/Models/CacheResult.cs`, `Shared/Controllers/BaseController.cs:753-946`)
- Null means "not available, caller decides" (e.g. `CreatePageAsync` returns null page; `AnubisCookieKey` helpers). Callers must null-check before use — see the `if (page == null) return e.Fail("page")` guard repeated in `Modules/OnlineRUS/PizdatoeHD/Controller.cs`

## Module Design

- Create `Modules/<Group>/<Name>/` with exactly: `<Name>.csproj`, `Controller.cs`, `ModInit.cs`, `ModuleConf.cs`, (`Model.cs` if JSON models are needed), `manifest.json`, optional `Services/` — copy `Modules/OnlineRUS/HDVB/` as the template
- `.csproj` is minimal — SDK `Microsoft.NET.Sdk.Web`, `TargetFramework net10.0`, `OutputType library`, single `ProjectReference` to `Shared/Shared.csproj` (see `Modules/OnlineRUS/HDVB/HDVB.csproj`). Never add package references to a module; all packages live in `Shared/Shared.csproj`
- `manifest.json` declares dynamic loading: `{ "enable": true, "dynamic": true, "tree": ["Controller.cs", "Model.cs", "ModInit.cs"] }` (see `Modules/OnlineRUS/HDVB/manifest.json`). List every compilable `.cs` file in `tree` or it will not load at runtime
- Register the project in `NextGen.slnx` under the matching `<Folder>` or the build will skip it
- `ModuleConf : BaseSettings` holds only the plugin's own knobs with a `(string plugin, string host)` constructor (see `Modules/OnlineRUS/PizdatoeHD/Models/ModuleConf.cs`). Shared knobs (proxy, cache_time, headers, rhub) come from `BaseSettings` — do not redeclare them
- `ModInit` implements `IModuleLoaded` (+ `IModuleOnline` / `IModuleOnlineSpider` as needed), holds `public static ModuleConf conf`, builds it in `updateConf()` via `ModuleInvoke.Init("Name", new ModuleConf(...){...})`, and subscribes/unsubscribes `EventListener.UpdateInitFile` in `Loaded`/`Dispose` (see `Modules/OnlineRUS/PizdatoeHD/ModInit.cs:52-110`)
- `Controller : BaseOnlineController<ModuleConf>` (or `BaseOnlineController` for default settings) with a constructor calling `base(ModInit.conf)` (see `Modules/OnlineRUS/HDVB/Controller.cs:18-21`)
- `namespace` equals the plugin short name (`namespace HDVB;`), independent of folder depth
- No barrel files, no re-export pattern. Shared code is consumed via `ProjectReference` + `using Shared...` directly. `public` surface per class is the contract — keep helpers `private`/`static` unless a controller needs them (e.g. `CrypTo.md5` public static in `Shared/Services/Utilities/CrypTo.cs`, `AesTo.Encrypt/Decrypt` public static in `Shared/Services/Utilities/AesTo.cs`)
- Cross-module communication goes through `Shared.Models.Events.EventListener` static events (`EventListener.HttpHeaders`, `EventListener.HostImgProxy`, `EventListener.OnlineApiQuality`) — subscribe in `ModInit.Loaded`, unsubscribe in `Dispose`. Never reference another module's project directly

<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

## System Overview

```text

```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| Host entry | Process boot, Kestrel setup, GC/ThreadPool/Serilog/Playwright init, cache warmup, reload loop | `Core/Program.cs` |
| Pipeline composer | DI (`IHttpClientFactory` pools), Roslyn module discovery/compilation, middleware ordering, endpoint mapping | `Core/Startup.cs` |
| Global config singleton | `CoreInit.conf` from `init.conf`+`init.yaml`, file watcher reload, `Host()` URL builder, `modules` registry | `Shared/CoreInit.cs` |
| Static service locator | Exposes `ApplicationServices`, `memoryCache`, `Nws`, `appReload` to code without DI | `Shared/Startup.cs` |
| Online aggregator | `/lite/events` fan-out, `/lite/spider`, `/lifeevents`, `/externalids`, `online.js` plugin builder | `Online/OnlineApi.cs` |
| SISI aggregator | `/sisi` channel list, `sisi.js`/`startpage.js` plugin builders | `SISI/SisiApi.cs` |
| SISI persistence | Bookmarks/history endpoints | `SISI/Controllers/BookmarkController.cs`, `SISI/Controllers/HistoryController.cs` |
| Core utility endpoints | `/version`, `/api/headers`, `/api/geo`, `/api/myip`, RCH API, OpenStat | `Core/Controllers/ApiController.cs`, `Core/Controllers/RchApiEndpoints.cs`, `Core/Controllers/OpenStatController.cs` |
| Provider module (example) | Balancer scraping (`lite/veoveo`, spider, parsed.m3u8), registers itself in `OnlineModuleEntry` | `Modules/OnlineRUS/VeoVeo/Controller.cs`, `Modules/OnlineRUS/VeoVeo/ModInit.cs` |
| Catalog module | Generic catalog/menu/card/list abstraction over arbitrary sites | `Modules/Catalog/` |
| Proxy modules | Stream/image/CORS/TMDB proxying and cache-media | `Modules/Proxy/CubProxy/`, `Modules/Proxy/Corseu/`, `Modules/Proxy/CorsMedia/`, `Modules/Proxy/CacheMedia/`, `Modules/Proxy/TmdbProxy/` |
| Infrastructure modules | Torrents, DLNA, transcoding, sync, telemetry, admin | `Modules/TorrServer/`, `Modules/DLNA/`, `Modules/Transcoding/`, `Modules/GStreamer/`, `Modules/Sync/*/`, `Modules/AdminPanel/`, `Modules/Telemetry/` |

## Pattern Overview

- Single ASP.NET Core process hosts everything; provider logic ships as source-compiled modules, not NuGet packages.
- Aggregation over federation: `Online/` and `SISI/` cores enumerate registered provider modules per request and merge results.
- Extension via two parallel mechanisms: interface discovery (`IModuleOnline`, `IModuleSisi`, `IModuleConfigure`, `IModuleLoaded`) and static multicast delegates (`EventListener`).
- Cache-first controllers: every provider goes through `HybridCache` + `SemaphorManager` single-flight + `Staticache` response cache.
- Stream indirection: providers never return raw upstream URLs alone; they wrap them with `HostStreamProxy`/`HostImgProxy` (`/proxy/`, `/proxyimg`) so auth, geo, RCH, and APN routing apply centrally.

## Layers

- Purpose: Boot, configure Kestrel, compose the middleware pipeline, own the module lifecycle.
- Location: `Core/`
- Contains: `Program.cs`, `Startup.cs`, `Middlewares/*.cs`, `Controllers/*.cs`, `Services/*.cs`, `wwwroot/*`, `data/*`, `plugins/*.js`.
- Depends on: `Shared/` kernel and compiled module assemblies.
- Used by: Nothing above it; it hosts everything.
- Purpose: Types, base controllers, services, and config every module shares.
- Location: `Shared/`
- Contains: `CoreInit.cs`, `Startup.cs`, `Controllers/BaseController.cs`, `Controllers/BaseOnlineController.cs`, `Controllers/BaseSisiController.cs`, `Controllers/BaseENGController.cs`, `Models/AppConf/*`, `Models/Module/*`, `Models/Templates/*`, `Models/Events/EventListener.cs`, `Services/*`, `Attributes/*`.
- Depends on: .NET runtime, EF/memory cache, Playwright abstractions.
- Used by: `Core/`, `Online/`, `SISI/`, and every module in `Modules/`.
- Purpose: Merge provider modules into single Lampa/SISI-facing APIs and serve the JS plugins.
- Location: `Online/`, `SISI/`
- Contains: Controllers (`Online/OnlineApi.cs`, `SISI/SisiApi.cs`), per-core `ModInit.cs` + `ModuleConf.cs`, `manifest.json`, `plugin.js`, `SQL/` contexts.
- Depends on: `Shared/` kernel, `OnlineModuleEntry`/`SisiModuleEntry` registries, `EventListener` hooks.
- Used by: TV/box clients (Lampa, SISI, MSX) over HTTP.
- Purpose: One upstream source or feature = one self-contained module with its own routes.
- Location: `Modules/`
- Contains: Per-module `ModInit.cs` (implements `IModuleLoaded` + registration interfaces), `Controller.cs`/`Controllers/`, `ModuleConf.cs`/`Model.cs`, `manifest.json`, `*.csproj`, optional `plugin.js`, `SQL/`, `Engine/`.
- Depends on: `Shared/` kernel only; never reference sibling modules directly.
- Used by: Aggregator cores via interface enumeration and event hooks; routed directly by MVC attribute routes (e.g. `lite/veoveo`).
- Purpose: HTTP, caching, proxying, crypto, browser automation, pools.
- Location: `Shared/Services/`
- Contains: `HTTP/` (`HttpHydra`, `Http` helpers), `Hybrid/` (`HybridCache`, `HybridFileCache`), `ProxyManager.cs`, `ProxyLink.cs`, `CSharpEval.cs`, `Module/ModuleInvoke.cs`, `Module/ModuleRepository.cs`, `Kit/`, `Pools/`, `Utilities/`, `Buckets/`, `RxEnumerate/`, `PlaywrightCore/`.
- Depends on: `CoreInit.conf` + `IMemoryCache`.
- Used by: All controllers and middlewares.

## Data Flow

### Primary Request Path

### Online Aggregation Fan-Out (`lite/events`)

### SISI Channel Aggregation (`/sisi`)

### Proxy Streaming Path

## Key Abstractions

- Purpose: Runtime handle for a loaded module: manifest metadata + compiled assembly + isolated load context.
- Examples: `Shared/Models/Module/RootModule.cs`, populated in `Core/Startup.cs:272-431`, tracked in `Shared/CoreInit.cs:75` (`CoreInit.modules`).
- Pattern: Manifest (`manifest.json` with `enable/tree/references/syntaxPaths/dynamic`) + Roslyn compile (`Shared/Services/CSharpEval.cs`) into `AssemblyLoadContext`; `ModuleRepository.UpdateModules()` syncs the on-disk tree.
- Purpose: Per-module composition root: loads `ModuleConf`, subscribes to `EventListener`, seeds caches/DB dictionaries.
- Examples: `Modules/OnlineRUS/VeoVeo/ModInit.cs`, `Online/ModInit.cs`, `SISI/ModInit.cs`, `Modules/Catalog/ModInit.cs`, `Modules/JacRed/ModInit.cs`.
- Pattern: Implements `IModuleLoaded.Loaded(InitspaceModel)` + `IModuleConfigure.Configure(ConfigureModel)`; `Invoke()`/`Spider()` expose the module to aggregators; `Dispose()` unsubscribes. See `Shared/Models/Module/Interfaces/IModuleLoaded.cs`, `IModuleConfigure.cs`, `IModuleOnline.cs`, `IModuleSisi.cs`.
- Purpose: Cached reflection indexes of all loaded provider implementations, rebuilt on demand and on hot-reload.
- Examples: `Shared/Models/Module/Entrys/OnlineModuleEntry.cs`, `Shared/Models/Module/Entrys/SisiModuleEntry.cs`.
- Pattern: Double-checked lock + `EnsureCache(forced:)`; called at the top of every `lite/events`, `lite/spider`, and `/sisi` request.
- Purpose: Decoupled cross-module hooks without assembly references: middleware, proxying, templating, RCH/NWS lifecycle, HTTP pipeline.
- Examples: `Shared/Models/Events/EventListener.cs` (60+ static `Action`/`Func` slots), `Shared/Models/Events/EventsRecord.cs` (event arg records).
- Pattern: Core checks `if (EventListener.X != null)` then iterates `GetInvocationList()`; returning non-null/short-circuit values stops the chain (e.g. `BadInitialization`, `OnlineChannels`, `SisiOnResult`). Modules subscribe in `Loaded()` and must unsubscribe in `Dispose()`.
- Purpose: Uniform per-provider knobs (host, enable/rip, proxy, rhub/RCH, geo, group, cache_time, headers, streamproxy, overridehost, kit) so the core can filter and route generically.
- Examples: `Shared/Models/Base/BaseSettings.cs`, `Shared/Models/AppConf/*`, `Online/ModuleConf.cs`, `Modules/Proxy/CubProxy/ModuleConf.cs`.
- Pattern: `ModuleInvoke.Init(name, defaults)` merges `init.conf`/`init.yaml` overlay; `BaseController.loadKit()` applies per-user Kit overlay at request time.
- Purpose: One render model with dual HTML (Lampa plugin) and JSON (`rjson`) serializers.
- Examples: `Shared/Models/Templates/VideoTpl.cs`, `EpisodeTpl.cs`, `SeasonTpl.cs`, `MovieTpl.cs` (`SegmentTpl`, `SimilarTpl`, `VoiceTpl`, `SubtitleTpl`, `UtilsTpl.cs`, `ITplResult.cs`).
- Pattern: Controller builds `XxxTpl`, appends items, returns via `ContentTpl()`; `EventListener.VideoTpl` / `OnlineContentTpl` can intercept.
- Purpose: Per-request identity (IP, country, user/group, token) attached as `HttpContext.Features` by `RequestInfo`, enforced by `Accsdb`.
- Examples: `Core/Middlewares/RequestInfo.cs`, `Core/Middlewares/Accsdb.cs`, `Shared/Models/Base/RequestModel.cs`.
- Pattern: Controllers read `BaseController.requestInfo`; never re-parse headers/cookies directly.
- Purpose: Offload upstream fetching or event push to a remote RCH hub / native websocket mesh.
- Examples: `Shared/Services/RchClient.cs` (used via `BaseOnlineController.rch`), `Core/Services/NativeWebSocket.cs`, `Core/Controllers/RchApiEndpoints.cs`, `Core/Middlewares/ProxyAPI*.cs` rch branches.
- Pattern: `init.rhub` marks a provider as RCH-capable; `rch.IsNotConnected()/IsRequiredConnected()/IsNotSupport()` gate requests; `/nws` branch in `Core/Startup.cs:626-634` handles sockets.

## Entry Points

- Location: `Core/Program.cs:43-66` (`Main`), `Core/Program.cs:68-249` (`Run`), `Core/Program.cs:253-291` (`CreateHostBuilder`).
- Triggers: `dotnet Core.dll` / Docker entrypoint (`Dockerfile`, `docker-compose.yaml`, `build.sh`/`build-docker.sh`).
- Responsibilities: Roslyn reference warmup, culture/encoding, `CoreInit.conf` load, GC/ThreadPool tuning, Serilog, Playwright init, Cloudflare IP refresh, proxy/static/hybrid cache warmup, `users.json` sync timer, Kestrel listen (IP/port/unix socket from `ListenConf`), host reload loop.
- Location: `Core/Startup.cs:72-473` (`ConfigureServices`), `Core/Startup.cs:477-735` (`Configure`).
- Triggers: ASP.NET Core host startup.
- Responsibilities: `IHttpClientFactory` pools (`proxy`, `proxyimg`, `base`, `http2`, `http3` variants), memory cache, MVC + dynamic module compile + `IModuleConfigure` pass, `IModuleLoaded.Loaded` pass, full middleware ordering, `MapControllers` + `MapRchApi`.
- Location: `Online/OnlineApi.cs` (`online.js`, `lite/events`, `lite/spider`, `lite/withsearch`, `lifeevents`, `externalids`); `SISI/SisiApi.cs` (`sisi.js`, `startpage.js`, `sisi`); `SISI/Controllers/BookmarkController.cs`; `SISI/Controllers/HistoryController.cs`; `Core/Controllers/ApiController.cs`; `Core/Controllers/RchApiEndpoints.cs`.
- Triggers: Lampa/SISI/MSX clients and browsers.
- Responsibilities: Channel discovery, search fan-out, plugin JS delivery, persistence, diagnostics.
- Location: One or more `Controller.cs`/`Controllers/*.cs` per folder under `Modules/` (e.g. `Modules/OnlineRUS/VeoVeo/Controller.cs:30` route `lite/veoveo`, `Modules/Catalog/Controllers/`, `Modules/JacRed/Controllers/`, `Modules/DLNA/`, `Modules/AdminPanel/`).
- Triggers: Direct client calls or aggregator self-probes (`checkSearch`).
- Responsibilities: Provider search → media → stream URL resolution for one upstream.
- Location: `IModuleLoaded.Loaded()` / `Dispose()` and `IModuleConfigure.Configure()` implementations in each `ModInit.cs`; hot-reload watcher `Core/Startup.cs:756-858` (`WatchersDynamicModule`).
- Triggers: Startup scan, `mods/`/`module/` folder changes when `DynamicModule` is on.
- Responsibilities: Register/unregister event handlers, build in-memory DB indexes, refresh `OnlineModuleEntry`/`SisiModuleEntry` caches.
- Location: `Core/Program.cs:234` (`UpdateUsersDb` 1s timer), `CoreInit` static ctor config watcher (`Shared/CoreInit.cs:82-149`), `Chromium.CronStart()/Firefox.CronStart()` (`Core/Program.cs:176-177`), `GCMode.Initialization()` (`Core/Services/GCMode.cs`), `HybridFileCache.LoadCache()` (`Shared/Services/Hybrid/HybridFileCache.cs`).
- Triggers: Timers/threads at boot.
- Responsibilities: Keep `users.json`, `init.conf`/`init.yaml`, browser pools, and file caches fresh without restarts.

## Architectural Constraints

- **Threading:** Standard ASP.NET Core async I/O; startup additionally uses `ThreadPool.QueueUserWorkItem` for Playwright init and Cloudflare IP refresh (`Core/Program.cs:164-224`). Per-key `SemaphorManager` (30s) single-flights cache misses (`Shared/Controllers/BaseController.cs:786-806`). `ThreadPool.SetMinThreads(cpu*16, cpu*8)` unless `lowMemoryMode` (`Core/Program.cs:134-144`).
- **Global state:** Heavy use of statics by design: `CoreInit.conf` + `CoreInit.modules` (`Shared/CoreInit.cs`), `Shared.Startup.ApplicationServices/memoryCache` (`Shared/Startup.cs`), `Core.Startup.serviceCollection/memoryCache/_app` (`Core/Startup.cs:55-63`), `EventListener.*` delegates (`Shared/Models/Events/EventListener.cs`), `OnlineModuleEntry`/`SisiModuleEntry` caches, `ProxyManager`/`HybridCache` singletons. Treat them as the composition root; do not duplicate.
- **Circular imports:** None at the project-reference level (`Core` → `Shared`; `Online`/`SISI`/each `Modules/*` → `Shared`; modules never reference each other). Cross-module communication goes only through `Shared` interfaces and `EventListener`.
- **Module isolation:** Compiled modules load into their own `AssemblyLoadContext` (`RootModule.assemblyLoadContext`); unload happens only via `DisposeModule` on rebuild/shutdown (`Core/Startup.cs:889-925`). Shared types must stay in `Shared.dll` or `mods/*/references/*.dll`, never duplicated into module trees.
- **Response path coupling:** `BodyWriter`/`ContentTo`/`ContentTpl` route through `StaticacheFeature`/`LazyMsm` when caching is active (`Shared/Controllers/BaseController.cs:84-100,1268-1388`); bypass with `StatiCacheDisabled = true` (see `accsArgs`) when writing auth-sensitive responses.

## Anti-Patterns

### Cross-module direct references

### Blocking on RCH/proxy inside the request without the guard helpers

### Subscribing to EventListener without unsubscribing

## Error Handling

- Controller guards return typed errors: `OnError(msg, statusCode, refresh_proxy)` + `ShowError` (`{accsdb:true, msg}`) + `badInitMsg` pattern in `Shared/Controllers/BaseOnlineController.cs:189-293`.
- Transient upstream failures are cached briefly (15s error cache via `ResponseCache.ErrorKey` in `OnError`/`IsCacheError`, `Shared/Controllers/BaseController.cs:1002-1036`) so `checkSearch` fan-out degrades gracefully instead of hammering.
- Global `UseExceptionHandler` logs to console or `logs/exceptionHandler.log` and returns `{"error":"Internal server error"}` (`Core/Startup.cs:536-601`); opt-in `UseDeveloperExceptionPage` via config.

## Cross-Cutting Concerns

<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

| Skill | Description | Path |
|-------|-------------|------|
| mintlify | Build and maintain documentation sites with Mintlify. Use when creating docs pages, configuring navigation, adding components, or setting up API references. | `.agents/skills/mintlify/SKILL.md` |
| mintlify-api | Interact with the Mintlify REST API to manage deployments, trigger builds, and query documentation site metadata programmatically. | `.agents/skills/mintlify-api/SKILL.md` |
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:

- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
