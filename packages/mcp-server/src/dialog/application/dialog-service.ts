/**
 * The dialog use cases (ARCHITECTURE.npc-dialog.md, "Use-case surface").
 *
 * Workflows: they take ports as dependencies and sequence domain decisions
 * with effects. Every rule lives in the domain.
 */

import { addressedNpc } from '../domain/addressing.js';
import type { Policies } from '../domain/checks.js';
import { startingDisposition } from '../domain/disposition.js';
import { type CharacterKey, tellableFacts } from '../domain/knowledge.js';
import { buildPrompt } from '../domain/prompt.js';
import { checkReply } from '../domain/reply-check.js';
import type { Fact, NpcKey, ScenePackage, VoicedNpc } from '../domain/scene.js';
import { containsPhrase } from '../domain/text-match.js';
import type {
  Clock,
  DialogState,
  DialogStateStore,
  Exchange,
  LanguageModel,
  PlayerCharacters,
  ScenePackageSource,
  TableGateway,
} from '../ports.js';

// Types

export interface DialogParams {
  readonly replyLengthCeiling: number;
  readonly responseTimeCeiling: number;
  readonly memoryTurns: number;
  readonly conversationWindow: number;
  readonly ambientInterval: number;
}

export interface DialogDeps {
  readonly model: LanguageModel;
  readonly table: TableGateway;
  readonly state: DialogStateStore;
  readonly clock: Clock;
  readonly source: ScenePackageSource;
  readonly characters: PlayerCharacters;
  readonly policies: Policies;
  readonly params: DialogParams;
}

export interface PlayerLine {
  readonly character: CharacterKey;
  readonly text: string;
  readonly whisperedTo?: NpcKey;
  readonly targeted: readonly NpcKey[];
}

/** What was posted for a line: the NPC's reply, a deflection, or nothing. */
export type LineOutcome =
  | { readonly kind: 'reply'; readonly npc: NpcKey; readonly text: string }
  | { readonly kind: 'deflection'; readonly npc: NpcKey; readonly text: string }
  | null;

type ModelResult = { kind: 'ok'; text: string } | { kind: 'failed' } | { kind: 'timeout' };

// Helpers

function pairKey(npc: NpcKey, character: CharacterKey): string {
  return `${npc}|${character}`;
}

function parseModelReply(raw: string): { utterance: string; factIds: string[] } | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(raw.slice(start, end + 1));
    if (typeof parsed?.utterance !== 'string') return null;
    const factIds = Array.isArray(parsed.factIds)
      ? parsed.factIds.filter((x: unknown): x is string => typeof x === 'string')
      : [];
    return { utterance: parsed.utterance.trim(), factIds };
  } catch {
    return null;
  }
}

/** The secret fact a player line touches, if any. */
function touchedSecret(pkg: ScenePackage, line: string): Fact | undefined {
  return pkg.facts.find(f => f.tier === 'secret' && f.telltales.some(t => containsPhrase(line, t)));
}

/** Does this reply tell a guarded fact, by claim or by its telltales? */
function tellsGuarded(facts: readonly Fact[], claimed: readonly string[], text: string): boolean {
  return facts.some(
    f =>
      f.tier === 'guarded' &&
      (claimed.includes(f.id) || f.telltales.some(t => containsPhrase(text, t)))
  );
}

function dispositionToward(
  state: DialogState,
  npc: VoicedNpc,
  character: CharacterKey,
  deps: DialogDeps
): number {
  const known = state.dispositions.get(pairKey(npc.key, character));
  if (known !== undefined) return known;
  const pc = deps.characters.get(character);
  return pc
    ? startingDisposition(npc, pc.traits, deps.policies.disposition)
    : deps.policies.disposition.neutral;
}

// Flow

async function askModel(
  deps: DialogDeps,
  messages: Parameters<LanguageModel['complete']>[0]
): Promise<ModelResult> {
  const abort = new AbortController();
  const answer = deps.model.complete(messages, abort.signal).then(
    text => ({ kind: 'ok' as const, text }),
    () => ({ kind: 'failed' as const })
  );
  const timeout = deps.clock
    .after(deps.params.responseTimeCeiling)
    .then(() => ({ kind: 'timeout' as const }));
  const result = await Promise.race([answer, timeout]);
  if (result.kind === 'timeout') abort.abort();
  return result;
}

async function postDeflection(
  deps: DialogDeps,
  npc: VoicedNpc,
  character: CharacterKey,
  deflection?: string
): Promise<LineOutcome> {
  const state = deps.state.get();
  const used = state.deflectionsUsed.get(npc.key) ?? 0;
  const text = deflection ?? npc.deflections[used % Math.max(npc.deflections.length, 1)] ?? '';
  // Take the turn before posting, so a concurrent deflection picks the next one.
  deps.state.set({
    ...state,
    deflectionsUsed: new Map(state.deflectionsUsed).set(npc.key, used + 1),
  });
  const id = await deps.table.postPublic(npc.key, text);
  const after = deps.state.get();
  deps.state.set({ ...after, aiLines: new Set(after.aiLines).add(id) });
  return { kind: 'deflection', npc: npc.key, text };
}

