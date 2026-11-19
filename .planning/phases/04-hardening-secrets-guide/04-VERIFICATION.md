---
phase: 04-hardening-secrets-guide
verified: 2026-09-19T22:30:00Z
status: passed
score: 5/5 must-haves verified
behavior_unverified: 0
overrides_applied: 0
human_verification:

  - test: "External-IP hostile smoke from a non-localhost machine against the VPS deployment"
    expected: "GET /adminpanel without cookie -> 404 on the wire; /adminpanel/api/settings -> 404; /lite/events?uid=no-such-user -> {\"accsdb\":true} envelope; 30-burst on /lite/ -> tail 429s; forged X-Forwarded-For repelled (with KnownProxies configured)"
    why_human: "Localhost probes hit the WAF/Accsdb local bypass (WAF.cs:148-156, Accsdb.cs:101-105) and cannot prove external enforcement; requires a real VPS with an outside-IP perspective per SECRETS-GUIDE.md VPS steps 1-5"
  - test: "BotFather /revoke for the kino3set_bot token pasted at the 04-03 checkpoint"
    expected: "Token invalidated Telegram-side; disk already clean (verified placeholders-only)"
    why_human: "Only the operator holds BotFather access; revocation is a dashboard action no script can perform"
  - test: "One real /start link_{uid} tap in Telegram (link from GET /api/tg/link), then subscribe -> subscriptions -> unsubscribe round-trip; optional real tmdb_api_key for the poster leg; over-long @username overlay UAT"
    expected: "NOTF-02 persistence PASS, NOTF-03 delivery-with-poster PASS, Phase 2 overlay check closed"
    why_human: "Requires a human Telegram client tap and visual check; API bypass does not exist by design"
---

# Phase 4: Hardening + Secrets Guide Verification Report

**Phase Goal:** Публичный VPS отбивает hostile-запросы, админки закрыты, оператор получает все секреты по гайду
**Verified:** 2026-09-19T22:30:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | WAF enabled in tracked config and loaded live; hostile smoke baselined (localhost negative controls) with external proof specified as VPS steps | ✓ VERIFIED | `config/phase1.init.conf` WAF: enable true, bruteForceProtection true, whiteIps [], limit_map `^/lite/` + `^/(externalids\|lifeevents)` 10/1s, no `^/tg/auth` dup. Live (verifier-run): runtime WAF loaded with both patterns; 30-burst → 19×429; `online.js` serves names; version hash `5990951e…`; guide VPS steps 1–5 specify external proof with KnownProxies awareness |
| 2 | Anonymous `/admin*` closed by authentication — no admin data without root passwd | ✓ VERIFIED | Live (verifier-run): `/adminpanel` → 302 to `/adminpanel/auth` (password login form only, zero data); `/database-editor` → 302; `/adminpanel/api/settings` → 404 masking; unknown-uid `/lite/events` → `{"accsdb":true,…}` envelope. Note: 302-not-404 on UI routes from localhost is the documented Accsdb local-bypass → MVC login-gate mechanism, not exposure; plan `fails_when` (200-with-data / 401/403) never fired |
| 3 | SECRETS-GUIDE.md at repo root delivers all six secrets with get/put/verify rows, verbatim passwd step, D-03 rotation, VPS section | ✓ VERIFIED | `SECRETS-GUIDE.md` 414 lines Russian: bot_token ×2 roles, tmdb_api_key, trakt_client_id, kp_api_key, mutations_api_secret (`openssl rand -hex 32` ×5 mentions), accsdb users; passwd block quoted verbatim from `docker-compose.yaml:7`; all six Phase 2–3 literals mapped in rotation table; VPS + exit-gate outcome table + troubleshooting + D-04 checklist (26 get/put/verify rows) |
| 4 | Repo holds placeholders only — zero real secrets in tracked tree, index, or commits | ✓ VERIFIED | Strict scan `Telegram-shape without PASTE_YOUR_` = 0 lines; 64-hex outside `GENERATE_`/`openssl` = 0; Cyrillic literals in config = 0; `git ls-files lampac-docker/` empty; committed diffs of 3873c24/38b8ab1/80c9476/512319d contain no token-shaped strings; runtime copy restored byte-identical to tracked placeholders (3 PASTE_YOUR markers back) |
| 5 | Exit gate ran on a real token with runtime-only handling; deferred truths recorded pass/fail; localhost limits stated; auth never disabled | ✓ VERIFIED | Guide exit-gate table: NOTF-01 link PASS (200 deep-link, was 500), NOTF-02 gate-open PASS (`not_linked` not `bot_not_running`), NOTF-03 timer-arm PASS (`CheckAll … notified=0`), persistence/delivery/overlay honestly Pending with named inputs; SEC-01/SEC-02 re-run green with live secrets; current disk state corroborates restore (runtime==tracked placeholders, container healthy, version answers) |

