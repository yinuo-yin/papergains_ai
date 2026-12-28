import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorizeMember, isOwner } from './_auth.js';
import { BUDDY_RULES } from './_buddyRules.js';
import { answerIn, toLanguage, type Language } from './_language.js';
import { makeChatLimiter } from './_chatLimits.js';
import { lookUp } from './_lookup.js';
import { claudeProvider, CUT_SHORT_NOTE, geminiProvider, ProviderError, type ChatMessage, type ChatProvider } from './_provider.js';

export const LIMITS = { question: 1000, context: 40_000, turnText: 6000, turns: 10, answer: 6000 };

type Turn = { role: 'user' | 'assistant'; content: string };
/** 'gemini' is the free Gemini tier, which only the owner may pick (for testing); everyone else gets Claude. */
export type AiChoice = 'claude' | 'gemini';
type ChatRequest = { context: string; turns: Turn[]; ai: AiChoice; language: Language };

const isTurn = (t: unknown): t is Turn => {
  const { role, content } = (t ?? {}) as Partial<Turn>;
  return (role === 'user' || role === 'assistant') && typeof content === 'string' && content.trim() !== '';
};

const CUT_SHORT_NOTE_ZH = '\n\n*（回答被截断了。请让投资助手继续。）*';

/** Body: { context?: string, language?: 'en' | 'zh', messages: [{ role: 'user' | 'assistant', content }] } ending with the user's question. Keeps the last LIMITS.turns. */
function parseChatRequest(body: unknown): ChatRequest | 'bad-request' | 'too-long' {
  const { context = '', messages, ai = 'claude', language } = (body ?? {}) as { context?: unknown; messages?: unknown; ai?: unknown; language?: unknown };
  if (ai !== 'claude' && ai !== 'gemini') return 'bad-request';
  if (typeof context !== 'string' || !Array.isArray(messages) || !messages.every(isTurn)) return 'bad-request';
  const turns = messages.slice(-LIMITS.turns);
  if (turns.length === 0 || turns[turns.length - 1].role !== 'user') return 'bad-request';
  const question = turns[turns.length - 1].content;
  if (context.length > LIMITS.context || question.length > LIMITS.question || turns.some(t => t.content.length > LIMITS.turnText)) return 'too-long';
  return { context, turns, ai, language: toLanguage(language) };
}

/** Pass a provider factory to override the real ones, a limiter for a fake clock and an owner check (tests). */
export function makeHandler(providerFor: (ai: AiChoice) => ChatProvider | null, beginChat = makeChatLimiter(), ownerCheck = isOwner) {
  return async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return res.status(405).json({ error: 'bad-request' });

    const access = await authorizeMember(req);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const parsed = parseChatRequest(req.body);
    if (typeof parsed === 'string') return res.status(parsed === 'too-long' ? 413 : 400).json({ error: parsed });

    // Checked on the server: hiding the switch in the app is not enough.
    if (parsed.ai === 'gemini' && !await ownerCheck(req, access.uid)) return res.status(403).json({ error: 'owner-only' });
    const provider = providerFor(parsed.ai);
    if (!provider) return res.status(503).json({ error: 'buddy-unavailable', reason: 'no-key' });
    const permit = beginChat(access.uid);
    if (!permit.ok) {
      res.setHeader('Retry-After', String(permit.retryAfterS));
      return res.status(429).json({ error: 'rate-limited', retryAfter: permit.retryAfterS });
    }
    const system = [BUDDY_RULES, parsed.context, answerIn(parsed.language)].filter(Boolean).join('\n\n');
    const messages: ChatMessage[] = [{ role: 'system', content: system }, ...parsed.turns];
    try {
      let answer = await provider.send(messages);
      if (parsed.language === 'zh') answer = answer.replace(CUT_SHORT_NOTE, CUT_SHORT_NOTE_ZH);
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
 * POST /api/chat  { context?: string, messages: [{ role, content }], ai?: 'claude' | 'gemini', language?: 'en' | 'zh' }  ->  { answer: string }
 *
 * The investment buddy. Members only (a signed-in member's Firebase ID token as `Authorization: Bearer`),
 * and closed when FIREBASE_PROJECT_ID is unset, so the key is never reachable without a member check.
 * Uses ANTHROPIC_API_KEY (server-side only) and optional ANTHROPIC_MODEL (default Claude Haiku 5.5). The owner may pick
 * ai: 'gemini' to test on the free tier with GEMINI_API_KEY (optional GEMINI_MODEL / GEMINI_FALLBACK_MODELS); others get 403 'owner-only'. Stores and logs nothing: no message text,
 * answers or key are written anywhere, and the provider's error body never reaches the browser.
 *
 * With FINNHUB_API_KEY set, Claude may look up public market data by ticker (see _lookup.ts); only tickers go to Finnhub.
 *
 * The server prepends the buddy rules itself; `context` is only the portfolio summary. Each member gets
 * CHAT_LIMITS and one request at a time (see _chatLimits.ts); a refusal makes no provider call and carries
 * `retryAfter` (seconds) and a Retry-After header.
 *
 * Errors: { error } with 'sign-in-required' (401), 'members-only' (403), 'rate-limited' (429),
 * 'buddy-unavailable' and 'budget-used' (503, the prepaid AI credit has run out), plus 'bad-request' (400/405) and 'too-long' (413).
 */
export default makeHandler(ai => {
  const env = process.env;
  if (ai === 'gemini') {
    const fallbacks = env.GEMINI_FALLBACK_MODELS?.split(',').map(m => m.trim()).filter(Boolean);
    return env.GEMINI_API_KEY ? geminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL || undefined, fallbacks?.length ? fallbacks : undefined) : null;
  }
  const marketKey = env.FINNHUB_API_KEY;
  return env.ANTHROPIC_API_KEY
    ? claudeProvider(env.ANTHROPIC_API_KEY, env.ANTHROPIC_MODEL || undefined, marketKey ? ticker => lookUp(ticker, marketKey) : undefined)
    : null;
});
