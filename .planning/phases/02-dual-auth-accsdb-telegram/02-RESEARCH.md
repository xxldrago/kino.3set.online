# Phase 2: Dual Auth (accsdb + Telegram) - Research

**Researched:** 2026-09-19
**Domain:** Lampac NextGen config-only auth wiring (accsdb + TelegramAuth/TelegramAuthBot + LampaWeb Auth Gate)
**Confidence:** HIGH

## Summary

Phase 2 is a pure-configuration phase: no C# changes, no new packages, no new volumes. All backend behavior already exists in the image; the work is four `init.conf` sections plus two verbatim `mods/` copies with a manifest flag flip. The single most important mechanism the planner must internalize is the **atomic coupling**: `TelegramAuth.ModInit` force-enables accsdb in code (`if (CoreInit.conf != null && conf.enable) CoreInit.conf.accsdb.enable = true;` [VERIFIED: Modules/Community/TelegramAuth/ModInit.cs:51-52]), so the pair and accsdb cannot be shipped or verified independently — exactly as CONTEXT D-06 states.

Verification is local-first and API-level because the placeholder `bot_token` means Telegram long polling never starts (empty/invalid token → bot logs and returns, container stays healthy [VERIFIED: Modules/Community/TelegramAuthBot/Services/TelegramAuthBotHostedService.cs:34-40]). The live-Telegram leg (`/start link_{uid}` in a real client) is therefore **manual-only**; everything the acceptance checks require can be proven with curl: gate content in `lampainit.js`, `GET /tg/auth/status?uid=`, and `GET /tg/auth/admin/users` with the shared secret header.

**Primary recommendation:** Extend the Phase 1 config source-of-truth (`config/phase1.init.conf`) with four sections (`accsdb` + `users[]`, `TelegramAuth`, `TelegramAuthBot`, `LampaWeb.telegramAuthGate`), copy both Community modules verbatim into `mods/` with `"enable": true`, drop the pair from the full-explicit `SkipModules` list, then verify via anonymous `lampainit.js` gate content + `/tg/auth/*` round-trips after `down+up`.

## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Placeholder users in `users[]` array format (`{id, expires}` per user), not the compact `accounts` string — explicit per-user expiry, matches docs detailed format
- **D-02:** Closed admission — `auto_provision_users: false`, `owner_telegram_ids: [placeholder]`, provision role `user`; unknown Telegram IDs do not self-create accounts
- **D-03:** `mutations_api_secret` identical non-functional placeholder (`GENERATE_A_LONG_RANDOM_SECRET`) in both TelegramAuth and TelegramAuthBot sections; `bot_token` placeholder; real values via Phase 4 secrets guide, never committed
- **D-04:** Auth Gate via `LampaWeb.telegramAuthGate` flag only (`enabled: true`, `botUsername: kino3set_bot`); NO duplicate `telegram_auth_gate.js` in `customPlugins` (double-polling trap per docs warning)
- **D-05:** TelegramAuth + TelegramAuthBot enabled via repo `./mods/` full-dir copies with `"enable": true` (same D-09 pattern as Phase 1) + removal from effective `SkipModules` (Phase 1 config already owns the full explicit list — extend it, keep array-REPLACE semantics)
- **D-06:** accsdb + pair + gate ship in one pass and verify end-to-end: anonymous JS fetch shows gate (not `deny.js`), `GET /tg/auth/status?uid=` round-trip, admin `/tg/auth/admin/users` round-trip with the shared secret
- **D-07:** Single `kino3set_bot` token placeholder serves both AuthBot and (later) Tg-notify in v1 — locked roadmap decision (OPS-03 defers second bot to v2)

### the agent's Discretion
- Exact placeholder ids/expiry dates and marker values — planner picks concrete values consistent with D-01/D-03.

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| AUTH-01 | Login via accsdb with placeholder users (check: token in plugin URL, expired access blocked) | `AccsUser`/`AccsConf` schema + `findUser` token binding + Accsdb block JSON + Validation Architecture probes below |
| AUTH-02 | Device linking via kino3set_bot (check: `GET /tg/auth/status?uid=` success after `/start link_{uid}`) | `/tg/auth/*` route shapes + bot deep-link flow + closed-admission 404 semantics; live leg is manual-only with placeholder token |
| AUTH-03 | Telegram Auth Gate instead of `deny.js` when accsdb on (check: triple condition met, QR/button point at kino3set_bot) | Gate triple-AND code location + `TelegramGateJs()` substitution + anonymous `lampainit.js` probe |
| AUTH-04 | Identical non-empty `mutations_api_secret` in both sections (check: admin `/tg/auth/admin/users` round-trip) | Header-name constant + `HasMutationAccess()` logic + empty-secret semantics |

## Project Constraints (from AGENTS.md)

