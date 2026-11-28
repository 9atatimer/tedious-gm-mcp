---
id: task-036
kind: task
title: "Addressing: which voiced NPC a line is for"
blocked_by: [task-034]
implements: docs/design/DESIGN.npc-dialog.md
created: 2026-11-28
---

Design rows to turn into kept tests, one RED -> GREEN -> COMMIT each:


- A whisper wins over a target
- A target wins over a name
- An unaddressed line gets no reply

Unit: `dialog/domain/addressing.ts`. Pure.
