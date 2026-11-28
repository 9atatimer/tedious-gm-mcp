---
id: task-038
kind: task
title: "Checks, outcome tiers and disposition"
blocked_by: [task-035]
implements: docs/design/DESIGN.npc-dialog.md
created: 2026-11-28
---

Design rows to turn into kept tests, one RED -> GREEN -> COMMIT each:


- A check unlocks a guarded fact
- A strong success unlocks every eligible fact
- A partial check gives a hint
- A failed check unlocks nothing
- A bad failure costs disposition
- A check with the wrong approach unlocks nothing
- A check cannot be retried
- Disposition never leaves its range
- Bias sets the starting disposition

Units: `dialog/domain/checks.ts` (`OutcomeTierPolicy`), `dialog/domain/disposition.ts` (`DispositionPolicy`). Pure; policies passed in.
