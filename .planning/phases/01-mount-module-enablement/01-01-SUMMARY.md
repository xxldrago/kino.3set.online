---
phase: 01-mount-module-enablement
plan: 01
subsystem: infra
tags: [docker, compose, orbstack, lampac, init.conf, mount-proof]

# Dependency graph
requires: []
provides:
  - Pinned-image compose skeleton (`docker-compose.override.yaml` + tag 1.55.5) with the three Phase 1 mounts
  - Versioned full-explicit `config/phase1.init.conf` (marker `Lampac NextGen PH1`, LoadModules `.*`, 13-name SkipModules)
  - Proven host-to-container delivery path: one-curl regression probe via `online.name` marker
  - Operator-local passwd lifecycle (gitignored, no-newline) plus clean secret-scan
affects: [01-02-mods-overlays, 01-03-live-probes, phase-2-dual-auth, phase-3-tg-notify, phase-4-hardening]

# Actuals (#2632) — pairs with the plan's `estimate` to calibrate future estimates.
actuals:
  tokens: 400
  tasks: 3
  commits: 1

# Tech tracking
tech-stack:
  added: []
  patterns: [compose-override-mounts, marker-field-mount-proof, recreate-not-restart-after-config-edit]

key-files:
  created: [config/phase1.init.conf, docker-compose.override.yaml]
  modified: []

key-decisions:
  - "Image tag pinned to 1.55.5 (re-resolved at execution; 1.48.1 from research superseded)"
  - "passwd created during Task 1 (compose file-bind requires the source to exist before up)"
  - "Container recreate (down/up) is the reliable reload after init.conf edits — restart preserves stale /lampac/cache"

patterns-established:
  - "Mount-proof regression probe: edit online.name on host, re-sync one file, curl /online.js"
  - "Docker access on this machine: /Applications/OrbStack.app/Contents/MacOS/xbin on PATH + orbctl start; compose via standalone docker-compose binary"

requirements-completed: [MOD-05]

coverage:
  - id: D1
    description: "Container boots from pinned image and serves host config through override mounts"
    requirement: "MOD-05"
    verification:
      - kind: e2e
        ref: "curl -fsS http://localhost:9118/online.js | grep PH1 + curl -fsS http://localhost:9118/version?type=hash (HTTP 200)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Mount-proof regression round-trip (PH1 -> PH1-r2 -> PH1 observable through container)"
    requirement: "MOD-05"
    verification:
      - kind: e2e
        ref: "online.js showed PH1-r2 after recreate, PH1 after restore"
        status: pass
    human_judgment: false
  - id: D3
    description: "Passwd exists locally, is gitignored, and tracked tree is secret-clean"
    requirement: "MOD-05"
    verification:
      - kind: other
        ref: "git check-ignore + git status grep + docker pull 1.55.5"
        status: pass
    human_judgment: false

# Metrics
duration: 35min
completed: 2026-09-19
status: complete
---

# Phase 1 Plan 1: Deployment Skeleton + Mount-Proof Summary

**Pinned-image compose skeleton (1.55.5) with host-owned init.conf mounted through an override file, proven end-to-end by an API-observable marker round-trip**

## Performance

- **Duration:** ~35 min
- **Started:** 2026-09-19T05:40:00Z
- **Completed:** 2026-09-19T06:15:00Z
- **Tasks:** 3
- **Files modified:** 2

## Accomplishments

