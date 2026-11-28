/**
 * NPC dialog, the feed adapter (ARCHITECTURE.npc-dialog.md, "Hearing the
 * table"): what the bridged GM client hears at the table, sent to the
 * backend as bridge messages. It decides nothing about a line; the backend
 * does. Foundry is reached only through the injected `FoundryPort`, and no
 * code here runs on a player's client.
 */

import type { DialogActor, DialogChatMessage, DialogUser, FoundryPort } from './foundry.js';
import { voicedKey } from './table.js';

// Constants

/** A GM command: `!npc` alone or followed by whitespace, in any case. */
const GM_COMMAND = /^\s*!npc(\s|$)/i;
const NO_BRIDGE_WARNING = 'NPC dialog: this client does not hold the MCP bridge';

// Types

/** Send one bridge message to the backend. */
export type Emit = (type: string, data: unknown) => void;

/** What the GM client last heard of one user's activity: viewed scene and target token ids. */
export interface UserActivity {
  readonly sceneId?: string | undefined;
  readonly targetIds: readonly string[];
}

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

/**
 * A user's activity after one broadcast. A broadcast names a scene, targets,
 * both or neither; a move to another scene drops the old scene's targets.
 */
export function nextActivity(
  seen: UserActivity | undefined,
  data: Readonly<Record<string, unknown>>
): UserActivity {
  const named = 'sceneId' in data;
  const sceneId = named ? (isString(data.sceneId) ? data.sceneId : undefined) : seen?.sceneId;
  const moved = named && sceneId !== seen?.sceneId;
  const kept = moved ? [] : (seen?.targetIds ?? []);
  const targetIds = Array.isArray(data.targets) ? data.targets.filter(isString) : kept;
  return { sceneId, targetIds };
}

/** A roll as it travels: its JSON form when it has one, else as it is. */
export function rollData(roll: unknown): unknown {
  const json = (roll as { toJSON?: () => unknown } | null)?.toJSON;
  return typeof json === 'function' ? json.call(roll) : roll;
}

// Flow

/** The Foundry hooks the bridged GM client listens on, bound to one Foundry port. */
export class DialogFeed {
  /** Each user's activity, by user id, as the user-activity broadcast reported it. */
  private readonly activity = new Map<string, UserActivity>();

  private readonly port: FoundryPort;
  private readonly emit: Emit;
  private readonly isBridged: () => boolean;

  constructor(port: FoundryPort, emit: Emit, isBridged: () => boolean) {
    this.port = port;
    this.emit = emit;
    this.isBridged = isBridged;
  }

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

  /**
   * Foundry's `userActivity` socket event, heard on the GM client: keep each
   * user's viewed scene and target token ids. Foundry resolves another user's
   * targets only on the scene this client views, so they are kept as ids.
   */
  onUserActivity(userId: string, data: unknown): void {
    if (!this.port.localUser()?.isGM || typeof data !== 'object' || data === null) return;
    this.activity.set(
      userId,
      nextActivity(this.activity.get(userId), data as Readonly<Record<string, unknown>>)
    );
  }

  private isBridgedGm(): boolean {
    return !!this.port.localUser()?.isGM && this.isBridged();
  }

  /** The voiced NPC keys of the tokens a user targets, on the scene that user views. */
  private targetedBy(userId: string): string[] {
    const seen = this.activity.get(userId);
    const sceneId = seen?.sceneId ?? this.port.viewedScene(userId);
    if (!seen || !sceneId) return [];
    return seen.targetIds
      .map(id => voicedKey(this.port.sceneTokenActor(sceneId, id)))
      .filter(isString);
  }
}
