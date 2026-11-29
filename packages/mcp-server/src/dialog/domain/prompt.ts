/**
 * What the language model is given to write one reply
 * (ARCHITECTURE.npc-dialog.md, "Deciding what may be said").
 *
 * Built only from the speaker's dossier, the facts it may tell this character,
 * prepared hints, the rumours it spreads, a disposition label and the scene's
 * earlier exchanges. Secrets and locked guarded facts are never inputs here,
 * and a rumour's truth is never shown, so a false rumour is told as believed.
 *
 * Pure domain.
 */

import type { Fact, Rumour, ScenePackage, VoicedNpc } from './scene.js';

// Types

export interface PromptMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
}

export interface PromptExchange {
  readonly said: string;
  readonly replied: string;
}

export interface PromptInput {
  readonly pkg: ScenePackage;
  readonly npc: VoicedNpc;
  readonly characterName: string;
  readonly facts: readonly Fact[];
  readonly hints: readonly string[];
  readonly rumours: readonly Rumour[];
  readonly disposition: number;
  readonly memory: readonly PromptExchange[];
  readonly line: string;
  readonly replyLengthCeiling: number;
}

// Helpers

/** A word for how the NPC feels about the character. */
export function dispositionLabel(disposition: number): string {
  if (disposition <= -3) return 'hostile';
  if (disposition <= -1) return 'wary';
  if (disposition === 0) return 'neutral';
  if (disposition <= 2) return 'friendly';
  return 'warm';
}

function bullets(lines: readonly string[]): string {
  return lines.length > 0 ? lines.map(l => `- ${l}`).join('\n') : '- (nothing)';
}

function systemPrompt(input: PromptInput): string {
  const { pkg, npc } = input;
  return [
    `You are ${npc.name}, a character in a tabletop role-playing game scene: ${pkg.scene}.`,
    `Setting: ${Object.values(pkg.setting).join(' ')}`,
    `Your appearance: ${npc.appearance}`,
    `Your personality: ${npc.personality}`,
    `Your voice: ${npc.voice}`,
    `You want: ${npc.wants}. You fear: ${npc.fears}.`,
    `You feel ${dispositionLabel(input.disposition)} toward ${input.characterName}, who is speaking to you.`,
    '',
    'Facts you know and may share if it suits you (each has an id):',
    bullets(input.facts.map(f => `[${f.id}] ${f.text}`)),
    '',
    'Things you have heard people say, which you repeat as hearsay and believe:',
    bullets(input.rumours.map(r => r.text)),
    ...(input.hints.length > 0
      ? ['', 'You may hint at this, but say no more:', bullets(input.hints)]
      : []),
    ...(npc.instructions.length > 0
      ? [
          '',
          'Direction for this scene, which you follow without mentioning it:',
          bullets(npc.instructions),
        ]
      : []),
    '',
    'Rules:',
    '- Speak only as yourself, in character, in the setting. Never mention games, dice or anything outside the setting.',
    '- Use only the facts above. If asked about anything else, say you do not know, or evade, in character.',
    `- Never say what ${input.characterName} or any other player character says, does, thinks or feels.`,
    `- Keep your reply under ${input.replyLengthCeiling} characters.`,
    '- Answer with JSON only: {"utterance": "<what you say>", "factIds": ["<ids of the facts you used>"]}',
  ].join('\n');
}

// Entry point

/** The messages for one reply. */
export function buildPrompt(input: PromptInput): PromptMessage[] {
  const history: PromptMessage[] = input.memory.flatMap(e => [
    { role: 'user' as const, content: e.said },
    { role: 'assistant' as const, content: JSON.stringify({ utterance: e.replied, factIds: [] }) },
  ]);
  return [
    { role: 'system', content: systemPrompt(input) },
    ...history,
    { role: 'user', content: input.line },
  ];
}
