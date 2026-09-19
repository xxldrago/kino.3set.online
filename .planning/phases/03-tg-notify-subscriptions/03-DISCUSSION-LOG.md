# Phase 3: Tg-notify Subscriptions - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-09-19
**Phase:** 3-Tg-notify Subscriptions
**Areas discussed:** Check interval, Metadata source

---

## Check interval

| Option | Description | Selected |
|--------|-------------|----------|
| 60 min | Docs default, first run ~2 min | ✓ |
| Fast for UAT | Shorter for quick verification | |
| Auto first run | Nothing to press | ✓ |
| Manual /check | Kick off by hand | |
| /check probe | Force delivery check | ✓ |
| Wait natural | Wait out the cycle | |
| ru-RU | Default with en-US fallback | ✓ |
| en-US | English metadata only | |

**User's choice:** 60 min; Auto first run; /check probe; ru-RU
**Notes:** 4 questions, then Next area. No free-text input.

---

## Metadata source

| Option | Description | Selected |
|--------|-------------|----------|
| TMDB only | Episodes + covers, zero new secrets | ✓ |
| Trakt + TMDB | Trakt primary, needs client_id | |
| All three | Mirage + Collaps + VideoHub parallel | ✓ |
| Subset | Fewer balancers | |
| Episode first | Notify on episode fact, voice follows | ✓ |
| Voice only | Wait for chosen voice | |
| Add kp_api_key | Kinopoisk resolution for VideoHub | |
| Skip KP | No KP key | ✓ |

**User's choice:** TMDB only; All three; Episode first; Skip KP
**Notes:** 4 questions, then Done. No free-text input.

---

## the agent's Discretion

- tmdb_api_key placeholder (locked placeholders-only policy) + degraded-mode note.
- data_dir container-local (locked minimal mounts); persistence = Phase 4/v2 material.
- Exact placeholder values and probe UIDs.

## Deferred Ideas

None (second bot, Trakt/KP already in v2 per REQUIREMENTS).
