/**
 * Checks and outcome tiers (DESIGN.npc-dialog.md, "Checks and outcome tiers").
 *
 * A check is made by one character, against one voiced NPC, for one approach.
 * It is judged once against each guarded fact that NPC holds whose approaches
 * include it. The game system supplies a margin per fact; `OutcomeTierPolicy`
 * turns a margin into an outcome tier. A character may not repeat a check with
 * the same approach against the same NPC unless the GM allows it.
 *
 * Pure domain.
 */

import { type DispositionPolicy, type OutcomeTier, dispositionAfter } from './disposition.js';
import { type CharacterKey, type Unlocks, unlock } from './knowledge.js';
import type { Approach, Fact, FactId, NpcKey, ScenePackage } from './scene.js';

export type { OutcomeTier } from './disposition.js';

// Types

export interface Check {
  readonly character: CharacterKey;
  readonly npc: NpcKey;
  readonly approach: Approach;
}

/** Margins at or above each threshold fall in that tier; below `partialAt` is failure; at or below `badAt` is bad failure. */
export interface OutcomeTierPolicy {
  readonly strongAt: number;
  readonly successAt: number;
  readonly partialAt: number;
  readonly badAt: number;
}

export interface Policies {
  readonly tiers: OutcomeTierPolicy;
  readonly disposition: DispositionPolicy;
}

/** Which checks have been made, and which the GM has allowed to repeat. */
export interface ChecksMade {
  readonly made: ReadonlySet<string>;
  readonly allowed: ReadonlySet<string>;
}

export interface CheckState {
  readonly unlocks: Unlocks;
  readonly checksMade: ChecksMade;
  /** The NPC's disposition toward the checking character. */
  readonly disposition: number;
}

export interface CheckResolution {
  /** False when the check was a repeat the GM had not allowed, or no fact could be judged. */
  readonly judged: boolean;
  /** True when the roll yielded no outcome tier for any eligible fact. */
  readonly unjudged: boolean;
  readonly tiers: ReadonlyMap<FactId, OutcomeTier>;
  readonly hinted: readonly FactId[];
  readonly state: CheckState;
}

export const NO_CHECKS_MADE: ChecksMade = { made: new Set(), allowed: new Set() };

// Helpers

function checkKey(check: Check): string {
  return `${check.character}\u0000${check.npc}\u0000${check.approach}`;
}

function withoutKey(set: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(set);
  next.delete(key);
  return next;
}

/** The outcome tier for a margin. */
export function tierFor(margin: number, policy: OutcomeTierPolicy): OutcomeTier {
  if (margin >= policy.strongAt) return 'strong-success';
  if (margin >= policy.successAt) return 'success';
  if (margin >= policy.partialAt) return 'partial';
  if (margin > policy.badAt) return 'failure';
  return 'bad-failure';
}

/** The guarded facts the NPC holds that this approach can unlock. */
export function eligibleFacts(pkg: ScenePackage, check: Check): readonly Fact[] {
  return pkg.facts.filter(
    f =>
      f.tier === 'guarded' &&
      f.holders.includes(check.npc) &&
      (f.unlock?.approaches ?? []).includes(check.approach)
  );
}

/** The GM lets a character repeat a check once more. */
export function allowRepeat(checksMade: ChecksMade, check: Check): ChecksMade {
  return { made: checksMade.made, allowed: new Set([...checksMade.allowed, checkKey(check)]) };
}

function isRepeat(checksMade: ChecksMade, check: Check): boolean {
  const key = checkKey(check);
  return checksMade.made.has(key) && !checksMade.allowed.has(key);
}

function worstTier(tiers: readonly OutcomeTier[]): OutcomeTier | undefined {
  const order: OutcomeTier[] = ['bad-failure', 'failure', 'partial', 'success', 'strong-success'];
  return order.find(t => tiers.includes(t));
}

function bestTier(tiers: readonly OutcomeTier[]): OutcomeTier | undefined {
  const order: OutcomeTier[] = ['strong-success', 'success', 'partial', 'failure', 'bad-failure'];
  return order.find(t => tiers.includes(t));
}

/** A check that judged nothing: no tiers, no hints, the state unchanged. */
function notJudged(state: CheckState, unjudged: boolean): CheckResolution {
  return { judged: false, unjudged, tiers: new Map(), hinted: [], state };
}

/** Whether the game system gave a margin for this fact. */
function isJudged(margins: ReadonlyMap<FactId, number | null>, fact: Fact): boolean {
  return Number.isFinite(margins.get(fact.id));
}

// Entry point

/**
 * Resolve one check. `margins` holds the game system's margin for each eligible
 * fact, or null where the roll could not be judged for it.
 */
export function resolveCheck({
  pkg,
  check,
  margins,
  state,
  policy,
}: {
  pkg: ScenePackage;
  check: Check;
  margins: ReadonlyMap<FactId, number | null>;
  state: CheckState;
  policy: Policies;
}): CheckResolution {
  if (isRepeat(state.checksMade, check)) return notJudged(state, false);

  const eligible = eligibleFacts(pkg, check);
  const judgedFacts = eligible.filter(f => isJudged(margins, f));
  if (judgedFacts.length === 0) return notJudged(state, eligible.length > 0);
  const someUnjudged = eligible.some(f => !isJudged(margins, f));

  const tiers = new Map<FactId, OutcomeTier>(
    judgedFacts.map(f => [f.id, tierFor(margins.get(f.id) as number, policy.tiers)])
  );
  let unlocks = state.unlocks;
  for (const [fact, tier] of tiers)
    if (tier === 'strong-success' || tier === 'success')
      unlocks = unlock(unlocks, { character: check.character, fact });
  const hinted = [...tiers].filter(([, t]) => t === 'partial').map(([f]) => f);

  // Disposition moves once per check: a strong success improves it, a bad failure on every fact worsens it.
  const all = [...tiers.values()];
  const movingTier =
    bestTier(all) === 'strong-success'
      ? 'strong-success'
      : worstTier(all) === 'bad-failure' && bestTier(all) === 'bad-failure'
        ? 'bad-failure'
        : undefined;
  const disposition = movingTier
    ? dispositionAfter(state.disposition, movingTier, policy.disposition)
    : state.disposition;

  const key = checkKey(check);
  const checksMade: ChecksMade = {
    made: new Set([...state.checksMade.made, key]),
    allowed: withoutKey(state.checksMade.allowed, key),
  };
  return {
    judged: true,
    unjudged: someUnjudged,
    tiers,
    hinted,
    state: { unlocks, checksMade, disposition },
  };
}
