---
id: task-035
kind: task
title: "Knowledge: what a speaker may tell a character"
blocked_by: [task-034]
implements: docs/design/DESIGN.npc-dialog.md
created: 2026-11-28
---

Design rows to turn into kept tests, one RED -> GREEN -> COMMIT each:


- A guarded fact is withheld
- An unlock belongs to one character
- An unlock holds for every holder
- An NPC knows only its own facts
- Disposition never changes what may be told

Unit: `dialog/domain/knowledge.ts`. Pure; no port.
