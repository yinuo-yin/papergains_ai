import { FINNHUB_ENDPOINTS, finnhubSearch, type FinnhubEndpoint } from '../../api/_finnhubRequest';

const DIRECT_BASE = 'https://finnhub.io/api/v1';

/** Thrown when the site has no Finnhub key and the user has not added their own. */
export class NoKeyError extends Error {
  constructor() {
    super('Add a Finnhub API key to load market data.');
  }
}

// Whether /api/finnhub works on this deployment. Remembered for the session; 'unknown' counts as yes.
let siteKey: 'unknown' | 'yes' | 'no' = 'unknown';
const listeners = new Set<() => void>();

function setSiteKey(next: typeof siteKey) {
  if (next === siteKey) return;
  siteKey = next;
  listeners.forEach(l => l());
}

export function subscribeSiteKey(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function siteHasNoKey(): boolean {
  return siteKey === 'no';
}

/** No server answered with data: no function (local dev, 404/HTML) or a function with no key set. */
async function siteKeyMissing(res: Response): Promise<boolean> {
  if (res.status === 404) return true;
  if (!res.headers.get('content-type')?.includes('application/json')) return res.ok;
  if (res.status !== 503) return false;
  const body = await res.clone().json().catch(() => null) as { error?: string } | null;
  return body?.error === 'no-site-key';
}

/**
 * GET one Finnhub endpoint. Tries this site's /api/finnhub first; if the site has no key,
 * falls back to calling Finnhub directly with the user's own key.
 */
export async function finnhubFetch(
  endpoint: FinnhubEndpoint,
  params: Record<string, string>,
  ownKey: string | null,
): Promise<Response> {
  const search = finnhubSearch(endpoint, params);

  if (siteKey !== 'no') {
    const res = await fetch(`/api/finnhub?${new URLSearchParams({ endpoint, ...params })}`);
    if (!(await siteKeyMissing(res))) {
      if (res.ok) setSiteKey('yes');
      return res;
    }
    setSiteKey('no');
  }

  if (!ownKey) throw new NoKeyError();
  search.set('token', ownKey);
  return fetch(`${DIRECT_BASE}${FINNHUB_ENDPOINTS[endpoint].path}?${search}`);
}
