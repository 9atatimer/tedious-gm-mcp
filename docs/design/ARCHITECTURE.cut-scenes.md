# Cut-scenes -- architecture

> **Date:** 2026-11-29
> **Authors:** Todd Stumpf, with Claude (AI-assisted)
> **Implements:** [DESIGN.cut-scenes.md](./DESIGN.cut-scenes.md)
> **Extends:** [ARCHITECTURE.npc-dialog.md](./ARCHITECTURE.npc-dialog.md)
> **As-built read:** `docs/arch/` holds no component records yet (2026-11-29); this record reads the code on `main` at aa6ef40, and the spike on the local branch `spike/cut-scene` (b47daa9) as evidence of what Foundry 13 allows

---

## Overview

Cut-scenes run inside the MCP backend, beside the dialog engine, and reuse
its model, its clock, its table gateway, its player characters and its
reply check. A pure domain decides every rule: which trigger fires, which
cut-scene runs next, whether a player's move stays, where a move ends,
and whether an AI line may post. One application runner plays the queue,
one cut-scene at a time. The Foundry module only translates. It pauses the
game, reports token moves, puts tokens where the backend says, and posts
lines with speech bubbles. The cut-scenes themselves are read from a file
on the GM's machine and never written to a world document, because every
world document reaches every player's client (measured; Issue#73).

---

## Component diagram

```
 player browsers                        GM browser (bridged)
 +------------------+  chat, rolls,   +-------------------------------------+
 | Foundry client   |  token moves    | Foundry client + tedious-gm-mcp     |
 | (paused UI       |---------------->|  feed: dialog-line, dialog-roll,    |
 |  during a        |  (Foundry       |        stage-gm-line (new)          |
 |  freeze)         |   server)       |  stage (new): stage-token-moved;    |
 +------------------+<----------------|   queries: freeze, positions, move, |
                      chat, bubbles,  |   place, say, narrate, combat       |
                      token moves     +------------------+------------------+
                                                         | ws :31415 (existing bridge)
                                                         v
   GM's machine                  +-----------------------------------------------+
   +-------------------+  read   | MCP backend (Node)                            |
   | cut-scene file    |-------->|  connector: typed routes, registered GM only  |
   | (CUTSCENE_FILE)   |         |  cutscene/application: CutSceneService        |
   +-------------------+         |  cutscene/domain: frame, triggers, lifecycle, |
                                 |    freeze, staging, stage line, planning      |
                                 |  dialog/*: unchanged engine, plus an ambient  |
                                 |    rule that reads the freeze                 |
                                 |  ports: Stage, CutSceneSource,                |
                                 |    CutSceneStateStore (new); LanguageModel,   |
                                 |    Clock, TableGateway, GameSystem,           |
                                 |    DialogStateStore, ScenePackageSource,      |
                                 |    PlayerCharacters (dialog's)                |
                                 |  dialog/wiring.ts: builds both, routes        |
                                 |    each event to both, drives the tick        |
                                 +----------------------+------------------------+
                                                        | HTTP, OpenAI-compatible
                                                        v
                                             +-----------------------+
                                             | the GM's chosen model |
                                             +-----------------------+
```

---

## Seams

