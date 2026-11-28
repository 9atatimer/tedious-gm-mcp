/**
 * The table adapter: what the backend's queries do to the Foundry table,
 * against a fake Foundry port. Regression cover for Issue#52's second half:
 * Foundry 13 never tells a query handler who sent it, so the private-line
 * receiver must authenticate the GM another way.
 */

import { describe, expect, it, vi } from 'vitest';
import type { DialogActor, DialogUser, FoundryPort } from './foundry.js';
import { DialogTable, type PrivateLine } from './table.js';

// Constants

const Q = 'tedious-gm-mcp';

// Types

interface FakeTable {
  port: FoundryPort;
  users: Map<string, DialogUser>;
  actors: Map<string, DialogActor>;
  posted: unknown[];
  chatLog: string[];
  notify: ReturnType<typeof vi.fn>;
}

// Helpers

function fakeUser(id: string, isGM: boolean, extra: Partial<DialogUser> = {}): DialogUser {
  return { id, isGM, active: true, query: vi.fn(async () => undefined), ...extra };
}

function voiced(id: string, name: string, key: string): DialogActor {
  return {
    id,
    name,
    img: `${id}.png`,
    getFlag: (scope, flag) => (scope === Q && flag === 'tavern' ? { key } : undefined),
    testUserPermission: () => false,
  };
}

function character(id: string, name: string, ownerId: string): DialogActor {
  return {
    id,
    name,
    type: 'character',
    getFlag: () => undefined,
    testUserPermission: u => u.id === ownerId,
  };
}

function fakeTable(local: DialogUser = fakeUser('gm', true)): FakeTable {
  const users = new Map<string, DialogUser>([[local.id, local]]);
  const actors = new Map<string, DialogActor>();
  const posted: unknown[] = [];
  const chatLog: string[] = [];
  const notify = vi.fn();
  let next = 0;
  const port: FoundryPort = {
    localUser: () => local,
    user: id => users.get(id),
    users: () => [...users.values()],
    actor: id => actors.get(id),
    actors: () => [...actors.values()],
    sceneTokenActor: () => undefined,
    viewedScene: () => undefined,
    speakerFor: actor => ({ actor: actor.id, alias: actor.name }),
    createChatMessage: async data => {
      posted.push(data);
      next += 1;
      return { id: `m${next}` };
    },
    chatMessage: () => undefined,
    randomId: () => `r${(next += 1)}`,
    timeOfDay: () => '12:00:00',
    notify,
    plainText: html => html.replace(/<[^>]+>/g, '').trim(),
    appendToChatLog: html => {
      chatLog.push(html);
    },
    viewedSceneJournal: () => undefined,
    journals: () => [],
  };
  return { port, users, actors, posted, chatLog, notify };
}

// Behaviors

describe('posting as an NPC', () => {
  it('Given a voiced NPC, When the backend posts a public line, Then it is a chat message spoken by that NPC', async () => {
    const t = fakeTable();
    t.actors.set('npc1', voiced('npc1', 'Tobin', 'tobin'));
    const table = new DialogTable(t.port);
    const out = await table.postPublic({ npc: 'tobin', text: 'Ale is <two> coppers.' });
    expect(out).toEqual({ id: 'm1' });
    expect(t.posted).toEqual([
      {
        speaker: { actor: 'npc1', alias: 'Tobin' },
        content: '<p>Ale is &lt;two&gt; coppers.</p>',
      },
    ]);
  });

  it('Given no such voiced NPC, When the backend posts, Then nothing is posted and it gets an error', async () => {
    const t = fakeTable();
    const out = await new DialogTable(t.port).postPublic({ npc: 'nobody', text: 'Hi.' });
    expect(out.error).toMatch(/nobody/);
    expect(t.posted).toEqual([]);
  });
});

