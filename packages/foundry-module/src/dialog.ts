/**
 * NPC dialog: the module's half (ARCHITECTURE.npc-dialog.md, "Hearing the
 * table" and "Posting").
 *
 * - `registerDialogQueries` adds the queries the backend calls. They are
 *   registered before the user-query guard, so only the bridge can run them.
 * - `registerPrivateLine` adds the query a GM client sends to one player's
 *   client, and the confirmation that client asks back. Both are registered
 *   after the guard; a line the named GM did not send is refused.
 * - `listenForPlayerLines` forwards player chat lines to the backend.
 */

import { MODULE_ID } from './constants.js';

// Types

interface Notice {
  kind: string;
  npc?: string;
  character?: string;
  fact?: string;
  rule?: string;
  line?: string;
  message?: string;
  approach?: string;
  outcomes?: Record<string, string>;
}

type Emit = (type: string, data: unknown) => void;

// Constants

const NOTICE_LOG_LIMIT = 50;

// Helpers

function voicedActor(npc: string): any {
  return (game as any).actors.find((a: any) => a.getFlag(MODULE_ID, 'tavern')?.key === npc);
}

function voicedKey(actor: any): string | undefined {
  return actor?.getFlag?.(MODULE_ID, 'tavern')?.key;
}

function targetKeys(user: any): string[] {
  return [...(user?.targets ?? [])]
    .map((t: any) => voicedKey(t.actor))
    .filter((k): k is string => !!k);
}

