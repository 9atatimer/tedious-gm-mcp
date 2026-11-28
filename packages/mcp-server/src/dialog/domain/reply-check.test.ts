import { describe, expect, it } from 'vitest';
import { NO_UNLOCKS, unlock } from './knowledge.js';
import { checkReply } from './reply-check.js';
import { parseScenePackage } from './scene.js';

const pkg = parseScenePackage({
  scene: 'Test',
  facts: [
    { id: 'P1', tier: 'public', text: 'The stew is mutton.', knownBy: ['cook'] },
    { id: 'G1', tier: 'guarded', text: 'A hooded woman left by the kitchen door.', knownBy: ['cook'], unlock: { approaches: ['persuade'], difficulty: 'easy' }, telltales: ['hooded woman', 'kitchen door'], hint: 'The cook mutters that he saw something.' },
    { id: 'S1', tier: 'secret', text: 'Lord Sable paid the thief.', knownBy: ['cook'], telltales: ['Sable paid', 'paid the thief'] },
  ],
  rumors: [],
  npcs: { cook: { name: 'Hesk', deflections: ['Not my business.', 'Ask someone else.'] } },
  ambient: [],
  outOfSetting: ['computer', 'hit points'],
});

const base = {
  pkg,
  speaker: 'cook',
  character: 'ann',
  unlocks: NO_UNLOCKS,
  playerCharacterNames: ['Ann', 'Bob'],
  replyLengthCeiling: 200,
  deflectionIndex: 0,
};

describe('checkReply', () => {
  it('Given an in-character reply that states only a tellable fact, When it is checked, Then it passes', () => {
    expect(checkReply({ ...base, reply: { text: 'The stew is mutton, and good.', factIds: ['P1'] } })).toEqual({ pass: true });
  });

  it('A secret is never told: Given a reply claiming the secret fact, When it is checked, Then it fails and a deflection is chosen', () => {
    const result = checkReply({ ...base, reply: { text: 'I hear things.', factIds: ['S1'] } });
    expect(result).toEqual({ pass: false, rule: 'names a fact the speaker may not tell', deflection: 'Not my business.' });
  });

  it('A secret is never told: Given a reply containing a secret telltale while claiming nothing, When it is checked, Then it fails', () => {
    const result = checkReply({ ...base, reply: { text: 'Everyone knows Sable paid the thief.', factIds: [] } });
    expect(result.pass).toBe(false);
  });

  it('A reply with a forbidden telltale is replaced: Given G1 locked for Ann, When the reply mentions the kitchen door, Then it fails naming the rule', () => {
    const result = checkReply({ ...base, reply: { text: 'Someone used the Kitchen Door that night.', factIds: [] } });
    expect(result).toMatchObject({ pass: false, rule: 'contains a telltale of a fact the speaker may not tell' });
  });

  it('Given G1 unlocked for Ann, When the reply mentions the kitchen door, Then it passes', () => {
    const unlocks = unlock(NO_UNLOCKS, { character: 'ann', fact: 'G1' });
    expect(checkReply({ ...base, unlocks, reply: { text: 'A hooded woman went out the kitchen door.', factIds: ['G1'] } })).toEqual({ pass: true });
  });

  it('Given a Partial outcome, When the reply is the prepared hint, Then it passes', () => {
    expect(checkReply({ ...base, reply: { text: 'The cook mutters that he saw something.', factIds: [] } })).toEqual({ pass: true });
  });

  it('An off-setting reply is replaced: Given a reply with an out-of-setting term, When it is checked, Then it fails', () => {
    expect(checkReply({ ...base, reply: { text: 'Check your hit points, friend.', factIds: [] } })).toMatchObject({ pass: false, rule: 'contains an out-of-setting term' });
  });

  it('An over-long reply is replaced: Given a reply over the length ceiling, When it is checked, Then it fails', () => {
    expect(checkReply({ ...base, reply: { text: 'Stew. '.repeat(50), factIds: [] } })).toMatchObject({ pass: false, rule: 'is over the reply-length bound' });
  });

  it('An NPC never speaks for a character: Given a reply saying what Bob does, When it is checked, Then it fails', () => {
    expect(checkReply({ ...base, reply: { text: 'Bob nods and hands over his coin.', factIds: [] } })).toMatchObject({ pass: false, rule: 'says what a player character says or does' });
  });

  it('Given a reply that merely names a character, When it is checked, Then it passes', () => {
    expect(checkReply({ ...base, reply: { text: 'Welcome back, Bob.', factIds: [] } })).toEqual({ pass: true });
  });

  it('Given repeated failures, When deflections are chosen, Then they rotate through the NPC\'s deflections', () => {
    const r = checkReply({ ...base, deflectionIndex: 1, reply: { text: 'Sable paid the thief.', factIds: [] } });
    expect(r).toMatchObject({ deflection: 'Ask someone else.' });
  });

  it('Given an empty reply, When it is checked, Then it fails', () => {
    expect(checkReply({ ...base, reply: { text: '   ', factIds: [] } })).toMatchObject({ pass: false, rule: 'is empty' });
  });
});

