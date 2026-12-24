import { describe, expect, it } from 'vitest';
import { FakeMechanism, FakeRefusalRecord } from '../testing/fakes.js';
import type { Session } from '../ports.js';
import { stopGameAgent } from './stop.js';

const session: Session = {
  id: 'session-1',
  harness: 'claude-code',
  startedAt: new Date(0),
  sandbox: {
    id: 'seatbelt-1',
    mechanism: 'seatbelt',
    spec: {
      provider: { host: 'p', port: 443 },
      controlChannel: { host: '127.0.0.1', port: 31414 },
      workspace: '/ws',
      givenPaths: [],
      readOnlyInWorkspace: [],
    },
  },
};

describe('stopping the game agent', () => {
  it('Given the agent running, When the GM stops it, Then the mechanism ends the session within the stop time', async () => {
    const mechanism = new FakeMechanism('seatbelt', new FakeRefusalRecord());
    expect(await stopGameAgent(session, { stopCeilingMs: 5000 }, { mechanism })).toEqual({
      kind: 'stopped',
    });
    expect(mechanism.stopped).toEqual([{ sessionId: 'session-1', graceMs: 5000 }]);
  });

  it('Given a session that outlives the stop time, When the GM stops it, Then the GM is told it was killed', async () => {
    const mechanism = new FakeMechanism('seatbelt', new FakeRefusalRecord());
    mechanism.stopResult = 'killed';
    expect(await stopGameAgent(session, { stopCeilingMs: 5000 }, { mechanism })).toEqual({
      kind: 'killed',
    });
  });
});
