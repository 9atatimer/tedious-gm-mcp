# NPC Dialog -- architecture

> **Date:** 2026-11-28
> **Authors:** Todd Stumpf, with Claude (AI-assisted)
> **Implements:** [DESIGN.npc-dialog.md](./DESIGN.npc-dialog.md)
> **As-built read:** `docs/arch/` holds no component records yet (2026-11-28); this record reads the code at `feat/npc-dialog` instead

---

## Overview

The dialog engine runs inside the existing MCP backend, the long-lived Node
process the Foundry module already bridges to, and keeps that process alive
while dialog is enabled. The module hears chat and rolls in the GM's
browser and sends them to the backend as typed bridge messages, through a
dialog route that only the registered GM socket can reach. The backend
decides everything in a pure domain: who was addressed, what the NPC may
tell this character, what a check unlocks, whether a reply passes. It calls
the language model through one OpenAI-compatible port. It posts through the
module: public replies as ordinary chat messages, private replies by a
GM-only user query to one player's client, never as whispers. Dialog state
lives in backend memory for this proof of concept.

The backend is the GM assistant (amended 2026-11-29, owner). Its domain and
application layers name no VTT. It reads the scene package from a file on
the GM's machine. Foundry is one VTT, reached through ports defined in the
domain's terms. The Foundry adapters in the backend translate, through a
Foundry binding the GM assistant holds: which actor is which voiced NPC
or player character. The module relays raw Foundry events and runs raw
Foundry commands. It knows no NPC, fact or rule, and writes nothing of the
GM assistant's into the world.

---

## Component diagram

```
 player browsers                         GM browser (bridged)
 +------------------+   chat, rolls   +-----------------------------------+
 | Foundry client   |---------------->| Foundry client + tedious-gm-mcp    |
 | + module:        |   (Foundry      |  feed: createChatMessage ->        |
 |   private-line   |    server)      |    dialog-line / dialog-roll (raw) |
 |   (GM-sent only) |<----------------|  table: chat, GM-only user query   |
 +------------------+  user query     |  notices (panel deferred, #57)     |
                       (one user)     +----------------+------------------+
                                                       | ws :31415 (existing bridge)
                                                       v
                         +--------------------------------------------------+
                         | MCP backend (Node)                               |
                         |  connector: typed dialog route, registered       |
                         |             GM socket only                       |
                         |  application: DialogService                      |
                         |  domain: addressing, knowledge, checks,          |
                         |          disposition, reply check, ambient,      |
                         |          prompt                                  |
                         |  ports: LanguageModel, GameSystem, TableGateway, |
                         |         ScenePackageSource, DialogStateStore,    |
                         |         Clock                                    |
                         |  backend.ts: wiring, ambient driver, no idle     |
                         |              shutdown while dialog is enabled    |
                         +-------------------------+------------------------+
                                                   | HTTP, OpenAI-compatible
                                                   v
                                        +-----------------------+
                                        | the GM's chosen model |
                                        | (Ollama now)          |
                                        +-----------------------+
```

---

## Seams

