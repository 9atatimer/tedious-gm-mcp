// The six ports of ARCHITECTURE.game-agent-sandbox.md, Seams. Owned by the
// core; each speaks only domain values.

import type { Refusal } from './domain/refusal.js';
import type { AgentKit, SandboxParameters, SandboxSpec } from './domain/spec.js';
import type { Outcome } from './domain/verdict.js';
import type { AllowedPath, Attempt } from './domain/walls.js';

/** One sandbox instance, made from one spec, before its session runs. */
export interface PreparedSandbox {
  readonly id: string;
  readonly mechanism: string;
  readonly spec: SandboxSpec;
}

export interface Session {
  readonly id: string;
  readonly sandbox: PreparedSandbox;
  readonly harness: string;
  readonly startedAt: Date;
}

/** The harness's one credential. Never logged, never written. */
export interface SignIn {
  readonly harness: string;
  readonly secret: string;
}

export interface SandboxMechanism {
  readonly name: string;
  prepare(spec: SandboxSpec): Promise<PreparedSandbox>;
  attempt(sandbox: PreparedSandbox, attempt: Attempt): Promise<Outcome>;
  tryAllowed(sandbox: PreparedSandbox, path: AllowedPath): Promise<Outcome>;
  launch(sandbox: PreparedSandbox, kit: AgentKit, signIn: SignIn): Promise<Session>;
  stop(session: Session, graceMs: number): Promise<'stopped' | 'killed'>;
  discard(sandbox: PreparedSandbox): Promise<void>;
}

export interface Harness {
  readonly name: string;
  kit(params: SandboxParameters): Promise<AgentKit>;
}

export interface SignInSource {
  read(harness: string): Promise<SignIn>;
}

export interface GmAssistant {
  isRunning(): Promise<boolean>;
}

export interface RefusalRecord {
  append(refusal: Refusal): Promise<void>;
  read(sandboxId: string): Promise<readonly Refusal[]>;
}

export interface Clock {
  now(): Date;
  /** Resolves once the given time has passed. */
  after(ms: number): Promise<'timeout'>;
}