describe('private lines, sent', () => {
  function withParty() {
    const t = fakeTable();
    t.actors.set('npc1', voiced('npc1', 'Tobin', 'tobin'));
    t.actors.set('pc1', character('pc1', 'Ann', 'ann'));
    const ann = fakeUser('ann', false, { query: vi.fn(async () => ({ shown: true })) });
    const away = fakeUser('ann2', false, { active: false });
    t.users.set('ann', ann).set('ann2', away);
    return { t, ann, away };
  }

  it("Given an owner online, When the backend sends a private line, Then the GM sees it locally and only the character's owner is asked to show it", async () => {
    const { t, ann, away } = withParty();
    const table = new DialogTable(t.port);
    const out = await table.postPrivate({ npc: 'tobin', text: 'Psst <b>.', to: 'pc1' });
    expect(out.id).toMatch(/^private-/);
    expect(t.posted).toEqual([]);
    expect(t.chatLog).toHaveLength(1);
    expect(t.chatLog[0]).toContain('Psst &lt;b&gt;.');
    expect(t.chatLog[0]).toContain('privately to Ann');
    expect(ann.query).toHaveBeenCalledWith(
      `${Q}.dialogPrivateLine`,
      { line: out.id, from: 'gm', speaker: 'Tobin', img: 'npc1.png', text: 'Psst <b>.' },
      { timeout: 10000 }
    );
    expect(away.query).not.toHaveBeenCalled();
    const sent = { line: out.id!, text: 'Psst <b>.', speaker: 'Tobin', img: 'npc1.png', to: 'ann' };
    expect(await table.confirmPrivate(sent)).toBe(true);
    expect(await table.confirmPrivate({ ...sent, text: 'Something else.' })).toBe(false);
  });

  it('Given no owner receives it, When the backend sends a private line, Then it gets an error', async () => {
    const { t, ann } = withParty();
    (ann.query as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('timeout'));
    const out = await new DialogTable(t.port).postPrivate({
      npc: 'tobin',
      text: 'Psst.',
      to: 'pc1',
    });
    expect(out.error).toMatch(/no owner of Ann/);
  });

  it('Given an unknown character, When the backend sends a private line, Then it gets an error and nothing is shown', async () => {
    const { t } = withParty();
    const out = await new DialogTable(t.port).postPrivate({
      npc: 'tobin',
      text: 'Psst.',
      to: 'pc9',
    });
    expect(out.error).toBeTruthy();
    expect(t.chatLog).toEqual([]);
  });
});

describe('private lines, received', () => {
  const line = { line: 'private-1', from: 'gm', speaker: 'Tobin', img: 't.png', text: 'Psst.' };

  function receiver(gmAnswer: unknown) {
    const ann = fakeUser('ann', false);
    const t = fakeTable(ann);
    const gm = fakeUser('gm', true, { query: vi.fn(async () => gmAnswer) });
    const mallory = fakeUser('mallory', false, { query: vi.fn(async () => true) });
    t.users.set('gm', gm).set('mallory', mallory);
    return { t, gm, mallory, table: new DialogTable(t.port) };
  }

  it('Given a line the GM really sent, When the player receives it, Then the GM is asked and the line is shown to that player only', async () => {
    const { t, gm, table } = receiver(true);
    expect(await table.receivePrivateLine(line)).toEqual({ shown: true });
    expect(gm.query).toHaveBeenCalledWith(
      `${Q}.dialogConfirmPrivate`,
      { line: 'private-1', text: 'Psst.', speaker: 'Tobin', img: 't.png', to: 'ann' },
      { timeout: 5000 }
    );
    expect(t.chatLog).toHaveLength(1);
    expect(t.chatLog[0]).toContain('to you only');
  });

  it('Given a line the GM did not send, When a player receives it, Then it is refused', async () => {
    const { t, table } = receiver(false);
    await expect(table.receivePrivateLine(line)).rejects.toThrow(/not sent by the GM/);
    expect(t.chatLog).toEqual([]);
  });

  it('Given a line naming a player as its sender, When a player receives it, Then it is refused without asking that player', async () => {
    const { t, mallory, table } = receiver(true);
    await expect(table.receivePrivateLine({ ...line, from: 'mallory' })).rejects.toThrow(
      /not sent by the GM/
    );
    expect(mallory.query).not.toHaveBeenCalled();
    expect(t.chatLog).toEqual([]);
  });

  it('Given the GM client that sent a line, When a receiver asks back, Then the line confirms end to end', async () => {
    const gmUser = fakeUser('gm', true);
    const gmSide = fakeTable(gmUser);
    gmSide.actors.set('npc1', voiced('npc1', 'Tobin', 'tobin'));
    gmSide.actors.set('pc1', character('pc1', 'Ann', 'ann'));
    const gmTable = new DialogTable(gmSide.port);
    const annSide = fakeTable(fakeUser('ann', false));
    const annTable = new DialogTable(annSide.port);
    annSide.users.set(
      'gm',
      fakeUser('gm', true, {
        query: vi.fn(async (_name: string, d: unknown) => gmTable.confirmPrivate(d as never)),
      })
    );
    gmSide.users.set(
      'ann',
      fakeUser('ann', false, {
        query: vi.fn(async (_name: string, d: unknown) => annTable.receivePrivateLine(d as never)),
      })
    );
    const out = await gmTable.postPrivate({ npc: 'tobin', text: 'Psst.', to: 'pc1' });
    expect(out.id).toBeTruthy();
    expect(annSide.chatLog).toHaveLength(1);
  });
});

