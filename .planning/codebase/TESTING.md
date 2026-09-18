# Testing Patterns

**Analysis Date:** 2026-09-18

## Test Framework

**Runner:** None. This repository has zero test projects, zero test files, and zero test-framework references.

Verified by exhaustive search:
- No `*.Tests.csproj`, `*Test*.csproj` anywhere in the repo
- No `xunit` / `nunit` / `mstest` / `FluentAssertions` / `Moq` / `NSubstitute` in any `.csproj`, `.slnx`, or props file
- No `*.test.*` / `*.spec.*` files (the only filename hits for "test" are `Core/wwwroot/msx/test.png` and `.github/workflows/test-build.yml`, which is a build check, not a test suite)
- `.github/workflows/test-build.yml` is named "Test - Build all projects" but runs only `dotnet restore` + `dotnet build NextGen.slnx --configuration Release` — it compiles, it asserts nothing

**What "testing" means here today:**
1. `dotnet build NextGen.slnx --configuration Release` must succeed (CI: `.github/workflows/test-build.yml`, reusable `.github/workflows/reusable-build.yml`)
2. `dotnet format NextGen.slnx --verify-no-changes` must pass (local: `make format-check`; CI auto-format: `.github/workflows/format-code.yml`)
3. Manual verification against a running instance (see "Manual Verification" below)

**Run Commands:**
```bash
make check              # format-check + build — mirrors CI, run before every push
make build              # dotnet build NextGen.slnx (CONFIG?=Release)
dotnet build NextGen.slnx --configuration Release   # what CI runs
dotnet format NextGen.slnx --verify-no-changes      # what make format-check runs
```

There is no watch mode, no coverage command, no test filter — those concepts do not exist in this repo yet.

## Test File Organization

**Location:** Not applicable — no tests exist.

**If you add tests** (recommended layout, following .NET conventions compatible with this solution):
- New project `Tests/Lampac.Tests/Lampac.Tests.csproj` (SDK `Microsoft.NET.Sdk`, `TargetFramework net10.0`, `IsPackable false`), referencing `Shared/Shared.csproj`
- Register it in `NextGen.slnx` under a new `<Folder Name="/Tests/">` — mirroring how `Modules/` folders are registered
- Co-locate test files by namespace: `Tests/Lampac.Tests/Services/Utilities/CrypToTests.cs` for `Shared/Services/Utilities/CrypTo.cs`
- Naming: `<ClassUnderTest>Tests.cs`, test methods `MethodName_State_Expected` (e.g. `Md5_EmptySpan_ReturnsEmptyString`)

**Structure:**
```
Tests/
└── Lampac.Tests/
    ├── Lampac.Tests.csproj
    ├── Services/
    │   └── Utilities/
    │       ├── CrypToTests.cs
    │       └── AesToTests.cs
    └── Models/
        └── Templates/
            └── VideoTplTests.cs
```

## Test Structure

**Suite Organization:** No existing suites to copy. When writing the first tests, use xUnit (matches the ASP.NET Core ecosystem and works with `dotnet test` without extra runners):

```csharp
// Proposed pattern — pure-function test, no framework dependencies in the SUT
using Shared.Services.Utilities;
using Xunit;

namespace Lampac.Tests.Services.Utilities;

public class CrypToTests
{
    [Theory]
    [InlineData("", "")]
    public void Md5_EmptyInput_ReturnsEmptyString(string input, string expected)
    {
        Assert.Equal(expected, CrypTo.md5(input.AsSpan()));
    }
}
```

**Patterns:**
- Setup/teardown: no fixtures exist. Prefer `[Theory]` + `[InlineData]` over constructors for parameterized cases; use `IAsyncLifetime` only if a test needs Playwright (avoid — see "What NOT to Mock/Test")
- Assertion: `Assert.Equal` / `Assert.True` / `Assert.Null` (xUnit). Do not introduce FluentAssertions — the repo values minimal dependencies (`Shared/Shared.csproj` is the single package hub; keep it that way)
- Russian-language upstream error strings (e.g. `"не удалось получить содержимое страницы"` in `Modules/OnlineRUS/PizdatoeHD/Controller.cs:129`) must be asserted by key behavior, not by literal text — those strings change freely

