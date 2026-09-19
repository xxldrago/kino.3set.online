# Phase 4: Hardening + Secrets Guide - Pattern Map

**Mapped:** 2026-09-19
**Files analyzed:** 5 (1 config append + 1 new guide + 1 conditional code fix + 1 runtime sync + 1 probe set; no mods/ changes)
**Analogs found:** 4 / 5

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `config/phase1.init.conf` (APPEND: `WAF` section; `limit_map` array-REPLACE awareness) | config | file-I/O | itself (tracked) over `config/base.conf` underlay | exact |
| `SECRETS-GUIDE.md` (NEW, repo root; six secrets + rotation + checklist) | docs (guide) | file-I/O | `Modules/Tg-notify.bot/README.md` structure + `docker-compose.yaml` header passwd step | role-match |
| `Core/Middlewares/WAF.cs:108` (CONDITIONAL one-line fix `ipsDeny`→`ipsAllow`; else `whiteIps` workaround) | middleware | request-response | itself `ipsDeny` block (lines 50-81) as the correct template | exact |
| `lampac-docker/config/init.conf` + `passwd` (gitignored runtime ONLY for real-token exit-gate re-probe) | config | file-I/O | Phase 1/2 sync pattern (`docker-compose.override.yaml` mounts) | exact |
| Verification probes (hostile-request smoke: 403/429 + `/admin*` anonymous + placeholders-only grep) | utility (verification) | request-response | none in repo (no `scripts/` dir — same as Phases 1-3) | no analog |

**Provenance / tracked-source gate:** git-TRACKED analogs used below are `config/phase1.init.conf`, `docker-compose.override.yaml`, `mods/AdminPanel/manifest.json`, `mods/AdminPanel/AdminPanelController.cs`, and `.planning` Phase 1-3 artifacts (verified via `git ls-files`: only `config/phase1.init.conf` + `.planning/**` + `docker-compose.override.yaml` + `mods/**` are tracked; `lampac-docker/config/init.conf` is gitignored per `.gitignore:365`). The Lampac upstream sources (`Core/Middlewares/WAF.cs`, `Core/Middlewares/Accsdb.cs`, `Core/Startup.cs`, `Shared/Models/AppConf/WafConf.cs`, `Shared/Models/AppConf/AccsConf.cs`, `Modules/*`, `config/base.conf`, `config/example.init.conf`, `docker-compose.yaml`, `docs/configuration/security.mdx`) exist in the working tree but are UNTRACKED (`??` in `git status`; `git check-ignore` returns nothing for them) — they are working-tree originals, not gitignored sync mirrors, same situation as 02-PATTERNS.md / 03-PATTERNS.md. Their excerpts below are field-level truth already named in `04-CONTEXT.md` canonical references; the planner copies shapes from the excerpts quoted here, and the executor reads the working-tree files at plan time. No mirror paths are emitted. Real-token runtime files (`lampac-docker/`) are NEVER committed.

## Pattern Assignments

### `config/phase1.init.conf` (config, file-I/O) — MODIFY (append WAF, never rewrite)

**Analog:** itself (current 119 lines: `listen` + `BaseModule` + `chromium` + `openstat` + `online` + `sisi` + `accsdb` + `TelegramAuth` + `TelegramAuthBot` + `LampaWeb` + `TelegramBot`) over `config/base.conf` underlay (lines 54-59).

**Underlay being overridden** (`config/base.conf`, working tree, lines 54-59):
```json
"accsdb": {
  "enable": false
},
"WAF": {
  "enable": false
},
```

**WAF section shape** — field inventory from `Shared/Models/AppConf/WafConf.cs` (working tree, lines 5-40):
```csharp
public class WafConf
{
    public bool enable { get; set; }
    public WafDisabled disabled { get; set; }
    public bool allowExternalIpAccessToLocalRequest { get; set; }
    public bool bypassLocalIP { get; set; }
    public bool bruteForceProtection { get; set; }
    public List<string> whiteIps { get; set; }
    public int limit_req { get; set; }
    [JsonProperty("limit_map", ObjectCreationHandling = ObjectCreationHandling.Replace, ...)]
    public List<WafLimitRootMap> limit_map { get; set; }
    public List<string> ipsDeny { get; set; }
    public List<string> ipsAllow { get; set; }   // BUG: no-op until WAF.cs:108 fixed — do NOT rely on it
    public List<string> countryDeny { get; set; }
    public List<string> countryAllow { get; set; }
    public List<WafAsnRange> asnsDeny { get; set; }
    public List<long> asnDeny { get; set; }
    public List<long> asnAllow { get; set; }
    [JsonProperty("headersDeny", ObjectCreationHandling = ObjectCreationHandling.Replace, ...)]
    public Dictionary<string, string> headersDeny { get; set; }
}
```

