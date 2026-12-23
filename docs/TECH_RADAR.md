# Tech radar -- tedious-gm-mcp

This repository's concrete radar. It shadows the fleet's default rings (the
tech-radar skill) where they differ; anything not listed here falls back to
the fleet's rings. Consult it before adding any dependency, service or model:
only Adopt and Trial may be introduced, and a technology not listed is
proposed in the design or PR and added here in the same change.

A row is a mechanism, so it lives at an edge: behind a port, configured at the
composition root, never imported by domain code.

## Adopt

| Category         | Technology                                      | Notes                                                                                   |
| ---------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------- |
| Language         | TypeScript (strict)                             | Every package.                                                                          |
| Runtime          | Node.js 20 and 24                               | CI runs both.                                                                           |
| Workspaces       | npm workspaces                                  | `packages/*` and `shared/`.                                                             |
| Tests            | Vitest                                          | Fakes behind ports; no wall-clock sleeps.                                               |
| Format           | Prettier                                        | Run by the pre-commit hook.                                                             |
| Lint             | ESLint with typescript-eslint                   |                                                                                         |
| Hooks            | husky + lint-staged                             |                                                                                         |
| Bundling         | esbuild                                         | The backend bundle.                                                                     |
| Validation       | zod                                             | At input boundaries.                                                                    |
| YAML             | yaml (eemeli/yaml)                              | Parses the gitignored `table.yaml` in `scripts/table`; was already in the lockfile.     |
| MCP              | @modelcontextprotocol/sdk                       | The MCP server surface.                                                                 |
| Bridge transport | ws                                              | Backend <-> module WebSocket.                                                           |
| Logging          | winston                                         | The backend's logger; never hand-roll one.                                              |
| VTT              | Foundry VTT 13                                  | The supported VTT; behind the module adapter and the bridge.                            |
| VTT types        | @league-of-foundry-developers/foundry-vtt-types |                                                                                         |
| Game system      | dnd5e (Foundry system)                          | The first `GameSystem` adapter; others are new adapters, not core changes.              |
| Local LLM        | Ollama, through the OpenAI-compatible adapter   | The default NPC voice on the GM's machine.                                              |
| LLM access       | OpenAI-compatible endpoints                     | One adapter (`openai-compat-model.ts`); endpoint, model id and key are edge parameters. |
| HTTP server      | node:http (built in)                            | The loopback GM console; no web framework.                                              |
| Secrets          | 1Password, injected with `op run` / `op read`   | Never a file, never committed.                                                          |
| CI               | GitHub Actions                                  | `gate.yml` is the one required check; tedium lands behind it.                           |
| Hygiene          | knip, madge                                     | Dead code and import cycles.                                                            |

## Trial

| Category           | Technology                                           | Notes                                                                                                                                                                                   |
| ------------------ | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LLM provider       | OpenRouter, through the OpenAI-compatible adapter    | For NPC voices only. Free tiers cap requests per day; plan a session's volume against the cap.                                                                                          |
| NPC voice model    | baidu/ernie-5.5-flash-preview:free (OpenRouter)      | NPC dialog only, owner's ruling 2026-11-28. Never for coding (see Verboten).                                                                                                            |
| Image generation   | ComfyUI (local), with FLUX.1-schnell and SDXL graphs | Battlemaps and art; see the foundry-battlemap skill.                                                                                                                                    |
| Architecture gate  | tds-utils adherence suite (`adhere`)                 | Declared per package; CI adoption is task-049.                                                                                                                                          |
| WebRTC transport   | werift                                               | The module's optional WebRTC path; websocket is the default.                                                                                                                            |
| Foundry world data | classic-level                                        | Reading Foundry's LevelDB stores.                                                                                                                                                       |
| Language (tools)   | Python 3.12, uv                                      | `packages/battlemap-curator` and `packages/battlemap-manifest` only; never domain code the TypeScript packages share.                                                                   |
| Ignore patterns    | pathspec (Python)                                    | `battlemap-manifest`'s `manifest.ignore`: real `.gitignore` rules, in its adapter only.                                                                                                 |
| Arrays             | numpy                                                | The curator's grid maths. The one row domain code may import: in-memory arrays, no I/O; curator only.                                                                                   |
| Images             | Pillow                                               | The curator's thumbnails, EXIF and colour profiles.                                                                                                                                     |
| Image I/O          | opencv-python-headless                               | The curator's full-size load and save.                                                                                                                                                  |
| Inpainting         | torch with LaMa (big-lama, sha256-pinned)            | The curator's de-grid fill, local (MPS on the GM's Mac, CPU in CI).                                                                                                                     |
| Vision model       | MTPLX serving Qwen4-35B-A3B                          | Image classification only (battlemap-curator); never for code or an agent that writes, reviews or runs code (see Verboten). About 35 GB resident: one large model on the Mac at a time. |

## Hold

| Category      | Technology    | Notes                                                                                                  |
| ------------- | ------------- | ------------------------------------------------------------------------------------------------------ |
| HTTP client   | axios         | Inherited; use `fetch` in new code.                                                                    |
| Config        | dotenv        | Inherited; never for secrets (1Password). New config is an explicit parameter at the composition root. |
| Platform      | Windows       | Struck by the owner (2026-11-27); no Windows builds, installers or fixes until someone asks.           |
| Windows DPAPI | @primno/dpapi | Windows-only; follows the platform.                                                                    |

## Verboten

| Technology / Pattern                                                                                                                                        | Why                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chinese-origin language models (Baidu ERNIE, Qwen, DeepSeek, GLM/Z.ai, Kimi/Moonshot and kin) for coding, or in any agent that writes, reviews or runs code | Owner's ruling 2026-11-28. Supply-chain and trust risk where a model's output becomes code. Voicing NPCs is allowed (Trial above). This overrides the fleet radar's Z.ai/GLM row for this repository. |
| Secrets in the repository, an `.env` file or the GitHub UI                                                                                                  | 1Password at the moment of use.                                                                                                                                                                       |
| Make / Makefiles                                                                                                                                            | Fleet rule: npm scripts or `scripts/*`.                                                                                                                                                               |
| Wall-clock sleeps in tests                                                                                                                                  | Fake clocks and events.                                                                                                                                                                               |
| Speculative abstractions beyond the design                                                                                                                  | Build what the design and architecture records say.                                                                                                                                                   |
