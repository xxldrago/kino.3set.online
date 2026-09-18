# Codebase Concerns

**Analysis Date:** 2026-09-18

## Tech Debt

**WAF allow-list assignment writes to the wrong field:**
- Issue: In the static WAF config loader, the `ipsAllow` branch assigns the parsed set to `ipsDeny` instead of `ipsAllow`, so the allow-list is never populated and the deny set gets clobbered by allow-list data. Net effect: `ipsAllow` filtering silently does nothing and `ipsDeny` may contain the wrong networks.
- Files: `Core/Middlewares/WAF.cs:108` (`ipsDeny = ips.ToFrozenSet();` inside the `#region ipsAllow` block; compare correct `ipsDeny = ips.ToFrozenSet();` at `Core/Middlewares/WAF.cs:75`)
- Impact: IP allow-listing is a no-op; operators who think they restricted access have no restriction. Deny-list may also enforce the wrong set.
- Fix approach: Assign `ipsAllow = ips.ToFrozenSet();` on line 108, add a unit test that loads a config with both lists and asserts both frozen sets, and log the loaded counts at startup.

**Pervasive silent `catch {}` swallowing errors:**
- Issue: Dozens of empty catch blocks discard exceptions and return `null`/`false`/`default`, hiding root causes (decompression, file-watcher cleanup, Playwright page creation, module conf parsing).
- Files: `Shared/Services/Utilities/BrotliTo.cs:34,38,150,154,169,189,194,209,227,231`, `Shared/Services/CacheFileWatcher.cs:102,170,209,245,260`, `Shared/PlaywrightCore/Firefox.cs:330`, `Shared/PlaywrightCore/Chromium.cs:493`, `Shared/PlaywrightCore/PlaywrightBase.cs:46,277`, `Shared/PlaywrightCore/PlaywrightBrowser.cs:94,131`, `Shared/Models/AppConf/AccsConf.cs:78`, `Shared/Services/Module/ModuleInvoke.cs:126,147,167,199,212`
- Impact: Corrupt payloads, broken browser pages, and failed module loads surface as `null` far from the cause; production debugging depends on guessing.
- Fix approach: Log at `Debug`/`Warning` with a catch ID (the codebase already uses the `CatchId` Serilog pattern elsewhere, e.g. `Shared/CoreInit.cs:142`), or return an explicit `Result` type. Enforce a no-empty-catch lint rule.

**Sync-over-async blocking on the request path:**
- Issue: `CSharpEval.Execute*` blocks with `.GetAwaiter().GetResult()`, and module download blocks on `CopyToAsync(...).GetAwaiter().GetResult()`.
- Files: `Shared/Services/CSharpEval.cs:26,58,80`, `Shared/Services/Module/ModuleRepository.cs:902`
- Impact: Thread-pool starvation and deadlock risk under load, especially because `CSharpEval` is invoked from request-scoped template/module code.
- Fix approach: Make callers async end-to-end (`ExecuteAsync`/`BaseExecuteAsync` already exist); replace the blocking download copy with `await`.

**`async void` fire-and-forget timer callback:**
- Issue: Tracker cron uses `static async void Cron(object state)`.
- Files: `Modules/DLNA/Services/TrackersCron.cs:59`
- Impact: Exceptions escape to the synchronization context and crash the process; overlapping timer invocations can run concurrently with no guard.
- Fix approach: Change to `async Task` with explicit `try/catch` + log, and guard re-entrancy (e.g. `Monitor.TryEnter` / disable timer during run, same pattern already used in `Shared/Services/Module/ModuleRepository.cs:54`).

