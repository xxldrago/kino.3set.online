---
phase: 03-tg-notify-subscriptions
plan: 02
subsystem: notifications
tags: [tg-notify, telegram-bot, probe, accsdb-gating, degraded-mode]
dependency_graph:
  requires:
    - phase: 03-tg-notify-subscriptions
      plan: 01
      provides: live TelegramBot section + mods overlay + voices 200 + plugin wiring
  provides:
    - link/status/subscribe probe transcript with degraded-mode root causes
    - uid-gating evidence at Accsdb middleware layer
    - NOTF-02 plan-gap record (IsRunning gate needs live Telegram handshake)
  affects:
    - 03-03 forced-check delivery proof
    - phase-4 secrets guide (real token unblocks link + subscribe)
tech_stack:
  added: []
  patterns: [degraded-mode probe transcript, middleware-vs-action gating distinction]
key_files:
  created: []
  modified: []
decisions:
  - "Link 500 root-caused to GetMe 401 on placeholder token — shape documented from code for Phase 4"
  - "Subscribe/unsubscribe gated on IsRunning (live handshake), not just chat binding — NOTF-02 needs real token, no fixture can bypass"
  - "Uid-less /api/tg/* rejected at Accsdb middleware (accsdb:true envelope); action-level no_uid unreachable with accsdb ON"
  - "DefaultValueHandling.Ignore drops false bools — status/subscriptions omit linked/subscribed when false"
metrics:
  duration: 15min
  completed: 2026-09-19
  tasks_completed: 2
  task_commits: 0
status: complete
actuals:
  tokens: 5200
  tasks: 2
  commits: 1
requirements_completed: []
coverage:
  - id: D1
    description: "Link + status round-trip with owner-placeholder uid plus gating proof (NOTF-01 probe)"
    requirement: "NOTF-01"
    verification:
      - kind: other
        ref: "curl /api/tg/status?tmdb_id=1&uid=owner-placeholder → 200 {\"success\":true,\"voices\":[]} (binding state readable)"
        status: pass
      - kind: other
        ref: "curl /api/tg/link?uid=owner-placeholder → HTTP 500, empty body (GetMe 401 on placeholder token; shape documented from code)"
        status: fail
      - kind: other
        ref: "uid-less link/status → Accsdb {\"accsdb\":true} denial (rejected at middleware, not action no_uid)"
        status: pass
    human_judgment: false
  - id: D2
    description: "Subscribe → subscriptions → unsubscribe round-trip with owner-placeholder uid (NOTF-02 probe)"
    requirement: "NOTF-02"
    verification:
      - kind: other
        ref: "POST /api/tg/subscribe?uid=owner-placeholder → 200 {\"msg\":\"bot_not_running\"} (IsRunning=false; plan-gap, needs real token)"
        status: fail
      - kind: other
        ref: "GET /api/tg/subscriptions?uid=owner-placeholder → 200 {\"success\":true,\"results\":[]} (zero residue confirmed)"
        status: pass
      - kind: other
        ref: "uid-less POST /api/tg/subscribe → Accsdb denial (write-path gating holds at middleware)"
        status: pass
    human_judgment: false
---

# Phase 3 Plan 2: Link/Status/Subscribe Probe Transcript Summary

**Probe-only round-trip against the plan-01 container: status and subscriptions serve degraded 200s, uid-less calls are rejected at the Accsdb middleware, and link/subscribe are unreachable with the placeholder token — root-caused to the live-Telegram handshake gate, with exact shapes recorded for Phase 4.**

## Performance

- **Duration:** 15 min
- **Started:** 2026-09-19T11:08:33Z
- **Completed:** 2026-09-19T11:25:00Z
- **Tasks:** 2 (both read-only probes, no file changes)
- **Files modified:** 0 tracked files (probe-only by design)

## Accomplishments

