---
gsd_state_version: 1.0
current_phase: 4
current_phase_name: Hardening + Secrets Guide
status: verifying
stopped_at: "Migrated to 64.188.97.106: HTTPS live, smoke green, old server cleaned"
last_updated: "2026-09-21T02:07:36.788Z"
last_activity: 2026-09-20
last_activity_desc: Phase 4 execution started
state_head: b0e303a80a0d62d739149b64330de8b3c0703017
progress:
  total_phases: 4
  completed_phases: 2
  total_plans: 12
  completed_plans: 12
  percent: 50
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-09-18)

**Core value:** Сервер поднимается по `docker compose up` с нужными модулями, оба способа входа работают, подписки Tg-notify присылают уведомления — без ручной доводки конфига напильником.
**Current focus:** Phase 4 — Hardening + Secrets Guide

## Current Position

Phase: 4 (Hardening + Secrets Guide) — EXECUTING
Plan: 3 of 3
Status: Phase complete — ready for verification
Last activity: 2026-09-20 — Phase 4 execution started

Progress: [███░░░░░░░] 25%

## Performance Metrics

**Velocity:**

- Total plans completed: 3
- Average duration: -
- Total execution time: -

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 1 | 3 | - | - |

**Recent Trend:**

- Last 5 plans: -
- Trend: -

*Updated after each plan completion*
**Per-Plan Metrics:**

