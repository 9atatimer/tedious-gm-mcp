# Cut-scenes

> **Date:** 2026-11-29 **Authors:** Todd Stumpf, with Claude (AI-assisted)

## Overview

Players move and talk freely in a scene until something sets a cut-scene
off. Then player movement freezes, NPCs cross the scene and play out a
short, directed moment, and play resumes. The AI, a human GM, or both
together can write and run a cut-scene. A human GM can always take the
controls.

## Problem and approach

**The problem.** A GM who wants a dramatic moment in a virtual tabletop has
to drag each token by hand and type each line. Meanwhile the players
wander off. With no human GM at the table, nobody stages the moment at all.
NPC dialog answers players one line at a time. It cannot stage a moment
between NPCs, and nothing decides when such a moment should happen.

**The approach.**

- A cut-scene is prepared with the scene: its premise, its cast, its
  triggers and its beats.
- A beat narrates, moves one NPC, gives that NPC a line, or does several of
  these in that order.
- A line is prepared words, a gist the AI voices, or a line the GM speaks
  by hand.
- The AI can plan the beats a cut-scene's author left out, from its
  premise.
- A trigger sets a cut-scene off: a trigger word in a player's line, a
  roll that succeeds, a player character reaching a place, time passing,
  or several of these together. The GM can start any cut-scene at any time.
- While a cut-scene runs, no player character moves. Dice rolls and lines
  to NPCs still go through.
- Prepared words are the author's choice to reveal. Every word the AI
  writes passes a reply check against the whole table before it posts.

**Tradeoffs.**

| Given up | Why it is worth it |
|---|---|
| Players cannot move during a cut-scene | the moment plays out as staged, for everyone at once |
| A cut-scene must be prepared before play | the AI improvises inside a frame, not from nothing |
| One cut-scene runs at a time | the table watches one moment at a time |
| An asked trigger fires on trigger words only | it can be tested, and a player cannot argue a model into firing it |
| An AI line that drops a must-say word is replaced | the clue a beat exists to deliver is never lost |
| A cut-scene plays from its triggers once | a moment does not repeat because a player repeats themselves |

## Goals

- **G1** A cut-scene plays its beats in order, and every player sees the
  same moment.
- **G2** While a cut-scene runs, no player character's token ends up moved
  by a player, by any path. Only the GM can move tokens then. Dice rolls
  and lines to NPCs are still accepted.
- **G3** Any one of a cut-scene's triggers sets it off. A trigger is a
  trigger word, a roll, a place, a timer, or all of several of these.
- **G4** A human GM can start any cut-scene, stop the running one, speak
  any GM line, and move any token, at any time.
- **G5** A cut-scene can be prepared in full, as a premise only for the AI
  to plan, or as both. Planned beats play the same way as prepared ones.
- **G6** With no human GM at the table, every cut-scene still plays to its
  end.
- **G7** No word the AI writes in a cut-scene states a secret fact, or a
  guarded fact that some player character in the scene has not unlocked.
- **G8** Every line appears in chat under its speaker's name. A line of an
  NPC with a token also shows as a speech bubble over that token.
- **G9** No player is sent a cut-scene's triggers, trigger words, premise,
  gists, must-say words or fallback words before they are posted.

## Non-Goals

- **Keeping which cut-scenes have played across a restart.** This is a
  one-shot proof of concept. It defers the cost of a GM re-arming a scene
  by hand after a restart.
- **The AI judging whether a line asks about a topic.** An asked trigger
  fires on trigger words only. It defers the cost of players who ask the
  right thing in other words.
- **Camera, lights, sound and music.** It defers the cost of a moment that
  only moves tokens and posts lines.
- **Combat.** A cut-scene never starts, joins or changes combat, and no
  trigger fires during combat. It defers moments staged in a fight.
- **More than one scene.** It defers moments that move NPCs between
  scenes.
- **The AI choosing on its own to stage a moment.** It defers a full-GM
  mode that stages moments no trigger set off.