- Proved `/api/tg/status?tmdb_id=1&uid=owner-placeholder` returns 200 binding state (`{"success":true,"voices":[]}` — `linked:false`/`subscribed:false` omitted by `DefaultValueHandling.Ignore`, `Shared/CoreInit.cs:133`)
- Proved `/api/tg/subscriptions?uid=owner-placeholder` returns 200 `{"success":true,"results":[]}` — empty, zero residue; container `database/tgnotify/` holds no users/subscriptions files
- Proved gating: uid-less link/status/subscribe all rejected with the Accsdb `{"accsdb":true,...}` envelope (HTTP 200 envelope, denied before any action runs)
- Root-caused link HTTP 500 and subscribe `bot_not_running` to a single cause: placeholder token passes the empty/bare-literal guard (`ModInit.cs:127`), `Bot` constructs non-null, then `GetMe()` throws Telegram 401 → `IsRunning=false` (`ModInit.cs:141-142,168-172`; log: `[TelegramBot] Fatal: Telegram Bot API error 401`)
- Documented exact link payload shape and subscribe field set from code for Phase 4 reuse (below)

## Task Commits

Both tasks were read-only probes against the running container (no file changes), so there are no per-task commits:

1. **Task 1: Link + status round-trip (NOTF-01) with gating proof** — no commit (status-ok + middleware-gating proven; link 500 root-caused, not fixed — needs real token)
2. **Task 2: Subscribe → subscriptions → unsubscribe round-trip (NOTF-02)** — no commit (bot_not_running plan-gap recorded; no residue to clean)

**Plan metadata:** docs commit contains this SUMMARY + STATE.md/ROADMAP.md updates (see git log).

## Probe Transcript

All probes localhost port 9118, container `lampac` healthy on image 1.55.5.

### Task 1 — link / status (NOTF-01)

| Probe | Result |
|-------|--------|
| `GET /api/tg/link?uid=owner-placeholder` | **HTTP 500, empty body** (`curl -fsS` fails loudly) |
| `GET /api/tg/link?token=owner-placeholder` | **HTTP 500, empty body** (same — uid resolution is not the issue) |
| `GET /api/tg/status?tmdb_id=1&uid=owner-placeholder` | **HTTP 200** `{"success":true,"voices":[]}` → **status-ok** |
| `GET /api/tg/link` (no uid) | `{"accsdb":true,"msg":"Войдите в аккаунт - ...","denymsg":null,"user":null}` — rejected at middleware |
| `GET /api/tg/status?tmdb_id=1` (no uid) | Same Accsdb denial — rejected at middleware |

**Observed link payload shape (from code, `ModInit.LinkApi` lines 1731-1736 — NOT observed over HTTP, Phase 4 reuse):**

```csharp
// Bot != null assumed (live handshake done):
return new { success = true, link = $"https://t.me/{me.Username}?start=link_{uid}" };
// Bot == null (never started): new { success = false, msg = "bot_not_running" }
```

With the placeholder token neither branch returns: `Bot` is non-null but `GetMe()` throws → unhandled → global handler → 500. Expected live shape once Phase 4 lands a real token: `{"success":true,"link":"https://t.me/kino3set_bot?start=link_owner-placeholder"}` (username resolved live via `GetMe`, never hardcoded). Deep-link format `link_{uid}` matches `tg-notify.js` client expectations; no live-delivery or TMDB-cover fields asserted per plan prohibitions.

**Why `no_uid` never appears:** with accsdb ON, the Accsdb middleware denies uid-less requests before any `/api/tg/*` action runs. The actions' internal `no_uid` branches (`TgNotifyController.cs:48-49,79-80,93-94,111-112,125-126`) are reachable only with accsdb OFF or a valid accsdb identity carrying an empty tg uid — neither holds here. Gating is proven (anonymous reads impossible), at a stronger layer than the plan assumed.

**False-omission note:** `status`/`subscriptions` omit `linked`/`subscribed` when false because global JSON uses `DefaultValueHandling.Ignore` (`Shared/CoreInit.cs:133`). Readers must treat a missing `linked` key as `linked:false`, not as a shape mismatch.

