import { describe, expect, it } from 'vitest';
import { unlock, NO_UNLOCKS } from './knowledge.js';
import { gmView } from './gm-view.js';
import { parseScenePackage } from './scene.js';

const pkg = parseScenePackage({
  scene: 'The Test Inn',
  facts: [],
  rumors: [],
  npcs: {
    cook: { name: 'Old Hesk', deflections: ['No.'] },
    tobin: { name: 'Tobin', deflections: ['Dunno.'] },
  },
  ambient: [],
});
const names = {
  npc: (k: string) => pkg.voicedNpcs.find(n => n.key === k)?.name ?? k,
  character: (k: string) => ({ a1: 'Eden' })[k] ?? k,
};

describe('gmView', () => {
  it('Given a scene in play, When the GM looks, Then every voiced NPC, each disposition, each unlock and whether the scene runs are shown by name', () => {
    const view = gmView(
      {
        running: true,
        npcStates: new Map([['cook', 'silenced' as const]]),
        dispositions: new Map([['tobin|a1', 2]]),
        checks: { unlocks: unlock(NO_UNLOCKS, { character: 'a1', fact: 'F04' }) },
      },
      pkg,
      names
    );
    expect(view).toEqual({
      running: true,
      npcs: [
        { key: 'cook', name: 'Old Hesk', state: 'silenced' },
        { key: 'tobin', name: 'Tobin', state: 'speaking' },
      ],
      dispositions: [{ npc: 'Tobin', character: 'Eden', value: 2, label: 'friendly' }],
      unlocks: [{ character: 'Eden', fact: 'F04' }],
    });
  });
});
