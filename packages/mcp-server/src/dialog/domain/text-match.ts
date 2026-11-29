/**
 * Phrase matching for telltales, out-of-setting terms and names.
 *
 * The reply check must not be evaded by spelling tricks, so both sides are
 * normalised first: accents and combining marks folded, Latin letter variants
 * and common Cyrillic and Greek lookalikes mapped to plain Latin, invisible
 * format and control characters removed, case folded, punctuation and symbols
 * turned into spacing, whitespace collapsed. A phrase matches as whole words;
 * its last word may carry a short inflection ("doors", "poisoned") when it is
 * at least three letters long. Replies in other scripts are refused outright
 * by the reply check (`hasNonLatinLetters`).
 *
 * This is defence in depth: the primary guarantee is that the model is never
 * given a secret or a locked fact.
 *
 * Pure domain.
 */

// Constants

const LOOKALIKES: Readonly<Record<string, string>> = {
  // Cyrillic
  '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0440': 'p', '\u0441': 'c', '\u0443': 'y', '\u0445': 'x',
  '\u0456': 'i', '\u0458': 'j', '\u0455': 's', '\u04bb': 'h', '\u0501': 'd', '\u051b': 'q', '\u051d': 'w',
  '\u043a': 'k', '\u043c': 'm', '\u043d': 'h', '\u0442': 't', '\u0432': 'b',
  // Greek
  '\u03bf': 'o', '\u03b1': 'a', '\u03b5': 'e', '\u03b9': 'i', '\u03ba': 'k', '\u03bd': 'v', '\u03c1': 'p', '\u03c4': 't', '\u03c5': 'u', '\u03c7': 'x',
};
/** Latin letters NFKD does not decompose. */
const LATIN_VARIANTS: Readonly<Record<string, string>> = {
  '\u0142': 'l', '\u00f8': 'o', '\u0111': 'd', '\u0131': 'i', '\u00df': 'ss', '\u00e6': 'ae', '\u0153': 'oe', '\u00fe': 'th', '\u00f0': 'd',
  '\u0127': 'h', '\u0167': 't', '\u0199': 'k', '\u1d0b': 'k', '\u1d05': 'd',
};
/** Every invisible format or control character, plus the Hangul fillers that render as blank. */
const INVISIBLE = /[\p{Cf}\p{Cc}\u115f\u1160\u3164\uffa0]/gu;
const INFLECTION_MIN_LENGTH = 3;
const INFLECTION = '\\p{L}{0,4}';
/** An optional adverb between a name and its verb ("Bob quietly nods"). */
const OPTIONAL_ADVERB = '(?:\\p{L}+ly\\s+)?';

// Helpers

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Fold text so that look-alike spellings compare equal. */
export function normalise(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(INVISIBLE, '')
    .toLowerCase()
    .replace(/./gu, ch => LATIN_VARIANTS[ch] ?? LOOKALIKES[ch] ?? ch)
    .replace(/[\p{P}\p{S}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Does the text contain a letter outside the Latin script, once accents are removed? */
export function hasNonLatinLetters(text: string): boolean {
  const folded = text.normalize('NFKD').replace(/\p{M}/gu, '').replace(INVISIBLE, '');
  return /(?=\p{L})\P{Script=Latin}/u.test(folded);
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

/** Does `text` contain `name` followed by one of `verbs`, allowing one adverb between them? */
export function containsNameThenVerb(text: string, name: string, verbs: readonly string[]): boolean {
  const pattern = phrasePattern(name);
  if (pattern === null) return false;
  const verbAlternation = verbs.map(escapeRegExp).join('|');
  const combined = new RegExp(`${pattern.source}\\s+${OPTIONAL_ADVERB}(?:${verbAlternation})(?![\\p{L}\\p{N}])`, 'u');
  return combined.test(normalise(text));
}
