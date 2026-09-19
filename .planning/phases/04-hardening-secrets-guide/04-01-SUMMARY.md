---
phase: 04-hardening-secrets-guide
plan: 01
subsystem: infra
tags: [waf, accsdb, adminpanel, hardening, docker, init-conf]

# Dependency graph
requires:
  - phase: 01-mount-module-enablement
    provides: tracked config/phase1.init.conf + down+up reload rule + running 1.55.5 container
  - phase: 02-dual-auth-accsdb-telegram
    provides: accsdb ON with placeholder users + shape-valid secret marker convention
  - phase: 03-tg-notify-subscriptions
    provides: TelegramBot placeholder section + degraded-mode proof pattern
provides:
  - WAF-enabled tracked config (enable, bruteForceProtection, empty whiteIps, two limit_map rules) loaded in the running container
  - Live negative-control transcript: anonymous admin closed, accsdb denial intact, burst 429s recorded with localhost caveat
  - Placeholders-only proof on the tracked tree (strict real-token grep clean)
affects: [04-02-secrets-guide, 04-03-exit-gate, vps-deploy]

# Actuals (#2632) — pairs with the plan's `estimate` to calibrate future estimates.
actuals:
  tokens: 280
  tasks: 3
  commits: 1

# Tech tracking
tech-stack:
  added: []
  patterns: [config-append-only, tracked-to-runtime-sync, localhost-negative-controls, placeholders-only-gate]

key-files:
  created: []
  modified: [config/phase1.init.conf]

key-decisions:
  - "whiteIps workaround with ZERO Core/ code change (untracked, untestable, no CIDR requirement)"
  - "Localhost 302-to-login-gate recorded as the honest negative control; 404 masking confirmed on API sub-routes; external-IP proof deferred to 04-03"
  - "Shape-valid bot_token markers are expected grep hits, not violations (Phase 2 crash-loop decision stands)"

patterns-established:
  - "WAF append: new top-level section carried fully, never as delta (array-REPLACE awareness)"
  - "Strict hygiene grep: token-shaped WITHOUT PASTE_YOUR infix must be zero (shape-valid markers excluded by construction)"

requirements-completed: [SEC-01, SEC-02]

coverage:
  - id: D1
    description: "WAF section in tracked config/phase1.init.conf loaded live via down+up"
    requirement: "SEC-01"
    verification:
      - kind: other
        ref: "curl -fsS http://localhost:9118/online.js | grep -o \"name: '[^']*'\" (4 matches) + curl -fsS http://localhost:9118/version?type=hash (5990951e…) + docker logs lampac 'Configure complete', no startup crash"
        status: pass
    human_judgment: false
  - id: D2
    description: "Anonymous admin routes closed (no admin data without root passwd cookie)"
    requirement: "SEC-01"
    verification:
      - kind: other
        ref: "curl /adminpanel -> 302 to /adminpanel/auth (200 login gate, no data); curl /database-editor -> 302 to /weblog/auth (404); curl /adminpanel/api/settings -> 404 masking"
        status: pass
    human_judgment: false
  - id: D3
    description: "accsdb auth intact (unknown uid denied, not disabled for smoke)"
    requirement: "SEC-02"
    verification:
      - kind: other
        ref: "curl -fsS http://localhost:9118/lite/events?uid=no-such-user | grep -o '\"accsdb\":true' (match + full envelope recorded)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Tracked tree placeholders-only (no real secret in any tracked file or the index)"
    requirement: "SEC-02"
    verification:
      - kind: other
        ref: "strict grep token-shaped-without-PASTE_YOUR = 0; hex-without-GENERATE_ = 0; no Cyrillic/bare literals; git ls-files lampac-docker/ empty; git diff --cached empty"
        status: pass
    human_judgment: false

# Metrics
duration: 25min
completed: 2026-09-19
status: complete
---

# Phase 4 Plan 01: WAF Tracer Live Summary