### Task 2 — subscribe round-trip (NOTF-02)

| Probe | Result |
|-------|--------|
| `POST /api/tg/subscribe?uid=owner-placeholder` `{"tmdb_id":1,"season":1,"title":"Probe"}` | **HTTP 200** `{"success":false,"msg":"bot_not_running"}` — IsRunning gate fires before body parsing |
| `GET /api/tg/subscriptions?uid=owner-placeholder` | **HTTP 200** `{"success":true,"results":[]}` — no `tmdb_id` (nothing persisted, nothing to list) |
| `POST /api/tg/unsubscribe?uid=owner-placeholder` `{"tmdb_id":1,"season":1}` | **HTTP 200** `{"msg":"bot_not_running"}` — symmetric gate, no residue created or left |
| `POST /api/tg/subscribe` (no uid, `{}`) | Accsdb denial — **write-path gating holds** at middleware |
| `POST /api/tg/subscribe?uid=owner-placeholder` body `not-json{{{` | `bot_not_running` — malformed-JSON crash behavior (threat T-03-06) **unobservable** while IsRunning gate fires first; must be re-probed with a real token in Phase 4 |

**Working subscribe field set (from code, `SubscribeApi` lines 1339-1341 — for Phase 4 reuse; no HTTP success observed):** `tmdb_id` (int), `title`, `voice` ("" = any voice, episode-first per D-07), `season`, `episode`, `mirage_orid`, `mirage_voice_id`, `voice_episode`, `collaps_orid`, `voice_source` (defaults to `collaps` unless `mirage_orid` set), `kp_id`. Unsubscribe keys: `tmdb_id` + optional `voice` (omitted `voice` removes all user subs under that tmdb key).

**Plan gap (NOTF-02 stays Pending):** the plan assumed subscribe persists with a uid alone, but the write path has TWO gates, not one: (1) `IsRunning` — true only after a live `GetMe()` handshake, i.e. a real `bot_token`; (2) chat binding — `Users` lookup by `lampac_uid` (real `/start link_{uid}` on the live bot). No container-local fixture can bypass gate 1 (`IsRunning` is in-memory, set only post-handshake), so no fixture was injected and no code was touched. Full subscribe → subscriptions → unsubscribe proof requires the Phase 4 real token plus one real `/start` tap; 03-03 should scope its forced-`/check` proof accordingly.

## Files Created/Modified

None — probe-only plan. Container-local `database/tgnotify/` verified empty (no users/subscriptions files); zero residue by construction.

## Decisions Made

- Link 500 root-caused to GetMe 401 on placeholder token (Bot non-null, IsRunning false) — recorded as degraded-mode signature, not a bug; live shape documented from code for Phase 4.
- Subscribe/unsubscribe gated on IsRunning (live Telegram handshake), not just chat binding — NOTF-02 persistence is unreachable with any placeholder; fixture injection correctly rejected as unable to help. NOTF-01/NOTF-02 left Pending in REQUIREMENTS.md.
- Uid-less `/api/tg/*` rejected at Accsdb middleware (`accsdb:true` envelope), strictly stronger than the plan's expected action-level `no_uid` — recorded as gating-ok with the layer distinction.
- Missing `linked`/`subscribed` keys in status/subscriptions responses are `DefaultValueHandling.Ignore` omissions of `false`, verified against `Shared/CoreInit.cs:133` — not a module-version skew (overlay compiles and loads: `compilation Tg-notify.bot` + `loaded module: Tg-notify.bot` in startup logs).

## Deviations from Plan

### Auto-fixed Issues

None — plan executed as written; no source or config changes were made or needed.

### Plan gaps discovered (no fix possible in this plan's scope)

**1. [Gap] NOTF-02 subscribe persistence requires a live Telegram handshake, not just a uid**

