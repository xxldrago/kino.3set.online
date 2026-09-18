# Phase 1: Mount + Module Enablement - Pattern Map

**Mapped:** 2026-09-18
**Files analyzed:** 8 (5 committed deliverables + 2 gitignored runtime copies + 1 probe script)
**Analogs found:** 7 / 8

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `docker-compose.override.yaml` | config | file-I/O | `docker-compose.dev.yaml` | exact |
| `config/phase1.init.conf` (versioned source) | config | file-I/O | `config/example.init.conf` | exact |
| `lampac-docker/config/init.conf` (runtime copy) | config | file-I/O | `config/example.init.conf` | exact |
| `lampac-docker/config/passwd` (gitignored secret) | config | file-I/O | `docker-compose.yaml` (header comments, lines 5-7) | role-match |
| `mods/Music/` (+ `manifest.json` flip) | module overlay | file-I/O | `Modules/Music/manifest.json` | exact |
| `mods/AdminPanel/` (+ `manifest.json` flip) | module overlay | file-I/O | `Modules/AdminPanel/manifest.json` | exact |
| `mods/DatabaseEditor/` (+ `manifest.json` flip) | module overlay | file-I/O | `Modules/DatabaseEditor/manifest.json` | exact |
| `scripts/phase1-probes.sh` (or inline PLAN.md probes) | utility (verification script) | request-response | none in repo (no `scripts/` dir) | no analog |

## Pattern Assignments

### `docker-compose.override.yaml` (config, file-I/O)

**Analog:** `docker-compose.dev.yaml` (lines 27-32) + `docker-compose.yaml` commented block (lines 31-44)

**Volumes pattern** (`docker-compose.dev.yaml`, lines 27-32):
```yaml
    volumes:
      - ./lampac-docker/config/passwd:/lampac/passwd
      - ./lampac-docker/config/development.init.conf:/lampac/init.conf
      # Optional: mount a user module (README → manifest.json / mods)
      # - ./lampac-docker/mods/BulbaCrawler:/lampac/mods/BulbaCrawler
      - ./lampac-docker/plugins/lampainit.js:/lampac/plugins/override/lampainit.js
```

**Commented reference block** (`docker-compose.yaml`, lines 31-44) — source of exact host→container paths:
```yaml
    # --- Mount your own files (commented by default). Paths are relative to this compose file. ---
    # volumes:
    #   # Required for custom setup: root password (WebLog, etc.) → must exist on host before `up`
    #   - ./lampac-docker/config/passwd:/lampac/passwd
    #   # Main JSON/YAML config (hot-reloaded). In-container path is always /lampac/init.conf
    #   - ./lampac-docker/config/init.conf:/lampac/init.conf
```

**What to copy:** service/volume key shape from `docker-compose.dev.yaml`; container paths (`/lampac/passwd`, `/lampac/init.conf`, `/lampac/mods`) from the `docker-compose.yaml` comments. Phase 1 override (per RESEARCH.md):
```yaml
services:
  lampac:
    image: ghcr.io/lampac-nextgen/lampac:<pinned-tag>
    volumes:
      - ./lampac-docker/config/passwd:/lampac/passwd
      - ./lampac-docker/config/init.conf:/lampac/init.conf
      - ./mods:/lampac/mods
```
**Constraints:** whole-dir `./mods:/lampac/mods` (D-10, no per-module lines); keep `container_name: lampac` + bridge `10.10.10.10` + `9118:9118` from base (D-15, Pitfall 7); never edit base file (D-12).

---

### `config/phase1.init.conf` + `lampac-docker/config/init.conf` (config, file-I/O)

**Analog:** `config/example.init.conf` (full file, 43 lines) overlaid on `config/base.conf` (lines 21-40)

**Baseline to copy verbatim** (`config/example.init.conf`, lines 1-43):
```json
{
  "listen": {
    "version": true,
    "ip": "0.0.0.0",
    "port": 9118,
    "scheme": "http",
    "localhost": "127.0.0.1"
  },
  "BaseModule": {
    "SkipModules": [
      "Catalog",
      "DLNA",
      "JacRed",
      "Sync",
      "TimeCode",
      "TorrServer",
      "Tracks",
      "Transcoding",
      "WebLog"
    ]
  },
  "chromium": {
    "enable": true,
    "executablePath": "/usr/bin/chromium"
  },
  "openstat": {
    "enable": true
  },
  "online": {
    "name": "Lampac NextGen",
    "spiderName": "Lampac NextGen",
    "version": true,
    "btn_priority_forced": true
  },
  "sisi": {
    "lgbt": false,
    "spider": false,
    "NextHUB": true,
    "history": {
      "enable": false
    }
  }
}
```

**Underlay that gets replaced** (`config/base.conf`, lines 21-40):
```json
  "BaseModule": {
    "ValidateRequest": false,
    "ValidateIdentity": false,
    "BlockedBots": false,
    "LoadModules": [
      ".*"
    ],
    "SkipModules": [
      "Catalog",
      "Tracks",
      "Transcoding",
      "WebLog",
      "CacheMedia",
      "ForkPlayerXML",
      "MsxNative",
      "Potok",
      "TelegramAuth",
      "TelegramAuthBot"
    ],
```

