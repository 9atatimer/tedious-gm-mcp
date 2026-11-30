/**
 * The table's configuration: parse and validate the gitignored table.yaml.
 *
 * Pure: text in, a config or every problem out. No file, process or network
 * access. The security rules live here, so a config that would expose the
 * table is refused before anything starts:
 *
 * - a secret is only ever an op:// reference, resolved at start and never
 *   written anywhere;
 * - the backend's control channel and bridge stay on loopback;
 * - every URL the table talks to locally is a loopback URL;
 * - a tunnel names the Access team it must sit behind.
 */

import { parse } from 'yaml';

// Constants

const SECRET_KEY = /(KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL)/i;
const OP_REF = /^op:\/\/[^/\s]+\/[^/\s]+\/\S+$/;
// A login Keychain item, by service and account: keychain://<service>/<account>.
// Plain names only: both go onto a `security -i` command line.
export const KEYCHAIN_REF = /^keychain:\/\/([A-Za-z0-9._][A-Za-z0-9._-]*)\/([A-Za-z0-9._][A-Za-z0-9._-]*)$/;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
// Variables that change how Node, the loader or the shell runs a child:
// never settable from table.yaml.
const REFUSED_ENV = /^(NODE_OPTIONS|NODE_PATH|PATH|DYLD_.*|LD_.*)$/;
const ORIGIN = /^https?:\/\/[A-Za-z0-9.-]+(:\d+)?$/;

const SECTIONS = {
  root: ['foundry', 'backend', 'comfyui', 'ollama', 'tunnel', 'state_dir'],
  foundry: ['app', 'data_path', 'port', 'node'],
  backend: ['checkout', 'node', 'env'],
  comfyui: ['python', 'main', 'base_directory', 'port'],
  ollama: ['url', 'models', 'manage'],
  tunnel: ['hostname', 'token', 'seed_from', 'access_team_domain', 'protocol', 'edge_ip_version', 'cloudflared', 'metrics_port'],
};

// Helpers

function expandHome(path, home) {
  if (path === '~') return home;
  return path.startsWith('~/') ? `${home}/${path.slice(2)}` : path;
}