- `docker info` green via OrbStack (engine started, bundled CLI on PATH) — Wave 0 gate passed
- Container `lampac` runs from pinned `ghcr.io/lampac-nextgen/lampac:1.55.5` (re-resolved; research's 1.48.1 superseded)
- `online.js` serves host marker `name: 'Lampac NextGen PH1'`; `/version?type=hash` returns HTTP 200
- Marker round-trip proven: r2 edit observed through container, canonical restore observed
- Passwd present locally (32 bytes, no trailing newline), gitignored, tracked tree secret-clean

## Task Commits

Tasks 2 and 3 are verify/round-trip tasks whose end state is byte-identical to the Task 1 commit by design (marker restored, secrets gitignored) — there was literally nothing to commit, and empty commits are forbidden. All tracked changes are in the single atomic tracer commit:

1. **Task 1: Tracer runtime gate + first boot + mount-proof marker** - `b35fc6a` (feat)
2. **Task 2: Mount-proof regression round-trip** - no commit (net-zero change; r2 observed, PH1 restored, `git diff` empty)
3. **Task 3: Passwd lifecycle + secret-scan + tag record** - no commit (passwd gitignored by design; override unchanged)

**Plan metadata:** this commit (docs: complete plan)

## Files Created/Modified

- `config/phase1.init.conf` - versioned full-explicit init.conf: marker `Lampac NextGen PH1`, `LoadModules [".*"]`, 13-name SkipModules (Sync/TimeCode absent), listen/chromium/openstat/sisi as in example
- `docker-compose.override.yaml` - pinned image 1.55.5 + exactly three volumes (passwd, init.conf, ./mods); base compose byte-identical to HEAD
- `lampac-docker/config/init.conf` (gitignored, runtime only) - synced copy; what the container mounts
- `lampac-docker/config/passwd` (gitignored, secret) - operator-local root password, one line, no trailing newline

## Decisions Made

- Tag `1.55.5` (Latest release 2026-09-17) instead of research-observed `1.48.1` — plan required re-resolution; `docker pull` confirms it exists.
- Passwd file created during Task 1 rather than Task 3: compose file-binds fail when the host source is missing, so `up` is impossible without it. Content is a random 32-char string; generation steps still belong to the Phase 4 secrets guide.
- OrbStack `docker` shim has no `compose` subcommand — used the standalone `docker-compose` binary from the same bundle; both auto-merge the override file.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] No Docker CLI on PATH; OrbStack engine stopped**
- **Found during:** Task 1 (Wave 0 gate)
- **Issue:** `docker: command not found`; `orbctl status` reported Stopped
- **Fix:** Started engine via `orbctl start`; used bundled CLI at `/Applications/OrbStack.app/Contents/MacOS/xbin` (exported on PATH for all docker calls)
- **Files modified:** none (environment only)
- **Verification:** `docker info` exits 0, server 29.4.0
- **Committed in:** n/a (no file change)

**2. [Rule 3 - Blocking] OrbStack `docker` shim lacks `compose`; used standalone binary**
- **Found during:** Task 1 (`docker compose up -d` → `unknown command`)
- **Issue:** The xbin `docker` is a minimal runtime CLI without the compose plugin
- **Fix:** Used `docker-compose` standalone binary from the same bundle directory
- **Files modified:** none
- **Verification:** `docker-compose up -d` created network + container; override mounts applied (marker observed)
- **Committed in:** n/a

**3. [Rule 1 - Bug] `restart` does not reload init.conf scalar changes; recreate does**
- **Found during:** Task 2 (r2 marker not visible after 60s wait + `restart`)
- **Issue:** `/lampac/init.conf` and `current.conf` inside the container showed r2, but `/online.js` still served PH1 — the in-container `/lampac/cache` (file response cache) survives `restart` since the container filesystem persists
- **Fix:** `docker-compose down && docker-compose up -d` (fresh filesystem); r2 appeared immediately
- **Files modified:** none
- **Verification:** online.js showed PH1-r2 after recreate, PH1 after restore+recreate
- **Committed in:** n/a (operational finding; recorded here for 01-02/01-03)

---

**Total deviations:** 3 auto-fixed (2 blocking, 1 bug)
**Impact on plan:** All fixes required to complete the tasks; no scope creep. Finding #3 changes the reload procedure for all future init.conf edits (recreate, not restart).

## Issues Encountered

- `lsof`/`ss` unavailable for the port-9118 pre-flight check; `docker ps -a` showed no containers and the bind succeeded, so the port was free. Non-blocking.
- `online.js` contains three unrelated `name: ''` entries alongside the marker — template fields unrelated to `online.name`; the marker grep must match the full `Lampac NextGen PH1` string, not just `name:`.

## Threat Flags

None — no new network endpoints, auth paths, or schema changes. Listener stays local-first per T-1-01; passwd path verified ignored per T-1-02.

## Known Stubs

None.

## User Setup Required

None - no external service configuration required. Operator note (not a setup step): future `docker`/`docker-compose` calls on this machine need `/Applications/OrbStack.app/Contents/MacOS/xbin` on PATH and `orbctl start` if the engine is stopped.

## Next Phase Readiness

- Wave 2 unblocked: boot+mount contract proven; 01-02 can add the three `mods/` overlays and the remaining module enablement on top of this skeleton.
- Reload rule for executors: after any `init.conf` edit, `down`+`up` (recreate) — `restart` serves stale cached responses.
- Boot log already shows Sync/Storage/SyncEvents/TimeCode loading (MOD-02 signal); full 14-module assertion belongs to 01-02/01-03.
- Image tag recorded: `1.55.5`. Re-check releases before VPS transfer (Phase 4).

## Self-Check: PASSED

- FOUND: config/phase1.init.conf, docker-compose.override.yaml, 01-01-SUMMARY.md
- FOUND: b35fc6a
- docker-compose.yaml byte-identical to HEAD (no diff)

---
*Phase: 01-mount-module-enablement*
*Completed: 2026-09-19*
