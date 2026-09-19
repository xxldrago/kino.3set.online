---
phase: "2"
slug: "dual-auth-accsdb-telegram"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
created: "2026-09-19"
---

# Phase 2 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Short-circuit applied: threats_open 0 + register authored at plan time + ASVS L1 (L1 grep-depth sufficient, no auditor spawned).

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Anonymous internet → accsdb middleware | Unauthenticated callers hit accsdb short-circuit first | uid/token (low — placeholder identities) |
| Telegram → AuthBot long-poll | Placeholder token 401s on GetMe; no updates flow | bot token placeholder (non-secret) |
| Operator → /tg/auth/admin/* | Secret-header gate (cookie-or-timing-safe-header) | mutations_api_secret placeholder (rotates Phase 4) |
| Lampa client → gate overlay | Anonymous lampainit.js embeds public bot username only | botUsername kino3set_bot (public) |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-2-01 | Spoofing | accsdb uid lookup (?uid=/?token=) | high | mitigate | Placeholder uids + per-user expiry; allow/expired/unknown matrix green live | closed |
| T-2-02 | Elevation | shared_passwd self-registration via /testaccsdb | high | mitigate | Field omitted; grep gate count 0 | closed |
| T-2-03 | Information disclosure | Placeholder bot_token committed | medium | mitigate | Placeholder-only + secret-scan gate green; real token via Phase 4 guide | closed |
| T-2-04 | Tampering | SkipModules partial list re-enabling skipped modules | medium | mitigate | Full 11-name list (REPLACE semantics); module log check green | closed |
| T-2-05 | Information disclosure | Gate JS substitution (botUsername/serviceName) | low | accept | Only public bot username substituted — no secret material in gate path | closed |
| T-2-06 | Elevation | bind/complete without valid secret | high | mitigate | 401-on-mismatch asserted live; BLOCK on bypass | closed |
| T-2-07 | Spoofing | Closed-admission bypass via unknown telegramId | medium | mitigate | auto_provision_users:false; 404 asserted as designed | closed |
| T-2-08 | Information disclosure | Token-in-URL leakage via logs/proxy | medium | accept | Phase 4 hardening scope — noted boundary, not redesigned | closed |
| T-2-09 | Elevation | /tg/auth/admin/users without secret | high | mitigate | Wrong-secret-must-401 green live | closed |
| T-2-10 | Tampering | mutations_api_secret mismatch or empty | high | mitigate | Byte-identical non-empty extraction (count==2) + admin round-trip green | closed |
| T-2-11 | Information disclosure | Admin user list exposed publicly | medium | accept | Localhost-verified only; public lockdown is Phase 4 WAF scope | closed |
| T-2-12 | Denial of service | Unthrottled /tg/auth hammering | low | accept | limit_map ^/tg/auth 25/1s ships in config; full WAF posture Phase 4 | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above workflow.security_block_on count toward threats_open*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| R-2-01 | T-2-05 | Gate embeds only public bot username — no secret material | orchestrator (short-circuit, verified live bytes) | 2026-09-19 |
| R-2-02 | T-2-08 | Token-in-URL hardening deferred to Phase 4 by roadmap boundary | orchestrator (roadmap Phase 4 SEC-01) | 2026-09-19 |
| R-2-03 | T-2-11 | Admin lockdown deferred to Phase 4 by roadmap boundary | orchestrator (roadmap Phase 4 SEC-02) | 2026-09-19 |
| R-2-04 | T-2-12 | Full WAF posture deferred to Phase 4; per-route limit_map ships now | orchestrator (roadmap Phase 4 SEC-01) | 2026-09-19 |

*Accepted risks do not resurface in future audit runs.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-09-19 | 12 | 12 | 0 | orchestrator (short-circuit: L1 + plan-time register) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-09-19
