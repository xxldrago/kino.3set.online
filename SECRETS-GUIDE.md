# SECRETS-GUIDE.md — секреты Lampac: где взять, куда положить, как проверить

Операторский гайд по всем шести секретам стенда (14 модулей + dual-auth + Tg-notify, Phase 1–3).
Прочитайте сверху вниз и выполняйте по порядку: после каждого секрета — строка чек-листа
«где взять → куда положить → как проверить». Финальный сводный чек-лист — в конце файла,
ротация плейсхолдеров Phase 2–3 — в разделе «Ротация», внешняя проверка — в разделе «VPS».

> ⚠️ **Главное правило.** Реальные токены и ключи живут ТОЛЬКО в gitignored runtime-файлах
> `lampac-docker/config/init.conf` и `lampac-docker/config/passwd`. В репозиторий коммитятся
> только плейсхолдеры. Этот файл содержит процедуры и плейсхолдеры — ни одного реального секрета.

Шесть секретов (D-02): `bot_token`, `tmdb_api_key`, `trakt_client_id`, `kp_api_key`,
`mutations_api_secret`, логины `accsdb`. Плюс root-пароль (`passwd`, не JSON — см. раздел 0).

---

## 0. Подготовка runtime-каталога и root-пароля

Источник истины — шапка `docker-compose.yaml` (строки 4–7), цитата дословно:

```
#   1. Create host dirs: mkdir -p lampac-docker/config lampac-docker/plugins
#   2. Copy config: cp config/example.init.conf lampac-docker/config/init.conf
#   3. Root password (one line): printf '%s' 'your_strong_password' > lampac-docker/config/passwd
```

Выполнить (адаптация под этот репозиторий — см. примечание ниже):

```bash
mkdir -p lampac-docker/config lampac-docker/plugins
cp config/phase1.init.conf lampac-docker/config/init.conf
printf '%s' 'ваш_надёжный_пароль' > lampac-docker/config/passwd
```

> **Примечание про шаг 2.** В шапке compose указан `config/example.init.conf` (апстрим-дефолт без
> наших модулей). Версионированная конфигурация проекта — `config/phase1.init.conf` (14 модулей,
> dual-auth, Tg-notify, WAF). Копируйте именно его: все секреты ниже вписываются
> в `lampac-docker/config/init.conf` — runtime-копию этого файла.

**Проверка root-пароля:** анонимный запрос к админке не отдаёт данных — с localhost это 302
на страницу входа (`/adminpanel` → `/adminpanel/auth`, парольная форма, без данных), API-подмаршрут
`/adminpanel/api/settings` — 404-маскинг даже с localhost. Вход — через `/adminpanel/auth`,
cookie `accspasswd`. Пароль храните только в `lampac-docker/config/passwd` (одна строка, без
перевода строки — именно так пишет `printf '%s'`).

| Где взять | Куда положить | Как проверить |
|-----------|---------------|---------------|
| Придумать: длинный случайный пароль | `lampac-docker/config/passwd` (одна строка, ТОЛЬКО runtime, никогда в git) | `/adminpanel/auth` принимает пароль и выдаёт cookie; без cookie — ни байта данных |

---

## Включение (порядок шагов)

1. Выполните раздел 0 (каталоги, копия конфига, `passwd`).
2. Получите шесть секретов (разделы 1–6) и впишите их в `lampac-docker/config/init.conf`.
3. Проверьте паритет `mutations_api_secret` (раздел 5): значения в секциях `TelegramAuth`
   и `TelegramAuthBot` обязаны совпадать посимвольно.
4. Пересоздайте контейнер (НЕ bare restart — restart отдаёт stale cache):
   `docker compose down && docker compose up -d`.
5. Прогоните проверки из каждого раздела и финальный чек-лист.

> ⛔ **Без секрета — мёртво.** При `enable: true` и пустом `bot_token` long polling
> Tg-notify **не стартует** — в лог пишется предупреждение, подписки не проверяются, уведомлений нет
> (и таймер `CheckAll` взводится только после живого handshake с Telegram). Без `tmdb_api_key`
> нет обложек и описаний эпизодов. С несовпадающим `mutations_api_secret` админка TelegramAuth
> не отвечает (401-подобный отказ round-trip).