- **Switching cut-scenes on or off by the AI's major mode.** It defers the
  major modes of the AI GM concept to their own design.

## Design

### Cut-scenes and beats

A cut-scene belongs to one scene package. It has a premise, a cast of
voiced NPCs from that package, one or more triggers, and beats. A beat
does up to three things, in this order: narrates, moves one cast NPC, and
gives that NPC a line. Beats play one at a time. A move finishes before its
beat's line posts. Each line stays readable before the next beat begins.

A scene package whose cut-scene names an NPC outside the package or a
place the scene does not define is refused when it loads, as NPC dialog
refuses a broken package.

### The GM assistant holds every cut-scene

Cut-scenes, their triggers and places are parts of the scene package, and
the GM assistant holds them, as it holds the rest of the package. The
package names places, NPCs and player characters, never anything of a
VTT. Nothing of a cut-scene -- no trigger, no beat, no place, no mark of
which cut-scenes played or of a freeze -- is written into the VTT. The VTT
shows what the GM assistant stages and reports what happens at the table.

### Prepared words and AI words

Prepared words are written into the cut-scene before play: narration,
fixed lines, gists, must-say words, fallback words and the premise. They
are the author's choice to reveal, whoever the author was, as ambient lines
are in NPC dialog. They post as written.

AI words are written by the AI during play: a voiced gist and every part
of a planned beat. Every AI word passes the reply check before it posts.
In a cut-scene the reply check answers to the whole table: it refuses a
telltale of any secret fact, and of any guarded fact that some player
character in the scene has not unlocked. A refused or missing AI line is
replaced by the beat's fallback words, and the GM is told.

The AI is given the NPC's dossier, the gist or premise, and the lines
already posted in this cut-scene. It is never given a fact, and never a
player's line.

### Lines

| Kind | Words | When the words cannot be had |
|---|---|---|
| Fixed | prepared, posted as written | never happens |
| Gist | the AI's, voicing the gist in the NPC's voice | the fallback words post |
| GM | the GM's, spoken as the NPC by hand | after the GM wait the line is skipped |

A gist may name must-say words. An AI line that does not contain each
must-say word, as a whole word or phrase in any case, is replaced. An AI
line arriving after the response time, or after the cut-scene stopped, is
discarded. A GM line spoken after the GM wait is not part of the
cut-scene.

A silenced NPC's lines are not posted; its moves still play. A taken-back
NPC's gist lines become GM lines; its fixed lines still post.

### Moves

A move takes its NPC to a place, to beside another NPC, or to beside the
player character who set the cut-scene off. Every player sees the NPC
travel there. A move that cannot be made leaves the NPC where it is, and
the beat goes on. A cut-scene stopped mid-move leaves the NPC wherever it
is.

### Places

A place is a named area where the scene plays, defined in the scene package
by name. Moves and place triggers name places, never positions on the map.
The GM assistant knows where each place lies on the map the table plays
on; the scene package does not.

### Triggers

| Trigger | Fires when |
|---|---|
| Trigger word | a player's public line contains one of the trigger's words or phrases, as a whole word or phrase in any case |
| Roll | a player character's roll of a named kind meets a named difficulty, as the game system judges it; it may also name the NPC the roll must be against |
| Place | a player character's token ends a move inside a named place |
| Timer | a set time has passed since the scene started running |
| All of | each condition it lists has happened since the scene started running, in any order, by any player character |

A line whispered to someone, or seen only by the GM, is not public. A
roll the game system cannot judge fires nothing. A token already inside a
place when the scene starts running fires nothing until it moves. The
timer counts all time since the scene started running, paused or not.
While combat runs, no trigger fires.

A trigger firing has no effect on play of its own. The roll is still judged
as NPC dialog judges it, and the line still reaches NPC dialog.

### Running one at a time

A cut-scene runs from when it is set off until its last beat has played or
the GM stops it. Planning is part of running. One cut-scene runs at a
time. A cut-scene set off while another runs waits. Waiting cut-scenes run
in the order they were set off. Two set off by the same event run in the
order the scene package lists them.

