import { describe, it, expect } from 'vitest';
import { isStaleQuote, nyDate, series, splitFactor, spotTickers, summarize, tradeShares, type Playground, type PlaygroundTrade, type PriceCache, type Source } from './playground';

// Made-up prices throughout.
const at = (date: string) => Date.parse(`${date}T20:00:00Z`);
const quote = (ticker: string, price: number, date: string) => ({ ticker, price, changePct: 0, asOf: at(date) });
const trade = (date: string, ticker: string, shares: number, price: number, source: Source = 'own'): PlaygroundTrade =>
  ({ at: at(date), date, ticker, shares, price, source });
const closes = (...entries: [string, number][]) => entries.map(([date, close]) => ({ date, close }));

const pg: Playground = {
  at: at('2026-03-02'), date: '2026-03-02', cash: 1000, voo: 100,
  trades: [
    trade('2026-03-02', 'AAA', 4, 50, 'ideas'),
    trade('2026-03-03', 'AAA', 2, 60, 'buddy'),
    trade('2026-03-04', 'AAA', -1, 70, 'ideas'),
  ],
};
const cache: PriceCache = {
  quotes: { VOO: quote('VOO', 130, '2026-03-06'), AAA: quote('AAA', 80, '2026-03-06') },
  history: {
    VOO: { day: '2026-03-06', splits: [], closes: closes(['2026-02-27', 90], ['2026-03-02', 101], ['2026-03-03', 102], ['2026-03-04', 110], ['2026-03-06', 125]) },
    AAA: { day: '2026-03-06', splits: [], closes: closes(['2026-03-02', 52], ['2026-03-03', 61], ['2026-03-04', 72], ['2026-03-06', 79]) },
  },
};

describe('summarize', () => {
  it('keeps one line per ticker and source, with cash and gain', () => {
    const s = summarize(pg, cache);
    expect(s.cash).toBe(750); // 1000 - 200 - 120 + 70
    expect(s.lines.map(l => [l.ticker, l.source, l.shares, l.value, l.gain])).toEqual([
      ['AAA', 'ideas', 3, 240, 110],
      ['AAA', 'buddy', 2, 160, 40],
    ]);
    expect(s.value).toBe(1150);
    expect(s.gain).toBe(150);
  });

  it('gives source gains that add up to the total, including a line sold out', () => {
    const sold = { ...pg, trades: [...pg.trades, trade('2026-03-05', 'AAA', -2, 75, 'buddy')] };
    const s = summarize(sold, cache);
    expect(s.lines.map(l => l.source)).toEqual(['ideas']);
    expect(s.bySource).toEqual([{ source: 'ideas', gain: 110 }, { source: 'buddy', gain: 30 }]);
    expect(s.bySource.reduce((sum, x) => sum + x.gain, 0)).toBeCloseTo(s.gain);
  });

  it('applies a split dated after a trade to its shares, and only then', () => {
    const split: PriceCache = {
      quotes: { AAA: quote('AAA', 40, '2026-03-06') },
      history: { AAA: { day: '2026-03-06', closes: [], splits: [{ date: '2026-03-03', ratio: 2 }] } },
    };
    const s = summarize(pg, split);
    // Bought before: doubled. Bought on the split day, at the new price, and sold later: as they are.
    expect(s.lines.map(l => l.shares)).toEqual([7, 2]);
    expect(splitFactor(split.history.AAA.splits, '2026-03-02')).toBe(2);
    expect(splitFactor(split.history.AAA.splits, '2026-03-03')).toBe(1);
  });

  it('reads a quote from before a split as the price of the new shares', () => {
    const late: PriceCache = {
      quotes: { AAA: quote('AAA', 80, '2026-03-05') },
      history: { AAA: { day: '2026-03-06', closes: [], splits: [{ date: '2026-03-06', ratio: 2 }] } },
    };
    expect(summarize(pg, late).lines[0]).toMatchObject({ shares: 6, price: 40, value: 240 });
  });

  it('prefers a newer close to a quote left over from an earlier day', () => {
    const old = { ...cache, quotes: { ...cache.quotes, AAA: quote('AAA', 55, '2026-03-02') } };
    expect(summarize(pg, old).lines[0]).toMatchObject({ price: 79, date: '2026-03-06' });
  });

  it('falls back to the last close, then to the price paid', () => {
    expect(summarize(pg, { ...cache, quotes: {} }).lines[0].price).toBe(79);
    expect(summarize(pg, { quotes: {}, history: {} }).lines[0].price).toBe(70);
  });
});

