---
status: partial
phase: 02-dual-auth-accsdb-telegram
source: [02-VERIFICATION.md]
started: 2026-09-19T08:30:00Z
updated: 2026-09-19T08:45:00Z
---

## Current Test

[testing complete — 1 blocked, see Tests]

## Tests

### 1. Over-long @username success overlay layout
expected: Escaped over-long @username renders without breaking the dialog layout
result: blocked
blocked_by: third-party
reason: "Requires a real Telegram bot token (placeholder 401s on GetMe, bind leg unreachable) + manual bind with an over-long @username. No real token until Phase 4 secrets guide. User chose to continue."

## Summary

total: 1
passed: 0
issues: 0
pending: 0
skipped: 0
blocked: 1

## Gaps

## Deferred Follow-Ups
- test: 1
  idea: "Over-long @username overlay check moves to Phase 4 real-token verification (needs BotFather token + manual bind); resolves this blocked item then."
  deferred_at: 2026-09-19