**God-object controller and mega-files:**
- Issue: Several files concentrate unrelated responsibilities and exceed 1000–3000 lines, making safe modification expensive.
- Files: `Shared/Controllers/BaseController.cs` (1516 lines — cache accessors, host resolution, template helpers, proxy helpers), `Modules/DLNA/Controller.cs` (1427), `Modules/DatabaseEditor/DatabaseStore.cs` (1474), `Online/OnlineApi.cs` (1055), `Modules/OnlinePaid/Rezka/Service.cs` (1043), `Modules/Transcoding/Services/TranscodingService.cs` (1003), `Modules/OnlineRUS/Zetflix/Controller.cs` (1898), `Modules/Tg-notify.bot/ModInit.cs` (1765), `Shared/Services/HTTP/Http.cs` (1584), `Modules/GStreamer/Services/Mp4BoxReader.cs` (3289)
- Impact: High merge-conflict rate, hard to review, easy to regress adjacent features when touching shared paths.
- Fix approach: Split by responsibility (e.g. extract `BaseController` cache/host/template helpers into injectable services), split `Mp4BoxReader` box parsers per box type, split per-provider controllers. No behavior change, pure extraction with existing manual test flows.

**Committed third-party/vendor bundles:**
- Issue: Huge vendored JS is committed (including duplicate jQuery copies), plus 19k-line app bundles.
- Files: `Modules/LampaWeb/widgets/samsung/app.js` (19602 lines), `Modules/Music/plugin.js` (17934), `Modules/LampaWeb/widgets/samsung/vender/jquery/jquery.js` (10253), `Modules/LampaWeb/widgets/lg/app/vender/jquery/jquery.js` (10253), `Modules/OnlineRUS/Kinobase/players/uppod.js` (8138), `Modules/OnlineRUS/Kinobase/players/playerjs.js` (7846), `Modules/WatchTogether/plugin.js` (3651), `Online/plugin.js` (2576)
- Impact: Stale/vulnerable client libraries, noisy diffs, no upgrade path via a package manager.
- Fix approach: Reference CDN/npm-pinned builds or git submodules, keep only thin local shims in-repo, document the upgrade procedure.

**Unsynchronized static log accumulator in `Accsdb`:**
- Issue: `setLogs` appends to static `logsLock` string and rewrites the whole daily file on every lock event with no lock.
- Files: `Core/Middlewares/Accsdb.cs:304-320`
- Impact: Lost log lines and torn file writes under concurrent lock events.
- Fix approach: Guard with `lock`, or append with `File.AppendAllText` / a Serilog sink instead of read-modify-write.

## Known Bugs

**WAF `ipsAllow` never enforced (see Tech Debt above):**
- Symptoms: Configuring `WAF.ipsAllow` has no effect; requests from non-listed IPs still pass. `ipsDeny` may unexpectedly contain allow-list entries.
- Files: `Core/Middlewares/WAF.cs:84-114`
- Trigger: Set `ipsAllow` to a non-empty list in config and request from an outside IP.
- Workaround: None — use `whiteIps` exact-match list (`Core/Middlewares/WAF.cs:152`) until fixed.

**WAF and accsdb skip all checks for local/anonymous requests:**
- Symptoms: Any request flagged `IsLocalRequest` / `IsAnonymousRequest` (or `IsLocalIp` with `bypassLocalIP`) bypasses WAF rate limiting, country/ASN/IP rules, and the whole `accsdb` gate.
- Files: `Core/Middlewares/WAF.cs:148-156`, `Core/Middlewares/Accsdb.cs:101-105` (plus blanket `/proxy` bypass at `Core/Middlewares/Accsdb.cs:104-105`)
- Trigger: Request via localhost / trusted-proxy header that marks the request local, or any `/proxy*` URL for the accsdb bypass.
- Workaround: Ensure `KnownProxies` / forwarded-header config is correct so `IsLocalIp` is not spoofable; avoid relying on WAF alone for `/proxy*` abuse control.

**Fragile duration parsing in Transcoding status endpoint:**
- Issue: Chained `Split('.')[0].Split(',')[0]` on `ffprobe["format"].duration` assumes a specific format and throws/returns 0 on unexpected values.
- Files: `Modules/Transcoding/Controller.cs:209`
- Trigger: Media whose ffprobe duration is missing, `N/A`, or uses a locale decimal comma.
- Workaround: None; failure surfaces as zero-duration handling downstream.

