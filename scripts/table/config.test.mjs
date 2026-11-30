import { describe, expect, it } from 'vitest';
import { parseConfig } from './config.mjs';

const HOME = '/home/gm';

const MINIMAL = `
foundry:
  app: /Applications/Foundry Virtual Tabletop 13.app
  data_path: ~/foundry-data
  port: 30001
backend:
  checkout: ~/tedious-gm-mcp
`;

function problemsOf(text) {
  const result = parseConfig(text, { home: HOME });
  return result.ok ? [] : result.problems;
}

describe('parseConfig', () => {
  it('given a minimal config, when parsed, then paths expand and defaults fill in', () => {
    const result = parseConfig(MINIMAL, { home: HOME });
    expect(result.ok).toBe(true);
    expect(result.config.foundry.dataPath).toBe('/home/gm/foundry-data');
    expect(result.config.foundry.node).toBe('node');
    expect(result.config.backend.checkout).toBe('/home/gm/tedious-gm-mcp');
    expect(result.config.backend.env.FOUNDRY_ALLOWED_ORIGINS).toBe('http://localhost:30001');
    expect(result.config.comfyui).toBeNull();
    expect(result.config.ollama).toBeNull();
    expect(result.config.tunnel).toBeNull();
  });

  it('given text that is not YAML, when parsed, then it is refused', () => {
    expect(problemsOf('foundry: [unclosed')).toEqual([expect.stringMatching(/not valid YAML/)]);
  });

  it('given no foundry or backend section, when parsed, then each is named as missing', () => {
    const problems = problemsOf('comfyui: {}\n');
    expect(problems).toEqual(
      expect.arrayContaining([expect.stringMatching(/^foundry:/), expect.stringMatching(/^backend:/)])
    );
  });

  it('given an unknown key, when parsed, then it is refused rather than ignored', () => {
    expect(problemsOf(`${MINIMAL}  colour: blue\n`)).toEqual([expect.stringMatching(/backend\.colour: unknown key/)]);
  });

  it('given a literal secret in the backend env, when parsed, then it is refused', () => {
    const text = `${MINIMAL}  env:\n    DIALOG_MODEL_API_KEY: sk-live-123\n`;
    expect(problemsOf(text)).toEqual([expect.stringMatching(/DIALOG_MODEL_API_KEY: a secret must be an op:\/\/ reference/)]);
  });

  it('given a secret as an op:// reference, when parsed, then it is kept as a reference', () => {
    const text = `${MINIMAL}  env:\n    DIALOG_MODEL_API_KEY: op://Vault/item/password\n`;
    const result = parseConfig(text, { home: HOME });
    expect(result.ok).toBe(true);
    expect(result.config.backend.secretEnv).toEqual({ DIALOG_MODEL_API_KEY: 'op://Vault/item/password' });
    expect(result.config.backend.env.DIALOG_MODEL_API_KEY).toBeUndefined();
  });

  it('given remote mode or a non-loopback control host, when parsed, then it is refused', () => {
    const text = `${MINIMAL}  env:\n    FOUNDRY_REMOTE_MODE: "true"\n    FOUNDRY_MCP_CONTROL_HOST: 0.0.0.0\n`;
    expect(problemsOf(text)).toEqual([
      expect.stringMatching(/FOUNDRY_REMOTE_MODE/),
      expect.stringMatching(/FOUNDRY_MCP_CONTROL_HOST/),
    ]);
  });

  it('given a tunnel whose token is a literal, when parsed, then it is refused', () => {
    const text = `${MINIMAL}tunnel:\n  hostname: foundry.example.net\n  token: eyJhIjoi\n  access_team_domain: team.cloudflareaccess.com\n`;
    expect(problemsOf(text)).toEqual([expect.stringMatching(/tunnel\.token: a secret must be an op:\/\/ or keychain/)]);
  });

  it('given a tunnel without an Access team domain, when parsed, then it is refused', () => {
    const text = `${MINIMAL}tunnel:\n  hostname: foundry.example.net\n  token: op://V/i/password\n`;
    expect(problemsOf(text)).toEqual([expect.stringMatching(/tunnel\.access_team_domain/)]);
  });

  it('given a complete tunnel, when parsed, then its public origin joins the allowed origins', () => {
    const text = `${MINIMAL}tunnel:\n  hostname: foundry.example.net\n  token: op://V/i/password\n  access_team_domain: team.cloudflareaccess.com\n`;
    const result = parseConfig(text, { home: HOME });
    expect(result.ok).toBe(true);
    expect(result.config.tunnel).toEqual({
      hostname: 'foundry.example.net',
      token: 'op://V/i/password',
      seedFrom: null,
      accessTeamDomain: 'team.cloudflareaccess.com',
      protocol: 'http2',
      edgeIpVersion: '4',
      cloudflared: 'cloudflared',
      metricsPort: 20242,
    });
    expect(result.config.backend.env.FOUNDRY_ALLOWED_ORIGINS).toBe('http://localhost:30001,https://foundry.example.net');
  });

  it('given a tunnel token in the Keychain seeded from 1Password, when parsed, then both references are kept', () => {
    const text = `${MINIMAL}tunnel:\n  hostname: foundry.example.net\n  token: keychain://table.foundry-tunnel/foundry-tunnel\n  seed_from: op://V/foundry-tunnel/password\n  access_team_domain: team.cloudflareaccess.com\n`;
    const result = parseConfig(text, { home: HOME });
    expect(result.ok).toBe(true);
    expect(result.config.tunnel.token).toBe('keychain://table.foundry-tunnel/foundry-tunnel');
    expect(result.config.tunnel.seedFrom).toBe('op://V/foundry-tunnel/password');
  });

  it('given seed_from with a token that is not in the Keychain, when parsed, then it is refused', () => {
    const text = `${MINIMAL}tunnel:\n  hostname: foundry.example.net\n  token: op://V/i/password\n  seed_from: op://V/i/password\n  access_team_domain: team.cloudflareaccess.com\n`;
    expect(problemsOf(text)).toEqual([expect.stringMatching(/tunnel\.seed_from: only seeds a keychain:\/\/ token/)]);
  });

  it('given a malformed keychain reference, when parsed, then it is refused', () => {
    const text = `${MINIMAL}tunnel:\n  hostname: foundry.example.net\n  token: keychain://only-a-service\n  access_team_domain: team.cloudflareaccess.com\n`;
    expect(problemsOf(text)).toEqual([expect.stringMatching(/tunnel\.token: a secret must be an op:\/\/ or keychain:\/\/<service>\/<account> reference/)]);
  });

  it('given a keychain reference with shell or flag characters, when parsed, then it is refused', () => {
    for (const ref of ['keychain://svc";rm/acct', 'keychain://-U/acct', 'keychain://svc/a\\cct']) {
      const text = `${MINIMAL}tunnel:\n  hostname: foundry.example.net\n  token: '${ref}'\n  access_team_domain: team.cloudflareaccess.com\n`;
      expect(problemsOf(text)).toEqual([expect.stringMatching(/tunnel\.token/)]);
    }
  });

  it('given a backend env that would change how Node or the loader runs, when parsed, then it is refused', () => {
    const text = `${MINIMAL}  env:\n    NODE_OPTIONS: --require /tmp/x.js\n    PATH: /tmp\n    DYLD_INSERT_LIBRARIES: /tmp/x.dylib\n`;
    expect(problemsOf(text)).toEqual([
      expect.stringMatching(/NODE_OPTIONS: refused/),
      expect.stringMatching(/PATH: refused/),
      expect.stringMatching(/DYLD_INSERT_LIBRARIES: refused/),
    ]);
  });

  it('given a wildcard allowed origin, when parsed, then it is refused', () => {
    const text = `${MINIMAL}  env:\n    FOUNDRY_ALLOWED_ORIGINS: "*"\n`;
    expect(problemsOf(text)).toEqual([expect.stringMatching(/FOUNDRY_ALLOWED_ORIGINS: each origin must be/)]);
  });

  it('given allowed origins set by hand, when parsed, then they are kept as written', () => {
    const text = `${MINIMAL}  env:\n    FOUNDRY_ALLOWED_ORIGINS: http://localhost:30001\n`;
    expect(parseConfig(text, { home: HOME }).config.backend.env.FOUNDRY_ALLOWED_ORIGINS).toBe('http://localhost:30001');
  });

  it('given a port out of range, when parsed, then it is refused', () => {
    expect(problemsOf(MINIMAL.replace('30001', '70000'))).toEqual([expect.stringMatching(/foundry\.port/)]);
  });

  it('given ollama with models, when parsed, then its URL must be loopback', () => {
    const text = `${MINIMAL}ollama:\n  url: http://192.168.1.5:11434\n  models: [gemma4:e4b]\n`;
    expect(problemsOf(text)).toEqual([expect.stringMatching(/ollama\.url: must be a loopback/)]);
  });
});