- Config only via `init.conf` (+ module copies in `mods/`); never edit built-in manifests in the image [VERIFIED: AGENTS.md:13 + Modules/Community/README.md:77-79 file-override warning].
- AdminPanel/DatabaseEditor must not be published without auth; `bot_token` and `mutations_api_secret` must never be committed [VERIFIED: AGENTS.md:14].
- Gate activates only on `accsdb.enable: true` + `telegramAuthGate.enabled: true` + non-empty `botUsername`, else silent fallback to `deny.js` [VERIFIED: AGENTS.md:15 + Modules/LampaWeb/Controllers/ApiController.cs:716-729].
- `mutations_api_secret` must match in TelegramAuth and TelegramAuthBot and be non-empty in prod [VERIFIED: AGENTS.md:16 + Modules/Community/TelegramAuth/README.md:130].
- No `.env`; document new keys in `config/example.init.conf` pattern; `dotnet format` / C# conventions are irrelevant here (no code changes) [VERIFIED: AGENTS.md:80].

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Password login enforcement (accsdb) | API / Backend (Core middleware) | — | `Core/Middlewares/Accsdb.cs` short-circuits every non-anonymous request; no client cooperation needed |
| Telegram UID↔device binding API | API / Backend (TelegramAuth module) | — | `/tg/auth/*` routes + file store in `database/tgauth` are server-side |
| Bot long-polling session | API / Backend (TelegramAuthBot hosted service) | Telegram cloud | In-process `BackgroundService`, GetUpdates loop; external dependency is api.telegram.org only |
| accsdb user-row sync (Telegram UIDs → root `users.json`) | API / Backend | — | `AccsdbUidSync` writes root `users.json`; `Program.UpdateUsersDb` 1s timer merges it into `accsdb.users` |
| Auth Gate overlay (QR/button/polling) | Browser / Client (served JS) | Frontend Server (LampaWeb builds `lampainit.js`) | Gate is `telegram_auth_gate.js` content injected into `{deny}` slot at serve time; polling + storage happen in the browser |
| Login identity lookup (`?token=`/`?uid=`) | API / Backend | — | `AccsConf.findUser` binds query params to `AccsUser`; clients only carry the token |

## Standard Stack

### Core (all config, no libraries)

| Setting | Location | Purpose | Why Standard |
|---------|----------|---------|--------------|
| `accsdb` section with `users[]` | `init.conf` | Password login + placeholder identities | Only login gate the core enforces; `users[]` gives per-user expiry (D-01) [VERIFIED: Shared/Models/AppConf/AccsConf.cs:39-41] |
| `TelegramAuth` section | `init.conf` | `/tg/auth/*` API + UID→accsdb sync + WAF limit injection | Field shape is fixed by `TelegramAuthConf`; copy the module's own example template |
| `TelegramAuthBot` section | `init.conf` | Bot long-poller + secret parity | Same secret key name as TelegramAuth; `lampac_base_url` default already points at the in-process server |
| `LampaWeb.telegramAuthGate` flag | `init.conf` | Gate overlay instead of `deny.js` | Flag-only per D-04; the only supported non-override path [VERIFIED: Modules/Community/README.md:50-73] |
| `mods/TelegramAuth`, `mods/TelegramAuthBot` verbatim copies, manifest `"enable": true` | `mods/` | Shadow built-ins without image edits | Docs-mandated; both manifests ship `"enable": false` [VERIFIED: Modules/Community/TelegramAuth/manifest.json:2, Modules/Community/TelegramAuthBot/manifest.json:2] |
| Full-explicit `SkipModules` minus the pair (11 names) | `init.conf` | Dual-gate loading: module loads only if absent from SkipModules AND manifest enabled | Arrays REPLACE on merge, so a partial list silently un-skips modules [VERIFIED: Shared/Services/Module/ModuleInvoke.cs:243-259] |

Field-level truth (verbatim quotes — planner copies these shapes):

`TelegramAuthConf` fields [VERIFIED: Modules/Community/TelegramAuth/Models/TelegramAuthConf.cs:8-36]:
`"enable", "data_dir", "legacy_import_path", "enable_import", "enable_cleanup", "max_active_devices_per_user", "mutations_api_secret" (= ""), "owner_telegram_ids" (long[]?), "auto_provision_users", "auto_provision_role" (= "user"), "auto_provision_lang" (= "ru"), "auto_provision_expires_days", "auto_provision_activate_immediately", "accsdb_sync_group_admin" (= 100), "accsdb_sync_group_user"`

`init.merge.example.json` (TelegramAuth) canonical values [VERIFIED: Modules/Community/TelegramAuth/init.merge.example.json:2-27]:
`"enable": true, "data_dir": "database/tgauth", "legacy_import_path": "database/legacy_tgauth", "enable_import": true, "enable_cleanup": true, "mutations_api_secret": "GENERATE_A_LONG_RANDOM_SECRET", "owner_telegram_ids": [123456789], "auto_provision_users": false, "auto_provision_role": "user", "auto_provision_lang": "ru", "auto_provision_expires_days": 0, "auto_provision_activate_immediately": false, "accsdb_sync_group_admin": 100, "accsdb_sync_group_user": 0, "max_active_devices_per_user": 5, "limit_map": [{ "pattern": "^/tg/auth", "map": { "limit": 25, "second": 1 } }]`

