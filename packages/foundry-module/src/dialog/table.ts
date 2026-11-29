/**
 * NPC dialog, the table adapter (ARCHITECTURE.npc-dialog.md, "Posting"):
 * what the backend's queries do to the Foundry table. It posts as an NPC.
 * It decides nothing; the backend chose the line. Foundry is reached only
 * through the injected `FoundryPort`.
 */

import { MODULE_ID } from '../constants.js';
import type { DialogActor, DialogFlagged, FoundryPort } from './foundry.js';

// Constants

const PRIVATE_LINE_QUERY = `${MODULE_ID}.dialogPrivateLine`;
const PRIVATE_LINE_TIMEOUT_MS = 10000;
const CONFIRM_QUERY = `${MODULE_ID}.dialogConfirmPrivate`;
const CONFIRM_TIMEOUT_MS = 5000;

const NOTICE_LOG_LIMIT = 50;
const NOTICE_PREFIX = 'NPC dialog: ';

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

// Types

/** A query's answer: the posted line's id, or why nothing was posted. */
export interface Posted {
  id?: string | undefined;
  error?: string;
}

/** A GM notice, worded by the backend. */
export interface WordedNotice {
  text: string;
  urgent: boolean;
}

/** A player character as the backend knows it. */
export interface PlayerCharacter {
  key: string;
  name: string;
  race: unknown;
  classes: string[];
}

/** What the GM client sends a player's client for one private line. */
export interface PrivateLine {
  line: string;
  from: string;
  speaker: string;
  img?: string | undefined;
  text: string;
}

/** What the GM client recorded of one private line it sent. */
interface SentLine {
  readonly text: string;
  readonly speaker: string;
  readonly img: string | undefined;
  /** The ids of the users the line was sent to. */
  readonly to: readonly string[];
}

/** What a receiving client asks the GM to confirm: the line as shown, and who it is shown to. */
export interface PrivateLineClaim {
  line?: unknown;
  text?: unknown;
  speaker?: unknown;
  img?: unknown;
  to?: unknown;
}

// Helpers

/** Text made safe to put inside HTML, as content or an attribute value. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, c => HTML_ESCAPES[c] ?? c);
}

/** The voiced NPC key an actor carries, if any. */
export function voicedKey(actor: DialogActor | undefined): string | undefined {
  const tavern = actor?.getFlag(MODULE_ID, 'tavern') as { key?: unknown } | undefined;
  return typeof tavern?.key === 'string' ? tavern.key : undefined;
}

/** The race a dnd5e-shaped actor's system data names: a race item's name, or a plain value. */
export function raceOf(system: unknown): unknown {
  const race = (system as { details?: { race?: unknown } } | undefined)?.details?.race;
  return (race as { name?: unknown } | undefined)?.name ?? race ?? '';
}

/** A player character's key, name, race and class names. */
export function describeCharacter(actor: DialogActor): PlayerCharacter {
  return {
    key: actor.id,
    name: actor.name,
    race: raceOf(actor.system),
    classes: [...(actor.items ?? [])].filter(i => i.type === 'class').map(i => i.name),
  };
}

/** The scene package a flagged document holds, if any. */
function scenePackageOf(doc: DialogFlagged | undefined): unknown {
  return doc?.getFlag(MODULE_ID, 'scenePackage');
}

/** Whether a claim is the line the GM sent, word for word, to a user it was sent to. */
function isSentLine(sent: SentLine | undefined, claim: PrivateLineClaim): boolean {
  return (
    !!sent &&
    claim.text === sent.text &&
    claim.speaker === sent.speaker &&
    (claim.img ?? undefined) === sent.img &&
    typeof claim.to === 'string' &&
    sent.to.includes(claim.to)
  );
}

/** A line for this client's chat log only: speaker, portrait, text and a note. */
export function chatLogEntry(
  speaker: string,
  img: string | undefined,
  text: string,
  note: string
): string {
  const portrait = img ? `<img src="${escapeHtml(img)}" width="36" height="36" alt="">` : '';
  return `<header class="message-header flexrow">${portrait}
    <h4 class="message-sender">${escapeHtml(speaker)}</h4><span class="message-metadata">${escapeHtml(note)}</span></header>
    <div class="message-content"><p>${escapeHtml(text)}</p></div>`;
}

// Flow

/** The query handlers the backend calls, bound to one Foundry port. */
export class DialogTable {
  /** Private lines this GM client has sent, by line id, so a receiver can confirm them. */
  private readonly sentPrivate = new Map<string, SentLine>();

  /** The GM's recent dialog notices, newest last. */
  private readonly noticeLog: string[] = [];

  private readonly port: FoundryPort;

  constructor(port: FoundryPort) {
    this.port = port;
  }

  /** Post a line in public chat, spoken by the voiced NPC. */
  async postPublic(data: { npc: string; text: string }): Promise<Posted> {
    const actor = this.voicedActor(data.npc);
    if (!actor) return { error: `no voiced NPC "${data.npc}"` };
    const msg = await this.port.createChatMessage({
      speaker: this.port.speakerFor(actor),
      content: `<p>${escapeHtml(data.text)}</p>`,
    });
    return { id: msg?.id };
  }