**WAF enabled in tracked config and loaded live via down+up; anonymous admin closed behind login-gate/404 masking; accsdb denial intact; placeholders-only proven — all localhost probes reported as negative controls only**

## Performance

- **Duration:** 25 min
- **Started:** 2026-09-19T21:35:00Z
- **Completed:** 2026-09-19T21:50:00Z
- **Tasks:** 3
- **Files modified:** 1

## Accomplishments

- Appended exactly one top-level `WAF` section to tracked `config/phase1.init.conf` (enable true, bruteForceProtection true, whiteIps empty, two limit_map rules) — no `^/tg/auth` duplicate, no GeoIP rules, accsdb and placeholder secrets untouched
- Synced tracked→runtime (`lampac-docker/config/init.conf`) and recreated the container via down+up (never bare restart); container healthy on 9118, `online.js` serves module names, version hash answers, `Configure complete` with no startup crash
- Recorded the full negative-control transcript: `/adminpanel` → 302 to login gate, `/database-editor` → 302 to `/weblog/auth` (404), `/adminpanel/api/settings` → 404 masking, unknown-uid `/lite/events` → `{"accsdb":true,…}` denial, 30-burst on `/lite/` → 8×200 then 22×429
- Proved placeholders-only on the tracked tree with the strict real-token grep (zero hits) and confirmed `lampac-docker/` stays untracked with an empty index

## Task Commits

Each task was committed atomically (read-only tasks carry no commit — no state change):

1. **Task 1: Tracer: WAF section live end-to-end — one path only** - `3873c24` (feat)
2. **Task 2: Negative-control probes: admin masking + auth still enforced** - no commit (read-only probes, no state change)
3. **Task 3: Hygiene gate: placeholders-only + no secret in index** - no commit (read-only gates, no state change)

**Plan metadata:** final docs commit covers this SUMMARY + STATE.md + ROADMAP.md (see Task Commits note above)

## Files Created/Modified

- `config/phase1.init.conf` - appended `WAF` section (+21 lines) after the `TelegramBot` block
- `.planning/phases/04-hardening-secrets-guide/04-01-SUMMARY.md` - this file

## Decisions Made

- **whiteIps workaround with ZERO Core/ code change (plan Discretion, least-invasive path):** did NOT edit `Core/Middlewares/WAF.cs:108` for three explicit reasons — (1) `Core/` is untracked in git so the fix cannot ship as a tracked commit, (2) no test runner exists so it would ship without cover, (3) no success criterion requires CIDR allow-listing (whiteIps exact-match suffices). Recorded per plan requirement.
- **Localhost honesty preserved:** all probes reported as negative controls (rules loaded, anonymous admin closed, auth intact) — never claimed localhost smoke proves external hostile enforcement; full hostile proof from an external-IP perspective is the 04-03 exit-gate item.
- **Shape-valid markers are expected hits, not violations:** the plan's naive `35+char token` grep matches the two `123456:PASTE_YOUR_…` placeholders by design (Phase 2 crash-loop decision requires Telegram-shape-valid markers). The binding check is the STRICT grep — token-shaped WITHOUT the `PASTE_YOUR_` infix — which is zero. Same for `GENERATE_A_LONG_RANDOM_SECRET` ×2 (TelegramAuth/TelegramAuthBot parity preserved).

## Deviations from Plan

### Probe-design refinement (documented behavior, no code change)

**1. [Rule 3 context — no fix needed] Anonymous UI probes return 302 to the login gate, not 404**

