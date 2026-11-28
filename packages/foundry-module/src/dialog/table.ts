/**
 * NPC dialog, the table adapter (ARCHITECTURE.npc-dialog.md, "Posting"):
 * what the backend's queries do to the Foundry table. It posts as an NPC.
 * It decides nothing; the backend chose the line. Foundry is reached only
 * through the injected `FoundryPort`.
 */

import { MODULE_ID } from '../constants.js';
import type { DialogActor, FoundryPort } from './foundry.js';

// Constants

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

// Flow

/** The query handlers the backend calls, bound to one Foundry port. */
export class DialogTable {
  constructor(private readonly port: FoundryPort) {}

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

  private voicedActor(npc: string): DialogActor | undefined {
    return this.port.actors().find(a => voicedKey(a) === npc);
  }
}
