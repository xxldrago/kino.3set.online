# Phase 2: Dual Auth (accsdb + Telegram) - Pattern Map

**Mapped:** 2026-09-19
**Files analyzed:** 5 (1 config extension + 2 mods/ overlays + 1 runtime sync copy + 1 probe set)
**Analogs found:** 4 / 5

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `config/phase1.init.conf` (extend: accsdb + TelegramAuth + TelegramAuthBot + LampaWeb gate; SkipModules 13→11) | config | file-I/O | `config/phase1.init.conf` itself (tracked) over `config/base.conf` underlay | exact |
| `mods/TelegramAuth/` (verbatim copy, manifest `enable:true`) | module overlay | file-I/O | `mods/AdminPanel/manifest.json` (tracked) + `mods/Music/manifest.json` (tracked) | exact |
| `mods/TelegramAuthBot/` (verbatim copy incl. `references/`, manifest `enable:true`) | module overlay | file-I/O | `mods/Music/manifest.json` (tracked, has `references` key) | exact |
| `lampac-docker/config/init.conf` (gitignored runtime sync copy) | config | file-I/O | Phase 1 sync pattern (`SKELETON.md` source-of-truth row) | exact |
| Verification probes (curl set: gate + status + admin + block/allow) | utility (verification) | request-response | none in repo (no `scripts/` dir — same as Phase 1) | no analog |

**Provenance / tracked-source gate:** git-TRACKED analogs used below are `config/phase1.init.conf`, `docker-compose.override.yaml`, `mods/Music/manifest.json`, `mods/AdminPanel/manifest.json`, and `.planning` Phase 1 artifacts (verified via `git ls-files`). The Lampac upstream sources (`Modules/`, `Core/`, `Shared/`, `config/base.conf`, `config/example.init.conf`) exist in the working tree but are UNTRACKED (`git status` shows them as `??`) — they are working-tree originals, not gitignored sync mirrors (`git check-ignore` returns nothing for them). Their excerpts below are field-level truth already verified verbatim in `02-RESEARCH.md`; the planner copies section shapes from the `init.merge.example.json` templates and the code excerpts quoted here, and the executor reads the working-tree files at plan time. No mirror paths are emitted.

## Pattern Assignments

### `config/phase1.init.conf` (config, file-I/O) — MODIFY

**Analog:** itself + `config/base.conf` underlay (lines 9-56) + Phase 1 full-explicit pattern (`01-PATTERNS.md`)

**Underlay being overridden** (`config/base.conf`, lines 9-56):
```json
"LampaWeb": {
  "initPlugins": {
    "pirate_store": true,
    "jacred": true,
    "tmdbProxy": true,
    "cubProxy": true,
    "online": true,
    "sisi": true,
    "torrserver": true,
    "timecode": true
  }
},
"BaseModule": {
  "ValidateRequest": false,
  "ValidateIdentity": false,
  "BlockedBots": false,
  "LoadModules": [".*"],
  "SkipModules": [
    "Catalog", "Tracks", "Transcoding", "WebLog", "CacheMedia",
    "ForkPlayerXML", "MsxNative", "Potok",
    "TelegramAuth", "TelegramAuthBot"
  ],
  ...
},
"accsdb": {
  "enable": false
},
```

**Merge semantics to respect** (`Shared/Services/Module/ModuleInvoke.cs`, lines 74-92 + 243-259):
```csharp
conf = JsonConvert.DeserializeObject<T>(basefile, ...);   // base.conf UNDER
JsonConvert.PopulateObject(initfile, conf, ...);           // init.conf OVER
```
```csharp
// Replace or add
target[prop.Name] = prop.Value.DeepClone();
```
Rules: nested objects merge recursively, but **arrays REPLACE wholesale** — the extended `SkipModules` must carry the full 11-name list forward (`["Catalog","DLNA","JacRed","TorrServer","Tracks","Transcoding","WebLog","CacheMedia","ForkPlayerXML","MsxNative","Potok"]`), never just the delta. `LoadModules: [".*"]` must stay verbatim (omit = zero modules, silent).