---

## 1. `bot_token` — токен Telegram-бота (обе роли, v1 — один бот)

В v1 обе роли обслуживает **один бот `kino3set_bot`** (решение Roadmap: второй бот — v2, OPS-03).
Поэтому значение вписывается **одинаково в два поля** runtime-конфига:
`TelegramAuthBot.bot_token` (auth-бот: коды входа, привязка) и `TelegramBot.bot_token`
(notify-бот: подписки, уведомления о сериях).

**Где взять:** [@BotFather](https://t.me/BotFather) → `/newbot` (для существующего `kino3set_bot` —
`/mybots` → показать/отозвать токен). Токен вида `123456789:AAH…` (цифры, двоеточие, ~35 символов).

**Куда положить:** `lampac-docker/config/init.conf`, ТОЛЬКО туда, в оба поля сразу:

```json
"TelegramAuthBot": { "bot_token": "ВСТАВЬТЕ_ТОКЕН_KINO3SET_BOT" },
"TelegramBot":     { "bot_token": "ВСТАВЬТЕ_ТОКЕН_KINO3SET_BOT" }
```

**Как проверить (per-bot, по отдельности — никогда не считайте «один завёлся, значит оба ок»):**

- Auth-сторона: в логе контейнера строка вида `@kino3set_bot — Telegram API OK` (живой GetMe-handshake);
  round-trip из раздела 5 отвечает 200.
- Notify-сторона: в логе — старт polling без 401 от Telegram (`Bot non-null, IsRunning true`);
  `GET /api/tg/link` отдаёт ссылку привязки вида `/start link_{uid}`.

| Где взять | Куда положить | Как проверить |
|-----------|---------------|---------------|
| BotFather → `/newbot` (v1: один бот `kino3set_bot` на обе роли) | `lampac-docker/config/init.conf`: `TelegramAuthBot.bot_token` И `TelegramBot.bot_token` — одинаковое значение, ТОЛЬКО runtime | Per-bot: `@… — Telegram API OK` в логах + `/api/tg/link` отдаёт deep-link; placeholder даёт Telegram 401 и молчащий polling |

---

## 2. `tmdb_api_key` — ключ TMDB v3 (обложки и описания)

