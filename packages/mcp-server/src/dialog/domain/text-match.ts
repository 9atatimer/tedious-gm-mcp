/**
 * Phrase matching for telltales, out-of-setting terms and names.
 *
 * The reply check must not be evaded by spelling tricks, so both sides are
 * normalised first: accents and combining marks folded, common Cyrillic and
 * Greek lookalikes mapped to Latin, curly quotes straightened, zero-width
 * characters removed, case folded, whitespace collapsed. A phrase matches as
 * whole words; its last word may carry a short inflection ("doors",
 * "poisoned") when it is at least three letters long.
 *
 * Pure domain.
 */

// Constants

const LOOKALIKES: Readonly<Record<string, string>> = {
  // Cyrillic
  'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x',
  'і': 'i', 'ј': 'j', 'ѕ': 's', 'һ': 'h', 'ԁ': 'd', 'ԛ': 'q', 'ԝ': 'w',
  // Greek
  'ο': 'o', 'α': 'a', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x',
};
const ZERO_WIDTH = /[​-‍⁠﻿­]/g;
const INFLECTION_MIN_LENGTH = 3;
const INFLECTION = '\\p{L}{0,4}';

// Helpers

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Fold text so that look-alike spellings compare equal. */
export function normalise(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(ZERO_WIDTH, '')
    .replace(/[‘’‚‛′`´]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .toLowerCase()
    .replace(/./gu, ch => LOOKALIKES[ch] ?? ch)
    .replace(/\s+/g, ' ')
    .trim();
}

/** True when the text, once normalised, has no visible content. */
export function isBlank(text: string): boolean {
  return normalise(text).length === 0;
}

function phrasePattern(phrase: string): RegExp | null {
  const words = normalise(phrase).split(' ').filter(w => w.length > 0);
  if (words.length === 0) return null;
  const parts = words.map((w, i) => escapeRegExp(w) + (i === words.length - 1 && w.length >= INFLECTION_MIN_LENGTH ? INFLECTION : ''));
  return new RegExp(`(?<![\\p{L}\\p{N}])${parts.join('\\s*')}(?![\\p{L}\\p{N}])`, 'u');
}

// Entry points

/** Does `text` contain `phrase`, after normalising both? A blank phrase matches nothing. */
export function containsPhrase(text: string, phrase: string): boolean {
  const pattern = phrasePattern(phrase);
  return pattern !== null && pattern.test(normalise(text));
}

/** Does `text` contain `name` followed directly by one of `verbs`? */
export function containsNameThenVerb(text: string, name: string, verbs: readonly string[]): boolean {
  const pattern = phrasePattern(name);
  if (pattern === null) return false;
  const verbAlternation = verbs.map(escapeRegExp).join('|');
  const combined = new RegExp(`${pattern.source}\\s+(?:${verbAlternation})(?![\\p{L}\\p{N}])`, 'u');
  return combined.test(normalise(text));
}
