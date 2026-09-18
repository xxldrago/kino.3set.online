# Codebase Structure

**Analysis Date:** 2026-09-18

## Directory Layout

```
lampac-main/
├── Core/             # Host: entry point, pipeline, middlewares, core controllers, static web assets
├── Shared/           # Kernel: config, base controllers, models, services, attributes
├── Online/           # Aggregator core: Lampa-facing online API (compiled as module)
├── SISI/             # Aggregator core: SISI-facing channels API (compiled as module)
├── Modules/          # ~100 provider/feature modules grouped by domain
├── config/           # Sample configs (base.conf, example.init.conf, example.init.yaml)
├── site/             # Astro docs site source
├── docs/             # Mintlify documentation source (docs.json + markdown)
├── charts/           # Helm chart for deployment
├── examples/         # Example module snippets
├── .planning/        # GSD planning state and codebase maps (this file lives here)
├── .agents/skills/   # Project skills (mintlify-docs, mintlify-api)
├── Dockerfile        # Production image build
├── docker-compose.yaml / docker-compose.dev.yaml
├── build.sh / build-docker.sh / install.sh / Makefile
└── NextGen.slnx       # Solution listing every .csproj
```

## Directory Purposes

**Core:**
- Purpose: Runnable web host. Owns boot, DI, middleware order, module compile/load, and core HTTP endpoints.
- Contains: `Program.cs`, `Startup.cs`, `Core.csproj`, `Middlewares/*.cs` (15 middlewares), `Controllers/*.cs`, `Services/*.cs`, `wwwroot/*` (sisi player, msx, stats, buy pages), `data/*` (GeoLite2, externalids, balancer dumps, nginx/cloudflare lists), `plugins/*.js`.
- Key files: `Core/Program.cs`, `Core/Startup.cs`, `Core/Middlewares/Extensions.cs`, `Core/Controllers/ApiController.cs`, `Core/Controllers/RchApiEndpoints.cs`, `Core/Controllers/OpenStatController.cs`.

**Shared:**
- Purpose: Compile-time and runtime contract library every other project references. No HTTP routes of its own.
- Contains: `CoreInit.cs` (global config), `Startup.cs` (static locator), `Controllers/` (4 base controllers), `Models/` (AppConf, Base, Module, Templates, SISI, Catalog, NextHUB, Proxy, Browser, Events), `Services/` (HTTP, Hybrid cache, Kit, Module, Pools, Utilities, Buckets, Native, RxEnumerate, HTML), `Attributes/`, `Extensions.cs`, `PlaywrightCore/`.
- Key files: `Shared/CoreInit.cs`, `Shared/Controllers/BaseController.cs`, `Shared/Controllers/BaseOnlineController.cs`, `Shared/Models/Events/EventListener.cs`, `Shared/Services/CSharpEval.cs`, `Shared/Services/Module/ModuleInvoke.cs`, `Shared/Services/Module/ModuleRepository.cs`.

**Online:**
- Purpose: Lampa-facing aggregator shipped as a runtime-compiled module (has its own `manifest.json` + `ModInit.cs`).
- Contains: `OnlineApi.cs` (the whole `OnlineApiController`), `ModInit.cs`, `ModuleConf.cs`, `plugin.js` (Lampa plugin template), `SQL/`, `manifest.json`, `Online.csproj`.
- Key files: `Online/OnlineApi.cs`, `Online/ModInit.cs`, `Online/manifest.json`, `Online/plugin.js`.

**SISI:**
- Purpose: SISI-facing aggregator, also a runtime module.
- Contains: `SisiApi.cs`, `ModInit.cs`, `Controllers/BookmarkController.cs`, `Controllers/HistoryController.cs`, `Models/`, `SQL/`, `plugins/`, `manifest.json`, `SISI.csproj`.
- Key files: `SISI/SisiApi.cs`, `SISI/ModInit.cs`, `SISI/manifest.json`, `SISI/Controllers/BookmarkController.cs`, `SISI/Controllers/HistoryController.cs`.

