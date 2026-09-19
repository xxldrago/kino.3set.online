# Roadmap: Lampac Full-Stack Config (14 модулей + dual-auth + Tg-notify)

## Overview

От непроверенного конфига к рабочему серверу за 4 фазы: сначала доказываем, что Docker-монт доставляет `init.conf` в контейнер и все 14 модулей грузятся, затем включаем оба входа (accsdb + Telegram) одним атомарным шагом, потом замыкаем цикл уведомлений Tg-notify, и напоследок закрываем публичный VPS (WAF, админки) и отдаём гайд по секретам. Каждый шаг проверяется живыми сигналами, а не наличием строк в конфиге.

## Phases

**Phase Numbering:**

- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Mount + Module Enablement** - Docker-монт доказан, все 14 модулей грузятся (completed 2026-09-19)
- [ ] **Phase 2: Dual Auth (accsdb + Telegram)** - Оба способа входа работают атомарно
- [ ] **Phase 3: Tg-notify Subscriptions** - Подписки присылают уведомления в Telegram
- [ ] **Phase 4: Hardening + Secrets Guide** - Публичный VPS защищён, секреты — плейсхолдеры + гайд

## Phase Details

### Phase 1: Mount + Module Enablement

**Goal**: Сервер стартует через Docker Compose с примонтированным конфигом и грузит все 14 модулей
**Mode:** mvp
**Depends on**: Nothing (first phase)
**Requirements**: MOD-01, MOD-02, MOD-03, MOD-04, MOD-05
**Success Criteria** (what must be TRUE):

  1. Оператор правит `init.conf` на хосте и видит изменение внутри контейнера (mount-proof маркером)
  2. В логе старта есть `loaded module` для всех 14 модулей (Online, LampaWeb, Music, LampacApk, Sync, Storage, TimeCode, SyncEvents, TmdbProxy, CubProxy, CorsMedia, ProxyLimiter, AdminPanel, DatabaseEditor)
  3. Закладки и позиция воспроизведения синхронизируются между двумя устройствами (Sync/Storage/TimeCode вне SkipModules)
  4. Эндпоинты `/tmdb/*`, `/cub/*`, `/media` отвечают (прокси-модули живы)
  5. Копии Music/AdminPanel/DatabaseEditor лежат в `mods/` с `"enable": true`, встроенные копии в образе не тронуты

**Plans**: 3/3 plans executed

Plans:
**Wave 1**

- [x] 01-01-PLAN.md — Boot + mount-proof (runtime gate, versioned config, override mount, marker probe)

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 01-02-PLAN.md — Module enablement (mods/ overlays, 14-module log gate, built-ins untouched)

**Wave 3** *(blocked on Wave 2 completion)*

- [x] 01-03-PLAN.md — Live serving proof (proxy reachability, two-identity sync, exit gate)

### Phase 2: Dual Auth (accsdb + Telegram)

**Goal**: Пользователи входят по логину/паролю и через Telegram-бота kino3set_bot, gate показывает QR вместо deny.js
**Mode:** mvp
**Depends on**: Phase 1
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-04
**Success Criteria** (what must be TRUE):

  1. Пользователь входит по плейсхолдерному логину/паролю accsdb и получает токен в URL плагина; истёкший доступ блокируется
  2. Пользователь выполняет `/start link_{uid}` у kino3set_bot и `GET /tg/auth/status?uid=` возвращает успех привязки
  3. Неавторизованный пользователь видит Telegram Auth Gate с QR/кнопкой на kino3set_bot вместо `deny.js`
  4. Админский round-trip `/tg/auth/admin/users` проходит с одним и тем же непустым `mutations_api_secret` в TelegramAuth и TelegramAuthBot

**Plans**: 3/3 plans executed

Plans:
**Wave 1**

- [x] 02-01-PLAN.md — Atomic auth unit: config extension + mods/ pair + accsdb allow/block + hygiene

**Wave 2** *(blocked on Wave 1 completion)*

