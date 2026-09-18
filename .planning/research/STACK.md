# Stack Research

**Domain:** Lampac NextGen module configuration + accsdb auth + Telegram bots (brownfield, config-only)
**Researched:** 2026-09-18
**Confidence:** HIGH (all key claims verified against https://docs.lampac.dev/ on 2026-09-18 + repo files)

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Lampac NextGen on ASP.NET Core | .NET runtime **10.0.12**, SDK **10.0.401** (per `Dockerfile` ARGs) | Host platform for all modules | This is the existing pinned toolchain — Dockerfile builds with `DOTNET_VERSION=10.0.12`. Do NOT retarget TFMs; Roslyn-compiled dynamic modules assume this runtime. Verified in repo, HIGH. |
| Official Docker image `ghcr.io/lampac-nextgen/lampac` via `docker-compose.yaml` | Rolling tag used in compose (no pin) | Delivery vehicle, port 9118 | User chose Docker; compose already wires network `10.10.10.0/24`, `shm_size`, volume mount points. Keep it — native/K8s installs are out of scope. MEDIUM on tag currency (rolling, not pinned). |
| `init.conf` (JSON) next to `Core.dll` (`/lampac/init.conf` in container) | N/A — file format | Single configuration surface | Docs canonical: all module sections, `listen`, `BaseModule`, `accsdb`, `WAF`, `TelegramAuth`, `TelegramBot` live here. `base.conf` supplies defaults for anything omitted, backups land in `database/backup/init/`. Runtime params hot-reload via watcher (~1s); listener/module composition needs restart. HIGH. |
| `mods/` overlay directory | N/A — convention | Enable modules whose in-repo manifest is `"enable": false` | Docs rule: if `manifest.json` says `"enable": false`, copy the module to `mods/`, flip the flag, never edit the in-image copy. Applies to Music, AdminPanel, DatabaseEditor, Tg-notify.bot, TelegramAuth, TelegramAuthBot (all verified `enable: false` in repo). HIGH. |
| `BaseModule.SkipModules` / `LoadModules` gating | `LoadModules: [".*"]` allow-all + denylist | Second independent module filter | Module loads only if manifest allows AND not skipped AND (if allowlist restricted) whitelisted. Concretely: remove `Sync`, `TimeCode`, `TelegramAuth`, `TelegramAuthBot` from skip lists (base.conf + example.init.conf defaults). HIGH. |

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| Built-in `accsdb` auth | Bundled with core | Login/password gate for API (`/testaccsdb`, tokenised plugin URLs `/online/js/{token}`) | Always in this milestone — it is the prerequisite for the Telegram Auth Gate (gate activates only when `accsdb.enable: true`). Use **detailed `users[]` format** (`{id, expires}`), not the compact `accounts` string — placeholders fit it better. HIGH. |
| Built-in `WAF` (+ bundled MaxMind GeoLite2 `data/*.mmdb`) | Bundled with core | Country/IP/rate-limit filtering, brute-force bans | Always — public VPS requirement. `enable: true`, `whiteIps` for LAN/VPN CIDRs, `bruteForceProtection: true`, keep module-contributed `limit_map` rules. Geo DBs ship with releases, no separate install. HIGH. |
| `TelegramAuth` + `TelegramAuthBot` (Community pair) | Bundled modules, Telegram Bot HTTP API via module `references/` (long polling, no extra NuGet to add) | Telegram login: `/tg/auth/*` API + UID-linking bot + fullscreen Auth Gate | Both, together, always as a pair. Copy `init.merge.example.json` structure from each module dir into `init.conf`; set **identical non-empty `mutations_api_secret`** in both (protects `bind/complete` + bot admin). Gate config lives in `LampaWeb.telegramAuthGate` (`enabled + botUsername: kino3set_bot`). HIGH. |
| `Tg-notify.bot` + `tg-notify.js` client plugin | Bundled module, TMDB API **v3** key + optional Trakt Client ID | New-episode/dub notifications (`/api/tg/*`, `/start link_{uid}`, `CheckAll` loop) | `TelegramBot` section in `init.conf` (`bot_token` mandatory — without it long polling silently never starts; `tmdb_api_key` mandatory for covers; `trakt_client_id` optional upgrade; `kp_api_key` optional for kinopoisk_id resolve; `lampac_token` mandatory iff accsdb on). Plugin wired via `LampaWeb.customPlugins: [{url: "{localhost}/tg-notify.js", status: 1}]`. HIGH. |
| `LampaWeb` client host (`yumata/lampa`, autoupdate cron) | Bundled; upstream tree pin in module config | Serves Lampa UI, assembles `lampainit.js`, hosts gate overlay | Keep defaults; only touch `telegramAuthGate`, `customPlugins`, `initPlugins` (set `sync: true` + `bookmark/timecode: false` to avoid orchestrator dupes). HIGH. |
| `AdminPanel` + `DatabaseEditor` | Bundled (`manifest enable: false` → `mods/` copies) | Edit `init.conf` / Sync+TimeCode DBs via `/adminpanel`, `/database-editor` | Include in the 14, but never expose bare: root `passwd` + WAF + reverse-proxy/VPN restriction per docs. HIGH. |
| Proxy set: `TmdbProxy`, `CubProxy`, `CorsMedia`, `ProxyLimiter` | Bundled, `manifest enable: true` already | TMDB/CUB proxying, CORS bypass, rate limiting | Part of the 14; no manifest work needed, only ensure absent from `SkipModules`. HIGH. |
| Sync set: `Sync`, `Storage`, `TimeCode`, `SyncEvents` | Bundled, `enable: true` in manifests | Bookmarks, `/storage/*`, playback positions, WS events | Part of the 14; action is config-only: drop `Sync`/`TimeCode` from `SkipModules` (they sit in `example.init.conf`'s default denylist). HIGH. |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| `docker compose` + mounted `init.conf`/`passwd`/`mods/` | Local prod-like run and iteration | Uncomment the `volumes:` block per compose header comments; `init.conf` hot-reloads runtime sections, module flips need `docker compose restart`. |
| `openssl rand -hex 32` | Generate `mutations_api_secret` | 32+ random bytes; same value pasted into both `TelegramAuth` and `TelegramAuthBot` sections. Never commit. |
| `curl -fsS http://127.0.0.1:9118/tg/auth/status?uid=DEVICE_UID` | Smoke-test TelegramAuth HTTP side | From docs; bot polling success has no HTTP UI — check logs for long-polling start instead. |
| Container log `loaded module` lines | Verify all 14+3 modules loaded | Docs startup contract: expect `compilation` → `configure module` → `loaded module` per module name. |

## Installation

```bash
# No new packages. Everything is bundled in the image or configured via files.
# 1. Host dirs + config seed
mkdir -p lampac-docker/config lampac-docker/plugins
cp config/example.init.conf lampac-docker/config/init.conf
printf '%s' 'your_strong_password' > lampac-docker/config/passwd

# 2. mods/ overlay for manifest-disabled modules (copy whole module dirs, flip enable)
for m in Music AdminPanel DatabaseEditor Tg-notify.bot; do
  cp -r "Modules/$m" "lampac-docker/mods/$m"
done
cp -r Modules/Community/TelegramAuth lampac-docker/mods/TelegramAuth
cp -r Modules/Community/TelegramAuthBot lampac-docker/mods/TelegramAuthBot
# then set "enable": true in each lampac-docker/mods/*/manifest.json

# 3. Secret generation (paste into init.conf, never commit)
openssl rand -hex 32   # → mutations_api_secret (same in TelegramAuth + TelegramAuthBot)

# 4. Run
docker compose up -d && docker compose logs -f lampac | grep -E "loaded module|compilation"
```

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| `init.conf` (JSON) | `init.yaml` (YAML) | Only if the operator prefers YAML — both are first-class per docs. Do NOT mix both files; JSON matches all doc examples for these modules. |
| Detailed `accsdb.users[]` | Compact `accsdb.accounts` string | Compact string is fine for 1–2 throwaway logins, but `users[]` is clearer for placeholder users with per-user expiry. |
| Official image + compose | Native Linux/Windows install, K8s charts | Out of scope — user chose Docker; native needs manual Playwright/Chromium setup. |
| Trakt as primary episode source | TMDB-only (empty `trakt_client_id`) | Skip Trakt if the operator won't create a Trakt OAuth app; TMDB alone covers new-episode detection, just with less precision. |
| Long-polling bots (bundled) | Webhook-based self-built bot | Never here — both Telegram modules are long-polling by design; no webhook URL/public TLS plumbing needed. |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| Editing `Modules/*/manifest.json` inside the image/repo to flip `enable` | Image rebuilds wipe it; docs explicitly forbid touching the built-in copy | `mods/` overlay copies with `"enable": true` |
| Enabling DLNA, Tracks, Transcoding, GStreamer, Catalog, TorrServer, JacRed on the public VPS | Docs warning: these do **not** sanitise incoming requests; direct RCE/SSRF surface | Leave them in `SkipModules` (out of scope for this milestone) |
| Wiring `telegram_auth_gate.js` via **both** `customPlugins` and `telegramAuthGate` flag | Causes double polling of `/testaccsdb` (docs warning) | `telegramAuthGate` flag only |
| Committing `bot_token` / `mutations_api_secret` / `passwd` to the repo | Secret leak; docs danger-callout on admin routes | Placeholders in repo (`PASTE_…`), real values only in server-side `init.conf` |
| Flat + token plugin URLs for the same family (e.g. `sync.js` alongside `sync/js/{token}`) | Client registry treats them as one family; dupes confuse `lampainit.js` dedup | With `initPlugins.sync: true`, set `bookmark: false`, `timecode: false` (orchestrator loads them) |
| Enabling `CacheMedia`, `ForkPlayerXML`, `MsxNative`, `Potok` | Still in `base.conf` denylist for a reason — unused surface on a public box | Leave skipped |
| Paid provider tokens (Rezka/Filmix) as part of this task | Not requested; separate credentials with separate billing | Skip; provider sections stay default |
| Pinning `LoadModules` to a restrictive allowlist | Easy to silently drop one of the 14 (allowlist miss = module never loads, no error at the gate) | Keep `LoadModules: [".*"]` + curate `SkipModules` |

## Stack Patterns by Variant

**If public VPS (this milestone):**
- `WAF.enable: true` + `bruteForceProtection: true` + `whiteIps` for own LAN/VPN CIDRs
- `accsdb.enable: true` before anything Telegram (gate triple-condition depends on it)
- AdminPanel/DatabaseEditor/WebLog behind root password + proxy/VPN, never bare
- Because docs mark admin/filesystem/proxy/transcoding modules as unsafe without auth + network restriction

**If pure-LAN test box:**
- WAF may stay `false`, but keep `accsdb` on — otherwise the Telegram Gate silently falls back to `deny.js` and Telegram testing becomes misleading

**If Tg-notify without Trakt/KP keys yet:**
- Ship with `tmdb_api_key` only; leave `trakt_client_id`/`kp_api_key` empty strings — bot works (TMDB path), dubbed-audio resolution is just less complete

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| `Shared.csproj` `net10.0` | Docker `DOTNET_VERSION=10.0.12` / SDK `10.0.401` | Verified in repo; dynamic Roslyn modules compile against this — do not bump independently |
| `TelegramAuth.mutations_api_secret` | `TelegramAuthBot.mutations_api_secret` (identical, non-empty in prod) | Mismatch = `bind/complete` rejected; empty in prod = unprotected mutation endpoint |
| `Tg-notify.bot` (`TelegramBot.lampac_token`) | `accsdb` user token when accsdb on | Without it balancer queries return auth errors; empty is fine only while accsdb is off |
| `tg-notify.js` plugin | `LampaWeb.customPlugins` with `{localhost}` placeholder | Server rewrites `{localhost}` to the real host; hardcoding a host breaks Docker/VPS moves |
| `telegramAuthGate.botUsername` | Bot from `@BotFather` without `@` (`kino3set_bot`) | Empty username = silent fallback to `deny.js`, no error logged — most common "gate doesn't show" cause |
| TMDB key | TMDB API **v3** key format | Docs specify v3 key; v4 read-only tokens are a different auth scheme — get the v3 key from themoviedb.org settings |

## Secret Sourcing Guide (where each value comes from)

| Secret | Source | Notes |
|--------|--------|-------|
| `TelegramAuthBot.bot_token` and `TelegramBot.bot_token` (may be same or two bots) | [@BotFather](https://t.me/BotFather) → `/newbot` | One token per bot; never commit; empty `bot_token` = long polling never starts (only a log warning) |
| `TelegramAuth/TelegramAuthBot.mutations_api_secret` | `openssl rand -hex 32`, pasted identically in both sections | Must be non-empty in prod |
| `TelegramBot.tmdb_api_key` | themoviedb.org → Settings → API → v3 key | Mandatory for covers/descriptions; `tmdb_lang: ru-RU` with `en-US` fallback |
| `TelegramBot.trakt_client_id` | trakt.tv/oauth/applications → new app → Client ID | Optional; when set, Trakt becomes the primary new-episode source |
| `TelegramBot.kp_api_key` | kinopoiskapiunofficial.tech | Optional; resolves `kinopoisk_id` by title for VideoHub voice checks |
| `accsdb.users[]` placeholders | Invented IDs + future expiry dates | Real users provision later; TelegramAuth syncs UID-linked users into the same store |
| Root `passwd` file | `printf '%s' 'strong' > lampac-docker/config/passwd` | Protects WebLog/admin surfaces; mounted to `/lampac/passwd` |

## Sources

- https://docs.lampac.dev/modules/overview — module catalogue, manifest+SkipModules dual-filter model, `mods/` rule (HIGH)
- https://docs.lampac.dev/modules/community — Community pair enablement steps, shared-secret rule (HIGH)
- https://docs.lampac.dev/modules/telegram-auth — Auth Gate triple-condition, `mutations_api_secret`, `/tg/auth/*` routes, double-wiring warning (HIGH)
- https://docs.lampac.dev/modules/telegram-auth-bot — bot section fields, no-commit warning, curl check (HIGH)
- https://docs.lampac.dev/modules/tg-notify — `TelegramBot` section fields, `bot_token`-empty behaviour, `customPlugins` wiring, `/api/tg/*` routes (HIGH)
- https://docs.lampac.dev/modules/lampa-web — `telegramAuthGate`, `initPlugins`/`customPlugins` dedup, sync orchestrator rule (HIGH)
- https://docs.lampac.dev/configuration/overview — `init.conf`/`base.conf`/watcher model, default `SkipModules`, `LoadModules` semantics (HIGH)
- https://docs.lampac.dev/configuration/security — WAF fields, accsdb formats, public-access module warning, KnownProxies note (HIGH)
- Repo: `Dockerfile` (DOTNET 10.0.12/10.0.401), `Shared/Shared.csproj` (net10.0), `docker-compose.yaml`, `config/base.conf`, `config/example.init.conf`, `manifest.json` of Music/AdminPanel/DatabaseEditor/Tg-notify.bot/TelegramAuth/TelegramAuthBot, `init.merge.example.json` ×3 (HIGH)
- Image tag freshness / upstream `yumata/lampa` tree pin currency — not re-verified (MEDIUM)

---
*Stack research for: Lampac 14-module config + accsdb + TelegramAuth/Bot + Tg-notify (brownfield)*
*Researched: 2026-09-18*
