/**
 * The feed adapter: what the bridged GM client hears at the table and sends
 * to the backend, against a fake Foundry port.
 */

import { describe, expect, it, vi } from 'vitest';
import type { DialogActor, DialogChatMessage, DialogUser, FoundryPort } from './foundry.js';
import { DialogFeed } from './feed.js';

// Constants

const Q = 'tedious-gm-mcp';

// Types

interface FakeFeed {
  feed: DialogFeed;
  emit: ReturnType<typeof vi.fn>;
  notify: ReturnType<typeof vi.fn>;
  ann: DialogUser;
  bob: DialogUser;
  gm: DialogUser;
  /** Tokens by scene id, then token id. */
  scenes: Map<string, Map<string, DialogActor>>;
}

// Helpers

function person(id: string, isGM: boolean): DialogUser {
  return { id, isGM, active: true, query: vi.fn() };
}

function actorOf(id: string, ownerId: string | null, key?: string): DialogActor {
  return {
    id,
    name: id,
    type: ownerId ? 'character' : 'npc',
    getFlag: (scope, flag) => (key && scope === Q && flag === 'tavern' ? { key } : undefined),
    testUserPermission: u => u.id === ownerId,
  };
}

function fakeFeed(
  options: { localIsGm?: boolean; bridged?: boolean; viewed?: Record<string, string> } = {}
): FakeFeed {
  const gm = person('gm', true);
  const ann = person('ann', false);
  const bob = person('bob', false);
  const users = new Map([gm, ann, bob].map(u => [u.id, u]));
  const actors = new Map([['pcA', actorOf('pcA', 'ann')]]);
  const scenes = new Map<string, Map<string, DialogActor>>();
  const local = options.localIsGm === false ? ann : gm;
  const emit = vi.fn();
  const notify = vi.fn();
  const port = {
    localUser: () => local,
    user: (id: string) => users.get(id),
    actor: (id: string) => actors.get(id),
    sceneTokenActor: (sceneId: string, tokenId: string) => scenes.get(sceneId)?.get(tokenId),
    viewedScene: (userId: string) => options.viewed?.[userId],
    plainText: (html: string) => html.replace(/<[^>]+>/g, '').trim(),
    notify,
  } as unknown as FoundryPort;
  const feed = new DialogFeed(port, emit, () => options.bridged ?? true);
  return { feed, emit, notify, ann, bob, gm, scenes };
}

function line(author: DialogUser, extra: Partial<DialogChatMessage> = {}): DialogChatMessage {
  return {
    author,
    content: '<p>Tobin, hi</p>',
    speaker: { actor: 'pcA' },
    rolls: [],
    whisper: [],
    ...extra,
  };
}

// Behaviors

describe('player chat lines', () => {
  it('Given a player speaking as their own character, When the line is posted, Then it is forwarded', () => {
    const f = fakeFeed();
    f.feed.onChatMessageCreated(line(f.ann));
    expect(f.emit).toHaveBeenCalledWith('dialog-line', {
      character: 'pcA',
      text: 'Tobin, hi',
      targeted: [],
    });
  });

  it("Given a player speaking as someone else's character, When the line is posted, Then it is not forwarded", () => {
    const f = fakeFeed();
    f.feed.onChatMessageCreated(line(f.bob));
    expect(f.emit).not.toHaveBeenCalled();
  });

  it('Given a whisper, When it is posted, Then it is not forwarded', () => {
    const f = fakeFeed();
    f.feed.onChatMessageCreated(line(f.ann, { whisper: ['gm'] }));
    expect(f.emit).not.toHaveBeenCalled();
  });

  it('Given a GM line, When it is posted, Then it is not forwarded', () => {
    const f = fakeFeed();
    f.feed.onChatMessageCreated(line(f.gm));
    expect(f.emit).not.toHaveBeenCalled();
  });

  it('Given a message that names its author only by id, When it is posted, Then the author is looked up', () => {
    const f = fakeFeed();
    f.feed.onChatMessageCreated(line(f.ann, { author: null, user: 'ann' }));
    expect(f.emit).toHaveBeenCalledWith(
      'dialog-line',
      expect.objectContaining({ character: 'pcA' })
    );
  });

  it('Given a client that is not the bridged GM, When a line is posted, Then nothing is forwarded', () => {
    const notBridged = fakeFeed({ bridged: false });
    notBridged.feed.onChatMessageCreated(line(notBridged.ann));
    expect(notBridged.emit).not.toHaveBeenCalled();
    const player = fakeFeed({ localIsGm: false });
    player.feed.onChatMessageCreated(line(player.ann));
    expect(player.emit).not.toHaveBeenCalled();
  });
});

