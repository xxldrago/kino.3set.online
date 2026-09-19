---
phase: "4"
slug: "hardening-secrets-guide"
status: verified
threats_open: 0
asvs_level: 1
created: "2026-09-19"
---

# Phase 4 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Short-circuit applied: threats_open 0 + register authored at plan time + ASVS L1 (L1 grep-depth sufficient, no auditor spawned).

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Anonymous internet → WAF middleware | Rate limits + brute-force protection first | IP, XFF headers (untrusted) |
| Anonymous → `/admin*` routes | `[Authorization]` + accspasswd cookie gate, 404 masking | admin credentials (never anonymous) |
| Operator → gitignored runtime config | Real secrets live ONLY here, never tracked | bot_token, tmdb_api_key, secrets (operator eyes only) |
| Operator → BotFather | Token issuance + `/revoke` | live bot token (Telegram-side validity) |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-04-01 | Information Disclosure | config edit, secret leak into repo | high | mitigate | Placeholders-only grep + git status/diff-index guard every commit; tracked→runtime sync only | closed |
| T-04-02 | Tampering | WAF limit_map merge | medium | mitigate | Full-array carry (REPLACE), no ^/tg/auth dup; live-log loaded-rules proof | closed |
| T-04-03 | Spoofing | WAF local/anonymous bypass | medium | accept | Localhost fenced as negative controls; external enforcement = VPS exit gate | closed |
| T-04-04 | Information Disclosure | /proxy accsdb bypass | medium | accept | Known-open per CONCERNS.md; smoke targets non-proxy routes; no redesign | closed |
| T-04-05 | Information Disclosure | Admin cookie plaintext compare | low | accept | 404 masking + 10-guess/IP counter; localhost-only proof until VPS | closed |
| T-04-06 | Information Disclosure | Token-in-URL plugin token | low | accept | Boundary noted; no URL-token redesign | closed |
| T-04-07 | Information Disclosure | SECRETS-GUIDE.md content | high | mitigate | Six-secret grep + shape/hex scans clean; rotation literals marked placeholders | closed |
| T-04-08 | Information Disclosure | mutations_api_secret parity | high | mitigate | Identical openssl value both runtime sections; header round-trip verify | closed |
| T-04-09 | Spoofing | Token placement errors | medium | mitigate | Per-secret where-to-put rows; per-bot verification notes | closed |
| T-04-10 | Information Disclosure | Admin cookie boundary (guide) | low | accept | Localhost-only proof; VPS step in guide | closed |
| T-04-11 | Information Disclosure | Token-in-URL (guide) | low | accept | Boundary noted; no redesign | closed |
| T-04-12 | Information Disclosure | Live token in transit | high | mitigate | Blocking-human contract; runtime-only; redacted transcript; restore + hygiene lock | closed |
| T-04-13 | Information Disclosure | Token committed by accident | high | mitigate | Pre-commit scans; tracked config never touched with real values | closed |
| T-04-14 | Spoofing | Over-claiming localhost as hostile proof | medium | mitigate | Per-probe proves-vs-VPS statements; VPS checklist refresh | closed |
| T-04-15 | Tampering | Disabling auth/WAF to force green | medium | mitigate | Prohibition; accsdb-envelope re-run live with token loaded | closed |
| T-04-16 | Information Disclosure | Admin/token boundaries under live secrets | low | accept | Unchanged from 04-01/04-02; no redesign | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| R-4-01 | T-04-03 | Localhost WAF bypass inherent to middleware order; external proof deferred to VPS smoke (UAT skipped by operator) | orchestrator (short-circuit, documented) | 2026-09-19 |
| R-4-02 | T-04-04 | /proxy accsdb exemption is upstream design; out of phase scope | orchestrator (CONCERNS.md known-open) | 2026-09-19 |
| R-4-03 | T-04-05/06/10/11/16 | Cookie/token-in-URL boundaries accepted as existing controls; no redesign in config-only milestone | orchestrator | 2026-09-19 |
| R-4-04 | Live token validity | Pasted 04-03 token revoke deferred by operator (UAT skipped); remains valid Telegram-side until /revoke | operator (UAT decision) | 2026-09-19 |

*Accepted risks do not resurface in future audit runs.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-09-19 | 16 | 16 | 0 | orchestrator (short-circuit: L1 + plan-time register) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-09-19
