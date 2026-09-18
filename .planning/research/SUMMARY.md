# Project Research Summary

**Project:** Lampac 14-module config + accsdb + TelegramAuth/Bot + Tg-notify (brownfield, config-only)
**Domain:** Self-hosted media aggregator (Lampac NextGen modular monolith on ASP.NET Core) — module enablement, dual login, episode/dub notifications, public-VPS hardening
**Researched:** 2026-09-18
**Confidence:** HIGH

## Executive Summary

This is a **configuration-only brownfield milestone** on the existing Lampac NextGen codebase (.NET 10, Docker Compose, port 9118): no new source code, no new packages. The deliverable is a working `init.conf` + `users.json` + `mods/` overlay + secrets guide that boots 14 modules, gates the instance behind accsdb login, adds Telegram QR login (Auth Gate on `kino3set_bot`), and ships Tg-notify episode/dub subscriptions — all hardened with WAF for a public VPS. Experts build this file-first: `base.conf` supplies defaults, `init.conf` overrides via `ModuleInvoke.Init` section-merge, `mods/` copies enable the six repo-disabled modules, and a 1-second watcher hot-reloads runtime knobs (listener/module-set changes still need restart).

The recommended approach follows the architecture's own dependency order: **prove the Docker volume mount first** (the compose `volumes:` block ships commented out — host edits are silently ignored otherwise), then enable all 14 modules and verify `loaded module` log lines, then deliver accsdb + Telegram as one atomic step (TelegramAuth force-enables accsdb in code), then Tg-notify (needs the accsdb service token + TMDB key), and finally public hardening (WAF, admin lockdown, secrets hygiene). Every phase verifies with **positive liveness signals** (log lines, served-JS content, bot round-trips), never config presence.

The key risks are all silent failures: SkipModules silently drops modules that are `enable:true`; empty `bot_token` leaves bots dead with the container "healthy"; the Auth Gate's triple-condition (accsdb + gate flag + botUsername) silently falls back to a full-block `deny.js`; mismatched `mutations_api_secret` breaks admin binds while user login keeps working; and the WAF `ipsAllow` allow-list is a no-op bug (use `whiteIps`). Add the real security surface: known `/proxy*`/local-request accsdb bypasses and disabled-cert module downloads mean admin/proxy routes must sit behind accsdb + WAF + network restriction. Mitigation is a "Looks Done But Isn't" checklist per phase (see PITFALLS.md) plus placeholders + `SECRETS-GUIDE.md` instead of committed secrets.

## Key Findings

### Recommended Stack

Everything is bundled in the official image or expressed as config files — **no new dependencies**. The pinned toolchain is .NET runtime 10.0.12 / SDK 10.0.401 (Dockerfile ARGs; `Shared.csproj` targets `net10.0`) — do not retarget, Roslyn-compiled dynamic modules assume it. (Details: STACK.md)

**Core technologies:**
- Lampac NextGen on ASP.NET Core (.NET 10.0.12) — host platform; keep pinned toolchain
- Official Docker image via `docker-compose.yaml` (port 9118) — delivery vehicle; uncomment the whole `volumes:` block
- `init.conf` (JSON) next to `Core.dll` — the single configuration surface; hot-reloads runtime sections
- `mods/` overlay directory — enable the six manifest-disabled modules (Music, AdminPanel, DatabaseEditor, Tg-notify.bot, TelegramAuth, TelegramAuthBot) by copying + flipping `enable`, never editing in-image manifests
- `BaseModule.SkipModules` / `LoadModules: [".*"]` gating — second independent filter; remove `Sync`, `TimeCode`, `TelegramAuth`, `TelegramAuthBot` from skip lists

