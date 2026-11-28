/**
 * Part of the backend's composition root (ARCHITECTURE.npc-dialog.md): reads
 * the dialog configuration, builds the concrete adapters and registers the
 * dialog routes on the bridge. Called only from backend.ts.
 *
 * Off unless DIALOG_ENABLED=true. The model endpoint has no default: set
 * DIALOG_MODEL_ENDPOINT and DIALOG_MODEL.
 */

import {
  type BridgeQuery,
  FoundryPlayerCharacters,
  FoundryTableGateway,
  JournalScenePackage,
} from './adapters/foundry-adapters.js';
import { Dnd5eGameSystem } from './adapters/dnd5e-game-system.js';
import { MemoryStateStore } from './adapters/memory-state-store.js';
import { handleCheck } from './application/check-service.js';
import {
  gmAugmentedSource,
  gmSnapshot,
  handleGmLine,
  noticeNames,
  tickAmbient,
} from './application/gm-service.js';
import { describeNotice } from './domain/notices.js';
import { ConsoleTable } from './adapters/console-table.js';
import { WebConsole } from './adapters/web-console.js';
import { randomUUID } from 'node:crypto';
import type { GmNotice, PlayerCharacters, ScenePackageSource } from './ports.js';
import type { NoticeDescription } from './domain/notices.js';
import { OpenAiCompatModel } from './adapters/openai-compat-model.js';
import {
  type DialogDeps,
  type PlayerLine,
  handlePlayerLine,
} from './application/dialog-service.js';
import { DEFAULT_DISPOSITION_POLICY } from './domain/disposition.js';
import type { Clock } from './ports.js';

interface DialogLogger {
  info(message: string, meta?: unknown): void;
  error(message: string, meta?: unknown): void;
}

interface DialogBridge {
  query(name: string, data?: unknown): Promise<any>;
  onMessage(type: string, handler: (data: unknown) => Promise<void> | void): void;
}

export interface DialogHandle {
  readonly enabled: boolean;
  /** Where the GM console listens, when it runs. */
  readonly console?: { readonly url: string };
  /** Stop the ambient timer and the console. */
  stop(): void;
}

/** Where the GM console listens: off, on a port, or a setting that names no port. */
export type ConsolePort =
  | { readonly kind: 'off' }
  | { readonly kind: 'port'; readonly port: number }
  | { readonly kind: 'invalid'; readonly value: string };

const OFF: DialogHandle = { enabled: false, stop: () => {} };
const DEFAULT_CONSOLE_PORT = 31416;
const HIGHEST_PORT = 65535;

const SYSTEM_CLOCK: Clock = {
  now: () => Date.now(),
  after: ms => new Promise(resolve => setTimeout(resolve, ms).unref?.()),
};

