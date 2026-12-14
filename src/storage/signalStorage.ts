import type { PricePoint, PositionSignal, SignalConfig } from '../types';
import { DEFAULT_SIGNAL_CONFIG } from '../types';

const KEY_CONFIG   = 'pg:me:signals-config';
const KEY_HISTORY  = 'pg:me:price-history';
const KEY_SIGNALS  = 'pg:me:signals';
const KEY_THESIS   = 'pg:me:thesis';
const KEY_EARNINGS = 'pg:me:earnings'; // ticker → { date: string, fetchedAt: number }

// ── Signal config ─────────────────────────────────────────────────────────────

// Old default tier colors (amber / orange / green) → new defaults (purple / orange / red),
// so a saved config picks up the new colors unless the user chose a custom one.
const LEGACY_TIER_COLORS: Record<string, string> = {
  '#f59e0b': '#A21CAF',
  '#f97316': '#F08C00',
  '#34d399': '#D62828',
};

export function migrateTierColors(cfg: SignalConfig): SignalConfig {
  return {
    ...cfg,
    drawdownTiers: cfg.drawdownTiers.map(t => {
      const next = LEGACY_TIER_COLORS[t.color?.toLowerCase()];
      return next ? { ...t, color: next } : t;
    }),
  };
}

export function loadSignalConfig(): SignalConfig {
  try {
    const raw = localStorage.getItem(KEY_CONFIG);
    return raw ? migrateTierColors(JSON.parse(raw) as SignalConfig) : DEFAULT_SIGNAL_CONFIG;
  } catch {
    return DEFAULT_SIGNAL_CONFIG;
  }
}

export function saveSignalConfig(cfg: SignalConfig): void {
  localStorage.setItem(KEY_CONFIG, JSON.stringify(cfg));
}

// ── Price history cache ───────────────────────────────────────────────────────

type HistoryCache = Record<string, { data: PricePoint[]; fetchedAt: number }>;

export function loadPriceHistory(): HistoryCache {
  try {
    const raw = localStorage.getItem(KEY_HISTORY);
    return raw ? (JSON.parse(raw) as HistoryCache) : {};
  } catch {
    return {};
  }
}

export function savePriceHistory(cache: HistoryCache): void {
  localStorage.setItem(KEY_HISTORY, JSON.stringify(cache));
}

export function setPriceHistory(ticker: string, data: PricePoint[]): void {
  const cache = loadPriceHistory();
  cache[ticker.toUpperCase()] = { data, fetchedAt: Date.now() };
  savePriceHistory(cache);
}

/** Returns cached history if fetched within the last N hours, else null. */
export function getCachedHistory(ticker: string, maxAgeHours = 20): PricePoint[] | null {
  const cache = loadPriceHistory();
  const entry = cache[ticker.toUpperCase()];
  if (!entry) return null;
  const ageHours = (Date.now() - entry.fetchedAt) / 3600000;
  return ageHours <= maxAgeHours ? entry.data : null;
}

// ── Computed signals cache ────────────────────────────────────────────────────

type SignalsCache = Record<string, PositionSignal>;

export function loadSignals(): SignalsCache {
  try {
    const raw = localStorage.getItem(KEY_SIGNALS);
    return raw ? (JSON.parse(raw) as SignalsCache) : {};
  } catch {
    return {};
  }
}

export function saveSignals(signals: SignalsCache): void {
  localStorage.setItem(KEY_SIGNALS, JSON.stringify(signals));
}

// ── Thesis intact flags ───────────────────────────────────────────────────────

export function loadThesis(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(KEY_THESIS);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function saveThesis(thesis: Record<string, boolean>): void {
  localStorage.setItem(KEY_THESIS, JSON.stringify(thesis));
}

export function getThesisIntact(ticker: string): boolean {
  const map = loadThesis();
  return map[ticker.toUpperCase()] ?? true; // default true
}

// ── Earnings cache ────────────────────────────────────────────────────────────

interface EarningsEntry { date: string | null; fetchedAt: number }
type EarningsCache = Record<string, EarningsEntry>;

export function loadEarningsCache(): EarningsCache {
  try {
    const raw = localStorage.getItem(KEY_EARNINGS);
    return raw ? (JSON.parse(raw) as EarningsCache) : {};
  } catch {
    return {};
  }
}

export function saveEarningsCache(cache: EarningsCache): void {
  localStorage.setItem(KEY_EARNINGS, JSON.stringify(cache));
}

export function getCachedEarnings(ticker: string, maxAgeHours = 20): string | null | undefined {
  const cache = loadEarningsCache();
  const entry = cache[ticker.toUpperCase()];
  if (!entry) return undefined; // undefined = not cached
  const ageHours = (Date.now() - entry.fetchedAt) / 3600000;
  return ageHours <= maxAgeHours ? entry.date : undefined;
}
