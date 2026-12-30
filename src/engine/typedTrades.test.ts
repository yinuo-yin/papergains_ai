import { afterEach, describe, it, expect } from 'vitest';
import { setLanguage, t } from '../i18n';
import type { Holding } from '../types';
import { checkTrades, parseTrades, pickAmount, toTrade, unpaidRows } from './typedTrades';

const context = {
  accounts: ['Roth IRA', 'Taxable'],
  aliases: { 'Old Brokerage': 'Taxable' },
  selectedAccount: 'all',
  today: '2026-12-23',
};
const parse = (text: string, extra = {}) => parseTrades(text, { ...context, ...extra });
const one = (text: string, extra = {}) => parse(text, extra).rows[0];

describe('parseTrades', () => {
  it('reads the three example lines', () => {
    const { rows, unread } = parse('bought 10 AAPL at 190 in Roth\nsold 5 MSFT @ 410.5 taxable\n\nbuy 3 VTI');
    expect(unread).toEqual([]);
    expect(rows.map(toTrade)).toEqual([
      { ticker: 'AAPL', account: 'Roth IRA', deltaShares: 10, price: 190, date: '2026-12-23' },
      { ticker: 'MSFT', account: 'Taxable', deltaShares: -5, price: 410.5, date: '2026-12-23' },
      { ticker: 'VTI', account: '', deltaShares: 3, price: 0, date: '2026-12-23' },
    ]);
  });

  it('ignores capitals and reads commas, decimals, $ and share words', () => {
    const row = one('BOUGHT 1,200.5 shares of brk.b @$1,010.25 IN old brokerage.');
    expect(toTrade(row)).toMatchObject({ ticker: 'BRK.B', account: 'Taxable', deltaShares: 1200.5, price: 1010.25 });
  });

  it('reads the ticker first, with or without a comma', () => {
    const { rows, unread } = parse('bought ZZQA, 30 shares at $31.955\nbought ZZQB, 10 shares at $290.865\nsold ZZQA 2 @ 40 each in Roth\nbuy ZZQB, 4 $1,000.50 total on 12/20\nsell ZZQB 1\nsold ZZQB,3');
    expect(unread).toEqual([]);
    expect(rows.map(r => [r.side, r.ticker, r.shares, r.price, r.account, r.date])).toEqual([
      ['buy', 'ZZQA', '30', '31.955', '', '2026-12-23'],
      ['buy', 'ZZQB', '10', '290.865', '', '2026-12-23'],
      ['sell', 'ZZQA', '2', '40', 'Roth IRA', '2026-12-23'],
      ['buy', 'ZZQB', '4', '250.125', '', '2026-12-20'],
      ['sell', 'ZZQB', '1', '', '', '2026-12-23'],
      ['sell', 'ZZQB', '3', '', '', '2026-12-23'],
    ]);
  });

  it('does not guess unclear ticker-first lines', () => {
    const lines = ['bought ZZQA, shares', 'bought ZZQA at 10', 'bought ZZQA30', 'bought ZZQA, 1,00', 'sold ZZQA 0'];
    expect(parse(lines.join('\n'))).toEqual({ rows: [], unread: lines });
  });

  it('uses the current account page, or the only account', () => {
    expect(one('buy 3 VTI', { selectedAccount: 'Taxable' }).account).toBe('Taxable');
    expect(one('buy 3 VTI', { accounts: ['Solo'] }).account).toBe('Solo');
  });

  it('lists unknown and two-way accounts as typed', () => {
    const accounts = ['Roth IRA', 'Roth 401k'];
    expect(parse('buy 1 VTI in Roth', { accounts }).unread).toEqual(['buy 1 VTI in Roth']);
    expect(parse('buy 1 VTI in HSA').unread).toEqual(['buy 1 VTI in HSA']);
    expect(one('buy 1 VTI in roth ira', { accounts }).account).toBe('Roth IRA');
  });

  it('does not guess unclear lines', () => {
    const lines = ['got some AAPL', 'buy AAPL', 'buy 0 AAPL', 'buy 10 AAPL at market', 'buy 1,00 AAPL'];
    expect(parse(lines.join('\n'))).toEqual({ rows: [], unread: lines });
  });

  it('does not cut a ticker out of a date with text stuck to it', () => {
    const lines = ['buy 3 VTI on 12/20th', 'buy 3 VTI on 12/20/2026s'];
    expect(parseTrades(lines.join('\n'), { accounts: ['Test'], aliases: {}, selectedAccount: 'all' })).toEqual({ rows: [], unread: lines });
  });

  it('reads dates, taking the latest past day when there is no year', () => {
    expect(one('buy 1 VTI on 12/20').date).toBe('2026-12-20');
    expect(one('buy 1 VTI on 12/24 in Roth').date).toBe('2025-12-24');
    expect(one('buy 1 VTI on 2/29').date).toBe('2024-02-29');
    expect(one('buy 1 VTI on 1/5/26').date).toBe('2026-01-05');
    expect(one('buy 1 VTI on 2025-03-04').date).toBe('2025-03-04');
  });

  it('refuses future and impossible dates', () => {
    for (const day of ['12/24/2026', '2/30', '13/1', '1/1/1969']) {
      expect(parse(`buy 1 VTI on ${day}`).rows).toEqual([]);
    }
  });
});

