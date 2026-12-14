import { describe, it, expect } from 'vitest';
import { parseFidelityCSV } from './fidelity';

// ── CSV fixture helpers ───────────────────────────────────────────────────────

const HEADER =
  "Account Number,Account Name,Symbol,Description,Quantity,Last Price," +
  "Current Value,Today's Gain/Loss Dollar,Today's Gain/Loss Percent," +
  "Cost Basis Total,Average Cost Basis,Type";

interface RowOptions {
  accountNumber?: string;
  accountName?: string;
  symbol?: string;
  description?: string;
  quantity?: string;
  lastPrice?: string;
  currentValue?: string;
  todayGainLoss?: string;
  todayGainLossPct?: string;
  costBasisTotal?: string;
  avgCostBasis?: string;
  type?: string;
}

function row(opts: RowOptions = {}): string {
  const r = {
    accountNumber: 'X12345678',
    accountName:   'INDIVIDUAL - TOD',
    symbol:        'AAPL',
    description:   'Apple Inc',
    quantity:      '10',
    lastPrice:     '$180.00',
    currentValue:  '$1800.00',
    todayGainLoss: '$15.00',
    todayGainLossPct: '+0.84%',
    costBasisTotal: '$1500.00',
    avgCostBasis:  '$150.00',
    type:          'Stock',
    ...opts,
  };
  return [
    r.accountNumber, r.accountName, r.symbol, r.description,
    r.quantity, r.lastPrice, r.currentValue,
    r.todayGainLoss, r.todayGainLossPct,
    r.costBasisTotal, r.avgCostBasis, r.type,
  ].join(',');
}

function csv(...rows: string[]): string {
  return [HEADER, ...rows].join('\n');
}

// ── Error cases ───────────────────────────────────────────────────────────────

describe('parseFidelityCSV — error cases', () => {
  it('returns error for empty file', () => {
    const result = parseFidelityCSV('');
    expect(result.error).toBeTruthy();
  });

  it('returns error when header lacks expected columns', () => {
    const result = parseFidelityCSV('Name,Price\nFoo,10');
    expect(result.error).toBeTruthy();
    expect(result.accounts).toHaveLength(0);
  });
});

// ── Basic stock row ───────────────────────────────────────────────────────────

describe('parseFidelityCSV — basic stock row', () => {
  it('parses ticker, shares, lastPrice, costBasis correctly', () => {
    const result = parseFidelityCSV(csv(row()));
    expect(result.error).toBeUndefined();
    expect(result.accounts).toHaveLength(1);
    const [acct] = result.accounts;
    expect(acct.holdings).toHaveLength(1);
    const h = acct.holdings[0];
    expect(h.ticker).toBe('AAPL');
    expect(h.shares).toBe(10);
    expect(h.lastPrice).toBe(180);
    expect(h.costBasis).toBe(150);       // Average Cost Basis
    expect(h.assetType).toBe('stock');
  });

  it('parses today gain/loss', () => {
    const result = parseFidelityCSV(csv(row()));
    const h = result.accounts[0].holdings[0];
    expect(h.dayGainLoss).toBe(15);
    expect(h.dayGainLossPct).toBeCloseTo(0.84, 2);
  });

  it('normalises ticker to uppercase', () => {
    const result = parseFidelityCSV(csv(row({ symbol: 'aapl' })));
    expect(result.accounts[0].holdings[0].ticker).toBe('AAPL');
  });

  it('derives costBasis from Cost Basis Total / Quantity when avgCostBasis missing', () => {
    // costBasisTotal = $1500, shares = 10 → per-share = $150
    const result = parseFidelityCSV(csv(row({ avgCostBasis: '' })));
    const h = result.accounts[0].holdings[0];
    expect(h.costBasis).toBeCloseTo(150, 2);
  });
});

// ── Cash positions ────────────────────────────────────────────────────────────

