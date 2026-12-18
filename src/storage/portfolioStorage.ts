import type { Holding, Quote, StoredPortfolio } from '../types';
import { isKnownETF } from '../data/etfSet';

const USER_ID = 'me';

function storageKey(): string {
  return `pg:${USER_ID}:portfolio`;
}

function loadRaw(): StoredPortfolio | null {
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return null;
    return JSON.parse(raw) as StoredPortfolio;
  } catch {
    return null;
  }
}

function saveRaw(data: StoredPortfolio): void {
  localStorage.setItem(storageKey(), JSON.stringify(data));
}

// ── Holdings ──────────────────────────────────────────────────────────────────

/** Fix any holdings where a known ETF ticker was stored with assetType 'stock'. */
function migrateHoldings(holdings: Holding[]): Holding[] {
  return holdings.map(h =>
    h.assetType === 'stock' && isKnownETF(h.ticker) ? { ...h, assetType: 'etf' } : h,
  );
}

export function loadHoldings(): Holding[] {
  return migrateHoldings(loadRaw()?.holdings ?? []);
}

/** Stamps `updatedAt` only when the holdings really changed (so a reload alone never counts as an edit). */
export function saveHoldings(holdings: Holding[]): void {
  const existing = loadRaw();
  if (existing && JSON.stringify(existing.holdings) === JSON.stringify(holdings)) return;
  saveRaw({
    userId:    USER_ID,
    holdings,
    quotes:    existing?.quotes ?? {},
    dryPowder: existing?.dryPowder ?? null,
    updatedAt: Date.now(),
  });
}

/** Replace all holdings for a specific account (used by importer). */
export function replaceAccountHoldings(account: string, incoming: Holding[]): Holding[] {
  const all = loadHoldings();
  const merged = [...all.filter(h => h.account !== account), ...incoming];
  saveHoldings(merged);
  return merged;
}

/** Remove all holdings for a specific account. */
export function clearAccount(account: string): Holding[] {
  const remaining = loadHoldings().filter(h => h.account !== account);
  saveHoldings(remaining);
  return remaining;
}

// Quotes and dry powder are not holdings edits, so they keep `updatedAt` (it means "holdings changed").
// ── Quotes ────────────────────────────────────────────────────────────────────

export function loadQuotes(): Record<string, Quote> {
  return loadRaw()?.quotes ?? {};
}

export function saveQuotes(quotes: Record<string, Quote>): void {
  const existing = loadRaw();
  saveRaw({
    userId:    USER_ID,
    holdings:  existing?.holdings ?? [],
    quotes,
    dryPowder: existing?.dryPowder ?? null,
    updatedAt: existing?.updatedAt ?? Date.now(),
  });
}

// ── Dry powder (§4.2.2 option c) ─────────────────────────────────────────────

export function loadDryPowder(): Record<string, number> | null {
  return loadRaw()?.dryPowder ?? null;
}

export function saveDryPowder(amount: Record<string, number> | null): void {
  const existing = loadRaw();
  saveRaw({
    userId:    USER_ID,
    holdings:  existing?.holdings ?? [],
    quotes:    existing?.quotes ?? {},
    dryPowder: amount,
    updatedAt: existing?.updatedAt ?? Date.now(),
  });
}

// ── Clear ─────────────────────────────────────────────────────────────────────

export function clearAll(): void {
  localStorage.removeItem(storageKey());
}
