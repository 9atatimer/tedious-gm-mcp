---
id: task-037
kind: task
title: "The reply check"
blocked_by: [task-035]
implements: docs/design/DESIGN.npc-dialog.md
created: 2026-11-28
---

Design rows to turn into kept tests, one RED -> GREEN -> COMMIT each:


- A secret is never told
- A reply with a forbidden telltale is replaced
- An off-setting reply is replaced
- An over-long reply is replaced
- An NPC never speaks for a character

Unit: `dialog/domain/reply-check.ts`. Pure; returns pass, or the rule that failed and the deflection to post.
