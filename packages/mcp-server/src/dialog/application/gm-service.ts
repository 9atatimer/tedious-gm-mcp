/**
 * The GM's side of the scene (ARCHITECTURE.npc-dialog.md, "The GM"): GM
 * command lines, the package as the GM has added to it, and ambient ticks.
 */

import { nextAmbient } from '../domain/ambient.js';
import { dispositionLabel } from '../domain/prompt.js';
import { applyGmCommand, parseGmCommand, withAdditions } from '../domain/gm-commands.js';
import type { ScenePackage } from '../domain/scene.js';
import type {
  DialogState,
  DialogStateStore,
  PlayerCharacters,
  ScenePackageSource,
} from '../ports.js';
import type { DialogDeps } from './dialog-service.js';

/** The scene package with the GM's additions from the current state. */
export function gmAugmentedSource(
  source: ScenePackageSource,
  state: DialogStateStore
): ScenePackageSource {
  return {
    load: async (): Promise<ScenePackage> =>
      withAdditions(await source.load(), state.get().additions),
  };
}

/** What the GM can read at any time: NPC states, dispositions and unlocks. */
function statusText(state: DialogState, pkg: ScenePackage, characters: PlayerCharacters): string {
  const npcName = (key: string) => pkg.voicedNpcs.find(n => n.key === key)?.name ?? key;
  const pcName = (key: string) => characters.get(key)?.name ?? key;
  const states = [...state.npcStates]
    .filter(([, s]) => s !== 'speaking')
    .map(([npc, s]) => `${npcName(npc)}: ${s}`);
  const dispositions = [...state.dispositions].map(([pair, d]) => {
    const [npc = '', pc = ''] = pair.split('|');
    return `${npcName(npc)} -> ${pcName(pc)}: ${dispositionLabel(d)} (${d})`;
  });
  const unlocks = [...state.checks.unlocks].map(k => {
    const [pc = '', fact = ''] = k.split('\u0000');
    return `${pcName(pc)}: ${fact}`;
  });
  const part = (title: string, items: string[]) =>
    `${title}: ${items.length > 0 ? items.join('; ') : 'none'}`;
  return [
    state.running ? 'scene running' : 'scene stopped',
    part('NPCs held', states),
    part('dispositions', dispositions),
    part('unlocked', unlocks),
  ].join(' | ');
}

/** Apply a GM chat line. False when it is not an `!npc` command. */
export async function handleGmLine(
  text: string,
  deps: Pick<DialogDeps, 'source' | 'state' | 'table' | 'characters'>
): Promise<boolean> {
  const cmd = parseGmCommand(text, await deps.source.load(), deps.characters.all());
  if (!cmd) return false;
  if (cmd.kind === 'error') {
    await deps.table.notifyGm({ kind: 'gm-command', message: cmd.message });
    return true;
  }
  if (cmd.kind === 'status') {
    await deps.table.notifyGm({
      kind: 'gm-command',
      message: statusText(deps.state.get(), await deps.source.load(), deps.characters),
    });
    return true;
  }
  if (cmd.kind === 'overrule') {
    const last = [...deps.state.get().aiLines].at(-1);
    if (!last) {
      await deps.table.notifyGm({ kind: 'gm-command', message: 'there is no AI line to overrule' });
      return true;
    }
    const withdrawn = await deps.table.withdraw(last);
    if (!withdrawn) {
      await deps.table.notifyGm({
        kind: 'gm-command',
        message:
          "the last AI line was private and stays on its reader's screen; use !npc relock <pc> <fact> to stop the NPC repeating it",
      });
    }
    const now = deps.state.get();
    const aiLines = new Set(now.aiLines);
    aiLines.delete(last);
    deps.state.set({ ...now, aiLines });
    return true;
  }
  deps.state.set(applyGmCommand(deps.state.get(), cmd));
  return true;
}

/** Post at most one ambient line. */
export async function tickAmbient(
  deps: Pick<DialogDeps, 'source' | 'state' | 'table' | 'clock' | 'params'>
): Promise<void> {
  if (!deps.state.get().running) return;
  const pkg = await deps.source.load();
  // Decide from the state as it is now: the GM or a player may have acted during the load.
  const state = deps.state.get();
  if (!state.running) return;
  const next = nextAmbient(pkg, state, deps.clock.now(), deps.params.conversationWindow);
  if (!next) return;
  deps.state.set({ ...deps.state.get(), ambientPosted: next.cursor });
  await deps.table.postPublic(next.line.npc, next.line.line);
}
