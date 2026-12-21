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
export const DEFAULT_GEMINI_FALLBACKS = ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
/**
 * Gemini 3.x Flash models "think" before answering, and those hidden thinking tokens count against this
 * budget. At 1024 the thinking used most of it and answers stopped mid-sentence, so leave plenty of room.
 */
export const MAX_OUTPUT_TOKENS = 8192;
export const CUT_SHORT_NOTE = '\n\n*(The answer was cut short. Ask the buddy to continue.)*';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

type GeminiResponse = { candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[] };

/**
 * Free-tier Gemini models often answer 503 ("high demand") or hang for long spells, so a busy, slow or
 * missing model moves on to the next one in the list. Other errors (bad key, 400, 429) stop at once.
 */
const TRY_NEXT = /^(upstream-(404|5\d\d)|timeout|network)$/;

export function geminiProvider(apiKey: string, model = DEFAULT_GEMINI_MODEL, fallbacks: string[] = DEFAULT_GEMINI_FALLBACKS): ChatProvider {
  const models = [model, ...fallbacks.filter(m => m && m !== model)];
  return {
    async send(messages) {
      const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
      const body = JSON.stringify({
        ...(system && { systemInstruction: { parts: [{ text: system }] } }),
        contents: messages.filter(m => m.role !== 'system').map(m => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        generationConfig: { maxOutputTokens: MAX_OUTPUT_TOKENS },
      });
      const seen: string[] = [];
      for (const m of models) {
        try {
          return await callGemini(apiKey, m, body);
        } catch (e) {
          const reason = e instanceof ProviderError ? e.reason ?? '' : '';
          if (!TRY_NEXT.test(reason)) throw e;
          seen.push(reason.replace('upstream-', ''));
        }
      }
      // e.g. "tried-503-503-404": one short status per model, nothing from Google's reply
      throw new ProviderError('buddy-unavailable', `tried-${seen.join('-')}`.slice(0, 30));
    },
  };
}

async function callGemini(apiKey: string, model: string, body: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body,
      signal: AbortSignal.timeout(9_000),
    });
  } catch (e) {
    throw new ProviderError('buddy-unavailable', (e as Error)?.name === 'TimeoutError' ? 'timeout' : 'network');
  }
  if (res.status === 429) throw new ProviderError('rate-limited');
  if (!res.ok) throw new ProviderError('buddy-unavailable', `upstream-${res.status}`);
  const data = await res.json().catch(() => null) as GeminiResponse | null;
  const candidate = data?.candidates?.[0];
  const text = candidate?.content?.parts?.filter(p => !p.thought).map(p => p.text ?? '').join('').trim();
  if (!text) throw new ProviderError('buddy-unavailable', 'empty-answer'); // blocked or empty answer
  return candidate?.finishReason === 'MAX_TOKENS' ? text + CUT_SHORT_NOTE : text;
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
