import { describe, expect, it } from 'vitest';
import { Dnd5eGameSystem } from './dnd5e-game-system.js';
import recorded from './fixtures/dnd5e-roll-cards.json';

const [per, dec, itm, ins, prf, cha] = recorded.cards;
/** What the module forwards: the character, its targets, and the chat message's flags and rolls, uninterpreted. */
const raw = (card: unknown, targeted: string[] = ['tobin']) => {
  const c = card as { dnd5e?: unknown; total?: unknown };
  return {
    character: 'eden',
    targeted,
    message: {
      flags: { dnd5e: c.dnd5e },
      rolls: c.total === undefined ? [] : [{ total: c.total }],
    },
  };
};

describe('Dnd5eGameSystem.classify', () => {
  it('Given recorded dnd5e skill cards, When classified, Then each social skill maps to its approach', () => {
    const g = new Dnd5eGameSystem();
    expect([per, dec, itm, ins, prf].map(c => g.classify(raw(c))?.approach)).toEqual([
      'persuade',
      'deceive',
      'intimidate',
      'read',
      'charm',
    ]);
  });

  it('Given a skill card with one targeted NPC, When classified, Then it names the roller and that NPC', () => {
    expect(new Dnd5eGameSystem().classify(raw(per))).toEqual({
      character: 'eden',
      npc: 'tobin',
      approach: 'persuade',
      result: { total: per.total },
    });
  });

  it('Given no single targeted NPC, When classified, Then the roll is aimed at nobody', () => {
    const g = new Dnd5eGameSystem();
    expect(g.classify(raw(per, []))?.npc).toBeNull();
    expect(g.classify(raw(per, ['tobin', 'hesk']))?.npc).toBeNull();
  });

  it('Given an ability check, another skill, or junk, When classified, Then it is not a check', () => {
    const g = new Dnd5eGameSystem();
    expect(g.classify(raw(cha))).toBeNull();
    expect(
      g.classify(raw({ dnd5e: { roll: { type: 'skill', skillId: 'ath' } }, total: 12 }))
    ).toBeNull();
    for (const junk of [
      null,
      7,
      'x',
      {},
      { character: 'eden' },
      raw({ dnd5e: { roll: { type: 'skill', skillId: 'per' } } }),
    ])
      expect(g.classify(junk)).toBeNull();
  });
});

describe('Dnd5eGameSystem.judge', () => {
  it('Given a total, When judged, Then the margin is the total less the difficulty threshold', () => {
    const g = new Dnd5eGameSystem();
    const roll = g.classify(raw({ dnd5e: per.dnd5e, total: 18 }))!;
    expect([g.judge(roll, 'easy'), g.judge(roll, 'moderate'), g.judge(roll, 'hard')]).toEqual([
      8, 3, -2,
    ]);
  });

  it('Given overridden thresholds, When judged, Then they are used', () => {
    const g = new Dnd5eGameSystem({ easy: 5, moderate: 12, hard: 25 });
    expect(g.judge(g.classify(raw({ dnd5e: per.dnd5e, total: 18 }))!, 'hard')).toBe(-7);
  });

  it('Given a result that carries no finite total, When judged, Then it cannot be judged', () => {
    const g = new Dnd5eGameSystem();
    expect(
      g.judge(
        { character: 'eden', npc: 'tobin', approach: 'persuade', result: { total: Number.NaN } },
        'easy'
      )
    ).toBeNull();
    expect(
      g.judge({ character: 'eden', npc: 'tobin', approach: 'persuade', result: 'garbage' }, 'easy')
    ).toBeNull();
  });
});
