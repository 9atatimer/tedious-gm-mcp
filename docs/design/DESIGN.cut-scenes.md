# Cut-scenes

> **Date:** 2026-11-29 **Authors:** Todd Stumpf, with Claude (AI-assisted)

## Overview

Players move and talk freely in a scene until something sets a cut-scene
off. Then movement freezes, NPCs cross the scene and play out a short,
directed moment in their own voices, and play resumes. Either the AI or a
human GM can write and run a cut-scene, alone or together, and a human can
always take the controls.

## Problem and approach

**The problem.** A GM who wants a dramatic moment in a VTT has to drag each
token by hand, type each line, and stop the players from wandering off
while they do it. With no human GM at the table, nobody does it at all. NPC
dialog answers players one line at a time, but it cannot stage a moment
between NPCs, and nothing in the game decides when such a moment should
happen.

**The approach.**

- A cut-scene is prepared with the scene: who is in it, what sets it off,
  and its beats.
- A beat moves one NPC, gives one NPC a line, or narrates.
- A line is fixed words, a gist the AI voices, or a line the GM speaks by
  hand.
- A cut-scene can be written in full by the GM, given only as a premise for
  the AI to plan, or anything between.
- It is set off by a trigger: a player asking about a topic, a check that
  succeeds, a player character reaching a place, time passing, or several
  of these together. The GM can start any cut-scene at any time.
- While a cut-scene plays, player characters cannot move. Dice rolls and
  lines to NPCs still go through.
- Every line an AI writes passes NPC dialog's reply check before it posts,
  and the AI is never given a secret fact.

**Tradeoffs.**

| Given up | Why it is worth it |
|---|---|
| Players cannot move during a cut-scene | the moment plays out the way it was staged, for everyone at once |
| A cut-scene must be prepared before play | the AI improvises inside a frame the GM or the AI set, not from nothing |
| One cut-scene plays at a time | the table watches one moment, and lines never interleave |
| An AI-written line that drops a must-say word is replaced | a clue the scene exists to deliver is never lost |
| A trigger plays its cut-scene once | a moment does not repeat because a player repeats themselves |

## Goals

- **G1** A cut-scene plays its beats in order: NPCs move across the scene,
  speak and narrate, and every player sees the same moment.
- **G2** While a cut-scene plays, no player character moves, by any path.
  Dice rolls and lines to NPCs are still accepted.
- **G3** A cut-scene can be set off by a player asking about a topic, by a
  check reaching an outcome tier, by a player character reaching a place,
  by time passing, or by several of these together.
- **G4** The GM can start any cut-scene and stop a playing one at any time,
  whether or not its trigger has fired.
- **G5** A cut-scene can be written in full by the GM, planned by the AI
  from a premise, or both; it plays the same way whoever wrote it.
- **G6** A beat's line can be fixed words, a gist the AI voices, or a line
  the GM speaks; the GM and the AI can share one cut-scene.
- **G7** A cut-scene works with no human GM at the table.
- **G8** No line in a cut-scene states a secret fact, or a guarded fact to
  a player who has not unlocked it.
- **G9** Every line appears in chat under its speaker's name and as a
  speech bubble over its speaker's token.

## Non-Goals

- **Keeping which cut-scenes have played across a restart.** This is a
  one-shot proof of concept; after a restart every trigger is armed again.
  It defers the cost of a GM resetting the scene by hand.
- **Camera, lights, sound and music.** A cut-scene moves tokens and posts
  lines only.
- **Combat.** A cut-scene never starts, joins or changes combat.
- **More than one scene.** A cut-scene plays in the scene it was prepared
  for, and its NPCs stay in that scene.
- **The AI deciding on its own to stage a moment.** A cut-scene plays only
  when its trigger fires or the GM starts it.
- **Switching cut-scenes on or off by major mode.** The AI GM concept's
  major modes are a later design; here cut-scenes are on whenever a scene
  that has them runs.

## Design

### Cut-scenes and beats

