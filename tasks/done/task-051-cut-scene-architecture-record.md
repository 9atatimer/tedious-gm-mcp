---
id: task-051
kind: task
title: 'Write the cut-scene architecture record'
created: 2026-11-29
issue: 69
implements: docs/design/DESIGN.cut-scenes.md
---

Write `docs/design/ARCHITECTURE.cut-scenes.md` against the merged design and against the NPC dialog architecture it extends. Every rule lives in the MCP backend. The module only translates: pause, move, speak, narrate, and token moves reported back. Give each Behaviors row a use case, and place every bound in the Parameters table. The spike's code is on the local branch `spike/cut-scene`. It is evidence of what Foundry 13 allows, not a design. Its findings are in `docs/concepts/ai-gm/CONCEPT.md` Notes and Issue#68.