`init.merge.example.json` (TelegramAuthBot) canonical values [VERIFIED: Modules/Community/TelegramAuthBot/init.merge.example.json:2-12]:
`"enable": true, "bot_token": "PASTE_YOUR_TELEGRAM_BOT_TOKEN_HERE", "lampac_base_url": "http://127.0.0.1:9118", "request_timeout_sec": 10, "service_display_name": "Lampac NextGen Bot", "mutations_api_secret": "SAME_AS_TelegramAuth.mutations_api_secret", "admin_chat_ids": [], "owner_telegram_ids": [], "notify_admins_on_pending_provision": true`

`AccsUser` row shape [VERIFIED: Shared/Models/Base/AccsUser.cs:3-23]:
`"id", "ids" (= []), "IsPasswd", "expires", "group", "bypass_accsdb", "ban", "ban_msg", "comment", "params"`

`TelegramAuthGateConf` shape [VERIFIED: Modules/LampaWeb/Models/TelegramAuthGateConf.cs:3-8]:
`"enabled", "botUsername", "serviceName"` (all default false/null — `LampaWeb.ModuleConf.telegramAuthGate` is always non-null [VERIFIED: Modules/LampaWeb/Models/ModuleConf.cs:28])

### Supporting

| Setting | Purpose | When to Use |
|---------|---------|-------------|
| `limit_map` `^/tg/auth` rule | Rate-limit the auth API via WAF list injection | Copy from the TelegramAuth example (25 req/1s); code default is stricter (5/1s [VERIFIED: Modules/Community/TelegramAuth/ModInit.cs:45-48]) — example value is the documented override |
| `serviceName` in gate flag | Display name substituted into gate JS | Any string; docs example uses `"lampa"` [CITED: docs/modules/telegram-auth.mdx:34-41] |
| `owner_telegram_ids: [placeholder]` | Seeds an `admin` row in container-local `data_dir/users.json` at startup (`ApprovedBy: "owner-config"`) | Closed-admission admin bootstrap [VERIFIED: Modules/Community/TelegramAuth/Services/TelegramAuthStore.cs:44-96] |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `users[]` array (D-01) | Compact `accounts` dict (`{id: expires}`) | `MergeAccounts()` folds `accounts` into `users[]` anyway [VERIFIED: Shared/Models/AppConf/AccsConf.cs:81-108]; array is explicit per-user and matches the detailed docs format — locked by D-01, do not revisit |
| Gate flag (D-04) | `customPlugins` entry for `telegram_auth_gate.js`, or file override of `deny.js` | Both cause double `/testaccsdb` polling or are lost on update [VERIFIED: Modules/Community/README.md:47,77-88] — locked by D-04 |
| Placeholder secrets (D-03) | Real secrets now | Forbidden: real tokens must never be committed (OPS-02); real values arrive via Phase 4 guide |

**Installation (no package manager — file operations only):**
```bash
cp -R Modules/Community/TelegramAuth mods/TelegramAuth
cp -R Modules/Community/TelegramAuthBot mods/TelegramAuthBot
# then flip "enable": false → true in mods/TelegramAuth/manifest.json
# and mods/TelegramAuthBot/manifest.json (whole-dir mount already covers them [VERIFIED: docker-compose.override.yaml:11])
```

**Version verification:** N/A — no external packages. `Telegram.Bot` arrives via the vendored `references/Telegram.Bot.dll` inside the copied dir (manifest declares `"references": ["references/"]` [VERIFIED: Modules/Community/TelegramAuthBot/manifest.json:4-6]). Do NOT add NuGet references.

## Package Legitimacy Audit

No external packages are installed in this phase (config + verbatim in-repo copies only). The only binary dependency, `Telegram.Bot`, is vendored in-repo at `Modules/Community/TelegramAuthBot/references/Telegram.Bot.dll` and travels with the `mods/` copy — no registry lookup applies.

**Packages removed due to SLOP verdict:** none.
**Packages flagged as suspicious (SUS):** none.

## Architecture Patterns

### System Architecture Diagram

