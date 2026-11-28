/**
 * The module's NPC dialog half, against stubbed Foundry globals.
 * Regression cover for Issue#52's second half: Foundry 13 never tells a query
 * handler who sent it, so the private-line receiver must authenticate the GM
 * another way.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listenForPlayerLines, registerDialogQueries, registerPrivateLine } from './dialog.js';

const Q = 'tedious-gm-mcp';
let queries: Record<string, (data: any, ctx?: any) => any>;
let hooks: Record<string, (...args: any[]) => any>;
let users: Map<string, any>;
let actors: Map<string, any>;

function user(id: string, isGM: boolean, extra: object = {}) {
  return { id, isGM, active: true, targets: new Set(), query: vi.fn(), ...extra };
}

beforeEach(() => {
  queries = {};
  hooks = {};
  users = new Map();
  actors = new Map();
  const collection = (m: Map<string, any>) => ({
    get: (id: string) => m.get(id),
    find: (f: (x: any) => boolean) => [...m.values()].find(f),
    filter: (f: (x: any) => boolean) => [...m.values()].filter(f),
  });
  vi.stubGlobal('CONFIG', { queries });
  vi.stubGlobal('Hooks', {
    on: (name: string, fn: any) => {
      hooks[name] = fn;
    },
  });
  vi.stubGlobal('document', {
    querySelector: () => null,
    createElement: () => {
      let html = '';
      return {
        set innerHTML(v: string) {
          html = v;
        },
        get textContent() {
          return html.replace(/<[^>]+>/g, '');
        },
      };
    },
  });
  vi.stubGlobal('foundry', {
    utils: { randomID: () => `id${Math.random().toString(36).slice(2, 12)}` },
  });
  vi.stubGlobal('ui', { notifications: { info: vi.fn(), warn: vi.fn() } });
  vi.stubGlobal('game', {
    users: collection(users),
    actors: collection(actors),
    user: undefined,
    scenes: { viewed: null },
    messages: collection(new Map()),
  });
});

function setMe(u: any) {
  (globalThis as any).game.user = u;
}

describe('private lines', () => {
  it('Given a line the GM really sent, When the player receives it, Then it is shown', async () => {
    const gm = user('gm', true);
    const ann = user('ann', false);
    users.set('gm', gm).set('ann', ann);
    actors.set('npc1', {
      id: 'npc1',
      name: 'Tobin',
      img: 't.png',
      getFlag: () => ({ key: 'tobin' }),
    });
    actors.set('pc1', { id: 'pc1', name: 'Ann', testUserPermission: (u: any) => u.id === 'ann' });
    setMe(gm);
    registerDialogQueries();
    registerPrivateLine();
    // The GM's query to Ann runs Ann's receiver, which asks the GM back.
    ann.query.mockImplementation(async (_name: string, data: any) => {
      gm.query.mockImplementation(async (name: string, d: any) => queries[name]!(d));
      return queries[`${Q}.dialogPrivateLine`]!(data, { timeout: 10000 });
    });
    const out = await queries[`${Q}.dialogPostPrivate`]!({
      npc: 'tobin',
      text: 'Psst.',
      to: 'pc1',
    });
    expect(out.id).toBeTruthy();
    expect(ann.query).toHaveBeenCalledTimes(1);
  });

  it('Given a line a player forged, When another player receives it, Then it is refused', async () => {
    const gm = user('gm', true, {
      query: vi.fn(async (name: string, d: any) => queries[name]!(d)),
    });
    const mallory = user('mallory', false);
    users.set('gm', gm).set('mallory', mallory);
    setMe(gm);
    registerDialogQueries();
    registerPrivateLine();
    const forged = {
      line: 'fake',
      from: 'gm',
      speaker: 'Tobin',
      text: 'The GM says you may leave.',
    };
    await expect(queries[`${Q}.dialogPrivateLine`]!(forged, { timeout: 10000 })).rejects.toThrow(
      /not sent by the GM/
    );
    const fromPlayer = { ...forged, from: 'mallory' };
    await expect(
      queries[`${Q}.dialogPrivateLine`]!(fromPlayer, { timeout: 10000 })
    ).rejects.toThrow(/not sent by the GM/);
  });
});

describe('listenForPlayerLines', () => {
  function setup() {
    const gm = user('gm', true);
    const ann = user('ann', false, { character: undefined });
    const bob = user('bob', false);
    users.set('gm', gm).set('ann', ann).set('bob', bob);
    actors.set('pcA', {
      id: 'pcA',
      type: 'character',
      testUserPermission: (u: any) => u.id === 'ann',
    });
    setMe(gm);
    const emit = vi.fn();
    listenForPlayerLines(emit, () => true);
    return { emit, ann, bob };
  }
  const line = (author: any, extra: object = {}) => ({
    author,
    content: '<p>Tobin, hi</p>',
    speaker: { actor: 'pcA' },
    rolls: [],
    whisper: [],
    ...extra,
  });

  it('Given a player speaking as their own character, When the line is posted, Then it is forwarded', () => {
    const { emit, ann } = setup();
    hooks.createChatMessage!(line(ann));
    expect(emit).toHaveBeenCalledWith('dialog-line', {
      character: 'pcA',
      text: 'Tobin, hi',
      targeted: [],
    });
  });

  it("Given a player speaking as someone else's character, When the line is posted, Then it is not forwarded", () => {
    const { emit, bob } = setup();
    hooks.createChatMessage!(line(bob));
    expect(emit).not.toHaveBeenCalled();
  });

  it('Given a whisper, When it is posted, Then it is not forwarded', () => {
    const { emit, ann } = setup();
    hooks.createChatMessage!(line(ann, { whisper: ['gm'] }));
    expect(emit).not.toHaveBeenCalled();
  });
});

describe('rolls and GM commands', () => {
  function setup() {
    const gm = user('gm', true);
    const ann = user('ann', false, {
      targets: new Set([{ actor: { getFlag: () => ({ key: 'tobin' }) } }]),
    });
    users.set('gm', gm).set('ann', ann);
    actors.set('pcA', {
      id: 'pcA',
      type: 'character',
      testUserPermission: (u: any) => u.id === 'ann',
    });
    setMe(gm);
    const emit = vi.fn();
    listenForPlayerLines(emit, () => true);
    return { emit, gm, ann };
  }

  it("Given a player's dnd5e skill roll at a targeted NPC, When the card is posted, Then the roll goes to the backend", () => {
    const { emit, ann } = setup();
    hooks.createChatMessage!({
      author: ann,
      content: '',
      speaker: { actor: 'pcA' },
      whisper: [],
      rolls: [{ total: 17 }],
      flags: { dnd5e: { roll: { type: 'skill', skillId: 'per' } } },
    });
    // The module forwards the message's flags and rolls uninterpreted; only the game system reads them.
    expect(emit).toHaveBeenCalledWith('dialog-roll', {
      character: 'pcA',
      targeted: ['tobin'],
      message: {
        flags: { dnd5e: { roll: { type: 'skill', skillId: 'per' } } },
        rolls: [{ total: 17 }],
      },
    });
  });

  it('Given GM chat that only starts like a command, When it is sent, Then it is posted as ordinary chat', () => {
    const { emit } = setup();
    expect(hooks.chatMessage!(null, '!npc, silence tobin', {})).not.toBe(false);
    expect(hooks.chatMessage!(null, '!npcs are fun', {})).not.toBe(false);
    expect(emit).not.toHaveBeenCalled();
  });

  it('Given the GM types an !npc command, When it is sent, Then it goes to the backend and is never posted', () => {
    const { emit } = setup();
    expect(hooks.chatMessage!(null, '!npc silence tobin', {})).toBe(false);
    expect(emit).toHaveBeenCalledWith('dialog-gm', { text: '!npc silence tobin' });
  });

  it('Given ordinary GM chat, When it is sent, Then it is left alone', () => {
    const { emit } = setup();
    expect(hooks.chatMessage!(null, 'Roll initiative.', {})).not.toBe(false);
    expect(emit).not.toHaveBeenCalled();
  });
});

describe('targets travel with the message', () => {
  it("Given a player targeting an NPC, When their client creates a message, Then the NPC's key is stamped on it", () => {
    const ann = user('ann', false, {
      targets: new Set([
        { actor: { getFlag: () => ({ key: 'tobin' }) } },
        { actor: { getFlag: () => undefined } },
      ]),
    });
    users.set('ann', ann);
    setMe(ann);
    listenForPlayerLines(vi.fn(), () => false);
    const msg = { updateSource: vi.fn() };
    hooks.preCreateChatMessage!(msg);
    expect(msg.updateSource).toHaveBeenCalledWith({ 'flags.tedious-gm-mcp.targets': ['tobin'] });
  });

  it('Given a stamped message, When the GM client forwards it, Then the stamped targets are used, not the GM view of the author', () => {
    const gm = user('gm', true);
    const ann = user('ann', false);
    users.set('gm', gm).set('ann', ann);
    actors.set('pcA', {
      id: 'pcA',
      type: 'character',
      testUserPermission: (u: any) => u.id === 'ann',
    });
    setMe(gm);
    const emit = vi.fn();
    listenForPlayerLines(emit, () => true);
    hooks.createChatMessage!({
      author: ann,
      content: '',
      speaker: { actor: 'pcA' },
      whisper: [],
      rolls: [{ total: 20 }],
      flags: {
        dnd5e: { roll: { type: 'skill', skillId: 'per' } },
        'tedious-gm-mcp': { targets: ['tobin'] },
      },
    });
    expect(emit).toHaveBeenCalledWith(
      'dialog-roll',
      expect.objectContaining({ targeted: ['tobin'] })
    );
  });
});

describe('overrule', () => {
  it('The GM overrules a reply: Given a posted public line, When withdrawn, Then it is deleted for everyone and the GM keeps a copy in the notices', async () => {
    const del = vi.fn();
    const messages = new Map([
      [
        'm1',
        {
          id: 'm1',
          content: '<p>The thief was Wren.</p>',
          speaker: { alias: 'Tobin' },
          delete: del,
        },
      ],
    ]);
    (globalThis as any).game.messages = { get: (id: string) => messages.get(id) };
    setMe(user('gm', true));
    registerDialogQueries();
    expect(await queries[`${Q}.dialogWithdraw`]!({ id: 'm1' })).toEqual({ success: true });
    expect(del).toHaveBeenCalled();
    const { dialogNotices } = await import('./dialog.js');
    expect(dialogNotices().at(-1)).toMatch(/overruled.*Tobin.*The thief was Wren\./);
  });
});

describe('GM notices', () => {
  it('Given a notice worded by the backend, When it arrives, Then it is shown as given, and an urgent one stays until dismissed', async () => {
    setMe(user('gm', true));
    registerDialogQueries();
    await queries[`${Q}.dialogNotifyGm`]!({
      text: 'Eden asked Tobin about secret F12',
      urgent: true,
    });
    await queries[`${Q}.dialogNotifyGm`]!({
      text: 'Eden tried to persuade Tobin: F04 success',
      urgent: false,
    });
    const n = (globalThis as any).ui.notifications;
    expect(n.warn).toHaveBeenCalledWith('NPC dialog: Eden asked Tobin about secret F12', {
      permanent: true,
    });
    expect(n.info).toHaveBeenCalledWith('NPC dialog: Eden tried to persuade Tobin: F04 success', {
      permanent: false,
    });
  });
});
