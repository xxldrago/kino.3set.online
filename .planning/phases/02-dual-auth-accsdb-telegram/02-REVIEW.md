---
phase: 02-dual-auth-accsdb-telegram
reviewed: 2026-09-19T03:53:22Z
depth: standard
files_reviewed: 3
files_reviewed_list:
  - config/phase1.init.conf
  - mods/TelegramAuth/manifest.json
  - mods/TelegramAuthBot/manifest.json
findings:
  critical: 0
  warning: 2
  info: 2
  total: 4
status: issues
---

# Phase 02: Code Review Report (Dual Auth — accsdb + Telegram)

**Reviewed:** 2026-09-19T03:53:22Z
**Depth:** standard
**Files Reviewed:** 3
**Status:** issues

## Summary

Reviewed ONLY the Phase 2-authored deltas: the Phase 2-added sections of
`config/phase1.init.conf` (`accsdb`, `TelegramAuth`, `TelegramAuthBot`,
`LampaWeb.telegramAuthGate`, extended `SkipModules`) plus the two `mods/`
manifest enable-flips. Ground-truth references
(`Modules/Community/TelegramAuth{,Bot}/init.merge.example.json`,
`Core/Middlewares/Accsdb.cs`, `Shared/Models/Base/AccsUser.cs`,
`Shared/Models/AppConf/AccsConf.cs`, both `ModInit.cs`,
`TelegramAuthBotHostedService.cs`, `config/base.conf`) were read for
comparison, not reviewed as scope.

Shape-level verification all passes: JSON parses; `users[]` `{id, expires}`
matches `AccsUser` (optional fields safely default: `group=0`,
`IsPasswd=false`, `ban=false`); zero occurrences of `shared_passwd`;
`mutations_api_secret` byte-identical (`GENERATE_A_LONG_RANDOM_SECRET`) in
both sections; `bot_token` is colon-shaped
(`123456:PASTE_YOUR_TELEGRAM_BOT_TOKEN_12345`), non-empty, avoiding the known
bare-literal host crash (fake-GetMe failure is caught and returns early in
`TelegramAuthBotHostedService.cs:53-58`, no polling loop, no crash);
gate is flag-only (`enabled:true`, bare `kino3set_bot`, no `customPlugins`
key anywhere); `SkipModules` is a full 11-name array-REPLACE list containing
NEITHER `TelegramAuth` NOR `TelegramAuthBot` with `LoadModules: [".*"]`
intact; `diff -rq` confirms both `mods/` copies are verbatim upstream except
the single `enable: false→true` flip with `tree` byte-identical; no real
secrets committed (`owner_telegram_ids: [123456789]`, empty admin/owner lists).

No BLOCKERs. Two WARNINGs remain, both the same root cause: committed
placeholder credentials are live auth material until Phase 4 rotates them —
they must not reach the public VPS verbatim.

## Warnings

### WR-01: Committed placeholder uid `owner-placeholder` is a live credential until rotated

**File:** `config/phase1.init.conf:48-60`
**Issue:** `accsdb.users[]` contains `{id: "owner-placeholder",
expires: "2030-01-01T00:00:00"}`. Per `Core/Middlewares/RequestInfo.cs`
+ `Shared/Models/AppConf/AccsConf.cs:110-131`, ANY request presenting
`?uid=owner-placeholder` (also `token=`, `account_email=`, `box_mac=`)
resolves to this user, and per `Core/Middlewares/Accsdb.cs:125-129` a
non-expired, non-banned user passes the gate. The id is committed to git in
plaintext with validity to 2030, so anyone who reads the repo (or guesses the
obvious placeholder) gets accsdb access on a publicly exposed instance.
(`expired-placeholder` is correctly already-expired and is a fine negative
test — no issue there.)
**Fix:** Before public exposure (Phase 4 secrets pass), replace both
placeholder ids with unguessable values, e.g.
```json
"users": [
  { "id": "REPLACE_WITH_RANDOM_UID_1", "expires": "2030-01-01T00:00:00" },
  { "id": "REPLACE_WITH_RANDOM_UID_2", "expires": "2000-01-01T00:00:00" }
]
```
and record the rotation requirement in the Phase 4 secrets guide so the
placeholder never ships verbatim (D-01 chose placeholder ids for local
verification; they are not shippable).

