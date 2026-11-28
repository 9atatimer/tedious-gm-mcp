import { describe, expect, it } from 'vitest';
import { NO_CHECKS_MADE, allowRepeat, eligibleFacts, resolveCheck, tierFor } from './checks.js';
import { DEFAULT_DISPOSITION_POLICY, clampDisposition, startingDisposition } from './disposition.js';
import { NO_UNLOCKS, isUnlocked } from './knowledge.js';
import { parseScenePackage } from './scene.js';

const pkg = parseScenePackage({
  scene: 'Test',
  facts: [
    { id: 'G1', tier: 'guarded', text: 'a', knownBy: ['cook'], unlock: { approaches: ['persuade'], difficulty: 'easy' }, telltales: ['a'], hint: 'h1' },
    { id: 'G2', tier: 'guarded', text: 'b', knownBy: ['cook'], unlock: { approaches: ['persuade', 'charm'], difficulty: 'hard' }, telltales: ['b'], hint: 'h2' },
    { id: 'G3', tier: 'guarded', text: 'c', knownBy: ['cook'], unlock: { approaches: ['intimidate'], difficulty: 'easy' }, telltales: ['c'], hint: 'h3' },
  ],
  rumors: [],
  npcs: {
    cook: { deflections: ['No.'], biases: [{ toward: 'race:dwarf', attitude: 'wary', why: '' }, { toward: 'class:cleric', attitude: 'warm', why: '' }] },
  },
  ambient: [],
});

// Outcome tiers from margins, using the default policy: strong at +5, success at 0, partial from -4, bad at -10 or worse.
const policy = { tiers: { strongAt: 5, successAt: 0, partialAt: -4, badAt: -10 }, disposition: DEFAULT_DISPOSITION_POLICY };
const check = { character: 'ann', npc: 'cook', approach: 'persuade' as const };
const start = { unlocks: NO_UNLOCKS, checksMade: NO_CHECKS_MADE, disposition: 0 };

describe('checks', () => {
  it('Given margins, When tiered, Then each tier boundary maps as the policy says', () => {
    expect([10, 5, 0, -1, -4, -5, -10, -15].map(m => tierFor(m, policy.tiers))).toEqual([
      'strong-success', 'strong-success', 'success', 'partial', 'partial', 'failure', 'bad-failure', 'bad-failure',
    ]);
  });

  it('A check with the wrong approach unlocks nothing: Given G3 names only intimidate, When Ann persuades, Then G3 is not eligible', () => {
    expect(eligibleFacts(pkg, check).map(f => f.id)).toEqual(['G1', 'G2']);
  });

  it('A check unlocks a guarded fact: Given a Success on G1, When resolved, Then G1 is unlocked for Ann only', () => {
    const r = resolveCheck({ pkg, check, margins: new Map([['G1', 0], ['G2', -6]]), state: start, policy });
    expect(isUnlocked(r.state.unlocks, { character: 'ann', fact: 'G1' })).toBe(true);
    expect(isUnlocked(r.state.unlocks, { character: 'bob', fact: 'G1' })).toBe(false);
    expect(isUnlocked(r.state.unlocks, { character: 'ann', fact: 'G2' })).toBe(false);
  });

  it('A strong success unlocks every eligible fact: Given Strong success on G1 and G2, When resolved, Then both unlock and disposition improves', () => {
    const r = resolveCheck({ pkg, check, margins: new Map([['G1', 9], ['G2', 5]]), state: start, policy });
    expect(['G1', 'G2'].every(f => isUnlocked(r.state.unlocks, { character: 'ann', fact: f }))).toBe(true);
    expect(r.state.disposition).toBeGreaterThan(0);
  });

  it('A partial check gives a hint: Given Partial on G1, When resolved, Then G1 stays locked and is hinted', () => {
    const r = resolveCheck({ pkg, check, margins: new Map([['G1', -2], ['G2', -8]]), state: start, policy });
    expect(isUnlocked(r.state.unlocks, { character: 'ann', fact: 'G1' })).toBe(false);
    expect(r.hinted).toEqual(['G1']);
  });

  it('A failed check unlocks nothing: Given Failure on both, When resolved, Then nothing unlocks and disposition is unchanged', () => {
    const r = resolveCheck({ pkg, check, margins: new Map([['G1', -6], ['G2', -9]]), state: start, policy });
    expect(r.state.unlocks.size).toBe(0);
    expect(r.state.disposition).toBe(0);
  });

  it('A bad failure costs disposition: Given Bad failure, When resolved, Then nothing unlocks and disposition worsens', () => {
    const r = resolveCheck({ pkg, check, margins: new Map([['G1', -12], ['G2', -20]]), state: start, policy });
    expect(r.state.unlocks.size).toBe(0);
    expect(r.state.disposition).toBeLessThan(0);
  });

  it('A check cannot be retried: Given Ann already persuaded the cook, When she persuades again, Then it is not judged', () => {
    const first = resolveCheck({ pkg, check, margins: new Map([['G1', -6], ['G2', -6]]), state: start, policy });
    const second = resolveCheck({ pkg, check, margins: new Map([['G1', 9], ['G2', 9]]), state: first.state, policy });
    expect(second.judged).toBe(false);
    expect(second.state.unlocks.size).toBe(0);
  });

  it('Given the GM allows a repeat, When Ann persuades again, Then it is judged', () => {
    const first = resolveCheck({ pkg, check, margins: new Map([['G1', -6], ['G2', -6]]), state: start, policy });
    const allowed = { ...first.state, checksMade: allowRepeat(first.state.checksMade, check) };
    const second = resolveCheck({ pkg, check, margins: new Map([['G1', 0], ['G2', -6]]), state: allowed, policy });
    expect(second.judged).toBe(true);
    expect(isUnlocked(second.state.unlocks, { character: 'ann', fact: 'G1' })).toBe(true);
  });

  it('An unjudged roll unlocks nothing: Given no margin for an eligible fact, When resolved, Then nothing unlocks and the roll is reported unjudged', () => {
    const r = resolveCheck({ pkg, check, margins: new Map([['G1', null], ['G2', null]]), state: start, policy });
    expect(r.judged).toBe(false);
    expect(r.unjudged).toBe(true);
    expect(r.state.unlocks.size).toBe(0);
  });
});

