import { describe, expect, it } from 'vitest';
import { OpenAiCompatModel } from './openai-compat-model.js';

type Call = { url: string; body: any; headers: Record<string, string> };

function fakeFetch(respond: (call: Call) => { status: number; json?: unknown }) {
  const calls: Call[] = [];
  const fn = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const call = { url: String(url), body: JSON.parse(String(init?.body)), headers: (init?.headers ?? {}) as Record<string, string> };
    calls.push(call);
    const r = respond(call);
    return new Response(JSON.stringify(r.json ?? {}), { status: r.status, headers: { 'content-type': 'application/json' } });
  };
  return { fn: fn as typeof fetch, calls };
}

const messages = [{ role: 'system' as const, content: 'You are Hesk.' }, { role: 'user' as const, content: 'Stew?' }];

describe('OpenAiCompatModel', () => {
  it('Given an endpoint and model, When asked, Then it posts the messages to chat completions and returns the reply text', async () => {
    const f = fakeFetch(() => ({ status: 200, json: { choices: [{ message: { content: '{"utterance":"Mutton.","factIds":[]}' } }] } }));
    const model = new OpenAiCompatModel({ endpoint: 'http://127.0.0.1:11434/v1', model: 'gemma4:e4b', fetch: f.fn });
    const text = await model.complete(messages, new AbortController().signal);
    expect(text).toBe('{"utterance":"Mutton.","factIds":[]}');
    expect(f.calls[0]!.url).toBe('http://127.0.0.1:11434/v1/chat/completions');
    expect(f.calls[0]!.body).toMatchObject({ model: 'gemma4:e4b', messages });
    expect(f.calls[0]!.body.response_format).toBeUndefined();
  });

  it('Given structured output is switched on, When asked, Then it asks for a JSON object', async () => {
    const f = fakeFetch(() => ({ status: 200, json: { choices: [{ message: { content: 'x' } }] } }));
    await new OpenAiCompatModel({ endpoint: 'http://x/v1', model: 'm', structuredOutput: true, fetch: f.fn }).complete(messages, new AbortController().signal);
    expect(f.calls[0]!.body.response_format).toEqual({ type: 'json_object' });
  });

  it('Given an API key, When asked, Then it is sent as a bearer token', async () => {
    const f = fakeFetch(() => ({ status: 200, json: { choices: [{ message: { content: 'x' } }] } }));
    await new OpenAiCompatModel({ endpoint: 'https://gw.example/v1/', model: 'm', apiKey: 'k1', fetch: f.fn }).complete(messages, new AbortController().signal);
    expect(f.calls[0]!.url).toBe('https://gw.example/v1/chat/completions');
    expect(f.calls[0]!.headers.authorization).toBe('Bearer k1');
  });

  it('Given an error status, When asked, Then it rejects', async () => {
    const f = fakeFetch(() => ({ status: 500, json: { error: 'boom' } }));
    await expect(new OpenAiCompatModel({ endpoint: 'http://x/v1', model: 'm', fetch: f.fn }).complete(messages, new AbortController().signal)).rejects.toThrow(/500/);
  });

  it('Given a response with no choices, When asked, Then it returns an empty string', async () => {
    const f = fakeFetch(() => ({ status: 200, json: {} }));
    expect(await new OpenAiCompatModel({ endpoint: 'http://x/v1', model: 'm', fetch: f.fn }).complete(messages, new AbortController().signal)).toBe('');
  });
});
