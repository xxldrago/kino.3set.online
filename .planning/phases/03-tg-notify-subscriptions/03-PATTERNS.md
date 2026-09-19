# Phase 3: Tg-notify Subscriptions - Pattern Map

**Mapped:** 2026-09-19
**Files analyzed:** 4 (1 config append + 1 mods/ overlay + 1 runtime sync copy + 1 probe set; SkipModules is verify-only)
**Analogs found:** 3 / 4

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `config/phase1.init.conf` (APPEND: `TelegramBot` section + `LampaWeb.customPlugins` entry; SkipModules UNCHANGED) | config | file-I/O | itself (tracked) + `config/base.conf` underlay | exact |
| `mods/Tg-notify.bot/` (verbatim copy, manifest `enable:true`) | module overlay | file-I/O | `mods/Music/manifest.json` (tracked, has `references` key) | exact |
| `lampac-docker/config/init.conf` (gitignored runtime sync copy) | config | file-I/O | Phase 1/2 sync pattern | exact |
| Verification probes (curl set: voices + link + status + plugin bytes + log signals) | utility (verification) | request-response | none in repo (no `scripts/` dir — same as Phases 1-2) | no analog |

**Provenance / tracked-source gate:** git-TRACKED analogs used below are `config/phase1.init.conf`, `config/base.conf`, `docker-compose.override.yaml`, `mods/Music/manifest.json`, `docs/modules/tg-notify.mdx`, and `.planning` Phase 1-2 artifacts (verified via `git ls-files`). The Tg-notify upstream sources (`Modules/Tg-notify.bot/*`, `Modules/LampaWeb/*`) exist in the working tree but are UNTRACKED (`git status` shows `?? Modules/Tg-notify.bot/`; `git ls-files` returns 0 rows) — they are working-tree originals, not gitignored sync mirrors (`git check-ignore` returns nothing for them). Same situation as Phase 2's `Modules/Community/*`. Their excerpts below are field-level truth already named in `03-CONTEXT.md` canonical references; the planner copies section shapes from the `init.merge.example.json` template and the code excerpts quoted here, and the executor reads the working-tree files at plan time. No mirror paths are emitted.

## Pattern Assignments

### `config/phase1.init.conf` (config, file-I/O) — MODIFY (append, never rewrite)

**Analog:** itself (current 105 lines: `listen` + `BaseModule` + `chromium` + `openstat` + `online` + `sisi` + `accsdb` + `TelegramAuth` + `TelegramAuthBot` + `LampaWeb.telegramAuthGate`) over `config/base.conf` underlay (lines 1-80).

**SkipModules check — NO CHANGE NEEDED (verify-only):**
```json
// config/phase1.init.conf lines 13-25 (Phase 1+2 effective list, 11 names):
"SkipModules": ["Catalog","DLNA","JacRed","TorrServer","Tracks","Transcoding",
  "WebLog","CacheMedia","ForkPlayerXML","MsxNative","Potok"]
// config/base.conf lines 28-39 (image underlay, 10 names):
"SkipModules": ["Catalog","Tracks","Transcoding","WebLog","CacheMedia",
  "ForkPlayerXML","MsxNative","Potok","TelegramAuth","TelegramAuthBot"]
```
`Tg-notify` (nor `TelegramBot`) appears in NEITHER list, so the module is loadable by default once its manifest says `enable:true`. Contrast with Phase 2, which had to strip `TelegramAuth`/`TelegramAuthBot` from the inherited 10-name underlay. Planner: assert absence with `grep -c "Tg-notify\|TelegramBot" config/phase1.init.conf` (expect 0 before edit) and carry the 11-name array forward byte-identical — arrays REPLACE wholesale on merge (`ModuleInvoke.cs`: `target[prop.Name] = prop.Value.DeepClone()`, per 02-PATTERNS.md lines 56-65). Never append to the array.

