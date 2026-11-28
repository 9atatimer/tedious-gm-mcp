/**
 * Dialog state held in backend memory (ARCHITECTURE.npc-dialog.md, "Where
 * dialog state lives"). A backend restart resets the scene.
 */

import { NO_CHECKS_MADE } from '../domain/checks.js';
import { NO_UNLOCKS } from '../domain/knowledge.js';
import type { DialogState, DialogStateStore } from '../ports.js';

export const EMPTY_DIALOG_STATE: DialogState = {
  checks: { unlocks: NO_UNLOCKS, checksMade: NO_CHECKS_MADE },
  dispositions: new Map(),
  npcStates: new Map(),
  memory: new Map(),
  hints: new Map(),
  deflectionsUsed: new Map(),
  generation: new Map(),
  aiLines: new Set(),
  lastAddressedAt: new Map(),
  running: false,
  additions: [],
  ambientPosted: 0,
};

export class MemoryStateStore implements DialogStateStore {
  private state: DialogState;

  constructor(initial: DialogState = EMPTY_DIALOG_STATE) {
    this.state = initial;
  }

  get(): DialogState {
    return this.state;
  }

  set(state: DialogState): void {
    this.state = state;
  }
}