## Security Considerations

**TLS certificate validation disabled across all outbound HTTP:**
- Risk: Man-in-the-middle on every upstream fetch (scrapers, proxies, module downloads, DLNA/TMDB/music relay).
- Files: `Shared/Services/HTTP/Http.cs:38-39,140,203` (`AlwaysAllowCertificate => true`), `Core/Middlewares/ProxyAPI.cs:77`, `Shared/Services/HTTP/FriendlyHttp.cs:83`, `Modules/Music/Services/Http/MusicHttp.cs:24`, `Modules/Music/Services/Playback/MusicStreamRelayService.cs:204,254`, `Modules/DLNA/Controller.cs:462`, `Modules/JacRed/Controllers/KinozalController.cs:219`, `Modules/JacRed/Controllers/RutrackerController.cs:400`, `Modules/JacRed/Controllers/AnimeLayerController.cs:164`, `Modules/JacRed/Controllers/TolokaController.cs:343`, `Modules/JacRed/Controllers/NNMClubController.cs:227`, `Modules/JacRed/Controllers/LostfilmController.cs:187`, `Modules/JacRed/Controllers/SelezenController.cs:164`, `Modules/OnlinePaid/Rezka/Controller.cs:384`, `Modules/OnlinePaid/iRemux/Controller.cs:110`
- Current mitigation: None observed — this is the default path, not an opt-in insecure flag.
- Recommendations: Default to real validation; add a per-host opt-out (config allow-list) only for known self-signed upstreams; pin the decision in logs when validation is skipped.

**Remote-code-execution-shaped module pipeline (repository → zip → compile → load):**
- Risk: `ModuleRepository` downloads archives over HTTP(S) with cert validation disabled, extracts with `ZipFile.ExtractToDirectory`, then `CSharpEval.Compilation` compiles arbitrary `.cs` from disk and loads the assembly into a collectible `AssemblyLoadContext`. A compromised `repository.yaml` source or MITM yields full server code execution. There is no signature/hash verification beyond a commit-SHA state file.
- Files: `Shared/Services/Module/ModuleRepository.cs:890-985` (download/extract/replace), `Shared/Services/CSharpEval.cs:116-282` (Roslyn compile + `AssemblyLoadContext` load), `Shared/Services/Module/ModuleRepository.cs:72,941,950-951` (destructive `Directory.Delete(destinationPath, true)` + recreate — non-atomic update)
- Current mitigation: Commit-SHA state tracking in `mods/.repository_state.json` / `module/.repository_state.json` (`Shared/Services/Module/ModuleRepository.cs:485-506`); manifest `enable`/`dynamic` merge preservation (`Shared/Services/Module/ModuleRepository.cs:997-1039`).
- Recommendations: Verify TLS; require hash/signature check of the archive before extract; extract to a temp dir and atomic-rename; sandbox compiled modules (limit references in `Shared/Services/CSharpEval.cs:187-231`); audit `mods/repository.yaml` / `module/repository.yaml` sources.

**Open-proxy surface with many anonymous endpoints:**
- Risk: Broad `[AllowAnonymous]` proxy endpoints relay arbitrary upstream URLs (`cub`, `tmdb`, CORS proxies, media proxy). Combined with the `/proxy` accsdb bypass, unauthenticated clients can burn upstream bandwidth and use the server as a generic fetch oracle (SSRF-adjacent).
- Files: `Core/Middlewares/Accsdb.cs:104-105`, `Modules/Proxy/CubProxy/Controller.cs:27,46,123`, `Modules/Proxy/TmdbProxy/Controller.cs:41`, `Modules/Proxy/CorsMedia/Controller.cs:20,34,46,57`, `Modules/Proxy/Corseu/Controller.cs:28,40,64`, `Modules/AdminPanel/AdminPanelController.cs:24`, `Modules/Transcoding/Controller.cs:42`, `Modules/DLNA/Controller.cs:188`, `Modules/WatchTogether/WatchTogetherController.cs:25,36`, `Core/Middlewares/ProxyAPI.cs:54-64`, `Core/Controllers/ApiController.cs:19,38,54,76,83,89,110`
- Current mitigation: `ProxyAPI` requires an encrypted `ProxyLink` token bound to IP (`Core/Middlewares/ProxyAPI.cs:54-56`); `showOrigUri` header is opt-in (`Core/Middlewares/ProxyAPI.cs:67-68`).
- Recommendations: Remove the `/proxy` accsdb exemption or scope it to exact playback paths; enforce per-IP/per-account rate limits on all anonymous proxy controllers; validate decrypted `servUri` scheme+host against an allow-list; log proxied host cardinality for abuse detection.