```
Browser (Lampa client)
  │  GET /lampainit.js  (AllowAnonymous → accsdb bypass)
  ▼
LampaWeb.ApiController.LamInit ── accsdb.enable? ──YES── triple-AND? ──YES──► {deny} = telegram_auth_gate.js (botUsername kino3set_bot embedded)
  │                                                          └─NO───► {deny} = deny.js (password modal)
  │  gate polls GET /tg/auth/status?uid=  ◄─── browser overlay (UID + t.me/kino3set_bot QR)
  ▼
TelegramAuthController (/tg/auth/*, all [AllowAnonymous])
  │ status/me/devices (open reads) │ bind/* (secret-gated iff secret non-empty)
  │ admin/* (accspasswd cookie OR X-TelegramAuth-Mutations-Secret)
  ▼
TelegramAuthStore (database/tgauth/users.json, container-local)
  │ active bound UID ──► AccsdbUidSync ──► root users.json (CWD)
  ▼
Program.UpdateUsersDb 1s timer ──► accsdb.users + RefreshUsers()
  ▼
Accsdb middleware ── blocks non-anonymous routes for unknown/expired/banned users
  │  returns {"accsdb": true, "msg", "denymsg", "user"}

Telegram cloud (only with real token; placeholder = polling never starts)
  │  /start link_{uid} ──► TelegramAuthBotHostedService (GetUpdates 100/50s)
  ▼  POST /tg/auth/bind/complete (same secret header, lampac_base_url=http://127.0.0.1:9118 in-process)
```

Middleware bypass order that makes verification possible with accsdb ON [VERIFIED: Core/Middlewares/Accsdb.cs:97-121]: `IsLocalRequest (lcrqpasswd header only) → IsAnonymousRequest → /proxy* prefix → whitepattern → white_uids → bypass_accsdb`. Anonymous routes (`/lampainit.js` [VERIFIED: Modules/LampaWeb/Controllers/ApiController.cs:684], `/tg/auth/*` per-action `[AllowAnonymous]` [VERIFIED: Modules/Community/TelegramAuth/Controllers/TelegramAuthController.cs:19,33-34]) are fetchable without credentials — D-06 probes rely on this.

### Recommended Project Structure (deltas only — Phase 1 layout unchanged)

```
config/phase1.init.conf        # EXTEND: +accsdb, +TelegramAuth, +TelegramAuthBot, +LampaWeb.telegramAuthGate; SkipModules 13→11
mods/TelegramAuth/             # NEW: verbatim copy, manifest enable:true
mods/TelegramAuthBot/          # NEW: verbatim copy incl. references/, manifest enable:true
lampac-docker/config/init.conf # gitignored runtime copy (sync step, Phase 1 pattern)
```

### Pattern 1: Dual-gate module enablement (Phase 1 D-09, reused identically)
**What:** A Community module serves traffic only when BOTH absent from effective `SkipModules` AND its manifest has `"enable": true`. Base config skips both pair modules [VERIFIED: config/base.conf:28-39 `"SkipModules": [..., "TelegramAuth", "TelegramAuthBot"]`], and both manifests ship disabled — so Phase 2 must flip both gates, exactly as Phase 1 did for Music/AdminPanel/DatabaseEditor.
**When to use:** Always for Community modules; never edit the built-in manifest (docs-mandated).

### Pattern 2: Two user stores, one identity
**What:** Static placeholders live in `init.conf → accsdb.users[]`; Telegram-bound UIDs live in root `users.json` (written by `AccsdbUidSync` with `id=deviceUid`, `params={telegram_id, telegram_username}`, `comment="telegram:{id} [@user]"` [VERIFIED: Modules/Community/TelegramAuth/Services/AccsdbUidSync.cs:57-99]); the 1s `UpdateUsersDb` timer upserts file rows into `accsdb.users` and calls `RefreshUsers()` [VERIFIED: Core/Program.cs:298-343]. Lookup is case/whitespace-insensitive over `id` + `ids` aliases, bound from `?token=`/`?account_email=`/`?uid=`/`?box_mac=` [VERIFIED: Shared/Models/AppConf/AccsConf.cs:46-79,110-131].
**When to use:** Placeholder planning (AUTH-01) touches only `users[]`; never hand-create root `users.json` — the sync owns it (deactivations call `RemoveUid` [VERIFIED: AccsdbUidSync.cs:101-125]).

### Pattern 3: Atomic force-enable
**What:** Setting `TelegramAuth.enable=true` sets `accsdb.enable=true` in the same config reload [VERIFIED: ModInit.cs:51-52]. Plan and verify them as one unit; there is no supported "TelegramAuth without accsdb" state.

