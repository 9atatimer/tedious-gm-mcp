/**
 * Ambient lines (DESIGN.npc-dialog.md, "Ambient lines"): which prepared line,
 * if any, may be posted now. Pure domain.
 */

import type { AmbientLine, NpcKey, ScenePackage } from './scene.js';

export interface AmbientState {
  readonly running: boolean;
  readonly npcStates: ReadonlyMap<NpcKey, string>;
  readonly lastAddressedAt: ReadonlyMap<NpcKey, number>;
  /** Where the rotation through the package's ambient lines resumes. */
  readonly ambientPosted: number;
}

/** The next ambient line and the rotation's new position, or null when none may be posted. */
export function nextAmbient(
  pkg: ScenePackage,
  state: AmbientState,
  now: number,
  conversationWindow: number
): { line: AmbientLine; cursor: number } | null {
  const n = pkg.ambient.length;
  if (!state.running || n === 0) return null;
  for (let i = 0; i < n; i++) {
    const index = (state.ambientPosted + i) % n;
    const line = pkg.ambient[index] as AmbientLine;
    const quiet = (state.npcStates.get(line.npc) ?? 'speaking') === 'speaking';
    const last = state.lastAddressedAt.get(line.npc);
    const talking = last !== undefined && now - last < conversationWindow;
    if (quiet && !talking) return { line, cursor: index + 1 };
  }
  return null;
}