**Canonical WAF JSON to copy** (`docs/configuration/security.mdx`, working tree, lines 16-29):
```jsonc
{
  "WAF": {
    "enable": true,
    "countryAllow": ["RU", "UA", "BY"],
    "whiteIps": ["192.168.1.0/24"],
    "bruteForceProtection": true,
    "limit_map": [
      { "pattern": "^/lite/", "map": { "limit": 10, "second": 1 } },
      { "pattern": "^/(externalids|lifeevents)", "map": { "limit": 10, "second": 1 } }
    ]
  }
}
```
Notes for planner: `whiteIps` supports CIDR per the `<Tip>` on lines 41-43 (`"192.168.1.0/24"` whole-subnet example). `limit_map` rule shape is `{pattern|path, map:{limit, second, pathId?, queryIds?}}` (`WafConf.cs` lines 69-95). Module-injected rules (`^/tg/auth` 25/1s from `Modules/Community/TelegramAuth/ModInit.cs:45-48`, `^/lite/mirage/trans/` etc.) are PREPENDED at load via `Insert(0, …)` (`Modules/TorrServer/ModInit.cs:45-46`, `Modules/Community/TelegramAuth/ModInit.cs:79-81` with dedup by exact `pattern`), so the Phase 4 `limit_map` in init.conf must NOT duplicate `^/tg/auth` — and `limit_map` arrays REPLACE wholesale on merge (`[JsonProperty(ObjectCreationHandling.Replace)]`, `WafConf.cs:21`), same trap as `SkipModules`: carry any needed entries fully, never a delta.

**Merge + sync pattern** (02-PATTERNS.md lines 56-65, 03-PATTERNS.md line 33): nested objects merge recursively but arrays REPLACE — `target[prop.Name] = prop.Value.DeepClone()`. After editing: `mkdir -p lampac-docker/config && cp config/phase1.init.conf lampac-docker/config/init.conf`, then `down+up` (never bare `restart`). `lampac-docker/` is gitignored; never committed.

---

### `SECRETS-GUIDE.md` (docs guide, file-I/O) — NEW (repo root)

**Analog:** `Modules/Tg-notify.bot/README.md` (working tree, 161 lines) — config-table + troubleshooting structure; `docker-compose.yaml` header (working tree, lines 1-10) — passwd step source of truth.

**Structure to copy** (section order from `Modules/Tg-notify.bot/README.md`):
1. Title + what/why (lines 1-11: one-paragraph purpose, project path, numbered subsystem list)
2. `## Включение` / setup steps (lines 15-22: numbered steps, manifest + init.conf + restart; dead-without-secret warning)
3. `## Конфигурация` JSON block + `| Поле | Назначение |` table (lines 26-53 — every key documented, mandatory marked **Обязателен.**)
4. `## Устранение неполадок` symptom table (model: `Modules/Community/TelegramAuthBot/README.md` lines 74-82, `| Симптом | Что проверить |`)

**Six secrets to cover** (D-02) with verbatim placeholder sources:
```json
// Modules/Community/TelegramAuth/init.merge.example.json, line 8:
"mutations_api_secret": "GENERATE_A_LONG_RANDOM_SECRET",
// Modules/Community/TelegramAuthBot/init.merge.example.json, lines 5+8:
"bot_token": "PASTE_YOUR_TELEGRAM_BOT_TOKEN_HERE",
"mutations_api_secret": "SAME_AS_TelegramAuth.mutations_api_secret",
// Modules/Tg-notify.bot/init.merge.example.json, lines 5-8:
"bot_token": "ВАШ_ТОКЕН_ОТ_BOTFATHER",
"tmdb_api_key": "ВАШ_КЛЮЧ_TMDB",
"trakt_client_id": "",
// + kp_api_key (in Modules/Tg-notify.bot/Models/TelegramBotConf.cs per 03-PATTERNS.md lines 52-70, omitted from example, defaults ""):
// + accsdb logins: config/phase1.init.conf lines 48-60 ("owner-placeholder" / "expired-placeholder" rows)
// + root passwd: NOT in any json — created via passwd file (see below)
```

