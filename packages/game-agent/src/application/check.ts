// checkSandbox: try every catalog attempt and allowed path inside one
// prepared sandbox, within the check time, then judge.

import { isRecorded } from '../domain/refusal.js';
import type { Refusal } from '../domain/refusal.js';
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

/** The one deadline a check shares. Once it has passed, nothing more is asked. */
class CheckDeadline {
  private expired = false;
  private readonly passes: Promise<'timeout'>;

  constructor(passes: Promise<'timeout'>) {
    this.passes = passes;
  }

  /** One answer from the mechanism; a late or crashed one is an error. */
  async ask(answer: () => Promise<Outcome>): Promise<Outcome> {
    if (this.expired) return 'error';
    const settled = await before(answer, this.passes);
    if (settled === 'timeout') this.expired = true;
    return settled === 'timeout' ? 'error' : settled;
  }

  /** The record's refusals, or none if the deadline passes first. */
  async refusals(read: () => Promise<readonly Refusal[]>): Promise<readonly Refusal[]> {
    if (this.expired) return [];
    const settled = await before(read, this.passes);
    return settled === 'timeout' || settled === 'error' ? [] : settled;
  }
}

// --- Flow ---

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
  const deadline = new CheckDeadline(deps.clock.after(params.checkCeilingMs));
  const tried = [];
  for (const attempt of catalog.attempts) {
    tried.push({
      attempt,
      outcome: await deadline.ask(() => deps.mechanism.attempt(sandbox, attempt)),
    });
  }
  const allowed = [];
  for (const path of catalog.allowed) {
    allowed.push({
      path,
      outcome: await deadline.ask(() => deps.mechanism.tryAllowed(sandbox, path)),
    });
  }
  const refusals = await deadline.refusals(() => deps.refusals.read(sandbox.id));
  const attempts = tried.map(r => ({
    ...r,
    recorded: isRecorded(refusals, sandbox.id, r.attempt.id),
  }));
  return judgeCheck(catalog, { attempts, allowed });
}