| Axis of change                                                                | Seam                                                          | Kind          | Why it is a seam                                                                |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------- |
| Which game system judges checks (5e now; Hero, 2e, PF, others)                | `GameSystem` (`classify(rawRoll)`, `judge(roll, difficulty)`) | port          | design G6; a second system is named by the owner                                |
| Which model writes replies (Ollama now; a gateway, Claude later)              | `LanguageModel`                                               | port          | the GM chooses the AI; a fake is needed on day one for tests                    |
| How lines reach the table (Foundry chat, user query, GM panel)                | `TableGateway`                                                | port          | the only path to players; a fake records what was posted                        |
| Where the scene package comes from (a file on the GM's machine; amended 2026-11-29, was the scene's GM journal) | `ScenePackageSource`                                          | port          | packages are authored outside Foundry; tests load fixtures                      |
| Where unlocks, dispositions, NPC states and memory live during play           | `DialogStateStore`                                            | port          | in memory now; a persistent store is plausible next, and tests need a fresh one |
| Time: now, and racing a deadline                                              | `Clock` (`now()`, `after(ms)`)                                | port          | every bound is time-based; tests need a fake clock                              |
| Who sits at the table: the player characters, by key                          | `PlayerCharacters` (`get(key)`, `all()`)                      | port          | the characters live in the VTT; tests need a fixed party                        |
| How a judged roll becomes an outcome tier                                     | `OutcomeTierPolicy`                                           | policy        | retuned per table; pure                                                         |
| How disposition starts and moves                                              | `DispositionPolicy`                                           | policy        | retuned per table; pure                                                         |
| Every design-named bound, the model endpoint, and the idle-shutdown exemption | `DialogParameters`                                            | parameter set | supplied at the composition root                                                |

---

## Module map

| Unit                                                                                                                                                                                                                      | Layer            | Runtime                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ---------------------------------------------- |
| `dialog/domain/scene.ts`: scene package, dossier, fact, rumour, telltale, deflection values and their invariants                                                                                                          | domain           | backend                                        |
| `dialog/domain/addressing.ts`: whisper, then target, then first name                                                                                                                                                      | domain           | backend                                        |
| `dialog/domain/knowledge.ts`: tellable facts for (speaker, character); unlock and relock                                                                                                                                  | domain           | backend                                        |
| `dialog/domain/checks.ts`: eligible facts, the repeat rule, `OutcomeTierPolicy`, tier effects                                                                                                                             | domain           | backend                                        |
| `dialog/domain/disposition.ts`: `DispositionPolicy` and the clamp                                                                                                                                                         | domain           | backend                                        |
| `dialog/domain/reply-check.ts`: the reply check, pure rules over the package                                                                                                                                              | domain           | backend                                        |
| `dialog/domain/ambient.ts`: which NPC may post an ambient line now                                                                                                                                                        | domain           | backend                                        |
| `dialog/domain/notices.ts`: the words and urgency of each GM notice (amended)                                                                                                                                             | domain           | backend                                        |
| `dialog/domain/gm-view.ts`: what the GM sees of the scene, by name (amended)                                                                                                                                              | domain           | backend                                        |
| `dialog/domain/prompt.ts`: the model request, built only from tellable facts                                                                                                                                              | domain           | backend                                        |
| `dialog/application/dialog-service.ts`: the use cases below                                                                                                                                                               | application      | backend                                        |
| `dialog/application/gm-service.ts`: GM lines, the GM view, ambient ticks (amended)                                                                                                                                        | application      | backend                                        |
| `dialog/application/check-service.ts`: a check unlocks a guarded fact                                                                                                                                                     | application      | backend                                        |
| `dialog/ports.ts`: the seven ports                                                                                                                                                                                        | ports            | backend                                        |
| `dialog/adapters/dnd5e-game-system.ts`: reads dnd5e roll cards, judges against thresholds                                                                                                                                 | adapters         | backend                                        |
| `dialog/adapters/openai-compat-model.ts`: `fetch` to the configured endpoint                                                                                                                                              | adapters         | backend                                        |
| `dialog/adapters/foundry-adapters.ts`: the table gateway and the player characters over bridge queries (amended: no longer the scene package)                                                                            | adapters         | backend                                        |
| `dialog/adapters/file-scene-package.ts`: reads the scene package from `SCENE_PACKAGE_FILE` on the GM's machine (amended 2026-11-29)                                                                                       | adapters         | backend                                        |
| `vtt/foundry/binding.ts`: the Foundry binding, read from `FOUNDRY_BINDING_FILE` on the GM's machine: actor id to voiced NPC or player character; used only by Foundry adapters (amended 2026-11-29)                       | adapters         | backend                                        |
| `dialog/adapters/memory-state-store.ts`                                                                                                                                                                                   | adapters         | backend                                        |
| `dialog/adapters/web-console.ts`, `web-console-page.ts`: the GM console, served on loopback by `node:http`, token on every request (amended)                                                                              | adapters         | backend                                        |
| `dialog/adapters/console-table.ts`: a table gateway that also shows each GM notice on the console (amended)                                                                                                               | adapters         | backend                                        |
| `foundry-connector.ts`: a typed `onMessage` registration, checked before the map-generation hook, for the registered GM socket only                                                                                       | adapters         | backend                                        |
| `backend.ts`: wires `DialogService`, drives the ambient tick, exempts idle shutdown while dialog is enabled                                                                                                               | composition root | backend                                        |
| `dialog/wiring.ts`: composition root, backend: reads the dialog configuration, builds the adapters, registers the dialog routes; called only from `backend.ts`                                                            | composition root | backend                                        |
| `foundry-module/src/dialog/feed.ts`: forwards player chat lines, roll messages uninterpreted, a GM's `!npc` lines (matched by prefix only, never posted) and the targets the speaking player stamped on their own message | adapters         | GM browser; every browser for the stamp        |
| `foundry-module/src/dialog/table.ts`: posts as the actor the backend names, withdraws a message, shows a notice worded by the backend, renders a confirmed private line (amended 2026-11-29: reads no package and no flag, and names no NPC) | adapters         | GM browser; every browser for the private line |
| `foundry-module/src/dialog/foundry.ts`: the Foundry port the feed and table depend on                                                                                                                                     | adapters         | browser                                        |
| `foundry-module/src/dialog/compose.ts`: builds the feed and the table with Foundry's globals injected; the only module code that names `game`, `Hooks` or `CONFIG`                                                        | composition root | browser                                        |
| `foundry-module/src/main.ts`: calls `compose.ts` once                                                                                                                                                                     | composition root | browser                                        |

