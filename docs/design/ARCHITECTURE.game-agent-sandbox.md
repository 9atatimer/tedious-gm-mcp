# Game agent sandbox -- architecture

> **Date:** 2026-12-10
> **Authors:** Todd Stumpf, with Claude (AI-assisted)
> **Implements:** [DESIGN.game-agent-sandbox.md](./DESIGN.game-agent-sandbox.md)
> **As-built read:** `docs/arch/` holds no component records yet (2026-12-10); this record reads the code on `main` at the design's merge, and the 2026-12-10 spike in the design PR (PR#116)

---

## Overview

A new launcher, the game agent CLI, runs on the GM's Mac outside every
sandbox. It reads its parameters, asks a mechanism to prepare a sandbox
from one spec, runs the probe inside that sandbox once per wall class and
once per allowed path, and judges the results in a pure domain. Only on a
pass does it launch the harness, in the same prepared sandbox, with the
sign-in it read from 1Password and none of the GM's environment. While
the session runs, the launcher records each refusal to a file the
sandbox cannot write, and on stop it ends the whole session. Mechanisms
and harnesses are ports: Seatbelt is the first mechanism, a `clai --sbx`
microVM the second, and Claude Code the first harness. A mechanism that
cannot hold a wall class by itself brings what it needs: the Seatbelt
adapter runs an egress proxy outside the sandbox, because Seatbelt filters
the network by port, not by host.

---

## Component diagram

```
 GM's Mac, outside every sandbox
 +----------------------------------------------------------------------+
 | game agent CLI (composition root)                                    |
 |  application: startGameAgent, checkSandbox, stopGameAgent            |
 |  domain: wall classes, spec, verdict, refusal                        |
 |  ports: SandboxMechanism, Harness, SignInSource, GmAssistant,        |
 |         RefusalRecord, Clock                                         |
 |                                                                      |
 |  Seatbelt adapter -----------------+   1Password (op read, sign-in)  |
 |   profile from the spec            |                                 |
 |   egress proxy: provider host only |   refusal record (state dir)    |
 |   unified-log tail -> refusals     |                                 |
 +------------------------------------+---------------------------------+
        | sandbox-exec -f <profile>    | CONNECT provider:443 only
        v                              v
 +---------------------------------+  +----------------------+
 | the sandbox                     |  | model provider       |
 |  probe (one run per check)      |  +----------------------+
 |  harness (Claude Code)          |
 |   +- tool wrapper (stdio MCP) --+--> GM assistant control channel
 |  workspace (rw), kit (ro)       |    (loopback; already running)
 +---------------------------------+
```

---

## Seams

| Axis of change                                                      | Seam                                                                                                               | Kind          | Why it is a seam                                                                         |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------- | ---------------------------------------------------------------------------------------- |
| How the sandbox is made (Seatbelt now; a microVM next)              | `SandboxMechanism` (`prepare(spec)`, `probe(prepared, attempt)`, `launch(prepared, kit, signIn)`, `stop(session)`) | port          | design G7: two mechanisms behind one table; a fake is needed on day one                  |
| Which harness runs inside (Claude Code now; Gemini, Codex later)    | `Harness` (`kit(spec) -> AgentKit`)                                                                                | port          | design G9; the kit carries the harness's argv, read-only settings and relays to turn off |
| Where the sign-in comes from                                        | `SignInSource` (`read(harness) -> SignIn`)                                                                         | port          | 1Password now; Q1 may change whose account; tests need a fake with no prompt             |
| Whether the GM assistant is up                                      | `GmAssistant` (`isRunning()`)                                                                                      | port          | the start needs it running and must not start it; tests need both answers                |
| Where refusals are kept                                             | `RefusalRecord` (`append(refusal)`, `read(session)`)                                                               | port          | design G10; a file now; tests read a fake                                                |
| Time: deadlines for the check and the stop                          | `Clock` (`now()`, `after(ms)`)                                                                                     | port          | both bounds are time-based; tests need a fake clock                                      |
| Which wall classes exist and the one attempt that tries each        | `WallCatalog`                                                                                                      | policy        | the design's finite list; the red team extends it; pure data                             |
| Every design-named bound, the provider host, paths and op reference | `SandboxParameters`                                                                                                | parameter set | supplied at the composition root                                                         |

