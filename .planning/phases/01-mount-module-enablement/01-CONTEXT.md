# Phase 1: Mount + Module Enablement - Context

**Gathered:** 2026-09-18
**Status:** Ready for planning

## Phase Boundary

Phase 1 delivers a booting Docker Lampac (pinned image, port 9118) where the host-owned full `init.conf` provably reaches the container (marker-field mount-proof) and all 14 modules load (`loaded module` in startup log). No auth, no bots, no hardening — those are Phases 2–4. Verification is local-first with full live endpoint checks, sync proven at API level.

## Implementation Decisions

### Config file shape
- **D-01:** `init.conf` is full-explicit (not minimal overlay) — every effective value visible in one file
- **D-02 [informational]:** File lives at `lampac-docker/config/init.conf` (compose-default relative path) — superseded by 01-RESEARCH.md: `lampac-docker/` is gitignored, so the versioned source lives at tracked `config/phase1.init.conf` + sync step to the runtime path; plans implement this evolved form, the literal D-02 path is not a tracked artifact
- **D-03:** Built from a copy of `config/example.init.conf`, then edited (SkipModules, module sections) — stays close to upstream
- **D-04:** JSON only (`init.conf`); no `init.yaml` duplicate — single source of truth
- **D-05:** Side sections (`chromium`, `openstat`, `sisi`) stay as-is from the example — fewer edits, safer boot
- **D-06:** `listen` stays `0.0.0.0:9118` from the start; WAF lockdown comes in Phase 4
- **D-07:** Image tag is pinned (not rolling `latest`) — VPS stability, conscious upgrades

### Secrets hygiene (Phase 1 surface)
- **D-08:** `lampac-docker/config/passwd` is created manually on the operator machine and gitignored — never committed; generation steps go into the Phase 4 secrets guide, not into the repo

### Where mods/ live
- **D-09:** Full directory copies of Music, AdminPanel, DatabaseEditor (with `"enable": true`) are committed under repo `./mods/` — reproducible, versioned
- **D-10:** `./mods` is mounted as one volume to `/lampac/mods` — new module copies need no yaml edits
- **D-11:** Built-in copies inside the image are never edited (docs requirement)

### Mount mechanism
- **D-12:** Volumes live in `docker-compose.override.yaml`, NOT by editing `docker-compose.yaml` — base file stays pristine for upstream pulls
- **D-13:** Minimal mount set in Phase 1: `init.conf` + `passwd` + `mods` only (no `cache`/`database` persistence yet)
- **D-14:** Mount-proof is a marker field inside `init.conf` (e.g. instance name/version marker), verified via API/log — not a manual hash compare
- **D-15:** Container networking stays bridge `10.10.10.10` + `ports 9118:9118` as in compose today

### Verify environment
- **D-16:** First boot and verification happen in local Docker on this machine (Docker is ready); VPS transfer is out of Phase 1 scope
- **D-17:** Full live verification, not log-only: marker proof + `loaded module` × 14 + live probes of `/tmdb/*`, `/cub/*`, `/media` + sync check
- **D-18:** Sync/Storage/TimeCode sync is proven at API level (bookmark + timecode writes from two identities), no two physical Lampa clients required

### the agent's Discretion
- Stale-copy strategy on image updates (re-copy `mods/` vs freeze) was not decided — recommended default: re-copy and diff on every image bump; planner should include the step, executor may choose exact mechanics.

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Compose & config
- `docker-compose.yaml` — base compose: image, bridge network, ports, and the commented `volumes:` block (source of the mount-proof requirement)
- `config/example.init.conf` — starting point for the full `init.conf` (listen, SkipModules incl. Sync/TimeCode, chromium, openstat, online, sisi)
- `config/base.conf` — effective defaults merged under `init.conf`; `BaseModule.SkipModules` already excludes Catalog/Tracks/Transcoding/WebLog/CacheMedia/ForkPlayerXML/MsxNative/Potok/TelegramAuth/TelegramAuthBot

### Module enablement mechanics
- `Online/manifest.json` — core module manifest shape (`enable: true` reference)
- `Modules/Music/manifest.json` — `enable: false` example (why a `mods/` copy is needed)
- `Modules/AdminPanel/manifest.json` — `enable: false` example
- `Modules/DatabaseEditor/manifest.json` — `enable: false` example
- `Modules/Sync/Sync/manifest.json`, `Modules/Sync/Storage/manifest.json`, `Modules/Sync/TimeCode/manifest.json`, `Modules/Sync/SyncEvents/manifest.json` — `enable: true`, need only SkipModules removal

### Project context
- `.planning/PROJECT.md` — locked scope: 14-module list, Docker-only, placeholders-only secrets policy
- `.planning/REQUIREMENTS.md` — MOD-01…MOD-05 with acceptance checks
- `.planning/research/SUMMARY.md` — research implications: mount-proof gate first, silent-failure checks
- `.planning/codebase/STACK.md` — config model (`init.conf` + `base.conf` merge, hot-reload, no dotenv)

## Existing Code Insights

### Reusable Assets
- `docker-compose.yaml` commented `volumes:` block — exact host→container path mapping (`./lampac-docker/config/init.conf:/lampac/init.conf`, `passwd`, per-module `mods/`, `plugins/`, `cache`, `database`)
- `config/example.init.conf` — complete bootable baseline to copy and edit
- `Modules/*/` in-image trees — copy sources for the three `mods/` overlays

### Established Patterns
- Dual-filter module loading: `manifest.json enable` AND `BaseModule.SkipModules/LoadModules` must both allow a module — planner must handle both gates per module
- `mods/` directory is compiled at startup (Roslyn, `dynamic` hot-rebuild) — copies become live without image rebuild, but need container restart for first pickup
- In-container fixed paths: `/lampac/init.conf`, `/lampac/passwd`, `/lampac/mods/<Name>` — override file must target these

### Integration Points
- Container log `loaded module` lines — the primary Phase 1 success signal
- `/tmdb/*`, `/cub/*`, `/media` HTTP endpoints — live proxy-module probes
- Sync/Storage/TimeCode HTTP API — API-level sync proof without Lampa clients

## Specific Ideas

No specific requirements — open to standard approaches. Marker-field name/content for mount-proof is left to the planner (must be observable via API or log).

## Deferred Ideas

None — discussion stayed within phase scope.

---

*Phase: 1-Mount + Module Enablement*
*Context gathered: 2026-09-18*
