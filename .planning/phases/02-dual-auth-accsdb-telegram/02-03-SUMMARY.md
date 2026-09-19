---
phase: 02-dual-auth-accsdb-telegram
plan: 03
subsystem: auth
tags: [telegram-auth-admin, secret-parity, phase-gate, lampac, docker, probe-only]

# Dependency graph
requires:
  - phase: 01-mount-module-enablement
    provides: Tracked config/phase1.init.conf + sync pattern, mods/ overlay pattern, down+up reload rule, pinned image 1.55.5
  - plan: 02-01
    provides: accsdb live, TelegramAuth+Bot pair loaded on shape-valid placeholder token, AUTH-01 allow/block matrix
  - plan: 02-02
    provides: AUTH-03 gate-bytes proof, AUTH-02 status + bind/complete round-trip, wrong-secret 401 on bind path
provides:
  - AUTH-04 proven by extraction + behavior: byte-identical non-empty mutations_api_secret in both sections, admin users JSON via shared-secret header, wrong secret 401s
  - Whole-phase exit gate green in a single run (liveness + AUTH-01 allow/block + AUTH-03 gate + AUTH-02 status + AUTH-04 admin)
  - SECRETS-CLEAN hygiene re-confirmed (1x bot marker, 2x secret marker, 0x shared_passwd, runtime copy gitignored)
affects: [03-tg-notify, 04-hardening-secrets-guide]

# Actuals (#2632) — pairs with the plan's `estimate` to calibrate future estimates.
actuals:
  tokens: 4200
  tasks: 2
  commits: 0

# Tech tracking
tech-stack:
  added: []
  patterns: [extraction-plus-behavior-secret-proof, single-run-phase-gate, placeholder-hygiene-regate]

key-files:
  created: []
  modified: []

key-decisions:
  - "Both tasks are probe-only with zero file changes — verified live, no commits (same precedent as 02-01 tasks 2-3 and 02-02)"
  - "Shape-valid bot_token marker preserved verbatim — never normalized to the bare literal (crash-loop trap from 02-01)"

patterns-established:
  - "Secret parity is proven twice: grep-count extraction (count==2) plus behavioral round-trip (correct secret lists users, wrong secret 401s) — either leg alone is insufficient"
  - "Phase-gate transcript records every leg's marker line in one run so a later red leg can be bisected without re-running the world"

requirements-completed: [AUTH-04]

# Coverage metadata (#1602)
coverage:
  - id: D1
    description: "mutations_api_secret is byte-identical and non-empty in both TelegramAuth and TelegramAuthBot sections"
    requirement: "AUTH-04"
    verification:
      - kind: e2e
        ref: "grep -o 'GENERATE_A_LONG_RANDOM_SECRET' config/phase1.init.conf | wc -l == 2 -> SECRETS-IDENTICAL"
        status: pass
    human_judgment: false
  - id: D2
    description: "GET /tg/auth/admin/users with the shared secret header returns the user list"
    requirement: "AUTH-04"
    verification:
      - kind: e2e
        ref: "curl -H 'X-TelegramAuth-Mutations-Secret: GENERATE_A_LONG_RANDOM_SECRET' /tg/auth/admin/users -> {\"ok\":true,\"users\":[{telegramId 123456789, role admin}]}"
        status: pass
    human_judgment: false
  - id: D3
    description: "Wrong or missing secret returns 401 on the admin path (header path enforced, T-2-09)"
    requirement: "AUTH-04"
    verification:
      - kind: e2e
        ref: "curl -H 'X-TelegramAuth-Mutations-Secret: WRONG-SECRET' /tg/auth/admin/users -> HTTP 401 -> FORGED-SECRET-BLOCKED"
        status: pass
    human_judgment: false
  - id: D4
    description: "Full six-probe phase exit gate green in a single run (liveness + AUTH-01/02/03/04)"
    requirement: "AUTH-04"
    verification:
      - kind: e2e
        ref: "docker info + /version?type=hash 5990951e + ALLOW-OK + BLOCK-OK + GATE-OK + STATUS-OK + ADMIN-OK -> PHASE-GATE-GREEN"
        status: pass
    human_judgment: false

# Metrics
duration: 12min
completed: 2026-09-19
status: complete
---

# Phase 2 Plan 3: Secret Parity + Admin Round-Trip + Exit Gate Summary

**AUTH-04 proven by extraction and behavior (identical non-empty placeholder secret in both sections, admin users JSON via shared-secret header, wrong secret 401s); whole-phase six-probe exit gate green in a single run — Phase 2 ready for /gsd-verify-work**

## Performance

- **Duration:** ~12 min (container already healthy from 02-01/02-02; no down/up needed — uptime 6 min, past the 20 s Staticache window)
- **Started:** 2026-09-19T03:47Z
- **Completed:** 2026-09-19T03:59Z
- **Tasks:** 2 (both probe-only, zero file changes)
- **Files modified:** 0

## Accomplishments

