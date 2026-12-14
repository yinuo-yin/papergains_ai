import Papa from 'papaparse';
import type { Holding, AssetType } from '../types';
import { isKnownETF } from '../data/etfSet';

// ── Public types ──────────────────────────────────────────────────────────────

export interface ParsedAccount {
  accountNumber: string;    // raw — never displayed
  maskedNumber: string;     // e.g. "••••0979"
  suggestedName: string;    // cleaned CSV name, user can override
  holdings: Holding[];
  skippedRows: number;
}

export interface FidelityParseResult {
  accounts: ParsedAccount[];
  totalPositions: number;
  skippedRows: number;
  error?: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Strip $, commas, %, +, whitespace then parse. Returns null for empty / n/a. */
function parseAmount(raw: string): number | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s || s.toLowerCase() === 'n/a') return null;
  const cleaned = s.replace(/[$%,+\s]/g, '');
  const n = parseFloat(cleaned);
  return isNaN(n) ? null : n;
}

function maskAccountNumber(raw: string): string {
  if (raw.length <= 4) return '••••';
  return '••••' + raw.slice(-4);
}

const ACRONYMS = new Set(['IRA', 'TOD', 'ETF', 'LLC', 'LP', 'FSA', 'HSA']);

function suggestAccountName(raw: string): string {
  // Replace underscores, then title-case if the whole string is uppercase
  const cleaned = raw.replace(/_/g, ' ').trim();
  const letters = cleaned.replace(/[^a-zA-Z]/g, '');
  if (letters === letters.toUpperCase()) {
    return cleaned
      .split(' ')
      .map(w => (ACRONYMS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
      .join(' ');
  }
  return cleaned;
}

function detectAssetType(symbol: string, description: string): AssetType {
  if (symbol.endsWith('**')) return 'cash';
  const clean = symbol.replace('**', '').toUpperCase();
  if (isKnownETF(clean)) return 'etf';
  const d = description.toUpperCase();
  if (/\bETF\b|\bINDEX\b|\bIDX\b|\bFDS\b|\bFID\b/.test(d)) return 'etf';
  return 'stock';
}

/** Lowercase, drop BOM/quotes, collapse whitespace — so "Account number" matches "Account Number". */
function normalizeHeader(h: string): string {
  return (h ?? '').replace(/^\uFEFF/, '').replace(/^"|"$/g, '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function genId(): string {
  return `h_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// ── Parser ────────────────────────────────────────────────────────────────────

/**
 * Parse a Fidelity "Portfolio_Positions_*.csv" file.
 * Supports multi-account files (all accounts in one export).
 * Skips footer disclaimer rows, blank lines, and non-position rows.
 */
export function parseFidelityCSV(csvText: string): FidelityParseResult {
  // Strip a UTF-8 byte-order mark (Fidelity added one in late 2026)
  const text = csvText.replace(/^\uFEFF/, '');

  // papaparse handles quoted fields (e.g. descriptions or amounts containing commas)
  const rows = Papa.parse<string[]>(text, { skipEmptyLines: false }).data;
  if (rows.length === 0 || rows[0].every(c => !c?.trim())) {
    return { accounts: [], totalPositions: 0, skippedRows: 0, error: 'File is empty.' };
  }

  // Header names are matched case- and spacing-insensitively: Fidelity switched from
  // "Account Number" to "Account number" in Dec 2026.
  const headers = rows[0].map(normalizeHeader);
  const idx = (name: string) => {
    const want = normalizeHeader(name);
    const exact = headers.indexOf(want);
    return exact !== -1 ? exact : headers.findIndex(h => h.includes(want));
  };

  if (idx('Symbol') === -1 || idx('Account Number') === -1) {
    return {
      accounts: [],
      totalPositions: 0,
      skippedRows: 0,
      error: 'This doesn\'t look like a Fidelity positions CSV. Make sure you export from Accounts → Portfolio → Download.',
    };
  }

  // Map column names → indices so we're not hard-coding positions
  const COL = {
    accountNumber:   idx('Account Number'),
    accountName:     idx('Account Name'),
    symbol:          idx('Symbol'),
    description:     idx('Description'),
    quantity:        idx('Quantity'),
    lastPrice:       idx('Last Price'),
    currentValue:    idx('Current Value'),
    todayGainLoss:   idx("Today's Gain/Loss Dollar"),
    todayGainLossPct:idx("Today's Gain/Loss Percent"),
    costBasisTotal:  idx('Cost Basis Total'),
    avgCostBasis:    idx('Average Cost Basis'),
  };

  const accountMap = new Map<string, ParsedAccount>();
  let totalPositions = 0;
  let totalSkipped = 0;

  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i];

    // Blank line or footer disclaimer (a single quoted cell) ends the positions block
    if (cells.every(c => !c?.trim()) || cells.length === 1) break;

    const get = (col: number) => (col >= 0 ? cells[col]?.trim() ?? '' : '');

    const accountNumber = get(COL.accountNumber);
    const accountName   = get(COL.accountName);
    const symbol        = get(COL.symbol);
    const description   = get(COL.description);

    // Skip if no symbol or it's a "Pending activity" row
    if (!symbol || symbol.toLowerCase().startsWith('pending') || !accountNumber) {
      totalSkipped++;
      continue;
    }

    const isCash = symbol.endsWith('**');
    const currentValueRaw = get(COL.currentValue);
    const currentValue    = parseAmount(currentValueRaw);

    // Need at least a current value for any position
    if (currentValue === null || currentValue === 0) {
      totalSkipped++;
      continue;
    }

    let shares: number;
    let lastPrice: number;

    if (isCash) {
      // Money-market / sweep: treat value as shares at $1
      shares    = currentValue;
      lastPrice = 1;
    } else {
      const qty   = parseAmount(get(COL.quantity));
      const price = parseAmount(get(COL.lastPrice));
      if (!qty || qty <= 0) { totalSkipped++; continue; }
      shares    = qty;
      lastPrice = price ?? 0;
    }

    const dayGainLoss    = parseAmount(get(COL.todayGainLoss));
    const dayGainLossPct = parseAmount(get(COL.todayGainLossPct));
    const costBasisTotal = parseAmount(get(COL.costBasisTotal));
    const avgCostBasis   = parseAmount(get(COL.avgCostBasis));

    // Prefer per-share average; derive from total if missing
    const costBasis =
      avgCostBasis ??
      (costBasisTotal !== null && shares > 0 ? costBasisTotal / shares : undefined);

    const cleanSymbol = symbol.replace('**', '').toUpperCase();

    const holding: Holding = {
      id:             genId(),
      ticker:         cleanSymbol,
      name:           description || undefined,
      shares,
      costBasis:      costBasis ?? undefined,
      lastPrice,
      dayGainLoss:    dayGainLoss ?? undefined,
      dayGainLossPct: dayGainLossPct ?? undefined,
      account:        accountName,  // overwritten to user-chosen name on confirm
      assetType:      detectAssetType(symbol, description),
    };

    if (!accountMap.has(accountNumber)) {
      accountMap.set(accountNumber, {
        accountNumber,
        maskedNumber:  maskAccountNumber(accountNumber),
        suggestedName: suggestAccountName(accountName),
        holdings:      [],
        skippedRows:   0,
      });
    }

    accountMap.get(accountNumber)!.holdings.push(holding);
    totalPositions++;
  }

  return {
    accounts:       Array.from(accountMap.values()),
    totalPositions,
    skippedRows:    totalSkipped,
  };
}
