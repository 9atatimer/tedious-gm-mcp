/**
 * The GM's side of the scene (ARCHITECTURE.npc-dialog.md, "The GM"): GM
 * command lines, the package as the GM has added to it, and ambient ticks.
 */

import { nextAmbient } from '../domain/ambient.js';
import { type GmView, gmView, unloadedView } from '../domain/gm-view.js';
import { type Names, type NoticeDescription, describeNotice } from '../domain/notices.js';
import { dispositionLabel } from '../domain/prompt.js';
import { applyGmCommand, parseGmCommand, withAdditions } from '../domain/gm-commands.js';
import type { ScenePackage } from '../domain/scene.js';
import type {
  DialogState,
  DialogStateStore,
  GmNotice,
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

function npcName(pkg: ScenePackage, key: string): string {
  return pkg.voicedNpcs.find(n => n.key === key)?.name ?? key;
}

function pcName(characters: PlayerCharacters, key: string): string {
  return characters.get(key)?.name ?? key;
}

/** The names a GM notice uses: NPCs by their scene names, characters by theirs. */
export function noticeNames(pkg: ScenePackage, characters: PlayerCharacters): Names {
  return { npc: key => npcName(pkg, key), character: key => pcName(characters, key) };
}

/**
 * The names to word a notice with: from the scene when it loads, else each
 * NPC by its raw key. Never throws.
 */
async function namesNow(scene: ScenePackageSource, characters: PlayerCharacters): Promise<Names> {
  try {
    return noticeNames(await scene.load(), characters);
  } catch {
    return { npc: key => key, character: key => pcName(characters, key) };
  }
}

async function wordNotice(
  notice: GmNotice,
  scene: ScenePackageSource,
  characters: PlayerCharacters
): Promise<NoticeDescription> {
  return describeNotice(notice, await namesNow(scene, characters));
}

/**
 * Words a GM notice with the names in the current scene and at the table.
 * Each notice is worded once, however many sinks ask; a scene that cannot be
 * loaded words it with raw keys, so the notice is never lost.
 */
export function noticeDescriber(
  scene: ScenePackageSource,
  characters: PlayerCharacters
): (notice: GmNotice) => Promise<NoticeDescription> {
  const worded = new WeakMap<GmNotice, Promise<NoticeDescription>>();
  return notice => {
    const words = worded.get(notice) ?? wordNotice(notice, scene, characters);
    worded.set(notice, words);
    return words;
  };
}

/** One titled part of the status line. */
function statusPart(title: string, items: readonly string[]): string {
  return `${title}: ${items.length > 0 ? items.join('; ') : 'none'}`;
}

/** What the GM can read at any time: NPC states, dispositions and unlocks. */
function statusText(state: DialogState, pkg: ScenePackage, characters: PlayerCharacters): string {
  const states = [...state.npcStates]
    .filter(([, s]) => s !== 'speaking')
    .map(([npc, s]) => `${npcName(pkg, npc)}: ${s}`);
  const dispositions = [...state.dispositions].map(([pair, d]) => {
    const [npc = '', pc = ''] = pair.split('|');
    return `${npcName(pkg, npc)} -> ${pcName(characters, pc)}: ${dispositionLabel(d)} (${d})`;
  });
  const unlocks = [...state.checks.unlocks].map(k => {
    const [pc = '', fact = ''] = k.split('\u0000');
    return `${pcName(characters, pc)}: ${fact}`;
  });
  return [
    state.running ? 'scene running' : 'scene stopped',
    statusPart('NPCs held', states),
    statusPart('dispositions', dispositions),
    statusPart('unlocked', unlocks),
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

/**
 * What the GM console shows: the scene as it stands, by name. When the scene
 * package cannot be loaded, an empty view that says why; it never throws for that.
 */
export async function gmSnapshot(
  deps: Pick<DialogDeps, 'source' | 'state' | 'characters'>
): Promise<GmView> {
  let pkg: ScenePackage;
  try {
    pkg = await deps.source.load();
  } catch (error) {
    const problem = error instanceof Error ? error.message : String(error);
    return unloadedView(deps.state.get().running, problem);
  }
  return gmView(deps.state.get(), pkg, noticeNames(pkg, deps.characters));
}
