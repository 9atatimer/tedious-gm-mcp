import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { settle } from '../testing/fakes.js';
import { BODY_LIMIT, WebConsole, readBody } from './web-console.js';
import { consolePage } from './web-console-page.js';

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

/** A server that never opens a socket: it records where it was asked to listen. */
class FakeServer extends EventEmitter {
  listening: unknown[] = [];
  listener: ((req: never, res: never) => void) | undefined;
  listen(port: number, host: string): this {
    this.listening = [port, host];
    return this;
  }
  close(): this {
    return this;
  }
}

/** A request as node:http hands it over: headers up front, the body as events. */
class FakeRequest extends EventEmitter {
  url = '/api/command';
  constructor(
    readonly method: string,
    readonly headers: Record<string, string>
  ) {
    super();
  }
}

/** A response that records what was written. */
class FakeResponse {
  status = 0;
  headers: Record<string, string> = {};
  body: string | undefined;
  writeHead(status: number, headers: Record<string, string>): this {
    this.status = status;
    this.headers = headers;
    return this;
  }
  end(body: string): this {
    this.body = body;
    return this;
  }
}

/** A console listening on a fake server, and a way to send it one request. */
function served() {
  const { console, commands } = make();
  const server = new FakeServer();
  console.listen(
    () => {},
    listener => {
      server.listener = listener as never;
      return server;
    }
  );
  const send = (req: FakeRequest): FakeResponse => {
    const res = new FakeResponse();
    server.listener?.(req as never, res as never);
    return res;
  };
  return { send, commands };
}

const FRAMING = {
  'x-frame-options': 'DENY',
  'content-security-policy': "frame-ancestors 'none'",
};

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

  it('Given the console port is taken, When the server reports the error, Then the console hears it and nothing throws', () => {
    // Port 70000 is out of range, so the old code throws before it can bind a real socket.
    const console = new WebConsole({
      token: 'tok',
      port: 70000,
      snapshot: async () => view,
      command: async () => {},
    });
    const server = new FakeServer();
    const onError = vi.fn();
    expect(() => console.listen(onError, () => server)).not.toThrow();
    expect(server.listening).toEqual([70000, '127.0.0.1']);
    const inUse = Object.assign(new Error('listen EADDRINUSE'), { code: 'EADDRINUSE' });
    expect(() => server.emit('error', inUse)).not.toThrow();
    expect(onError).toHaveBeenCalledWith(inUse);
  });

  it('Given a request from another host, When it arrives, Then it is refused before its body is read', async () => {
    const { send } = served();
    const req = new FakeRequest('POST', { host: 'evil.example:31416', 'x-console-token': 'tok' });
    const res = send(req);
    await settle();
    expect(res.status).toBe(403);
    expect(req.listenerCount('data')).toBe(0);
  });

  it('Given an API request without the token, When it arrives, Then it is refused before its body is read', async () => {
    const { send } = served();
    const req = new FakeRequest('POST', { host: '127.0.0.1:31416' });
    const res = send(req);
    await settle();
    expect(res.status).toBe(403);
    expect(req.listenerCount('data')).toBe(0);
  });

  it('Given a body larger than the limit, When it is announced, Then it is refused unread', async () => {
    const { send } = served();
    const req = new FakeRequest('POST', { ...local, 'content-length': String(BODY_LIMIT + 1) });
    const res = send(req);
    await settle();
    expect(res.status).toBe(413);
    expect(req.listenerCount('data')).toBe(0);
  });

  it('Given a request aborted mid-body, When the stream fails, Then it gets a 400 and nothing runs', async () => {
    const { send, commands } = served();
    const req = new FakeRequest('POST', local);
    const res = send(req);
    req.emit('data', '{"text":');
    req.emit('error', new Error('aborted'));
    await settle();
    expect(res.status).toBe(400);
    expect(commands).toEqual([]);
  });

  it('Given a command over the wire, When its body arrives, Then it runs', async () => {
    const { send, commands } = served();
    const req = new FakeRequest('POST', local);
    const res = send(req);
    req.emit('data', '{"text":"!npc stop"}');
    req.emit('end');
    await settle();
    expect(res.status).toBe(204);
    expect(commands).toEqual(['!npc stop']);
  });
  it('Given any console response, When it is sent, Then no other page may frame it', async () => {
    const { console } = make();
    const page = await console.handle({
      method: 'GET',
      path: '/',
      headers: { host: '127.0.0.1:31416' },
      body: '',
    });
    expect(page.headers).toMatchObject(FRAMING);
    const { send } = served();
    const refused = send(new FakeRequest('POST', { host: 'evil.example:31416' }));
    await settle();
    expect(refused.headers).toMatchObject(FRAMING);
  });
});

describe('readBody', () => {
  it('Given a body that arrives whole, When read, Then its text is returned', async () => {
    const stream = new EventEmitter();
    const body = readBody(stream, 16);
    stream.emit('data', Buffer.from('{"a":'));
    stream.emit('data', '1}');
    stream.emit('end');
    expect(await body).toBe('{"a":1}');
  });

  it('Given a stream that fails, When read, Then it resolves null and never rejects', async () => {
    const stream = new EventEmitter();
    const body = readBody(stream, 16);
    stream.emit('error', new Error('aborted'));
    expect(await body).toBeNull();
  });

  it('Given a body over the limit, When read, Then it resolves null', async () => {
    const stream = new EventEmitter();
    const body = readBody(stream, 4);
    stream.emit('data', 'too long');
    stream.emit('end');
    expect(await body).toBeNull();
  });
});

describe('consolePage', () => {
  it('Given a view that names a problem, When the page renders it, Then the problem is shown as text and the notices still render', () => {
    const page = consolePage('tok');
    expect(page).toContain('id="problem"');
    expect(page).toContain('.textContent = v.problem');
    // Notices render before anything that reads the scene view.
    expect(page.indexOf("getElementById('notices')")).toBeLessThan(page.indexOf('v.npcs'));
  });
});
