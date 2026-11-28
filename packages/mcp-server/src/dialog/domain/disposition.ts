/**
 * Disposition: one voiced NPC's attitude toward one player character
 * (DESIGN.npc-dialog.md, "Disposition").
 *
 * It starts from the NPC's biases, changes only through outcome tiers and the
 * GM, and never leaves its range. The `DispositionPolicy` is a value passed in,
 * so a table can retune it without touching this module.
 *
 * Pure domain.
 */

import type { VoicedNpc } from './scene.js';

// Types

export type OutcomeTier = 'strong-success' | 'success' | 'partial' | 'failure' | 'bad-failure';

/** What a player character is, as far as an NPC's biases can see. */
export interface CharacterTraits {
  readonly race: string;
  readonly sex?: string;
  readonly classes: readonly string[];
  readonly factions: readonly string[];
}

export interface DispositionPolicy {
  readonly range: { readonly min: number; readonly max: number };
  /** The disposition an NPC has toward a character it has no bias about. */
  readonly neutral: number;
  /** How far each bias attitude moves the starting disposition. Unknown attitudes move it by zero. */
  readonly attitudes: Readonly<Record<string, number>>;
  /** How far each outcome tier moves disposition. */
  readonly perTier: Readonly<Record<OutcomeTier, number>>;
}

// Constants

/** Default tuning; the as-built records what a table actually uses. */
export const DEFAULT_DISPOSITION_POLICY: DispositionPolicy = {
  range: { min: -5, max: 5 },
  neutral: 0,
  attitudes: {
    warm: 2, fond: 2, delighted: 2, admiring: 2, brotherly: 2, enchanted: 2, deferential: 2, friendly: 1, respectful: 1,
    courteous: 1, protective: 1, awed: 1, flirtatious: 1, 'wary-respect': 0, grudging: -1, guarded: -1, wary: -1, uneasy: -1,
    cool: -1, avoidant: -2, mocking: -1, condescending: -1, afraid: -2, cold: -2, hostile: -3, contemptuous: -3,
  },
  perTier: { 'strong-success': 1, success: 0, partial: 0, failure: 0, 'bad-failure': -1 },
};

// Predicates

function normalise(s: string): string {
  return s.trim().toLowerCase();
}

/** Does a bias target ("race:dwarf", "class:cleric", "race:non-human") describe this character? */
function biasApplies(toward: string, pc: CharacterTraits): boolean {
  const colon = toward.indexOf(':');
  const kind = colon < 0 ? toward : toward.slice(0, colon);
  const value = normalise(colon < 0 ? '' : toward.slice(colon + 1));
  if (!value) return false;
  if (kind === 'race') {
    const race = normalise(pc.race);
    return value === 'non-human' ? !race.includes('human') : race.includes(value);
  }
  if (kind === 'sex') return normalise(pc.sex ?? '') === value;
  if (kind === 'class') return pc.classes.some(c => normalise(c).includes(value));
  if (kind === 'faction') return pc.factions.some(f => normalise(f) === value);
  return false;
}

// Helpers

export function clampDisposition(value: number, policy: DispositionPolicy): number {
  return Math.min(policy.range.max, Math.max(policy.range.min, value));
}

// Entry points

/** The disposition an NPC starts with toward a character, from its biases. */
export function startingDisposition(npc: VoicedNpc, pc: CharacterTraits, policy: DispositionPolicy): number {
  const shift = npc.biases.filter(b => biasApplies(b.toward, pc)).reduce((sum, b) => sum + (Object.hasOwn(policy.attitudes, b.attitude) ? policy.attitudes[b.attitude] ?? 0 : 0), 0);
  return clampDisposition(policy.neutral + shift, policy);
}

/** Disposition after one outcome tier. */
export function dispositionAfter(current: number, tier: OutcomeTier, policy: DispositionPolicy): number {
  return clampDisposition(current + policy.perTier[tier], policy);
}
