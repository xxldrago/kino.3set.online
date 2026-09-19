---
phase: 02-dual-auth-accsdb-telegram
plan: 01
subsystem: auth
tags: [accsdb, telegram-auth, lampac, docker, init-conf]

# Dependency graph
requires:
  - phase: 01-mount-module-enablement
    provides: Tracked config/phase1.init.conf + sync pattern, mods/ overlay pattern, down+up reload rule, pinned image 1.55.5
provides:
  - accsdb password gate live with placeholder users (AUTH-01 allow/block matrix proven)
  - TelegramAuth + TelegramAuthBot modules compiled, loaded, and healthy on placeholder secrets
  - LampaWeb telegramAuthGate flag wired to kino3set_bot (gate leg verified in wave 2)
  - Shape-valid bot_token placeholder convention (crash-loop trap documented and avoided)
affects: [02-02-gate-status-admin-roundtrip, 03-tg-notify, 04-hardening-secrets-guide]

# Actuals (#2632) — pairs with the plan's `estimate` to calibrate future estimates.
actuals:
  tokens: 47631
  tasks: 3
  commits: 2

# Tech tracking
tech-stack:
  added: []
  patterns: [mods-verbatim-copy-with-enable-flip, full-explicit-SkipModules-REPLACE, down-up-recreate, shape-valid-secret-placeholders]

key-files:
  created: [mods/TelegramAuth/manifest.json, mods/TelegramAuthBot/manifest.json]
  modified: [config/phase1.init.conf]

key-decisions:
  - "bot_token placeholder must be Telegram-shape-valid (digits:35-char) — colon-less marker crash-loops the container"
  - "Bisect order that isolated the crash: baseline healthy -> new-config-only healthy -> mods+literal-placeholder crash -> dummy-token healthy"
  - "Tasks 2 and 3 are probe/gate-only with zero file changes — verified, no commits"

patterns-established:
  - "Shape-valid secret placeholders: any placeholder consumed by a validating constructor (Telegram.Bot token) must satisfy the format check or the service faults host startup"
  - "Crash-signature reading: Kestrel BindAsync TaskCanceledException with no prior error line means another hosted service faulted StartAsync first — look at Configure/AddHostedService modules, not Kestrel"

requirements-completed: [AUTH-01]

# Coverage metadata (#1602)
coverage:
  - id: D1
    description: "Valid placeholder uid passes accsdb on lite/events (token in plugin URL works)"
    requirement: "AUTH-01"
    verification:
      - kind: e2e
        ref: "curl -fsS 'http://localhost:9118/lite/events?uid=owner-placeholder' | grep -vq '\"accsdb\":true' && echo ALLOW-OK"
        status: pass
    human_judgment: false
  - id: D2
    description: "Expired and unknown uids blocked with accsdb:true JSON"
    requirement: "AUTH-01"
    verification:
      - kind: e2e
        ref: "curl -fsS 'http://localhost:9118/lite/events?uid=expired-placeholder' | grep -o '\"accsdb\":true'; curl -fsS 'http://localhost:9118/lite/events?uid=no-such-user' | grep -o '\"accsdb\":true'"
        status: pass
    human_judgment: false
  - id: D3
    description: "Container healthy with placeholder bot_token (polling never starts, no crash)"
    requirement: "AUTH-01"
    verification:
      - kind: e2e
        ref: "docker ps (healthy) + docker logs | grep 'TelegramAuthBot: GetMe не удался' + curl /version?type=hash"
        status: pass
    human_judgment: false
  - id: D4
    description: "No real secrets committed; shared_passwd absent; runtime copy gitignored"
    requirement: "AUTH-01"
    verification:
      - kind: other
        ref: "grep counts (1x bot marker, 2x GENERATE_A_LONG_RANDOM_SECRET, 0x shared_passwd) + git status shows no lampac-docker/passwd staged + git check-ignore lampac-docker/config/init.conf"
        status: pass
    human_judgment: false

# Metrics
duration: 150min
completed: 2026-09-19
status: complete
---

# Phase 2 Plan 1: Atomic Auth Unit Summary

**accsdb password gate live with TelegramAuth/TelegramAuthBot pair loaded and healthy; AUTH-01 allow/block matrix proven over HTTP; literal bot_token placeholder found to crash-loop the container and replaced with a shape-valid marker**

## Performance

