---
phase: 03-tg-notify-subscriptions
plan: 01
subsystem: notifications
tags: [tg-notify, telegram-bot, lampac, docker, init.conf, mods-overlay]

# Dependency graph
requires:
  - phase: 01-mount-module-enablement
    provides: versioned config/phase1.init.conf + sync pattern + mods/ overlay mechanism + down+up reload rule
  - phase: 02-dual-auth-accsdb-telegram
    provides: accsdb ON with owner-placeholder identity reused as TelegramBot.lampac_token + shape-valid bot_token marker convention
provides:
  - TelegramBot section parsed in tracked config (60min interval, ru-RU, owner-placeholder self-loop token)
  - mods/Tg-notify.bot overlay loaded (manifest enable:true, vendored Telegram.Bot.dll)
  - /api/tg/voices serving real module JSON behind owner-placeholder uid
  - /tg-notify.js plugin bytes substituted and wired into lampainit.js
affects: [03-02 subscribe/link probes, 03-03 forced-check delivery proof, phase-4 secrets guide]

# Actuals (#2632) — pairs with the plan's `estimate` to calibrate future estimates.
actuals:
  tokens: 31600
  tasks: 3
  commits: 1

# Tech tracking
tech-stack:
  added: []
  patterns: [mods-first shadowing with single-field enable flip, placeholder-token log-signature reading]

key-files:
  created: [mods/Tg-notify.bot/manifest.json, mods/Tg-notify.bot/ModInit.cs, mods/Tg-notify.bot/Controllers/TgNotifyController.cs, mods/Tg-notify.bot/Models/TelegramBotConf.cs, mods/Tg-notify.bot/tg-notify.js]
  modified: [config/phase1.init.conf]

key-decisions:
  - "Voices probe must carry owner-placeholder uid under accsdb ON — Accsdb middleware gates all non-AllowAnonymous routes"
  - "Placeholder-token log signature (Telegram 401 + TMDB 401) is the expected degraded-mode proof, never a failure"
  - "Tasks 2-3 are read-only probes — single task commit covers all file changes"

patterns-established:
  - "Uid-carrying probe pattern: uid-gated /api/tg/* routes are probed with ?uid=owner-placeholder (no real user uids in logs)"
  - "Log-signature verification for placeholder secrets: start-attempt + upstream 401 lines prove enable:true parsed"

requirements-completed: [NOTF-04]

# Coverage metadata (#1602)
coverage:
  - id: D1
    description: "TelegramBot section + customPlugins entry in tracked config, container serving Tg-notify routes"
    requirement: "NOTF-04"
    verification:
      - kind: other
        ref: "curl /api/tg/voices?title=Probe&year=2024&season=1&tmdb_id=1&uid=owner-placeholder → {success:true,...}"
        status: pass
      - kind: other
        ref: "curl /tg-notify.js → 18880 bytes, lampac_host ×2, zero {localhost} (plugin-bytes-ok)"
        status: pass
      - kind: other
        ref: "curl /lampainit.js | grep tg-notify.js → match (shell wiring)"
        status: pass
      - kind: other
        ref: "docker logs lampac | grep TelegramBot → start-attempt + 401 lines; no 'Модуль отключён' (not-disabled-ok)"
        status: pass
    human_judgment: false

# Metrics
duration: 10min
completed: 2026-09-19
status: complete
---

# Phase 3 Plan 1: Tg-notify Tracer Slice Summary

**TelegramBot config + mods/Tg-notify.bot overlay live in container 1.55.5: voices route serves module JSON, substituted plugin bytes wired into Lampa shell**

## Performance

- **Duration:** 10 min
- **Started:** 2026-09-19T11:03:40Z
- **Completed:** 2026-09-19T11:06:00Z
- **Tasks:** 3
- **Files modified:** 11 (1 modified, 10 added; gitignored bin/obj excluded)

## Accomplishments

- Appended `TelegramBot` section (enable:true, shape-valid marker token, placeholder TMDB key, empty trakt, self-loop host, owner-placeholder lampac_token, 60min interval, ru-RU, database/tgnotify) + `LampaWeb.customPlugins` tg-notify.js entry (status int 1) to `config/phase1.init.conf`; SkipModules 11-name array byte-identical
- Verbatim `mods/Tg-notify.bot` overlay (incl. `references/Telegram.Bot.dll`), single-field flip `enable:false→true` in the mods copy only; in-image `Modules/` untouched
- Container recreated via down+up; liveness proven (docker info, online.js names, version hash `5990951e`)
- `/api/tg/voices` returns real module JSON `{"success":true,"voices":[],"orid":"",...}` with owner-placeholder uid — module loaded + balancer self-loop work
- `/tg-notify.js` served substituted (`lampac_host=http://localhost:9118`, zero `{localhost}` leftover) and wired into `lampainit.js`
- Container logs show `[TelegramBot]` start attempt + Telegram API 401 + TMDB 401 (expected placeholder-token signature), no `Модуль отключён`

## Task Commits

Tasks 2-3 were read-only probes against the running container (no file changes), so all file changes ship in the single tracer commit:

1. **Task 1: Tracer: TelegramBot config + mods overlay + container up + voices probe** - `25e5dbe` (feat)
2. **Task 2: Plugin bytes + shell wiring proof** - read-only probes, no commit (verified in task: plugin-bytes-ok + lampainit.js match)
3. **Task 3: Log-signal gate + SkipModules invariance proof** - read-only probes, no commit (verified in task: TelegramBot log lines + not-disabled-ok + SkipModules count 0)

