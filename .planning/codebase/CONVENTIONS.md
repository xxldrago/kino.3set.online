# Coding Conventions

**Analysis Date:** 2026-09-18

This is a C# / ASP.NET Core (.NET 10) codebase. There is no ESLint/Prettier — formatting is enforced by `dotnet format` in CI. Follow the patterns below when writing code.

## Naming Patterns

**Files:**
- Use PascalCase for C# files: `Controller.cs`, `ModInit.cs`, `ModuleConf.cs`, `Model.cs` (see `Modules/OnlineRUS/HDVB/`, `Modules/OnlineRUS/Collaps/`)
- Utility/service files use PascalCase matching the class: `Shared/Services/Utilities/CrypTo.cs` → `class CrypTo`, `Shared/Services/Utilities/AesTo.cs` → `static class AesTo`
- Template types use `*Tpl` suffix: `Shared/Models/Templates/MovieTpl.cs`, `SeasonTpl.cs`, `SimilarTpl.cs`, `VideoTpl.cs`, `VoiceTpl.cs`, `EpisodeTpl.cs`, `SegmentTpl.cs`, `SubtitleTpl.cs`, `StreamQualityTpl.cs`, `UtilsTpl.cs`
- Cache/result wrappers use descriptive names: `Shared/Models/CacheResult.cs`, `Shared/Services/Hybrid/HybridCache.cs`, `Shared/Services/ProxyManager.cs`, `Shared/Services/SemaphorManager.cs`

**Namespaces:**
- Use file-scoped namespaces matching the folder or plugin name, not the folder path. Shared code lives in `namespace Shared;` or `namespace Shared.Services;` / `namespace Shared.Services.Utilities;` (see `Shared/Services/Utilities/CrypTo.cs`, `Shared/Extensions.cs`)
- Module plugins use a flat namespace matching the plugin directory: `namespace PizdatoeHD;` in `Modules/OnlineRUS/PizdatoeHD/Controller.cs`, `namespace HDVB;` in `Modules/OnlineRUS/HDVB/Controller.cs`, `namespace SISI;` in `SISI/Controllers/`
- Always use the file-scoped form (`namespace X;`), never block-scoped `namespace X { ... }`

**Classes, methods, properties:**
- Use PascalCase for types and public members: `PizdatoeHDController`, `BaseOnlineController<T>`, `InvokeCacheResult<Tresut>`, `HostStreamProxy`, `IsRequestBlocked`
- Exception: `BaseController`/`BaseOnlineController` expose camelCase helper properties and methods that read like request-scoped keywords. Reuse them as-is, do not rename: `requestInfo`, `memoryCache`, `hybridCache`, `host`, `httpHeaders(...)`, `loadKit(...)`, `accsArgs(...)`, `ipkey(...)`, `headerKeys(...)`, `cacheTime(...)` (see `Shared/Controllers/BaseController.cs`, `Shared/Controllers/BaseOnlineController.cs`)
- Private backing fields use `_camelCase` with a same-name-different-case lazy property: `_rch` / `rch`, `_httpHydra` / `httpHydra`, `_proxyManager` / `proxyManager`, `_memoryCache` / `memoryCache` (see `Shared/Controllers/BaseOnlineController.cs:31-75`)
- Async helpers that are truly async end in `Async`: `CreatePageAsync`, `CheckAnubisAsync`, `WaitForAnubisAsync`, `ApplyAnubisCookiesAsync` (see `Modules/OnlineRUS/PizdatoeHD/Controller.cs:364-519`)
- Controller actions use PascalCase domain names: `Index`, `Movie`, `GotoLinkAsync`, `AdsBlockRouteAsync`