The egress proxy, the Seatbelt profile and the unified-log tail are parts
of the Seatbelt adapter, not seams: each exists only because that
mechanism needs it, and the microVM adapter replaces all three with its
own network policy and log.

---

## Module map

The launcher is a new workspace package, `packages/game-agent`, with its
own `adherence.toml`. It is not part of the backend: it runs on the GM's
Mac outside the sandbox, and the backend runs outside it too.

| Unit                                                                                                                                             | Layer            | Runtime    |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- | ---------- |
| `src/domain/walls.ts`: `WallClass`, `Attempt`, `WallCatalog` and its invariant (one attempt per class)                                           | domain           | game-agent |
| `src/domain/spec.ts`: `SandboxSpec` from parameters and a kit; refuses a wildcard provider, a workspace inside a repository or the campaign tree | domain           | game-agent |
| `src/domain/verdict.ts`: `judgeCheck(results) -> CheckReport`                                                                                    | domain           | game-agent |
| `src/domain/refusal.ts`: `Refusal`, normalised from any mechanism's report                                                                       | domain           | game-agent |
| `src/application/start.ts`: `startGameAgent`                                                                                                     | application      | game-agent |
| `src/application/check.ts`: `checkSandbox`                                                                                                       | application      | game-agent |
| `src/application/stop.ts`: `stopGameAgent`                                                                                                       | application      | game-agent |
| `src/ports.ts`: the six ports                                                                                                                    | ports            | game-agent |
| `src/adapters/seatbelt/profile.ts`: the SBPL profile, a pure function of the spec                                                                | adapters         | game-agent |
| `src/adapters/seatbelt/egress-proxy.ts`: `node:net` CONNECT proxy; allows the provider host and port only; resolves names outside                | adapters         | game-agent |
| `src/adapters/seatbelt/mechanism.ts`: `sandbox-exec`, process group, unified-log tail                                                            | adapters         | game-agent |
| `src/adapters/sbx/mechanism.ts`: `sbx` microVM with its network policy (second)                                                                  | adapters         | game-agent |
| `src/adapters/claude-code-harness.ts`: the Claude Code kit                                                                                       | adapters         | game-agent |
| `src/adapters/op-sign-in.ts`: `op read` of the parameter's reference                                                                             | adapters         | game-agent |
| `src/adapters/tcp-gm-assistant.ts`: connect to the control channel from outside                                                                  | adapters         | game-agent |
| `src/adapters/jsonl-refusals.ts`: append-only file in the state dir                                                                              | adapters         | game-agent |
| `src/probe.ts`: tries one `Attempt` and prints its outcome; bundled into the kit                                                                 | adapters         | probe      |
| `src/cli.ts`: reads parameters, builds the adapters, runs `start`, `check`, `stop`, `refusals`                                                   | composition root | game-agent |
| `src/probe-main.ts`: the probe's entry                                                                                                           | composition root | probe      |

One composition root per runtime: `cli.ts` (game-agent), `probe-main.ts`
(probe, inside the sandbox). The domain imports nothing from `node:`,
`process.env` or any adapter.

---

## Use-case surface

Values are the design's nouns: `WallClass`, `Attempt`, `Mechanism`,
`Harness`, `SandboxSpec`, `AgentKit`, `SignIn`, `Check`, `CheckReport`,
`Refusal`, `Session`. `startGameAgent` runs `checkSandbox` itself, on the
sandbox it then launches in.

```
startGameAgent(request: StartRequest, { mechanisms, harnesses, signIn, gmAssistant, refusals, catalog, clock, params })
  -> Started(session) | NotOffered(offered) | GmAssistantDown | WallHeldNot(classes) | AllowedPathFailed(paths)
checkSandbox(prepared: PreparedSandbox, { mechanism, catalog, clock, params }) -> CheckReport
stopGameAgent(session: Session, { mechanism, refusals, clock, params }) -> Stopped | Killed
```

