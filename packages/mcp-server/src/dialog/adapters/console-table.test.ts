import { describe, expect, it } from 'vitest';
import { FakeTable } from '../testing/fakes.js';
import { ConsoleTable } from './console-table.js';

describe('ConsoleTable', () => {
  it('Given a GM notice, When sent, Then the console receives its words and the table still gets the notice', async () => {
    const inner = new FakeTable();
    const seen: unknown[] = [];
    const table = new ConsoleTable(
      inner,
      d => seen.push(d),
      n => ({ text: `worded ${n.kind}`, urgent: false })
    );
    await table.notifyGm({ kind: 'unjudged-roll', npc: 'tobin', character: 'a1' });
    expect(seen).toEqual([{ text: 'worded unjudged-roll', urgent: false }]);
    expect(inner.notices).toEqual([{ kind: 'unjudged-roll', npc: 'tobin', character: 'a1' }]);
  });

  it('Given lines, When posted or withdrawn, Then they pass straight to the table', async () => {
    const inner = new FakeTable();
    const table = new ConsoleTable(
      inner,
      () => {},
      () => ({ text: '', urgent: false })
    );
    const id = await table.postPublic('tobin', 'Hi.');
    expect(await table.withdraw(id)).toBe(true);
    expect(await table.postPrivate('tobin', 'Psst.', 'a1')).toBe('line-2');
  });
});