**Plaintext root-password cookie auth:**
- Risk: Admin/stats endpoints compare the `accspasswd` cookie directly to `CoreInit.rootPasswd` with `==` (no hashing, no constant-time compare), capped only by a 10-guess in-memory counter per IP that returns 404 when exceeded.
- Files: `Core/Middlewares/Accsdb.cs:60-78`
- Current mitigation: Per-IP guess counting in `IMemoryCache` (`Accsdb:auth:IP:{ip}`); 404 masking instead of 401.
- Recommendations: Hash the stored secret and compare in constant time; set `HttpOnly`/`Secure`/`SameSite` cookie flags at issuance; return 401/403 consistently; move the attempt counter to a distributed store if multi-instance.

**Regex evaluated per request from config (ReDoS surface):**
- Risk: `whitepattern`, `headersDeny` values, and every `limit_map.pattern` are compiled/evaluated per request with `Regex.IsMatch` and no timeout.
- Files: `Core/Middlewares/Accsdb.cs:107`, `Core/Middlewares/WAF.cs:298,339`, `Shared/Services/CSharpEval.cs:156` (syntax-path filter regex)
- Current mitigation: None observed.
- Recommendations: Precompile config regexes once on config reload with `RegexOptions.Compiled` and a `TimeSpan` match timeout; reject invalid patterns at load with a clear error.

**User-controlled proxy credentials and internal loopback with root secret:**
- Risk: Proxy `username:password@host` tuples flow through configs and Playwright page options; the Transcoding service calls its own `ffprobe` endpoint over loopback passing `CoreInit.rootPasswd` as the `lcrqpasswd` header value.
- Files: `Shared/Models/Base/ProxySettings.cs:16-19`, `Shared/Models/Browser/KeepopenPage.cs:25`, `Shared/PlaywrightCore/Chromium.cs:379-426`, `Shared/PlaywrightCore/Firefox.cs:229-276`, `Modules/Transcoding/Services/TranscodingService.cs:105`, `Shared/Models/Base/BaseSettings.cs:123,135`, `Shared/Models/AppConf/AccsConf.cs:11`
- Current mitigation: Not detected — values appear in memory/headers by design.
- Recommendations: Avoid logging credential-bearing structs; prefer `NetworkCredential`/`SecureString`-style handling, redact proxy auth in logs, and replace the loopback shared-secret call with Unix-socket/local-only auth or a signed short-lived token.

## Performance Bottlenecks

**Per-request regex scan over the whole WAF `limit_map`:**
- Problem: `MapLimited` linearly scans all configured path/pattern rules and runs `Regex.IsMatch` per rule on every request.
- Files: `Core/Middlewares/WAF.cs:328-346`
- Cause: Exact-match rules and patterns share one list; patterns compile on each call.
- Improvement path: Index exact paths in a dictionary; precompile patterns once at config load and short-circuit on first match.

