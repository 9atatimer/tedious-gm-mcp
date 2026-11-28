---
id: task-040
kind: task
title: "DialogService: answering a player line"
blocked_by: [task-036, task-037, task-038]
implements: docs/design/DESIGN.npc-dialog.md
created: 2026-11-28
---

Design rows to turn into kept tests, one RED -> GREEN -> COMMIT each:


- An NPC answers when addressed
- A public fact is told
- A told guarded fact is private
- Asking after a secret escalates
- A true rumour is told as hearsay
- A false rumour is told as if believed
- An NPC remembers the scene
- A silenced NPC says nothing
- A taken-back NPC is left to the GM
- A reply in flight is dropped
- An unavailable AI is quiet
- A late reply is discarded
- The GM sees the AI's lines

Units: `dialog/application/dialog-service.ts` (`handlePlayerLine`), `dialog/domain/prompt.ts`, `dialog/ports.ts`, `dialog/adapters/memory-state-store.ts`. Fakes behind every port; a fake clock.
