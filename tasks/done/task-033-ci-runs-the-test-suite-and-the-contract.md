---
id: task-033
kind: task
title: 'CI runs the test suite and the contract check on every PR'
implements: docs/design/DESIGN.npc-dialog.md
created: 2026-11-28
---

The first dialog test must run under CI before its first GREEN commit (planning skill). No workflow runs `npm test` today (task-017).

Add a workflow job that runs `npm ci`, `npm run build:release`, `npm run pruefen` and `npm test` on pull requests to `main` and to `feat/**`. This raises a bar, so it takes effect at once.

Acceptance: the job runs and passes on this task's own PR.