### Anti-Patterns to Avoid
- **Partial `SkipModules` list:** arrays REPLACE on merge [VERIFIED: ModuleInvoke.cs:243-259] — listing only the pair re-enables every other skipped module. Always carry the full 11-name list forward.
- **Gate in both flag and `customPlugins`:** double `/testaccsdb` polling race [VERIFIED: Modules/Community/README.md:47].
- **`botUsername` with `@`:** gate substitution does not strip it in the flag path (`JavaScriptStringEncode` only [VERIFIED: ApiController.cs:892-906]); use bare `kino3set_bot`.
- **Setting `shared_passwd` in placeholders:** `/testaccsdb` treats `account_email == shared_passwd` as a self-registration endpoint that APPENDS rows to root `users.json` [VERIFIED: Modules/LampaWeb/Controllers/ApiController.cs:87-126]. Omit the field.
- **`restart` instead of `down+up`:** Phase 1 rule stands — cached responses go stale; recreate the container after config/sync changes.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| UID↔Telegram binding + expiry + device limits | Custom auth tables/endpoints | `TelegramAuth` `/tg/auth/*` + store | Handles pending/disabled/expiry/device-eviction/accsdb sync edge cases (README: oldest-active eviction + `RemoveUid`) |
| Bot session + admin commands | Custom Telegram polling | `TelegramAuthBot` hosted service | GetMe check, webhook delete, GetUpdates loop, `/setuser`→admin-patch wiring already done |
| Secret comparison | `==` on secrets | Existing `SecretEquals` (FixedTimeEquals) path via header/cookie | Timing-safe compare already in the controller [VERIFIED: TelegramAuthController.cs:482-490]; callers only send the header |
| Rate-limiting auth endpoints | Custom throttling | `TelegramAuth.limit_map` → WAF injection | `ApplyWafLimitMapFromConf` dedups by pattern and prepends [VERIFIED: ModInit.cs:62-82] |
| Password-gate UI | Custom deny page | `deny.js` / gate flag | `{deny}` slot substitution + `{cubMesage}` replacement handled by `LamInit` |

**Key insight:** Every auth behavior in AUTH-01…04 is already implemented behind config flags; Phase 2's failure modes are all "flag/shape wrong", never "code missing". Debugging should start at served content (`lampainit.js`, `/tg/auth/status`), not at code.

## Common Pitfalls

### Pitfall 1: Gate triple-AND silent fallback to `deny.js`
**What goes wrong:** Gate configured but clients see the password modal; no server error.
**Why it happens:** `LamInit` serves the gate only when `accsdb.enable && gate.enabled && !IsNullOrWhiteSpace(botUsername)`; any miss logs one Console line and serves `deny.js` [VERIFIED: ApiController.cs:716-735].
**How to avoid:** Set all three atomically; verify served bytes (`curl lampainit.js | grep kino3set_bot`), never config review alone.
**Warning signs:** Log line `LampaWeb.telegramAuthGate: enabled=true, но botUsername пустой — откат на deny.js`.

### Pitfall 2: Placeholder token = dead bot that looks healthy
**What goes wrong:** Operator expects `/start` to work; nothing happens, container "healthy".
**Why it happens:** Empty/invalid `bot_token` → hosted service logs `TelegramAuthBot: отключён (enable=false или пустой bot_token); long polling не запущен.` and returns [VERIFIED: HostedService.cs:34-40]; invalid token fails `GetMe` and returns [VERIFIED: HostedService.cs:53-58].
**How to avoid:** D-06 API-level verification (status + admin round-trips); live bot flow is explicitly manual-only until Phase 4 secrets.
**Warning signs:** Absence of `TelegramAuthBot: @... — Telegram API OK` line in startup log.

### Pitfall 3: Secret mismatch or empty secret breaks admin/bot binds asymmetrically
**What goes wrong:** User login/status works, but bot binds and admin calls 401.
**Why it happens:** `bind/complete` requires the secret only when configured (`HasConfiguredMutationsSecret() && !HasMutationAccess()` [VERIFIED: TelegramAuthController.cs:83,461-462]); admin routes always require cookie-or-secret (`HasMutationAccess()` [VERIFIED: TelegramAuthController.cs:160,464-480]); empty secret disables the header path entirely, leaving cookie-only admin.
**How to avoid:** Identical non-empty placeholder in both sections (D-03); verify with the header round-trip, not just status reads.

### Pitfall 4: Closed admission 404 misread as "bot broken"
**What goes wrong:** `bind/complete` for an unknown telegramId returns 404 `user not found`.
**Why it happens:** With `auto_provision_users: false`, the telegramId must already exist in `data_dir/users.json`; otherwise `UserNotFound` [VERIFIED: TelegramAuthController.cs:104-107]. This is D-02 working as designed.
**How to avoid:** Seed `owner_telegram_ids: [placeholder]` (startup creates `admin` row [VERIFIED: TelegramAuthStore.cs:44-96]); document that unknown-ID binds 404 until Phase 4 real IDs exist.

### Pitfall 5: `lampainit.js` Staticache masks gate changes
**What goes wrong:** Config fixed but curl still shows `deny.js`.
**Why it happens:** `LamInit` carries `[Staticache(20, always: true)]` [VERIFIED: ApiController.cs:684-686] — 20s server-side cache; `telegram_auth_gate.js` route uses manual staticache with `SetHeadersNoCache` [VERIFIED: ApiController.cs:908-913].
**How to avoid:** `down+up` (clears in-memory cache) then wait >20s before the gate assertion, or re-fetch until stable.

