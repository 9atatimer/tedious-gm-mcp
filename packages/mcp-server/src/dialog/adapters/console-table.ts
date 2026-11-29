/**
 * A table gateway that also shows every GM notice on the web console. Lines
 * pass straight to the table it wraps.
 */

import type { NoticeDescription } from '../domain/notices.js';
import type { GmNotice, LineId, TableGateway } from '../ports.js';

export class ConsoleTable implements TableGateway {
  private readonly inner: TableGateway;
  private readonly publish: (notice: NoticeDescription) => void;
  private readonly describe: (notice: GmNotice) => NoticeDescription | Promise<NoticeDescription>;

  constructor(
    inner: TableGateway,
    publish: (notice: NoticeDescription) => void,
    describe: (notice: GmNotice) => NoticeDescription | Promise<NoticeDescription>
  ) {
    this.inner = inner;
    this.publish = publish;
    this.describe = describe;
  }

  postPublic(npc: string, text: string): Promise<LineId> {
    return this.inner.postPublic(npc, text);
  }

  postPrivate(npc: string, text: string, to: string): Promise<LineId> {
    return this.inner.postPrivate(npc, text, to);
  }

  withdraw(line: LineId): Promise<boolean> {
    return this.inner.withdraw(line);
  }

  async notifyGm(notice: GmNotice): Promise<void> {
    this.publish(await this.describe(notice));
    await this.inner.notifyGm(notice);
  }
}