function plainText(html: string): string {
  const div = document.createElement('div');
  div.innerHTML = html;
  return (div.textContent ?? '').trim();
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function speakerFor(actor: any): any {
  const token = (game as any).scenes?.viewed?.tokens?.find((t: any) => t.actorId === actor.id);
  return ChatMessage.getSpeaker({ actor, ...(token ? { token } : {}) } as any);
}

function noticeText(n: Notice): string {
  const who = n.npc ? (voicedActor(n.npc)?.name ?? n.npc) : 'NPC';
  const pc = n.character
    ? ((game as any).actors.get(n.character)?.name ?? n.character)
    : 'a player';
  switch (n.kind) {
    case 'escalation':
      return `${pc} asked ${who} about secret ${n.fact}: "${n.line}"`;
    case 'replaced':
      return `${who}'s reply to ${pc} was replaced: it ${n.rule}`;
    case 'taken-back-addressed':
      return `${pc} spoke to ${who}, whom you have taken back: "${n.line}"`;
    case 'unjudged-roll':
      return `${pc}'s roll against ${who} could not be judged`;
    case 'ai-unavailable':
      return `${who} had no answer in time for ${pc}; a deflection was posted`;
    case 'gm-command':
      return `!npc: ${n.message}`;
    case 'check':
      return `${pc} tried to ${n.approach} ${who}: ${Object.entries(n.outcomes ?? {})
        .map(([fact, tier]) => `${fact} ${tier}`)
        .join(', ')}`;
    default:
      return `${who}: ${n.kind}`;
  }
}

/** Show a line in this client's chat log only. It is never saved, so no other client receives it. */
function renderLocally(
  speakerName: string,
  img: string | undefined,
  text: string,
  note: string
): void {
  const log = document.querySelector('#chat-log, .chat-log');
  if (!log) return;
  const li = document.createElement('li');
  li.className = 'chat-message message flexcol tgm-private-line';
  li.innerHTML = `<header class="message-header flexrow">${img ? `<img src="${img}" width="36" height="36" alt="">` : ''}
    <h4 class="message-sender">${escapeHtml(speakerName)}</h4><span class="message-metadata">${escapeHtml(note)}</span></header>
    <div class="message-content"><p>${escapeHtml(text)}</p></div>`;
  log.appendChild(li);
  li.scrollIntoView({ block: 'end' });
}

// Query handlers (the backend calls these over the bridge)

async function dialogPostPublic(data: {
  npc: string;
  text: string;
}): Promise<{ id?: string; error?: string }> {
  const actor = voicedActor(data.npc);
  if (!actor) return { error: `no voiced NPC "${data.npc}"` };
  const msg = await ChatMessage.create({
    speaker: speakerFor(actor),
    content: `<p>${escapeHtml(data.text)}</p>`,
  } as any);
  return { id: (msg as any)?.id };
}

/** Private lines this GM client has sent, by line id, so a receiver can confirm them. */
const sentPrivate = new Map<string, string>();

async function dialogPostPrivate(data: {
  npc: string;
  text: string;
  to: string;
}): Promise<{ id?: string; error?: string }> {
  const actor = voicedActor(data.npc);
  const pc = (game as any).actors.get(data.to);
  if (!actor || !pc) return { error: 'unknown NPC or character' };
  const line = `private-${foundry.utils.randomID()}`;
  sentPrivate.set(line, data.text);
  renderLocally(actor.name, actor.img, data.text, `privately to ${pc.name}`);
  const players = (game as any).users.filter(
    (u: any) => !u.isGM && u.active && pc.testUserPermission(u, 'OWNER')
  );
  const payload = {
    line,
    from: (game as any).user.id,
    speaker: actor.name,
    img: actor.img,
    text: data.text,
  };
  const sent = await Promise.allSettled(
    players.map((u: any) => u.query(`${MODULE_ID}.dialogPrivateLine`, payload, { timeout: 10000 }))
  );
  if (!sent.some(r => r.status === 'fulfilled'))
    return { error: `no owner of ${pc.name} received the line` };
  return { id: line };
}

/** Did this GM client send this private line? Any client may ask; it learns only yes or no. */
async function dialogConfirmPrivate(data: { line?: string; text?: string }): Promise<boolean> {
  return typeof data?.line === 'string' && sentPrivate.get(data.line) === data.text;
}

const noticeLog: string[] = [];

function logNotice(text: string): void {
  noticeLog.push(`${new Date().toLocaleTimeString()} ${text}`);
  if (noticeLog.length > NOTICE_LOG_LIMIT) noticeLog.shift();
}

async function dialogNotifyGm(notice: Notice): Promise<{ success: true }> {
  const text = noticeText(notice);
  logNotice(text);
  const level = notice.kind === 'escalation' ? 'warn' : 'info';
  (ui as any).notifications?.[level](`NPC dialog: ${text}`, {
    permanent: notice.kind === 'escalation' || notice.kind === 'gm-command',
  });
  return { success: true };
}

/** Overrule: delete the line for everyone; the GM keeps a copy in the notice log and in this chat log. */
async function dialogWithdraw(data: { id: string }): Promise<{ success: boolean }> {
  const msg = (game as any).messages.get(data.id);
  if (!msg) return { success: false };
  const who = msg.speaker?.alias ?? 'NPC';
  const text = plainText(msg.content ?? '');
  await msg.delete();
  logNotice(`overruled ${who}: "${text}"`);
  renderLocally(who, undefined, text, 'overruled; players no longer see this');
  return { success: true };
}

async function dialogScenePackage(): Promise<unknown> {
  const viewed = (game as any).scenes?.viewed?.journal;
  const fromScene = viewed?.getFlag?.(MODULE_ID, 'scenePackage');
  if (fromScene) return fromScene;
  return (
    (game as any).journal
      .find((j: any) => j.getFlag(MODULE_ID, 'scenePackage'))
      ?.getFlag(MODULE_ID, 'scenePackage') ?? null
  );
}

async function dialogPlayerCharacters(): Promise<unknown[]> {
  return (game as any).actors
    .filter((a: any) => a.type === 'character' && a.hasPlayerOwner)
    .map((a: any) => ({
      key: a.id,
      name: a.name,
      race: a.system?.details?.race?.name ?? a.system?.details?.race ?? '',
      classes: a.items.filter((i: any) => i.type === 'class').map((i: any) => i.name),
    }));
}

// Entry points

/** Register the queries the backend calls. Call before the user-query guard is applied. */
export function registerDialogQueries(): void {
  CONFIG.queries[`${MODULE_ID}.dialogPostPublic`] = dialogPostPublic as any;
  CONFIG.queries[`${MODULE_ID}.dialogPostPrivate`] = dialogPostPrivate as any;
  CONFIG.queries[`${MODULE_ID}.dialogNotifyGm`] = dialogNotifyGm as any;
  CONFIG.queries[`${MODULE_ID}.dialogWithdraw`] = dialogWithdraw as any;
  CONFIG.queries[`${MODULE_ID}.dialogScenePackage`] = dialogScenePackage as any;
  CONFIG.queries[`${MODULE_ID}.dialogPlayerCharacters`] = dialogPlayerCharacters as any;
}

/**
 * Register the private-line receiver and its confirmation. Call after the
 * guard: other clients must reach them. Foundry never tells a handler who sent
 * a query, so the receiver asks the GM it names whether that GM sent the line.
 */
export function registerPrivateLine(): void {
  CONFIG.queries[`${MODULE_ID}.dialogConfirmPrivate`] = dialogConfirmPrivate as any;
  CONFIG.queries[`${MODULE_ID}.dialogPrivateLine`] = (async (data: {
    line: string;
    from: string;
    speaker: string;
    img?: string;
    text: string;
  }) => {
    const gm = (game as any).users.get(data?.from);
    const confirmed = gm?.isGM
      ? await gm.query(
          `${MODULE_ID}.dialogConfirmPrivate`,
          { line: data.line, text: data.text },
          { timeout: 5000 }
        )
      : false;
    if (confirmed !== true) throw new Error('This private NPC line was not sent by the GM');
    renderLocally(data.speaker, data.img, data.text, 'to you only');
    return { shown: true };
  }) as any;
}

/** Forward each player's chat line to the backend. Runs on the GM client that holds the bridge. */
export function listenForPlayerLines(emit: Emit, isBridged: () => boolean): void {
  // The GM client resolves another user's targets only on the scene the GM is
  // viewing, so each player's client stamps its own targets on its messages.
  Hooks.on('preCreateChatMessage', (msg: any) => {
    const me = (game as any).user;
    if (!me || me.isGM) return;
    msg.updateSource({ [`flags.${MODULE_ID}.targets`]: targetKeys(me) });
  });

  Hooks.on('createChatMessage', (msg: any) => {
    if (!(game as any).user?.isGM || !isBridged()) return;
    const author = msg.author ?? (game as any).users.get(msg.user);
    if (!author || author.isGM) return;
    const speaker = (game as any).actors.get(msg.speaker?.actor) ?? author.character;
    if (!speaker || speaker.type !== 'character' || !speaker.testUserPermission?.(author, 'OWNER'))
      return;
    const stamped = msg.flags?.[MODULE_ID]?.targets;
    const targeted = Array.isArray(stamped)
      ? stamped.filter((k: unknown): k is string => typeof k === 'string')
      : targetKeys(author);
    if ((msg.rolls?.length ?? 0) > 0) {
      // A roll card, even a private one; the backend's game system decides whether it is a check.
      emit('dialog-roll', {
        character: speaker.id,
        targeted,
        // Uninterpreted: only the backend's game system reads a roll.
        message: { flags: msg.flags ?? {}, rolls: msg.rolls.map((r: any) => r?.toJSON?.() ?? r) },
      });
      return;
    }
    // Whispers to NPCs are not supported yet; a whisper is never answered in public.
    if ((msg.whisper?.length ?? 0) > 0) return;
    emit('dialog-line', { character: speaker.id, text: plainText(msg.content ?? ''), targeted });
  });

  // GM commands: a GM's `!npc ...` line goes to the backend and is never posted.
  Hooks.on('chatMessage', (_log: unknown, message: string) => {
    if (!(game as any).user?.isGM || !/^\s*!npc(\s|$)/i.test(message ?? '')) return undefined;
    if (isBridged()) emit('dialog-gm', { text: message.trim() });
    else (ui as any).notifications?.warn('NPC dialog: this client does not hold the MCP bridge');
    return false;
  });
}

/** The GM's recent dialog notices, newest last. */
export function dialogNotices(): readonly string[] {
  return noticeLog;
}
