#!/usr/bin/env node
/**
 * table -- start, stop and doctor the GM's whole table: Ollama, ComfyUI,
 * Foundry, the MCP backend and the Cloudflare tunnel in front of Foundry.
 *
 *   node scripts/table/cli.mjs <start|stop|restart|status|doctor|seed> [component...] [--config <path>]
 *   npm run table -- doctor
 *
 * The table's details live in a gitignored table.yaml at the repository root
 * (table.example.yaml shows the shape). Runbook: docs/ops/table.md.
 *
 * The imperative shell: it reads files, runs processes and asks the network,
 * then hands each observation to checks.mjs or plan.mjs for its meaning.
 * Secrets are op:// references, read with `op read` at the moment of start
 * and handed over in the child's environment or, for the tunnel token, on a
 * file descriptor -- never in argv, a file or a log. Logs and pid files go to
 * the per-user state dir, never into the checkout.
 */

import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, closeSync, existsSync, fchmodSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { judgeBinding, judgeFoundryOptions, judgeLegacyCredentials, judgeModels, judgePublicEndpoint } from './checks.mjs';
import { KEYCHAIN_REF, parseConfig } from './config.mjs';
import { childEnv, planComponents, START_ORDER, STOP_ORDER } from './plan.mjs';

// Constants

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const VERBS = ['start', 'stop', 'restart', 'status', 'doctor', 'seed'];
const READY_TIMEOUT_MS = { ollama: 30_000, comfyui: 180_000, foundry: 90_000, backend: 30_000, tunnel: 45_000 };
const STOP_TIMEOUT_MS = 15_000;
const MARK = { pass: 'ok  ', warn: 'WARN', fail: 'FAIL' };

// Helpers: output

function say(line) {
  process.stdout.write(`${line}\n`);
}

function report(component, finding) {
  say(`  ${MARK[finding.level]} ${component}: ${finding.message}`);
  return finding;
}

function die(message) {
  process.stderr.write(`table: ${message}\n`);
  process.exit(2);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Helpers: config and state

function parseArgs(argv) {
  const args = { verb: null, only: [], config: join(REPO_ROOT, 'table.yaml') };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--config') args.config = resolve(argv[++i] ?? '');
    else if (!args.verb) args.verb = argv[i];
    else args.only.push(argv[i]);
  }
  if (!VERBS.includes(args.verb)) die(`usage: table <${VERBS.join('|')}> [component...] [--config <path>]`);
  const unknown = args.only.filter(n => !START_ORDER.includes(n));
  if (unknown.length > 0) die(`unknown component(s): ${unknown.join(', ')}; known: ${START_ORDER.join(', ')}`);
  return args;
}

/** table.yaml decides what runs, so it is treated as code: yours, not a link, and writable by you alone. */
function loadConfig(path) {
  if (!existsSync(path)) die(`no config at ${path}; copy table.example.yaml to table.yaml and fill it in`);
  const st = lstatSync(path);
  if (st.isSymbolicLink()) die(`${path} is a symlink; use the file itself`);
  if (st.uid !== process.getuid()) die(`${path} is not owned by you`);
  if ((st.mode & 0o022) !== 0) die(`${path} is writable by others; chmod go-w it first`);
  const parsed = parseConfig(readFileSync(path, 'utf8'), { home: homedir() });
  if (!parsed.ok) die(`${path} is refused:\n  ${parsed.problems.join('\n  ')}`);
  return parsed.config;
}

function stateDirFor(config) {
  const dir = config.stateDir ?? join(process.env.XDG_STATE_HOME || join(homedir(), '.local', 'state'), 'tedious-gm-mcp', 'table');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const st = lstatSync(dir);
  if (st.isSymbolicLink() || st.uid !== process.getuid()) die(`state dir ${dir} must be a directory you own, not a link`);
  chmodSync(dir, 0o700);
  return dir;
}

// Helpers: processes

