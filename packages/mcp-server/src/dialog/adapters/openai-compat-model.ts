/**
 * The LanguageModel port over any OpenAI-compatible chat-completions endpoint
 * (Ollama now; a gateway later). The endpoint, model and key come from the
 * composition root; this adapter holds no default third-party URL.
 */

import type { LanguageModel, ModelMessage } from '../ports.js';

export interface OpenAiCompatModelOptions {
  /** Base URL ending in the API version, e.g. `http://127.0.0.1:11434/v1`. */
  readonly endpoint: string;
  readonly model: string;
  readonly apiKey?: string;
  readonly temperature?: number;
  /** Ask the endpoint for a JSON object. Off by default: some local models refuse it. */
  readonly structuredOutput?: boolean;
  /** Injected for tests; defaults to the global `fetch`. */
  readonly fetch?: typeof fetch;
}

export class OpenAiCompatModel implements LanguageModel {
  private readonly url: string;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly options: OpenAiCompatModelOptions) {
    this.url = `${options.endpoint.replace(/\/+$/, '')}/chat/completions`;
    this.fetchFn = options.fetch ?? fetch;
  }

  async complete(messages: readonly ModelMessage[], signal: AbortSignal): Promise<string> {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (this.options.apiKey) headers.authorization = `Bearer ${this.options.apiKey}`;
    const response = await this.fetchFn(this.url, {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        model: this.options.model,
        messages,
        temperature: this.options.temperature ?? 0.7,
        ...(this.options.structuredOutput ? { response_format: { type: 'json_object' } } : {}),
        stream: false,
      }),
    });
    if (!response.ok) throw new Error(`model endpoint answered ${response.status}`);
    const body = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
    const content = body.choices?.[0]?.message?.content;
    return typeof content === 'string' ? content : '';
  }
}
