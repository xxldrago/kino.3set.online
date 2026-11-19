(function () {
  "use strict";

  var TAG = "[3set]";

  function log(msg) {
    try {
      if (window.console && console.log) console.log(TAG + " " + msg);
    } catch (e) {}
  }

  function storageGet(k, d) {
    try {
      return Lampa.Storage.get(k, d);
    } catch (e) {
      return d;
    }
  }

  function storageSet(k, v) {
    try {
      Lampa.Storage.set(k, v);
    } catch (e) {}
  }

  // 1) Defaults: russian interface, tmdb search source instead of cub.
  // The first-launch language chooser itself is skipped server side.
  try {
    if (!storageGet("language", "")) storageSet("language", "ru");
    if (!storageGet("tmdb_lang", "")) storageSet("tmdb_lang", "ru");
    if (storageGet("source", "") === "cub") storageSet("source", "tmdb");
    if (storageGet("start_page", "") === "sisi") storageSet("start_page", "main");
  } catch (e) {}

  // 6) Torrents are not used: the flag removes the menu item and the card
  // torrent button, and is read by the menu right after plugins load.
  // Plugins section of settings is removed by the same kind of flag.
  try {
    window.lampa_settings = window.lampa_settings || {};
    window.lampa_settings.torrents_use = false;
    window.lampa_settings.plugins_use = false;
  } catch (e) {}

  // 5+6) Visible brand cleanup. Text nodes only, markup and code untouched.
  // Longer keys first so Lampac is replaced before Lampa.
  var REPLACEMENTS = [
    ["Lampac", "3set"],
    ["Lampa", "3set"],
    ["CUB", "3set"],
    ["Cub", "3set"]
  ];

  function hasBrand(v) {
    return v.indexOf("Lampac") !== -1 || v.indexOf("Lampa") !== -1 || v.indexOf("CUB") !== -1 || v.indexOf("Cub") !== -1;
  }

  function replaceBrands(v) {
    var nv = v;
    for (var i = 0; i < REPLACEMENTS.length; i++) {
      nv = nv.split(REPLACEMENTS[i][0]).join(REPLACEMENTS[i][1]);
    }
    return nv;
  }

  function walkText(root) {
    try {
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
      var n;
      while ((n = w.nextNode())) {
        var p = n.parentNode;
        if (!p) continue;
        var tag = p.nodeName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT") continue;
        if (!n.nodeValue || !hasBrand(n.nodeValue)) continue;
        var nv = replaceBrands(n.nodeValue);
        if (nv !== n.nodeValue) n.nodeValue = nv;
      }
    } catch (e) {}
  }

  function fixTitle() {
    try {
      if (document.title && hasBrand(document.title)) document.title = replaceBrands(document.title);
    } catch (e) {}
  }

  // Preloader (.welcome boot screen): the background image itself is our
  // splash, served via nginx override, so nothing is injected here.

  // 6) The switch back to CUB button is pointless with tmdb default, hide it.
  // 8) Adult leftovers: menu buttons and start page options of the sisi
  // plugin some clients installed earlier. Exact labels only, nothing else.
  // 11) Fallback hide for the shots entry if the server side loader patch missed.
  var ADULT_LABELS = ["Клубничка", "Strawberry", "Полуничка", "草莓"];

  function hideByExactText(root) {
    try {
      var els = root.querySelectorAll ? root.querySelectorAll(".selector, .selectbox-item, .menu__list div") : [];
      for (var i = 0; i < els.length; i++) {
        var t = (els[i].textContent || "").trim();
        if (t === "Сменить источник на CUB" || t === "Сменить источник на 3set" || t === "Shots") {
          els[i].style.display = "none";
          continue;
        }
        for (var k = 0; k < ADULT_LABELS.length; k++) {
          if (t === ADULT_LABELS[k]) {
            els[i].style.display = "none";
            break;
          }
        }
      }
    } catch (e) {}
  }

  // 4) Pressing Watch opens online immediately, no side menu.
  // The original node stays in place (no focus bugs): core handlers are
  // detached with off() and ours is attached instead. Order independent.
  // The online screen header keeps the Watch title.
  try {
    Lampa.Lang.add({
      title_online: {
        ru: "Смотреть",
        en: "Watch",
        uk: "Дивитися",
        zh: "观看"
      }
    });
  } catch (e) {}

  function openOnline(movie) {
    try {
      var search = movie.title || "";
      var clarification = false;
      try {
        var all = Lampa.Storage.get("clarification_search", "{}");
        if (typeof all === "string") all = JSON.parse(all);
        var id = Lampa.Utils.hash(movie.number_of_seasons ? movie.original_name : movie.original_title);
        if (all && all[id]) {
          search = all[id];
          clarification = true;
        }
      } catch (e2) {}
      var title = "Смотреть";
      try {
        title = Lampa.Lang.translate("title_online");
      } catch (e3) {}
      Lampa.Activity.push({
        url: "",
        title: title,
        component: "lampac",
        search: search,
        search_one: movie.title,
        search_two: movie.original_title,
        movie: movie,
        page: 1,
        clarification: clarification
      });
    } catch (err) {}
  }

  function rebindPlayToOnline(e) {
    try {
      var movie = e.data && e.data.movie;
      if (!movie) return;
      var render = e.object.activity.render();
      if (!render.find(".lampac--button").length) return;
      var playBtn = render.find(".button--play");
      if (!playBtn.length) return;
      playBtn.off("hover:enter");
      playBtn.on("hover:enter", function () {
        openOnline(movie);
      });
      log("play rebound straight to online");
    } catch (err) {}
  }

  // Trailers button on the movie page. Core renders .view--trailer only
  // when it already has videos data; otherwise we add our own button
  // backed by TMDB videos through our proxy and the stock player.
  function ensureTrailerButton(e) {
    try {
      var movie = e.data && e.data.movie;
      if (!movie) return;
      var render = e.object.activity.render();
      var box = render.find(".full-start-new__buttons");
      if (!box.length) return;
      if (box.find(".view--trailer").length || box.find(".view--trailer-3set").length) return;
      if (box.attr("data-3set-trailer") === "1") return;
      box.attr("data-3set-trailer", "1");
      var tmdbId = parseInt(movie.id, 10);
      if (!tmdbId) return;
      var key = "";
      try {
        key = Lampa.TMDB.key ? Lampa.TMDB.key() : "";
      } catch (e2) {}
      if (!key) return;
      var isTv = !!(movie.number_of_seasons || movie.serial || movie.method === "tv");
      var uid = "";
      try {
        uid = Lampa.Storage.get("lampac_unic_id", "");
      } catch (e3) {}
      var origin = location.protocol + "//" + location.host;
      var url = origin + "/tmdb/api/3/" + (isTv ? "tv" : "movie") + "/" + tmdbId + "/videos?language=ru-RU&api_key=" + encodeURIComponent(key) + "&uid=" + encodeURIComponent(uid);
      var net = new Lampa.Reguest();
      net.timeout(12000);
      net.silent(url, function (json) {
        try {
          var results = (json && json.results) || [];
          var vids = [];
          for (var i = 0; i < results.length; i++) {
            if (results[i] && results[i].site === "YouTube" && results[i].key) vids.push(results[i]);
          }
          if (!vids.length) return;
          var label = "Трейлеры";
          try {
            label = Lampa.Lang.translate("full_trailers");
          } catch (e4) {}
          var btn = $("<div class=\"full-start__button selector view--trailer-3set\"><svg><use xlink:href=\"#sprite-trailer\"></use></svg><span>" + label + "</span></div>");
          var anchor = box.find(".button--play");
          if (anchor.length) anchor.after(btn);
          else box.append(btn);
          btn.on("hover:enter", function () {
            playTrailers(vids);
          });
          log("trailer button added");
        } catch (e5) {}
      }, function () {});
    } catch (err) {}
  }

  function playTrailers(vids) {
    try {
      function toItem(v) {
        return {
          title: v.name || "Trailer",
          url: "https://www.youtube.com/watch?v=" + v.key,
          youtube: true,
          id: v.key
        };
      }
      if (vids.length === 1) {
        var one = toItem(vids[0]);
        Lampa.Player.play(one);
        Lampa.Player.playlist([one]);
        return;
      }
      var items = [];
      for (var i = 0; i < vids.length; i++) items.push(toItem(vids[i]));
      Lampa.Select.show({
        title: "YouTube - " + "Трейлеры",
        items: items,
        onSelect: function (a) {
          Lampa.Player.play(a);
          Lampa.Player.playlist(items);
        },
        onBack: function () {
          Lampa.Controller.toggle("content");
        }
      });
    } catch (err) {}
  }

  try {
    Lampa.Listener.follow("full", function (e) {
      if (e && e.type === "complite") {
        rebindPlayToOnline(e);
        ensureTrailerButton(e);
        setTimeout(function () {
          rebindPlayToOnline(e);
        }, 800);
      }
    });
  } catch (e) {}

  // 12) Settings -> "Приложение": download link for the branded Android build.
  // The APK is served by Lampac itself (/lampac.apk, prebuilt fallback), so the
  // link works from any domain the app was opened with.
  function openApk() {
    try {
      var url = location.protocol + "//" + location.host + "/lampac.apk";
      var nativeOpened = false;
      try {
        // Native shell (Android app / TV box): hand the link to the system browser
        if (Lampa.Platform && Lampa.Platform.is("android") && Lampa.Android && typeof Lampa.Android.openBrowser === "function") {
          Lampa.Android.openBrowser(url);
          nativeOpened = true;
        }
      } catch (e) {}
      if (nativeOpened) return;
      if (typeof window.open === "function") {
        window.open(url, "_blank");
        return;
      }
      location.href = url;
    } catch (e) {}
  }

  function registerApkSetting() {
    try {
      if (!window.Lampa || !Lampa.SettingsApi) return;
      if (window.__threeset_apk_registered) return;
      window.__threeset_apk_registered = true;

      var component = "threeset_android";

      if (typeof Lampa.SettingsApi.addComponent === "function") {
        Lampa.SettingsApi.addComponent({
          component: component,
          name: "Приложение",
          after: "interface",
          icon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.6 9.48l1.85-3.2a.38.38 0 0 0-.66-.38l-1.87 3.24A11.4 11.4 0 0 0 12 8.1c-1.75 0-3.39.4-4.88 1.05L5.25 5.9a.38.38 0 0 0-.66.38l1.85 3.2A9.6 9.6 0 0 0 2.2 17h19.6a9.6 9.6 0 0 0-4.2-7.52M7.05 14.3a1.06 1.06 0 1 1 0-2.12 1.06 1.06 0 0 1 0 2.12m9.9 0a1.06 1.06 0 1 1 0-2.12 1.06 1.06 0 0 1 0 2.12"/></svg>'
        });
      }

      Lampa.SettingsApi.addParam({
        component: component,
        param: { name: "threeset_apk", type: "button" },
        field: {
          name: "Скачать приложение для Android",
          description: "APK для телефона и ТВ-приставки"
        },
        onChange: openApk
      });
    } catch (e) {}
  }

  // 9+10) Hide settings sections and params via CSS. Values stay intact,
  // tmdb proxy keeps working, it is only hidden from the settings screen.
  // 2) Profile button in the header is hidden.
  // 1) Notifications: only the first tab is shown; the "all" tab still
  //    aggregates every notice, so nothing disappears from the list.
  // 3) Remote configuration settings item and the terminal item are hidden.
  // 4) Menu: releases, information and console items are hidden.
  // Feed is hidden the same way; it is not part of settings flags.
  var HIDE_SELECTORS = [
    ".settings-folder[data-component=\"account\"]",
    ".settings-folder[data-component=\"parser\"]",
    ".settings-folder[data-component=\"server\"]",
    ".settings-folder[data-component=\"tmdb\"]",
    ".settings-folder[data-component=\"plugins\"]",
    ".settings-folder[data-component=\"pirate_store\"]",
    ".settings-folder[data-component=\"remote_configuration\"]",
    ".settings-param[data-name=\"terminal\"]",
    ".full-start-new__buttons:has(.button--play) .lampac--button",
    ".open--profile",
    ".navigation-tabs__button:not(:first-child)",
    ".navigation-tabs__split",
    ".menu__item[data-action=\"relise\"]",
    ".menu__item[data-action=\"about\"]",
    ".menu__item[data-action=\"console\"]",
    ".menu__item[data-action=\"feed\"]",
    ".settings-param[data-name=\"parser_use\"]",
    ".settings-param[data-name=\"account_use\"]",
    ".settings-param[data-name=\"cub_domain\"]",
    ".settings-param[data-name^=\"torrserver_\"]",
    ".settings-param[data-name^=\"tmdb_\"]",
    ".settings-param[data-name^=\"proxy_tmdb\"]",
    ".settings-param[data-name^=\"jackett_\"]",
    ".settings-param[data-name^=\"prowlarr_\"]"
  ];

  // The 3set logo is a wide wordmark: keep its aspect ratio on the
  // language screen instead of the square box the stock mark expects.
  var LOGO_CSS = ".lang__logo img{width:auto;height:4em;}";

  // Telegram gate: make the overlay scrollable on short viewports so the
  // QR and the button are always reachable. Centered when content is short.
  var GATE_CSS = "#tg-auth-gate-overlay{align-items:flex-start !important;overflow-y:auto !important;}" +
    ".tg-auth-gate__shell{margin:auto !important;max-height:none !important;}";

  function injectCss() {
    try {
      if (document.getElementById("threeset-hide")) return;
      var st = document.createElement("style");
      st.id = "threeset-hide";
      st.type = "text/css";
      st.appendChild(document.createTextNode(HIDE_SELECTORS.join(",") + "{display:none !important;}" + LOGO_CSS + GATE_CSS));
      (document.head || document.documentElement).appendChild(st);
    } catch (e) {}
  }

  // 2) Leaving the player returns to the movie card (voices + balansers)
  // instead of jumping to the home screen. The server patches the player
  // close callback to call this hook first.
  function hookPlayerBack() {
    try {
      if (window.lampac_back_to_card) return;
      window.lampac_back_to_card = function () {
        try {
          var act = Lampa.Activity.active();
          if (act && act.activity && act.activity.component === "lampac") {
            Lampa.Activity.back();
            return;
          }
        } catch (e) {}
      };
    } catch (e) {}
  }

  // 3) On a failed stream resolve, switch to the next balanser instead of
  // showing a dead end. The server patches the play path to call this.
  function hookNextBalanser() {
    try {
      if (window.lampac_next_balanser) return;
      window.lampac_next_balanser = function () {
        try {
          var act = Lampa.Activity.active();
          if (!act || !act.activity || act.activity.component !== "lampac") return;
          var keys = Lampa.Arrays.getKeys(window.lampac_sources || {});
          if (keys.length < 2) {
            Lampa.Noty.show("Нет других источников");
            return;
          }
          var cur = Lampa.Storage.get("online_balanser", keys[0]);
          var indx = keys.indexOf(cur);
          var next = keys[indx + 1] || keys[0];
          Lampa.Storage.set("online_balanser", next);
          Lampa.Activity.replace();
        } catch (e) {}
      };
    } catch (e) {}
  }

  // 3b) Player error hook: called by the server patch right after
  // Player.play(); if the stream fails, switch balanser automatically.
  function hookPlayError() {
    try {
      if (window.lampac_on_play_error) return;
      window.lampac_on_play_error = function (onError) {
        try {
          var timer = setTimeout(function () {
            if (typeof onError === "function") onError();
          }, 12000);
          var orig = window.lampac_next_balanser;
          window.lampac_next_balanser = function () {
            clearTimeout(timer);
            if (typeof orig === "function") orig();
          };
        } catch (e) {}
      };
    } catch (e) {}
  }

  function applyAll() {
    hookPlayerBack();
    hookNextBalanser();
    hookPlayError();
    walkText(document.body);
    fixTitle();
    hideByExactText(document);
  }

  var scheduled = false;
  function scheduleApply() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(function () {
      scheduled = false;
      applyAll();
    }, 350);
  }

  try {
    injectCss();
    applyAll();
    if (window.appready) registerApkSetting();
    else {
      Lampa.Listener.follow("app", function (e) {
        if (e && e.type === "ready") registerApkSetting();
      });
    }
    if (window.MutationObserver && document.body) {
      var obs = new MutationObserver(function () {
        scheduleApply();
      });
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  } catch (e) {}

  log("loaded");
})();
