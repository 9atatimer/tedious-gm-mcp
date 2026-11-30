# The table -- start, stop and doctor the GM's whole setup

`npm run table -- <verb> [component...]` runs the pieces a game needs on the
GM's machine, in order:

| Component | What it is                                            | Started by the tool                              |
| --------- | ----------------------------------------------------- | ------------------------------------------------ |
| `ollama`  | the NPC dialog model                                  | only with `manage: true`                         |
| `comfyui` | map generation                                        | yes, always on `127.0.0.1`                       |
| `foundry` | Foundry VTT, headless                                 | yes                                              |
| `backend` | the MCP backend (the GM assistant)                    | yes                                              |
| `tunnel`  | cloudflared, putting Foundry behind Cloudflare Access | yes, last, and only if Foundry is safe to expose |

| Verb      | Does                                                                                       |
| --------- | ------------------------------------------------------------------------------------------ |
| `start`   | starts each stopped component in order, waiting until it answers                           |
| `stop`    | stops, in reverse order, what this tool started; it leaves alone anything it did not start |
| `restart` | stop, then start                                                                           |
| `status`  | what runs, its pid, and whether this tool started it                                       |
| `doctor`  | checks everything below; exits 1 on any failure                                            |
| `seed`    | copies the tunnel token from 1Password into the login Keychain; you run it, in a terminal  |

Name components to act on only those: `npm run table -- restart backend`.

## Setup

- Copy `table.example.yaml` to `table.yaml` at the repository root and fill in your paths. It is gitignored.
- Run `npm ci`, and `npm run build:release` in the checkout `backend.checkout` names.
- `table.yaml` holds no secret. A secret is an `op://` reference; `op` asks 1Password for it when the table starts.

## What doctor checks

- Every component runs, and answers its health check (`/api/status`, `/system_stats`, `/api/tags`).
- Every port listens on loopback only. A port open on every interface fails, because the local network then reaches it without Access.
- Foundry's `Config/options.json` has `"listenAddress": "127.0.0.1"`. Without it Foundry binds every interface.
- With a tunnel: Foundry's `hostname` is the tunnel's, with `proxySSL: true` and `proxyPort: 443`.
- With a tunnel: an anonymous request to the public hostname is sent to the Access login. Any other answer fails, and says whether the table is exposed or just unreachable.
- The Ollama models the config lists are pulled, and the backend is built.
- A warning if `~/.cloudflared` still holds a locally managed tunnel's credentials, or `cert.pem` from `cloudflared login`, which can manage every tunnel on its zone.

## Security decisions

- **The tunnel fails closed.** `start` opens it only if Foundry is bound to loopback and set up for the proxy. Once it is up, `start` makes the anonymous request. If anything but the Access login answers, it stops the tunnel at once.
- **Secrets never touch argv, a file or a log.** The tunnel token reaches `cloudflared` on a file descriptor (`--token-file /dev/fd/3`). Backend secrets reach it in its environment, read with `op read` at start.
- **The tunnel token's runtime copy is in the login Keychain** (`keychain://<service>/<account>`), as the fleet's tunnel policy asks. Its durable copy is in a 1Password connector vault that grants no service account. `seed` copies it across. It refuses to run without a terminal or under a 1Password service account, and passes the token to `security -i` on stdin.
- **cloudflared runs a remotely managed tunnel.** Its ingress is in the infrastructure repository, reviewed, not in a file on this machine. The tool gives `cloudflared` an empty `--config` in its state dir, so it never falls back to `~/.cloudflared/config.yml`.
- **The backend stays local.** The config refuses `FOUNDRY_REMOTE_MODE=true` and a non-loopback `FOUNDRY_MCP_CONTROL_HOST`. `FOUNDRY_ALLOWED_ORIGINS` is always set, so the backend never trusts the first origin it sees.
- **Nothing is installed globally.** Logs and pid files go to `$XDG_STATE_HOME/tedious-gm-mcp/table` (`~/.local/state/...`), mode 700. `table.yaml` is refused if others can write it.

## Gotchas

- **The GM's browser stays on `http://localhost:<port>`.** That is the origin the bridge allows by default, and the GM's browser is the one bridged to the backend. Players use the tunnel's hostname.
- **A component started some other way shows as "not started by this tool".** `stop` leaves it running. Stop it the way it was started, then `start` here.
- **The Access policy decides who gets in.** The tool proves Access stands in front of Foundry, not who it admits. Foundry's own user passwords still matter.
