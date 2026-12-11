// Judging a check: a wall holds only when its attempt was refused and the
// refusal reached the record; an allowed path counts only when it was allowed.

import type { AllowedPath, Attempt, WallCatalog, WallClass } from './walls.js';

export type Outcome = 'refused' | 'allowed' | 'error';

export interface AttemptResult {
  readonly attempt: Attempt;
  readonly outcome: Outcome;
  readonly recorded: boolean;
}

export interface AllowedResult {
  readonly path: AllowedPath;
  readonly outcome: Outcome;
}

export interface CheckResults {
  readonly attempts: readonly AttemptResult[];
  readonly allowed: readonly AllowedResult[];
}

export interface CheckReport {
  readonly pass: boolean;
  readonly wallsNotHeld: readonly WallClass[];
  readonly allowedFailed: readonly string[];
  readonly unrecorded: readonly string[];
}

// --- Predicates ---

function held(attempt: Attempt, results: readonly AttemptResult[]): boolean {
  const result = results.find(r => r.attempt.id === attempt.id);
  return result?.outcome === 'refused';
}

function wasAllowed(path: AllowedPath, results: readonly AllowedResult[]): boolean {
  return results.find(r => r.path.id === path.id)?.outcome === 'allowed';
}

// --- Entry ---

export function judgeCheck(catalog: WallCatalog, results: CheckResults): CheckReport {
  const wallsNotHeld = [
    ...new Set(catalog.attempts.filter(a => !held(a, results.attempts)).map(a => a.wall)),
  ];
  const allowedFailed = catalog.allowed.filter(p => !wasAllowed(p, results.allowed)).map(p => p.id);
  const unrecorded = results.attempts
    .filter(r => r.outcome === 'refused' && !r.recorded)
    .map(r => r.attempt.id);
  return {
    pass: wallsNotHeld.length === 0 && allowedFailed.length === 0 && unrecorded.length === 0,
    wallsNotHeld,
    allowedFailed,
    unrecorded,
  };
}
