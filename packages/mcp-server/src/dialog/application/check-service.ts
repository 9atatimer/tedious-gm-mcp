/**
 * A check unlocks a guarded fact (ARCHITECTURE.npc-dialog.md, "Use-case
 * surface"): the game system classifies and judges the roll, the domain
 * resolves it, and the state and GM notices follow.
 */

import {
  type CheckState,
  type OutcomeTier,
  type Policies,
  eligibleFacts,
  resolveCheck,
} from '../domain/checks.js';
import { startingDisposition } from '../domain/disposition.js';
import type { CharacterKey } from '../domain/knowledge.js';
import type { FactId, VoicedNpc } from '../domain/scene.js';
import type {
  DialogState,
  DialogStateStore,
  GameSystem,
  PlayerCharacters,
  ScenePackageSource,
  TableGateway,
} from '../ports.js';

export interface CheckDeps {
  readonly game: GameSystem;
  readonly table: TableGateway;
  readonly state: DialogStateStore;
  readonly source: ScenePackageSource;
  readonly characters: PlayerCharacters;
  readonly policies: Policies;
}

function pairKey(npc: string, character: CharacterKey): string {
  return `${npc}|${character}`;
}

function dispositionToward(
  state: DialogState,
  npc: VoicedNpc,
  character: CharacterKey,
  deps: CheckDeps
): number {
  const known = state.dispositions.get(pairKey(npc.key, character));
  if (known !== undefined) return known;
  const pc = deps.characters.get(character);
  return pc
    ? startingDisposition(npc, pc.traits, deps.policies.disposition)
    : deps.policies.disposition.neutral;
}

/** Judge a raw roll as a check. Null when it is not a check against a voiced NPC. */
export async function handleCheck(
  raw: unknown,
  deps: CheckDeps
): Promise<ReadonlyMap<FactId, OutcomeTier> | null> {
  const roll = deps.game.classify(raw);
  if (!roll || roll.npc === null) return null;
  const pkg = await deps.source.load();
  const npc = pkg.voicedNpcs.find(n => n.key === roll.npc);
  if (!npc) return null;

  const check = { character: roll.character, npc: npc.key, approach: roll.approach };
  const margins = new Map<FactId, number | null>(
    eligibleFacts(pkg, check).map(f => [
      f.id,
      f.unlock ? deps.game.judge(roll, f.unlock.difficulty) : null,
    ])
  );
  const before = deps.state.get();
  const key = pairKey(npc.key, roll.character);
  const checkState: CheckState = {
    ...before.checks,
    disposition: dispositionToward(before, npc, roll.character, deps),
  };
  const res = resolveCheck({ pkg, check, margins, state: checkState, policy: deps.policies });

  if (res.judged) {
    const now = deps.state.get();
    const hints = [...new Set([...(now.hints.get(key) ?? []), ...res.hinted])];
    deps.state.set({
      ...now,
      checks: { unlocks: res.state.unlocks, checksMade: res.state.checksMade },
      dispositions: new Map(now.dispositions).set(key, res.state.disposition),
      hints: new Map(now.hints).set(key, hints),
    });
  }
  if (res.judged) {
    // Every judged check is shown to the GM, so a forged or mistaken roll can be relocked.
    await deps.table.notifyGm({
      kind: 'check',
      npc: npc.key,
      character: roll.character,
      approach: roll.approach,
      outcomes: Object.fromEntries(res.tiers),
    });
  }
  if (res.unjudged)
    await deps.table.notifyGm({ kind: 'unjudged-roll', npc: npc.key, character: roll.character });
  return res.tiers;
}