**Plan metadata:** docs commit contains this SUMMARY + STATE.md/ROADMAP.md updates (see git log)

## Files Created/Modified

- `config/phase1.init.conf` - appended TelegramBot section + LampaWeb.customPlugins entry (SkipModules untouched)
- `mods/Tg-notify.bot/manifest.json` - overlay copy with `"enable": true`
- `mods/Tg-notify.bot/ModInit.cs` - verbatim module bootstrap (88KB)
- `mods/Tg-notify.bot/Controllers/TgNotifyController.cs` - verbatim 7-action controller
- `mods/Tg-notify.bot/Models/TelegramBotConf.cs` - verbatim conf shape
- `mods/Tg-notify.bot/tg-notify.js` - verbatim client plugin
- `mods/Tg-notify.bot/Tg-notify.bot.csproj` + `README.md` + `init.merge.example.json` - verbatim
- `mods/Tg-notify.bot/references/Telegram.Bot.dll` - vendored dep (no-NuGet rule)
- `lampac-docker/config/init.conf` - gitignored runtime sync copy (transport only, never committed)

## Decisions Made

- Voices probe carries `uid=owner-placeholder`: with accsdb ON the Accsdb middleware returns `{"accsdb":true,...}` for all non-`[AllowAnonymous]` routes before the action runs, so the plan/patterns "auth-free voices" expectation only holds with accsdb OFF. Probing with the placeholder uid exercises the real `GetVoicesApi` + self-loop path. No code change — gating is consistent with threat model T-03-01.
- Placeholder-token log signature accepted as liveness proof: `[TelegramBot] Fatal: Telegram Bot API error 401` + `TMDB info error: 401` mean `enable:true` parsed, the long-polling guard passed, and upstream rejected the marker — exactly the degraded mode D-decisions define. Live delivery stays manual-only until the Phase 4 real token.
- Empty `voices:[]` is expected (no real TMDB key → degraded covers/descriptions per locked placeholders-only policy), not a failure.

## Deviations from Plan

### Auto-fixed Issues

None - plan executed exactly as written. Two observations (not deviations — no unplanned work performed):

**1. [Observation] Voices is middleware-gated without uid under accsdb ON**

- **Found during:** Task 1 (voices probe)
- **Issue:** Plan/patterns describe `/api/tg/voices` as "auth-free ... without accsdb interference", but the action lacks `[AllowAnonymous]` so Accsdb middleware returns the `{"accsdb":true}` denial without uid. Route registration itself (200 vs 404) still proves module load.
- **Fix:** None applied (correct posture — no code change). Probed with `?uid=owner-placeholder` / `?token=` to reach `GetVoicesApi`; both return identical `{"success":true,...}` module JSON.
- **Downstream note:** 03-02 probes must carry the placeholder uid on all `/api/tg/*` routes; 03-PATTERNS.md "auth-free" wording should be read as "no action-level uid check".

**2. [Observation] Docker reached via OrbStack xbin on PATH**

- **Found during:** Task 1 (precondition check)
- **Issue:** Bare `docker` not on default PATH in this shell.
- **Fix:** Exported `/Applications/OrbStack.app/Contents/MacOS/xbin` (Phase 1 learning) — environment setup, not repo change.

---

**Total deviations:** 0 auto-fixed (2 observations, no unplanned file changes)
**Impact on plan:** None — all must-have truths hold; observations recorded for 03-02/03-03.

## Issues Encountered

None — down+up clean, first-try green on all probes after 25s warmup.

## Known Stubs

None introduced. Intentional placeholders (locked placeholders-only repo policy, NOT stubs — resolved in Phase 4):

| File | Key | Value | Resolved by |
|------|-----|-------|-------------|
| `config/phase1.init.conf` | `TelegramBot.bot_token` | `123456:PASTE_YOUR_TGNOTIFY_BOT_TOKEN_12345` (shape-valid marker) | Phase 4 secrets guide |
| `config/phase1.init.conf` | `TelegramBot.tmdb_api_key` | `PASTE_YOUR_TMDB_API_KEY` (degraded: no covers/descriptions) | Phase 4 secrets guide |

## User Setup Required

None - no external service configuration required (placeholders documented above; real tokens land via Phase 4 guide).

## Next Phase Readiness

- Ready for 03-02: link/subscribe/status probes with owner-placeholder uid (uid-carrying pattern established here)
- Ready for 03-03: forced `/check` delivery proof (first auto-run fires ~2 min after start, then every 60 min)
- Concern: `data_dir database/tgnotify` is container-local and unmounted — subscriptions do not survive `down` (documented per CONTEXT Discretion; persistence volume is Phase 4/v2 material)

## Self-Check: PASSED

- `config/phase1.init.conf` FOUND with TelegramBot section + customPlugins
- `mods/Tg-notify.bot/manifest.json` FOUND with `"enable": true`
- Commit `25e5dbe` FOUND in git log
- No bare literals (`ВАШ_ТОКЕН_ОТ_BOTFATHER`/`ВАШ_КЛЮЧ_TMDB`/`YOUR_BOT_TOKEN`) in tracked config
- SkipModules hunk absent from config diff

---
*Phase: 03-tg-notify-subscriptions*
*Completed: 2026-09-19*