describe('parseFidelityCSV — cash positions', () => {
  it('detects SPAXX** as cash and uses currentValue as shares at $1', () => {
    const result = parseFidelityCSV(csv(
      row({
        symbol: 'SPAXX**',
        description: 'FIDELITY GOVERNMENT MONEY MARKET',
        quantity: '',
        lastPrice: '',
        currentValue: '$5000.00',
        costBasisTotal: '',
        avgCostBasis: '',
      }),
    ));
    const h = result.accounts[0].holdings[0];
    expect(h.assetType).toBe('cash');
    expect(h.ticker).toBe('SPAXX');      // ** stripped
    expect(h.shares).toBe(5000);         // currentValue used as shares
    expect(h.lastPrice).toBe(1);
  });

  it('detects any ** suffix as cash', () => {
    const result = parseFidelityCSV(csv(
      row({ symbol: 'FCASH**', description: 'CORE CASH', quantity: '', lastPrice: '', currentValue: '$1000.00' }),
    ));
    expect(result.accounts[0].holdings[0].assetType).toBe('cash');
  });
});

// ── ETF detection ─────────────────────────────────────────────────────────────

describe('parseFidelityCSV — ETF detection', () => {
  it('marks holding as etf when description contains ETF', () => {
    const result = parseFidelityCSV(csv(
      row({ symbol: 'VOO', description: 'VANGUARD S&P 500 ETF' }),
    ));
    expect(result.accounts[0].holdings[0].assetType).toBe('etf');
  });

  it('marks holding as etf when description contains INDEX', () => {
    const result = parseFidelityCSV(csv(
      row({ symbol: 'FXAIX', description: 'Fidelity 500 Index Fund' }),
    ));
    expect(result.accounts[0].holdings[0].assetType).toBe('etf');
  });
});

// ── Skipped rows ──────────────────────────────────────────────────────────────

describe('parseFidelityCSV — skipped rows', () => {
  it('skips Pending Activity rows', () => {
    const result = parseFidelityCSV(csv(
      row(),
      row({ symbol: 'Pending Activity', description: '', quantity: '', lastPrice: '', currentValue: '' }),
    ));
    expect(result.accounts[0].holdings).toHaveLength(1); // only real position
    expect(result.skippedRows).toBeGreaterThan(0);
  });

  it('stops parsing at footer (line starting with quote)', () => {
    const withFooter =
      HEADER + '\n' +
      row() + '\n' +
      '"The data in this spreadsheet is for informational purposes only."\n' +
      row({ symbol: 'MSFT', currentValue: '$2000.00' }); // after footer — must be ignored
    const result = parseFidelityCSV(withFooter);
    expect(result.accounts[0].holdings).toHaveLength(1); // footer stops at first real position
  });

  it('skips rows with zero or missing currentValue', () => {
    const result = parseFidelityCSV(csv(
      row({ currentValue: '$0.00' }),
    ));
    expect(result.accounts[0]?.holdings ?? []).toHaveLength(0);
  });
});

// ── Multi-account ─────────────────────────────────────────────────────────────

describe('parseFidelityCSV — multi-account', () => {
  it('separates holdings into distinct accounts by account number', () => {
    const result = parseFidelityCSV(csv(
      row({ accountNumber: 'X11111111', accountName: 'INDIVIDUAL - TOD', symbol: 'AAPL' }),
      row({ accountNumber: 'X22222222', accountName: 'ROTH IRA', symbol: 'MU' }),
    ));
    expect(result.accounts).toHaveLength(2);
    const acctNumbers = result.accounts.map(a => a.accountNumber);
    expect(acctNumbers).toContain('X11111111');
    expect(acctNumbers).toContain('X22222222');
  });

  it('masks account number, keeping only last 4 digits', () => {
    const result = parseFidelityCSV(csv(row({ accountNumber: 'X12345678' })));
    expect(result.accounts[0].maskedNumber).toBe('••••5678');
  });

  it('title-cases account name suggestion', () => {
    const result = parseFidelityCSV(csv(row({ accountName: 'INDIVIDUAL - TOD' })));
    // "INDIVIDUAL - TOD" → "Individual - Tod" but TOD is an acronym → "Individual - TOD"
    expect(result.accounts[0].suggestedName).toContain('TOD');
  });

  it('totals positions and skipped rows across all accounts', () => {
    const result = parseFidelityCSV(csv(
      row({ accountNumber: 'X11111111', symbol: 'AAPL' }),
      row({ accountNumber: 'X22222222', symbol: 'MU' }),
    ));
    expect(result.totalPositions).toBe(2);
  });
});

