/**
 * Addressing: which voiced NPC a player line is for
 * (DESIGN.npc-dialog.md, "Addressing").
 *
 * A line addresses at most one voiced NPC: a whisper to it, else the
 * speaker's single targeted voiced NPC, else the first voiced NPC the text
 * names. Anything else addresses no one.
 *
 * Pure domain.
 */

import type { NpcKey, ScenePackage, VoicedNpc } from './scene.js';

// Types

/** What the table tells us about a player line, before deciding who it is for. */
export interface AddressHints {
  readonly text: string;
  /** The voiced NPC the line was whispered to, if any. */
  readonly whisperedTo?: NpcKey;
  /** What the speaking character had targeted when the line was sent. */
  readonly targeted: readonly NpcKey[];
}

// Helpers

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Where in `text` the NPC is first named, by full name or alias, as whole words; -1 if not named. */
function firstMention(npc: VoicedNpc, text: string): number {
  const positions = [npc.name, ...npc.aliases]
    .filter(n => n.trim().length > 0)
    .map(n => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(n)}(?![\\p{L}\\p{N}])`, 'iu').exec(text)?.index ?? -1)
    .filter(i => i >= 0);
  return positions.length > 0 ? Math.min(...positions) : -1;
}

// Entry point

/** The voiced NPC a line addresses, or null when it addresses none. */
export function addressedNpc(pkg: ScenePackage, hints: AddressHints): NpcKey | null {
  const voiced = new Set(pkg.voicedNpcs.map(n => n.key));
  if (hints.whisperedTo && voiced.has(hints.whisperedTo)) return hints.whisperedTo;

  const targeted = hints.targeted.filter(k => voiced.has(k));
  if (targeted.length === 1) return targeted[0] ?? null;

  const named = pkg.voicedNpcs
    .map(npc => ({ key: npc.key, at: firstMention(npc, hints.text) }))
    .filter(m => m.at >= 0)
    .sort((a, b) => a.at - b.at);
  return named[0]?.key ?? null;
}