One composition root per runtime: `backend.ts` with `dialog/wiring.ts`
(backend), `main.ts` with `compose.ts` (browser). The domain imports
nothing from Foundry, the bridge, `fetch` or the environment.

---

## Use-case surface

Values are the design's nouns: `VoicedNpc`, `PlayerCharacter`,
`PlayerLine`, `Check`, `Fact`, `Reply`, `Deflection`, `OutcomeTier`,
`Disposition`, `AmbientLine`. Escalations and GM notices leave through
`TableGateway` and are not return values. `Policies` holds the
`DispositionPolicy` and `OutcomeTierPolicy` values.

| Design behavior                                            | Use case (signature)                                                                                                         | Ports                                                                    |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| An NPC answers when addressed                              | `handlePlayerLine(line: PlayerLine, *, model, table, state, source, clock, policies, params) -> Reply \| Deflection \| null` | LanguageModel, TableGateway, DialogStateStore, ScenePackageSource, Clock |
| An unaddressed line gets no reply                          | (same use case; scenario)                                                                                                    | DialogStateStore                                                         |
| A whisper wins over a target                               | (same; scenario)                                                                                                             | --                                                                       |
| A target wins over a name                                  | (same; scenario)                                                                                                             | --                                                                       |
| A public fact is told                                      | (same; scenario)                                                                                                             | LanguageModel, TableGateway                                              |
| A guarded fact is withheld                                 | (same; scenario)                                                                                                             | LanguageModel                                                            |
| An unlock belongs to one character                         | (same; scenario)                                                                                                             | DialogStateStore                                                         |
| An unlock holds for every holder                           | (same; scenario)                                                                                                             | DialogStateStore                                                         |
| A told guarded fact is private                             | (same; scenario)                                                                                                             | TableGateway                                                             |
| A secret is never told                                     | (same; scenario)                                                                                                             | TableGateway                                                             |
| Asking after a secret escalates                            | (same; scenario)                                                                                                             | TableGateway                                                             |
| A reply with a forbidden telltale is replaced              | (same; scenario)                                                                                                             | TableGateway                                                             |
| An off-setting reply is replaced                           | (same; scenario)                                                                                                             | TableGateway                                                             |
| An over-long reply is replaced                             | (same; scenario)                                                                                                             | TableGateway                                                             |
| An NPC never speaks for a character                        | (same; scenario)                                                                                                             | TableGateway                                                             |
| An NPC knows only its own facts                            | (same; scenario)                                                                                                             | LanguageModel                                                            |
| Disposition never changes what may be told                 | (same; scenario)                                                                                                             | LanguageModel                                                            |
| A true rumour is told as hearsay                           | (same; scenario)                                                                                                             | LanguageModel                                                            |
| A false rumour is told as if believed                      | (same; scenario)                                                                                                             | LanguageModel                                                            |
| An NPC remembers the scene                                 | (same; scenario)                                                                                                             | DialogStateStore, LanguageModel                                          |
| A silenced NPC says nothing                                | (same; scenario) and `tickAmbient`; `applyGmCommand` sets the state                                                          | DialogStateStore                                                         |
| A taken-back NPC is left to the GM                         | (same; scenario) and `tickAmbient`; `applyGmCommand` sets the state                                                          | DialogStateStore, TableGateway                                           |
| A reply in flight is dropped                               | (same; scenario)                                                                                                             | DialogStateStore, TableGateway                                           |
| An unavailable AI is quiet                                 | (same; scenario)                                                                                                             | Clock, TableGateway                                                      |
| A late reply is discarded                                  | (same; scenario)                                                                                                             | Clock, TableGateway                                                      |
| The GM sees the AI's lines                                 | (same; scenario: each posted reply's line is recorded as the AI's)                                                           | DialogStateStore, TableGateway                                           |
| A check unlocks a guarded fact                             | `handleCheck(rawRoll: unknown, *, game, state, source, table, policies, params) -> Map<Fact, OutcomeTier>`                   | GameSystem, DialogStateStore, ScenePackageSource, TableGateway           |
| A strong success unlocks every eligible fact               | (same; scenario)                                                                                                             | GameSystem, DialogStateStore                                             |
| A partial check gives a hint                               | (same; scenario)                                                                                                             | GameSystem, DialogStateStore                                             |
| A failed check unlocks nothing                             | (same; scenario)                                                                                                             | GameSystem                                                               |
| A bad failure costs disposition                            | (same; scenario)                                                                                                             | GameSystem, DialogStateStore                                             |
| A check with the wrong approach unlocks nothing            | (same; scenario)                                                                                                             | GameSystem                                                               |
| A check cannot be retried                                  | (same; scenario)                                                                                                             | DialogStateStore                                                         |
| An unjudged roll unlocks nothing                           | (same; scenario)                                                                                                             | GameSystem, TableGateway                                                 |
| Disposition never leaves its range                         | (same; scenario)                                                                                                             | DialogStateStore                                                         |
| The game system can be substituted                         | (same; scenario, with a fake `GameSystem` judging every roll a Failure)                                                      | GameSystem                                                               |
| Bias sets the starting disposition                         | `dispositionFor(npc: VoicedNpc, pc: PlayerCharacter, *, state, source, policies) -> Disposition`                             | DialogStateStore, ScenePackageSource                                     |
| The GM overrules a reply                                   | `applyGmCommand(cmd: GmCommand, *, state, table) -> void`                                                                    | TableGateway                                                             |
| The GM unlocks a fact                                      | (same; scenario)                                                                                                             | DialogStateStore                                                         |
| The GM adds to an NPC                                      | (same; scenario)                                                                                                             | DialogStateStore                                                         |
| Ambient lines need no AI                                   | `tickAmbient(*, state, source, table, clock, params) -> AmbientLine \| null`                                                 | DialogStateStore, ScenePackageSource, TableGateway, Clock                |
| The GM commands the dialog (design: The GM)                | `handleGmLine(text, deps) -> boolean`                                                                                        | DialogStateStore, ScenePackageSource, TableGateway, PlayerCharacters     |
| The GM sees the scene on the console (design: The GM)      | `gmSnapshot(deps) -> GmView`                                                                                                 | DialogStateStore, ScenePackageSource, PlayerCharacters                   |
| The VTT holds no dialog (amended 2026-11-29)               | `handlePlayerLine` and `handleCheck` (scenarios: every `TableGateway` act carries only an NPC, a character and posted words); the Foundry adapters' tests pin that they write no document, flag or setting | TableGateway, ScenePackageSource                                         |
| A GM notice is worded (design: Escalations and GM notices) | `describeNotice(notice, names) -> NoticeDescription`                                                                         | --                                                                       |

