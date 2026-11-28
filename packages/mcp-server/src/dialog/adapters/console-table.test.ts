import { describe, expect, it } from 'vitest';
import { noticeDescriber } from '../application/gm-service.js';
import type { ScenePackageSource } from '../ports.js';
import { FakeTable, FixedCharacters } from '../testing/fakes.js';
import { ConsoleTable } from './console-table.js';
import { FoundryTableGateway } from './foundry-adapters.js';

/** A scene source that cannot load, counting each attempt. */
function failingSource(): ScenePackageSource & { loads: number } {
  const source = {
    loads: 0,
    load: async () => {
      source.loads += 1;
      throw new Error('No scene package is loaded in the world');
    },
  };
  return source;
}

const ann = { key: 'a1', name: 'Ann', traits: { race: 'Human', classes: [], factions: [] } };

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

  it('Given the scene cannot be loaded, When a notice is sent, Then it is worded with raw keys, published and still sent to the table', async () => {
    const inner = new FakeTable();
    const seen: unknown[] = [];
    const describe = noticeDescriber(failingSource(), new FixedCharacters([ann]));
    const table = new ConsoleTable(inner, d => seen.push(d), describe);
    await table.notifyGm({ kind: 'unjudged-roll', npc: 'tobin', character: 'a1' });
    expect(seen).toEqual([{ text: "Ann's roll against tobin could not be judged", urgent: false }]);
    expect(inner.notices).toEqual([{ kind: 'unjudged-roll', npc: 'tobin', character: 'a1' }]);
  });

  it('Given the console and the Foundry table both word a notice, When it is sent, Then the scene is loaded once', async () => {
    const source = failingSource();
    const describe = noticeDescriber(source, new FixedCharacters([ann]));
    const sent: unknown[] = [];
    const foundry = new FoundryTableGateway(async (_name, data) => void sent.push(data), describe);
    const table = new ConsoleTable(foundry, () => {}, describe);
    await table.notifyGm({ kind: 'unjudged-roll', npc: 'tobin', character: 'a1' });
    expect(sent).toEqual([{ text: "Ann's roll against tobin could not be judged", urgent: false }]);
    expect(source.loads).toBe(1);
  });
});