**Variables and locals:**
- Use camelCase locals; short names (`sb`, `em`, `rch`, `tpl`, `stpl`) are normal in this codebase
- Cache keys are colon-delimited lowercase strings: `$"pizdatoehd:search:{title}:{original_title}:{clarification}:{year}"`, `$"pizdatoehd:movie:{voice}:{href}:{t}:{s}:{e}"`, `$"ipkey:{key}:{proxy?.CurrentProxyIp}"` (see `Modules/OnlineRUS/PizdatoeHD/Controller.cs`, `Shared/Controllers/BaseController.cs:1390-1426`)
- `Serilog` catch-correlation ids use the form `id_<8 alnum chars>`: `"id_gfjonbxq"`, `"id_b0raq9ux"` (see `Shared/Controllers/BaseController.cs:66`, `Shared/CoreInit.cs:144`)

**Routes:**
- Use lowercase `lite/<plugin>` route prefixes with one action per suffix: `[Route("lite/hdvb")]`, `[Route("lite/hdvb/video")]`, `[Route("lite/hdvb/video.m3u8")]`, `[Route("lite/collaps-search")]` (see `Modules/OnlineRUS/HDVB/Controller.cs`, `Modules/OnlineRUS/Collaps/Controller.cs`)

## Code Style

**Formatting:**
- Formatter is `dotnet format` on `NextGen.slnx` — enforced by CI (`.github/workflows/format-code.yml` auto-commits `style: format code`; `Makefile` target `format-check` runs `dotnet format NextGen.slnx --verify-no-changes`)
- Indent with 4 spaces, final newline, trim trailing whitespace (`.editorconfig` — the only style config; applies to `*.cs`)
- Run `dotnet format NextGen.slnx` before pushing; never hand-format around it

**Code organization:**
- Organize large classes with `#region <Name>` blocks, one per concern, `#endregion`-closed. A controller has 15–30 regions: `#region static`, `#region hybridCache`, `#region HostStreamProxy`, `#region InvokeBaseCache` (see `Shared/Controllers/BaseController.cs`). New code in an existing class goes inside the matching region or a new region — never as loose members between regions
- Keep `using` directives explicit per file; `Shared/GlobalUsings.cs` already provides `System`, `System.Threading.Tasks`, `System.Collections.Generic`, `System.IO`, `System.Linq`, plus `Shared.Services.Hybrid`, `Shared.Services.Utilities`, `Shared.Services.Pools`, `Shared.Models.Base` — do not re-add those

**Async modifier order:**
- This codebase writes `async public Task<...>` (modifier before visibility), e.g. `async public Task<ActionResult> Index(...)` in `Modules/OnlineRUS/PizdatoeHD/Controller.cs:53`. `dotnet format` tolerates it. Match the surrounding file: use `async public` in controllers, standard `public async` is also present in services — be consistent within the file you edit

## Import Organization

