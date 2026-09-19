---
phase: 02-dual-auth-accsdb-telegram
plan: 02
subsystem: auth
tags: [telegram-auth-gate, tg-auth-api, lampac, docker, probe-only]

# Dependency graph
requires:
  - phase: 01-mount-module-enablement
    provides: Tracked config/phase1.init.conf + sync pattern, mods/ overlay pattern, down+up reload rule, pinned image 1.55.5
  - plan: 02-01
    provides: accsdb live, TelegramAuth+Bot pair loaded on shape-valid placeholder token, gate flag on bare kino3set_bot
provides:
  - AUTH-03 proven from served bytes: anonymous lampainit.js embeds the gate overlay with bare kino3set_bot (not deny.js)
  - AUTH-02 proven at API level: /tg/auth/status round-trip + simulated bind/complete with shared secret, closed-admission 404 for unknown telegramIds
  - Secret-gate negative proven: wrong mutations secret returns 401 on bind/complete (T-2-06)
  - Manual-only live-bot step documented for the Phase 4 secrets guide
affects: [02-03-admin-roundtrip, 03-tg-notify, 04-hardening-secrets-guide]

# Actuals (#2632) — pairs with the plan's `estimate` to calibrate future estimates.
actuals:
  tokens: 19500
  tasks: 2
  commits: 0

# Tech tracking
tech-stack:
  added: []
  patterns: [served-bytes-proof-over-config-review, secret-gated-bind-simulation, closed-admission-404-by-design]

key-files:
  created: []
  modified: []

key-decisions:
  - "Both tasks are probe-only with zero file changes — verified live, no commits (same precedent as 02-01 tasks 2-3)"
  - "telegramId must be sent as a JSON string on bind/complete — numeric JSON fails IsNullOrWhiteSpace with 400 (probe-shape correction, not a code defect)"
  - "123456789 is the seeded owner id, so its bind returns 200; closed-admission 404 proven with a truly-unknown id 999888777"

patterns-established:
  - "Deep-link URL is assembled client-side ('https://t.me/' + bot + '?start=' + uid) — served-bytes proof asserts botUsername presence + URL-builder line, never a literal full URL"
  - "Probe residue (bound test devices) lives in container-local database/tgauth with no volume — vanishes on recreate, no cleanup needed"

requirements-completed: [AUTH-02, AUTH-03]

# Coverage metadata (#1602)
coverage:
  - id: D1
    description: "Anonymous lampainit.js embeds kino3set_bot gate overlay (bare botUsername, client-side bare-UID deep-link builder, no customPlugins duplicate)"
    requirement: "AUTH-03"
    verification:
      - kind: e2e
        ref: "curl -fsS http://localhost:9118/lampainit.js | grep -o kino3set_bot (line 237: botUsername: 'kino3set_bot') + line 579 tgUrl builder + 0x link_ + 0x telegram_auth_gate.js/customPlugins"
        status: pass
    human_judgment: false
  - id: D2
    description: "GET /tg/auth/status?uid= round-trips open JSON; simulated bind/complete with shared secret binds owner id; re-read status authorized:true role:admin"
    requirement: "AUTH-02"
    verification:
      - kind: e2e
        ref: "status probe-device-uid -> pending:true; bind telegramId \"123456789\" -> 200 ok:true; status re-read -> authorized:true, role:admin, deviceCount:1"
        status: pass
    human_judgment: false
  - id: D3
    description: "Closed admission holds: bind with unknown telegramId 999888777 returns 404 user not found by design"
    requirement: "AUTH-02"
    verification:
      - kind: e2e
        ref: "POST /tg/auth/bind/complete uid=probe-device-uid-2 telegramId=\"999888777\" -> HTTP 404 {\"error\":\"user not found\"}"
        status: pass
    human_judgment: false
  - id: D4
    description: "Secret gate holds: bind/complete with wrong secret returns 401 (T-2-06)"
    requirement: "AUTH-02"
    verification:
      - kind: e2e
        ref: "POST /tg/auth/bind/complete with X-TelegramAuth-Mutations-Secret: WRONG_SECRET -> HTTP 401 {\"error\":\"unauthorized\"}"
        status: pass
    human_judgment: false

# Metrics
duration: 25min
completed: 2026-09-19
status: complete
---

# Phase 2 Plan 2: Gate Overlay + Binding Round-Trip Summary

**Anonymous lampainit.js serves the Telegram gate overlay on bare kino3set_bot (AUTH-03 proven from bytes); /tg/auth/status + simulated bind/complete round-trip with the shared placeholder secret, closed-admission 404 and wrong-secret 401 both behave by design (AUTH-02 proven at API level); live bot leg remains manual-only**

## Performance

- **Duration:** ~25 min (container already healthy from 02-01; no down/up needed — uptime 4 min, past the 20 s Staticache window)
- **Started:** 2026-09-19T04:05Z
- **Completed:** 2026-09-19T04:30Z
- **Tasks:** 2 (both probe-only, zero file changes)
- **Files modified:** 0

## Accomplishments

