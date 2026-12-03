---
id: task-054
kind: bug
title: 'NPC dialog: the out-of-setting check bans ordinary words, so NPCs deflect on public facts'
created: 2026-12-02
issue: 93
implements: docs/design/DESIGN.npc-dialog.md
---

A banned term of three or more letters matches any word that starts with it and adds up to four letters, so `car` bans "carved", and the tavern package's own public fact F01 fails the reply check. At the first table every NPC asked about the Antler Stone deflected. The evidence, the mechanism in `text-match.ts` and the RED test are on Issue#93.

## When fixed

The fix's PR also deletes the "Until #93 is fixed" rule from `.claude/skills/foundry-mcp/SKILL.md`, Running a live table, so the workaround dies with the bug.
