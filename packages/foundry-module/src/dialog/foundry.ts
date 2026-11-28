/**
 * The Foundry port of the NPC dialog adapters (ARCHITECTURE.npc-dialog.md,
 * Module map). The feed and the table reach Foundry only through a
 * `FoundryPort`; `compose.ts` builds the real one from Foundry's globals,
 * and tests pass a fake. Types only: nothing here runs.
 */

// Types

/** A Foundry user, as the dialog adapters see it. */
export interface DialogUser {
  readonly id: string;
  readonly isGM: boolean;
  readonly active: boolean;
  /** The user's assigned character, if any. */
  readonly character?: DialogActor | null;
  /** Foundry's `User#query`: run a registered query on this user's client. */
  query(name: string, data: unknown, options: { timeout: number }): Promise<unknown>;
}

/** An owned item of an actor, by type and name. */
export interface DialogItem {
  readonly type: string;
  readonly name: string;
}

/** A Foundry actor, as the dialog adapters see it. */
export interface DialogActor {
  readonly id: string;
  readonly name: string;
  readonly img?: string;
  readonly type?: string;
  readonly hasPlayerOwner?: boolean;
  readonly system?: unknown;
  readonly items?: Iterable<DialogItem>;
  getFlag(scope: string, key: string): unknown;
  testUserPermission(user: DialogUser, level: 'OWNER'): boolean;
}

/** A chat message as the `createChatMessage` hook hands it over. */
export interface DialogChatMessage {
  readonly id?: string;
  readonly author?: DialogUser | null;
  /** The author's user id, on documents that carry no `author`. */
  readonly user?: string;
  readonly speaker?: { readonly actor?: string | null; readonly alias?: string };
  readonly content?: string;
  readonly whisper?: readonly string[];
  readonly rolls?: readonly unknown[];
  readonly flags?: Record<string, unknown>;
  delete?(): Promise<unknown>;
}

/** A document that carries flags: a journal entry. */
export interface DialogFlagged {
  getFlag(scope: string, key: string): unknown;
}

/** What a new chat message is made of. */
export interface NewChatMessage {
  readonly speaker: unknown;
  readonly content: string;
}

/** A notification level Foundry's `ui.notifications` offers. */
export type NoticeLevel = 'info' | 'warn';

/** Everything the dialog adapters ask of Foundry. */
export interface FoundryPort {
  /** The user this client is logged in as. */
  localUser(): DialogUser | undefined;
  user(id: string): DialogUser | undefined;
  users(): readonly DialogUser[];
  actor(id: string): DialogActor | undefined;
  actors(): readonly DialogActor[];
  /** The actor of a token on a scene, whether or not this client views it. */
  sceneTokenActor(sceneId: string, tokenId: string): DialogActor | undefined;
  /** The scene a user views, as Foundry last heard it. */
  viewedScene(userId: string): string | undefined;
  /** The chat speaker for an actor, with its token on this client's viewed scene. */
  speakerFor(actor: DialogActor): unknown;
  createChatMessage(data: NewChatMessage): Promise<{ id?: string } | undefined>;
  chatMessage(id: string): DialogChatMessage | undefined;
  randomId(): string;
  /** The local time of day, for the notice log. */
  timeOfDay(): string;
  notify(level: NoticeLevel, text: string, options: { permanent: boolean }): void;
  /** The text of an HTML fragment, without markup. */
  plainText(html: string): string;
  /** Show an entry in this client's chat log only; it is never saved. */
  appendToChatLog(html: string): void;
  /** The journal of the scene this client views. */
  viewedSceneJournal(): DialogFlagged | undefined;
  journals(): readonly DialogFlagged[];
}