**Passwd step to quote verbatim** (`docker-compose.yaml`, working tree, lines 4-7):
```
#   1. Create host dirs: mkdir -p lampac-docker/config lampac-docker/plugins
#   2. Copy config: cp config/example.init.conf lampac-docker/config/init.conf
#   3. Root password (one line): printf '%s' 'your_strong_password' > lampac-docker/config/passwd
```

**Per-secret checklist row shape** (D-04): where to get (BotFather / TMDB v3 / Trakt / kinopoiskapiunofficial.tech / `openssl rand -hex 32` for `mutations_api_secret`) → where to put (gitignored runtime `lampac-docker/config/init.conf` + `passwd` ONLY, never tracked) → how to verify (bot `@... — Telegram API OK` log line; TMDB covers appear; `X-TelegramAuth-Mutations-Secret` header round-trip per 02-PATTERNS.md lines 392-403; accsdb allow/block probe pair). Rotation section (D-03) lists every Phase 2-3 placeholder literal (`owner-placeholder`, `expired-placeholder`, `123456:PASTE_YOUR_TELEGRAM_BOT_TOKEN_12345`, `123456:PASTE_YOUR_TGNOTIFY_BOT_TOKEN_12345`, `PASTE_YOUR_TMDB_API_KEY`, `GENERATE_A_LONG_RANDOM_SECRET`) with the no-placeholders-left check:
```bash
grep -rn "PASTE_YOUR\|GENERATE_A_LONG_RANDOM_SECRET\|owner-placeholder\|ВАШ_ТОКЕН\|ВАШ_КЛЮЧ" config/phase1.init.conf SECRETS-GUIDE.md
```
Guide language: repo READMEs are Russian — write SECRETS-GUIDE.md in Russian to match. NEVER print a real secret in the guide — placeholders only.

---

### `Core/Middlewares/WAF.cs:108` (middleware, request-response) — CONDITIONAL MODIFY

**Analog:** itself — the `ipsDeny` block (working tree, lines 50-81) is the correct template the `ipsAllow` block (lines 83-114) must mirror.

**The bug** (`.planning/codebase/CONCERNS.md` lines 7-11; `04-CONTEXT.md` Discretion):
```csharp
#region ipsAllow                                    // WAF.cs:83
if (waf.ipsAllow != null && waf.ipsAllow.Count > 0)
{
    ...
    ipsDeny = ips.ToFrozenSet();                    // WAF.cs:108 — BUG: writes deny set, allow stays null
}
else
{
    ipsAllow = null;                                // WAF.cs:112
}
#endregion
```
Compare the correct line 75 inside `#region ipsDeny`: `ipsDeny = ips.ToFrozenSet();`. One-line fix: line 108 → `ipsAllow = ips.ToFrozenSet();`.

**Workaround if NOT fixing** (CONCERNS.md line 55): `whiteIps` exact-match list (`WAF.cs:116-118` loader, `WAF.cs:152-153` enforcement):
```csharp
whiteIps = waf.whiteIps != null && waf.whiteIps.Count > 0
    ? waf.whiteIps.ToFrozenSet()
    : null;
...
if (whiteIps != null && whiteIps.Contains(requestInfo.IP))
    return _next(httpContext);
```
Planner decision rule (least-invasive that makes hostile smoke pass honestly): if the smoke only needs allow-listing specific test IPs, `whiteIps` suffices with ZERO code change; if the success criteria require CIDR allow-listing (`ipsAllow` is the only CIDR-capable allow path — `whiteIps.Contains` is exact-match on `requestInfo.IP`), take the one-line fix. Either way the smoke MUST assert from a non-local perspective: `WAF.cs:148-156` bypasses everything for `IsLocalRequest`/`IsAnonymousRequest`/`IsLocalIp+bypassLocalIP`, so localhost probes prove nothing — plan the hostile smoke with `KnownProxies`/forwarded-header awareness (CONCERNS.md lines 57-61).

**Error-code pattern for smoke assertions** (`WAF.cs` lines 179-289, 308-322): country/ASN/IP failures → `StatusCode = 403` + `Task.CompletedTask`; rate-limit/brute-force → `429` + plain-text body (`"429 Too Many Requests"`, `"Many devices for IP, set up KnownProxies..."`).

---

### `lampac-docker/config/init.conf` + `passwd` (config, file-I/O) — RUNTIME SYNC ONLY

