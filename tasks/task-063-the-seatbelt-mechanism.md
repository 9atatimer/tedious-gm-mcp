---
id: task-063
kind: task
title: 'Game agent sandbox: the Seatbelt mechanism'
implements: docs/design/DESIGN.game-agent-sandbox.md
created: 2026-12-10
issue: 110
blocked_by: [task-059, task-061, task-062]
---

The Seatbelt adapter of `SandboxMechanism`: the profile as a pure function of the spec (unit-tested: no base profile imported, every allowed service named, settings paths denied write); the egress proxy, tested against a local TLS harness for a CONNECT to another host and a tunnel whose server name is not the provider's; launch and stop as `gm-familiar`; the unified-log tail into the refusal record. Then run the probe's whole catalog under it on the Mac and keep that run as the conformance test, skipped where `sandbox-exec` or the account is absent.
