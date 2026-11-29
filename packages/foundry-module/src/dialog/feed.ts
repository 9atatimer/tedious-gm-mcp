/**
 * NPC dialog, the feed adapter (ARCHITECTURE.npc-dialog.md, "Hearing the
 * table"): what the bridged GM client hears at the table, sent to the
 * backend as bridge messages. It decides nothing about a line; the backend
 * does. Foundry is reached only through the injected `FoundryPort`.
 *
 * One piece runs on every player's client: it stamps the voiced NPCs that
 * player targets on the player's own message. Foundry's server binds a
 * message to its author, so a player can only ever speak for their own
 * targets; nothing else about targets is trusted (Issue#59).
 */

import { MODULE_ID } from '../constants.js';
import type { DialogActor, DialogChatMessage, DialogUser, FoundryPort } from './foundry.js';
import { voicedKey } from './table.js';

// Constants

/** A GM command: `!npc` alone or followed by whitespace, in any case. */
const GM_COMMAND = /^\s*!npc(\s|$)/i;
const NO_BRIDGE_WARNING = 'NPC dialog: this client does not hold the MCP bridge';
/** Where a player's client stamps its targets on its own message. */
const TARGETS_PATH = `flags.${MODULE_ID}.targets`;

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

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

/** The voiced NPC keys of the targeted actors; other actors are dropped. */
export function targetKeys(targets: readonly (DialogActor | undefined)[]): string[] {
  return targets.map(voicedKey).filter(isString);
}

/** The targets a message's author stamped on it: its string keys, else none. */
export function stampedTargets(flags: Readonly<Record<string, unknown>> | undefined): string[] {
  const stamp = (flags?.[MODULE_ID] as { targets?: unknown } | undefined)?.targets;
  return Array.isArray(stamp) ? stamp.filter(isString) : [];
}

/** A roll as it travels: its JSON form when it has one, else as it is. */
export function rollData(roll: unknown): unknown {
  const json = (roll as { toJSON?: () => unknown } | null)?.toJSON;
  return typeof json === 'function' ? json.call(roll) : roll;
}

// Flow

/** The Foundry hooks the dialog listens on, bound to one Foundry port. */
export class DialogFeed {
  private readonly port: FoundryPort;
  private readonly emit: Emit;
  private readonly isBridged: () => boolean;

  constructor(port: FoundryPort, emit: Emit, isBridged: () => boolean) {
    this.port = port;
    this.emit = emit;
    this.isBridged = isBridged;
  }

  /**
   * `preCreateChatMessage`, on the creating client: a player's own message
   * carries the voiced NPCs that player targets. A GM's message is not stamped.
   */
  onChatMessagePreCreate(msg: DialogChatMessage): void {
    const me = this.port.localUser();
    if (!me || me.isGM) return;
    msg.updateSource?.({ [TARGETS_PATH]: targetKeys(this.port.localTargets()) });
  }

  /** `createChatMessage`: forward a player's chat line or roll, spoken as their own character. */
  onChatMessageCreated(msg: DialogChatMessage): void {
    if (!this.isBridgedGm()) return;
    const author = msg.author ?? (msg.user ? this.port.user(msg.user) : undefined);
    if (!author || author.isGM) return;
    const speaker = this.port.actor(msg.speaker?.actor ?? '') ?? author.character;
    if (!speaksAs(speaker, author)) return;
    const targeted = stampedTargets(msg.flags);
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

  /**
   * `chatMessage`: a GM's `!npc` line goes to the backend and is never posted
   * (returns false, which stops Foundry posting it). Any other line is left alone.
   */
  onChatInput(_log: unknown, message: string): false | undefined {
    if (!this.port.localUser()?.isGM || !GM_COMMAND.test(message ?? '')) return undefined;
    if (this.isBridged()) this.emit('dialog-gm', { text: message.trim() });
    else this.port.notify('warn', NO_BRIDGE_WARNING, { permanent: false });
    return false;
  }

  private isBridgedGm(): boolean {
    return !!this.port.localUser()?.isGM && this.isBridged();
  }
}