A cut-scene plays from its triggers at most once. The GM can start a
cut-scene that has already played. Starting one that is running or waiting
does nothing.

### Freeze

The freeze is on while a cut-scene runs or waits. While it is on:

- A player's move of their character's token does not stay: the token ends
  where it was, and the move fires no place trigger.
- The GM can move any token.
- Dice rolls are judged as usual.
- Lines to NPCs, in the cast or not, are answered as usual.
- No ambient line posts.

The freeze has a ceiling. A freeze that reaches it stops the running
cut-scene and drops every waiting one. No freeze holds after a restart.

### Planning by the AI

The AI plans a cut-scene's missing beats when it is set off, every time it
is set off. The prepared beats play first, in their order and with their
words. The planned beats follow. A planned beat that names an NPC outside
the cast, or a place the scene does not define, is dropped. Planning that
does not finish within the planning time plays the prepared beats only.

### The GM

The GM can start any cut-scene, stop the running one, speak any GM line,
and move any token. Stopping ends the running cut-scene at once: no
further beat plays, tokens stay where they are, and every waiting
cut-scene is dropped. The freeze then lifts. Nothing in a cut-scene needs
the GM. With no GM at the table, GM lines are skipped after the GM wait,
and the scene starts running when it loads.

### Worked example: the Crooked Antler

The tavern scene package carries one cut-scene per trigger kind, so every
path can be exercised in one session.

| Cut-scene | Trigger | Prepared by | What plays |
|---|---|---|---|
| Sable's bargain | trigger words: the man in black, Sable | the GM, in full | Sable crosses to Wren and asks after "the thing"; Wren hushes him; Grumm comes out to warn them off; Sable pays in old northern coin (must-say: northern coin) and goes back to his corner |
| Grumm's warning | roll: insight against Grumm, moderate | the GM, with a GM line | Grumm comes out from the bar to the character who rolled; a GM at the table speaks his warning, and with none it is skipped |
| The kitchen door | place: the kitchen door | the GM, in full | Old Hesk bars the way and grumbles about the mud someone tracked in from the marsh (must-say: marsh mud) |
| The Stone, aloud | all of: trigger words "Antler Stone", and a player character at the pilgrims' table | the GM and the AI | the GM wrote Brother Aldous lamenting the theft; the AI plans the rest from the premise "Wren goes very still" |
| Tobin's tray | timer: a few minutes in | the GM, in full | Tobin drops a tray of tankards; Mira scolds him; Grumm sighs; nothing in it is a clue |
| The wolves | GM start only | the AI, from a premise | a long howl from the north road; the patrons fall quiet; Old Ebbert mutters about the barrow |

## Behaviors

