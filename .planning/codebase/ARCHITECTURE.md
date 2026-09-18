<!-- refreshed: 2026-09-18 -->
# Architecture

**Analysis Date:** 2026-09-18

## System Overview

```text
┌─────────────────────────────────────────────────────────────┐
│              Aggregator / Presentation Layer                 │
├──────────────────┬──────────────────┬───────────────────────┤
│  Online core     │   SISI core      │  ~100 provider modules │
│  `Online/`       │   `SISI/`        │  `Modules/OnlineRUS/`  │
│                  │                  │  `Modules/OnlineENG/`  │
│                  │                  │  `Modules/OnlineUKR/`  │
│                  │                  │  `Modules/OnlineAnime/`│
│                  │                  │  `Modules/OnlinePaid/` │
│                  │                  │  `Modules/OnlineGEO/`  │
│                  │                  │  `Modules/Adult/*/`    │
└────────┬─────────┴────────┬─────────┴──────────┬────────────┘
         │                  │                     │
         ▼                  ▼                     ▼
┌─────────────────────────────────────────────────────────────┐
│              Shared Kernel (`Shared/`)                       │
│  `Shared/CoreInit.cs` `Shared/Startup.cs`                    │
│  `Shared/Controllers/` `Shared/Models/` `Shared/Services/`   │
└─────────────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────┐
│              Host / Pipeline (`Core/`)                       │
│  `Core/Program.cs` `Core/Startup.cs` `Core/Middlewares/`     │
│  `Core/Controllers/` `Core/Services/`                        │
└─────────────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────┐
│  Store / Output / External                                   │
│  Hybrid cache (mem+fdb/file) `Shared/Services/Hybrid/`       │
│  Static file cache `Core/Middlewares/Staticache*.cs`         │
│  Stream/image proxy `/proxy/*` `/proxyimg`                   │
│  RCH remote hub + NWS websocket `Core/Services/NativeWebSocket.cs`│
│  Upstream balancer sites via `Shared/Services/HTTP/`         │
└─────────────────────────────────────────────────────────────┘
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

**Overall:** Modular monolith with runtime-compiled plugin modules + static event-bus extension points.

**Key Characteristics:**
- Single ASP.NET Core process hosts everything; provider logic ships as source-compiled modules, not NuGet packages.
- Aggregation over federation: `Online/` and `SISI/` cores enumerate registered provider modules per request and merge results.
- Extension via two parallel mechanisms: interface discovery (`IModuleOnline`, `IModuleSisi`, `IModuleConfigure`, `IModuleLoaded`) and static multicast delegates (`EventListener`).
- Cache-first controllers: every provider goes through `HybridCache` + `SemaphorManager` single-flight + `Staticache` response cache.
- Stream indirection: providers never return raw upstream URLs alone; they wrap them with `HostStreamProxy`/`HostImgProxy` (`/proxy/`, `/proxyimg`) so auth, geo, RCH, and APN routing apply centrally.

## Layers

**Host layer:**
- Purpose: Boot, configure Kestrel, compose the middleware pipeline, own the module lifecycle.
- Location: `Core/`
- Contains: `Program.cs`, `Startup.cs`, `Middlewares/*.cs`, `Controllers/*.cs`, `Services/*.cs`, `wwwroot/*`, `data/*`, `plugins/*.js`.
- Depends on: `Shared/` kernel and compiled module assemblies.
- Used by: Nothing above it; it hosts everything.

**Shared kernel layer:**
- Purpose: Types, base controllers, services, and config every module shares.
- Location: `Shared/`
- Contains: `CoreInit.cs`, `Startup.cs`, `Controllers/BaseController.cs`, `Controllers/BaseOnlineController.cs`, `Controllers/BaseSisiController.cs`, `Controllers/BaseENGController.cs`, `Models/AppConf/*`, `Models/Module/*`, `Models/Templates/*`, `Models/Events/EventListener.cs`, `Services/*`, `Attributes/*`.
- Depends on: .NET runtime, EF/memory cache, Playwright abstractions.
- Used by: `Core/`, `Online/`, `SISI/`, and every module in `Modules/`.

**Aggregator layer:**
- Purpose: Merge provider modules into single Lampa/SISI-facing APIs and serve the JS plugins.
- Location: `Online/`, `SISI/`
- Contains: Controllers (`Online/OnlineApi.cs`, `SISI/SisiApi.cs`), per-core `ModInit.cs` + `ModuleConf.cs`, `manifest.json`, `plugin.js`, `SQL/` contexts.
- Depends on: `Shared/` kernel, `OnlineModuleEntry`/`SisiModuleEntry` registries, `EventListener` hooks.
- Used by: TV/box clients (Lampa, SISI, MSX) over HTTP.

**Provider module layer:**
- Purpose: One upstream source or feature = one self-contained module with its own routes.
- Location: `Modules/`
- Contains: Per-module `ModInit.cs` (implements `IModuleLoaded` + registration interfaces), `Controller.cs`/`Controllers/`, `ModuleConf.cs`/`Model.cs`, `manifest.json`, `*.csproj`, optional `plugin.js`, `SQL/`, `Engine/`.
- Depends on: `Shared/` kernel only; never reference sibling modules directly.
- Used by: Aggregator cores via interface enumeration and event hooks; routed directly by MVC attribute routes (e.g. `lite/veoveo`).

**Cross-cutting services layer:**
- Purpose: HTTP, caching, proxying, crypto, browser automation, pools.
- Location: `Shared/Services/`
- Contains: `HTTP/` (`HttpHydra`, `Http` helpers), `Hybrid/` (`HybridCache`, `HybridFileCache`), `ProxyManager.cs`, `ProxyLink.cs`, `CSharpEval.cs`, `Module/ModuleInvoke.cs`, `Module/ModuleRepository.cs`, `Kit/`, `Pools/`, `Utilities/`, `Buckets/`, `RxEnumerate/`, `PlaywrightCore/`.
- Depends on: `CoreInit.conf` + `IMemoryCache`.
- Used by: All controllers and middlewares.

## Data Flow

### Primary Request Path

1. Kestrel accept → exception handler + forwarded headers + `BaseMod` validation + `ModHeaders` + `RequestInfo` (builds `RequestModel`: IP, country via `Shared/Services/Utilities/GeoIP2.cs`, user) (`Core/Startup.cs:536-624`, `Core/Middlewares/BaseMod.cs`, `Core/Middlewares/RequestInfo.cs`).
2. Pre-routing module hooks: `UseModule(first:true)` / `UseModuleAsync(first:true)` iterate `EventListener.Middleware/MiddlewareAsync` (`Core/Startup.cs:646-652`, `Core/Middlewares/Module.cs`, `Core/Middlewares/ModuleAsync.cs`).
3. Auth: `UseWAF` → `UseAuthorization` → `UseAccsdb` resolves `accsdb` user/group and can short-circuit (`Core/Startup.cs:700-704`, `Core/Middlewares/WAF.cs`, `Core/Middlewares/Accsdb.cs`).
4. Post-auth module hooks + override + rate limit + statistics: `UseModule(first:false)`, `UseOverrideResponse`, `UseRateLimiter`, `UseResponseAvgStatistics` (`Core/Startup.cs:706-727`).
5. MVC dispatch to attribute route, e.g. `lite/veoveo` in `Modules/OnlineRUS/VeoVeo/Controller.cs:30-33` or `lite/events` in `Online/OnlineApi.cs:651-654`.
6. Controller guard: `IsRequestBlocked()` → kit overlay (`loadKit`), `BadInitialization` events, override-host redirect, group/working-hours/RCH checks, error-cached short-circuit (`Shared/Controllers/BaseOnlineController.cs:128-252`).
7. Upstream fetch via `httpHydra` (per-module `HttpHydra` bound to `httpHeaders(init)`, `rch`, `proxy`) with `ProxyManager` rotation, wrapped in `InvokeCache/InvokeCacheResult` single-flight hybrid cache (`Shared/Controllers/BaseController.cs:754-946`, `Shared/Controllers/BaseOnlineController.cs:440-457`).
8. Result shaping: `ContentTpl()` renders `MovieTpl`/`SeasonTpl`/`EpisodeTpl`/`SimilarTpl` to HTML or JSON (`rjson`/`origsource` aware), fires `EventListener.OnlineContentTpl` (`Shared/Controllers/BaseOnlineController.cs:308-406`, `Shared/Models/Templates/`).
9. Stream URLs rewritten with `HostStreamProxy` (`/proxy/`) and images with `HostImgProxy` (`/proxyimg`) (`Shared/Controllers/BaseController.cs:521-751`).
10. `StaticacheWriter` persists cacheable responses; `Staticache` serves repeats before MVC on the next hit (`Core/Startup.cs:641,728`, `Core/Middlewares/Staticache.cs`, `Core/Middlewares/StaticacheWriter.cs`).

### Online Aggregation Fan-Out (`lite/events`)

1. Client calls `lite/events` with `id/imdb_id/kinopoisk_id/title/...` (`Online/OnlineApi.cs:651-654`).
2. `OnlineModuleEntry.EnsureCache()` reflects over `CoreInit.modules` assemblies to rebuild `Modules/ModulesAsync/Spiders/SpidersAsync` lists (`Shared/Models/Module/Entrys/OnlineModuleEntry.cs:16-101`).
3. Each module's `Invoke()` returns `ModuleOnlineItem(init, plugin, name, arg_url...)`; core applies geo/group/rch/client-type/working-hours/`overridehost` filtering in local `send()` (`Online/OnlineApi.cs:726-855`).
4. `EventListener.OnlineChannels` hook can mutate or short-circuit the merged list (`Online/OnlineApi.cs:857-868`).
5. If `checkOnlineSearch` is on, core self-probes each provider URL in parallel (`checkSearch`), records `{name,url,show,balanser,rch}` into a `memkey` list, and serves either immediately or via polling on `/lifeevents` (`Online/OnlineApi.cs:870-921,957-1054`, `Online/OnlineApi.cs:542-644`).

### SISI Channel Aggregation (`/sisi`)

1. Client calls `/sisi` (`SISI/SisiApi.cs:116-118`).
2. `SisiModuleEntry.EnsureCache()` enumerates `IModuleSisi` implementations the same way as online (`Shared/Models/Module/Entrys/SisiModuleEntry.cs`, sibling of `OnlineModuleEntry.cs`).
3. Local `send()` applies kit overlay, `spder` filter, rch/geo/group checks, `overridehost` selection (`SISI/SisiApi.cs:135-205`).
4. `EventListener.SisiChannels` hook runs before the ordered `{title, channels[]}` JSON response (`SISI/SisiApi.cs:252-264`).

### Proxy Streaming Path

1. Client requests `/proxy/...` or `/proxy-dash/...` → `UseProxyAPI` branch; `/proxyimg...` → `UseProxyIMG` branch (`Core/Startup.cs:662-678`, `Core/Middlewares/ProxyAPI.cs`, `Core/Middlewares/ProxyAPI.M3u8.cs`, `Core/Middlewares/ProxyAPI.Dash.cs`, `Core/Middlewares/ProxyImg.cs`).
2. `ProxyLink.Decrypt` validates expiry/IP/headers, `ProxyManager` picks upstream proxy, `EventListener.ProxyApiCreateHttpRequest/ProxyApiOverride/ProxyApiCacheStream` hooks can rewrite (`Shared/Services/ProxyLink.cs`, `Shared/Services/ProxyManager.cs`, `Shared/Models/Events/EventListener.cs:19-26`).
3. HLS/DASH manifests are rewritten so segments stay behind `/proxy/`; images optionally resized/cached (`serverproxy` + `sisi.rsize` config in `Shared/CoreInit.cs`).

## Key Abstractions

**RootModule (module descriptor):**
- Purpose: Runtime handle for a loaded module: manifest metadata + compiled assembly + isolated load context.
- Examples: `Shared/Models/Module/RootModule.cs`, populated in `Core/Startup.cs:272-431`, tracked in `Shared/CoreInit.cs:75` (`CoreInit.modules`).
- Pattern: Manifest (`manifest.json` with `enable/tree/references/syntaxPaths/dynamic`) + Roslyn compile (`Shared/Services/CSharpEval.cs`) into `AssemblyLoadContext`; `ModuleRepository.UpdateModules()` syncs the on-disk tree.

**ModInit (module bootstrapper):**
- Purpose: Per-module composition root: loads `ModuleConf`, subscribes to `EventListener`, seeds caches/DB dictionaries.
- Examples: `Modules/OnlineRUS/VeoVeo/ModInit.cs`, `Online/ModInit.cs`, `SISI/ModInit.cs`, `Modules/Catalog/ModInit.cs`, `Modules/JacRed/ModInit.cs`.
- Pattern: Implements `IModuleLoaded.Loaded(InitspaceModel)` + `IModuleConfigure.Configure(ConfigureModel)`; `Invoke()`/`Spider()` expose the module to aggregators; `Dispose()` unsubscribes. See `Shared/Models/Module/Interfaces/IModuleLoaded.cs`, `IModuleConfigure.cs`, `IModuleOnline.cs`, `IModuleSisi.cs`.

**OnlineModuleEntry / SisiModuleEntry (aggregator registries):**
- Purpose: Cached reflection indexes of all loaded provider implementations, rebuilt on demand and on hot-reload.
- Examples: `Shared/Models/Module/Entrys/OnlineModuleEntry.cs`, `Shared/Models/Module/Entrys/SisiModuleEntry.cs`.
- Pattern: Double-checked lock + `EnsureCache(forced:)`; called at the top of every `lite/events`, `lite/spider`, and `/sisi` request.

**EventListener (static event bus):**
- Purpose: Decoupled cross-module hooks without assembly references: middleware, proxying, templating, RCH/NWS lifecycle, HTTP pipeline.
- Examples: `Shared/Models/Events/EventListener.cs` (60+ static `Action`/`Func` slots), `Shared/Models/Events/EventsRecord.cs` (event arg records).
- Pattern: Core checks `if (EventListener.X != null)` then iterates `GetInvocationList()`; returning non-null/short-circuit values stops the chain (e.g. `BadInitialization`, `OnlineChannels`, `SisiOnResult`). Modules subscribe in `Loaded()` and must unsubscribe in `Dispose()`.

**BaseSettings / ModuleConf hierarchy:**
- Purpose: Uniform per-provider knobs (host, enable/rip, proxy, rhub/RCH, geo, group, cache_time, headers, streamproxy, overridehost, kit) so the core can filter and route generically.
- Examples: `Shared/Models/Base/BaseSettings.cs`, `Shared/Models/AppConf/*`, `Online/ModuleConf.cs`, `Modules/Proxy/CubProxy/ModuleConf.cs`.
- Pattern: `ModuleInvoke.Init(name, defaults)` merges `init.conf`/`init.yaml` overlay; `BaseController.loadKit()` applies per-user Kit overlay at request time.

**Template models (`*Tpl`):**
- Purpose: One render model with dual HTML (Lampa plugin) and JSON (`rjson`) serializers.
- Examples: `Shared/Models/Templates/VideoTpl.cs`, `EpisodeTpl.cs`, `SeasonTpl.cs`, `MovieTpl.cs` (`SegmentTpl`, `SimilarTpl`, `VoiceTpl`, `SubtitleTpl`, `UtilsTpl.cs`, `ITplResult.cs`).
- Pattern: Controller builds `XxxTpl`, appends items, returns via `ContentTpl()`; `EventListener.VideoTpl` / `OnlineContentTpl` can intercept.

**RequestModel + Accsdb:**
- Purpose: Per-request identity (IP, country, user/group, token) attached as `HttpContext.Features` by `RequestInfo`, enforced by `Accsdb`.
- Examples: `Core/Middlewares/RequestInfo.cs`, `Core/Middlewares/Accsdb.cs`, `Shared/Models/Base/RequestModel.cs`.
- Pattern: Controllers read `BaseController.requestInfo`; never re-parse headers/cookies directly.

**RchClient / NWS:**
- Purpose: Offload upstream fetching or event push to a remote RCH hub / native websocket mesh.
- Examples: `Shared/Services/RchClient.cs` (used via `BaseOnlineController.rch`), `Core/Services/NativeWebSocket.cs`, `Core/Controllers/RchApiEndpoints.cs`, `Core/Middlewares/ProxyAPI*.cs` rch branches.
- Pattern: `init.rhub` marks a provider as RCH-capable; `rch.IsNotConnected()/IsRequiredConnected()/IsNotSupport()` gate requests; `/nws` branch in `Core/Startup.cs:626-634` handles sockets.

## Entry Points

**Process entry:**
- Location: `Core/Program.cs:43-66` (`Main`), `Core/Program.cs:68-249` (`Run`), `Core/Program.cs:253-291` (`CreateHostBuilder`).
- Triggers: `dotnet Core.dll` / Docker entrypoint (`Dockerfile`, `docker-compose.yaml`, `build.sh`/`build-docker.sh`).
- Responsibilities: Roslyn reference warmup, culture/encoding, `CoreInit.conf` load, GC/ThreadPool tuning, Serilog, Playwright init, Cloudflare IP refresh, proxy/static/hybrid cache warmup, `users.json` sync timer, Kestrel listen (IP/port/unix socket from `ListenConf`), host reload loop.

**Pipeline entry:**
- Location: `Core/Startup.cs:72-473` (`ConfigureServices`), `Core/Startup.cs:477-735` (`Configure`).
- Triggers: ASP.NET Core host startup.
- Responsibilities: `IHttpClientFactory` pools (`proxy`, `proxyimg`, `base`, `http2`, `http3` variants), memory cache, MVC + dynamic module compile + `IModuleConfigure` pass, `IModuleLoaded.Loaded` pass, full middleware ordering, `MapControllers` + `MapRchApi`.

**Aggregator HTTP entries:**
- Location: `Online/OnlineApi.cs` (`online.js`, `lite/events`, `lite/spider`, `lite/withsearch`, `lifeevents`, `externalids`); `SISI/SisiApi.cs` (`sisi.js`, `startpage.js`, `sisi`); `SISI/Controllers/BookmarkController.cs`; `SISI/Controllers/HistoryController.cs`; `Core/Controllers/ApiController.cs`; `Core/Controllers/RchApiEndpoints.cs`.
- Triggers: Lampa/SISI/MSX clients and browsers.
- Responsibilities: Channel discovery, search fan-out, plugin JS delivery, persistence, diagnostics.

**Module HTTP entries:**
- Location: One or more `Controller.cs`/`Controllers/*.cs` per folder under `Modules/` (e.g. `Modules/OnlineRUS/VeoVeo/Controller.cs:30` route `lite/veoveo`, `Modules/Catalog/Controllers/`, `Modules/JacRed/Controllers/`, `Modules/DLNA/`, `Modules/AdminPanel/`).
- Triggers: Direct client calls or aggregator self-probes (`checkSearch`).
- Responsibilities: Provider search → media → stream URL resolution for one upstream.

**Module lifecycle entries:**
- Location: `IModuleLoaded.Loaded()` / `Dispose()` and `IModuleConfigure.Configure()` implementations in each `ModInit.cs`; hot-reload watcher `Core/Startup.cs:756-858` (`WatchersDynamicModule`).
- Triggers: Startup scan, `mods/`/`module/` folder changes when `DynamicModule` is on.
- Responsibilities: Register/unregister event handlers, build in-memory DB indexes, refresh `OnlineModuleEntry`/`SisiModuleEntry` caches.

**Background entries:**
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

**What happens:** A module `using` another module's namespace or `.csproj` `ProjectReference` to a sibling under `Modules/`.
**Why it's wrong:** Modules compile independently with Roslyn from `manifest.json` trees and load in separate `AssemblyLoadContext`s; sibling references break compilation, hot-reload, and `LoadModules` filtering (`Core/Startup.cs:332-426`).
**Do this instead:** Put shared contracts in `Shared/Models/...` and communicate via `IModuleOnline/IModuleSisi` entries or `EventListener` hooks, as `Modules/OnlineRUS/VeoVeo/ModInit.cs:27-41` does.

### Blocking on RCH/proxy inside the request without the guard helpers

**What happens:** Calling upstream `Http` directly instead of going through `rch`/`proxyManager`/`httpHydra` and `InvokeCache*` + `IsRequestBlocked`.
**Why it's wrong:** Loses proxy rotation/refresh, RCH fallback (`IsRhubFallback`), error-cache short-circuit, and stampede protection; see the guard sequence in `Shared/Controllers/BaseOnlineController.cs:128-252` and cache wrappers at `440-457`.
**Do this instead:** Follow `Modules/OnlineRUS/VeoVeo/Controller.cs:33-67`: `IsRequestBlocked` → `InvokeCacheResult` over `httpHydra` → `IsRhubFallback` retry → `ContentTpl`.

### Subscribing to EventListener without unsubscribing

**What happens:** `EventListener.X += handler` in `Loaded()` with no matching `-=` in `Dispose()`.
**Why it's wrong:** Stale handlers survive module rebuilds (new `AssemblyLoadContext`, new `ModInit` instance) and fire twice or against unloaded assemblies.
**Do this instead:** Mirror `Modules/OnlineRUS/VeoVeo/ModInit.cs:43-84`: subscribe in `Loaded()`, unsubscribe every delegate in `Dispose()`.

## Error Handling

**Strategy:** Layered: request validation → auth → per-provider guarded fetch with error caching → global exception handler fallback.

**Patterns:**
- Controller guards return typed errors: `OnError(msg, statusCode, refresh_proxy)` + `ShowError` (`{accsdb:true, msg}`) + `badInitMsg` pattern in `Shared/Controllers/BaseOnlineController.cs:189-293`.
- Transient upstream failures are cached briefly (15s error cache via `ResponseCache.ErrorKey` in `OnError`/`IsCacheError`, `Shared/Controllers/BaseController.cs:1002-1036`) so `checkSearch` fan-out degrades gracefully instead of hammering.
- Global `UseExceptionHandler` logs to console or `logs/exceptionHandler.log` and returns `{"error":"Internal server error"}` (`Core/Startup.cs:536-601`); opt-in `UseDeveloperExceptionPage` via config.

## Cross-Cutting Concerns

**Logging:** Serilog to `logs/app-.log` (rolling, 14 files) when `serilog:true`, else fatal-only (`Core/Program.cs:114-132`); per-request catch sites use `Log.Error(ex, "{Class} {CatchId}", ...)` with stable catch IDs.
**Validation:** `BaseMod` rejects non-GET/POST, bad paths, bad query names/values before routing (`Core/Middlewares/BaseMod.cs`); `ModHeaders`/`WAF`/`AnonymousRequest` enforce headers/bot/rate policy (`Core/Middlewares/ModHeaders.cs`, `WAF.cs`, `AnonymousRequest.cs`).
**Authentication:** `Accsdb` middleware + `accsdb` config section (`Shared/Models/AppConf/AccsConf.cs`); per-module `group`/`group_hide` and `NoAccessGroup()` in `Shared/Controllers/BaseController.cs:1097-1117`; root `passwd` file bootstrapped in `Core/Program.cs:146-157`.

---

*Architecture analysis: 2026-09-18*
