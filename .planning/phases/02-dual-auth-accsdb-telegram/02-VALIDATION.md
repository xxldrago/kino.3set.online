---
phase: "2"
slug: "dual-auth-accsdb-telegram"
# status lifecycle: draft (seeded by plan-phase) → validated (set by validate-phase §6)
# audit-milestone §5.5 distinguishes NOT-VALIDATED (draft) from PARTIAL (validated + nyquist_compliant: false) (#2117)
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-09-19"
---

# Phase 2 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> No unit runner in repo — validation is **live-probe** (curl over localhost:9118) plus manual-only bot leg.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Live-probe (curl over localhost:9118) |
| **Config file** | none — see Wave 0 (no new infra; probes are shell one-liners) |
| **Quick run command** | `curl -fsS http://localhost:9118/version?type=hash` |
| **Full suite command** | Probe set: liveness + gate (`lampainit.js` embeds kino3set_bot) + `/tg/auth/status` + admin secret round-trip + allow/block matrix |
| **Estimated runtime** | ~60 seconds |

---

## Sampling Rate

- **After every task commit:** Run quick liveness + affected probe only
- **After every plan wave:** Run full probe set
- **Before `/gsd-verify-work`:** Full set green + secret-grep clean (placeholder `bot_token`, `GENERATE_*` markers, no real secrets)
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 2-01-01 | 01 | 0 | MOD-05 (foundation) | — | N/A (local only) | env gate | `docker info` | ✅ | ⬜ pending |
| 2-01-02 | 01 | 1 | AUTH-01 | V2/V4 | Expired/unknown uid blocked with `accsdb:true` | live probe | `curl -fsS "/lite/events?uid=<valid>"` vs `?uid=<expired>` | ❌ W0 | ⬜ pending |
| 2-02-01 | 02 | 1 | AUTH-02 | V4/V5 | status round-trip; bind leg simulated | live probe + manual | `curl -fsS "/tg/auth/status?uid=<probe>"`; `POST /tg/auth/bind/complete` with secret | ❌ W0 | ⬜ pending |
| 2-02-02 | 02 | 1 | AUTH-03 | — | Anonymous `lampainit.js` embeds kino3set_bot (gate, not deny.js) | live probe | `curl -fsS /lampainit.js \| grep kino3set_bot` | ❌ W0 | ⬜ pending |
| 2-03-01 | 03 | 2 | AUTH-04 | V4/V6 | Shared secret header returns users; wrong secret 401 | live probe | `curl -H "X-TelegramAuth-Mutations-Secret: ..." /tg/auth/admin/users` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Manual-only (not automatable): live Telegram bot flow (`/start` with real token — placeholder token never starts polling by design; verify binding leg via simulated `bind/complete` + document real-token check for Phase 4 guide).

---

## Wave 0 Requirements

- [x] Existing infrastructure covers all phase requirements — running container 1.55.5 + curl; no test scaffolding to build.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Real bot `/start` link flow | AUTH-02 | Placeholder token never starts polling | After real token (Phase 4 guide): `/start link_{uid}` in kino3set_bot → `/tg/auth/status?uid=` success |
| Gate QR visual | AUTH-03 | Visual overlay | Open anonymous Lampa, confirm QR overlay (not deny.js), scan → bot opens |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
