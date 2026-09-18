# Phase 1: Mount + Module Enablement - Research

**Researched:** 2026-09-18
**Domain:** Docker Compose deployment + Lampac module enablement (config mount, dual-gate module loading)
**Confidence:** HIGH (all load-bearing claims verified by reading the repo this session)

## Summary

Phase 1 is a pure deployment/config phase: no C# changes, no new packages, no test-runner work. The work is (1) a host-owned full-explicit `init.conf`, (2) a `docker-compose.override.yaml` with three mounts, (3) three `mods/` directory copies with `"enable": true`, and (4) live verification against a local container. All mechanics were verified in-repo.

The single most important finding for the planner: **module loading has two independent gates** — `BaseModule.SkipModules` in `init.conf` (skips compilation folders at startup) AND `manifest.json → "enable"` per module directory — and a `mods/` copy **shadows** the in-image `module/` copy of the same name because `mods` is scanned first and duplicates are skipped. The second most important finding: **`init.conf` arrays replace `base.conf` arrays (no union merge)**, so the effective `SkipModules` is exactly what Phase 1 writes — the planner must enumerate the full explicit skip list, not just "remove Sync/TimeCode".

**Primary recommendation:** Pin the image tag (latest observed `1.48.1`, re-resolve at execution), write `init.conf` with the full explicit `SkipModules` list, mount via `docker-compose.override.yaml` (never edit the base file), copy the three module dirs verbatim with only the `enable` flip, and use `online.name` as the mount-proof marker (observable in `/online.js`).

## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** `init.conf` is full-explicit (not minimal overlay) — every effective value visible in one file
- **D-02:** File lives at `lampac-docker/config/init.conf` (compose-default relative path, zero yaml edits for the path)
- **D-03:** Built from a copy of `config/example.init.conf`, then edited (SkipModules, module sections) — stays close to upstream
- **D-04:** JSON only (`init.conf`); no `init.yaml` duplicate — single source of truth
- **D-05:** Side sections (`chromium`, `openstat`, `sisi`) stay as-is from the example — fewer edits, safer boot
- **D-06:** `listen` stays `0.0.0.0:9118` from the start; WAF lockdown comes in Phase 4
- **D-07:** Image tag is pinned (not rolling `latest`) — VPS stability, conscious upgrades
- **D-08:** `lampac-docker/config/passwd` is created manually on the operator machine and gitignored — never committed; generation steps go into the Phase 4 secrets guide, not into the repo
- **D-09:** Full directory copies of Music, AdminPanel, DatabaseEditor (with `"enable": true`) are committed under repo `./mods/` — reproducible, versioned
- **D-10:** `./mods` is mounted as one volume to `/lampac/mods` — new module copies need no yaml edits
- **D-11:** Built-in copies inside the image are never edited (docs requirement)
- **D-12:** Volumes live in `docker-compose.override.yaml`, NOT by editing `docker-compose.yaml` — base file stays pristine for upstream pulls
- **D-13:** Minimal mount set in Phase 1: `init.conf` + `passwd` + `mods` only (no `cache`/`database` persistence yet)
- **D-14:** Mount-proof is a marker field inside `init.conf` (e.g. instance name/version marker), verified via API/log — not a manual hash compare
- **D-15:** Container networking stays bridge `10.10.10.10` + `ports 9118:9118` as in compose today
- **D-16:** First boot and verification happen in local Docker on this machine (Docker is ready); VPS transfer is out of Phase 1 scope
- **D-17:** Full live verification, not log-only: marker proof + `loaded module` × 14 + live probes of `/tmdb/*`, `/cub/*`, `/media` + sync check
- **D-18:** Sync/Storage/TimeCode sync is proven at API level (bookmark + timecode writes from two identities), no two physical Lampa clients required