- **Duration:** ~150 min (dominated by Docker-daemon slowness under crash-loop load + bisect cycles; each down/up + settle ≈ 5–8 min)
- **Started:** 2026-09-19T02:40Z
- **Completed:** 2026-09-19T03:50Z
- **Tasks:** 3
- **Files modified:** 30 (1 extended config + 29 new mods/ files incl. vendored Telegram.Bot.dll)

## Accomplishments

- Extended SAME tracked `config/phase1.init.conf`: `accsdb` with two placeholder users (valid to 2030, expired in 2000, NO `shared_passwd`), verbatim `TelegramAuth` section, `TelegramAuthBot` section with identical `mutations_api_secret`, `LampaWeb.telegramAuthGate` flag on bare `kino3set_bot`, SkipModules 13→11 (pair removed, REPLACE semantics preserved)
- Verbatim `mods/TelegramAuth` + `mods/TelegramAuthBot` copies (diff-verified byte-identical excl. manifest/bin/obj) with single-field `enable:false→true` flips; `references/Telegram.Bot.dll` travels with the Bot copy
- Container recreated via `down+up` (standalone docker-compose from OrbStack xbin; `orbctl start` was already running), both modules compile + `loaded module` in log, health `healthy` on :9118
- AUTH-01 matrix green: `owner-placeholder` passes (`ALLOW-OK`), `expired-placeholder` and `no-such-user` return `"accsdb":true`

## Task Commits

Each task was executed; only Task 1 changed files:

1. **Task 1: End-to-end accsdb login slice — config + pair + up + allow proof** - `1537d0f` (feat)
2. **Task 2: Block matrix — expired and unknown uids rejected** - verified, no file changes, no commit (read-only probes by design)
3. **Task 3: Secrets hygiene pre-gate — placeholders only** - verified, no file changes, no commit (read-only gate by design)

**Plan metadata:** (this commit) `docs(02-01): complete atomic auth unit plan`

## Files Created/Modified

- `config/phase1.init.conf` - +accsdb (2 users), +TelegramAuth, +TelegramAuthBot, +LampaWeb.telegramAuthGate, SkipModules 11-name list
- `mods/TelegramAuth/*` (12 files) - verbatim copy, manifest `enable:true`
- `mods/TelegramAuthBot/*` (17 files incl. `references/Telegram.Bot.dll`) - verbatim copy, manifest `enable:true`
- `lampac-docker/config/init.conf` (gitignored, NOT committed) - runtime sync copy of the tracked config

## Decisions Made

- **Shape-valid bot_token placeholder** (`123456:PASTE_YOUR_TELEGRAM_BOT_TOKEN_12345`): the plan-mandated literal `PASTE_YOUR_TELEGRAM_BOT_TOKEN_HERE` has no `digits:35-char` shape, so `TelegramBotClient`'s constructor throws synchronously inside `BackgroundService.StartAsync`, faulting host startup and surfacing as `Kestrel BindAsync TaskCanceledException` → deterministic crash loop (exit 133, 11 restarts observed). The replacement keeps the `PASTE_YOUR_*` marker (secret-grep still matches count 1) with a valid envelope; the bot then follows its designed placeholder path: `GetMe → 401 Unauthorized → log + return`, container stays healthy. See Deviations §1.
- **Bisect order**: baseline HEAD config (healthy) → new config without mods/ (healthy) → new config + mods/ with literal placeholder (crash loop, reproduced) → dummy-shape token (healthy) → tracked shape-valid marker (healthy). This isolated the fault to token shape, not config sections or module code.
- **Docker access**: `docker`/`docker-compose` only exist in `/Applications/OrbStack.app/Contents/MacOS/xbin` (not on default PATH, no `~/.orbstack/bin`); daemon responses degrade to ~60s under crash-loop CPU load (Roslyn recompile + Chromium per restart) — raw-socket API with 90–120s timeouts used as fallback while the CLI hung.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] bot_token placeholder value changed from literal marker to shape-valid marker**
- **Found during:** Task 1 (tracer) — container entered deterministic crash loop after first `down+up`
- **Issue:** Plan specified `"bot_token": "PASTE_YOUR_TELEGRAM_BOT_TOKEN_HERE"`. Telegram.Bot 22.x validates token shape in the `TelegramBotClient` constructor; the colon-less marker throws synchronously, `BackgroundService.StartAsync` returns the faulted task, generic-host startup aborts, and Kestrel's in-flight `BindAsync` surfaces the collateral `TaskCanceledException`. No error line precedes it in logs, which misdirects toward Kestrel/network causes. The module's own `init.merge.example.json` ships the same broken marker — copy-pasting it verbatim crash-loops any deployment.
- **Fix:** Tracked config uses `"bot_token": "123456:PASTE_YOUR_TELEGRAM_BOT_TOKEN_12345"` (numeric id + 35-char marker suffix containing `PASTE_YOUR_*`, charset `[A-Za-z0-9_]`). Still an obvious non-secret placeholder; secret-hygiene grep for the marker still counts exactly 1. Verified the exact committed value boots healthy (not just the all-synthetic dummy used for diagnosis).
- **Files modified:** `config/phase1.init.conf` (one line), `lampac-docker/config/init.conf` (runtime sync)
- **Verification:** `docker ps` → `healthy`; log line `TelegramAuthBot: GetMe не удался (токен или сеть до api.telegram.org). Unauthorized`; `/version?type=hash` returns hash; `ALLOW-OK` probe passes
- **Committed in:** `1537d0f` (part of task commit)

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** The fix is required for the plan's own must-have truth ("Container is healthy with placeholder bot_token"). Placeholder semantics (D-03) preserved — marker text retained, no real secret introduced. Wave-2 and Phase 4 secrets guide must carry the shape-valid convention forward (guide must tell the user the token must look like `digits:35-char-secret`, and must never suggest testing with a shape-invalid value).

