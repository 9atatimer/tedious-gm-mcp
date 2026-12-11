// startGameAgent: the only path that launches the game agent, and only into
// a sandbox whose check passed. No outcome runs it unconfined.

import { buildSpec } from '../domain/spec.js';
import type { SandboxParameters } from '../domain/spec.js';
import type { CheckReport } from '../domain/verdict.js';
import type { WallCatalog } from '../domain/walls.js';
import type {
  Clock,
  GmAssistant,
  Harness,
  RefusalRecord,
  SandboxMechanism,
  Session,
  SignInSource,
} from '../ports.js';
import { checkSandbox } from './check.js';

/** The mechanism and harness the GM names. */
export interface StartRequest {
  readonly mechanism: string;
  readonly harness: string;
}

export type StartOutcome =
  | { readonly kind: 'started'; readonly session: Session }
  | {
      readonly kind: 'not-offered';
      readonly offered: {
        readonly mechanisms: readonly string[];
        readonly harnesses: readonly string[];
      };
    }
  | { readonly kind: 'gm-assistant-down' }
  | { readonly kind: 'spec-refused'; readonly reason: string }
  | { readonly kind: 'wall-held-not'; readonly report: CheckReport }
  | { readonly kind: 'allowed-path-failed'; readonly report: CheckReport };

export interface StartDeps {
  readonly mechanisms: readonly SandboxMechanism[];
  readonly harnesses: readonly Harness[];
  readonly signIn: SignInSource;
  readonly gmAssistant: GmAssistant;
  readonly refusals: RefusalRecord;
  readonly clock: Clock;
}

// --- Helpers ---

function failedCheck(report: CheckReport): StartOutcome {
  return report.allowedFailed.length > 0 &&
    report.wallsNotHeld.length === 0 &&
    report.unrecorded.length === 0
    ? { kind: 'allowed-path-failed', report }
    : { kind: 'wall-held-not', report };
}

// --- Flow ---

export async function startGameAgent(
  request: StartRequest,
  catalog: WallCatalog,
  params: SandboxParameters,
  deps: StartDeps
): Promise<StartOutcome> {
  const mechanism = deps.mechanisms.find(m => m.name === request.mechanism);
  const harness = deps.harnesses.find(h => h.name === request.harness);
  if (!mechanism || !harness) {
    return {
      kind: 'not-offered',
      offered: {
        mechanisms: deps.mechanisms.map(m => m.name),
        harnesses: deps.harnesses.map(h => h.name),
      },
    };
  }
  if (!(await deps.gmAssistant.isRunning())) return { kind: 'gm-assistant-down' };
  const kit = await harness.kit(params);
  const built = buildSpec(params, kit);
  if (!built.ok) return { kind: 'spec-refused', reason: built.reason };
  const sandbox = await mechanism.prepare(built.spec);
  let session: Session | undefined;
  try {
    const report = await checkSandbox(sandbox, catalog, params, {
      mechanism,
      refusals: deps.refusals,
      clock: deps.clock,
    });
    if (!report.pass) return failedCheck(report);
    const signIn = await deps.signIn.read(harness.name);
    session = await mechanism.launch(sandbox, kit, signIn);
    return { kind: 'started', session };
  } finally {
    // A sandbox no session runs in is never left behind, whatever failed.
    if (!session) await mechanism.discard(sandbox);
  }
}
