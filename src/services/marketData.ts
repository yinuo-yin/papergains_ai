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

const isJson = (res: Response) => res.headers.get('content-type')?.includes('application/json') ?? false;

/**
 * True only when the site cannot serve data: the function's explicit JSON 503 no-site-key, or a
 * non-JSON answer before any good JSON one (no function at all, as in local dev). Once the site
 * has answered JSON, a non-JSON page (a platform or protection page) is a failed request instead,
 * so it throws and never switches the site to the own-key flow.
 */
async function siteKeyMissing(res: Response): Promise<boolean> {
  if (!isJson(res)) {
    if (siteKey === 'yes') throw new Error(`Market data request failed (${res.status}, not JSON)`);
    return true;
  }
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
    console.warn(`/api/finnhub unusable (${res.status}, ${res.headers.get('content-type')}); using own key`);
    setSiteKey('no');
  }

  if (!ownKey) throw new NoKeyError();
  search.set('token', ownKey);
  return fetch(`${DIRECT_BASE}${FINNHUB_ENDPOINTS[endpoint].path}?${search}`);
}