**`accsdb` section shape** — fields from `Shared/Models/AppConf/AccsConf.cs` (lines 9-41), row shape from `Shared/Models/Base/AccsUser.cs` (lines 3-23):
```csharp
public bool enable { get; set; }
public string shared_passwd { get; set; }   // OMIT in Phase 2 (self-registration trap, see Shared Patterns)
// ... whitepattern, white_uids, *_hour limits, *Mesage strings ...
public Dictionary<string, DateTime> accounts { get; set; } = new ...;   // NOT used (D-01: users[] only)
public ConcurrentBag<AccsUser> users { get; set; } = new ...;           // D-01 target
```
```csharp
public string id { get; set; }
public List<string> ids { get; set; } = new List<string>();
public bool IsPasswd { get; set; }
public DateTime expires { get; set; }   // per-user expiry — the reason D-01 chose users[] over accounts
public int group { get; set; }
public bool bypass_accsdb { get; set; }
public bool ban { get; set; }
public string ban_msg { get; set; }
public string comment { get; set; }
public Dictionary<string, object> @params { get; set; }
```
Lookup is case/whitespace-insensitive over `id` + `ids`, bound from `?token=`/`?account_email=`/`?uid=`/`?box_mac=` (`AccsConf.cs` lines 110-131). Planner writes exactly two rows: one valid (`expires` future), one expired (`expires` past, proves the `expiresMesage` block path). Omit `shared_passwd`.

**`TelegramAuth` section shape** — copy `Modules/Community/TelegramAuth/init.merge.example.json` verbatim (all 28 lines), swapping only the owner placeholder:
```json
"TelegramAuth": {
  "enable": true,
  "data_dir": "database/tgauth",
  "legacy_import_path": "database/legacy_tgauth",
  "enable_import": true,
  "enable_cleanup": true,
  "mutations_api_secret": "GENERATE_A_LONG_RANDOM_SECRET",
  "owner_telegram_ids": [123456789],
  "auto_provision_users": false,
  "auto_provision_role": "user",
  "auto_provision_lang": "ru",
  "auto_provision_expires_days": 0,
  "auto_provision_activate_immediately": false,
  "accsdb_sync_group_admin": 100,
  "accsdb_sync_group_user": 0,
  "max_active_devices_per_user": 5,
  "limit_map": [{ "pattern": "^/tg/auth", "map": { "limit": 25, "second": 1 } }]
}
```
Defaults it overrides live in `Modules/Community/TelegramAuth/ModInit.cs` (lines 28-49) — note the code default `limit_map` is stricter (`limit: 5, second: 1`, line 47); the example's 25/1s is the documented override. `owner_telegram_ids` seeds an `admin` row at startup (`EnsureOwnerUsersAtStartup`, `ModInit.cs` line 56).

**`TelegramAuthBot` section shape** — copy `Modules/Community/TelegramAuthBot/init.merge.example.json` verbatim (all 13 lines); secret MUST be byte-identical to TelegramAuth's (D-03):
```json
"TelegramAuthBot": {
  "enable": true,
  "bot_token": "PASTE_YOUR_TELEGRAM_BOT_TOKEN_HERE",
  "lampac_base_url": "http://127.0.0.1:9118",
  "request_timeout_sec": 10,
  "service_display_name": "Lampac NextGen Bot",
  "mutations_api_secret": "GENERATE_A_LONG_RANDOM_SECRET",
  "admin_chat_ids": [],
  "owner_telegram_ids": [],
  "notify_admins_on_pending_provision": true
}
```
`lampac_base_url` stays loopback — the bot runs in-process (`TelegramAuthBotHostedService.cs` line 42).

**`LampaWeb.telegramAuthGate` shape** — from `Modules/LampaWeb/Models/TelegramAuthGateConf.cs` (all 8 lines) + canonical JSON in `Modules/Community/README.md` (lines 60-71):
```csharp
namespace LampaWeb;
public class TelegramAuthGateConf
{
    public bool enabled { get; set; }
    public string botUsername { get; set; }
    public string serviceName { get; set; }
}
```
```json
"LampaWeb": {
  "telegramAuthGate": {
    "enabled": true,
    "botUsername": "kino3set_bot",
    "serviceName": "Lampac NextGen Bot"
  }
}
```
`LampaWeb.ModuleConf.telegramAuthGate` is always non-null (`= new()`, `ModuleConf.cs:28`) — only the three fields need writing. `botUsername` bare, no `@` (substitution is `JavaScriptStringEncode` only, `ApiController.cs:899`). NO `customPlugins` entry for the gate script (double-poll trap).

---

### `mods/TelegramAuth/` (module overlay, file-I/O) — NEW

**Analog:** `mods/AdminPanel/manifest.json` (tracked, all 9 lines) — same tree-shape class (explicit `tree`, no `references`)

**Source manifest** (`Modules/Community/TelegramAuth/manifest.json`, working tree, all 10 lines):
```json
{
  "enable": false,
  "dynamic": true,
  "tree": [
    "Controllers",
    "Models",
    "Services",
    "ModInit.cs"
  ]
}
```

