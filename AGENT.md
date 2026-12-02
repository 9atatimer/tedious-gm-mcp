# Agent instructions -- tedious-gm-mcp

What an agent must know before it can work safely in this repo. Global
agent instructions load alongside this file; where they overlap, this file
wins on specificity.

The fleet SDLC -- the sdlc skill and the phase skills it names -- is the
authority on practice and standards here. Where a document or convention
inherited from the fork disagrees (for example `HOWTO.md` or
`ADDING_NEW_SYSTEMS.md`), the SDLC wins. It governs practice, not a file's
language: the Language section below still applies. Inherited code is
brought up to the SDLC when a change needs to touch it.

`AGENT.md` is the one instruction file; `AGENTS.md`, `CLAUDE.md` and
`GEMINI.md` are symlinks to it. Edit `AGENT.md`; never replace a link with a
file.

## What this repo is

Two halves of one product, and they are not both servers:

- `packages/mcp-server` -- Node, stdio, runs next to Claude Desktop.
- `packages/foundry-module` -- runs in the GM's **browser**.

The **module is the client**. It dials out to the server. The server never
dials Foundry. Anything that assumes the server can reach into a running
world is wrong.

The backend is the GM assistant, and the VTT is not part of it (owner,
2026-11-29). A Foundry scene is a game component. AI GM tooling --
scene packages, dialog, cut-scenes, their rules, conditions and state --
lives in the GM assistant and is never written into the Foundry world: no
journal, flag, setting or actor key. Its domain and application layers
name no VTT. They speak to the table through ports in the domain's own
terms. Foundry is reached only through `vtt/foundry` adapters, which hold
the binding of domain nouns to Foundry ids and do the map geometry. The
module relays raw Foundry events and runs raw Foundry commands, and knows
no NPC, fact or rule.

The transport layer (`foundry-connector.ts`, `webrtc-peer.ts`,
`socket-bridge.ts`, `webrtc-connection.ts`) is about 1,766 lines. The
Foundry domain code -- system adapters, tools, `data-access.ts` -- is
about 32,500. Rewrite the former; never the latter.

The module is `tedious-gm-mcp` ("Tedious GM MCP", author `tedious`). It
began as a fork of `Niclasp1501/ninjos-foundry-mcp-legacy`, which is
archived, and takes no upstream changes. Keep the MIT LICENSE and its
Adam Dooley and Niclas Pflug copyright lines intact. `NINJO:` comments in
the source mark code that came from that upstream; leave them.

Never take code from `Niclasp1501/ninjos-foundry-mcp` (14.2609.4 and
later): it is a rewrite under a proprietary licence that forbids
redistribution and copying its code into another project.

The GitHub repo is `9atatimer/tedious-gm-mcp`; it was
`9atatimer/ninjos-foundry-mcp`, and GitHub redirects the old URLs.
`packages/mcp-server/src/identity.test.ts` fails if anything shipped, or
the README, INSTALLATION or DEV-ENVIRONMENT guide, names the old id or
repo, carries Ninjo's logo, or sends a user to Ninjo's site or
repositories.

## The contract nothing compiles

The two halves talk over roughly a hundred bare strings -- query names --
that no compiler checks. Get one wrong and you do not get an error, you
get a silently empty list at runtime.

**Run `npm run pruefen` after any change that touches a query name.**
`pruefen:abfragen` verifies every name the server calls is registered by
the module; `pruefen:version` verifies the five version-bearing files
agree. Both must pass before a commit.

Old spellings stay registered as aliases on purpose (see the comments in
`packages/foundry-module/src/queries.ts`). Do not tidy them away -- they
are what lets a server and a module from different releases keep working.
They cover only the part of a name after the module id: a server from
before the rename to `tedious-gm-mcp` cannot talk to a module from after
it, or the reverse.

**There is no runtime version handshake.** The halves do not refuse each
other on a version mismatch; no such gate exists in either half. Version
agreement is enforced at build time by `pruefen:version` and at runtime by
those aliases. A local dev server does not have to be tag-identical to the
module it talks to.

## Build

```
npm install
npm run build:release      # shared -> server -> bundle -> module
npm run pruefen            # must pass
```

`build:release` order matters; `npm run build` alone does not bundle.

