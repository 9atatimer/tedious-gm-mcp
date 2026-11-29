# Cut-scenes -- architecture

> **Date:** 2026-11-29
> **Authors:** Todd Stumpf, with Claude (AI-assisted)
> **Implements:** [DESIGN.cut-scenes.md](./DESIGN.cut-scenes.md)
> **Extends:** [ARCHITECTURE.npc-dialog.md](./ARCHITECTURE.npc-dialog.md)
> **As-built read:** `docs/arch/` holds no component records yet (2026-11-29); this record reads the code on `main` at aa6ef40, and the spike on the local branch `spike/cut-scene` (b47daa9) as evidence of what Foundry 13 allows

---

## Overview

Cut-scenes are part of the GM assistant, the MCP backend, beside the
dialog engine. The GM assistant's domain and application layers name no
VTT. They decide every rule in the domain's own nouns: NPCs, player
characters, places, lines, moves. The VTT is reached through two ports
that speak those nouns. Foundry is one VTT behind them. The Foundry
adapters in the GM assistant translate the domain's nouns to Foundry's,
through a Foundry binding the GM assistant holds, and do all the map
geometry. The Foundry module relays raw Foundry events and runs raw
Foundry commands. It knows no NPC, cut-scene or rule. Nothing of the GM
assistant's is written into the Foundry world.

---

## Layers

```
 +--------------------------------------------------------------------+
 | GM assistant (MCP backend)                                         |
 |                                                                    |
 |  domain       cutscene/domain, dialog/domain                       |
 |               names no VTT: NPCs, characters, places, lines        |
 |  application  CutSceneService, DialogService                       |
 |  ports        Stage, TableEvents (in), TableGateway, GameSystem,   |
 |               LanguageModel, Clock, ScenePackageSource,            |
 |               CutSceneStateStore, DialogStateStore,                |
 |               PlayerCharacters        -- all in domain terms       |
 |  adapters     vtt/foundry: binding, geometry, stage, events,       |
 |                 table   -- the only backend code that knows        |
 |                 Foundry                                            |
 |               file scene package, dnd5e, model, memory stores      |
 |  composition  dialog/wiring.ts                                     |
 +-------------------------------+------------------------------------+
                                 | bridge: raw Foundry events in,
                                 | raw Foundry commands out
 +-------------------------------v------------------------------------+
 | Foundry module (GM browser)                                        |
 |  relay: chat messages, roll cards, token updates, as Foundry has   |
 |         them; commands: pause, token positions, update a token,    |
 |         create a chat message, combat on a scene                   |
 |  knows only Foundry                                                |
 +--------------------------------------------------------------------+
```

The dependency rule: each layer imports only the layers above it in this
diagram's inner box, and the domain imports nothing outside the domain. A
second VTT is a second `vtt/<name>` adapter set and a module of its own,
with the domain, the application and the ports unchanged.

---

## Component diagram

```
 player browsers                       GM browser (bridged)
 +-----------------+  chat, rolls,   +------------------------------------+
 | Foundry client  |  token moves    | Foundry client + tedious-gm-mcp    |
 | (paused UI      |---------------->|  relay: raw chat, rolls and token  |
 |  during a       |  (Foundry       |         updates, with Foundry ids  |
 |  freeze)        |   server)       |  commands: raw Foundry operations  |
 +-----------------+<----------------+-----------------+------------------+
                     chat, bubbles,                    | ws :31415 (existing bridge)
                     token moves                       v
  GM's machine                  +-------------------------------------------+
  +----------------------+ read | GM assistant (MCP backend)                |
  | scene package file   |----->|  vtt/foundry adapters + Foundry binding   |
  | (SCENE_PACKAGE_FILE) |      |    raw Foundry <-> domain values          |
  +----------------------+      |  CutSceneService, DialogService           |
  | Foundry binding file |----->|  cutscene/domain, dialog/domain           |
  | (FOUNDRY_BINDING_    |      +--------------------+----------------------+
  |  FILE)               |                           | HTTP, OpenAI-compatible
  +----------------------+                           v
  | GM assistant data    |<--- freeze mark   +-----------------------+
  | dir (XDG_DATA_HOME)  |                   | the GM's chosen model |
  +----------------------+                   +-----------------------+
```