**Modules:**
- Purpose: All provider and feature plugins. Top-level folders are domains; leaf folders are individually compiled modules.
- Contains: `OnlineRUS/`, `OnlineENG/`, `OnlineUKR/`, `OnlineGEO/`, `OnlineAnime/`, `OnlinePaid/`, `Adult/`, plus `Catalog/`, `NextHUB/`, `JacRed/`, `TorrServer/`, `DLNA/`, `Tracks/`, `Transcoding/`, `GStreamer/`, `Sync/`, `Proxy/`, `Community/`, `Kit/`, `Music/`, `Potok/`, `PidTor/`, `LampaWeb/`, `LampacApk/`, `MsxNative/`, `ForkPlayerXML/`, `ExternalBind/`, `AdminPanel/`, `DatabaseEditor/`, `WebLog/`, `Telemetry/`, `WatchTogether/`, `LogUserRequest-Lite/`, `Tg-notify.bot/`.
- Key files: Per-module `ModInit.cs` + `Controller.cs` (or `Controllers/`) + `manifest.json` + `*.csproj` (e.g. `Modules/OnlineRUS/VeoVeo/`).

**config:**
- Purpose: Copy-paste starter configuration.
- Contains: `config/base.conf`, `config/example.init.conf`, `config/example.init.yaml`.
- Key files: All three; runtime reads `init.conf`/`init.yaml` from the working directory (see `Shared/CoreInit.cs:82-149`), not from `config/` directly.

**site / docs:**
- Purpose: Documentation publishing. `site/` is the Astro site; `docs/` is the Mintlify source consumed by `.agents/skills/mintlify-*`.
- Contains: `site/src/`, `site/astro.config.mjs`, `docs/docs.json`, `docs/api/`, `docs/architecture/`, `docs/configuration/`, `docs/deployment/`, `docs/modules/`, `docs/providers/`.
- Key files: `docs/docs.json`, `docs/index.mdx`, `site/astro.config.mjs`.

## Key File Locations

**Entry Points:**
- `Core/Program.cs`: `Main` → `Run` → `CreateHostBuilder` (Kestrel + `UseStartup<Startup>`).
- `Core/Startup.cs`: `ConfigureServices` (DI + module compile) and `Configure` (middleware pipeline + `MapControllers`/`MapRchApi`).
- `Online/OnlineApi.cs`: `lite/events`, `lite/spider`, `lifeevents`, `externalids`, `online.js` routes.
- `SISI/SisiApi.cs`: `sisi`, `sisi.js`, `startpage.js` routes.
- `Core/Controllers/RchApiEndpoints.cs`: `MapRchApi` minimal-API endpoints (RCH hub protocol).
- `Core/Controllers/ApiController.cs`: `/version`, `/api/headers`, `/api/geo`, `/api/myip`.

**Configuration:**
- `Shared/CoreInit.cs`: Every config section default (`listen`, `BaseModule`, `WAF`, `accsdb`, `serverproxy`, `sisi`, `online`, `kit`, `cache`, `chromium/firefox`, `cub`, `apn`, `rch`, `GC`, ...).
- `Shared/Models/AppConf/*.cs`: One file per section (`ListenConf.cs`, `AccsConf.cs`, `WafConf.cs`, `OnlineConf.cs`, `SisiConf.cs`, `KitConf.cs`, `HybridCacheConf.cs`, `StaticacheConf.cs`, `PoolConf.cs`, `RchConf.cs`, `CubConf.cs`, `WsConf.cs`, ...).
- `config/base.conf`, `config/example.init.conf`, `config/example.init.yaml`: samples; live files are `./init.conf` / `./init.yaml` / `./users.json` / `./passwd` / `./current.conf` (gitignored, created at runtime).
- `Core/appsettings.Production.json`: ASP.NET host settings.

