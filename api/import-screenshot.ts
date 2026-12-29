import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorizeMember } from './_auth.js';
import { makeChatLimiter } from './_chatLimits.js';
import { ProviderError, readScreenshot, type ImageType } from './_provider.js';

export const SCREENSHOT_LIMITS = { perHour: 10, perDay: 10, attemptsPerDay: 30 };
/** Vercel rejects bodies over 4.5 MB with its own error page, so stop short of that. */
export const MAX_IMAGE_CHARS = 4_000_000;

/** How each accepted type starts in base64, so a mislabelled file is not sent on. */
const STARTS: Record<ImageType, string> = { 'image/png': 'iVBORw0KGgo', 'image/jpeg': '/9j/', 'image/webp': 'UklGR' };

/**
 * POST /api/import-screenshot  { image: base64, mediaType }  ->  { rows: [{ ticker, shares, costPerShare?, perShare?, marketValue?, cashKind? }] }
 *
 * Members only, like /api/chat, with the same ANTHROPIC_API_KEY and ANTHROPIC_MODEL. Each member gets
 * SCREENSHOT_LIMITS and one request at a time; a failed
 * read does not use one of the day's reads. Stores and logs nothing.
 */
export function makeHandler(begin = makeChatLimiter(Date.now, SCREENSHOT_LIMITS)) {
  return async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return res.status(405).json({ error: 'bad-request' });

    const access = await authorizeMember(req);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const { image, mediaType } = (req.body ?? {}) as { image?: unknown; mediaType?: ImageType };
    if (typeof image !== 'string' || !mediaType || !Object.hasOwn(STARTS, mediaType)) return res.status(400).json({ error: 'bad-request' });
    if (image.length > MAX_IMAGE_CHARS) return res.status(413).json({ error: 'too-large' });
    if (!image.startsWith(STARTS[mediaType])) return res.status(400).json({ error: 'bad-request' });

    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) return res.status(503).json({ error: 'unavailable', reason: 'no-key' });
    const permit = begin(access.uid);
    if (!permit.ok) {
      res.setHeader('Retry-After', String(permit.retryAfterS));
      return res.status(429).json({ error: 'rate-limited', retryAfter: permit.retryAfterS });
    }
    let failed = false;
    try {
      return res.json({ rows: await readScreenshot(key, image, mediaType, process.env.ANTHROPIC_MODEL || undefined) });
    } catch (e) {
      failed = true;
      const code = e instanceof ProviderError ? e.code : 'buddy-unavailable';
      // A short fixed code (e.g. upstream-400, timeout, no-rows) helps find the cause; never upstream text.
      const reason = e instanceof ProviderError ? e.reason : 'server-error';
      if (code === 'rate-limited') return res.status(429).json({ error: code });
      if (code === 'unreadable') return res.status(422).json({ error: code, reason });
      return res.status(503).json({ error: code === 'budget-used' ? code : 'unavailable', reason });
    } finally {
      permit.done(failed);
    }
  };
}

export default makeHandler();
