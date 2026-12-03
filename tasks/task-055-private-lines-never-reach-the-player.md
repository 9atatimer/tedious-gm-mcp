---
id: task-055
kind: bug
title: 'NPC dialog: private lines never reach the player'
created: 2026-12-02
issue: 94
implements: docs/design/DESIGN.npc-dialog.md
---

A private NPC line is appended to the player's chat log DOM only, with no ChatMessage, so it is lost when the log re-renders. The backend still counts it as delivered. At the first table the player never saw the three private lines his checks unlocked. The evidence, the mechanism in `table.ts` and the RED test are on Issue#94.

## When fixed

The fix's PR also deletes the "Until #94 is fixed" rule from `.claude/skills/foundry-mcp/SKILL.md`, Running a live table, so the workaround dies with the bug.