// ── parseAmount edge cases (via full parse) ───────────────────────────────────

describe('parseFidelityCSV — numeric string parsing', () => {
  it('handles n/a cost basis gracefully (leaves costBasis undefined)', () => {
    const result = parseFidelityCSV(csv(
      row({ avgCostBasis: 'n/a', costBasisTotal: 'n/a' }),
    ));
    expect(result.accounts[0].holdings[0].costBasis).toBeUndefined();
  });

  it('parses negative gain/loss (loss day)', () => {
    const result = parseFidelityCSV(csv(
      row({ todayGainLoss: '-$12.50', todayGainLossPct: '-0.69%' }),
    ));
    const h = result.accounts[0].holdings[0];
    expect(h.dayGainLoss).toBe(-12.5);
    expect(h.dayGainLossPct).toBeCloseTo(-0.69, 2);
  });
});

// ── Dec 2026 format: lowercase headers, BOM, extra columns, trailing comma ────

const NEW_HEADER =
  "﻿Account number,Account name,Symbol,Description,Quantity,Last price,Last price change," +
  "Current value,Today's gain/loss dollar,Today's gain/loss percent,Total gain/loss dollar," +
  "Total gain/loss percent,Percent of account,Cost basis total,Average cost basis,Type";

const NEW_FILE = [
  NEW_HEADER,
  'X11110001,Individual - TOD,SPAXX**,HELD IN MONEY MARKET,,,,$5000.00,,,,,50.00%,,,Cash,',
  'X11110001,Individual - TOD,ACME,ACME CORP COM,4,$200.00,+$4.00,$800.00,+$16.00,+2.04%,+$240.00,+42.86%,8.00%,$560.00,$140.00,Cash,',
  'X11110001,Individual - TOD,WIDG,"WIDGETS, INC",10,"$1,200.50",-$3.00,"$12,005.00",-$30.00,-0.25%,+$5.00,+0.04%,42.00%,"$12,000.00","$1,200.00",Margin,',
  '55500,WORKPLACE PLAN,FXAIX,FID 500 INDEX,10.5,$250.00,+$1.00,$2625.00,$0.00,0.00%,+$100.00,+3.96%,100.00%,$2525.00,$240.48,,',
  ',,,',
  '"The data and information in this spreadsheet is provided to you solely for your use, and is not for distribution."',
  ',,,',
  '"Date downloaded Dec-09-2026 11:53 a.m ET"',
].join('\r\n');

describe('parseFidelityCSV — Dec 2026 format', () => {
  const result = parseFidelityCSV(NEW_FILE);
  const all = result.accounts.flatMap(a => a.holdings);
  const by = (t: string) => all.find(h => h.ticker === t)!;

  it('accepts lowercase headers with a BOM', () => {
    expect(result.error).toBeUndefined();
    expect(result.totalPositions).toBe(4);
    expect(result.accounts.map(a => a.suggestedName)).toEqual(['Individual - TOD', 'Workplace Plan']);
  });

  it('reads Last price, not Last price change', () => {
    expect(by('ACME').lastPrice).toBe(200);
    expect(by('ACME').costBasis).toBe(140);
    expect(by('ACME').dayGainLoss).toBe(16);
    expect(by('ACME').dayGainLossPct).toBe(2.04);
  });

  it('handles quoted descriptions and amounts with commas', () => {
    expect(by('WIDG').name).toBe('WIDGETS, INC');
    expect(by('WIDG').lastPrice).toBe(1200.5);
    expect(by('WIDG').costBasis).toBe(1200);
    expect(by('WIDG').dayGainLoss).toBe(-30);
  });

  it('keeps cash and fund detection', () => {
    expect(by('SPAXX').assetType).toBe('cash');
    expect(by('SPAXX').shares).toBe(5000);
    expect(by('FXAIX').assetType).toBe('etf');
    expect(by('FXAIX').shares).toBe(10.5);
  });

  it('stops at the blank line before the footer', () => {
    expect(result.skippedRows).toBe(0);
  });
});
