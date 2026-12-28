import Papa from 'papaparse';
import { readAmount } from '../engine/number';
import type { Holding, AssetType } from '../types';
import type { FidelityParseResult, ParsedAccount } from './fidelity';
import { t } from '../i18n';

/**
 * Detect whether a CSV text is a papergains backup export.
 * Header starts with "Account,Ticker,Name,Shares"
 */
export function isPaperGainsCSV(csvText: string): boolean {
  const firstLine = csvText.split(/\r?\n/)[0]?.trim().toLowerCase() ?? '';
  return firstLine.startsWith('account,ticker,name,shares');
}

/**
 * Parse a papergains backup CSV (exported via ⬇ Export).
 * Returns the same FidelityParseResult shape so the existing ImportModal
 * flow works unchanged.
 */
export function parsePaperGainsCSV(csvText: string): FidelityParseResult {
  const parsed = Papa.parse<string[]>(csvText.trim(), { skipEmptyLines: true });

  if (!parsed.data.length) {
    return { accounts: [], totalPositions: 0, skippedRows: 0, error: t().errors.fileEmpty };
  }

  const header = parsed.data[0].map(h => h.trim().toLowerCase());

  const COL = {
    account:   header.indexOf('account'),
    ticker:    header.indexOf('ticker'),
    name:      header.indexOf('name'),
    shares:    header.indexOf('shares'),
    costBasis: header.findIndex(h => h.includes('avg cost')),
    lastPrice: header.findIndex(h => h.includes('last price')),
    assetType: header.findIndex(h => h.includes('asset type')),
  };

  if (COL.account === -1 || COL.ticker === -1 || COL.shares === -1) {
    return {
      accounts: [], totalPositions: 0, skippedRows: 0,
      error: t().errors.notBackup,
    };
  }

  // A hand-edited file may write thousands as "1,000"; a misplaced comma is not guessed at.
  const number = (cell = '') => (cell.includes(',') ? readAmount(cell) : parseFloat(cell));

  const accountMap = new Map<string, ParsedAccount>();
  let totalPositions = 0;
  let skippedRows = 0;

  for (let i = 1; i < parsed.data.length; i++) {
    const row     = parsed.data[i];
    const account = row[COL.account]?.trim();
    const ticker  = row[COL.ticker]?.trim().toUpperCase();
    const shares  = number(row[COL.shares]);

    if (!account || !ticker || isNaN(shares) || shares <= 0) { skippedRows++; continue; }

    const name      = row[COL.name]?.trim() || undefined;
    const costBasis = number(row[COL.costBasis]);
    const lastPrice = number(row[COL.lastPrice]);
    const rawType   = row[COL.assetType]?.trim().toLowerCase();
    const assetType: AssetType =
      rawType === 'etf' ? 'etf' : rawType === 'cash' ? 'cash' : 'stock';

    const holding: Holding = {
      id:         `restored-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      ticker,
      name,
      shares,
      costBasis:  isNaN(costBasis) ? undefined : costBasis,
      lastPrice:  isNaN(lastPrice) ? (assetType === 'cash' ? 1 : 0) : lastPrice,
      account,
      assetType,
    };

    if (!accountMap.has(account)) {
      accountMap.set(account, {
        accountNumber: account,
        maskedNumber:  'backup',
        suggestedName: account,
        holdings:      [],
        skippedRows:   0,
      });
    }
    accountMap.get(account)!.holdings.push(holding);
    totalPositions++;
  }

  if (totalPositions === 0) {
    return { accounts: [], totalPositions: 0, skippedRows, error: t().errors.noValidPositions };
  }

  return { accounts: Array.from(accountMap.values()), totalPositions, skippedRows };
}
