---
id: task-059
kind: task
title: 'Game agent sandbox: what Claude Code needs under a deny-default profile'
implements: docs/design/DESIGN.game-agent-sandbox.md
created: 2026-12-10
issue: 110
---

Answers architecture Q1 and Q3 by hand, before the Seatbelt adapter is written. Under `sandbox-exec` with a deny-default profile that imports no base profile, find the smallest set of read paths and named system services the installed Claude Code (a native binary) needs to answer one prompt; then prove it sends every provider request through its proxy setting with no name lookup of its own, and that its web search, web fetch and account connectors can be turned off. Record the service list and each finding on Issue#110. Throwaway: no code lands from this task. If a needed service carries job creation, URL opening or Apple events, say so on the issue: Seatbelt is then not offered and task-065 comes first.
