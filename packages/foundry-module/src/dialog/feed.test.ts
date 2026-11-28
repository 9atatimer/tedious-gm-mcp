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
  options: { localIsGm?: boolean; bridged?: boolean; targets?: DialogActor[] } = {}
): FakeFeed {
  const gm = person('gm', true);
  const ann = person('ann', false);
  const bob = person('bob', false);
  const users = new Map([gm, ann, bob].map(u => [u.id, u]));
  const actors = new Map([['pcA', actorOf('pcA', 'ann')]]);
  const local = options.localIsGm === false ? ann : gm;
  const emit = vi.fn();
  const notify = vi.fn();
  const port = {
    localUser: () => local,
    user: (id: string) => users.get(id),
    actor: (id: string) => actors.get(id),
    localTargets: () => options.targets ?? [],
    sceneTokenActor: () => undefined,
    viewedScene: () => undefined,
    plainText: (html: string) => html.replace(/<[^>]+>/g, '').trim(),
    notify,
  } as unknown as FoundryPort;
  const feed = new DialogFeed(port, emit, () => options.bridged ?? true);
  return { feed, emit, notify, ann, bob, gm };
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

describe('targets stamped by the speaking player', () => {
  const tobin = actorOf('npc1', null, 'tobin');
  const crate = actorOf('crate', null);

  function stamped(targets: unknown): Partial<DialogChatMessage> {
    return { flags: { [Q]: { targets } } };
  }

  it("Given a player targets tokens, When their client creates a message, Then it is stamped with the voiced NPCs' keys only", () => {
    const f = fakeFeed({ localIsGm: false, targets: [tobin, crate] });
    const updateSource = vi.fn();
    f.feed.onChatMessagePreCreate(line(f.ann, { updateSource }));
    expect(updateSource).toHaveBeenCalledWith({ [`flags.${Q}.targets`]: ['tobin'] });
  });

  it('Given the GM creates a message, When it is created, Then it is not stamped', () => {
    const f = fakeFeed({ targets: [tobin] });
    const updateSource = vi.fn();
    f.feed.onChatMessagePreCreate(line(f.gm, { updateSource }));
    expect(updateSource).not.toHaveBeenCalled();
  });

  it('Given a stamped line, When the bridged GM hears it, Then the line carries the stamped keys that are strings', () => {
    const f = fakeFeed();
    f.feed.onChatMessageCreated(line(f.ann, stamped(['tobin', 7])));
    expect(f.emit).toHaveBeenCalledWith(
      'dialog-line',
      expect.objectContaining({ targeted: ['tobin'] })
    );
  });

  it('Given a stamped roll, When the bridged GM hears it, Then the roll carries the stamped keys', () => {
    const f = fakeFeed();
    f.feed.onChatMessageCreated(line(f.ann, { ...stamped(['wren']), rolls: [{ total: 12 }] }));
    expect(f.emit).toHaveBeenCalledWith(
      'dialog-roll',
      expect.objectContaining({ targeted: ['wren'] })
    );
  });

  it("Given a message with no stamp, When the bridged GM hears it, Then it addresses nobody by target, whatever the GM client's own targets", () => {
    const f = fakeFeed({ targets: [tobin] });
    f.feed.onChatMessageCreated(line(f.ann));
    f.feed.onChatMessageCreated(line(f.ann, stamped('tobin')));
    expect(f.emit).toHaveBeenNthCalledWith(
      1,
      'dialog-line',
      expect.objectContaining({ targeted: [] })
    );
    expect(f.emit).toHaveBeenNthCalledWith(
      2,
      'dialog-line',
      expect.objectContaining({ targeted: [] })
    );
  });
});