function remember(
  state: DialogState,
  npc: NpcKey,
  character: CharacterKey,
  exchange: Exchange,
  turns: number
): DialogState {
  const key = pairKey(npc, character);
  const memory = [...(state.memory.get(key) ?? []), exchange].slice(-Math.max(turns, 0));
  return { ...state, memory: new Map(state.memory).set(key, memory) };
}

// Entry points

/** Answer one player line: a checked, in-character reply from the addressed NPC, a deflection, or nothing. */
export async function handlePlayerLine(line: PlayerLine, deps: DialogDeps): Promise<LineOutcome> {
  const pkg = await deps.source.load();
  const npcKey = addressedNpc(pkg, line);
  const npc = pkg.voicedNpcs.find(n => n.key === npcKey);
  if (!npc) return null;

  const secret = touchedSecret(pkg, line.text);
  if (secret)
    await deps.table.notifyGm({
      kind: 'escalation',
      npc: npc.key,
      character: line.character,
      fact: secret.id,
      line: line.text,
    });

  let state = deps.state.get();
  const npcState = state.npcStates.get(npc.key) ?? 'speaking';
  if (npcState === 'silenced') return null;
  if (npcState === 'taken-back') {
    await deps.table.notifyGm({
      kind: 'taken-back-addressed',
      npc: npc.key,
      character: line.character,
      line: line.text,
    });
    return null;
  }

  const key = pairKey(npc.key, line.character);
  const disposition = dispositionToward(state, npc, line.character, deps);
  state = {
    ...state,
    dispositions: new Map(state.dispositions).set(key, disposition),
    lastAddressedAt: new Map(state.lastAddressedAt).set(npc.key, deps.clock.now()),
  };
  deps.state.set(state);

  const facts = tellableFacts(pkg, {
    speaker: npc.key,
    character: line.character,
    unlocks: state.checks.unlocks,
  });
  const hintIds = state.hints.get(key) ?? [];
  const messages = buildPrompt({
    pkg,
    npc,
    characterName: deps.characters.get(line.character)?.name ?? line.character,
    facts,
    hints: pkg.facts.filter(f => hintIds.includes(f.id) && f.hint).map(f => f.hint as string),
    rumours: pkg.rumours.filter(r => r.spreadBy.includes(npc.key)),
    disposition,
    memory: state.memory.get(key) ?? [],
    line: line.text,
    replyLengthCeiling: deps.params.replyLengthCeiling,
  });

  const generation = state.generation.get(npc.key) ?? 0;
  const result = await askModel(deps, messages);

  // The GM may have silenced or taken back the NPC while it waited; check before every post.
  const stillSpeaking = () => {
    const s = deps.state.get();
    return (
      (s.npcStates.get(npc.key) ?? 'speaking') === 'speaking' &&
      (s.generation.get(npc.key) ?? 0) === generation
    );
  };
  if (!stillSpeaking()) return null;
  const now = deps.state.get();

  const parsed = result.kind === 'ok' ? parseModelReply(result.text) : null;
  if (!parsed) {
    await deps.table.notifyGm({ kind: 'ai-unavailable', npc: npc.key, character: line.character });
    return stillSpeaking() ? postDeflection(deps, npc, line.character) : null;
  }

  const verdict = checkReply({
    pkg,
    speaker: npc.key,
    character: line.character,
    unlocks: now.checks.unlocks,
    reply: { text: parsed.utterance, factIds: parsed.factIds },
    playerCharacterNames: deps.characters.all().map(p => p.name),
    replyLengthCeiling: deps.params.replyLengthCeiling,
    deflectionIndex: now.deflectionsUsed.get(npc.key) ?? 0,
  });
  if (!verdict.pass) {
    await deps.table.notifyGm({
      kind: 'replaced',
      npc: npc.key,
      character: line.character,
      rule: verdict.rule,
    });
    return stillSpeaking() ? postDeflection(deps, npc, line.character, verdict.deflection) : null;
  }

  const id = tellsGuarded(facts, parsed.factIds, parsed.utterance)
    ? await deps.table.postPrivate(npc.key, parsed.utterance, line.character)
    : await deps.table.postPublic(npc.key, parsed.utterance);

  const after = remember(
    deps.state.get(),
    npc.key,
    line.character,
    { character: line.character, said: line.text, replied: parsed.utterance },
    deps.params.memoryTurns
  );
  // Clear only the hints this reply was shown; one added while it was written waits for the next.
  const unshown = (after.hints.get(key) ?? []).filter(h => !hintIds.includes(h));
  deps.state.set({
    ...after,
    aiLines: new Set(after.aiLines).add(id),
    hints: new Map(after.hints).set(key, unshown),
  });
  return { kind: 'reply', npc: npc.key, text: parsed.utterance };
}
