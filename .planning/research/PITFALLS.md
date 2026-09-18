# Pitfalls Research: Lampac Module Config + Telegram Auth + Tg-notify

**Domain:** Lampac NextGen self-hosted media backend — module enablement (`init.conf` + `mods/` + `SkipModules`), dual auth (accsdb + TelegramAuth/TelegramAuthBot + LampaWeb Auth Gate), Tg-notify.bot, public-VPS hardening (WAF)
**Researched:** 2026-09-18
**Confidence:** HIGH (grounded in repo code: `Modules/`, `Shared/`, `Core/Middlewares/`, `.planning/codebase/` audits; MEDIUM on upstream docs.lampac.dev behavior not vendored in repo)

## Critical Pitfalls

### Pitfall 1: Editing built-in module trees instead of `mods/` copies

**What goes wrong:**
Music, AdminPanel, DatabaseEditor, TelegramAuth, TelegramAuthBot, Tg-notify.bot ship with `"enable": false` in their in-repo `manifest.json`. An operator edits the in-repo manifest to `"enable": true`, it works locally, then a `docker pull` / rebuild or a `ModuleRepository.UpdateModules` sync wipes the change — `Shared/Services/Module/ModuleRepository.cs:890-985` does a destructive `Directory.Delete(destinationPath, true)` + recreate on update, and the container image carries its own copy of `Modules/`.

**Why it happens:**
The repo layout suggests "just flip the flag where the module lives". Docs require configuration via `init.conf` + `mods/` overlay copies without touching built-in manifests in the image — but nothing in the file tree enforces that.

**How to avoid:**
Never edit `Modules/<Name>/manifest.json` in the image/repo for enablement. Ship `mods/<Name>/manifest.json` copies with `"enable": true` (Music, AdminPanel, DatabaseEditor at minimum) and mount/persist `mods/` alongside `init.conf`. Treat in-repo manifests as read-only upstream.

**Warning signs:**
`docker compose up` after an image update suddenly logs fewer `loaded module` lines; `git status` shows modified manifests that were never meant to be committed; module works on one host but not on a fresh VPS clone.

**Phase to address:**
Phase 1 (module enablement) — acceptance criterion must be "fresh `docker pull` + `up` still loads all 14+3 modules", not "works on my checkout".

---

### Pitfall 2: `enable: true` but still listed in `BaseModule.SkipModules` — silent no-load

**What goes wrong:**
TelegramAuth and TelegramAuthBot are in the default `SkipModules` in `config/base.conf:28-39`; Sync and TimeCode are in `config/example.init.conf:10-21`. Setting `TelegramAuth.enable=true` / `TelegramAuthBot.enable=true` in `init.conf` while leaving the names in either SkipModules list results in the module silently never loading — no error, just absent routes and absent `loaded module` log lines.

**Why it happens:**
Two independent kill-switches (`manifest.enable` AND `BaseModule.SkipModules` AND `LoadModules` regex `.*`) must all agree. Operators fix one and assume the other follows. The failure is silent because skipped modules are filtered before compile (`Core/Startup.cs:332-426`).

**How to avoid:**
For every module you enable, remove its name from SkipModules in BOTH `base.conf` and the live `init.conf` (they merge). Verify with log grep for `loaded module` per expected module (14 + TelegramAuth + TelegramAuthBot + Tg-notify). Add the grep to the Docker smoke test.

**Warning signs:**
`/tg/auth*` returns 404 despite `TelegramAuth.enable=true`; bot never polls despite `bot_token` set; Sync/TimeCode endpoints missing after "enabling" them.

**Phase to address:**
Phase 1 (module enablement) — the phase exit check is the log-grep, not the config edit.

---

### Pitfall 3: Enabling TelegramAuth silently force-enables accsdb (`CoreInit.conf.accsdb.enable = true`)

**What goes wrong:**
`Modules/Community/TelegramAuth/ModInit.cs:51-52` sets `CoreInit.conf.accsdb.enable = true` whenever `TelegramAuth.enable` is true. An operator who enables Telegram login "just to try it" suddenly puts the whole instance behind the accsdb gate — existing anonymous/bookmarked client URLs break, family members get locked out, and it looks like an outage.

