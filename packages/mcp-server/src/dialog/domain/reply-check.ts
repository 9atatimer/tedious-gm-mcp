/**
 * The reply check (DESIGN.npc-dialog.md, "The reply check").
 *
 * A reply is posted only when it states no fact the speaker may not tell the
 * character, contains no telltale of such a fact, is within the length bound,
 * contains no out-of-setting term, and does not say what a player character
 * says or does. The check is rules over the scene package, never an AI.
 *
 * Pure domain.
 */

import { type CharacterKey, type Unlocks, tellableFacts } from './knowledge.js';
import type { FactId, NpcKey, ScenePackage } from './scene.js';

// Constants

/** Verbs that, right after a player character's name, mean the reply is narrating that character. */
const NARRATION_VERBS = [
  'says', 'said', 'asks', 'asked', 'replies', 'replied', 'answers', 'answered', 'agrees', 'agreed', 'nods', 'nodded',
  'smiles', 'smiled', 'laughs', 'laughed', 'shrugs', 'shrugged', 'decides', 'decided', 'thinks', 'feels', 'draws', 'drew',
  'attacks', 'hands', 'handed', 'gives', 'gave', 'takes', 'took', 'walks', 'walked', 'pays', 'paid', 'leaves', 'left', 'reaches',
];

// Types

export interface CandidateReply {
  readonly text: string;
  /** The fact ids the reply claims to use. */
  readonly factIds: readonly FactId[];
}

export type ReplyCheckResult =
  | { readonly pass: true }
  | { readonly pass: false; readonly rule: string; readonly deflection: string };

export interface ReplyCheckInput {
  readonly pkg: ScenePackage;
  readonly speaker: NpcKey;
  readonly character: CharacterKey;
  readonly unlocks: Unlocks;
  readonly reply: CandidateReply;
  readonly playerCharacterNames: readonly string[];
  readonly replyLengthCeiling: number;
  /** How many deflections this NPC has already used; picks the next one. */
  readonly deflectionIndex: number;
}

// Helpers

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsPhrase(text: string, phrase: string): boolean {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(phrase)}(?![\\p{L}\\p{N}])`, 'iu').test(text);
}

function narratesCharacter(text: string, name: string): boolean {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(name)}\\s+(?:${NARRATION_VERBS.join('|')})(?![\\p{L}\\p{N}])`, 'iu').test(text);
}

function nextDeflection(pkg: ScenePackage, speaker: NpcKey, index: number): string {
  const deflections = pkg.voicedNpcs.find(n => n.key === speaker)?.deflections ?? [];
  return deflections[index % Math.max(deflections.length, 1)] ?? '';
}

/** The first rule the reply breaks, or null when it breaks none. */
function brokenRule(input: ReplyCheckInput): string | null {
  const { pkg, speaker, character, unlocks, reply } = input;
  if (reply.text.trim().length === 0) return 'is empty';
  const tellable = new Set(tellableFacts(pkg, { speaker, character, unlocks }).map(f => f.id));
  if (reply.factIds.some(id => !tellable.has(id))) return 'names a fact the speaker may not tell';
  const forbiddenTelltales = pkg.facts.filter(f => !tellable.has(f.id)).flatMap(f => f.telltales);
  if (forbiddenTelltales.some(t => containsPhrase(reply.text, t))) return 'contains a telltale of a fact the speaker may not tell';
  if (reply.text.length > input.replyLengthCeiling) return 'is over the reply-length bound';
  if (pkg.outOfSetting.some(t => containsPhrase(reply.text, t))) return 'contains an out-of-setting term';
  if (input.playerCharacterNames.some(n => narratesCharacter(reply.text, n))) return 'says what a player character says or does';
  return null;
}

// Entry point

/** Check a candidate reply; on failure, name the broken rule and the deflection to post instead. */
export function checkReply(input: ReplyCheckInput): ReplyCheckResult {
  const rule = brokenRule(input);
  return rule === null ? { pass: true } : { pass: false, rule, deflection: nextDeflection(input.pkg, input.speaker, input.deflectionIndex) };
}
