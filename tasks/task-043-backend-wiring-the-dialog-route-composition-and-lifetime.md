---
id: task-043
kind: task
title: "Backend wiring: the dialog route, composition and lifetime"
blocked_by: [task-041, task-042]
implements: docs/design/DESIGN.npc-dialog.md
created: 2026-11-28
---

- `foundry-connector.ts`: a typed `onMessage` registration, checked before the map-generation hook, accepting `dialog-*` messages only from the registered GM socket. Test: a message from another socket is ignored.
- `backend.ts`: wires `DialogService` when dialog is enabled; skips idle shutdown while it is; drives the ambient tick.
- Adapters: `foundry-table-gateway.ts`, `journal-scene-package.ts` over bridge queries; new query names pass `npm run pruefen`.
