# Phase 2: Dual Auth (accsdb + Telegram) - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.
> Mode: --auto, single pass. All selections are recommended defaults, no user prompts issued.

**Date:** 2026-09-19
**Phase:** 2-Dual Auth (accsdb + Telegram)
**Areas discussed:** accsdb format, admission policy, secret placeholders, gate wiring, pair enablement, verification probes

---

## accsdb format

| Option | Description | Selected |
|--------|-------------|----------|
| users[] array | Per-user id+expiry, detailed format | ✓ |
| accounts string | Compact comma format | |

**User's choice:** [auto] users[] array (recommended default)

---

## admission policy

| Option | Description | Selected |
|--------|-------------|----------|
| Closed | auto_provision_users=false, owner ids placeholder | ✓ |
| Open | Unknown Telegram IDs self-provision | |

**User's choice:** [auto] Closed (recommended default)

---

## secret placeholders

| Option | Description | Selected |
|--------|-------------|----------|
| GENERATE_* markers + guide | Non-functional placeholders, real values via Phase 4 | ✓ |
| Empty values | Blank now, fill later | |

**User's choice:** [auto] GENERATE_* markers + guide (recommended default)

---

## gate wiring

| Option | Description | Selected |
|--------|-------------|----------|
| Flag only | LampaWeb.telegramAuthGate, no customPlugins duplicate | ✓ |
| Flag + customPlugins | Both paths | |
| customPlugins only | JS plugin path | |

**User's choice:** [auto] Flag only (recommended default, docs double-poll warning)

---

## pair enablement

| Option | Description | Selected |
|--------|-------------|----------|
| mods/ copies + SkipModules | Phase 1 D-09 pattern, docs-mandated | ✓ |

**User's choice:** [auto] mods/ copies + SkipModules (recommended default)

---

## verification probes

| Option | Description | Selected |
|--------|-------------|----------|
| Full end-to-end | Anonymous gate-vs-deny fetch + status + admin round-trip | ✓ |
| Log only | loaded module lines | |

**User's choice:** [auto] Full end-to-end (recommended default)

---

## the agent's Discretion

- Exact placeholder ids/expiry dates and marker values.

## Deferred Ideas

None.
