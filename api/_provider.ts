import Anthropic from '@anthropic-ai/sdk';

/**
 * The AI behind /api/chat. Swapping provider means a new adapter here; the route and the app do not
 * change. The underscore keeps Vercel from making this file a function.
 */
export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type ProviderErrorCode = 'rate-limited' | 'buddy-unavailable' | 'budget-used';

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

export const DEFAULT_MODEL = 'claude-haiku-5-5';
/** Adaptive thinking counts against this too, so leave room; answers are trimmed to LIMITS.answer anyway. */
export const MAX_OUTPUT_TOKENS = 8000;
export const CUT_SHORT_NOTE = '\n\n*(The answer was cut short. Ask the buddy to continue.)*';

/** Well inside the 60s the route is given. No SDK retries: a retry-after wait could outlast the route, and members have Retry. */
const TIMEOUT_MS = 30_000;

/** Claude through Anthropic's API. Low effort keeps answers quick and cheap, which suits chat. */
export function claudeProvider(apiKey: string, model = DEFAULT_MODEL): ChatProvider {
  const client = new Anthropic({ apiKey, timeout: TIMEOUT_MS, maxRetries: 0 });
  return {
    async send(messages) {
      const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
      let res: Anthropic.Message;
      try {
        res = await client.messages.create({
          model,
          max_tokens: MAX_OUTPUT_TOKENS,
          output_config: { effort: 'low' },
          ...(system && { system }),
          messages: messages.filter(m => m.role !== 'system').map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
        });
      } catch (e) {
        throw toProviderError(e);
      }
      if (res.stop_reason === 'refusal') throw new ProviderError('buddy-unavailable', 'declined');
      const text = res.content.map(b => (b.type === 'text' ? b.text : '')).join('').trim();
      if (!text) throw new ProviderError('buddy-unavailable', 'empty-answer');
      return res.stop_reason === 'max_tokens' ? text + CUT_SHORT_NOTE : text;
    },
  };
}

/** Maps SDK errors to short codes; the API's error text never leaves the server. */
function toProviderError(e: unknown): ProviderError {
  if (e instanceof Anthropic.RateLimitError) return new ProviderError('rate-limited');
  if (e instanceof Anthropic.APIConnectionTimeoutError) return new ProviderError('buddy-unavailable', 'timeout');
  if (e instanceof Anthropic.APIConnectionError) return new ProviderError('buddy-unavailable', 'network');
  // The prepaid credit has run out (402 billing_error); it comes back when the owner adds more.
  // An empty balance has also been reported as a 400 invalid_request_error, told apart only by its message.
  if (e instanceof Anthropic.APIError && (e.status === 402 || e.type === 'billing_error' || (e.status === 400 && /credit balance is too low/i.test(e.message)))) {
    return new ProviderError('budget-used');
  }
  if (e instanceof Anthropic.APIError) return new ProviderError('buddy-unavailable', `upstream-${e.status ?? 'error'}`);
  return new ProviderError('buddy-unavailable', 'network');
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
