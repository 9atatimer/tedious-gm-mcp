import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_DISPOSITION_POLICY } from '../domain/disposition.js';
import { unlock } from '../domain/knowledge.js';
import { parseScenePackage } from '../domain/scene.js';
import { MemoryStateStore } from '../adapters/memory-state-store.js';
import { FakeClock, FakeModel, FakeTable, FixedCharacters, FixedPackage, settle } from '../testing/fakes.js';
import { type DialogDeps, handlePlayerLine } from './dialog-service.js';

const pkg = parseScenePackage({
  scene: 'The Test Inn',
  setting: { place: 'a village inn' },
  facts: [
    { id: 'P1', tier: 'public', text: 'The stew is mutton.', knownBy: ['cook'] },
    { id: 'G1', tier: 'guarded', text: 'A hooded woman left by the kitchen door.', knownBy: ['cook'], unlock: { approaches: ['persuade'], difficulty: 'easy' }, telltales: ['hooded woman', 'kitchen door'], hint: 'He saw something that night.' },
    { id: 'S1', tier: 'secret', text: 'Lord Sable paid the thief.', knownBy: ['cook'], telltales: ['Sable paid', 'paid the thief'] },
  ],
  rumors: [
    { id: 'R1', truth: true, text: 'The nobleman pays in old coin.', spreadBy: ['cook'] },
    { id: 'R2', truth: false, text: 'The peddler cursed the cow.', spreadBy: ['cook'] },
  ],
  npcs: { cook: { name: 'Hesk', aliases: ['cook'], voice: 'grumbling', deflections: ['Not my business.', 'Ask someone else.'] } },
  ambient: [],
  outOfSetting: ['computer'],
});

const reply = (utterance: string, factIds: string[] = []) => JSON.stringify({ utterance, factIds });
const ann = { key: 'ann', name: 'Ann', traits: { race: 'Human', classes: ['Fighter'], factions: [] } };
const bob = { key: 'bob', name: 'Bob', traits: { race: 'Human', classes: ['Rogue'], factions: [] } };

let model: FakeModel;
let table: FakeTable;
let clock: FakeClock;
let state: MemoryStateStore;
let deps: DialogDeps;

beforeEach(() => {
  model = new FakeModel();
  table = new FakeTable();
  clock = new FakeClock();
  state = new MemoryStateStore();
  deps = {
    model, table, state, clock,
    source: new FixedPackage(pkg),
    characters: new FixedCharacters([ann, bob]),
    policies: { tiers: { strongAt: 5, successAt: 0, partialAt: -4, badAt: -10 }, disposition: DEFAULT_DISPOSITION_POLICY },
    params: { replyLengthCeiling: 300, responseTimeCeiling: 1000, memoryTurns: 6, conversationWindow: 60_000, ambientInterval: 30_000 },
  };
});

const ask = (character: string, text: string) => handlePlayerLine({ character, text, targeted: [] }, deps);

