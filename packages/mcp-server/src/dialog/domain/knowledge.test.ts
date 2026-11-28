import { describe, expect, it } from 'vitest';
import { NO_UNLOCKS, isUnlocked, relock, tellableFacts, unlock } from './knowledge.js';
import { parseScenePackage } from './scene.js';

// Two NPCs who both hold the guarded fact G1; only the cook holds G2.
const pkg = parseScenePackage({
  scene: 'Test',
  facts: [
    { id: 'P1', tier: 'public', text: 'The inn is old.', knownBy: ['*'] },
    { id: 'P2', tier: 'public', text: 'The cook makes stew.', knownBy: ['cook'] },
    { id: 'G1', tier: 'guarded', text: 'A thief left by the back door.', knownBy: ['cook', 'maid'], unlock: { approaches: ['persuade'], difficulty: 'easy' }, telltales: ['back door'], hint: 'Someone looks away.' },
    { id: 'G2', tier: 'guarded', text: 'The mud came from the marsh.', knownBy: ['cook'], unlock: { approaches: ['charm'], difficulty: 'hard' }, telltales: ['marsh'], hint: 'The floor was dirty.' },
    { id: 'S1', tier: 'secret', text: 'The owner hired the thief.', knownBy: ['cook'], telltales: ['hired'] },
  ],
  rumors: [],
  npcs: {
    cook: { deflections: ['No.'], biases: [], relationships: [] },
    maid: { deflections: ['No.'], biases: [], relationships: [] },
  },
  ambient: [],
});

const ids = (facts: readonly { id: string }[]) => facts.map(f => f.id).sort();

describe('tellableFacts', () => {
  it('A guarded fact is withheld: Given G1 not unlocked for Ann, When Ann asks the cook, Then G1 is not tellable', () => {
    expect(ids(tellableFacts(pkg, { speaker: 'cook', character: 'ann', unlocks: NO_UNLOCKS }))).toEqual(['P1', 'P2']);
  });

  it('A secret is never tellable: Given every guarded fact unlocked, When Ann asks the cook, Then S1 is still not tellable', () => {
    const all = unlock(unlock(NO_UNLOCKS, { character: 'ann', fact: 'G1' }), { character: 'ann', fact: 'G2' });
    expect(ids(tellableFacts(pkg, { speaker: 'cook', character: 'ann', unlocks: all }))).toEqual(['G1', 'G2', 'P1', 'P2']);
  });

  it('An unlock belongs to one character: Given G1 unlocked for Ann only, When Bob asks the cook, Then G1 is not tellable to Bob', () => {
    const u = unlock(NO_UNLOCKS, { character: 'ann', fact: 'G1' });
    expect(ids(tellableFacts(pkg, { speaker: 'cook', character: 'ann', unlocks: u }))).toContain('G1');
    expect(ids(tellableFacts(pkg, { speaker: 'cook', character: 'bob', unlocks: u }))).not.toContain('G1');
  });

  it('An unlock holds for every holder: Given G1 unlocked for Ann by asking the cook, When Ann asks the maid, Then G1 is tellable without a new check', () => {
    const u = unlock(NO_UNLOCKS, { character: 'ann', fact: 'G1' });
    expect(ids(tellableFacts(pkg, { speaker: 'maid', character: 'ann', unlocks: u }))).toEqual(['G1', 'P1']);
  });

  it('An NPC knows only its own facts: Given G2 unlocked for Ann, When Ann asks the maid, Then G2 and P2 are not tellable', () => {
    const u = unlock(NO_UNLOCKS, { character: 'ann', fact: 'G2' });
    const told = ids(tellableFacts(pkg, { speaker: 'maid', character: 'ann', unlocks: u }));
    expect(told).not.toContain('G2');
    expect(told).not.toContain('P2');
  });

  it('Given a fact relocked for Ann, When Ann asks again, Then it is withheld again', () => {
    const u = relock(unlock(NO_UNLOCKS, { character: 'ann', fact: 'G1' }), { character: 'ann', fact: 'G1' });
    expect(isUnlocked(u, { character: 'ann', fact: 'G1' })).toBe(false);
    expect(ids(tellableFacts(pkg, { speaker: 'cook', character: 'ann', unlocks: u }))).not.toContain('G1');
  });
});

describe('Disposition never changes what may be told', () => {
  it('Given any disposition, When tellable facts are computed, Then they depend only on speaker, character and unlocks', () => {
    // tellableFacts takes no disposition: the facts offered cannot vary with it.
    expect(tellableFacts.length).toBe(2);
    expect(ids(tellableFacts(pkg, { speaker: 'cook', character: 'ann', unlocks: NO_UNLOCKS }))).toEqual(['P1', 'P2']);
  });
});
