---
phase: 261110-gdr
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - /opt/lampac/docker-compose.override.yaml
  - /opt/lampac/backups/pre-1.87.10/
autonomous: true
requirements:
  - QUICK-UPGRADE-18710
estimate:
  tokens: 28000
  raw_tokens: 18000
  tasks: 3
  confidence: med
must_haves:
  truths:
    - Container lampac runs image ghcr.io/lampac-nextgen/lampac:1.87.10 and is healthy
    - Host mounts for init.conf, users.json, passwd, cache, database, and mods are unchanged
    - Critical init.conf keys (tmdb/Telegram workers, accsdb.whitepattern, LampaWeb initPlugins) still present
    - Catalog JSON lists Kinobase/Filmix/FilmixApp/VoKino/Eneyida/AniLiberty and omits Rezka/KinoUkr
    - Public /tmdb and /catalog APIs return 200; /adminpanel/ redirects (302)
  artifacts:
    - /opt/lampac/backups/pre-1.87.10/ (init.conf, users.json, passwd, compose files, mods tarball, image-id.txt)
    - /opt/lampac/docker-compose.override.yaml with image pin :1.87.10
  key_links:
    - override image → docker compose up -d → container label org.opencontainers.image.version=1.87.10
    - host ./mods + ./lampac-docker/mods/BulbaCrawler → /lampac/mods (Catalog/TmdbProxy/Tg-notify intact)
    - init.conf tmdb.api_base/img_base → /tmdb proxy path → 200 configuration
---

<objective>
Upgrade production Lampac on kino.3set.online from 1.87.2 to 1.87.10 via Docker image pin, without losing init.conf, mods overlays, volumes, or API customizations.

Purpose: Ship the already-released 1.87.10 image safely with backup + rollback path.
Output: Healthy `lampac` on `:1.87.10`, smoke checks green, backup under `/opt/lampac/backups/pre-1.87.10/`.
</objective>

<execution_context>
@/Users/alekseimikhalkin/.config/opencode/gsd-core/workflows/execute-plan.md
@/Users/alekseimikhalkin/.config/opencode/gsd-core/templates/summary.md
</execution_context>

<context>
@.planning/PROJECT.md
@.planning/STATE.md

# Live observation (authoritative — do not invent alternate host/image facts)
# Server: root@212.192.14.166 (kino.3set.online)
# Auth: SSHPASS env already set to server password; use `sshpass -e ssh -o StrictHostKeyChecking=accept-new root@212.192.14.166`
# Working dir: /opt/lampac
# Compose: docker-compose.yaml + docker-compose.override.yaml
# Current running: ghcr.io/lampac-nextgen/lampac:1.87.2, OCI label 1.87.2, healthy, Up ~8 days
# Target: ghcr.io/lampac-nextgen/lampac:1.87.10 — RELEASE 1.87.10 EXISTS (published 2026-11-09)
#   Changelog: https://github.com/lampac-nextgen/lampac/compare/1.87.9...1.87.10
# Image digest for 1.87.2: sha256:54450e9eeada130754471ed857022ae83354433bbcac125d2fb0a532b211938e
# Image digest for 1.84.1: sha256:9165b5ba72002717b61cf367ddf017b79b380d95c8f4d9a008116c04c268a019
# Rollback image (1.87.2): sha256:54450e9eeada130754471ed857022ae83354433bbcac125d2fb0a532b211938e
# Container: lampac, healthy, Up ~8 days
</context>

<ops_authority>
This is a remote server ops plan. The executor MUST run shell/SSH against 212.192.14.166.
Do NOT edit local repo application code. Optional local notes only under this quick dir.
Do NOT commit secrets (passwd, bot_token, mutations_api_secret) into git.
If sshd times out, retry after 20–25s sleep (up to 3 attempts).
</ops_authority>

<tasks>

<task type="auto">
  <name>Task 1: Backup current 1.87.2 state to /opt/lampac/backups/pre-1.87.10/</name>
  <files>/opt/lampac/docker-compose.override.yaml, /opt/lampac/backups/pre-1.87.10/</files>
  <action>
SSH as root@212.192.14.166 with `sshpass -e ssh` (SSHPASS env already set). Work in `/opt/lampac`.

