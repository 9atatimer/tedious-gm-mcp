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

// Entry points

/** Parse one GM chat line. Null when it is not an `!npc` command. */
export function parseGmCommand(
  text: string,
  pkg: ScenePackage,
  pcs: readonly NamedCharacter[]
): ParsedGmCommand | null {
  const words = text.trim().split(/\s+/);
  if (words[0]?.toLowerCase() !== PREFIX) return null;
  const [, verb = '', a, b, c] = words;
  const rest = (n: number) => words.slice(n).join(' ').trim();
  const npcOr = (word: string | undefined, then: (npc: NpcKey) => ParsedGmCommand) => {
    const npc = findNpc(pkg, word);
    return npc ? then(npc) : error(`no voiced NPC called "${word ?? ''}"`);
  };
  const pcOr = (word: string | undefined, then: (pc: CharacterKey) => ParsedGmCommand) => {
    const pc = findCharacter(pcs, word);
    return pc ? then(pc) : error(`no player character called "${word ?? ''}"`);
  };
  const factOr = (word: string | undefined, then: (fact: FactId) => ParsedGmCommand) => {
    const fact = findFact(pkg, word);
    return fact ? then(fact) : error(`no fact "${word ?? ''}"`);
  };

  switch (verb.toLowerCase()) {
    case 'silence':
      return npcOr(a, npc => ({ kind: 'silence', npc }));
    case 'unsilence':
      return npcOr(a, npc => ({ kind: 'unsilence', npc }));
    case 'takeback':
      return npcOr(a, npc => ({ kind: 'take-back', npc }));
    case 'release':
      return npcOr(a, npc => ({ kind: 'release', npc }));
    case 'overrule':
      return { kind: 'overrule' };
    case 'start':
      return { kind: 'start' };
    case 'stop':
      return { kind: 'stop' };
    case 'status':
      return { kind: 'status' };
    case 'unlock':
      return pcOr(a, character => factOr(b, fact => ({ kind: 'unlock', character, fact })));
    case 'relock':
      return pcOr(a, character => factOr(b, fact => ({ kind: 'relock', character, fact })));
    case 'allow':
      return pcOr(a, character =>
        npcOr(b, npc => {
          const approach = APPROACHES.find(x => same(x, c ?? ''));
          return approach
            ? { kind: 'allow-repeat', character, npc, approach }
            : error(`"${c ?? ''}" is not one of ${APPROACHES.join(', ')}`);
        })
      );
    case 'fact':
      return npcOr(a, npc => {
        const tier = FACT_TIERS.find(t => same(t, b ?? ''));
        if (!tier) return error(`"${b ?? ''}" is not one of ${FACT_TIERS.join(', ')}`);
        return rest(4)
          ? { kind: 'add-fact', npc, tier, text: rest(4) }
          : error('the fact has no text');
      });
    case 'tell':
      return npcOr(a, npc =>
        rest(3)
          ? { kind: 'add-instruction', npc, text: rest(3) }
          : error('the instruction has no text')
      );
    default:
      return error(
        `unknown command "${verb}"; try silence, unsilence, takeback, release, overrule, unlock, relock, allow, fact, tell, start, stop, status`
      );
  }
}

/** The state after a GM command. Overrule changes no state; the caller withdraws the line. */
export function applyGmCommand<S extends GmControlledState>(state: S, cmd: GmCommand): S {
  const withNpc = (npc: NpcKey, to: NpcState, bump: boolean): S => ({
    ...state,
    npcStates: new Map(state.npcStates).set(npc, to),
    generation: bump
      ? new Map(state.generation).set(npc, (state.generation.get(npc) ?? 0) + 1)
      : state.generation,
  });
  switch (cmd.kind) {
    case 'silence':
      return withNpc(cmd.npc, 'silenced', true);
    case 'take-back':
      return withNpc(cmd.npc, 'taken-back', true);
    case 'unsilence':
    case 'release':
      return withNpc(cmd.npc, 'speaking', false);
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