**Target pattern** (`mods/AdminPanel/manifest.json`, tracked, lines 1-9):
```json
{
  "enable": true,
  "dynamic": true,
  "tree": [
    "AdminPanelController.cs",
    "ConfigSectionGroups.cs",
    "ModInit.cs"
  ]
}
```

**What to copy:** `cp -R Modules/Community/TelegramAuth mods/TelegramAuth`, flip exactly one field in the `mods/` copy: `"enable": false → true`. Keep `tree` byte-identical (directory entries `Controllers`/`Models`/`Services` + `ModInit.cs` — do NOT expand to file lists). Never touch the built-in source. Assert via `grep '"enable"' mods/TelegramAuth/manifest.json` before `up` (Phase 1 Pitfall 4 pattern). Whole-dir `./mods:/lampac/mods` mount already covers the new dir — no compose edit (`docker-compose.override.yaml` lines 8-11, tracked).

---

### `mods/TelegramAuthBot/` (module overlay, file-I/O) — NEW

**Analog:** `mods/Music/manifest.json` (tracked, all 17 lines) — the Phase 1 copy that also carries a `references` key

**Source manifest** (`Modules/Community/TelegramAuthBot/manifest.json`, working tree, all 13 lines):
```json
{
  "enable": false,
  "dynamic": true,
  "references": [
    "references/"
  ],
  "tree": [
    "Models",
    "Services",
    "GlobalUsings.cs",
    "ModInit.cs"
  ]
}
```

**Target pattern** (`mods/Music/manifest.json`, tracked, lines 1-17):
```json
{
  "enable": true,
  "dynamic": true,
  "references": [
    "YoutubeExplode"
  ],
  "tree": [
    "Controllers",
    "Models",
    "Providers",
    "SQL",
    "Services",
    "GlobalUsings.cs",
    "ModInit.cs",
    "ModuleConf.cs"
  ]
}
```

**What to copy:** `cp -R Modules/Community/TelegramAuthBot mods/TelegramAuthBot` (MUST include `references/` — verified on disk it contains the vendored `Telegram.Bot.dll`; no NuGet, no package refs), flip `"enable": false → true` only. Same mount/assert rules as `mods/TelegramAuth` above.

---

### `lampac-docker/config/init.conf` (config, file-I/O) — SYNC COPY

**Analog:** Phase 1 source-of-truth pattern (`SKELETON.md` Architectural Decisions row 1, tracked)

**Pattern:**
> Versioned `config/phase1.init.conf` (full-explicit JSON) plus sync step to gitignored `lampac-docker/config/init.conf`

**What to copy:** after editing the versioned source, `mkdir -p lampac-docker/config && cp config/phase1.init.conf lampac-docker/config/init.conf` (Phase 1 proven step). Then `down+up` (never bare `restart` — stale-cache rule). `lampac-docker/` is gitignored; never committed.

---

### Verification probes (utility, request-response) — NO ANALOG

No `scripts/` dir exists in the repo (same finding as Phase 1). Planner inlines the RESEARCH.md probe set in PLAN.md verify steps (see Shared Patterns → Verification below).

---

## Shared Patterns

### Atomic force-enable (TelegramAuth ⇒ accsdb)
**Source:** `Modules/Community/TelegramAuth/ModInit.cs` (working tree, lines 51-52)
**Apply to:** config extension + verification (AUTH-01…04 are one atomic unit)
```csharp
if (CoreInit.conf != null && conf.enable)
    CoreInit.conf.accsdb.enable = true;
```
There is no supported "TelegramAuth without accsdb" state — plan, ship, and verify them together (D-06). Code default `enable = false` (`ModInit.cs:30`) plus base `accsdb.enable: false` (`base.conf:54-56`) is why all four sections must land in one pass.

