/**
 * In-memory fakes for the dialog ports, for tests only.
 */

import type { CharacterKey } from '../domain/knowledge.js';
import type { NpcKey, ScenePackage } from '../domain/scene.js';
import type {
  Clock,
  GmNotice,
  LanguageModel,
  LineId,
  ModelMessage,
  PlayerCharacter,
  PlayerCharacters,
  ScenePackageSource,
  TableGateway,
} from '../ports.js';

export interface PostedLine {
  readonly id: LineId;
  readonly npc: NpcKey;
  readonly text: string;
  /** Who may read it: 'everyone', or the one character it was told to. */
  readonly readableBy: 'everyone' | CharacterKey;
}

/** Records every line and notice; never talks to Foundry. */
export class FakeTable implements TableGateway {
  readonly lines: PostedLine[] = [];
  readonly notices: GmNotice[] = [];
  readonly withdrawn: LineId[] = [];
  private next = 0;

  async postPublic(npc: NpcKey, text: string): Promise<LineId> {
    const id = `line-${++this.next}`;
    this.lines.push({ id, npc, text, readableBy: 'everyone' });
    return id;
  }

  async postPrivate(npc: NpcKey, text: string, to: CharacterKey): Promise<LineId> {
    const id = `line-${++this.next}`;
    this.lines.push({ id, npc, text, readableBy: to });
    return id;
  }

  async notifyGm(notice: GmNotice): Promise<void> {
    this.notices.push(notice);
  }

  /** A private line cannot be withdrawn: it lives only on its reader's screen. */
  async withdraw(line: LineId): Promise<boolean> {
    if (this.lines.find(l => l.id === line)?.readableBy !== 'everyone') return false;
    this.withdrawn.push(line);
    return true;
  }
}

/** A model whose answers the test scripts; `hold()` makes the next call wait until released. */
export class FakeModel implements LanguageModel {
  readonly prompts: (readonly ModelMessage[])[] = [];
  private readonly answers: string[] = [];
  private held: ((answer: string) => void) | null = null;
  private holdNext = false;

  answer(...replies: string[]): this {
    this.answers.push(...replies);
    return this;
  }

  hold(): this {
    this.holdNext = true;
    return this;
  }

  release(answer: string): void {
    this.held?.(answer);
    this.held = null;
  }

  async complete(messages: readonly ModelMessage[]): Promise<string> {
    this.prompts.push(messages);
    if (this.holdNext) {
      this.holdNext = false;
      return new Promise(resolve => {
        this.held = resolve;
      });
    }
    return this.answers.shift() ?? '';
  }

  /** Everything the model was shown, as one string. */
  everythingShown(): string {
    return this.prompts
      .flat()
      .map(m => m.content)
      .join('\n');
  }
}

/** A clock that moves only when the test advances it. */
export class FakeClock implements Clock {
  private t = 0;
  private timers: { at: number; fire: () => void }[] = [];

  now(): number {
    return this.t;
  }

  after(ms: number): Promise<void> {
    return new Promise(resolve => {
      this.timers.push({ at: this.t + ms, fire: resolve });
    });
  }

  advance(ms: number): void {
    this.t += ms;
    const due = this.timers.filter(x => x.at <= this.t);
    this.timers = this.timers.filter(x => x.at > this.t);
    due.forEach(x => x.fire());
  }
}

export class FixedPackage implements ScenePackageSource {
  constructor(private readonly pkg: ScenePackage) {}
  async load(): Promise<ScenePackage> {
    return this.pkg;
  }
}

export class FixedCharacters implements PlayerCharacters {
  constructor(private readonly pcs: readonly PlayerCharacter[]) {}
  get(character: CharacterKey): PlayerCharacter | undefined {
    return this.pcs.find(p => p.key === character);
  }
  all(): readonly PlayerCharacter[] {
    return this.pcs;
  }
}

/** Let pending promise callbacks run. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}