## Mocking

**Framework:** None in use. If tests are introduced, use hand-written fakes — the codebase already favors them (`ModInit.database` falls back to file reads; `RchClient`/`ProxyManager` are constructed with plain data). Adding Moq/NSubstitute would be the first mocking dependency this repo ever takes; avoid it unless a test truly needs call verification.

**What to Mock (when tests exist):**
- `HttpContext` / `ControllerContext` — required to instantiate any `BaseController` subclass (`requestInfo` comes from `HttpContext.Features.Get<RequestModel>()`, `memoryCache` from `RequestServices`; see `Shared/Controllers/BaseController.cs:53-82`). Use `DefaultHttpContext` with a stubbed `RequestServices` service provider
- `IHybridCache` / `IMemoryCache` — substitute `MemoryCache(new MemoryCacheOptions())` directly; no mocking framework needed
- Upstream HTTP — the SUT pattern is `InvokeCacheResult<T>(key, time, e => ...)`; test the `onget` lambda in isolation by extracting parse logic (e.g. `oninvk.Embed(href, html)`, `oninvk.Search(...)`) into pure methods that take `string html` and return models

**What NOT to Mock (and what not to test):**
- Do not spin up Playwright/Chromium in tests (`PlaywrightBrowser`, `Chromium`, `Firefox` in `Shared/PlaywrightCore/` launch real browsers; `PizdatoeHDController` uses `using (var browser = new PlaywrightBrowser(...))`). These paths are inherently integration-level — verify manually
- Do not test `HostStreamProxy` / `HostImgProxy` / `apnlink` end-to-end — they depend on `CoreInit.conf`, live config, and encryption keys (`Shared/Controllers/BaseController.cs:322-751`)
- Do not assert on `Serilog` output, `CatchId` literals, or static-cache headers (`X-Invoke-Cache`, `X-RCache`) — implementation details that churn

## Fixtures and Factories