### Gate triple-AND + silent fallback
**Source:** `Modules/LampaWeb/Controllers/ApiController.cs` (working tree, lines 716-735)
**Apply to:** gate section + AUTH-03 probe (assert served bytes, never config review alone)
```csharp
if (CoreInit.conf.accsdb.enable)
{
    string script;
    var gate = ModInit.conf.telegramAuthGate;
    if (gate != null && gate.enabled && !string.IsNullOrWhiteSpace(gate.botUsername))
    {
        script = TelegramGateJs();
    }
    else
    {
        if (gate != null && gate.enabled && string.IsNullOrWhiteSpace(gate.botUsername))
            Console.WriteLine("LampaWeb.telegramAuthGate: enabled=true, но botUsername пустой — откат на deny.js (гейт без имени бота неавторизуем).");

        script = FileCache.ReadAllText($"{ModInit.modpath}/plugins/deny.js", "deny.js");
        ...
        if (script.Contains("{cubMesage}"))
            script = script.Replace("{cubMesage}", CoreInit.conf.accsdb.authMesage);
    }
    sb = sb.Replace("{deny}", script);
}
```
Gate substitution (`ApiController.cs` lines 892-906):
```csharp
private string TelegramGateJs()
{
    var g = ModInit.conf.telegramAuthGate;
    string raw = FileCache.ReadAllText($"{ModInit.modpath}/plugins/telegram_auth_gate.js", "telegram_auth_gate.js");
    ...
    string bot = HttpUtility.JavaScriptStringEncode(g?.botUsername ?? string.Empty);
    string svc = HttpUtility.JavaScriptStringEncode(g?.serviceName ?? string.Empty);
    return raw
        .Replace("{botUsername}", bot)
        .Replace("{serviceName}", svc);
}
```
`LamInit` carries `[Staticache(20, always: true)]` (`ApiController.cs:684-686`) — after `up`, wait >20s before the gate assertion.

### Accsdb bypass order + block JSON
**Source:** `Core/Middlewares/Accsdb.cs` (working tree, lines 97-120 + 186-193)
**Apply to:** AUTH-01/AUTH-03 probes (why anonymous fetches work with accsdb ON)
```csharp
if (CoreInit.conf.accsdb.enable)
{
    var accsdb = CoreInit.conf.accsdb;
    if (requestInfo.IsLocalRequest || requestInfo.IsAnonymousRequest)
        return _next(httpContext);
    if (path.StartsWith("/proxy", StringComparison.OrdinalIgnoreCase))
        return _next(httpContext);
    if (!string.IsNullOrEmpty(accsdb.whitepattern) && Regex.IsMatch(...))
    { requestInfo.IsAnonymousRequest = true; return _next(httpContext); }
    if (requestInfo.user_uid != null && accsdb.white_uids != null && accsdb.white_uids.Contains(requestInfo.user_uid))
        return _next(httpContext);
    ...
    if (user?.bypass_accsdb == true)
        return _next(httpContext);
    ...
    return httpContext.Response.WriteAsJsonAsync(new
    {
        accsdb = true,
        msg,
        denymsg,
        user
    });
}
```
Expiry is the block trigger for the placeholder row: `now > user.expires` → `expiresMesage` path (`Accsdb.cs:158-164, 176-182`). `/lampainit.js` (`[AllowAnonymous]`, `ApiController.cs:684`) and all `/tg/auth/*` actions (per-action `[AllowAnonymous]`, e.g. `TelegramAuthController.cs:32-34`) pass through — D-06 probes rely on this.

### Secret-gated mutations (cookie-or-secret, timing-safe)
**Source:** `Modules/Community/TelegramAuth/Controllers/TelegramAuthController.cs` (working tree, lines 22 + 461-493)
**Apply to:** AUTH-04 admin round-trip (header name + 401 semantics)
```csharp
public const string MutationsSecretHeaderName = "X-TelegramAuth-Mutations-Secret";
...
bool HasConfiguredMutationsSecret() =>
    !string.IsNullOrEmpty(ModInit.conf.mutations_api_secret?.Trim());

bool HasMutationAccess()
{
    if (Request.Cookies.TryGetValue("accspasswd", out var passwd)
        && SecretEquals(passwd, CoreInit.rootPasswd))
        return true;
    var expected = ModInit.conf.mutations_api_secret?.Trim();
    if (string.IsNullOrEmpty(expected)
        || !Request.Headers.TryGetValue(MutationsSecretHeaderName, out var supplied))
        return false;
    return SecretEquals(supplied.ToString().Trim(), expected);
}

static bool SecretEquals(string? supplied, string? expected)
{
    ...
    return CryptographicOperations.FixedTimeEquals(
        Encoding.UTF8.GetBytes(supplied),
        Encoding.UTF8.GetBytes(expected));
}
ContentResult MutationUnauthorized() => JsonError(401, "unauthorized");
```
Empty secret disables the header path entirely (cookie-only admin); `bind/complete` requires the secret only when one is configured (line 83). Hence D-03: identical non-empty placeholder in BOTH sections, verified with the header round-trip.