### the agent's Discretion
- Stale-copy strategy on image updates (re-copy `mods/` vs freeze) was not decided — recommended default: re-copy and diff on every image bump; planner should include the step, executor may choose exact mechanics.

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| MOD-01 | `init.conf` with Online, LampaWeb, LampacApk enabled (`loaded module` in log) | All three manifests are `"enable": true` already; only `SkipModules` must not exclude them. LampaWeb/LampacApk need no `mods/` copy |
| MOD-02 | Sync, Storage, TimeCode, SyncEvents outside `SkipModules` (bookmarks/position sync) | All four Sync manifests are `"enable": true`; example `init.conf` skips Sync+TimeCode → Phase 1 file must drop those two names. API routes verified for the sync check |
| MOD-03 | TmdbProxy, CubProxy, CorsMedia, ProxyLimiter enabled (`/tmdb/*`, `/cub/*`, `/media` respond) | All four manifests `"enable": true`; none are in any `SkipModules` list. Route prefixes verified. No API keys needed for "responds" (degraded-but-HTTP-200 acceptable) |
| MOD-04 | Copies of Music, AdminPanel, DatabaseEditor in `mods/` with `"enable": true` (built-ins untouched) | All three in-image manifests are `"enable": false`; `mods/`-first scan order + duplicate guard makes the overlay shadow the built-in. Copy = verbatim dir + one-field flip |
| MOD-05 | Start via Docker Compose on 9118 with mounted `init.conf` (mount-proof) | Override-file mechanism + `online.name` marker observable via `/online.js` verified |

## Project Constraints (from AGENTS.md)

- Configuration only through `init.conf` (+ module copies in `mods/`); never edit built-in manifests inside the image.
- `bot_token` and `mutations_api_secret` are never committed (Phase 1 surface: only `passwd` exists, also never committed).
- No `.env` files; no dotenv introduction — follow the `init.conf` pattern.
- No test runner in repo; quality gate is `make check` (format + build). Phase 1 adds no C# code, so the gate is live-container verification.
- Canonical compose/mount walkthrough lives in `README.md` → Docker section; keep Phase 1 consistent with it.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Config ownership (`init.conf`, `passwd`) | Host filesystem | — | Container only consumes mounts at `/lampac/init.conf`, `/lampac/passwd` |
| Module enablement (`SkipModules` + manifests) | Container startup | Host (provides `mods/` overlay) | Filtering/compilation happens in `Core/Startup.cs` at boot |
| Mount-proof marker | Container API (`/online.js`) | — | Marker value originates in host file, observed through container HTTP |
| Live probes (`/tmdb/*`, `/cub/*`, `/media`, sync API) | Container HTTP | Host (curl from operator machine) | Phase 1 proves wiring, not upstream data quality |
| Image version | Registry (GHCR) | Host (pins tag) | Pinned tag in override file controls what runs |

## Standard Stack

### Core
| Library / Artifact | Version | Purpose | Why Standard |
|--------------------|---------|---------|--------------|
| `ghcr.io/lampac-nextgen/lampac:<pinned>` | `1.48.1` latest observed [CITED: github.com/lampac-nextgen/lampac/releases] — re-resolve at execution | Container runtime, all 14 modules ship inside | Only supported distribution; base compose + README + CI all reference this image |
| Docker Compose override file (`docker-compose.override.yaml`) | Compose v2 (auto-merged) [ASSUMED] | Adds volumes without touching base file | Standard Compose mechanism; base file stays pristine for upstream pulls |
| `config/example.init.conf` copy | Repo HEAD | Baseline for full-explicit `init.conf` | README quickstart's documented starting point |

### Supporting
| Artifact | Purpose | When to Use |
|----------|---------|-------------|
| `docker-compose.dev.yaml` (port 29118) | Reference for volume-line syntax | Copy volume-line shape into the override file |
| `current.conf` (container-written) | Effective-config dump at `/lampac/current.conf` | Debug aid: `docker exec lampac cat current.conf` proves merged config, but it is NOT the mount-proof (it lives inside the container) [VERIFIED: Core/Startup.cs:531] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `docker-compose.override.yaml` | Uncomment `volumes:` in base file | Rejected per D-12: base edits conflict with upstream pulls |
| One volume `./mods:/lampac/mods` | Per-module lines (`./mods/Music:/lampac/mods/Music`, …) | Rejected per D-10: whole-dir mount needs no yaml edits when modules are added |
| `online.name` marker | File-hash compare host↔container | Rejected per D-14: marker is API-observable, hash compare is manual and brittle |

**Installation:** No package installation. Only artifact: `docker pull ghcr.io/lampac-nextgen/lampac:<pinned-tag>`.

**Version verification:** No npm/pip/crates packages in this phase. Image tag existence is verified at execution with `docker pull` (or `crane manifest`); latest stable tag re-resolved from `github.com/lampac-nextgen/lampac/releases` (1.48.1 observed 2026-08-25) [CITED: github.com/lampac-nextgen/lampac/releases].