- Secret parity proven twice: extraction (`GENERATE_A_LONG_RANDOM_SECRET` occurs exactly 2x in `config/phase1.init.conf` → `SECRETS-IDENTICAL`) plus behavior (correct header returns `{"ok":true,"users":[{telegramId 123456789, role admin, deviceCount 1}]}`)
- Negative path enforced: wrong secret on `/tg/auth/admin/users` returns HTTP 401 (`FORGED-SECRET-BLOCKED`) — the mutation gate is not open (T-2-09 closed live)
- Phase exit gate green in one pass: `LIVENESS-DOCKER-OK` + `/version?type=hash 5990951e28916dc133af8b09041a5c86` + `ALLOW-OK` (owner-placeholder passes) + `BLOCK-OK` (no-such-user → accsdb:true) + `GATE-OK` (lampainit.js embeds kino3set_bot) + `STATUS-OK` (status round-trip) + `ADMIN-OK` → `PHASE-GATE-GREEN`
- Hygiene re-gated: 1x `PASTE_YOUR_TELEGRAM_BOT_TOKEN` marker (shape-valid `123456:PASTE_YOUR_TELEGRAM_BOT_TOKEN_12345`, line 89), 2x secret marker, 0x `shared_passwd`, runtime `lampac-docker/config/init.conf` gitignored — no real secrets committed
- Empty-secret trap (T-2-10) guarded: non-empty assertion + header-path behavior together prove the header path is active, not silently cookie-only

## Task Commits

Both tasks executed live against the running container; neither changed files:

1. **Task 1: Admin round-trip — shared secret header grants, wrong secret 401s** - verified, no file changes, no commit (read-only probes by design)
2. **Task 2: Phase exit gate — full probe set green** - verified, no file changes, no commit (read-only gate by design)

**Plan metadata:** (this commit) `docs(02-03): complete secret parity and phase exit gate plan`

## Files Created/Modified

None — probe-only plan. Runtime-only side effect: status reads against container-local `database/tgauth` (no volume, vanishes on recreate; not tracked, no cleanup needed).

## Decisions Made

- **No container recreate:** container was already healthy from 02-01 with uptime past the 20 s `Staticache` window, so all probes ran directly without `down+up` (same call as 02-02).
- **Shape-valid marker untouched:** `bot_token` line 89 keeps the `123456:PASTE_YOUR_*_12345` envelope; the hygiene grep counts the `PASTE_YOUR_TELEGRAM_BOT_TOKEN` substring (1x), so the convention survives greps on either side.
- **Admin routes stay localhost-verified only:** public exposure lockdown is Phase 4 WAF scope per the plan's threat model (T-2-11 accepted) — noted as boundary, not solved here.

## Deviations from Plan

None - plan executed exactly as written. Both tasks were specified as probe-only (`files: []`) and both passed on first attempt.

## Issues Encountered

- **zsh glob on unquoted `?` in probe URL:** the plan's gate one-liner leaves `/version?type=hash` unquoted, which zsh rejects (`no matches found`). Quoted the URL and re-ran the full gate as a single pass — all legs green. Probe-shell note only, not a plan defect worth replanning.

## Threat Flags

None beyond the plan's threat register — no new endpoints, auth paths, or schema changes (zero file changes). Live verification closed T-2-09 (401 on wrong admin secret) and T-2-10 (byte-identical non-empty extraction + round-trip); T-2-11 (public admin exposure → Phase 4) and T-2-12 (throttle → Phase 4) remain accepted-by-design.

## Known Stubs

None — no code or config written; all values exercised are either live-served bytes or the existing placeholder secrets owned by the Phase 4 secrets guide.

## User Setup Required

None - no external service configuration required. (Live Telegram leg and real-secret rotation belong to the Phase 4 secrets guide, not this plan.)

## Next Phase Readiness

- Phase 2 is fully green: AUTH-01 (02-01) + AUTH-02/03 (02-02) + AUTH-04 (this plan) with the single-run `PHASE-GATE-GREEN` transcript above — ready for `/gsd-verify-work`.
- Phase 4 secrets guide must carry: (a) shape-valid `bot_token` convention (`digits:35-char-secret`, never test a shape-invalid value), (b) identical `mutations_api_secret` rotation in BOTH sections, (c) `owner_telegram_ids` replacement with the real numeric id, (d) `telegramId`-as-string caller shape on `bind/complete` (from 02-02).

## Self-Check: PASSED

- `SECRETS-IDENTICAL` + admin users JSON (`telegramId 123456789, role admin`) + `FORGED-SECRET-BLOCKED` all observed live
- `PHASE-GATE-GREEN` with all six leg markers (`LIVENESS-DOCKER-OK`, `ALLOW-OK`, `BLOCK-OK`, `GATE-OK`, `STATUS-OK`, `ADMIN-OK`) in a single run
- `git status` shows no task-related modifications (only pre-existing environment noise); zero task commits required for probe-only tasks
- Container left healthy; no secrets committed; placeholder marker values untouched

---
*Phase: 02-dual-auth-accsdb-telegram*
*Completed: 2026-09-19*