function listeners(port) {
  try {
    const out = execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fpn'], { encoding: 'utf8' });
    const lines = out.split('\n');
    return {
      addresses: [...new Set(lines.filter(l => l.startsWith('n')).map(l => l.slice(1)))],
      pids: [...new Set(lines.filter(l => l.startsWith('p')).map(l => Number(l.slice(1))))],
    };
  } catch {
    return { addresses: [], pids: [] };
  }
}

/**
 * When a process started, or null when it is gone. A pid's start time is its
 * identity: an exec keeps it (python3 and node shims exec the real binary,
 * so the command line changes), and a pid the system hands to a new process
 * gets a new one.
 */
function identityOf(pid) {
  try {
    const started = execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8' }).trim();
    return started ? { started } : null;
  } catch {
    return null;
  }
}

/**
 * The pid this tool started for a component, only if that pid is still the
 * same process, by its start time. A pid the system has since handed to
 * something else is never signalled.
 */
function managedPid(stateDir, component) {
  const file = join(stateDir, `${component.name}.pid`);
  if (!existsSync(file)) return null;
  const recorded = JSON.parse(readFileSync(file, 'utf8'));
  const now = identityOf(recorded.pid);
  if (now && recorded.started && now.started === recorded.started) return recorded.pid;
  rmSync(file, { force: true });
  return null;
}

/** Running, whether this tool started it or not: by pid file, or by its ports. */
function runningState(stateDir, component) {
  const pid = managedPid(stateDir, component);
  if (pid) return { managed: true, pid };
  const pids = component.ports.flatMap(p => listeners(p).pids);
  return pids.length > 0 ? { managed: false, pid: pids[0] } : null;
}

