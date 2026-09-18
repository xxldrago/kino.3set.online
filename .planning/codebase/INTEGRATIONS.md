# External Integrations

**Analysis Date:** 2026-09-18

## APIs & External Services

**Metadata (proxied, cached):**
- TMDB (api.themoviedb.org) - proxied + cached to Lampa clients to hide API keys
  - Implementation: `Modules/Proxy/TmdbProxy/Controller.cs` (`tmdbApiHost = "api.themoviedb.org"`, routes `tmdb/api.themoviedb.org/{*suffix}`, `tmdbproxy.js` plugin)
  - Config: `Modules/Proxy/TmdbProxy/ModuleConf.cs` (`cache_api`, `cache_img`, `proxyapi`, `proxyimg`)
  - Image CDN allowlist includes `image.tmdb.org` in `Shared/PlaywrightCore/PlaywrightBase.cs`
- CUB (`cub.best`) - default search/balancer backend
  - Config: `Shared/CoreInit.cs` (`cub = new CubConf { api_key, scheme=https, domain=cub.best, mirror=cub.best }`), schema `Shared/Models/AppConf/CubConf.cs`
  - Proxy: `Modules/Proxy/CubProxy/` (+ `cubProxy` in `config/base.conf: LampaWeb.initPlugins`)
- OMDb posters (`img.omdbapi.com`) - poster fallback by IMDb id
  - Implementation: `Shared/Models/Base/PosterApi.cs` (`?apikey={omdbapi_key}&i={imdb}`)
  - Config: `Shared/CoreInit.cs: omdbapi_key`, `Shared/Models/Base/PosterApiConf.cs`
- AniLibria API (`api.anilibria.tv/v2/searchTitles`) - anime catalog source
  - Implementation: `Modules/JacRed/Controllers/AniLibriaController.cs`

**Paid/partner online sources (each is a `Modules/OnlinePaid/*` plugin with own `ModuleConf` + `Controller.cs` + `Service.cs`):**
- KinoPub (`api.srvkp.com` default; alternates documented in `Modules/OnlinePaid/KinoPub/ModInit.cs`) - OAuth2 device flow (`/oauth2/device`, `/v1/items/*`, `/v1/device/notify`)
  - Auth: user `token`/`tokens[]` in `init.conf` (`Modules/OnlinePaid/KinoPub/ModuleConf.cs`); activation helper at route `lite/kinopubpro` in `Modules/OnlinePaid/KinoPub/Controller.cs`
- Alloha (`api.alloha.tv`) - torrent search fallback used by JacRed v1 API
  - Implementation: `Modules/JacRed/ApiController.cs` (`Http.Get<JObject>("https://api.alloha.tv/?token=...")`)
- Filmix, Rezka, VoKino, IptvOnline, GetsTV, iRemux, SakhTV - see `Modules/OnlinePaid/*/ModInit.cs` + `ModuleConf.cs` for per-provider hosts/keys. Add new providers as a new `Modules/OnlinePaid/<Name>/` plugin; never hardcode provider hosts in `Shared/`.

**Torrent search (JacRed subsystem):**
- Built-in tracker scrapers - ~20 controllers in `Modules/JacRed/Controllers/` (e.g. `AnifilmController.cs`, `AniLibriaController.cs`, `BigFanGroup.cs`, `SelezenController.cs`, `TorrentByController.cs`) using `Shared/Services/HTTP/Http.cs` + `HtmlAgilityPack`
- External JacRed in `webapi` mode - delegate search to another JacRed instance
  - Config: `Modules/JacRed/Models/JacRedConf.cs` (`webApiHost`, `webApiKey`), default host in `Modules/JacRed/ModInit.cs`
  - Engine: `Modules/JacRed/Engine/WebApi.cs`
- RED sync API - incremental torrent DB sync (`/sync/fdb/torrents?time=`)
  - Engine: `Modules/JacRed/Engine/SyncCron.cs` (`ModInit.conf.Red.syncapi`), state in `cache/jacred/lastsync.txt`, `cache/jacred/masterDb*.bz`