The pre-push hook runs the adherence gate (`scripts/adhere-pre-push.sh`):
each pushed commit is judged against its merge-base with `origin/main` by
the engine pinned in `gate.yml`'s `tools_ref`, and a lowered or not-run
verdict stops the push. Husky installs the hooks on `npm ci`, so run it in
every new worktree before the first push. CI's `adherence` job is the
required gate either way.

The pre-commit hook runs `npx lint-staged`, which runs `prettier --write` on
staged `*.ts`, `*.js`, `*.json` and `*.md` files. After a commit, re-read those
files before editing them again; text copied from before the commit may no
longer match.

## Running the local dev rig

Full clean-slate runbook, including the Claude Desktop wiring and the
verification steps: `docs/DEV-ENVIRONMENT.md`. The essentials:

`npm run table -- <start|stop|restart|status|doctor>` runs the whole table
(Ollama, ComfyUI, Foundry, the backend, the Cloudflare tunnel) from the
gitignored `table.yaml`, and `doctor` checks every port is loopback-only and
that Access stands in front of the tunnel. Runbook: `docs/ops/table.md`.

Foundry ships a macOS `.app`, but for a dev loop run it **headless** --
logs go to stdout and no GUI window is in the way. On a rig nothing else
can reach, run it directly:

```
node "/Applications/Foundry Virtual Tabletop.app/Contents/Resources/app/main.mjs" \
  --dataPath="$HOME/Library/Application Support/FoundryVTT" --noupnp --headless
```

Started that way it listens on every interface ("Foundry: how it binds").
On any machine others can reach, start Foundry with the table tool
instead, which binds it to loopback:

```
npm run table -- start foundry
```

Requires Node 24+ (`release.node_version` in the app's own
`package.json`). Data dir, port and licence come from
`<dataPath>/Config/`.

The app bundle is **ad-hoc signed** -- no Developer ID, no notarization,
so `spctl` rejects it and it will not launch unattended. That is how
Foundry ships it, not a sign of tampering (`codesign --verify --deep
--strict` passes). Either launch it once by hand with right-click -> Open,
or clear `com.apple.quarantine`.

Symlink the built module in so rebuilds are picked up without recopying:

```
ln -sfn "$(pwd)/packages/foundry-module" \
  "$HOME/Library/Application Support/FoundryVTT/Data/modules/tedious-gm-mcp"
```

Driving it from a browser without clicking through the UI:

- Launch a world: `POST /setup` with
  `{"action":"launchWorld","world":"<id>"}`.
- Enable the module: read `core.moduleConfiguration`, set your module id
  true, write it back, reload. Module settings are only registered once
  the module is active, so they cannot be set in the same pass.
- The bridge indicator is `.mcp-status`; its class carries the state
  (`--connected` / `--connecting` / `--disconnected`) and its `title`
  names the peer.

## Do not smoke-test the wrapper with a closing pipe

`printf ... | node dist/index.js` will answer `initialize` and then appear
to hang on everything after it. It is not hanging. EOF on stdin makes the
wrapper run its cleanup and close the backend socket before the reply
arrives, so responses are lost rather than delayed.

Spawn it as a child process and hold stdin open until the last response
has been read. `npm run test:mcp:schema` is the ready-made check that the
tool schemas load.

## The backend is a separate, self-terminating process

The stdio wrapper spawns a detached backend if none is listening, and the
backend exits a configurable interval after the last **wrapper**
disconnects (`FOUNDRY_MCP_IDLE_SHUTDOWN_MS`, default 60000). The timer
counts wrappers only -- it will exit while a Foundry module is still
bridged to it.

Two consequences when working on this repo:

- A rig you verified as healthy can be dead a minute later. Re-check
  before reporting it up, or start the backend with a long
  `FOUNDRY_MCP_IDLE_SHUTDOWN_MS` when it needs to outlive your test.
- Set `FOUNDRY_MCP_CONTROL_PORT` to something other than 31414 to exercise
  a second backend without killing the one currently bridged to a world.
- The backend logs to `$TMPDIR/foundry-mcp-server/mcp-server.log`, not to
  its stdout; stdout carries only the lock line. Read that file to see what
  a run did.

## Ports