**Где взять:** [themoviedb.org](https://www.themoviedb.org/) → Settings → API → ключ v3
(не v4 read-access-token — модулю нужен именно v3-ключ).

**Куда положить:** `lampac-docker/config/init.conf` → `TelegramBot.tmdb_api_key`.

**Как проверить:** в уведомлениях о новых сериях появляются обложка кадра и описание эпизода
(до 300 символов); без ключа — только текст без covers/descriptions. В логе пропадает TMDB 401 —
деградированный placeholder-маркер Phase 3 (Telegram 401 + TMDB 401) должен уйти полностью.

| Где взять | Куда положить | Как проверить |
|-----------|---------------|---------------|
| TMDB Settings → API (ключ v3) | `lampac-docker/config/init.conf`: `TelegramBot.tmdb_api_key`, ТОЛЬКО runtime | Обложки/описания в уведомлениях; TMDB 401 в логах больше нет |

---

## 3. `trakt_client_id` — Client ID приложения Trakt (опционально)

**Где взять:** [trakt.tv/oauth/applications](https://trakt.tv/oauth/applications) → новое приложение →
Client ID. **Может оставаться пустым** — тогда основной источник новых серий только TMDB.

**Куда положить:** `lampac-docker/config/init.conf` → `TelegramBot.trakt_client_id`
(пустая строка `""` — валидное «не настроено», не ошибка).

**Как проверить:** с заданным ID трекер новых серий идёт через Trakt (приоритет) с фоллбэком на TMDB;
с пустым — только TMDB. Оба состояния рабочие; пустое значение НЕ даёт 401-ошибок.

| Где взять | Куда проверить |
|-----------|----------------|
| Trakt API apps (может оставаться пустым) | `lampac-docker/config/init.conf`: `TelegramBot.trakt_client_id`, ТОЛЬКО runtime | Уведомления о сериях приходят (через Trakt или TMDB-фоллбэк); пустое значение — не ошибка |

---

## 4. `kp_api_key` — ключ kinopoiskapiunofficial.tech (опционально)

**Где взять:** [kinopoiskapiunofficial.tech](https://kinopoiskapiunofficial.tech/) → API-ключ.
**Может оставаться пустым** (решение Phase 3 «no-KP»: без ключа `kinopoisk_id` берётся только
из встроенного моста `/externalids`, покрытие ~40%).

**Куда положить:** `lampac-docker/config/init.conf` → `TelegramBot.kp_api_key`. Этого поля нет
в версионированном `config/phase1.init.conf` — добавьте его в runtime-копию вручную:

```json
"TelegramBot": { "kp_api_key": "ВСТАВЬТЕ_КЛЮЧ_KP" }
```

Нужен только источнику **VideoHub** (ищет контент только по `kinopoisk_id`): с ключом работает
фоллбэк «поиск по названию», поднимающий покрытие почти до полного; без ключа VideoHub для
такой подписки молча пропускается, а Mirage и Collaps продолжают работать.

**Как проверить:** подписки с VideoHub-источником (`[V]`-метки в меню озвучек) резолвятся чаще;
без ключа функциональность не ломается — деградация тихая, по дизайну.

| Где взять | Куда положить | Как проверить |
|-----------|---------------|---------------|
| kinopoiskapiunofficial.tech (может оставаться пустым) | `lampac-docker/config/init.conf`: `TelegramBot.kp_api_key` (добавить вручную, ТОЛЬКО runtime) | VideoHub-озвучки резолвятся; пустое значение — тихая деградация, не ошибка |

---

## 5. `mutations_api_secret` — общий секрет TelegramAuth ↔ TelegramAuthBot (openssl)

**Где взять:** сгенерировать локально, никуда не ходить не надо:

```bash
openssl rand -hex 32
```

Вывод (64 hex-символа) вставить **ИДЕНТИЧНО (посимвольно)** в оба поля runtime-конфига:

```json
"TelegramAuth":    { "mutations_api_secret": "ВСТАВЬТЕ_СГЕНЕРИРОВАННЫЙ_СЕКРЕТ" },
"TelegramAuthBot": { "mutations_api_secret": "ВСТАВЬТЕ_СГЕНЕРИРОВАННЫЙ_СЕКРЕТ" }
```

Паритет обязателен в проде (constraint: секрет обязан совпадать и быть ненулевым) — несовпадение
или пустое значение ломает админский round-trip. Равенство проверяется поведением, секрет никогда
не вставляется в трекаемые файлы и не показывается в логах.

**Куда положить:** `lampac-docker/config/init.conf`, обе секции, ТОЛЬКО runtime.

**Как проверить (header round-trip):**

```bash
curl -fsS -H "X-TelegramAuth-Mutations-Secret: <секрет_только_из_runtime>" \
  http://localhost:9118/tg/auth/admin/users
```

Ожидается 200 со списком пользователей; чужой/пустой секрет — отказ. Автоматизируйте сверку
паритета без печати значения:

```bash
test "$(python3 -c "import json;c=json.load(open('lampac-docker/config/init.conf'));print(c['TelegramAuth']['mutations_api_secret'])" )" \
   = "$(python3 -c "import json;c=json.load(open('lampac-docker/config/init.conf'));print(c['TelegramAuthBot']['mutations_api_secret'])" )" \
  && echo PARITY_OK
```

| Где взять | Куда положить | Как проверить |
|-----------|---------------|---------------|
| `openssl rand -hex 32` (64 hex-символа) | `lampac-docker/config/init.conf`: `TelegramAuth.mutations_api_secret` И `TelegramAuthBot.mutations_api_secret` — идентично, ТОЛЬКО runtime | `X-TelegramAuth-Mutations-Secret` round-trip на `/tg/auth/admin/users` отвечает 200; `PARITY_OK` |

---

## 6. Логины `accsdb` — пользователи `users[]` (id + expires)

Auth Gate активируется только тройкой `accsdb.enable: true` + `telegramAuthGate.enabled: true` +
непустой `botUsername` (`kino3set_bot`), иначе тихий откат на `deny.js` — проверяйте все три,
если Telegram-вход не появляется.

**Где взять:** придумать. `id` — произвольный uid владельца (строка), `expires` — дата в будущем
(`2030-01-01T00:00:00`); вторая строка — заведомо протухшая (`2000-01-01T00:00:00`) для негативной пробы.

**Куда положить:** `lampac-docker/config/init.conf` → `accsdb.users` (заменить оба placeholder-ряда):

```json
"accsdb": {
  "enable": true,
  "users": [
    { "id": "ВАШ_UID_ВЛАДЕЛЬЦА", "expires": "2030-01-01T00:00:00" },
    { "id": "uid_для_негативной_пробы", "expires": "2000-01-01T00:00:00" }
  ]
}
```

**Как проверить (allow/block пара):**

```bash
curl -fsS "http://localhost:9118/lite/events?uid=ВАШ_UID_ВЛАДЕЛЬЦА" | head -c 200
curl -fsS "http://localhost:9118/lite/events?uid=no-such-user" | grep -o '"accsdb":true'
```

Первая команда — живой ответ агрегатора; вторая — конверт `{"accsdb":true,…}` (отказ).
Протухший uid ведёт себя как неизвестный — это и есть негативная проба.

| Где взять | Куда положить | Как проверить |
|-----------|---------------|---------------|
| Придумать: uid владельца + будущий expires; второй uid — протухший для пробы | `lampac-docker/config/init.conf`: `accsdb.users[]` id/expires, ТОЛЬКО runtime | Allow/block пара: владелец — живой ответ, `no-such-user`/протухший — `{"accsdb":true}` |

---

## Конфигурация (фрагмент runtime `init.conf`)

Сводный вид секретных полей (плейсхолдеры — заменить реальными значениями в runtime-копии):

```json
{
  "accsdb": {
    "enable": true,
    "users": [
      { "id": "ВАШ_UID_ВЛАДЕЛЬЦА", "expires": "2030-01-01T00:00:00" },
      { "id": "uid_для_негативной_пробы", "expires": "2000-01-01T00:00:00" }
    ]
  },
  "TelegramAuth": { "mutations_api_secret": "ВСТАВЬТЕ_СГЕНЕРИРОВАННЫЙ_СЕКРЕТ" },
  "TelegramAuthBot": {
    "bot_token": "ВСТАВЬТЕ_ТОКЕН_KINO3SET_BOT",
    "mutations_api_secret": "ВСТАВЬТЕ_СГЕНЕРИРОВАННЫЙ_СЕКРЕТ"
  },
  "TelegramBot": {
    "bot_token": "ВСТАВЬТЕ_ТОКЕН_KINO3SET_BOT",
    "tmdb_api_key": "ВСТАВЬТЕ_КЛЮЧ_TMDB",
    "trakt_client_id": "",
    "kp_api_key": "",
    "lampac_token": "ВАШ_UID_ВЛАДЕЛЬЦА"
  }
}
```

| Поле | Назначение |
|------|-----------|
| `TelegramAuthBot.bot_token` | Токен `kino3set_bot` от BotFather. **Обязателен.** |
| `TelegramBot.bot_token` | Тот же токен (v1 — один бот на обе роли). **Обязателен.** |
| `TelegramBot.tmdb_api_key` | Ключ TMDB v3 — обложки, описания эпизодов. **Обязателен** для уведомлений с картинками. |
| `TelegramBot.trakt_client_id` | Client ID Trakt — приоритетный трекер серий. Опционально (пусто = только TMDB). |
| `TelegramBot.kp_api_key` | Ключ kinopoiskapiunofficial.tech — резолвинг `tmdb_id → kinopoisk_id` для VideoHub. Опционально. |
| `TelegramAuth.mutations_api_secret` | Случайный секрет (`openssl rand -hex 32`). **Обязателен**, обязан совпадать с парой. |
| `TelegramAuthBot.mutations_api_secret` | Тот же секрет, посимвольно. **Обязателен.** |
| `accsdb.users[]` | `id`/`expires` владельца + протухший uid для пробы. **Обязательны.** |
| `TelegramBot.lampac_token` | UID владельца для доступа бота к балансерам при включённом `accsdb`. **Обязателен** при `accsdb.enable: true`. |
| `passwd` (файл) | Root-пароль админок, одна строка. **Обязателен.** |

---

## Ротация плейсхолдеров Phase 2–3 (D-03)

Каждый литерал ниже живёт в версионированном `config/phase1.init.conf` (только как маркер —
реальные значения вписываются в gitignored `lampac-docker/config/init.conf`). Таблица — точное
соответствие «плейсхолдер → чем заменить → где»:

| Плейсхолдер Phase 2–3 (дословно) | Поле в `config/phase1.init.conf` | Чем заменить (из разделов 1–6) | Куда вписать |
|----------------------------------|----------------------------------|--------------------------------|--------------|
| `owner-placeholder` | `accsdb.users[0].id` | Ваш uid владельца (раздел 6) | `lampac-docker/config/init.conf` → `accsdb.users[0].id` |
| `expired-placeholder` | `accsdb.users[1].id` | uid для негативной пробы (раздел 6) | `lampac-docker/config/init.conf` → `accsdb.users[1].id` |
| `123456:PASTE_YOUR_TELEGRAM_BOT_TOKEN_12345` | `TelegramAuthBot.bot_token` | Токен `kino3set_bot` от BotFather (раздел 1) | `lampac-docker/config/init.conf` → `TelegramAuthBot.bot_token` |
| `123456:PASTE_YOUR_TGNOTIFY_BOT_TOKEN_12345` | `TelegramBot.bot_token` | Тот же токен (v1 — один бот, раздел 1) | `lampac-docker/config/init.conf` → `TelegramBot.bot_token` |
| `PASTE_YOUR_TMDB_API_KEY` | `TelegramBot.tmdb_api_key` | Ключ TMDB v3 (раздел 2) | `lampac-docker/config/init.conf` → `TelegramBot.tmdb_api_key` |
| `GENERATE_A_LONG_RANDOM_SECRET` (×2) | `TelegramAuth.mutations_api_secret`, `TelegramAuthBot.mutations_api_secret` | `openssl rand -hex 32`, идентично в обе секции (раздел 5) | `lampac-docker/config/init.conf` → обе секции |
| `owner-placeholder` (повторно) | `TelegramBot.lampac_token` | Ваш uid владельца (раздел 6) | `lampac-docker/config/init.conf` → `TelegramBot.lampac_token` |

> Справка про литералы из `init.merge.example.json`: `PASTE_YOUR_TELEGRAM_BOT_TOKEN_HERE`,
> `SAME_AS_TelegramAuth.mutations_api_secret`, `ВАШ_ТОКЕН_ОТ_BOTFATHER`, `ВАШ_КЛЮЧ_TMDB` —
> это маркеры файлов-примеров модулей, в трекаемом `config/phase1.init.conf` их нет
> (конфиг использует shape-valid маркеры с инфиксом `PASTE_YOUR_`, см. решение Phase 2
> о Telegram-shape-валидности — маркер без двоеточия роняет контейнер в crash-loop).
> Пустые `trakt_client_id`/`lampac_token`-аналоги (`""`) — валидное «не настроено».

Процедура ротации:

```bash
cp config/phase1.init.conf lampac-docker/config/init.conf
# Вписать 7 замен из таблицы выше В RUNTIME-КОПИЮ (разделы 1–6),
# сверка паритета — PARITY_OK из раздела 5.
docker compose down && docker compose up -d
```

Проверка «плейсхолдеров не осталось» (ожидается: совпадения ТОЛЬКО в документированных
плейсхолдер-рядах `config/phase1.init.conf` и в собственных упоминаниях этого раздела гайда;
ноль кириллических литералов в конфиге):

```bash
grep -rn "PASTE_YOUR\|GENERATE_A_LONG_RANDOM_SECRET\|owner-placeholder\|ВАШ_ТОКЕН\|ВАШ_КЛЮЧ" config/phase1.init.conf SECRETS-GUIDE.md
```

Репозиторный зонд реальных токенов (ожидается пусто — shape-valid маркеры исключены конструкцией
`grep -v PASTE_YOUR`, hex с инфиксом `GENERATE_` исключён аналогично):

```bash
grep -rEn "[0-9]{6,12}:[A-Za-z0-9_-]{30,}" --include='*' . 2>/dev/null | grep -v "PASTE_YOUR" | grep -v "^./lampac-docker/" || echo CLEAN
git status --short | grep -v "^??"; git diff --cached --stat
```

Индекс-гард: `lampac-docker/` не появляется в трекаемых путях (gitignored), staged-diff не содержит
токенов. Если зонд нашёл Telegram-shape без `PASTE_YOUR_` — стоп, ротация токена, не коммитить.

---

## VPS: внешняя валидация ( KnownProxies )

Localhost-пробы подтверждают только «правила загружены и локально ведут себя честно».
Хостайл-доказательство (403/429 снаружи, 404-маскинг админок снаружи) требует взгляда
с внешнего IP — иначе сработает локальный bypass (`WAF.cs:148–156`, `Accsdb.cs:101–105`)
и smoke ничего не докажет.

Шаги с внешней перспективы (с VPS или машины с белым IP, НЕ с localhost сервера):

1. Узнайте внешний IP проверяющей машины (`curl -s https://api.ipify.org`).
2. Если нужен реалистичный `X-Forwarded-For`, настройте `KnownProxies` так, чтобы reverse-proxy
   считался доверенным, — иначе подделанный заголовок игнорируется и проба снова локальная.
3. С внешней машины: `GET /adminpanel` без cookie — ожидается **404** (маскинг, не 302);
   `GET /adminpanel/api/settings` — **404**.
4. С внешней машины: `GET /lite/events?uid=no-such-user` — конверт `{"accsdb":true,…}`.
5. Burst 30 запросов на `/lite/` быстрее `limit_map` (10/1s) — хвост пачки **429**.
6. Round-trip из раздела 5 с реальным секретом — 200 (секрет в команде shell, не в файле).

## Exit-gate 04-03 (2026-09-19): что доказано живым токеном, что осталось Pending

Токен подставлялся ТОЛЬКО в gitignored `lampac-docker/config/init.conf` (оба `bot_token`),
затем плейсхолдеры восстановлены, контейнер пересоздан через `down+up`, деградация
подтверждена (GetMe 401 в логе, `/api/tg/link` снова 500, контейнер healthy). Auth и WAF
не отключались ни на одной пробе. Токен из этой сессии отозвать через BotFather `/revoke`.

| Истина | Итог | Живое доказательство / чего не хватило |
|--------|------|----------------------------------------|
| NOTF-01 deep-link `/start link_{uid}` | ✅ PASS | `GET /api/tg/link?uid=owner-placeholder` → 200 `{"success":true,"link":"https://t.me/kino3set_bot?start=link_owner-placeholder"}` (был 500 на placeholder). Localhost доказывает: handshake GetMe + построение ссылки. VPS-довесок не нужен для самой ссылки. |
| NOTF-02 подписка (гейт `IsRunning`) | ✅ PASS (гейт открыт) | `POST /api/tg/subscribe` → 200 `{"msg":"not_linked"}` вместо `{"msg":"bot_not_running"}` — запись достижима, ждёт привязки чата (код: `SubscribeApi` требует `lampac_uid` из реального `/start link_{uid}`). |
| NOTF-02 персистентность (subscribe → subscriptions → unsubscribe) | ⏳ Pending | Нужен один реальный тап: откройте ссылку из NOTF-01 в Telegram, нажмите Start, затем повторите subscribe → subscriptions → unsubscribe. Без тапа привязать некому — API-обхода нет by design. |
| NOTF-03 арming таймера | ✅ PASS | Первый цикл `CheckAll started … done, notified=0` в логе через ~2 мин после handshake — таймер взводится только после живого GetMe (код: `ModInit.cs`). Localhost доказывает взвод; `notified=0` ожидаемо (нет привязанных). |
| NOTF-03 доставка с постером TMDB | ⏳ Pending | Нужны: привязанный чат (тап выше) + реальный `tmdb_api_key` в `TelegramBot` (в этой сессии ключа не было — постер-нога честно Pending). Форсится командой `/check` боту. |
| Phase 2 overlay over-long @username | ⏳ Pending | Нужен ручной бинд аккаунтом с over-long @username через `/start link_{uid}` и визуальная проверка диалога (UAT 02). Шаги: привязать → открыть Auth Gate → оценить вёрстку. |
| SEC-01/SEC-02 с живыми секретами | ✅ PASS | Re-run 04-01 контролей на живом контейнере: `/adminpanel` → 302 на login-gate, `/adminpanel/api/settings` → 404, `/database-editor` → 302, чужой uid → `{"accsdb":true,…}`. Localhost = negative controls; внешнее 403/429/404 — всё ещё VPS-шаги 1–5 ниже. |

Что localhost доказывает, а что нет (честная граница): привязка состояния, персистентность,
взвод таймера и закрытость админок — да; hostile-enforcement с чужого IP (WAF 403/429,
маскинг 404 на проводе) — нет, это шаги 1–5 ниже с внешней машины.

---

## Устранение неполадок

| Симптом | Что проверить |
|---------|---------------|
| Tg-notify молчит, в логе Telegram 401 | `TelegramBot.bot_token` в runtime-копии: реальный токен BotFather, не placeholder; per-bot проверка из раздела 1 |
| В логе TMDB 401, уведомления без обложек | `TelegramBot.tmdb_api_key`: ключ v3 (не v4-токен), см. раздел 2 |
| `/tg/auth/admin/users` не отвечает / отказ | Паритет `mutations_api_secret` (`PARITY_OK` из раздела 5); секрет ненулевой в обеих секциях |
| Telegram-вход не появляется (deny.js) | Тройка Gate: `accsdb.enable` + `telegramAuthGate.enabled` + непустой `botUsername`; затем allow/block пара из раздела 6 |
| `{"accsdb":true}` на владельце | `accsdb.users[]`: id совпадает посимвольно, `expires` в будущем; контейнер пересоздан через down+up |
| Балансеры отвечают `{"accsdb":true}` боту | `TelegramBot.lampac_token` = действующий uid владельца |
| Админка пускает без пароля / отдаёт данные анонимно | `passwd` файл на месте (одна строка); проба — с внешней перспективы (раздел VPS), localhost 302 — честный negative control |
| Конфиг не применяется после правок | `down+up`, не `restart` (stale cache); правки — в `lampac-docker/config/init.conf`, не в трекаемый файл |

---

## Финальный чек-лист по секретам (D-04)

| Секрет | Где взять | Куда положить (только runtime) | Как проверить |
|--------|-----------|-------------------------------|---------------|
| `bot_token` (оба бота) | BotFather → `/newbot` (v1: `kino3set_bot`) | `TelegramAuthBot.bot_token` + `TelegramBot.bot_token` | Per-bot: `@… — Telegram API OK` + `/api/tg/link` |
| `tmdb_api_key` | TMDB Settings → API (v3) | `TelegramBot.tmdb_api_key` | Обложки/описания в уведомлениях, нет TMDB 401 |
| `trakt_client_id` | Trakt API apps (может быть пусто) | `TelegramBot.trakt_client_id` | Уведомления идут (Trakt или TMDB-фоллбэк) |
| `kp_api_key` | kinopoiskapiunofficial.tech (может быть пусто) | `TelegramBot.kp_api_key` (добавить вручную) | VideoHub резолвится; пусто — тихая деградация |
| `mutations_api_secret` | `openssl rand -hex 32` | `TelegramAuth` + `TelegramAuthBot` идентично | Round-trip 200 + `PARITY_OK` |
| `accsdb` логины | Придумать (владелец + протухший) | `accsdb.users[]` | Allow/block пара |
| root `passwd` | Придумать (длинный случайный) | `lampac-docker/config/passwd` | Login-gate держит, API — 404 без cookie |

Плюс гигиена: `git status --short` не показывает `lampac-docker/` (gitignored),
`git diff --cached` не содержит 35+ символьных токенов — реальный секрет никогда не в индексе.

---

## Примечание об исследованиях

По решению оператора фаза идёт без `RESEARCH.md`/`VALIDATION.md` (research пропущен сознательно),
поэтому у этого гайда нет prior-art опоры восьмого измерения. Компенсация — живые grep-гейты:
шестисекретный grep по этому файлу, strict-скан токенов по трекаемому дереву и pre-commit
`git status`/`git diff --cached` перед каждым коммитом (см. раздел «Ротация» и exit-gate 04-03).