- TorrServer release check - `https://api.github.com/repos/YouROK/TorrServer/releases/latest` in `Modules/TorrServer/ModInit.cs`
- GitHub module registry - `https://api.github.com/repos/{owner}/{name}[/branches|/contents]`, `https://codeload.github.com/...` in `Shared/Services/Module/ModuleRepository.cs`

**Scraping / browser automation:**
- Google Chrome (system) + Xvfb - driven via Playwright; installed in `Dockerfile` runner (`google-chrome-stable` → `/usr/bin/chromium` symlink), configured via `init.conf: chromium.executablePath` (see `config/example.init.conf`)
- Playwright Chromium (default, `enable: true`) + Firefox (opt-in, `enable: false`) - see `Shared/CoreInit.cs: chromium/firefox`, `Shared/PlaywrightCore/Chromium.cs`, `Shared/PlaywrightCore/Firefox.cs`, `Shared/PlaywrightCore/PlaywrightBrowser.cs`, `Shared/PlaywrightCore/PlaywrightBase.cs`
- FFmpeg + FFprobe binaries - downloaded at Docker build time into `data/` (`Dockerfile`), used by `Modules/Transcoding/` and media probing

**Media/transcode:**
- GStreamer system plugins (`gstreamer1.0-*` in `Dockerfile`) + .NET bindings (`GirCore.Gst-*` in `Modules/GStreamer/GStreamer.csproj`, native scripts in `Modules/GStreamer/native/`)
- DLNA serving - `Modules/DLNA/` (torrent parsing via `MonoTorrent`/`BencodeNET`)
- YouTube extraction - `YoutubeExplode 6.6.2` (`Shared/Shared.csproj`)

**Messaging:**
- Telegram Bot API - `Telegram.Bot 22.4.4`, isolated to `Modules/Community/TelegramAuthBot/` (account auth) and `Modules/Tg-notify.bot/` (notifications). Bot tokens live in those modules' `init.conf` sections, not in `Shared/`.

## Data Storage

**Databases:**
- SQLite via EF Core (only SQL engine; no Postgres/MySQL/MSSQL detected)
  - Playwright route cache: `Shared/Models/SQL/PlaywrightContext.cs` (`UseSqlite`, shared-cache connection string)
  - Telemetry request logs: `Modules/Telemetry/*.cs` + `Microsoft.EntityFrameworkCore.Sqlite` ref in `Modules/Telemetry/Telemetry.csproj`
  - Client: `Microsoft.EntityFrameworkCore.Sqlite 10.0.7` + `SQLitePCLRaw.bundle_e_sqlite3 2.1.12`
  - Files live under `database/` (publish-excluded from compile in `Core/Core.csproj`, persisted via compose volume `lampac-docker/database:/lampac/database` in `docker-compose.yaml`)
- IMDb→Kinopoisk static map: `Core/data/externalids.json` (bundled lookup, not a live API)

**File Storage:**
- Local filesystem only (no S3/GCS/Azure Blob detected)
  - `cache/` - HTTP/file hybrid cache, Playwright cache, module compile cache (`cache/module/` managed in `Core/Startup.cs`), JacRed FDB (`cache/jacred/fdb/`)
  - `database/` - SQLite files (see above)
  - `logs/` - Serilog file sink output (`Core/Program.cs`)
  - `Core/wwwroot/` + `Core/plugins/` + `Core/data/` (FFmpeg binaries, `kodik.json`, `kinoukr.json`, `externalids.json`) - shipped via `Core/Core.csproj` publish content rules

**Caching:**
- No Redis/Memcached/external cache. Use the in-process stack:
  - `IMemoryCache` (`services.AddMemoryCache` in `Core/Startup.cs`, distributed via `HybridCache`/`HybridFileCache`/`ProxyManager.Configure(memory)`)
  - `Shared/Services/Hybrid/HybridCache.cs` + `HybridFileCache.cs` - respect `CoreInit.cache = { type: "fdb"|"mem", extend, memExtend }` in `Shared/CoreInit.cs`
  - `Staticache` middleware - `Core/Middlewares/Staticache.cs` + `StaticacheWriter.cs`, per-endpoint `[Staticache(...)]` attributes (e.g. `Modules/Proxy/TmdbProxy/Controller.cs`)
  - Per-module `InvokeCache`/`InvokeCacheResult` helpers for online sources (see `Modules/OnlinePaid/KinoPub/Controller.cs`)

