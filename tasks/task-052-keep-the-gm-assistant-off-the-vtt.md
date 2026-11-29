---
id: task-052
kind: bug
title: 'Keep the GM assistant off the VTT: the scene package from a file, a Foundry binding, a module that relays Foundry ids'
created: 2026-11-29
issue: 73
implements: docs/design/ARCHITECTURE.npc-dialog.md
---

Bring NPC dialog's code to the amended records (owner ruling, 2026-11-29). The scene package comes from `SCENE_PACKAGE_FILE`, not a journal flag. A Foundry binding in `vtt/foundry`, read from `FOUNDRY_BINDING_FILE`, maps actor ids to NPC and character keys. The module relays Foundry ids only, and the `dialogScenePackage` query, the package's journal flag and the `tavern.key` actor flag go. The adapters' tests pin that nothing is written into the world. Each new file gets its adherence layer in the change that creates it. The cut-scene build sits on this adapter layer, so this goes first.