**Supporting (all bundled, config-only):** accsdb (detailed `users[]`), WAF + MaxMind GeoLite2, TelegramAuth + TelegramAuthBot pair (identical `mutations_api_secret`), Tg-notify.bot + `tg-notify.js` (TMDB v3 key mandatory, Trakt/KP optional), LampaWeb host (gate flag + `customPlugins`, `sync:true` + `bookmark/timecode:false`), AdminPanel + DatabaseEditor (behind passwd + WAF + proxy/VPN), TmdbProxy/CubProxy/CorsMedia/ProxyLimiter, Sync/Storage/TimeCode/SyncEvents.

### Expected Features

**Must have (table stakes):**
- Online aggregator (`/online.js`, `/lite/*`) + LampaWeb client hosting (`/`, `/lampainit.js`) — without these the server is an empty shell
- accsdb login/password gate (`deny.js` + `/testaccsdb` + token URLs) — foundation the Telegram gate requires
- WAF + rate limits (+ reverse-proxy `X-Forwarded-For`/`KnownProxies`) — non-negotiable on a public VPS
- Sync orchestrator + Storage + TimeCode together — bookmarks yes / positions no if TimeCode stays skipped (starter config excludes both)
- TmdbProxy + CubProxy + CorsMedia + ProxyLimiter — metadata, search backend, CORS relay, stream protection
- Secrets hygiene (placeholders + guide, live `init.conf` gitignored) + `loaded module` log verification — the milestone's definition of done

