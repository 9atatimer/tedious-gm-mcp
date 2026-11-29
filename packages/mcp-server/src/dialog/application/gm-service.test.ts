import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryStateStore } from '../adapters/memory-state-store.js';
import { DEFAULT_DISPOSITION_POLICY } from '../domain/disposition.js';
import { parseScenePackage } from '../domain/scene.js';
import {
  FakeClock,
  FakeModel,
  FakeTable,
  FixedCharacters,
  FixedPackage,
} from '../testing/fakes.js';
import { type DialogDeps, handlePlayerLine } from './dialog-service.js';
import {
  gmAugmentedSource,
  gmSnapshot,
  handleGmLine,
  noticeNames,
  tickAmbient,
} from './gm-service.js';

const pkg = parseScenePackage({
  scene: 'The Test Inn',
  facts: [
    {
      id: 'G1',
      tier: 'guarded',
      text: 'Tobin saw a barefoot woman.',
      knownBy: ['tobin'],
      unlock: { approaches: ['persuade'], difficulty: 'easy' },
      telltales: ['barefoot'],
      hint: 'Tobin saw something odd.',
    },
  ],
  rumors: [],
  npcs: {
    cook: { name: 'Hesk', aliases: ['cook'], deflections: ['No.'] },
    tobin: { name: 'Tobin', deflections: ['Dunno.'] },
    ebbert: { name: 'Old Ebbert', deflections: ['Eh?'] },
  },
  ambient: [
    { npc: 'cook', line: 'Hesk bangs a pot.' },
    { npc: 'tobin', line: 'Tobin drops a tray.' },
    { npc: 'ebbert', line: 'Old Ebbert snores.' },
  ],
});
const ann = { key: 'ann', name: 'Ann', traits: { race: 'Human', classes: [], factions: [] } };
const reply = (utterance: string) => JSON.stringify({ utterance, factIds: [] });

let table: FakeTable;
let state: MemoryStateStore;
let clock: FakeClock;
let model: FakeModel;
let deps: DialogDeps;

beforeEach(() => {
  table = new FakeTable();
  state = new MemoryStateStore();
  clock = new FakeClock();
  model = new FakeModel();
  const fixed = new FixedPackage(pkg);
  deps = {
    model,
    table,
    state,
    clock,
    source: gmAugmentedSource(fixed, state),
    characters: new FixedCharacters([ann]),
    policies: {
      tiers: { strongAt: 5, successAt: 0, partialAt: -4, badAt: -10 },
      disposition: DEFAULT_DISPOSITION_POLICY,
    },
    params: {
      replyLengthCeiling: 300,
      responseTimeCeiling: 1000,
      memoryTurns: 6,
      conversationWindow: 60_000,
      ambientInterval: 30_000,
    },
  };
});

describe('handleGmLine', () => {
  it('Given a line that is not a command, When the GM posts it, Then nothing happens', async () => {
    expect(await handleGmLine('Roll initiative.', deps)).toBe(false);
    expect(table.notices).toEqual([]);
  });

  it('Given a bad command, When the GM posts it, Then the GM is told why', async () => {
    expect(await handleGmLine('!npc silence nobody', deps)).toBe(true);
    expect(table.notices).toEqual([
      { kind: 'gm-command', message: expect.stringContaining('nobody') },
    ]);
  });

  it('Given the GM silences an NPC, When a player addresses it, Then it does not answer', async () => {
    await handleGmLine('!npc silence tobin', deps);
    model.answer(reply('Hello!'));
    expect(
      await handlePlayerLine({ character: 'ann', text: 'Tobin, hi', targeted: [] }, deps)
    ).toBeNull();
  });

  it('The GM overrules a reply: Given a posted AI reply, When the GM overrules, Then that line is withdrawn', async () => {
    model.answer(reply('Hello!'));
    await handlePlayerLine({ character: 'ann', text: 'Tobin, hi', targeted: [] }, deps);
    await handleGmLine('!npc overrule', deps);
    expect(table.withdrawn).toEqual([table.lines[0]?.id]);
    await handleGmLine('!npc overrule', deps);
    expect(table.withdrawn).toHaveLength(1);
  });

  it('The GM adds to an NPC: Given an added public fact, When a player next addresses it, Then the model is shown it', async () => {
    await handleGmLine('!npc fact tobin public The well ran dry yesterday.', deps);
    await handleGmLine('!npc tell tobin Mention the well.', deps);
    model.answer(reply('Well is dry.'));
    await handlePlayerLine({ character: 'ann', text: 'Tobin, any news?', targeted: [] }, deps);
    expect(model.everythingShown()).toContain('The well ran dry yesterday.');
    expect(model.everythingShown()).toContain('Mention the well.');
  });
});

describe('status', () => {
  it('Given dispositions, unlocks and NPC states, When the GM asks for status, Then one GM notice lists them', async () => {
    model.answer(reply('Hi.'));
    await handlePlayerLine({ character: 'ann', text: 'Tobin, hi', targeted: [] }, deps);
    await handleGmLine('!npc silence cook', deps);
    await handleGmLine('!npc status', deps);
    const notice = table.notices.at(-1) as { kind: string; message: string };
    expect(notice.kind).toBe('gm-command');
    expect(notice.message).toMatch(/Tobin.*Ann.*neutral/);
    expect(notice.message).toMatch(/Hesk: silenced/);
  });
});

