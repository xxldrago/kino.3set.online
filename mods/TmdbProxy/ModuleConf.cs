using Shared.Models.Base;
using Shared.Models.Module;

namespace TmdbProxy;

public class ModuleConf : ModuleBaseConf
{
    public int httpversion { get; set; }

    public int cache_api { get; set; }

    public int cache_img { get; set; }

    public bool responseContentLength { get; set; }

    // Полный базовый URL вместо https://api.themoviedb.org
    // (например https://worker.dev/tmdb), пусто — прямой хост TMDB
    public string api_base { get; set; }

    // Полный базовый URL вместо https://image.tmdb.org
    // (например https://worker.dev/tmdbimg), пусто — прямой хост TMDB
    public string img_base { get; set; }


    public TmdbProxyApiConf proxyapi { get; set; }

    public TmdbProxyApiConf proxyimg { get; set; }
}


public class TmdbProxyApiConf : Iproxy
{
    public bool useproxy { get; set; }

    public bool useproxystream { get; set; }

    public string globalnameproxy { get; set; }

    public ProxySettings proxy { get; set; }
}

public class TmdbProxyImageConf : Iproxy
{
    public bool useproxy { get; set; }

    public bool useproxystream { get; set; }

    public string globalnameproxy { get; set; }

    public ProxySettings proxy { get; set; }
}