**Core Logic:**
- `Shared/Controllers/BaseController.cs`: `host`, `requestInfo`, `hybridCache`/`memoryCache`, `HostStreamProxy`/`HostImgProxy`, `InvokeBaseCache*`, `loadKit`, `ContentTo`, `JSRuntime`.
- `Shared/Controllers/BaseOnlineController.cs`: `init`/`httpHydra`/`proxyManager`/`rch`, `IsRequestBlocked`, `OnError`, `ContentTpl`, `InvokeCache*`.
- `Shared/Controllers/BaseSisiController.cs`, `Shared/Controllers/BaseENGController.cs`: SISI/ENG variants of the above.
- `Shared/Models/Module/Entrys/OnlineModuleEntry.cs`, `Shared/Models/Module/Entrys/SisiModuleEntry.cs`: aggregator registries.
- `Shared/Models/Events/EventListener.cs`, `Shared/Models/Events/EventsRecord.cs`: event bus + payload records.
- `Shared/Models/Templates/*.cs`: `VideoTpl`, `MovieTpl`, `EpisodeTpl`, `SeasonTpl`, `SimilarTpl`, `VoiceTpl`, `SubtitleTpl`, `SegmentTpl`.
- `Core/Middlewares/*.cs`: `BaseMod`, `RequestInfo`, `Accsdb`, `WAF`, `AnonymousRequest`, `ModHeaders`, `Module`/`ModuleAsync`, `OverrideResponse`, `ProxyAPI` (+`.M3u8`, `.Dash`, `.Utilities`), `ProxyImg`, `Staticache`/`StaticacheWriter`, `ResponseAvgStatistics`.

**Testing:**
- No test projects or test directories detected in this repo (no `*.Tests.csproj`, `*.test.*`, `jest/vitest` config). Verification is via runtime self-probe (`checkOnlineSearch` → `/lifeevents`) and the docs site build.

**Build / Deploy:**
- `NextGen.slnx`: solution manifest for all projects.
- `Core/Core.csproj`, `Shared/Shared.csproj`, `Online/Online.csproj`, `SISI/SISI.csproj`, `Modules/*/*/*.csproj`: per-project builds.
- `Dockerfile`, `docker-compose.yaml`, `docker-compose.dev.yaml`, `build.sh`, `build-docker.sh`, `install.sh`, `Makefile`: image and host deployment.
- `charts/`: Helm chart. `Core/data/nginx/lampac.conf`, `Core/data/nginx/rsize.conf`, `Core/data/nginx/upn.conf`: reverse-proxy snippets.

## Naming Conventions

**Files:**
- Controllers: `Controller.cs` for single-controller modules (`Modules/OnlineRUS/VeoVeo/Controller.cs`, `Modules/Proxy/CubProxy/Controller.cs`); `Controllers/<Name>Controller.cs` for multi-controller areas (`Core/Controllers/ApiController.cs`, `SISI/Controllers/BookmarkController.cs`, `Modules/Catalog/Controllers/`, `Modules/JacRed/Controllers/`).
- Module bootstrapper: always `ModInit.cs` implementing `IModuleLoaded` (+ `IModuleOnline`/`IModuleSisi`/spider variants when the module participates in aggregation).
- Module settings: `ModuleConf.cs` (older modules use `Model.cs`, e.g. `Modules/OnlineRUS/VeoVeo/Model.cs`).
- Module descriptor: always `manifest.json` (`{enable, tree[], references[], syntaxPaths[], dynamic}`); see `Online/manifest.json`.
- Config models: `<Section>Conf.cs` in `Shared/Models/AppConf/` (`ListenConf.cs`, `WafConf.cs`, ...).
- Middleware: `<Name>.cs` + registration in `Core/Middlewares/Extensions.cs` as `Use<Name>` (`UseBaseMod`, `UseAccsdb`, `UseProxyAPI`, `UseStaticache`, ...). Split files use dot suffix: `Core/Middlewares/ProxyAPI.M3u8.cs`, `ProxyAPI.Dash.cs`, `ProxyAPI.Utilities.cs`.
- Templates: `<Kind>Tpl.cs` in `Shared/Models/Templates/` (`VideoTpl.cs`, `SeasonTpl.cs`, ...).
- Frontend plugin templates: `plugin.js` per aggregator (`Online/plugin.js`, `SISI/plugins/*`, `Core/plugins/*.js`).

**Directories:**
- Module groups are PascalCase domain folders: `Modules/OnlineRUS/`, `Modules/OnlineENG/`, `Modules/OnlineAnime/`, `Modules/OnlinePaid/`, `Modules/OnlineGEO/`, `Modules/OnlineUKR/`, `Modules/Adult/`, `Modules/Community/`, `Modules/Proxy/`, `Modules/Sync/`.
- Leaf module folder name = plugin key (lowercased in routes): `Modules/OnlineRUS/VeoVeo/` → `lite/veoveo`; `Modules/OnlineENG/VidSrc/` → `lite/vidsrc`.
- `mods/` and `module/` (lowercase, runtime-created, gitignored) are the hot deployment folders scanned by `Core/Startup.cs:280-428`; do not confuse with the source tree `Modules/`.
- `cache/module/` holds Roslyn build artifacts keyed by content hash; stale entries are pruned at startup (`Core/Startup.cs:433-440`).

