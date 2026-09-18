---
phase: 01-mount-module-enablement
reviewed: 2026-09-18T12:00:00Z
depth: standard
files_reviewed: 5
files_reviewed_list:
  - config/phase1.init.conf
  - docker-compose.override.yaml
  - mods/Music/manifest.json
  - mods/AdminPanel/manifest.json
  - mods/DatabaseEditor/manifest.json
findings:
  critical: 0
  warning: 2
  info: 1
  total: 3
status: issues
---

# Phase 1: Code Review Report

**Reviewed:** 2026-09-18T12:00:00Z
**Depth:** standard
**Files Reviewed:** 5
**Status:** issues

## Summary

Reviewed the 5 authored files against CONTEXT decisions D-01..D-18, PROJECT.md constraints, and upstream baselines (`config/example.init.conf`, `config/base.conf`, `docker-compose.yaml`, `Modules/*/manifest.json`). Ground truth was verified mechanically, not assumed: all 4 JSON files parse; the override YAML parses (via Ruby, no Python YAML/docker daemon available); `mods/` copies are byte-identical to in-image trees except the `enable` flip; `SkipModules` is the correct union (all 10 `base.conf` skips retained, Sync/TimeCode/Storage/SyncEvents absent so they load); side sections (`listen`, `chromium`, `openstat`, `sisi`) are byte-identical to the example; the `online.name` marker (`Lampac NextGen PH1`) is the D-14 mount-proof; runtime `lampac-docker/config/init.conf` is currently byte-identical to the versioned source; no secrets/tokens in any tracked file and `lampac-docker/` is gitignored (`.gitignore:365`).

No correctness or security blockers. Two warnings (both are missing-guards around documented-but-unenforced operator steps) and one info item. The admin-without-auth exposure is a known Phase 1 deferral (auth/hardening are Phases 2-4, verification is local-first) — recorded as a warning so the VPS gate cannot be forgotten, not as a blocker against local verification.

## Warnings

### WR-01: Override mounts have unenforced host preconditions (missing passwd dir-creation footgun + stale init.conf drift)

**File:** `docker-compose.override.yaml:9-10`
**Issue:** Two failure modes are documented only in planning docs, not at the point of use. (a) On a fresh clone `lampac-docker/config/passwd` does not exist; Compose then creates a *directory* at that host path and the container receives a directory at `/lampac/passwd`, breaking password auth with confusing errors. (b) The container mounts `lampac-docker/config/init.conf` (gitignored runtime copy), not the reviewed `config/phase1.init.conf`; an editor who changes the tracked source without re-running the copy step silently runs stale config. The override header comments describe the mounts (D-10/D-13) but state neither precondition.
**Fix:** Add the preconditions to the override header so the file is self-describing, e.g.:
```yaml
# Preconditions before `docker compose up -d`:
#   mkdir -p lampac-docker/config && cp config/phase1.init.conf lampac-docker/config/init.conf
#   printf '%s' 'your_strong_password' > lampac-docker/config/passwd   # never commit; /lampac-docker is gitignored
# Re-run the cp after EVERY edit of config/phase1.init.conf (container mounts the copy, not the source).
```

### WR-02: AdminPanel + DatabaseEditor enabled with no auth, port published by base file

**File:** `config/phase1.init.conf` (no `accsdb`/`WAF` sections; defaults from `base.conf` are `enable: false`) + `docker-compose.override.yaml` (does not restrict `ports`)
**Issue:** Phase 1 enables two admin UIs while `accsdb.enable` is false and WAF is off, with `listen` on `0.0.0.0:9118` and the base file publishing `9118:9118`. The override comment says "Local-first verification only — do NOT publish port 9118 (T-1-01)", but nothing enforces it: a plain `docker compose up` on a VPS-shaped host exposes unauthenticated admin panels, violating the PROJECT.md constraint ("AdminPanel/DatabaseEditor не публиковать без auth"). Accepted for local verification per CONTEXT (auth/hardening are Phases 2-4), but the gate must be explicit before any VPS exposure.
**Fix:** Until Phase 4 hardening lands, bind locally in the override (merge replaces the ports list):
```yaml
services:
  lampac:
    ports:
      - "127.0.0.1:9118:9118"
```
and/or record an explicit Phase 4 entry criterion: admin modules must be behind accsdb + WAF before the port is bound publicly.

## Info

### IN-01: Whole-dir `./mods:/lampac/mods` mount shadows image content and can drift on image bumps

**File:** `docker-compose.override.yaml:11`, `mods/*/manifest.json`
**Issue:** Mounting the whole host `./mods` (3 modules) over `/lampac/mods` hides anything else the image ships under that path, and the copies go stale when the pinned image is bumped — the exact drift the CONTEXT "agent's Discretion" item leaves open (recommended default: re-copy and diff on every image bump). Verified clean today: all three copies are byte-identical to `Modules/*` except the `enable: false`→`true` flip (including DatabaseEditor's treeless shape, which matches upstream), and `mods/*/bin|obj` on disk are covered by `.gitignore` `[Bb]in/[Oo]bj` patterns.
**Fix:** On every image-tag bump, re-copy the three trees from the new image's `Modules/*`, re-apply only the `enable` flip, and `diff -r` (excluding `bin/obj`) to confirm nothing else changed; consider noting this rule in the override header next to WR-01's fix.

---

_Verified clean (no findings, spot-checked mechanically): JSON validity of all 4 JSON files; YAML validity and merge shape of the override (image pinned `1.55.5`, volumes added, `container_name`/bridge `10.10.10.10`/`ports`/`restart`/`shm_size` correctly inherited from base per D-15, `docker-compose.yaml` unedited per D-12); `LoadModules [".*"]` present (Pitfall 3); `SkipModules` ⊇ all 10 `base.conf` entries + DLNA/JacRed/TorrServer with Sync/TimeCode/Storage/SyncEvents enabled; secret hygiene (no tokens in tracked files, runtime `passwd` gitignored, contents never read). `docker compose config` could not be run (no Docker daemon in this environment) — full merge + boot proof remains with the phase's live verification._
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