### Pitfall 6: Ephemeral `data_dir` across recreates
**What goes wrong:** Owner-seeded admin rows / test binds vanish after `down`.
**Why it happens:** `data_dir` defaults to container-local `database/tgauth` (no volume in override [VERIFIED: docker-compose.override.yaml:8-11]); no cache/database persistence is Phase 1 D-13 scope.
**How to avoid:** Accept for Phase 2 (placeholders re-seed on boot via `EnsureOwnerUsersAtStartup`); flag persistence for v2 if needed. Do NOT add volumes in this phase.

## Code Examples

### accsdb placeholder section (D-01 shape; ids/dates are planner's pick)
```json
// Source: shape from Shared/Models/AppConf/AccsConf.cs:39-41 + Shared/Models/Base/AccsUser.cs
"accsdb": {
  "enable": true,
  "users": [
    { "id": "owner-placeholder", "expires": "2030-01-01T00:00:00" },
    { "id": "expired-placeholder", "expires": "2000-01-01T00:00:00" }
  ]
}
```
Two rows are deliberate: the valid row proves token login, the expired row proves `now > user.expires` blocking (`expiresMesage` path [VERIFIED: Core/Middlewares/Accsdb.cs:158-164]). Omit `shared_passwd` (self-registration trap, see Anti-Patterns). Other knobs (messages, limits) inherit code/base defaults [ASSUMED — defaults not verified in this session; execution must confirm messages render].

### TelegramAuth section (copy example, swap owner placeholder)
```json
// Source: Modules/Community/TelegramAuth/init.merge.example.json
"TelegramAuth": {
  "enable": true,
  "data_dir": "database/tgauth",
  "legacy_import_path": "database/legacy_tgauth",
  "enable_import": true,
  "enable_cleanup": true,
  "mutations_api_secret": "GENERATE_A_LONG_RANDOM_SECRET",
  "owner_telegram_ids": [0],
  "auto_provision_users": false,
  "auto_provision_role": "user",
  "auto_provision_lang": "ru",
  "auto_provision_expires_days": 0,
  "auto_provision_activate_immediately": false,
  "accsdb_sync_group_admin": 100,
  "accsdb_sync_group_user": 0,
  "max_active_devices_per_user": 5,
  "limit_map": [{ "pattern": "^/tg/auth", "map": { "limit": 25, "second": 1 } }]
}
```

### TelegramAuthBot section (secret identical to TelegramAuth per D-03)
```json
// Source: Modules/Community/TelegramAuthBot/init.merge.example.json
"TelegramAuthBot": {
  "enable": true,
  "bot_token": "PASTE_YOUR_TELEGRAM_BOT_TOKEN_HERE",
  "lampac_base_url": "http://127.0.0.1:9118",
  "request_timeout_sec": 10,
  "service_display_name": "Lampac NextGen Bot",
  "mutations_api_secret": "GENERATE_A_LONG_RANDOM_SECRET",
  "admin_chat_ids": [],
  "owner_telegram_ids": [],
  "notify_admins_on_pending_provision": true
}
```
`lampac_base_url` stays `http://127.0.0.1:9118` — the bot runs in-process, so loopback is correct inside the container [VERIFIED: HostedService.cs:42 + BotConf.cs defaults].

### Gate flag (D-04, no customPlugins duplicate)
```json
// Source: docs/modules/telegram-auth.mdx:28-42 + Modules/LampaWeb/Models/TelegramAuthGateConf.cs
"LampaWeb": {
  "telegramAuthGate": {
    "enabled": true,
    "botUsername": "kino3set_bot",
    "serviceName": "Lampac NextGen Bot"
  }
}
```

### SkipModules after Phase 2 (11 names — pair removed, rest carried)
```json
// Source: config/phase1.init.conf:13-27 minus "TelegramAuth","TelegramAuthBot"; REPLACE semantics per ModuleInvoke.cs:243-259
"SkipModules": ["Catalog","DLNA","JacRed","TorrServer","Tracks","Transcoding","WebLog","CacheMedia","ForkPlayerXML","MsxNative","Potok"]
```