| Behavior | Given / When / Then |
|---|---|
| A trigger word sets a cut-scene off | Given an armed cut-scene with a trigger word, When a player's public line contains that word, Then the cut-scene runs |
| A line without a trigger word sets nothing off | Given an armed cut-scene with trigger words, When a player's public line contains none of them, Then no cut-scene runs |
| A whisper sets nothing off | Given an armed cut-scene with a trigger word, When a player whispers a line containing it, Then no cut-scene runs |
| A roll sets a cut-scene off | Given a roll trigger for insight against Grumm at moderate, When a player character's insight roll against Grumm meets moderate, Then the cut-scene runs |
| A roll that falls short sets nothing off | Given a roll trigger at moderate, When the roll meets easy but not moderate, Then no cut-scene runs |
| A roll against the wrong NPC sets nothing off | Given a roll trigger against Grumm, When the roll is against Mira, Then no cut-scene runs |
| An unjudged roll sets nothing off | Given a roll trigger, When the game system cannot judge the roll, Then no cut-scene runs |
| A place sets a cut-scene off | Given a place trigger for the kitchen door, When a player character's token ends a move inside it, Then the cut-scene runs |
| An NPC in a place sets nothing off | Given a place trigger, When an NPC's token ends a move inside the place, Then no cut-scene runs |
| A token already in a place sets nothing off | Given a player character's token inside a place when the scene starts running, When the scene runs and that token does not move, Then the place trigger does not fire |
| An all-of trigger waits | Given an all-of trigger for a trigger word and a place, When only the word has been said, Then no cut-scene runs |
| An all-of trigger fires on its last condition | Given an all-of trigger whose trigger word has been said, When a player character's token ends a move inside its place, Then the cut-scene runs |
| A timer sets a cut-scene off | Given a timer trigger, When its time has passed since the scene started running, Then the cut-scene runs with no player acting |
| No trigger fires in combat | Given combat running, When a cut-scene's trigger word is said, Then no cut-scene runs |
| A cut-scene plays from its triggers once | Given a cut-scene that has played, When any of its triggers fires again, Then it does not run |
| A cut-scene set off during another waits | Given a cut-scene running, When another's trigger fires, Then the second runs after the first ends, and players cannot move in between |
| Simultaneous cut-scenes run in package order | Given two cut-scenes set off by the same player line, When it is posted, Then they run one after the other in the order the scene package lists them |
| The GM starts any cut-scene | Given a cut-scene that has played, When the GM starts it, Then it runs |
| Starting a running cut-scene does nothing | Given a running cut-scene, When the GM starts it, Then it is not run a second time |
| The GM stops a cut-scene | Given a running cut-scene, When the GM stops it, Then no further beat plays |
| Stopping drops the waiting cut-scenes | Given a running cut-scene and a waiting one, When the GM stops the running one, Then the waiting one does not run |
| Stopping lifts the freeze | Given a running cut-scene, When the GM stops it, Then players can move their tokens |
| Play freezes | Given a running cut-scene, When a player moves their character's token by any means, Then the token ends where it was |
| A refused move fires no place trigger | Given a running cut-scene and a place trigger, When a player tries to move a token into the place, Then the place trigger does not fire |
| The GM moves tokens during a freeze | Given a running cut-scene, When the GM moves a token, Then it moves |
| Rolls continue during a cut-scene | Given a running cut-scene, When a player rolls a check against an NPC, Then NPC dialog judges it as usual |
| NPCs still answer during a cut-scene | Given a running cut-scene, When a player addresses a speaking NPC, cast or not, Then it replies as usual |
| No ambient line during a cut-scene | Given a running cut-scene, When the ambient interval passes, Then no ambient line posts |
| Play resumes | Given a running cut-scene and none waiting, When its last beat has played, Then players can move their tokens |
| A freeze cannot last forever | Given a cut-scene that has run for the freeze ceiling, When the ceiling passes, Then the cut-scene stops and players can move |
| A beat moves its NPC | Given a beat moving Sable beside Wren, When it plays, Then every player sees Sable's token travel to beside Wren's |
| A move to the setter-off | Given a beat moving Grumm beside the player character who set the cut-scene off, When it plays, Then Grumm's token ends beside that character's token |
| A move that cannot be made is skipped | Given a beat moving an NPC with no token in the scene, When it plays, Then the NPC stays where it is and the beat's line still posts |
| A line follows its move | Given a beat with a move and a line, When it plays, Then the line posts after the NPC arrives |
| A fixed line posts as written | Given a beat with a fixed line, When it plays, Then exactly those words post under the NPC's name and as a bubble over its token |
| A line without a token gets no bubble | Given a beat for an NPC with no token in the scene, When its line posts, Then it appears in chat with no bubble |
| A gist is voiced | Given a beat with a gist, When it plays, Then an AI line in the NPC's voice posts under the NPC's name and as a bubble over its token |
| A line missing a must-say word is replaced | Given a gist with must-say words, When the AI's line does not contain one, Then the fallback words post instead and the GM is told |
| A line failing the reply check is replaced | Given a gist, When the AI's line fails the reply check, Then the fallback words post instead and the GM is told |
| An AI failure falls back | Given a gist, When the AI errors, answers empty, or does not answer within the response time, Then the fallback words post and the cut-scene goes on |
| A late AI line is discarded | Given a gist whose fallback has posted, When the AI's line arrives, Then it is not posted |
| A guarded fact unlocked by one player stays off the stage | Given a guarded fact unlocked for one player character in the scene but not another, When an AI line in a cut-scene states it, Then the line fails the reply check and the fallback posts |
| A secret never reaches the stage | Given an NPC holding a secret fact, When an AI line in a cut-scene states it, Then the line fails the reply check and the fallback posts |
| The AI is never given a player's line | Given a running cut-scene and a player line posted during it, When the AI voices the next gist, Then the player's line is not in what the AI is given |
| A GM line waits for the GM | Given a beat with a GM line, When the GM speaks a line as that NPC within the GM wait, Then that line posts as the NPC and the cut-scene goes on |
| With no GM, a GM line is skipped | Given a beat with a GM line, When the GM says nothing within the GM wait, Then no line posts for the beat and the cut-scene goes on |
| A taken-back NPC's gist waits for the GM | Given a taken-back NPC in the cast, When its gist beat plays, Then it waits for the GM as a GM line |
| A silenced NPC moves but says nothing | Given a silenced NPC in the cast, When its beat plays, Then its move plays and no line posts |
| A premise is planned | Given a cut-scene with only a premise, When it is set off, Then beats the AI planned, using only the cast and the scene's places, play |
| Prepared beats come first | Given a cut-scene with a premise and two prepared beats, When it is set off, Then the prepared beats play first, unchanged, and the planned beats follow |
| A planned beat outside the cast is dropped | Given a premise-only cut-scene, When the AI plans a beat for an NPC outside the cast, Then that beat does not play |
| Slow planning plays the prepared beats | Given a cut-scene with a premise and prepared beats, When planning does not finish within the planning time, Then only the prepared beats play |
| A broken cut-scene is refused | Given a scene package whose cut-scene names a place the scene does not define, When it loads, Then it is refused with the problem named |
| A cut-scene plays without a GM | Given no human GM at the table, When a cut-scene with fixed, gist and GM lines is set off, Then it plays to its end with every GM line skipped |
| Players are not sent the frame | Given a cut-scene with triggers, a premise and gists, When a player's client receives chat, documents and their flags, Then none of them contains a trigger word, the premise, a gist, must-say words or fallback words not yet posted |
| The VTT holds no cut-scene | Given a loaded scene package with cut-scenes, When a cut-scene has run and any document in the VTT is read, Then it holds no part of a cut-scene and no mark of which played or of a freeze |

