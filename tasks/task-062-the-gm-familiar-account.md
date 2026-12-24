---
id: task-062
kind: task
title: 'Game agent sandbox: the gm-familiar account'
implements: docs/design/DESIGN.game-agent-sandbox.md
created: 2026-12-10
issue: 110
---

The containment identity the owner approved on 2026-12-10 (architecture Key Decisions, Q4): a macOS account named `gm-familiar`, with no login shell or password sign-in, and a rule that lets only the launcher start a session as it. Write the steps into `docs/ops/game-agent.md` and hand the owner one `!` line at a time; an agent does not create accounts or edit sudo rules itself. Verify by running `id gm-familiar` and one probe as that user.
