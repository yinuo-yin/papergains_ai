/**
 * Allow-list and validation for /api/finnhub, shared with the browser's own-key fallback.
 * The leading underscore keeps Vercel from turning this file into a function of its own.
 */

interface EndpointSpec {
  path: string;
  /** Query params the caller may set. Anything else is dropped. */
  params: readonly string[];
  /** Params the endpoint always needs, set here rather than by the caller. */
  fixed?: Record<string, string>;
}

export const FINNHUB_ENDPOINTS = {
  quote:          { path: '/quote',                params: ['symbol'] },
  profile:        { path: '/stock/profile2',       params: ['symbol'] },
  metric:         { path: '/stock/metric',         params: ['symbol'], fixed: { metric: 'all' } },
  calendar:       { path: '/calendar/earnings',    params: ['symbol', 'from', 'to'] },
  earnings:       { path: '/stock/earnings',       params: ['symbol'] },
  recommendation: { path: '/stock/recommendation', params: ['symbol'] },
} as const satisfies Record<string, EndpointSpec>;

export type FinnhubEndpoint = keyof typeof FINNHUB_ENDPOINTS;

export const TICKER = /^[A-Z0-9.-]{1,12}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isFinnhubEndpoint(name: unknown): name is FinnhubEndpoint {
  return typeof name === 'string' && Object.hasOwn(FINNHUB_ENDPOINTS, name);
}

/** Query string for Finnhub (without the token): allowed params plus the endpoint's fixed ones. */
export function finnhubSearch(endpoint: FinnhubEndpoint, params: Record<string, string>): URLSearchParams {
  const spec: EndpointSpec = FINNHUB_ENDPOINTS[endpoint];
  const search = new URLSearchParams(spec.fixed);
  for (const key of spec.params) {
    if (params[key] !== undefined) search.set(key, params[key]);
  }
  return search;
}

type Query = Record<string, string | string[] | undefined>;
export type ParsedRequest =
  | { ok: true; endpoint: FinnhubEndpoint; search: URLSearchParams }
  | { ok: false; error: string };

/** Validate a /api/finnhub query. Rejects unlisted endpoints, bad tickers and bad dates. */
export function parseFinnhubRequest(query: Query): ParsedRequest {
  const { endpoint } = query;
  if (!isFinnhubEndpoint(endpoint)) return { ok: false, error: 'unknown endpoint' };

  const params: Record<string, string> = {};
  for (const key of FINNHUB_ENDPOINTS[endpoint].params) {
    const value = query[key];
    if (typeof value !== 'string') return { ok: false, error: `${key} query param required` };
    const normalized = key === 'symbol' ? value.toUpperCase() : value;
    const valid = key === 'symbol' ? TICKER.test(normalized) : ISO_DATE.test(normalized);
    if (!valid) return { ok: false, error: `invalid ${key}` };
    params[key] = normalized;
  }
  return { ok: true, endpoint, search: finnhubSearch(endpoint, params) };
}

/**
 * Quotes go stale in a minute; profiles, calendars and ratings change at most daily.
 * `shared` responses (demo tickers) may sit in the CDN. Member-only ones must not: a CDN hit would
 * skip the sign-in check, so they are cached in the member's browser only (the tradeoff: every
 * member request reaches Finnhub, so the client's own cache and rate limiter matter more).
 */
export function cacheControlFor(endpoint: FinnhubEndpoint, shared = true): string {
  const quote = endpoint === 'quote';
  if (!shared) return `private, max-age=${quote ? 60 : 21600}`;
  return quote ? 'public, s-maxage=60, stale-while-revalidate=60' : 'public, s-maxage=21600, stale-while-revalidate=21600';
}

const DAY_MS = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Shared (CDN-cached) calendar responses get the window the app itself asks for, whatever the caller sent,
 * so varying from/to cannot make a fresh cache key that reaches Finnhub every time.
 */
export function pinCalendarWindow(search: URLSearchParams, now = Date.now()): URLSearchParams {
  const pinned = new URLSearchParams(search);
  pinned.set('from', isoDay(now - 10 * DAY_MS));
  pinned.set('to', isoDay(now + 100 * DAY_MS));
  return pinned;
}