**Single global Roslyn compile lock:**
- Problem: All dynamic module compilations serialize on `lockCompilationObj`, and `ModuleRepository.UpdateModules` holds a global `Monitor` guard.
- Files: `Shared/Services/CSharpEval.cs:113-118`, `Shared/Services/Module/ModuleRepository.cs:52-58`
- Cause: Correct for Roslyn/assembly-load safety, but module updates and first-hit compilations stall each other.
- Improvement path: Per-module locks keyed by module name + compile-once caching (the `(sumhash, assembly, alc, path)` cache in `Shared/Services/CSharpEval.cs:233-245` already exists — extend it so steady state never hits the lock).

**Unbounded in-memory connection/rate-limit maps (single-node only):**
- Problem: `RchClient.clients` / `rchIds` / `connectionsMsg`, `WAF.BruteForceByMinute`, `ProxyLink.links`, `ProxyManager.database`, and all `IMemoryCache` rate counters grow per connection/IP with cleanup that is periodic or absent.
- Files: `Shared/Services/HTTP/RchClient.cs:63,70,74,90,419`, `Core/Middlewares/WAF.cs:25-26,387-395`, `Shared/Services/ProxyLink.cs:24`, `Shared/Services/ProxyManager.cs:13-16`, `Core/Middlewares/Accsdb.cs:261-299`
- Cause: In-process dictionaries with minute-bucket or TTL cleanup; no size caps or eviction under burst.
- Improvement path: Add capacity caps + LRU/TTL eviction, expose counts as metrics, and move rate limiting to a distributed store when running more than one replica.

**Disk-backed HLS/file caches with no visible quota:**
- Problem: `CacheFileWatcher("hls")`, `HybridFileCache`, and `FileCache` accumulate files under `cache/`; Transcoding/ffmpeg produces segments per job.
- Files: `Core/Middlewares/ProxyAPI.cs:26-30`, `Shared/Services/Hybrid/HybridFileCache.cs:14`, `Shared/Services/FileCache.cs`, `Shared/Services/CacheFileWatcher.cs:27-38`, `Modules/Transcoding/Services/TranscodingService.cs`
- Cause: Retention is time/watcher-based, not size-based.
- Improvement path: Add max-bytes quotas per cache root with background janitor, and monitor disk usage as a first-class health signal.

**External `ffmpeg` process per transcode job:**
- Problem: Each job shells to an external `ffmpeg`/`ffprobe` binary resolved from config or `data/` fallback.
- Files: `Modules/Transcoding/Services/TranscodingService.cs:35-51,104-138,228`, `Modules/Transcoding/ModuleConf.cs:11`, `Modules/Transcoding/Controller.cs:209,285,403-405,494-500`
- Cause: Process spawn + loopback ffprobe round-trip per job.
- Improvement path: Cap concurrent jobs, reuse a probe cache keyed by source hash, enforce process timeouts/kill-tree, and validate `ffmpeg` path at startup with a clear error.

## Fragile Areas

**`Mp4BoxReader` fMP4 segment assembler:**
- Files: `Modules/GStreamer/Services/Mp4BoxReader.cs` (3289 lines)
- Why fragile: Hand-rolled box parsing (`styp`/`moof`/`traf`/`trun`/`mdat` constants at lines 57-77), intricate `IDisposable` chains for fragments/payloads/prefix/pending buffers (`:235-265,663,1362-1367,1442,2116-2127,3044-3087,3256-3265`). One off-by-one in box lengths corrupts A/V sync for every downstream HLS client.
- Safe modification: Add golden-file tests (input fragment → expected segment bytes) before touching parsers; keep changes to one box type per commit; run DLNA/GStreamer playback flows end-to-end.
- Test coverage: None — no test project found in the repo.

**`BaseController` shared base class:**
- Files: `Shared/Controllers/BaseController.cs` (1516 lines)
- Why fragile: Every module controller inherits lazy `hybridCache`/`memoryCache`/`requestInfo`/`BodyWriter`/`host` accessors (`:46-107`); a change to caching or body-writer behavior affects all endpoints at once. `memoryCache` throws when `HttpContext` is absent (`:63-68`), which breaks background reuse.
- Safe modification: Prefer composition (inject `IHybridCache`/`IMemoryCache`) for new code; never change accessor semantics without grepping all derived controllers (`Modules/*/Controller*.cs`, `Core/Controllers/*`, `SISI/Controllers/*`).
- Test coverage: None.