**Should have (competitive — this milestone's reason to exist, in priority order):**
- Telegram Auth Gate (fullscreen QR overlay, triple precondition, 10 s poll) — TV-friendly login moment
- TelegramAuthBot (long-polling UID binder + admin commands, shared secret) — closes the login loop
- Tg-notify subscriptions (Trakt/TMDB + Mirage/Collaps/VideoHub voice checks, `CheckAll` loop, `/start /list /check /help /unlink`) — turns the player into a service
- Music module (catalog, imports, LRC, `/music/stream` relay; `z3fm_*` stays off) — household media hub
- LampacApk signed APK builder (`/lampac.apk`; JDK inside image; back up `.jks` + `.pass`) — one-tap Android onboarding
- AdminPanel (`/adminpanel`) + DatabaseEditor (Sync/TimeCode browser) — browser-based ops, never exposed bare
- SyncEvents (`/nws` WebSocket push) — instant cross-device updates; verify after basic sync

**Defer (v2+):**
- TorrServer / JacRed / DLNA / GStreamer / Tracks / Transcoding / Catalog — unsanitized-request surface, needs separate security review + network isolation
- Paid providers (Rezka/Filmix) — unrequested purchased tokens
- Non-Docker targets (systemd/Helm/K8s) — user standardized on Compose
- Music depth, APK HTTPS bake-in, ProxyLimiter tuning, SyncEvents realtime verification — v1.x triggers after validation

### Architecture Approach

File-driven modular monolith: `base.conf` → `init.conf` merge into the `CoreInit` singleton (`ModuleInvoke.Init` per section, 1-sec watcher hot-reload) → `Core/Startup.cs` middleware pipeline (WAF → Authorization → Accsdb → module hooks) → three subsystems sharing a UID-as-identity join key (`lampac_unic_id`): **Auth** (TelegramAuth `/tg/auth/*` + `AccsdbUidSync` → `users.json` rows + TelegramAuthBot long-poller), **Client shell** (LampaWeb builds `lampainit.js`, injects `deny.js` or `telegram_auth_gate.js`), **Notify** (Tg-notify.bot subscriptions + `CheckAll` timer that self-loops into own `/lite/*` + `/externalids` with `lampac_token`). Key patterns: section-merge config, hot-reload, UID bridge, `{localhost}`-templated plugin injection, self-loop balancer polling. (Details: ARCHITECTURE.md)

**Major components:**
1. Config layer (`init.conf` + `mods/` + `SkipModules` filter + watcher) — decides what exists; typos fail silent, verify via `current.conf` + `loaded module` logs
2. Auth subsystem (accsdb middleware + TelegramAuth API/store + TelegramAuthBot poller + `mutations_api_secret` contract) — Telegram identity materializes as `users.json` rows the middleware accepts
3. Client shell (LampaWeb + Auth Gate + plugin builder) — serves UI and injects exactly one of `deny.js` / gate overlay; never register the gate script in both flag and `customPlugins`
4. Notify subsystem (Tg-notify.bot + `tg-notify.js` + `database/tgnotify/*.json`) — subscribe via `/api/tg/*`, hourly self-loop checks, Telegram send with TMDB stills
5. Shared kernel + stores (`RequestModel`/`AccsUser`, WAF `limit_map`, HybridCache; `users.json`, notify JSONs; Telegram/TMDB/Trakt/KP externals)

### Critical Pitfalls

Top items from PITFALLS.md (8 critical total — all HIGH confidence, repo-code-grounded; see file for the rest):

1. **Editing built-in manifests instead of `mods/` copies** — image rebuilds/`ModuleRepository` sync wipe the change. Never touch in-image manifests; ship `mods/` copies + persist the mount.
2. **`enable:true` but still in `SkipModules` → silent no-load** — two independent kill-switches; skipped modules are filtered before compile with no error. Remove names from BOTH skip lists; exit-check is the log grep, not the edit.
3. **TelegramAuth silently force-enables accsdb** (`ModInit.cs:51-52`) — enabling Telegram "to try" locks out anonymous users like an outage. Deliver accsdb placeholders + Telegram atomically.
4. **`mutations_api_secret` mismatch/empty** — admin binds fail while user login works, hiding the break. One `openssl rand -hex 32` value pasted in both sections; verify with bot `/users`, not just login.
5. **`bot_token` empty/`YOUR_BOT_TOKEN` → polling never starts, container "healthy"** — both bots just `Console.WriteLine` and return. Assert POSITIVE liveness (`[@user] запущен!`, `Starting polling loop...`).
6. **Gate triple-condition → silent `deny.js` wall** — needs `accsdb.enable && gate.enabled && botUsername` (no `@`). Verify served JS content anonymously, not config review.
7. **Three-bot identity mix-up** (gate display `kino3set_bot` vs AuthBot token vs Notify token) — crossed credentials send users to a bot that can't approve them. Separate bots, per-bot verification table, never configure both tokens in one sitting.
8. **Host `init.conf` edits ignored (volumes commented out)** — step-zero mount proof with a marker change before any auth/module debugging.

Plus security-critical: WAF `ipsAllow` bug (use `whiteIps`), `/proxy*` + local/anonymous bypasses (scope exemptions, fix `KnownProxies`), plaintext secrets in git (placeholders only), AdminPanel-without-auth exposure, cert-validation-disabled module pipeline (first-party sources only).

## Implications for Roadmap

Suggested 4-phase structure (mirrors ARCHITECTURE.md §Suggested Build Order and PITFALLS.md §Pitfall-to-Phase Mapping):

### Phase 1: Mount + Module Enablement (foundation)
**Rationale:** Nothing else resolves without the host booting the right files — the compose `volumes:` block ships commented out, so step zero is proving the mount, then enabling all 14 (+3 Telegram) via `mods/` + `SkipModules` cleanup.
**Delivers:** `lampac-docker/` layout, mounted `init.conf`/`passwd`/`mods/`, all 14+3 modules loading (`loaded module` grep), `current.conf` sane.
**Addresses:** Table stakes — Online, LampaWeb, Sync/Storage/TimeCode, proxy trio + limiter, log verification (FEATURES.md P1 core).
**Uses:** `init.conf`, `mods/` overlay, `LoadModules: [".*"]` + curated `SkipModules`, `docker compose` + marker-change proof.
**Avoids:** Pitfalls 1, 2, 8 (manifest edits wiped, silent no-load, ignored mounts).

### Phase 2: Dual Auth — accsdb + Telegram Gate + AuthBot (atomic)
**Rationale:** TelegramAuth force-enables accsdb in code, so password gate + Telegram backend + gate UI must land together; the gate triple-condition and shared secret only verify end-to-end.
**Delivers:** `accsdb` placeholders (`users.json` + `passwd`), `TelegramAuth` API reachable (`/tg/auth/status`), `TelegramAuthBot` polling with own token + matching `mutations_api_secret`, gate overlay on `kino3set_bot` for unknown UIDs with `deny.js` fallback otherwise, admission policy decided (owner-approval vs auto-provision).
**Addresses:** accsdb gate + Telegram Auth Gate + AuthBot (FEATURES.md P1 auth).
**Uses:** Detailed `users[]`, `openssl rand -hex 32` shared secret, `telegramAuthGate` flag only (never dual-register gate script).
**Avoids:** Pitfalls 3, 4, 5 (AuthBot token), 6, 7 (auth side).
**Verification:** Anonymous `lite/events` gated + placeholder login works; served JS contains gate (username embedded); `/start link_{uid}` → bind round-trip; admin `/users` succeeds.

### Phase 3: Tg-notify Subscriptions (notify loop)
**Rationale:** Depends on Phase 1 (balancer routes) + Phase 2 (`lampac_token` service UID, UID vocabulary); token/key failures degrade silently to "no new episodes", so verify delivery, not config.
**Delivers:** `TelegramBot` section (own token, `tmdb_api_key`, `lampac_token`, optional Trakt/KP), `{localhost}/tg-notify.js` in `customPlugins`, link → subscribe → `/check` → Telegram message with covers.
**Addresses:** Tg-notify subscriptions (FEATURES.md P1 notify).
**Uses:** TMDB v3 key, VPS-reachable `lampac_host` for `/externalids` KP resolution, state in `database/tgnotify/*.json`.
**Avoids:** Pitfalls 5 (notify token), 7 (notify side of mix-up), TMDB-key/plugin-URL/`lampac_host` gotchas.
**Verification:** `/check` delivers with covers; `{host}/tg-notify.js` loads off-box (not just curl-on-box).

### Phase 4: Public Hardening + Secrets Guide + Admin Lockdown
**Rationale:** Last, with all routes known — set limits, lock admin surfaces, and ship the placeholder convention so no secret ever enters git.
**Delivers:** WAF enabled (`whiteIps`, `bruteForceProtection`, `limit_map` kept), AdminPanel/DatabaseEditor behind passwd + WAF + proxy/VPN, `SECRETS-GUIDE.md` (BotFather ×2, TMDB v3, Trakt, KP, `openssl rand -hex 32`), repo grep shows placeholders only, hostile-request smoke passed.
**Addresses:** WAF, secrets hygiene, AdminPanel/DatabaseEditor (FEATURES.md P1 + P2 ops).
**Avoids:** `ipsAllow` bug, `/proxy*`/local bypasses, open-proxy over-enablement, committed secrets, "temporarily open admin".

### Phase Ordering Rationale

- **Dependency order:** mount → modules → accsdb+Telegram (atomic, code-coupled) → notify (needs service token + routes) → hardening (needs full route map). No phase can move earlier without hitting a silent-fallback wall.
- **Grouping:** each phase owns one verification story (log grep → auth round-trips → notification delivery → hostile-request smoke), matching the subsystem boundaries in ARCHITECTURE.md.
- **Pitfall avoidance:** the phases are sequenced so every silent failure has its positive-liveness check in the same phase that introduces it (Pitfall-to-Phase Mapping, PITFALLS.md).

### Research Flags

Phases likely needing deeper research during planning (`--research-phase`):
- **Phase 2:** admission-policy details (`auto_provision_*` + `owner_telegram_ids` semantics) and exact accsdb `users.json` placeholder schema — flagged as gaps in PITFALLS.md Sources.
- **Phase 3:** exact `TelegramBot` section schema beyond `TelegramBotConf.cs` (Trakt/KP sub-keys) — flagged as gap; re-verify against `docs.lampac.dev/modules/tg-notify` before plan lock.
- **Phase 4:** WAF `whiteIps` vs `ipsAllow` semantics post-fix + `/proxy*` exemption scoping — hostile-request smoke design needs code-level confirmation.

Phases with standard patterns (skip research-phase):
- **Phase 1:** `mods/` + `SkipModules` + compose-mount workflow is fully documented in first-party docs and verified against repo manifests — standard pattern.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All key claims verified against docs.lampac.dev (2026-09-18) + repo files (Dockerfile, csproj, compose, base.conf, manifests); only image-tag freshness is MEDIUM |
| Features | HIGH | First-party `docs/modules/*.mdx` + codebase maps; parent repo declared source of truth |
| Architecture | HIGH | Verified against repo source (CoreInit, Startup pipeline, all four subsystem module trees) + official docs cross-check |
| Pitfalls | HIGH | Grounded in repo code line references + codebase audits; MEDIUM only on upstream-docs behavior not vendored in repo |

**Overall confidence:** HIGH

### Gaps to Address

- **Exact `TelegramBot` section schema (Trakt/KP sub-keys):** only `TelegramBotConf.cs` was mapped — re-verify field names against `docs.lampac.dev/modules/tg-notify` during Phase 3 planning before plan lock.
- **accsdb placeholder user-entry schema:** `AccsConf.cs:78` + `users.json` shape need confirmation during Phase 2 planning (build one placeholder, test login, then templatize).
- **WAF `whiteIps` vs `ipsAllow` semantics post-fix:** confirm current code behavior during Phase 4 planning; design hostile-request smoke around `whiteIps` exact-match until proven otherwise.
- **Empty-`users.json` gate behavior:** whether `deny.js` fallback also triggers when accsdb has zero users is unconfirmed — Phase 2 plan should test explicitly.
- **Upstream freshness:** image rolling tag + `yumata/lampa` tree pin currency not re-verified — pin or note at Phase 1 execution.

## Sources

### Primary (HIGH confidence)
- https://docs.lampac.dev/modules/overview — module catalogue, manifest+SkipModules dual-filter, `mods/` rule
- https://docs.lampac.dev/modules/community — Community pair enablement, shared-secret rule
- https://docs.lampac.dev/modules/telegram-auth — Auth Gate triple-condition, `mutations_api_secret`, `/tg/auth/*` routes, double-wiring warning
- https://docs.lampac.dev/modules/telegram-auth-bot — bot section fields, no-commit warning
- https://docs.lampac.dev/modules/tg-notify — `TelegramBot` fields, token-empty behaviour, `customPlugins` wiring, `/api/tg/*` routes
- https://docs.lampac.dev/modules/lampa-web — `telegramAuthGate`, `initPlugins`/`customPlugins` dedup, sync orchestrator rule
- https://docs.lampac.dev/configuration/overview — `init.conf`/`base.conf`/watcher model, `SkipModules`/`LoadModules` semantics
- https://docs.lampac.dev/configuration/security — WAF fields, accsdb formats, public-access module warnings
- Repo: `Dockerfile` (DOTNET 10.0.12/10.0.401), `Shared/Shared.csproj` (net10.0), `docker-compose.yaml`, `config/base.conf`, `config/example.init.conf`, manifests + `init.merge.example.json` ×3, `Shared/CoreInit.cs`, `Core/Startup.cs`, `Core/Middlewares/{Accsdb,WAF}.cs`, Telegram/LampaWeb/Tg-notify module trees, `.planning/codebase/` audits

### Secondary (MEDIUM confidence)
- Image tag freshness / upstream `yumata/lampa` tree pin currency — not re-verified
- Telegram Bot API long-polling single-consumer semantics — standard behavior corroborated by two independent `GetUpdates` loops; smoke-test with two bots
- Upstream docs behavior not vendored in repo (gate/bot field names) — re-verify before plan lock

### Tertiary (LOW confidence)
- None — no finding rests on single-source inference alone.

---
*Research completed: 2026-09-18*
*Ready for roadmap: yes*