## Package Legitimacy Audit

Not applicable — Phase 1 installs **zero** external packages. The only external artifact is the GHCR container image (first-party, `lampac-nextgen` org, CI-built with SBOM/provenance per `reusable-docker-build.yml`) [CITED: github.com/lampac-nextgen/lampac/blob/main/.github/workflows/build.yml]. No `research-store` / legitimacy-gate run needed; planner must NOT add package-install tasks.

**Packages removed due to SLOP verdict:** none.
**Packages flagged as suspicious (SUS):** none.

## Architecture Patterns

### System Architecture Diagram

```
Host (repo + lampac-docker/)                    Container (/lampac)
─────────────────────────────                    ─────────────────
lampac-docker/config/init.conf ──mount──▶ /lampac/init.conf ──┐
lampac-docker/config/passwd ────mount──▶ /lampac/passwd        │  DeserializeInit:
./mods/{Music,AdminPanel,        │                              │  base.conf (image) UNDER
  DatabaseEditor} ────mount──▶ /lampac/mods/* ──┐              │  init.conf (mount) OVER
                                               │              │  (arrays REPLACE, §Pattern 1)
                          /lampac/module/* ◀───┴── image built-ins
                                               │
                                    Core/Startup.cs boot:
                                     1. skipCompilationFolders (SkipModules)
                                     2. manifest "enable" gate
                                     3. Roslyn compile → "compilation X"
                                     4. LoadedModule → "loaded module: X"
                                               │
Probes (host → :9118):◀────────────────────────┘
 /version?type=hash · /online.js (marker) · /tmdb/* · /cub/* · /media
 /bookmark/set · /storage/set · /timecode/all
```

### Recommended Project Structure (files Phase 1 creates)

```
docker-compose.override.yaml      # volumes: init.conf + passwd + ./mods (D-12, D-13)
lampac-docker/config/init.conf    # full-explicit, JSON only (D-01..D-06) — GITIGNORED, see Pitfall 1
mods/Music/                       # verbatim copy + "enable": true (D-09)
mods/AdminPanel/                  # verbatim copy + "enable": true
mods/DatabaseEditor/              # verbatim copy + "enable": true
```

Committed to git: override file + `./mods/` copies. NOT committed: `lampac-docker/` (gitignored) and `passwd` (D-08). The planner must define where the **versioned source** of `init.conf` lives (see Pitfall 1).

### Pattern 1: Config merge is overlay-with-array-replace
**What:** `ModuleInvoke.DeserializeInit` deserializes `base.conf` first, then `JsonConvert.PopulateObject(initfile, conf)` overlays `init.conf` on top [VERIFIED: Shared/Services/Module/ModuleInvoke.cs:74-93]. Scalar/object values merge; **JSON arrays are replaced wholesale, not unioned** [ASSUMED — standard Newtonsoft `PopulateObject` behavior, not probed in-session].
**When to use:** Writing the Phase 1 `SkipModules`. The effective list is *exactly* what `init.conf` contains.
**Consequence:** With `example.init.conf` as the starting point, the effective skip list is exactly its 9 entries — `"Catalog", "DLNA", "JacRed", "Sync", "TimeCode", "TorrServer", "Tracks", "Transcoding", "WebLog"` [VERIFIED: config/example.init.conf:9-21] — and `base.conf`'s extras (`"CacheMedia", "ForkPlayerXML", "MsxNative", "Potok", "TelegramAuth", "TelegramAuthBot"`) [VERIFIED: config/base.conf:28-39] are silently **un-skipped**. `CacheMedia` ships `"enable": true` [VERIFIED: Modules/Proxy/CacheMedia/manifest.json:1-3] and would load. The planner must write the **full explicit** skip list (recommendation: example list minus `Sync`/`TimeCode`, plus the `base.conf`-only names worth keeping out — at minimum `CacheMedia`, plus keep `TelegramAuth`/`TelegramAuthBot` out until Phase 2).
**Example:**
```jsonc
// lampac-docker/config/init.conf — full-explicit SkipModules (shape; planner finalizes names)
"BaseModule": {
  "SkipModules": [
    "Catalog", "DLNA", "JacRed", "TorrServer", "Tracks",
    "Transcoding", "WebLog", "CacheMedia", "ForkPlayerXML",
    "MsxNative", "Potok", "TelegramAuth", "TelegramAuthBot"
    // NOTE: "Sync" and "TimeCode" deliberately ABSENT (MOD-02)
  ]
}
```