### WR-02: Committed `mutations_api_secret` placeholder is public knowledge — admin-mutation auth bypass if shipped verbatim

**File:** `config/phase1.init.conf:67,93`
**Issue:** Both sections carry the identical non-empty placeholder
`GENERATE_A_LONG_RANDOM_SECRET`. Equality is correct per the
secret-equality constraint, and non-empty is required for header-based
admin mutations to work at all
(`Modules/Community/TelegramAuth/Controllers/TelegramAuthController.cs:462-472`:
when the secret is non-empty, `X-TelegramAuth-Mutations-Secret` is accepted
for admin mutations and `bind/complete`). But the value is committed to git,
so anyone reading the repo knows the "secret" — shipping this file verbatim
to the public VPS lets anyone call `POST /tg/auth/bind/complete` and the
`/tg/auth/admin/*` mutation endpoints with the published header. This is the
documented D-03 placeholder (real value via Phase 4, never committed), but
there is no in-file marker enforcing rotation.
**Fix:** Rotate before public exposure and keep the two values identical:
```bash
SECRET=$(openssl rand -hex 32)
# set TelegramAuth.mutations_api_secret = SECRET
# set TelegramAuthBot.mutations_api_secret = SECRET  (must match exactly)
```
Add an explicit pre-publish checklist item (Phase 4) asserting neither
section still contains `GENERATE_A_LONG_RANDOM_SECRET`. Do NOT "fix" by
emptying one side only — an empty secret disables header auth on that side
and breaks admin binds from the bot (`TelegramAuthBotSession.Admin.cs:34`,
`UserFlow.cs:14`).

## Info

### IN-01: Fake-but-shaped `bot_token` causes one expected GetMe failure log line per boot

**File:** `config/phase1.init.conf:89`
**Issue:** `123456:PASTE_YOUR_TELEGRAM_BOT_TOKEN_12345` is intentionally
non-empty and colon-shaped (correct — avoids the known bare-literal host
crash, and matches the focus requirement). Consequence, by design: on every
boot `TelegramAuthBotHostedService` proceeds past the empty-token guard and
`GetMe` fails against `api.telegram.org`; the failure is caught, logged
(`id_tgauthbot_getme`), and polling never starts — no crash, no retry loop.
Operators will see one `TelegramAuthBot: GetMe не удался` console line until
the real token lands. Harmless; no action beyond expecting it.
**Fix:** None required. Replace with the real `@BotFather` token for
`kino3set_bot` in the Phase 4 secrets pass; after that, the line should
disappear — if it persists, it means token/network, not config shape.

### IN-02: Placeholder `owner_telegram_ids: [123456789]` seeds an unreachable owner user

**File:** `config/phase1.init.conf:68`
**Issue:** `EnsureOwnerUsersAtStartup` (`ModInit.cs:56`) will materialize an
owner row for telegram id `123456789`, which maps to no real account. Closed
admission (`auto_provision_users: false`) is otherwise correctly set per D-02.
Harmless for verification, but the dead owner row lingers in
`database/tgauth` and could confuse later admin audits.
**Fix:** Replace with the real owner telegram id in the Phase 4 secrets
pass; optionally wipe `database/tgauth` once before first real provisioning
so the placeholder owner row does not persist.

---

_Verified shapes (no finding, recorded for traceability): `TelegramAuth`
section field-for-field identical to its `init.merge.example.json`
(only `limit_map` 25/1 legitimately overrides the `ModInit` 5/1 default via
`ModuleInvoke.Init` merge); `TelegramAuthBot` section matches its example
except the deliberate colon-shaped `bot_token` marker and the corrected
identical secret (example shows descriptive `SAME_AS_...` text, not a usable
value); `telegramAuthGate` carries exactly the three supported fields;
`SkipModules` count is 11 with zero overlap with the pair._

_Reviewed: 2026-09-19T03:53:22Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
