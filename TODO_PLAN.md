# tedious-gm-mcp -- TODO Plan

> **Status:** Active
> **Updated:** 2026-11-29
> **Design:** none yet -- no design record exists for the transport layer,
> which is where all current work sits.

## How to Use This File

- Repo conventions, the build, the dev rig, and the unchecked query-name
  contract are in `AGENT.md`. Read it before working here.
- Branch off `main`; never commit to it. Feature branch -> PR.
- Every unit of work is a file in `tasks/`. This file holds only order and
  reasoning. Closing a task moves the file to `tasks/done/`.
- Task IDs are tier-0 `task-NNN` -- this repo ships no task tool. Mint one
  past the highest under `tasks/` (including `done/`).
- `npm run pruefen` must pass before any commit that touches query names.

| Reference                    | Where                         |
| ---------------------------- | ----------------------------- |
| Repo agent instructions      | `AGENT.md`                    |
| Dev environment, clean slate | `docs/DEV-ENVIRONMENT.md`     |
| Design records               | `docs/design/` (empty)        |
| As-built                     | `docs/arch/` (empty)          |
| Concepts                     | `docs/concepts/` (empty)      |
| Adding a game system         | `ADDING_NEW_SYSTEMS.md`       |
| Ninjo's own extensions       | `docs/NINJO-ERWEITERUNGEN.md` |

## Where Things Stand

A fork of `Niclasp1501/ninjos-foundry-mcp` at `14.2609.3`, cloned 2026-09-12.
Upstream of the fork's upstream is Adam Dooley's `foundry-vtt-mcp`.

The bridge works against the owner's real campaign, on **both** Foundry
generations. `mainland` -- exported from The Forge, 752 actors, 1888 items, 51
scenes, 18 world compendiums including a 23281-entry monster pack -- runs
locally twice over:

|                         | Foundry 14.359, port 30000 | Foundry 13.348, port 30001 |
| ----------------------- | -------------------------- | -------------------------- |
| world                   | migrated from the export   | restored fresh, still v13  |
| system                  | dnd5e 5.3.0                | dnd5e 5.1.10               |
| modules installed of 44 | 34                         | 42                         |
| MCP bridge              | connected                  | connected                  |

13.348 matches the live Forge game exactly and keeps the whole midi-qol
automation chain, so it is the rig that matters. The v14 copy migrated one-way
and can no longer be opened by a v13 server.

The module's `minimum: 13` is verified rather than assumed: `CONFIG.queries`
and `User#query` both exist on 13.348, 114 queries register, 79 tools are
exposed, and `get-world-info` returns live data from the same build.

The 8.3 GB Forge asset library (53,261 files) is mirrored under
`backup-2026-09-12/` and symlinked into both rigs. Every local account shares a
development password; see `.env`, mode 600 and gitignored.

Not yet done for a self-contained snapshot: the world still references
`assets.forge-vtt.com` URLs and ten settings still name the Forge-only
`[forgevtt]` file source. Both need a rewrite pass over the world DB.

The module now runs on the live Forge instance: `v14.2609.5-beta1` installed
and was activated 2026-09-12. Getting there needed two fixes -- pointing
`manifest`/`download`/etc. at this fork instead of upstream (task-007), and
then discovering `download` still used `/releases/latest/download/`, which
404s until a non-prerelease exists (task-013, now in `done/`).

Surfaced by that install: Forge's Bazaar nests the fork under Ninjo's own
listing rather than showing it as a separate package, because `module.json`
still shipped the upstream `id`. task-014 renamed the module to
`tedious-gm-mcp`; a world's settings saved under the old id do not carry
over.

