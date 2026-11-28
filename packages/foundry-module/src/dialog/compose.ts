/**
 * NPC dialog, the module's composition root (ARCHITECTURE.npc-dialog.md,
 * Module map). The only dialog code that names Foundry's globals: it builds
 * the `FoundryPort` from them and wires the feed and the table into Foundry.
 *
 * - `registerDialogQueries` adds the queries the backend calls. Call it
 *   before the user-query guard, so only the bridge can run them.
 * - `registerPrivateLine` adds the query a GM client sends to one player's
 *   client, and the confirmation that client asks back. Call it after the
 *   guard; the receiver itself refuses a line the named GM did not send.
 * - `listenForPlayerLines` wires the feed to Foundry's chat hooks and to the
 *   user-activity broadcast. Each handler acts only on the bridged GM client.
 */

import { MODULE_ID } from '../constants.js';
import { DialogFeed, type Emit } from './feed.js';
import type {
  DialogActor,
  DialogChatMessage,
  DialogFlagged,
  DialogUser,
  FoundryPort,
  NewChatMessage,
  NoticeLevel,
} from './foundry.js';
import { DialogTable } from './table.js';

// Constants

const CHAT_LOG_SELECTOR = '#chat-log, .chat-log';
const LOCAL_LINE_CLASS = 'chat-message message flexcol tgm-private-line';

// Helpers: each reads or acts on one Foundry global

function world(): any {
  return game as any;
}

function localUser(): DialogUser | undefined {
  return world().user ?? undefined;
}

function user(id: string): DialogUser | undefined {
  return world().users?.get(id) ?? undefined;
}

function users(): readonly DialogUser[] {
  return world().users?.contents ?? [];
}

function actor(id: string): DialogActor | undefined {
  return world().actors?.get(id) ?? undefined;
}

function actors(): readonly DialogActor[] {
  return world().actors?.contents ?? [];
}

function sceneTokenActor(sceneId: string, tokenId: string): DialogActor | undefined {
  return world().scenes?.get(sceneId)?.tokens?.get(tokenId)?.actor ?? undefined;
}

function viewedScene(userId: string): string | undefined {
  return world().users?.get(userId)?.viewedScene ?? undefined;
}

function speakerFor(speaker: DialogActor): unknown {
  const token = world().scenes?.viewed?.tokens?.find((t: any) => t.actorId === speaker.id);
  return ChatMessage.getSpeaker({ actor: speaker, ...(token ? { token } : {}) } as any);
}

async function createChatMessage(data: NewChatMessage): Promise<{ id?: string } | undefined> {
  return ((await ChatMessage.create(data as any)) as any) ?? undefined;
}

function chatMessage(id: string): DialogChatMessage | undefined {
  return world().messages?.get(id) ?? undefined;
}

function randomId(): string {
  return foundry.utils.randomID();
}

function timeOfDay(): string {
  return new Date().toLocaleTimeString();
}

function notify(level: NoticeLevel, text: string, options: { permanent: boolean }): void {
  (ui as any).notifications?.[level](text, options);
}

function plainText(html: string): string {
  const div = document.createElement('div');
  div.innerHTML = html;
  return (div.textContent ?? '').trim();
}

function appendToChatLog(html: string): void {
  const log = document.querySelector(CHAT_LOG_SELECTOR);
  if (!log) return;
  const li = document.createElement('li');
  li.className = LOCAL_LINE_CLASS;
  li.innerHTML = html;
  log.appendChild(li);
  li.scrollIntoView({ block: 'end' });
}

function viewedSceneJournal(): DialogFlagged | undefined {
  return world().scenes?.viewed?.journal ?? undefined;
}

function journals(): readonly DialogFlagged[] {
  return world().journal?.contents ?? [];
}

/** Foundry's globals, as the dialog adapters ask for them. */
const foundryPort: FoundryPort = {
  localUser,
  user,
  users,
  actor,
  actors,
  sceneTokenActor,
  viewedScene,
  speakerFor,
  createChatMessage,
  chatMessage,
  randomId,
  timeOfDay,
  notify,
  plainText,
  appendToChatLog,
  viewedSceneJournal,
  journals,
};

/** One table per client: the GM client both sends a private line and confirms it. */
let table: DialogTable | undefined;

function theTable(): DialogTable {
  table ??= new DialogTable(foundryPort);
  return table;
}

// Entry points

/** Register the queries the backend calls. Call before the user-query guard is applied. */
export function registerDialogQueries(): void {
  const t = theTable();
  CONFIG.queries[`${MODULE_ID}.dialogPostPublic`] = t.postPublic.bind(t) as any;
  CONFIG.queries[`${MODULE_ID}.dialogPostPrivate`] = t.postPrivate.bind(t) as any;
  CONFIG.queries[`${MODULE_ID}.dialogNotifyGm`] = t.notifyGm.bind(t) as any;
  CONFIG.queries[`${MODULE_ID}.dialogWithdraw`] = t.withdraw.bind(t) as any;
  CONFIG.queries[`${MODULE_ID}.dialogScenePackage`] = t.scenePackage.bind(t) as any;
  CONFIG.queries[`${MODULE_ID}.dialogPlayerCharacters`] = t.playerCharacters.bind(t) as any;
}

/**
 * Register the private-line receiver and its confirmation. Call after the
 * guard: other clients must reach them. Foundry never tells a handler who sent
 * a query, so the receiver asks the GM it names whether that GM sent the line.
 */
export function registerPrivateLine(): void {
  const t = theTable();
  CONFIG.queries[`${MODULE_ID}.dialogConfirmPrivate`] = t.confirmPrivate.bind(t) as any;
  CONFIG.queries[`${MODULE_ID}.dialogPrivateLine`] = t.receivePrivateLine.bind(t) as any;
}

/** Wire the feed: chat lines, rolls and `!npc` commands, and each user's targets. */
export function listenForPlayerLines(emit: Emit, isBridged: () => boolean): void {
  const feed = new DialogFeed(foundryPort, emit, isBridged);
  Hooks.on('createChatMessage', feed.onChatMessageCreated.bind(feed) as any);
  Hooks.on('chatMessage', feed.onChatInput.bind(feed) as any);
  world().socket?.on('userActivity', feed.onUserActivity.bind(feed));
}

/** The GM's recent dialog notices, newest last. */
export function dialogNotices(): readonly string[] {
  return theTable().notices();
}
