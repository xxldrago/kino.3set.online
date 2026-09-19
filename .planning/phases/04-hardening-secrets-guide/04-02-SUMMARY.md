---
phase: 04-hardening-secrets-guide
plan: 02
subsystem: docs
tags: [secrets-guide, placeholders-only, rotation, hygiene-gate, accsdb, telegram]
requires:
  - phase: 04-hardening-secrets-guide
    provides: WAF-enabled tracked config + localhost negative controls (04-01)
provides:
  - Tracked SECRETS-GUIDE.md at repo root (Russian, six secrets + rotation + VPS section, placeholders only)
  - Placeholders-only proof on the tracked tree (strict token/hex grep clean, index guard clean)
affects: [04-03-exit-gate, vps-deploy]
tech-stack:
  added: []
  patterns: [operator-guide-russian, get-put-verify-rows, literal-rotation-map, placeholders-only-gate]
key-files:
  created: [SECRETS-GUIDE.md]
  modified: []
key-decisions:
  - "Passwd step quoted verbatim from docker-compose.yaml header with phase1.init.conf adaptation note (example.init.conf is upstream default without our modules)"
  - "v1 single-bot convention (kino3set_bot on both TelegramAuthBot.bot_token and TelegramBot.bot_token) with per-bot verification, never assume-one-means-both"
  - "D-03 rotation maps all six Phase 2-3 literals including expired-placeholder row and lampac_token owner-placeholder reuse; example-file Cyrillic markers documented as reference-only"
actuals:
  tokens: 7300
  tasks: 2
  commits: 2
duration: 20min
completed: 2026-09-19
status: complete
---

# Phase 4 Plan 02: Secrets Guide Summary

**Tracked Russian SECRETS-GUIDE.md covers all six secrets with get/put/verify rows, verbatim passwd step, D-03 rotation of every Phase 2-3 placeholder literal, and VPS external-validation section — repo-wide strict scans prove placeholders-only, zero real secrets**

## Performance

- **Duration:** 20 min
- **Started:** 2026-09-19T22:00:00Z
- **Completed:** 2026-09-19T22:20:00Z
- **Tasks:** 2
- **Files modified:** 1 (created)

## Accomplishments

- Created tracked `SECRETS-GUIDE.md` at repo root in Russian following the Tg-notify.bot README section order (purpose → numbered setup with dead-without-secret warning → config JSON + mandatory-marked field table → troubleshooting symptom table)
- Covered all six D-02 secrets with concrete sources: `bot_token` from BotFather `/newbot` (one bot `kino3set_bot` on both roles in v1), `tmdb_api_key` as TMDB v3 key, `trakt_client_id` from Trakt API apps (may stay empty), `kp_api_key` from kinopoiskapiunofficial.tech (may stay empty per Phase 3 no-KP decision, field added manually to runtime copy), `mutations_api_secret` via `openssl rand -hex 32` pasted identically into both sections, accsdb logins as `users[]` id/expires rows
- Every secret ends with a D-04 checklist row (where to get → where to put in gitignored `lampac-docker/config/init.conf` + `passwd` ONLY → how to verify), plus a final consolidated checklist table
- Quoted the passwd creation step verbatim from the `docker-compose.yaml` header (lines 4-7) with the phase1.init.conf adaptation note (example.init.conf is the upstream default; the versioned project config is the correct copy source)
- Appended the D-03 rotation section mapping every Phase 2-3 placeholder literal verbatim (`owner-placeholder`, `expired-placeholder`, `123456:PASTE_YOUR_TELEGRAM_BOT_TOKEN_12345`, `123456:PASTE_YOUR_TGNOTIFY_BOT_TOKEN_12345`, `PASTE_YOUR_TMDB_API_KEY`, `GENERATE_A_LONG_RANDOM_SECRET` ×2, plus `lampac_token` `owner-placeholder` reuse) with the no-placeholders-left check command
- Included the VPS external-validation section (outside-IP perspective with KnownProxies awareness; localhost smoke cannot prove hostile enforcement) and the visible research-skipped caveat (no RESEARCH.md/VALIDATION.md by operator choice, compensated by live grep gates)
- Proved placeholders-only: no-placeholders-left grep hits only documented config rows + the rotation section's own mentions; zero Cyrillic literals in `config/phase1.init.conf`; `git grep` Telegram-shape-without-`PASTE_YOUR_` = 0; 32-hex = 0; `git ls-files lampac-docker/` = 0; staged diff clean