A cut-scene belongs to one scene package. It has a premise, a cast of NPCs
from that package, triggers, and beats. A beat has one subject NPC from the
cast and does any of three things, in this order: narrates, moves its NPC,
and gives its NPC a line. A cut-scene's beats play one at a time, and each
line stays readable before the next beat begins.

### Lines

A line is one of three kinds:

| Kind | Who supplies the words | When the words cannot be had |
|---|---|---|
| Fixed | the cut-scene's author, word for word | never; fixed words always post |
| Gist | the AI, voicing the gist in the NPC's voice | the gist's fallback words post |
| GM | the GM, speaking as the NPC by hand | after the GM wait the beat is skipped |

A gist may name must-say words. An AI line that omits one, or fails the
reply check, is replaced by the fallback words. The AI is given the NPC's
dossier, the gist, and the lines said so far in this cut-scene. It is never
given a secret fact, or a guarded fact no watching player has unlocked.

A line of a silenced NPC is not posted; its moves still play. Every line of
a taken-back NPC is a GM line.

### Moves

A move takes its NPC to a place, or to stand beside another NPC of the
scene. Every player sees the NPC travel there. A move that cannot be made
leaves the NPC where it is, and the cut-scene goes on.

### Places

A place is a named area of the scene, defined in the scene package. Moves
and place triggers name places, never coordinates.

### Triggers

| Trigger | Fires when |
|---|---|
| Asked | a player line asks about the trigger's topic; a line containing one of its trigger words always counts |
| Check | a player character's check with a named approach, against a named NPC, reaches at least a named outcome tier |
| Place | a player character's token comes to rest inside a named place |
| Timer | a set time has passed since the scene started running |
| All of | every condition it lists has happened since the scene started running, in any order |
| GM start | the GM starts the cut-scene |

A cut-scene may list several triggers; any one of them sets it off. Each
fires its cut-scene once. A trigger that fires while another cut-scene is
playing waits, and its cut-scene plays when the current one ends. The GM
can start a cut-scene that has already played.

A trigger has no effect of its own on play: a check that fires a trigger is
still judged as NPC dialog judges it, and a line that fires one still
reaches NPC dialog.

### Freeze

While a cut-scene plays, no player character's token moves. Dice rolls are
judged as usual. A line to an NPC outside the cast is answered as usual. A
line to an NPC in the cast is answered after the cut-scene ends. The GM can
move anything.

### Planning by the AI

A cut-scene given only a premise, or a premise and some beats, is planned
by the AI when it is set off. The AI may only use NPCs from the cast and
places from the scene package. A planned beat naming anything else is
dropped. The beats the author wrote keep their order and their words. The
AI never plans a beat that states a fact its premise does not name.

### The GM

The GM can start any cut-scene, stop a playing one, and speak any GM line.
Stopping ends the cut-scene at once: no further beat plays, tokens stay
where they are, and the freeze lifts. Nothing a cut-scene does requires the
GM; with no GM present, GM lines are skipped after the GM wait.

### Worked example: the Crooked Antler

The tavern scene package carries one cut-scene per trigger kind, so every
path can be exercised in one session.

| Cut-scene | Trigger | What plays |
|---|---|---|
| Sable's bargain | asked: the man in black | Sable crosses to Wren and asks after "the thing"; Wren hushes him; Grumm warns them off; Sable pays in old northern coin (must-say) and goes back to his corner |
| Grumm's warning | check: read against Grumm, success | Grumm comes out from the bar to the reader and, low, tells them strangers who ask questions should drink and go |
| The kitchen door | place: the kitchen door | Old Hesk bars the way and complains about the mud someone tracked in from the marsh (must-say: marsh mud) |
| The Stone, aloud | all of: asked about the Antler Stone, and a player character at the pilgrims' table | Brother Aldous laments the theft to the room; Wren goes still and studies her cup |
| Tobin's tray | timer, a few minutes in | Tobin drops a tray of tankards; Mira scolds him; Grumm sighs; nothing in it is a clue |
| The wolves | GM start only | a long howl from the north road; the patrons fall quiet; Ebbert mutters about the old barrow |