describe('rolls', () => {
  it("Given a player's dnd5e skill roll, When the card is posted, Then the roll goes to the backend uninterpreted", () => {
    const f = fakeFeed();
    const roll = { toJSON: () => ({ total: 17, formula: '1d20+3' }) };
    f.feed.onChatMessageCreated(
      line(f.ann, {
        content: '',
        rolls: [roll, { total: 4 }],
        flags: { dnd5e: { roll: { type: 'skill', skillId: 'per' } } },
      })
    );
    // The module forwards the message's flags and rolls as they are; only the game system reads them.
    expect(f.emit).toHaveBeenCalledWith('dialog-roll', {
      character: 'pcA',
      targeted: [],
      message: {
        flags: { dnd5e: { roll: { type: 'skill', skillId: 'per' } } },
        rolls: [{ total: 17, formula: '1d20+3' }, { total: 4 }],
      },
    });
    expect(f.emit).toHaveBeenCalledTimes(1);
  });

  it('Given a private roll, When the card is posted, Then it still goes to the backend', () => {
    const f = fakeFeed();
    f.feed.onChatMessageCreated(line(f.ann, { rolls: [{ total: 9 }], whisper: ['gm'] }));
    expect(f.emit).toHaveBeenCalledWith(
      'dialog-roll',
      expect.objectContaining({ character: 'pcA' })
    );
  });

  it("Given a roll as someone else's character, When the card is posted, Then it is not forwarded", () => {
    const f = fakeFeed();
    f.feed.onChatMessageCreated(line(f.bob, { rolls: [{ total: 9 }] }));
    expect(f.emit).not.toHaveBeenCalled();
  });
});

describe('GM commands', () => {
  it('Given the GM types an !npc command, When it is sent, Then it goes to the backend and is never posted', () => {
    const f = fakeFeed();
    expect(f.feed.onChatInput(null, '  !NPC silence tobin ')).toBe(false);
    expect(f.feed.onChatInput(null, '!npc')).toBe(false);
    expect(f.emit).toHaveBeenNthCalledWith(1, 'dialog-gm', { text: '!NPC silence tobin' });
    expect(f.emit).toHaveBeenNthCalledWith(2, 'dialog-gm', { text: '!npc' });
  });

  it('Given GM chat that only starts like a command, When it is sent, Then it is posted as ordinary chat', () => {
    const f = fakeFeed();
    expect(f.feed.onChatInput(null, '!npc, silence tobin')).not.toBe(false);
    expect(f.feed.onChatInput(null, '!npcs are fun')).not.toBe(false);
    expect(f.emit).not.toHaveBeenCalled();
  });

  it('Given ordinary GM chat, When it is sent, Then it is left alone', () => {
    const f = fakeFeed();
    expect(f.feed.onChatInput(null, 'Roll initiative.')).not.toBe(false);
    expect(f.emit).not.toHaveBeenCalled();
  });

  it('Given a player types !npc, When it is sent, Then it is left alone', () => {
    const f = fakeFeed({ localIsGm: false });
    expect(f.feed.onChatInput(null, '!npc silence tobin')).not.toBe(false);
    expect(f.emit).not.toHaveBeenCalled();
  });

  it('Given a GM client without the bridge, When it types !npc, Then it is swallowed and the GM is warned', () => {
    const f = fakeFeed({ bridged: false });
    expect(f.feed.onChatInput(null, '!npc silence tobin')).toBe(false);
    expect(f.emit).not.toHaveBeenCalled();
    expect(f.notify).toHaveBeenCalledWith(
      'warn',
      'NPC dialog: this client does not hold the MCP bridge',
      { permanent: false }
    );
  });
});