`GmCommand` is the closed set of GM actions the design names: silence,
unsilence, take back, release, overrule, unlock, relock, allow a repeat,
add a fact or an instruction.

---

## Mechanism

### Hearing the table

| Responsibility                                                                                                                                 | Component                            | Seams crossed |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------------- |
| Hear every new chat message on the GM client                                                                                                   | `feed.ts` (`createChatMessage` hook) | --            |
| Skip lines the dialog posted: lines the dialog posts are authored by the GM, and the feed skips GM-authored lines                              | `table.ts`, `feed.ts`                | --            |
| Extract the address hints: whisper recipients, the speaker's targeted tokens, the text                                                         | `feed.ts`                            | --            |
| Forward any roll message raw, with the roller's single targeted token, as `dialog-roll`; the feed does not interpret it                        | `feed.ts`                            | --            |
| Accept `dialog-*` messages only from the registered GM socket, through a typed `onMessage` registration checked before the map-generation hook | `foundry-connector.ts`               | --            |
| Route them to `DialogService`                                                                                                                  | `backend.ts` registration            | --            |

### Deciding what may be said

| Responsibility                                                                                                                                                                                          | Component           | Seams crossed        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | -------------------- |
| Resolve the addressed NPC                                                                                                                                                                               | `addressing.ts`     | --                   |
| Compute the tellable facts for (speaker, character): its public facts and its guarded facts unlocked for that character                                                                                 | `knowledge.ts`      | DialogStateStore     |
| Build the model request from the dossier, tellable facts, a hinted fact's prepared hint, rumours, a disposition label and conversation memory; secrets and locked facts are never inputs to `prompt.ts` | `prompt.ts`         | --                   |
| Ask for a reply as JSON naming the fact ids it uses, raced against the response-time ceiling                                                                                                            | `dialog-service.ts` | LanguageModel, Clock |
| Run the reply check: claimed ids within tellable; no telltale of a non-tellable fact; length; no out-of-setting term; no player character's name followed by a speech or action verb                    | `reply-check.ts`    | --                   |
| On failure, timeout or an empty reply, post the NPC's next deflection and send a GM notice                                                                                                              | `dialog-service.ts` | TableGateway         |
| Drop a reply whose NPC was silenced or taken back while it was being written, and any reply that arrives after its deflection                                                                           | `dialog-service.ts` | DialogStateStore     |