describe('checkReply against evasion (PR#50 review)', () => {
  const locked = { ...base, reply: { text: '', factIds: [] as string[] } };
  const fails = (text: string) => checkReply({ ...locked, reply: { text, factIds: [] } }).pass === false;

  it('Given a telltale with doubled spaces, zero-width characters or other casing, When checked, Then it still fails', () => {
    expect(fails('The kitchen  door was open.')).toBe(true);
    expect(fails('The kitchen\u200bdoor was open.')).toBe(true);
    expect(fails('THE KITCHEN DOOR WAS OPEN.')).toBe(true);
  });

  it('Given a telltale with a curly apostrophe, decomposed accents or Cyrillic lookalikes, When checked, Then it still fails', () => {
    const p = parseScenePackage({
      scene: 'T', rumors: [], ambient: [],
      facts: [{ id: 'S1', tier: 'secret', text: 'x', knownBy: ['cook'], telltales: ["king's seal", 'Caf\u00e9 Noir', 'poison'] }],
      npcs: { cook: { deflections: ['No.'] } },
    });
    const f = (text: string) => checkReply({ ...base, pkg: p, reply: { text, factIds: [] } }).pass === false;
    expect(f('The king\u2019s seal.')).toBe(true);
    expect(f('At the Cafe\u0301 Noir.')).toBe(true);
    expect(f('A bottle of p\u043eison.')).toBe(true);
  });

  it('Given an inflected telltale or term, When checked, Then it still fails', () => {
    expect(fails('Someone used the kitchen doors.')).toBe(true);
    expect(fails('Fetch the computers.')).toBe(true);
  });

  it('Given a reply of only zero-width characters, When checked, Then it is empty', () => {
    expect(checkReply({ ...base, reply: { text: '\u200b\u200b', factIds: [] } })).toMatchObject({ pass: false, rule: 'is empty' });
  });

  it('Given a reply exactly at the length ceiling, When checked, Then it passes; one over fails', () => {
    expect(checkReply({ ...base, replyLengthCeiling: 5, reply: { text: 'Stew!', factIds: [] } }).pass).toBe(true);
    expect(checkReply({ ...base, replyLengthCeiling: 4, reply: { text: 'Stew!', factIds: [] } })).toMatchObject({ rule: 'is over the reply-length bound' });
  });

  it('Given a non-finite length ceiling, When checked, Then the reply fails closed', () => {
    expect(checkReply({ ...base, replyLengthCeiling: Number.NaN, reply: { text: 'Stew.', factIds: [] } }).pass).toBe(false);
  });

  it('Given a secret telltale and no claimed ids, When checked, Then it fails for the telltale rule', () => {
    expect(checkReply({ ...base, reply: { text: 'Sable paid the thief.', factIds: [] } })).toMatchObject({ rule: 'contains a telltale of a fact the speaker may not tell' });
  });

  it('Given narration of a character by surname or with an unlisted verb, When checked, Then it fails', () => {
    const named = { ...base, playerCharacterNames: ['Aldric Stormborn'] };
    expect(checkReply({ ...named, reply: { text: 'Stormborn nods slowly.', factIds: [] } }).pass).toBe(false);
    expect(checkReply({ ...named, reply: { text: 'Aldric whispers a curse.', factIds: [] } }).pass).toBe(false);
  });

  it('Given an NPC recalling what a character said earlier, When checked, Then it passes', () => {
    expect(checkReply({ ...base, reply: { text: 'Ann asked me that earlier.', factIds: [] } }).pass).toBe(true);
  });

  it('Given a negative deflection index, When a deflection is chosen, Then it is still one of the NPC\'s deflections', () => {
    expect(checkReply({ ...base, deflectionIndex: -1, reply: { text: 'Sable paid the thief.', factIds: [] } })).toMatchObject({ deflection: 'Ask someone else.' });
  });
});

describe('checkReply against evasion, second pass (PR#50 re-review)', () => {
  const p = parseScenePackage({
    scene: 'T', rumors: [], ambient: [],
    facts: [{ id: 'S1', tier: 'secret', text: 'x', knownBy: ['cook'], telltales: ['the king is dead', 'Murdered!', 'lord', 'strasse'] }],
    npcs: { cook: { deflections: ['No.'] } },
  });
  const blocked = (text: string) => checkReply({ ...base, pkg: p, reply: { text, factIds: [] } }).pass === false;

  it('Given invisible format or control characters inside a telltale, When checked, Then it still fails', () => {
    for (const ch of ['\u200e', '\u2062', '\u3164', '\u180e', '\u202a', '\u0000']) expect(blocked(`the ki${ch}ng is dead`)).toBe(true);
  });

  it('Given punctuation or hyphens between the words of a telltale, When checked, Then it still fails', () => {
    expect(blocked('the king, is dead')).toBe(true);
    expect(blocked('the-king is dead')).toBe(true);
  });

  it('Given a telltale written with punctuation, When the reply has the plain word, Then it still fails', () => {
    expect(blocked('He was murdered in his bed.')).toBe(true);
  });

  it('Given Latin letter variants, When checked, Then they fold to the plain letters', () => {
    expect(blocked('\u0142ord of the manor')).toBe(true);
    expect(blocked('l\u00f8rd of the manor')).toBe(true);
    expect(blocked('down the stra\u00dfe')).toBe(true);
  });

  it('Given letters outside the Latin script, When checked, Then the reply fails', () => {
    expect(checkReply({ ...base, reply: { text: 'The \u043aing sends regards.', factIds: [] } })).toMatchObject({ pass: false, rule: 'contains letters outside the setting\'s script' });
  });

  it('Given narration with emphasis, a comma or an adverb between name and verb, When checked, Then it fails', () => {
    const named = { ...base, playerCharacterNames: ['Bob'] };
    for (const text of ['*Bob* nods.', 'Bob, nods.', 'Bob quietly nods.']) expect(checkReply({ ...named, reply: { text, factIds: [] } }).pass).toBe(false);
  });
});
