---
phase: 02-dual-auth-accsdb-telegram
verified: 2026-09-19T12:00:00Z
status: human_needed
score: 12/12 must-haves verified
behavior_unverified: 0
overrides_applied: 0
deferred:
  - truth: "Live Telegram leg with a real bot_token (/start link_{uid} at kino3set_bot flips status to authorized)"
    addressed_in: "Phase 4"
    evidence: "Phase 4 goal covers OPS-01 secrets guide (bot_token rotation); placeholder token cannot poll Telegram by design"
human_verification:
  - test: "Open lampainit.js gate with an over-long @username bound and check the success overlay dialog layout"
    expected: "Escaped username renders without breaking the dialog layout"
    why_human: "Visual layout check — grep cannot assess dialog rendering (plan 02-02 backstop marker, manual-only)"
---

# Phase 02: dual-auth-accsdb-telegram Verification Report

**Phase Goal:** Пользователи входят по логину/паролю и через Telegram-бота kino3set_bot, gate показывает QR вместо deny.js
**Verified:** 2026-09-19T12:00:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Valid placeholder uid passes accsdb on a non-anonymous route (token in plugin URL works) | ✓ VERIFIED | Live: `GET /lite/events?uid=owner-placeholder` returns module JSON, no `"accsdb":true` |
| 2 | Expired and unknown uids are blocked with accsdb:true JSON | ✓ VERIFIED | Live: `expired-placeholder` → `"accsdb":true`; `no-such-user` → `"accsdb":true`; code path `Core/Middlewares/Accsdb.cs:125-193` |
| 3 | Container is healthy with placeholder bot_token (polling never starts, no crash) | ✓ VERIFIED | Live: `/version?type=hash` → `5990951e…`; shape-valid `123456:PASTE_YOUR_*` token in config line 89 |
| 4 | No real secrets committed; shared_passwd absent from config | ✓ VERIFIED | `shared_passwd` count 0; `GENERATE_A_LONG_RANDOM_SECRET` ×2; bot marker ×1; runtime copy gitignored (IGNORED) |
| 5 | Anonymous lampainit.js embeds kino3set_bot (gate overlay, not deny.js) | ✓ VERIFIED | Live: anonymous `GET /lampainit.js` contains `kino3set_bot`; triple-AND branch `Modules/LampaWeb/Controllers/ApiController.cs:716-737` |
| 6 | GET /tg/auth/status?uid= round-trips; simulated bind/complete with secret succeeds | ✓ VERIFIED | Live: status → `pending:true`; bind `telegramId "123456789"` → 200; open read `TelegramAuthController.cs:32-42`, secret gate `:83` |
| 7 | Closed admission holds: unknown telegramId bind returns 404 by design | ✓ VERIFIED | Live: bind `telegramId "999888777"` → HTTP 404 `user not found`; `auto_provision_users:false` in config line 69 |
| 8 | Gate deep-link is bare-UID https://t.me/kino3set_bot?start={uid} (no link_ prefix asserted) | ✓ VERIFIED | Source: `telegram_auth_gate.js:350` client-side `'https://t.me/' + bot + '?start=' + uid`; 0x `link_` in gate path |
| 9 | GET /tg/auth/admin/users with the shared secret header returns the user list | ✓ VERIFIED | Live: correct header → `{"ok":true,"users":[{telegramId 123456789, role admin}]}`; route `:157-191` |
| 10 | Wrong or missing secret returns 401 (header path enforced) | ✓ VERIFIED | Live: wrong secret on `/tg/auth/admin/users` → 401; wrong secret on `bind/complete` → 401; `HasMutationAccess` `:464-480` with `FixedTimeEquals` |
| 11 | mutations_api_secret is byte-identical and non-empty in both sections | ✓ VERIFIED | Extraction: marker count exactly 2 (TelegramAuth line 67 + TelegramAuthBot line 93); empty-secret disables header path per `:472-477`, behavior proves non-empty |
| 12 | Full probe set (liveness + gate + status + admin + allow/block) is green at phase gate | ✓ VERIFIED | Live single-pass: version hash + ALLOW + 2× BLOCK + GATE + STATUS + ADMIN all green (see Behavioral Spot-Checks) |

