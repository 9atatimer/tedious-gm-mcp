/**
 * GM commands (DESIGN.npc-dialog.md, "The GM"): what the GM types, and what
 * each command does to the dialog state. The GM types commands in chat as
 * `!npc <command> ...`.
 *
 * Pure domain.
 */

import { type CheckState, allowRepeat } from './checks.js';
import { type CharacterKey, relock, unlock } from './knowledge.js';
import {
  APPROACHES,
  type Approach,
  type Fact,
  type FactId,
  type FactTier,
  FACT_TIERS,
  type NpcKey,
  type ScenePackage,
} from './scene.js';
import { normalise } from './text-match.js';

// Types

export type GmCommand =
  | { readonly kind: 'silence' | 'unsilence' | 'take-back' | 'release'; readonly npc: NpcKey }
  | { readonly kind: 'overrule' | 'start' | 'stop' | 'status' }
  | { readonly kind: 'unlock' | 'relock'; readonly character: CharacterKey; readonly fact: FactId }
  | {
      readonly kind: 'allow-repeat';
      readonly character: CharacterKey;
      readonly npc: NpcKey;
      readonly approach: Approach;
    }
  | {
      readonly kind: 'add-fact';
      readonly npc: NpcKey;
      readonly tier: FactTier;
      readonly text: string;
    }
  | { readonly kind: 'add-instruction'; readonly npc: NpcKey; readonly text: string };

export type ParsedGmCommand = GmCommand | { readonly kind: 'error'; readonly message: string };

export type Addition =
  | { readonly kind: 'fact'; readonly npc: NpcKey; readonly tier: FactTier; readonly text: string }
  | { readonly kind: 'instruction'; readonly npc: NpcKey; readonly text: string };

export type Additions = readonly Addition[];

type NpcState = 'speaking' | 'silenced' | 'taken-back';

/** The part of the dialog state GM commands change. */
export interface GmControlledState {
  readonly checks: Omit<CheckState, 'disposition'>;
  readonly npcStates: ReadonlyMap<NpcKey, NpcState>;
  readonly generation: ReadonlyMap<NpcKey, number>;
  readonly running: boolean;
  readonly additions: Additions;
}

export interface NamedCharacter {
  readonly key: CharacterKey;
  readonly name: string;
}

const PREFIX = '!npc';

// Helpers

const same = (a: string, b: string) => normalise(a) === normalise(b);
const firstWord = (name: string) => name.trim().split(/\s+/)[0] ?? '';

function findNpc(pkg: ScenePackage, word: string | undefined): NpcKey | undefined {
  if (!word) return undefined;
  return pkg.voicedNpcs.find(
    n =>
      same(n.key, word) ||
      same(n.name, word) ||
      n.name.split(/\s+/).some(w => same(w, word)) ||
      n.aliases.some(a => same(a, word))
  )?.key;
}

function findCharacter(
  pcs: readonly NamedCharacter[],
  word: string | undefined
): CharacterKey | undefined {
  if (!word) return undefined;
  return pcs.find(p => same(p.key, word) || same(firstWord(p.name), word) || same(p.name, word))
    ?.key;
}

function findFact(pkg: ScenePackage, word: string | undefined): FactId | undefined {
  return word ? pkg.facts.find(f => same(f.id, word))?.id : undefined;
}

const error = (message: string): ParsedGmCommand => ({ kind: 'error', message });

/** What a command's words are resolved against. */
interface Lookup {
  readonly pkg: ScenePackage;
  readonly pcs: readonly NamedCharacter[];
}

/** The words from index `n` on, as one string. */
function restOf(words: readonly string[], n: number): string {
  return words.slice(n).join(' ').trim();
}

function npcOr(
  look: Lookup,
  word: string | undefined,
  then: (npc: NpcKey) => ParsedGmCommand
): ParsedGmCommand {
  const npc = findNpc(look.pkg, word);
  return npc ? then(npc) : error(`no voiced NPC called "${word ?? ''}"`);
}

function pcOr(
  look: Lookup,
  word: string | undefined,
  then: (pc: CharacterKey) => ParsedGmCommand
): ParsedGmCommand {
  const pc = findCharacter(look.pcs, word);
  return pc ? then(pc) : error(`no player character called "${word ?? ''}"`);
}

function factOr(
  look: Lookup,
  word: string | undefined,
  then: (fact: FactId) => ParsedGmCommand
): ParsedGmCommand {
  const fact = findFact(look.pkg, word);
  return fact ? then(fact) : error(`no fact "${word ?? ''}"`);
}

/** The state with one NPC moved to `to`; silencing or taking back also moves its generation on. */
function withNpc<S extends GmControlledState>(
  state: S,
  npc: NpcKey,
  to: NpcState,
  bump: boolean
): S {
  return {
    ...state,
    npcStates: new Map(state.npcStates).set(npc, to),
    generation: bump
      ? new Map(state.generation).set(npc, (state.generation.get(npc) ?? 0) + 1)
      : state.generation,
  };
}

// Entry points

/** One command's words after the verb, with the rest of the line from where its free text starts. */
interface Args {
  readonly a?: string;
  readonly b?: string;
  readonly c?: string;
  readonly words: readonly string[];
}

const npcCommand =
  (kind: 'silence' | 'unsilence' | 'take-back' | 'release') =>
  (look: Lookup, args: Args): ParsedGmCommand =>
    npcOr(look, args.a, npc => ({ kind, npc }));

