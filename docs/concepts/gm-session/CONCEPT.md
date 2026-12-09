# GM session

> **Phase:** 1 -- CONCEPT. Unfunded, non-binding, not a design record.
> **Date:** 2026-12-09 **Author:** Todd (captured with AI assistance)

## The idea

Look at the AI GM from the inside out. There is an icon in the dock. The
GM double-clicks it, and the whole AI GM comes up: Foundry, ComfyUI, the
inference engines like Ollama and the TTS engines, the MCP daemon, and an
AI that runs the show.

It is tmux-centric. Starting it starts a new tmux server and session of
its own. That session opens with a console for each part -- Foundry,
ComfyUI, the MCP daemon and the rest -- so the GM can see what each one is
doing. One more window runs the AI: a command-line invocation of an agent
harness -- Claude, Gemini or Codex -- wired to the MCP server and/or
empowered with extensions and skills, which tie everything together. That
CLI session is running the whole show.

A browser session opens to the daemon. Every web interface is controlled
entirely by the daemon, which is the MCP server: the web UI for dialog and the rest, and
the admin interface to the MCP connections. From there the GM monitors the
parts. The AI harness has no web interface of its own.

The AI in that session is sandboxed. In the owner's words, if someone
managed to prompt-inject it -- or Foundry, through its modules, or the
supply chain -- an unsandboxed AI could have done anything.

The owner first put the chain as: icon -> double-click -> web/mac-ui ->
console window in html/native -> tmux -> claude login -> claude session
-> MCP/extension -> ecosystem. The tmux-centric version that followed
puts no console window in front of tmux, and makes the AI any agent
harness, not only Claude.

## Story sets

| File              | Theme                                                                     |
| ----------------- | ------------------------------------------------------------------------- |
| STORIES.the-gm.md | Bringing the table up, watching it, steering the AI, and shutting it down |
| STORIES.the-ai.md | What the AI running the show can reach, and what it cannot                |

## Notes

**Settled by the owner, 2026-12-09:**

- The session is tmux-centric: a new tmux server and session, with a
  console per part, plus the AI's CLI session.
- Every web interface is controlled by the daemon, the MCP server: the web
  UI for dialog and the rest, and the admin interface to the MCP
  connections. A browser session to it is how the GM watches and steers.
- The AI is a CLI invocation of an agent harness -- Claude, Gemini or
  Codex -- wired to the MCP server and/or empowered with extensions and
  skills. That session runs the whole show.
- The GM goes straight to whichever surface they need: the AI, the daemon
  console, the daemon's web UI, Foundry's web interface or Foundry's
  console, as they need.
- One icon, one double-click, starts it all.
- The AI that runs the game is sandboxed (Issue#110: the game agent ran
  unsandboxed on 2026-11-30).

**Still open:**

- How the AI is contained. Docker's microVM sandbox (`clai --sbx`) and
  Claude Code's own macOS sandbox are both on the table (Issue#110); a
  Gemini or Codex harness brings its own.
- How this relates to the table tool (`npm run table`, `docs/ops/table.md`),
  which already starts, stops and doctors Ollama, ComfyUI, Foundry, the
  backend and the tunnel.
- Whether the AI harness signs in with an account of its own, separate
  from the GM's.
- Whether the icon is a Mac app, a web page, or both.
- Whether the daemon's web UI is the GM web console the `ai-gm` concept
  settled, or a separate surface.

**Leans on:**

- The `ai-gm` concept, which settled a GM web console beside the VTT as the
  GM's surface.
- The NPC Dialog Console the backend already serves.
- The red team of Issue#110, for what the sandbox must hold against.