- **Found during:** Task 2 (Negative-control probes)
- **Issue:** Plan acceptance expected anonymous `GET /adminpanel` and `/database-editor` to print 404 (Accsdb.cs:92-93 masking). From localhost both return 302 — `/adminpanel` → `/adminpanel/auth` (200, password login page «Вход — Lampac Admin», no data), `/database-editor` → `/weblog/auth` (404). Cause: the Accsdb local bypass (Accsdb.cs:101-105) lets localhost requests through to MVC, where the `[Authorization(redirectUri)]` attribute issues the redirect to the designed anonymous auth gate. A forged `X-Forwarded-For: 8.8.8.8` does not change the localhost perspective (KnownProxies not configured — expected).
- **Security property holds:** no admin DATA is reachable anonymously — the login page requires the root `passwd` cookie to proceed, and the API sub-route `/adminpanel/api/settings` returns 404 masking even from localhost, confirming the Accsdb 404 path is live. The plan's `fails_when` (200-with-data or 401/403) never fired.
- **Action:** recorded the exact 302 transcript instead of forcing 404; no code or config change (localhost bypass is documented, not redesigned — threat T-04-03 accept). True 404-on-the-wire proof from a non-local perspective is 04-03 exit-gate scope.
- **Files modified:** none
- **Verification:** redirect chains followed with `-L`; login page body inspected (password form only); API route probed directly (404)

**2. [Informational — no action] Burst on `/lite/` returned 8×200 then 22×429 even from localhost**

- **Found during:** Task 2 (burst transcript)
- **Issue:** None — limit_map rule `^/lite/` (10/1s) fired visibly. Recorded verbatim with the plan-mandated caveat: localhost results are inconclusive for rate-limit proof as a general rule (WAF.cs:148-156 bypass), so external-IP confirmation stays in 04-03 scope despite the suggestive 429s.
- **Files modified:** none

---

**Total deviations:** 1 probe-design refinement (documented, no code change) + 1 informational transcript note
**Impact on plan:** No scope creep. The must-have truths hold under the localhost-negative-control reading: WAF section live in tracked config and running container; anonymous admin exposes no data (login-gate + API 404); accsdb denies unknown uid; placeholders-only proven; no external-enforcement over-claims.

## Issues Encountered

- `docker` not on default PATH in this shell — resolved via OrbStack xbin (`/Applications/OrbStack.app/Contents/MacOS/xbin`), container `lampac` (1.55.5) found healthy; no time lost.
- No explicit `waf` line in `docker logs` output — WAF load proven indirectly (valid-JSON config accepted, `Configure complete`, no startup crash, limit_map 429s observable on burst). Not a failure: this build logs WAF silently.
- Pre-existing `M .planning/STATE.md` modification was present before execution started (orchestrator state); task commit staged only `config/phase1.init.conf`, leaving STATE.md for the final metadata commit.

## Threat Flags

None — no new network endpoints, auth paths, file-access patterns, or schema changes introduced. The WAF section narrows the attack surface (rate limits + brute-force protection); admin routes verified closed to anonymous data access. Threat register T-04-01…T-04-06 dispositions honored (T-04-01 mitigate via hygiene gate; T-04-02 mitigate via full-array carry + live-log proof; T-04-03/04/05/06 accept-and-document).

## Known Stubs

None — no placeholders, TODOs, or unwired data sources introduced. The six placeholder literals verified present are the pre-existing Phase 2–3 shape-valid markers, intentionally preserved.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Ready for 04-02 (SECRETS-GUIDE.md at repo root): all six placeholder literals and their locations are confirmed in the tracked config; rotation section has exact source strings.
- Ready for 04-03 (exit gate): localhost transcript baselines the expected values; external-IP re-probe must assert true 404 on `/adminpanel` from a non-local perspective (KnownProxies awareness) plus hostile 403/429 proof.
- Watch item: `/adminpanel/auth` login page is intentionally reachable anonymously (password gate) — the guide must note root-`passwd` strength and VPN/reverse-proxy guidance per `docs/configuration/security.mdx`.

---
*Phase: 04-hardening-secrets-guide*
*Completed: 2026-09-19*

## Self-Check: PASSED

- FOUND: `.planning/phases/04-hardening-secrets-guide/04-01-SUMMARY.md`
- FOUND: task commit `3873c24`
- FOUND: `config/phase1.init.conf` (WAF section live)
