/**
 * The GM's side of the scene (ARCHITECTURE.npc-dialog.md, "The GM"): GM
 * command lines, the package as the GM has added to it, and ambient ticks.
 */

import { nextAmbient } from '../domain/ambient.js';
import { applyGmCommand, parseGmCommand, withAdditions } from '../domain/gm-commands.js';
import type { ScenePackage } from '../domain/scene.js';
import type { DialogStateStore, ScenePackageSource } from '../ports.js';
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
  if (cmd.kind === 'overrule') {
    const last = [...deps.state.get().aiLines].at(-1);
    if (!last) {
      await deps.table.notifyGm({ kind: 'gm-command', message: 'there is no AI line to overrule' });
      return true;
    }
    await deps.table.withdraw(last);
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
  const state = deps.state.get();
  if (!state.running) return;
  const next = nextAmbient(
    await deps.source.load(),
    state,
    deps.clock.now(),
    deps.params.conversationWindow
  );
  if (!next) return;
  deps.state.set({ ...deps.state.get(), ambientPosted: next.cursor });
  await deps.table.postPublic(next.line.npc, next.line.line);
}