## Where to Add New Code

**New Feature:**
- Primary code: new leaf folder under the matching domain, e.g. `Modules/OnlineRUS/<Name>/` with `ModInit.cs` + `Controller.cs` + `ModuleConf.cs` + `manifest.json` + `<Name>.csproj` (copy `Modules/OnlineRUS/VeoVeo/` as the template).
- Tests: no test harness exists; add a manual probe path via `?checksearch=true` handling (inherited from `BaseOnlineController`) and document expected `lite/events` output in the module `README.md`.

**New Component/Module:**
- Implementation: leaf folder as above; register in `NextGen.slnx` under the matching `<Folder Name="...">` block so IDE builds include it.
- Aggregator participation: implement `IModuleOnline` (and optionally `IModuleOnlineSpider`) in `ModInit.cs` and return `ModuleOnlineItem(conf)` from `Invoke()` — no registration call needed, `OnlineModuleEntry.EnsureCache()` picks it up automatically. SISI modules implement `IModuleSisi` analogously.
- Cross-cutting hooks: subscribe to `Shared/Models/Events/EventListener.cs` slots in `Loaded()`, unsubscribe in `Dispose()`; add `IModuleConfigure` if the module needs `IServiceCollection`/`IMvcBuilder` access.

**Utilities:**
- Shared helpers: `Shared/Services/Utilities/` (pure functions: `CrypTo.cs`, `Fnv1a.cs`, `SearchNameTo.cs`, `AesTo.cs`, `GeoIP2.cs`); HTTP helpers in `Shared/Services/HTTP/`; caching in `Shared/Services/Hybrid/`; buffer pools in `Shared/Services/Pools/`.
- Shared models: `Shared/Models/` (config → `AppConf/`; wire payloads → `Templates/`; module contracts → `Module/` + `Module/Interfaces/` + `Module/Entrys/`).
- Request pipeline behavior: new middleware in `Core/Middlewares/<Name>.cs` + `Use<Name>` extension in `Core/Middlewares/Extensions.cs` + insertion in `Core/Startup.cs:Configure` at the correct order position (auth-sensitive logic goes after `UseAccsdb`; cache-sensitive logic must respect `Staticache`/`StaticacheWriter` positions).

## Special Directories

**mods/ and module/ (runtime, gitignored):**
- Purpose: Hot-deploy folders for compiled (`*.dll`) or source (folders with `manifest.json`) modules scanned at startup.
- Generated: No (operators drop builds here); `cache/module/` artifacts derived from them are generated.
- Committed: No.

**cache/ (runtime, gitignored):**
- Purpose: Roslyn module build cache (`cache/module/`), hybrid file cache, staticache payloads.
- Generated: Yes.
- Committed: No.

**database/ (runtime, gitignored):**
- Purpose: SQLite/EF data (`database/backup/init/` holds timestamped config snapshots written by the `CoreInit` watcher).
- Generated: Yes.
- Committed: No.

**logs/ (runtime, gitignored):**
- Purpose: `logs/app-*.log` (Serilog), `logs/exceptionHandler.log`, `logs/accsdb/`.
- Generated: Yes.
- Committed: No.

**Core/wwwroot/:**
- Purpose: Static web root served by `UseStaticFiles` when `BaseModule.Middlewares.staticFiles` is on: `sisi/` player app, `msx/`, `stats/`, `buy/`, `vast.js`.
- Generated: No.
- Committed: Yes.

**Core/data/:**
- Purpose: Baked-in datasets: `GeoLite2-*.mmdb`, `externalids.json`, balancer dumps (`kodik.json`, `kinoukr.json`, `veoveo.json`, `PizdatoeDb.json`), `cloudflare/ips-*.txt` fallbacks, `nginx/*.conf` snippets.
- Generated: No (except periodic upstream refresh copies).
- Committed: Yes.

---

*Structure analysis: 2026-09-18*
