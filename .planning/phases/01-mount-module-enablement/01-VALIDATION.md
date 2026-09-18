---
phase: "1"
slug: "mount-module-enablement"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-09-18"
---

# Phase 1 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> No test runner exists in this repo and Phase 1 adds no code — validation is **live-container probing**, encoded as per-task verify steps.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Live HTTP + log probes (no unit framework in repo) |
| **Config file** | none — see Wave 0 |
| **Quick run command** | `docker logs lampac 2>&1 \| grep -c "loaded module"` + `curl -fsS http://localhost:9118/version?type=hash` |
| **Full suite command** | Probe sequence: 14-module grep + marker (`online.name` → `/online.js`) + `/tmdb/*` + `/cub/*` + `/media` + sync round-trip |
| **Estimated runtime** | ~60 seconds |

---

## Sampling Rate

- **After every task commit:** Run quick run command
- **After every plan wave:** Run full suite command
- **Before `/gsd-verify-work`:** Full suite must be green (all 14 names + marker round-trip + sync round-trip)
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 1-01-01 | 01 | 0 | MOD-05 | — | N/A (local only) | env gate | `docker info` | ✅ | ⬜ pending |
| 1-01-02 | 01 | 1 | MOD-05 | — | N/A | API probe | change `online.name` → `curl .../online.js` shows new name | ❌ W0 | ⬜ pending |
| 1-02-01 | 02 | 1 | MOD-01 | — | N/A | log probe | `docker logs lampac \| grep "loaded module: Online/LampaWeb/LampacApk"` | ❌ W0 | ⬜ pending |
| 1-02-02 | 02 | 1 | MOD-02 | — | N/A | log + API probe | bookmark write/read-back across two identities; `/storage/set`, `/timecode/all` | ❌ W0 | ⬜ pending |
| 1-02-03 | 02 | 1 | MOD-03 | — | N/A | HTTP probe | `curl -fsS .../tmdb/api/...`, `/cub/...`, `/media` → HTTP 200 | ❌ W0 | ⬜ pending |
| 1-02-04 | 02 | 1 | MOD-04 | T-1-02 | Built-ins untouched | log + fs probe | `grep "loaded module: Music/AdminPanel/DatabaseEditor"`; `git status` shows no `Modules/` edits | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `scripts/phase1-probes.sh` (or inline commands in PLAN.md) — covers MOD-01…MOD-05 probes above
- [ ] Docker runtime gate (`docker info` green) — blocks all container tasks
- [ ] Pinned tag resolution (`:1.48.1` or newer) — recorded in override file

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| None — all Phase 1 behaviors have automated verification. | | | |

*If none: "All phase behaviors have automated verification."*

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