**`OnlineApi` / `SisiApi` plugin dispatch:**
- Files: `Online/OnlineApi.cs` (1055), `SISI/SisiApi.cs`, `Shared/Models/Module/Entrys/OnlineModuleEntry.cs:18-98`, `Shared/Models/Module/Entrys/SisiModuleEntry.cs:18-79`, `Shared/Services/Module/ModuleInvoke.cs`
- Why fragile: Reflection-based type discovery with `catch { continue; }` for broken types means a bad plugin silently disappears instead of failing loudly; event-hook chains (`EventListener.*`) let external modules override core results.
- Safe modification: Log skipped types with assembly-qualified names at `Warning`; add contract tests per plugin response shape before changing shared models in `Shared/Models/Online/*` and `Shared/Models/SISI/*`.
- Test coverage: None.

**Proxy streaming middlewares (`ProxyAPI` + `ProxyImg` + `ProxyAPI.M3u8`/`Dash`):**
- Files: `Core/Middlewares/ProxyAPI.cs` (355), `Core/Middlewares/ProxyAPI.M3u8.cs` (392), `Core/Middlewares/ProxyAPI.Dash.cs` (148), `Core/Middlewares/ProxyAPI.Utilities.cs`, `Core/Middlewares/ProxyImg.cs`
- Why fragile: Manual `Range` handling, redirect suppression (`AllowAutoRedirect = false`), cache-HIT file serving, and m3u8/mpd URL rewriting must stay byte-exact or players stall. The `/proxy-dash/` 32-char token prefix slicing (`ProxyAPI.cs:50-56`) is easy to break with routing changes.
- Safe modification: Keep token format and route prefixes frozen; add byte-level fixtures for rewritten playlists; test `Range`, redirect, and cache-HIT paths explicitly.
- Test coverage: None.

**`Zetflix`/`Rezka`/scraper controllers (anti-bot churn):**
- Files: `Modules/OnlineRUS/Zetflix/Controller.cs` (1898), `Modules/OnlinePaid/Rezka/Service.cs` (1043), `Modules/OnlinePaid/Rezka/Controller.cs`, `Modules/JacRed/Controllers/*`, `Shared/PlaywrightCore/*`
- Why fragile: Hard-coded user-agents/headers (`Shared/Services/HTTP/Http.cs:85-113`), per-tracker cert-bypass handlers, and Playwright keep-open page pools break whenever upstreams change bot defenses.
- Safe modification: Isolate upstream-specific logic per controller; never share header/cookie state across providers; expect frequent small fixes here.
- Test coverage: None.

## Scaling Limits

**In-memory rate limiting and brute-force tracking:**
- Current capacity: Single process; correctness depends on one `IMemoryCache` and static dictionaries.
- Limit: Adding a second replica doubles effective limits and splits brute-force counters; bursts can grow `BruteForceByMinute` and `RchClient` maps faster than the 1-minute cleanup drains them.
- Scaling path: Externalize counters (Redis/distributed cache), keep local cache as L1, and add caps + metrics on every static map listed in Performance Bottlenecks.

**Playwright browser page pools:**
- Current capacity: Bounded only by `pages_keepopen` dictionaries and upstream site tolerance.
- Limit: Each keep-open Chromium/Firefox page holds a full browser context; concurrent scrapes exhaust RAM/file descriptors.
- Scaling path: Cap pool size, idle-evict with `deferredDispose`, isolate scraping to dedicated nodes; files: `Shared/PlaywrightCore/Chromium.cs:24,379-456`, `Shared/PlaywrightCore/Firefox.cs:229-276`, `Shared/PlaywrightCore/PlaywrightBrowser.cs:78-131`.

