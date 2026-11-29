# AI GM

> **Phase:** 1 -- CONCEPT. Unfunded, non-binding, not a design record.
> **Date:** 2026-11-29 **Author:** Todd (captured with AI assistance)

## The idea

An AI that helps run a tabletop role-playing game, in the virtual tabletop
the group already plays in. It is the project this repository exists for.

It takes the routine work off the GM's hands while the GM stays in charge.
NPCs talk to the players from their personality, their knowledge, their
goals and their secrets, and never say what they could not know. Monsters
pick sensible targets and fight as clever as they are. The AI narrates a
scene, talks in character, keeps a fight moving, or sits back and watches;
the GM watches it from a surface of their own and can take the table back at
any moment, and hand it back again.

Underneath it is the campaign, as the GM actually keeps it: notes on plot,
NPCs, places and items, conversations with language models that gave the
campaign its bones, and the logs of play. The AI works from that material,
can say where each fact came from, keeps what it improvised apart from canon,
and treats what the GM declares at the table as true the moment it is said.
The campaign's memory grows as the group plays: who learned what, which
rumors went round, which threads are open, and what happened last session.

What the group should feel is the reaction the NPC dialog concept chases:
the AI's part of the game comes through the ordinary table, looks like any
other part of play, and is good enough that the players forget to ask how.
NPC dialog (`docs/concepts/npc-dialog/`) is the first part of this idea to be
built.

## Story sets

| File                          | Theme                                                                       |
| ----------------------------- | --------------------------------------------------------------------------- |
| STORIES.at-the-table.md       | what the players experience when the AI has a part in the game              |
| STORIES.the-gm.md             | how the GM stays in charge: watching, steering, taking over                 |
| STORIES.campaign-memory.md    | what the AI knows about the campaign, and how that knowledge grows          |
| STORIES.encounters.md         | combat and monsters                                                         |
| STORIES.what-the-ai-may-do.md | the AI's own seat at the table, and the limits on it, across all the others |
| STORIES.cut-scenes.md         | play stops, the NPCs play out a moment across the scene, and play resumes   |

## Notes

**Settled by the owner, 2026-11-29:**

- How far toward the GM's chair the AI goes depends on the table. The AI
  can act in any of those roles: sometimes there is no human GM, sometimes
  there is, and sometimes there is too little context for the AI to run
  much, and it still helps as a kind of super-automation. Its capabilities
  are an ever-expanding set, each enabled or disabled for a game -- one by
  one, or by picking a major mode for the AI: full GM, assistant GM, or
  GM's familiar.
- The first thing wanted is a proof of concept that the AI can run a
  cut-scene in Foundry. Free movement until a trigger -- the GM, someone
  asking the right thing, or someone moving to the right place. Then play
  freezes, the Actors play out an exchange and move across the Scene, and
  play resumes, with the players all wanting to do their thing with the AI
  GM.
- This concept gathers the earlier attempts at the idea (AI-GM, Hivemind,
  roll20-dm) and the Tomb to Inferno campaign material. Their concepts and
  content are the bones; their designs, architectures and code are not
  inputs. This repository is the source from here on.
- The `foundryvtt-mcp` server (Lauri Gates, MIT) may be learned from and
  used, provided its licence terms are kept.

**Settled earlier in this repository's sessions:**

- Every rule and decision lives in the local MCP server. The VTT module only
  translates.
- A GM web console beside the VTT is the GM's surface, and it does not
  depend on any one VTT or game system.
- Chinese-origin models may voice NPCs but never write code.

**Still open:**

- Which capabilities each major mode turns on, and what a capability is
  for a GM switching it on or off.
- Whether the AI may rule on a roll, given that checks are decided by the
  game system's rules.
- Whether the GM sees an AI action before it happens, given that the GM is
  off the per-line path for NPC lines (owner, 2026-11-27).
- Whether the players are told an AI is playing a part.
- How what the AI says or invents at the table flows back into campaign
  memory, and who promotes it to canon.
- Whether the AI's seat is its own user in the VTT, as the NPC dialog
  concept settled, or rides on the GM's.
- More than one table, or a table hosted off the GM's machine.

**Spike, 2026-11-29: can the AI run a cut-scene in Foundry?** Yes, on the
v13 rig in The Crooked Antler, with gemma4:e4b voicing the NPCs. One scene
("Sable's bargain") was set off three ways: by a GM command, by a player
asking about "the man in black", and by a player's token walking up to
Sable's table. Each time, play paused for every client, Sable crossed the
room to Wren, the two spoke, Grumm came out from behind the bar to warn
them off, everyone went back to their places, and play resumed. Every line
went to chat and appeared as a speech bubble over its speaker's token. A
scene took 45 to 55 seconds, most of it waiting on the model.

What the spike also found, for the design:

- Foundry 13 silently refused some animated token moves, for NPCs and
  players alike, with no error. The cause was not found. An instant move
  always worked, so the spike fell back to one.
- The campaign world's Monk's TokenBar movement setting ("combat turn")
  stops players moving outside combat, so free movement depends on a table
  setting that is not ours.
- Pausing stops a player dragging a token, but not a token update the
  player's client makes through the API.
- A small model drops the specifics a beat must carry: the old northern
  coin, the clue, never got said. A beat may need words that are fixed, not
  only a gist.
- Setting a scene off by keywords is crude. "Asking the right thing" wants
  a judgement of what was asked, not a word match.
- Which scenes have played lives only in memory, so a restart lets a scene
  play again.

The spike's code is on a local branch only, and is not merged.
