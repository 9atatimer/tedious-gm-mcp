import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryStateStore } from '../adapters/memory-state-store.js';
import { DEFAULT_DISPOSITION_POLICY } from '../domain/disposition.js';
import { isUnlocked } from '../domain/knowledge.js';
import { parseScenePackage } from '../domain/scene.js';
import type { ClassifiedRoll, GameSystem } from '../ports.js';
import { FakeTable, FixedCharacters, FixedPackage } from '../testing/fakes.js';
import { type CheckDeps, handleCheck } from './check-service.js';

const pkg = parseScenePackage({
  scene: 'The Test Inn',
  facts: [
    {
      id: 'G1',
      tier: 'guarded',
      text: 'A hooded woman left by the kitchen door.',
      knownBy: ['cook'],
      unlock: { approaches: ['persuade'], difficulty: 'easy' },
      telltales: ['hooded woman'],
      hint: 'He saw something that night.',
    },
    {
      id: 'G2',
      tier: 'guarded',
      text: 'The mud was black marsh mud.',
      knownBy: ['cook'],
      unlock: { approaches: ['persuade', 'intimidate'], difficulty: 'hard' },
      telltales: ['marsh mud'],
      hint: 'The floor was a mess.',
    },
  ],
  rumors: [],
  npcs: { cook: { name: 'Hesk', deflections: ['Not my business.'] } },
  ambient: [],
});

/** A game system for tests: the raw roll carries its own margin. */
const scripted: GameSystem = {
  classify: raw => (raw && typeof raw === 'object' ? (raw as ClassifiedRoll) : null),
  judge: (roll, difficulty) => {
    const m = (roll.result as Record<string, number | null>)[difficulty];
    return m === undefined ? null : m;
  },
};
/** A substitute system that judges every roll a Failure. */
const alwaysFails: GameSystem = { classify: scripted.classify, judge: () => -5 };

const ann = {
  key: 'ann',
  name: 'Ann',
  traits: { race: 'Human', classes: ['Fighter'], factions: [] },
};
let table: FakeTable;
let state: MemoryStateStore;
let deps: CheckDeps;

beforeEach(() => {
  table = new FakeTable();
  state = new MemoryStateStore();
  deps = {
    game: scripted,
    table,
    state,
    source: new FixedPackage(pkg),
    characters: new FixedCharacters([ann]),
    policies: {
      tiers: { strongAt: 5, successAt: 0, partialAt: -4, badAt: -10 },
      disposition: DEFAULT_DISPOSITION_POLICY,
    },
  };
});

const roll = (
  approach: string,
  result: Record<string, number | null>,
  npc: string | null = 'cook'
) => ({ character: 'ann', npc, approach, result });
const unlocked = (fact: string) =>
  isUnlocked(state.get().checks.unlocks, { character: 'ann', fact });
const disposition = () => state.get().dispositions.get('cook|ann');

describe('handleCheck', () => {
  it('A check unlocks a guarded fact: Given G1 locked for Ann, When she persuades the cook and succeeds at easy, Then G1 is unlocked for her and G2 is not', async () => {
    const tiers = await handleCheck(roll('persuade', { easy: 2, hard: -6 }), deps);
    expect(tiers).toEqual(
      new Map([
        ['G1', 'success'],
        ['G2', 'failure'],
      ])
    );
    expect([unlocked('G1'), unlocked('G2')]).toEqual([true, false]);
  });

  it('A strong success unlocks every eligible fact and improves disposition', async () => {
    await handleCheck(roll('persuade', { easy: 9, hard: 6 }), deps);
    expect([unlocked('G1'), unlocked('G2')]).toEqual([true, true]);
    expect(disposition()).toBeGreaterThan(DEFAULT_DISPOSITION_POLICY.neutral);
  });

  it('A partial check gives a hint: Given a partial on G1, Then G1 stays locked and its hint is queued for Ann', async () => {
    await handleCheck(roll('persuade', { easy: -2, hard: -7 }), deps);
    expect(unlocked('G1')).toBe(false);
    expect(state.get().hints.get('cook|ann')).toEqual(['G1']);
  });

  it('A bad failure costs disposition', async () => {
    await handleCheck(roll('persuade', { easy: -12, hard: -15 }), deps);
    expect(disposition()).toBeLessThan(DEFAULT_DISPOSITION_POLICY.neutral);
  });

  it('A check with the wrong approach unlocks nothing and tells the GM nothing', async () => {
    const tiers = await handleCheck(roll('deceive', { easy: 9, hard: 9 }), deps);
    expect(tiers?.size ?? 0).toBe(0);
    expect([unlocked('G1'), unlocked('G2'), table.notices.length]).toEqual([false, false, 0]);
  });

  it('An unjudged roll unlocks nothing: Given a roll the system cannot judge, Then nothing unlocks and the GM receives a notice', async () => {
    await handleCheck(roll('persuade', { easy: null, hard: null }), deps);
    expect([unlocked('G1'), unlocked('G2')]).toEqual([false, false]);
    expect(table.notices).toEqual([{ kind: 'unjudged-roll', npc: 'cook', character: 'ann' }]);
  });

  it('A roll aimed at no voiced NPC is not a check', async () => {
    expect(await handleCheck(roll('persuade', { easy: 9 }, null), deps)).toBeNull();
    expect(await handleCheck(roll('persuade', { easy: 9 }, 'nobody'), deps)).toBeNull();
    expect(await handleCheck('not a roll', deps)).toBeNull();
    expect(unlocked('G1')).toBe(false);
  });

  it('A repeated check is not judged unless the GM allows it', async () => {
    await handleCheck(roll('persuade', { easy: -6, hard: -6 }), deps);
    await handleCheck(roll('persuade', { easy: 9, hard: 9 }), deps);
    expect(unlocked('G1')).toBe(false);
  });

  it('The game system can be substituted: Given a system that reports Failure for every roll, Then no guarded fact is ever unlocked', async () => {
    deps = { ...deps, game: alwaysFails };
    await handleCheck(roll('persuade', { easy: 99, hard: 99 }), deps);
    await handleCheck(roll('intimidate', { hard: 99 }), deps);
    expect([unlocked('G1'), unlocked('G2')]).toEqual([false, false]);
  });

  it('Given a judged check, When it resolves, Then the GM is told the outcome for each fact, so a forged roll is visible', async () => {
    await handleCheck(roll('persuade', { easy: 2, hard: -6 }), deps);
    expect(table.notices).toEqual([
      {
        kind: 'check',
        npc: 'cook',
        character: 'ann',
        approach: 'persuade',
        outcomes: { G1: 'success', G2: 'failure' },
      },
    ]);
  });
});
