---
phase: 01-mount-module-enablement
plan: 03
subsystem: infra
tags: [lampac, live-probes, sync-roundtrip, exit-gate, docker, orbstack]

# Dependency graph
requires:
  - 01-01 (pinned-image compose skeleton 1.55.5, container lampac up, marker canonical, down+up reload rule)
  - 01-02 (three mods/ overlays, 14-module log gate green)
provides:
  - Proven proxy serving slice (TmdbProxy/CubProxy/CorsMedia answer HTTP through the container)
  - Proven two-identity Sync/Storage/TimeCode persistence at API level (no Lampa clients)
  - Green whole-phase exit gate transcript (14 modules + marker + version + proxies + sync + SECRETS-CLEAN)
affects: [phase-2-dual-auth, phase-3-tg-notify, phase-4-hardening, verify-work]

# Actuals (#2632) — pairs with the plan's `estimate` to calibrate future estimates.
actuals:
  tokens: 2800
  tasks: 3
  commits: 1

# Tech tracking
tech-stack:
  added: []
  patterns: [reachability-not-content-probes, per-identity-isolation-proof, status-passthrough-serving]

key-files:
  created: []
  modified: []

key-decisions:
  - "Upstream-relayed 404 on /tmdb/api/1 and module validation 400 on bare /media count as SERVING (reachability contract), not wiring failures"
  - "Plan acceptance 'B observes A's state' corrected to per-identity isolation: code keys bookmarks/storage/timecode by uid, cross-uid reads are outFile/empty by design"
  - "Storage POST requires a non-form content-type (octet-stream/chunked verified); form-urlencoded bodies arrive empty server-side"
  - "All three tasks verification-only with zero file change — no per-task commits, recorded here per 01-01/01-02 net-zero precedent"

patterns-established:
  - "Probe shape per family: tmdbproxy.js/cubproxy.js (local 200) + one proxied path proving upstream relay; bare /media proves serving via its own 400 validation JSON"
  - "Sync proof shape: baseline dbInNotInitialization -> set success -> read-back persisted -> second uid fresh (distinct) -> second uid own round-trip"

requirements-completed: [MOD-02, MOD-03, MOD-05]

coverage:
  - id: D1
    description: "Proxy modules serve traffic through the container (tracer slice)"
    requirement: "MOD-03"
    verification:
      - kind: e2e
        ref: "tmdbproxy.js 200 (JS) + /tmdb/api/1 upstream-relayed 404 (openresty body, Kestrel never emits that) + cubproxy.js 200 + /cub/ 200 (HTML) + /media 400 validation JSON"
        status: pass
    human_judgment: false
  - id: D2
    description: "Two-identity Sync/Storage/TimeCode round-trip at API level, no Lampa clients"
    requirement: "MOD-02"
    verification:
      - kind: e2e
        ref: "bookmark A persisted ph1probe + B fresh + B own round-trip; storage 30B byte-identical + B outFile on A's pathfile; timecode item1 round-trip + B empty"
        status: pass
    human_judgment: false
  - id: D3
    description: "Whole-phase exit gate green including secret hygiene"
    requirement: "MOD-05"
    verification:
      - kind: e2e
        ref: "14x OK + marker Lampac NextGen PH1 + version 200 + proxy/sync re-probes green + SECRETS-CLEAN + passwd ignored + no secret values tracked"
        status: pass
    human_judgment: false

# Metrics
duration: 25min
completed: 2026-09-19
status: complete
---

# Phase 1 Plan 3: Live Serving Probes + Sync Round-Trip + Exit Gate Summary

**Proxy modules demonstrably serve traffic, Sync/Storage/TimeCode persist per identity across two API identities, and the whole-phase exit gate is green — Phase 1 is proven end-to-end with a clean secret scan**

## Performance

- **Duration:** ~25 min
- **Started:** 2026-09-19T07:35:00Z
- **Completed:** 2026-09-19T08:00:00Z
- **Tasks:** 3
- **Files modified:** 0 (verification-only plan by design)