**Edits to apply on the copy (planner finalizes):**
- `BaseModule.SkipModules` → full-explicit list: example list minus `Sync`/`TimeCode` (MOD-02), plus `base.conf`-only names worth keeping out (`CacheMedia`, `ForkPlayerXML`, `MsxNative`, `Potok`, `TelegramAuth`, `TelegramAuthBot`). Arrays REPLACE, never merge (Pattern 1).
- `BaseModule` MUST contain `"LoadModules": [".*"]` verbatim (Pitfall 3 — omit = zero modules, silent).
- `online.name` → distinctive marker e.g. `"Lampac NextGen PH1-<unique>"` (mount-proof, D-14).
- `listen` stays `0.0.0.0:9118` (D-06); `chromium`/`openstat`/`sisi` stay as-is (D-05); JSON only, no `init.yaml` (D-04).
- Versioned source lives at `config/phase1.init.conf` (committed) + documented copy step to `lampac-docker/config/init.conf` (Pitfall 1 — `lampac-docker/` is gitignored per `.gitignore:365`).

---

### `lampac-docker/config/passwd` (config, file-I/O)

**Analog:** `docker-compose.yaml` header comments (lines 5-7)

**Creation pattern** (lines 5-7):
```yaml
#   2. Copy config: cp config/example.init.conf lampac-docker/config/init.conf
#   3. Root password (one line): printf '%s' 'your_strong_password' > lampac-docker/config/passwd
```

**What to copy:** `mkdir -p lampac-docker/config` then `printf '%s' '<strong-password>' > lampac-docker/config/passwd` (no trailing newline). Manual on operator machine, gitignored, never committed (D-08). Must exist on host before `up`.

---

### `mods/Music/` (module overlay, file-I/O)

**Analog:** `Modules/Music/manifest.json` (all 17 lines) + `Online/manifest.json` (`enable: true` reference)

**Source manifest** (`Modules/Music/manifest.json`, lines 1-17):
```json
{
  "enable": false,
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

**Reference shape** (`Online/manifest.json`, lines 1-9):
```json
{
  "enable": true,
  "tree": [
    "SQL",
    "ModInit.cs",
    "ModuleConf.cs",
    "OnlineApi.cs"
  ]
}
```

**What to copy:** `cp -R Modules/Music mods/Music`, flip exactly one field in `mods/Music/manifest.json`: `"enable": false → true`. Keep `tree`/`references` byte-identical. Assert via `grep '"enable"' mods/Music/manifest.json` on the host path before `up` (Pitfall 4).

---

### `mods/AdminPanel/` (module overlay, file-I/O)

**Analog:** `Modules/AdminPanel/manifest.json` (all 9 lines)

```json
{
  "enable": false,
  "dynamic": true,
  "tree": [
    "AdminPanelController.cs",
    "ConfigSectionGroups.cs",
    "ModInit.cs"
  ]
}
```

**What to copy:** `cp -R Modules/AdminPanel mods/AdminPanel`, flip `"enable": false → true` in the `mods/` copy only. Built-in copy never edited (D-11).

---

### `mods/DatabaseEditor/` (module overlay, file-I/O)

**Analog:** `Modules/DatabaseEditor/manifest.json` (all 6 lines)

```json
{
  "enable": false,
  "references": [
    "Microsoft.Data.Sqlite"
  ]
}
```

**What to copy:** `cp -R Modules/DatabaseEditor mods/DatabaseEditor`, flip `"enable": false → true`. Do NOT invent a `tree` list — missing `tree` is valid: empty `tree` falls back to compiling all `*.cs` recursively minus `.vs/bin/obj/Properties` (Pitfall 5; `Shared/Services/CSharpEval.cs:148-156`):
```csharp
else
{
    foreach (string csfile in Directory.GetFiles(path, "*.cs", SearchOption.AllDirectories))
    {
        string _file = csfile.Replace("\\", "/")...;
        if (!Regex.IsMatch(_file, "(\\.vs|bin|obj|Properties)/", RegexOptions.IgnoreCase))
            syntaxPaths.Add(csfile);
    }
}
```

---

### `scripts/phase1-probes.sh` (utility, request-response) — NO ANALOG

No `scripts/` directory exists in the repo; no shell-script convention to copy. Planner uses the RESEARCH.md probe sequence directly (see Shared Patterns → Verification below). Listed here so the planner does not search for a script analog.

## Shared Patterns

### Dual-gate module loading (mods-shadows-module)
**Source:** `Core/Startup.cs:278-280, 337-349, 400-407`
**Apply to:** All three `mods/` copies + `SkipModules` list
```csharp
var skipCompilationFolders = new HashSet<string>(mods.SkipModules ?? Array.Empty<string>(), StringComparer.OrdinalIgnoreCase);

