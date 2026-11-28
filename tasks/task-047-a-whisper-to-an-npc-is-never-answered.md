---
id: task-047
kind: bug
title: 'A whisper to an NPC is never answered'
created: 2026-11-28
issue: 60
implements: docs/design/DESIGN.npc-dialog.md
---

The design's Addressing section and its "A whisper wins over a target" row are not built: the module's feed skips every whispered line (Issue#60 has the evidence). Foundry whispers address users, not actors, so the mechanism is the owner's to choose before any code.
