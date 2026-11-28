/**
 * The 5e game system (ARCHITECTURE.npc-dialog.md, "Reading rolls"): reads
 * dnd5e roll cards and judges them against difficulty thresholds. The only
 * code that knows what a 5e roll looks like.
 *
 * A raw roll is what the module forwards for a roll card:
 * `{ character, targeted, message: { flags, rolls } }`, the chat message's
 * flags and rolls as the module found them.
 */

import type { Approach, Difficulty } from '../domain/scene.js';
import type { ClassifiedRoll, GameSystem } from '../ports.js';

export type Thresholds = Readonly<Record<Difficulty, number>>;

/** The 5e Dungeon Master's Guide's easy, medium and hard DCs. */
export const DEFAULT_5E_THRESHOLDS: Thresholds = { easy: 10, moderate: 15, hard: 20 };

const APPROACH_BY_SKILL: Readonly<Record<string, Approach>> = {
  per: 'persuade',
  dec: 'deceive',
  itm: 'intimidate',
  ins: 'read',
  prf: 'charm',
};

function totalOf(result: unknown): number | null {
  const total = (result as { total?: unknown } | null)?.total;
  return typeof total === 'number' && Number.isFinite(total) ? total : null;
}

export class Dnd5eGameSystem implements GameSystem {
  private readonly thresholds: Thresholds;

  constructor(thresholds: Thresholds = DEFAULT_5E_THRESHOLDS) {
    this.thresholds = thresholds;
  }

  classify(raw: unknown): ClassifiedRoll | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as {
      character?: unknown;
      targeted?: unknown;
      message?: {
        flags?: { dnd5e?: { roll?: { type?: unknown; skillId?: unknown } } };
        rolls?: unknown[];
      };
    };
    const card = r.message?.flags?.dnd5e?.roll;
    if (typeof r.character !== 'string' || card?.type !== 'skill') return null;
    const skill = card.skillId;
    const approach =
      typeof skill === 'string' && Object.hasOwn(APPROACH_BY_SKILL, skill)
        ? APPROACH_BY_SKILL[skill]
        : undefined;
    const total = totalOf(Array.isArray(r.message?.rolls) ? r.message.rolls[0] : undefined);
    if (!approach || total === null) return null;
    const targeted = Array.isArray(r.targeted)
      ? r.targeted.filter((t): t is string => typeof t === 'string')
      : [];
    return {
      character: r.character,
      npc: targeted.length === 1 ? targeted[0] : null,
      approach,
      result: { total },
    };
  }

  judge(roll: ClassifiedRoll, difficulty: Difficulty): number | null {
    const total = totalOf(roll.result);
    return total === null ? null : total - this.thresholds[difficulty];
  }
}