1. Create backup dir `/opt/lampac/backups/pre-1.87.10/` and capture:
   - `docker inspect lampac --format '{{.Image}} {{index .Config.Labels "org.opencontainers.image.version"}}'` → `image-id.txt`
   - copies of `docker-compose.yaml`, `docker-compose.override.yaml`
   - copies of `lampac-docker/config/init.conf`, `lampac-docker/config/passwd`, `lampac-docker/config/users.json`
   - `tar czf mods-host.tgz mods lampac-docker/mods` (preserve both mods trees)
2. Record pre-check hashes/snippets of critical init.conf keys into backup notes (do not print secrets to SUMMARY): `tmdb.api_base`, `tmdb.img_base`, Telegram API base host, `accsdb.whitepattern`, `LampaWeb` initPlugins flags.
  </action>
  <verify>
    <automated>sshpass -e ssh -o StrictHostKeyChecking=accept-new -o ConnectTimeout=20 root@212.192.14.166 'test -d /opt/lampac/backups/pre-1.87.10 && test -f /opt/lampac/backups/pre-1.87.10/image-id.txt && test -f /opt/lampac/backups/pre-1.87.10/mods-host.tgz'</automated>
  </verify>
  <done>Backup directory populated at /opt/lampac/backups/pre-1.87.10/ before any compose edit.</done>
</task>

<task type="auto">
  <name>Task 2: Edit /opt/lampac/docker-compose.override.yaml to pin image :1.87.10</name>
  <files>/opt/lampac/docker-compose.override.yaml</files>
  <action>
Still on the VPS via SSH:

1. Edit ONLY `/opt/lampac/docker-compose.override.yaml` so the `lampac` service `image:` is exactly `ghcr.io/lampac-nextgen/lampac:1.87.10`. Keep every volume mount unchanged. Do NOT rewrite tracked `docker-compose.yaml` if the override can pin the image alone. If override currently has no `image:` key, add it under the lampac service; if it already pins something else, replace that pin only.
2. Confirm pulled image exists: `docker image inspect ghcr.io/lampac-nextgen/lampac:1.87.10` shows digest sha256:… (or matching RepoDigests). Do not docker pull unless inspect fails.
  </action>
  <verify>
    <automated>sshpass -e ssh -o StrictHostKeyChecking=accept-new -o ConnectTimeout=20 root@212.192.14.166 'grep -q "ghcr.io/lampac-nextgen/lampac:1.87.10" /opt/lampac/docker-compose.override.yaml && docker image inspect ghcr.io/lampac-nextgen/lampac:1.87.10 --format "{{.Id}}" | grep -q .'</automated>
  </verify>
  <done>Override pins :1.87.10; volumes section untouched; image present locally.</done>
</task>

<task type="auto">
  <name>Task 3: Recreate lampac on 1.87.10, verify healthy, smoke tmdb/catalog/admin, rollback to 1.87.2 if broken</name>
  <files>/opt/lampac/docker-compose.override.yaml, .planning/quick/261110-gdr-obnovit-server-kino-3set-online-do-lampa/261110-gdr-SUMMARY.md</files>
  <action>
SSH as root@212.192.14.166 with `sshpass -e ssh` (SSHPASS env already set). Work in `/opt/lampac`.

1. `cd /opt/lampac && docker compose up -d` (recreate lampac with pinned image; image already pulled — no pull required).
2. Wait until healthy: poll `docker inspect --format '{{.State.Health.Status}}' lampac` every ~5s for up to ~90s; expect `healthy`.
3. Verify runtime image label: `docker inspect lampac --format '{{index .Config.Labels "org.opencontainers.image.version"}}'` equals `1.87.10`.
4. Confirm mounts still map to the same host paths (passwd, init.conf, BulbaCrawler, cache, database, ./mods, users.json) via `docker inspect lampac --format '{{json .Mounts}}'`.
5. Confirm host init.conf still contains the critical custom keys from Task 1 notes; confirm `/opt/lampac/mods/Catalog`, `/opt/lampac/mods/TmdbProxy`, `/opt/lampac/mods/Tg-notify.bot` directories exist.
6. If container unhealthy or label wrong: rollback immediately — set override image back to `ghcr.io/lampac-nextgen/lampac:1.87.2` (sha256:54450e9eeada130754471ed857022ae83354433bbcac125d2fb0a532b211938e), restore compose/init/mods from backup if needed, `docker compose up -d`, then stop and report failure.

