---
id: task-064
kind: task
title: 'Game agent sandbox: the Claude Code harness and the launcher'
implements: docs/design/DESIGN.game-agent-sandbox.md
created: 2026-12-10
issue: 110
blocked_by: [task-063]
---

The Claude Code adapter of `Harness` (the read-only kit as working directory, the config directory re-made each start, web tools and account connectors off, the tool wrapper's MCP entry), `op-sign-in.ts`, `tcp-gm-assistant.ts`, `jsonl-refusals.ts` and the `cli.ts` composition root (`start`, `check`, `stop`, `refusals`). Live run on the Mac with the table up: the agent calls a GM assistant tool, the catalog holds, the record shows each refusal, stop leaves nothing. Finish `docs/ops/game-agent.md` and record the tuned values in `docs/arch/`. Release R3.
