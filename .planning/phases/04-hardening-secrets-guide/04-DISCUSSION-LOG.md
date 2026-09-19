# Phase 4: Hardening + Secrets Guide - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-09-19
**Phase:** 4-Hardening + Secrets Guide
**Areas discussed:** Secrets guide

---

## Secrets guide

| Option | Description | Selected |
|--------|-------------|----------|
| Repo root | Next to README, visible | ✓ |
| lampac-docker/ | Next to deploy files | |
| All six | BotFather, TMDB, Trakt, KP, openssl secret, accsdb logins | ✓ |
| Required only | bot_token, TMDB, secret | |
| Rotate all | Replace Phase 2–3 placeholders + no-leftovers check | ✓ |
| New only | New values only, rotate later | |
| Checklist | Per-secret get → put (gitignored runtime) → verify | ✓ |
| Get only | Retrieval instructions without verification | |

**User's choice:** Repo root; All six; Rotate all; Checklist
**Notes:** 4 questions, then Done. No free-text input. User selected only this area; WAF bug strategy, Admin lockdown, Token re-probe left to agent discretion per locked context.

---

## the agent's Discretion

- WAF `ipsAllow` bug: workaround vs code fix (constrained by smoke criteria + no test runner).
- Admin lockdown exact auth composition.
- Real-token handling (gitignored runtime only) and re-probe mechanics.
- Smoke environment (local-first preferred).
- Exact values, probe UIDs, WAF rules.

## Deferred Ideas

None — discussion stayed within phase scope.
