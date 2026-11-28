import { describe, expect, it } from 'vitest';
import { ScenePackageError, parseScenePackage } from './scene.js';

// A minimal package in the shape of campaigns/tavern-demo/package.json.
function validRaw(): any {
  return {
    scene: 'The Test Inn',
    setting: { place: 'a village' },
    facts: [
      { id: 'F01', tier: 'public', text: 'The inn is old.', knownBy: ['*'] },
      {
        id: 'F02', tier: 'guarded', text: 'The cook saw a thief.', knownBy: ['cook'],
        unlock: { approaches: ['persuade'], difficulty: 'easy' },
        telltales: ['thief'], hint: 'The cook looks away.',
      },
      { id: 'F03', tier: 'secret', text: 'The owner hired the thief.', knownBy: ['owner'], telltales: ['hired'] },
    ],
    rumors: [{ id: 'R01', truth: false, text: 'The well is cursed.', spreadBy: ['cook'] }],
    npcs: {
      cook: { personality: 'grumpy', voice: 'gruff', wants: 'praise', fears: 'nothing', biases: [], relationships: [], deflections: ['Not my business.'] },
      owner: { personality: 'smooth', voice: 'soft', wants: 'money', fears: 'thieves', biases: [], relationships: [], deflections: ['Ask someone else.'] },
    },
    ambient: [{ npc: 'cook', line: 'bangs a pot.' }],
    outOfSetting: ['computer'],
  };
}

function refusalOf(raw: unknown): string[] {
  try {
    parseScenePackage(raw);
  } catch (e) {
    if (e instanceof ScenePackageError) return e.problems;
    throw e;
  }
  return [];
}

describe('parseScenePackage', () => {
  it('Given a valid package, When it is loaded, Then every voiced NPC, fact, rumour and ambient line is available', () => {
    const pkg = parseScenePackage(validRaw());
    expect(pkg.voicedNpcs.map(n => n.key).sort()).toEqual(['cook', 'owner']);
    expect(pkg.facts.map(f => f.id)).toEqual(['F01', 'F02', 'F03']);
    expect(pkg.rumours).toHaveLength(1);
    expect(pkg.ambient).toHaveLength(1);
    expect(pkg.outOfSetting).toEqual(['computer']);
  });

  it('Given a public fact known by "*", When it is loaded, Then every voiced NPC holds it', () => {
    const pkg = parseScenePackage(validRaw());
    expect(pkg.facts.find(f => f.id === 'F01')?.holders.sort()).toEqual(['cook', 'owner']);
  });

  it('Given a fact held by an NPC with no dossier, When it is loaded, Then it is refused naming the fact and the NPC', () => {
    const raw = validRaw();
    raw.facts[1].knownBy = ['ghost'];
    expect(refusalOf(raw)).toContainEqual(expect.stringMatching(/F02.*ghost/));
  });

  it('Given a guarded fact with no approaches, difficulty, telltales or hint, When it is loaded, Then each gap is refused', () => {
    const raw = validRaw();
    raw.facts[1] = { id: 'F02', tier: 'guarded', text: 't', knownBy: ['cook'] };
    const problems = refusalOf(raw);
    expect(problems).toContainEqual(expect.stringMatching(/F02.*approach/));
    expect(problems).toContainEqual(expect.stringMatching(/F02.*difficulty/));
    expect(problems).toContainEqual(expect.stringMatching(/F02.*telltale/));
    expect(problems).toContainEqual(expect.stringMatching(/F02.*hint/));
  });

  it('Given a secret fact with no telltales, When it is loaded, Then it is refused', () => {
    const raw = validRaw();
    delete raw.facts[2].telltales;
    expect(refusalOf(raw)).toContainEqual(expect.stringMatching(/F03.*telltale/));
  });

  it('Given a voiced NPC with no deflection, When it is loaded, Then it is refused naming the NPC', () => {
    const raw = validRaw();
    raw.npcs.owner.deflections = [];
    expect(refusalOf(raw)).toContainEqual(expect.stringMatching(/owner.*deflection/));
  });

  it('Given an unknown approach or difficulty, When it is loaded, Then it is refused', () => {
    const raw = validRaw();
    raw.facts[1].unlock = { approaches: ['bribe'], difficulty: 'impossible' };
    const problems = refusalOf(raw);
    expect(problems).toContainEqual(expect.stringMatching(/F02.*bribe/));
    expect(problems).toContainEqual(expect.stringMatching(/F02.*impossible/));
  });

  it('Given an ambient line or rumour naming an NPC with no dossier, When it is loaded, Then it is refused', () => {
    const raw = validRaw();
    raw.ambient[0].npc = 'ghost';
    raw.rumors[0].spreadBy = ['ghost'];
    const problems = refusalOf(raw);
    expect(problems).toContainEqual(expect.stringMatching(/ambient.*ghost/));
    expect(problems).toContainEqual(expect.stringMatching(/R01.*ghost/));
  });
});

describe('parseScenePackage invariants added in PR#50 review', () => {
  it('Given duplicate or missing fact ids, When loaded, Then each is refused', () => {
    const raw = validRaw();
    raw.facts.push({ ...raw.facts[2], id: 'F01' });
    raw.facts.push({ tier: 'public', text: 'x', knownBy: ['cook'] });
    const problems = refusalOf(raw);
    expect(problems).toContainEqual(expect.stringMatching(/F01.*duplicate/));
    expect(problems).toContainEqual(expect.stringMatching(/no id/));
  });

  it('Given a blank telltale, When loaded, Then it is refused', () => {
    const raw = validRaw();
    raw.facts[2].telltales = ['  '];
    expect(refusalOf(raw)).toContainEqual(expect.stringMatching(/F03.*telltale/));
  });

  it('Given a fact with no holders, When loaded, Then it is refused', () => {
    const raw = validRaw();
    raw.facts[0].knownBy = [];
    expect(refusalOf(raw)).toContainEqual(expect.stringMatching(/F01.*holder/));
  });

  it('Given a telltale that appears in a public fact, rumour or ambient line, When loaded, Then it is refused naming both', () => {
    const raw = validRaw();
    raw.facts[0].text = 'The inn is old; a thief once stayed.';
    expect(refusalOf(raw)).toContainEqual(expect.stringMatching(/F02.*thief.*F01/));
  });

  it('Given null or a non-object, When loaded, Then it is refused as a scene package', () => {
    expect(() => parseScenePackage(null)).toThrow(ScenePackageError);
  });
});
