---
id: task-045
kind: task
title: "Rehearse the tavern end to end"
implements: docs/design/DESIGN.npc-dialog.md
created: 2026-11-28
---

Load `campaigns/tavern-demo/package.json` into The Crooked Antler's GM journal, enable dialog, and play the clue chain as two player characters on the v13 rig: public talk, a guarded fact unlocked by a check and told privately, a secret asked after and escalated, ambient lines, a silence and an overrule. Record what failed as issues.

## Run 1, 2026-11-29

One remote player (Jason, Corin Darksword) on the v13 rig, the dialog on `gemma4:e4b`, about 70 minutes.

What each step showed:

- Public talk by first name: worked.
- Ambient lines: worked.
- A guarded fact unlocked by a check: worked (F05, F06, F07 and F08).
- Told privately: never reached the player (Issue#94). The GM relayed the lines by whisper.
- A secret escalated: never fired (Issue#99). The GM took Wren back and ruled by hand.
- Silence and overrule: both worked, and so did `tell`, `unlock` and `takeback`.

Every failure is filed: Issue#83 to Issue#105, with notes on Issue#68 and Issue#88. Issue#97 and Issue#99 need a design amendment first. The transcript, export and log are in the campaign tree at `campaigns/tavern-demo/sessions/2026-11-29-game-day/`.

The task stays open. The second run, with two players, waits on the fixes it needs: #93, #94, #95, #96 and the two amendments.
