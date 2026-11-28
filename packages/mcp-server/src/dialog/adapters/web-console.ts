/**
 * The GM's web console (ARCHITECTURE.npc-dialog.md, amended: the GM's surface
 * is a web UI served by the MCP server). Loopback only; every request but the
 * page needs the token minted at start, and every request must name the
 * loopback host, so no other origin can read or drive it.
 *
 * `handle` is a plain request -> response function; `listen` is the only
 * code that touches node:http.
 */

import {
  createServer as createNodeServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import type { GmView } from '../domain/gm-view.js';
import type { NoticeDescription } from '../domain/notices.js';
import { consolePage } from './web-console-page.js';

// Constants

const NOTICE_LIMIT = 100;
const LOOPBACK = '127.0.0.1';

// Types

export interface ConsoleRequest {
  readonly method: string;
  readonly path: string;
  readonly headers: Readonly<Record<string, string | undefined>>;
  readonly body: string;
}

export interface ConsoleResponse {
  readonly status: number;
  readonly type?: string;
  readonly body: string;
}

export interface ConsoleNotice extends NoticeDescription {
  readonly at: string;
}

export interface WebConsoleOptions {
  readonly token: string;
  readonly port: number;
  readonly snapshot: () => Promise<GmView>;
  readonly command: (text: string) => Promise<void>;
}

/** The part of a node:http server the console uses. */
export interface ConsoleServer {
  on(event: 'error', listener: (error: Error) => void): unknown;
  listen(port: number, host: string): unknown;
  close(): unknown;
}

/** Make a server that answers each request with `listener`. */
export type ServerFactory = (
  listener: (req: IncomingMessage, res: ServerResponse) => void
) => ConsoleServer;

// Helpers

const json = (status: number, value: unknown): ConsoleResponse => ({
  status,
  type: 'application/json',
  body: JSON.stringify(value),
});
const empty = (status: number): ConsoleResponse => ({ status, body: '' });

function isLoopbackHost(host: string | undefined, port: number): boolean {
  return host === `${LOOPBACK}:${port}` || host === `localhost:${port}`;
}

function commandText(body: string): string | null {
  try {
    const text = (JSON.parse(body) as { text?: unknown })?.text;
    return typeof text === 'string' && text.trim() ? text.trim() : null;
  } catch {
    return null;
  }
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

// Adapter

export class WebConsole {
  private readonly options: WebConsoleOptions;
  private readonly log: ConsoleNotice[] = [];

  constructor(options: WebConsoleOptions) {
    this.options = options;
  }

  /** Keep a worded GM notice for the console, newest last. */
  publish(notice: NoticeDescription): void {
    this.log.push({ ...notice, at: new Date().toISOString() });
    if (this.log.length > NOTICE_LIMIT) this.log.splice(0, this.log.length - NOTICE_LIMIT);
  }

  notices(): readonly ConsoleNotice[] {
    return this.log;
  }

  /** Answer one request. */
  async handle(req: ConsoleRequest): Promise<ConsoleResponse> {
    if (!isLoopbackHost(req.headers.host, this.options.port)) return empty(403);
    if (req.method === 'GET' && req.path === '/') {
      return {
        status: 200,
        type: 'text/html; charset=utf-8',
        body: consolePage(this.options.token),
      };
    }
    if (req.headers['x-console-token'] !== this.options.token) return empty(403);
    return this.api(req);
  }

  private async api(req: ConsoleRequest): Promise<ConsoleResponse> {
    if (req.method === 'GET' && req.path === '/api/view') {
      return json(200, { view: await this.options.snapshot(), notices: this.log });
    }
    if (req.method === 'POST' && req.path === '/api/command') {
      const text = commandText(req.body);
      if (!text) return empty(400);
      await this.options.command(text);
      return empty(204);
    }
    return empty(404);
  }

  /**
   * Serve the console on the loopback interface. Never throws: a server that
   * cannot listen (the port taken, say) reports through `onError`.
   */
  listen(
    onError: (error: Error) => void,
    createServer: ServerFactory = createNodeServer
  ): ConsoleServer {
    const server = createServer(async (req, res) => {
      const out = await this.handle({
        method: req.method ?? 'GET',
        path: (req.url ?? '/').split('?')[0] ?? '/',
        headers: req.headers as Record<string, string | undefined>,
        body: await readBody(req),
      }).catch(() => empty(500));
      res.writeHead(out.status, out.type ? { 'content-type': out.type } : {});
      res.end(out.body);
    });
    server.on('error', onError);
    try {
      server.listen(this.options.port, LOOPBACK);
    } catch (error) {
      onError(error instanceof Error ? error : new Error(String(error)));
    }
    return server;
  }
}
