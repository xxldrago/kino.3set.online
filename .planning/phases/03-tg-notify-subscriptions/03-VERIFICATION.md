---
phase: 03-tg-notify-subscriptions
verified: 2026-09-19T12:00:00Z
status: gaps_found
score: 1/4 must-haves verified
behavior_unverified: 0
overrides_applied: 0
gaps:
  - truth: "Пользователь связывает Telegram через deep-link /start link_{uid} из вкладки подписок"
    status: failed
    reason: "GET /api/tg/link?uid=owner-placeholder returns HTTP 500 with empty body (live-probed). Code cause: LinkApi calls Bot.GetMe() with no try/catch; placeholder token fails GetMe with Telegram 401, exception escapes to global handler. No deep-link obtainable without a real bot_token (Phase 4 scope)."
    artifacts:
      - path: "mods/Tg-notify.bot/ModInit.cs"
        issue: "LinkApi (line ~1731) has no try/catch around GetMe — placeholder 401 becomes HTTP 500 instead of bot_not_running"
    missing:
      - "Real bot_token (Phase 4 SECRETS-GUIDE.md) followed by re-probe of /api/tg/link expecting {success:true, link:https://t.me/kino3set_bot?start=link_{uid}}"
  - truth: "Пользователь подписывается на сериал с выбором озвучки из карточки (POST /api/tg/subscribe сохраняет подписку)"
    status: failed
    reason: "POST /api/tg/subscribe?uid=owner-placeholder returns 200 {msg:bot_not_running} (live-probed). Code cause: Subscribe/Unsubscribe gate on ModInit.IsRunning first, which is true only after a live GetMe() handshake — impossible with the placeholder token. Nothing is ever persisted."
    artifacts:
      - path: "mods/Tg-notify.bot/Controllers/TgNotifyController.cs"
        issue: "IsRunning gate (lines 44, 75) fires before uid/body parsing — correct posture, but unpassable without live Telegram handshake"
    missing:
      - "Real bot_token + one real /start link_{uid} tap (chat binding), then full subscribe → subscriptions → unsubscribe round-trip proof"
  - truth: "Пользователь получает сообщение о новой серии/озвучке с постером TMDB после /check"
    status: failed
    reason: "No linked users and no subscriptions can exist (gaps 1-2), and the checkTimer arms only after successful GetMe (ModInit.cs:141-163, code-proven), so no CheckAll cycle ever fires under the placeholder. No live delivery asserted by design (placeholders-only policy)."
    artifacts:
      - path: "mods/Tg-notify.bot/ModInit.cs"
        issue: "checkTimer created only inside the post-GetMe success branch — unreachable with placeholder token"
    missing:
      - "Real bot_token + real tmdb_api_key, then forced /check delivery proof with TMDB poster bytes"
---

# Phase 3: Tg-notify Subscriptions Verification Report

**Phase Goal:** Пользователи подписываются на сериалы из Lampa и получают уведомления о новых сериях в Telegram
**Verified:** 2026-09-19T12:00:00Z
**Status:** gaps_found
**Re-verification:** No — initial verification
**Mode note:** ROADMAP marks this phase `Mode: mvp`, but the goal is not in User Story
format (`As a …, I want to …, so that …`). Verification proceeds against the four
explicit roadmap Success Criteria, which are the binding contract.

## Goal Achievement

### Observable Truths (roadmap Success Criteria — the contract)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Пользователь видит вкладку «TG Подписки» в Lampa (плагин `{localhost}/tg-notify.js` загружается) | ✓ VERIFIED | Live: `GET /tg-notify.js` → 200, 18880 bytes, `lampac_host` ×2, zero `{localhost}`; `GET /lampainit.js` → 200, contains `tg-notify.js`; `config/phase1.init.conf` has `LampaWeb.customPlugins[{url:{localhost}/tg-notify.js,status:1}]` + `TelegramBot` section (60 min, ru-RU, owner-placeholder) |
| 2 | Пользователь связывает Telegram через deep-link `/start link_{uid}` | ✗ FAILED | Live: `GET /api/tg/link?uid=owner-placeholder` → **HTTP 500, empty body**. Code: `LinkApi` awaits `Bot.GetMe()` with no try/catch — placeholder 401 escapes as 500 |
| 3 | Пользователь подписывается на сериал (`POST /api/tg/subscribe` сохраняет подписку) | ✗ FAILED | Live: `POST /api/tg/subscribe?uid=owner-placeholder` → **200 `{"msg":"bot_not_running"}`**. Code: `IsRunning` gate fires first; `IsRunning` requires a live `GetMe()` handshake |
| 4 | Пользователь получает сообщение о новой серии с постером TMDB после `/check` | ✗ FAILED | `checkTimer` arms only post-handshake (`ModInit.cs:141-163`); no users, no subscriptions, no cycle under placeholder. No live delivery asserted by design |