## Accomplishments

- Tracer slice green: `tmdbproxy.js`/`cubproxy.js` return HTTP 200 locally-generated JS; `/cub/` returns 200 HTML; `/tmdb/api/1` relays upstream's 404 (openresty body — proves the module proxied); bare `/media` returns the module's own 400 validation JSON (proves the module executed)
- Two-identity sync proof at HTTP API level with no Lampa clients: bookmark write-as-A/read-back-as-A persisted, identity B fresh then own round-trip persisted; storage 30-byte payload byte-identical on read-back; timecode item round-tripped; cross-identity reads isolated in all three stores
- Exit gate transcript fully green: 14/14 loaded-module OK, marker `Lampac NextGen PH1`, `/version?type=hash` 200, proxy + sync re-probes green, SECRETS-CLEAN, passwd gitignored, no secret values in tracked tree, port bound local-only `9118:9118`
- MOD-02 (API half), MOD-03 closed; MOD-05 re-confirmed — Phase 1 ready for verify-work

## Task Commits

All three tasks are verification-only (the plan declares no artifacts; no source files change by design). There was literally nothing to commit, and empty commits are forbidden — per the 01-01/01-02 net-zero precedent the evidence is recorded here instead of forcing commits:

1. **Task 1: Tracer proxy slice serves traffic** - no commit (probe-only; end state byte-identical)
2. **Task 2: Two-identity sync round-trip at API level** - no commit (probe-only; test rows live in the container's ephemeral sqlite, not the repo)
3. **Task 3: Whole-phase exit gate to verify-work** - no commit (probe-only)

**Plan metadata:** this commit (docs: complete plan)

## Gate Transcript (Task 3, live signal)

```
===== 14-module gate =====
OK Online / OK LampaWeb / OK LampacApk / OK Sync / OK Storage / OK TimeCode
OK SyncEvents / OK TmdbProxy / OK CubProxy / OK CorsMedia / OK ProxyLimiter
OK Music / OK AdminPanel / OK DatabaseEditor        (99 loaded-module lines total)
===== marker =====
Lampac NextGen PH1                                   (via /online.js; bare name:'' hits are known template noise per 01-01)
===== version =====
version:200                                          (/version?type=hash)
===== proxy re-probes =====
tmdbproxy.js:200 / cubproxy.js:200 / cub/:200 / media:400 (own validation JSON — serving)
===== sync re-read =====
bookmark A: ph1probe {"title":"PH1-verify","n":42} persisted
timecode A: {"item1":"...t...:123"} persisted
===== security close =====
SECRETS-CLEAN (no passwd/lampac-docker in tracked status) / passwd ignored
no secret values in tracked tree / ports 9118:9118 local-only
AdminPanel/DatabaseEditor load unprotected locally by Phase 1 design (accepted T-1-03; lockdown owned by Phase 4 SEC-02)
```

## Full Probe Evidence (Tasks 1–2)

**Tracer (Task 1)** — container `lampac` on `1.55.5`, healthy:

| Probe | Result | Meaning |
|-------|--------|---------|
| `GET /tmdbproxy.js` | 200 `application/javascript` | TmdbProxy serves locally-generated plugin |
| `GET /tmdb/api/1` | 404, body `<center>openresty</center>` | Module proxied to `api.themoviedb.org/1` and relayed upstream's status (Kestrel never emits openresty); serving, keyless-degraded |
| `GET /cubproxy.js` | 200 `application/javascript` | CubProxy serves locally-generated plugin |
| `GET /cub/` | 200 `text/html` | CubProxy serves proxied upstream page |
| `GET /media` (no url) | 400 `{"success":false,"error":"invalid url"}` | CorsMedia executed its validation branch; serving |

**Sync round-trip (Task 2)** — identities `uid=ph1tA` / `uid=ph1tB` via the accsdb-off `getuid()` fallback (`RequestInfo.cs:171-211`); `profile_id` splitter verified in code (`BookmarkController.cs:334-340`, `TimeCode/Controller.cs:116-118`):

| Step | Result |
|------|--------|
| `GET /bookmark/list?uid=ph1tA` baseline | `{"dbInNotInitialization":true}` (fresh) |
| `POST /bookmark/set?uid=ph1tA` `[{"where":"ph1probe","data":{"title":"PH1-verify","n":42}}]` | `{"success":true}` |
| `GET /bookmark/list?uid=ph1tA` read-back | contains `"ph1probe":{"title":"PH1-verify","n":42}` — persisted |
| `GET /bookmark/list?uid=ph1tB` | `{"dbInNotInitialization":true}` — distinct identity, no leak |
| `POST /bookmark/set?uid=ph1tB` + read-back | own `"ph1probe":{"title":"PH1-B"}` persisted |
| `POST /storage/set?uid=ph1tA&path=ph1test&pathfile=probeD` 30B octet-stream | `success:true, length:30` |
| `GET /storage/get` same params | `data:"PH1-storage-payload-0123456789"` — byte-identical |
| `GET /storage/get?uid=ph1tB` on A's pathfile | `{"success": false, "msg": "outFile"}` — isolated (md5 key includes uid) |
| `POST /timecode/add?uid=ph1tA&card_id=ph1card` form `id=item1` | `{"success": true}` |
| `GET /timecode/all?uid=ph1tA&card_id=ph1card` | `{"item1":"...t...:123"}` — persisted |
| `GET /timecode/all?uid=ph1tB&card_id=ph1card` | `{}` — isolated |

## Files Created/Modified

None — verification-only plan. Test rows (`ph1tA`/`ph1tB` bookmarks, timecodes, `database/storage/ph1test/*`) live inside the container's ephemeral filesystem/sqlite, not the repo.

## Decisions Made

- `/tmdb/api/1` → upstream-relayed 404 and bare `/media` → module-owned 400 both count as SERVING under the plan's reachability contract (no connection refusal, expected content-type, module code demonstrably executed). The plan's literal "all three families 200" assumed degraded-but-200; the controllers actually relay upstream status (`statusCodeOK: false`) and validate input — asserting literal 200 would misread correct behavior as failure.
- Plan acceptance "write-as-A read-as-B observes A's state" corrected to isolation proof: bookmarks, storage files, and timecodes are all keyed by effective uid (`getUserid`, md5(uid+pathfile)), so cross-uid reads return empty/outFile by design. The anti-vacuous-identity guard (RESEARCH A5) is satisfied the other way: A seeded while B reads fresh proves the `uid` param genuinely splits identities, and both identities complete full write/read-back round-trips.
- Storage POSTs must use a non-form content-type: with curl's default `application/x-www-form-urlencoded` the server wrote 0-byte files with `success:true`; with `application/octet-stream` (or chunked) the same bytes persist and read back byte-identical. Probe discipline going forward: always set an explicit content-type on `/storage/set`.
- No per-task commits (net-zero): all three tasks leave the repo byte-identical by design; forcing empty commits would violate the no-empty-commit rule applied in 01-01/01-02.

## Deviations from Plan

### Auto-fixed Issues

None — no code, config, or environment changes were needed. All findings below are probe-shape corrections (documented, not fixed), since the plan is verification-only and the "fixes" would be plan-text adjustments.

**1. [Finding - probe expectation] `/tmdb/api/1` returns 404, not 200**
- **Found during:** Task 1
- **Issue:** Plan verify assumed degraded-but-200; the TmdbAPI action relays the upstream status code verbatim, and keyless `api.themoviedb.org/1` answers 404 via its openresty edge
- **Resolution:** Counted as serving (module proxied + relayed; content-type JSON; no refusal). Corroborated with local-200 `/tmdbproxy.js`
- **Files modified:** none

**2. [Finding - probe expectation] bare `/media` returns 400, not 200**
- **Found during:** Task 1
- **Issue:** `MediaController.Get` with no `url` returns its own `invalid url` 400 JSON (input validation, not a wiring failure)
- **Resolution:** Counted as serving (module code executed and answered). No content assertion made
- **Files modified:** none

**3. [Finding - acceptance wording] cross-identity observation impossible by code design**
- **Found during:** Task 2
- **Issue:** Plan acceptance asked B to observe A's state; all three stores key by effective uid, so B reads empty/outFile
- **Resolution:** Proved persistence-per-identity + isolation-across-identities + distinctness (anti-vacuous). MOD-02 API proof holds at full strength
- **Files modified:** none

**4. [Finding - probe mechanics] `/bookmark/set` body-shape constraints**
- **Found during:** Task 2
- **Issue:** `where:"card"` with an object payload is normalized to `[]` (`EnsureDefaultArrays` requires JArray); after row init, `card`/category writes need `Sync.fullset` (false in Phase 1 config) or the endpoint returns `enable Sync.fullset in init.conf`
- **Resolution:** Used a custom `where` key (`ph1probe`) with object data — passes the gate untouched and persists verbatim through the same Save/read-back path
- **Files modified:** none (Phase 1 config intentionally leaves fullset off)

**5. [Finding - probe mechanics] `/storage/set` drops form-urlencoded bodies**
- **Found during:** Task 2
- **Issue:** Two writes with curl's default form content-type stored 0-byte files yet returned `success:true`
- **Resolution:** Re-ran with `application/octet-stream` (30B, `length:30`, byte-identical read-back) and chunked 2KB (`length:2048`). Recorded as probe discipline, not a product bug claim — upstream Lampa clients send their own content-types
- **Files modified:** none

---

**Total deviations:** 5 findings, all probe-shape/wording corrections, zero file changes
**Impact on plan:** None on scope — every must-have truth is proven live; the transcript above is the evidence.

## Issues Encountered

- `docker logs lampac | grep -c "loaded module"` printed `0` once in a combined one-liner, then `99` on direct re-run — shell-quoting artifact of the compound command, not a container event (uptime continuous since 21:40:18Z, `Configure complete` in tail). Non-blocking; direct re-run is the record.
- `online.js` still shows the three unrelated `name: ''` template entries from 01-01 — marker assertion must match the full `Lampac NextGen PH1` string.

## Threat Flags

None — no new network endpoints, auth paths, or schema changes (zero file changes). Probes ran against localhost only (T-1-01 holds; port `9118:9118` is the operator-machine bind, VPS + WAF remain Phase 4). Secret scan clean (T-1-02 gate passed). AdminPanel/DatabaseEditor remain known-open locally by Phase 1 design (accepted T-1-03).

## Known Stubs

None — verification-only plan created/modified no files.

## User Setup Required

None - no external service configuration required. Test identities `ph1tA`/`ph1tB` and `database/storage/ph1test/*` files exist only inside the container's ephemeral filesystem and vanish on the next `down`; no cleanup needed in the repo.

## Next Phase Readiness

- Phase 1 is fully proven live: mount (01-01) + 14 modules loaded (01-02) + serving + sync persistence + secret hygiene (this plan). Ready for `/gsd-verify-work` on Phase 1.
- Phase 2 (dual-auth) inherits: container on `1.55.5`, `down`+`up` reload rule, OrbStack xbin PATH requirement, and now the probe discipline notes (explicit content-type on storage POSTs; full-string marker match; `Sync.fullset` currently false in `config/phase1.init.conf` — Phase 2 planners should decide whether accsdb flows need it).
- Test uids `ph1tA`/`ph1tB` are free to reuse or abandon; they never touched the repo.

## Self-Check: PASSED

- FOUND: 01-03-SUMMARY.md (this file); no other files expected (verification-only plan)
- No task commits by design (net-zero); plan metadata commit recorded below
- Live evidence re-verifiable: container `lampac` up on `1.55.5`, 99 loaded-module lines, marker + version probes green

---
*Phase: 01-mount-module-enablement*
*Completed: 2026-09-19*
