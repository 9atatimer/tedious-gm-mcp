import { describe, expect, it, vi } from 'vitest';
import { startDialog } from './wiring.js';

function fakeBridge() {
  const routes: string[] = [];
  return {
    routes,
    bridge: { query: async () => null, onMessage: (type: string) => void routes.push(type) },
  };
}
const logger = { info: () => {}, error: () => {} };
const on = {
  DIALOG_ENABLED: 'true',
  DIALOG_MODEL_ENDPOINT: 'http://127.0.0.1:1/v1',
  DIALOG_MODEL: 'm',
  DIALOG_CONSOLE_PORT: 'off',
};

describe('startDialog', () => {
  it('Given dialog is not enabled, When the backend starts, Then nothing is registered', () => {
    const b = fakeBridge();
    expect(startDialog({ bridge: b.bridge, logger, env: {} }).enabled).toBe(false);
    expect(b.routes).toEqual([]);
  });

  it('Given dialog is enabled with no model endpoint, When the backend starts, Then dialog stays off', () => {
    const b = fakeBridge();
    expect(startDialog({ bridge: b.bridge, logger, env: { DIALOG_ENABLED: 'true' } }).enabled).toBe(
      false
    );
    expect(b.routes).toEqual([]);
  });

  it('Given dialog is enabled, When the backend starts, Then lines, rolls and GM lines are routed, and stop releases it', () => {
    const b = fakeBridge();
    const handle = startDialog({ bridge: b.bridge, logger, env: on });
    expect(handle.enabled).toBe(true);
    expect(b.routes.sort()).toEqual(['dialog-gm', 'dialog-line', 'dialog-roll']);
    expect(handle.console).toBeUndefined();
    handle.stop();
  });

  it('Given a console port out of range, When the backend starts, Then dialog runs with the console off and the GM is told why', () => {
    const b = fakeBridge();
    const error = vi.fn();
    const handle = startDialog({
      bridge: b.bridge,
      logger: { info: () => {}, error },
      env: { ...on, DIALOG_CONSOLE_PORT: '70000' },
    });
    expect(handle.enabled).toBe(true);
    expect(handle.console).toBeUndefined();
    expect(error).toHaveBeenCalled();
    handle.stop();
  });
});
