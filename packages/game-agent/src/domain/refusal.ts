// A refusal: one attempt a wall stopped, from whichever source saw it.

import type { WallClass } from './walls.js';

export interface Refusal {
  readonly at: Date;
  /** The sandbox instance the refusal happened in. */
  readonly sandboxId: string;
  readonly wall: WallClass | 'unknown';
  /** What was tried: an attempt id during a check, the operation during a game. */
  readonly tried: string;
  readonly source: 'mechanism' | 'egress-proxy';
}

/** Whether the record shows a refusal for this attempt in this sandbox. */
export function isRecorded(
  refusals: readonly Refusal[],
  sandboxId: string,
  attemptId: string
): boolean {
  return refusals.some(r => r.sandboxId === sandboxId && r.tried === attemptId);
}