### Verification probes (D-06 + Phase 1 reuse)
```bash
# Liveness (Phase 1 proven):
docker info && curl -fsS http://localhost:9118/online.js | grep -o "name: '[^']*'" && curl -fsS "http://localhost:9118/version?type=hash"
# AUTH-03 gate (anonymous; Staticache 20s — wait after up):
curl -fsS http://localhost:9118/lampainit.js | grep -o "kino3set_bot"
# AUTH-02 status round-trip (open read [VERIFIED: TelegramAuthController.cs:32-42]):
curl -fsS "http://localhost:9118/tg/auth/status?uid=probe-device-uid"
# AUTH-04 admin round-trip (secret header [VERIFIED: TelegramAuthController.cs:22,157-191]):
curl -fsS -H "X-TelegramAuth-Mutations-Secret: GENERATE_A_LONG_RANDOM_SECRET" http://localhost:9118/tg/auth/admin/users
# AUTH-01 block proof (unknown uid on non-anonymous route → {"accsdb":true,...} [VERIFIED: Accsdb.cs:186-193]):
curl -fsS "http://localhost:9118/lite/events?uid=no-such-user" | grep -o '"accsdb":true'
# AUTH-01 allow proof (placeholder uid passes the middleware):
curl -fsS "http://localhost:9118/lite/events?uid=owner-placeholder" | grep -vq '"accsdb":true'
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `deny.js` password modal only | `telegram_auth_gate.js` overlay via `telegramAuthGate` flag | TelegramAuth pair introduced (Community modules) | TV-friendly QR login; triple-AND precondition |
| `accounts` compact dict for accsdb users | `users[]` array with per-user fields | Detailed format documented | Per-user expiry/group/ban without string parsing; `accounts` still merges for back-compat |

**Deprecated/outdated:**
- Dual-registering the gate script (flag + `customPlugins`): double-poll documented as a bug, flag-only is canonical.
- File override of `deny.js` with gate content: works but lost on update; flag preferred [VERIFIED: Modules/Community/README.md:77-79].

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | accsdb message/limit knobs can be omitted; code/base defaults render sensibly | Code Examples | Low — block JSON still returns; messages may be null; execution confirms visually |
| A2 | `owner_telegram_ids: [0]` seeds harmlessly (admin row for telegramId "0") | Code Examples | Low — container-local store, re-seeded each boot; planner may use `123456789` from the example instead |
| A3 | `/lite/events?uid=` is a suitable non-anonymous probe route for the block/allow proof | Code Examples | Low — any non-`[AllowAnonymous]` route works; executor falls back to another module route if shape differs |
| A4 | Docker/OrbStack activatable at execution (CLI absent from PATH this session) | Environment Availability | Medium — Phase 1 documented the activation (`orbctl start`, standalone compose binary); plan needs the Wave 0 gate |

## Open Questions

1. **Empty-`users[]` gate behavior**
   - What we know: Gate triple-AND depends only on `accsdb.enable`, not user count [VERIFIED: ApiController.cs:716-720]. Prior research flagged whether zero users changes fallback.
   - What's unclear: Nothing new found — code shows no user-count check on the gate path.
   - Recommendation: Moot for Phase 2 (placeholders always present); no plan action.

2. **Bot deep-link UID format (`link_{uid}`)**
   - What we know: `/start` with a param matching `^[a-zA-Z0-9_-]{6,20}$` triggers immediate bind attempt [VERIFIED: TelegramAuthBotSession.cs:8-9,128-141]. REQUIREMENTS cites `/start link_{uid}`.
   - What's unclear: Whether the gate generates `link_{uid}` or bare-uid deep links (client-side string, not verified here).
   - Recommendation: Manual-only concern for real-token testing; no placeholder-phase action.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker CLI | Container recreate (`down+up` rule) | ✗ (not on PATH this session) | — | OrbStack activation per Phase 1 (`orbctl start`, standalone `docker-compose` binary) — Wave 0 gate, not silent skip |
| Image `ghcr.io/lampac-nextgen/lampac:1.55.5` | Running container | [ASSUMED] cached from Phase 1 | 1.55.5 (STATE.md pin) | Pull on first `up`; stale-copy re-copy-and-diff rule for `mods/` on any bump |
| `localhost:9118` | All curl probes | Verify at execution | — | None — compose must be up |
| Telegram API (api.telegram.org) | Live bot leg | ✗ by design (placeholder token) | — | API-level bind simulation via `POST /tg/auth/bind/complete` + secret header; live flow manual-only |
| Test runner (xunit/jest/etc.) | Automated tests | ✗ (none in repo) | — | Live-probe validation (below); `make check` irrelevant (no code changes) |

**Missing dependencies with no fallback:** none blocking (all acceptance proofs work over localhost HTTP).
**Missing dependencies with fallback:** Docker CLI (OrbStack activation), live Telegram (simulated binds).

## Validation Architecture

| Property | Value |
|----------|-------|
| Framework | Live-probe (curl over localhost:9118); no unit runner exists in repo (per STACK.md: "No test runner detected") |
| Config file | none — see Wave 0 (no new infra; probes are shell one-liners) |
| Quick run command | `curl -fsS http://localhost:9118/version?type=hash` |
| Full suite command | Probe set in Code Examples (liveness + gate + status + admin + block/allow) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| AUTH-01 | Valid placeholder uid passes accsdb; expired/unknown blocked with `accsdb:true` | live probe | `curl -fsS "/lite/events?uid=<valid>"` vs `?uid=<expired>` | N/A (no test files; Wave 0 none needed) |
| AUTH-02 | `GET /tg/auth/status?uid=` round-trip; bind flow | live probe + manual-only | `curl -fsS "/tg/auth/status?uid=<probe>"`; `POST /tg/auth/bind/complete` with secret simulates the bot leg | N/A |
| AUTH-03 | Anonymous `lampainit.js` embeds `kino3set_bot` (gate, not `deny.js`) | live probe | `curl -fsS /lampainit.js \| grep kino3set_bot` | N/A |
| AUTH-04 | Admin list with shared secret header returns `{ok:true,users}`; wrong secret 401 | live probe | `curl -H "X-TelegramAuth-Mutations-Secret: ..." /tg/auth/admin/users` | N/A |

