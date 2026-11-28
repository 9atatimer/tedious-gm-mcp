import { describe, expect, it } from 'vitest';
import { WebConsole } from './web-console.js';

const view = { running: false, npcs: [], dispositions: [], unlocks: [] };

function make() {
  const commands: string[] = [];
  const console = new WebConsole({
    token: 'tok',
    port: 31416,
    snapshot: async () => view,
    command: async text => {
      commands.push(text);
    },
  });
  return { console, commands };
}
const local = { host: '127.0.0.1:31416', 'x-console-token': 'tok' };

describe('WebConsole', () => {
  it('Given the GM opens the console, When the page is served, Then it carries the token and no other origin can reach it', async () => {
    const { console } = make();
    const page = await console.handle({
      method: 'GET',
      path: '/',
      headers: { host: '127.0.0.1:31416' },
      body: '',
    });
    expect(page.status).toBe(200);
    expect(page.body).toContain('"tok"');
    expect(
      (
        await console.handle({
          method: 'GET',
          path: '/',
          headers: { host: 'evil.example:31416' },
          body: '',
        })
      ).status
    ).toBe(403);
  });

  it('Given the token, When the view is asked for, Then it holds the scene view and the worded notices, newest last', async () => {
    const { console } = make();
    console.publish({ text: 'Eden asked Tobin about secret F12', urgent: true });
    const res = await console.handle({
      method: 'GET',
      path: '/api/view',
      headers: local,
      body: '',
    });
    expect(res.status).toBe(200);
    expect(JSON.parse(res.body)).toEqual({
      view,
      notices: [
        { text: 'Eden asked Tobin about secret F12', urgent: true, at: expect.any(String) },
      ],
    });
  });

  it('Given a command from the console, When posted with the token, Then it runs as the GM typed it', async () => {
    const { console, commands } = make();
    const res = await console.handle({
      method: 'POST',
      path: '/api/command',
      headers: local,
      body: JSON.stringify({ text: '!npc silence tobin' }),
    });
    expect(res.status).toBe(204);
    expect(commands).toEqual(['!npc silence tobin']);
  });

  it('Given a request without the token or with a bad body, When it arrives, Then nothing runs', async () => {
    const { console, commands } = make();
    expect(
      (
        await console.handle({
          method: 'POST',
          path: '/api/command',
          headers: { host: '127.0.0.1:31416' },
          body: '{"text":"!npc stop"}',
        })
      ).status
    ).toBe(403);
    expect(
      (
        await console.handle({
          method: 'POST',
          path: '/api/command',
          headers: local,
          body: 'not json',
        })
      ).status
    ).toBe(400);
    expect(
      (await console.handle({ method: 'GET', path: '/api/nothing', headers: local, body: '' }))
        .status
    ).toBe(404);
    expect(commands).toEqual([]);
  });

  it('Given many notices, When published, Then only the most recent are kept', () => {
    const { console } = make();
    for (let i = 0; i < 120; i++) console.publish({ text: `n${i}`, urgent: false });
    expect(console.notices().length).toBe(100);
    expect(console.notices().at(-1)?.text).toBe('n119');
  });
});