**Why it happens:**
The coupling is implicit and one-directional (TelegramAuth → accsdb), documented only in code. Operators model the two logins as independent toggles.

**How to avoid:**
Treat "enable TelegramAuth" as "enable the accsdb gate" in planning: provision accsdb placeholder users (or `auto_provision_*` + `owner_telegram_ids`) IN THE SAME change, and communicate that anonymous access ends. Test with a clean client (no cookies/token) before and after.

**Warning signs:**
After enabling TelegramAuth, previously working anonymous `lite/*` calls start returning accsdb lock responses; `users.json` starts accumulating entries nobody created manually.

**Phase to address:**
Phase 2 (dual-auth) — must deliver accsdb placeholders + Telegram in one atomic step, never Telegram alone.

---

### Pitfall 4: `mutations_api_secret` mismatch or empty between TelegramAuth and TelegramAuthBot

**What goes wrong:**
The bot calls back into TelegramAuth's mutations API with header `MutationsSecretHeaderName` (`LampacTelegramAuthHttpClient.cs:181-182`); the controller compares against `TelegramAuth.mutations_api_secret` (`TelegramAuthController.cs:462-472`). If the two `init.conf` sections carry different values — or either is empty in prod (both default to `""`) — admin commands (`/users`, `/setuser`, approvals) fail with "secret not set" messages while plain user messaging keeps working, so the breakage hides until the first moderation action.

**Why it happens:**
The secret lives in two places that must be identical; both default to empty; copy-paste drift is near-certain. Empty-secret dev configs get promoted to the public VPS unchanged.

**How to avoid:**
Generate one value (`openssl rand -hex 32`), paste the SAME string into both `TelegramAuth.mutations_api_secret` and `TelegramAuthBot.mutations_api_secret`, and verify with a bot admin command (`/users`) — not just user login — before going public. Keep the value out of git (placeholder + secrets guide only).

**Warning signs:**
Bot replies "в конфиге бота не задан mutations_api_secret" (`TelegramAuthBotSession.Admin.cs:34-37`); user activation pends forever with "уведомления админам не отправлены" in logs (`TelegramAuthBotSession.UserFlow.cs:14-17`).

**Phase to address:**
Phase 2 (dual-auth) — verification step is an end-to-end admin action, not just a successful login.

---

### Pitfall 5: `bot_token` empty or still `YOUR_BOT_TOKEN` — polling silently never starts

**What goes wrong:**
Both `TelegramAuthBotHostedService.cs:34-36` and `Tg-notify.bot/ModInit.cs:127-129` handle a missing token by printing a `Console.WriteLine` and returning — no exception, no non-zero exit, container stays "healthy". The instance looks fully deployed while both bots are dead.

**Why it happens:**
`enable=true` feels like the switch; the token feels like a detail. The placeholder `YOUR_BOT_TOKEN` (`TelegramBotConf.cs:9`, `ModInit.cs:181`) passes any naive "is the section present?" check.

**How to avoid:**
Smoke test must assert POSITIVE liveness, not config presence: Tg-notify logs `[@username] запущен!` (`ModInit.cs:143`); AuthBot starts long polling (no "отключён … long polling не запущен" line). Fail the deploy on the negative log lines.

**Warning signs:**
`docker logs | grep -i telegram` shows "Установите bot_token" or "отключён (enable=false или пустой bot_token)"; `/check` in the notify bot never answers; no `Starting polling loop...` line.

**Phase to address:**
Phase 2 (AuthBot token) and Phase 3 (Tg-notify token) — each phase's done-criteria includes its bot's "started" log line.

---

### Pitfall 6: Auth Gate triple-condition — silent fallback to `deny.js` locks everyone out

**What goes wrong:**
`Modules/LampaWeb/Controllers/ApiController.cs:719-729` only serves the gate when `accsdb.enable && telegramAuthGate.enabled && botUsername non-empty`. Any one missing → clients get `deny.js` (full block page). A typo'd `botUsername`, or enabling the gate before accsdb, turns the public UI into a wall with no server-side error — operators debug clients, proxies, DNS while the cause is one config line.

