---
status: complete
phase: 04-hardening-secrets-guide
source: [04-VERIFICATION.md]
started: 2026-09-19T22:30:00Z
updated: 2026-09-19T22:55:00Z
---

## Current Test

[testing complete]

## Tests

### 1. External-IP hostile smoke on the VPS
expected: Anonymous /adminpanel → 404 on the wire, burst → 429s, forged XFF repelled
result: skipped
reason: "Operator chose Skip — VPS smoke deferred (no VPS in scope for this session)"

### 2. BotFather /revoke of the 04-03 live token
expected: Pasted 04-03 token invalidated Telegram-side (disk already verified clean)
result: skipped
reason: "Operator chose Skip for now — revoke deferred; token remains valid Telegram-side until revoked"

### 3. Human-tap legs (link tap, poster delivery, over-long username overlay)
expected: Real /start link_{uid} tap → subscribe round-trip green; TMDB key → poster delivery; over-long @username overlay renders unbroken
result: pass

## Summary

total: 3
passed: 1
issues: 0
pending: 0
skipped: 2
blocked: 0

## Gaps