## Task Commits

1. **Task 1: Write SECRETS-GUIDE.md covering all six secrets per D-01/D-02/D-04** - `38b8ab1` (feat)
2. **Task 2: Rotation section per D-03 + repo-wide hygiene proof** - `80c9476` (feat)

**Plan metadata:** final docs commit covers this SUMMARY + STATE.md + ROADMAP.md (see Task Commits note above)

## Files Created/Modified

- `SECRETS-GUIDE.md` - NEW at repo root (396 lines): six-secret guide + rotation + VPS + troubleshooting + checklists, placeholders only
- `.planning/phases/04-hardening-secrets-guide/04-02-SUMMARY.md` - this file

## Decisions Made

- **Passwd verbatim + adaptation note:** quoted the compose header word-for-word (plan must-have truth), then noted the project copy source is `config/phase1.init.conf` rather than `config/example.init.conf` — without the note the operator would deploy the upstream default missing all 14 modules and both auth systems
- **Single-bot v1 with per-bot verification (threat T-04-09):** both `bot_token` fields take the same `kino3set_bot` value, but the guide mandates separate auth-side (`@… — Telegram API OK` + mutations round-trip) and notify-side (`/api/tg/link` deep-link) checks — never infer both from one
- **Mutations parity is behavioral (threat T-04-08):** guide mandates identical `openssl rand -hex 32` output in both sections and verifies via `X-TelegramAuth-Mutations-Secret` round-trip + `PARITY_OK` comparison that never prints the value
- **Example-file Cyrillic markers are reference-only:** `ВАШ_ТОКЕН_ОТ_BOTFATHER` / `ВАШ_КЛЮЧ_TMDB` from `init.merge.example.json` files are documented in the rotation note but never used in tracked config (zero Cyrillic literals in `config/phase1.init.conf` proven); shape-valid `PASTE_YOUR_` markers stay per the Phase 2 crash-loop decision

## Deviations from Plan

None - plan executed exactly as written.

## Threat Flags

None — no new network endpoints, auth paths, file-access patterns, or schema changes. The guide itself is the T-04-07 mitigation surface (six-secret coverage grep green, strict repo-wide scans clean, rotation literals clearly marked as placeholders); T-04-08 mitigated via parity procedure; T-04-09 via per-secret where-to-put rows and per-bot checks; T-04-10/T-04-11 accept-and-document (localhost-only admin proof, no URL-token redesign).

## Known Stubs

None — no TODOs, empty values, or unwired sources introduced. The placeholder literals in the guide and config are the intentional Phase 2-3 shape-valid markers, each mapped to its real-value replacement in the rotation table.

## User Setup Required

None - no external service configuration required. Operator-side secret filling (BotFather, TMDB, openssl) is the guide's subject, executed by the human on the VPS at deploy time, never in this repo.

## Next Phase Readiness

- Ready for 04-03 (exit gate): guide's VPS section defines the external-IP procedure; rotation table gives the exact runtime substitutions for the real-token re-probe (applied to gitignored runtime only, never committed)
- Watch item: `kp_api_key` field is absent from tracked `config/phase1.init.conf` by Phase 3 design — the guide tells the operator to add it manually to the runtime copy; 04-03 must not "fix" the tracked file by adding an empty key unless the phase decides so

---
*Phase: 04-hardening-secrets-guide*
*Completed: 2026-09-19*

## Self-Check: PASSED

- FOUND: `SECRETS-GUIDE.md` (396 lines, placeholders only)
- FOUND: task commit `38b8ab1`
- FOUND: task commit `80c9476`
- FOUND: `.planning/phases/04-hardening-secrets-guide/04-02-SUMMARY.md`