**Score:** 1/4 truths verified (0 present, behavior-unverified)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `config/phase1.init.conf` | TelegramBot section + customPlugins entry, SkipModules byte-identical | ✓ VERIFIED | TelegramBot lines 108-118 present; SkipModules 11 names intact; `git diff` shows 0 SkipModules lines; no bare literals (grep exit 1) |
| `mods/Tg-notify.bot/` (9 tracked files) | Verbatim overlay, manifest enable:true | ✓ VERIFIED | `git ls-files` = 9 files, no `obj/`; manifest `"enable": true`; `references/Telegram.Bot.dll` vendored; `tg-notify.js` has `{localhost}` placeholder (substituted server-side, proven live) |
| `mods/Tg-notify.bot/Controllers/TgNotifyController.cs` | 7 actions wired | ✓ VERIFIED | Routes subscribe/unsubscribe/status/voices/link/subscriptions + `tg-notify.js` all present; `voices` is action-level auth-free; module compiles and loads (`loaded module` per startup logs cited in SUMMARY) |
| Probe transcripts (03-02/03-03 SUMMARYs) | Honest pass/fail record | ✓ VERIFIED | Both SUMMARYs report the 500 / bot_not_running outcomes with code-level root causes — claims match live re-probes byte-for-byte, zero drift |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `config/phase1.init.conf` TelegramBot | container `/lampac/config/init.conf` | sync copy + down+up | ✓ WIRED | Live voices/status/subscriptions serve module JSON; logs show `[TelegramBot] Fatal: GetMe 401` (running path, never disabled) |
| `LampaWeb.customPlugins` | `lampainit.js` bytes | LampaPluginBuilder status-1 gate | ✓ WIRED | Live `lampainit.js` contains `tg-notify.js` |
| `/tg-notify.js` route | `tg-notify.js` bytes | `{localhost}`→host substitution | ✓ WIRED | Live 18880 bytes, substituted, zero placeholders |
| `/api/tg/link` uid | deep-link `link_{uid}` on kino3set_bot | `LinkApi` → live `GetMe()` | ✗ NOT_WIRED | Unhandled 401 → HTTP 500; needs real token |
| `/api/tg/subscribe` uid | `database/tgnotify/subscriptions.json` | `SubscribeApi` behind `IsRunning` | ✗ NOT_WIRED | `bot_not_running`; needs live handshake + chat binding |
| check timer (2-min/60-min) | balancer self-loop → voice/episode diff | `CheckAll` | ✗ NOT_WIRED | Timer never arms under placeholder (code-proven) |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `Voices` action | `GetVoicesApi(...)` result | balancer self-loop + TMDB (401 degraded) | ✓ real module JSON (`{"success":true,"voices":[],...}`) | ✓ FLOWING (degraded: `voices:[]` without real TMDB key — expected, not failure) |
| `Status` action | `StatusApi(uid, tmdb_id)` | in-memory users/subs | ✓ real binding state 200 | ✓ FLOWING |
| `Subscriptions` action | `SubscriptionsApi(uid)` | container-local JSON | ✓ real (empty) 200 | ✓ FLOWING (empty because nothing can be written — see gap 2) |
| `Link` action | `LinkApi(uid)` | live `GetMe()` | ✗ throws → 500 | ✗ DISCONNECTED (placeholder) |
| `Subscribe` action | `SubscribeApi(...)` | gated write path | ✗ never reached | ✗ DISCONNECTED (placeholder) |

### Behavioral Spot-Checks (live container `lampac`, healthy, port 9118)

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| voices serves module JSON | `curl /api/tg/voices?…&uid=owner-placeholder` | `{"success":true,"voices":[],"orid":"",…}` | ✓ PASS |
| status readable | `curl /api/tg/status?tmdb_id=1&uid=owner-placeholder` | `{"success":true,"voices":[]}` | ✓ PASS |
| link deep-link | `curl /api/tg/link?uid=owner-placeholder` | HTTP 500, empty | ✗ FAIL (gap 1) |
| subscribe persists | `POST /api/tg/subscribe?uid=owner-placeholder` | `{"msg":"bot_not_running"}` | ✗ FAIL (gap 2) |
| subscriptions lists | `curl /api/tg/subscriptions?uid=owner-placeholder` | `{"success":true,"results":[]}` | ✓ PASS (vacuously — nothing persistable) |
| plugin substituted | `curl /tg-notify.js` | 18880 B, lampac_host ×2, no `{localhost}` | ✓ PASS |
| shell wiring | `curl /lampainit.js \| grep tg-notify.js` | match | ✓ PASS |
| module running, not disabled | `docker logs lampac \| grep TelegramBot` / `Модуль отключён` count | GetMe 401 + TMDB 401 lines; disabled count 0 | ✓ PASS |
| uid gating | uid-less link/status | Accsdb `{"accsdb":true,…}` denial (middleware layer, stronger than action `no_uid`) | ✓ PASS |