function isMapping(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isLoopbackUrl(text) {
  try {
    return LOOPBACK_HOSTS.has(new URL(text).hostname);
  } catch {
    return false;
  }
}

/** A reader over one section that records every problem it meets. */
function sectionReader(name, value, problems, home) {
  const at = key => `${name}.${key}`;
  if (!isMapping(value)) {
    problems.push(`${name}: must be a mapping`);
    return null;
  }
  for (const key of Object.keys(value)) {
    if (!SECTIONS[name].includes(key)) problems.push(`${at(key)}: unknown key`);
  }
  return {
    text(key, fallback) {
      const v = value[key];
      if (v === undefined || v === null) {
        if (fallback === undefined) problems.push(`${at(key)}: required`);
        return fallback ?? null;
      }
      if (typeof v !== 'string' || v.trim() === '') {
        problems.push(`${at(key)}: must be a non-empty string`);
        return null;
      }
      return v;
    },
    path(key) {
      const v = this.text(key);
      return v === null ? null : expandHome(v, home);
    },
    port(key, fallback) {
      const v = value[key] ?? fallback;
      if (!Number.isInteger(v) || v < 1 || v > 65535) {
        problems.push(`${at(key)}: must be a port from 1 to 65535`);
        return null;
      }
      return v;
    },
    secret(key) {
      const v = this.text(key);
      if (v !== null && !OP_REF.test(v)) problems.push(`${at(key)}: a secret must be an op:// reference`);
      return v;
    },
    /** A secret kept in 1Password or in the login Keychain. */
    storedSecret(key) {
      const v = this.text(key);
      if (v !== null && !OP_REF.test(v) && !KEYCHAIN_REF.test(v)) {
        problems.push(`${at(key)}: a secret must be an op:// or keychain://<service>/<account> reference`);
      }
      return v;
    },
    raw(key) {
      return value[key];
    },
  };
}

function readBackendEnv(raw, problems) {
  const env = {};
  const secretEnv = {};
  if (raw === undefined || raw === null) return { env, secretEnv };
  if (!isMapping(raw)) {
    problems.push('backend.env: must be a mapping');
    return { env, secretEnv };
  }
  for (const [key, value] of Object.entries(raw)) {
    if (!['string', 'number', 'boolean'].includes(typeof value)) {
      problems.push(`backend.env.${key}: must be a string, number or boolean`);
      continue;
    }
    const text = String(value);
    if (REFUSED_ENV.test(key)) problems.push(`backend.env.${key}: refused; it changes how Node or the loader runs the backend`);
    else if (OP_REF.test(text)) secretEnv[key] = text;
    else if (SECRET_KEY.test(key)) problems.push(`backend.env.${key}: a secret must be an op:// reference`);
    else env[key] = text;
  }
  if (env.FOUNDRY_ALLOWED_ORIGINS !== undefined && !env.FOUNDRY_ALLOWED_ORIGINS.split(',').every(o => ORIGIN.test(o.trim()))) {
    problems.push('backend.env.FOUNDRY_ALLOWED_ORIGINS: each origin must be http(s)://host[:port], never a wildcard');
  }
  if (String(env.FOUNDRY_REMOTE_MODE ?? '').toLowerCase() === 'true') {
    problems.push('backend.env.FOUNDRY_REMOTE_MODE: refused; it binds the bridge to every interface');
  }
  if (env.FOUNDRY_MCP_CONTROL_HOST !== undefined && !LOOPBACK_HOSTS.has(env.FOUNDRY_MCP_CONTROL_HOST)) {
    problems.push('backend.env.FOUNDRY_MCP_CONTROL_HOST: must be loopback; the control channel is unauthenticated');
  }
  return { env, secretEnv };
}

// Entry point

/**
 * Parse table.yaml text. Returns `{ ok: true, config }` or
 * `{ ok: false, problems }` naming every problem, never only the first.
 */
export function parseConfig(text, { home }) {
  let doc;
  try {
    doc = parse(text);
  } catch (error) {
    return { ok: false, problems: [`table.yaml is not valid YAML: ${error.message.split('\n')[0]}`] };
  }
  const problems = [];
  if (!isMapping(doc)) return { ok: false, problems: ['table.yaml: must be a mapping'] };
  for (const key of Object.keys(doc)) {
    if (!SECTIONS.root.includes(key)) problems.push(`${key}: unknown section`);
  }
  for (const required of ['foundry', 'backend']) {
    if (doc[required] === undefined) problems.push(`${required}: required section`);
  }

  let foundry = null;
  if (doc.foundry !== undefined) {
    const r = sectionReader('foundry', doc.foundry, problems, home);
    if (r) foundry = { app: r.path('app'), dataPath: r.path('data_path'), port: r.port('port'), node: r.text('node', 'node') };
  }

  let tunnel = null;
  if (doc.tunnel !== undefined && doc.tunnel !== null) {
    const r = sectionReader('tunnel', doc.tunnel, problems, home);
    if (r) {
      const token = r.storedSecret('token');
      // seed_from: where `table seed` copies the token from, into the Keychain.
      const seedFrom = r.raw('seed_from') === undefined ? null : r.secret('seed_from');
      if (seedFrom && token && !KEYCHAIN_REF.test(token)) {
        problems.push('tunnel.seed_from: only seeds a keychain:// token; with an op:// token there is nothing to seed');
      }
      tunnel = {
        hostname: r.text('hostname'),
        token,
        seedFrom,
        accessTeamDomain: r.text('access_team_domain'),
        protocol: r.text('protocol', 'http2'),
        edgeIpVersion: String(r.raw('edge_ip_version') ?? '4'),
        cloudflared: r.text('cloudflared', 'cloudflared'),
        metricsPort: r.port('metrics_port', 20242),
      };
    }
  }

  let backend = null;
  if (doc.backend !== undefined) {
    const r = sectionReader('backend', doc.backend, problems, home);
    if (r) {
      const { env, secretEnv } = readBackendEnv(r.raw('env'), problems);
      if (env.FOUNDRY_ALLOWED_ORIGINS === undefined && foundry?.port) {
        const origins = [`http://localhost:${foundry.port}`];
        if (tunnel?.hostname) origins.push(`https://${tunnel.hostname}`);
        env.FOUNDRY_ALLOWED_ORIGINS = origins.join(',');
      }
      backend = { checkout: r.path('checkout'), node: r.text('node', 'node'), env, secretEnv };
    }
  }

  let comfyui = null;
  if (doc.comfyui !== undefined && doc.comfyui !== null) {
    const r = sectionReader('comfyui', doc.comfyui, problems, home);
    if (r) comfyui = { python: r.path('python'), main: r.path('main'), baseDirectory: r.path('base_directory'), port: r.port('port', 8000) };
  }

  let ollama = null;
  if (doc.ollama !== undefined && doc.ollama !== null) {
    const r = sectionReader('ollama', doc.ollama, problems, home);
    if (r) {
      const url = r.text('url', 'http://127.0.0.1:11434');
      if (url && !isLoopbackUrl(url)) problems.push('ollama.url: must be a loopback URL');
      const models = r.raw('models') ?? [];
      if (!Array.isArray(models) || models.some(m => typeof m !== 'string')) problems.push('ollama.models: must be a list of names');
      const manage = r.raw('manage') ?? false;
      if (typeof manage !== 'boolean') problems.push('ollama.manage: must be true or false');
      ollama = { url, models: Array.isArray(models) ? models : [], manage: manage === true };
    }
  }

  const stateDir = typeof doc.state_dir === 'string' ? expandHome(doc.state_dir, home) : null;
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, config: { foundry, backend, comfyui, ollama, tunnel, stateDir } };
}
