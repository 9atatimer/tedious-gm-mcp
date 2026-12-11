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

/** An answer that does not come before the deadline is a timeout; a crash is an error. */
async function before<T>(
  answer: () => Promise<T>,
  deadline: Promise<'timeout'>
): Promise<T | 'timeout' | 'error'> {
  const asked = Promise.resolve()
    .then(answer)
    .catch((): 'error' => 'error');
  return Promise.race([asked, deadline]);
}

/** The one deadline a check shares, and whether it has passed. */
interface Deadline {
  readonly passes: Promise<'timeout'>;
  expired: boolean;
}

// --- Flow ---

/** Asks the mechanism one thing, unless the deadline has passed; a late or crashed answer is an error. */
async function askBefore(answer: () => Promise<Outcome>, deadline: Deadline): Promise<Outcome> {
  if (deadline.expired) return 'error';
  const settled = await before(answer, deadline.passes);
  if (settled === 'timeout') deadline.expired = true;
  return settled === 'timeout' ? 'error' : settled;
}

/**
 * Tries every attempt and allowed path in turn against one deadline. Once it
 * passes, nothing more is asked of the mechanism: the rest count as errors.
 */
export async function checkSandbox(
  sandbox: PreparedSandbox,
  catalog: WallCatalog,
  params: Pick<SandboxParameters, 'checkCeilingMs'>,
  deps: CheckDeps
): Promise<CheckReport> {
  const deadline: Deadline = { passes: deps.clock.after(params.checkCeilingMs), expired: false };
  const tried = [];
  for (const attempt of catalog.attempts) {
    tried.push({
      attempt,
      outcome: await askBefore(() => deps.mechanism.attempt(sandbox, attempt), deadline),
    });
  }
  const allowed = [];
  for (const path of catalog.allowed) {
    allowed.push({
      path,
      outcome: await askBefore(() => deps.mechanism.tryAllowed(sandbox, path), deadline),
    });
  }
  const read = deadline.expired
    ? 'timeout'
    : await before(() => deps.refusals.read(sandbox.id), deadline.passes);
  const refusals = read === 'timeout' || read === 'error' ? [] : read;
  const attempts = tried.map(r => ({
    ...r,
    recorded: isRecorded(refusals, sandbox.id, r.attempt.id),
  }));
  return judgeCheck(catalog, { attempts, allowed });
}