**Why it happens:**
Fail-closed design with only a `Console.WriteLine` ("enabled=true, но botUsername пустой — откат на deny.js"). Three conditions in two different config sections (`accsdb` + `LampaWeb.telegramAuthGate`) must align.

**How to avoid:**
Set all three atomically: `accsdb.enable=true` + `telegramAuthGate.enabled=true` + `telegramAuthGate.botUsername=kino3set_bot` (no `@`). Verify by fetching the served plugin JS and confirming the gate script (bot username embedded, `ApiController.cs:894-904`), not `deny.js`.

**Warning signs:**
All Lampa clients show the deny/block screen immediately after a config change; log line about "откат на deny.js"; gate file served with `StatiCacheDisabled` but containing deny content.

**Phase to address:**
Phase 2 (dual-auth) — gate verification is an HTTP-level check of served JS, not a config review.

---

### Pitfall 7: Three-bot confusion — Gate bot vs AuthBot vs Notify bot tokens/usernames crossed

**What goes wrong:**
This project has (a) the Auth Gate display bot `kino3set_bot` (username only, in `telegramAuthGate.botUsername`), (b) the TelegramAuthBot backend bot (`TelegramAuthBot.bot_token` + shared secret), (c) the Tg-notify bot (`TelegramBot.bot_token`, purely notifications). Operators paste the notify bot's token into the AuthBot section, or put `@kino3set_bot` (with `@`) / the wrong username in the gate — login flow points users at a bot that can't approve them, while notifications go to a bot that can't auth.

**Why it happens:**
Three Telegram identities with near-identical config shapes (`bot_token` in two sections, `botUsername` in a third). The project reuses one human-readable bot (`kino3set_bot`) for auth while notify needs its own token.

**How to avoid:**
Document a bot-identity table (role → where its credential lives → how to verify): Gate display username → `LampaWeb.telegramAuthGate.botUsername`, verify via served JS; AuthBot token → `TelegramAuthBot.bot_token`, verify via `/users`; Notify token → `TelegramBot.bot_token`, verify via `/check`. Use distinct bot usernames for auth vs notify so a mix-up is visible.

**Warning signs:**
Users open the gate bot and it never responds to auth codes; `/users` works but gate approvals don't (or vice versa); `JavaScriptStringEncode(bot)` in served JS contains an unexpected name.

**Phase to address:**
Phase 2 (auth bots) first, Phase 3 (notify bot) separately — never configure both tokens in the same sitting without per-bot verification.

---

### Pitfall 8: Host `init.conf` edits ignored — volumes commented out by default

**What goes wrong:**
`docker-compose.yaml:31-44` ships with the ENTIRE `volumes:` block commented out, with an explicit warning: without uncommenting, "the container uses init.conf/passwd baked into the image — host files are ignored". The operator carefully crafts `lampac-docker/config/init.conf`, runs `docker compose up`, and nothing changes — all module/auth work appears broken.

**Why it happens:**
Default-safe compose (runs without any host setup) vs customized setup require opposite states of the same block, and step 4 ("uncomment the entire volumes block") is easy to half-do (uncomment `volumes:` but leave a needed line commented, or wrong relative path).

**How to avoid:**
Phase 0 of the work: `mkdir -p lampac-docker/config lampac-docker/plugins`, copy `config/example.init.conf → lampac-docker/config/init.conf`, create `passwd`, uncomment the WHOLE volumes block, then prove the mount with a marker change (e.g. `online.name`) reflected after restart. Never debug auth/modules until the mount is proven.

**Warning signs:**
Config changes have zero effect after restart; `docker inspect` shows no mounts; in-container `/lampac/init.conf` differs from host file; `loaded module` set never changes no matter what you edit.

