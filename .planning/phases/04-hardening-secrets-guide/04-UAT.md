---
status: testing
phase: 04-hardening-secrets-guide
source: [04-VERIFICATION.md]
started: 2026-09-19T22:30:00Z
updated: 2026-09-19T22:30:00Z
---

## Current Test

number: 1
name: External-IP hostile smoke on the VPS
expected: |
  Anonymous /adminpanel → 404 on the wire, burst → 429s, forged XFF repelled (per SECRETS-GUIDE.md VPS steps 1–5; localhost cannot prove this due to WAF/Accsdb local bypass).
awaiting: user response

## Tests

### 1. External-IP hostile smoke on the VPS
expected: Anonymous /adminpanel → 404 on the wire, burst → 429s, forged XFF repelled
result: [pending]

### 2. BotFather /revoke of the 04-03 live token
expected: Pasted 04-03 token invalidated Telegram-side (disk already verified clean)
result: [pending]

### 3. Human-tap legs (link tap, poster delivery, over-long username overlay)
expected: Real /start link_{uid} tap → subscribe round-trip green; TMDB key → poster delivery; over-long @username overlay renders unbroken
result: [pending]

## Summary

total: 3
passed: 0
issues: 0
pending: 3
skipped: 0
blocked: 0

## Gaps
