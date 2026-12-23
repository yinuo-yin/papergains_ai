import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorizeMember } from './_auth.js';
import { BUDDY_RULES } from './_buddyRules.js';
import { makeChatLimiter } from './_chatLimits.js';
import { claudeProvider, ProviderError, type ChatMessage, type ChatProvider } from './_provider.js';

export const LIMITS = { question: 1000, context: 8000, turnText: 6000, turns: 10, answer: 6000 };

type Turn = { role: 'user' | 'assistant'; content: string };
type ChatRequest = { context: string; turns: Turn[] };

const isTurn = (t: unknown): t is Turn => {
  const { role, content } = (t ?? {}) as Partial<Turn>;
  return (role === 'user' || role === 'assistant') && typeof content === 'string' && content.trim() !== '';
};

/** Body: { context?: string, messages: [{ role: 'user' | 'assistant', content }] } ending with the user's question. Keeps the last LIMITS.turns. */
function parseChatRequest(body: unknown): ChatRequest | 'bad-request' | 'too-long' {
  const { context = '', messages } = (body ?? {}) as { context?: unknown; messages?: unknown };
  if (typeof context !== 'string' || !Array.isArray(messages) || !messages.every(isTurn)) return 'bad-request';
  const turns = messages.slice(-LIMITS.turns);
  if (turns.length === 0 || turns[turns.length - 1].role !== 'user') return 'bad-request';
  const question = turns[turns.length - 1].content;
  if (context.length > LIMITS.context || question.length > LIMITS.question || turns.some(t => t.content.length > LIMITS.turnText)) return 'too-long';
  return { context, turns };
}

/** Pass a provider to override the Claude one, and a limiter for a fake clock (tests). */
export function makeHandler(providerFor: () => ChatProvider | null, beginChat = makeChatLimiter()) {
  return async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return res.status(405).json({ error: 'bad-request' });

    const access = await authorizeMember(req);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const parsed = parseChatRequest(req.body);
    if (typeof parsed === 'string') return res.status(parsed === 'too-long' ? 413 : 400).json({ error: parsed });

    const provider = providerFor();
    if (!provider) return res.status(503).json({ error: 'buddy-unavailable', reason: 'no-key' });
    const permit = beginChat(access.uid);
    if (!permit.ok) {
      res.setHeader('Retry-After', String(permit.retryAfterS));
      return res.status(429).json({ error: 'rate-limited', retryAfter: permit.retryAfterS });
    }
    const system = [BUDDY_RULES, parsed.context].filter(Boolean).join('\n\n');
    const messages: ChatMessage[] = [{ role: 'system', content: system }, ...parsed.turns];
    try {
      const answer = await provider.send(messages);
      return res.json({ answer: answer.length > LIMITS.answer ? answer.slice(0, LIMITS.answer - 1) + '…' : answer });
    } catch (e) {
      if (e instanceof ProviderError && e.code === 'rate-limited') return res.status(429).json({ error: 'rate-limited' });
      if (e instanceof ProviderError && e.code === 'budget-used') return res.status(503).json({ error: 'budget-used' });
      return res.status(503).json({ error: 'buddy-unavailable', reason: e instanceof ProviderError ? e.reason : undefined });
    } finally {
      permit.done();
    }
  };
}

/**
 * POST /api/chat  { context?: string, messages: [{ role, content }] }  ->  { answer: string }
 *
 * The investment buddy. Members only (a signed-in member's Firebase ID token as `Authorization: Bearer`),
 * and closed when FIREBASE_PROJECT_ID is unset, so the key is never reachable without a member check.
 * Uses ANTHROPIC_API_KEY (server-side only) and optional ANTHROPIC_MODEL (default Claude Haiku 5.5). Stores and logs nothing: no message text,
 * answers or key are written anywhere, and the provider's error body never reaches the browser.
 *
 * The server prepends the buddy rules itself; `context` is only the portfolio summary. Each member gets
 * CHAT_LIMITS and one request at a time (see _chatLimits.ts); a refusal makes no provider call and carries
 * `retryAfter` (seconds) and a Retry-After header.
 *
 * Errors: { error } with 'sign-in-required' (401), 'members-only' (403), 'rate-limited' (429),
 * 'buddy-unavailable' and 'budget-used' (503, the prepaid AI credit has run out), plus 'bad-request' (400/405) and 'too-long' (413).
 */
export default makeHandler(() => {
  const key = process.env.ANTHROPIC_API_KEY;
  return key ? claudeProvider(key, process.env.ANTHROPIC_MODEL || undefined) : null;
});