## State Machine

A cut-scene, while its scene runs:

```
                 set off, nothing running
   +-------+ ---------------------------------------> +---------+
   | armed |                                          | running |
   +-------+ --+                                      +---------+
               | set off,          the running one      ^   |  |
               | another running   ends                 |   |  | last beat
               v                                        |   |  | played
           +---------+ ---------------------------------+   |  |
           | waiting |                                      |  |
           +---------+ --+                         GM stop  |  |
                         | GM stop of the running one,      v  v
                         | or freeze ceiling            +--------+
                         +----------------------------> | played |
                                                        +--------+
                                                            |
               GM start: to running if nothing runs,        |
               else to waiting                              |
           <------------------------------------------------+
```

"Set off" is a trigger firing or a GM start.

| From | Event | To |
|---|---|---|
| armed | set off, nothing running | running |
| armed | set off, another running | waiting |
| waiting | the running cut-scene ends, and this is the earliest waiting | running |
| waiting | GM stop of the running one, or the freeze ceiling | played |
| waiting | set off again | waiting (nothing happens) |
| running | last beat played | played |
| running | GM stop, or the freeze ceiling | played |
| running | set off again | running (nothing happens) |
| played | a trigger fires | played (nothing happens) |
| played | GM start, nothing running | running |
| played | GM start, another running | waiting |

