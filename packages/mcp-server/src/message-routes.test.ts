import { describe, expect, it } from 'vitest';
import { routeTypedMessage } from './message-routes.js';

function recorder() {
  const seen: unknown[] = [];
  return { seen, handlers: new Map([['dialog-line', (data: unknown) => { seen.push(data); }]]) };
}

describe('routeTypedMessage', () => {
  it('Given a registered type from the registered Foundry socket, When routed, Then its handler gets the data', async () => {
    const r = recorder();
    expect(await routeTypedMessage(r.handlers, { type: 'dialog-line', data: { text: 'hi' } }, true)).toBe('handled');
    expect(r.seen).toEqual([{ text: 'hi' }]);
  });

  it('Given a registered type from any other socket, When routed, Then it is refused and the handler never runs', async () => {
    const r = recorder();
    expect(await routeTypedMessage(r.handlers, { type: 'dialog-line', data: { text: 'hi' } }, false)).toBe('refused');
    expect(r.seen).toEqual([]);
  });

  it('Given a type no route is registered for, When routed, Then it is left for the existing handlers', async () => {
    const r = recorder();
    expect(await routeTypedMessage(r.handlers, { type: 'generate-map-request', data: {} }, true)).toBe('unrouted');
    expect(r.seen).toEqual([]);
  });
});