/** A secret by reference: 1Password (op://) or the login Keychain (keychain://). */
function readSecret(ref) {
  const keychain = KEYCHAIN_REF.exec(ref);
  if (!keychain) return opRead(ref);
  try {
    return execFileSync('security', ['find-generic-password', '-s', keychain[1], '-a', keychain[2], '-w'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).replace(/\n$/, '');
  } catch {
    throw new Error(`no Keychain item for service ${keychain[1]}, account ${keychain[2]}; a human runs \`npm run table -- seed\``);
  }
}

/**
 * seed: copy the tunnel token from 1Password into the login Keychain.
 * A human runs it in a terminal, never an agent or a service account. The
 * token goes to `security -i` on stdin, so it is never on a command line,
 * and it is never printed. The item trusts no application (`-T ""`): every
 * read, by this tool or anything else running as you, asks you first.
 */
function seed(config) {
  const tunnel = config.tunnel;
  const keychain = tunnel && KEYCHAIN_REF.exec(tunnel.token);
  if (!keychain || !tunnel.seedFrom) die('seed needs tunnel.token as keychain://<service>/<account> and tunnel.seed_from as op://...');
  if (!process.stdin.isTTY) die('run seed yourself, in a terminal: it is an interactive 1Password session');
  if (process.env.OP_SERVICE_ACCOUNT_TOKEN || process.env.OP_CONNECT_TOKEN) die('a 1Password service account or Connect token is set; unset it -- seeding is a human session');
  const token = opRead(tunnel.seedFrom);
  if (!/^[A-Za-z0-9+/=_-]+$/.test(token)) die('the item does not hold a tunnel token');
  execFileSync('security', ['-i'], {
    input: `add-generic-password -U -s ${keychain[1]} -a ${keychain[2]} -T "" -w "${token}"\n`,
    stdio: ['pipe', 'ignore', 'pipe'],
  });
  execFileSync('security', ['find-generic-password', '-s', keychain[1], '-a', keychain[2]], { stdio: 'ignore' });
  say(`  ok   tunnel: token seeded into the Keychain (service ${keychain[1]}); restart the tunnel to use it`);
}

function opRead(ref) {
  try {
    return execFileSync('op', ['read', '--no-newline', ref], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    // op's own message echoes the reference; say only that it failed.
    throw new Error(`op read failed (exit ${error.status ?? 'unknown'}); is 1Password unlocked and the item there?`);
  }
}

async function httpStatus(url) {
  try {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    return { status: res.status, location: res.headers.get('location') };
  } catch (error) {
    return { error: error.cause?.code ?? error.message };
  }
}

async function publicEndpoint(tunnel) {
  return judgePublicEndpoint(await httpStatus(`https://${tunnel.hostname}/`), tunnel.accessTeamDomain);
}

async function waitUntilReady(component, config) {
  const deadline = Date.now() + READY_TIMEOUT_MS[component.name];
  while (Date.now() < deadline) {
    if (component.name === 'tunnel') {
      // Connected to the edge first; then the public check, which fails
      // closed if anything but the Access login answers.
      if ((await httpStatus(component.health)).status === 200) {
        const finding = await publicEndpoint(config.tunnel);
        if (finding.level === 'pass' || finding.exposed) return finding;
      }
    } else {
      const bound = component.ports.every(p => listeners(p).addresses.length > 0);
      const healthy = !component.health || (await httpStatus(component.health)).status === 200;
      if (bound && healthy) return { level: 'pass', message: 'ready' };
    }
    await sleep(1_000);
  }
  return { level: 'fail', message: `not ready after ${READY_TIMEOUT_MS[component.name] / 1000}s` };
}

function foundryOptions(config) {
  const file = join(config.foundry.dataPath, 'Config', 'options.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

// Verbs

/**
 * Every reason the tunnel must not stand in front of Foundry right now:
 * Foundry not running, listening beyond loopback, or not set for the proxy.
 * The bind is read from the live listener, not only from options.json.
 */
function tunnelRefusals(config) {
  const refusals = [];
  const bound = judgeBinding(config.foundry.port, listeners(config.foundry.port).addresses);
  if (bound.level !== 'pass') refusals.push(bound);
  const options = foundryOptions(config);
  if (!options) refusals.push({ level: 'fail', message: 'no Foundry options.json' });
  else refusals.push(...judgeFoundryOptions(options, config.tunnel).filter(f => f.level === 'fail'));
  return refusals;
}

/** A tunnel that is up must have Access in front of it; a managed one that does not is stopped. */
async function guardRunningTunnel(component, stateDir, config, state) {
  const finding = await publicEndpoint(config.tunnel);
  if (finding.level === 'pass') return report('tunnel', finding).level === 'pass';
  if (state.managed) {
    stopOne(component, stateDir);
    report('tunnel', { level: 'fail', message: `stopped at once: ${finding.message}` });
  } else {
    report('tunnel', { level: 'fail', message: `${finding.message}; it was not started by this tool, so stop it yourself` });
  }
  return false;
}

async function startOne(component, config, stateDir) {
  const state = runningState(stateDir, component);
  if (state) {
    say(`  ok   ${component.name}: already running (pid ${state.pid}${state.managed ? '' : ', not started by this tool'})`);
    return component.name === 'tunnel' ? guardRunningTunnel(component, stateDir, config, state) : true;
  }
  if (!component.command) {
    report(component.name, { level: 'fail', message: 'not running, and the config does not let this tool start it' });
    return false;
  }
  if (component.name === 'tunnel') {
    // Fail closed: the tunnel opens only in front of a running Foundry that
    // listens on loopback alone and knows it sits behind TLS.
    const refusals = tunnelRefusals(config);
    if (refusals.length > 0) {
      refusals.forEach(r => report('tunnel', { level: 'fail', message: `refused to open: ${r.message}` }));
      return false;
    }
    writeFileSync(join(stateDir, 'cloudflared.yml'), 'no-autoupdate: true\n', { mode: 0o600 });
  }

  const { argv, env, secretEnv, tokenRef } = component.command;
  const resolved = Object.fromEntries(Object.entries(secretEnv).map(([k, ref]) => [k, opRead(ref)]));
  const token = tokenRef ? readSecret(tokenRef) : null;
  const logPath = join(stateDir, `${component.name}.log`);
  const log = openSync(logPath, 'a', 0o600);
  fchmodSync(log, 0o600);
  const child = spawn(argv[0], argv.slice(1), {
    cwd: component.name === 'backend' ? config.backend.checkout : REPO_ROOT,
    env: childEnv(process.env, { ...env, ...resolved }),
    stdio: token ? ['ignore', log, log, 'pipe'] : ['ignore', log, log],
    detached: true,
  });
  closeSync(log);
  const spawned = await new Promise(done => {
    child.once('spawn', () => done(true));
    child.once('error', error => {
      report(component.name, { level: 'fail', message: `could not start ${argv[0]}: ${error.code ?? error.message}` });
      done(false);
    });
  });
  if (!spawned) return false;
  if (token) {
    const pipe = child.stdio[3];
    pipe.on('error', () => {}); // an early exit closes the pipe; the readiness check reports it
    // Close our end once the token is written: an open pipe keeps this
    // process alive, and whatever then stops it takes cloudflared down too.
    pipe.end(token, () => pipe.destroy());
    pipe.unref?.();
  }
  child.unref();
  const identity = identityOf(child.pid) ?? { started: null };
  try {
    // 'wx': a second start racing this one fails here instead of orphaning a process.
    writeFileSync(join(stateDir, `${component.name}.pid`), JSON.stringify({ pid: child.pid, ...identity }), { mode: 0o600, flag: 'wx' });
  } catch {
    process.kill(-child.pid, 'SIGTERM');
    report(component.name, { level: 'fail', message: 'another start of this component is under way' });
    return false;
  }
  say(`  ...  ${component.name}: started (pid ${child.pid}), log ${logPath}`);

  const ready = await waitUntilReady(component, config);
  if (component.name === 'tunnel' && ready.level !== 'pass') {
    // Anything short of proof that Access stands in front closes the tunnel.
    stopOne(component, stateDir);
    report('tunnel', { level: 'fail', message: `stopped at once: ${ready.message}` });
    return false;
  }
  return report(component.name, ready).level !== 'fail';
}

function stopOne(component, stateDir) {
  const state = runningState(stateDir, component);
  if (!state) return say(`  ok   ${component.name}: not running`);
  if (!state.managed) return say(`  WARN ${component.name}: running (pid ${state.pid}) but not started by this tool; left alone`);
  // The child was started detached, so its pid is its process group: signal
  // the group, so the workers it started go too.
  process.kill(-state.pid, 'SIGTERM');
  const deadline = Date.now() + STOP_TIMEOUT_MS;
  while (Date.now() < deadline && identityOf(state.pid)) execFileSync('sleep', ['0.5']);
  if (identityOf(state.pid)) process.kill(-state.pid, 'SIGKILL');
  rmSync(join(stateDir, `${component.name}.pid`), { force: true });
  say(`  ok   ${component.name}: stopped (pid ${state.pid})`);
}

function status(components, stateDir) {
  for (const component of components) {
    const state = runningState(stateDir, component);
    const where = component.ports.length > 0 ? ` on ${component.ports.join(', ')}` : '';
    say(`  ${component.name}: ${state ? `running (pid ${state.pid}${state.managed ? '' : ', not started by this tool'})` : 'stopped'}${where}`);
  }
}

async function doctor(components, config, stateDir) {
  const findings = [];
  const note = (name, finding) => findings.push(report(name, finding));

  for (const tool of ['lsof', ...(config.tunnel ? ['cloudflared'] : []), ...(config.tunnel || Object.keys(config.backend.secretEnv).length ? ['op'] : [])]) {
    try {
      execFileSync('/usr/bin/which', [tool === 'cloudflared' ? config.tunnel.cloudflared : tool], { stdio: 'ignore' });
      note('tools', { level: 'pass', message: `${tool} found` });
    } catch {
      note('tools', { level: 'fail', message: `${tool} not on PATH` });
    }
  }

  for (const component of components) {
    const state = runningState(stateDir, component);
    if (!state) {
      note(component.name, { level: 'fail', message: 'not running' });
    } else {
      note(component.name, { level: 'pass', message: `running (pid ${state.pid}${state.managed ? '' : ', not started by this tool'})` });
    }
    for (const port of component.ports) note(component.name, judgeBinding(port, listeners(port).addresses));
    if (state && component.health) {
      const answer = await httpStatus(component.health);
      note(component.name, answer.status === 200 ? { level: 'pass', message: 'health check answers' } : { level: 'fail', message: `health check: ${answer.status ?? answer.error}` });
    }
  }

  const options = foundryOptions(config);
  if (!options) note('foundry', { level: 'fail', message: `no options.json under ${config.foundry.dataPath}/Config` });
  else judgeFoundryOptions(options, config.tunnel).forEach(f => note('foundry', f));

  if (config.ollama?.models.length) {
    const answer = await fetch(`${config.ollama.url}/api/tags`).then(r => r.json()).catch(() => null);
    note('ollama', answer ? judgeModels(config.ollama.models, (answer.models ?? []).map(m => m.name)) : { level: 'fail', message: 'cannot list models' });
  }

  const backendJs = join(config.backend.checkout, 'packages', 'mcp-server', 'dist', 'backend.js');
  note('backend', existsSync(backendJs) ? { level: 'pass', message: 'dist/backend.js is built' } : { level: 'fail', message: `${backendJs} missing; run npm run build:release` });
  note('backend', { level: 'pass', message: `allowed origins: ${config.backend.env.FOUNDRY_ALLOWED_ORIGINS}` });

  if (config.tunnel) {
    note('tunnel', await publicEndpoint(config.tunnel));
    const dir = join(homedir(), '.cloudflared');
    note('tunnel', judgeLegacyCredentials(existsSync(dir) ? readdirSync(dir) : []));
  }

  const failed = findings.filter(f => f.level === 'fail').length;
  const warned = findings.filter(f => f.level === 'warn').length;
  say(failed === 0 ? `doctor: healthy${warned ? `, ${warned} warning(s)` : ''}` : `doctor: ${failed} problem(s), ${warned} warning(s)`);
  return failed === 0;
}

// Entry point

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = loadConfig(args.config);
  const stateDir = stateDirFor(config);
  const all = planComponents(config, { stateDir, loopbackModule: join(REPO_ROOT, 'scripts', 'table', 'loopback.mjs') });
  const missing = args.only.filter(n => !all.some(c => c.name === n));
  if (missing.length > 0) die(`not in ${args.config}: ${missing.join(', ')}`);
  const chosen = args.only.length > 0 ? all.filter(c => args.only.includes(c.name)) : all;
  const inOrder = order => order.flatMap(name => chosen.filter(c => c.name === name));

  switch (args.verb) {
    case 'start': {
      let ok = true;
      for (const c of inOrder(START_ORDER)) ok = (await startOne(c, config, stateDir)) && ok;
      process.exitCode = ok ? 0 : 1;
      break;
    }
    case 'stop':
      for (const c of inOrder(STOP_ORDER)) stopOne(c, stateDir);
      break;
    case 'restart': {
      for (const c of inOrder(STOP_ORDER)) stopOne(c, stateDir);
      let ok = true;
      for (const c of inOrder(START_ORDER)) ok = (await startOne(c, config, stateDir)) && ok;
      process.exitCode = ok ? 0 : 1;
      break;
    }
    case 'status':
      status(inOrder(START_ORDER), stateDir);
      break;
    case 'seed':
      seed(config);
      break;
    case 'doctor':
      process.exitCode = (await doctor(inOrder(START_ORDER), config, stateDir)) ? 0 : 1;
      break;
  }
}

main().catch(error => die(error.message));