- `31414` backend control channel -- unauthenticated, line-delimited
  JSON. Binds `127.0.0.1`, or `FOUNDRY_MCP_CONTROL_HOST` when set; any
  other host exposes tool calls to whoever can reach it. It refuses a
  connection whose first line looks like HTTP, but the check can be
  bypassed (#26).
- `31415` bridge WebSocket -- binds loopback (`127.0.0.1` and `::1`),
  and every interface only when `FOUNDRY_REMOTE_MODE=true`.
- `31416` WebRTC signaling -- the same binding.

Both check the browser's `Origin`. With `FOUNDRY_ALLOWED_ORIGINS` unset,
the first origin seen is remembered and every other refused (task-001);
a rig used from both Forge and `localhost:30000` needs the variable set
to both.

## Connection type: set it explicitly

Set the module's `connectionType` to `websocket`. Do not leave it on
`auto`.

`auto` picks WebRTC whenever the page is HTTPS, and the WebRTC path
hardcodes `iceServers: []` (`webrtc-peer.ts:57`), ignoring every
configured STUN server. Plain `ws://` to a loopback host is legal even
from an HTTPS page -- loopback counts as a trustworthy origin -- and
`socket-bridge.ts` implements exactly that carve-out deliberately. So
websocket mode is both simpler and the only one that reliably works, on
Forge and locally alike.

## Forge-hosted worlds

Forge has no modules directory you can write to, so there is no symlink
loop there. The iteration path is a release:

- Tag `v<version>-beta<n>`. `release-modul.yml` builds, zips and attaches
  `module.json` + `module.zip` to a GitHub release, and the catalog
  submission step is gated on `!contains(ref_name, 'beta')` so a beta tag
  never reaches the Foundry registry.
- Install in Forge from that release's `module.json` URL.

The topology is unchanged from local: the browser and the MCP server are
both on the GM's machine, and the module dials `ws://localhost:31415` from
a page served over HTTPS.

**The two halves ship on different clocks.** A server fix is live as soon
as the local backend is rebuilt and restarted. A module fix is not live on
Forge until a release is cut _and_ installed there -- the live game keeps
running the old module code. On 2026-09-12 the fix for #3 (generated maps
auto-activating) was committed and tested while the Forge game still ran
14.2609.5, so the next generated map still yanked every player onto it.
When a fix lives in `packages/foundry-module`, say it is not live yet and
work around it in the running game until the release is installed.

## The GM browser: the repo's own, never the human's main Chrome

The local game is driven from the Brave that tds-utils `cdp` runs on this
repo's profile, `.cdp/brave/profile` in the shared clone, with DevTools on
`127.0.0.1:9322` (the cdp-browser skill). Start it with `cdp up brave`
from the shared clone: `cdp` keeps the profile in the repo it runs in, so
from a worktree it opens a new, logged-out profile. The GM opens
`http://localhost:30001`; `foundry.isleofmist.net` is the players' URL.
A backend the table tool starts allows both origins
(`scripts/table/config.mjs`); one started by hand allows what its
`FOUNDRY_ALLOWED_ORIGINS` names. The GM signs in as the user `.env` names
in `FOUNDRY_LOCAL_GM_USER`; where its password belongs is Issue#107.

The Forge game, `https://forge-vtt.com/game/tds-mainland`, is driven from
the debug Chrome profile `~/.cache/chrome-devtools-mcp/chrome-profile`
through the `chrome-devtools` MCP, until task-053 makes `mainland`
self-contained and the subscription is dropped.

- Never quit, restart, or attach to the human's everyday Google Chrome
  (`chrome-attached`, `claude-in-chrome`, `osascript quit`). It holds
  their personal session and is not this project's browser.
- To confirm which browser holds the port:
  `lsof -nP -iTCP:9322 -sTCP:LISTEN`, then that pid's `--user-data-dir`
  must be `<shared clone>/.cdp/brave/profile`.
