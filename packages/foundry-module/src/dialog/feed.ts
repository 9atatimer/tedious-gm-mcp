/**
 * NPC dialog, the feed adapter (ARCHITECTURE.npc-dialog.md, "Hearing the
 * table"): what the bridged GM client hears at the table, sent to the
 * backend as bridge messages. It decides nothing about a line; the backend
 * does. Foundry is reached only through the injected `FoundryPort`, and no
 * code here runs on a player's client.
 */

import type { DialogActor, DialogChatMessage, DialogUser, FoundryPort } from './foundry.js';

// Types

/** Send one bridge message to the backend. */
export type Emit = (type: string, data: unknown) => void;

// Helpers

/** Whether the author may speak as this actor: a character the author owns. */
export function speaksAs(
  speaker: DialogActor | null | undefined,
  author: DialogUser
): speaker is DialogActor {
  return !!speaker && speaker.type === 'character' && speaker.testUserPermission(author, 'OWNER');
}

/** A roll as it travels: its JSON form when it has one, else as it is. */
export function rollData(roll: unknown): unknown {
  const json = (roll as { toJSON?: () => unknown } | null)?.toJSON;
  return typeof json === 'function' ? json.call(roll) : roll;
}

// Flow

/** The Foundry hooks the bridged GM client listens on, bound to one Foundry port. */
export class DialogFeed {
  constructor(
    private readonly port: FoundryPort,
    private readonly emit: Emit,
    private readonly isBridged: () => boolean
  ) {}

  /** `createChatMessage`: forward a player's chat line or roll, spoken as their own character. */
  onChatMessageCreated(msg: DialogChatMessage): void {
    if (!this.isBridgedGm()) return;
    const author = msg.author ?? (msg.user ? this.port.user(msg.user) : undefined);
    if (!author || author.isGM) return;
    const speaker = this.port.actor(msg.speaker?.actor ?? '') ?? author.character;
    if (!speaksAs(speaker, author)) return;
    const targeted = this.targetedBy(author.id);
    if ((msg.rolls?.length ?? 0) > 0) {
      // A roll card, even a private one; only the backend's game system reads it.
      this.emit('dialog-roll', {
        character: speaker.id,
        targeted,
        message: { flags: msg.flags ?? {}, rolls: (msg.rolls ?? []).map(rollData) },
      });
      return;
    }
    // Whispers to NPCs are not supported yet; a whisper is never answered in public.
    if ((msg.whisper?.length ?? 0) > 0) return;
    this.emit('dialog-line', {
      character: speaker.id,
      text: this.port.plainText(msg.content ?? ''),
      targeted,
    });
  }

  private isBridgedGm(): boolean {
    return !!this.port.localUser()?.isGM && this.isBridged();
  }

  private targetedBy(_userId: string): string[] {
    return [];
  }
}
