using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shared;
using Shared.Attributes;
using Shared.Services;

namespace ThreeSet;

public class ThreeSetController : BaseController
{
    #region 3set.js
    [HttpGet, AllowAnonymous]
    [Staticache(20, always: true, setHeadersNoCache: true)]
    [Route("3set.js")]
    public ActionResult Plugin()
    {
        string js = FileCache.ReadAllText(ModInit.modpath + "/3set.js", "3set.js", saveCache: false);
        return ContentTo(js, "application/javascript; charset=utf-8");
    }
    #endregion

    #region 3set-logo.png
    [HttpGet, AllowAnonymous]
    [Staticache(1440, always: true)]
    [Route("3set-logo.png")]
    public ActionResult Logo()
    {
        string path = ModInit.modpath + "/logo.png";

        if (!System.IO.File.Exists(path))
            return NotFound();

        return File(System.IO.File.ReadAllBytes(path), "image/png");
    }
    #endregion
}
