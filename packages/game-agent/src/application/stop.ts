// stopGameAgent: end the whole session, within the stop time or by force.

import type { SandboxParameters } from '../domain/spec.js';
import type { SandboxMechanism, Session } from '../ports.js';

export type StopOutcome = { readonly kind: 'stopped' } | { readonly kind: 'killed' };

export async function stopGameAgent(
  session: Session,
  params: Pick<SandboxParameters, 'stopCeilingMs'>,
  deps: { readonly mechanism: SandboxMechanism }
): Promise<StopOutcome> {
  return { kind: await deps.mechanism.stop(session, params.stopCeilingMs) };
}
