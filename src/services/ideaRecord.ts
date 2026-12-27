// Prices for "How past ideas did". Only tickers are sent, to the same history route as the playground.
import { priceRow, type LogEntry } from '../engine/ideaRecord';
import { BENCHMARK, nyDate } from '../engine/playground';
import { loadIdeaPrices, saveIdeaPrices } from '../storage/ideaRecordStorage';
import { fetchHistory } from './playgroundPrices';

const AT_ONCE = 4;

/**
 * Downloads rows not yet updated today, a few at a time. A failed one keeps its old row, and the answer
 * is true if any row still shown is old for that reason. `log` is oldest first.
 */
export async function updateIdeaPrices(log: LogEntry[]): Promise<boolean> {
  const day = nyDate(Date.now());
  const saved = loadIdeaPrices();
  const stale = log.filter(e => saved[e.ticker]?.day !== day || saved[e.ticker].date !== e.date);
  if (!stale.length) return false;
  const since = log[0].date;
  const voo = await fetchHistory(BENCHMARK, since);
  const kept = ({ ticker, date }: LogEntry) => saved[ticker]?.date === date;
  if (!voo) return stale.some(kept);
  let outdated = false;
  for (let i = 0; i < stale.length; i += AT_ONCE) {
    const rows = await Promise.all(stale.slice(i, i + AT_ONCE).map(async entry => {
      const history = entry.ticker === BENCHMARK ? voo : await fetchHistory(entry.ticker, since);
      return { entry, row: history && priceRow(entry.date, history.closes, voo.closes) };
    }));
    const prices = loadIdeaPrices();
    for (const { entry, row } of rows) {
      if (row) prices[entry.ticker] = { ...row, day };
      else outdated ||= kept(entry);
    }
    saveIdeaPrices(prices);
  }
  return outdated;
}