function numberFrom(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const v = Number(env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

/**
 * The GM console's port from DIALOG_CONSOLE_PORT: 'off', unset for the
 * default, or a whole number from 1 to 65535. Anything else names no port.
 */
export function consolePortFrom(env: NodeJS.ProcessEnv): ConsolePort {
  const raw = env.DIALOG_CONSOLE_PORT;
  if (raw === 'off') return { kind: 'off' };
  if (raw === undefined || raw === '') return { kind: 'port', port: DEFAULT_CONSOLE_PORT };
  const port = /^[0-9]+$/.test(raw) ? Number(raw) : Number.NaN;
  return port >= 1 && port <= HIGHEST_PORT
    ? { kind: 'port', port }
    : { kind: 'invalid', value: raw };
}

/** Words a GM notice with the names in the current scene and at the table. */
function describerFor(
  scene: ScenePackageSource,
  characters: PlayerCharacters
): (notice: GmNotice) => Promise<NoticeDescription> {
  return async notice => describeNotice(notice, noticeNames(await scene.load(), characters));
}

export function startDialog({
  bridge,
  logger,
  env,
}: {
  bridge: DialogBridge;
  logger: DialogLogger;
  env: NodeJS.ProcessEnv;
}): DialogHandle {
  if (env.DIALOG_ENABLED !== 'true') return OFF;
  const endpoint = env.DIALOG_MODEL_ENDPOINT;
  const modelName = env.DIALOG_MODEL;
  if (!endpoint || !modelName) {
    logger.error('NPC dialog needs DIALOG_MODEL_ENDPOINT and DIALOG_MODEL; dialog stays off');
    return OFF;
  }

  const query: BridgeQuery = bridge.query.bind(bridge);
  const characters = new FoundryPlayerCharacters(query);
  const state = new MemoryStateStore();
  const scene = gmAugmentedSource(new JournalScenePackage(query), state);
  const describe = describerFor(scene, characters);
  const foundryTable = new FoundryTableGateway(query, describe);
  const consoleAt = consolePortFrom(env);
  if (consoleAt.kind === 'invalid') {
    logger.error(
      'DIALOG_CONSOLE_PORT must be a whole number from 1 to 65535, or off; the GM console stays off',
      { value: consoleAt.value }
    );
  }
  const consoleOn = consoleAt.kind === 'port';
  const consolePort = consoleAt.kind === 'port' ? consoleAt.port : DEFAULT_CONSOLE_PORT;
  const url = `http://127.0.0.1:${consolePort}/`;
  const webConsole = new WebConsole({
    token: randomUUID(),
    port: consolePort,
    snapshot: async () => {
      await characters.refresh();
      return gmSnapshot(deps);
    },
    command: async text => {
      await characters.refresh();
      await handleGmLine(text.startsWith('!npc') ? text : `!npc ${text}`, deps);
    },
  });
  const deps: DialogDeps = {
    model: new OpenAiCompatModel({
      endpoint,
      model: modelName,
      ...(env.DIALOG_MODEL_API_KEY ? { apiKey: env.DIALOG_MODEL_API_KEY } : {}),
      structuredOutput: env.DIALOG_MODEL_STRUCTURED === 'true',
    }),
    table: consoleOn
      ? new ConsoleTable(foundryTable, notice => webConsole.publish(notice), describe)
      : foundryTable,
    state,
    clock: SYSTEM_CLOCK,
    source: scene,
    characters,
    policies: {
      tiers: { strongAt: 5, successAt: 0, partialAt: -4, badAt: -10 },
      disposition: DEFAULT_DISPOSITION_POLICY,
    },
    params: {
      replyLengthCeiling: numberFrom(env, 'DIALOG_REPLY_LENGTH', 400),
      responseTimeCeiling: numberFrom(env, 'DIALOG_RESPONSE_TIME_MS', 45000),
      memoryTurns: numberFrom(env, 'DIALOG_MEMORY_TURNS', 6),
      conversationWindow: numberFrom(env, 'DIALOG_CONVERSATION_WINDOW_MS', 90000),
      ambientInterval: numberFrom(env, 'DIALOG_AMBIENT_INTERVAL_MS', 120000),
    },
  };

  bridge.onMessage('dialog-line', async data => {
    try {
      await characters.refresh();
      const outcome = await handlePlayerLine(data as PlayerLine, deps);
      logger.info('Dialog line handled', { outcome: outcome?.kind ?? 'none', npc: outcome?.npc });
    } catch (error) {
      logger.error('Dialog line failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  const game = new Dnd5eGameSystem();
  bridge.onMessage('dialog-roll', async data => {
    try {
      await characters.refresh();
      const tiers = await handleCheck(data, { ...deps, game });
      logger.info('Dialog roll handled', { tiers: tiers ? Object.fromEntries(tiers) : null });
    } catch (error) {
      logger.error('Dialog roll failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  bridge.onMessage('dialog-gm', async data => {
    try {
      await characters.refresh();
      const text =
        typeof (data as { text?: unknown })?.text === 'string'
          ? (data as { text: string }).text
          : '';
      await handleGmLine(text, deps);
    } catch (error) {
      logger.error('Dialog GM line failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  const ambient = setInterval(() => {
    tickAmbient(deps).catch(error =>
      logger.error('Ambient line failed', {
        error: error instanceof Error ? error.message : String(error),
      })
    );
  }, deps.params.ambientInterval).unref?.();

  const server = consoleOn
    ? webConsole.listen(error =>
        logger.error('The GM console is unavailable; NPC dialog keeps running', {
          url,
          error: error.message,
        })
      )
    : undefined;
  logger.info('NPC dialog enabled', { model: modelName, console: server ? url : 'off' });
  return {
    enabled: true,
    ...(server ? { console: { url } } : {}),
    stop: () => {
      clearInterval(ambient);
      server?.close();
    },
  };
}
