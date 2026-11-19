---
phase: 261029-gtx
plan: 01
subsystem: infra
tags: [docker, lampac, upgrade, kino.3set.online, 1.87.2]
requires: []
provides:
  - Production lampac on ghcr.io/lampac-nextgen/lampac:1.87.2
  - Pre-upgrade backup at /opt/lampac/backups/pre-1.87.2/
  - Override image pin without volume changes
affects: [ops, catalog, tmdb-proxy]
actuals:
  tokens: 4500
  tasks: 3
  commits: 0
tech-stack:
  added: []
  patterns: [compose-override image pin, pre-recreate backup + health wait, public HTTPS smoke]
key-files:
  created:
    - /opt/lampac/backups/pre-1.87.2/
  modified:
    - /opt/lampac/docker-compose.override.yaml
key-decisions:
  - "Pinned only override image to :1.87.2; left docker-compose.yaml and all volume mounts untouched"
  - "Rollback unused — container reached healthy 1.87.2 on first recreate"
patterns-established:
  - "Ops upgrades: backup compose+config+mods tarball, pin override image, compose up -d, never down -v"
requirements-completed: [QUICK-UPGRADE-1872]
coverage:
  - id: D1
    description: lampac healthy on OCI label 1.87.2 with digest sha256:54450e9eeada130754471ed857022ae83354433bbcac125d2fb0a532b211938e
    requirement: QUICK-UPGRADE-1872
    verification:
      - kind: other
        ref: "docker inspect lampac → healthy 1.87.2"
        status: pass
    human_judgment: false
  - id: D2
    description: Public /tmdb configuration 200 and /adminpanel/ 302
    requirement: QUICK-UPGRADE-1872
    verification:
      - kind: other
        ref: "curl https://kino.3set.online/tmdb/api/3/configuration → 200; /adminpanel/ → 302"
        status: pass
    human_judgment: false
  - id: D3
    description: Catalog exposes Kinobase/Filmix/FilmixApp/VoKino/Eneyida/AniLiberty only (no Rezka/KinoUkr)
    requirement: QUICK-UPGRADE-1872
    verification:
      - kind: other
        ref: "GET /catalog keys + list?plugin=* → 200"
        status: pass
    human_judgment: false
duration: 5min
completed: 2026-10-29
status: complete
---

# Phase 261029-gtx Plan 01: Upgrade kino.3set.online to Lampac 1.87.2 Summary

**Production lampac on kino.3set.online recreated onto pre-pulled `:1.87.2` with override-only image pin; mounts/init/mods preserved, public tmdb/catalog/admin smoke green, rollback unused.**

## Performance

- **Duration:** ~5 min (SSH banner timeouts added retries)
- **Started:** 2026-10-29T02:13:35Z
- **Completed:** 2026-10-29T02:17:54Z
- **Tasks:** 3/3
- **Files modified:** remote override + backup tree only (no local app code)

## Accomplishments

- Backed up running 1.84.1 state to `/opt/lampac/backups/pre-1.87.2/` (compose files, init.conf, passwd, users.json, mods-host.tgz, image-id.txt)
- Pinned `services.lampac.image` in `/opt/lampac/docker-compose.override.yaml` to `ghcr.io/lampac-nextgen/lampac:1.87.2` without touching volume mounts
- Recreated container healthy on label `1.87.2` / image `sha256:54450e9eeada…938e`; Catalog + TmdbProxy + Tg-notify.bot loaded
- Smoke: `/tmdb/api/3/configuration` → 200; `/adminpanel/` → 302; catalog keys exact six channels; list endpoints 200 for kinobase/filmix/filmixapp/eneyida/aniliberty/vokino

## Task Commits

Ops-only remote changes — no git commits of application code (secrets stay off git).

1. **Task 1: Backup + pin image in compose override** — remote only (verified)
2. **Task 2: Recreate container on 1.87.2 keeping volumes** — remote only (verified)
3. **Task 3: Smoke verify APIs and customizations** — SUMMARY written locally

## Files Created/Modified

- `/opt/lampac/backups/pre-1.87.2/` — pre-upgrade artifacts (image-id.txt records `sha256:9165b5ba…a019 1.84.1`)
- `/opt/lampac/docker-compose.override.yaml` — added `image: ghcr.io/lampac-nextgen/lampac:1.87.2`; volumes unchanged
- `.planning/quick/261029-gtx-obnovit-server-kino-3set-online-do-lampa/261029-gtx-SUMMARY.md` — this file

## Decisions Made

- Prefer override-only image pin over editing tracked `docker-compose.yaml`
- Do not `docker compose down -v`; recreate via `docker compose up -d`
- Treat first-attempt filmixapp SSL timeout as transient; retry succeeded 200

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

- Intermittent SSH `banner exchange` / ConnectTimeout to 212.192.14.166 — retried with 20–25s sleep per ops_authority; work completed after reconnects
- One public `filmixapp` list probe hit SSL timeout; immediate retry returned 200 (18972 bytes)
- Startup log note: TelegramAuthBot reports empty bot_token briefly then Tg-notify bot `@kino3setonline_bot` starts — pre-existing config behavior, not introduced by image bump; no fatal exceptions

## Evidence (no secrets)

| Check | Result |
|-------|--------|
| Pre image | `sha256:9165b5ba72002717b61cf367ddf017b79b380d95c8f4d9a008116c04c268a019` / 1.84.1 |
| Post image | `sha256:54450e9eeada130754471ed857022ae83354433bbcac125d2fb0a532b211938e` / 1.87.2 |
| Health | healthy |
| Rollback used | **no** |
| Backup | `/opt/lampac/backups/pre-1.87.2/` |
| Mounts | passwd, init.conf, BulbaCrawler, cache, database, ./mods, users.json preserved |
| Mods present | Catalog, TmdbProxy, Tg-notify.bot |
| init tmdb worker | `cold-tooth-ec8c.xxldrago.workers.dev/tmdb` still present |
| `/tmdb/api/3/configuration` | 200 |
| `/adminpanel/` | 302 |
| `/catalog` keys | AniLiberty, Eneyida, Filmix, FilmixApp, Kinobase, VoKino |
| List HTTP | kinobase/filmix/eneyida/aniliberty/vokino/filmixapp → 200 |

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Production is on 1.87.2 with custom overlays intact. Keep backup tree until next successful upgrade cycle. Optional follow-up: quiet TelegramAuthBot empty-token warning if that section is intentionally unused.

## Self-Check: PASSED

- Backup dir + image-id.txt + mods-host.tgz confirmed on VPS during Task 1 verify
- Override contains `:1.87.2`; volumes section untouched
- Container healthy / label 1.87.2 / digest matches pre-pulled image
- Public smoke HTTP codes and channel set verified
- Rollback not invoked

---
*Phase: 261029-gtx*
*Completed: 2026-10-29*