describe('checkTrades', () => {
  const holdings: Holding[] = [{ id: 'a', ticker: 'AAA', shares: 5, lastPrice: 10, account: 'Taxable', assetType: 'stock' }];
  const check = (text: string) => checkTrades(parse(text, { selectedAccount: 'Taxable' }).rows, holdings, context.today);

  it('counts earlier rows when selling', () => {
    expect(check('sell 3 AAA\nsell 3 AAA')).toEqual([null, 'You only hold 2 shares of AAA in Taxable.']);
    expect(check('buy 1 AAA\nsell 6 AAA')).toEqual([null, null]);
    expect(check('sell 1 ZZZ')).toEqual(["You don't hold ZZZ in Taxable."]);
  });

  it('asks for an account and a valid price', () => {
    const [row] = parse('buy 1 AAA').rows;
    expect(checkTrades([row], holdings, context.today)).toEqual(['Pick an account.']);
    expect(checkTrades([{ ...row, account: 'Taxable', price: 'abc' }], holdings, context.today)[0]).toMatch(/price/);
  });
});

describe('parseTrades in Chinese', () => {
  it('reads buy and sell with a ticker and an optional price', () => {
    const { rows, unread } = parse('买入 10 股 AAPL 价格 190\n卖出 5 股 MSFT @410.5\n买入 3 股 VTI', { selectedAccount: 'Roth' });
    expect(unread).toEqual([]);
    expect(rows.map(r => [r.side, r.ticker, r.shares, r.price])).toEqual([['buy', 'AAPL', '10', '190'], ['sell', 'MSFT', '5', '410.5'], ['buy', 'VTI', '3', '']]);
  });

  it('copes with no spaces and full-width input', () => {
    expect(one('买１０股aapl，')).toBeUndefined();
    expect(one('买１０股aapl＠１９０美元。')).toMatchObject({ side: 'buy', ticker: 'AAPL', shares: '10', price: '190' });
    expect(one('卖了2股BRK.B以410美元')).toMatchObject({ side: 'sell', ticker: 'BRK.B', shares: '2', price: '410' });
  });

  it('leaves anything else unread', () => {
    const lines = ['买入 1千 股 AAPL', '买入 2 万股 AAPL', '买入 1000美元 AAPL', '想买 10 股 AAPL', '不卖 10 股 AAPL', '买点苹果', '买入 AAPL', '买入 10 股 苹果', '买入 0 股 AAPL', '昨天买入 10 股 AAPL'];
    expect(parse(lines.join('\n'))).toEqual({ rows: [], unread: lines });
  });
});

describe('a typed dollar amount', () => {
  it.each([
    'bought 10 AAPL at 190', 'buy 10 AAPL @190', 'buy 10 AAPL $190 each', 'buy 10 AAPL for $1900 total', 'buy 10 AAPL total $1,900',
    '买入 10 股 AAPL 每股 190美元', '买入 10 股 AAPL 190美元每股', '买入 10 股 AAPL，总共 1900美元', '买入 10 股 AAPL 共1900美元', '买入 10 股 AAPL 总价 1900',
    '买入 10 股 AAPL at 190', '买入 10 股 AAPL total 1900', '买入 10 股 AAPL 1900 total',
  ])('settles by itself when marked: %s', line => {
    expect(one(line)).toMatchObject({ price: '190', askPrice: false });
  });

  it.each(['buy 10 AAPL $2000', 'buy 10 AAPL for 2000 dollars', 'buy 10 AAPL 2000 in Roth', '买入 10 股 AAPL 2000美元', '买入 10 股 AAPL 2000'])(
    'asks which it is, and does not save until picked: %s', line => {
      const row = { ...one(line), account: 'Taxable' };
      expect(row).toMatchObject({ price: '2000', askPrice: true });
      expect(checkTrades([row], [], context.today)[0]).toMatch(/per share or the total/);
      expect(toTrade(pickAmount(row, 'share')).price).toBe(2000);
      expect(toTrade(pickAmount(row, 'total')).price).toBe(200);
      expect(checkTrades([pickAmount(row, 'total')], [], context.today)).toEqual([null]);
    });
});

describe('the example shown in the empty box', () => {
  afterEach(() => setLanguage('en'));

  it.each(['en', 'zh'] as const)('reads every line without asking about a price: %s', language => {
    setLanguage(language);
    const example = t().trade.placeholder;
    const { rows, unread } = parse(example, { selectedAccount: 'Taxable' });
    expect(unread).toEqual([]);
    expect(rows.some(r => r.askPrice)).toBe(false);
  });
});

describe('review row numbers', () => {
  const row = { id: 0, side: 'buy' as const, ticker: 'AAPL', shares: '-5', price: '10', account: 'A', date: '2026-01-02' };

  it('refuses a minus sign instead of turning a buy into a sale', () => {
    expect(checkTrades([row], [], '2026-12-27')[0]).toBeTruthy();
  });

  it('marks the buy that the cash left by the rows above cannot pay for', () => {
    const cash: Holding = { id: 'c', ticker: 'CASH', account: 'A', shares: 100, assetType: 'cash' };
    const buy = { ...row, shares: '6' };
    expect(unpaidRows([buy, { ...buy, id: 1 }], [cash])).toEqual([false, true]);
  });
});

describe('a typed buy of a new ticker', () => {
  it('needs a price', () => {
    const row = { id: 0, side: 'buy' as const, ticker: 'NEW', shares: '1', price: '', account: 'A', date: '2026-01-02' };
    expect(checkTrades([row], [])).toEqual([t().errors.needPrice('NEW')]);
    expect(checkTrades([{ ...row, price: '5' }, { ...row, id: 1 }], [])).toEqual([null, null]);
  });
});

describe('an amount marked both per share and total', () => {
  it.each(['bought 10 AAPL at 190 total', 'buy 10 AAPL @190 in total', 'buy 10 AAPL at total 190', '买入 10 股 AAPL at 190 总共'])('asks which it is: %s', line => {
    expect(one(line)).toMatchObject({ price: '190', askPrice: true });
  });

  it('still reads 以总价 as a total', () => {
    expect(one('买入 10 股 AAPL 以总价 1900')).toMatchObject({ price: '190', askPrice: false });
  });
});