### Posting

| Responsibility                                                                                                                                                                                           | Component                                 | Seams crossed    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ---------------- |
| A reply telling only public facts: an ordinary chat message with the NPC as speaker                                                                                                                      | `table.ts` via `TableGateway.postPublic`  | TableGateway     |
| A reply telling a guarded fact: never a chat message. The GM client sends a user query to the one player's client and renders the line locally for itself                                                | `table.ts` via `TableGateway.postPrivate` | TableGateway     |
| The private-line receiver is registered outside the module's user-query guard and shows a line only after the GM it names confirms sending it, so no player can forge a private line (amended; Issue#58) | `table.ts`                                | --               |
| Escalations and GM notices: GM-only notifications worded by the backend, never chat (amended; the panel is deferred, Issue#57)                                                                           | `table.ts` via `TableGateway.notifyGm`    | TableGateway     |
| AI marks: the backend keeps the AI's line ids; `!npc overrule` withdraws the newest (amended; Issue#57)                                                                                                  | `table.ts`                                | DialogStateStore |
| Overrule: delete the chat message, keeping a copy in the GM's notice log and chat log; a private line cannot be withdrawn and the GM is told so (amended)                                                | `table.ts`                                | TableGateway     |

Measured 2026-11-28 on Foundry 13.348: a whisper from the GM to one player
was delivered, content included, to another player's client. Whispers are
never used for anything private.

### Checks

| Responsibility                                                                                                                                                              | Component                          | Seams crossed    |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ---------------- |
| Classify a raw roll as a check: which approach (5e: Persuasion, Deception, Intimidation, Insight, Performance), which character, which target; anything else is not a check | `GameSystem.classify`              | GameSystem       |
| Judge the roll against each eligible fact's difficulty, as a margin                                                                                                         | `GameSystem.judge`                 | GameSystem       |
| Turn each margin into an outcome tier                                                                                                                                       | `OutcomeTierPolicy` in `checks.ts` | --               |
| Apply unlocks, hints, disposition and the repeat rule                                                                                                                       | `checks.ts`, `disposition.ts`      | DialogStateStore |

Only `GameSystem` reads a roll's contents, so a second game system is one
new adapter.

### Ambient lines

`backend.ts` drives `tickAmbient` at the ambient interval while a scene
package is loaded. `tickAmbient` picks one eligible line through
`ambient.ts` and posts it as a public line. `DialogService` schedules
nothing.

### GM controls

The GM panel sends each GM command as a `dialog-gm` bridge message to
`applyGmCommand`.

### What stays off the VTT (amended 2026-11-29, owner)

| Responsibility | Component | Seams crossed |
|---|---|---|
| Read the scene package from a file on the GM's machine; it names NPCs and characters by the domain's keys, never by a Foundry id | `file-scene-package.ts` | ScenePackageSource |
| Hold the Foundry binding, actor id to voiced NPC or player character, in the GM assistant | `vtt/foundry/binding.ts` | -- |
| Translate at the edge: Foundry ids in from the module become domain keys, and domain keys out become Foundry ids, only inside the Foundry adapters | `foundry-adapters.ts` | TableGateway, PlayerCharacters |
| Relay raw events: a player's message, with the actor ids of the tokens that player targets; a roll card; nothing interpreted | `feed.ts` | -- |
| Write nothing of the GM assistant's into a Foundry document, flag or setting | every module unit | -- |

Layers, from the inside out: the dialog domain and application name no
VTT; the ports speak in domain keys; the Foundry adapters and the binding
are the only backend code that knows Foundry; the module knows only
Foundry. A second VTT is a second set of adapters and a module of its own,
with the domain unchanged.

The `dialogScenePackage` query, the scene package's journal flag and the
`tavern.key` actor flag go. Until the build removes them, the code reads
the package from the journal (Issue#73).

### Keeping the backend alive

The backend exits a set time after the last MCP wrapper disconnects. While
dialog is enabled, `backend.ts` skips that idle shutdown, so players get
replies with no GM agent session attached.

### Where scene data goes

The model endpoint is a `DialogParameters` entry set only at the
composition root, with no default third-party URL. The module manifest
declares the AI Tools category, as Foundry's AI policy requires.

---

## Parameters placed

| Design-named bound                  | Carried by                             | Supplied at                                           |
| ----------------------------------- | -------------------------------------- | ----------------------------------------------------- |
| Reply length                        | `DialogParameters.replyLengthCeiling`  | composition root, from env                            |
| Response time                       | `DialogParameters.responseTimeCeiling` | composition root, from env                            |
| Conversation memory                 | `DialogParameters.memoryTurns`         | composition root                                      |
| Conversation window                 | `DialogParameters.conversationWindow`  | composition root                                      |
| Disposition range                   | `DispositionPolicy`                    | composition root                                      |
| Disposition change per outcome tier | `DispositionPolicy`                    | composition root                                      |
| Difficulty thresholds               | the `GameSystem` adapter's thresholds  | adapter defaults, overridable at the composition root |
| Ambient interval                    | `DialogParameters.ambientInterval`     | composition root                                      |
| GM console port (amended)           | `DIALOG_CONSOLE_PORT`                  | composition root                                      |

---

## Operability

| Question                        | Answer                                                                                                                                                     |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release class                   | R2: new bridge messages, new query names, new env config, a manifest category; no new component, store or external dependency beyond the GM's chosen model |
| Stages and platforms            | local rig; Forge games via a module release; macOS and Linux GM machines                                                                                   |
| Rollout                         | off by default; enabled per backend by env, and per scene by the GM loading a scene package                                                                |
| Rollback                        | disable by env, or silence every NPC from the GM panel; the module tolerates a backend without dialog                                                      |
| Data that cannot be rolled back | posted chat lines (the GM can delete them)                                                                                                                 |
| Data warehouse                  | nothing is ledgered; dialog state lives in backend memory and ends with the backend                                                                        |

| Failure                          | Seen as                                           | Debugged by                                                                                                            |
| -------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| The model is down or slow        | deflections and a GM notice per line              | backend log, `responseTimeCeiling`, the model endpoint                                                                 |
| Replies keep failing the check   | many deflections; GM notices name the failed rule | the telltale and term lists in the package                                                                             |
| No NPC answers                   | nothing in chat                                   | bridge preflight (the foundry-mcp skill); is a scene package loaded; is the NPC speaking; is the backend still running |
| The backend restarted            | NPCs answer as if meeting the characters fresh    | memory store; expected in this proof of concept                                                                        |
| Private lines do not arrive      | the GM sees the line, the player does not         | players lack the QUERY_USER permission; Q1                                                                             |
| A roll does not count as a check | no unlock                                         | the roller had no single voiced NPC targeted; `GameSystem.classify`                                                    |

---

## Radar proposals

| Dependency or platform feature              | Ring proposed                                       | Tier needed, checked against                                                                          | Why                                 |
| ------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------- |
| OpenAI-compatible chat completions (Ollama) | Adopt (already on the radar)                        | none; local                                                                                           | the model port's first adapter      |
| Foundry `User#query` to one user            | Adopt (core API; the v13 floor is already required) | the QUERY_USER player permission, a world setting the GM can remove; Forge: none known, checked by Q1 | the only private path to one player |

No new package dependency: the model adapter uses `fetch`.

---

## Key Decisions

| Decision                                                         | Choice                                                                                                                                                        | Rationale                                                                                                                              |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Where the engine runs                                            | inside the existing MCP backend                                                                                                                               | it already holds the bridge and its origin checks; no new process or port                                                              |
| Backend lifetime                                                 | no idle shutdown while dialog is enabled                                                                                                                      | players must get replies with no GM agent session attached                                                                             |
| How private lines reach one player                               | a GM-only user query to that player's client, rendered locally                                                                                                | whispers reach every client (measured)                                                                                                 |
| How the module tells the backend about chat                      | push on `createChatMessage`, through a dialog route only the registered GM socket can use                                                                     | per line, not per tick; one source means no double replies                                                                             |
| Where a roll is read                                             | only in `GameSystem`                                                                                                                                          | a second game system is one adapter                                                                                                    |
| Where every decision lives (amended 2026-11-28, owner)           | the MCP server holds every dialog rule; the module only translates Foundry's data (ownership, flags, system data, journals) into the backend's terms and back | one place to test and change behavior; the module was accreting decisions                                                              |
| Who words a GM notice (amended 2026-11-28)                       | the backend's domain (`describeNotice`); the module shows the text                                                                                            | wording is a decision                                                                                                                  |
| The GM's surface, for the MVP (amended 2026-11-28)               | `!npc` chat commands answered by GM-only notifications; the GM panel is deferred                                                                              | Issue#57                                                                                                                               |
| The GM's surface (amended 2026-11-28, owner's blessing)          | a web console the MCP server serves on loopback: the scene view, worded notices and buttons that send the same commands; `!npc` chat commands stay            | independent of the VTT and the game system; Issue#57                                                                                   |
| How the console is kept local (amended 2026-11-28)               | bound to 127.0.0.1; every request must name the loopback host; every API request carries a token minted at start and served only in the page                  | no other origin or rebinding host can read or drive it                                                                                 |
| How a player's client trusts a private line (amended 2026-11-28) | it asks the GM named in the line to confirm it sent that line id, text, speaker and portrait to this client's user                                            | Foundry 13 never tells a query handler its sender (Issue#52, Issue#58)                                                                 |
| Where a line's targets come from (amended 2026-11-28)            | the speaking player's client stamps the voiced NPCs it targets on its own message; Foundry's server guarantees the message's author                           | the user-activity broadcast carries a client-supplied user id that Foundry's server does not check, so it cannot be trusted (Issue#59) |
| What the reply check sees                                        | the reply text and the fact ids the model claims, against the package                                                                                         | rules check both; secrets never reach a model                                                                                          |
| Where dialog state lives                                         | backend memory                                                                                                                                                | world documents sync to every client; a restart resetting the scene is acceptable for a proof of concept                               |
| Where the scene package lives (amended 2026-11-29, owner)        | a file on the GM's machine, read by the backend; never a Foundry document                                                                                      | a scene is a game component and AI GM tooling is not part of the VTT; every world document reaches every player (Issue#73)            |
| How a voiced NPC is found in Foundry (amended 2026-11-29, owner) | a Foundry binding the GM assistant holds, used only by the Foundry adapters; the package and the domain name no Foundry id; the module carries Foundry ids only | separation of concerns: the domain is VTT-agnostic and the VTT is an adapter; reverses the `tavern.key` actor flag and the NPC keys stamped on players' messages |

---

## Open Questions

- **Q1** Does a GM-sent user query reach only the named player's client on
  Foundry 13.348, and on a Forge-served page? The first module behavior test
  proves it before anything relies on it.
- **Q2** (from the design's Q3) How a Partial hint stays a hint: the hint is
  prepared in the package beside the fact, so the reply check refuses the
  fact's telltales while the prepared hint passes.

---

## Rejections

- **A separate dialog service process** -- a second long-lived process and port with nothing gained over the backend that holds the bridge.
- **Whispers for private replies** -- measured to reach every client.
- **Chat-message or world-document flags for AI marks, unlocks or memory** -- they travel to every client.
- **The scene package in a journal flag, and NPC keys on actors** (amended 2026-11-29, owner) -- AI GM tooling is not part of the VTT; only VTT data belongs there.
- **MCP tools for GM commands** -- the design gives the GM a panel; an agent surface is a capability it did not grant.
- **An LLM classifier for out-of-character lines** -- the design rejects an AI as checker; out-of-setting terms are a list.
- **Roll recognition in the listener** -- it would put the game-system axis in two modules.
- **Polling chat from the MCP side** -- cost per tick instead of per line.

---

## Related Documents

- [DESIGN.npc-dialog.md](./DESIGN.npc-dialog.md) -- the design this implements
- `docs/arch/` -- no as-built for the backend or module yet
- `packages/mcp-server/src/foundry-connector.ts` -- the message dispatch this extends
- `packages/mcp-server/src/backend.ts` -- the idle shutdown this exempts
- `packages/foundry-module/src/queries.ts` -- the query registration and user-query guard this works beside
