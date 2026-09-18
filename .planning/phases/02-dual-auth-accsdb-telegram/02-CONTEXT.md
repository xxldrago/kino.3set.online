# Phase 2: Dual Auth (accsdb + Telegram) - Context

**Gathered:** 2026-09-19
**Status:** Ready for planning
**Mode:** auto (all decisions auto-selected recommended defaults, single pass)

## Phase Boundary

Phase 2 delivers both logins atomically on the Phase 1 foundation (running container, versioned `config/phase1.init.conf` + sync pattern): accsdb password login with placeholder users AND Telegram login via TelegramAuth/TelegramAuthBot + LampaWeb Auth Gate on `kino3set_bot`. Atomic because `TelegramAuth.enable` force-enables accsdb in code — shipping either half alone locks out or dead-ends the other. No Tg-notify (Phase 3), no WAF/admin lockdown (Phase 4). Verification is local-first, live, API-level.

## Implementation Decisions

### accsdb user store
- **D-01:** Placeholder users in `users[]` array format (`{id, expires}` per user), not the compact `accounts` string — explicit per-user expiry, matches docs detailed format
- [auto] Q: "accounts string or users[] array?" → Selected: "users[] array" (recommended default)

### Admission policy
- **D-02:** Closed admission — `auto_provision_users: false`, `owner_telegram_ids: [placeholder]`, provision role `user`; unknown Telegram IDs do not self-create accounts
- [auto] Q: "Open or closed admission for unknown Telegram IDs?" → Selected: "Closed" (recommended default)

### Secret placeholders
- **D-03:** `mutations_api_secret` identical non-functional placeholder (`GENERATE_A_LONG_RANDOM_SECRET`) in both TelegramAuth and TelegramAuthBot sections; `bot_token` placeholder; real values via Phase 4 secrets guide, never committed
- [auto] Q: "Placeholder shape for secrets?" → Selected: "GENERATE_* markers + guide" (recommended default)

### Gate wiring
- **D-04:** Auth Gate via `LampaWeb.telegramAuthGate` flag only (`enabled: true`, `botUsername: kino3set_bot`); NO duplicate `telegram_auth_gate.js` in `customPlugins` (double-polling trap per docs warning)
- [auto] Q: "Gate via flag, customPlugins, or both?" → Selected: "Flag only" (recommended default)

### Pair enablement mechanics
- **D-05:** TelegramAuth + TelegramAuthBot enabled via repo `./mods/` full-dir copies with `"enable": true` (same D-09 pattern as Phase 1) + removal from effective `SkipModules` (Phase 1 config already owns the full explicit list — extend it, keep array-REPLACE semantics)
- [auto] Q: "How to enable the pair?" → Selected: "mods/ copies + SkipModules" (recommended default, docs-mandated)

### Atomic delivery + verification
- **D-06:** accsdb + pair + gate ship in one pass and verify end-to-end: anonymous JS fetch shows gate (not `deny.js`), `GET /tg/auth/status?uid=` round-trip, admin `/tg/auth/admin/users` round-trip with the shared secret
- [auto] Q: "Staged or atomic delivery?" → Selected: "Atomic" (recommended default, code coupling forces it)

### Bot cardinality
- **D-07:** Single `kino3set_bot` token placeholder serves both AuthBot and (later) Tg-notify in v1 — locked roadmap decision (OPS-03 defers second bot to v2)
- [auto] Carried from roadmap, not re-asked

### the agent's Discretion
- Exact placeholder ids/expiry dates and marker values — planner picks concrete values consistent with D-01/D-03.

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Telegram pair (field-level truth)
- `Modules/Community/TelegramAuth/init.merge.example.json` — full TelegramAuth section defaults (data_dir, import/cleanup flags, mutations_api_secret, owner ids, provision knobs, device limits, limit_map)
- `Modules/Community/TelegramAuthBot/init.merge.example.json` — bot section (bot_token, lampac_base_url, timeouts, shared secret, admin/owner ids)
- `Modules/Community/TelegramAuth/manifest.json` — `enable: false` (why mods/ copy)
- `Modules/Community/TelegramAuthBot/manifest.json` — `enable: false` (why mods/ copy)

### Auth enforcement
- `Core/Middlewares/Accsdb.cs` — accsdb resolution/short-circuit (read before writing accsdb section)
- `config/base.conf` — SkipModules contains TelegramAuth/TelegramAuthBot (must be neutralized by Phase 1-style full list)

### Phase 1 foundation (do not re-derive)
- `.planning/phases/01-mount-module-enablement/01-CONTEXT.md` — D-01…D-18 (config shape, mods/ pattern, override mounts, local-first verify)
- `.planning/phases/01-mount-module-enablement/SKELETON.md` — config source-of-truth, probe contract, down+up rule

### Project context
- `.planning/PROJECT.md` — locked scope, gate triple-condition, secret-equality constraint
- `.planning/REQUIREMENTS.md` — AUTH-01…AUTH-04 with acceptance checks
- `.planning/research/SUMMARY.md` — silent-fallback traps (gate triple-AND, empty bot_token, lampac_token-behind-accsdb)

## Existing Code Insights

### Reusable Assets
- Phase 1 `config/phase1.init.conf` + sync step — Phase 2 extends the SAME file (new sections appended, SkipModules extended, never a second config)
- Phase 1 `docker-compose.override.yaml` — mounts already cover `init.conf`/`mods`; no new volumes expected (TelegramAuth data_dir is container-local `database/tgauth`)
- Phase 1 probe pattern (`online.name` → `/online.js`, `/version`) — reuse for post-change liveness

### Established Patterns
- Dual-gate loading + array-REPLACE SkipModules (Phase 1 RESEARCH) — apply identically to the pair
- `mods/`-first shadowing without image edits (D-09/D-11)

### Integration Points
- `users.json` accsdb file — TelegramAuth UID sync materializes here; placeholder shape must match what Accsdb reads
- LampaWeb section — gate config lands here; anonymous plugin JS switches from `deny.js` to gate overlay

## Specific Ideas

Bot username `kino3set_bot` (no @) — user-supplied, used verbatim in `botUsername`.

## Deferred Ideas

None — discussion stayed within phase scope.

---

*Phase: 2-Dual Auth (accsdb + Telegram)*
*Context gathered: 2026-09-19*