**Phase to address:**
Phase 1 (module enablement) has a step-zero mount-proof gate; every later phase inherits it.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Leave `YOUR_BOT_TOKEN` / empty secrets in `init.conf` "until later" | Deploy proceeds without waiting for BotFather | Bots silently dead (Pitfalls 4–5); placeholder may get committed and leaked | Never on the public VPS; local-only with `enable=false` |
| Copy-paste one bot token into both `TelegramAuthBot` and `TelegramBot` sections | One BotFather round-trip instead of two | Crossed bot identities (Pitfall 7); revoking one kills both | Never — bots have different roles and rate limits |
| Commit real `init.conf` with secrets to "share with family/team" | Easy distribution | Token leak = anyone can drive your bots, spam subscribers, burn TMDB quota; `mutations_api_secret` leak = auth bypass primitive | Never — placeholders + out-of-band secret delivery only |
| Skip `mods/` copies, edit image manifests directly | Fewer files, faster first boot | Wiped on every image update (Pitfall 1); unrepeatable deploys | Never |
| Enable AdminPanel/DatabaseEditor "temporarily open, will add auth later" | Quick admin access | Full DB read/write + config surface on the public internet (see Security Mistakes) | Never on public VPS — accsdb+WAF first, always |
| Reuse one `mutations_api_secret` across environments (dev + prod VPS) | One secret to manage | Dev log leak compromises prod auth mutations | Never — per-environment secrets |
| Leave `lowMemoryMode` + tiny pool buffers at defaults for a public box | Lower RAM | Proxy buffering stalls under concurrent streams; hard to distinguish from upstream failures | Acceptable for ≤10 personal users; revisit if sharing wider (`base.conf:60-73`) |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|---------------|------------------|
| BotFather → `bot_token` | Pasting the HTTP API token with whitespace/newline, or the BotFather *management* token | Trim; token goes in exactly one section per bot; verify with `/getMe`-equivalent liveness (`[@user] запущен!` log) |
| Telegram Login Widget data → TelegramAuth | Assuming any Telegram user is auto-admitted; leaving `auto_provision_*` + `owner_telegram_ids` at defaults | Decide the admission policy explicitly: closed (owner approves via `/setuser`) vs auto-provision with role/expiry (`auto_provision_role=user`, `auto_provision_expires_days`, `auto_provision_activate_immediately=false` default = pending). Pending UIDs are NOT in accsdb until approved (`TelegramAuthBotSession.Admin.cs:336`) |
| TMDB → Tg-notify covers | Shipping Tg-notify with empty `tmdb_api_key` | Without key: subscriptions work but no covers/descriptions; `GetTmdbEpisodeInfo` calls fail silently per-subscription (`ModInit.cs:620-637`). Set `tmdb_api_key` + `tmdb_lang=ru-RU` in the `TelegramBot` section |
| `lampac_host`/`externalids` → Tg-notify KP resolution | Leaving `lampac_host` unset or pointing at `localhost` inside Docker | `GetKpId` calls `{lampac_host}/externalids` (`ModInit.cs:1006`); must be the VPS-reachable base URL with valid `token`, else VideoHub-source KP ids never resolve and episode checks degrade |
| Trakt (optional, Tg-notify) | Adding Trakt client-id/secret incorrectly and assuming failure is fatal | Trakt is best-effort with TMDB fallback (`ModInit.cs:480-485` "not found, using TMDB"); verify TMDB path first, Trakt second |
| `LampaWeb.customPlugins` → `{localhost}/tg-notify.js` | Hardcoding `http://localhost:9118/tg-notify.js` | `{localhost}` must resolve to the public base URL for remote clients; the controller searches 6 candidate paths (`TgNotifyController.cs:21-26`); verify the plugin URL loads from OUTSIDE the VPS, not just curl-on-box |
| Reverse proxy (nginx/Cloudflare) → `IsLocalIp`/`KnownProxies` | Trusting `X-Forwarded-For` without configuring `KnownProxies` | Mis-marked "local" requests bypass WAF + accsdb entirely (CONCERNS.md Known Bug); set `KnownProxies` / `listen.frontend` correctly (`Core/Startup.cs`, `ListenConf.cs`) |
| GitHub module registry → `ModuleRepository` | Adding a third-party `repository.yaml` source casually | Download→extract→Roslyn-compile→load runs with cert validation DISABLED and no signature check (CONCERNS.md RCE-shaped pipeline); compromised source = full server RCE. Pin sources, prefer first-party only |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| In-memory rate-limit/brute-force maps on a public box | RAM growth, cleanup lag under scan bursts (`WAF.BruteForceByMinute`, `RchClient.clients`, `Accsdb` memory-cache counters) | Keep single-replica; expose counts; add caps; move to distributed store only if multi-instance | Sustained botnet scanning of a public 9118 |
| Per-request regex over WAF `limit_map` | Latency creep as rules accumulate (`WAF.cs:328-346`, uncompiled per-request `Regex.IsMatch`) | Prefer exact-path rules; keep pattern count small; note TelegramAuth injects `^/tg/auth` limit 5/s (`ModInit.cs:45-48`) — don't duplicate it | Dozens of custom patterns on a busy box |
| Tg-notify polling timer vs many subscriptions | Overlapping `CheckAll` runs, duplicate notifications, TMDB 429s | Stagger check intervals; keep subscription count modest; watch `Timer error` / `Check error` log lines (`ModInit.cs:162,422`) | 100+ subscriptions on default timers |
| `lowMemoryMode` pool caps under concurrent proxy streams | Stalled/range-request failures blamed on balancers | Raise `pool.Buffer*` for a shared box; monitor `serverproxy.buffering` behavior | Several concurrent HLS/proxy streams |
| Disk-backed HLS/file caches without quota | `/lampac/cache` fills the VPS disk over weeks | Mount/persist cache volume + janitor/monitor disk usage (compose has the volume line commented by default) | Long-running public instance |

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| AdminPanel/DatabaseEditor public without accsdb | Full config + SQLite read/write to the internet; docs explicitly warn against publishing admin without auth | `accsdb.enable=true` (forced by TelegramAuth anyway) + WAF on + verify anonymous fetch of `/admin*` is denied |
| Relying on WAF `ipsAllow` as the access boundary | BUG: `ipsAllow` branch assigns to `ipsDeny` (`Core/Middlewares/WAF.cs:108`) — allow-list is a no-op, deny set gets clobbered | Use `whiteIps` exact-match until fixed; never treat `ipsAllow` as enforced; add startup log assert |
| Trusting WAF/accsdb for `/proxy*` and "local" requests | Blanket `/proxy` accsdb bypass (`Accsdb.cs:104-105`) + local/anonymous WAF skip (`WAF.cs:148-156`): unauthenticated open-proxy bandwidth burn / SSRF-adjacent fetch oracle | Scope the `/proxy` exemption to exact playback paths; per-IP rate limits on anonymous proxy controllers; correct `KnownProxies` so "local" can't be spoofed |
| Plaintext `bot_token` / `mutations_api_secret` / `tmdb_api_key` / `passwd` in committed `init.conf` | Secret leak → bot takeover, auth-mutation forgery, quota burn, root-password cookie auth (`Accsdb.cs:60-78` compares `accspasswd` cookie to `rootPasswd` with `==`) | Placeholders + `.gitignore`d live files; secrets guide delivered out-of-band; rotate anything ever committed |
| Leaving `ValidateRequest`/`ValidateIdentity`/`BlockedBots` off on a public box | Malformed/bot traffic reaches every module controller | Enable per docs `/configuration/security`; verify with hostile-request smoke (bad paths, bot UAs) |
| Enabling every proxy module "just in case" (TmdbProxy+CubProxy+CorsMedia+ProxyLimiter+Corseu+CacheMedia) | Each `[AllowAnonymous]` proxy endpoint widens the abuse surface | Enable only the proxies the 14-module set needs; ProxyLimiter in front; monitor proxied-host cardinality |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Gate misconfigured → `deny.js` for everyone | Family sees a block page, assumes "server down", spams the operator | After every auth-config change, open the client URL in a private window yourself before announcing |
| Two-login confusion (password vs Telegram) with no guidance | Users try accsdb password on the Telegram bot and vice versa | One-paragraph client guide: which login for TV vs phone; where the gate bot lives (`kino3set_bot`); who approves access |
| Approval limbo: user links Telegram, waits, nothing happens | Pending UID is NOT in accsdb; no access, no explanation (`Admin.cs:336`) | Tell users approval is manual (or set auto-provision policy); tell admins `/users` pending queue is part of their routine |
| Tg-notify subscribed but silent (no TMDB key / wrong plugin URL) | "Notifications don't work" reports with no client-side error | After subscribing, force a `/check` and confirm delivery; verify plugin URL from the actual client network |
| Root-password cookie + 404-masking on guess-limit | Legit admin locked into mysterious 404s after 10 bad guesses (`Accsdb.cs:60-78`) | Document the lockout behavior; use a password manager; don't share the cookie across browsers |

