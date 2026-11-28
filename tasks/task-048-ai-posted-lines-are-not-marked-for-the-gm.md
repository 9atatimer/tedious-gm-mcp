---
id: task-048
kind: bug
title: 'AI-posted lines are not marked for the GM'
created: 2026-11-28
issue: 61
implements: docs/design/DESIGN.npc-dialog.md
---

"Every AI-posted line is marked for the GM" is not built: the backend keeps the AI's line ids, but neither Foundry's chat nor the GM console shows them (Issue#61). Overruling a chosen line, not only the newest, belongs here.
