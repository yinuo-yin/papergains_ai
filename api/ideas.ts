import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorizeMember } from './_auth.js';
import { makeChatLimiter } from './_chatLimits.js';
import { checkIdeas, parseIdeaRequest, pickCandidates } from './_ideas.js';
import { toLanguage } from './_language.js';
import { ProviderError, suggestIdeas } from './_provider.js';

export const IDEA_LIMITS = { perHour: 5, perDay: 5 };

/**
 * POST /api/ideas  { cashPct, sector, sectors, holdings, profile?, language? }  ->  { ideas: [{ ticker, name, sector, kind, why, risk }] }
 *
 * Members only, like /api/chat, with the same ANTHROPIC_API_KEY and ANTHROPIC_MODEL. Percentages and tickers only, plus
 * profile text if the member ticked it. Each member gets IDEA_LIMITS and one request at a time. Stores and logs nothing.
 */
export function makeHandler(begin = makeChatLimiter(Date.now, IDEA_LIMITS), today = () => Math.floor(Date.now() / 86_400_000)) {
  return async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return res.status(405).json({ error: 'bad-request' });

    const access = await authorizeMember(req);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const parsed = parseIdeaRequest(req.body);
    if (typeof parsed === 'string') return res.status(parsed === 'too-long' ? 413 : 400).json({ error: parsed });

    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) return res.status(503).json({ error: 'unavailable', reason: 'no-key' });
    const candidates = pickCandidates(parsed, today());
    if (candidates.length === 0) return res.status(422).json({ error: 'unreadable', reason: 'no-candidates' });
    const permit = begin(access.uid);
    if (!permit.ok) {
      res.setHeader('Retry-After', String(permit.retryAfterS));
      return res.status(429).json({ error: 'rate-limited', retryAfter: permit.retryAfterS });
    }
    try {
      const data = { ...parsed, candidates: candidates.map(({ ticker, name, sector }) => ({ ticker, name, sector })) };
      const raw = await suggestIdeas(key, data, candidates.map(c => c.ticker), process.env.ANTHROPIC_MODEL || undefined, toLanguage(req.body?.language));
      const ideas = checkIdeas(raw, candidates);
      if (ideas.length === 0) return res.status(422).json({ error: 'unreadable', reason: 'no-ideas' });
      return res.json({ ideas });
    } catch (e) {
      const code = e instanceof ProviderError ? e.code : 'buddy-unavailable';
      const reason = e instanceof ProviderError ? e.reason : 'server-error';
      if (code === 'rate-limited') return res.status(429).json({ error: code });
      if (code === 'unreadable') return res.status(422).json({ error: code, reason });
      return res.status(503).json({ error: code === 'budget-used' ? code : 'unavailable', reason });
    } finally {
      permit.done();
    }
  };
}

export default makeHandler();
