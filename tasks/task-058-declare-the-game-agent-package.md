---
id: task-058
kind: task
title: 'Game agent sandbox: declare packages/game-agent'
implements: docs/design/DESIGN.game-agent-sandbox.md
created: 2026-12-10
issue: 110
---

Create the empty workspace package `packages/game-agent` (package.json, tsconfig, vitest config) and its `adherence.toml`, with the layers and the two runtimes (`game-agent`, `probe`) of `ARCHITECTURE.game-agent-sandbox.md`, Module map. Land it on its own PR before any code, so the first code change is judged against a declaration already in force (the adherence skill, Adopting). Add the declaration to the gate's scope table in the same PR.
