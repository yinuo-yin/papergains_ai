import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorize } from './_auth.js';
import { FINNHUB_ENDPOINTS, cacheControlFor, parseFinnhubRequest, pinCalendarWindow } from './_finnhubRequest.js';

/**
 * GET /api/finnhub?endpoint=quote&symbol=AAPL[&from=YYYY-MM-DD&to=YYYY-MM-DD]
 *
 * Calls Finnhub with the site's key (FINNHUB_API_KEY, server-side only) so visitors
 * need no key of their own. Only the endpoints in FINNHUB_ENDPOINTS are reachable.
 *
 * Needs `Authorization: Bearer <Firebase ID token>` of a member, except for the demo's own tickers
 * (and always open when FIREBASE_PROJECT_ID is unset).
 *
 * Returns: Finnhub's JSON, unchanged
 * Errors:  { error: string }. 503 'no-site-key' means this deployment has no key set.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return res.status(503).json({ error: 'no-site-key' });

  const parsed = parseFinnhubRequest(req.query);
  if (!parsed.ok) return res.status(400).json({ error: parsed.error });

  const access = await authorize(req, parsed.search.get('symbol') ?? '');
  if (!access.ok) return res.status(access.status).json({ error: access.error });

  const search = access.shared && parsed.endpoint === 'calendar' ? pinCalendarWindow(parsed.search) : new URLSearchParams(parsed.search);
  search.set('token', key);
  const url = `https://finnhub.io/api/v1${FINNHUB_ENDPOINTS[parsed.endpoint].path}?${search}`;

  try {
    const upstream = await fetch(url);
    if (upstream.status === 429 || upstream.status === 403) {
      return res.status(upstream.status).json({ error: `Finnhub returned ${upstream.status}` });
    }
    // A rejected site key is our problem, not the caller's, so it is not passed on as a 401.
    if (!upstream.ok) return res.status(502).json({ error: `Finnhub returned ${upstream.status}` });

    res.setHeader('Cache-Control', cacheControlFor(parsed.endpoint, access.shared));
    return res.json(await upstream.json());
  } catch {
    return res.status(502).json({ error: 'Finnhub request failed' });
  }
}
