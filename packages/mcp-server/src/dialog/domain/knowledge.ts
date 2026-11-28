/**
 * Knowledge: what a voiced NPC may tell one player character
 * (DESIGN.npc-dialog.md, "Facts, rumours and telltales").
 *
 * An unlock belongs to one player character and one fact, and holds for every
 * NPC that holds that fact. A secret fact is never tellable.
 *
 * Pure domain: values in, values out.
 */

import type { Fact, FactId, NpcKey, ScenePackage } from './scene.js';

// Types

export type CharacterKey = string;

/** Which facts are unlocked for which characters. Immutable; change it with `unlock` and `relock`. */
export type Unlocks = ReadonlySet<string>;

export interface UnlockRef {
  readonly character: CharacterKey;
  readonly fact: FactId;
}

export const NO_UNLOCKS: Unlocks = new Set<string>();

// Helpers

function keyOf(ref: UnlockRef): string {
  return `${ref.character}\u0000${ref.fact}`;
}

// Predicates

export function isUnlocked(unlocks: Unlocks, ref: UnlockRef): boolean {
  return unlocks.has(keyOf(ref));
}

function isTellable(
  fact: Fact,
  speaker: NpcKey,
  character: CharacterKey,
  unlocks: Unlocks
): boolean {
  if (!fact.holders.includes(speaker)) return false;
  if (fact.tier === 'public') return true;
  if (fact.tier === 'guarded') return isUnlocked(unlocks, { character, fact: fact.id });
  return false;
}

// Entry points

/** Unlock a fact for one character. */
export function unlock(unlocks: Unlocks, ref: UnlockRef): Unlocks {
  return new Set([...unlocks, keyOf(ref)]);
}

/** Relock a fact for one character. */
/** Every unlock, as character and fact. */
export function unlockRefs(unlocks: Unlocks): UnlockRef[] {
  return [...unlocks].map(k => {
    const [character = '', fact = ''] = k.split('\u0000');
    return { character, fact };
  });
}

export function relock(unlocks: Unlocks, ref: UnlockRef): Unlocks {
  const next = new Set(unlocks);
  next.delete(keyOf(ref));
  return next;
}

/** The facts `speaker` may tell `character`: its own public facts, and its guarded facts unlocked for that character. */
export function tellableFacts(
  pkg: ScenePackage,
  { speaker, character, unlocks }: { speaker: NpcKey; character: CharacterKey; unlocks: Unlocks }
): readonly Fact[] {
  return pkg.facts.filter(f => isTellable(f, speaker, character, unlocks));
}