const bareCommand = (kind: 'overrule' | 'start' | 'stop' | 'status') => (): ParsedGmCommand => ({
  kind,
});

const lockCommand =
  (kind: 'unlock' | 'relock') =>
  (look: Lookup, args: Args): ParsedGmCommand =>
    pcOr(look, args.a, character => factOr(look, args.b, fact => ({ kind, character, fact })));

function allowCommand(look: Lookup, args: Args): ParsedGmCommand {
  return pcOr(look, args.a, character =>
    npcOr(look, args.b, npc => {
      const approach = APPROACHES.find(x => same(x, args.c ?? ''));
      return approach
        ? { kind: 'allow-repeat', character, npc, approach }
        : error(`"${args.c ?? ''}" is not one of ${APPROACHES.join(', ')}`);
    })
  );
}

function factCommand(look: Lookup, args: Args): ParsedGmCommand {
  return npcOr(look, args.a, npc => {
    const tier = FACT_TIERS.find(t => same(t, args.b ?? ''));
    if (!tier) return error(`"${args.b ?? ''}" is not one of ${FACT_TIERS.join(', ')}`);
    const text = restOf(args.words, 4);
    return text ? { kind: 'add-fact', npc, tier, text } : error('the fact has no text');
  });
}

function tellCommand(look: Lookup, args: Args): ParsedGmCommand {
  return npcOr(look, args.a, npc => {
    const text = restOf(args.words, 3);
    return text ? { kind: 'add-instruction', npc, text } : error('the instruction has no text');
  });
}

/** Each verb the GM may type, and how its words become a command. */
const VERBS: Readonly<Record<string, (look: Lookup, args: Args) => ParsedGmCommand>> = {
  silence: npcCommand('silence'),
  unsilence: npcCommand('unsilence'),
  takeback: npcCommand('take-back'),
  release: npcCommand('release'),
  overrule: bareCommand('overrule'),
  start: bareCommand('start'),
  stop: bareCommand('stop'),
  status: bareCommand('status'),
  unlock: lockCommand('unlock'),
  relock: lockCommand('relock'),
  allow: allowCommand,
  fact: factCommand,
  tell: tellCommand,
};

/** Parse one GM chat line. Null when it is not an `!npc` command. */
export function parseGmCommand(
  text: string,
  pkg: ScenePackage,
  pcs: readonly NamedCharacter[]
): ParsedGmCommand | null {
  const words = text.trim().split(/\s+/);
  if (words[0]?.toLowerCase() !== PREFIX) return null;
  const [, verb = '', a, b, c] = words;
  const handler = Object.hasOwn(VERBS, verb.toLowerCase()) ? VERBS[verb.toLowerCase()] : undefined;
  if (!handler) return error(`unknown command "${verb}"; try ${Object.keys(VERBS).join(', ')}`);
  return handler({ pkg, pcs }, { a, b, c, words });
}

/** The state after a GM command. Overrule changes no state; the caller withdraws the line. */
export function applyGmCommand<S extends GmControlledState>(state: S, cmd: GmCommand): S {
  switch (cmd.kind) {
    case 'silence':
      return withNpc(state, cmd.npc, 'silenced', true);
    case 'take-back':
      return withNpc(state, cmd.npc, 'taken-back', true);
    case 'unsilence':
    case 'release':
      return withNpc(state, cmd.npc, 'speaking', false);
    case 'unlock':
      return { ...state, checks: { ...state.checks, unlocks: unlock(state.checks.unlocks, cmd) } };
    case 'relock':
      return { ...state, checks: { ...state.checks, unlocks: relock(state.checks.unlocks, cmd) } };
    case 'allow-repeat':
      return {
        ...state,
        checks: { ...state.checks, checksMade: allowRepeat(state.checks.checksMade, cmd) },
      };
    case 'add-fact':
      return {
        ...state,
        additions: [
          ...state.additions,
          { kind: 'fact', npc: cmd.npc, tier: cmd.tier, text: cmd.text },
        ],
      };
    case 'add-instruction':
      return {
        ...state,
        additions: [...state.additions, { kind: 'instruction', npc: cmd.npc, text: cmd.text }],
      };
    case 'start':
      return { ...state, running: true };
    case 'stop':
      return { ...state, running: false };
    case 'overrule':
    case 'status':
      return state;
  }
}

/** The package with the GM's additions: added facts held by their NPC, instructions on the NPC. */
export function withAdditions(pkg: ScenePackage, additions: Additions): ScenePackage {
  if (additions.length === 0) return pkg;
  const facts: Fact[] = additions.flatMap((a, i) =>
    a.kind === 'fact'
      ? [
          {
            id: `GM${i + 1}`,
            tier: a.tier,
            text: a.text,
            holders: [a.npc],
            telltales: [],
            // The GM wrote no approaches; any approach may try, at moderate difficulty.
            ...(a.tier === 'guarded'
              ? { unlock: { approaches: [...APPROACHES], difficulty: 'moderate' as const } }
              : {}),
          },
        ]
      : []
  );
  return {
    ...pkg,
    facts: [...pkg.facts, ...facts],
    voicedNpcs: pkg.voicedNpcs.map(n => ({
      ...n,
      instructions: [
        ...n.instructions,
        ...additions.flatMap(a => (a.kind === 'instruction' && a.npc === n.key ? [a.text] : [])),
      ],
    })),
  };
}