- [x] 02-02-PLAN.md — Gate overlay + binding round-trip (AUTH-02, AUTH-03)
- [x] 02-03-PLAN.md — Admin secret round-trip + phase exit gate (AUTH-04)

**UI hint**: yes

### Phase 3: Tg-notify Subscriptions

**Goal**: Пользователи подписываются на сериалы из Lampa и получают уведомления о новых сериях в Telegram
**Mode:** mvp
**Depends on**: Phase 2
**Requirements**: NOTF-01, NOTF-02, NOTF-03, NOTF-04
**Success Criteria** (what must be TRUE):

  1. Пользователь видит вкладку «TG Подписки» в Lampa (плагин `{localhost}/tg-notify.js` загружается)
  2. Пользователь связывает Telegram через deep-link `/start link_{uid}` из вкладки подписок
  3. Пользователь подписывается на сериал с выбором озвучки из карточки (`POST /api/tg/subscribe` сохраняет подписку)
  4. Пользователь получает сообщение о новой серии/озвучке с постером TMDB после `/check`

**Plans**: 3/3 plans executed

Plans:
**Wave 1**

- [x] 03-01-PLAN.md — Tracer: TelegramBot config + mods overlay + container up + voices/plugin/log gates (NOTF-04)

**Wave 2** *(blocked on 03-01)*

- [x] 03-02-PLAN.md — Link/status/subscribe round-trip + no_uid gating (NOTF-01, NOTF-02)

**Wave 3** *(blocked on 03-02)*

- [x] 03-03-PLAN.md — Degraded forced-check proof + hygiene gates + exit gate (NOTF-03)

### Phase 4: Hardening + Secrets Guide

**Goal**: Публичный VPS отбивает hostile-запросы, админки закрыты, оператор получает все секреты по гайду
**Mode:** mvp
**Depends on**: Phase 3
**Requirements**: SEC-01, SEC-02, OPS-01, OPS-02
**Success Criteria** (what must be TRUE):

  1. Hostile-request smoke проходит: чужой IP, `/proxy*`, поддельный X-Forwarded-For отбиваются включённым WAF
  2. Анонимный запрос к `/admin*` (AdminPanel, DatabaseEditor) закрыт аутентификацией
  3. Оператор по гайду SECRETS-GUIDE.md получает все значения: `bot_token`, `tmdb_api_key`, Trakt/KP ключи, `mutations_api_secret`
  4. Grep по токен-паттернам в репозитории пуст — только плейсхолдеры, реальные секреты не закоммичены

**Plans**: 3/3 plans executed

Plans:
**Wave 1**

- [x] 04-01-PLAN.md — Tracer: WAF append + up + negative controls (admin 404s, accsdb intact, hygiene)

**Wave 2** *(blocked on 04-01)*

- [x] 04-02-PLAN.md — SECRETS-GUIDE.md six secrets + rotation + placeholders-only proof (OPS-01, OPS-02)

**Wave 3** *(blocked on 04-02)*

- [x] 04-03-PLAN.md — Exit gate: blocking token handoff + runtime-only deferred re-probes + revoke (autonomous: false)

## Decisions to Record During Execution

- **Один бот vs два (OPS-03, v2):** в v1 один `kino3set_bot` обслуживает и Auth Gate, и Tg-notify; токены — плейсхолдеры. Если при Phase 3 выяснится конфликт двух long-polling потребителей на одном токене, зафиксировать решение о втором боте и вынести в v2 (OPS-03). Оба токена в конфигурации сейчас плейсхолдеры с одинаковым username — не настраивать оба в одну сессию без per-bot verification.

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Mount + Module Enablement | 3/3 | Complete    | 2026-09-19 |
| 2. Dual Auth (accsdb + Telegram) | 3/3 | In Progress|  |
| 3. Tg-notify Subscriptions | 3/3 | In Progress|  |
| 4. Hardening + Secrets Guide | 3/3 | In Progress|  |
