---
id: task-044
kind: task
title: "Module: listener, poster, private line and GM panel"
blocked_by: [task-043]
implements: docs/design/DESIGN.npc-dialog.md
created: 2026-11-28
---

- First, prove architecture Q1: a GM-sent user query reaches only the named player's client on 13.348 (an e2e probe like the 2026-11-28 whisper probe). If it does not, stop and amend the architecture.
- `listener.ts`, `poster.ts` (own-line suppress set), `private-line.ts` (outside the user-query guard, GM sender only), `gm-panel.ts` (notices, AI marks, dispositions, controls).
- Manifest: declare the AI Tools category.
