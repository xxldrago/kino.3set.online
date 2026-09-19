---
phase: 04-hardening-secrets-guide
reviewed: 2026-09-19T00:00:00Z
depth: standard
files_reviewed: 2
files_reviewed_list:
  - config/phase1.init.conf
  - SECRETS-GUIDE.md
findings:
  critical: 0
  warning: 2
  info: 5
  total: 7
status: issues
---

# Phase 04: Code Review Report

**Reviewed:** 2026-09-19T00:00:00Z
**Depth:** standard
**Files Reviewed:** 2
**Status:** issues

## Summary

Reviewed the Phase 4 authored deltas only: the `WAF` section of `config/phase1.init.conf`
(lines 119–139) and the new `SECRETS-GUIDE.md` (414 lines). Ground-truth files
(`Core/Middlewares/WAF.cs`, `Core/Middlewares/Accsdb.cs`, `docker-compose.yaml` header,
`04-CONTEXT.md`, plus `WafConf.cs`/`CoreInit.cs` defaults and module `ModInit.cs` WAF-injection
code) were read for verification, not scored.

Verdict: no leaked secrets, no hardcoded credentials, WAF keys match loader expectations
(`enable`, `bruteForceProtection`, `whiteIps`, `limit_map`; no `^/tg/auth` duplicate; no
`ipsAllow` so the `WAF.cs:108` no-op bug is correctly avoided), `passwd` step quoted verbatim
from the compose header, localhost bypass honestly fenced as negative controls throughout.
Two robustness warnings (dropped `.*` catch-all rate limit; parity check that passes on
empty/placeholder secrets) and five doc-hygiene info items. No critical issues.

What was verified clean (no finding filed):

- Placeholders-only holds: the only token-shaped strings
  (`123456:PASTE_YOUR_*_TOKEN_*`) all carry the `PASTE_YOUR` infix the guide's own repo
  probe excludes; `grep -v PASTE_YOUR` after the shape scan returns empty. `owner-placeholder`,
  `expired-placeholder`, `GENERATE_A_LONG_RANDOM_SECRET`, Cyrillic `ВСТАВЬТЕ_*`/`ВАШ_*` markers
  are non-functional by construction.
- `302 /adminpanel → /adminpanel/auth` + `404 /adminpanel/api/settings` claims check out
  against `[Authorization(redirectUri: "/adminpanel/auth")]` (`AdminPanelController.cs:16`)
  falling through to Accsdb's 404-masking default (`Accsdb.cs:92-93`).
- Per-bot notify checks (`bot_not_running`, `not_linked`, `Telegram API OK` handshake line,
  `/api/tg/link` route) all exist verbatim in `Tg-notify.bot` / `TelegramAuthBot` sources.
- `kp_api_key` documented as absent-from-tracked-config is true (`has kp_api_key: False`);
  `trakt_client_id: ""` documented as valid-empty is true; burst-test math (30 > 10/1s → 429
  tail) matches `RateLimited`; `down+up` (not restart) matches the stale-cache rule.

## Warnings

### WR-01: WAF `limit_map` REPLACE drops the `.*` catch-all — most routes lose rate limiting

