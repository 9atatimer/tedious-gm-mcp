---
id: task-045
kind: task
title: "Rehearse the tavern end to end"
implements: docs/design/DESIGN.npc-dialog.md
created: 2026-11-28
blocked_by: [task-054, task-055, task-056, task-057]
---

Load `campaigns/tavern-demo/package.json` for The Crooked Antler the way the dialog reads a package (from a file once task-052 lands), enable dialog, and play the clue chain as two player characters on the v13 rig: public talk, a guarded fact unlocked by a check and told privately, a secret asked after and escalated, ambient lines, a silence and an overrule. Record what failed as issues.

The escalation step depends on the design amendment for Issue#99, and addressing an NPC by name while another is targeted on the one for Issue#97. Until those land, expect both to fail as the first run did, and do not file them again.
