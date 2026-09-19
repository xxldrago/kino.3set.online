# Phase 4: Hardening + Secrets Guide - Context

**Gathered:** 2026-09-19
**Status:** Ready for planning

## Phase Boundary

Phase 4 closes the milestone on the Phase 1–3 foundation (running 1.55.5 container, 14 modules, dual auth on placeholders, Tg-notify scaffold): WAF enabled and proven by hostile-request smoke, AdminPanel/DatabaseEditor behind authentication, SECRETS-GUIDE.md in repo root covering all six secrets with rotation + checklist, repo-wide grep proves placeholders-only, and the deferred Phase 2 overlay check + Phase 3 NOTF-01–03 re-probes run as the exit gate with the real token (applied to gitignored runtime only, never committed).

## Implementation Decisions

### Secrets guide
- **D-01:** SECRETS-GUIDE.md lives in repo root (visible next to README)
- **D-02:** Guide covers all six secrets: `bot_token` (BotFather), `tmdb_api_key`, `trakt_client_id`, `kp_api_key`, `mutations_api_secret` (openssl), accsdb logins
- **D-03:** Guide includes rotation of Phase 2–3 placeholders (owner-placeholder, bot markers, GENERATE_* secret) with a no-placeholders-left check
- **D-04:** Guide ends with a verifiable checklist per secret (where to get, where to put — gitignored runtime only, how to verify each value)

### the agent's Discretion
- WAF bug strategy (`ipsAllow` no-op at `Core/Middlewares/WAF.cs:108`): planner/researcher decides workaround (`whiteIps` per CONCERNS.md) vs one-line code fix — constrained by hostile-smoke success criteria and no-test-runner reality. User did not select this area; default to the least-invasive option that makes the smoke pass honestly.
- Admin lockdown mechanics: exact auth composition (passwd + accsdb + WAF layering) per locked constraints; document as known-open anything Phase 4 cannot close.
- Real-token handling: token enters ONLY via gitignored runtime config for the exit-gate re-probe; planner must guarantee no real secret lands in a tracked file or commit.
- VPS-vs-local smoke environment: hostile smoke runs wherever an "outside IP" perspective is achievable; local-first preferred, VPS steps documented if needed.
- Exact placeholder values, probe UIDs, WAF rule values — planner picks consistent with Phases 1–3 conventions.

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### WAF + auth enforcement (read before writing rules)
- `Core/Middlewares/WAF.cs` — WAF loader + enforcement; line 108 `ipsAllow→ipsDeny` misassignment (no-op bug); line 152 `whiteIps` exact-match workaround; lines 148–156 local/anonymous bypass
- `Core/Middlewares/Accsdb.cs` — accsdb gate; lines 60–78 root-passwd cookie check; lines 101–105 local + `/proxy` bypass; lines 304–320 log accumulator
- `config/base.conf` — WAF + accsdb defaults merged under `init.conf`

### Secrets surface (what the guide must cover)
- `Modules/Community/TelegramAuth/init.merge.example.json` — `mutations_api_secret`, owner/provision fields
- `Modules/Community/TelegramAuthBot/init.merge.example.json` — `bot_token` field
- `Modules/Tg-notify.bot/init.merge.example.json` — `bot_token`, `tmdb_api_key`, `trakt_client_id`, `kp_api_key`, `lampac_token` fields
- `docker-compose.yaml` — header comments: `passwd` creation step (guide source of truth)

### Deferred verification (exit-gate re-probe targets)
- `.planning/phases/02-dual-auth-accsdb-telegram/02-UAT.md` — blocked overlay check (over-long @username, needs real token + manual bind)
- `.planning/phases/03-tg-notify-subscriptions/03-VERIFICATION.md` — Acknowledged Gaps: link/subscribe/check re-probe contract with real token

### Prior phases (do not re-derive)
- `.planning/phases/01-mount-module-enablement/01-CONTEXT.md` — D-01…D-18 (config shape, mods/ pattern, override mounts, down+up rule, local-first verify)
- `.planning/phases/02-dual-auth-accsdb-telegram/02-CONTEXT.md` — D-01…D-07 (users[], closed admission, shared secret, flag-only gate kino3set_bot)
- `.planning/phases/03-tg-notify-subscriptions/03-CONTEXT.md` — D-01…D-08 (interval 60, TMDB-only, 3 balancers, episode-first, no KP)

### Project context
- `.planning/PROJECT.md` — locked scope, constraints (no secrets committed, gate triple-condition, secret equality)
- `.planning/REQUIREMENTS.md` — SEC-01, SEC-02, OPS-01, OPS-02 with acceptance checks
- `.planning/codebase/CONCERNS.md` — Security Considerations (TLS, open-proxy surface, plaintext cookie, ReDoS) + WAF workarounds; scope discipline required (phase fixes only what success criteria demand)

## Existing Code Insights

### Reusable Assets
- Phase 1 `config/phase1.init.conf` + sync step — Phase 4 APPENDS the WAF section to the SAME file (array-REPLACE awareness for `limit_map` if present)
- Phase 1 `docker-compose.override.yaml` — mounts already cover init.conf; no new volumes expected
- `docker-compose.yaml` header — passwd creation steps to quote verbatim in the guide

### Established Patterns
- Probe-first verification with `<automated>` + `<fails_when>` (Phases 1–3 VALIDATION pattern)
- Shape-valid secret markers; placeholders-only repo scans
- `mods/`-first shadowing; full-explicit SkipModules lists

### Integration Points
- WAF middleware order in `Core/Startup.cs` — rule evaluation point for smoke probes
- `/admin*` routes (AdminPanel, DatabaseEditor) — anonymous-request probe targets
- `/api/tg/*` + gate overlay — real-token re-probe targets (exit gate)

## Specific Ideas

Guide filename `SECRETS-GUIDE.md` (roadmap contract), repo root. Six secrets enumerated in D-02.

## Deferred Ideas

None — discussion stayed within phase scope.

---

*Phase: 4-Hardening + Secrets Guide*
*Context gathered: 2026-09-19*
