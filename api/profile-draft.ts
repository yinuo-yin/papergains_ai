import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorizeMember } from './_auth.js';
import { makeChatLimiter } from './_chatLimits.js';
import { toLanguage } from './_language.js';
import { checkDraft, parseDraftRequest } from './_profileDraft.js';
import { ProviderError, draftProfile } from './_provider.js';

export const DRAFT_LIMITS = { perHour: 5, perDay: 5 };

/**
 * POST /api/profile-draft  { purpose, drop, avoid, experience, language? }  ->  { draft: { goal, style, rules, other } }
 *
 * Members only, like /api/chat, with the same ANTHROPIC_API_KEY and ANTHROPIC_MODEL. Only the typed answers are
 * sent on. Each member gets DRAFT_LIMITS and one request at a time. Stores and logs nothing.
 */
export function makeHandler(begin = makeChatLimiter(Date.now, DRAFT_LIMITS)) {
  return async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return res.status(405).json({ error: 'bad-request' });

    const access = await authorizeMember(req);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const answers = parseDraftRequest(req.body);
    if (typeof answers === 'string') return res.status(answers === 'too-long' ? 413 : 400).json({ error: answers });

    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) return res.status(503).json({ error: 'unavailable', reason: 'no-key' });
    const permit = begin(access.uid);
    if (!permit.ok) {
      res.setHeader('Retry-After', String(permit.retryAfterS));
      return res.status(429).json({ error: 'rate-limited', retryAfter: permit.retryAfterS });
    }
    try {
      const draft = checkDraft(await draftProfile(key, answers, process.env.ANTHROPIC_MODEL || undefined, toLanguage(req.body?.language)));
      if (!draft) return res.status(422).json({ error: 'unreadable', reason: 'empty-draft' });
      return res.json({ draft });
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
