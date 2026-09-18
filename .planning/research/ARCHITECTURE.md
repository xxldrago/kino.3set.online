# Architecture Research: Lampac Config / Auth / Notify

**Domain:** Lampac NextGen modular monolith — module configuration, dual auth (accsdb + Telegram), Tg-notify subscriptions
**Researched:** 2026-09-18
**Confidence:** HIGH (verified against repo source + official docs; cross-checked)

## Standard Architecture

### System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    CONFIG LAYER (file-driven)                    │
│  ┌──────────────┐  ┌──────────────┐  ┌────────────────────────┐  │
│  │  base.conf   │  │  init.conf   │  │ init.yaml (overlay)    │  │
│  │ (defaults)   │→ │ (overrides,  │→ │ (optional, populated   │  │
│  │ config/      │  │  ./init.conf │  │  onto same CoreInit)   │  │
│  └──────────────┘  └──────────────┘  └────────────────────────┘  │
│       ↓ ModuleInvoke.DeserializeInit   ↓ 1-sec watcher →         │
│       ┌──────────────────────────────────────────────────┐      │
│       │ Shared.CoreInit.conf (+ CoreInit.modules registry)│      │
│       │ ModuleInvoke.Init(section, defaults) per module   │      │
│       │ EventListener.UpdateInitFile → hot-reload modules │      │
│       └──────────────────────────────────────────────────┘      │
├─────────────────────────────────────────────────────────────────┤
│              HOST PIPELINE (Core/Startup.cs Configure)           │
│  BaseMod → ModHeaders → RequestInfo → Staticache → Module(pre) →│
│  ProxyAPI/ProxyIMG branches → StaticFiles → WAF → Authorization │
│  → Accsdb → Module(post) → OverrideResponse → RateLimiter →     │
│  StaticacheWriter → MapControllers + MapRchApi                   │
├─────────────────────────────────────────────────────────────────┤
│  ┌──────────────────┐  ┌──────────────────┐  ┌────────────────┐ │
│  │ AUTH SUBSYSTEM   │  │ CLIENT SHELL     │  │ NOTIFY SUBSYSTEM│ │
│  │ TelegramAuth     │  │ LampaWeb         │  │ Tg-notify.bot  │ │
│  │ /tg/auth/* API   │  │ lampainit.js +   │  │ /api/tg/* API  │ │
│  │ AccsdbUidSync →  │  │ telegram_auth_   │  │ tg-notify.js   │ │
│  │ users.json rows  │  │ gate.js overlay  │  │ CheckAll timer │ │
│  │ TelegramAuthBot  │  │ customPlugins    │  │ subs/users.json│ │
│  │ (polling bot #1) │  │ /testaccsdb probe│  │ (polling bot #2)│ │
│  └────────┬─────────┘  └────────┬─────────┘  └───────┬────────┘ │
├───────────┴─────────────────────┴────────────────────┴──────────┤
│  SHARED KERNEL: RequestModel+AccsUser, WAF limits, HybridCache   │
│  STORE: users.json (identity) · database/tgnotify/*.json (subs) │
│  EXTERNAL: Telegram Bot API · TMDB/Trakt/KP APIs · self-loop     │
│  http://127.0.0.1:9118/lite/* + /externalids                     │
└─────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Typical Implementation |
|-----------|----------------|------------------------|
| `base.conf` + `init.conf` | Defaults vs operator overrides; only `init.conf` is edited | `config/base.conf` (repo) merged under `./init.conf` (runtime, gitignored) via `ModuleInvoke.DeserializeInit` |
| `CoreInit` singleton + watcher | Global config object, `Host()` URL builder, module registry, 1-sec hot-reload | `Shared/CoreInit.cs` (static ctor + `ThreadPool` watcher → `EventListener.UpdateInitFile`) |
| `ModuleInvoke.Init(section, defaults)` | Per-section merge: code defaults ← base.conf ← init.conf | `Shared/Services/Module/ModuleInvoke.cs:10`; every `ModInit` calls it with a defaults object |
| `BaseModule.SkipModules` / `LoadModules` | Startup module filter; decides what compiles/loads | `config/base.conf` default skips Catalog/Tracks/…/TelegramAuth/TelegramAuthBot; `init.conf` must remove names to enable |
| `Accsdb` middleware | Identity gate: resolves `user_uid`→`AccsUser`, returns `{accsdb:true}` JSON or 404 for static assets | `Core/Middlewares/Accsdb.cs`; runs AFTER `UseAuthorization`, BEFORE post module hooks |
| `TelegramAuth` module | Device/user store + `/tg/auth/*` HTTP API; forces `accsdb.enable=true` when enabled | `Modules/Community/TelegramAuth/` (`ModInit.cs:51-52`, `Controllers/TelegramAuthController.cs`, `Services/TelegramAuthStore*.cs`) |
| `AccsdbUidSync` | Bridge: writes one `users.json` row per bound device UID (`id=deviceUid`, `params.telegram_id`) | `Modules/Community/TelegramAuth/Services/AccsdbUidSync.cs` (file-locked read-modify-write) |
| `TelegramAuthBot` module | Long-polling auth bot (bot #1): `/start link_{uid}`, admin `/users` etc., calls back via mutations API | `Modules/Community/TelegramAuthBot/` (`ModInit.cs`, `Services/TelegramAuthBotHostedService.cs`, `Services/LampacTelegramAuthHttpClient.cs`); needs `IModuleConfigure` to register hosted service |
| `mutations_api_secret` | Shared secret between the two Telegram modules; guards `bind/complete` + bot admin reads | `X-TelegramAuth-Mutations-Secret` header (`TelegramAuthController.cs:22,462-472`); MUST match, non-empty in prod |
| `LampaWeb` + Auth Gate | Serves Lampa client; injects `deny.js` (password) OR `telegram_auth_gate.js` overlay into `lampainit.js` | `Modules/LampaWeb/` (`Controllers/ApiController.cs:716-738,892-906`, `LampaPluginBuilder.cs`, `plugins/telegram_auth_gate.js`) |
| `Tg-notify.bot` module | Polling notify bot (bot #2): subscriptions, `CheckAll` timer, `/api/tg/*` API, serves `tg-notify.js` | `Modules/Tg-notify.bot/` (`ModInit.cs`, `Controllers/TgNotifyController.cs`, `tg-notify.js`, `Models/TelegramBotConf.cs`) |
| `tg-notify.js` plugin | Lampa UI: voice picker, subscribe calls, «TG Подписки» tab | Served at `GET /tg-notify.js` with `{localhost}` substitution; registered via `LampaWeb.customPlugins` |
| WAF middleware | Rate limiting incl. per-module `limit_map` injection (`^/tg/auth`, `^/(extensions|testaccsdb|msx/)`) | `Core/Middlewares/WAF.cs`; TelegramAuth/LampaWeb prepend their limits into `CoreInit.conf.WAF.limit_map` at load |

## Recommended Project Structure

No new source tree is needed — this milestone is **configuration-only**. The "structure" is the set of files the operator creates/edits next to the running app:

```
<app root, next to Core.dll>            # Docker: mounted volume /lampac
├── init.conf                            # THE deliverable: all 14 module sections +
│                                        # accsdb + TelegramAuth + TelegramAuthBot +
│                                        # TelegramBot + LampaWeb gate + WAF
├── users.json                           # accsdb placeholder rows (login/password)
├── passwd                               # root password file (never commit)
└── mods/                                # runtime module overrides (enable:true copies)
    ├── Music/manifest.json              # enable:false in repo → true here
    ├── AdminPanel/manifest.json         # same
    └── DatabaseEditor/manifest.json     # same

repo (untouched):
├── config/base.conf                     # read-only defaults reference
├── config/example.init.conf             # minimal skeleton reference
└── Modules/{Community/TelegramAuth, Community/TelegramAuthBot,
             Tg-notify.bot, LampaWeb}/   # source of defaults + merge examples
```

### Structure Rationale

- **`init.conf` only, never patch in-image manifests:** docs mandate `ModuleInvoke.Init` overlay; built-in `manifest.json` copies inside the image are not editable at runtime. The three repo-disabled UI modules (Music/AdminPanel/DatabaseEditor) are enabled via `mods/` copies with `"enable": true`.
- **`mods/` vs `module/`:** `Core/Startup.cs` scans both hot-deploy folders; use `mods/` (documented path for override copies).
- **Secrets as placeholders + guide:** `bot_token`, `tmdb_api_key`, `mutations_api_secret` live in `init.conf` sections; template ships placeholders, real values are operator-supplied (never committed).

## Architectural Patterns

### Pattern 1: Section-merge configuration (`ModuleInvoke.Init`)

**What:** Each module declares its full defaults object in `ModInit`; `ModuleInvoke.Init("SectionName", defaults)` overlays `base.conf` → `init.conf` on top and returns the merged result.
**When to use:** Every `init.conf` section in this milestone (all 14 modules + `TelegramAuth` + `TelegramAuthBot` + `TelegramBot` + `LampaWeb` + `accsdb` + `WAF` + `BaseModule.SkipModules`).
**Trade-offs:** Pro — minimal `init.conf` (unset keys fall back to `base.conf`); hot-reloadable. Con — silent typos: a misspelled section name is ignored and defaults apply; verify with `current.conf` dump after boot.

### Pattern 2: Hot-reload via `EventListener.UpdateInitFile`

**What:** `CoreInit`'s 1-sec watcher re-deserializes on `init.conf`/`init.yaml` mtime change, calls `conf.accsdb.RefreshUsers()`, then invokes every subscriber. Each `ModInit` re-runs its `UpdateConfFromInit`/`SyncConfFromInit`.
**When to use:** Tuning module knobs (intervals, keys, plugin lists) without restart.
**Trade-offs:** Pro — fast iteration. Con — listener/port/module-set/startup-service changes still need a restart; verify "loaded module" log lines after restart, not just watcher silence.

### Pattern 3: UID-as-identity bridge (Telegram ↔ accsdb)

**What:** The Lampa client's `lampac_unic_id` (localStorage) is the join key across three systems: gate polls `/tg/auth/status?uid=`, bot binds it via `/start link_{uid}` → `bind/complete`, and `AccsdbUidSync` materializes it as a `users.json` row (`id=deviceUid`, `params={telegram_id, telegram_username}`) so the `Accsdb` middleware passes.
**When to use:** The whole dual-auth design depends on it.
**Trade-offs:** Pro — no password needed for Telegram users; per-device revocation (`device/unbind` → `AccsdbUidSync.RemoveUid`). Con — file-locked JSON read-modify-write; fine for personal VPS, not for hundreds of concurrent binds.

### Pattern 4: `{localhost}`-templated plugin injection

**What:** JS plugins ship with a `{localhost}` placeholder; the serving controller replaces it with the real host (`BaseController.host`). `LampaPluginBuilder` assembles `initPlugins` + `customPlugins` (`status:1` only) into `lampainit.js`/`on.js`.
**When to use:** Registering `{localhost}/tg-notify.js` in `LampaWeb.customPlugins`; the gate script's `{botUsername}`/`{serviceName}` substitution works the same way.
**Trade-offs:** Pro — one config works behind any host/reverse proxy. Con — never register the gate script in BOTH `telegramAuthGate` flag AND `customPlugins` (docs warn: double `/testaccsdb` polling).

### Pattern 5: Self-loop balancer polling (Tg-notify → own Lampac)

**What:** `CheckAll` does not scrape upstreams directly for voices; it calls back into its own Lampac (`lampac_host/lite/mirage`, `/lite/collaps`, `/externalids`) with `rjson=true`, then fans out to Trakt/TMDB for episode metadata.
**When to use:** Voice-availability checks and `tmdb→kp_id` resolution.
**Trade-offs:** Pro — reuses proxy/RCH/auth/cache stack. Con — creates an ordering constraint: if `accsdb.enable=true`, the self-loop needs `TelegramBot.lampac_token` set to a valid UID or balancer calls return `{accsdb:true}` and checks silently find nothing.

## Data Flow

### Flow 1 — Config load & module enablement

```
Docker start → Core/Program.cs loads CoreInit.conf
  → DeserializeInit: base.conf + init.conf merged
  → Core/Startup.cs LoadModules: SkipModules filter (remove Sync/TimeCode/
    TelegramAuth/TelegramAuthBot/Tg-notify.bot names to enable)
  → Roslyn compile per manifest (mods/ copies win) → "loaded module" log
  → each ModInit.Loaded → ModuleInvoke.Init(section, defaults)
  → EventListener.UpdateInitFile subscriptions registered
  → WAF limit_map prepended (^/tg/auth, ^/(extensions|testaccsdb|msx/))
```

### Flow 2 — Auth Gate (first-visit Telegram login)

```
/ (LampaWeb.Index) → lampainit.js (gate OR deny.js injected, accsdb.enable-gated)
  → client GET /testaccsdb?account_email=&uid={lampac_unic_id}&token=
  → Accsdb middleware: unknown uid → {accsdb:true, msg} JSON
  → telegram_auth_gate.js overlay (UID + t.me/{botUsername}?start={uid} + QR)
  → user opens bot → TelegramAuthBot polling receives /start link_{uid}
  → bot POST /tg/auth/bind/complete {uid, telegramId} + mutations-secret header
  → TelegramAuthStore.BindDevice → AccsdbUidSync.UpsertTelegramDevice → users.json
  → gate poll GET /tg/auth/status?uid= → {authorized:true}
  → overlay success → reload → Accsdb passes (user found, not banned/expired)
```

Gate activation requires ALL of `accsdb.enable=true` + `telegramAuthGate.enabled=true` + non-empty `botUsername`; otherwise silent fallback to `deny.js` (`ApiController.cs:716-738`).

### Flow 3 — UID sync into accsdb (the join)

```
BindDevice(request) → TelegramAuthStore (devices/users under data_dir)
  → AccsdbUidSync.BuildAccsUserForDevice: group from accs.group or
    role→(accsdb_sync_group_admin=100 | accsdb_sync_group_user=0),
    params.telegram_id/telegram_username, comment "telegram:{id} @{user}"
  → users.json row keyed id=deviceUid (+ids[] aliases)
  → next request: RequestInfo resolves user_uid → Accsdb middleware allows
Unbind/reactivate → RemoveUid strips id + ids[] entries
```

### Flow 4 — Tg-notify subscribe & notify loop

```
Lampa card → tg-notify.js → POST /api/tg/subscribe {tmdb_id,title,voice,
  season,episode,mirage_orid,collaps_orid,kp_id} (auth: requestInfo.user_uid)
  → subscriptions.json (keyed tmdb_id) + users.json {chat_id ↔ lampac_uid}
    via /start link_{uid} deep-link
Timer (first run +2 min, then check_interval_minutes):
  CheckAll → per tv-sub:
    1. new episodes: Trakt (if trakt_client_id) else TMDB (needs tmdb_api_key)
    2. voices (if sub.voice set): Mirage + Collaps + RHS + VideoHub in parallel
       via lampac_host self-loop (+lampac_token when accsdb on);
       kp_id resolved once via /externalids, cached in sub (KP API fallback)
    3. Bot.SendMessage/SendPhoto (TMDB still_path) on advance;
       last_season/last_episode/last_voice_episode persisted to subscriptions.json
```

### Key data flows (summary)

1. **Config → runtime:** `init.conf` → `CoreInit.conf` → `ModuleInvoke.Init` per section → `current.conf` dump + `database/backup/init/` snapshot.
2. **Telegram identity → accsdb:** bot event → mutations API → store → `users.json` row → middleware pass.
3. **Client gating:** `/testaccsdb` probe → gate overlay → status poll → unlock (all client-side except the two JSON endpoints).
4. **Notify loop:** Lampa plugin → `/api/tg/*` → JSON files → timer → self-loop balancer checks + TMDB/Trakt → Telegram send.

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|--------------------------|
| 1 user (this milestone, personal VPS) | Monolith as-is; `lowMemoryMode:true`, default pools; no changes needed |
| ≤10 users (docs threshold) | Keep defaults; WAF on; watch `maxip_hour/maxrequest_hour` accsdb locks |
| 10+ users | Raise pool buffers (remove the low-memory block), tune `check_interval_minutes` up (notify fan-out is O(subs × sources)), consider separate notify bot rate budget |

### Scaling Priorities

1. **First bottleneck:** Tg-notify `CheckAll` — sequential per-sub loop with +500 ms delays and parallel voice fan-out; at many subs the hourly sweep exceeds the interval. Fix: raise interval, trim voice sources.
2. **Second bottleneck:** `users.json` file-locked writes under concurrent binds/unbinds. Fix: not needed at personal scale; stagger device activations.

## Anti-Patterns

### Anti-Pattern 1: Editing built-in manifests instead of `mods/` + `init.conf`

**What people do:** Flip `"enable"` inside `Modules/*/*/manifest.json` in the image/repo.
**Why it's wrong:** Image copies are not the runtime source of truth; changes vanish on rebuild and violate the docs-mandated overlay flow.
**Do this instead:** `mods/` copies with `"enable": true` + section in `init.conf` + remove name from `SkipModules`.

### Anti-Pattern 2: Reusing one Telegram token for both bots

**What people do:** Paste the same `bot_token` into `TelegramAuthBot` and `TelegramBot`.
**Why it's wrong:** Both modules run independent `GetUpdates` long-polling loops (`TelegramAuthBotHostedService`, `ModInit.HandleUpdates`); two pollers on one token steal updates from each other — auth codes and notify commands go missing randomly.
**Do this instead:** Two bots via @BotFather (e.g. `kino3set_bot` for auth gate + a second bot for notify), one token per section.

### Anti-Pattern 3: Mismatched or empty `mutations_api_secret`

**What people do:** Set the secret in only one of the two sections, or leave both empty in prod.
**Why it's wrong:** `bind/complete` and bot admin reads compare against `TelegramAuth.mutations_api_secret`; mismatch → bot can never complete binds (silent pending forever); empty → anyone on the network can bind devices.
**Do this instead:** Generate once (e.g. `openssl rand -hex 32`), paste identical value in both sections.

### Anti-Pattern 4: Enabling accsdb without `lampac_token` for Tg-notify

**What people do:** Turn on `accsdb.enable` + gate, forget `TelegramBot.lampac_token`.
**Why it's wrong:** The notify self-loop (`/lite/mirage`, `/lite/collaps`, `/externalids`) hits its own accsdb wall and returns `{accsdb:true}`; voice checks silently report "no new episodes".
**Do this instead:** Create a service UID in `users.json` and set it as `TelegramBot.lampac_token` (same step as accsdb placeholders — order matters).

### Anti-Pattern 5: Double-registering the gate + caching auth responses

**What people do:** Add `telegram_auth_gate.js` to `customPlugins` while the `telegramAuthGate` flag is on; or leave `Staticache` enabled on `/tg/auth/status`-adjacent custom endpoints.
**Why it's wrong:** Double `/testaccsdb` polling + stale cached `authorized:false` responses lock users on the overlay.
**Do this instead:** Flag OR plugin, never both; auth-sensitive JSON uses `SetHeadersNoCache()` / `StatiCacheDisabled` (as `TelegramAuthGate()` and `PrivateInit()` already do).

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| Telegram Bot API (auth bot) | Long polling (`Telegram.Bot 22.4.4`, `GetUpdates` timeout 30s) + `SetMyCommands` absent (auth UX is link-code, not commands) | Token in `TelegramAuthBot.bot_token`; `lampac_base_url` must reach the API controller (default `http://127.0.0.1:9118`); empty token → warn + no polling, server keeps running |
| Telegram Bot API (notify bot) | Long polling + `SetMyCommands` (/list /check /help /unlink) + `SendMessage/SendPhoto` | Separate token in `TelegramBot.bot_token`; `YOUR_BOT_TOKEN` placeholder = disabled with console hint |
| TMDB API v3 | Direct HTTPS from notify module (`api.themoviedb.org/3/tv/...`, `image.tmdb.org` stills), `ru-RU` + `en-US` fallback | `tmdb_api_key` required for covers/descriptions; without it episode checks degrade |
| Trakt API | Direct HTTPS (`api.trakt.tv/search/tmdb/`, `/shows/{id}/seasons`, headers `trakt-api-key` + version 2) | Optional; when `trakt_client_id` set, Trakt is authoritative (no TMDB fallback on found-show) |
| KP unofficial API | Direct HTTPS, title search for `tmdb→kp_id` only | Optional `kp_api_key`; without it only `/externalids` bridge (~40% coverage per module log) |
| Self-loop Lampac (`lampac_host`) | Notify module as HTTP client of own `lite/mirage`, `lite/collaps`, `lite/collaps-search`, `lite/mirage-search`, `/externalids` | Must be reachable from inside container; needs `lampac_token` when accsdb on; short 8s `httpFast` client |
| qrserver.com | Client-side QR image (`api.qrserver.com/v1/create-qr-code`) in gate overlay | Third-party dependency for TV UX; mobile flow works without it (deep-link button) |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| TelegramAuthBot → TelegramAuth | HTTP `lampac_base_url/tg/auth/*` + `X-TelegramAuth-Mutations-Secret` | Same-process but over HTTP (works across restarts); secret equality is the contract |
| TelegramAuth → Accsdb middleware | `users.json` file (no in-process call) | `AccsdbUidSync` writes; `AccsConf.RefreshUsers` + middleware read; eventual consistency ~ watcher tick |
| TelegramAuth → LampaWeb gate | None server-side; client-side poll of `/tg/auth/status` | Gate JS is rendered by LampaWeb, authorized by TelegramAuth — decoupled, versioned only by route contract |
| LampaWeb → Accsdb | `EventListener.Accsdb` hook (`/testaccsdb` + `shared_passwd` self-provisioning) | Returning `true` from handler bypasses the deny; gate flow relies on the deny happening |
| Tg-notify → Online cores | HTTP self-loop (balancer + externalids routes) | Filtered by same geo/group/RCH/kit guards as external clients — notify sees what the user would see |
| Tg-notify plugin → Tg-notify API | `/api/tg/*` with `token`/`uid` query (Lampa storage `token`/`lampac_unic_id`/`account_email`) | All but `/tg-notify.js` and `/api/tg/voices` require `user_uid`; plugin and bot share the UID vocabulary |
| Modules → WAF | `limit_map` prepend at `Loaded()` | Order-sensitive (`Insert(0,…)`); both auth and LampaWeb do it — keep patterns distinct |

## Suggested Build Order (dependencies between components)

1. **Base `init.conf` + 14 module sections + `SkipModules` cleanup** — nothing else resolves without the host booting; verify `loaded module` for all 14 in Docker log first.
2. **accsdb placeholders (`users.json` rows + `passwd`)** — gate, bot provisioning, and notify token all assume `accsdb.enable=true` works with password login.
3. **Shared `mutations_api_secret` generation** — single value pasted twice; doing it before either Telegram module avoids the mismatch anti-pattern.
4. **`TelegramAuth` enable** — owns the API + store + forces `accsdb.enable`; verify `GET /tg/auth/status?uid=x` reachable.
5. **`TelegramAuthBot` enable (same secret, own token, `lampac_base_url`)** — depends on step 4's API; verify `/start` → bind round-trip in Telegram.
6. **`LampaWeb.telegramAuthGate` (botUsername=`kino3set_bot`)** — depends on steps 2+4 (gate triple-condition); verify overlay appears for unknown UID, `deny.js` fallback otherwise.
7. **`TelegramBot` (Tg-notify) + `{localhost}/tg-notify.js` customPlugin** — depends on steps 1 (balancer routes), 2 (`lampac_token` service UID), and 6 (UID vocabulary); verify `/api/tg/voices` + end-to-end subscribe → `/check` → notification.
8. **WAF enable + AdminPanel/DatabaseEditor lockdown** — last: with all routes known, set limits and confirm `/admin*` 404 without `accspasswd` cookie.

## Sources

- Repo source (HIGH): `Shared/CoreInit.cs`, `Shared/Services/Module/ModuleInvoke.cs`, `Core/Startup.cs:622-734` (middleware order), `Core/Middlewares/Accsdb.cs`, `Modules/Community/TelegramAuth/{ModInit,Models/TelegramAuthConf,Services/AccsdbUidSync,Controllers/TelegramAuthController}.cs`, `Modules/Community/TelegramAuthBot/{ModInit,Models/TelegramAuthBotConf,Services/TelegramAuthBotHostedService,LampacTelegramAuthHttpClient}.cs`, `Modules/LampaWeb/{ModInit,Models/ModuleConf,Models/TelegramAuthGateConf,LampaPluginBuilder,Controllers/ApiController.cs:683-926,plugins/telegram_auth_gate.js}`, `Modules/Tg-notify.bot/{ModInit,Models/TelegramBotConf,Controllers/TgNotifyController,tg-notify.js,manifest.json,init.merge.example.json}`, `config/base.conf`, `config/example.init.conf`, `.planning/codebase/{ARCHITECTURE,INTEGRATIONS,STRUCTURE}.md`
- Official docs (HIGH, fetched 2026-09-18): `https://docs.lampac.dev/modules/telegram-auth`, `https://docs.lampac.dev/modules/tg-notify`, `https://docs.lampac.dev/configuration/overview`
- Telegram Bot API long-polling single-consumer semantics (MEDIUM — standard API behavior, corroborated by two independent `GetUpdates` loops in code; phase plan should still smoke-test with two bots)

---
*Architecture research for: Lampac module configuration + Telegram auth + Tg-notify*
*Researched: 2026-09-18*