foreach (string modfolder in new string[] { "mods", "module" })
```
```csharp
if (mods.LoadModules == null || mods.LoadModules.Length == 0)
    continue;
```
```csharp
if (!mod.enable || CoreInit.modules.FirstOrDefault(i => i.name == mod.name) != null)
    continue;
```
Rules: (1) `SkipModules` matches by directory name, case-insensitive, in both `mods` and `module`; (2) `LoadModules` null/empty loads nothing — keep `[".*"]`; (3) `enable: false` skips silently; (4) `mods` scans first, duplicate names skipped — overlay shadows built-in. Directory names must equal module names exactly (`Music`, `AdminPanel`, `DatabaseEditor`).

### Config merge is overlay-with-array-replace
**Source:** `Shared/Services/Module/ModuleInvoke.cs:74-93`
**Apply to:** `config/phase1.init.conf` (`SkipModules`, `LoadModules`)
```csharp
conf = JsonConvert.DeserializeObject<T>(basefile, ...);   // base.conf UNDER
JsonConvert.PopulateObject(initfile, conf, ...);           // init.conf OVER
```
Effective `SkipModules`/`LoadModules` is exactly what Phase 1 writes — `base.conf` arrays do not union. Full-explicit lists required (D-01).

### Marker-field mount-proof via online.name
**Source:** `Online/OnlineApi.cs:101-102`
**Apply to:** mount-proof probe (MOD-05)
```csharp
if (init.name != "Lampac")
    bulder = bulder.Replace("name: 'Lampac'", $"name: '{init.name}'");
```
```bash
curl -fsS http://localhost:9118/online.js | grep -o "name: '[^']*'"
# expect: name: '<online.name from host init.conf>'
```

### Listener + version gate
**Source:** `Core/Controllers/ApiController.cs:18-35`
**Apply to:** liveness probes
```csharp
[HttpGet]
[AllowAnonymous]
[Route("/version")]
public ActionResult Version(string type)
{
    if (CoreInit.conf.listen.version)
    {
        if (type == "hash")
            return Content(versionHash, "text/plain; charset=utf-8");
```
Probe: `curl -fsS "http://localhost:9118/version?type=hash"` → 200 proves listener (gated by `listen.version=true`).

### Success signal
**Source:** `Core/Startup.cs:508`
**Apply to:** MOD-01…MOD-04 verification
```csharp
Console.WriteLine($"loaded module: {mod.name}");
```
Assert each of the 14 names present (`Online LampaWeb LampacApk Sync Storage TimeCode SyncEvents TmdbProxy CubProxy CorsMedia ProxyLimiter Music AdminPanel DatabaseEditor`); never assert an exact line count (cores `Online`/`SISI` plus extras like `CacheMedia` shift totals).

### Verification probe sequence (no code analog — from RESEARCH.md Code Examples)
**Apply to:** `scripts/phase1-probes.sh` or inline PLAN.md verify steps
```bash
docker compose up -d
docker logs lampac 2>&1 | grep -E "compilation|loaded module|skip compilation"
for m in Online LampaWeb LampacApk Sync Storage TimeCode SyncEvents TmdbProxy CubProxy CorsMedia ProxyLimiter Music AdminPanel DatabaseEditor; do
  docker logs lampac 2>&1 | grep -q "loaded module: $m" && echo "OK $m" || echo "MISSING $m"
done
curl -fsS http://localhost:9118/online.js | grep -o "name: '[^']*'"
curl -fsS "http://localhost:9118/version?type=hash"
```
Sync API proof (D-18): bookmark write/read-back across two identities + `/storage/set` + `/timecode/all`; probe asserts HTTP 200 / round-trip persistence, not payload content (Pitfall 6). Pre-flight: `docker info` green (Wave 0 gate, Pitfall 2); `docker ps -a | grep lampac` for strays (Pitfall 7).

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `scripts/phase1-probes.sh` (or inline probes) | utility | request-response | No `scripts/` dir or probe-script convention in repo; planner uses RESEARCH.md probe sequence instead |

## Metadata

**Analog search scope:** repo root (`docker-compose*.yaml`, `config/`, `Online/`, `Core/`, `Shared/Services/`, `Modules/Music|AdminPanel|DatabaseEditor|Sync/Sync`); `Glob` for `scripts/` (absent); `Grep` for `loaded module` in `Core/`
**Files scanned:** ~14 (2 compose files, 2 conf files, 5 manifests, `ModuleInvoke.cs`, `CSharpEval.cs` §tree fallback, `OnlineApi.cs` §marker, `ApiController.cs` §version, `Startup.cs` §load modules + §signal, `.gitignore`)
**Provenance note:** analog paths above are canonical working-tree sources (none are gitignored install/runtime mirrors — `git check-ignore` confirms not ignored; no mirror paths emitted). This snapshot's git index tracks only `.planning/` files so far (`git ls-files` shows no source blobs yet), but every cited path is the tracked-origin location, not a synced mirror copy.
**Pattern extraction date:** 2026-09-18