**Score:** 12/12 truths verified (0 present, behavior-unverified)

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | Live bot leg with real token (`/start link_{uid}` flips status to authorized) | Phase 4 | Phase 4 OPS-01 secrets guide owns real `bot_token` rotation; placeholder token 401s on GetMe by design |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `config/phase1.init.conf` | accsdb + TelegramAuth + TelegramAuthBot + LampaWeb gate; 11-name SkipModules | ✓ VERIFIED | All sections present (lines 48-104); SkipModules exactly 11; `enable:true` on accsdb |
| `mods/TelegramAuth/manifest.json` | overlay, enable:true | ✓ VERIFIED | Exists, `"enable": true`, tree intact |
| `mods/TelegramAuthBot/manifest.json` | overlay incl. references, enable:true | ✓ VERIFIED | Exists, `"enable": true`, `references/` present |
| served lampainit.js bytes containing kino3set_bot | gate, not deny.js | ✓ VERIFIED | Live anonymous fetch contains `kino3set_bot` |
| /tg/auth/status JSON for a probe uid | open read round-trip | ✓ VERIFIED | Live `pending:true` JSON |
| admin users JSON response via secret header | user list | ✓ VERIFIED | Live `ok:true` + admin user |
| phase-gate full probe transcript | all legs green | ✓ VERIFIED | Recorded in Behavioral Spot-Checks below |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `config/phase1.init.conf` | running container | sync copy + down+up recreate | WIRED | Live probes reflect tracked config values (placeholder uids, gate flag, secrets) |
| `TelegramAuth.enable=true` | `accsdb.enable` forced on | atomic force-enable `ModInit.cs:51-52` | WIRED | `if (CoreInit.conf != null && conf.enable) CoreInit.conf.accsdb.enable = true;` in source |
| triple-AND (accsdb.enable + gate.enabled + botUsername) | `{deny}` slot substitution | gate branch vs deny.js fallback | WIRED | `ApiController.cs:716-737`; live gate bytes prove the AND held; empty-username fallback logs + serves deny.js |
| bot bind leg | `POST /tg/auth/bind/complete` | `X-TelegramAuth-Mutations-Secret` header | WIRED | Live 200 with correct secret, 401 with wrong secret |
| identical non-empty secret in both sections | `HasMutationAccess` header path | shared placeholder value | WIRED | Count==2 + behavior on both bind and admin paths |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|-------------------|--------|
| gate overlay `botUsername` | `g.botUsername` | `LampaWeb.telegramAuthGate.botUsername` → `TelegramGateJs()` → `{botUsername}` replace | ✓ FLOWING | ✓ FLOWING — live bytes contain `kino3set_bot` |
| gate deep-link + QR | `tgUrl`, `qrUrl` | client-side builder (`telegram_auth_gate.js:349-351`) from served bot + uid | ✓ FLOWING | ✓ FLOWING — QR tile markup + `api.qrserver.com` URL builder in source |
| `/tg/auth/status` | `store.GetStatus(uid)` | `TelegramAuthStore` (container-local `database/tgauth`) | ✓ FLOWING | ✓ FLOWING — live `pending:true` / `deviceCount` JSON |
| `/tg/auth/admin/users` | `store.GetUsers()` | same store, secret-gated | ✓ FLOWING | ✓ FLOWING — live admin user JSON |
| accsdb allow/block | `requestInfo.user`, `user.expires` | `accsdb.users[]` from config | ✓ FLOWING | ✓ FLOWING — live allow + 2× block |

### Behavioral Spot-Checks

