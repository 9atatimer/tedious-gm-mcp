/**
 * GM notices (DESIGN.npc-dialog.md, "Escalations and GM notices"): what the
 * GM is told, in words, and whether it stays on screen until dismissed.
 *
 * Pure domain.
 */

import type { CharacterKey } from './knowledge.js';
import type { Approach, FactId, NpcKey } from './scene.js';

// Types

/** A GM-only notice. Never posted to chat. */
export type GmNotice =
  | {
      readonly kind: 'escalation';
      readonly npc: NpcKey;
      readonly character: CharacterKey;
      readonly fact: FactId;
      readonly line: string;
    }
  | {
      readonly kind: 'replaced';
      readonly npc: NpcKey;
      readonly character: CharacterKey;
      readonly rule: string;
    }
  | {
      readonly kind: 'taken-back-addressed';
      readonly npc: NpcKey;
      readonly character: CharacterKey;
      readonly line: string;
    }
  | { readonly kind: 'unjudged-roll'; readonly npc: NpcKey; readonly character: CharacterKey }
  | { readonly kind: 'ai-unavailable'; readonly npc: NpcKey; readonly character: CharacterKey }
  | { readonly kind: 'gm-command'; readonly message: string }
  | {
      readonly kind: 'check';
      readonly npc: NpcKey;
      readonly character: CharacterKey;
      readonly approach: Approach;
      readonly outcomes: Readonly<Record<FactId, string>>;
    };

/** How the GM reads one notice. */
export interface NoticeDescription {
  readonly text: string;
  /** True when it stays on screen until the GM dismisses it. */
  readonly urgent: boolean;
}

/** The names the GM knows NPCs and player characters by. */
export interface Names {
  npc(key: NpcKey): string;
  character(key: CharacterKey): string;
}

// Helpers

const URGENT: ReadonlySet<GmNotice['kind']> = new Set(['escalation', 'gm-command']);

function outcomesText(outcomes: Readonly<Record<FactId, string>>): string {
  return Object.entries(outcomes)
    .map(([fact, tier]) => `${fact} ${tier}`)
    .join(', ');
}

function noticeWords(n: GmNotice, names: Names): string {
  if (n.kind === 'gm-command') return `!npc: ${n.message}`;
  const who = names.npc(n.npc);
  const pc = names.character(n.character);
  switch (n.kind) {
    case 'escalation':
      return `${pc} asked ${who} about secret ${n.fact}: "${n.line}"`;
    case 'replaced':
      return `${who}'s reply to ${pc} was replaced: it ${n.rule}`;
    case 'taken-back-addressed':
      return `${pc} spoke to ${who}, whom you have taken back: "${n.line}"`;
    case 'unjudged-roll':
      return `${pc}'s roll against ${who} could not be judged`;
    case 'ai-unavailable':
      return `${who} had no answer in time for ${pc}; a deflection was posted`;
    case 'check':
      return `${pc} tried to ${n.approach} ${who}: ${outcomesText(n.outcomes)}`;
  }
}

// Entry point

/** The words and urgency of a GM notice. */
export function describeNotice(notice: GmNotice, names: Names): NoticeDescription {
  return { text: noticeWords(notice, names), urgent: URGENT.has(notice.kind) };
}
