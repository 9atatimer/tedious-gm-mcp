/**
 * The GM's view of a scene in play (DESIGN.npc-dialog.md, "The GM"): who is
 * held, every disposition and every unlock, by the names the GM knows.
 *
 * Pure domain.
 */

import type { Unlocks } from './knowledge.js';
import { unlockRefs } from './knowledge.js';
import type { Names } from './notices.js';
import { dispositionLabel } from './prompt.js';
import type { NpcKey, ScenePackage } from './scene.js';

// Types

export interface GmView {
  readonly running: boolean;
  readonly npcs: readonly { key: NpcKey; name: string; state: string }[];
  readonly dispositions: readonly {
    npc: string;
    character: string;
    value: number;
    label: string;
  }[];
  readonly unlocks: readonly { character: string; fact: string }[];
  /** Why the scene cannot be shown, when it cannot. */
  readonly problem?: string;
}

/** The part of the dialog state the GM's view reads. */
export interface ViewedState {
  readonly running: boolean;
  readonly npcStates: ReadonlyMap<NpcKey, string>;
  /** Keyed by `${npc}|${character}`. */
  readonly dispositions: ReadonlyMap<string, number>;
  readonly checks: { readonly unlocks: Unlocks };
}

// Entry points

/** What the GM sees when the scene package cannot be loaded: nothing of the scene, and why. */
export function unloadedView(running: boolean, problem: string): GmView {
  return { running, npcs: [], dispositions: [], unlocks: [], problem };
}

/** What the GM sees of the scene right now. */
export function gmView(state: ViewedState, pkg: ScenePackage, names: Names): GmView {
  return {
    running: state.running,
    npcs: pkg.voicedNpcs.map(n => ({
      key: n.key,
      name: n.name,
      state: state.npcStates.get(n.key) ?? 'speaking',
    })),
    dispositions: [...state.dispositions].map(([pair, value]) => {
      const [npc = '', character = ''] = pair.split('|');
      return {
        npc: names.npc(npc),
        character: names.character(character),
        value,
        label: dispositionLabel(value),
      };
    }),
    unlocks: unlockRefs(state.checks.unlocks).map(u => ({
      character: names.character(u.character),
      fact: u.fact,
    })),
  };
}