**Single static `HttpClient` for module repository + per-request handler creation elsewhere:**
- Current capacity: `ModuleRepository.HttpClient` (60 s timeout) serializes update checks; hot paths create `HttpClientHandler`/`SocketsHttpHandler` per call in several places.
- Limit: Update stalls under slow registries; socket churn where handlers are newed per request.
- Scaling path: Use `IHttpClientFactory`-backed clients consistently (the codebase already registers named clients in `Core/Startup.cs:80-207`); keep one long-lived handler per upstream or use the factory's pooling. Files: `Shared/Services/Module/ModuleRepository.cs:40-50`, `Shared/Services/HTTP/FriendlyHttp.cs:76-193`, `Shared/Services/HTTP/Http.cs:136,199,1524`, `Core/Middlewares/ProxyAPI.cs:75`, `Modules/Music/Services/Playback/MusicStreamRelayService.cs:196-256`.

## Dependencies at Risk

**Vendored jQuery / player shims (`uppod.js`, `playerjs.js`):**
- Risk: Abandoned or outdated player libraries with known XSS/clickjacking history; no manifest to audit versions.
- Impact: Client-side compromise surface on Kinobase/LampaWeb widgets; duplicated 10k-line jQuery copies drift apart.
- Migration plan: Inventory versions, replace with maintained builds or remove dead players; deduplicate to one shared vendor copy. Files: `Modules/OnlineRUS/Kinobase/players/uppod.js`, `Modules/OnlineRUS/Kinobase/players/playerjs.js`, `Modules/LampaWeb/widgets/samsung/vender/jquery/jquery.js`, `Modules/LampaWeb/widgets/lg/app/vender/jquery/jquery.js`.

**External binaries (`ffmpeg`, Playwright browsers):**
- Risk: `ffmpeg` resolved from config/`data/`/PATH and Playwright browser downloads are environment-dependent; version skew breaks transcoding and scraping silently.
- Impact: Transcode failures and flaky tracker controllers after host upgrades.
- Migration plan: Pin versions, verify at startup (log `ffmpeg -version` and browser revision), vendor or containerize known-good builds. Files: `Modules/Transcoding/Services/TranscodingService.cs:49-51`, `Dockerfile`, `build.sh`, `build-docker.sh`.

## Missing Critical Features

**No automated test suite:**
- Problem: No `*.Tests.csproj`, no `Tests/` directory, no JS test runner detected. All verification is manual playback/click-through.
- Blocks: Confident fixes for the WAF bug, proxy rewrites, `Mp4BoxReader` changes, and any refactor of `BaseController`/`OnlineApi`.

**No secret management beyond `.env`-adjacent files:**
- Problem: Root password, proxy credentials, and module sources live in plain config/cookies; forbidden-secret hygiene depends on operator discipline (`.env*` presence noted but contents never inspected per policy).
- Blocks: Safe multi-operator deployments and auditability.

## Test Coverage Gaps

**Everything — no runner exists:**
- What's not tested: WAF allow/deny/rate-limit decisions, accsdb auth gates, proxy playlist rewriting, module compile/load, `Mp4BoxReader` output bytes, transcoding job lifecycle, scraper response mapping.
- Files: `Core/Middlewares/WAF.cs`, `Core/Middlewares/Accsdb.cs`, `Core/Middlewares/ProxyAPI*.cs`, `Shared/Services/CSharpEval.cs`, `Shared/Services/Module/ModuleRepository.cs`, `Modules/GStreamer/Services/Mp4BoxReader.cs`, `Modules/Transcoding/Services/TranscodingService.cs`, `Online/OnlineApi.cs`, `SISI/SisiApi.cs`
- Risk: The WAF allow-list bug above shipped undetected — representative of what else can hide without tests.
- Priority: High — start with WAF decision tests and `ProxyLink` round-trip tests (pure functions, no infra), then golden-file tests for m3u8/MPD rewriting and `Mp4BoxReader`.

---

*Concerns audit: 2026-09-18*