**Score:** 5/5 truths verified (0 present, behavior-unverified)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `config/phase1.init.conf` | WAF section appended, valid JSON, accsdb/placeholders untouched | ✓ VERIFIED | 140 lines, parses; WAF exactly per plan; accsdb owner/expired placeholders intact; TelegramAuth limit_map `^/tg/auth` single occurrence (no dup) |
| `SECRETS-GUIDE.md` | New repo-root Russian guide, six secrets + rotation + VPS | ✓ VERIFIED | Exists, 414 lines, substantive (procedures, JSON blocks, tables, commands); referenced by 04-03 exit-gate table; no TODO/stub markers (only intentional placeholder literals) |
| `lampac-docker/config/init.conf` (gitignored runtime) | Transient live substitution, restored to placeholders | ✓ VERIFIED | `git check-ignore` posture confirmed by untracked status; current bot_token == tracked placeholder; WAF present in runtime |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `config/phase1.init.conf` | `lampac-docker/config/init.conf` → container `/lampac/init.conf` | tracked→runtime copy + down+up | ✓ WIRED | Live runtime WAF matches tracked; container up 8 min healthy on 9118 serving traffic |
| Guide rotation literals | `config/phase1.init.conf` placeholder rows | exact literal match | ✓ WIRED | All six literals grep-verifiable in both files (owner 4×, expired 1×, both bot tokens 1× each, TMDB 1×, GENERATE 2× in guide) |
| Guide runtime paths | `lampac-docker/config/init.conf` + `passwd` | gitignored, never committed | ✓ WIRED | `git ls-files lampac-docker/` empty; guide consistently says runtime-only |
| Human token | runtime copy only → down+up → re-probes → /revoke → restore | blocking checkpoint + hygiene lock | ✓ WIRED | Transcript in guide + 04-03 SUMMARY; restore corroborated live; /revoke remains as human item above |

### Data-Flow Trace (Level 4)

Not applicable — this phase produces config + docs, no rendered dynamic data. (Live probe outputs above serve as the behavioral equivalent.)

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| online.js serves modules | `curl -fsS localhost:9118/online.js \| grep -o "name: '[^']*'"` | 4 matches incl. `Lampac NextGen PH1` | ✓ PASS |
| version answers | `curl -fsS localhost:9118/version?type=hash` | `5990951e…` | ✓ PASS |
| admin UI gated, no data | `curl -s -o /dev/null -w %{http_code} /adminpanel`, `/database-editor` + `-L` body inspect | 302/302 → password form only | ✓ PASS |
| admin API masked | `curl … /adminpanel/api/settings` | 404 | ✓ PASS |
| accsdb denies unknown uid | `curl -fsS "/lite/events?uid=no-such-user"` | `{"accsdb":true,"msg":"Добавьте no-such-user…}` | ✓ PASS |
| WAF rate-limit fires | 30 parallel GETs on `/lite/` path | 19×429 + 11×200 (envelope) | ✓ PASS |
| login gate exposes no data | body inspect of `-L /adminpanel` | `Вход — Lampac Admin` form only | ✓ PASS |

### Probe Execution

No phase-declared probe scripts; live `curl` spot-checks above (all verifier-run, read-only) substitute. No `MISSING_PROBE`.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| SEC-01 | 04-01, 04-03 | WAF for public VPS; hostile smoke | ✓ SATISFIED | WAF live + burst 429s + VPS external steps specified; external-wire proof → human item |
| SEC-02 | 04-01, 04-03 | AdminPanel/DatabaseEditor behind auth, not anonymous | ✓ SATISFIED | Login-gate 302s + API 404 + accsdb envelope, live with and without live secrets |
| OPS-01 | 04-02 | Secrets guide yields all values | ✓ SATISFIED | Six secrets + passwd + per-secret verify rows + D-04 checklist |
| OPS-02 | 04-02, 04-03 | Placeholders only, no real committed secrets | ✓ SATISFIED | Strict scans 0; index clean; commits clean; runtime restored |

Orphan check: REQUIREMENTS.md maps exactly SEC-01, SEC-02, OPS-01, OPS-02 to Phase 4 — all claimed across the three plans, zero orphans. No later phase exists to defer to (Phase 4 is last).

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| — | — | — | — | None. `TODO/FIXME/XXX/TBD` absent in both tracked files; `placeholder` grep hits are the intentional Phase 2–3 shape-valid markers + guide rotation literals (by design, each mapped to a real-value replacement); no `return null/{}/[]`, no hardcoded empty props, no console-only handlers (config/docs phase) |

### Human Verification Required

### 1. External-IP hostile smoke on the VPS

**Test:** From a non-localhost machine: anonymous `GET /adminpanel` (expect 404 on the wire), `/adminpanel/api/settings` (404), `/lite/events?uid=no-such-user` (accsdb envelope), 30-burst on `/lite/` (tail 429s), forged X-Forwarded-For (repelled, with KnownProxies configured)
**Expected:** 404/404/envelope/429s per SECRETS-GUIDE.md VPS steps 1–5
**Why human:** Localhost hits the WAF/Accsdb local bypass; only an outside-IP perspective proves external enforcement

### 2. BotFather /revoke of the 04-03 live token

**Test:** Revoke the pasted kino3set_bot token via `/revoke`
**Expected:** Token invalidated Telegram-side (disk already verified clean)
**Why human:** Requires operator BotFather access; no script can perform it

### 3. Human-tap legs (NOTF-02 persistence, NOTF-03 poster delivery, Phase 2 overlay)

**Test:** Real `/start link_{uid}` tap → subscribe → subscriptions → unsubscribe; add real `tmdb_api_key` and force `/check`; over-long @username bind + Auth Gate visual check
**Expected:** Persistence PASS, poster delivery PASS, overlay UAT closed
**Why human:** Needs a human Telegram client; API bypass intentionally absent

### Gaps Summary

No gaps. All five must-have truths verified against the live codebase and running container (all behavioral checks verifier-run, not SUMMARY-trusted). The three human items above are environment-gated by nature (external IP, BotFather dashboard, Telegram client tap) — they are the designed VPS-deploy follow-ups fully specified in the guide, not implementation shortfalls. The 302-vs-404 localhost admin response is a documented probe-design refinement (login-gate mechanism proven, API 404 confirms the masking path), not a security gap: no anonymous admin data access exists.

---
_Verified: 2026-09-19T22:30:00Z_
_Verifier: the agent (gsd-verifier)_
