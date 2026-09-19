# Phase 3: Tg-notify Subscriptions - Context

**Gathered:** 2026-09-19
**Status:** Ready for planning

## Phase Boundary

Phase 3 delivers working Tg-notify subscriptions on the Phase 1+2 foundation (running 1.55.5 container, versioned config + sync, accsdb ON with placeholder users, single kino3set_bot placeholder token): `TelegramBot` section + `mods/Tg-notify.bot` copy + `{localhost}/tg-notify.js` plugin → link → subscribe → `/check` → Telegram message with TMDB poster. No second bot (v2), no Trakt, no KP key, no WAF (Phase 4). Live bot delivery is manual-only until the Phase 4 real token; all automated proofs are localhost API probes + log signals.

## Implementation Decisions

### Check interval
- **D-01:** `check_interval_minutes: 60` (docs default; first run ~2 min after start automatically)
- **D-02:** First run is automatic (no manual `/check` needed to kick off)
- **D-03:** Delivery verification via forced `/check`, not by waiting out the hourly cycle
- **D-04:** `tmdb_lang: ru-RU` (fallback en-US per module default)

### Metadata source
- **D-05:** TMDB-only for episode tracking AND covers/descriptions; `trakt_client_id` stays empty
- **D-06:** All three voice balancers (Mirage + Collaps + VideoHub) polled in parallel; first finder wins
- **D-07:** Episode-first: without a chosen voice, notify on the episode fact itself; voice notification follows when available
- **D-08:** No `kp_api_key` (VideoHub search without kinopoisk_id resolution)

### the agent's Discretion
- `tmdb_api_key`: placeholders-only repo policy (locked) forces a placeholder in v1 — planner notes degraded mode (no covers/descriptions until Phase 4 real key) and MUST NOT treat missing covers as failure.
- `data_dir` (`database/tgnotify`): container-local, NOT mounted (locked minimal-3 mounts) — subscriptions do not survive `down`; planner documents this; persistence volume is Phase 4/v2 material.
- Exact placeholder values and probe UIDs — planner picks consistent with Phase 2 conventions (shape-valid bot_token marker!).

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Tg-notify module (field-level truth)
- `Modules/Tg-notify.bot/init.merge.example.json` — full TelegramBot section defaults
- `Modules/Tg-notify.bot/ModInit.cs` — enable/startup, long-polling start conditions (empty bot_token = silent no-start)
- `Modules/Tg-notify.bot/Models/` — TelegramBotConf shape (verify exact keys incl. kp_api_key/tracl fields)
- `Modules/Tg-notify.bot/Controllers/` — /api/tg/* routes (subscribe/unsubscribe/status/voices/link/subscriptions)
- `Modules/Tg-notify.bot/tg-notify.js` — client plugin (TG Subscriptions tab, bell interception, deep-link format)
- `Modules/Tg-notify.bot/manifest.json` — `enable: false` (why mods/ copy)

### Plugin wiring
- LampaWeb `customPlugins` — `{localhost}/tg-notify.js` entry with `{localhost}` auto-substitution (verify exact mechanism in LampaWeb code)

### Prior phases (do not re-derive)
- `.planning/phases/01-mount-module-enablement/01-CONTEXT.md` — D-01…D-18 (config shape, mods/ pattern, override mounts, local-first verify, down+up rule)
- `.planning/phases/02-dual-auth-accsdb-telegram/02-CONTEXT.md` — D-01…D-07 (users[], closed admission, shared secret, flag-only gate, atomic delivery)
- `.planning/phases/02-dual-auth-accsdb-telegram/02-UI-SPEC.md` — deep-link bare-UID form note

### Project context
- `.planning/PROJECT.md` — locked scope (single bot, placeholders, Tg-notify without bot_token never polls)
- `.planning/REQUIREMENTS.md` — NOTF-01…NOTF-04 with acceptance checks
- `.planning/research/SUMMARY.md` — silent-failure traps (empty bot_token, missing lampac_token behind accsdb)

## Existing Code Insights

### Reusable Assets
- Phase 1 `config/phase1.init.conf` + sync step — Phase 3 APPENDS the TelegramBot section + customPlugins entry to the SAME file
- Phase 1 `docker-compose.override.yaml` — mounts already cover init.conf/mods; Tg-notify needs no new volume (code + plugin served from image/mods)
- Phase 2 `lampac_token` mechanics — accsdb owner-placeholder token reused for `TelegramBot.lampac_token` (mandatory behind accsdb, else balancer 401s)

### Established Patterns
- `mods/`-first shadowing without image edits; array-REPLACE SkipModules (Tg-notify NOT in base SkipModules — verify; if absent, no list change needed)
- Shape-valid `bot_token` marker (Phase 2 crash finding) — bare literal MUST NOT be used
- Probe-first verification: routes (`/api/tg/voices` is auth-free) before UI tab checks

### Integration Points
- `LampaWeb.customPlugins` — plugin URL injection point
- `/api/tg/*` HTTP API — subscribe/status/voices/link probes
- Self-loop `lampac_host` (http://127.0.0.1:9118) → `lite/mirage`, `lite/collaps`, `/externalids` — needs `lampac_token` once accsdb is on

## Specific Ideas

Bot `kino3set_bot` serves both Auth and Notify in v1 (locked). `/check` is the operator's forced-probe command.

## Deferred Ideas

None — discussion stayed within phase scope (second bot and Trakt/KP keys already live in v2 per REQUIREMENTS).

---

*Phase: 3-Tg-notify Subscriptions*
*Context gathered: 2026-09-19*