| Plan | Duration | Tasks | Files |
|------|----------|-------|-------|
| Phase 01-mount-module-enablement P01 | 35min | 3 tasks | 2 files |
| Phase 01-mount-module-enablement P02 | 20min | 3 tasks | 86 files |
| Phase 01-mount-module-enablement P03 | 25min | 3 tasks | 1 files |
| Phase 02-dual-auth-accsdb-telegram P01 | 150min | 3 tasks | 30 files |
| Phase 02-dual-auth-accsdb-telegram P02 | 25min | 2 tasks | 0 files |
| Phase 02-dual-auth-accsdb-telegram P03 | 12min | 2 tasks | 0 files |
| Phase 03-tg-notify-subscriptions P01 | 10min | 3 tasks | 11 files |
| Phase 03-tg-notify-subscriptions P02 | 17min | 2 tasks | 0 files |
| Phase 03-tg-notify-subscriptions P03 | 20min | 2 tasks | 0 files |
| Phase 04-hardening-secrets-guide P01 | 25min | 3 tasks | 1 files |
| Phase 04-hardening-secrets-guide P02 | 20min | 2 tasks | 1 files |
| Phase 04-hardening-secrets-guide P03 | 6min | 3 tasks | 2 files |

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- [Roadmap]: Dual-auth (accsdb + Telegram) доставляется атомарно в Phase 2 — TelegramAuth force-enables accsdb в коде
- [Roadmap]: v1 — один бот kino3set_bot на обе роли (Auth + notify); второй бот — v2 (OPS-03)
- [Roadmap]: Hardening последним (Phase 4) — нужен полный route map всех фаз
- [Phase 1]: Image tag pinned to 1.55.5 (re-resolved 2026-09-19; supersedes research 1.48.1)
- [Phase 1]: Container recreate (down/up) required after init.conf edits — restart serves stale /lampac/cache responses
- [Phase 1]: Docker on this machine: xbin on PATH + orbctl start; compose via standalone docker-compose binary (shim lacks compose plugin)
- [Phase 1]: [Phase 1-01-02]: mods/ bin/obj left in place (verbatim copy); gitignored and compile-excluded
- [Phase 1]: [Phase 1-01-02]: stale-copy default adopted — re-copy and diff mods/ on every image bump
- [Phase 1]: [Phase 1-01-03]: upstream-relayed 404 (/tmdb/api) and module-owned 400 (bare /media) count as SERVING under reachability contract
- [Phase 1]: [Phase 1-01-03]: sync stores key strictly per-uid (isolation by design); two-identity proof = persistence-per-identity + distinctness, not cross-uid reads
- [Phase 1]: [Phase 1-01-03]: /storage/set probes must send non-form content-type (octet-stream verified); form-urlencoded bodies arrive empty
- [Phase 2]: [Phase 2-01]: bot_token placeholder must be Telegram-shape-valid (digits:35-char) - colon-less marker crash-loops the container via TelegramBotClient ctor throw
- [Phase 2]: [Phase 2-02]: telegramId must be a JSON string on bind/complete (numeric fails IsNullOrWhiteSpace with 400) - caller-shape note for Phase 4 guide
- [Phase 2]: [Phase 2-02]: owner id 123456789 binds 200/role admin by design; closed-admission 404 must be tested with a truly-unknown telegramId
- [Phase 2]: [Phase 2-03]: Secret parity proven by extraction + behavior; six-probe exit gate green (PHASE-GATE-GREEN); Phase 2 ready for verify-work
- [Phase 2]: [Phase 2-03]: Shape-valid bot_token marker convention preserved; admin routes stay localhost-only until Phase 4 WAF
- [Phase 3]: [Phase 3-01]: voices probe must carry owner-placeholder uid under accsdb ON (Accsdb middleware gates non-AllowAnonymous routes)
- [Phase 3]: [Phase 3-01]: placeholder-token log signature (Telegram 401 + TMDB 401) is expected degraded-mode proof, not failure
- [Phase 3]: [Phase 3-02]: link 500 root-caused to GetMe 401 on placeholder token (Bot non-null, IsRunning false) — live link shape documented from code for Phase 4
- [Phase 3]: [Phase 3-02]: subscribe/unsubscribe gated on IsRunning (live Telegram handshake), not just chat binding — NOTF-02 needs real token; no fixture can bypass
- [Phase 3]: [Phase 3-02]: uid-less /api/tg/* rejected at Accsdb middleware (accsdb:true envelope); action-level no_uid unreachable with accsdb ON
- [Phase 3]: [Phase 3-02]: DefaultValueHandling.Ignore drops false bools — status/subscriptions omit linked/subscribed when false
- [Phase 3]: [Phase 3-03]: CheckAll timer arms only after live GetMe handshake — placeholder degraded proof is startup-attempt + 401-fail-closed, never a CheckAll cycle
- [Phase 3]: [Phase 3-03]: Bare-literal overlay hits are upstream docs + functional guard literals (verbatim-copy rule); live config clean, no fix-forward
- [Phase 3]: [Phase 3-03]: Exit gate closes on no-regression (5 green + link 500 red-as-documented, zero drift); NOTF-01/02/03 stay Pending for Phase 4 real token
- [Phase 4]: [Phase 4-01]: whiteIps workaround with ZERO Core/ code change (Core/ untracked, no test runner, no CIDR requirement)
- [Phase 4]: [Phase 4-01]: localhost admin probes 302-to-login-gate recorded as honest negative control; API sub-route 404 masking confirmed; external-IP proof deferred to 04-03
- [Phase 4]: [Phase 4-02]: passwd step quoted verbatim from docker-compose.yaml header with phase1.init.conf adaptation note (example.init.conf is upstream default without our modules)
- [Phase 4]: [Phase 4-02]: v1 single-bot kino3set_bot on both bot_token fields with per-bot verification; mutations parity behavioral via round-trip + PARITY_OK, never pasted as real value
- [Phase 4]: [Phase 4-02]: D-03 rotation maps all six Phase 2-3 literals; strict tracked-tree scans clean (Telegram-shape-without-PASTE_YOUR = 0, 32-hex = 0, no Cyrillic in config, lampac-docker untracked)
- [Phase 4]: [Phase 4-03]: NOTF-01/02/03 stay Pending - link passed live but binding needs human tap; no checkbox flips on partial evidence
- [Phase 4]: [Phase 4-03]: operator must /revoke pasted kino3set_bot token - disk clean (tracked, untracked, runtime prefix-absence green)

### Pending Todos

None yet.

### Blockers/Concerns

- Phase 3: NOTF-01/02/03 deferred to Phase 4 real-token re-probe (operator decision 2026-09-19; link 500 + bot_not_running + unarmed timer all root-caused to placeholder GetMe 401; no code fix possible in Phase 3)
- Токены обоих ботов — плейсхолдеры с shared username kino3set_bot; per-bot verification при заполнении реальными значениями
- Phase 2 research flags: admission-policy (`auto_provision_*`, `owner_telegram_ids`) и точная схема `users.json` плейсхолдеров
- Phase 3 research flag: точная схема секции `TelegramBot` (Trakt/KP sub-keys) — сверить с docs.lampac.dev/modules/tg-notify перед планом
- Phase 4 research flag: семантика `whiteIps` vs `ipsAllow` (известный баг) — подтвердить по коду при планировании

## Deferred Items

Items acknowledged and deferred at milestone close, most recent first:

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| *(none)* | | | | |

## Session Continuity

Last session: 2026-09-21T02:07:36.668Z
Stopped at: Migrated to 64.188.97.106: HTTPS live, smoke green, old server cleaned
Resume file: SECRETS-GUIDE.md

## Quick Tasks Completed

| Quick ID | Description | Date | Status |
|----------|-------------|------|--------|
| 261029-gtx | Upgrade kino.3set.online to Lampac 1.87.2 (preserve init.conf/mods/APIs) | 2026-10-29 | complete ✓ |
| 261110-gdr | Upgrade kino.3set.online to Lampac 1.87.10 and deploy to server | 2026-11-10 | complete ✓ |
| 261119-gnc | Fix Gencit NRE (500 on imdb_id-only), sync plugin.js/OnlineApi.cs to 1.90.1, restore APK | 2026-11-19 | complete ✓ |
| 261119-cln | Remove dead Staticache routes, dedupe users.json, APK fallback + settings button | 2026-11-19 | complete ✓ |
