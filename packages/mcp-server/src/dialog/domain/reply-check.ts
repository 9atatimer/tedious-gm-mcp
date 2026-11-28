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
import { containsNameThenVerb, containsPhrase, hasNonLatinLetters, isBlank } from './text-match.js';

// Constants

/** Verbs that, right after a player character's name, mean the reply is narrating that character. */
const NARRATION_VERBS = [
  'says', 'asks', 'replies', 'answers', 'agrees', 'nods', 'smiles', 'grins', 'laughs', 'shrugs', 'sighs', 'decides', 'thinks',
  'feels', 'draws', 'attacks', 'hands', 'gives', 'takes', 'walks', 'pays', 'leaves', 'reaches', 'whispers', 'shouts', 'stares',
  'glares', 'casts', 'opens', 'closes', 'grabs', 'pulls', 'pushes', 'sits', 'stands', 'turns', 'looks', 'steps', 'raises', 'drinks',
];
/** Name parts shorter than this are not matched on their own. */
const NAME_PART_MIN_LENGTH = 3;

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

/** The full name and each name part long enough to stand alone. */
function nameForms(name: string): string[] {
  const parts = name.split(/\s+/).filter(p => p.length >= NAME_PART_MIN_LENGTH);
  return [name, ...(parts.length > 1 ? parts : [])].filter(n => !isBlank(n));
}

function nextDeflection(pkg: ScenePackage, speaker: NpcKey, index: number): string {
  const deflections = pkg.voicedNpcs.find(n => n.key === speaker)?.deflections ?? [];
  const n = Math.max(deflections.length, 1);
  const i = ((Math.trunc(Number.isFinite(index) ? index : 0) % n) + n) % n;
  return deflections[i] ?? '';
}

/** The first rule the reply breaks, or null when it breaks none. */
function brokenRule(input: ReplyCheckInput): string | null {
  const { pkg, speaker, character, unlocks, reply } = input;
  if (isBlank(reply.text)) return 'is empty';
  if (hasNonLatinLetters(reply.text)) return "contains letters outside the setting's script";
  const tellable = new Set(tellableFacts(pkg, { speaker, character, unlocks }).map(f => f.id));
  if (reply.factIds.some(id => !tellable.has(id))) return 'names a fact the speaker may not tell';
  const forbiddenTelltales = pkg.facts.filter(f => !tellable.has(f.id)).flatMap(f => f.telltales);
  if (forbiddenTelltales.some(t => containsPhrase(reply.text, t))) return 'contains a telltale of a fact the speaker may not tell';
  if (!(reply.text.length <= input.replyLengthCeiling)) return 'is over the reply-length bound';
  if (pkg.outOfSetting.some(t => containsPhrase(reply.text, t))) return 'contains an out-of-setting term';
  if (input.playerCharacterNames.flatMap(nameForms).some(n => containsNameThenVerb(reply.text, n, NARRATION_VERBS))) return 'says what a player character says or does';
  return null;
}

// Entry point

/** Check a candidate reply; on failure, name the broken rule and the deflection to post instead. */
export function checkReply(input: ReplyCheckInput): ReplyCheckResult {
  const rule = brokenRule(input);
  return rule === null ? { pass: true } : { pass: false, rule, deflection: nextDeflection(input.pkg, input.speaker, input.deflectionIndex) };
}
