---
id: task-057
kind: bug
title: 'NPC dialog: NPCs do not know who else is in the room'
created: 2026-12-02
issue: 96
implements: docs/design/DESIGN.npc-dialog.md
---

The system prompt gives an NPC its own dossier but never the other people present, so NPCs cannot say who is in the tavern, mistake one NPC for another, and deny their own employer. The evidence, the mechanism in `prompt.ts` and the RED test are on Issue#96.