describe('private lines, replayed', () => {
  /** The GM client and two players' clients, each query answered by the other side's table. */
  function party() {
    const gmSide = fakeTable(fakeUser('gm', true));
    gmSide.actors.set('npc1', voiced('npc1', 'Tobin', 'tobin'));
    gmSide.actors.set('pc1', character('pc1', 'Ann', 'ann'));
    const gmTable = new DialogTable(gmSide.port);
    const asksGm = fakeUser('gm', true, {
      query: vi.fn(async (_name: string, d: unknown) => gmTable.confirmPrivate(d as never)),
    });
    const annSide = fakeTable(fakeUser('ann', false));
    const bobSide = fakeTable(fakeUser('bob', false));
    annSide.users.set('gm', asksGm);
    bobSide.users.set('gm', asksGm);
    const annTable = new DialogTable(annSide.port);
    const bobTable = new DialogTable(bobSide.port);
    const delivered: PrivateLine[] = [];
    gmSide.users.set(
      'ann',
      fakeUser('ann', false, {
        query: vi.fn(async (_name: string, d: unknown) => {
          delivered.push(d as PrivateLine);
          return annTable.receivePrivateLine(d as PrivateLine);
        }),
      })
    );
    return { gmTable, annSide, bobSide, annTable, bobTable, delivered };
  }

  it('Given a genuine private line, When its recipient receives it, Then it is shown', async () => {
    const p = party();
    await p.gmTable.postPrivate({ npc: 'tobin', text: 'Psst.', to: 'pc1' });
    expect(p.annSide.chatLog).toHaveLength(1);
  });

  it('Given a recipient replays a real line under a forged speaker, When it is received, Then it is refused', async () => {
    const p = party();
    await p.gmTable.postPrivate({ npc: 'tobin', text: 'Psst.', to: 'pc1' });
    const real = p.delivered[0]!;
    await expect(p.annTable.receivePrivateLine({ ...real, speaker: 'The Mayor' })).rejects.toThrow(
      /not sent by the GM/
    );
    await expect(p.annTable.receivePrivateLine({ ...real, img: 'mayor.png' })).rejects.toThrow(
      /not sent by the GM/
    );
    expect(p.annSide.chatLog).toHaveLength(1);
  });

  it('Given a recipient replays a real line to another player, When that player receives it, Then it is refused', async () => {
    const p = party();
    await p.gmTable.postPrivate({ npc: 'tobin', text: 'Psst.', to: 'pc1' });
    await expect(p.bobTable.receivePrivateLine(p.delivered[0]!)).rejects.toThrow(
      /not sent by the GM/
    );
    expect(p.bobSide.chatLog).toEqual([]);
  });
});

