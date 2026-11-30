import { describe, expect, it } from 'vitest';
import { parseConfig } from './config.mjs';
import { childEnv, planComponents, STOP_ORDER } from './plan.mjs';

describe('childEnv', () => {
  const parent = {
    PATH: '/usr/bin',
    HOME: '/home/gm',
    LANG: 'en_US.UTF-8',
    TMPDIR: '/tmp/x',
    FOUNDRY_REMOTE_MODE: 'true',
    FOUNDRY_MCP_CONTROL_HOST: '0.0.0.0',
    OP_SERVICE_ACCOUNT_TOKEN: 'ops_secret',
    TUNNEL_TOKEN: 'tok',
    NODE_OPTIONS: '--require /tmp/x.js',
    AWS_SECRET_ACCESS_KEY: 'aws',
  };

  it('given a parent environment, when a child env is built, then only the basics pass through', () => {
    expect(childEnv(parent, {})).toEqual({ PATH: '/usr/bin', HOME: '/home/gm', LANG: 'en_US.UTF-8', TMPDIR: '/tmp/x' });
  });

  it('given config values, when a child env is built, then they are added and win over the basics', () => {
    expect(childEnv(parent, { LOG_LEVEL: 'info', HOME: '/other' })).toMatchObject({ LOG_LEVEL: 'info', HOME: '/other', PATH: '/usr/bin' });
  });
});

const TEXT = `
foundry:
  app: /Apps/Foundry.app
  data_path: /data/foundry
  port: 30001
comfyui:
  python: /venv/bin/python3
  main: /comfy/main.py
  base_directory: /comfy/base
  port: 8000
ollama:
  url: http://127.0.0.1:11434
  models: [gemma4:e4b]
backend:
  checkout: /src/tedious
  env:
    LOG_LEVEL: info
    DIALOG_MODEL_API_KEY: op://V/i/password
tunnel:
  hostname: foundry.example.net
  token: op://V/tunnel/password
  access_team_domain: team.cloudflareaccess.com
`;

function plan() {
  const parsed = parseConfig(TEXT, { home: '/home/gm' });
  if (!parsed.ok) throw new Error(parsed.problems.join('; '));
  return planComponents(parsed.config, { stateDir: '/state', loopbackModule: '/repo/scripts/table/loopback.mjs' });
}

describe('planComponents', () => {
  it('given a full config, when planned, then components start in dependency order and the tunnel is last', () => {
    expect(plan().map(c => c.name)).toEqual(['ollama', 'comfyui', 'foundry', 'backend', 'tunnel']);
  });

  it('given a full config, when planned, then stop order is the reverse', () => {
    expect(STOP_ORDER).toEqual(['tunnel', 'backend', 'foundry', 'comfyui', 'ollama']);
  });

  it('given ollama not managed, when planned, then it is checked but never started', () => {
    expect(plan().find(c => c.name === 'ollama').command).toBeNull();
  });

  it('given comfyui, when planned, then it always listens on loopback', () => {
    const argv = plan().find(c => c.name === 'comfyui').command.argv;
    expect(argv.slice(argv.indexOf('--listen'), argv.indexOf('--listen') + 2)).toEqual(['--listen', '127.0.0.1']);
  });

  it('given foundry, when planned, then it runs through the loopback preload, headless, without UPnP, on the configured port', () => {
    expect(plan().find(c => c.name === 'foundry').command.argv).toEqual([
      'node',
      '--import',
      '/repo/scripts/table/loopback.mjs',
      '/Apps/Foundry.app/Contents/Resources/app/main.mjs',
      '--dataPath=/data/foundry',
      '--port=30001',
      '--noupnp',
      '--headless',
    ]);
  });

  it('given backend secrets, when planned, then they are references to resolve, never in the plain env', () => {
    const backend = plan().find(c => c.name === 'backend').command;
    expect(backend.secretEnv).toEqual({ DIALOG_MODEL_API_KEY: 'op://V/i/password' });
    expect(backend.env.DIALOG_MODEL_API_KEY).toBeUndefined();
    expect(backend.env.FOUNDRY_ALLOWED_ORIGINS).toBe('http://localhost:30001,https://foundry.example.net');
  });

  it('given a tunnel, when planned, then its token goes on a file descriptor, never argv or env', () => {
    const tunnel = plan().find(c => c.name === 'tunnel').command;
    expect(tunnel.tokenRef).toBe('op://V/tunnel/password');
    expect(tunnel.argv).toEqual([
      'cloudflared',
      'tunnel',
      '--config',
      '/state/cloudflared.yml',
      '--no-autoupdate',
      '--metrics',
      '127.0.0.1:20242',
      '--protocol',
      'http2',
      '--edge-ip-version',
      '4',
      'run',
      '--token-file',
      '/dev/fd/3',
    ]);
    expect(JSON.stringify(tunnel.argv)).not.toMatch(/op:\/\//);
    expect(tunnel.env).toEqual({});
  });

  it('given a tunnel, when planned, then it is ready only when cloudflared says it reached the edge', () => {
    expect(plan().find(c => c.name === 'tunnel').health).toBe('http://127.0.0.1:20242/ready');
  });

  it('given each component, when planned, then it names the ports it must bind on loopback', () => {
    expect(Object.fromEntries(plan().map(c => [c.name, c.ports]))).toEqual({
      ollama: [11434],
      comfyui: [8000],
      foundry: [30001],
      backend: [31414, 31415],
      tunnel: [20242],
    });
  });

  it('given the backend ports set in its env, when planned, then the loopback check follows them', () => {
    const text = 'foundry:\n  app: /A\n  data_path: /D\n  port: 30001\nbackend:\n  checkout: /S\n  env:\n    FOUNDRY_MCP_CONTROL_PORT: 41414\n    FOUNDRY_PORT: 41415\n';
    const parsed = parseConfig(text, { home: '/h' });
    expect(planComponents(parsed.config, { stateDir: '/state' }).find(c => c.name === 'backend').ports).toEqual([41414, 41415]);
  });

  it('given a config without optional parts, when planned, then only foundry and the backend remain', () => {
    const parsed = parseConfig('foundry:\n  app: /A\n  data_path: /D\n  port: 30001\nbackend:\n  checkout: /S\n', { home: '/h' });
    expect(planComponents(parsed.config, { stateDir: '/state' }).map(c => c.name)).toEqual(['foundry', 'backend']);
  });
});