- A tab left open across a Foundry restart is dead (seen 2026-11-29:
  `game.users` was undefined there, and another tab showed "Critical
  Failure!"). Close it
  and sign in again from `/join`, so that only one GM client is bridged.
- "Restart the browser so I can sign in" means: open the GM browser at
  the game URL, then wait for the human to sign in before running the
  foundry-mcp preflight.

## Tech radar

Before adding a dependency, service or model, read `docs/TECH_RADAR.md`.
Only its Adopt and Trial rings may be introduced; add the new row there in
the same change.

## Foundry: what a client can trust

Measured on Foundry 13.348. Design module code against these:

- Every document and every whisper reaches every client; permissions only
  hide them in the UI. To reach one client only, send a user query to that
  user.
- A query handler is called as `handler(queryData, {timeout})` and is never
  told its sender. A handler in `CONFIG.queries` must refuse any call it
  cannot authorize from `queryData` alone.
- `userActivity` (targets, viewed scene) carries a user id the client
  supplies, unchecked. Take who targets what from data a player stamps on
  their own chat message; the server enforces a message's author.
- A client resolves another user's targets only on the scene it views.

## Foundry: how it binds

Foundry 13 has no option that binds it to loopback. Its server calls
`listen(port, "0.0.0.0" | "::")` or `listen(port)`, all wildcards, and a
`listenAddress` key in `options.json` is never read (#79). Any rig
reachable from a network runs Foundry through the table tool, whose Node
preload (`scripts/table/loopback.mjs`) binds it to loopback.

Before a doc, a check or a tool tells someone to set an option, set it
on the rig and observe the effect. The doctor once told the GM to set
`listenAddress` because the key sat in `options.json`; Foundry never reads
it, and the LAN could still reach Foundry around Access (#79).

## Live tests write into the campaign

The rig's world `mainland` is the real campaign. Before a live test ends,
delete exactly the chat messages and documents it created, and tell the
human which. Deleting is the default. Only when the owner asks to keep
them, delete nothing: export the chat, the scenes and the backend log
yourself to `<campaign>/sessions/<date>/` in the campaign tree, which is
`../campaigns/` beside the main clone (outside this repo; commit none of it
here). The permission classifier
refuses a bulk chat deletion run by an agent. Write the deletion as a
script and hand the owner one `!` line.

Restore every world state a test changes, not only what it created:

- Players see the active scene, so a test with player clients means
  activating the test scene. That pulls every player onto it. Record the
  active scene first, and activate it again at the end.
- Note whether the game was paused, and leave it as it was.
- Monk's TokenBar is set to "combat turn" movement in `mainland`. It stops
  players moving outside combat, with only a notification. A test of player
  movement records `monks-tokenbar.movement`, sets it to `free`, and
  restores the recorded value afterwards.

Animated token moves can fail silently: `TokenDocument#update({x, y},
{animate: true})` and `TokenDocument#move` return success while the token
stays put, for the GM as well as players. The cause is open in #68. An
instant move (`animate: false`) applied for the GM, though a long one by a
player stopped part way. Read the token's position after every move a test
depends on, and read it a second later: a read straight after the awaited
`update` can still return the old position.

A token can refuse every move, instant ones by the GM included: `update`
returns `undefined`, with no hook, lock or region in the way. Replace it
with a fresh copy (`toObject()` without `_movementHistory`) and delete the
old one. If a combat had limited the player's movement, deleting the combat
is not enough: the combat tracker must also be closed before the player can
move. Evidence is on #68.

## Running a table as the GM agent

Rules for running a table as the agent. An issue number names the open fix;
drop the workaround when it lands.

- **No player activity reaches the agent** (#86). Nothing tells the agent
  that a player wrote or moved, so a player waits until a human prompts it.
  Arm a watch before play: a background command that attaches over CDP to
  the game tab in the GM browser (see "The GM browser"), registers
  `createChatMessage` and `updateToken` hooks that skip the GM's own
  changes, and exits on the first event. Re-arm it after every
  event from the id of the last player message read, and report messages
  after that id first, so a message posted between two watches is not lost.
  A token update with an unchanged position is a player picking the token
  up; it is not a move.
- **Read dialog outcomes in the backend log, not in the GM's notices.** The
  notices are permanent toasts, newest first, and after a while new ones
  stop appearing (#103). The log is `$TMPDIR/foundry-mcp-server/mcp-server.log`.
  `Dialog line handled` gives `outcome`: `reply`, `deflection` (the reply
  check replaced the model's reply, or the model gave no usable reply) or
  `none` (nobody addressed, or the NPC is silenced or taken back). A line
  whose handling threw logs `Dialog line failed` instead.
  `Dialog roll handled` gives `tiers` per fact: `null` means the roll was
  not a check on a voiced NPC, and `{}` means a check that judged no fact.
- **Private NPC lines never reach the player** (#94). They show only in the
  GM's own chat log, marked "privately to <character>". Until #94 is fixed,
  send each one to the player as a whisper from the NPC.
- **A deflection on an ordinary question is a check fault first.** A
  banned word of three or more letters also matches a word that starts
  with it and adds up to four letters ("car" matches "carved", #93); in a
  phrase, only the last word does. So an NPC deflects questions its public
  facts answer. Test the package's own facts against its out-of-setting list
  before play.
- **Chat bubbles need `chatBubble: true`** in the options of
  `ChatMessage.create` (#91). A message style alone draws nothing.
- **Frame every scene before play** (#88): one read-aloud message with
  where and when, the premise, how it relates to the last scene, the layout
  with each place pinged (`canvas.ping`), and a hook. A player knows only
  the setting the GM states.
- **The player acts; the GM describes** (#90). Answer a question and hand
  back. Resolve an action only as far as the player declared it, and
  confirm a hedged one ("I grab? the handle?") before resolving it.
- **Read the evidence before you explain a fault.** Before you tell the
  owner or a player why something failed, read what settles it: the
  backend log, the code path, the player's screen. A plausible mechanism is
  not a cause.
- **Verify a live fix on the next real event before calling it done.**
- **A ruling on the game is the owner's.** Unlocking a fact, revealing a
  secret or ending a scene changes the campaign's story. Until the owner
  settles which rulings an agent may make alone (`TODO_PLAN.md`, Lessons
  Learned), propose every one and wait for the answer, even when told to
  run the table.
- **When a player is stuck, say why in play.** A roll that can do nothing
  (an NPC with only secrets, a locked retry) gives no sign (#98), so the
  player rolls again. Give the reason, in the fiction or out of character.

## Language

Script names, workflow files and many code comments are German
(`pruefen` = verify, `abfragen` = queries, `ursprung` = origin/upstream).
Docs under `docs/` are mixed. Match the surrounding language when editing;
do not translate a file wholesale as a side effect of another change.

## Infrastructure

The fleet's infrastructure-as-code lives in the private infra repo
[tds-internal](https://github.com/9atatimer/tds-internal) under
`ops/terraform/`; its `docs/policy/{INFRASTRUCTURE,TERRAFORM,CREDENTIALS}.md`
are the rules and win over anything here.

This repo owns no long-lived cloud resource. It ships releases only: the
MCP server, the Foundry module and the installer, built by
`build-complete-release.yml` and published by `release-modul.yml` to GitHub
Releases and the Foundry package catalog. The Foundry worlds it talks to
are hosted elsewhere and are not provisioned from here.

Secrets this repo's workflows read, names only (registry: tds-internal
`ops/credentials/REGISTRY.md`): `PACKAGE_TOKEN` (`release-modul.yml`, the
Foundry package catalog submission; the step is skipped with a warning when
it is unset).

Load the shared `iac` skill if a task ever needs a cloud resource, or adds
or changes a GitHub secret; a resource then goes in tds-internal, not here.

## Landing via tedium

PRs to `main` land through the tedium merge bot (`tedium.toml`); the
Landing ruleset that requires `gate` is tds-internal
`ops/terraform/github`.

- `gate` (`.github/workflows/gate.yml`) is the one required check, on
  the PR head and on the staging commit tedium builds on `tedium/merge`.
  A new suite goes into its `needs`, never behind a `paths:` filter.
- Comment `/land` on a green, reviewed PR; the `hold` label keeps a PR
  out of the queue. `tedium/merge` and `tedium/try` are the bot's
  branches, never worked on.
- A tedium landing does not close the issues a PR names; close them by
  hand.
- Confirm a landing by its tree, not its commit messages: the PR head is
  an ancestor of `origin/main`, and
  `git diff --stat <PR head> origin/main -- <paths the PR changed>` is
  empty (other PRs may have landed since). A PR that changes
  a workflow file lands as two commits titled `Merge #N`: the merge, then a
  single-parent commit carrying the `.github/workflows/` change (PR#75). A
  PR the owner merges by hand lands as `Merge pull request #N`.

## .claude/settings.local.json is local only

It is gitignored. Before the legacy merge it was committed with the
upstream author's Windows allowlist (`Bash(sudo:*)`, `Bash(powershell:*)`,
`D:\Projects\...`). A checkout that had edited it locally keeps that
file after updating, allowlist and all; check and clean it by hand.
