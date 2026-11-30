---
id: task-053
kind: task
title: 'Make mainland self-contained before the Forge subscription ends'
created: 2026-11-29
---

The owner will run games from the local v13 rig through `foundry.isleofmist.net` and drop Forge. The local `mainland` still references `assets.forge-vtt.com` URLs, and ten settings name the Forge-only `[forgevtt]` file source (`TODO_PLAN.md`, Where Things Stand). Both break once the subscription ends.

Rewrite every Forge asset URL to the local mirror under `backup-2026-09-12/`, and every `[forgevtt]` source to the local file source. Export the live Forge world first, so play since 2026-09-12 is not lost. Verify on the rig that no document, scene, actor image or setting still names Forge, and that the GM and a player client load every scene with no missing asset. Restore world state as `AGENT.md`, "Live tests write into the campaign", requires.