describe('disposition', () => {
  it('Disposition never leaves its range: Given the bottom of the range, When a bad failure would worsen it, Then it stays at the bottom', () => {
    const { min } = DEFAULT_DISPOSITION_POLICY.range;
    const r = resolveCheck({ pkg, check, margins: new Map([['G1', -20], ['G2', -20]]), state: { ...start, disposition: min }, policy });
    expect(r.state.disposition).toBe(min);
    expect(clampDisposition(min - 100, DEFAULT_DISPOSITION_POLICY)).toBe(min);
  });

  it('Bias sets the starting disposition: Given the cook is wary of dwarves, When a dwarf and a human meet him, Then the dwarf starts lower', () => {
    const cook = pkg.voicedNpcs[0]!;
    const dwarf = startingDisposition(cook, { race: 'Hill Dwarf', classes: ['Fighter'], factions: [] }, DEFAULT_DISPOSITION_POLICY);
    const human = startingDisposition(cook, { race: 'Human', classes: ['Fighter'], factions: [] }, DEFAULT_DISPOSITION_POLICY);
    expect(dwarf).toBeLessThan(human);
  });

  it('Given a bias toward a class, When a character of that class meets the NPC, Then it starts higher', () => {
    const cook = pkg.voicedNpcs[0]!;
    const cleric = startingDisposition(cook, { race: 'Human', classes: ['Cleric'], factions: [] }, DEFAULT_DISPOSITION_POLICY);
    const fighter = startingDisposition(cook, { race: 'Human', classes: ['Fighter'], factions: [] }, DEFAULT_DISPOSITION_POLICY);
    expect(cleric).toBeGreaterThan(fighter);
  });
});

describe('checks and disposition edge cases (PR#50 review)', () => {
  it('Given a NaN or infinite margin, When resolved, Then that fact is unjudged and nothing moves', () => {
    const r = resolveCheck({ pkg, check, margins: new Map([['G1', Number.NaN], ['G2', Number.POSITIVE_INFINITY]]), state: start, policy });
    expect(r.judged).toBe(false);
    expect(r.unjudged).toBe(true);
    expect(r.state.unlocks.size).toBe(0);
    expect(r.state.disposition).toBe(0);
  });

  it('A check with the wrong approach unlocks nothing: Given G3 names only intimidate, When a persuade check succeeds strongly, Then G3 stays locked', () => {
    const r = resolveCheck({ pkg, check, margins: new Map([['G1', 9], ['G2', 9], ['G3', 9]]), state: start, policy });
    expect(isUnlocked(r.state.unlocks, { character: 'ann', fact: 'G3' })).toBe(false);
  });

  it('Disposition never leaves its range: Given the top of the range, When a strong success would raise it, Then it stays at the top', () => {
    const { max } = DEFAULT_DISPOSITION_POLICY.range;
    const r = resolveCheck({ pkg, check, margins: new Map([['G1', 9], ['G2', 9]]), state: { ...start, disposition: max }, policy });
    expect(r.state.disposition).toBe(max);
  });

  it('Given an attitude named like an object property, When the starting disposition is computed, Then it counts as zero', () => {
    const npc = { ...pkg.voicedNpcs[0]!, biases: [{ toward: 'race:human', attitude: 'constructor', why: '' }] };
    expect(startingDisposition(npc, { race: 'Human', classes: [], factions: [] }, DEFAULT_DISPOSITION_POLICY)).toBe(0);
  });
});