Map generation (`generate-map` -> ComfyUI -> scene) was used for real on
the Forge game on 2026-09-12 and fixed along the way, on branch
`claude/youthful-meitner-5ohkar` (unpushed at retrospective time). It
fixed #2 (1536px decode crashed on MPS), restored the D&D Battlemaps
SDXL checkpoint, made generated scenes gridless and lit, and fixed #3
(generated scenes auto-activated). The server changes run on the local
backend. The #3 module fix does not reach Forge until a release
(task-015). None of it has a design record (#8, task-020). How to drive
it is in `.claude/skills/foundry-battlemap/`.

`HOWTO.md` carries what all of that taught us.
`docs/concepts/npc-dialog/` holds an unfunded idea captured this session.

The owner now hosts games from the local v13 rig instead of Forge
(2026-11-29). Players reach it at `foundry.isleofmist.net` through a
remotely managed Cloudflare tunnel behind Access (tds-internal
`ops/terraform/foundry-tunnel`, applied and verified 2026-11-29). The table
tool (`npm run table`, `docs/ops/table.md`) starts and doctors the whole
rig, and binds Foundry to loopback, which Foundry cannot do itself (#79).
Dropping the Forge subscription waits for task-053.

## Now

The project's idea is the AI GM concept (`docs/concepts/ai-gm/`). NPC dialog is on `main` (PR#56). Cut-scenes are designed (`docs/design/DESIGN.cut-scenes.md`, tracked by Issue#69), and a spike proved one runs in Foundry. The owner put cut-scenes first. NPC dialog gets no further work until it has proven itself at a table. In order:

The GM assistant is not part of the VTT (owner, 2026-11-29; `AGENT.md`). The records were amended to say so, and the adherence gate now runs in CI and before every push (task-049, done).

- **task-052** -- bring NPC dialog's code off the VTT (Issue#73): the scene package from a file, the Foundry binding, a module that relays Foundry ids. The cut-scene build sits on this adapter layer.
- **Cut-scene planning** -- break `ARCHITECTURE.cut-scenes.md` into test-first tasks. The test-first build and a live run of all six Crooked Antler cut-scenes follow. The local `spike/cut-scene` branch is deleted once the build replaces it.
- **task-045** -- rehearse the tavern end to end with real players. It is what proves NPC dialog. Now unblocked: a remote player (Jason, `thedarklorde`, Corin Darksword) reaches the rig through the tunnel. Until Issue#73 is fixed, a player's client receives the whole scene package; tell the tester. First run 2026-11-30 with Jason; its findings are Issue#83 to Issue#105, not yet triaged.
- **The shared account password** (Issue#107, security) -- every local account shares a weak password, now reachable through the tunnel. The owner decides before the next session with players.
- **task-053** -- make `mainland` self-contained before the Forge subscription ends.
- **The table tool's shell tests** (Issue#81) -- its fail-closed paths are proven only by hand.
- **task-050** -- strike Windows from the user docs and the installer tree.
- NPC dialog's own follow-ups wait until it proves itself (owner, 2026-11-29): task-048 (Issue#61), task-047 (Issue#60) and the test gaps (Issue#54).
- Then the bridge's own debts: the first-socket trust (Issue#53).

## Blockers

- **Map generation needs a design call** (#8, task-020): whether its
  in-session decisions -- gridless, lit, inactive, tiled decode, checkpoint --
  need a design record, and whether gridless stands given the range
  automation cost. It gates task-016 and task-019 (#7 also needs the scene
  ownership default decided). Unblock: a human rules on #8.
- **No design record exists for the transport layer.** task-001 cannot
  start under law 1 until one is written and approved. Unblock: write
  `docs/design/DESIGN.transport-auth.md`, run the panel, get a human to
  mark it APPROVED.

## Lessons Learned

### The tool ships one engine, and it is the weakest one for content

about: wip

Six graphs were run on one prompt and seed (PR #15). The shipped default --
D&D Battlemaps SDXL at 8 steps -- was the fastest (40 s) and rendered bare
sand for a prompt full of objects. FLUX.1-schnell followed the prompt best
(105 s); ControlNet held a supplied layout, which no prompt does; the SDXL
battlemap LoRA looked best but drew a grid onto scenes that are created
gridless.

Unsettled because the fix is a product decision, not a constant: a `workflow`
parameter, a different default, a layout-driven path, or none of those
(task-023, #8, #4). Also unsettled how much of this generalises off this
machine -- every number is M1 Max / MPS, where Flux costs ~20 s per step
against SDXL's ~2.5 s, and that ratio is what makes schnell usable and dev
not.

Triage 2026-11-29: kept as wip, no new evidence.

Triage 2026-11-30: kept as wip. New evidence from play: two maps from the default engine carried a game well, but the owner judged them "very AI": clear walls, unreadable contents. A player took a bunk for a chest. The owner's direction is a structure layer plus props as placed objects (Issue#89), which changes what "the engine" has to do.

### 1. The two halves disagree about whether the connection is permanent

about: wip

The backend exits after the last wrapper disconnects, counting wrappers only
and ignoring a still-bridged module. Since the legacy merge the module retries
forever (backoff capped at 30 s), so the collision now costs a reconnect
delay rather than a manual click.

Still unsettled: the module retrying is one side of the contract, not a
contract. The backend still exits under a bridged module, and nothing makes
either side authoritative. That wants a design record, not a constant.

Triage 2026-09-13: kept as wip. New evidence narrows it rather than settling
it. On WebRTC the module does not merely give up; it keeps claiming
"connected" over a dead peer, while websocket mode reconnected unaided after
several restarts (task-004, second shape). So the transport choice is part of
the lifecycle contract, not just the retry policy.

Triage 2026-11-29: kept as wip, no new evidence.

Triage 2026-11-30: kept as wip, no new evidence. The game-day backend was started by hand and stopped by hand.

### 2. Tools written this session were not built test-first, and it showed

about: wip

`backup-assets.mjs` was smoke-tested on 40 URLs, looked fine, and was
committed. An adversarial review then found six defects that silently corrupt
files, five reproducible end to end. Law 5 exists for this and was not
followed.

Unsettled because "write tests next time" is not the right correction. The
defects were all in I/O edge cases -- content encoding, partial responses,
case-folding filesystems -- that a unit test by the same author would likely
have missed too. What caught them was an adversarial pass with a local HTTP
harness. Whether that becomes a standing requirement for network-facing tools
is the open question.

Triage 2026-09-13: kept as wip. The map-generation fixes (#2, #3) were done
test-first, but no CI runs tests (task-017), so a RED -> GREEN test here
protects only the session that wrote it. Until a gate runs them, "test-first"
is local discipline, not a guarantee.

Triage 2026-11-28: kept as wip. CI now runs both packages' tests on every PR (PR#49), which closes the "local discipline" gap; the adversarial-harness question stays open, and the PR#51, PR#55 and PR#56 panels each found I/O and trust defects that the author's own tests missed.

Triage 2026-11-29: kept as wip. More evidence for an adversarial pass: the table tool (PR#78), built test-first with 45 tests, drew 16 security findings from one fresh reviewer; the hook fix (PR#77) drew 6; the shell still has no tests (Issue#81). Whether an adversarial review becomes a standing requirement for tools that start processes or face the network is still open.

Triage 2026-11-30: kept as wip. New evidence from NPC dialog's first player: 23 issues in one evening (Issue#83 to Issue#105), and the worst came from rules the tests encoded faithfully (a target beats a name; an escalation needs the secret's own words). Tests prove the design, not the design's fit to play.

### A live table is not a dev rig

about: wip

On 2026-09-12 the bridge was driven during a real session, with players
online, a stream of GM requests, and the GM rearranging the world between
them. A timestamped timeline of the session, with a friction analysis, is
kept with the campaign material outside this repo, at
`campaigns/new-undead/sessions/2026-09-12/timeline.md` in the GM's campaign
tree (a sibling of this checkout; campaign material is not vendored here). Three mistakes had the same mechanism: state or effects the agent
did not re-read before acting.

- A module default (`autoActivate = true`) pulled every player onto an
  unprepared map (#3). The code had never been exercised with players
  connected.
- Tokens the GM had deliberately placed were moved back to positions the
  agent had chosen an hour earlier, because the script used remembered
  coordinates instead of reading current ones.
- A sampler change was committed on the agent's judgement, then reverted
  when the GM said card-art settings do not suit battlemaps.

The settled parts have graduated to `.claude/skills/foundry-battlemap/` and
`.claude/skills/foundry-mcp/`: re-read positions, keep tokens inside the
scene rect, and a character name means that character's player. Unsettled:
whether player-visible effects -- activation, pulling users, revealing
tokens -- need a standing confirm-first rule in the skill, or whether
per-default fixes like #3 are enough.

Triage 2026-11-29: kept as wip. New evidence for the same mechanism, state not re-read before acting: the doctor's `listenAddress` advice was written from a key's presence in `options.json`, not from running it (#79; the settled rule is now in `AGENT.md`).

Triage 2026-11-30: kept as wip. New evidence, same mechanism: the agent acted for the player instead of asking (Issue#90), placed tokens in the scene padding (Issue#83), and gave no setting before play (Issue#88). The settled parts are now in `AGENT.md`, Running a table as the GM agent. Still open: whether a confirm-first rule belongs in the foundry-mcp skill.

### NPC dialog meets its first player

about: wip

Expected: NPC dialog, built test-first with a reply check, would carry a
tavern conversation, and the failures would be the small model's. What
happened, with one remote player on 2026-11-29: public talk, ambient lines,
check unlocks, and the GM's silence, overrule, tell, unlock and takeback all
worked. But a player spent most of 70 minutes stuck, and only the GM
stepping in out of the dialog kept the scene alive. Why: the failures were
mostly in the rules, not in the model.

- A package's own vocabulary tripped its banned-word check (Issue#93), so
  NPCs deflected questions that public facts answer.
- Private lines never reached the player (Issue#94).
- Out-of-character lines were answered (Issue#95).
- NPCs did not know who was in the room (Issue#96).
- Two of the worst faults are the frozen design's own rules: a target beats
  a name (Issue#97), and an escalation needs the secret's words in the
  player's line (Issue#99). Both need the owner's amendment.
- Dossier motives leaked the secrets the fact rules guard (Issue#100).

Unsettled: how much a larger model would change, given that most faults sit
in the rules. Also unsettled: whether the dialog can reach "proven at a
table" (the owner's bar for further work) without the design amendments.
The session's transcript, export and backend log are in the campaign tree,
at `campaigns/tavern-demo/sessions/2026-11-29-game-day/`.

### The GM agent's own account of game day

about: wip

Expected: the agent would answer each player line as it came, frame
scenes, and report faults accurately. What happened: the player waited
unanswered until the owner asked whether the agent's async loop was
working. The agent gave no setting before play. It resolved actions the
player had not declared (the chest, the hatch). It explained three faults
wrongly before it read the evidence. Its first fix for chat bubbles did
not work. A call that hung on a ping posted a stale message an hour later.
And it unlocked a fact (F06) without waiting for the owner's answer.

Why: it acted on the first plausible mechanism and on its own reading of
the scene, instead of on evidence and on the player's words. The settled
rules are now in `AGENT.md`, Running a table as the GM agent.

Unsettled: where the agent's authority ends at the table. The owner let
the agent run the game, and the agent then made two story rulings alone:
unlocking F06, and voicing Wren's confession. It is not yet decided which
rulings an agent GM may make alone and which wait for the owner, or how it
asks without stalling play.
