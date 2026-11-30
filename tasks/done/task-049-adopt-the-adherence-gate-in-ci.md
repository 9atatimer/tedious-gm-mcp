---
id: task-049
kind: task
title: 'Adopt the adherence gate in CI'
created: 2026-11-28
---

The NPC dialog code is declared to the tds-utils adherence suite (`packages/*/adherence.toml`) but measured only on the laptop. Adopt the gate per the tds-utils adherence skill: the caller job pinned to a tds-utils master commit, the `ADHERENCE_OP_SA_TOKEN` secret (the owner seeds it), CODEOWNERS on every `adherence.toml` and the caller, then the required check after one green run. tds-utils Issue#878 (a likely false Wiring finding on TypeScript composition roots) should be settled first or carried as known.