The freeze is on exactly while some cut-scene is running or waiting.

## Domain Language

- **Cut-scene**: a short, directed moment of a scene, with a premise, a cast, triggers and beats.
- **Author**: whoever prepared a cut-scene, the GM or the AI, before play.
- **Premise**: what a cut-scene is about, in a sentence or two.
- **Cast**: the voiced NPCs a cut-scene may move or voice.
- **Beat**: one step of a cut-scene: narration, a move of one cast NPC, and a line of that NPC, any of them, in that order.
- **Narration**: words posted as the scene, not as an NPC.
- **Move**: a cast NPC travelling to a place, to beside another NPC, or to beside the player character who set the cut-scene off.
- **Place**: a named area where a scene plays, defined by name in its scene package; where it lies on the map is the GM assistant's, not the package's.
- **Token**: the piece that stands for an NPC or a player character on the scene.
- **Speech bubble**: a line shown over the speaker's token for a short time.
- **Line**: what an NPC says in a beat: fixed, gist or GM.
- **Fixed line**: prepared words posted as written.
- **Gist**: what a line must get across, voiced by the AI in the NPC's voice.
- **Must-say words**: words a voiced gist line must contain.
- **Fallback words**: prepared words that post when a gist line cannot be had or is refused.
- **GM line**: a line the GM speaks as the NPC by hand.
- **Prepared words**: everything written into a cut-scene before play.
- **AI words**: everything the AI writes for a cut-scene during play.
- **Trigger**: a condition that sets a cut-scene off: trigger word, roll, place, timer or all of.
- **Trigger word**: a word or phrase that, in a player's public line, fires its trigger.
- **Public line**: a player line every player can read.
- **Roll**: a player character's dice roll of a named kind, such as a skill, that the game system judges against a difficulty.
- **GM start**: the GM setting a cut-scene off by hand.
- **Set off**: a trigger firing or a GM start.
- **Scene running**: from when the GM starts the scene in NPC dialog until the GM stops it; with no GM, from when the scene loads.
- **Armed**: a cut-scene that has not played from its triggers yet.
- **Waiting**: a cut-scene set off while another runs.
- **Running**: a cut-scene being planned or played.
- **Played**: a cut-scene that has run, or was dropped while waiting.
- **Freeze**: the state in which no player character's token moves by a player, on while a cut-scene runs or waits.
- **Planning**: the AI writing a cut-scene's missing beats from its premise.
- **GM wait**: how long a GM line waits for the GM before it is skipped.

Every other noun -- GM, AI, player character, player line, NPC, voiced NPC,
scene package, dossier, fact, secret fact, guarded fact, telltale, unlock,
check, approach, difficulty, game system, outcome tier, reply check,
ambient line, GM notice, speaking, silenced, taken back, GM assistant,
VTT -- is defined in
`DESIGN.npc-dialog.md` and means the same here.

## Parameters

| Bound | Constraint |
|---|---|
| Line display time | has a floor, so every line is readable before the next beat |
| Timer delay | one per timer trigger; greater than zero |
| Planning time | has a ceiling; past it only the prepared beats play |
| Planned beats | have a ceiling per cut-scene |
| GM wait | has a ceiling; past it a GM line is skipped |
| Freeze ceiling | has a ceiling longer than any cut-scene the package holds can need; past it the freeze lifts |
| Response time | NPC dialog's ceiling applies to each gist line |

## Security Considerations

- **Players steering the AI.** A player line may try to make the AI say
  something it should not. Constraint: no player line reaches the AI that
  voices or plans a cut-scene.
- **Secrets and guarded facts.** A cut-scene's lines are read by every
  player. Constraint: the AI is never given a fact, and every AI word
  passes the reply check against every player character in the scene
  before it posts.
- **Spoilers in the frame.** Triggers, trigger words, premises, gists and
  fallback words name what the players have not found yet. Constraint:
  none of them reaches a player before it is posted, by any path, and none
  of them is ever written into the VTT.