**Analog:** Phase 1/2 sync pattern + `docker-compose.override.yaml` (tracked, all 11 lines):
```yaml
services:
  lampac:
    image: ghcr.io/lampac-nextgen/lampac:1.55.5
    volumes:
      - ./lampac-docker/config/passwd:/lampac/passwd
      - ./lampac-docker/config/init.conf:/lampac/init.conf
      - ./mods:/lampac/mods
```
**What to copy:** real token enters ONLY here for the exit-gate re-probe (Phase 2 overlay check per `02-UAT.md`; Phase 3 NOTF-01–03 per `03-VERIFICATION.md` Acknowledged Gaps): copy versioned `config/phase1.init.conf` → `lampac-docker/config/init.conf`, substitute the real bot token IN THE RUNTIME COPY ONLY, run deferred re-probes, then ROTATE the token (BotFather `/revoke`) since it touched a local file. Planner must include a pre-commit guard: `git status --short` shows no `lampac-docker/` (gitignored) and `git diff --cached` contains no 35+char token. No compose edit, no new volume, no `mods/` change (CONTEXT: mounts already cover init.conf).

---

### Verification probes (utility, request-response) — NO ANALOG

No `scripts/` dir exists in the repo (same finding as Phases 1-3). Planner inlines the probe set in PLAN.md verify steps (see Shared Patterns → Verification below).

---

## Shared Patterns

### Middleware order (where WAF + auth sit)
**Source:** `Core/Startup.cs` (working tree, lines 700-704) + `Core/Middlewares/Extensions.cs` (working tree, lines 12-45)
```csharp
if (init.WAF.enable)
    app.UseWAF();

app.UseAuthorization();
app.UseAccsdb();
```
Full chain per `Core/README.md:44`: `UseForwardedHeaders` → `UseBaseMod` → `UseModHeaders` → `UseRequestInfo` → `/nws` branch (`UseWAF` + WebSocket) → `UseRouting` → Staticache → `UseModule(first:true)` → `/proxy/` + `/proxyimg` branches → static files → `UseWAF` → `UseAuthorization` → `UseAccsdb` → `UseModule(first:false)` → endpoints. Consequence: WAF sees the request BEFORE accsdb; `/proxy*` never reaches either gate via the branch cut (plus the explicit `Accsdb.cs:104-105` bypass) — hostile smoke must target non-proxy routes (`/lite/events`, `/admin*`, `/api/tg/*`).

### Admin lockdown (passwd cookie gate)
**Source:** `mods/AdminPanel/AdminPanelController.cs` (TRACKED, lines 16-31 — identical to `Modules/` copy) + `Core/Middlewares/Accsdb.cs` (working tree, lines 40-94)
```csharp
[Authorization(redirectUri: "/adminpanel/auth")]
public class AdminPanelController : BaseController
...
[HttpGet]
[AllowAnonymous]
[Route("/adminpanel/auth")]
public ActionResult Auth()   // ONLY this route is anonymous; /adminpanel + /adminpanel/api/* require the cookie
```
```csharp
if (httpContext.Request.Cookies.TryGetValue("accspasswd", out string passwd))
{
    ...
    if (passwd == CoreInit.rootPasswd)
        return _next(httpContext);   // Accsdb.cs:74-75 — plaintext compare, 10-guess/IP counter (lines 62-72)
    ...
}
httpContext.Response.StatusCode = 404;   // Accsdb.cs:92-93 — masked as 404, NOT 401
return Task.CompletedTask;
```
`IsAuthorize` covers `/stats`, `/weblog`, `/admin` prefixes + `[Authorization]` endpoints (lines 41-50). Anonymous `/admin*` probe MUST expect `404` (not 401/403) when unauthenticated; authenticated proof is the `accspasswd` cookie round-trip. Document as known-open anything that stays reachable (known `/proxy*`/local bypasses per CONCERNS.md lines 57-61; `docs/configuration/security.mdx` lines 96-98: AdminPanel/DatabaseEditor/WebLog behind VPN/reverse-proxy even with root password).

### Local/anonymous bypass (smoke-design constraint)
**Source:** `Core/Middlewares/WAF.cs` (working tree, lines 148-156) + `Core/Middlewares/Accsdb.cs` (working tree, lines 101-105)
```csharp
var requestInfo = httpContext.Features.Get<RequestModel>();
if (requestInfo.IsLocalRequest || requestInfo.IsAnonymousRequest)
    return _next(httpContext);          // WAF skipped entirely
...
if (path.StartsWith("/proxy", StringComparison.OrdinalIgnoreCase))
    return _next(httpContext);          // accsdb skipped for /proxy*
```
Planner: hostile smoke is invalid from localhost unless `WAF.allowExternalIpAccessToLocalRequest` semantics are set up with `KnownProxies` so the probe IP is seen as external. Prefer exact-path `limit_map` rules over regex patterns (per-request `Regex.IsMatch` cost, `WAF.cs:328-346`).

