---
id: task-039
kind: task
title: "The 5e game system adapter"
blocked_by: [task-038]
implements: docs/design/DESIGN.npc-dialog.md
created: 2026-11-28
---

Design rows to turn into kept tests, one RED -> GREEN -> COMMIT each:


- An unjudged roll unlocks nothing
- The game system can be substituted

The substitution test uses a fake game system that judges every roll a Failure.

Unit: `dialog/adapters/dnd5e-game-system.ts`: `classify` reads dnd5e roll-card data (Persuasion, Deception, Intimidation, Insight, Performance) into an approach, roller and target; `judge` returns a margin against the difficulty's threshold. Contract tests use recorded roll-card payloads from the v13 rig.
