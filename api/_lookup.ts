// The buddy's look_up tool: public figures for one ticker from Finnhub, as compact text. Only the ticker is sent.
import { FINNHUB_ENDPOINTS, TICKER, finnhubSearch, type FinnhubEndpoint } from './_finnhubRequest.js';

export const LOOKUP_TIMEOUT_MS = 5_000;
const DAY_MS = 86_400_000;

const METRICS = {
  'P/E (TTM)': 'peTTM',
  'P/S (TTM)': 'psTTM',
  'gross margin %': 'grossMarginTTM',
  'operating margin %': 'operatingMarginTTM',
  'net margin %': 'netProfitMarginTTM',
  'sales growth % YoY': 'revenueGrowthTTMYoy',
  'EPS growth % YoY': 'epsGrowthTTMYoy',
};

type Quote = { c?: number; dp?: number };
type Profile = { name?: string; finnhubIndustry?: string };
type Metric = { metric?: Record<string, unknown> };
type Rating = { period?: string; strongBuy?: number; buy?: number; hold?: number; sell?: number; strongSell?: number };
type Calendar = { earningsCalendar?: { date?: string; epsEstimate?: number | null }[] };

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export async function lookUp(ticker: string, key: string, now = Date.now()): Promise<string> {
  const symbol = ticker.trim().toUpperCase();
  if (!TICKER.test(symbol)) return 'Not a valid ticker.';
  const signal = AbortSignal.timeout(LOOKUP_TIMEOUT_MS);
  const get = async <T>(endpoint: FinnhubEndpoint, params: Record<string, string> = {}): Promise<T | null> => {
    const search = finnhubSearch(endpoint, { symbol, ...params });
    search.set('token', key);
    try {
      const res = await fetch(`https://finnhub.io/api/v1${FINNHUB_ENDPOINTS[endpoint].path}?${search}`, { signal });
      return res.ok ? await res.json() as T : null;
    } catch {
      return null;
    }
  };
  const today = new Date(now).toISOString().slice(0, 10);
  const [quote, profile, metric, ratings, calendar] = await Promise.all([
    get<Quote>('quote'),
    get<Profile>('profile'),
    get<Metric>('metric'),
    get<Rating[]>('recommendation'),
    get<Calendar>('calendar', { from: today, to: new Date(now + 100 * DAY_MS).toISOString().slice(0, 10) }),
  ]);
  if (!quote?.c) return `No market data for ${symbol}.`;

  const figures = metric?.metric ?? {};
  const about = [profile?.name, profile?.finnhubIndustry].filter(Boolean).join(', ');
  const lines = [
    about ? `${symbol} (${about})` : symbol,
    `price ${quote.c}${isNumber(quote.dp) ? `, day ${quote.dp.toFixed(2)}%` : ''}`,
  ];
  const low = figures['52WeekLow'], high = figures['52WeekHigh'];
  if (isNumber(low) && isNumber(high)) lines.push(`52-week ${low} to ${high}`);
  const ratios = Object.entries(METRICS).flatMap(([label, name]) => {
    const v = figures[name];
    return isNumber(v) ? [`${label} ${v.toFixed(1)}`] : [];
  });
  if (ratios.length) lines.push(ratios.join(', '));
  const rating = Array.isArray(ratings) ? [...ratings].sort((a, b) => String(b.period).localeCompare(String(a.period)))[0] : undefined;
  if (rating) lines.push(`analysts ${String(rating.period).slice(0, 7)}: ${rating.strongBuy} strong buy, ${rating.buy} buy, ${rating.hold} hold, ${rating.sell} sell, ${rating.strongSell} strong sell`);
  const next = calendar?.earningsCalendar?.filter(e => e.date && e.date >= today).sort((a, b) => a.date!.localeCompare(b.date!))[0];
  if (next) lines.push(`next earnings ${next.date}${isNumber(next.epsEstimate) ? `, EPS estimate ${next.epsEstimate}` : ''}`);
  return lines.join('\n');
}