**Order (observed, C#):**
1. `Microsoft.*` (`Microsoft.AspNetCore.Mvc`, `Microsoft.Playwright`, `Microsoft.Extensions.*`)
2. Third-party (`Newtonsoft.Json`, `Jint`, `System.Buffers`, etc.)
3. `Shared.*` (`Shared`, `Shared.Attributes`, `Shared.Models.*`, `Shared.Services.*`)
4. `System.*` (`System`, `System.Collections.Generic`, `System.Linq`, `System.Text.*`, `System.Threading.Tasks`, `System.Web`)

Example (`Modules/OnlineRUS/HDVB/Controller.cs:1-13`):
```csharp
using Microsoft.AspNetCore.Mvc;
using Shared;
using Shared.Attributes;
using Shared.Models.Base;
using Shared.Models.Templates;
using Shared.Services;
using Shared.Services.RxEnumerate;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web;
```

Note this is NOT the default Visual Studio order (`System` first). New files must put `System.*` last to match.

**Path Aliases:**
- No C# using-aliases except `using IO = System.IO;` in `Shared/Controllers/BaseController.cs:28` and `using BrowserCookie = Microsoft.Playwright.Cookie;` in `Modules/OnlineRUS/PizdatoeHD/Controller.cs:18`. Use these only to disambiguate a real collision; otherwise use the full type name

## Error Handling

**The `CacheResult<T>` pattern (mandatory for upstream fetches):**
- Every remote fetch inside a controller action goes through `InvokeCacheResult<T>` / `InvokeCache<T>` with an `e.Success(...)` / `e.Fail(msg, refresh_proxy: ...)` callback. Never call `Http.Get` and return raw data directly from an action

```csharp
// Modules/OnlineRUS/PizdatoeHD/Controller.cs:194-241
var cache = await InvokeCacheResult<RootObject>($"pizdatoehd:{href}", 15, async e =>
{
    try
    {
        // ... fetch html ...
        if (string.IsNullOrEmpty(html))
            return e.Fail("не удалось получить содержимое страницы");

        var content = oninvk.Embed(href, html);
        if (content == null)
            return e.Fail("не удалось распарсить страницу");

        return e.Success(content);
    }
    catch
    {
        return e.Fail("catch");
    }
});
```

- Check the result with `cache.IsSuccess` / `cache.ErrorMsg` / `cache.Value`, then return `OnError(cache.ErrorMsg)` or `ShowError(...)` on failure (see `Modules/OnlineRUS/HDVB/Controller.cs:57-68`)

**Response-error helpers (use these, do not invent new ones):**
- `OnError(msg, statusCode, refresh_proxy)` — sets `HttpContext.Response.StatusCode` (default 503), writes an error-cache entry for 15s via `ResponseCache.ErrorKey`, optionally refreshes the proxy. Defined in `Shared/Controllers/BaseOnlineController.cs` (`OnError` region) and `Shared/Controllers/BaseSisiController.cs:266-288`
- `ShowError(msg)` — returns `Json(new OnlineErrorPayload(msg))` without touching status code or proxy state (`Shared/Controllers/BaseOnlineController.cs:408-415`). Use for "no results" / user-facing messages; use `OnError` for upstream failures
- `ContentTo(htmlOrSb)` — writes through the staticache `BodyWriter` when enabled, returns 503 on empty input (`Shared/Controllers/BaseController.cs:1268-1388`)
- `ContentTpl(cache, () => ...)` — renders `*Tpl` template objects to JSON (`Modules/OnlineRUS/HDVB/Controller.cs:68`)

**Guard pattern at the top of every action:**
```csharp
// Modules/OnlineRUS/PizdatoeHD/Controller.cs:55-56
if (await IsRequestBlocked(rch: false))
    return badInitMsg;
```
- Always call `IsRequestBlocked` first and return `badInitMsg`. Pass `rch: true` when the source requires RCH connectivity, `rch: false` otherwise. This single call covers disable flags, group access (`NoAccessGroup`), working hours, RCH state, and cached error responses (see `Shared/Controllers/BaseOnlineController.cs:150-260`)

**Try/catch conventions:**
- Swallow-and-convert at integration boundaries: `catch { return e.Fail("catch"); }` for page fetches, `catch { return false; }` for Playwright navigation helpers like `GotoLinkAsync` (`Modules/OnlineRUS/PizdatoeHD/Controller.cs:524-556`), bare `catch { }` inside Playwright route handlers (`Modules/OnlineRUS/PizdatoeHD/Controller.cs:558-575`)
- Do NOT swallow in low-level pool/buffer code — throw `ArgumentNullException` / `InvalidOperationException` there (see `Shared/Services/Pools/Json/JsonStreamReaderPool.cs:39-42`, `Shared/Services/Pools/Buffer/BufferWriterPool.cs:88`)
- `ConfigureAwait(false)` is required in library/service code (`Shared/Services/HTTP/Http.cs`, `Shared/Controllers/BaseController.cs`) but NOT used in controllers — match the layer you are in

## Logging

**Framework:** Serilog (`Serilog.AspNetCore`, `Serilog.Sinks.File` — see `Shared/Shared.csproj`). No `ILogger<T>` injection anywhere.

**Patterns:**
- One-off errors: `Serilog.Log.Error(ex, "CatchId={CatchId}", "id_<8chars>")` — every catch that logs must include a unique `CatchId` literal so log lines are greppable (see `Shared/CoreInit.cs:144`, `Shared/Controllers/BaseController.cs:66`)
- Hot-path classes: create a per-class logger once — `static readonly Serilog.ILogger Log = Serilog.Log.ForContext<Firefox>();` (see `Shared/PlaywrightCore/Firefox.cs:12`, `Shared/PlaywrightCore/PlaywrightBrowser.cs:7`, `Shared/PlaywrightCore/Chromium.cs:13`, `Shared/Services/HTTP/Http.cs:22-23`) — then `Log.Error(ex, "CatchId={CatchId}", "id_...")`
- Log only failures and infrastructure events (browser launch, cache errors). Never log per-request success, user IPs, or response bodies
- When generating a new `CatchId`, use 8 lowercase alphanumeric chars prefixed with `id_` and keep it unique per call site

## Comments

**When to Comment:**
- Almost never with prose — `#region` names and descriptive identifiers carry the structure. New regions get a one-word or short-phrase name (`#region Anubis`, `#region Movie`), not a sentence
- `/// <summary>` XML docs are rare (a handful in `Shared/Models/Base/BaseSettings.cs`, `Shared/Models/Base/VastConf.cs`, `Shared/Models/Base/PosterApiConf.cs`, `Shared/Extensions.cs:18-21`). Add XML docs only on public utility methods with non-obvious contracts (encoding rules, header constraints)
- Russian-language inline comments are normal in this repo (e.g. `// ← заменить, а не дополнять` in `Shared/Models/Base/BaseSettings.cs`, `// ВАЖНО: iv вторым параметром` in `Shared/Services/Utilities/AesTo.cs`). Match the surrounding file's language; do not translate existing comments
- No TODO/FIXME convention is enforced; `//CronParse.PizdaBobra();`-style commented-out calls exist (see `Modules/OnlineRUS/PizdatoeHD/ModInit.cs:66`) — do not leave commented-out code in new work

## Function Design

**Size:**
- Controllers are large by design (`Shared/Controllers/BaseController.cs` — 1516 lines, `Shared/Services/HTTP/Http.cs` — 1584 lines). Keep actions focused but do not split a controller across files — split by module (new directory under `Modules/`) instead
- Extract private helpers per sub-task once an action exceeds ~100 lines: `CreatePageAsync`, `CheckAnubisAsync`, `WaitForAnubisAsync`, `SaveAnubisCookiesAsync` in `Modules/OnlineRUS/PizdatoeHD/Controller.cs:363-522` is the model
- Hot paths must avoid allocations: use `ReadOnlySpan<char>`/`Span<byte>`, `stackalloc` for small buffers, and the pooled builders (`BufferWriterPool`, `BufferCharPool`, `BufferBytePool`, `StringBuilderPool`) — see `Shared/Controllers/BaseController.cs:336-416`, `Shared/Services/Utilities/CrypTo.cs:9-60`, `Shared/Services/Utilities/AesTo.cs`

**Parameters:**
- Actions bind query params directly with defaults: `Index(string imdb_id, long kinopoisk_id, ..., short s = -1, bool rjson = false, bool similar = false, ...)` (`Modules/OnlineRUS/PizdatoeHD/Controller.cs:53`). Use `short s = -1` (-1 = "not specified") for season/episode selectors, `bool rjson = false` for JSON-vs-HTML output
- Pass `init` (the module's `ModuleConf`) plus `requestInfo`/`rch`/`proxy` explicitly into service constructors: `new HttpHydra(init, httpHeaders(init), requestInfo, rch, proxy)` (`Shared/Controllers/BaseOnlineController.cs:56`)
- Prefer `IReadOnlyList<HeadersModel>` / `IReadOnlyDictionary<string,string>` over `Dictionary` in signatures (see `Shared/Controllers/BaseController.cs:196-320`)

**Return Values:**
- Actions always return `Task<ActionResult>` and end in exactly one of: `ContentTo(...)`, `ContentTpl(...)`, `OnError(...)`, `ShowError(...)`, `RedirectToPlay(...)`, `Content(...)`, `Json(...)`, or `badInitMsg`
- Fetch helpers return `CacheResult<T>` (with `IsSuccess`, `Value`, `ErrorMsg`, `ISingleCache`) or `ValueTask<T>` for cache wrappers (`Shared/Models/CacheResult.cs`, `Shared/Controllers/BaseController.cs:753-946`)
- Null means "not available, caller decides" (e.g. `CreatePageAsync` returns null page; `AnubisCookieKey` helpers). Callers must null-check before use — see the `if (page == null) return e.Fail("page")` guard repeated in `Modules/OnlineRUS/PizdatoeHD/Controller.cs`

## Module Design

**New source module (the standard unit of work):**
- Create `Modules/<Group>/<Name>/` with exactly: `<Name>.csproj`, `Controller.cs`, `ModInit.cs`, `ModuleConf.cs`, (`Model.cs` if JSON models are needed), `manifest.json`, optional `Services/` — copy `Modules/OnlineRUS/HDVB/` as the template
- `.csproj` is minimal — SDK `Microsoft.NET.Sdk.Web`, `TargetFramework net10.0`, `OutputType library`, single `ProjectReference` to `Shared/Shared.csproj` (see `Modules/OnlineRUS/HDVB/HDVB.csproj`). Never add package references to a module; all packages live in `Shared/Shared.csproj`
- `manifest.json` declares dynamic loading: `{ "enable": true, "dynamic": true, "tree": ["Controller.cs", "Model.cs", "ModInit.cs"] }` (see `Modules/OnlineRUS/HDVB/manifest.json`). List every compilable `.cs` file in `tree` or it will not load at runtime
- Register the project in `NextGen.slnx` under the matching `<Folder>` or the build will skip it
- `ModuleConf : BaseSettings` holds only the plugin's own knobs with a `(string plugin, string host)` constructor (see `Modules/OnlineRUS/PizdatoeHD/Models/ModuleConf.cs`). Shared knobs (proxy, cache_time, headers, rhub) come from `BaseSettings` — do not redeclare them
- `ModInit` implements `IModuleLoaded` (+ `IModuleOnline` / `IModuleOnlineSpider` as needed), holds `public static ModuleConf conf`, builds it in `updateConf()` via `ModuleInvoke.Init("Name", new ModuleConf(...){...})`, and subscribes/unsubscribes `EventListener.UpdateInitFile` in `Loaded`/`Dispose` (see `Modules/OnlineRUS/PizdatoeHD/ModInit.cs:52-110`)
- `Controller : BaseOnlineController<ModuleConf>` (or `BaseOnlineController` for default settings) with a constructor calling `base(ModInit.conf)` (see `Modules/OnlineRUS/HDVB/Controller.cs:18-21`)
- `namespace` equals the plugin short name (`namespace HDVB;`), independent of folder depth

**Exports:**
- No barrel files, no re-export pattern. Shared code is consumed via `ProjectReference` + `using Shared...` directly. `public` surface per class is the contract — keep helpers `private`/`static` unless a controller needs them (e.g. `CrypTo.md5` public static in `Shared/Services/Utilities/CrypTo.cs`, `AesTo.Encrypt/Decrypt` public static in `Shared/Services/Utilities/AesTo.cs`)
- Cross-module communication goes through `Shared.Models.Events.EventListener` static events (`EventListener.HttpHeaders`, `EventListener.HostImgProxy`, `EventListener.OnlineApiQuality`) — subscribe in `ModInit.Loaded`, unsubscribe in `Dispose`. Never reference another module's project directly

---

*Convention analysis: 2026-09-18*