Smoke checks:
1. Version: container label already 1.87.10 (Task 3 step 3). Note: `/version` may 302 under accsdb — do not treat 302 as failure; prefer label or `/api/version` if it returns JSON.
2. `curl -sS -o /dev/null -w '%{http_code}' https://kino.3set.online/tmdb/api/3/configuration` → 200
3. `curl -sS https://kino.3set.online/catalog` → JSON channels include Kinobase, Filmix, FilmixApp, VoKino, Eneyida, AniLiberty; enabled catalog entries exclude Rezka and KinoUkr
4. Catalog list samples return 200 for kinobase, filmix, eneyida, aniliberty, vokino, filmixapp
5. `curl -sS -o /dev/null -w '%{http_code}' https://kino.3set.online/adminpanel/` → 302 (auth gate)
6. `docker logs lampac --since 10m` (via SSH): Catalog and TmdbProxy compile/load OK; no fatal startup exceptions

On any hard failure of 2–6: execute rollback from Task 2 step 6, restore backup if needed, re-smoke that the previous 1.87.2 path still serves, and mark SUMMARY incomplete with cause.

Do not commit passwd/bot_token/mutations_api_secret. SUMMARY may record image digests, HTTP codes, and channel names only.
  </action>
  <verify>
    <automated>sshpass -e ssh -o StrictHostKeyChecking=accept-new -o ConnectTimeout=20 root@212.192.14.166 'docker inspect lampac --format "{{.State.Health.Status}} {{index .Config.Labels \"org.opencontainers.image.version\"}}" | grep -E "healthy 1\.87\.10" && test -d /opt/lampac/mods/Catalog && test -d /opt/lampac/mods/TmdbProxy && test -d /opt/lampac/mods/Tg-notify.bot && grep -E "cold-tooth-ec8c\.xxldrago\.workers\.dev/tmdb" /opt/lampac/lampac-docker/config/init.conf'</automated>
  </verify>
  <done>lampac healthy on 1.87.10; mounts and critical init.conf/mods customizations preserved; tmdb/catalog/admin smoke green; rollback to 1.87.2 available if broken.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Operator laptop → VPS SSH | Credentials via SSHPASS; remote root shell can alter compose/volumes |
| Public internet → kino.3set.online | Untrusted clients hit /tmdb, /catalog, /adminpanel |
| Host bind mounts → container /lampac | init.conf/mods/passwd/users.json must not be wiped by recreate |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-261110-01 | Tampering | docker-compose.override.yaml / volumes | high | mitigate | Backup before edit; change only image pin; never docker compose down -v; verify Mounts after recreate |
| T-261110-02 | Information Disclosure | passwd / bot_token / mutations_api_secret | high | mitigate | Keep secrets off git and out of SUMMARY; backup locally on VPS only |
| T-261110-03 | Elevation of Privilege | /adminpanel/ | medium | mitigate | Confirm 302 after upgrade (accsdb gate still active) |
| T-261110-04 | Denial of Service | container recreate | medium | mitigate | Pre-pulled image; health wait; documented rollback to sha256:54450e9e… |
| T-261110-SC | Tampering | package installs | low | accept | No npm/pip/cargo installs in this ops task |
</threat_model>

<verification>
After all tasks: lampac healthy on 1.87.10; backup exists; override pins `:1.87.10`; tmdb configuration 200; catalog channel set correct; adminpanel 302; mods Catalog/TmdbProxy/Tg-notify present; no secret commits.
</verification>

<success_criteria>
- `org.opencontainers.image.version` on running container is `1.87.10`
- All listed bind mounts preserved
- Critical init.conf customizations unchanged
- Smoke HTTP checks pass (or clean rollback completed and reported)
</success_criteria>

<output>
Create `.planning/quick/261110-gdr-obnovit-server-kino-3set-online-do-lampa/261110-gdr-SUMMARY.md` when done
</output>
