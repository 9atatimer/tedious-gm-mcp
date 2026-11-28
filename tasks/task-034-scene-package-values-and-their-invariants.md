---
id: task-034
kind: task
title: "Scene package values and their invariants"
blocked_by: [task-033]
implements: docs/design/DESIGN.npc-dialog.md
created: 2026-11-28
---

`dialog/domain/scene.ts`: the scene package, dossier, fact, rumour, telltale and deflection values, loaded from the package JSON shape used by `campaigns/tavern-demo/package.json`.

Tests (invariants, not design rows): every fact names holders that exist; every guarded fact names approaches, a difficulty, telltales and a hint; every secret fact names telltales; every voiced NPC has at least one deflection. A package breaking one is refused with the rule it breaks.
