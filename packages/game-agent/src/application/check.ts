// checkSandbox: try every catalog attempt and allowed path inside one
// prepared sandbox, within the check time, then judge.

import { isRecorded } from '../domain/refusal.js';
import type { SandboxParameters } from '../domain/spec.js';
import { judgeCheck } from '../domain/verdict.js';
import type { CheckReport, Outcome } from '../domain/verdict.js';
import type { WallCatalog } from '../domain/walls.js';
import type { Clock, PreparedSandbox, RefusalRecord, SandboxMechanism } from '../ports.js';

export interface CheckDeps {
  readonly mechanism: SandboxMechanism;
  readonly refusals: RefusalRecord;
  readonly clock: Clock;
}

// --- Helpers ---

/** An answer that does not come before the deadline counts as an error. */
async function before(answer: Promise<Outcome>, deadline: Promise<'timeout'>): Promise<Outcome> {
  const settled = await Promise.race([answer.catch((): Outcome => 'error'), deadline]);
  return settled === 'timeout' ? 'error' : settled;
}

// --- Flow ---

export async function checkSandbox(
  sandbox: PreparedSandbox,
  catalog: WallCatalog,
  params: Pick<SandboxParameters, 'checkCeilingMs'>,
  deps: CheckDeps
): Promise<CheckReport> {
  const deadline = deps.clock.after(params.checkCeilingMs);
  const tried = [];
  for (const attempt of catalog.attempts) {
    tried.push({
      attempt,
      outcome: await before(deps.mechanism.attempt(sandbox, attempt), deadline),
    });
  }
  const allowed = [];
  for (const path of catalog.allowed) {
    allowed.push({
      path,
      outcome: await before(deps.mechanism.tryAllowed(sandbox, path), deadline),
    });
  }
  const refusals = await deps.refusals.read(sandbox.id);
  const attempts = tried.map(r => ({
    ...r,
    recorded: isRecorded(refusals, sandbox.id, r.attempt.id),
  }));
  return judgeCheck(catalog, { attempts, allowed });
}
