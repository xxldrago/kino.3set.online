// Cloudflare Worker: TMDB + киносайты каталога (+ опционально Telegram).
//
// Этот файл — для cold-tooth-ec8c.xxldrago.workers.dev
// Telegram-only воркер rapid-frog-edb4 НЕ трогаем.
//
// Зачем: сервер Lampac стоит у хостера, который блокирует
// api.themoviedb.org / image.tmdb.org и часть хостов каталога
// (kinobase, filmix, eneyida, kinoukr, rezka). Воркер ходит в них
// со стороны Cloudflare, сервер видит только *.workers.dev.
//
// Маршруты:
//   /tmdb/3/...                     -> https://api.themoviedb.org/3/...  (+ api_key)
//   /tmdbimg/t/p/...                -> https://image.tmdb.org/t/p/...    (кеш на edge)
//   /site/<host>/<path>             -> https://<host>/<path> (allowlist)
//   /bot<token>/<method>            -> api.telegram.org (не используется на cold-tooth)
//   /file/bot<token>/<path>         -> api.telegram.org
//   /                               -> короткая справка
//
// Деплой (без CLI, через дашборд):
//   1. dash.cloudflare.com -> Workers & Pages
//      -> cold-tooth-ec8c -> Edit code.
//   2. Ctrl+A, удалить всё, вставить этот файл целиком.
//   3. Deploy.
//   4. Проверка:
//        GET /tmdb/3/configuration            -> JSON TMDB
//        GET /site/kinobase.org/              -> HTML
//        GET /site/filmix.gg/                 -> HTML
//        GET /site/kinoukr.tv/films/          -> HTML (не "Attention Required")
//
// Ключ TMDB (v3) зашит ниже. Чтобы сменить — поменяйте TMDB_API_KEY и Deploy.

const TMDB_API_HOST = "https://api.themoviedb.org";
const TMDB_IMG_HOST = "https://image.tmdb.org";
const TMDB_API_KEY = "539c809b1fdede0daeb41034c3042a41";

// Чистый браузерный UA для /site/ — не пробрасываем UA/заголовки
// с VPS (datacenter fingerprint), иначе CF на kinoukr/eneyida
// отвечает "Attention Required".
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

// Хосты каталога, заблокированные на VPS. Только они доступны через /site/.
const SITE_ALLOW = new Set([
  "rezka.ag",
  "static.hdrezka.ac",
  "kinobase.org",
  "filmix.gg",
  "thumbs.filmix.gg",
  "eneyida.tv",
  "kinoukr.tv",
]);

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, HEAD, OPTIONS",
  "access-control-allow-headers": "*",
};

// In-memory cookie jar для Anubis (живёт в изоляте; при cold start решается заново).
const anubisCookies = new Map(); // host -> { cookie: string, exp: number }

function plain(text, status = 200, extra = {}) {
  return new Response(text, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", ...CORS, ...extra },
  });
}

// Пробрасываем заголовки клиента для TMDB/Telegram.
function forwardHeaders(request, keepBodyJson = false) {
  const headers = new Headers(request.headers);
  headers.delete("cf-connecting-ip");
  headers.delete("cf-ipcountry");
  headers.delete("cf-ray");
  headers.delete("cf-visitor");
  headers.delete("host");
  headers.delete("cf-ew-via");
  if (keepBodyJson) headers.set("accept", "application/json");
  return headers;
}

// Для /site/ — «чистые» браузерные заголовки + точечный проброс AJAX-хедеров
// (filmix loader.php требует x-requested-with / referer).
// Не пробрасываем UA с VPS: CF режет datacenter fingerprint.
function siteHeaders(siteHost, request, extraCookie) {
  const src = request ? request.headers : null;
  const isAjax =
    src &&
    ((src.get("x-requested-with") || "").toLowerCase() === "xmlhttprequest" ||
      (src.get("sec-fetch-mode") || "").toLowerCase() === "cors");

  const headers = new Headers({
    "user-agent": BROWSER_UA,
    "accept-language": "ru-RU,ru;q=0.9,uk-UA,uk;q=0.8,en;q=0.7",
    "cache-control": "no-cache",
    pragma: "no-cache",
  });

  if (isAjax) {
    headers.set("accept", src.get("accept") || "*/*");
    headers.set("referer", src.get("referer") || "https://" + siteHost + "/");
    headers.set("sec-fetch-dest", src.get("sec-fetch-dest") || "empty");
    headers.set("sec-fetch-mode", "cors");
    headers.set("sec-fetch-site", src.get("sec-fetch-site") || "same-origin");
    headers.set("x-requested-with", "XMLHttpRequest");
    const ct = src.get("content-type");
    if (ct) headers.set("content-type", ct);
    const origin = src.get("origin");
    if (origin) headers.set("origin", "https://" + siteHost);
  } else {
    headers.set(
      "accept",
      "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8"
    );
    headers.set("referer", "https://" + siteHost + "/");
    headers.set("sec-fetch-dest", "document");
    headers.set("sec-fetch-mode", "navigate");
    headers.set("sec-fetch-site", "none");
    headers.set("sec-fetch-user", "?1");
    headers.set("upgrade-insecure-requests", "1");
  }

  if (extraCookie) headers.set("cookie", extraCookie);
  return headers;
}

