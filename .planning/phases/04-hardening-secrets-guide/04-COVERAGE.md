# API Coverage — Phase 4 (hardening-secrets-guide)

> Full coverage by default. Opt-outs are explicit, reasoned decisions.

**Phase:** 04-hardening-secrets-guide
**Detector result:** true (Telegram Bot API + TMDB reads named in 04-03 re-probe scope)
**Checked:** 2026-09-19 (ROADMAP Phase 4 section plus 04-01/04-02/04-03 PLAN bodies)

Phase 4 adds no new integration code — it hardens config, documents secrets, and
re-probes the Phase 2–3 surfaces. Every capability below is decided; OPT-OUTs
name the exact unblock (real token / real key / manual tap), all owned by the
Phase 4 exit gate or its honest Pending states.

| capability | decision | reason |
|---|---|---|
| telegram `getMe` handshake | INTEGRATE | Placeholder-degraded proof live (401 path, no crash, no loop) |
| telegram `getUpdates` long-poll | OPT-OUT | Pending real token — never starts under placeholder by design |
| telegram `sendMessage` + photo poster | OPT-OUT | Pending real delivery (NOTF-03) + tmdb_api_key for poster bytes |
| telegram `/start link_{uid}` deep-link | OPT-OUT | Pending one real `/start` tap (NOTF-01/02) |
| tmdb episode/season metadata | OPT-OUT | Pending real tmdb_api_key — degraded mode, no covers |
| tmdb `still_path` / poster bytes | OPT-OUT | Pending real tmdb_api_key |
| trakt episode tracking | OPT-OUT | Explicitly out of scope — TMDB-only per Phase 3 D-05 |
| kinopoisk `kinopoisk_id` resolution | OPT-OUT | Explicitly out of scope — no KP key per Phase 3 D-08 |
