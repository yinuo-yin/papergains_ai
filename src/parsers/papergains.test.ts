import { describe, it, expect } from 'vitest';
import { isPaperGainsCSV, parsePaperGainsCSV } from './papergains';

const HEADER = 'Account,Ticker,Name,Shares,Avg Cost (per share),Last Price,Asset Type';

function csv(...rows: string[]): string {
  return [HEADER, ...rows].join('\n');
}

describe('isPaperGainsCSV', () => {
  it('recognises papergains backup header', () => {
    expect(isPaperGainsCSV(csv('Taxable,AAPL,Apple Inc,10,150,180,stock'))).toBe(true);
  });

  it('rejects Fidelity CSV', () => {
    expect(isPaperGainsCSV('Account Number,Account Name,Symbol,Description')).toBe(false);
  });
});

describe('parsePaperGainsCSV', () => {
  it('parses a basic stock row', () => {
    const result = parsePaperGainsCSV(csv('Taxable,AAPL,Apple Inc,10,150.00,180.00,stock'));
    expect(result.error).toBeUndefined();
    expect(result.accounts).toHaveLength(1);
    const h = result.accounts[0].holdings[0];
    expect(h.ticker).toBe('AAPL');
    expect(h.shares).toBe(10);
    expect(h.costBasis).toBe(150);
    expect(h.lastPrice).toBe(180);
    expect(h.assetType).toBe('stock');
    expect(h.account).toBe('Taxable');
  });

  it('parses ETF and cash asset types', () => {
    const result = parsePaperGainsCSV(csv(
      'Taxable,VOO,Vanguard S&P 500,5,400,450,etf',
      'Roth,CASH,,50000,,1,cash',
    ));
    const voo  = result.accounts.find(a => a.suggestedName === 'Taxable')!.holdings[0];
    const cash = result.accounts.find(a => a.suggestedName === 'Roth')!.holdings[0];
    expect(voo.assetType).toBe('etf');
    expect(cash.assetType).toBe('cash');
    expect(cash.lastPrice).toBe(1);
  });

  it('groups holdings by account', () => {
    const result = parsePaperGainsCSV(csv(
      'Taxable,AAPL,,10,150,180,stock',
      'Taxable,MSFT,,5,300,440,stock',
      'Roth,MU,,20,80,95,stock',
    ));
    expect(result.accounts).toHaveLength(2);
    const taxable = result.accounts.find(a => a.suggestedName === 'Taxable')!;
    expect(taxable.holdings).toHaveLength(2);
    expect(result.totalPositions).toBe(3);
  });

  it('uses account name as suggestedName', () => {
    const result = parsePaperGainsCSV(csv('Individual - TOD,VOO,,1,400,450,etf'));
    expect(result.accounts[0].suggestedName).toBe('Individual - TOD');
  });

  it('handles names with commas (quoted fields)', () => {
    const result = parsePaperGainsCSV(
      HEADER + '\n' + 'Taxable,BRK.B,"Berkshire Hathaway, Class B",3,380,420,stock',
    );
    expect(result.accounts[0].holdings[0].name).toBe('Berkshire Hathaway, Class B');
  });

  it('skips rows with missing ticker or shares', () => {
    const result = parsePaperGainsCSV(csv(
      'Taxable,AAPL,,10,150,180,stock',
      'Taxable,,,5,100,120,stock',     // no ticker
      'Taxable,MSFT,,0,300,440,stock', // zero shares
    ));
    expect(result.accounts[0].holdings).toHaveLength(1);
    expect(result.skippedRows).toBe(2);
  });

  it('returns error for empty file', () => {
    const result = parsePaperGainsCSV('');
    expect(result.error).toBeTruthy();
  });

  it('returns error for wrong format', () => {
    const result = parsePaperGainsCSV('Symbol,Quantity\nAAPL,10');
    expect(result.error).toBeTruthy();
  });

  it('handles missing optional fields gracefully', () => {
    const result = parsePaperGainsCSV(csv('Taxable,NVDA,,8,,,stock'));
    const h = result.accounts[0].holdings[0];
    expect(h.costBasis).toBeUndefined();
    expect(h.lastPrice).toBe(0);
  });
});

describe('hand-edited numbers', () => {
  it('reads thousands separators', () => {
    const csv = 'Account,Ticker,Name,Shares,Avg Cost,Last Price,Asset Type\nA,AAA,,"1,000","1,200.5","2,000",stock';
    expect(parsePaperGainsCSV(csv).accounts[0].holdings[0]).toMatchObject({ shares: 1000, costBasis: 1200.5, lastPrice: 2000 });
  });

  it('does not guess at a misplaced comma', () => {
    const csv = 'Account,Ticker,Name,Shares,Avg Cost,Last Price,Asset Type\nA,AAA,,"1200,50",1,1,stock\nA,BBB,,2,"1200,50",1,stock';
    const result = parsePaperGainsCSV(csv);
    expect(result.accounts[0].holdings.map(h => [h.ticker, h.costBasis])).toEqual([['BBB', undefined]]);
  });
});