### Sampling Rate
- **Per task commit:** quick liveness (`/version?type=hash`) + affected probe only
- **Per wave merge:** full probe set
- **Phase gate:** Full set green + `grep` proves no real secrets committed (`bot_token` placeholder, `GENERATE_*` markers) before `/gsd-verify-work`

### Wave 0 Gaps
None — existing container + curl cover all phase requirements; no test scaffolding to build.

## Security Domain

| ASVS Category | Applies | Standard Control |
|---------------|---------|------------------|
| V2 Authentication | yes | accsdb middleware + TelegramAuth UID binding; never custom auth code |
| V3 Session Management | partial | Device records with active flags + `max_active_devices_per_user`; oldest-active eviction is built-in |
| V4 Access Control | yes | Accsdb short-circuit + `[Authorization("access denied")]` on `/tg/auth/*` with per-action `[AllowAnonymous]` + mutation gate (cookie-or-secret) |
| V5 Input Validation | yes | `uid`/`telegramId` required → 400s; bot UID regex `^[a-zA-Z0-9_-]{6,20}$`; admin patch parses/validates JSON body |
| V6 Cryptography | yes | `CryptographicOperations.FixedTimeEquals` secret compare (never hand-roll); placeholder secret MUST be replaced via Phase 4 guide before public exposure |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Mismatched/empty `mutations_api_secret` | Tampering / Elevation | Identical non-empty secret both sections (D-03); empty disables header path silently |
| `shared_passwd` self-registration | Elevation | Omit the field in Phase 2 (self-provisioning endpoint) |
| Admin routes `/tg/auth/admin/*` probed anonymously | Information disclosure | Secret header required; Phase 4 puts them behind WAF/network restriction (do not solve here) |
| Token-in-URL (`?token=`) leakage via logs/proxy | Information disclosure | Scope of Phase 4 hardening; note but don't redesign |
| Placeholder `bot_token` committed | Information disclosure (later) | Placeholders only + pre-gate secret grep (OPS-02) |

## Sources

### Primary (HIGH confidence)
- `Modules/Community/TelegramAuth/` — `ModInit.cs`, `Models/TelegramAuthConf.cs`, `Controllers/TelegramAuthController.cs`, `Services/TelegramAuthStore.cs`, `Services/AccsdbUidSync.cs`, `init.merge.example.json`, `manifest.json`, `README.md` (all read this session)
- `Modules/Community/TelegramAuthBot/` — `ModInit.cs`, `Models/TelegramAuthBotConf.cs`, `Services/TelegramAuthBotHostedService.cs`, `Services/TelegramAuthBotSession.cs`, `init.merge.example.json`, `manifest.json` (all read this session)
- `Core/Middlewares/Accsdb.cs`, `Core/Middlewares/AnonymousRequest.cs`, `Core/Middlewares/RequestInfo.cs` (bypass order), `Core/Program.cs:294-353` (users.json timer) — read this session
- `Modules/LampaWeb/Controllers/ApiController.cs:78-130,683-729,892-929` (testaccsdb, LamInit gate branch, TelegramGateJs) + `Models/ModuleConf.cs`, `Models/TelegramAuthGateConf.cs` — read this session
- `Shared/Models/AppConf/AccsConf.cs`, `Shared/Models/Base/AccsUser.cs`, `Shared/Services/Module/ModuleInvoke.cs:243-259` (array-REPLACE), `Shared/CoreInit.cs:82-149` (1s reload) — read this session
- `config/base.conf`, `config/phase1.init.conf`, `docker-compose.override.yaml`, `Modules/Community/README.md` — read this session

### Secondary (MEDIUM confidence)
- `docs/modules/telegram-auth.mdx`, `docs/modules/lampa-web.mdx` — gate JSON shape, double-poll warning (consistent with code read this session)
- `.planning/research/*.md`, `.planning/PROJECT.md`, `.planning/STATE.md` — prior-phase decisions (Phase 1 container, image pin, down+up rule)

### Tertiary (LOW confidence)
- None — no web research needed. All provider flags in `.planning/config.json` are `false`, and every Phase 2 question is answered authoritatively by this repo's own modules/docs. No `[ASSUMED]` claim above rests on training data alone except where explicitly logged (A1–A4).

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — every field copied verbatim from module examples + conf classes read this session
- Architecture: HIGH — middleware order, gate branch, sync timer, and merge semantics all verified in source
- Pitfalls: HIGH — each traced to exact lines (fallback branch, empty-token return, Staticache attrs, self-registration block)

**Research date:** 2026-09-19
**Valid until:** 30 days (config-domain knowledge; re-verify only if image tag bumps — stale-copy rule then applies to `mods/`)
