/**
 * The dialog ports over the Foundry bridge: each call is one module query.
 * Query names are literal so `npm run pruefen` can check the module registers
 * every one of them.
 */

import type { NoticeDescription } from '../domain/notices.js';
import { type ScenePackage, parseScenePackage } from '../domain/scene.js';
import type {
  GmNotice,
  LineId,
  PlayerCharacter,
  PlayerCharacters,
  ScenePackageSource,
  TableGateway,
} from '../ports.js';

/** Send one query to the Foundry module over the bridge. */
export type BridgeQuery = (name: string, data?: unknown) => Promise<any>;

/** Every player character counts as a stranger and an adventurer to Hollowmere's NPCs. */
const PLAYER_FACTIONS = ['strangers', 'adventurers'];

function lineId(answer: any, what: string): LineId {
  if (answer && typeof answer.id === 'string') return answer.id;
  throw new Error(`${what} failed: ${answer?.error ?? 'no line id returned'}`);
}

export class FoundryTableGateway implements TableGateway {
  private readonly query: BridgeQuery;
  private readonly describe: (notice: GmNotice) => NoticeDescription | Promise<NoticeDescription>;

  constructor(
    query: BridgeQuery,
    describe: (notice: GmNotice) => NoticeDescription | Promise<NoticeDescription>
  ) {
    this.query = query;
    this.describe = describe;
  }

  async postPublic(npc: string, text: string): Promise<LineId> {
    return lineId(
      await this.query('tedious-gm-mcp.dialogPostPublic', { npc, text }),
      'posting a public line'
    );
  }

  async postPrivate(npc: string, text: string, to: string): Promise<LineId> {
    return lineId(
      await this.query('tedious-gm-mcp.dialogPostPrivate', { npc, text, to }),
      'posting a private line'
    );
  }

  async notifyGm(notice: GmNotice): Promise<void> {
    await this.query('tedious-gm-mcp.dialogNotifyGm', await this.describe(notice));
  }

  async withdraw(line: LineId): Promise<boolean> {
    const answer = await this.query('tedious-gm-mcp.dialogWithdraw', { id: line });
    return answer?.success === true;
  }
}

export class JournalScenePackage implements ScenePackageSource {
  private readonly query: BridgeQuery;

  constructor(query: BridgeQuery) {
    this.query = query;
  }

  async load(): Promise<ScenePackage> {
    const raw = await this.query('tedious-gm-mcp.dialogScenePackage');
    if (!raw || typeof raw !== 'object') throw new Error('No scene package is loaded in the world');
    return parseScenePackage(raw);
  }
}

export class FoundryPlayerCharacters implements PlayerCharacters {
  private byKey = new Map<string, PlayerCharacter>();

  private readonly query: BridgeQuery;

  constructor(query: BridgeQuery) {
    this.query = query;
  }

  async refresh(): Promise<void> {
    const list = await this.query('tedious-gm-mcp.dialogPlayerCharacters');
    const pcs: PlayerCharacter[] = (Array.isArray(list) ? list : []).map((p: any) => ({
      key: String(p.key),
      name: String(p.name),
      traits: {
        race: String(p.race ?? ''),
        ...(p.sex ? { sex: String(p.sex) } : {}),
        classes: Array.isArray(p.classes) ? p.classes.map(String) : [],
        factions: PLAYER_FACTIONS,
      },
    }));
    this.byKey = new Map(pcs.map(p => [p.key, p]));
  }

  get(character: string): PlayerCharacter | undefined {
    return this.byKey.get(character);
  }

  all(): readonly PlayerCharacter[] {
    return [...this.byKey.values()];
  }
}
