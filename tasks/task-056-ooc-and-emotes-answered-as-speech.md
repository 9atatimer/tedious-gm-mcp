---
id: task-056
kind: bug
title: 'NPC dialog: NPCs answer out-of-character lines and /me actions as speech'
created: 2026-12-02
issue: 95
implements: docs/design/DESIGN.npc-dialog.md
---

The feed forwards every non-whisper player line without looking at its style or an out-of-character marker, so NPCs answer "(ooc: ...)" lines and `/me` actions as speech. At the first table this happened at least nine times. The evidence, the mechanism in `feed.ts` and the RED test are on Issue#95.