describe('targets from the user-activity broadcast', () => {
  /** Scene s1 holds Tobin (t1) and a crate (t2); scene s2 holds Wren (t9). */
  function withScenes(options: { viewed?: Record<string, string> } = {}) {
    const f = fakeFeed(options);
    f.scenes.set(
      's1',
      new Map([
        ['t1', actorOf('npc1', null, 'tobin')],
        ['t2', actorOf('crate', null)],
      ])
    );
    f.scenes.set('s2', new Map([['t9', actorOf('npc2', null, 'wren')]]));
    return f;
  }

  function targetedOnNextLine(f: FakeFeed): unknown {
    f.emit.mockClear();
    f.feed.onChatMessageCreated(line(f.ann));
    return (f.emit.mock.calls[0]?.[1] as { targeted?: unknown } | undefined)?.targeted;
  }

  it("Given a player targets tokens on their scene, When they speak, Then the line carries the voiced NPCs' keys only", () => {
    const f = withScenes();
    f.feed.onUserActivity('ann', { sceneId: 's1', targets: ['t1', 't2', 'gone', 7] });
    expect(targetedOnNextLine(f)).toEqual(['tobin']);
  });

  it('Given a player on a scene the GM is not viewing, When they roll, Then the roll carries their targets on their scene', () => {
    const f = withScenes();
    f.feed.onUserActivity('ann', { sceneId: 's2', targets: ['t9'] });
    f.feed.onChatMessageCreated(line(f.ann, { rolls: [{ total: 12 }] }));
    expect(f.emit).toHaveBeenCalledWith(
      'dialog-roll',
      expect.objectContaining({ targeted: ['wren'] })
    );
  });

  it('Given a target change that names no scene, When they speak, Then the scene heard before is used', () => {
    const f = withScenes();
    f.feed.onUserActivity('ann', { sceneId: 's1', targets: [] });
    f.feed.onUserActivity('ann', { cursor: { x: 1, y: 2 } });
    f.feed.onUserActivity('ann', { targets: ['t1'] });
    expect(targetedOnNextLine(f)).toEqual(['tobin']);
  });

  it('Given no scene heard for a player yet, When they speak, Then the scene Foundry says they view is used', () => {
    const f = withScenes({ viewed: { ann: 's1' } });
    f.feed.onUserActivity('ann', { targets: ['t1'] });
    expect(targetedOnNextLine(f)).toEqual(['tobin']);
  });

  it('Given a player moves to another scene, When they speak, Then their old targets are gone', () => {
    const f = withScenes();
    f.feed.onUserActivity('ann', { sceneId: 's1', targets: ['t1'] });
    f.feed.onUserActivity('ann', { sceneId: 's2' });
    expect(targetedOnNextLine(f)).toEqual([]);
  });

  it('Given a player clears their targets, When they speak, Then the line carries none', () => {
    const f = withScenes();
    f.feed.onUserActivity('ann', { sceneId: 's1', targets: ['t1'] });
    f.feed.onUserActivity('ann', { targets: [] });
    expect(targetedOnNextLine(f)).toEqual([]);
  });

  it("Given one player's targets, When another player speaks, Then the line carries only the speaker's", () => {
    const f = withScenes();
    f.feed.onUserActivity('bob', { sceneId: 's1', targets: ['t1'] });
    expect(targetedOnNextLine(f)).toEqual([]);
  });
});