### Probe Execution

No `scripts/*/tests/probe-*.sh` probes declared by this phase. All verification above
is verifier-executed live probing, not SUMMARY narration.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| NOTF-04 | 03-01 | TelegramBot section + `{localhost}/tg-notify.js` plugin (tab visible) | ✓ SATISFIED | Live plugin + wiring + config proofs above |
| NOTF-01 | 03-02 | Deep-link `/start link_{uid}` binds chat_id | ✗ BLOCKED | Link 500, code-proven; REQUIREMENTS.md already marks Pending — consistent |
| NOTF-02 | 03-02 | `POST /api/tg/subscribe` persists subscription | ✗ BLOCKED | bot_not_running, code-proven; REQUIREMENTS.md Pending — consistent |
| NOTF-03 | 03-03 | `/check` → Telegram message with TMDB poster | ✗ BLOCKED | Timer never arms; no delivery asserted; REQUIREMENTS.md Pending — consistent |

Orphaned requirements check: all four Phase 3 IDs (NOTF-01…04) are claimed by
03-01/02/03 PLAN frontmatter. No orphans.

Plan-literal note: 03-01 must-have truth 1 says voices answers "without any uid".
Literally, uid-less `/api/tg/voices` returns the Accsdb denial (middleware gates
non-`[AllowAnonymous]` routes while accsdb is ON — only the `tg-notify.js` route
carries `[AllowAnonymous]`). The *intent* (module loaded + serving real JSON) is
proven with `?uid=owner-placeholder`. Recorded as observation, not a gap:
route registration + module JSON + self-loop all verified.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| — | — | No `TBD/FIXME/XXX/TODO/placeholder` debt markers in phase-touched tracked files; no stub returns; no hardcoded empty props | — | None |

Hygiene gates (re-ran): live-config bare-literal grep 0 hits; no real bot-token
pattern repo-wide (`no-real-bot-token-ok`); overlay bare-literal hits are the
functional `YOUR_BOT_TOKEN` guard default + upstream docs (must stay — guard
depends on the exact string); 32-hex hits are gitignored `obj/` hashes + DLL
binary. No secrets committed.

### Human Verification Required

None — the verdict rests on deterministic live-probe + code evidence. The only
human-gated step (real `/start link_{uid}` tap on the live bot + observing a
Telegram message) is impossible until Phase 4 lands a real token, and is recorded
as gap missing-work, not as a human-verification item.

### Gaps Summary

The phase goal is **not achieved**: 1 of 4 success criteria holds. What shipped is
a correctly-wired **degraded scaffold** — config parsed, overlay loaded, plugin
served and wired into the Lampa shell, read-only binding-state routes live, and
every failure honestly root-caused to a single cause: the placeholder `bot_token`
cannot complete Telegram's `GetMe()` handshake, so `IsRunning` stays false, the
link action throws 500, the subscribe write path stays closed, and the check timer
never arms. No code fix is possible or desirable in this phase (swallowing the
handshake exception would hide operator-visible failures); the unblock is the
Phase 4 real token + one real `/start` tap, followed by a re-probe of exactly the
three failed truths. Step 9b deferral was considered and rejected: Phase 4's
roadmap contract is WAF + admin auth + secrets guide + no-real-tokens — it
*provides the token* but contains no success criterion re-proving link/subscribe/
check, so these gaps stay actionable and must be carried (a Phase 4 exit-gate
re-probe is the natural closure vehicle).

## Acknowledged Gaps

Operator decision 2026-09-19: defer all three gaps to Phase 4 (option 1 — no
`/gsd-plan-phase 3 --gaps` cycle, since gap-closure plans would fail on the
identical 401 without a real token). Phase 4 exit gate MUST re-probe the three
failed truths with the real token: link returns `{success:true, link:…}`,
subscribe → subscriptions → unsubscribe round-trip persists, forced `/check`
delivers a Telegram message with TMDB poster. NOTF-01/02/03 stay Pending until
then; NOTF-04 is SATISFIED.

---

_Verified: 2026-09-19T12:00:00Z_
_Verifier: the agent (gsd-verifier)_
