# Lampac Full-Stack Config: 14 модулей + dual-auth + Tg-notify

## What This Is

Рабочий Lampac NextGen backend в Docker Compose (порт 9118) с включёнными 14 модулями, двойным входом (accsdb логин/пароль + Telegram через TelegramAuth/TelegramAuthBot с Auth Gate на боте kino3set_bot) и Tg-notify.bot для уведомлений о новых сериях. Для личного использования с публичным доступом (VPS), поэтому WAF и защита админок обязательны.

## Core Value

Сервер поднимается по `docker compose up` с нужными модулями, оба способа входа работают, подписки Tg-notify присылают уведомления — без ручной доводки конфига напильником.

## Requirements

### Validated

- ✓ Online core агрегирует 70+ VOD-источников (`Online/`, `/lite/*`, `/online.js`) — existing
- ✓ SISI core отдаёт 18+ платформы, закладки и историю (`SISI/`) — existing
- ✓ LampaWeb хостит веб-клиент Lampa (`Modules/LampaWeb/`) — existing
- ✓ LampacApk собирает подписанный APK (`Modules/LampacApk/`) — existing
- ✓ Sync/Storage/TimeCode/SyncEvents реализуют синхронизацию (`Modules/Sync/*/`) — existing
- ✓ Proxy-модули TmdbProxy/CubProxy/CorsMedia/ProxyLimiter работают (`Modules/Proxy/*/`) — existing
- ✓ Community-модули TelegramAuth/TelegramAuthBot существуют, но выключены (manifest `enable: false` + `base.conf` SkipModules) — existing
- ✓ Tg-notify.bot существует, но выключен (manifest `enable: false`, секция `TelegramBot`) — existing
- ✓ Конфигурация через `init.conf` + `base.conf` с hot-reload (`Shared/CoreInit.cs`) — existing
- ✓ `init.conf` включает 14 модулей: Online, LampaWeb, Music, LampacApk, Sync, Storage, TimeCode, SyncEvents, TmdbProxy, CubProxy, CorsMedia, ProxyLimiter, AdminPanel, DatabaseEditor — Phase 1
- ✓ Копии Music/AdminPanel/DatabaseEditor в `mods/` с `"enable": true` — Phase 1
- ✓ Sync и TimeCode убраны из `BaseModule.SkipModules` — Phase 1
- ✓ Сервер стартует в Docker, в логе `loaded module` для всех 14+3 модулей — Phase 1
- ✓ accsdb вход по логину/паролю включён (плейсхолдеры пользователей) — Phase 2
- ✓ TelegramAuth + TelegramAuthBot включены, `mutations_api_secret` одинаковый, оба убраны из SkipModules — Phase 2
- ✓ Telegram Auth Gate в `LampaWeb.telegramAuthGate` на боте `kino3set_bot` — Phase 2
- ✓ Tg-notify.bot включён: секция `TelegramBot`, плагин `{localhost}/tg-notify.js` в `LampaWeb.customPlugins` — Phase 3 (scaffold live; link PASS с живым токеном — Phase 4)
- ✓ WAF включён для публичного VPS, админки защищены — Phase 4
- ✓ Гайд по секретам SECRETS-GUIDE.md: `bot_token`, `tmdb_api_key`, Trakt/KP ключи, `mutations_api_secret` — Phase 4

### Active

- [ ] Subscribe persistence + delivery (NOTF-02/03): нужен real `/start`-тап и `tmdb_api_key` — deferred human legs
- [ ] VPS external-IP hostile smoke: нужен VPS в контуре — deferred
- [ ] BotFather `/revoke` вставленного 04-03 токена — deferred, токен валиден пока не отозван

### Out of Scope

- Нативные Linux/Windows/K8s установки — только Docker Compose (почему: пользователь выбрал Docker)
- Реальные токены в репозитории — только плейсхолдеры (почему: секреты нельзя коммитить)
- Платные провайдеры (Rezka/Filmix токены) — не часть задачи (почему: не просили)
- TorrServer/DLNA/JacRed/GStreamer — остаются выключенными (почему: не входят в список из 14)

## Context

- Brownfield: репозиторий `lampac-main` (.NET 10, ASP.NET Core, Roslyn-модули), карта кодовой базы в `.planning/codebase/` (7 документов, коммит `3f2f166`)
- Документация: https://docs.lampac.dev/ (модули: `/modules/overview`, `/modules/community`, `/modules/telegram-auth`, `/modules/telegram-auth-bot`, `/modules/tg-notify`; конфиг: `/configuration/overview`, `/configuration/security`)
- Деплой: Docker Compose, порт 9118, `init.conf` рядом с `Core.dll` (в контейнере)
- Бот для Auth Gate и привязки: `kino3set_bot` (username без @); токены пользователь впишет сам по гайду
- Известно из questioning: публичный VPS → WAF обязателен; accsdb-пользователи — плейсхолдеры

## Constraints

- **Tech stack**: Конфигурация только через `init.conf` (+ копии модулей в `mods/`), без правок встроенных манифестов в образе — так требуют docs
- **Security**: AdminPanel/DatabaseEditor не публиковать без auth — предупреждение docs; `bot_token` и `mutations_api_secret` не коммитить
- **Compatibility**: Telegram Auth Gate активируется только при `accsdb.enable: true` + `telegramAuthGate.enabled: true` + непустой `botUsername`, иначе тихий откат на `deny.js`
- **Compatibility**: `mutations_api_secret` обязан совпадать в TelegramAuth и TelegramAuthBot и быть ненулевым в проде
- **Dependencies**: Tg-notify без `bot_token` не стартует (long polling молча не поднимается); без `tmdb_api_key` нет обложек/описаний

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Docker Compose как форма поставки | Пользователь выбрал Docker | ✓ Good |
| Оба входа (accsdb + Telegram) | Пользователь хочет и пароль, и Telegram | ✓ Good |
| Секреты — плейсхолдеры + гайд | Пользователь попросил гайд, токены даст позже | ✓ Good |
| WAF включён | Публичный VPS, требование безопасности docs | ✓ Good |
| Music/AdminPanel/DatabaseEditor через `mods/` | В репозитории `enable: false`, править встроенные копии нельзя | ✓ Good |
| Один бот kino3set_bot на обе роли (v1) | Roadmap OPS-03, второй бот — v2 | ✓ Good |
| whiteIps-workaround вместо правки WAF.cs | Core/ не в git, нет тест-раннера, CIDR не требуется | ✓ Good |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

| Sequential fallback (use_worktrees=false) | opencode CLI отсутствует — orchestrator-worktree spawn невозможен; волны по 1 плану, изоляция не нужна | ✓ Good |
| Image tag 1.55.5 | Резолв на исполнении, свежее research 1.48.1 | — Pending |
| Reload только down+up | bare restart отдаёт stale cache | ✓ Good |

---
*Last updated: 2026-09-19 after Phase 4*