**File:** `config/phase1.init.conf:119-139`
**Issue:** `WafConf.limit_map` carries
`[JsonProperty(ObjectCreationHandling = Replace)]` (`Shared/Models/AppConf/WafConf.cs:21`),
so the two-entry config list **replaces** the `CoreInit` defaults
(`^/rch/` 10/1s + `.*` 50/1s, `Shared/CoreInit.cs:358-362`) instead of merging. At runtime
module `ModInit`s only *prepend* their own narrow patterns
(e.g. TelegramAuth injects `^/tg/auth`, `Modules/Community/TelegramAuth/ModInit.cs:62-82`;
nothing re-adds `.*`). Any path matching neither an injected rule nor the two config
patterns falls through `MapLimited` to `new("default", limit_req)` (`WAF.cs:330-346), and
since the config never sets top-level `limit_req` (defaults to `0`), the
`_limit?.map?.limit > 0` guard (`WAF.cs:312`) skips throttling entirely. Net effect:
`/`, `/sisi`, `/proxy/*`, static assets, `/online.js`, and the whole `/api/tg/*` notify API
(Tg-notify.bot `ModInit.cs` injects **zero** WAF rules — verified by grep) are unthrottled
from non-local IPs. For a Hardening phase this silently narrows the WAF below its
out-of-box posture.
**Fix:** restore a catch-all as the last entry (order matters — first match wins,
`WAF.cs:334-341`), and consider an explicit global floor:

```json
"WAF": {
  "enable": true,
  "bruteForceProtection": true,
  "limit_req": 50,
  "whiteIps": [],
  "limit_map": [
    { "pattern": "^/lite/", "map": { "limit": 10, "second": 1 } },
    { "pattern": "^/(externalids|lifeevents)", "map": { "limit": 10, "second": 1 } },
    { "pattern": ".*", "map": { "limit": 50, "second": 1 } }
  ]
}
```

Note: `limit_req` alone is sufficient as a backstop (it is the `MapLimited` fallback), the
explicit `.*` entry just makes the floor visible/greppable.

### WR-02: `PARITY_OK` check passes on empty == empty and placeholder == placeholder

**File:** `SECRETS-GUIDE.md:191-195`
**Issue:** The parity gate

```bash
test "$(python3 -c "...print(c['TelegramAuth']['mutations_api_secret'])")" \
   = "$(python3 -c "...print(c['TelegramAuthBot']['mutations_api_secret'])")" \
  && echo PARITY_OK
```

asserts equality but not non-emptiness or non-placeholder-ness, while the guide's own
constraint (line 175, D-04 context) demands the secret be *nonzero* in prod. Proven:
`test "" = "" && echo PARITY_OK` prints `PARITY_OK` (verified live), and an operator who
forgets rotation gets a green `PARITY_OK` on two identical `GENERATE_A_LONG_RANDOM_SECRET`
literals. A false-green here ships a dead admin round-trip (`401`-style refusal, guide
line 65-66) with operator confidence it was verified.
**Fix:** assert non-empty and reject known placeholder infixes:

```bash
a="$(python3 -c "import json;c=json.load(open('lampac-docker/config/init.conf'));print(c['TelegramAuth']['mutations_api_secret'])")"
b="$(python3 -c "import json;c=json.load(open('lampac-docker/config/init.conf'));print(c['TelegramAuthBot']['mutations_api_secret'])")"
test -n "$a" && test "$a" = "$b" \
  && case "$a" in *GENERATE_*|*PASTE_YOUR*|*<*|*) false;; *) echo PARITY_OK;; esac
```

## Info

### IN-01: Malformed table in section 3 (2-col header, 3-col row, wrong header label)

**File:** `SECRETS-GUIDE.md:128-130`
**Issue:** The Trakt summary table declares two columns
(`| Где взять | Куда проверить |` + 2-col separator) but the data row has three cells,
so renderers split it unpredictably. The header also breaks the file's own convention —
every other table uses `Где взять | Куда положить | Как проверить`; here it is
`Куда проверить`, dropping the `Как проверить` column the row content clearly contains.
**Fix:**

```markdown
| Где взять | Куда положить | Как проверить |
|-----------|----------------|---------------|
| Trakt API apps (может оставаться пустым) | `lampac-docker/config/init.conf`: `TelegramBot.trakt_client_id`, ТОЛЬКО runtime | Уведомления о сериях приходят (через Trakt или TMDB-фоллбэк); пустое значение — не ошибка |
```

### IN-02: Round-trip step endorses the live secret on the shell command line

**File:** `SECRETS-GUIDE.md:183-186`, `SECRETS-GUIDE.md:352`
**Issue:** `curl -H "X-TelegramAuth-Mutations-Secret: <секрет...>"` puts the highest-value
static secret in `argv` (visible in `ps`, persisted in `~/.bash_history`), and line 352
blesses it — "(секрет в команде shell, не в файле)". For a guide whose headline rule is
secret hygiene, the one live-secret invocation should not be the leakiest pattern in the
file. The parity check right below it (lines 191-195) already demonstrates the
"verify without printing" ethos; the curl step contradicts it.
**Fix:** read the secret without echo/history, e.g.

```bash
read -rs MUT_SECRET < /dev/tty && curl -fsS -H "X-TelegramAuth-Mutations-Secret: $MUT_SECRET" \
  http://localhost:9118/tg/auth/admin/users; unset MUT_SECRET
```

(run with `HISTCONTROL=ignorespace` / a leading space), or pass the header via a
`0600` temp file and `--header @file` where curl supports it.

### IN-03: VPS `KnownProxies` step has no key path, shape, or default-note

**File:** `SECRETS-GUIDE.md:346-347`
**Issue:** Step 2 says "настройте `KnownProxies` так, чтобы reverse-proxy считался
доверенным", but never gives the top-level key, the element shape
(`[{ "ip": "…", "prefixLength": N }]`), or the fact that RFC1918 ranges
(`10/8`, `172.16/12`, `192.168/16`, `169.254/16`) are already trusted by default
(`Shared/CoreInit.cs:466-472`). An operator behind a non-RFC1918 egress (the exact VPS
case this section targets) cannot act on the step as written, and a silently-ignored
`X-Forwarded-For` makes the step-5 burst test inconclusive for the wrong reason.
**Fix:** add the key path + one example line:

```json
"KnownProxies": [{ "ip": "10.0.0.0", "prefixLength": 8 }, { "ip": "<IP_вашего_VPS>", "prefixLength": 32 }]
```

### IN-04: Index-guard hides untracked files that `git add -A` would sweep in

**File:** `SECRETS-GUIDE.md:328`
**Issue:** `git status --short | grep -v "^??"` filters out untracked files, but those are
precisely the files a later `git add -A` would promote into the index — including a
misplaced `init.conf` copy with real tokens. The guard proves "index is clean" while
blinding itself to the staging area's main secret-ingress path.
**Fix:** drop the filter (`git status --short`) and rely on the existing
`lampac-docker/`-absent assertion (line 331) plus `git check-ignore lampac-docker/config/init.conf`.

### IN-05: No warning against `ipsAllow`, the known no-op enforcement hole

**File:** `SECRETS-GUIDE.md` (VPS section), `config/phase1.init.conf:119-139`
**Issue:** The config correctly avoids `ipsAllow` (dodging the `ipsDeny = …` misassignment
at `WAF.cs:108`, confirmed as ground truth), but neither the config (no comment — JSON
allows none, acknowledged) nor the guide tells future operators *why* the WAF section
uses `whiteIps`-shaped allowlisting instead. The next person hardening this file will
reach for the intuitively-named `ipsAllow` key and get CIDR allowlisting that silently
does nothing — a fail-open trap sitting one edit away. The guide already cites
`WAF.cs:148–156` line ranges elsewhere (line 340-341); one sentence would close this.
**Fix:** append to the VPS section (or the rotation notes):

```markdown
> ⚠️ Не используйте `WAF.ipsAllow`: из-за ошибки `WAF.cs:108` (`ipsDeny = …` вместо
> `ipsAllow = …`) allow-лист CIDR не применяется. Для точечных исключений используйте
> `WAF.whiteIps` (точное совпадение IP, `WAF.cs:152`).
```

Also noted, no action required: `TelegramAuth.limit_map` in the tracked config
(`^/tg/auth` 25/1s, `phase1.init.conf:77-85`) is 5× looser than the module code default
(5/1s, `Modules/Community/TelegramAuth/ModInit.cs:47`; config wins via Replace-merge).
Not filed as a finding — value choice, not defect — but the rationale (usability vs
OTP-brute-force surface) deserves one line in the guide if 25/1s is intentional.

---

_Reviewed: 2026-09-19T00:00:00Z_
_Reviewer: the agent (gsd-code-reviewer)_
_Depth: standard_