function collectSetCookie(resp) {
  if (typeof resp.headers.getSetCookie === "function") {
    return resp.headers.getSetCookie();
  }
  const one = resp.headers.get("set-cookie");
  return one ? [one] : [];
}

function cookieHeaderFromSetCookies(setCookies) {
  return setCookies
    .map((c) => c.split(";")[0].trim())
    .filter(Boolean)
    .join("; ");
}

async function telegram(request, url) {
  const target = "https://api.telegram.org" + url.pathname + url.search;
  return fetch(target, {
    method: request.method,
    headers: forwardHeaders(request),
    body:
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : request.body,
    redirect: "manual",
  });
}

async function tmdbApi(request, url) {
  const suffix = url.pathname.slice("/tmdb".length) || "/";
  const search = new URLSearchParams(url.search);
  if (!search.has("api_key")) search.set("api_key", TMDB_API_KEY);

  const target = TMDB_API_HOST + suffix + "?" + search.toString();
  const resp = await fetch(target, {
    method: request.method,
    headers: forwardHeaders(request, true),
    body:
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : request.body,
    redirect: "follow",
    cf: { cacheEverything: false },
  });

  const headers = new Headers(resp.headers);
  headers.set("x-tmdb-via", "worker");
  headers.set("access-control-allow-origin", "*");

  return new Response(resp.body, {
    status: resp.status,
    statusText: resp.statusText,
    headers,
  });
}

async function tmdbImage(request, url) {
  const suffix = url.pathname.slice("/tmdbimg".length) || "/";
  const target = TMDB_IMG_HOST + suffix + url.search;

  const resp = await fetch(target, {
    method: request.method,
    headers: forwardHeaders(request),
    body:
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : request.body,
    redirect: "follow",
    cf: {
      cacheEverything: true,
      cacheTtl: 60 * 60 * 24 * 7,
      cacheTtlByStatus: { "200-299": 60 * 60 * 24 * 7, "404": 60, "500-599": 0 },
    },
  });

  const headers = new Headers(resp.headers);
  headers.set("x-tmdb-via", "worker");
  headers.set("access-control-allow-origin", "*");
  headers.set("cache-control", "public, max-age=604800");

  return new Response(resp.body, {
    status: resp.status,
    statusText: resp.statusText,
    headers,
  });
}

// Anubis "fast" PoW: sha256(randomData + nonce) с difficulty ведущих hex-нулей.
async function solveAnubisPow(randomData, difficulty) {
  const enc = new TextEncoder();
  const prefixBytes = Math.floor(difficulty / 2);
  const odd = difficulty % 2 !== 0;
  let nonce = 0;

  for (;;) {
    const buf = await crypto.subtle.digest(
      "SHA-256",
      enc.encode(randomData + String(nonce))
    );
    const bytes = new Uint8Array(buf);
    let ok = true;
    for (let i = 0; i < prefixBytes; i++) {
      if (bytes[i] !== 0) {
        ok = false;
        break;
      }
    }
    if (ok && odd && bytes[prefixBytes] >> 4 !== 0) ok = false;
    if (ok) {
      let hex = "";
      for (let i = 0; i < bytes.length; i++)
        hex += bytes[i].toString(16).padStart(2, "0");
      return { nonce, hash: hex };
    }
    nonce++;
  }
}

function parseAnubisChallenge(html) {
  const m = html.match(
    /<script id="anubis_challenge" type="application\/json">([\s\S]*?)<\/script>/
  );
  if (!m) return null;
  try {
    return JSON.parse(m[1].trim());
  } catch {
    return null;
  }
}