describe('tickAmbient', () => {
  it('Given the scene is not running, When the interval passes, Then nothing is posted', async () => {
    await tickAmbient(deps);
    expect(table.lines).toEqual([]);
  });

  it('Ambient lines need no AI: Given a running scene, When ticks pass, Then one prepared line is posted per tick, in rotation, without the model', async () => {
    await handleGmLine('!npc start', deps);
    await tickAmbient(deps);
    await tickAmbient(deps);
    expect(table.lines.map(l => l.text)).toEqual(['Hesk bangs a pot.', 'Tobin drops a tray.']);
    expect(model.prompts).toEqual([]);
  });

  it('Given an NPC in a conversation, silenced or taken back, When a tick comes, Then it posts no ambient line', async () => {
    await handleGmLine('!npc start', deps);
    await handleGmLine('!npc takeback cook', deps);
    model.answer(reply('Hi.'));
    await handlePlayerLine({ character: 'ann', text: 'Tobin, hi', targeted: [] }, deps);
    table.lines.length = 0;
    await tickAmbient(deps);
    expect(table.lines.map(l => l.text)).toEqual(['Old Ebbert snores.']);
    clock.advance(61_000);
    await tickAmbient(deps);
    expect(table.lines.map(l => l.text)).toEqual(['Old Ebbert snores.', 'Tobin drops a tray.']);
  });
});

describe('state that changes while the engine waits', () => {
  it('Given a tick waiting on the scene package, When the GM silences the next NPC meanwhile, Then it posts no ambient line', async () => {
    await handleGmLine('!npc start', deps);
    let release: () => void = () => {};
    const gate = new Promise<void>(r => {
      release = r;
    });
    const inner = deps.source;
    deps = {
      ...deps,
      source: {
        load: async () => {
          await gate;
          return inner.load();
        },
      },
    };
    const tick = tickAmbient(deps);
    await handleGmLine('!npc silence cook', { ...deps, source: inner });
    release();
    await tick;
    expect(table.lines.map(l => l.npc)).not.toContain('cook');
  });

  it('Given a reply being written, When a Partial check adds a hint meanwhile, Then that hint survives the reply', async () => {
    model.hold();
    const asked = handlePlayerLine({ character: 'ann', text: 'Tobin, hi', targeted: [] }, deps);
    await new Promise(r => setTimeout(r, 0));
    state.set({ ...state.get(), hints: new Map(state.get().hints).set('tobin|ann', ['G1']) });
    model.release(reply('Hello.'));
    await asked;
    expect(state.get().hints.get('tobin|ann')).toEqual(['G1']);
  });

  it('Given a failed reply, When the GM silences the NPC while the GM is being told, Then no deflection is posted', async () => {
    model.answer('not json');
    const realNotify = table.notifyGm.bind(table);
    table.notifyGm = async notice => {
      await realNotify(notice);
      if (notice.kind === 'ai-unavailable') await handleGmLine('!npc silence tobin', deps);
    };
    expect(
      await handlePlayerLine({ character: 'ann', text: 'Tobin, hi', targeted: [] }, deps)
    ).toBeNull();
    expect(table.lines).toEqual([]);
  });

  it('Given the last AI line was private, When the GM overrules, Then the GM is told it cannot be withdrawn', async () => {
    await handleGmLine('!npc unlock ann G1', deps);
    model.answer(JSON.stringify({ utterance: 'I saw a barefoot woman.', factIds: ['G1'] }));
    await handlePlayerLine({ character: 'ann', text: 'Tobin, hi', targeted: [] }, deps);
    expect(table.lines[0]?.readableBy).toBe('ann');
    await handleGmLine('!npc overrule', deps);
    expect(table.notices.at(-1)).toEqual({
      kind: 'gm-command',
      message: expect.stringMatching(/private.*relock/i),
    });
  });
});

describe('noticeNames', () => {
  it('Given the scene and the characters, When a notice is worded, Then NPCs and characters go by their names, and unknown keys by themselves', () => {
    const names = noticeNames(pkg, new FixedCharacters([ann]));
    expect([
      names.npc('cook'),
      names.character('ann'),
      names.npc('ghost'),
      names.character('zed'),
    ]).toEqual(['Hesk', 'Ann', 'ghost', 'zed']);
  });
});

describe('gmSnapshot', () => {
  it('Given a line spoken and an NPC silenced, When the GM console asks, Then the view shows both by name', async () => {
    model.answer(reply('Hi.'));
    await handlePlayerLine({ character: 'ann', text: 'Tobin, hi', targeted: [] }, deps);
    await handleGmLine('!npc silence cook', deps);
    const view = await gmSnapshot(deps);
    expect(view.npcs).toContainEqual({ key: 'cook', name: 'Hesk', state: 'silenced' });
    expect(view.dispositions).toContainEqual(
      expect.objectContaining({ npc: 'Tobin', character: 'Ann' })
    );
  });

  it('Given no scene package can be loaded, When the GM console asks, Then it gets an empty view that says why', async () => {
    const view = await gmSnapshot({
      ...deps,
      source: {
        load: async () => {
          throw new Error('No scene package is loaded in the world');
        },
      },
    });
    expect(view).toEqual({
      running: false,
      npcs: [],
      dispositions: [],
      unlocks: [],
      problem: 'No scene package is loaded in the world',
    });
  });
});