### Pattern 2: Dual-gate module loading with mods-shadows-module
**What:** (1) `SkipModules` excludes compilation folders by directory name, case-insensitive, in **both** `mods` and `module` dirs [VERIFIED: Core/Startup.cs:278-280]; (2) `LoadModules` must be non-empty (default `[".*"]` = load all [VERIFIED: config/base.conf:25-27; Core/Startup.cs:337-349]); (3) `manifest.json → "enable": false` skips compilation [VERIFIED: Core/Startup.cs:406-407]; (4) scan order is `mods` **first**, then `module`, and an already-loaded name is skipped [VERIFIED: Core/Startup.cs:280,406] — so a `mods/<Name>` copy shadows the in-image `module/<Name>` without touching the image (D-11).
**When to use:** Every MOD-04 copy. Directory name must equal the module name exactly (`Music`, `AdminPanel`, `DatabaseEditor`) because skip/duplicate matching is by folder name [VERIFIED: Core/Startup.cs:341-342].
**Example:**
```bash
# Source: README.md "Управление модулями в Docker" + Core/Startup.cs:280,406
cp -R Modules/Music mods/Music
# flip exactly one field in mods/Music/manifest.json: "enable": false → true
```

### Pattern 3: Marker-field mount-proof via online.name
**What:** `OnlineApi` replaces `name: 'Lampac'` in the served `online.js` with `init.online.name` whenever it differs from `"Lampac"` [VERIFIED: Online/OnlineApi.cs:101-102]. Setting a distinctive `online.name` in the host `init.conf` makes the mount provable with one curl.
**When to use:** D-14 mount-proof, and as the regression probe after every `init.conf` edit (hot-reload picks value changes without restart — config watcher, [CITED: codebase/STACK.md]; module-set changes always need a container restart since filtering runs at startup [VERIFIED: Core/Startup.cs:272-278]).
**Example:**
```bash
# host init.conf sets: "online": { "name": "Lampac NextGen PH1-<unique>", ... }
curl -fsS http://localhost:9118/online.js | grep -o "name: '[^']*'"
# expect: name: 'Lampac NextGen PH1-<unique>'
curl -fsS "http://localhost:9118/version?type=hash"   # 200 proves listener; gated by listen.version=true
```

### Anti-Patterns to Avoid
- **Editing base `docker-compose.yaml`:** breaks clean upstream pulls; override file auto-merges (D-12).
- **Counting `loaded module` lines:** log contains cores (`Online`, `SISI` — both manifests exist [VERIFIED: Online/manifest.json:1-9; SISI/manifest.json present]) plus any non-skipped module, so assert *each of the 14 names present*, never *exactly 14 lines*.
- **Minimal-overlay `init.conf`:** rejected by D-01; and dangerous with array-replace semantics (a short `SkipModules` un-skips everything else).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Mount proving | Hash-compare script host↔container | `online.name` marker + `/online.js` probe | One curl, no `docker exec` needed, survives restarts |
| Module enablement | Image rebuild / in-image edits | `mods/` overlay + `SkipModules` | Docs-mandated (D-11); Roslyn compiles overlays at boot |
| Sync verification | Two physical Lampa clients | Bookmark + timecode HTTP API with two identities | D-18; `user_uid` falls back to per-request `getuid()` when accsdb is off [VERIFIED: Core/Middlewares/RequestInfo.cs:151-158], `profile_id` query param splits identities further [VERIFIED: Modules/Sync/Sync/Controllers/BookmarkController.cs:335-337] |
| Config source of truth | Second `init.yaml` | Single `init.conf` JSON | D-04; yaml layer would silently override JSON via `updateYamlConf` |

**Key insight:** Everything Phase 1 needs is a boot-time data problem (files + mounts + names), not a code problem. The container already knows how to do the rest — the plan should be file tasks + `docker compose up` + probes, with zero build steps.

## Common Pitfalls

