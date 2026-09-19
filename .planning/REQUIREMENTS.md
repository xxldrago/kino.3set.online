# Requirements: Lampac Full-Stack Config

**Defined:** 2026-09-18
**Core Value:** Сервер поднимается по `docker compose up` с нужными модулями, оба способа входа работают, подписки Tg-notify присылают уведомления.

## v1 Requirements

### Modules

- [x] **MOD-01**: Пользователь получает `init.conf` с включёнными Online, LampaWeb, LampacApk (проверка: `loaded module` в логе старта)
- [x] **MOD-02**: Пользователь получает Sync, Storage, TimeCode, SyncEvents вне `SkipModules` (проверка: закладки и позиция синхронизируются между устройствами)
- [x] **MOD-03**: Пользователь получает TmdbProxy, CubProxy, CorsMedia, ProxyLimiter включёнными (проверка: `/tmdb/*`, `/cub/*`, `/media` отвечают)
- [x] **MOD-04**: Пользователь получает копии Music, AdminPanel, DatabaseEditor в `mods/` с `"enable": true` (проверка: модули в логе старта, встроенные копии не тронуты)
- [x] **MOD-05**: Пользователь стартует сервер через Docker Compose на порту 9118 с примонтированным `init.conf` (проверка: mount-proof — правка конфига видна в контейнере)

### Auth

- [x] **AUTH-01**: Пользователь входит по логину/паролю через accsdb с плейсхолдерами пользователей (проверка: токен в URL плагина, истёкший доступ блокируется)
- [x] **AUTH-02**: Пользователь привязывает устройство через Telegram-бота kino3set_bot (проверка: `GET /tg/auth/status?uid=` возвращает успех после `/start link_{uid}`)
- [x] **AUTH-03**: Пользователь видит Telegram Auth Gate вместо `deny.js` при включённом accsdb (проверка: тройное условие выполнено, QR/кнопка ведут на kino3set_bot)
- [x] **AUTH-04**: Оператор хранит одинаковый непустой `mutations_api_secret` в TelegramAuth и TelegramAuthBot (проверка: админский `/tg/auth/admin/users` round-trip)

### Notifications

- [ ] **NOTF-01**: Пользователь привязывает Telegram к Lampac UID из вкладки «TG Подписки» (проверка: deep-link `/start link_{uid}` связывает chat_id)
- [ ] **NOTF-02**: Пользователь подписывается на сериал с выбором озвучки из карточки (проверка: `POST /api/tg/subscribe` сохраняет подписку)
- [ ] **NOTF-03**: Пользователь получает уведомление о новой серии/озвучке в Telegram (проверка: `/check` → сообщение с постером TMDB)
- [x] **NOTF-04**: Оператор задаёт `TelegramBot` секцию и плагин `{localhost}/tg-notify.js` в `LampaWeb.customPlugins` (проверка: вкладка «TG Подписки» видна в Lampa)

### Security

- [x] **SEC-01**: Оператор включает WAF для публичного VPS (проверка: hostile-request smoke: чужой IP, `/proxy*`, поддельный XFF отбиваются)
- [x] **SEC-02**: Оператор защищает AdminPanel и DatabaseEditor аутентификацией и не светит их анонимно (проверка: анонимный `/admin*` закрыт)

### Operations

- [x] **OPS-01**: Оператор получает гайд по секретам: где взять `bot_token`, `tmdb_api_key`, Trakt/KP ключи, как сгенерировать `mutations_api_secret` (проверка: по гайду получаются все значения)
- [x] **OPS-02**: Репозиторий содержит только плейсхолдеры секретов, реальные токены не закоммичены (проверка: grep по токен-паттернам пуст)

## v2 Requirements

### Providers

- **PROV-01**: Токены платных провайдеров (Rezka, Filmix, KinoPub)
- **PROV-02**: TorrServer / JacRed / DLNA / GStreamer включение

### Operations

- **OPS-03**: Отдельный второй бот для уведомлений (в v1 один kino3set_bot на обе роли с фиксацией решения)
- **OPS-04**: Reverse-proxy с HTTPS и `X-Forwarded-For`

## Out of Scope

| Feature | Reason |
|---------|--------|
| Нативные Linux/Windows/K8s установки | Только Docker Compose по выбору пользователя |
| Реальные токены в репозитории | Секреты нельзя коммитить, только плейсхолдеры |
| Платные провайдеры | Не просили в скоупе |
| TorrServer/DLNA/JacRed/GStreamer | Не входят в список из 14 модулей |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| MOD-01 | Phase 1 | Complete |
| MOD-02 | Phase 1 | Complete |
| MOD-03 | Phase 1 | Complete |
| MOD-04 | Phase 1 | Complete |
| MOD-05 | Phase 1 | Complete |
| AUTH-01 | Phase 2 | Complete |
| AUTH-02 | Phase 2 | Complete |
| AUTH-03 | Phase 2 | Complete |
| AUTH-04 | Phase 2 | Complete |
| NOTF-01 | Phase 3 | Pending |
| NOTF-02 | Phase 3 | Pending |
| NOTF-03 | Phase 3 | Pending |
| NOTF-04 | Phase 3 | Complete |
| SEC-01 | Phase 4 | Complete |
| SEC-02 | Phase 4 | Complete |
| OPS-01 | Phase 4 | Complete |
| OPS-02 | Phase 4 | Complete |

**Coverage:**

- v1 requirements: 17 total
- Mapped to phases: 17
- Unmapped: 0 ✓

---
*Requirements defined: 2026-09-18*
*Last updated: 2026-09-18 after initial definition*
