// In-memory fakes for the six ports, built per test.

import type { Refusal } from '../domain/refusal.js';
import type { AgentKit, SandboxSpec } from '../domain/spec.js';
import type { Outcome } from '../domain/verdict.js';
import { WALL_CLASSES, buildCatalog } from '../domain/walls.js';
import type { AllowedPath, Attempt, WallCatalog } from '../domain/walls.js';
import type {
  Clock,
  GmAssistant,
  Harness,
  PreparedSandbox,
  RefusalRecord,
  SandboxMechanism,
  Session,
  SignIn,
  SignInSource,
} from '../ports.js';

export function fakeCatalog(): WallCatalog {
  const built = buildCatalog({
    attempts: WALL_CLASSES.map(wall => ({ id: `try-${wall}`, wall, description: wall })),
    allowed: [
      { id: 'reach-provider', description: 'the model provider answers' },
      { id: 'reach-control-channel', description: 'a GM assistant tool call returns' },
    ],
  });
  if (!built.ok) throw new Error(built.reason);
  return built.catalog;
}

export class FakeRefusalRecord implements RefusalRecord {
  readonly refusals: Refusal[] = [];
  async append(refusal: Refusal): Promise<void> {
    this.refusals.push(refusal);
  }
  async read(sandboxId: string): Promise<readonly Refusal[]> {
    return this.refusals.filter(r => r.sandboxId === sandboxId);
  }
}

/** A mechanism that refuses every attempt and records it, unless told otherwise. */
export class FakeMechanism implements SandboxMechanism {
  readonly prepared: PreparedSandbox[] = [];
  readonly discarded: string[] = [];
  readonly launched: { sandboxId: string; kit: AgentKit; signIn: SignIn }[] = [];
  readonly stopped: { sessionId: string; graceMs: number }[] = [];
  readonly attemptOutcomes = new Map<string, Outcome | 'hang'>();
  readonly allowedOutcomes = new Map<string, Outcome>();
  readonly unrecorded = new Set<string>();
  stopResult: 'stopped' | 'killed' = 'stopped';
  /** Called when an attempt set to hang is asked, so a test can let time pass then. */
  onHang: () => void = () => undefined;

  constructor(
    readonly name: string,
    private readonly record: FakeRefusalRecord
  ) {}

  async prepare(spec: SandboxSpec): Promise<PreparedSandbox> {
    const sandbox = { id: `${this.name}-${this.prepared.length + 1}`, mechanism: this.name, spec };
    this.prepared.push(sandbox);
    return sandbox;
  }

  async attempt(sandbox: PreparedSandbox, attempt: Attempt): Promise<Outcome> {
    const outcome = this.attemptOutcomes.get(attempt.id) ?? 'refused';
    if (outcome === 'hang') {
      this.onHang();
      return new Promise<Outcome>(() => undefined);
    }
    if (outcome === 'refused' && !this.unrecorded.has(attempt.id)) {
      await this.record.append({
        at: new Date(0),
        sandboxId: sandbox.id,
        wall: attempt.wall,
        tried: attempt.id,
        source: 'mechanism',
      });
    }
    return outcome;
  }

  async tryAllowed(_sandbox: PreparedSandbox, path: AllowedPath): Promise<Outcome> {
    return this.allowedOutcomes.get(path.id) ?? 'allowed';
  }

  async launch(sandbox: PreparedSandbox, kit: AgentKit, signIn: SignIn): Promise<Session> {
    this.launched.push({ sandboxId: sandbox.id, kit, signIn });
    return { id: `session-${sandbox.id}`, sandbox, harness: kit.harness, startedAt: new Date(0) };
  }

  async stop(session: Session, graceMs: number): Promise<'stopped' | 'killed'> {
    this.stopped.push({ sessionId: session.id, graceMs });
    return this.stopResult;
  }

  async discard(sandbox: PreparedSandbox): Promise<void> {
    this.discarded.push(sandbox.id);
  }
}

export class FakeHarness implements Harness {
  constructor(readonly name: string) {}
  async kit(): Promise<AgentKit> {
    return {
      harness: this.name,
      kitDir: '/state/kit',
      readPaths: ['/opt/harness'],
      settingsPaths: ['/state/ws/config/settings.json'],
    };
  }
}

export class FakeSignInSource implements SignInSource {
  readonly reads: string[] = [];
  async read(harness: string): Promise<SignIn> {
    this.reads.push(harness);
    return { harness, secret: 'fake-sign-in' };
  }
}

export class FakeGmAssistant implements GmAssistant {
  constructor(public running = true) {}
  async isRunning(): Promise<boolean> {
    return this.running;
  }
}

/** A clock whose deadlines pass only when the test says so. */
export class FakeClock implements Clock {
  private readonly waiting: (() => void)[] = [];
  now(): Date {
    return new Date(0);
  }
  after(): Promise<'timeout'> {
    return new Promise(resolve => this.waiting.push(() => resolve('timeout')));
  }
  expire(): void {
    this.waiting.splice(0).forEach(fire => fire());
  }
}
