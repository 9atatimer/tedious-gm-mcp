/**
 * Regression cover for Issue#52: Foundry 13 calls a query handler as
 * handler(queryData, {timeout}) and never passes the sender, so a guard that
 * looked for a `user` key let every player query through.
 */

import { describe, expect, it, vi } from 'vitest';
import { refuseUserQueries } from './query-guard.js';

describe('refuseUserQueries', () => {
  it('Given a call the way Foundry dispatches a user query, When it arrives, Then it is refused and the handler never runs', () => {
    const handler = vi.fn(() => 'ran');
    const guarded = refuseUserQueries('tedious-gm-mcp.deleteScene', handler);
    expect(() => guarded({ id: 's1' }, { timeout: undefined })).toThrow(/MCP bridge/);
    expect(() => guarded({ id: 's1' }, {})).toThrow(/MCP bridge/);
    expect(handler).not.toHaveBeenCalled();
  });

  it('Given a call the way the bridge makes it, When it arrives, Then the handler runs', () => {
    const guarded = refuseUserQueries('tedious-gm-mcp.listActors', (data: { n: number }) => data.n + 1);
    expect(guarded({ n: 1 })).toBe(2);
  });
});
