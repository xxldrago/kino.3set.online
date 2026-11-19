using System;
using System.Text;
using System.Text.RegularExpressions;
using Shared;
using Shared.Models.Events;
using Shared.Models.Module;
using Shared.Models.Module.Interfaces;
using Shared.Services;

namespace ThreeSet;

public class ModInit : IModuleLoaded
{
    public static string modpath;

    public static ModuleBaseConf conf;

    // All patches are narrow and fail-open: if upstream changes the client
    // code, the match count drops to zero, a warning is logged and boot
    // stays intact. Nothing here rewrites module sources on disk.

    // 1) First launch: skip the language chooser, interface stays ru.
    const string LangPattern = "window\\.localStorage\\.getItem\\(.language.\\)\\s*\\|\\|\\s*!window\\.lampa_settings\\.lang_use";

    // Shots plugin loader, removed so no shots tab appears.
    const string ShotsPattern = "include\\.push\\([^;]*?\\/plugin\\/shots[^;]*?;";

    // Search: TMDB source label and the CUB source removed.
    static readonly Regex TmdbTitleRx = new("title: \\u0027TMDB\\u0027", RegexOptions.Compiled);
    static readonly Regex CubGuardRx = new("if \\(sources\\$1\\[key\\]\\.discovery\\) \\{", RegexOptions.Compiled);

    // App logo in the header and the language screen.
    static readonly Regex LogoRx = new("\\./img/logo-icon\\.svg", RegexOptions.Compiled);

    // CUB browser plugins sport and tsarea, removed.
    static readonly Regex CubPluginRx = new("include\\.push\\(Utils\\$1\\.protocol\\(\\) \\+ object\\$2\\.cub_domain \\+ \\u0027/plugin/(?:sport|tsarea)\\u0027\\);", RegexOptions.Compiled);

    // Online plugin search source labels.
    static readonly Regex SpiderRx = new("addSourceSearch\\(\\u0027[^\\u0027]*\\u0027, \\u0027spider\\u0027\\)", RegexOptions.Compiled);
    static readonly Regex AnimeRx = new("addSourceSearch\\(\\u0027[^\\u0027]*\\u0027, \\u0027spider/anime\\u0027\\)", RegexOptions.Compiled);

    // Online plugin activity title prefix.
    static readonly Regex LampacPrefixRx = new("title: \\u0027Lampac - \\u0027", RegexOptions.Compiled);

    // Player: closing the player modal returns to the movie card
    // (voices + balansers) instead of jumping to the home screen.
    static readonly Regex PlayerBackRx = new("Player\\.callback\\(function \\(\\) \\{\\s*Controller\\.toggle\\('modal'\\);\\s*\\}\\);", RegexOptions.Compiled);

    // Player: on a failed stream resolve, switch to the next balanser.
    static readonly Regex PlayerOpenRx = new("preload\\(element, function \\(\\) \\{\\s*Player\\.play\\(element\\);", RegexOptions.Compiled);

    // Preloader: loading step/status texts replaced with a progress bar.
    static readonly Regex PreloaderRx = new("<div style=.{0,3}font-size: 1\\.5em; line-height: 1\\.6.{0,60}lp-step.{0,20}></div>.{0,20}<div style=.{0,3}font-size: 0\\.9em; opacity: 0\\.5.{0,60}lp-status.{0,20}></div>", RegexOptions.Compiled);

    public void Loaded(InitspaceModel baseconf)
    {
        modpath = baseconf.path;

        updateConf();
        EventListener.UpdateInitFile += updateConf;
        EventListener.AppReplace += OnAppReplace;

        Console.WriteLine("ThreeSet: custom client module loaded");
    }

    public void Dispose()
    {
        EventListener.UpdateInitFile -= updateConf;
        EventListener.AppReplace -= OnAppReplace;
    }

    void updateConf()
    {
        conf = ModuleInvoke.Init("ThreeSet", new ModuleBaseConf());
    }

    StringBuilder OnAppReplace(string name, EventAppReplace e)
    {
        if (e == null || e.bulder == null)
            return e == null ? null : e.bulder;

        string js = e.bulder.ToString();
        int hits = 0;

        if (string.Equals(name, "appjs", StringComparison.OrdinalIgnoreCase))
        {
            js = Count(js, LangPattern, ref hits, m => "true");
            js = Count(js, ShotsPattern, ref hits, m => string.Empty);
            js = Count(js, TmdbTitleRx, ref hits, m => "title: \u0027" + "По фильму" + "\u0027");
            js = Count(js, CubGuardRx, ref hits, m => "if (sources$1[key].discovery && key !== \"cub\") {");
            js = Count(js, LogoRx, ref hits, m => (e.host ?? string.Empty) + "/3set-logo.png");
            js = Count(js, CubPluginRx, ref hits, m => string.Empty);
            js = Count(js, PreloaderRx, ref hits, m => "<div class=\\\"threeset-progress\\\" style=\\\"width:min(60vw,380px);height:4px;background:rgba(255,255,255,.14);border-radius:2px;margin:2.2em auto 0;overflow:hidden;\\\"><div style=\\\"height:100%;width:40%;border-radius:2px;background:#fff;animation:threeset-slide 1.1s ease-in-out infinite;\\\"></div></div><style>@keyframes threeset-slide{0%{margin-left:-40%}100%{margin-left:100%}}</style>");
            js = Count(js, PlayerBackRx, ref hits, m => "Player.callback(function () { if (window.lampac_back_to_card) { window.lampac_back_to_card(); return; } Controller.toggle('modal'); });");
            js = Count(js, PlayerOpenRx, ref hits, m => "preload(element, function () { Player.play(element); if (window.lampac_on_play_error) { window.lampac_on_play_error(function () { if (window.lampac_next_balanser) window.lampac_next_balanser(); }); }");
        }
        else if (string.Equals(name, "online", StringComparison.OrdinalIgnoreCase))
        {
            js = Count(js, SpiderRx, ref hits, m => "addSourceSearch(\u0027" + "По источникам" + "\u0027, \u0027spider\u0027)");
            js = Count(js, AnimeRx, ref hits, m => "addSourceSearch(\u0027" + "Аниме" + "\u0027, \u0027spider/anime\u0027)");
            js = Count(js, LampacPrefixRx, ref hits, m => "title: \u0027" + "3set - " + "\u0027");
        }
        else
        {
            return e.bulder;
        }

        Console.WriteLine("ThreeSet AppReplace " + name + ": patches=" + hits);

        e.bulder.Clear();
        e.bulder.Append(js);
        return e.bulder;
    }

    static string Count(string input, string pattern, ref int hits, MatchEvaluator evaluator)
    {
        var rx = new Regex(pattern, RegexOptions.Compiled);
        int n = rx.Matches(input).Count;
        if (n > 0)
        {
            hits += n;
            input = rx.Replace(input, evaluator);
        }
        return input;
    }

    static string Count(string input, Regex rx, ref int hits, MatchEvaluator evaluator)
    {
        int n = rx.Matches(input).Count;
        if (n > 0)
        {
            hits += n;
            input = rx.Replace(input, evaluator);
        }
        return input;
    }
}