- AUTH-03 gate proof: anonymous `GET /lampainit.js` (36 KB) contains `botUsername: 'kino3set_bot'` at line 237 plus the full `tg-auth-gate` overlay code (styles, UID block, QR tile); served script is the gate injected into the `{deny}` slot, not `deny.js`
- Bare-UID deep-link form confirmed per UI-SPEC fact: URL is assembled client-side at line 579 (`'https://t.me/' + encodeURIComponent(bot) + '?start=' + encodeURIComponent(uid)`); `link_` occurs 0x in served bytes — no `link_` prefix asserted, as the plan mandates
- No `customPlugins` / `telegram_auth_gate.js` duplicate in served bytes — flag-only wiring (D-04) holds, no double-polling trap
- AUTH-02 binding round-trip: open `GET /tg/auth/status?uid=probe-device-uid` returns pending JSON; simulated `POST /tg/auth/bind/complete` with `X-TelegramAuth-Mutations-Secret: GENERATE_A_LONG_RANDOM_SECRET` binds owner telegramId `123456789` (HTTP 200); status re-read returns `authorized:true, role:admin, deviceCount:1`
- Threat-register behavior verified live: unknown telegramId `999888777` → HTTP 404 `user not found` (T-2-07 closed admission by design); wrong secret → HTTP 401 `unauthorized` (T-2-06 secret gate)
- No config, code, or secret changes: `bot_token` shape-valid marker untouched, placeholder secret untouched, no `shared_passwd`, no admin-route exposure

## Task Commits

Both tasks executed live against the running container; neither changed files:

1. **Task 1: Gate overlay proof — anonymous lampainit.js embeds kino3set_bot** - verified, no file changes, no commit (read-only probes by design)
2. **Task 2: Binding round-trip — status read + simulated bind/complete** - verified, no file changes, no commit (read-only probes by design)

**Plan metadata:** (this commit) `docs(02-02): complete gate overlay and binding round-trip plan`

## Files Created/Modified

None — probe-only plan. Runtime-only side effect: two test device bindings (`probe-device-uid`, `probe-device-uid-2` status read) in container-local `database/tgauth` (no volume, vanishes on recreate; not tracked, no cleanup needed).

## Decisions Made

- **Probe-shape correction (no code change):** `telegramId` on `POST /tg/auth/bind/complete` must be a JSON string — the controller checks `string.IsNullOrWhiteSpace(request.TelegramId)`, so numeric `123456789` returns 400 `uid and telegramId are required`. Retried as `"123456789"` → 200. This is a caller-shape fact for the Phase 4 guide, not a defect.
- **Owner-id vs unknown-id bind expectations:** `123456789` is the seeded `owner_telegram_ids` placeholder (config line 68), so its bind legitimately returns 200 with `role:admin`; closed-admission 404 was proven with a truly-unknown id `999888777`. Future verifiers must not use the owner id to test the 404 path.
- **No container recreate:** container was already healthy from 02-01 with uptime past the 20 s `Staticache` window, so the gate-bytes assertion ran directly without `down+up`.

## Deviations from Plan

None - plan executed exactly as written. Both tasks were specified as probe-only (`files: []`) and both passed on first shape-correct attempt. The numeric→string `telegramId` retry is a probe-caller correction within the task's own verify step, not a plan deviation.

## Issues Encountered

- None blocking. Container healthy on arrival (`Up 4 minutes (healthy)`, `/version?type=hash` returns hash).

## Threat Flags

None beyond the plan's threat register — no new endpoints, auth paths, or schema changes (zero file changes). Live verification closed T-2-06 (401 on wrong secret) and T-2-07 (404 on unknown telegramId); T-2-05 (gate substitution leaks only public bot username) and T-2-08 (token-in-URL is Phase 4 scope) unchanged.

## Known Stubs

None — no code or config written; all values exercised are either live-served bytes or the existing placeholder secrets owned by the Phase 4 secrets guide.

## User Setup Required

None - no external service configuration required. Manual-only live step for the Phase 4 guide (unchanged from 02-01): with a real `bot_token`, open `https://t.me/kino3set_bot?start={uid}` (bare-UID form, 6–20 chars `[a-zA-Z0-9_-]`), send `/start`, then `GET /tg/auth/status?uid=` flips to `authorized:true`. Plus the new caller-shape note: `bind/complete` expects `telegramId` as a JSON string.

## Next Phase Readiness

- Ready for 02-03 (admin `/tg/auth/admin/users` round-trip with the shared secret — AUTH-04) and Phase 4 secrets guide, which must carry: (a) shape-valid `bot_token` convention, (b) identical `mutations_api_secret` rotation in both sections, (c) `owner_telegram_ids` replacement with the real numeric id, (d) `telegramId`-as-string caller shape on `bind/complete`.
- UI-SPEC backstop remains manual-only: success overlay with an over-long `@username` (visual check at verify time).

## Self-Check: PASSED

- Served `/tmp/lampainit.js` (outside repo) contained `kino3set_bot` at line 237 + line-579 bare-UID builder, 0x `link_`, 0x `telegram_auth_gate.js` duplicate
- `/tg/auth/status` + `bind/complete` matrix green: pending → 200 bound → authorized:true/admin; 404 unknown id; 401 wrong secret
- `git status` shows no task-related modifications (only pre-existing environment noise); zero commits required for probe-only tasks
- Container left healthy; no secrets committed; placeholder marker values untouched

---
*Phase: 02-dual-auth-accsdb-telegram*
*Completed: 2026-09-19*