Sable's bargain is written in full by the GM. The wolves is a premise only,
planned by the AI. Grumm's warning has a GM line for Grumm, so a GM at the
table voices it and, with none, it is skipped.

## Behaviors

| Behavior | Given / When / Then |
|---|---|
| An asked trigger fires | Given an armed cut-scene with an asked trigger, When a player line contains one of its trigger words, Then the cut-scene plays |
| An unrelated line fires nothing | Given an armed cut-scene with an asked trigger, When a player line neither asks about its topic nor contains a trigger word, Then no cut-scene plays |
| A check trigger fires on its tier | Given a check trigger for read against Grumm at success, When a player character's read check against Grumm has outcome tier success, Then the cut-scene plays |
| A weaker check fires nothing | Given a check trigger at success, When the check's outcome tier is partial, Then no cut-scene plays |
| A place trigger fires | Given a place trigger for the kitchen door, When a player character's token comes to rest inside it, Then the cut-scene plays |
| An NPC in a place fires nothing | Given a place trigger, When an NPC's token comes to rest inside the place, Then no cut-scene plays |
| An all-of trigger waits for every condition | Given an all-of trigger for an asked topic and a place, When only the topic has been asked, Then no cut-scene plays; When a player character then reaches the place, Then it plays |
| A timer fires with no one acting | Given a timer trigger, When its time has passed since the scene started running, Then the cut-scene plays without any player action |
| A trigger fires once | Given a cut-scene that has played from its trigger, When the trigger's condition happens again, Then it does not play again |
| A trigger waits for a playing cut-scene | Given a cut-scene playing, When another cut-scene's trigger fires, Then the second plays after the first ends |
| The GM starts any cut-scene | Given any cut-scene, played or not, When the GM starts it, Then it plays |
| The GM stops a cut-scene | Given a playing cut-scene, When the GM stops it, Then no further beat plays, tokens stay where they are, and players can move again |
| Play freezes | Given a playing cut-scene, When a player tries to move their character's token, Then the token does not move |
| Rolls continue during a cut-scene | Given a playing cut-scene, When a player rolls a check against an NPC, Then it is judged as NPC dialog judges it |
| An NPC outside the cast still answers | Given a playing cut-scene, When a player addresses a speaking NPC outside its cast, Then that NPC replies as usual |
| An NPC in the cast answers afterwards | Given a playing cut-scene, When a player addresses an NPC in its cast, Then that NPC replies after the cut-scene ends |
| Play resumes | Given a playing cut-scene, When its last beat has played, Then players can move their tokens again |
| A beat moves its NPC | Given a beat moving Sable beside Wren, When it plays, Then every player sees Sable's token travel to stand beside Wren's |
| A move that cannot be made is skipped | Given a beat moving an NPC whose token is not in the scene, When it plays, Then the cut-scene goes on with the next part of the beat |
| A fixed line posts as written | Given a beat with a fixed line, When it plays, Then exactly those words post in chat under the NPC's name and as a bubble over its token |
| A gist is voiced | Given a beat with a gist, When it plays, Then a line in the NPC's voice that carries the gist posts under the NPC's name and as a bubble over its token |
| A line missing a must-say word is replaced | Given a gist with must-say words, When the AI's line omits one, Then the fallback words post instead |
| A line failing the reply check is replaced | Given a gist, When the AI's line fails the reply check, Then the fallback words post instead |
| No AI, the scene still plays | Given a gist, When the AI does not answer within the response time, Then the fallback words post and the cut-scene goes on |
| A GM line waits for the GM | Given a beat with a GM line, When it plays and the GM speaks a line as that NPC, Then that line posts as the NPC and the cut-scene goes on |
| With no GM, a GM line is skipped | Given a beat with a GM line, When the GM says nothing within the GM wait, Then the beat's line is skipped and the cut-scene goes on |
| A taken-back NPC's lines are the GM's | Given a cut-scene whose cast includes a taken-back NPC, When that NPC's gist beat plays, Then it waits for the GM as a GM line |
| A silenced NPC moves but says nothing | Given a cut-scene whose cast includes a silenced NPC, When its beat plays, Then its move plays and no line posts |
| A premise is planned | Given a cut-scene with only a premise, When it is set off, Then beats using only its cast and the scene's places play |
| A planned beat outside the cast is dropped | Given a premise-only cut-scene, When the AI plans a beat for an NPC outside the cast, Then that beat does not play |
| No secret in a cut-scene line | Given an NPC holding a secret fact, When a gist beat for that NPC plays, Then the AI is not given the fact and no posted line states it |
| Players never see a trigger or a premise | Given a cut-scene with triggers and a premise, When it plays, Then no player is shown its triggers, trigger words or premise |

