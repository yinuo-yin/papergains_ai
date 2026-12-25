import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorizeMember } from './_auth.js';
import { makeChatLimiter } from './_chatLimits.js';
import { addConcerns, checkIdeas, parseIdeaRequest, peerTickers, pickCandidates, publicFacts, shortlist, type Candidate } from './_ideas.js';
import { toLanguage } from './_language.js';
import { loadMetrics } from './_metrics.js';
import { ProviderError, argueAgainst, suggestIdeas } from './_provider.js';

export const IDEA_LIMITS = { perHour: 5, perDay: 5 };

/**
 * POST /api/ideas  { cashPct, sector, sectors, holdings, profile?, language? }
 *   ->  { ideas: [{ ticker, name, sector, kind, why, risk, concern?, scorecard? }] }
 *
 * Members only, like /api/chat, with the same ANTHROPIC_API_KEY and ANTHROPIC_MODEL. Percentages and tickers only, plus
 * profile text if the member ticked it. Each member gets IDEA_LIMITS and one request at a time. Stores and logs nothing
 * about members.
 *
 * With FINNHUB_API_KEY set, candidates are first scored on public company figures. A second AI call, which sees only
 * the picks, says what could go wrong. Without either, the ideas still come back.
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
    const day = today();
    const unscored = pickCandidates(parsed, day);
    if (unscored.length === 0) return res.status(422).json({ error: 'unreadable', reason: 'no-candidates' });
    const permit = begin(access.uid);
    if (!permit.ok) {
      res.setHeader('Retry-After', String(permit.retryAfterS));
      return res.status(429).json({ error: 'rate-limited', retryAfter: permit.retryAfterS });
    }
    try {
      const finnhubKey = process.env.FINNHUB_API_KEY;
      const candidates: Candidate[] = finnhubKey ? shortlist(parsed, day, await loadMetrics(peerTickers(parsed, day), finnhubKey)) : unscored;
      const data = { ...parsed, candidates: candidates.map(c => ({ ...publicFacts(c), ...(c.scorecard && { score: Math.round(c.scorecard.score * 100) }) })) };
      const model = process.env.ANTHROPIC_MODEL || undefined;
      const language = toLanguage(req.body?.language);
      const raw = await suggestIdeas(key, data, candidates.map(c => c.ticker), model, language);
      const ideas = checkIdeas(raw, candidates);
      if (ideas.length === 0) return res.status(422).json({ error: 'unreadable', reason: 'no-ideas' });
      const concerns = await argueAgainst(key, ideas.map(publicFacts), model, language).catch(() => undefined);
      return res.json({ ideas: addConcerns(ideas, concerns) });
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