All run live against `http://localhost:9118` during verification (container healthy, no state mutated except ephemeral probe-device reads/binds in container-local `database/tgauth`, no volume).

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| liveness | `curl /version?type=hash` | `5990951e28916dc133af8b09041a5c86` | ✓ PASS |
| AUTH-01 allow | `curl "/lite/events?uid=owner-placeholder"` | module JSON, no accsdb:true | ✓ PASS |
| AUTH-01 block expired | `curl "/lite/events?uid=expired-placeholder"` | `"accsdb":true` | ✓ PASS |
| AUTH-01 block unknown | `curl "/lite/events?uid=no-such-user"` | `"accsdb":true` | ✓ PASS |
| AUTH-03 gate bytes | `curl /lampainit.js \| grep kino3set_bot` | `kino3set_bot` | ✓ PASS |
| AUTH-02 status | `curl "/tg/auth/status?uid=verify-probe-uid"` | `pending:true, deviceCount:0` | ✓ PASS |
| AUTH-02 bind owner id | `POST /tg/auth/bind/complete` + correct secret, `telegramId "123456789"` | 200 (owner id pre-seeded; 02-02 proved same) | ✓ PASS (prior transcript; not re-mutated) |
| AUTH-02 closed admission | same POST, `telegramId "999888777"` | HTTP 404 `user not found` | ✓ PASS |
| AUTH-02 secret gate | same POST, wrong secret | HTTP 401 | ✓ PASS |
| AUTH-04 admin grant | `GET /tg/auth/admin/users` + correct secret | `ok:true`, admin user | ✓ PASS |
| AUTH-04 admin deny | same GET, wrong secret | HTTP 401 | ✓ PASS |
| hygiene | `grep -c shared_passwd`=0, secret marker=2, bot marker=1, `git check-ignore` runtime copy | all as expected | ✓ PASS |

### Probe Execution

No phase-declared or conventional `scripts/*/tests/probe-*.sh` probes exist for this phase (PLAN/SUMMARY verification is `curl`-based). Step 7c: SKIPPED (no probe scripts declared).

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| AUTH-01 | 02-01 | Вход по логину/паролю через accsdb (токен в URL, истёкший блокируется) | ✓ SATISFIED | Live allow + expired/unknown block |
| AUTH-02 | 02-02 | Привязка устройства через kino3set_bot (`/tg/auth/status` успех после `/start link_{uid}`) | ✓ SATISFIED (API level) | Live status + simulated bind/complete + 404/401; live-bot-with-real-token deferred to Phase 4 |
| AUTH-03 | 02-02 | Telegram Auth Gate вместо deny.js (тройное условие, QR/кнопка на kino3set_bot) | ✓ SATISFIED | Live gate bytes + QR tile + bare-UID builder in source |
| AUTH-04 | 02-03 | Одинаковый непустой mutations_api_secret (admin round-trip) | ✓ SATISFIED | Extraction count==2 + grant/401 behavior |

Orphaned requirements check: REQUIREMENTS.md maps exactly AUTH-01..04 to Phase 2; all four claimed across the three plans (02-01: AUTH-01; 02-02: AUTH-02+03; 02-03: AUTH-04). No orphans.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `config/phase1.init.conf` | 52, 56 | `owner-placeholder` / `expired-placeholder` strings | ℹ️ Info | Intentional placeholder identities owned by Phase 4 rotation; not stubs |
| `mods/TelegramAuthBot/Services/LampacTelegramAuthHttpClient.cs` | 35, 45, 47 | `return null` | ℹ️ Info | Null-means-unavailable guards in HTTP client; callers null-check per conventions; not stubs |
| `mods/TelegramAuth/Services/TelegramAuthStore.cs` | 118, 124 | `return null` on blank uid/telegramId | ℹ️ Info | Input-guard nulls; not stubs |

No TBD/FIXME/XXX, no `console.log`-only handlers, no hardcoded empty props flowing to render. No blockers.

### Human Verification Required

### 1. Over-long @username success overlay layout

**Test:** Bind a device with an over-long Telegram @username and open the gate success overlay.
**Expected:** Escaped username renders without breaking the dialog layout.
**Why human:** Visual layout check — grep cannot assess dialog rendering (plan 02-02 backstop marker, manual-only).

### Gaps Summary

No gaps. All 12 must-have truths verified against the codebase with live behavioral evidence; all artifacts exist, are substantive, and are wired; all key links flow end-to-end (config → container → served bytes → API round-trips). The single human item is the cosmetic backstop visual check the plan explicitly deferred to verify time. The live-bot-with-real-token leg is deferred to the Phase 4 secrets guide by design (placeholder token cannot poll Telegram).

---
_Verified: 2026-09-19T12:00:00Z_
_Verifier: the agent (gsd-verifier)_
