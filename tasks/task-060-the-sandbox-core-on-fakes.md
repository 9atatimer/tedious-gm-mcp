---
id: task-060
kind: task
title: 'Game agent sandbox: the core on fakes'
implements: docs/design/DESIGN.game-agent-sandbox.md
created: 2026-12-10
issue: 110
blocked_by: [task-058]
---

Test-first, RED -> GREEN -> COMMIT per behavior: the domain (`walls.ts`, `spec.ts`, `verdict.ts`, `refusal.ts`), the six ports, fakes for each, and `startGameAgent`, `checkSandbox`, `stopGameAgent` with the signatures in the architecture's Use-case surface. Each design Behaviors row mapped to these use cases gets a test asserting its Then against fakes: a wall that does not hold, a failed allowed path, an unknown mechanism, the GM assistant down, an error counted as a failed wall, a refusal missing from the record, stop past its time.