**`TelegramBot` section shape** — copy `Modules/Tg-notify.bot/init.merge.example.json` verbatim (all 13 lines), then apply Phase 3 decisions:
```json
// Modules/Tg-notify.bot/init.merge.example.json, lines 1-13 (verbatim source):
{
  "TelegramBot": {
    "enable": true,
    "bot_token": "ВАШ_ТОКЕН_ОТ_BOTFATHER",
    "tmdb_api_key": "ВАШ_КЛЮЧ_TMDB",
    "trakt_client_id": "",
    "lampac_host": "http://127.0.0.1:9118",
    "lampac_token": "",
    "check_interval_minutes": 60,
    "tmdb_lang": "ru-RU",
    "data_dir": "database/tgnotify"
  }
}
```
Full key inventory incl. `kp_api_key` lives in `Modules/Tg-notify.bot/Models/TelegramBotConf.cs` (all 30 lines) — the example omits `kp_api_key` but the class defaults it to `""`:
```csharp
// TelegramBotConf.cs lines 5-29:
public class TelegramBotConf : ModuleBaseConf
{
    public bool enable { get; set; } = true;
    public string bot_token { get; set; } = "YOUR_BOT_TOKEN";
    public string tmdb_api_key { get; set; } = "";
    public string trakt_client_id { get; set; } = "";
    public string lampac_host { get; set; } = "http://127.0.0.1:9118";
    public string lampac_token { get; set; } = "";
    // Ключ kinopoiskapiunofficial.tech — резолвинг tmdb→kinopoisk_id ... Пусто → только мост /externalids
    public string kp_api_key { get; set; } = "";
    public int check_interval_minutes { get; set; } = 60;
    public string tmdb_lang { get; set; } = "ru-RU";
    // Каталог для users.json / subscriptions.json. Пусто → database/tgnotify
    public string data_dir { get; set; } = "database/tgnotify";
}
```
Per CONTEXT D-01…D-08 + Discretion, planner writes: `check_interval_minutes: 60`, `tmdb_lang: "ru-RU"`, `trakt_client_id: ""`, `kp_api_key: ""` (or omit — same default), `lampac_host: "http://127.0.0.1:9118"` (self-loop, in-process), `data_dir: "database/tgnotify"` (container-local, unmounted — degraded-persistence note), `lampac_token` = Phase 2 `owner-placeholder` uid value (mandatory behind accsdb, see Shared Patterns), `bot_token` = shape-valid placeholder in Phase 2 style (`"123456:PASTE_YOUR_TELEGRAM_BOT_TOKEN_12345"` in `phase1.init.conf:89` — `digits:35+chars` so Telegram.Bot client construction doesn't crash; NEVER the bare literal `YOUR_BOT_TOKEN`/`ВАШ_ТОКЕН...`), `tmdb_api_key` = placeholder (placeholders-only repo policy — degraded mode, no covers until Phase 4; MUST NOT treat missing covers as failure).

**`LampaWeb.customPlugins` entry shape** — canonical JSON from `docs/modules/tg-notify.mdx` lines 124-132 (= `Modules/Tg-notify.bot/README.md` lines 153-159):
```json
"LampaWeb": {
  "customPlugins": [
    { "url": "{localhost}/tg-notify.js", "status": 1 }
  ]
}
```
Row shape from `Modules/LampaWeb/Models/LampaPlugin.cs` (all 22 lines): `{url, status, name, author}` — `url` + `status` required; `name`/`author` optional (README/docs examples omit both). `{localhost}` is a server-side placeholder, never hardcode a host (STACK.md HIGH rule). `ModuleConf.customPlugins` is a nullable `List<LampaPlugin>` (`ModuleConf.cs:24`, no `= new()` — unlike `telegramAuthGate` which is always non-null); current `phase1.init.conf` has NO `customPlugins` key at all, so this APPENDS a new key inside the existing `LampaWeb` object alongside `telegramAuthGate` (merge is recursive for nested objects — safe, unlike arrays). This is the CORRECT use of `customPlugins` (contrast Phase 2 D-04: gate script must NOT be dual-registered; tg-notify has no flag path, plugin-only).

---

### `mods/Tg-notify.bot/` (module overlay, file-I/O) — NEW

**Analog:** `mods/Music/manifest.json` (tracked, all 17 lines) — the Phase 1 copy that also carries a `references` key.

**Source manifest** (`Modules/Tg-notify.bot/manifest.json`, working tree, all 12 lines):
```json
{
  "enable": false,
  "dynamic": true,
  "references": [
    "references/"
  ],
  "tree": [
    "Models",
    "Controllers",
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

**What to copy:** `cp -R Modules/Tg-notify.bot mods/Tg-notify.bot` (MUST include `references/` — contains vendored `Telegram.Bot.dll`; same no-NuGet rule as Phase 2's TelegramAuthBot copy), flip exactly one field in the `mods/` copy: `"enable": false → true`. Keep `tree` byte-identical (directory entries `Models`/`Controllers` + `ModInit.cs` — do NOT expand to file lists). Never touch the built-in source. Assert via `grep '"enable"' mods/Tg-notify.bot/manifest.json` before `up` (Phase 1 Pitfall 4 pattern). Directory name must equal module name exactly (`Tg-notify.bot` — note the DOT, unlike Phase 2's `TelegramAuth`/`TelegramAuthBot`). Whole-dir `./mods:/lampac/mods` mount already covers the new dir — no compose edit (`docker-compose.override.yaml` lines 5-11, tracked). Dual-gate load rule (02-PATTERNS.md): serves traffic only when absent from effective `SkipModules` (verified above — absent) AND manifest `enable:true`; `mods` scans first so the overlay shadows the built-in.

**Controller route inventory** (`Modules/Tg-notify.bot/Controllers/TgNotifyController.cs`, all 131 lines) — planner's probe list derives from this:
```csharp
// TgNotifyController : BaseController — 7 actions:
[HttpGet][AllowAnonymous][Route("tg-notify.js")]   // plugin bytes, {localhost}→host substitution (lines 12-38)
[HttpPost][Route("/api/tg/subscribe")]             // requires IsRunning + requestInfo.user_uid (lines 40-69)
[HttpPost][Route("/api/tg/unsubscribe")]           // requires IsRunning + user_uid (lines 71-86)
[HttpGet][Route("/api/tg/status")]                 // requires user_uid (lines 88-97)
[HttpGet][Route("/api/tg/voices")]                 // AUTH-FREE — no uid check (lines 99-104) → probe-first route
[HttpGet][Route("/api/tg/link")]                   // requires user_uid (lines 106-115)
[HttpGet][Route("/api/tg/subscriptions")]          // requires user_uid (lines 117-129)
```
Plugin serving searches 6 candidate paths incl. `mods/TelegramBot/tg-notify.js` (lines 19-30) and substitutes `{localhost}` with `host` (line 36) — same mechanism as `LampaPluginBuilder`'s `{localhost}/{name}.js` convention (`LampaPluginBuilder.cs:103`).

---

### `lampac-docker/config/init.conf` (config, file-I/O) — SYNC COPY

**Analog:** Phase 1/2 source-of-truth pattern (02-PATTERNS.md lines 232-239).

**What to copy:** after editing the versioned source, `mkdir -p lampac-docker/config && cp config/phase1.init.conf lampac-docker/config/init.conf` (proven step). Then `down+up` (never bare `restart` — Phase 1 stale-cache rule). `lampac-docker/` is gitignored; never committed.

---

### Verification probes (utility, request-response) — NO ANALOG

No `scripts/` dir exists in the repo (same finding as Phases 1-2). Planner inlines the probe set in PLAN.md verify steps (see Shared Patterns → Verification below).

---

## Shared Patterns

### Silent no-start on empty bot_token (degraded-mode signature)
**Source:** `Modules/Tg-notify.bot/ModInit.cs` (working tree, lines 111-131)
**Apply to:** config + verification scoping (live delivery is manual-only until Phase 4 real token)
```csharp
public void Loaded(InitspaceModel initspace)
{
    modpath = initspace.path;
    UpdateConfFromInit();
    EventListener.UpdateInitFile += UpdateConfFromInit;
    Directory.CreateDirectory(DataDir);
    LoadUsers(); LoadSubscriptions();
    if (!Config.enable)
    {
        Console.WriteLine("\n\t[TelegramBot] Модуль отключён (TelegramBot.enable=false в init.conf)\n");
        return;
    }
    if (string.IsNullOrWhiteSpace(Config.bot_token) || Config.bot_token == "YOUR_BOT_TOKEN")
    {
        Console.WriteLine("\n\t[TelegramBot] Установите bot_token в секции \"TelegramBot\" файла init.conf\n");
        return;
    }
    if (IsRunning) return;
    _ = Task.Run(async () => { ... Bot = new TelegramBotClient(Config.bot_token, ...); ...
        checkTimer = new Timer(async _ => { ... await CheckAll(); ... },
            null, TimeSpan.FromMinutes(2), TimeSpan.FromMinutes(Config.check_interval_minutes));
```
Note: the guard compares against the CODE default `"YOUR_BOT_TOKEN"` (`UpdateConfFromInit`, lines 176-190), not the example's `ВАШ_ТОКЕН_ОТ_BOTFATHER` — a shape-valid placeholder passes the guard (bot starts, delivery fails at Telegram API) while the bare literals trip it. Either way Phase 3 automated proofs are localhost API probes + log signals, never live Telegram delivery. First check fires 2 min after start, then every `check_interval_minutes`.

### lampac_token self-loop (mandatory behind accsdb)
**Source:** `Modules/Tg-notify.bot/ModInit.cs` (working tree, lines 658, 707, 1005-1006) + `02-PATTERNS.md` Accsdb bypass order
**Apply to:** `TelegramBot.lampac_token` value + `/api/tg/voices` probe expectations
```csharp
var token = !string.IsNullOrEmpty(Config.lampac_token) ? $"&token={Config.lampac_token}" : "";
var url = $"{Config.lampac_host}/lite/mirage?rjson=true&s={sub.last_season}&t={sub.mirage_voice_id}&orid={sub.mirage_orid}{token}";
...
var url = $"{Config.lampac_host}/externalids?id={sub.tmdb_id}&ts=tv{token}";
```
The module calls back into its own host (`lampac_host: http://127.0.0.1:9118`) for `lite/mirage`, `lite/collaps`, `/externalids` — with accsdb ON these balancer routes demand a valid uid, so `lampac_token` MUST be the Phase 2 `owner-placeholder` identity (missing token → silent 401s → empty voice lists, the RESEARCH SUMMARY silent-failure trap). Planner reuses the exact `owner-placeholder` string from `phase1.init.conf:52`, never mints a new uid.

### Auth-free voices vs uid-gated API (probe ordering)
**Source:** `Modules/Tg-notify.bot/Controllers/TgNotifyController.cs` (working tree, lines 99-104 vs 91-97, 106-129)
**Apply to:** verification sequence (probe-first per CONTEXT Established Patterns)
```csharp
[HttpGet]
[Route("/api/tg/voices")]
public async Task<ActionResult> Voices(string title, int year, int season, int tmdb_id)
{
    return Json(await ModInit.GetVoicesApi(title ?? "", year, season, tmdb_id));  // NO uid check
}
```
`/api/tg/voices` is the only auth-free JSON route → first probe after liveness (proves module loaded + self-loop works without accsdb interference). All other `/api/tg/*` routes require `requestInfo.user_uid` (`no_uid` without `?token=`/`uid=`). `/tg-notify.js` is `[AllowAnonymous]` (accsdb bypass order, `Accsdb.cs` — same as Phase 2's lampainit.js path).

### customPlugins status-gate + {localhost} substitution (plugin wiring)
**Source:** `Modules/LampaWeb/LampaPluginBuilder.cs` (working tree, lines 78-90) + `Modules/Tg-notify.bot/Controllers/TgNotifyController.cs` (lines 35-37) + `Modules/Tg-notify.bot/tg-notify.js` (line 4)
**Apply to:** customPlugins entry + plugin-bytes probe
```csharp
foreach (var p in customPlugins)
{
    if (p.status != 1)
        continue;                                    // status MUST be 1, not true/0
    ...
    else if (target is List<string> urlList)
        urlList.Add($"\"{p.url}\"");                 // added as-is, {localhost} resolved client-side
}
```
```csharp
var js = System.IO.File.ReadAllText(file);
js = js.Replace("{localhost}", host);                // server-side substitution in served bytes
```
```js
var lampac_host = '{localhost}';                     // tg-notify.js line 4 — placeholder pre-substitution
```
Probe asserts served `/tg-notify.js` contains NO literal `{localhost}` (substitution happened) and `lampainit.js` contains the `tg-notify.js` URL (builder wired it). Client API calls attach the Lampa token themselves (`tg-notify.js` lines 7-17: `getToken()` from `Storage` + `apiUrl()` appends `token=`) — no server-side token injection needed.

### Verification probe sequence (no code analog — from CONTEXT + controller inventory)
**Apply to:** inline PLAN.md verify steps
```bash
# Liveness (Phase 1-2 proven):
docker info && curl -fsS http://localhost:9118/online.js | grep -o "name: '[^']*'" && curl -fsS "http://localhost:9118/version?type=hash"
# Module loaded + self-loop (auth-free; proves TelegramBot section parsed and overlay active):
curl -fsS "http://localhost:9118/api/tg/voices?title=Probe&year=2024&season=1&tmdb_id=1"
# Plugin bytes (AllowAnonymous; {localhost} substituted, no literal placeholder left):
curl -fsS http://localhost:9118/tg-notify.js | grep -v "{localhost}"
# Plugin wired into Lampa shell:
curl -fsS http://localhost:9118/lampainit.js | grep -o "tg-notify.js"
# Link/status round-trip with owner-placeholder uid (uid-gated routes):
curl -fsS "http://localhost:9118/api/tg/link?uid=owner-placeholder"
curl -fsS "http://localhost:9118/api/tg/status?tmdb_id=1&uid=owner-placeholder"
# Log signals (NOT live delivery): container logs show Quartz-free startup line;
# with placeholder token expect EITHER the enable line OR Telegram API failure — absence of delivery is expected, not failure:
#   "[TelegramBot] Модуль отключён" (enable=false — wrong) vs "@... запущен!" (real token — Phase 4 only)
# Secrets hygiene gate (before verify-work):
grep -rn "ВАШ_ТОКЕН_ОТ_BOTFATHER\|ВАШ_КЛЮЧ_TMDB" config/phase1.init.conf
```

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| Verification probes (inline curl set) | utility | request-response | No `scripts/` dir or probe-script convention in repo; planner inlines the probe sequence above (same as Phases 1-2) |

## Metadata

**Analog search scope:** repo root (`config/phase1.init.conf`, `config/base.conf`, `docker-compose.override.yaml`, `mods/Music/manifest.json`, `docs/modules/tg-notify.mdx`); working-tree field truth (`Modules/Tg-notify.bot/` — `init.merge.example.json`, `ModInit.cs`, `Models/TelegramBotConf.cs`, `Controllers/TgNotifyController.cs`, `tg-notify.js`, `manifest.json`, `README.md`; `Modules/LampaWeb/` — `LampaPluginBuilder.cs`, `Models/ModuleConf.cs`, `Models/LampaPlugin.cs`, `Controllers/ApiController.cs` via 02-PATTERNS); `.planning` Phase 1-2 artifacts (02-PATTERNS.md, 02-CONTEXT.md); `Grep` for `customPlugins`/`SkipModules`/`LampaPlugin`; `git ls-files`/`check-ignore`/`status` for tracked-source gate
**Files scanned:** ~15 (2 tracked confs, 1 override, 1 tracked manifest, 1 docs page, 7 Tg-notify module files, 3 LampaWeb files, 02-PATTERNS.md)
**Pattern extraction date:** 2026-09-19