## State Machine

A cut-scene, while its scene runs:

```
            trigger fires,                trigger fires or GM start,
            another playing               nothing playing
  +-------+ ---------------> +---------+   +-------------------------+
  | armed |                  | waiting |   |                         |
  +-------+                  +---------+   |                         v
      |                          |  the other ends            +---------+
      +--------------------------+---------------------------> | playing |
        trigger fires or GM start,                             +---------+
        nothing playing                                          |     |
                                              last beat played |     | GM stop
                                                                 v     v
                       GM start, nothing playing              +---------+
           playing <----------------------------------------- | played  |
                                                              +---------+
```

| From | Event | To |
|---|---|---|
| armed | its trigger fires or GM start, nothing playing | playing |
| armed | its trigger fires or GM start, another playing | waiting |
| waiting | the playing cut-scene ends | playing (the earliest waiting one) |
| playing | last beat played | played |
| playing | GM stop | played |
| played | its trigger fires again | played (nothing happens) |
| played | GM start, nothing playing | playing |
| played | GM start, another playing | waiting |

The freeze is on exactly while some cut-scene is playing.

## Domain Language

- **Cut-scene**: a short, directed moment of a scene, with a premise, a cast, triggers and beats.
- **Premise**: what a cut-scene is about, in a sentence or two; GM-only.
- **Cast**: the NPCs a cut-scene may move or voice.
- **Beat**: one step of a cut-scene for one NPC of the cast: narration, a move, a line, or several of these, in that order.
- **Narration**: fixed words posted as the scene, not as an NPC.
- **Move**: a beat's NPC travelling to a place, or to beside another NPC.
- **Place**: a named area of a scene, defined in its scene package.
- **Line**: what an NPC says in a beat: fixed, gist or GM.
- **Fixed line**: words the author wrote, posted as written.
- **Gist**: what a line must get across, voiced by the AI in the NPC's voice.
- **Must-say words**: words a voiced gist line has to contain.
- **Fallback words**: the words that post when a gist line cannot be had or is refused.
- **GM line**: a line the GM speaks as the NPC by hand.
- **Trigger**: a condition that sets a cut-scene off: asked, check, place, timer or all of.
- **Topic**: what an asked trigger is about, with its trigger words.
- **Trigger word**: a word or phrase that, in a player line, always fires its asked trigger.
- **Armed**: a cut-scene whose triggers can still fire it.
- **Playing**: a cut-scene whose beats are being played.
- **Waiting**: a cut-scene set off while another was playing; it plays when that one ends.
- **Played**: a cut-scene that has played and whose triggers no longer fire it.
- **Freeze**: the state in which no player character can move, on while a cut-scene plays.
- **Planning**: the AI writing the missing beats of a cut-scene from its premise.
- **GM wait**: how long a GM line waits for the GM before it is skipped.

Every other noun -- GM, AI, player character, player line, NPC, voiced NPC,
scene package, dossier, fact, secret fact, guarded fact, unlock, check,
approach, outcome tier, reply check, speaking, silenced, taken back -- is
defined in `DESIGN.npc-dialog.md` and means the same here.

## Parameters