| Axis of change | Seam | Kind | Why it is a seam |
|---|---|---|---|
| How a moment is staged in the VTT: pause, token positions, moves, bubbles, narration (Foundry now) | `Stage` | port | the module is one mechanism; a fake records every act on day one |
| Where the scene package's cut-scenes and places come from (a file on the GM's machine now) | `CutSceneSource` | port | the frame must never travel as a world document; tests load fixtures |
| Where cut-scene state lives during play: status, queue, all-of progress, the freeze | `CutSceneStateStore` | port | in memory now, as dialog state is; tests need a fresh one |
| Which game system names and judges a roll kind | `GameSystem`: `ClassifiedRoll` gains `kind`, its `approach` may be null, and `rollKinds()` is added | port (dialog's) | design: a roll "as the game system judges it"; dnd5e names kinds such as perception that are not dialog approaches |
| Which model voices and plans | `LanguageModel` | port (dialog's) | unchanged |
| GM notices | `TableGateway.notifyGm` | port (dialog's) | unchanged; new notice kinds only |
| Time | `Clock` | port (dialog's) | every bound is time-based |
| Every design-named bound and the GM's presence | `CutSceneParameters` | parameter set | supplied at the composition root |

`Stage` is not folded into `TableGateway`. The gateway posts dialog lines
and notices; the stage owns tokens, the pause and bubbles, and a second VTT
replaces both together but a GM panel replaces only the gateway.

---

## Module map

| Unit | Layer | Runtime |
|---|---|---|
| `cutscene/domain/frame.ts`: cut-scene, beat, line, move, place and trigger values; `parseCutScenes(raw, pkg, rollKinds)`, which refuses a package with every problem named | domain | backend |
| `cutscene/domain/triggers.ts`: which cut-scenes an event sets off: trigger words in a public line, a judged roll, a token ending a move in a place, a timer, all-of progress; nothing in combat | domain | backend |
| `cutscene/domain/lifecycle.ts`: the design's state machine and the queue: set off, end, stop, ceiling; ties by package order | domain | backend |
| `cutscene/domain/freeze.ts`: whether a reported move stays, and where a refused one goes back to | domain | backend |
| `cutscene/domain/staging.ts`: the point a move ends at: inside a place, beside an NPC, beside the setter-off | domain | backend |
| `cutscene/domain/stage-line.ts`: the voicing request, built from the dossier, the gist and the lines already posted in this cut-scene; `checkStageLine`, the reply check against the whole table plus must-say words | domain | backend |
| `cutscene/domain/planning.ts`: the planning request from the premise, the cast's dossiers and the place names; `parsePlannedBeats`, which drops a beat outside the cast or the places and keeps at most the ceiling | domain | backend |
| `dialog/domain/reply-check.ts`: its general rules (empty, script, length, out-of-setting, narrating a player character) exported for `checkStageLine` | domain | backend |
| `cutscene/domain/commands.ts`: parses `!npc cut start <id>`, `!npc cut stop` and `!npc cut list` | domain | backend |
| `dialog/domain/ambient.ts`: `AmbientState` gains `frozen`; no ambient line while it is true | domain | backend |
| `dialog/domain/notices.ts`: the words of the new notices: a refused package, a fallback posted, a GM line skipped, a planned beat dropped, the freeze ceiling | domain | backend |
| `cutscene/application/cut-scene-service.ts`: the use cases below, and the one runner | application | backend |
| `cutscene/ports.ts`: `Stage`, `CutSceneSource`, `CutSceneStateStore` | ports | backend |
| `dialog/ports.ts`: `ClassifiedRoll` gains `kind` and a nullable `approach`; `GameSystem` gains `rollKinds`; `handleCheck` ignores a roll with no approach | ports | backend |
| `cutscene/adapters/foundry-stage.ts`: `Stage` over bridge queries | adapters | backend |
| `cutscene/adapters/file-cut-scenes.ts`: reads `CUTSCENE_FILE`, nothing else | adapters | backend |
| `cutscene/adapters/memory-cut-scene-state.ts` | adapters | backend |
| `dialog/adapters/dnd5e-game-system.ts`: names every dnd5e skill and ability check as a roll kind | adapters | backend |
| `dialog/wiring.ts`: builds the cut-scene service when `CUTSCENE_FILE` is set; routes each line, roll, move and GM line to both engines; drives the tick; offers each GM line to `commands.ts` before dialog's parser; passes `frozen` into `tickAmbient` | composition root | backend |
| `foundry-connector.ts`: the dialog bridge gains an `onConnect` registration | adapters | backend |
| `foundry-module/src/dialog/stage.ts`: the stage queries and the token-move report; resolves the package's scene by name, not the viewed one; flags every message it posts | adapters | GM browser |
| `foundry-module/src/dialog/table.ts`: flags every message it posts, as the stage does | adapters | GM browser |
| `foundry-module/src/dialog/feed.ts`: also forwards a GM's unflagged chat line whose speaker is a voiced NPC, as `stage-gm-line` | adapters | GM browser |
| `foundry-module/src/dialog/compose.ts`: registers the stage queries under the user-query guard and the move hook | composition root | browser |

One composition root per runtime, as before: `backend.ts` with
`dialog/wiring.ts`, and `main.ts` with `compose.ts`. The cut-scene domain
imports dialog's domain (`scene.ts`, `text-match.ts`, `reply-check.ts`,
`knowledge.ts`) and nothing from Foundry, the bridge, `fetch`, `fs` or the
environment.

---

## Use-case surface

Values are the design's nouns: `CutScene`, `Beat`, `Line`, `Move`,
`Place`, `Trigger`, `PlayerLine` and `PlayerCharacter` (dialog's),
`TokenMove`, `SetOff`. A `TokenMove` is what the stage reports: whose
token, an NPC or a player character, where it ended, and whether the GM
moved it. `SetOffs` is the cut-scenes an event set off, in queue order.
`CutSceneDeps` holds the ports and `CutSceneParameters`. GM notices leave
through `TableGateway` and are not return values.

| Design behavior | Use case (signature) | Ports |
|---|---|---|
| A broken cut-scene is refused | `loadCutScenes(deps) -> CutSceneLoad` | CutSceneSource, ScenePackageSource, GameSystem, TableGateway |
| A trigger word sets a cut-scene off | `hearLine(line: PlayerLine, deps) -> SetOffs` | CutSceneStateStore, Stage |
| A line without a trigger word sets nothing off | (same; scenario) | CutSceneStateStore |
| A whisper sets nothing off | (same; scenario: a line with `whisperedTo` set) | CutSceneStateStore |
| No trigger fires in combat | (same; scenario) | Stage |
| An all-of trigger waits | (same; scenario) | CutSceneStateStore |
| A cut-scene plays from its triggers once | (same; scenario) | CutSceneStateStore |
| Simultaneous cut-scenes run in package order | (same; scenario) | CutSceneStateStore |
| A cut-scene set off during another waits | (same; scenario, with `runQueue`) | CutSceneStateStore, Stage |
| A roll sets a cut-scene off | `hearRoll(raw: unknown, deps) -> SetOffs`, through `GameSystem.classify` | GameSystem, CutSceneStateStore, Stage |
| A roll that falls short sets nothing off | (same; scenario) | GameSystem |
| A roll against the wrong NPC sets nothing off | (same; scenario) | GameSystem |
| An unjudged roll sets nothing off | (same; scenario) | GameSystem |
| A place sets a cut-scene off | `hearMove(move: TokenMove, deps) -> MoveOutcome` | CutSceneStateStore, Stage |
| An NPC in a place sets nothing off | (same; scenario) | CutSceneStateStore |
| A token already in a place sets nothing off | (same; scenario: no report, no fire) | CutSceneStateStore |
| An all-of trigger fires on its last condition | (same; scenario) | CutSceneStateStore |
| Play freezes | (same; scenario: the move is reverted) | CutSceneStateStore, Stage |
| A refused move fires no place trigger | (same; scenario) | CutSceneStateStore, Stage |
| The GM moves tokens during a freeze | (same; scenario) | CutSceneStateStore |
| A timer sets a cut-scene off | `tick(deps) -> SetOffs` | Clock, DialogStateStore, CutSceneStateStore, Stage |
| A freeze cannot last forever | (same; scenario) | Clock, CutSceneStateStore, Stage, TableGateway |
| The GM starts any cut-scene | `gmStart(id: CutSceneId, deps) -> SetOffs` | CutSceneStateStore |
| Starting a running cut-scene does nothing | (same; scenario) | CutSceneStateStore |
| The GM stops a cut-scene | `gmStop(deps) -> void` | CutSceneStateStore, Stage |
| Stopping drops the waiting cut-scenes | (same; scenario) | CutSceneStateStore |
| Stopping lifts the freeze | (same; scenario) | Stage |
| A GM line waits for the GM | `hearGmLine(npc: NpcKey, text: string, deps) -> boolean` | CutSceneStateStore, Stage |
| Play resumes | `runQueue(deps) -> readonly PlayOutcome[]` | Stage, CutSceneStateStore |
| A beat moves its NPC | (same; scenario) | Stage |
| A move to the setter-off | (same; scenario) | Stage |
| A move that cannot be made is skipped | (same; scenario) | Stage |
| A line follows its move | (same; scenario) | Stage, Clock |
| A fixed line posts as written | (same; scenario) | Stage |
| A line without a token gets no bubble | (same; scenario) | Stage |
| A gist is voiced | (same; scenario) | LanguageModel, Stage |
| A line missing a must-say word is replaced | (same; scenario) | LanguageModel, Stage, TableGateway |
| A line failing the reply check is replaced | (same; scenario) | LanguageModel, Stage, TableGateway |
| An AI failure falls back | (same; scenario) | LanguageModel, Clock, Stage, TableGateway |
| A late AI line is discarded | (same; scenario) | LanguageModel, Clock, Stage |
| A guarded fact unlocked by one player stays off the stage | (same; scenario) | DialogStateStore, PlayerCharacters, Stage |
| A secret never reaches the stage | (same; scenario) | Stage |
| The AI is never given a player's line | (same; scenario: the model request holds only posted cut-scene lines) | LanguageModel |
| With no GM, a GM line is skipped | (same; scenario) | Clock, TableGateway |
| A taken-back NPC's gist waits for the GM | (same; scenario) | DialogStateStore |
| A silenced NPC moves but says nothing | (same; scenario) | DialogStateStore, Stage |
| A premise is planned | (same; scenario) | LanguageModel |
| Prepared beats come first | (same; scenario) | LanguageModel, Stage |
| A planned beat outside the cast is dropped | (same; scenario) | LanguageModel, TableGateway |
| Slow planning plays the prepared beats | (same; scenario) | LanguageModel, Clock |
| A cut-scene plays without a GM | (same; scenario, with `tick` and `CutSceneParameters.gmAtTable` false) | Clock, Stage |
| Players are not sent the frame | (same; scenario: a recording `Stage` and `TableGateway` carry no unposted frame text), and the `CutSceneSource` adapter reads only its file | Stage, TableGateway, CutSceneSource |
| Rolls continue during a cut-scene | `handleCheck` (dialog's, unchanged; scenario: freeze on) | GameSystem, DialogStateStore |
| NPCs still answer during a cut-scene | `handlePlayerLine` (dialog's, unchanged; scenario: freeze on) | LanguageModel, TableGateway |
| No ambient line during a cut-scene | `tickAmbient` (dialog's; scenario: `frozen` true) | TableGateway |

`runQueue` is the one runner. The wiring calls it after any use case that
returns a set-off, without awaiting it, and logs what it throws, so
`handlePlayerLine` and `handleCheck` never wait on a cut-scene. Whether it
is draining is held by the cut-scene service instance, not the store; a
second call returns at once. It turns the freeze on before the first beat
and plays the running cut-scene and then each waiting one. When none
waits, it turns the freeze off, then clears its draining mark and checks
the queue again in one synchronous step, so a set-off that arrived during
the freeze-off is played, not stranded.

`tick` and `hearMove` ask `Stage.inCombat` before any trigger fires, as
`hearLine` and `hearRoll` do. Dialog never imports the cut-scene code: the
wiring hands `tickAmbient` a `frozen` value read from the cut-scene
service.

---

## Mechanism

### Where the frame lives

| Responsibility | Component | Seams crossed |
|---|---|---|
| Read the scene package's cut-scenes and places from `CUTSCENE_FILE` on the GM's machine; the rest of the package still comes from `ScenePackageSource` | `file-cut-scenes.ts` | CutSceneSource |
| Refuse a cut-scene naming an NPC outside the scene package, a place the scene package does not define, or a roll kind the game system does not name; tell the GM every problem | `frame.ts`, `loadCutScenes` | ScenePackageSource, GameSystem, TableGateway |
| Never write the frame to a world document, a chat flag or a setting; prepared words cross the bridge only as the text of a line being posted | `cut-scene-service.ts`, `foundry-stage.ts` | Stage |

Places stay part of the scene package, as the design defines them; only
their store differs. The package's other parts stay in the journal until
Issue#73 moves them.

The spike's tavern file, `campaigns/tavern-demo/cut-scenes.json` in the
GM's campaign tree, is the shape the six worked examples extend.

### Hearing the table

| Responsibility | Component | Seams crossed |
|---|---|---|
| Send each `dialog-line` to `handlePlayerLine` and to `hearLine`; neither consumes it | `wiring.ts` | -- |
| Send each `dialog-roll` to `handleCheck` and to `hearRoll` | `wiring.ts` | -- |
| A line reaches the backend only with no whisper recipients (the feed drops whispers today); a line with `whisperedTo` set fires nothing | `feed.ts`, `triggers.ts` | -- |
| Name a roll's kind, character and target from the raw card; judge it against a difficulty | `GameSystem.classify`, `GameSystem.judge` | GameSystem |
| Report a token move on the package's scene: whose token, NPC or player character, its centre in map coordinates, whether a GM user made it (Foundry's `updateToken` user id, which Foundry's server sets), and whether the stage made it (a marker in the update's options) | `stage.ts`, as `stage-token-moved` | -- |
| Report a GM's chat line whose speaker is a voiced NPC, as `stage-gm-line`; it is still posted. The feed checks this before it drops GM-authored lines, and skips any message the stage or the table posted, which carry the module's posted flag | `feed.ts` | -- |
| Ask whether combat runs on the package's scene before any trigger fires | `Stage.inCombat` | Stage |
| Hear the bridge connect | `onConnect` on the dialog bridge | -- |

### Running one at a time

`lifecycle.ts` holds the design's transition table as one pure function
from (state, event) to state. The queue is the waiting cut-scenes in
set-off order, with package order breaking ties among those one event set
off. `CutSceneStateStore` holds each cut-scene's status, the queue, all-of
progress, the setter-off of each running or waiting cut-scene, the freeze
snapshot, when the freeze went on, when the scene started running, and a
stop generation. A beat begun under an older stop generation does nothing,
so a stop ends the running cut-scene at its next step.

`tick` records when the scene started running the first time it sees
`DialogState.running` true, and clears the start time and all-of progress
when it sees it false. Timers and all-of progress count from that time, to
within the tick interval.

### Freeze

| Responsibility | Component | Seams crossed |
|---|---|---|
| Pause the game for every client, and mark the freeze in a module world setting that holds no frame text | `Stage.freeze(true)` | Stage |
| Record every player character token's position when the freeze goes on | `Stage.positions()` into the snapshot | Stage, CutSceneStateStore |
| A reported move of a player character's token, not by a GM, during the freeze: put it back at its snapshot position and fire nothing | `freeze.ts`, `hearMove`, `Stage.place` | Stage |
| A move the stage made, a move or a put-back, is never a trigger and never changes the snapshot | `freeze.ts`, `triggers.ts` | -- |
| A GM's move during the freeze stays and updates the snapshot, so a later put-back returns the token to where the GM left it | `freeze.ts` | CutSceneStateStore |
| A GM's move of a player character's token fires a place trigger as any move does; the design does not limit place triggers by who moved the token. An NPC's move fires none | `triggers.ts` | -- |
| Unpause and clear the mark | `Stage.freeze(false)` | Stage |
| At bridge connect, a set mark with no cut-scene running or waiting is a freeze that outlived a backend; lift it. A reconnect during a cut-scene leaves the freeze on | `wiring.ts`, `Stage.freeze(false)` | Stage, CutSceneStateStore |
| The freeze ceiling: `tick` stops the running cut-scene and drops every waiting one, and tells the GM | `tick`, `lifecycle.ts` | Clock, TableGateway |

Pausing alone is not the freeze. Measured on the spike: a pause blocks
moves through Foundry's interface, but a player's `TokenDocument#update`
still moves the token. The put-back is what makes G2 hold by any path. A
put-back is an instant move, so it is not subject to Issue#68. While the
bridge is down nothing puts a move back, and only the pause holds; the
freeze ceiling still lifts the freeze when the bridge returns.

### Staging a beat

| Responsibility | Component | Seams crossed |
|---|---|---|
| Narrate: post the words as the scene, with no NPC speaker | `Stage.narrate` | Stage |
| Resolve a move's end point: a place's centre, one square from another NPC's token on the mover's side, or one square from the setter-off's token | `staging.ts` from `Stage.positions()` | Stage |
| Move the NPC's token there, animated, and resolve when it has arrived; a move refused by Foundry is retried as an instant move (Issue#68); a token missing from the scene is reported, and the beat goes on | `Stage.moveTo`, `stage.ts` | Stage |
| Post a line as the NPC, with a speech bubble when the NPC has a token on the scene | `Stage.say` | Stage |
| Wait the line display time after each line | `runQueue` | Clock |

### AI words

| Responsibility | Component | Seams crossed |
|---|---|---|
| Voice a gist: the NPC's dossier, the gist and the lines posted so far in this cut-scene; never a fact, never a player line | `stage-line.ts` | -- |
| Ask the model, raced against the response time | `runQueue` | LanguageModel, Clock |
| Check the line: the general reply-check rules; no telltale of a secret fact; no telltale of a guarded fact that any player character in the scene has not unlocked; each must-say word present as a whole word or phrase | `checkStageLine`, a pure function of the package, the unlocks, the characters' names and the line | -- |
| On a refused, empty, failed or late line, post the fallback words and tell the GM; discard a line that arrives later | `runQueue` | Stage, TableGateway |
| A silenced NPC's line is not posted; a taken-back NPC's gist becomes a GM line | `runQueue` | DialogStateStore |
| Plan: ask for beats as JSON from the premise, the cast's dossiers and the place names, raced against the planning time; drop a beat outside the cast or the places and keep at most the ceiling; each planned narration and line is AI words and passes `checkStageLine`, and a refused one is dropped with a GM notice | `planning.ts`, `runQueue` | LanguageModel, Clock, TableGateway |

The reply check's own rules move into an exported function, and dialog's
`checkReply` calls it unchanged. `runQueue` reads the unlocks from
`DialogStateStore` and the audience from `PlayerCharacters.all()`, and
passes both in as values. A guarded fact is tellable on the stage only
when every one of them has unlocked it: the intersection, over the
audience, of the guarded facts unlocked for each.

### The GM

| Responsibility | Component | Seams crossed |
|---|---|---|
| `!npc cut start <id>`, `!npc cut stop`, `!npc cut list`, from chat or the console | `cutscene/domain/commands.ts`, `wiring.ts` | -- |
| A GM line beat waits for a `stage-gm-line` as its NPC, up to the GM wait; the GM's line is already in chat and is not posted again. `runQueue` races a promise the service holds for that NPC against `Clock.after(gmWait)`, and `hearGmLine` resolves it | `hearGmLine`, `runQueue` | Clock |
| With `gmAtTable` false, the scene starts running when the cut-scenes load, and every GM line is skipped after the GM wait | `wiring.ts`, `runQueue` | DialogStateStore |

The GM's presence is declared, not detected: the bridge itself runs in a
GM's browser, so a connected GM user says nothing about a human at the
table.

---

## Parameters placed

| Design-named bound | Carried by | Supplied at |
|---|---|---|
| Line display time | `CutSceneParameters.lineDisplayTime` | composition root, from env |
| Timer delay | each timer trigger, in the cut-scene file | the cut-scene file |
| Planning time | `CutSceneParameters.planningTimeCeiling` | composition root, from env |
| Planned beats | `CutSceneParameters.plannedBeatsCeiling` | composition root, from env |
| GM wait | `CutSceneParameters.gmWait` | composition root, from env |
| Freeze ceiling | `CutSceneParameters.freezeCeiling`; `loadCutScenes` tells the GM when it is below the longest cut-scene's worst case | composition root, from env |
| Response time | `DialogParameters.responseTimeCeiling` (dialog's) | composition root, from env |

Architecture's own: `CutSceneParameters.tickInterval`, how often `tick`
runs, and `CutSceneParameters.gmAtTable`. Both are supplied from env at the
composition root.

---

## Operability

| Question | Answer |
|---|---|
| Release class | R2: new bridge messages, new query names, new env config, a new world setting; no new component, store or dependency |
| Stages and platforms | the local v13 rig only; Forge waits for a module release |
| Rollout | off unless `CUTSCENE_FILE` is set and dialog is enabled |
| Rollback | unset `CUTSCENE_FILE`; `!npc cut stop` lifts a freeze at once; the module tolerates a backend without cut-scenes |
| Data that cannot be rolled back | posted chat lines and moved tokens (the GM can delete or move them) |
| Data warehouse | nothing is ledgered; cut-scene state lives in backend memory and ends with the backend |

| Failure | Seen as | Debugged by |
|---|---|---|
| A cut-scene never fires | nothing happens when the word is said | the backend log; is it armed (`!npc cut list`); is combat running; was the line whispered |
| Players cannot move after a cut-scene | the game stays paused | `!npc cut stop`; the freeze mark at bridge connect; `freezeCeiling` |
| The bridge drops during a cut-scene | players' API moves stay; the game stays paused | the backend log; the freeze ceiling lifts the freeze once the bridge is back |
| Players cannot move at all, outside cut-scenes | a "Movement is set to combat turn" notification | Monk's TokenBar `monks-tokenbar.movement` in `mainland` (`AGENT.md`); not this feature |
| An NPC jumps instead of walking | the token appears at its end point | Issue#68; the stage's instant-move fallback |
| Every gist posts its fallback | GM notices name the rule each line broke | the must-say words, the package's telltales, `responseTimeCeiling`, the model |
| A place trigger never fires | a character stands in the place | the place's area in the file, in map coordinates; the move was by a GM, or during a freeze |

---

## Radar proposals

| Dependency or platform feature | Ring proposed | Tier needed, checked against | Why |
|---|---|---|---|
| Foundry `Game#togglePause`, `TokenDocument#update`, chat bubbles | Adopt (core API; the v13 floor is already required) | none; core Foundry, local rig | the stage's mechanisms, proven on the spike |

No new package dependency.

---

## Key Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Where cut-scenes run | inside the MCP backend, beside the dialog engine, reusing its ports | one place holds every rule (ARCHITECTURE.npc-dialog.md, Where every decision lives) |
| Where the frame is stored | a file on the GM's machine, read by the backend | every world document reaches every player's client (Issue#73); G9 |
| How the freeze holds by any path | pause the game, and put back any player's move during the freeze | a pause does not stop a move made through Foundry's API (spike) |
| How a trigger and dialog share an event | each line and roll goes to both engines; neither consumes it | the design: a trigger firing has no effect on play of its own |
| Who decides where a move ends | the backend's domain, from positions the stage reports | "beside" is a rule; the module only translates |
| How an animated move that Foundry refuses is handled | the stage retries it as an instant move | Issue#68; the beat must go on |
| How the GM speaks a GM line | in chat, as the NPC, which the feed reports | the GM's ordinary way of speaking as an NPC |
| How the GM's presence is known | declared by `CutSceneParameters.gmAtTable` | the bridge is itself a GM client |
| How a stage line is checked | dialog's reply-check rules, with the whole table as the audience, plus must-say words | one checker; the design's whole-table rule |

---

## Open Questions

- **Q1** Does a put-back reach every client before a player's next move
  lands? The first live run of "Play freezes" shows it.
- **Q2** When Issue#68 is fixed, the instant-move fallback should go, since
  the design says every player sees the NPC travel.
- **Q3** The design's Q1 to Q3 stay open; nothing here settles them.

---

## Rejections

- **Pausing as the whole freeze** -- the spike moved a player's token through the API under a pause.
- **Refusing a player's move before it happens** -- `preUpdateToken` runs only on the client that makes the move, which may be a player's.
- **Cut-scenes in the scene package's journal flag** -- the journal reaches every player's client (Issue#73).
- **A trigger consuming the line or roll that fired it** -- the spike did this; the design says firing has no effect on play.
- **The module resolving "beside" and place points** -- a rule in the module, against the owner's ruling that the backend holds every decision.
- **Detecting the GM from connected users** -- the bridge's own browser is a GM user.
- **A second runner per cut-scene** -- the design runs one at a time; a single runner makes that structural.
- **Folding `Stage` into `TableGateway`** -- a GM panel would replace the gateway and not the stage.
- **A plain state value instead of `CutSceneStateStore`** -- the design names keeping which cut-scenes played across a restart as future work, which is a second store.
- **A separate `rollOf` on `GameSystem`** -- `classify` already reads the character and target; it gains the kind.

---

## Related Documents

- [DESIGN.cut-scenes.md](./DESIGN.cut-scenes.md) -- the design this implements
- [ARCHITECTURE.npc-dialog.md](./ARCHITECTURE.npc-dialog.md) -- the engine this extends and the ports it reuses
- `docs/concepts/ai-gm/CONCEPT.md` -- the spike's findings, in Notes
- `docs/arch/` -- no as-built for the backend or module yet
- Issue#68 -- silently refused animated moves
- Issue#69 -- the tracking issue
- Issue#73 -- the scene package reaches every player's client