**Test Data:** No fixtures exist. Real sample payloads live in:
- HTML fixtures would need to be captured per-source (each module parses a different site's markup, e.g. `oninvk.Embed(href, html)` in `Modules/OnlineRUS/PizdatoeHD/Controller.cs:231`)
- JSON DB sample: `Core/data/` and module `data/` files (e.g. `data/PizdatoeDb.json` read in `Modules/OnlineRUS/PizdatoeHD/ModInit.cs:27-28` via `JsonHelper.DictionaryReader<DbModel>`)
- Module config samples: `config/` directory and `Modules/*/repository.example.yaml`

**Location (proposed):** `Tests/Lampac.Tests/Fixtures/` for captured HTML/JSON, loaded with `File.ReadAllText` relative to the test assembly. Keep fixtures small and redacted (no real cookies, tokens, or user IPs — module configs routinely carry `cookie`/`token` fields; see `Shared/Models/Base/BaseSettings.cs`).

## Coverage

**Requirements:** None enforced. CI gates on build + format only.

**View Coverage:** Not applicable. If xUnit + `coverlet` are ever added, the command would be `dotnet test NextGen.slnx --collect:"XPlat Code Coverage"`, but that pipeline does not exist today — do not reference it in plans as if it does.

**Where coverage would matter first (highest risk, lowest testability cost):**
1. Pure utilities: `Shared/Services/Utilities/CrypTo.cs`, `Shared/Services/Utilities/AesTo.cs`, `Shared/Services/Utilities/SearchNameTo.cs`, `Shared/Extensions.cs` (`ToLowerAndTrim`, `ToHeaderValue`) — deterministic, no I/O, zero fixtures needed
2. Template serializers: `Shared/Models/Templates/*Tpl.cs` (`VideoTpl.ToJson`, `MovieTpl`) — string-in/string-out
3. Cache-key builders: `ipkey` / `headerKeys` in `Shared/Controllers/BaseController.cs:1390-1426` — regressions here cause cache poisoning across users
4. Deliberately exclude: controllers with Playwright, `Http`/`HttpHydra` network paths, `CoreInit` startup, EF/SQLite migrations in `Online/SQL/` and `SISI/SQL/`

## Test Types

**Unit Tests:** Not used. The closest thing to a unit-testable seam is the utilities + templates layer listed above. Everything else is wired to statics (`CoreInit.conf`, `Serilog.Log`, `HybridCache.Get()`, `Random.Shared`) or request context, so unit-testing controllers requires extracting logic out of actions first — do not attempt to unit-test actions as written.

**Integration Tests:** Not used. The natural integration surface is HTTP-to-controller via `WebApplicationFactory`, but `Core/Program.cs` + `Core/Startup.cs` + `Shared/Startup.cs` + `Shared/CoreInit.cs` boot the full plugin/module loader, which makes an in-memory test server expensive and config-dependent. No harness exists; building one is a project, not a test.

**E2E Tests:** Not used. Playwright (`Microsoft.Playwright 1.61.0` in `Shared/Shared.csproj`) is a production scraping dependency (`Shared/PlaywrightCore/`), not a test tool. There are no Playwright test projects, no `*.spec.ts`, no headless assertions on rendered pages.

## Common Patterns

**Async Testing:** Follow the codebase's own async rules when writing tests: `await` service calls directly; `ConfigureAwait(false)` is for library code, not test code. Cache wrappers return `ValueTask<T>` (`InvokeCache<T>`, `InvokeCacheResult<T>` in `Shared/Controllers/BaseOnlineController.cs:441-460`) — `await` them normally in tests.

**Error Testing:** Mirror the `CacheResult<T>` contract the controllers already enforce:
```csharp
// Pattern to verify: e.Fail surfaces ErrorMsg, e.Success surfaces Value
// (mirrors Modules/OnlineRUS/PizdatoeHD/Controller.cs:112-152)
var result = await controller.InvokeCacheResult<Model>("test:key", 1, async e =>
{
    return e.Fail("не удалось получить содержимое страницы");
});

Assert.False(result.IsSuccess);
Assert.NotNull(result.ErrorMsg);
```
- Error-path behavior worth locking in once tests exist: `OnError` sets status 503 + 15s error-cache entry (`Shared/Controllers/BaseSisiController.cs:273-288`); `ShowError` returns 200-JSON with the message payload (`Shared/Controllers/BaseOnlineController.cs:408-415`); `IsRequestBlocked` short-circuits disabled modules with 403 (`Shared/Controllers/BaseOnlineController.cs:188-197`)

## Manual Verification (what passes for testing today)

Since no automated tests exist, every change is verified by hand. The standard loop:
1. `make check` — format + build must pass (this is the CI gate)
2. `docker-compose.dev.yaml` / `make` dev targets — run the stack locally (see `Makefile`, `docker-compose.dev.yaml`)
3. Hit the affected `lite/<plugin>` route directly (e.g. `/lite/hdvb`, `/lite/pizdatoehd?...`) and confirm JSON/HTML output; check `X-Invoke-Cache: HIT/MISS` response headers to confirm caching behavior (`Shared/Controllers/BaseController.cs:760-808`)
4. Reference implementations in `examples/modules/` (`PingPong`, `Cron`, `KinoGram`, `Middlewares`) serve as runnable samples for the module system — use `examples/modules/PingPong/` as the minimal smoke-test module
5. Client-side plugin behavior is exercised via `Online/plugin.js` loaded in Lampa — no JS lint, no JS tests; verify in-browser

---

*Testing analysis: 2026-09-18*