## "Looks Done But Isn't" Checklist

- [ ] **Modules "enabled":** Often missing SkipModules removal — verify `docker logs | grep "loaded module"` lists all 14 + TelegramAuth + TelegramAuthBot + Tg-notify, not just config presence.
- [ ] **Telegram bots "configured":** Often missing live tokens — verify POSITIVE log lines (`[@user] запущен!`, `Starting polling loop...`), absence of "bot_token … пустой" / "модуль отключён" lines.
- [ ] **Secrets "set":** Often missing the *shared* secret match — verify `TelegramAuth.mutations_api_secret == TelegramAuthBot.mutations_api_secret != ""` AND an admin `/users` round-trip.
- [ ] **Auth Gate "on":** Often missing one of three flags — verify served JS contains the gate (bot username embedded), not `deny.js`, fetched as an anonymous client.
- [ ] **accsdb "has users":** Often missing real placeholders — verify anonymous `lite/events` is gated AND a placeholder login succeeds (both sides, not just the gate).
- [ ] **Tg-notify "working":** Often missing TMDB key + reachable plugin URL — verify `/check` delivers, covers render (needs `tmdb_api_key`), and `{host}/tg-notify.js` loads off-box.
- [ ] **Config "applied":** Often missing volume mounts — verify a marker change in host `init.conf` takes effect after restart (else you're editing a file the container never reads).
- [ ] **WAF "protecting":** Often missing the `ipsAllow` bug + bypass awareness — verify with hostile requests (outside-IP vs allow-list, `/proxy*` anonymous, spoofed `X-Forwarded-For`), not config review.
- [ ] **Admin "secured":** Often missing anonymous-access test — verify unauthenticated `/admin*` is denied from the public interface.

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Image update wiped manifest edits | MEDIUM | Recreate as `mods/` copies; re-pull; re-run `loaded module` grep; commit `mods/` + `init.conf` (placeholders) so rebuild is declarative |
| SkipModules silent no-load | LOW | Remove names from both SkipModules lists; restart; grep logs; add grep to smoke test so it never regresses |
| Accidental accsdb lockout (TelegramAuth side-effect) | LOW | `docker exec` edit `init.conf` (`accsdb.enable` / users) or restore last-known-good `init.conf` backup; keep a versioned backup of every working `init.conf` |
| Secret mismatch / leaked secret | MEDIUM | Generate new `openssl rand -hex 32`; set in BOTH sections; restart; revoke/reissue bot tokens via BotFather if ever committed; rotate TMDB key if abused |
| Everyone on `deny.js` | LOW | Check the triple (accsdb + gate.enabled + botUsername, no `@`); fetch served JS anonymously to confirm gate vs deny; fix + restart |
| Crossed bot tokens | LOW–MEDIUM | Per-bot re-verification (`/users` vs `/check` vs gate JS); rename bots distinctly; document the identity table |
| Mounts ignored (volumes commented) | LOW | Uncomment full volumes block; `docker compose up -d`; marker-change proof; never debug further until proven |
| WAF bypass / open proxy abuse | HIGH | Emergency: restrict at firewall/security-group to known IPs; then fix `KnownProxies`, scope `/proxy` exemption, enable limiter; audit access logs for proxied-host cardinality |
| Committed secrets | HIGH | Rotate ALL exposed credentials immediately (bot tokens, TMDB, mutations secret, root passwd); purge from git history; verify no forks/caches retain them |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Built-in manifest edits wiped | Phase 1 — module enablement via `mods/` | Fresh `docker pull` + `up` still loads all modules; `git status` clean of manifest edits |
| SkipModules silent no-load | Phase 1 — module enablement | `loaded module` grep covers 14+3 modules |
| Volumes commented → config ignored | Phase 1 — step-zero mount proof | Marker change in host `init.conf` visible after restart |
| TelegramAuth force-enables accsdb | Phase 2 — dual-auth (atomic accsdb+Telegram) | Anonymous gated + placeholder login works, same change |
| `mutations_api_secret` mismatch/empty | Phase 2 — dual-auth | Secrets equal + non-empty; admin `/users` round-trip succeeds |
| `bot_token` empty/placeholder, no polling | Phase 2 (AuthBot) + Phase 3 (notify) | Positive "запущен / polling" log lines; negative lines absent |
| Auth Gate triple-condition → `deny.js` | Phase 2 — dual-auth | Anonymous fetch of served JS shows gate, not deny |
| Three-bot identity mix-up | Phase 2 then Phase 3 (separate verifications) | Per-bot table: gate JS vs `/users` vs `/check` each pass |
| Tg-notify without TMDB key / bad `lampac_host` / bad plugin URL | Phase 3 — Tg-notify | `/check` delivers with covers; plugin URL loads off-box |
| AdminPanel/DatabaseEditor public without auth | Phase 4 — public hardening | Anonymous `/admin*` denied from public interface |
| WAF `ipsAllow` bug + local/`/proxy` bypasses | Phase 4 — public hardening | Hostile-request smoke (outside IP, `/proxy*`, spoofed XFF) |
| Committed secrets | Every phase (convention) + Phase 4 secrets guide | Repo grep for tokens returns only placeholders; guide covers BotFather/TMDB/Trakt/KP + `openssl rand -hex 32` |

## Sources

- Repo code (HIGH): `Modules/Community/TelegramAuth/ModInit.cs`, `TelegramAuthController.cs:462-472`, `TelegramAuthStore.cs`; `Modules/Community/TelegramAuthBot/*` (`TelegramAuthBotConf.cs`, `TelegramAuthBotHostedService.cs:34-43`, `TelegramAuthBotSession.Admin.cs`, `TelegramAuthBotSession.UserFlow.cs`, `LampacTelegramAuthHttpClient.cs:181-182`); `Modules/Tg-notify.bot/ModInit.cs:123-196`, `TelegramBotConf.cs`, `TgNotifyController.cs:14-26`; `Modules/LampaWeb/Controllers/ApiController.cs:702-729,894-904`, `Models/TelegramAuthGateConf.cs`, `LampaPluginBuilder.cs`; `config/base.conf`, `config/example.init.conf`; `docker-compose.yaml:31-44`; `Core/Middlewares/WAF.cs`, `Core/Middlewares/Accsdb.cs:60-78,101-105`; `Shared/Services/Module/ModuleRepository.cs:890-985`
- Codebase audits (HIGH): `.planning/codebase/CONCERNS.md` (WAF `ipsAllow` bug, local/anonymous + `/proxy` bypasses, plaintext cookie auth, TLS validation disabled, RCE-shaped module pipeline, open-proxy surface), `INTEGRATIONS.md` (Telegram Bot API isolation, SQLite-only, file-based config), `ARCHITECTURE.md` (SkipModules/LoadModules filtering, `EventListener` lifecycle)
- Upstream docs (MEDIUM, referenced in PROJECT.md, not vendored): `https://docs.lampac.dev/modules/telegram-auth`, `/modules/telegram-auth-bot`, `/modules/tg-notify`, `/modules/community`, `/configuration/security` — phase guides should re-verify gate/bot field names against these before plan lock
- Gaps (need phase-specific research): exact `TelegramBot` section schema beyond `TelegramBotConf.cs` (Trakt/KP sub-keys); `accsdb` user-entry schema for placeholders (`AccsConf.cs:78` + `users.json` shape); WAF `whiteIps` vs `ipsAllow` semantics post-fix; whether `deny.js` fallback also triggers when `accsdb` has zero users

---
*Pitfalls research for: Lampac module configuration + Telegram auth + Tg-notify (public VPS)*
*Researched: 2026-09-18*
