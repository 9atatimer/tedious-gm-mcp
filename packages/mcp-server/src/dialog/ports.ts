/**
 * The dialog engine's ports (ARCHITECTURE.npc-dialog.md, "Seams").
 *
 * Owned by the core; imports only domain types. Adapters implement them; the
 * composition root (backend.ts) chooses which.
 */

import type { CheckState } from './domain/checks.js';
import type { CharacterTraits } from './domain/disposition.js';
import type { CharacterKey } from './domain/knowledge.js';
import type { Additions } from './domain/gm-commands.js';
import type { Approach, Difficulty, FactId, NpcKey, ScenePackage } from './domain/scene.js';

// Values that cross the ports

export interface PlayerCharacter {
  readonly key: CharacterKey;
  readonly name: string;
  readonly traits: CharacterTraits;
}

export type LineId = string;

export type NpcState = 'speaking' | 'silenced' | 'taken-back';

export interface Exchange {
  readonly character: CharacterKey;
  readonly said: string;
  readonly replied: string;
}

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

export interface ModelMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
}

/** A roll the game system recognised as a check. */
export interface ClassifiedRoll {
  readonly character: CharacterKey;
  readonly npc: NpcKey | null;
  readonly approach: Approach;
  /** The game system's own result, opaque to the core. */
  readonly result: unknown;
}

/** Everything the dialog engine remembers during a scene. */
export interface DialogState {
  readonly checks: Omit<CheckState, 'disposition'>;
  /** Keyed by `${npc}|${character}`. */
  readonly dispositions: ReadonlyMap<string, number>;
  readonly npcStates: ReadonlyMap<NpcKey, NpcState>;
  /** Keyed by `${npc}|${character}`. */
  readonly memory: ReadonlyMap<string, readonly Exchange[]>;
  /** Pending hints per `${npc}|${character}`, from Partial outcomes. */
  readonly hints: ReadonlyMap<string, readonly FactId[]>;
  readonly deflectionsUsed: ReadonlyMap<NpcKey, number>;
  /** Bumped when the GM silences or takes back an NPC; a reply begun under an older value is dropped. */
  readonly generation: ReadonlyMap<NpcKey, number>;
  /** Lines the AI posted, for the GM's marks. */
  readonly aiLines: ReadonlySet<LineId>;
  /** When each NPC was last addressed, for the conversation window. */
  readonly lastAddressedAt: ReadonlyMap<NpcKey, number>;
  /** True while the GM has the scene running, so ambient lines are posted. */
  readonly running: boolean;
  /** Facts and instructions the GM added during the scene. */
  readonly additions: Additions;
  /** How many ambient lines have been posted, to rotate through them. */
  readonly ambientPosted: number;
}

// Ports

export interface LanguageModel {
  /** One completion. Rejects or returns empty on failure; the caller decides what that means. */
  complete(messages: readonly ModelMessage[], signal: AbortSignal): Promise<string>;
}

export interface TableGateway {
  /** An ordinary chat line spoken as the NPC, readable by everyone. */
  postPublic(npc: NpcKey, text: string): Promise<LineId>;
  /** A line spoken as the NPC, readable only by that character's player and the GM. */
  postPrivate(npc: NpcKey, text: string, to: CharacterKey): Promise<LineId>;
  /** A GM-only notice. */
  notifyGm(notice: GmNotice): Promise<void>;
  /** Withdraw a posted line from players' view (an overrule). */
  /** False when the line cannot be withdrawn (a private line lives only on its reader's screen). */
  withdraw(line: LineId): Promise<boolean>;
}

export interface ScenePackageSource {
  load(): Promise<ScenePackage>;
}

export interface GameSystem {
  /** Recognise a raw roll as a check, or null when it is not one. */
  classify(raw: unknown): ClassifiedRoll | null;
  /** The roll's margin against a difficulty, or null when it cannot be judged. */
  judge(roll: ClassifiedRoll, difficulty: Difficulty): number | null;
}

export interface DialogStateStore {
  get(): DialogState;
  set(state: DialogState): void;
}

export interface Clock {
  now(): number;
  /** Resolves after `ms`. */
  after(ms: number): Promise<void>;
}

export interface PlayerCharacters {
  /** The player characters at the table, by key. */
  get(character: CharacterKey): PlayerCharacter | undefined;
  all(): readonly PlayerCharacter[];
}
