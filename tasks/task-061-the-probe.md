---
id: task-061
kind: task
title: 'Game agent sandbox: the probe'
implements: docs/design/DESIGN.game-agent-sandbox.md
created: 2026-12-10
issue: 110
blocked_by: [task-060]
---

The probe runtime (`probe.ts`, `probe-main.ts`), bundled to one file: given one `Attempt` it tries it as a fresh child and prints refused, allowed or error. One attempt per wall class in the design, plus the ones the architecture adds: a fronted tunnel through the provider's edge, binding a listener, each named system service, each harness settings path, the refusal record's path, and a detached child that must not survive stop. Unit tests run each attempt unconfined and assert it reports allowed, so a refused result under a mechanism means the wall, not a broken attempt.
