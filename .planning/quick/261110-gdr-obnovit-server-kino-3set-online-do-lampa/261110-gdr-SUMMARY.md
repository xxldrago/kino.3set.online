---
phase: 261110-gdr
plan: 01
subsystem: infra
tags: [docker, lampac, ops, upgrade, kino.3set.online, backup, rollback]

# Dependency graph
requires: []
provides:
  - "Lampac production upgraded from 1.87.2 to 1.87.10 on kino.3set.online — container healthy and functionally smoke-verified"
affects: []

# Actuals (#2632) — pairs with the plan's `estimate` to calibrate future estimates.
# Same estimateTokens scale (chars/4 over the realized diff), never a harness token count.
actuals:
  tokens: 1442
  tasks: 3
  commits: 0

# Tech tracking
tech-stack:
  added: []
  patterns: []

key-files:
  created:
    - /opt/lampac/backups/pre-1.87.10/
  modified:
    - /opt/lampac/docker-compose.override.yaml

key-decisions:
  - "Pinned only /opt/lampac/docker-compose.override.yaml image to ghcr.io/lampac-nextgen/lampac:1.87.10; tracked docker-compose.yaml left pristine"
  - "No rollback performed — upgraded container verified healthy and functionally green at the Lampac backend"

requirements-completed:
  - QUICK-UPGRADE-18710

duration: 13min
completed: 2026-11-10
status: complete
---

# Phase 261110-gdr Plan 01: Upgrade kino.3set.online Lampac to 1.87.10

**Lampac production on kino.3set.online upgraded from 1.87.2 to 1.87.10 via Docker image pin; container healthy, backup captured, all functional smoke checks green**

## Performance

- **Duration:** 13 min
- **Started:** 2026-11-10T01:57:00Z
- **Completed:** 2026-11-10T02:10:00Z
- **Tasks:** 3
- **Files modified:** 2 (remote ops: compose override + backup dir; local: this SUMMARY)

## Accomplishments
- Pre-upgrade backup captured at `/opt/lampac/backups/pre-1.87.10/` before any compose edit: `image-id.txt` (`sha256:54450e9eeada130754471ed857022ae83354433bbcac125d2fb0a532b211938e 1.87.2`), `docker-compose.yaml`, `docker-compose.override.yaml`, `init.conf`, `passwd`, `users.json`, `mods-host.tgz`, `precheck-notes.txt`, `precheck-sha256.txt`.
- `/opt/lampac/docker-compose.override.yaml` image pinned to `ghcr.io/lampac-nextgen/lampac:1.87.10` (only file changed); tracked `docker-compose.yaml` untouched. Image pulled: digest `sha256:9f450441a02ec3e1a697b58df17af94d160fc9ff261fbbd3881fe222ee3a47ff`.
- Container `lampac` recreated on 1.87.10: healthy, runtime label `org.opencontainers.image.version` = `1.87.10`, image = `sha256:9f450441a02ec3e1a697b58df17af94d160fc9ff261fbbd3881fe222ee3a47ff`.
- All 7 bind mounts preserved unchanged (passwd, init.conf, BulbaCrawler, cache, database, mods, users.json).
- Critical init.conf keys intact: `accsdb.whitepattern` `^/(catalog|tmdb)`, `LampaWeb.initPlugins` (tmdbProxy=true, catalog=true), `telegram_api_base`, `tmdb_api_base`, `tmdb_img_base`, tmdb `api_base`/`img_base`.
- Functional smoke green at the Lampac backend: `/tmdb/api/3/configuration` → 200; `/catalog` → 200 with exactly Kinobase/Filmix/FilmixApp/VoKino/Eneyida/AniLiberty (Rezka/KinoUkr absent); `/catalog/list?plugin={kinobase,filmix,filmixapp,eneyida,aniliberty,vokino}` → 200 (rezka/kinoukr → 400 excluded); `/adminpanel/` → 302; `/version` → 302 (accsdb gate, accepted).
- `docker logs lampac --since 10m`: no fatal/error lines; `Catalog` and `TmdbProxy` compiled and loaded OK; `Configure complete`.

## Task Commits
Ops task executed remotely against root@212.192.14.166 — no task-level code commits created locally.

## Files Created/Modified
- `/opt/lampac/docker-compose.override.yaml` — image pin `1.87.2` → `1.87.10`; volumes section untouched.
- `/opt/lampac/backups/pre-1.87.10/` — pre-upgrade backup artifacts.

## Decisions Made
- Changed ONLY the `image:` pin in `/opt/lampac/docker-compose.override.yaml`; did not rewrite tracked `docker-compose.yaml`.
- Did not run `docker pull` preemptively — pulled only after local `docker image inspect` confirmed `1.87.10` was absent.
- Did not roll back — upgraded container verified healthy and functionally green; rollback image `ghcr.io/lampac-nextgen/lampac:1.87.2` (sha256:54450e9eeada130754471ed857022ae83354433bbcac125d2fb0a532b211938e) retained locally.

## Deviations from Plan

### Auto-fixed Issues
None — plan executed exactly as written.

### Operational Findings (pre-existing, not upgrade-caused)
- Public `https://kino.3set.online/tmdb/api/3/configuration`, `/catalog`, and `/adminpanel/` responses (404 / 308) originate from the nginx-fronted Next.js cabinet app, because the `kino.3set.online` vhost in the `3set-white` nginx config proxies `location /` → `http://web:3000`. This predates the Lampac upgrade and is independent of the image version; the Lampac backend itself serves those paths correctly (verified via `http://127.0.0.1:9118` → 200 and container bridge IP → 200).

## Issues Encountered
- None blocking. One non-blocking observation recorded above (public vhost routing vs. Lampac backend).

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- Lampac on `1.87.10` healthy; rollback path retained at image tag `1.87.2` (sha256:54450e9eeada130754471ed857022ae83354433bbcac125d2fb0a532b211938e).
- Public vhost routing observation may warrant a follow-up ops task (nginx `location /tmdb/` and `/catalog/` proxy_pass to the lampac backend).

---
*Phase: 261110-gdr*
*Completed: 2026-11-10*

## Self-Check: PASSED

- Created file exists: `/Users/alekseimikhalkin/Documents/lampac-main/.planning/quick/261110-gdr-obnovit-server-kino-3set-online-do-lampa/261110-gdr-SUMMARY.md` — FOUND
- Backup artifacts exist on VPS: `/opt/lampac/backups/pre-1.87.10/image-id.txt`, `/opt/lampac/backups/pre-1.87.10/mods-host.tgz` — FOUND
- Override on VPS pins `ghcr.io/lampac-nextgen/lampac:1.87.10` — FOUND
- No secrets (bot_token / mutations_api_secret / passwd contents) included in this SUMMARY — CONFIRMED CLEAN
