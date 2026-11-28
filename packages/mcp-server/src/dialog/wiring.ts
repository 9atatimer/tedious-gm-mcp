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
  handleGmLine,
  noticeNames,
  tickAmbient,
} from './application/gm-service.js';
import { describeNotice } from './domain/notices.js';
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
}

const SYSTEM_CLOCK: Clock = {
  now: () => Date.now(),
  after: ms => new Promise(resolve => setTimeout(resolve, ms).unref?.()),
};

function numberFrom(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const v = Number(env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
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
  if (env.DIALOG_ENABLED !== 'true') return { enabled: false };
  const endpoint = env.DIALOG_MODEL_ENDPOINT;
  const modelName = env.DIALOG_MODEL;
  if (!endpoint || !modelName) {
    logger.error('NPC dialog needs DIALOG_MODEL_ENDPOINT and DIALOG_MODEL; dialog stays off');
    return { enabled: false };
  }

  const query: BridgeQuery = bridge.query.bind(bridge);
  const characters = new FoundryPlayerCharacters(query);
  const state = new MemoryStateStore();
  const scene = gmAugmentedSource(new JournalScenePackage(query), state);
  const deps: DialogDeps = {
    model: new OpenAiCompatModel({
      endpoint,
      model: modelName,
      ...(env.DIALOG_MODEL_API_KEY ? { apiKey: env.DIALOG_MODEL_API_KEY } : {}),
      structuredOutput: env.DIALOG_MODEL_STRUCTURED === 'true',
    }),
    table: new FoundryTableGateway(query, async notice =>
      describeNotice(notice, noticeNames(await scene.load(), characters))
    ),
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

  setInterval(() => {
    tickAmbient(deps).catch(error =>
      logger.error('Ambient line failed', {
        error: error instanceof Error ? error.message : String(error),
      })
    );
  }, deps.params.ambientInterval).unref?.();

  logger.info('NPC dialog enabled', { model: modelName });
  return { enabled: true };
}
