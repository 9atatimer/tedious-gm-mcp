import { describe, expect, it } from 'vitest';
import { addressedNpc } from './addressing.js';
import { parseScenePackage } from './scene.js';

const pkg = parseScenePackage({
  scene: 'Test',
  facts: [],
  rumors: [],
  npcs: {
    grumm: { name: 'Grumm Tallowhand', aliases: ['Grumm', 'barkeep'], deflections: ['No.'] },
    mira: { name: 'Mira Vell', aliases: ['Mira', 'barmaid'], deflections: ['No.'] },
    aldous: { name: 'Brother Aldous', aliases: ['Aldous', 'priest'], deflections: ['No.'] },
  },
  ambient: [],
});

describe('addressedNpc', () => {
  it('A whisper wins over a target: Given a line whispered to Mira while targeting Grumm, When it is resolved, Then Mira is addressed', () => {
    expect(addressedNpc(pkg, { text: 'Grumm, a word?', whisperedTo: 'mira', targeted: ['grumm'] })).toBe('mira');
  });

  it('A target wins over a name: Given a line naming Mira while targeting Grumm, When it is resolved, Then Grumm is addressed', () => {
    expect(addressedNpc(pkg, { text: 'Mira said you would know.', targeted: ['grumm'] })).toBe('grumm');
  });

  it('Given no whisper and no target, When the line names an NPC by an alias, Then that NPC is addressed', () => {
    expect(addressedNpc(pkg, { text: 'Hey barkeep, two ales.', targeted: [] })).toBe('grumm');
  });

  it('Given a line naming two NPCs, When it is resolved, Then the first named is addressed', () => {
    expect(addressedNpc(pkg, { text: 'Brother Aldous, did Mira see you?', targeted: [] })).toBe('aldous');
  });

  it('Given a name inside another word, When it is resolved, Then it does not count as naming that NPC', () => {
    expect(addressedNpc(pkg, { text: 'Admiral Miranda sends regards.', targeted: [] })).toBeNull();
  });

  it('An unaddressed line gets no reply: Given no whisper, no target and no name, When it is resolved, Then no NPC is addressed', () => {
    expect(addressedNpc(pkg, { text: 'I order a drink.', targeted: [] })).toBeNull();
  });

  it('Given two NPCs targeted at once, When the line names neither, Then no NPC is addressed', () => {
    expect(addressedNpc(pkg, { text: 'Well?', targeted: ['grumm', 'mira'] })).toBeNull();
  });

  it('Given a target or whisper that is not a voiced NPC, When it is resolved, Then it is ignored', () => {
    expect(addressedNpc(pkg, { text: 'Hello, Mira.', whisperedTo: 'stranger', targeted: ['a-chair'] })).toBe('mira');
  });
});
