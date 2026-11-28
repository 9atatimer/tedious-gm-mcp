/**
 * The table adapter: what the backend's queries do to the Foundry table,
 * against a fake Foundry port. Regression cover for Issue#52's second half:
 * Foundry 13 never tells a query handler who sent it, so the private-line
 * receiver must authenticate the GM another way.
 */

import { describe, expect, it, vi } from 'vitest';
import type { DialogActor, DialogUser, FoundryPort } from './foundry.js';
import { DialogTable } from './table.js';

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
    expect(await table.confirmPrivate({ line: out.id!, text: 'Psst <b>.' })).toBe(true);
    expect(await table.confirmPrivate({ line: out.id!, text: 'Something else.' })).toBe(false);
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
