# Sources -- where each idea came from, and how it has aged

The verdicts are the agent's reading on 2026-11-29, for the owner to rule
on. None of them is a decision.

- **built** -- this repository already does it, at least in part.
- **apropos** -- still wanted, not built here.
- **outdated** -- the want has been overtaken; the reason says by what.
- **in tension** -- it conflicts with another idea here, or with something
  the owner has settled; the conflict is the open question.

## The sources

| Source                                                 | Where                                                | What was read                                                    |
| ------------------------------------------------------ | ---------------------------------------------------- | ---------------------------------------------------------------- |
| AI-GM (Nine-At-A-Time-Media/ai-gm)                     | `~/workplace/naatm/ai-gm`                            | `CONTEXT.md`, `README.md`; not its design, architecture or code  |
| Hivemind (Nine-At-A-Time-Media/hivemind)               | `~/workplace/lab54/hivemind`                         | `CONTEXT.md`, `PROMPTS.md`; nothing past the concepts            |
| roll20-dm (9atatimer/roll20-dm)                        | `~/workplace/9atatimer/roll20-dm`                    | the domain overview in `docs/design/architecture.md`; no code    |
| Tomb to Inferno (local only)                           | `~/workplace/gamestuff/tombofinferno`                | `STORIES.md`, `GM_ASSISTANT.md`, `output-3/`, `raw-0/manifest.jsonl`; not its code |
| foundryvtt-mcp (Lauri Gates, MIT; fork 9atatimer/foundryvtt-mcp) | `~/workplace/gamestuff/forge-mcp/foundryvtt-mcp` | how it reaches Foundry and its mutation conventions              |

`foundryvtt-mcp` is MIT-licensed, copyright 2025 Lauri Gates. Any code taken
from it keeps that copyright line and the permission notice, as this
repository already does for Adam Dooley and Niclas Pflug.

## AI-GM

| Idea                                                         | Verdict    | Why                                                                                                |
| ------------------------------------------------------------ | ---------- | -------------------------------------------------------------------------------------------------- |
| Take routine chat work off the GM                            | apropos    | The broadest statement of the goal; NPC dialog is one slice of it.                                  |
| The GM stays in control while the AI has enough context      | built      | The GM silences, takes back and overrules; the backend holds the context.                           |
| A human facilitator pastes chat to Claude and back by hand   | outdated   | Overtaken by the MCP server and the module, which carry the chat both ways.                         |
| Roll20 first, Foundry later                                  | outdated   | Foundry is the supported VTT; other VTTs would be further adapters.                                 |
| Whispers to one player, public posts to all                  | built      | Private lines to one player, public NPC lines in chat.                                              |
| Revisit persistence and guardrails beyond a facilitator      | apropos    | Campaign memory and the AI's limits are the two sets this concept opens.                            |

## Hivemind

| Idea                                                          | Verdict    | Why                                                                                                     |
| ------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------- |
| NPCs answer from personality, knowledge, goals and secrets    | built      | NPC dialog: scene packages with facts, secrets and guarded facts.                                       |
| Knowledge boundaries: an NPC reveals only what it knows       | built      | Secrets never reach the prompt; guarded facts open only on a check.                                     |
| A note to the GM on what the NPC let slip and the player revealed | apropos | The backend knows what was told; nothing records what the player revealed, and the GM is not told.  |
| Memory of conversations and of evolving NPC relationships     | apropos    | Disposition is built; memory across sessions is not.                                                    |
| World context: place, hour, recent events                     | apropos    | The scene package holds the place; nothing carries the hour or recent events.                           |
| Every monster has a valid target                              | apropos    | Not built. Hivemind's second use case, and the first idea here for combat.                              |
| Target suggestions with reasons, scaled to monster intelligence and goals | apropos | Not built. Agrees with "explain, do not prescribe".                                             |
| Monsters do not meta-game                                     | apropos    | Not built; the same rule as an NPC's knowledge boundary, applied to a fight.                            |
| Enhance the GM's creativity, never replace it                 | in tension | Agrees with Tomb to Inferno; conflicts with roll20-dm's AI in the GM's chair.                           |
| Ask for clarification on incomplete data                      | apropos    | A posture for every prompt the AI gets.                                                                 |
| An admin portal to configure the AI                           | outdated   | Overtaken by the GM console, which is the GM's surface; configuring there is still apropos.             |
| A hosted middleware with cloud state and a database           | outdated   | Mechanism, and overtaken: every rule lives in the local MCP server (owner, 2026-11-28).                 |
| More than one table, hosted off the GM's machine              | apropos    | Open; it waits on the bridge being trusted (Issue#53).                                                  |