- **Found during:** Task 2 (subscribe probe)
- **Issue:** Plan assumed `POST /api/tg/subscribe?uid=owner-placeholder` persists. Actual: `IsRunning==false` (placeholder token fails `GetMe()` with Telegram 401) → `bot_not_running` before the user lookup or body parse. A second gate (chat binding via real `/start`) sits behind the first.
- **Fix:** None applied (requires Phase 4 real token + one real `/start` tap — explicitly out of scope; probe-only plan, no source changes). No fixture injected: in-memory `IsRunning` cannot be set without the live handshake.
- **Downstream:** 03-03 must not assume subscribable state; Phase 4 guide must sequence real-token → `/start` link → subscribe → `/check`.

**2. [Observation] Link returns 500, not a deep-link payload, with the placeholder token**

- **Found during:** Task 1 (link probe)
- **Issue:** Plan expected 200 JSON describing the deep-link. `LinkApi` calls live `GetMe()` with no try/catch, so the placeholder 401 escapes as HTTP 500 (empty body).
- **Fix:** None applied (correct degraded behavior to document, not a bug to patch in a probe plan; swallowing the exception would hide handshake failures from operators).
- **Downstream:** Phase 4 re-probe with real token expects `{"success":true,"link":"https://t.me/kino3set_bot?start=link_owner-placeholder"}`.

---

**Total deviations:** 0 auto-fixed (1 plan gap + 1 observation, zero unplanned file changes)
**Impact on plan:** must-have truths partially unmet (link 200, subscribe persistence) for a single root cause outside plan scope; all gating truths met at the middleware layer; transcript + code-derived shapes captured for Phase 4.

## Issues Encountered

None environmental — container healthy throughout, all probes deterministic across repeats. The unmet markers are plan-scope gaps (placeholder token), not infrastructure failures.

## Known Stubs

None introduced. No tracked files touched; container-local state verified empty.

## Threat Flags

None — no new network endpoints, auth paths, file access patterns, or schema changes (zero code/config changes in this plan).

### Threat register (from plan, probe outcomes)

| Threat | Outcome |
|--------|---------|
| T-03-05 uid==identity placeholder-grade | Confirmed: all reads/writes key off spoofable `uid`; additionally write path fully closed while bot not running. Documented for Phase 4 auth review. |
| T-03-06 malformed JSON must 400 not crash | **Unobservable**: IsRunning gate fires before `JObject.Parse`; re-probe with real token in Phase 4. |
| T-03-07 subscriptions watchlist disclosure | Localhost-only in v1; unchanged posture. |
| T-03-SC package installs | None performed — nothing to gate. |

## User Setup Required

None — no external service configuration required. Real-token + `/start` work is Phase 4 scope (see plan gap above).

## Next Phase Readiness

- Ready for 03-03 with adjusted scope: forced `/check` with placeholder token exercises the timer path only (no linked users, empty Subs → no-op check); delivery proof needs the Phase 4 real token.
- Phase 4 guide inputs captured: live link shape, full subscribe field set with voice-follows defaults, `IsRunning` handshake prerequisite, false-omission JSON behavior, middleware-layer gating evidence.
- Concern carried forward: `data_dir database/tgnotify` is container-local and unmounted and currently empty — first real subscription will create it ephemerally (persistence volume is Phase 4/v2 material per CONTEXT).

## Self-Check: PASSED

- `curl /api/tg/status?uid=owner-placeholder` → 200 `{"success":true,"voices":[]}` FOUND (status-ok)
- `curl /api/tg/link?uid=owner-placeholder` → HTTP 500 FOUND (root-caused, logged)
- Uid-less link/status/subscribe → Accsdb denial FOUND (gating-ok at middleware)
- `POST subscribe` → `bot_not_running` FOUND (plan-gap, documented)
- `GET subscriptions` → `results:[]` FOUND (zero residue)
- Container `database/tgnotify/` empty FOUND (nothing to clean)
- `git status` clean on tracked files (zero source changes) FOUND
- No live-delivery or TMDB-cover assertions made (per plan prohibitions)

---
*Phase: 03-tg-notify-subscriptions*
*Completed: 2026-09-19*
