# Feature Research

**Domain:** Lampac NextGen self-hosted media server — 14-module enablement + dual login (accsdb + Telegram gate) + Tg-notify subscriptions
**Researched:** 2026-09-18
**Confidence:** HIGH (first-party docs in `docs/modules/*.mdx` + codebase maps; parent repo is declared source of truth)

## Feature Landscape

### Table Stakes (Users Expect These)

Features a personal Lampac deployment must have. Missing any of these = server feels broken or unusable.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Online aggregator (`/online.js`, `/lite/*`) | Core value: 70+ VOD sources in Lampa client; without it the server is an empty shell | LOW (enable only) | Already enabled by default; keep `LampaWeb.initPlugins.online: true`. Verify via `/lite/events`. |
| LampaWeb client hosting (`/`, `/lampainit.js`, `/on.js`) | Users open the server URL and expect the Lampa UI, not a 404 | LOW | `index: lampa-main/index.html`, `basetag: true`; `LampaCron` autoupdates from GitHub every 90 min. Point SmartTV widgets (`/samsung.wgt`, `/lg.ipk`) here. |
| accsdb login/password gate (`deny.js` + `/testaccsdb`) | Public VPS must not serve content anonymously; password modal is the default expected lock | LOW | `accsdb: {enable: true, users/accounts}`; token URLs `/online/js/{token}`. Prerequisite for Telegram gate — gate silently falls back to `deny.js` without it. |
| WAF + rate limits on public VPS | Internet-facing server without WAF gets brute-forced and scraped within hours | LOW | `WAF: {enable: true, countryAllow, whiteIps, bruteForceProtection, limit_map}`; GeoLite2 bundled. Add reverse-proxy `X-Forwarded-For` + `KnownProxies` so WAF sees real client IPs. |
| Sync orchestrator (`sync.js` → bookmark + timecode) | Users expect bookmarks/positions to follow them across TV, phone, tablet | LOW | Set `initPlugins.sync: true` and explicitly `bookmark: false, timecode: false` to avoid duplicate plugin registration (dedup rule in `LampaPluginBuilder`). |
| Storage (`/storage/*`, `/backup.js`) | Backs Lampa settings/favorites backup; "restore my setup on a new device" flow depends on it | LOW | `Storage: {enableTemp: true}`; loads unless skipped. Safe behind accsdb+HTTPS for remote use. |
| TimeCode (`/timecode.js`, `/timecode/*`) | "Resume where I stopped" is the single most-noticed continuity feature | LOW | Excluded in starter `example.init.conf` — must remove `TimeCode` from `SkipModules` + `TimeCode: {enable: true}`. Without it, bookmarks sync but positions don't (docs call this out explicitly). |
| TmdbProxy (metadata + images with cache) | No posters/descriptions = dead UI; also hides the TMDB key from clients | LOW | `cache_api`/`cache_img` flags; `tmdbproxy.js` plugin. Tg-notify episode stills also depend on TMDB data. |
| CubProxy (`/cub/*`) | CUB is the default search/balancer backend; Lampa search breaks without it | LOW | Ships as `cubProxy` in `initPlugins`. Do NOT expose as open proxy: `Danger` note in docs on target-URL validation. |
| CorsMedia (`/media` relay + resize) | Images/streams from hotlink-protected hosts fail in browser/TV clients without CORS relay | LOW | Part of the standard proxy trio users turn on together with TmdbProxy/CubProxy. Same open-proxy warning applies. |
| Secrets hygiene (placeholders + guide, never real tokens in repo) | Leaked `bot_token`/API keys = hijacked bots and bills; users expect a fill-in-the-blanks guide | LOW | `bot_token`, `mutations_api_secret`, `tmdb_api_key`, Trakt/KP keys as `__FILL_ME__` placeholders; live `init.conf` is gitignored. |
| Startup log verification (`loaded module` per module) | Only observable proof that all 14+3 modules actually loaded; no UI lists this | LOW | Check `compilation` → `configure module` → `loaded module` lines after `docker compose up`. Build the UAT checklist around these strings. |

### Differentiators (Competitive Advantage)

