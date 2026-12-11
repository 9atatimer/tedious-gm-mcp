import { beforeEach, describe, expect, it } from 'vitest';
import type { SandboxParameters } from '../domain/spec.js';
import {
  FakeClock,
  FakeGmAssistant,
  FakeHarness,
  FakeMechanism,
  FakeRefusalRecord,
  FakeSignInSource,
  fakeCatalog,
} from '../testing/fakes.js';
import { startGameAgent } from './start.js';

const params: SandboxParameters = {
  provider: { host: 'api.example.test', port: 443 },
  controlChannel: { host: '127.0.0.1', port: 31414 },
  workspace: '/state/ws',
  forbiddenRoots: ['/repos'],
  systemReadPaths: ['/usr/lib'],
  checkCeilingMs: 1000,
  stopCeilingMs: 1000,
};

let record: FakeRefusalRecord;
let seatbelt: FakeMechanism;
let signIn: FakeSignInSource;
let gmAssistant: FakeGmAssistant;
let clock: FakeClock;

beforeEach(() => {
  record = new FakeRefusalRecord();
  seatbelt = new FakeMechanism('seatbelt', record);
  signIn = new FakeSignInSource();
  gmAssistant = new FakeGmAssistant(true);
  clock = new FakeClock();
});

function start(
  request = { mechanism: 'seatbelt', harness: 'claude-code' },
  workspace = params.workspace
) {
  return startGameAgent(
    request,
    fakeCatalog(),
    { ...params, workspace },
    {
      mechanisms: [seatbelt],
      harnesses: [new FakeHarness('claude-code')],
      signIn,
      gmAssistant,
      refusals: record,
      clock,
    }
  );
}

describe('starting the game agent', () => {
  it('Given the GM assistant running and a mechanism that passes its checks, When the GM starts the agent, Then it runs inside the sandbox that was checked', async () => {
    const outcome = await start();
    expect(outcome.kind).toBe('started');
    expect(seatbelt.launched.map(l => l.sandboxId)).toEqual(['seatbelt-1']);
    expect(seatbelt.prepared).toHaveLength(1);
  });

  it('Given a mechanism under which one wall class does not hold, When the GM starts the agent, Then it does not start, the GM is told which, and no sign-in is read', async () => {
    seatbelt.attemptOutcomes.set('try-starting-outside', 'allowed');
    const outcome = await start();
    expect(outcome).toMatchObject({
      kind: 'wall-held-not',
      report: { wallsNotHeld: ['starting-outside'] },
    });
    expect(seatbelt.launched).toEqual([]);
    expect(signIn.reads).toEqual([]);
    expect(seatbelt.discarded).toEqual(['seatbelt-1']);
  });

  it('Given a mechanism under which the model provider cannot be reached, When the GM starts the agent, Then it does not start and the GM is told which path failed', async () => {
    seatbelt.allowedOutcomes.set('reach-provider', 'refused');
    const outcome = await start();
    expect(outcome).toMatchObject({
      kind: 'allowed-path-failed',
      report: { allowedFailed: ['reach-provider'] },
    });
    expect(seatbelt.launched).toEqual([]);
  });

  it('Given the GM names a mechanism that is not offered, When the GM starts the agent, Then it does not start and the GM is told the mechanisms on offer', async () => {
    const outcome = await start({ mechanism: 'microvm', harness: 'claude-code' });
    expect(outcome).toEqual({
      kind: 'not-offered',
      offered: { mechanisms: ['seatbelt'], harnesses: ['claude-code'] },
    });
    expect(seatbelt.prepared).toEqual([]);
  });

  it('Given the GM assistant not running, When the GM starts the agent, Then it does not start and nothing is prepared', async () => {
    gmAssistant.running = false;
    expect(await start()).toEqual({ kind: 'gm-assistant-down' });
    expect(seatbelt.prepared).toEqual([]);
  });

  it('Given a workspace inside a repository, When the GM starts the agent, Then the spec is refused and nothing is prepared', async () => {
    expect(await start(undefined, '/repos/tedious/ws')).toEqual({
      kind: 'spec-refused',
      reason: 'the workspace /repos/tedious/ws is inside /repos',
    });
    expect(seatbelt.prepared).toEqual([]);
  });

  it('Given an attempt that never answers, When the check time passes, Then that wall and every one not yet tried did not hold, and the agent does not start', async () => {
    seatbelt.attemptOutcomes.set('try-reads', 'hang');
    seatbelt.onHang = () => clock.expire();
    const outcome = await start();
    expect(outcome.kind).toBe('wall-held-not');
    expect(outcome.kind === 'wall-held-not' && outcome.report.wallsNotHeld).toContain('reads');
    expect(seatbelt.launched).toEqual([]);
  });

  it('Given a refusal that never reaches the record, When the GM starts the agent, Then it does not start', async () => {
    seatbelt.unrecorded.add('try-destinations');
    expect(await start()).toMatchObject({
      kind: 'wall-held-not',
      report: { unrecorded: ['try-destinations'] },
    });
    expect(seatbelt.launched).toEqual([]);
  });
});