### Pitfall 1: `/lampac-docker` is gitignored — versioned init.conf has no home
**What goes wrong:** D-02 puts `init.conf` under `lampac-docker/config/`, but `.gitignore` ignores the whole `/lampac-docker` tree [VERIFIED: .gitignore:365]. A literal reading leaves the full-explicit config unversioned and unreviewable.
**Why it happens:** The gitignore predates this project; README treats `lampac-docker/` as operator-local scratch.
**How to avoid:** Planner must pick one: (a) commit a source copy (e.g. `config/phase1.init.conf`) + a documented copy step to `lampac-docker/config/init.conf`; or (b) negate the ignore for that one file (`!/lampac-docker/config/init.conf`). Either way the plan needs a task for it — otherwise the executor will write an untracked file and lose reproducibility.
**Warning signs:** `git status` not showing `init.conf` after creation.

### Pitfall 2: No Docker CLI on this machine (D-16 "Docker is ready" is unverified)
**What goes wrong:** `docker`/`colima`/`podman` are not on PATH (checked) — only `OrbStack.app` exists in `/Applications`. First `docker compose up` will fail with "command not found".
**Why it happens:** OrbStack was installed as an app but its CLI integration was never activated on this shell, or the daemon was never started.
**How to avoid:** Planner's first environment task: resolve a working `docker` CLI (activate OrbStack CLI / start daemon) or flag a human checkpoint. Do NOT schedule container tasks before this gate is green.
**Warning signs:** Any `docker ...` step failing before it even contacts a daemon.

### Pitfall 3: `LoadModules: null/[]` silently loads nothing
**What goes wrong:** If the full-explicit `init.conf` omits `BaseModule.LoadModules`, deserialization yields null/empty and **every** module folder is skipped (`if (LoadModules == null || Length == 0) continue`) [VERIFIED: Core/Startup.cs:337-338] — container boots with zero modules and no error.
**Why it happens:** Copy-paste of a "minimal" BaseModule section. `base.conf`'s `[".*"]` default is lost to array-replace (Pattern 1).
**How to avoid:** Full-explicit file must contain `"LoadModules": [".*"]` verbatim [VERIFIED default: config/base.conf:25-27]. Verification step must fail the phase if `loaded module` count is 0.

### Pitfall 4: Forgetting the `enable` flip (or flipping the wrong file)
**What goes wrong:** Copying `Modules/Music` to `mods/Music` without changing `manifest.json` compiles nothing — `enable: false` is skipped silently [VERIFIED: Modules/Music/manifest.json:1-3; Core/Startup.cs:406]. Editing the *in-image* path instead violates D-11 and doesn't persist.
**How to avoid:** Per-module task shape: copy dir → flip `mods/<Name>/manifest.json` → assert `"enable": true` via grep on the **host** path before `up`.
**Warning signs:** `compilation Music` missing from startup log while other modules compile.

### Pitfall 5: DatabaseEditor manifest has no `tree` — looks "different", works the same
**What goes wrong:** `Modules/DatabaseEditor/manifest.json` contains only `enable` + `references`, no `tree` [VERIFIED: Modules/DatabaseEditor/manifest.json:1-6]. An executor may "fix" it by inventing a tree list.
**Why it happens:** All sibling manifests have `tree`.
**How to avoid:** No fix needed — empty `tree` falls back to compiling all `*.cs` recursively (minus `.vs/bin/obj/Properties`) [VERIFIED: Shared/Services/CSharpEval.cs:148-156]. Copy verbatim + flip `enable`.

