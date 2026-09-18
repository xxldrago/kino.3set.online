# Walking Skeleton — Lampac Full-Stack Config (Phase 1)

**Phase:** 1 (mount-module-enablement)
**Generated:** 2026-09-18

## Capability Proven End-to-End

An operator runs `docker compose up -d` from the repo root and a host config edit is observable through the running container via `/online.js`, with at least one module reporting `loaded module` in the startup log.

## Architectural Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Config source of truth | Versioned `config/phase1.init.conf` (full-explicit JSON) plus sync step to gitignored `lampac-docker/config/init.conf` | D-01 full-explicit plus D-02 compose-default path plus `.gitignore /lampac-docker`; keeps config reviewable without committing operator-local runtime dir (BLOCKER A resolution) |
| Mount mechanism | `docker-compose.override.yaml` with three volumes (`passwd`, `init.conf`, whole-dir `./mods`) | D-12 keeps base compose pristine for upstream pulls; D-10 whole-dir mount needs no yaml edits for new modules; D-13 minimal Phase 1 set |
| Module overlay mechanism | Verbatim `mods/<Name>` copies with single-field `enable` flip; `mods` shadows `module` via scan order | Docs-mandated (D-11 never edit built-ins); dual-gate loading requires both SkipModules absence and manifest enable |
| Module filter state | Full-explicit `SkipModules` (13 names, Sync/TimeCode absent) plus `LoadModules [".*"]` | JSON arrays replace `base.conf` arrays wholesale — partial lists silently un-skip modules (Pattern 1); omitting LoadModules loads zero modules silently (Pitfall 3) |
| Mount-proof signal | `online.name` marker (`Lampac NextGen PH1`) observed via `/online.js`; liveness via `/version?type=hash` | One-curl API-observable proof per D-14; no brittle hash compares |
| Image versioning | Pinned GHCR tag in override file, re-resolved at execution (1.48.1 last observed) | D-07 VPS stability and conscious upgrades; stale-copy re-copy-and-diff on bump |
| Container identity | `container_name: lampac`, bridge `10.10.10.10`, ports `9118:9118` | D-06, D-15; never 29118 (dev compose collides on container name — Pitfall 7) |
| Runtime prerequisite | `docker info` green before any container task; OrbStack CLI activation is the fallback | No Docker CLI on PATH at plan time (BLOCKER B); Wave 0 gate, not silent skip |
| Directory layout | `config/` versioned sources, `docker-compose.override.yaml` at root, `mods/` overlays, `lampac-docker/` gitignored scratch | Mirrors README quickstart paths while keeping secrets and scratch out of git |

## Stack Touched in Phase 1

- [ ] Compose files — `docker-compose.override.yaml` auto-merged with pristine base file
- [ ] Config source-of-truth — `config/phase1.init.conf` synced to runtime mount path
- [ ] Module overlay mechanism — at least one `mods/` copy shadowing its built-in and reporting loaded
- [ ] Verification probes — marker via `/online.js`, liveness via `/version?type=hash`, 14-name log gate, proxy reachability, two-identity sync round-trip
- [ ] Deployment — running local container via `docker compose up -d` on port 9118 (VPS transfer explicitly out of scope)

## Out of Scope (Deferred to Later Slices)

- accsdb login/password auth and Telegram Auth Gate plus `mutations_api_secret` (Phase 2)
- Tg-notify subscriptions, `TelegramBot` section, `tmdb_api_key` content quality (Phase 3)
- WAF enablement, AdminPanel/DatabaseEditor lockdown, SECRETS-GUIDE.md (Phase 4)
- `cache`/`database` persistence mounts, second notify bot, reverse-proxy HTTPS (v2 / out of scope)
- Any C# code change, package install, or in-image edit (forbidden all phases)

## Subsequent Slice Plan

Each later phase adds one vertical slice on top of this skeleton without altering its architectural decisions:

- Phase 2: Dual auth (accsdb plus Telegram) opens on the proven mount path; gate shows QR instead of deny.js
- Phase 3: Tg-notify subscriptions ride the same config delivery; `/check` delivers posters once keys exist
- Phase 4: Hardening locks down what Phase 1 knowingly leaves open (WAF, admin auth, secrets guide)