## roll20-dm

| Idea                                                          | Verdict    | Why                                                                                                     |
| ------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------- |
| The AI takes the GM's chair                                   | in tension | The largest ambition here; conflicts with Tomb to Inferno's "the humans run the game". Open.             |
| The GM's jobs as distinct modes: narrate, talk, fight, rule, watch, hand over | apropos | Talk is built as NPC dialog; the others are not.                                                  |
| What happens is decided apart from how the AI says it         | built      | NPC dialog: the backend's rules decide, the model only speaks.                                          |
| The AI rules on a roll                                        | in tension | Checks are decided by the game system's rules, never by the model; a ruling by the AI conflicts with that. |
| A cockpit beside the VTT, showing what the AI does            | built      | The GM console.                                                                                         |
| Take full control and hand it back                            | apropos    | Silence and stop exist for NPCs; there is no "I take the table" switch.                                 |
| See what the AI is about to do before it does it              | in tension | The owner put the GM off the per-line path (2026-11-27); a preview of other actions is still open.       |
| A campaign memory that starts as plain notes and grows with play | apropos | Not built; scene packages are hand-written per scene.                                                   |
| Plot threads that are active, resolved or dormant             | apropos    | Not built.                                                                                              |
| Rumors that may be false, with who has heard them             | apropos    | Not built.                                                                                              |
| What each player character knows                              | built      | In part: per-character unlocks of guarded facts.                                                        |
| A narrative log and a session recap                           | apropos    | Not built; the backend keeps no record of the session.                                                  |
| The VTT behind an adapter                                     | built      | In part: the Foundry module translates; the GM console depends on no VTT.                               |
| Drive the VTT by remote-controlling a browser                 | outdated   | Overtaken by the module, which runs inside the VTT.                                                     |

## Tomb to Inferno

The material is campaign content for the AI to work from, and a record of how
the owner builds a campaign with language models: conversations with ChatGPT
and Gemini, the GM's documents on plot, NPCs, places and items, a Discord
channel and a Foundry log, distilled into short dossiers whose every fact
cites a claim or a source.

| Idea                                                          | Verdict    | Why                                                                                                     |
| ------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------- |
| The campaign as the GM keeps it is the input                  | apropos    | The broadest form of "prep from source"; nothing reads such material today.                             |
| Every fact cites its source                                   | apropos    | Not built; scene packages carry no provenance.                                                          |
| A GM declaration is canon at once, in the GM's words          | apropos    | Not built. `!npc fact` adds a fact for the scene, not for the campaign.                                 |
| Improvisation stays apart from canon until promoted           | apropos    | Not built; what an NPC invents at the table is not kept at all.                                         |
| Uncertainty and contradictions are shown, never resolved silently | apropos | Not built.                                                                                             |
| Voice profiles for NPCs and factions                          | built      | In part: an NPC's voice in its scene package; factions are not modelled.                                |
| Boxed text, and several options to choose from                | apropos    | Not built.                                                                                              |
| A dossier with an image palette for play                      | apropos    | Not built; it agrees with the art and battlemap tools already here.                                     |
| Session logs feed the next session                            | apropos    | Not built; it closes the loop with roll20-dm's session log.                                             |
| The assistant does not run the game                           | in tension | See roll20-dm's AI in the GM's chair.                                                                   |

## foundryvtt-mcp

| Idea                                                          | Verdict    | Why                                                                                                     |
| ------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------- |
| The AI logs in to Foundry as a user of its own, with no module | apropos   | Matches NPC dialog's settled "the AI gets its own user account"; bears on the bridge's trust (Issue#53). |
| Every change the AI makes leaves a record at the table        | apropos    | Not built.                                                                                              |
| Writes are off until switched on                              | apropos    | This repository gates writes by setting, but `allowWriteOperations` defaults to on (`settings.ts:429-435`). |
| Permissions come from the AI's role in the VTT, not its own list | apropos | This repository keeps its own permission settings; which is the source of truth is open.                |
| Verb-named tools per resource; a change never silently dropped | built     | In part: the tool surface is per resource; some updates still drop parts silently (Issue#39).            |