### Pitfall 6: Probe endpoints without keys — define "responds" as HTTP-reachable, not data-correct
**What goes wrong:** `/tmdb/*` and `/cub/*` routes exist [VERIFIED routes: `tmdb/api/...`, `tmdb/img/...`, `cub/{*suffix}`, `/media`, `/media/{type}/...` — Modules/Proxy/*/Controller.cs] and both modules run keyless defaults (`TmdbProxy.ModInit` defaults: `cache_api`, `cache_img`, rate limits, no key required [VERIFIED: Modules/Proxy/TmdbProxy/ModInit.cs:32-45]). But without `tmdb_api_key` there are no posters/descriptions (project constraint), so a probe asserting *payload content* will fail.
**How to avoid:** Phase 1 probes assert HTTP 200 / non-connection-refused + expected content-type, not TMDB data. Key-dependent quality checks belong to Phase 3+ (NOTF-03 needs posters).

### Pitfall 7: `container_name: lampac` collides with the dev compose file
**What goes wrong:** Both `docker-compose.yaml` and `docker-compose.dev.yaml` use `container_name: lampac` — simultaneous runs are impossible [CITED: README.md dev section]. A leftover dev container also steals port expectations.
**How to avoid:** Pre-flight task: `docker ps -a | grep lampac`; remove/stop strays before Phase 1 `up`. Keep port 9118 (D-06, D-15); do not "temporarily" use 29118.

## Code Examples

Verified patterns from repo sources:

### docker-compose.override.yaml (volumes only)
```yaml
# Source: volume paths from README.md "Тома и сеть" + docker-compose.dev.yaml (lines 28-33)
services:
  lampac:
    image: ghcr.io/lampac-nextgen/lampac:<pinned-tag>  # D-07, e.g. 1.48.1 — re-resolve at execution
    volumes:
      - ./lampac-docker/config/passwd:/lampac/passwd      # [VERIFIED paths: README.md:122-127]
      - ./lampac-docker/config/init.conf:/lampac/init.conf
      - ./mods:/lampac/mods                                # D-10: whole-dir mount
```

### Full boot + verification probe sequence
```bash
# Source: README.md:101-115 (quickstart) + Online/OnlineApi.cs:101-102 (marker)
mkdir -p lampac-docker/config
cp <versioned-source> lampac-docker/config/init.conf   # see Pitfall 1
printf '%s' 'your_strong_password' > lampac-docker/config/passwd
docker compose up -d
docker logs lampac 2>&1 | grep -E "compilation|loaded module|skip compilation"
for m in Online LampaWeb LampacApk Sync Storage TimeCode SyncEvents TmdbProxy CubProxy CorsMedia ProxyLimiter Music AdminPanel DatabaseEditor; do
  docker logs lampac 2>&1 | grep -q "loaded module: $m" && echo "OK $m" || echo "MISSING $m"
done
curl -fsS http://localhost:9118/online.js | grep -o "name: '[^']*'"  # mount-proof marker
```

### API-level sync check (D-18, no Lampa clients)
```bash
# Identities: distinct per-request uids (getuid fallback when accsdb off) and/or profile_id query param.
# Route/method facts [VERIFIED]: POST /storage/set?path=&pathfile= (Modules/Sync/Storage/Controller.cs:82-84),
# POST /bookmark/set + GET /bookmark/list (BookmarkController.cs:57-80), GET /timecode/all?card_id= (TimeCode/Controller.cs:35-37).
# /bookmark/set requires non-empty user_uid and returns JsonFailure otherwise (BookmarkController.cs:82-83).
curl -fsS "http://localhost:9118/bookmark/list?uid=<idA>"        # baseline for identity A
curl -fsS -X POST "http://localhost:9118/bookmark/set?uid=<idA>" # write as A (exact uid param name to confirm at execution — see Open Questions)
curl -fsS "http://localhost:9118/bookmark/list?uid=<idA>"        # read back: proves Storage+Sync persistence
# Repeat write-as-A/read-as-B pair for the two-identity proof; mirror with /storage/set + /timecode/all.
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Uncomment `volumes:` in base compose | `docker-compose.override.yaml` auto-merge | Compose v2 (long-standing) | Base file stays pristine — D-12 is zero-cost |
| Per-module volume lines | Whole-dir `./mods:/lampac/mods` mount | Supported: `mods` dir scanned recursively at boot | D-10: new modules need no yaml edits |
| `latest` rolling tag | Pinned SemVer tag (`1.48.1` observed) | Upstream publishes SemVer releases + `latest` | D-07: conscious upgrades; re-copy/diff `mods/` on bump (agent's discretion) |

**Deprecated/outdated:** nothing in Phase 1 scope. (`init.yaml` exists as a legacy layer — D-04 forbids using it.)

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `docker-compose.override.yaml` in repo root auto-merges with `docker-compose.yaml` on `docker compose up` (standard Compose v2 behavior) | Standard Stack / Examples | Low — if the local Compose ignores overrides, mounts silently don't apply; mount-proof probe catches it immediately |
| A2 | `JsonConvert.PopulateObject` replaces arrays rather than unioning them (basis of Pattern 1's "full explicit list" guidance) | Pattern 1 | Medium — if it merged, the plan's explicit list is still correct (superset is harmless); the risk is only if the planner relied on union, which this research forbids |
| A3 | GHCR tags track GitHub releases (`:1.48.1`, `:latest`); exact newest tag resolved at execution | Standard Stack | Low — `docker pull` fails loudly on a wrong tag; executor picks the freshest release tag |
| A4 | Host has network access to GHCR and `curl` available for probes | Environment Availability | Low — macOS ships curl; registry reachability confirmed by first `docker pull` |
| A5 | Exact query-param name carrying the sync identity (`uid` vs alternatives) — code shows `user_uid` derived server-side with `getuid()` fallback and `profile_id` as an explicit splitter; the probe's identity params need one confirmation read at execution | Code Examples (sync) | Medium — wrong param name makes the two-identity proof vacuous (both probes share one identity); mitigation: executor reads `getuid()` + confirms distinct read-back before claiming MOD-02 |

## Open Questions

1. **Where does the versioned `init.conf` source live?**
   - What we know: runtime path must be `lampac-docker/config/init.conf` (D-02); that tree is gitignored (`/lampac-docker`).
   - What's unclear:ольной (a) committed source + copy step, vs (b) gitignore negation — user's repo-hygiene preference.
   - Recommendation: planner proposes (a) `config/phase1.init.conf` + copy task (keeps operator scratch ignored, reviewable source in `config/` next to the example).

2. **Exact pinned image tag?**
   - What we know: `1.48.1` was the newest release observed via web search (2026-08-25); upstream CI pushes SemVer + `latest`.
   - What's unclear: whether a newer tag exists at execution time.
   - Recommendation: executor resolves the newest stable tag from the releases page at execution and records it in the override file + STATE.

3. **Docker runtime readiness?**
   - What we know: no Docker CLI on PATH; `OrbStack.app` present in `/Applications` (D-16 claims readiness — contradicted).
   - What's unclear: whether OrbStack just needs launching/CLI activation or a fresh install is required.
   - Recommendation: planner's Wave 0 gate is `docker info` green; failure routes to a human checkpoint, not to silent skipping.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker CLI + daemon | `docker compose up`, log/probe verification | ✗ (no CLI on PATH; `OrbStack.app` present, daemon state unknown) | — | Activate OrbStack CLI / start daemon; else install Docker Desktop — **Wave 0 gate** |
| GHCR reachability | Image pull | ? (not probed — no docker CLI to test with) | — | None — blocks Phase 1; verified by first `docker pull` |
| Port 9118 free | Listener | ? (check at execution: `lsof -i :9118`) | — | Stop conflicting process; never switch to 29118 (Pitfall 7) |
| `.NET SDK` / `dotnet` | Nothing in Phase 1 (no code changes) | Not required | — | — |
| `curl` | All live probes | ✓ [ASSUMED — macOS default] | — | `wget` / browser |

**Missing dependencies with no fallback:** Docker runtime (Wave 0 gate).
**Missing dependencies with fallback:** none.

## Validation Architecture

No test runner exists in this repo (no `*.Tests.csproj`, no jest/vitest/xunit configs) and Phase 1 adds no code — validation is **live-container probing**, which the planner must encode as per-task verify steps rather than test commands.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Live HTTP + log probes (no unit framework in repo) |
| Config file | none — see Wave 0 |
| Quick run command | `docker logs lampac 2>&1 \| grep -c "loaded module"` + `curl -fsS http://localhost:9118/version?type=hash` |
| Full suite command | Probe sequence in Code Examples (14-module grep + marker + `/tmdb/*` + `/cub/*` + `/media` + sync round-trip) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| MOD-01 | Online/LampaWeb/LampacApk loaded | log probe | `docker logs lampac \| grep "loaded module: Online/LampaWeb/LampacApk"` | ❌ Wave 0 (probe script) |
| MOD-02 | Sync/Storage/TimeCode/SyncEvents loaded + API round-trip | log + API probe | bookmark write/read-back across two identities; `/storage/set`, `/timecode/all` | ❌ Wave 0 |
| MOD-03 | Proxy modules respond | HTTP probe | `curl -fsS .../tmdb/api/...`, `/cub/...`, `/media` → HTTP 200, no content assertions | ❌ Wave 0 |
| MOD-04 | Three mods/ overlays loaded, built-ins untouched | log + fs probe | `grep "loaded module: Music/AdminPanel/DatabaseEditor"`; `git status` shows no `Modules/` edits | ❌ Wave 0 |
| MOD-05 | Mount-proof: host edit visible in container | API probe | change `online.name` → `curl .../online.js` shows new name (hot-reload or restart) | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** quick run command (log grep + `/version`).
- **Per wave merge:** full probe sequence.
- **Phase gate:** all 14 names present + marker round-trip + sync round-trip green before `/gsd-verify-work`.

### Wave 0 Gaps
- [ ] `scripts/phase1-probes.sh` (or inline commands in PLAN.md) — covers MOD-01…MOD-05 probes above
- [ ] Docker runtime gate (`docker info` green) — blocks all container tasks
- [ ] Pinned tag resolution (`:1.48.1` or newer) — recorded in override file

## Security Domain

Phase 1 intentionally runs an open local instance (no accsdb, no WAF — hardening is Phase 4). No credentials traverse the plan except the local `passwd` file (D-08: manual, gitignored).

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (Phase 2) | — |
| V3 Session Management | no (Phase 2) | — |
| V4 Access Control | no — AdminPanel/DatabaseEditor load unprotected locally in Phase 1; locked down in Phase 4 (SEC-02) | Document as known-open; never expose Phase 1 port publicly |
| V5 Input Validation | no new inputs | init.conf is operator-authored JSON; deserializer swallows unknown-field errors by design |
| V6 Cryptography | no | — |

### Known Threat Patterns for this stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Phase 1 port accidentally exposed to LAN/VPS | Information disclosure | Bind stays `0.0.0.0:9118` only for local-first verification; VPS + WAF are Phase 4 scope — planner adds "do not publish port" note |
| `passwd` committed to git | Information disclosure | D-08 + existing `/lampac-docker` gitignore; planner adds a pre-commit grep check (secret-scan precursor to OPS-02) |

## Sources

### Primary (HIGH confidence — read in-session)
- `Core/Startup.cs:272-431,502-533` — module scan order, Skip/LoadModules gates, `loaded module` signal, `current.conf` dump
- `Shared/Services/Module/ModuleInvoke.cs:55-127` — base+init merge order
- `Shared/Services/CSharpEval.cs:131-156` — manifest `tree` fallback (DatabaseEditor case)
- `Core/Core.csproj:67-85` (via grep) — `Modules/** → module/`, `TestModules/** → mods/`
- `Online/OnlineApi.cs:101-111` — `online.name` → `online.js` marker path
- `Core/Controllers/ApiController.cs:20-35` — `/version` endpoint + `listen.version` gate
- `Core/Middlewares/RequestInfo.cs:133-166` — `user_uid` derivation, accsdb-off fallback
- `Modules/Sync/{Sync/Storage/TimeCode}` controllers — sync API routes + method shapes
- `Modules/Proxy/{TmdbProxy,CubProxy,CorsMedia,ProxyLimiter}` manifests + routes + keyless defaults
- `config/example.init.conf`, `config/base.conf`, `docker-compose.yaml`, `docker-compose.dev.yaml`, `README.md` (Docker sections), `.gitignore:365`

### Secondary (MEDIUM confidence)
- `github.com/lampac-nextgen/lampac/releases` via web search — `1.48.1` newest observed, SemVer tagging; CI workflow `build.yml`/`reusable-docker-build.yml` — GHCR publish with SBOM/provenance

### Tertiary (LOW confidence)
- Compose override auto-merge semantics; Newtonsoft `PopulateObject` array-replace; macOS `curl` presence — all [ASSUMED], each with an in-plan tripwire (mount-proof probe, explicit full lists, first-curl failure)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — image, compose files, and mount paths all verified in-repo; only the exact newest tag is execution-time data.
- Architecture: HIGH — loading gates, merge order, and shadowing verified line-level; two well-known-library behaviors honestly marked [ASSUMED].
- Pitfalls: HIGH — six of seven grounded in read code; Docker-CLI absence verified by direct probe.

**Research date:** 2026-09-18
**Valid until:** ~30 days (stable domain; re-resolve image tag at execution regardless)

**Seam note:** `gsd_run query classify-confidence` was consulted; it returns LOW/MEDIUM for generic provider ids without repo context. Provenance tags above follow the role prompt's stricter rule instead: [VERIFIED] = read in-session at the cited path+lines with values quoted verbatim; [CITED] = official upstream source; [ASSUMED] = everything else, all logged in the Assumptions table.