### Array-REPLACE merge (config surgery rule)
**Source:** 02-PATTERNS.md lines 56-65 + `Shared/Models/AppConf/WafConf.cs` lines 21, 38 (`ObjectCreationHandling.Replace` on `limit_map`/`headersDeny`)
Planner: when appending the `WAF` section, never assume list-merge — `limit_map`, `headersDeny`, `SkipModules`, `LoadModules` REPLACE wholesale. Verify post-`up` with the running-config endpoint, not by re-reading the file.

### Secrets hygiene (placeholders-only repo)
**Source:** 02-PATTERNS.md Verification (lines 392-409) + `docker-compose.yaml` header passwd step
```bash
# Placeholders-only gate (extend Phase 2 grep with Phase 3-4 literals):
grep -rn "PASTE_YOUR\|GENERATE_A_LONG_RANDOM_SECRET\|owner-placeholder\|expired-placeholder\|ВАШ_ТОКЕН\|ВАШ_КЛЮЧ" config/phase1.init.conf
# Real-token probe pattern (runtime copy ONLY, header name from 02-PATTERNS.md lines 336-360):
curl -fsS -H "X-TelegramAuth-Mutations-Secret: <real-secret-from-runtime-only>" http://localhost:9118/tg/auth/admin/users
```

### Verification probe sequence (no code analog — assembled from CONTEXT + WAF error codes)
**Apply to:** inline PLAN.md verify steps
```bash
# Liveness (Phases 1-3 proven):
docker info && curl -fsS http://localhost:9118/online.js | grep -o "name: '[^']*'"
# WAF on (running config reflects init.conf append):
curl -fsS http://localhost:9118/version | head -c 300
# Hostile smoke (MUST run from non-local perspective; expect 403/429 per WAF.cs):
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:9118/lite/events?uid=no-such-user"   # accsdb block -> {"accsdb":true,...}
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:9118/adminpanel                          # no cookie -> 404 (masked)
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:9118/database-editor                    # no cookie -> 404 (masked)
# Rate-limit proof (burst past limit_map rule -> 429):
for i in $(seq 1 30); do curl -s -o /dev/null -w "%{http_code} " "http://localhost:9118/lite/?x=$i"; done; echo
# Secrets hygiene gate (before verify-work):
grep -rn "PASTE_YOUR\|GENERATE_A_LONG_RANDOM_SECRET\|owner-placeholder\|ВАШ_ТОКЕН\|ВАШ_КЛЮЧ" config/phase1.init.conf
git status --short | grep -v "^??" ; git diff --cached --stat   # no lampac-docker/, no token in index
```

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| Verification probes (inline hostile-smoke curl set) | utility | request-response | No `scripts/` dir or probe-script convention in repo; planner inlines the probe sequence (same as Phases 1-3) |

## Metadata

**Analog search scope:** phase dir (`04-CONTEXT.md`); tracked (`config/phase1.init.conf`, `docker-compose.override.yaml`, `mods/AdminPanel/*`, `.planning` Phase 2-3 PATTERNS); working-tree field truth (`Core/Middlewares/WAF.cs`, `Core/Middlewares/Accsdb.cs`, `Core/Startup.cs`, `Core/Middlewares/Extensions.cs`, `Shared/Models/AppConf/WafConf.cs`, `Shared/Models/AppConf/AccsConf.cs`, `Modules/Community/TelegramAuth{,Bot}/init.merge.example.json`, `Modules/Tg-notify.bot/init.merge.example.json`, `Modules/Tg-notify.bot/README.md`, `Modules/Community/TelegramAuthBot/README.md`, `Modules/Community/TelegramAuth/ModInit.cs`, `Modules/AdminPanel/AdminPanelController.cs`, `config/base.conf`, `docker-compose.yaml`, `docs/configuration/security.mdx`, `.planning/codebase/CONCERNS.md`); `git ls-files` + `git check-ignore` for provenance gate
**Files scanned:** ~20 (1 tracked conf, 1 override, 1 tracked controller + 1 manifest, 3 example templates, 2 module READMEs, WAF.cs, Accsdb.cs, Startup.cs §ordering, Extensions.cs, WafConf.cs, AccsConf.cs, TelegramAuth/ModInit.cs, base.conf, example.init.conf, compose header, security.mdx, CONCERNS.md, 02/03-PATTERNS.md)
**Pattern extraction date:** 2026-09-19
