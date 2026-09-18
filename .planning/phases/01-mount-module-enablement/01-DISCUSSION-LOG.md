# Phase 1: Mount + Module Enablement - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-09-18
**Phase:** 1-Mount + Module Enablement
**Areas discussed:** Config file shape, Where mods/ live, Mount mechanism, Verify environment

---

## Config file shape

| Option | Description | Selected |
|--------|-------------|----------|
| Minimal overlay | Только наши секции поверх base.conf | |
| Full explicit | Весь конфиг явно в файле | ✓ |
| lampac-docker/config/ | Путь по умолчанию из compose | ✓ |
| config/ dir | Рядом с example.init.conf | |
| Manual + gitignore | passwd руками, в .gitignore | ✓ |
| Gen script | Генерация пароля скриптом | |
| From example | Копия example.init.conf + правки | ✓ |
| From scratch | Сборка с нуля по base.conf | |
| JSON only | Только init.conf | ✓ |
| JSON + YAML | Дублировать в init.yaml | |
| Pinned | Фиксированный тег образа | ✓ |
| Rolling latest | Пла Tutag latest | |
| As-is | Побочные секции как в example | ✓ |
| Minimal | Урезать побочки | |
| 0.0.0.0 now | Слушать все интерфейсы сразу | ✓ |
| Localhost first | Сначала только локально | |

**User's choice:** Full explicit; lampac-docker/config/; Manual + gitignore; From example; JSON only; Pinned; As-is; 0.0.0.0 now
**Notes:** Two "More questions" rounds — user wanted depth on this area (8 questions total). No free-text input.

---

## Where mods/ live

| Option | Description | Selected |
|--------|-------------|----------|
| In repo | Копии в ./mods/ репозитория | ✓ |
| Host only | Только на хосте VPS | |
| Full copy | Весь каталог модуля | ✓ |
| Manifest only | Только manifest.json | |
| Whole dir | Монт ./mods целиком | ✓ |
| Per module | По тому на модуль | |
| Re-copy | Перекопировать при обновлении образа | (undecided → agent discretion) |
| Freeze | Заморозить ревизию | |

**User's choice:** In repo; Full copy; Whole dir; 4th question aborted by user ("продолжай" → moved on), recorded as agent discretion: Re-copy
**Notes:** Session interruption on Q4 handled per default-mode advancement mapping.

---

## Mount mechanism

| Option | Description | Selected |
|--------|-------------|----------|
| Edit compose | Править docker-compose.yaml | |
| Override file | docker-compose.override.yaml | ✓ |
| Minimal 3 | init.conf + passwd + mods | ✓ |
| Full set | Плюс cache и database | |
| Marker field | Поле-маркер в init.conf | ✓ |
| Hash compare | Сравнение хеша файла | |
| Bridge as-is | bridge 10.10.10.10 + ports | ✓ |
| Host network | Хост-сеть | |

**User's choice:** Override file; Minimal 3; Marker field; Bridge as-is
**Notes:** No follow-up questions requested.

---

## Verify environment

| Option | Description | Selected |
|--------|-------------|----------|
| Local first | Первый запуск локально | ✓ |
| Straight to VPS | Сразу на целевой VPS | |
| Full live | Лог + живые пробы + синк | ✓ |
| Log only | Только loaded module | |
| Two clients | Два живых клиента Lampa | |
| API-level | Проверка синка через API | ✓ |
| Ready | Docker готов | ✓ |
| Need install | Заложить установку Docker | |

**User's choice:** Local first; Full live; API-level; Ready
**Notes:** Docker on this machine confirmed ready — local-first verification is feasible.

---

## the agent's Discretion

- Stale-copy strategy on image updates (Where mods/ live Q4) — recommended default Re-copy recorded in CONTEXT.md.

## Deferred Ideas

None — discussion stayed within phase scope.