## Issues Encountered

- **Docker daemon slowness under crash-loop load**: CLI commands (`docker ps/logs/version`) hung for minutes while the container restart-looped (each cycle burns CPU on Roslyn compilation + Chromium launch). Worked around with raw Unix-socket API calls (`~/.orbstack/run/docker.sock`) at 90–120s timeouts for state/logs, then the CLI recovered once the loop stopped. No data lost; no OrbStack restart needed.
- **online.js `name: ''` grep output**: the plan's liveness grep prints empty names on this image (same on healthy Phase-1 baseline) — treated as serve-proof (HTTP 200 + `/version?type=hash` hash), not a failure. The meaningful module proof is the `loaded module` log lines + functional probes.
- **Threat-model note (T-2-04)**: full 11-name SkipModules list carried forward verbatim; log confirms `skip compilation module` for all 11 and `loaded module: TelegramAuth{B,ot}` present. Closed.

## Threat Flags

None beyond the plan's threat register — no new network endpoints, auth paths, or schema changes introduced (config-only phase; module code is verbatim in-repo copy). T-2-01 mitigated by matrix probes, T-2-02 by `shared_passwd` absence proof, T-2-03 by placeholder-only + hygiene gate, T-2-04 by 11-name list + log check.

## Known Stubs

None — no code written; all values are either functional config or explicit placeholders with a documented owner (Phase 4 secrets guide fills real `bot_token`/`mutations_api_secret`).

## User Setup Required

None - no external service configuration required. (Live Telegram leg — `/start` link flow with a real token — is explicitly manual-only per RESEARCH and belongs to Phase 4 secrets verification, not this plan.)

## Next Phase Readiness

- Ready for wave 2 (plan 02-02): gate-bytes probe (`lampainit.js` → `kino3set_bot`), `/tg/auth/status` round-trip, admin `/tg/auth/admin/users` round-trip with the shared-secret header (AUTH-02/03/04).
- Wave-2 MUST reuse the shape-valid placeholder convention and MUST NOT "normalize" `bot_token` back to the bare marker — that reintroduces the crash loop.
- Phase 4 secrets guide must document: (a) token shape requirement, (b) `mutations_api_secret` rotation to a real random value in BOTH sections identically, (c) `owner_telegram_ids` replacement with the real Telegram numeric id.

## Self-Check: PASSED

- `config/phase1.init.conf` FOUND, contains `accsdb` + `TelegramAuth` + `TelegramAuthBot` + `telegramAuthGate` sections, 11-name SkipModules, 0x `shared_passwd`
- `mods/TelegramAuth/manifest.json` + `mods/TelegramAuthBot/manifest.json` FOUND with `"enable": true`
- Commit `1537d0f` FOUND in `git log`
- Container `lampac` healthy at verification time; `ALLOW-OK` + both `accsdb:true` probes green

---
*Phase: 02-dual-auth-accsdb-telegram*
*Completed: 2026-09-19*