describe('handlePlayerLine', () => {
  it('An NPC answers when addressed: Given the cook is speaking, When Ann addresses him, Then his reply is posted as him for everyone', async () => {
    model.answer(reply('What do you want?'));
    const out = await ask('ann', 'Cook, a word?');
    expect(out).toEqual({ kind: 'reply', npc: 'cook', text: 'What do you want?' });
    expect(table.lines).toEqual([expect.objectContaining({ npc: 'cook', text: 'What do you want?', readableBy: 'everyone' })]);
  });

  it('An unaddressed line gets no reply: Given a line naming no NPC, When it is posted, Then the model is not asked and nothing is posted', async () => {
    expect(await ask('ann', 'I sit by the fire.')).toBeNull();
    expect(model.prompts).toHaveLength(0);
    expect(table.lines).toHaveLength(0);
  });

  it('The model is never shown a secret or a locked guarded fact', async () => {
    model.answer(reply('Hm.'));
    await ask('ann', 'Cook, tell me everything.');
    const shown = model.everythingShown();
    expect(shown).toContain('The stew is mutton.');
    expect(shown).not.toContain('Lord Sable paid the thief.');
    expect(shown).not.toContain('A hooded woman left by the kitchen door.');
  });

  it('A public fact is told: Given the cook holds P1, When Ann asks, Then the model is given P1 and a reply stating it is posted', async () => {
    model.answer(reply('Mutton stew, same as always.', ['P1']));
    const out = await ask('ann', 'Cook, what is in the stew?');
    expect(model.everythingShown()).toContain('The stew is mutton.');
    expect(out).toMatchObject({ kind: 'reply', text: 'Mutton stew, same as always.' });
  });

  it('A told guarded fact is private: Given G1 unlocked for Ann, When the reply tells it, Then only Ann (and the GM) can read it', async () => {
    state.set({ ...state.get(), checks: { ...state.get().checks, unlocks: unlock(state.get().checks.unlocks, { character: 'ann', fact: 'G1' }) } });
    model.answer(reply('A hooded woman went out the kitchen door.', ['G1']));
    await ask('ann', 'Cook, who left that night?');
    expect(table.lines).toEqual([expect.objectContaining({ readableBy: 'ann' })]);
  });

  it('A told guarded fact is private even when the model does not claim it', async () => {
    state.set({ ...state.get(), checks: { ...state.get().checks, unlocks: unlock(state.get().checks.unlocks, { character: 'ann', fact: 'G1' }) } });
    model.answer(reply('Someone slipped out the kitchen door.', []));
    await ask('ann', 'Cook, who left that night?');
    expect(table.lines).toEqual([expect.objectContaining({ readableBy: 'ann' })]);
  });

  it('Asking after a secret escalates: Given a line with a secret telltale, When Ann asks, Then the GM is told and players see nothing of it', async () => {
    model.answer(reply('Not that I know.'));
    await ask('ann', 'Cook, is it true Sable paid the thief?');
    expect(table.notices).toContainEqual(expect.objectContaining({ kind: 'escalation', npc: 'cook', character: 'ann', fact: 'S1' }));
    expect(table.lines.map(l => l.text).join(' ')).not.toMatch(/Sable/);
  });

  it('A failing reply is replaced: Given the model states the secret, When checked, Then a deflection is posted and the GM is told the rule', async () => {
    model.answer(reply('Lord Sable paid the thief, everyone knows.'));
    const out = await ask('ann', 'Cook, any gossip?');
    expect(out).toEqual({ kind: 'deflection', npc: 'cook', text: 'Not my business.' });
    expect(table.lines.map(l => l.text)).toEqual(['Not my business.']);
    expect(table.notices).toContainEqual(expect.objectContaining({ kind: 'replaced', rule: 'contains a telltale of a fact the speaker may not tell' }));
  });

  it('A true rumour is told as hearsay: Given the cook spreads R1, When asked, Then the model is given it as something heard, apart from facts', async () => {
    model.answer(reply('They say he pays in old coin.'));
    await ask('ann', 'Cook, what about the nobleman?');
    const shown = model.everythingShown();
    expect(shown).toMatch(/heard[\s\S]*The nobleman pays in old coin\./i);
  });

  it('A false rumour is told as if believed: Given the cook spreads false R2, When asked, Then the model is not told it is false', async () => {
    model.answer(reply('That cat cursed the cow!'));
    await ask('ann', 'Cook, anything strange lately?');
    const shown = model.everythingShown();
    expect(shown).toContain('The peddler cursed the cow.');
    expect(shown).not.toMatch(/false|untrue|not true/i);
  });

  it('An NPC remembers the scene: Given Ann spoke to the cook before, When she returns, Then the earlier exchange is part of what the reply is written from', async () => {
    model.answer(reply('Aye, the pie.'), reply('Still no pie.'));
    await ask('ann', 'Cook, any pie?');
    await ask('ann', 'Cook, about that pie?');
    const second = model.prompts[1]!.map(m => m.content).join('\n');
    expect(second).toContain('Cook, any pie?');
    expect(second).toContain('Aye, the pie.');
  });

  it('An NPC remembers each character apart: Given Ann spoke to the cook, When Bob addresses him, Then Ann\'s exchange is not shown', async () => {
    model.answer(reply('Aye.'), reply('Yes?'));
    await ask('ann', 'Cook, my secret plan is ready.');
    await ask('bob', 'Cook, hello.');
    expect(model.prompts[1]!.map(m => m.content).join('\n')).not.toContain('my secret plan');
  });

  it('A silenced NPC says nothing: Given the cook is silenced, When addressed, Then the model is not asked and nothing is posted', async () => {
    state.set({ ...state.get(), npcStates: new Map([['cook', 'silenced']]) });
    expect(await ask('ann', 'Cook?')).toBeNull();
    expect(model.prompts).toHaveLength(0);
    expect(table.lines).toHaveLength(0);
  });

  it('A taken-back NPC is left to the GM: Given the cook is taken back, When addressed, Then the AI posts nothing and the GM is told', async () => {
    state.set({ ...state.get(), npcStates: new Map([['cook', 'taken-back']]) });
    expect(await ask('ann', 'Cook?')).toBeNull();
    expect(table.lines).toHaveLength(0);
    expect(table.notices).toContainEqual(expect.objectContaining({ kind: 'taken-back-addressed', npc: 'cook' }));
  });

  it('A reply in flight is dropped: Given a reply being written, When the GM silences the cook before it posts, Then it is never posted', async () => {
    model.hold();
    const pending = ask('ann', 'Cook?');
    await settle();
    const s = state.get();
    state.set({ ...s, npcStates: new Map([['cook', 'silenced']]), generation: new Map([['cook', (s.generation.get('cook') ?? 0) + 1]]) });
    model.release(reply('Too late.'));
    expect(await pending).toBeNull();
    expect(table.lines).toHaveLength(0);
  });

  it('An unavailable AI is quiet: Given the model does not answer within the bound, When the bound passes, Then a deflection is posted and the GM is told', async () => {
    model.hold();
    const pending = ask('ann', 'Cook?');
    await settle();
    clock.advance(1000);
    expect(await pending).toEqual({ kind: 'deflection', npc: 'cook', text: 'Not my business.' });
    expect(table.notices).toContainEqual(expect.objectContaining({ kind: 'ai-unavailable', npc: 'cook' }));
  });

  it('A late reply is discarded: Given a deflection was posted on timeout, When the model answers afterwards, Then nothing more is posted', async () => {
    model.hold();
    const pending = ask('ann', 'Cook?');
    await settle();
    clock.advance(1000);
    await pending;
    model.release(reply('Sorry, I was slow.'));
    await settle();
    expect(table.lines.map(l => l.text)).toEqual(['Not my business.']);
  });

  it('The GM sees the AI\'s lines: Given a reply is posted, When the GM reads the record, Then the line is recorded as the AI\'s', async () => {
    model.answer(reply('Hm.'));
    await ask('ann', 'Cook?');
    expect(state.get().aiLines.has(table.lines[0]!.id)).toBe(true);
  });

  it('Given a reply that is not valid JSON, When it is checked, Then a deflection is posted and the GM is told', async () => {
    model.answer('I am not JSON');
    expect(await ask('ann', 'Cook?')).toMatchObject({ kind: 'deflection' });
    expect(table.notices).toContainEqual(expect.objectContaining({ kind: 'ai-unavailable' }));
  });
});

describe('handlePlayerLine under concurrency', () => {
  it('Given two lines to one NPC that both end in deflections, When they run at once, Then the NPC does not repeat itself', async () => {
    model.answer('not json', 'not json either');
    await Promise.all([ask('ann', 'Cook, a word?'), ask('bob', 'Cook, a word?')]);
    expect(table.lines.map(l => l.text).sort()).toEqual(['Ask someone else.', 'Not my business.']);
  });
});
