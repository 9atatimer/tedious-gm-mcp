---
id: task-041
kind: task
title: "DialogService: checks, GM commands and ambient lines"
blocked_by: [task-039, task-040]
implements: docs/design/DESIGN.npc-dialog.md
created: 2026-11-28
---

Design rows to turn into kept tests, one RED -> GREEN -> COMMIT each:


- The GM overrules a reply
- The GM unlocks a fact
- The GM adds to an NPC
- Ambient lines need no AI

Plus `handleCheck` and `dispositionFor` wired through the service (their rows are kept in task-038 and task-039).