### Placeholder-token dead bot (healthy-looking)
**Source:** `Modules/Community/TelegramAuthBot/Services/TelegramAuthBotHostedService.cs` (working tree, lines 31-40)
**Apply to:** scoping verification (live bot leg is manual-only until Phase 4)
```csharp
var conf = ModInit.conf;
if (!conf.enable || string.IsNullOrWhiteSpace(conf.bot_token))
{
    var msg = "TelegramAuthBot: отключён (enable=false или пустой bot_token); long polling не запущен.";
    Console.WriteLine(msg);
    TelegramAuthBotSerilog.Log.Information("{Message}", msg);
    return;
}
```
Invalid token fails at `GetMe` and returns (lines 46-58); absence of the `@... — Telegram API OK` line (line 49) is the expected Phase 2 signature, not a failure.

### Dual-gate module loading (mods-shadows-module) — Phase 1 reuse
**Source:** `01-PATTERNS.md` Shared Patterns (dual-gate) + `docker-compose.override.yaml` (tracked, lines 5-11)
**Apply to:** both `mods/` copies + 11-name `SkipModules`
```yaml
services:
  lampac:
    image: ghcr.io/lampac-nextgen/lampac:1.55.5
    volumes:
      - ./lampac-docker/config/passwd:/lampac/passwd
      - ./lampac-docker/config/init.conf:/lampac/init.conf
      - ./mods:/lampac/mods
```
Rules (Phase 1 proven): module serves traffic only when absent from effective `SkipModules` AND manifest `enable:true`; `mods` scans first so the overlay shadows the built-in; directory names must equal module names exactly (`TelegramAuth`, `TelegramAuthBot`); no compose edit needed for new copies.

### Verification probe sequence (no code analog — from RESEARCH.md Code Examples)
**Apply to:** inline PLAN.md verify steps
```bash
# Liveness (Phase 1 proven):
docker info && curl -fsS http://localhost:9118/online.js | grep -o "name: '[^']*'" && curl -fsS "http://localhost:9118/version?type=hash"
# AUTH-03 gate (anonymous; Staticache 20s — wait after up):
curl -fsS http://localhost:9118/lampainit.js | grep -o "kino3set_bot"
# AUTH-02 status round-trip (open read):
curl -fsS "http://localhost:9118/tg/auth/status?uid=probe-device-uid"
# AUTH-04 admin round-trip (secret header):
curl -fsS -H "X-TelegramAuth-Mutations-Secret: GENERATE_A_LONG_RANDOM_SECRET" http://localhost:9118/tg/auth/admin/users
# AUTH-01 block proof (unknown uid on non-anonymous route → {"accsdb":true,...}):
curl -fsS "http://localhost:9118/lite/events?uid=no-such-user" | grep -o '"accsdb":true'
# AUTH-01 allow proof (placeholder uid passes the middleware):
curl -fsS "http://localhost:9118/lite/events?uid=owner-placeholder" | grep -vq '"accsdb":true'
# Secrets hygiene gate (before verify-work):
grep -rn "PASTE_YOUR_TELEGRAM_BOT_TOKEN_HERE\|GENERATE_A_LONG_RANDOM_SECRET" config/phase1.init.conf
```

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| Verification probes (inline curl set) | utility | request-response | No `scripts/` dir or probe-script convention in repo; planner inlines the RESEARCH.md probe sequence (same as Phase 1) |

## Metadata

**Analog search scope:** repo root (`config/`, `docker-compose.override.yaml`, `mods/` tracked copies, `.planning` Phase 1 artifacts); working-tree field truth (`Modules/Community/TelegramAuth|TelegramAuthBot`, `Modules/LampaWeb`, `Core/Middlewares/Accsdb.cs`, `Shared/Models/AppConf/AccsConf.cs`, `Shared/Models/Base/AccsUser.cs`, `Shared/Services/Module/ModuleInvoke.cs`, `config/base.conf`); `Grep` for gate/secret/bypass line numbers; `ls` for `references/` contents
**Files scanned:** ~16 (1 tracked conf, 1 override, 3 tracked manifests, 2 example templates, 2 source manifests, `ModInit.cs` ×2, `HostedService`, `ApiController.cs` §gate ×2, `Accsdb.cs`, `AccsConf.cs`, `AccsUser.cs`, `ModuleInvoke.cs`, `TelegramAuthController.cs`, `TelegramAuthGateConf.cs`, `ModuleConf.cs`, `Community/README.md`, `base.conf`, `SKELETON.md`, `01-PATTERNS.md`)
**Pattern extraction date:** 2026-09-19
