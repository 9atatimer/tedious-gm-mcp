/**
 * The composition root, thinly: it registers every dialog query under the
 * name the backend and the player clients call, and wires the feed to
 * Foundry's chat hooks. The adapters' own
 * behavior is covered by feed.test.ts and table.test.ts.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listenForPlayerLines, registerDialogQueries, registerPrivateLine } from './compose.js';

// Constants

const Q = 'tedious-gm-mcp';

// Fixtures

let queries: Record<string, unknown>;
let hooks: Record<string, unknown>;
let sockets: Record<string, unknown>;

beforeEach(() => {
  queries = {};
  hooks = {};
  sockets = {};
  vi.stubGlobal('CONFIG', { queries });
  vi.stubGlobal('Hooks', {
    on: (name: string, fn: unknown) => {
      hooks[name] = fn;
    },
  });
  vi.stubGlobal('game', {
    socket: {
      on: (name: string, fn: unknown) => {
        sockets[name] = fn;
      },
    },
  });
});

// Behaviors

describe('composition', () => {
  it('Given the module starts, When the dialog queries are registered, Then the backend and the private-line names are all there', () => {
    registerDialogQueries();
    expect(Object.keys(queries).sort()).toEqual(
      [
        'dialogNotifyGm',
        'dialogPlayerCharacters',
        'dialogPostPrivate',
        'dialogPostPublic',
        'dialogScenePackage',
        'dialogWithdraw',
      ].map(n => `${Q}.${n}`)
    );
    registerPrivateLine();
    expect(queries).toHaveProperty(`${Q}.dialogPrivateLine`);
    expect(queries).toHaveProperty(`${Q}.dialogConfirmPrivate`);
  });

  it('Given the module starts, When the feed is wired, Then it stamps and hears chat messages and chat input, and trusts no activity broadcast', () => {
    listenForPlayerLines(vi.fn(), () => true);
    expect(Object.keys(hooks).sort()).toEqual([
      'chatMessage',
      'createChatMessage',
      'preCreateChatMessage',
    ]);
    expect(Object.keys(sockets)).toEqual([]);
  });
});
