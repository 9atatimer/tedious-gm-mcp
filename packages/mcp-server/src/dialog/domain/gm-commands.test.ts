import { describe, expect, it } from 'vitest';
import { EMPTY_DIALOG_STATE } from '../adapters/memory-state-store.js';
import { isUnlocked, unlock } from './knowledge.js';
import { applyGmCommand, parseGmCommand, withAdditions } from './gm-commands.js';
import { parseScenePackage } from './scene.js';

const pkg = parseScenePackage({
  scene: 'The Test Inn',
  facts: [
    {
      id: 'G1',
      tier: 'guarded',
      text: 'A hooded woman left.',
      knownBy: ['cook'],
      unlock: { approaches: ['persuade'], difficulty: 'easy' },
      telltales: ['hooded woman'],
      hint: 'He saw someone.',
    },
  ],
  rumors: [],
  npcs: {
    cook: { name: 'Old Hesk', aliases: ['cook'], deflections: ['No.'] },
    tobin: { name: 'Tobin', deflections: ['Dunno.'] },
  },
  ambient: [],
});
const pcs = [
  { key: 'a1', name: 'Eden Rathgar' },
  { key: 'a2', name: 'Tomur' },
];
const parse = (text: string) => parseGmCommand(text, pkg, pcs);

describe('parseGmCommand', () => {
  it('Given NPC commands naming an NPC by key, name or alias, When parsed, Then each names that NPC', () => {
    expect(parse('!npc silence cook')).toEqual({ kind: 'silence', npc: 'cook' });
    expect(parse('!npc unsilence Hesk')).toEqual({ kind: 'unsilence', npc: 'cook' });
    expect(parse('!npc takeback tobin')).toEqual({ kind: 'take-back', npc: 'tobin' });
    expect(parse('!NPC release Tobin')).toEqual({ kind: 'release', npc: 'tobin' });
  });

  it('Given unlock, relock and allow, When parsed, Then they name a character by first name and a fact or approach', () => {
    expect(parse('!npc unlock eden G1')).toEqual({ kind: 'unlock', character: 'a1', fact: 'G1' });
    expect(parse('!npc relock Tomur g1')).toEqual({ kind: 'relock', character: 'a2', fact: 'G1' });
    expect(parse('!npc allow eden cook persuade')).toEqual({
      kind: 'allow-repeat',
      character: 'a1',
      npc: 'cook',
      approach: 'persuade',
    });
  });

  it('Given add commands, When parsed, Then the rest of the line is the text', () => {
    expect(parse('!npc fact tobin public The well is dry.')).toEqual({
      kind: 'add-fact',
      npc: 'tobin',
      tier: 'public',
      text: 'The well is dry.',
    });
    expect(parse('!npc tell cook Be rude to elves tonight.')).toEqual({
      kind: 'add-instruction',
      npc: 'cook',
      text: 'Be rude to elves tonight.',
    });
  });

  it('Given overrule, start and stop, When parsed, Then they need no argument', () => {
    expect(parse('!npc overrule')).toEqual({ kind: 'overrule' });
    expect(parse('!npc start')).toEqual({ kind: 'start' });
    expect(parse('!npc stop')).toEqual({ kind: 'stop' });
  });

  it('Given anything else, When parsed, Then it is an error or not a command', () => {
    expect(parse('hello there')).toBeNull();
    expect(parse('!npc silence nobody')).toEqual({
      kind: 'error',
      message: expect.stringContaining('nobody'),
    });
    expect(parse('!npc unlock eden G9')).toEqual({
      kind: 'error',
      message: expect.stringContaining('G9'),
    });
    expect(parse('!npc allow eden cook dance')).toEqual({
      kind: 'error',
      message: expect.stringContaining('dance'),
    });
    expect(parse('!npc fact tobin rumour x')).toEqual({
      kind: 'error',
      message: expect.any(String),
    });
    expect(parse('!npc juggle')).toEqual({ kind: 'error', message: expect.any(String) });
  });
});

describe('applyGmCommand', () => {
  it('Given silence or take-back, When applied, Then the NPC state changes and its generation moves on', () => {
    const s = applyGmCommand(EMPTY_DIALOG_STATE, { kind: 'take-back', npc: 'cook' });
    expect(s.npcStates.get('cook')).toBe('taken-back');
    expect(s.generation.get('cook')).toBe(1);
    expect(applyGmCommand(s, { kind: 'release', npc: 'cook' }).npcStates.get('cook')).toBe(
      'speaking'
    );
    expect(
      applyGmCommand(EMPTY_DIALOG_STATE, { kind: 'silence', npc: 'cook' }).generation.get('cook')
    ).toBe(1);
  });

  it('The GM unlocks a fact: Given G1 locked for A, When the GM unlocks it for A, Then it is unlocked for A only', () => {
    const s = applyGmCommand(EMPTY_DIALOG_STATE, { kind: 'unlock', character: 'a1', fact: 'G1' });
    expect([
      isUnlocked(s.checks.unlocks, { character: 'a1', fact: 'G1' }),
      isUnlocked(s.checks.unlocks, { character: 'a2', fact: 'G1' }),
    ]).toEqual([true, false]);
    const r = applyGmCommand(
      {
        ...EMPTY_DIALOG_STATE,
        checks: {
          ...EMPTY_DIALOG_STATE.checks,
          unlocks: unlock(EMPTY_DIALOG_STATE.checks.unlocks, { character: 'a1', fact: 'G1' }),
        },
      },
      { kind: 'relock', character: 'a1', fact: 'G1' }
    );
    expect(isUnlocked(r.checks.unlocks, { character: 'a1', fact: 'G1' })).toBe(false);
  });

  it('Given start and stop, When applied, Then ambient lines run or stop', () => {
    const s = applyGmCommand(EMPTY_DIALOG_STATE, { kind: 'start' });
    expect([s.running, applyGmCommand(s, { kind: 'stop' }).running]).toEqual([true, false]);
  });
});

describe('withAdditions', () => {
  it('The GM adds to an NPC: Given an added fact and instruction, When the package is read, Then the NPC holds the fact and carries the instruction', () => {
    let s = applyGmCommand(EMPTY_DIALOG_STATE, {
      kind: 'add-fact',
      npc: 'tobin',
      tier: 'public',
      text: 'The well is dry.',
    });
    s = applyGmCommand(s, { kind: 'add-instruction', npc: 'tobin', text: 'Stammer more.' });
    const next = withAdditions(pkg, s.additions);
    expect(next.facts.find(f => f.text === 'The well is dry.')).toMatchObject({
      tier: 'public',
      holders: ['tobin'],
    });
    expect(next.voicedNpcs.find(n => n.key === 'tobin')?.instructions).toEqual(['Stammer more.']);
    expect(next.voicedNpcs.find(n => n.key === 'cook')?.instructions).toEqual([]);
    expect(new Set(next.facts.map(f => f.id)).size).toBe(next.facts.length);
  });

  it('Given an added guarded fact, When the package is read, Then any approach can unlock it at moderate difficulty', () => {
    const s = applyGmCommand(EMPTY_DIALOG_STATE, {
      kind: 'add-fact',
      npc: 'tobin',
      tier: 'guarded',
      text: 'The well is poisoned.',
    });
    expect(withAdditions(pkg, s.additions).facts.at(-1)?.unlock).toEqual({
      approaches: ['persuade', 'deceive', 'intimidate', 'read', 'charm'],
      difficulty: 'moderate',
    });
  });
});