// Обход Anubis (PoW) для rezka.ag: challenge → pass-challenge → cookie → retry.
// На free plan CPU ~10ms: difficulty<=2 обычно успевает, >=4 — нет.
async function fetchWithAnubis(target, request, siteHost) {
  const cached = anubisCookies.get(siteHost);
  const cookie = cached && cached.exp > Date.now() ? cached.cookie : null;

  let resp = await fetch(target, {
    method: "GET",
    headers: siteHeaders(siteHost, request, cookie),
    redirect: "follow",
  });

  const ctype = (resp.headers.get("content-type") || "").toLowerCase();
  if (!ctype.includes("text/html")) return resp;

  const html = await resp.text();
  if (!html.includes("anubis_challenge")) {
    const out = new Headers(resp.headers);
    out.set("x-site-via", "worker");
    out.set("access-control-allow-origin", "*");
    out.delete("content-security-policy");
    out.delete("content-security-policy-report-only");
    out.delete("strict-transport-security");
    return new Response(html, {
      status: resp.status,
      statusText: resp.statusText,
      headers: out,
    });
  }

  const ch = parseAnubisChallenge(html);
  if (!ch || !ch.challenge || !ch.rules) {
    return plain("anubis: bad challenge", 502);
  }

  // difficulty>=4 на free Workers почти всегда упирается в CPU limit.
  if ((ch.rules.difficulty || 0) >= 4) {
    return plain(
      "anubis: difficulty=" +
        ch.rules.difficulty +
        " too high for Workers CPU limit",
      503
    );
  }

  const t0 = Date.now();
  const { nonce, hash } = await solveAnubisPow(
    ch.challenge.randomData,
    ch.rules.difficulty
  );
  const elapsed = Date.now() - t0;

  const challengeCookies = cookieHeaderFromSetCookies(collectSetCookie(resp));

  const passUrl =
    "https://" +
    siteHost +
    "/.within.website/x/cmd/anubis/api/pass-challenge?" +
    new URLSearchParams({
      id: ch.challenge.id,
      response: hash,
      nonce: String(nonce),
      redir: target,
      elapsedTime: String(elapsed),
    }).toString();

  const passResp = await fetch(passUrl, {
    method: "GET",
    headers: siteHeaders(siteHost, request, challengeCookies),
    redirect: "manual",
  });

  const authCookies = cookieHeaderFromSetCookies(collectSetCookie(passResp));
  const merged = [challengeCookies, authCookies].filter(Boolean).join("; ");

  if (merged) {
    anubisCookies.set(siteHost, {
      cookie: merged,
      exp: Date.now() + 6 * 60 * 60 * 1000,
    });
  }

  return fetch(target, {
    method: "GET",
    headers: siteHeaders(siteHost, request, merged),
    redirect: "follow",
  });
}

// Проксирует запрос к хосту каталога из allowlist.
async function siteProxy(request, url) {
  const rest = url.pathname.slice("/site".length);
  const m = rest.match(/^\/([a-z0-9.-]+)(\/.*)?$/i);

  if (!m) return plain("bad site route", 400);

  const siteHost = m[1].toLowerCase();

  if (!SITE_ALLOW.has(siteHost))
    return plain("host not allowed: " + siteHost, 403);

  const target = "https://" + siteHost + (m[2] || "/") + url.search;
  const isImage = /\.(jpe?g|png|webp|gif|avif|svg)(\?|$)/i.test(m[2] || "");
  const needsAnubis = siteHost === "rezka.ag" && !isImage;
  const method = request.method || "GET";
  const canHaveBody = method !== "GET" && method !== "HEAD";

  // Для картинок — упрощённые заголовки (без navigate).
  const imgHeaders = new Headers({
    "user-agent": BROWSER_UA,
    accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    referer: "https://" + siteHost + "/",
  });

  const resp = needsAnubis
    ? await fetchWithAnubis(target, request, siteHost)
    : await fetch(target, {
        method,
        headers: isImage ? imgHeaders : siteHeaders(siteHost, request),
        body: canHaveBody ? request.body : undefined,
        redirect: "follow",
        // HTML/AJAX не кешируем: иначе 403 от CF залипает на edge.
        // Картинки — да, на неделю.
        cf: isImage
          ? {
              cacheEverything: true,
              cacheTtl: 60 * 60 * 24 * 7,
              cacheTtlByStatus: {
                "200-299": 60 * 60 * 24 * 7,
                "404": 60,
                "500-599": 0,
              },
            }
          : { cacheEverything: false },
      });

  if (resp.headers.get("x-site-via") === "worker") return resp;

  const headers = new Headers(resp.headers);
  headers.set("x-site-via", "worker");
  headers.set("access-control-allow-origin", "*");
  headers.delete("content-security-policy");
  headers.delete("content-security-policy-report-only");
  headers.delete("strict-transport-security");

  if (isImage) headers.set("cache-control", "public, max-age=604800");
  else headers.set("cache-control", "no-store");

  return new Response(resp.body, {
    status: resp.status,
    statusText: resp.statusText,
    headers,
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }

    if (url.pathname.startsWith("/bot") || url.pathname.startsWith("/file")) {
      return telegram(request, url);
    }

    if (url.pathname === "/tmdbimg" || url.pathname.startsWith("/tmdbimg/")) {
      return tmdbImage(request, url);
    }

    if (url.pathname === "/tmdb" || url.pathname.startsWith("/tmdb/")) {
      return tmdbApi(request, url);
    }

    if (url.pathname === "/site" || url.pathname.startsWith("/site/")) {
      return siteProxy(request, url);
    }

    if (url.pathname === "/" || url.pathname === "") {
      return plain(
        [
          "lampac forwarder (cold-tooth) v2",
          "",
          "  /tmdb/3/...             -> api.themoviedb.org (api_key injected)",
          "  /tmdbimg/t/p/...        -> image.tmdb.org (edge cached)",
          "  /site/<host>/<path>     -> allowlisted catalog hosts (AJAX+POST ok)",
          "  /bot<token>/<method>    -> api.telegram.org (unused here)",
        ].join("\n")
      );
    }

    return plain("not found", 404);
  },
};
