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
/** The largest request body the console reads: a command is one line. */
export const BODY_LIMIT = 64 * 1024;
/** Every response forbids framing, so no other page can overlay the console's buttons. */
const FRAMING: Readonly<Record<string, string>> = {
  'x-frame-options': 'DENY',
  'content-security-policy': "frame-ancestors 'none'",
};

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
  readonly headers: Readonly<Record<string, string>>;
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

/** A request before its body is read. */
type RequestHead = Omit<ConsoleRequest, 'body'>;

/** A body as node:http delivers it: data chunks, then end or error. */
export interface BodyStream {
  on(event: 'data' | 'end' | 'error', listener: (chunk?: unknown) => void): unknown;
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
  headers: FRAMING,
  body: JSON.stringify(value),
});
const empty = (status: number): ConsoleResponse => ({ status, headers: FRAMING, body: '' });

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

function isPage(head: RequestHead): boolean {
  return head.method === 'GET' && head.path === '/';
}

function headOf(req: IncomingMessage): RequestHead {
  return {
    method: req.method ?? 'GET',
    path: (req.url ?? '/').split('?')[0] ?? '/',
    headers: req.headers as Record<string, string | undefined>,
  };
}

function send(res: ServerResponse, out: ConsoleResponse): void {
  res.writeHead(out.status, { ...out.headers, ...(out.type ? { 'content-type': out.type } : {}) });
  res.end(out.body);
}

/** Answer 500 if the response can still be written; never throws. */
function sendFailure(res: ServerResponse): void {
  try {
    send(res, empty(500));
  } catch {
    // The response was already under way; the client sees a cut connection.
  }
}

/**
 * Read a body as text. Resolves null when the stream fails or the body
 * grows past `limit` bytes; never rejects.
 */
export function readBody(stream: BodyStream, limit: number): Promise<string | null> {
  return new Promise(resolve => {
    const chunks: Buffer[] = [];
    let size = 0;
    stream.on('data', chunk => {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      size += bytes.length;
      if (size > limit) resolve(null);
      else chunks.push(bytes);
    });
    stream.on('end', () => resolve(size > limit ? null : Buffer.concat(chunks).toString('utf8')));
    stream.on('error', () => resolve(null));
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
    const refused = this.refusal(req);
    if (refused) return refused;
    if (isPage(req)) {
      return {
        status: 200,
        type: 'text/html; charset=utf-8',
        headers: FRAMING,
        body: consolePage(this.options.token),
      };
    }
    return this.api(req);
  }

  /**
   * Why a request is refused from its head alone, before any body is read:
   * a host other than loopback, an API request without the token, or a body
   * announced over the limit. Null when it may go on.
   */
  private refusal(head: RequestHead): ConsoleResponse | null {
    if (!isLoopbackHost(head.headers.host, this.options.port)) return empty(403);
    if (isPage(head)) return null;
    if (head.headers['x-console-token'] !== this.options.token) return empty(403);
    if (Number(head.headers['content-length']) > BODY_LIMIT) return empty(413);
    return null;
  }

  /** Answer one node:http request: the head is checked, then the body read. */
  private async serve(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const head = headOf(req);
    const refused = this.refusal(head);
    if (refused) return send(res, refused);
    const body = head.method === 'POST' ? await readBody(req, BODY_LIMIT) : '';
    send(res, body === null ? empty(400) : await this.handle({ ...head, body }));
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
    const server = createServer((req, res) => {
      this.serve(req, res).catch(() => sendFailure(res));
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
