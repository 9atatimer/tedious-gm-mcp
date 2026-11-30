/**
 * The start plan: which components the table has, in what order, and the
 * exact command each runs. Pure: a validated config in, data out.
 *
 * A command is `{ argv, env, secretEnv, tokenRef }`. `env` is plain values;
 * `secretEnv` and `tokenRef` are op:// references the shell resolves at the
 * moment of start. A secret never appears in argv, where `ps` shows it.
 */

// Constants

/** Start order: what a component needs is up before it. The tunnel is last. */
export const START_ORDER = ['ollama', 'comfyui', 'foundry', 'backend', 'tunnel'];
export const STOP_ORDER = [...START_ORDER].reverse();

const DEFAULT_CONTROL_PORT = 31414;
const DEFAULT_BRIDGE_PORT = 31415;

/**
 * The only variables a child inherits from whoever runs the tool. Everything
 * else -- a FOUNDRY_REMOTE_MODE or control host the config check never saw,
 * a 1Password service-account token, a TUNNEL_TOKEN, NODE_OPTIONS, cloud
 * credentials -- stays behind.
 */
const INHERITED_ENV = ['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TMPDIR', 'TERM'];

/** A child's environment: the inherited basics, then the config's values. */
export function childEnv(parentEnv, env) {
  const base = Object.fromEntries(INHERITED_ENV.filter(k => parentEnv[k] !== undefined).map(k => [k, parentEnv[k]]));
  return { ...base, ...env };
}

// Helpers

function ollamaPort(url) {
  const u = new URL(url);
  return Number(u.port || (u.protocol === 'https:' ? 443 : 80));
}

function plainCommand(argv, env = {}) {
  return { argv, env, secretEnv: {}, tokenRef: null };
}

// Entry point

/** The components the config describes, in START_ORDER. */
export function planComponents(config, { stateDir, loopbackModule }) {
  const components = [];

  if (config.ollama) {
    const port = ollamaPort(config.ollama.url);
    components.push({
      name: 'ollama',
      ports: [port],
      health: `${config.ollama.url}/api/tags`,
      command: config.ollama.manage ? plainCommand(['ollama', 'serve'], { OLLAMA_HOST: `127.0.0.1:${port}` }) : null,
    });
  }

  if (config.comfyui) {
    const c = config.comfyui;
    components.push({
      name: 'comfyui',
      ports: [c.port],
      health: `http://127.0.0.1:${c.port}/system_stats`,
      command: plainCommand([c.python, c.main, '--base-directory', c.baseDirectory, '--listen', '127.0.0.1', '--port', String(c.port)]),
    });
  }

  const f = config.foundry;
  components.push({
    name: 'foundry',
    ports: [f.port],
    health: `http://127.0.0.1:${f.port}/api/status`,
    // Through the loopback preload: Foundry 13 binds every interface and has no option to stop it (Issue#79).
    command: plainCommand([f.node, '--import', loopbackModule, `${f.app}/Contents/Resources/app/main.mjs`, `--dataPath=${f.dataPath}`, `--port=${f.port}`, '--noupnp', '--headless']),
  });

  const b = config.backend;
  const controlPort = Number(b.env.FOUNDRY_MCP_CONTROL_PORT ?? DEFAULT_CONTROL_PORT);
  const bridgePort = Number(b.env.FOUNDRY_PORT ?? DEFAULT_BRIDGE_PORT);
  components.push({
    name: 'backend',
    ports: [controlPort, bridgePort],
    health: null,
    command: { argv: [b.node, `${b.checkout}/packages/mcp-server/dist/backend.js`], env: { ...b.env }, secretEnv: { ...b.secretEnv }, tokenRef: null },
  });

  if (config.tunnel) {
    const t = config.tunnel;
    components.push({
      name: 'tunnel',
      ports: [t.metricsPort],
      // cloudflared answers /ready with 200 once it holds a connection to the
      // edge. The public hostname cannot tell: Access answers at the edge
      // whether or not the tunnel is up.
      health: `http://127.0.0.1:${t.metricsPort}/ready`,
      command: {
        // --config names an empty file in the state dir, so cloudflared never
        // falls back to ~/.cloudflared/config.yml and another tunnel's
        // credentials. The ingress is the remotely managed tunnel's.
        argv: [t.cloudflared, 'tunnel', '--config', `${stateDir}/cloudflared.yml`, '--no-autoupdate', '--metrics', `127.0.0.1:${t.metricsPort}`, '--protocol', t.protocol, '--edge-ip-version', t.edgeIpVersion, 'run', '--token-file', '/dev/fd/3'],
        env: {},
        secretEnv: {},
        tokenRef: t.token,
      },
    });
  }

  return START_ORDER.flatMap(name => components.filter(c => c.name === name));
}
