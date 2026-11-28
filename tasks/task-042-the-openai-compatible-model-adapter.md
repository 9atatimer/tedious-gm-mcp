---
id: task-042
kind: task
title: "The OpenAI-compatible model adapter"
blocked_by: [task-040]
implements: docs/design/DESIGN.npc-dialog.md
created: 2026-11-28
---

`dialog/adapters/openai-compat-model.ts`: `fetch` to the configured endpoint's chat completions, asking for the reply JSON. Contract test against a fake HTTP server; one live smoke test against the local Ollama, skipped when it is not running. No new dependency.