## Authentication & Identity

**Auth Provider:**
- Custom `accsdb` (file-backed user store, enabled by default)
  - Implementation: `Shared/Models/AppConf/AccsConf.cs` (`RefreshUsers`, `findUser(token)`, hourly/daily rate limits `maxip_hour/maxrequest_hour/maxlock_day/blocked_hour`)
  - Enforcement: `Core/Middlewares/Accsdb.cs` (`UseAccsdb` in `Core/Startup.cs`), defaults in `Shared/CoreInit.cs: accsdb`
  - Root password: `passwd` file (`Shared/CoreInit.cs: rootPasswd`, `docker-compose.yaml` volume `./lampac-docker/config/passwd:/lampac/passwd`)
- Request validation toggles: `BaseModule.ValidateRequest` / `ValidateIdentity` / `BlockedBots` (`Shared/Models/AppConf/BaseModule.cs`, `Core/Middlewares/BaseMod.cs`, `Core/Middlewares/WAF.cs`)
- No ASP.NET Identity / JWT bearer / OAuth server of its own. KinoPub device-code OAuth above is outbound-only (Lampac acts as client).

## Monitoring & Observability

**Error Tracking:**
- None external (no Sentry/Datadog/AppInsights SDKs detected)

**Logs:**
- Serilog to console + rolling files. Bootstrap in `Core/Program.cs` (`LoggerConfiguration`, `MinimumLevel.Error/Fatal` by `init.serilog` flag); `Serilog.AspNetCore` + `Serilog.Sinks.File` in `Shared/Shared.csproj`
- Global exception handler middleware in `Core/Startup.cs` (`UseExceptionHandler`, target `console|file|none` via `CoreInit.exceptionHandlerLogTarget/exceptionHandlerLogFile`)
- Request telemetry (internal): `Modules/Telemetry/` (SQLite-backed `api/stats|logs|chart|tops|user|ip|settings|balancer|export` endpoints in `Modules/Telemetry/Controllers/TelemetryController.cs`, collection in `Modules/Telemetry/RequestListener.cs`), `Core/Controllers/OpenStatController.cs` + `Core/Middlewares/ResponseAvgStatistics.cs` gated by `openstat.enable` (`config/example.init.conf`), admin UI in `Modules/WebLog/` and `Modules/AdminPanel/`

## CI/CD & Deployment

**Hosting:**
- Self-hosted: Docker (`ghcr.io/lampac-nextgen/lampac`), systemd (`install.sh` → `/opt/lampac` + unit `lampac.service`), or Helm (`charts/lampac`)
- Port `9118` default (`Shared/CoreInit.cs`, `Dockerfile: EXPOSE 9118`, `docker-compose.yaml: 9118:9118`); dev compose uses host port `29118` (`docker-compose.dev.yaml`, `Makefile: dev-setup`)
- Reverse-proxy aware: `ForwardedHeaders XForwardedFor|XForwardedProto` + `KnownProxies` (RFC1918 defaults) in `Core/Startup.cs`; `listen.frontend = cloudflare|nginx` in `Shared/Models/AppConf/ListenConf.cs`

**CI Pipeline:**
- GitHub Actions (see `.github/workflows/`): `build.yml` → `reusable-extract-version.yml` + `reusable-build.yml` (`dotnet format --verify-no-changes` + `dotnet build`, SDK `10.0.x`) + `reusable-docker-build.yml` (multi-arch push to GHCR with SBOM/provenance) + `reusable-upload-release-assets.yml` (attaches `lampac-nextgen.zip` on tags)
- Helpers: `format-code.yml`, `test-build.yml`, `release.yml`, `pages.yml` (docs `site/`), `stale.yml`; `make check` mirrors CI locally; Dependabot covers nuget/npm/docker/github-actions (`.github/dependabot.yml`)

## Environment Configuration