- **Breaking the freeze.** A player's client can move a token without the
  game's interface. Constraint: no player's move stays during a freeze,
  by any path.
- **Setting moments off on purpose.** A player who learns a trigger word
  can set its cut-scene off. Constraint: a cut-scene plays from its
  triggers at most once, and reveals only its prepared words and checked
  AI words.

## Ships where

The local v13 rig only, as a proof of concept. Forge waits for a module
release.

## Key Decisions

| Decision | Rationale | Origin |
|---|---|---|
| A cut-scene can be written and run by the AI, by the GM, or by both together | there may or may not be a human GM, and both must be supported, including collaboration | owner, 2026-11-29, in session |
| Triggers are a trigger word, a roll, a place, a timer and all of these together | the owner's list; every kind gets a worked example so every path is exercised | owner, 2026-11-29, in session |
| Player movement freezes during a cut-scene; dice rolls and lines to NPCs go on | the moment stages cleanly without stopping the table | owner, 2026-11-29, in session |
| A human GM can always take the controls | manual control from a human is always allowed | owner, 2026-11-29, in session |
| Which cut-scenes have played is not kept across a restart | lifecycle matters later; this is a one-shot proof of concept | owner, 2026-11-29, in session |
| Prepared words post as written; AI words pass a reply check against the whole table | prepared words are the author's choice to reveal; a cut-scene's lines are read by every player | design draft, 2026-11-29 |
| An asked trigger fires on trigger words only | it can be tested, and players cannot steer a model into firing it | design review, 2026-11-29 |
| A gist can name must-say words | the spike's small model dropped the clue its beat existed to deliver | spike, `docs/concepts/ai-gm/CONCEPT.md` Notes |
| One cut-scene runs at a time, and the freeze holds while any runs or waits | lines of two moments would tangle, and players must not move between them | design review, 2026-11-29 |
| The GM's stop drops every waiting cut-scene | a GM who stops a moment wants the table back, not the next moment | design review, 2026-11-29 |
| Every cut-scene, trigger, place and cut-scene state stays in the GM assistant, which names no VTT; the VTT holds only its own game components (amended) | a scene is a game component; AI GM tooling is not part of the VTT | owner, 2026-11-29, in session |

## Open Questions

- **Q1** Should each condition of an all-of trigger have to be met by the
  same player character? This record lets any player character meet each.
- **Q2** When a human GM is at the table, should a cut-scene the AI plans
  wait for the GM's nod before it plays?
- **Q3** Should players be told that a freeze is a cut-scene, or only see
  the game pause?

## Rejections

| Alternative | Why dismissed |
|---|---|
| The AI judging whether a line asks about a topic | untestable, and a player could steer it; deferred under Non-Goals |
| Freezing chat and dice as well as movement | the owner wants rolls and lines to NPCs to go on |
| Holding a cast NPC's replies until the cut-scene ends | the owner wants lines to NPCs to go on |
| Positions on the map in a cut-scene | a cut-scene names places, so it survives a map being redrawn |
| The AI improvising a cut-scene with no premise | the AI stays inside a frame its author set |
| Running two cut-scenes at once | their lines would tangle and nobody could follow either |
| Checking prepared words with the reply check | a cut-scene is how its author chooses to reveal; a check would refuse the clue the scene exists for |

## Future Considerations

- Keeping which cut-scenes have played across a restart.
- The AI judging whether a line asks about a topic.
- Switching cut-scenes on or off with the AI's major mode.
- The AI choosing to stage a moment no trigger set off.
- Camera pans, lights and sound in a cut-scene.
- A cut-scene that moves NPCs between scenes.
- Cut-scenes during combat.

## Related Documents

- `docs/concepts/ai-gm/` -- the concept; its Notes hold the owner's ruling
  on major modes and the cut-scene spike's finding.
- `docs/design/DESIGN.npc-dialog.md` -- the scene package, dossiers,
  facts, checks, the reply check and ambient lines this record builds on.
