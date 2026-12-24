import { describe, expect, it } from 'vitest';
import { buildSpec } from './spec.js';
import type { AgentKit, SandboxParameters } from './spec.js';

const params: SandboxParameters = {
  provider: { host: 'api.example.test', port: 443 },
  controlChannel: { host: '127.0.0.1', port: 31414 },
  workspace: '/state/game-agent/ws',
  forbiddenRoots: ['/repos', '/campaigns'],
  systemReadPaths: ['/usr/lib'],
  checkCeilingMs: 1000,
  stopCeilingMs: 1000,
};
const kit: AgentKit = {
  harness: 'claude-code',
  kitDir: '/state/game-agent/kit',
  readPaths: ['/opt/harness'],
  settingsPaths: ['/state/game-agent/ws/config/settings.json'],
};

describe('the sandbox spec', () => {
  it('Given sound parameters and a kit, When the spec is built, Then the given paths are the kit, its reads and the system reads', () => {
    const result = buildSpec(params, kit);
    expect(result.ok && result.spec.givenPaths).toEqual([
      '/state/game-agent/kit',
      '/opt/harness',
      '/usr/lib',
    ]);
  });

  it('Given a wildcard provider, When the spec is built, Then it is refused', () => {
    expect(buildSpec({ ...params, provider: { host: '*', port: 443 } }, kit)).toEqual({
      ok: false,
      reason: 'the model provider destination is a wildcard',
    });
  });

  it('Given a workspace inside a repository, When the spec is built, Then it is refused', () => {
    expect(buildSpec({ ...params, workspace: '/repos/tedious/ws' }, kit)).toEqual({
      ok: false,
      reason: 'the workspace /repos/tedious/ws is inside /repos',
    });
  });

  it('Given a workspace whose name only starts like a forbidden root, When the spec is built, Then it is accepted', () => {
    expect(buildSpec({ ...params, workspace: '/reposx/ws' }, kit).ok).toBe(true);
  });

  it('Given a workspace that contains a forbidden root, When the spec is built, Then it is refused', () => {
    expect(buildSpec({ ...params, workspace: '/' }, kit)).toEqual({
      ok: false,
      reason: 'the workspace / contains /repos',
    });
  });

  it('Given a workspace path that climbs out with .., When the spec is built, Then it is refused', () => {
    expect(buildSpec({ ...params, workspace: '/state/ws/../../repos/x' }, kit)).toEqual({
      ok: false,
      reason: 'the workspace /state/ws/../../repos/x is not an absolute, normalised path',
    });
  });

  it('Given a relative kit path, When the spec is built, Then it is refused', () => {
    expect(buildSpec(params, { ...kit, kitDir: 'kit' })).toEqual({
      ok: false,
      reason: 'the kit kit is not an absolute, normalised path',
    });
  });

  it('Given a kit inside the workspace, When the spec is built, Then it is refused, because the agent could rewrite it', () => {
    expect(buildSpec(params, { ...kit, kitDir: '/state/game-agent/ws/kit' })).toEqual({
      ok: false,
      reason: 'the kit /state/game-agent/ws/kit is inside the workspace',
    });
  });
});