**Required env vars:**
- None required for the app itself. Configuration is file-based (`init.conf`/`init.yaml`), not env-based. Do not read secrets from environment without updating `Shared/CoreInit.cs` + `config/example.init.conf`.
- Build/deploy-only vars (safe to document, no secrets):
  - `OUTPUT`, `CONFIG`, `RUNTIME_ID` - `build.sh` / `Makefile` publish knobs
  - `IMAGE_NAME`, `TAG`, `PLATFORM`, `PUSH`, `NO_CACHE`, `EXPORT_TAR` - `Makefile` docker targets
  - `LAMPAC_INSTALL_ROOT`, `LAMPAC_USER`, `LAMPAC_DOTNET_ROOT/CHANNEL`, `LAMPAC_PORT`, `LAMPAC_GITHUB_REPO` - `install.sh`
  - `DOTNET_*` (`DOTNET_ROOT`, `DOTNET_CLI_TELEMETRY_OPTOUT=1`, `DOTNET_RUNNING_IN_CONTAINER=true`) - set in `Dockerfile`

**Secrets location:**
- `init.conf` (+ `init.yaml`) at app root - all API keys/tokens (`cub.api_key`, `omdbapi_key`, `KinoPub.token/tokens`, `JacRed.apikey/webApiKey`, Telegram bot tokens, `overrideResponse` rules). Template: `config/example.init.conf` / `config/example.init.yaml`; live files are gitignored - note existence only, never commit values.
- `passwd` file at app root - root password (see `docker-compose.yaml` header comments)
- `UserSecretsId 7a9d4585-...` declared in `Core/Core.csproj` for local dev only; no committed secret values detected
- Forbidden: never read or quote `.env*`, `*secret*`, `*credential*`, `*.pem/*.key`, `serviceAccountKey.json` if encountered; note existence only

## Webhooks & Callbacks

**Incoming:**
- Module webhooks mounted dynamically via `Core/Startup.cs` (`UseModule`/`UseModuleAsync`, `LoadedModule`): JacRed compatible APIs `GET /api/v1.0/torrents`, `/api/v1.0/conf`, `/api/v2.0/indexers/all/results`, `/api/v2.0/indexers/{status}/results` (`Modules/JacRed/ApiController.cs`); Telemetry `api/*` (`Modules/Telemetry/Controllers/TelemetryController.cs`); RCH realtime endpoints (`Core/Controllers/RchApiEndpoints.cs`, `endpoints.MapRchApi()`); WebSocket `/nws` (`Core/Services/NativeWebSocket.cs`, `RchClient.Nws` in `Core/Program.cs`)
- No generic inbound webhook receiver; each callback is module-specific. Add new inbound callbacks as controller routes inside the owning `Modules/<Name>/` plugin.

**Outgoing:**
- Upstream HTTP via `Shared/Services/HTTP/Http.cs` (`Http.Get/Post/BaseGet/BasePost/BaseGetReaderAsync/BasePostReaderAsync`) backed by named `IHttpClientFactory` clients (`proxy`, `proxyRedirect`, `proxyimg`, `base`, `http2`, `http3` + `NoRedirect` variants in `Core/Startup.cs`) with Brotli/Gzip/Deflate, pooled sockets, and proxy rotation via `Shared/Services/ProxyManager.cs` + `ProxySettings/globalproxy` (`Shared/CoreInit.cs`)
- Telegram notifications (`Modules/Tg-notify.bot/`), JacRed RED sync pulls (`Modules/JacRed/Engine/SyncCron.cs`), GitHub release/registry pulls (`Modules/TorrServer/ModInit.cs`, `Shared/Services/Module/ModuleRepository.cs`), KinoPub/Alloha/AniLibria API calls (above)
- Proxy-out media: `/proxy/...`, `/proxy-dash/...`, `/proxyimg` middlewares (`Core/Middlewares/ProxyAPI*.cs`, `ProxyImg.cs`) with buffering limits from `CoreInit.serverproxy` (`buffering.bytes`, `maxlength_m3u/ts`, `cache_hls`)

---
*Integration audit: 2026-09-18*