---

## Seams

| Axis of change | Seam | Kind | Why it is a seam |
|---|---|---|---|
| Which VTT stages a moment: freeze, moves, put-backs, bubbles, narration | `Stage` | port | Foundry now; any VTT the GM plays on; a fake records every act on day one |
| Which VTT reports the table: a player's line, a roll, a token's move, a GM speaking as an NPC, the VTT connecting | `TableEvents` | port (inbound) | the same axis, inbound; the application receives domain values, never a VTT's |
| How domain nouns map to one VTT's things, and where places lie on its map | the Foundry binding, inside `vtt/foundry` | adapter data | belongs to the Foundry adapter alone; another VTT has its own |
| Where the scene package comes from, cut-scenes and places included | `ScenePackageSource` (dialog's, amended to a file) | port | a file on the GM's machine now; tests load fixtures |
| Where cut-scene state lives during play | `CutSceneStateStore` | port | in memory now; keeping played cut-scenes across a restart is named future work, a second store |
| Which game system names and judges a roll kind | `GameSystem` (dialog's): `ClassifiedRoll` gains `kind`, `approach` may be null, `rollKinds()` is added | port | design: a roll "as the game system judges it" |
| Which model voices and plans; time; GM notices | `LanguageModel`, `Clock`, `TableGateway.notifyGm` (dialog's) | ports | unchanged |
| Every design-named bound and the GM's presence | `CutSceneParameters` | parameter set | supplied at the composition root |

`Stage` is not folded into `TableGateway`. The gateway posts dialog lines
and GM notices; the stage owns the freeze, moves and bubbles. A GM panel
replaces the gateway and not the stage.

---

## Module map

| Unit | Layer | Runtime |
|---|---|---|
| `cutscene/domain/frame.ts`: cut-scene, beat, line, move, destination and trigger values; `parseCutScenes(raw, pkg, rollKinds)`, which refuses with every problem named | domain | backend |
| `cutscene/domain/triggers.ts`: which cut-scenes an event sets off; a line with `whisperedTo` set, an NPC's move and anything in combat set nothing off | domain | backend |
| `cutscene/domain/lifecycle.ts`: the design's state machine and the queue, as one function from (state, event) to state; ties by package order | domain | backend |
| `cutscene/domain/freeze.ts`: whether a reported move stays, is put back, or is re-held | domain | backend |
| `cutscene/domain/stage-line.ts`: the voicing request from the dossier, the gist and the lines posted so far in this cut-scene; `checkStageLine` | domain | backend |
| `cutscene/domain/planning.ts`: the planning request from the premise, the cast's dossiers and the place names; `parsePlannedBeats` | domain | backend |
| `cutscene/domain/commands.ts`: parses `!npc cut start <id>`, `!npc cut stop`, `!npc cut list` | domain | backend |
| `dialog/domain/scene.ts`: the scene package gains places and cut-scenes, parsed by `frame.ts` | domain | backend |
| `dialog/domain/reply-check.ts`: its general rules exported for `checkStageLine` | domain | backend |
| `dialog/domain/ambient.ts`: `AmbientState` gains `frozen` | domain | backend |
| `dialog/domain/notices.ts`: the words of the new notices | domain | backend |
| `cutscene/application/cut-scene-service.ts`: the use cases below, and the one runner | application | backend |
| `cutscene/ports.ts`: `Stage`, `TableEvents`, `CutSceneStateStore` | ports | backend |
| `vtt/foundry/binding.ts`: reads `FOUNDRY_BINDING_FILE`: which Foundry scene the package plays on; actor id to NPC or character key; each place's area on that scene's map; refuses a binding that leaves a package place or NPC unbound | adapters | backend |
| `vtt/foundry/geometry.ts`: a destination's point: a place's centre, one grid square from another token on the mover's side; which places a point lies in | adapters | backend |
| `vtt/foundry/stage.ts`: `Stage` over raw module commands; holds each player character's held position; retries a refused animated move as an instant one (Issue#68); records its own moves, so their reports are dropped | adapters | backend |
| `vtt/foundry/events.ts`: raw relayed events to `TableEvents` values: Foundry ids to domain keys through the binding, a token's point to the places it lies in; drops its own moves and messages | adapters | backend |
| `vtt/foundry/freeze-mark.ts`: whether this GM assistant paused the game, kept in its own data dir, never in the world | adapters | backend |
| `dialog/adapters/foundry-adapters.ts`: the table gateway translates through the same binding; mints each message id before it posts | adapters | backend |
| `dialog/adapters/file-scene-package.ts`: reads `SCENE_PACKAGE_FILE` | adapters | backend |
| `dialog/adapters/dnd5e-game-system.ts`: names every dnd5e skill and ability check as a roll kind | adapters | backend |
| `cutscene/adapters/memory-cut-scene-state.ts` | adapters | backend |
| `foundry-connector.ts`: the bridge gains an `onConnect` registration | adapters | backend |
| `dialog/wiring.ts`: builds the cut-scene service when the package holds cut-scenes; hands each `TableEvents` value to both engines; drives the tick; offers each GM line to `commands.ts` first; passes `frozen` into `tickAmbient` | composition root | backend |
| `foundry-module/src/vtt/relay.ts`: relays every chat message (id, author, speaker actor, text, whisper recipients, the actor ids the author targets, roll data) and every token update on any scene (token, actor, scene, position, size, user id) | adapters | GM browser; every browser for the target stamp |
| `foundry-module/src/vtt/commands.ts`: pause or unpause; a scene's tokens and grid; update a token's position, animated or not, answering where it ended; create a chat message with a given id, speaker and text, with or without a bubble; whether combat runs on a scene | adapters | GM browser |
| `foundry-module/src/dialog/compose.ts`: registers the commands under the user-query guard, and the relay hooks | composition root | browser |

The module's two units hold no NPC key, place, cut-scene, fact or rule.

---

## Use-case surface

Values are the domain's: `CutScene`, `Beat`, `Line`, `Move`,
`Destination`, `Trigger`, `PlayerLine`, `ClassifiedRoll`,
`PlayerCharacter`, and these `TableEvents` values:

- `TokenMove`: whose token, as an NPC or character key; the places it now lies in, by name; whether a GM moved it.
- `GmSpoke`: an NPC key and the text the GM spoke as that NPC.
- `Connected`: the VTT is reachable again.

`SetOffs` is the cut-scenes an event set off, in queue order.
`CutSceneDeps` holds the ports and `CutSceneParameters`. GM notices leave
through `TableGateway` and are not return values.

| Design behavior | Use case (signature) | Ports |
|---|---|---|
| A broken cut-scene is refused | `loadCutScenes(deps) -> CutSceneLoad` | ScenePackageSource, GameSystem, TableGateway |
| A trigger word sets a cut-scene off | `hearLine(line: PlayerLine, deps) -> SetOffs` | CutSceneStateStore, Stage |
| A line without a trigger word sets nothing off | (same; scenario) | CutSceneStateStore |
| A whisper sets nothing off | (same; scenario) | CutSceneStateStore |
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
| A token already in a place sets nothing off | (same; scenario: no move, no fire) | CutSceneStateStore |
| An all-of trigger fires on its last condition | (same; scenario) | CutSceneStateStore |
| Play freezes | (same; scenario: `Stage.putBack`) | CutSceneStateStore, Stage |
| A refused move fires no place trigger | (same; scenario) | CutSceneStateStore, Stage |
| The GM moves tokens during a freeze | (same; scenario: `Stage.hold`) | CutSceneStateStore, Stage |
| A timer sets a cut-scene off | `tick(deps) -> SetOffs` | Clock, DialogStateStore, CutSceneStateStore, Stage |
| A freeze cannot last forever | (same; scenario) | Clock, CutSceneStateStore, Stage, TableGateway |
| The GM starts any cut-scene | `gmStart(id: CutSceneId, deps) -> SetOffs` | CutSceneStateStore |
| Starting a running cut-scene does nothing | (same; scenario) | CutSceneStateStore |
| The GM stops a cut-scene | `gmStop(deps) -> void` | CutSceneStateStore, Stage |
| Stopping drops the waiting cut-scenes | (same; scenario) | CutSceneStateStore |
| Stopping lifts the freeze | (same; scenario) | Stage |
| A GM line waits for the GM | `hearGmLine(spoke: GmSpoke, deps) -> boolean` | CutSceneStateStore |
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
| The AI is never given a player's line | (same; scenario: the model request holds only lines posted in this cut-scene) | LanguageModel |
| With no GM, a GM line is skipped | (same; scenario) | Clock, TableGateway |
| A taken-back NPC's gist waits for the GM | (same; scenario) | DialogStateStore |
| A silenced NPC moves but says nothing | (same; scenario) | DialogStateStore, Stage |
| A premise is planned | (same; scenario) | LanguageModel |
| Prepared beats come first | (same; scenario) | LanguageModel, Stage |
| A planned beat outside the cast is dropped | (same; scenario) | LanguageModel, TableGateway |
| Slow planning plays the prepared beats | (same; scenario) | LanguageModel, Clock |
| A cut-scene plays without a GM | (same; scenario, with `tick` and `CutSceneParameters.gmAtTable` false) | Clock, Stage |
| Players are not sent the frame | (same; scenario: a recording `Stage` and `TableGateway` carry no unposted frame text) | Stage, TableGateway |
| The VTT holds no cut-scene | (same; scenario: every `Stage` act carries only a destination, an NPC, a character or posted words) | Stage |
| Rolls continue during a cut-scene | `handleCheck` (dialog's, unchanged; scenario: freeze on) | GameSystem, DialogStateStore |
| NPCs still answer during a cut-scene | `handlePlayerLine` (dialog's, unchanged; scenario: freeze on) | LanguageModel, TableGateway |
| No ambient line during a cut-scene | `tickAmbient` (dialog's; scenario: `frozen` true) | TableGateway |

Two use cases serve no row of their own. `tableConnected(deps)` handles
`Connected`: it re-asserts the freeze when a cut-scene runs or waits, and
otherwise tells the stage to release any freeze, which lifts a freeze that
outlived a restart. `runQueue` is the one runner. The wiring calls it after
any use case that returns a set-off, without awaiting it, and logs what it
throws, so dialog never waits on a cut-scene. The cut-scene service
instance holds whether it is draining; a second call returns at once. When
none waits, it turns the freeze off, then clears its draining mark and
checks the queue again in one synchronous step.

Dialog never imports cut-scene code: the wiring hands `tickAmbient` a
`frozen` value read from the cut-scene service.

---

## Ports, in the domain's terms

```
Stage
  freeze(on: boolean)                     every client paused or not
  release()                               lift a freeze this assistant made, if any
  hold(character)                         its position now is where a put-back returns it
  putBack(character)                      return it to its held position
  moveTo(npc, destination) -> boolean     arrived, or could not be made
  say(npc, text) -> LineId                as the NPC; a bubble when it has a token
  narrate(text) -> LineId                 as the scene
  inCombat() -> boolean

Destination = { place } | { besideNpc } | { besideCharacter }

TableEvents (inbound, delivered to the composition root)
  playerLine(PlayerLine) | roll(raw) | tokenMove(TokenMove)
  | gmSpoke(GmSpoke) | connected()
```

`freeze(true)` holds every player character's position. Each Stage method
is a capability of the moment, never a VTT operation; how a VTT does it is
its adapter's.

---

## Mechanism

### The frame stays in the GM assistant

| Responsibility | Component | Seams crossed |
|---|---|---|
| Read the scene package, cut-scenes and places included, from `SCENE_PACKAGE_FILE` | `file-scene-package.ts` | ScenePackageSource |
| Refuse a cut-scene naming an NPC outside the package, a place the package does not define, or a roll kind the game system does not name; tell the GM every problem | `frame.ts`, `loadCutScenes` | GameSystem, TableGateway |
| Read the Foundry binding from `FOUNDRY_BINDING_FILE`; refuse one that leaves a package place or voiced NPC unbound | `vtt/foundry/binding.ts` | -- |
| Send the module only Foundry ids, points and words being posted now | `vtt/foundry/stage.ts`, `foundry-adapters.ts` | -- |

The scene package names places by name and NPCs and characters by key.
Where a place lies on a map is the Foundry binding's. The spike's tavern
file, `campaigns/tavern-demo/cut-scenes.json` in the GM's campaign tree,
splits along that line: its beats and triggers go to the package and its
zone to the binding.

### Hearing the table

| Responsibility | Component | Seams crossed |
|---|---|---|
| Relay each chat message and token update raw, with Foundry's ids | `relay.ts` | -- |
| Map actor ids to NPC and character keys through the binding; drop actors the binding does not name | `vtt/foundry/events.ts` | TableEvents |
| A player's message becomes a `PlayerLine` (with `whisperedTo` when it has whisper recipients) or a roll for `GameSystem` | `vtt/foundry/events.ts` | TableEvents |
| A token update on the bound scene becomes a `TokenMove`: the places its new point lies in, and whether its user is a GM (Foundry's server sets the update's user id) | `vtt/foundry/events.ts`, `geometry.ts` | TableEvents |
| A GM's message whose speaker is bound to a voiced NPC becomes a `GmSpoke`; a message with an id the GM assistant minted is its own and is dropped | `vtt/foundry/events.ts` | TableEvents |
| A token update matching a move or put-back the stage just made is dropped | `vtt/foundry/events.ts`, `stage.ts` | -- |
| Hand each value to both engines; neither consumes it | `wiring.ts` | -- |

### Running one at a time

`lifecycle.ts` is the design's transition table. `CutSceneStateStore`
holds each cut-scene's status, the queue, all-of progress, the setter-off
of each running or waiting cut-scene, when the freeze went on, when the
scene started running, and a stop generation. A beat begun under an older
stop generation does nothing. `tick` records when the scene started
running the first time it sees `DialogState.running` true, and clears it
and all-of progress when it sees it false.

### Freeze

| Responsibility | Component | Seams crossed |
|---|---|---|
| A player's move of their character's token during the freeze: put it back and fire nothing | `freeze.ts`, `hearMove` | Stage |
| A GM's move during the freeze stays and is re-held, so a later put-back returns the token to where the GM left it | `freeze.ts`, `hearMove` | Stage |
| A GM's move of a player character fires a place trigger as any move does; the design does not limit place triggers by mover | `triggers.ts` | -- |
| Foundry: pause the game for every client, record each player character token's position, and mark in the GM assistant's data dir that it paused | `vtt/foundry/stage.ts`, `freeze-mark.ts` | -- |
| Foundry: a put-back is an instant token update, so Issue#68 does not touch it | `vtt/foundry/stage.ts` | -- |
| Foundry: `release` unpauses only when the mark says this GM assistant paused | `vtt/foundry/stage.ts`, `freeze-mark.ts` | -- |
| The freeze ceiling: `tick` stops the running cut-scene, drops every waiting one, and tells the GM | `tick`, `lifecycle.ts` | Clock, TableGateway |

A pause alone is not the freeze: on the spike, a player's
`TokenDocument#update` moved a token under a pause. While the bridge is
down nothing is put back and only the pause holds; the freeze ceiling
still lifts the freeze once the bridge returns.

### Staging a beat

| Responsibility | Component | Seams crossed |
|---|---|---|
| Resolve the setter-off to a character key | `runQueue` | -- |
| Narrate, move, then say, waiting the line display time after each line | `runQueue` | Stage, Clock |
| Foundry: turn a destination into a point from the bound scene's tokens and grid | `vtt/foundry/geometry.ts` | -- |
| Foundry: move the token animated and resolve when it has arrived; retry a refused move as an instant one (Issue#68); a missing token answers false | `vtt/foundry/stage.ts` | -- |
| Foundry: post as the bound actor, with a bubble when it has a token on the bound scene | `vtt/foundry/stage.ts` | -- |

### AI words

| Responsibility | Component | Seams crossed |
|---|---|---|
| Voice a gist from the dossier, the gist and the lines posted so far in this cut-scene; never a fact, never a player line | `stage-line.ts` | -- |
| Ask the model, raced against the response time | `runQueue` | LanguageModel, Clock |
| Check the line, as a pure function of the package, each character's unlocks, the characters' names and the line: the general reply-check rules; no telltale of a secret fact; no telltale of a guarded fact outside the intersection, over the audience, of the guarded facts unlocked for each; every must-say word present as a whole word or phrase | `checkStageLine` | -- |
| Read the unlocks and the audience, and pass them in as values | `runQueue` | DialogStateStore, PlayerCharacters |
| On a refused, empty, failed or late line, post the fallback words and tell the GM; discard a line that arrives later | `runQueue` | Stage, TableGateway |
| A silenced NPC's line is not posted; a taken-back NPC's gist becomes a GM line | `runQueue` | DialogStateStore |
| Plan beats as JSON from the premise, the cast's dossiers and the place names, raced against the planning time; drop a beat outside the cast or the places, keep at most the ceiling; each planned word passes `checkStageLine`, and a refused one is dropped with a GM notice | `planning.ts`, `runQueue` | LanguageModel, Clock, TableGateway |

### The GM

| Responsibility | Component | Seams crossed |
|---|---|---|
| `!npc cut start <id>`, `!npc cut stop`, `!npc cut list`, from chat or the console | `commands.ts`, `wiring.ts` | -- |
| A GM line beat races a promise the service holds for its NPC against `Clock.after(gmWait)`; `hearGmLine` resolves it; the GM's line is already in chat and is not posted again | `hearGmLine`, `runQueue` | Clock |
| With `gmAtTable` false, the scene starts running when the package loads | `wiring.ts` | DialogStateStore |

The GM's presence is declared, not detected: the bridge itself runs in a
GM's browser.

---

## Parameters placed

| Design-named bound | Carried by | Supplied at |
|---|---|---|
| Line display time | `CutSceneParameters.lineDisplayTime` | composition root, from env |
| Timer delay | each timer trigger, in the scene package | the scene package file |
| Planning time | `CutSceneParameters.planningTimeCeiling` | composition root, from env |
| Planned beats | `CutSceneParameters.plannedBeatsCeiling` | composition root, from env |
| GM wait | `CutSceneParameters.gmWait` | composition root, from env |
| Freeze ceiling | `CutSceneParameters.freezeCeiling`; `loadCutScenes` tells the GM when it is below the longest cut-scene's worst case | composition root, from env |
| Response time | `DialogParameters.responseTimeCeiling` (dialog's) | composition root, from env |

Architecture's own, from env at the composition root:
`CutSceneParameters.tickInterval` and `CutSceneParameters.gmAtTable`.

---

## Operability

| Question | Answer |
|---|---|
| Release class | R2: new bridge messages and query names, new env config, two files on the GM's machine; no new component or dependency |
| Stages and platforms | the local v13 rig only; Forge waits for a module release |
| Rollout | off unless the scene package holds cut-scenes and dialog is enabled |
| Rollback | drop the cut-scenes from the package; `!npc cut stop` lifts a freeze at once |
| Data that cannot be rolled back | posted chat lines and moved tokens (the GM can delete or move them) |
| Data warehouse | nothing is ledgered; cut-scene state lives in backend memory; the freeze mark is the only thing kept, in the GM assistant's data dir |

| Failure | Seen as | Debugged by |
|---|---|---|
| A cut-scene never fires | nothing happens when the word is said | the backend log; `!npc cut list`; combat; a whispered line; an actor the binding does not name |
| A place trigger never fires | a character stands in the place | the place's area in the Foundry binding; the move was during a freeze |
| Players cannot move after a cut-scene | the game stays paused | `!npc cut stop`; the freeze mark; `freezeCeiling` |
| The bridge drops during a cut-scene | players' API moves stay; the game stays paused | the backend log; the freeze ceiling once the bridge is back |
| Players cannot move at all, outside cut-scenes | a "Movement is set to combat turn" notification | Monk's TokenBar `monks-tokenbar.movement` in `mainland` (`AGENT.md`); not this feature |
| An NPC jumps instead of walking | the token appears at its end point | Issue#68; the Foundry stage's instant-move retry |
| Every gist posts its fallback | GM notices name the rule each line broke | the must-say words, the package's telltales, `responseTimeCeiling`, the model |

---

## Radar proposals

| Dependency or platform feature | Ring proposed | Tier needed, checked against | Why |
|---|---|---|---|
| Foundry `Game#togglePause`, `TokenDocument#update`, `ChatMessage.create` with `keepId` and chat bubbles | Adopt (core API; the v13 floor is already required) | none; core Foundry, local rig | the Foundry stage's mechanisms; pause, moves and bubbles proven on the spike |

No new package dependency.

---

## Key Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Where cut-scenes run | in the GM assistant, beside the dialog engine, reusing its ports | one place holds every rule |
| What the domain knows of the VTT | nothing: ports in domain terms, Foundry behind adapters | a scene is a game component and AI GM tooling is not part of the VTT (owner, 2026-11-29) |
| Where domain nouns meet Foundry's | a Foundry binding the GM assistant holds, read only by `vtt/foundry` | the package stays VTT-free; another VTT brings its own binding |
| Who does map geometry | the Foundry adapters: destination points, which places a point lies in | geometry is the VTT's concern; the domain decides only destinations and places |
| What the module does | relays raw Foundry events and runs raw Foundry commands | it knows only Foundry |
| How the freeze holds by any path | `Stage.freeze` plus a put-back of any player's move | a pause does not stop a move made through Foundry's API (spike) |
| How the GM assistant knows its own messages and moves | it mints each message id before posting, and its stage records the moves it made | nothing marks them in the world |
| Where the freeze mark is kept | the GM assistant's own data dir | nothing of the GM assistant's goes into the world |
| How a trigger and dialog share an event | each value goes to both engines; neither consumes it | the design: firing has no effect on play of its own |
| How the GM speaks a GM line | in chat, as the NPC's actor | the GM's ordinary way of speaking as an NPC |
| How the GM's presence is known | `CutSceneParameters.gmAtTable` | the bridge is itself a GM client |
| How a stage line is checked | dialog's reply-check rules with the whole table as audience, plus must-say words | one checker; the design's whole-table rule |

---

## Open Questions

- **Q1** Does a put-back reach every client before a player's next move
  lands? The first live run of "Play freezes" shows it.
- **Q2** When Issue#68 is fixed, the instant-move retry should go, since
  the design says every player sees the NPC travel.
- **Q3** The design's Q1 to Q3 stay open.

---

## Rejections

- **Foundry ids or map areas in the scene package** -- the package is the domain's; it names no VTT.
- **Geometry in the domain** -- grid squares and coordinates are a VTT's; the domain names destinations and places.
- **Any mark in the world: package flags, actor keys, posted-message flags, a freeze setting** -- nothing of the GM assistant's goes into the VTT.
- **The module resolving NPCs, places or "beside"** -- the module knows only Foundry.
- **Pausing as the whole freeze** -- the spike moved a player's token through the API under a pause.
- **Refusing a player's move before it happens** -- `preUpdateToken` runs only on the client that makes the move.
- **A trigger consuming the line or roll that fired it** -- the spike did this; the design says firing has no effect on play.
- **Detecting the GM from connected users** -- the bridge's own browser is a GM user.
- **Folding `Stage` into `TableGateway`** -- a GM panel would replace the gateway and not the stage.
- **A plain state value instead of `CutSceneStateStore`** -- keeping played cut-scenes across a restart is named future work, a second store.
- **A separate `rollOf` on `GameSystem`** -- `classify` already reads the character and target; it gains the kind.

---

## Related Documents

- [DESIGN.cut-scenes.md](./DESIGN.cut-scenes.md) -- the design this implements
- [ARCHITECTURE.npc-dialog.md](./ARCHITECTURE.npc-dialog.md) -- the engine this extends; amended in the same change to keep dialog off the VTT
- `docs/concepts/ai-gm/CONCEPT.md` -- the spike's findings, in Notes
- `docs/arch/` -- no as-built for the backend or module yet
- Issue#68 -- silently refused animated moves
- Issue#69 -- the tracking issue
- Issue#73 -- dialog data in the Foundry world, which the amended records remove