  /**
   * Send a line to the owners of one character only: never a chat message.
   * The GM sees it in its own chat log first; each active owner's client is
   * asked on its own, and the line counts as sent if any of them showed it.
   */
  async postPrivate(data: { npc: string; text: string; to: string }): Promise<Posted> {
    const actor = this.voicedActor(data.npc);
    const pc = this.port.actor(data.to);
    if (!actor || !pc) return { error: 'unknown NPC or character' };
    const line = `private-${this.port.randomId()}`;
    const owners = this.port
      .users()
      .filter(u => !u.isGM && u.active && pc.testUserPermission(u, 'OWNER'));
    this.sentPrivate.set(line, {
      text: data.text,
      speaker: actor.name,
      img: actor.img,
      to: owners.map(u => u.id),
    });
    this.port.appendToChatLog(
      chatLogEntry(actor.name, actor.img, data.text, `privately to ${pc.name}`)
    );
    const payload: PrivateLine = {
      line,
      from: this.port.localUser()?.id ?? '',
      speaker: actor.name,
      img: actor.img,
      text: data.text,
    };
    const sent = await Promise.allSettled(
      owners.map(u => u.query(PRIVATE_LINE_QUERY, payload, { timeout: PRIVATE_LINE_TIMEOUT_MS }))
    );
    if (!sent.some(r => r.status === 'fulfilled'))
      return { error: `no owner of ${pc.name} received the line` };
    return { id: line };
  }

  /**
   * Did this GM client send this private line, with this text, speaker and
   * portrait, to this user? Any client may ask; it learns only yes or no.
   */
  async confirmPrivate(data: PrivateLineClaim): Promise<boolean> {
    return typeof data?.line === 'string' && isSentLine(this.sentPrivate.get(data.line), data);
  }

  /**
   * On a player's client: show a private line, but only after the GM it
   * names, who must be a GM user, confirms sending that line, with that
   * text, speaker and portrait, to this client's user.
   * Foundry never tells a query handler its sender (Issue#52, Issue#58).
   */
  async receivePrivateLine(data: PrivateLine): Promise<{ shown: true }> {
    const gm = this.port.user(data?.from);
    const confirmed = gm?.isGM
      ? await gm.query(
          CONFIRM_QUERY,
          {
            line: data.line,
            text: data.text,
            speaker: data.speaker,
            img: data.img,
            to: this.port.localUser()?.id ?? '',
          },
          { timeout: CONFIRM_TIMEOUT_MS }
        )
      : false;
    if (confirmed !== true) throw new Error('This private NPC line was not sent by the GM');
    this.port.appendToChatLog(chatLogEntry(data.speaker, data.img, data.text, 'to you only'));
    return { shown: true };
  }

  /** Show a GM notice as the backend worded it: urgent ones stay until dismissed. */
  async notifyGm(notice: WordedNotice): Promise<{ success: true }> {
    this.logNotice(notice.text);
    this.port.notify(notice.urgent ? 'warn' : 'info', `${NOTICE_PREFIX}${notice.text}`, {
      permanent: notice.urgent,
    });
    return { success: true };
  }

  /** Overrule: delete the line for everyone; the GM keeps a copy in the notice log and in its chat log. */
  async withdraw(data: { id: string }): Promise<{ success: boolean }> {
    const msg = this.port.chatMessage(data.id);
    if (!msg?.delete) return { success: false };
    const who = msg.speaker?.alias ?? 'NPC';
    const text = this.port.plainText(msg.content ?? '');
    await msg.delete();
    this.logNotice(`overruled ${who}: "${text}"`);
    this.port.appendToChatLog(
      chatLogEntry(who, undefined, text, 'overruled; players no longer see this')
    );
    return { success: true };
  }

  /** The scene package: the viewed scene's journal's, else the first journal holding one, else null. */
  async scenePackage(): Promise<unknown> {
    const fromScene = scenePackageOf(this.port.viewedSceneJournal());
    if (fromScene) return fromScene;
    return scenePackageOf(this.port.journals().find(j => scenePackageOf(j))) ?? null;
  }

  /** The characters players own. */
  async playerCharacters(): Promise<PlayerCharacter[]> {
    return this.port
      .actors()
      .filter(a => a.type === 'character' && a.hasPlayerOwner)
      .map(describeCharacter);
  }

  /** The GM's recent dialog notices, newest last. */
  notices(): readonly string[] {
    return this.noticeLog;
  }

  private logNotice(text: string): void {
    this.noticeLog.push(`${this.port.timeOfDay()} ${text}`);
    if (this.noticeLog.length > NOTICE_LOG_LIMIT) this.noticeLog.shift();
  }

  private voicedActor(npc: string): DialogActor | undefined {
    return this.port.actors().find(a => voicedKey(a) === npc);
  }
}
