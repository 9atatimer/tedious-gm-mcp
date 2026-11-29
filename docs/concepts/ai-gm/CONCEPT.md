# AI GM

> **Phase:** 1 -- CONCEPT. Unfunded, non-binding, not a design record.
> **Date:** 2026-11-29 **Author:** Todd (captured with AI assistance)

## The idea

An AI that helps run a tabletop role-playing game, in the virtual tabletop
the group already plays in. It is the project this repository exists for,
and it was never written down here when the repository cut its ties to the
fork it started from.

The idea is older than this repository. It has been tried four times, and
each attempt kept part of it:

- **AI-GM** wanted to take the routine chat work off a human GM's hands
  while the GM stays in control, starting in Roll20 and growing toward
  Foundry.
- **Hivemind** wanted NPCs that talk to players from their personality,
  their knowledge, their goals and their secrets, and monsters in combat
  that choose sensible targets. It also wanted the AI to tell the GM what an
  NPC let slip and what the player revealed, and to remember how NPC
  relationships change.
- **roll20-dm** wanted the AI to take the GM's chair: narrate, talk in
  character, run combat, rule on a roll, or sit back and watch, with a human
  at a cockpit who can take control at any moment and hand it back.
- **Tomb to Inferno** is how a campaign actually gets its bones: talks with
  language models, the GM's own notes on plot, NPCs, places and items, and
  the logs of play. The material is distilled into short dossiers where every
  fact cites its source, NPC voices and boxed text come out of it, and what
  the GM declares at the table becomes canon the moment it is said.

This concept is the union of those attempts, in experience terms, so that
the next design conversation starts from everything that was wanted, and not
only from the piece that got built. The piece built so far is NPC dialog
(`docs/concepts/npc-dialog/`): voiced NPCs in Foundry chat, with facts,
secrets, checks and a GM who can silence, take back and overrule them.

What the group should feel is the reaction the NPC dialog concept chases:
the AI's part of the game comes through the ordinary table, looks like any
other part of play, and is good enough that the players forget to ask how.

`SOURCES.md` says, for each idea, where it came from and whether it is
already built, still apropos, or outdated.

## Story sets

| File                          | Theme                                                                |
| ----------------------------- | -------------------------------------------------------------------- |
| STORIES.at-the-table.md       | what the players experience when the AI has a part in the game       |
| STORIES.the-gm.md             | how the GM stays in charge: watching, steering, taking over          |
| STORIES.campaign-memory.md    | what the AI knows about the campaign, and how that knowledge grows   |
| STORIES.encounters.md         | combat and monsters                                                  |
| STORIES.what-the-ai-may-do.md | the AI's own seat at the table, and the limits on it, across all the others |

## Notes

**Settled by the owner, 2026-11-29:**

- The concepts of AI-GM, Hivemind and roll20-dm are good bones. Their
  designs, architectures and code are stale and are not inputs.
- The Tomb to Inferno repository is campaign content. Its code is not an
  input; its material, and the way it was made, are.
- The `foundryvtt-mcp` server (Lauri Gates, MIT) may be learned from and
  used, provided its licence terms are kept.
- Quillmap, ocrinator (two-to-the-fifth), misvtt and gmtables are separate
  gaming tools, and are left out of this concept for now.

**Settled earlier in this repository's sessions:**

- Every rule and decision lives in the local MCP server. The VTT module only
  translates.
- A GM web console beside the VTT is the GM's surface, and it does not
  depend on any one VTT or game system.
- Chinese-origin models may voice NPCs but never write code.

**Still open:**

- How far toward the GM's chair the AI goes. roll20-dm wanted the AI to run
  the table; Tomb to Inferno wanted the humans to stay responsible for play;
  NPC dialog sits between them. All three are recorded as stories.
- Whether the players are told an AI is playing a part (open in NPC dialog
  too).
- How what the AI says or invents at the table flows back into campaign
  memory, and who promotes it to canon.
- Whether the AI's seat is its own user in the VTT, as the NPC dialog
  concept settled and `foundryvtt-mcp` does, or rides on the GM's.
- More than one table, or a table hosted off the GM's machine.