Not required for a working server, but the reason this milestone exists. Prioritize in this order.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Telegram Auth Gate (fullscreen overlay + QR + `/tg/auth/status` polling) | TV-friendly login: scan QR on phone instead of typing passwords with a remote — the "it just works" moment | MEDIUM | Triple precondition: `accsdb.enable` + `telegramAuthGate.enabled` + non-empty `botUsername` (`kino3set_bot`), else silent fallback to `deny.js`. Poll interval 10 s default. Use gate flag OR `customPlugins` entry for `telegram_auth_gate.js`, never both (double `/testaccsdb` polling). |
| TelegramAuthBot (long-polling UID binder + admin commands) | Closes the loop: `/start link_{uid}` → `POST /tg/auth/bind/complete` → device unlocked; no manual UID copy-paste | MEDIUM | `mutations_api_secret` must match TelegramAuth and be non-zero in prod. No HTTP UI of its own — verify via TelegramAuth `/tg/auth/status` endpoint. |
| Tg-notify subscriptions (episode + dub tracking via Trakt/TMDB + Mirage/Collaps/VideoHub) | Proactive "new episode in your dub is out" messages turn the server from a player into a service users keep | MEDIUM | Requires `TelegramBot` section (`bot_token` mandatory — long polling silently doesn't start without it), `tmdb_api_key` for covers, `lampac_token` when accsdb is on, `{localhost}/tg-notify.js` in `customPlugins`. First check run 2 min after start, then every `check_interval_minutes` (60). State in `database/tgnotify/*.json`. Bot commands: `/start /list /check /help /unlink`. |
| Music module (catalog, playlists, Spotify/Apple/SoundCloud import, LRC lyrics, `/music/stream` relay) | Turns Lampac into a household media hub beyond video; rare among personal Lampa deployments | MEDIUM | `manifest.enable: false` in repo → user copy in `mods/Music` with `"enable": true`. Client never gets upstream CDN URLs directly. `z3fm_*` stays off (needs Playwright). Data in `database/music/Music.sql`. |
| LampacApk signed APK builder (`/lampac.apk`) | One-tap Android onboarding with the server address baked into `assets/lampac.json` — no manual URL entry | LOW | JDK/apksigner/zipalign must be **inside the Docker image**, not just the host. Back up `database/lampac-apk/*.jks` + `*.pass`: losing the key forces app reinstall on signature change. Serve over HTTPS on public servers (wide JS bridge). |
| AdminPanel (`/adminpanel` — init.conf/users.json editor) | Edit config from a browser instead of SSH + vi; pays off on every later tuning session | LOW | `manifest.enable: false` → `mods/` copy; requires `passwd` file; auth via `accspasswd` cookie / `lcrqpasswd` header (NOT the accsdb token). Never expose publicly without auth + WAF + network restriction. |
| DatabaseEditor (Sync/TimeCode DB browser) | Inspect and fix bookmarks/positions without SQLite shell when users report "my progress disappeared" | LOW | Same enablement path and exposure warning as AdminPanel. Operational tool, not a daily driver. |
| ProxyLimiter (parallel media-request caps) | Protects a small VPS from being melted by concurrent streams/proxy fan-out | LOW | No-brainer to enable alongside the proxy trio; tuning (limits per route) comes later under load. |
| SyncEvents (`/nws` WebSocket push) | Instant cross-device updates (bookmark added on phone → appears on TV) instead of poll-delay | LOW | Loads with the core unless skipped; needs `BaseModule.nws` / `rch.enable`. Client: `/nws-client-es5.js`. Defer verification past basic sync — enhancement, not prerequisite. |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Enabling TorrServer / DLNA / JacRed / GStreamer "while we're at it" | "More modules = more value" | Explicitly out of scope for the 14; DLNA/Tracks/Transcoding/GStreamer/Catalog do no request sanitization — public exposure = SSRF/traffic-abuse risk (docs `Warning`) | Keep them in `SkipModules`; revisit as a separate milestone with network isolation |
| Real tokens committed to the repo "to make first boot work" | Convenience | Secret leak into git history; bots/keys hijacked | Placeholders + `SECRETS-GUIDE.md`; live `init.conf` gitignored, injected at deploy |
| Editing manifests inside the Docker image to flip `enable` | Fastest path to "enabled" | Changes vanish on image update; violates docs workflow | Copies in `mods/` with `"enable": true` (Music, AdminPanel, DatabaseEditor, TelegramAuth, TelegramAuthBot, Tg-notify) |
| Dual-registering `telegram_auth_gate.js` (gate flag + `customPlugins`) | "Belt and suspenders" | Double polling of `/testaccsdb`, race-y UX | Exactly one path: the `telegramAuthGate` flag (recommended) |
| Publishing AdminPanel/DatabaseEditor/WebLog or open proxies (`/cub/*`, `/media`, `/corseu`) to the internet unrestricted | Remote admin convenience | Config/DB disclosure, server as free anonymous proxy, traffic bills | accsdb + WAF + VPN/reverse-proxy allowlist; target-URL validation on proxy modules |
| Native Linux/Windows/K8s install paths in this milestone | "Proper" deployment | User chose Docker Compose; extra targets triple verification matrix | Docker Compose only; Helm/systemd stay untouched |
| Paid providers (Rezka/Filmix tokens) bundled into setup | Completeness | Needs user-purchased tokens nobody asked to configure | Leave out; user adds later per provider docs |

## Feature Dependencies

```
accsdb login/password gate
    ├──requires──> (nothing — foundation)
    └──required-by──> Telegram Auth Gate ──requires──> TelegramAuth (/tg/auth/*) + TelegramAuthBot (long polling)
    │                       └──requires──> shared non-empty mutations_api_secret (both modules)
    └──required-by──> Tg-notify balancer polling ──requires──> lampac_token (accsdb token)
    └──required-by──> Storage/TimeCode/Sync remote use (accsdb + HTTPS)

LampaWeb (/lampainit.js builder)
    ├──requires──> Online aggregator (initPlugins.online feeds {initiale} + /on.js)
    └──distributes──> sync.js orchestrator ──requires──> Sync + Storage + TimeCode loaded
    └──distributes──> tg-notify.js plugin ──requires──> TelegramBot section + bot_token
    └──distributes──> telegram_auth_gate.js ──requires──> triple precondition above

TmdbProxy ──enhances──> Tg-notify (episode stills/descriptions) + LampaWeb (posters)
CubProxy ──enhances──> Online search/balancer backend
ProxyLimiter ──protects──> TmdbProxy + CubProxy + CorsMedia
WAF ──protects──> everything public (esp. AdminPanel, DatabaseEditor, proxy routes)

Music ──independent──> (own SQLite, own plugin URL; only shares accsdb/auth conventions)
LampacApk ──independent──> (build-time JDK deps; runtime hosts static APK)
AdminPanel / DatabaseEditor ──independent──> (passwd-file auth, not accsdb tokens)
```

### Dependency Notes

- **Telegram Auth Gate requires accsdb + TelegramAuth + TelegramAuthBot + matching secret:** the gate is a UI layer only; without all three backend conditions it silently degrades to `deny.js`, which looks like "Telegram login is broken" — the #1 misdiagnosis risk. Verify `/tg/auth/status` directly before touching the UI.
- **Tg-notify requires `lampac_token` when accsdb is on:** the bot calls balancers through Lampac; with the gate closed and no token, checks fail with auth errors, not empty results.
- **Sync orchestrator requires Sync + Storage + TimeCode all loaded:** enabling Sync while TimeCode stays in `SkipModules` yields half-sync (bookmarks yes, positions no). The starter config excludes both Sync and TimeCode — remove both from `SkipModules` together.
- **`sync.js` enhances (replaces) `bookmark.js`/`timecode.js`:** set `bookmark: false, timecode: false` when `sync: true`, or clients register duplicate plugins.
- **ProxyLimiter protects the proxy trio:** enable it in the same step as TmdbProxy/CubProxy/CorsMedia, not as an afterthought.
- **WAF protects admin/proxy surfaces:** AdminPanel/DatabaseEditor must never be verified as "reachable from the internet" without auth — reachable-behind-auth is the correct UAT.

## MVP Definition

### Launch With (v1 — this milestone)

- [ ] 14 modules loading (`loaded module` in Docker log for each) — the milestone's definition of done
- [ ] accsdb login/password working (`deny.js` modal + token URLs) — security foundation everything else hangs off
- [ ] Telegram Auth Gate on `kino3set_bot` (QR overlay → `/tg/auth/status` → unlock) — requested dual login
- [ ] TelegramAuth + TelegramAuthBot with matching `mutations_api_secret` — gate backend
- [ ] Tg-notify bot: link → subscribe → `/check` → Telegram message — requested notifications
- [ ] WAF enabled for public VPS — non-negotiable on internet-facing host
- [ ] Secrets guide (placeholders + where-to-get each key) — user fills tokens later

### Add After Validation (v1.x)

- [ ] Music discovery depth (Spotify/SoundCloud shelves, LRC timing shift) — trigger: user actually plays music on the server
- [ ] LampacApk HTTPS + baked-in public host — trigger: user wants to onboard an Android device remotely
- [ ] ProxyLimiter tuning under real load — trigger: concurrent streams cause slowdowns
- [ ] SyncEvents real-time verification across two devices — trigger: poll-delay complaints

### Future Consideration (v2+)

- [ ] TorrServer/JacRed/DLNA/GStreamer enablement — why defer: separate security review + network isolation per docs warning
- [ ] Paid providers (Rezka/Filmix) — why defer: needs purchased tokens, never requested
- [ ] Non-Docker targets (systemd/Helm/K8s) — why defer: user standardized on Docker Compose

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Online + LampaWeb core | HIGH | LOW | P1 |
| accsdb gate | HIGH | LOW | P1 |
| WAF | HIGH | LOW | P1 |
| Sync + Storage + TimeCode | HIGH | LOW | P1 |
| TmdbProxy + CubProxy + CorsMedia + ProxyLimiter | HIGH | LOW | P1 |
| Telegram Auth Gate + Auth + AuthBot + shared secret | HIGH | MEDIUM | P1 |
| Tg-notify subscriptions | HIGH | MEDIUM | P1 |
| Secrets placeholders + guide | HIGH | LOW | P1 |
| `loaded module` log verification | HIGH | LOW | P1 |
| Music | MEDIUM | MEDIUM | P2 |
| LampacApk | MEDIUM | LOW | P2 |
| AdminPanel | MEDIUM | LOW | P2 |
| DatabaseEditor | LOW | LOW | P2 |
| SyncEvents realtime | MEDIUM | LOW | P2 |
| TorrServer/JacRed/DLNA/GStreamer | LOW (this milestone) | HIGH (security review) | P3 |
| Paid providers | LOW | MEDIUM | P3 |

**Priority key:**
- P1: Must have for launch
- P2: Should have, add when possible
- P3: Nice to have, future consideration

## Competitor Feature Analysis

No direct commercial competitors analyzed — Lampac is a self-hosted open-source aggregator; the "competition" is other personal deployments and default configs. The comparison that matters is **default/starter config vs this milestone's target config**:

| Feature | Starter (`example.init.conf`) | Typical personal deployment | Our Approach |
|---------|-------------------------------|-----------------------------|--------------|
| Sync + TimeCode | Excluded via `SkipModules` | Often half-enabled (Sync without TimeCode → positions don't follow) | Remove both from `SkipModules`; enable together; `sync: true` + `bookmark/timecode: false` |
| Telegram login | Fully off (`enable: false` + skipped) | Password-only, or broken gate (secret mismatch / missing botUsername → silent `deny.js`) | Triple-precondition checklist + direct `/tg/auth/status` probe before UI testing |
| Tg-notify | Off, no `TelegramBot` section | Frequently failing silently (empty `bot_token`, missing `lampac_token` behind accsdb) | Section template + `bot_token`-mandatory warning + `/check`-driven UAT |
| Music/AdminPanel/DatabaseEditor | `enable: false` manifests | Either missing or image-hacked (lost on update) | `mods/` copies with `"enable": true` per docs workflow |
| Admin surface exposure | Docs warn, starter leaves closed | Often published openly for convenience | WAF + passwd/accsdb auth + reverse-proxy restriction; UAT asserts behind-auth reachability |

## Sources

- `docs/modules/overview.mdx` — module catalog, `enable` × `SkipModules` two-filter model (HIGH — first-party)
- `docs/modules/telegram-auth.mdx`, `telegram-auth-bot.mdx`, `lampa-web.mdx` — gate flow, triple precondition, routes (HIGH — first-party)
- `docs/modules/tg-notify.mdx` — enablement steps, `TelegramBot` fields, CheckAll cycle, HTTP API (HIGH — first-party)
- `docs/modules/sync.mdx`, `storage.mdx`, `timecode.mdx`, `sync-events.mdx` — sync stack behavior + Sync-without-TimeCode warning (HIGH — first-party)
- `docs/modules/proxies.mdx`, `music.mdx`, `admin-panel.mdx`, `lampac-apk.mdx` — proxy warnings, `mods/` copy workflow, APK key backup (HIGH — first-party)
- `docs/configuration/security.mdx` — WAF/accsdb shapes, admin-route exposure rules (HIGH — first-party)
- `.planning/codebase/{STRUCTURE,INTEGRATIONS}.md` — module layout, auth/storage/proxy internals (HIGH — repo-derived)

---
*Feature research for: Lampac 14-module config + dual auth + Tg-notify*
*Researched: 2026-09-18*