describe('series', () => {
  it('fills each market day from closes and ends with the latest quotes', () => {
    expect(series(pg, cache)).toEqual([
      { date: '2026-03-02', playground: 800 + 4 * 52, voo: 1010 },
      { date: '2026-03-03', playground: 680 + 6 * 61, voo: 1020 },
      { date: '2026-03-04', playground: 750 + 5 * 72, voo: 1100 },
      { date: '2026-03-06', playground: 1150, voo: 1300 },
    ]);
  });

  it('uses split-adjusted closes with split-adjusted shares, for VOO too', () => {
    const one: Playground = { ...pg, trades: [pg.trades[0]] };
    const split: PriceCache = {
      quotes: {},
      history: {
        VOO: { day: '', splits: [{ date: '2026-03-04', ratio: 2 }], closes: closes(['2026-03-02', 50], ['2026-03-04', 55]) },
        AAA: { day: '', splits: [{ date: '2026-03-04', ratio: 4 }], closes: closes(['2026-03-02', 12.5], ['2026-03-04', 15]) },
      },
    };
    expect(series(one, split)).toEqual([
      { date: '2026-03-02', playground: 1000, voo: 1000 },
      { date: '2026-03-04', playground: 800 + 16 * 15, voo: 1100 },
    ]);
  });

  it('has nothing to draw without VOO prices', () => {
    expect(series(pg, { quotes: {}, history: {} })).toEqual([]);
  });
});

describe('tradeShares', () => {
  const base = { side: 'buy', unit: 'usd', amount: 100, price: 30, held: 0, cash: 100 } as const;

  it('buys by dollars or shares, up to all the cash', () => {
    expect(tradeShares(base)).toEqual({ shares: 100 / 30 });
    expect(tradeShares({ ...base, unit: 'shares', amount: 2 })).toEqual({ shares: 2 });
  });

  it('refuses overspending, overselling and empty amounts', () => {
    expect(tradeShares({ ...base, amount: 100.01 })).toEqual({ error: 'cash' });
    expect(tradeShares({ ...base, unit: 'shares', amount: 4 })).toEqual({ error: 'cash' });
    expect(tradeShares({ ...base, side: 'sell', unit: 'shares', amount: 3, held: 2 })).toEqual({ error: 'shares' });
    expect(tradeShares({ ...base, amount: 0 })).toEqual({ error: 'amount' });
    expect(tradeShares({ ...base, amount: NaN })).toEqual({ error: 'amount' });
  });

  it('sells everything when the dollars are within a cent of the value', () => {
    expect(tradeShares({ ...base, side: 'sell', amount: 99.995, held: 100 / 30 })).toEqual({ shares: -100 / 30 });
  });
});

describe('nyDate', () => {
  it('dates by New York, not UTC', () => {
    expect(nyDate(Date.parse('2026-03-03T02:00:00Z'))).toBe('2026-03-02');
  });
});

describe('spotTickers', () => {
  const known = ['AAPL', 'MSFT', 'T', 'MA', 'NOW', 'LOW', 'ICE', 'SO', 'BRK.B', 'KO', 'VOO', 'JPM', 'NVDA'];

  it('finds known tickers in the order named', () => {
    expect(spotTickers('MSFT looks fine next to AAPL. Skip TSLA.', known)).toEqual(['MSFT', 'AAPL']);
    expect(spotTickers('可以看看苹果AAPL和微软（MSFT）。', known)).toEqual(['AAPL', 'MSFT']);
  });

  it('takes short tickers and word-like ones only as (T) or $T', () => {
    expect(spotTickers('NOW is SO LOW, on ICE. Model T. AT&T.', known)).toEqual([]);
    expect(spotTickers('AT&T (T), ServiceNow ($NOW), Coca-Cola（KO） and $MA', known)).toEqual(['T', 'NOW', 'KO', 'MA']);
  });

  it('reads class shares either way, and not as part of another symbol', () => {
    expect(spotTickers('BRK-B or BRK.B', known)).toEqual(['BRK.B']);
    expect(spotTickers('AAPLX and XAAPL', known)).toEqual([]);
  });

  it('does not take the PEG ratio or a PSA for a ticker', () => {
    expect(spotTickers('PSA: the PEG ratio is high. Public Storage (PSA)', ['PEG', 'PSA'])).toEqual(['PSA']);
    expect(spotTickers('a low PEG', ['PEG'])).toEqual([]);
  });

  it('stops at five', () => {
    expect(spotTickers('AAPL MSFT VOO JPM NVDA (KO)', known)).toHaveLength(5);
  });
});

describe('isStaleQuote', () => {
  it('allows a long weekend but not a week without a trade', () => {
    const day = 86_400_000;
    expect(isStaleQuote(0, 5 * day)).toBe(false);
    expect(isStaleQuote(0, 8 * day)).toBe(true);
  });
});