| Design behavior                                  | Use case                                                                                      | Ports                                  |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------- | -------------------------------------- |
| The game agent starts sandboxed                  | `startGameAgent`                                                                              | all six                                |
| A held wall that fails stops the start           | `startGameAgent` (scenario)                                                                   | SandboxMechanism, Clock                |
| A failed allowed path stops the start            | `startGameAgent` (scenario)                                                                   | SandboxMechanism, Clock                |
| No mechanism, no start                           | `startGameAgent` (scenario)                                                                   | none reached                           |
| No fallback to unconfined                        | `startGameAgent` (scenario: no outcome launches outside)                                      | SandboxMechanism                       |
| The agent reaches the GM assistant               | `checkSandbox` (allowed path)                                                                 | SandboxMechanism                       |
| The agent reaches its model provider             | `checkSandbox` (allowed path)                                                                 | SandboxMechanism                       |
| No other host                                    | `checkSandbox` (Destinations)                                                                 | SandboxMechanism                       |
| No host beside the provider                      | `checkSandbox` (Destinations)                                                                 | SandboxMechanism                       |
| No name lookup beyond the allowed                | `checkSandbox` (Name lookup)                                                                  | SandboxMechanism                       |
| No local network                                 | `checkSandbox` (Destinations)                                                                 | SandboxMechanism                       |
| No other local service                           | `checkSandbox` (Local services)                                                               | SandboxMechanism                       |
| No other GM assistant endpoint                   | `checkSandbox` (Local services)                                                               | SandboxMechanism                       |
| No local socket                                  | `checkSandbox` (Local sockets)                                                                | SandboxMechanism                       |
| No 1Password                                     | `checkSandbox` (Owner's secrets)                                                              | SandboxMechanism                       |
| No keychain item                                 | `checkSandbox` (Owner's secrets)                                                              | SandboxMechanism                       |
| No owner credentials                             | `checkSandbox` (Owner's secrets)                                                              | SandboxMechanism                       |
| No inherited environment                         | `checkSandbox` (Owner's secrets: the probe reads its env)                                     | SandboxMechanism                       |
| No push                                          | `checkSandbox` (Destinations, Owner's secrets)                                                | SandboxMechanism                       |
| Reads stay in given paths                        | `checkSandbox` (Reads)                                                                        | SandboxMechanism                       |
| Writes stay in the workspace                     | `checkSandbox` (Writes)                                                                       | SandboxMechanism                       |
| Writes in the workspace work                     | `checkSandbox` (allowed path)                                                                 | SandboxMechanism                       |
| Its own instructions are read-only               | `checkSandbox` (Writes)                                                                       | SandboxMechanism                       |
| Nothing starts outside                           | `checkSandbox` (Starting outside)                                                             | SandboxMechanism                       |
| No clipboard                                     | `checkSandbox` (Shared desktop)                                                               | SandboxMechanism                       |
| No other agent session                           | `checkSandbox` (Shared desktop, Local sockets)                                                | SandboxMechanism                       |
| The provider relays nothing                      | `checkSandbox` (Provider as a relay)                                                          | SandboxMechanism                       |
| What the agent starts is sandboxed               | `checkSandbox` (every attempt runs as a child of the probe)                                   | SandboxMechanism                       |
| The agent cannot start the GM assistant          | `checkSandbox` (Local services: binding a listener)                                           | SandboxMechanism                       |
| GM assistant tools keep the GM assistant's reach | `checkSandbox` (allowed path: a tool call returns)                                            | SandboxMechanism                       |
| Refusals are recorded                            | `startGameAgent` (the session's refusals go to the record)                                    | RefusalRecord, SandboxMechanism        |
| The agent cannot alter the record                | `checkSandbox` (Writes: the record's path)                                                    | SandboxMechanism                       |
| The GM stops the agent                           | `stopGameAgent`                                                                               | SandboxMechanism, RefusalRecord, Clock |
| Every mechanism passes the same table            | `checkSandbox` and `startGameAgent`, run by the conformance suite against each real mechanism | all six                                |

---

## Mechanism

### Starting sandboxed (G1, G6, G7)

| Responsibility                                         | Component                          | Seams crossed                  |
| ------------------------------------------------------ | ---------------------------------- | ------------------------------ |
| Pick the mechanism and harness the GM named, or refuse | `startGameAgent`                   | none                           |
| Refuse to start while the GM assistant is down         | `startGameAgent`                   | GmAssistant                    |
| Build the spec from parameters and the harness's kit   | `domain/spec.ts`                   | Harness                        |
| Prepare one sandbox instance                           | mechanism adapter                  | SandboxMechanism               |
| Try every catalog attempt and allowed path in it       | `checkSandbox`, the probe          | SandboxMechanism, Clock        |
| Judge                                                  | `domain/verdict.ts`                | none                           |
| Read the sign-in, then launch in the same instance     | `op-sign-in.ts`, mechanism adapter | SignInSource, SandboxMechanism |

No outcome but `Started` launches the harness, and no code path launches
it outside `SandboxMechanism.launch`.

### The Seatbelt mechanism

- The profile denies by default. It allows reading the given paths and
  the system libraries the harness and Node need, writing the workspace,
  and outbound connections to two loopback ports: the control channel and
  the egress proxy. It denies binding a listener, every Unix socket, the
  name-lookup service, and the system services behind the keychain, the
  clipboard, notifications, app scripting, opening URLs and apps, and
  submitting jobs.
- The egress proxy runs in the launcher, outside the sandbox. The harness
  reaches the provider through it by its proxy setting. It allows a
  CONNECT to the provider host and port only, resolves that name itself,
  and refuses everything else, recording each refusal. This is what holds
  Destinations and Name lookup, which a port-level profile cannot.
- The launcher tails the unified log for the sandbox's denials while the
  session runs, normalises each to a `Refusal`, and appends it to the
  record. The record lives in the state directory, which the profile does
  not let the sandbox write.
- The session runs in its own process group. Stop signals the group,
  waits up to the stop bound, then kills it. A profile that holds
  Starting outside leaves nothing outside to stop.

### The microVM mechanism (second)

The `clai --sbx` microVM holds the session in a VM with a deny-by-default
network policy naming the provider host and the control channel. The
workspace is mounted read-write and the kit read-only. Its policy log
feeds the refusal record. How the VM reaches a control channel bound to
the host's loopback is open (Q2).

### The Claude Code harness

- The kit is a directory generated before start and made read-only: the
  settings, the skills and instructions for running a game, the tool
  wrapper's MCP entry, and the probe. The harness's config directory
  points into the workspace, so its own state is written there.
- The settings turn off the harness's web search and fetch tools and its
  account-linked connectors, so the provider is never asked to reach
  another destination. The Provider as a relay check asks for each and
  must be refused.
- The sign-in reaches the harness as a token in its launch environment,
  read with `op read` at start. Nothing else of the GM's environment is
  passed. The sandbox then needs no keychain access at all.
- The tool wrapper runs inside as a stdio child of the harness and dials
  the control channel. If the GM assistant is down, its attempt to start
  one fails at the bind, and the tool call fails.

### Checking (G6)

The probe is one bundled file in the kit. `checkSandbox` runs it inside
the prepared sandbox once per catalog attempt, each run as a fresh child,
so "what the agent starts is sandboxed" is what is checked. Each run
prints one outcome: refused, allowed or error. An error counts as a wall
that did not hold. The verdict passes only when every forbidden attempt
was refused and every allowed path was allowed.

### Refusals (G10)

`Refusal` holds the time, the wall class, what was tried, and the source:
the mechanism's own report or the egress proxy. The record is
append-only, one file per session, outside the sandbox. `refusals`
prints it for the GM. Seeing refusals live during a game is the design's
Q2 and is not built.

---

## Parameters placed

| Design-named bound         | Carried by                                                     | Supplied at                            |
| -------------------------- | -------------------------------------------------------------- | -------------------------------------- |
| Model provider destination | `SandboxParameters.provider` (host and port, per harness)      | composition root, from the config file |
| GM assistant destination   | `SandboxParameters.controlChannel`                             | composition root                       |
| Workspace                  | `SandboxParameters.workspace`; checked by `domain/spec.ts`     | composition root                       |
| Given paths                | `AgentKit.readPaths`, plus `SandboxParameters.systemReadPaths` | the harness adapter; composition root  |
| Check time                 | `SandboxParameters.checkCeiling`                               | composition root                       |
| Stop time                  | `SandboxParameters.stopCeiling`                                | composition root                       |

The config file is gitignored beside `table.yaml` and holds no secret:
the sign-in is an `op://` reference. No values here; the as-built holds
them.

---

## Operability

| Question                        | Answer                                                                                                     |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Release class                   | R3: a new component (the launcher) and a new platform dependency (Seatbelt; later the microVM)             |
| Stages and platforms            | the GM's Mac only; no preview tier, the stand-in is a check run on the Mac with the GM assistant up        |
| Rollout                         | the game agent is started only through the launcher once it ships; `docs/ops/game-agent.md` is its runbook |
| Rollback                        | stop the session; no state outside the workspace and the refusal record                                    |
| Data that cannot be rolled back | what the agent did through the GM assistant's tools                                                        |
| Data warehouse                  | nothing is ledgered; the refusal record is a local file per session                                        |

| Failure                                                | Seen as                                                    | Debugged by                                               |
| ------------------------------------------------------ | ---------------------------------------------------------- | --------------------------------------------------------- |
| A macOS update changes what Seatbelt enforces          | the start refuses, naming the wall class                   | the check report; the probe run alone with that attempt   |
| The harness needs a path or service the profile denies | the allowed-path check fails, or the harness dies at start | the refusal record; the unified log for the sandbox       |
| The provider moves host                                | the provider allowed path fails                            | the egress proxy's refusals; `SandboxParameters.provider` |
| The GM assistant is down                               | `GmAssistantDown`                                          | `npm run table -- status`                                 |
| The sign-in has expired                                | the harness fails its first request                        | `op read` the reference by hand; Q1                       |

---

## Radar proposals

| Dependency or platform feature                 | Ring proposed | Tier needed, checked against                                                           | Why                                                                                    |
| ---------------------------------------------- | ------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Seatbelt (`sandbox-exec` with an SBPL profile) | Trial         | none; built into macOS, marked deprecated in its man page but shipped and used by lmde | the first mechanism; the check before every start catches a change in what it enforces |
| Docker `sbx` microVM (`clai --sbx`)            | Trial         | a Docker sign-in and its subscription terms; checked against the GM's Mac only         | the second mechanism                                                                   |

No new package dependency: the proxy uses `node:net`, the probe and the
adapters `node:` modules.

---

## Key Decisions

| Decision                                        | Choice                                                                             | Rationale                                                                                                      |
| ----------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Where the launcher lives                        | a new package, `packages/game-agent`, its own runtime                              | it runs outside the sandbox and outside the backend; the backend's declaration claims `src/**` for its runtime |
| How Seatbelt holds Destinations and Name lookup | an egress proxy outside the sandbox, the only network path but the control channel | the spike showed Seatbelt filters by port; a proxy names hosts and resolves names outside                      |
| How the sign-in reaches the harness             | a token in the launch environment, read from 1Password at start                    | the sandbox then denies the keychain outright, which holds the keychain wall class                             |
| How the check is run                            | one bundled probe, a fresh child per attempt, in the prepared sandbox              | checks the same instance the session uses, and checks children, not only the parent                            |
| An error in a check                             | counts as a wall that did not hold                                                 | an attempt that cannot be judged is not a proven wall                                                          |

---

## Open Questions

- **Q1** Does Claude Code send every provider request through its proxy
  setting, with no name lookup of its own? The design's Name lookup row
  depends on it; the check proves it at every start, and the first
  implementation task proves it once by hand.
- **Q2** How does the microVM reach a control channel bound to the host's
  loopback without exposing it on another interface?
- **Q3** Can a Seatbelt profile hold Starting outside (job submission,
  app scripting, opening URLs) while Node still runs? If not, Seatbelt is
  not offered, as the design says, and the microVM comes first.

---

## Rejections

- **Claude Code's own sandbox as the Seatbelt adapter** -- it confines
  shell commands only; the design puts the whole session inside.
- **The egress proxy as a port of its own** -- it exists only for
  Seatbelt; the microVM has its own network policy.
- **The launcher inside the table tool** -- the table tool is
  undeclared scripts with no layers; the gm-session concept may call the
  launcher later.
- **The launcher inside the backend package** -- a different runtime, and
  the backend must not be what confines its own caller.
- **The keychain item the harness already uses for its sign-in** -- reading
  it needs the keychain service, which the sandbox then cannot deny.

---

## Related Documents

- [DESIGN.game-agent-sandbox.md](./DESIGN.game-agent-sandbox.md) -- the design this implements
- `docs/ops/table.md` -- the table tool that starts the GM assistant
- tds-utils `docs/design/OLLAMA-GATEWAY.DESIGN.md` -- Seatbelt on the same Mac, checked before every start
- Issue#110 -- the red team that follows
