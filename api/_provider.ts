/**
 * The AI behind /api/chat. Swapping provider (or moving to a paid Gemini key) means a new adapter here;
 * the route and the app do not change. The underscore keeps Vercel from making this file a function.
 */
export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type ProviderErrorCode = 'rate-limited' | 'buddy-unavailable';

/** Carries only a short code, never the provider's error body, so nothing upstream can reach the browser. */
export class ProviderError extends Error {
  code: ProviderErrorCode;
  /** Short fixed diagnostic such as 'upstream-404' or 'timeout'; never upstream text. */
  reason?: string;
  constructor(code: ProviderErrorCode, reason?: string) { super(code); this.code = code; this.reason = reason; }
}

export interface ChatProvider {
  send(messages: ChatMessage[]): Promise<string>;
}

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
export const MAX_OUTPUT_TOKENS = 1024;
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

type GeminiResponse = { candidates?: { content?: { parts?: { text?: string }[] } }[] };

export function geminiProvider(apiKey: string, model = DEFAULT_GEMINI_MODEL): ChatProvider {
  return {
    async send(messages) {
      const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
      const body = {
        ...(system && { systemInstruction: { parts: [{ text: system }] } }),
        contents: messages.filter(m => m.role !== 'system').map(m => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS },
      };
      let res: Response;
      try {
        res = await fetch(`${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(25_000),
        });
      } catch (e) {
        throw new ProviderError('buddy-unavailable', (e as Error)?.name === 'TimeoutError' ? 'timeout' : 'network');
      }
      if (res.status === 429) throw new ProviderError('rate-limited');
      if (!res.ok) throw new ProviderError('buddy-unavailable', `upstream-${res.status}`);
      const data = await res.json().catch(() => null) as GeminiResponse | null;
      const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text ?? '').join('').trim();
      if (!text) throw new ProviderError('buddy-unavailable', 'empty-answer'); // blocked or empty answer
      return text;
    },
  };
}

/** For tests: records what it was sent and replies with `reply`, or throws `error`. */
export function fakeProvider(reply = 'fake answer', error?: ProviderError): ChatProvider & { calls: ChatMessage[][] } {
  const calls: ChatMessage[][] = [];
  return {
    calls,
    async send(messages) {
      calls.push(messages);
      if (error) throw error;
      return reply;
    },
  };
}