describe('GM notices', () => {
  it('Given a notice worded by the backend, When it arrives, Then it is shown as given, and an urgent one stays until dismissed', async () => {
    const t = fakeTable();
    const table = new DialogTable(t.port);
    await table.notifyGm({ text: 'Eden asked Tobin about secret F12', urgent: true });
    await table.notifyGm({ text: 'Eden tried to persuade Tobin: F04 success', urgent: false });
    expect(t.notify).toHaveBeenCalledWith('warn', 'NPC dialog: Eden asked Tobin about secret F12', {
      permanent: true,
    });
    expect(t.notify).toHaveBeenCalledWith(
      'info',
      'NPC dialog: Eden tried to persuade Tobin: F04 success',
      { permanent: false }
    );
    expect(table.notices()).toEqual([
      '12:00:00 Eden asked Tobin about secret F12',
      '12:00:00 Eden tried to persuade Tobin: F04 success',
    ]);
  });

  it('Given more notices than the log keeps, When another arrives, Then the oldest is dropped', async () => {
    const table = new DialogTable(fakeTable().port);
    for (let i = 0; i < 51; i += 1) await table.notifyGm({ text: `n${i}`, urgent: false });
    expect(table.notices()).toHaveLength(50);
    expect(table.notices()[0]).toBe('12:00:00 n1');
  });
});

describe('overrule', () => {
  it('The GM overrules a reply: Given a posted public line, When withdrawn, Then it is deleted for everyone and the GM keeps a copy in the notices and its own chat log', async () => {
    const t = fakeTable();
    const del = vi.fn(async () => undefined);
    t.port.chatMessage = id =>
      id === 'm1'
        ? {
            id: 'm1',
            content: '<p>The thief was Wren.</p>',
            speaker: { alias: 'Tobin' },
            delete: del,
          }
        : undefined;
    const table = new DialogTable(t.port);
    expect(await table.withdraw({ id: 'm1' })).toEqual({ success: true });
    expect(del).toHaveBeenCalled();
    expect(table.notices().at(-1)).toMatch(/overruled Tobin: "The thief was Wren\."/);
    expect(t.chatLog).toHaveLength(1);
    expect(t.chatLog[0]).toContain('The thief was Wren.');
    expect(t.chatLog[0]).toContain('overruled; players no longer see this');
  });

  it('Given a line that is gone, When withdrawn, Then nothing happens and it reports failure', async () => {
    const t = fakeTable();
    const table = new DialogTable(t.port);
    expect(await table.withdraw({ id: 'gone' })).toEqual({ success: false });
    expect(table.notices()).toEqual([]);
  });
});

describe('what the backend reads', () => {
  function flagged(pkg: unknown) {
    return {
      getFlag: (scope: string, key: string) =>
        scope === Q && key === 'scenePackage' ? pkg : undefined,
    };
  }

  it("Given the viewed scene's journal holds a scene package, When the backend asks, Then that package is returned", async () => {
    const t = fakeTable();
    t.port.viewedSceneJournal = () => flagged({ scene: 'tavern' });
    t.port.journals = () => [flagged({ scene: 'other' })];
    expect(await new DialogTable(t.port).scenePackage()).toEqual({ scene: 'tavern' });
  });

  it('Given only some other journal holds one, When the backend asks, Then that one is returned, else null', async () => {
    const t = fakeTable();
    t.port.journals = () => [flagged(undefined), flagged({ scene: 'other' })];
    expect(await new DialogTable(t.port).scenePackage()).toEqual({ scene: 'other' });
    t.port.journals = () => [];
    expect(await new DialogTable(t.port).scenePackage()).toBeNull();
  });

  it('Given player-owned characters, When the backend asks, Then each is listed with race and classes', async () => {
    const t = fakeTable();
    t.actors.set('pc1', {
      ...character('pc1', 'Ann', 'ann'),
      hasPlayerOwner: true,
      system: { details: { race: { name: 'Elf' } } },
      items: [
        { type: 'class', name: 'Rogue' },
        { type: 'weapon', name: 'Dagger' },
      ],
    });
    t.actors.set('pc2', {
      ...character('pc2', 'Bo', 'bo'),
      hasPlayerOwner: true,
      system: { details: { race: 'Dwarf' } },
    });
    t.actors.set('npc1', voiced('npc1', 'Tobin', 'tobin'));
    expect(await new DialogTable(t.port).playerCharacters()).toEqual([
      { key: 'pc1', name: 'Ann', race: 'Elf', classes: ['Rogue'] },
      { key: 'pc2', name: 'Bo', race: 'Dwarf', classes: [] },
    ]);
  });
});