| Bound | Constraint |
|---|---|
| Line display time | has a floor, so every line is readable before the next beat |
| Timer delay | one per timer trigger; set by the cut-scene's author |
| Planning time | has a ceiling; past it the cut-scene plays only the beats its author wrote |
| GM wait | has a ceiling; past it a GM line is skipped |
| Response time | NPC dialog's ceiling applies to each gist line |
| Planned beats | have a ceiling per cut-scene |
| Waiting cut-scenes | at most one cut-scene plays; the rest wait in the order they fired |

## Security Considerations

- **Players steering the AI.** A player line may try to make a cut-scene's
  AI say something it should not. Constraint: no player line reaches the AI
  that voices or plans a cut-scene; the AI is given the dossier, the gist
  or premise, and the cut-scene's own lines.
- **Secrets.** Constraint: a secret fact never reaches the AI that voices or
  plans a cut-scene, and every AI line passes the reply check before it
  posts.
- **Spoilers in the frame.** Triggers, trigger words and premises name what
  the players have not found yet. Constraint: they never reach a player, by
  any path.
- **Breaking the freeze.** A player's client can try to move a token
  without the game's interface. Constraint: no player character's token
  stays moved during a cut-scene, by any path.
- **Setting scenes off on purpose.** A player who learns a trigger word can
  set its cut-scene off. Constraint: a trigger plays its cut-scene at most
  once, and a cut-scene reveals only what its author or premise put in it.

## Ships where

The local v13 rig only, as a proof of concept. Forge waits for a module
release.

## Key Decisions

| Decision | Rationale | Origin |
|---|---|---|
| A cut-scene can be written and run by the AI, by the GM, or by both together | there may or may not be a human GM, and both must be supported, including collaboration | owner, 2026-11-29, in session |
| Triggers are asked, check, place, timer and all of, and every kind gets a worked example | the proof of concept kicks every tire | owner, 2026-11-29, in session |
| Play freezes during a cut-scene; dice rolls and lines to NPCs go on | the moment stages cleanly without stopping the table | owner, 2026-11-29, in session |
| A human can always take the controls | manual control from a human is always allowed | owner, 2026-11-29, in session |
| Which cut-scenes have played is not kept across a restart | lifecycle matters later; this is a one-shot proof of concept | owner, 2026-11-29, in session |
| An AI line passes the reply check, and the AI never gets a secret fact | the same guarantee NPC dialog gives, for the same reasons | `DESIGN.npc-dialog.md` Key Decisions |
| A gist can name must-say words | the spike's small model dropped the clue its beat existed to deliver | spike, `docs/concepts/ai-gm/CONCEPT.md` Notes |

## Open Questions

- **Q1** Must every condition of an all-of trigger be met by the same
  player character?
- **Q2** When a GM is at the table, should a cut-scene the AI planned wait
  for the GM's nod before it plays?
- **Q3** Does a timer count time while the game is paused by hand?
- **Q4** Should players be told that a freeze is a cut-scene, or only see
  the game pause?

## Rejections

| Alternative | Why dismissed |
|---|---|
| Firing an asked trigger on keywords alone | the spike found a word match too crude for "asking the right thing" |
| Freezing chat and dice as well as movement | the table keeps rolling and talking to NPCs; only movement would spoil the staging |
| Coordinates in a cut-scene | a cut-scene names places, so it survives a map being redrawn |
| The AI improvising a cut-scene from nothing | a cut-scene always has a premise from its author, so the AI stays inside a frame |
| Playing two cut-scenes at once | their lines would interleave and nobody could follow either |

## Future Considerations

- Keeping which cut-scenes have played across a restart.
- Switching cut-scenes on or off with the AI's major mode.
- The AI choosing to stage a moment no trigger set off.
- Camera pans, lights and sound in a cut-scene.
- A cut-scene that moves NPCs between scenes.

## Related Documents

- `docs/concepts/ai-gm/` -- the concept; its Notes hold the owner's ruling
  on major modes and the cut-scene spike's finding.
- `docs/design/DESIGN.npc-dialog.md` -- the scene package, dossiers, facts,
  checks and the reply check this record builds on.
