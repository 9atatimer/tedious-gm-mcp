import { describe, expect, it } from 'vitest';
import {
  FoundryPlayerCharacters,
  FoundryTableGateway,
  JournalScenePackage,
} from './foundry-adapters.js';

/** A describer that names the notice's kind, so a test can see it was used. */
const wordsOf = (n: { kind: string }) => ({
  text: `described ${n.kind}`,
  urgent: n.kind === 'escalation',
});

function fakeQuery(answers: Record<string, unknown>) {
  const calls: { name: string; data: unknown }[] = [];
  const query = async (name: string, data?: unknown) => {
    calls.push({ name, data });
    return answers[name];
  };
  return { query, calls };
}

describe('FoundryTableGateway', () => {
  it('Given a public line, When posted, Then it asks the module to post as the NPC and returns the line id', async () => {
    const q = fakeQuery({ 'tedious-gm-mcp.dialogPostPublic': { id: 'msg1' } });
    expect(await new FoundryTableGateway(q.query, wordsOf).postPublic('hesk', 'Stew.')).toBe(
      'msg1'
    );
    expect(q.calls).toEqual([
      { name: 'tedious-gm-mcp.dialogPostPublic', data: { npc: 'hesk', text: 'Stew.' } },
    ]);
  });

  it('Given a private line, When posted, Then it names the one character it is for', async () => {
    const q = fakeQuery({ 'tedious-gm-mcp.dialogPostPrivate': { id: 'p1' } });
    expect(
      await new FoundryTableGateway(q.query, wordsOf).postPrivate('hesk', 'Psst.', 'actor-ann')
    ).toBe('p1');
    expect(q.calls[0]).toEqual({
      name: 'tedious-gm-mcp.dialogPostPrivate',
      data: { npc: 'hesk', text: 'Psst.', to: 'actor-ann' },
    });
  });

  it('Given a GM notice or an overrule, When sent, Then each goes to its own module query', async () => {
    const q = fakeQuery({});
    const g = new FoundryTableGateway(q.query, wordsOf);
    await g.notifyGm({ kind: 'ai-unavailable', npc: 'hesk', character: 'a' });
    await g.withdraw('msg1');
    expect(q.calls.map(c => c.name)).toEqual([
      'tedious-gm-mcp.dialogNotifyGm',
      'tedious-gm-mcp.dialogWithdraw',
    ]);
  });

  it('Given the module answers without an id, When a line is posted, Then it rejects', async () => {
    const q = fakeQuery({ 'tedious-gm-mcp.dialogPostPublic': { error: 'no actor' } });
    await expect(
      new FoundryTableGateway(q.query, wordsOf).postPublic('ghost', 'x')
    ).rejects.toThrow(/no actor/);
  });
});

describe('JournalScenePackage', () => {
  it('Given the module returns a package, When loaded, Then it is parsed and checked', async () => {
    const raw = {
      scene: 'T',
      facts: [],
      rumors: [],
      ambient: [],
      npcs: { hesk: { deflections: ['No.'] } },
    };
    const q = fakeQuery({ 'tedious-gm-mcp.dialogScenePackage': raw });
    const pkg = await new JournalScenePackage(q.query).load();
    expect(pkg.voicedNpcs.map(n => n.key)).toEqual(['hesk']);
  });

  it('Given no scene package is loaded in the world, When loaded, Then it rejects', async () => {
    const q = fakeQuery({ 'tedious-gm-mcp.dialogScenePackage': null });
    await expect(new JournalScenePackage(q.query).load()).rejects.toThrow(/scene package/i);
  });
});

describe('FoundryPlayerCharacters', () => {
  it('Given the module lists the characters, When refreshed, Then each can be looked up by key', async () => {
    const q = fakeQuery({
      'tedious-gm-mcp.dialogPlayerCharacters': [
        { key: 'a1', name: 'Rogart', race: 'Half-Orc', classes: ['Rogue'] },
      ],
    });
    const pcs = new FoundryPlayerCharacters(q.query);
    await pcs.refresh();
    expect(pcs.get('a1')).toEqual({
      key: 'a1',
      name: 'Rogart',
      traits: { race: 'Half-Orc', classes: ['Rogue'], factions: ['strangers', 'adventurers'] },
    });
    expect(pcs.all()).toHaveLength(1);
  });
});

describe('FoundryTableGateway notices', () => {
  it('Given a GM notice, When sent, Then the module receives its words and urgency, not the notice', async () => {
    const q = fakeQuery({});
    await new FoundryTableGateway(q.query, wordsOf).notifyGm({
      kind: 'ai-unavailable',
      npc: 'hesk',
      character: 'a',
    });
    expect(q.calls).toEqual([
      {
        name: 'tedious-gm-mcp.dialogNotifyGm',
        data: { text: 'described ai-unavailable', urgent: false },
      },
    ]);
  });
});
