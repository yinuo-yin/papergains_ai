import { LANGUAGE_KEY, t } from '../i18n';
import { mergeLogs, type LogEntry } from '../engine/ideaRecord';
/**
 * The vault bundle: the localStorage keys worth keeping, gathered into one
 * object that gets encrypted (see src/crypto/vault.ts).
 *
 * Values are kept as the raw localStorage strings so this module does not
 * depend on each storage module's types. Caches that can be re-downloaded
 * (quotes history, signals, earnings) are left out on purpose.
 */

export const BUNDLE_SCHEMA = 1;

/** Keys that are backed up and synced. */
export const VAULT_KEYS = [
  'pg:me:portfolio',       // holdings (incl. account names), cached quotes, dry powder
  'pg:me:activity',        // "Recent changes" log (tickers and share counts, so vault only)
  'pg:me:account-aliases', // old account name to new name, for re-imports (names only)
  'pg:me:profile',         // investment profile answers
  'pg:me:watchlist',       // buy candidates
  'pg:me:buckets',         // bucket assignments
  'pg:me:thesis',          // thesis-intact flags
  'pg:me:signals-config',  // signal thresholds
  'pg:me:username',
  'pg:me:finnhub-key',
  'pg:me:playground',      // pretend trading: the start and the pretend trades
  'pg:me:idea-log',        // names the AI showed and when (public facts only)
] as const;

/** Re-downloadable caches, cleared when a different bundle is restored. */
export const CACHE_KEYS = [
  'pg:me:price-history',
  'pg:me:signals',
  'pg:me:earnings',
  'pg:me:earnings-v2',
  'pg:me:watch-data',      // prices for watched tickers
  'pg:me:metrics',         // company snapshot figures
  'pg:me:sectors',         // industries saved before 5.4.1
  'pg:me:profiles',        // company names and industries
  'pg:me:ideas',           // last set of cash ideas
  'pg:me:playground-prices', // quotes, closes and splits for the playground
  'pg:me:idea-prices',     // prices then and now for past ideas
  'pg:draft:manual-entry', // half-typed manual entry holding
] as const;

/** Device-only keys: never synced or backed up, cleared when this browser's data is forgotten. */
export const DEVICE_KEYS = [
  'pg:buddy-ack',          // version of the buddy privacy notice accepted on this device
  'pg:me:buddy-amounts',   // "Share amounts and account names" switch
  'pg:screenshot-ack',     // consent to send screenshots to the AI, asked once per device
  'pg:ideas-ack',          // consent to ask the AI for ideas
  'pg:ideas-profile',      // whether that sends the profile text
  'pg:profile-draft-ack',  // consent to send typed answers to the AI for a profile draft
  'pg:layout',             // open, collapsed and hidden sections
  'pg:profile-reminder',   // how often "Not now" was pressed on the profile reminder
  LANGUAGE_KEY,            // chosen language
] as const;

/**
 * Set by "Clear all data" until the cloud copy is cleared too or the member has chosen a copy, so an
 * empty browser is never refilled from the cloud without asking.
 */
export const CLEARED_KEY = 'pg:cleared';

export interface VaultBundle {
  schema: typeof BUNDLE_SCHEMA;
  items: Partial<Record<(typeof VAULT_KEYS)[number], string>>;
}

type KV = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function collectBundle(storage: KV = localStorage): VaultBundle {
  const items: VaultBundle['items'] = {};
  for (const k of VAULT_KEYS) {
    const v = storage.getItem(k);
    if (v != null) items[k] = v;
  }
  return { schema: BUNDLE_SCHEMA, items };
}

/** Stable string form, used both for encryption and for change detection. */
export function serializeBundle(b: VaultBundle): string {
  const items: Record<string, string> = {};
  for (const k of VAULT_KEYS) if (b.items[k] != null) items[k] = b.items[k]!;
  return JSON.stringify({ schema: b.schema, items });
}

/**
 * Serialized bundle minus data that changes without the member editing anything:
 * the portfolio's `updatedAt` stamp and its cached quotes. Used to decide whether
 * this browser and the cloud really differ (and whether autosave has anything to upload).
 */
export function comparableForm(serialized: string): string {
  try {
    const b = JSON.parse(serialized) as VaultBundle;
    const p = b.items?.['pg:me:portfolio'];
    if (p) {
      const rest = JSON.parse(p) as Record<string, unknown>;
      delete rest.updatedAt;
      delete rest.quotes;
      b.items['pg:me:portfolio'] = JSON.stringify(rest);
    }
    return JSON.stringify(b);
  } catch {
    return serialized;
  }
}

export function parseBundle(json: string): VaultBundle {
  const obj = JSON.parse(json) as { schema?: unknown; items?: unknown };
  if (obj?.schema !== BUNDLE_SCHEMA || typeof obj.items !== 'object' || obj.items === null) {
    throw new Error(t().vault.errors.unsupportedContents);
  }
  const items: VaultBundle['items'] = {};
  const raw = obj.items as Record<string, unknown>;
  for (const k of VAULT_KEYS) {
    if (typeof raw[k] === 'string') items[k] = raw[k] as string;
  }
  return { schema: BUNDLE_SCHEMA, items };
}

/** Replace this browser's saved data with the bundle (unknown keys ignored). */
export function applyBundle(b: VaultBundle, storage: KV = localStorage): void {
  for (const k of VAULT_KEYS) {
    const v = b.items[k];
    if (v != null) storage.setItem(k, v);
    else storage.removeItem(k);
  }
  clearCaches(storage);
  storage.removeItem(CLEARED_KEY);
}

/** Re-downloadable data names tickers, so "Clear all data" removes it too. */
export function clearCaches(storage: KV = localStorage): void {
  for (const k of CACHE_KEYS) storage.removeItem(k);
}

/** What "Clear all data" removes beyond the holdings' own stores: marks on tickers, the own key and the menu name. */
export function clearPersonalMarks(storage: KV = localStorage): void {
  for (const k of ['pg:me:buckets', 'pg:me:thesis', 'pg:me:finnhub-key', 'pg:me:username'] satisfies (typeof VAULT_KEYS)[number][]) storage.removeItem(k);
}

/** Remove every saved key from this browser (used on sign-out "forget"). */
export function clearLocalData(storage: KV = localStorage): void {
  for (const k of [...VAULT_KEYS, ...CACHE_KEYS, ...DEVICE_KEYS, CLEARED_KEY]) storage.removeItem(k);
}

/**
 * Drops the cleared mark after an upload of `saved`, unless this browser has changed since: an upload
 * that began before "Clear all data" holds the old holdings, so the mark must outlast it.
 */
export function settleCleared(saved: string, storage: KV = localStorage): void {
  if (comparableForm(serializeBundle(collectBundle(storage))) === comparableForm(saved)) storage.removeItem(CLEARED_KEY);
}

/** True when the bundle has no holdings worth protecting. */
export function bundleIsEmpty(b: VaultBundle): boolean {
  const p = b.items['pg:me:portfolio'];
  if (!p) return Object.keys(b.items).every(k => k === 'pg:me:activity' || k === 'pg:me:account-aliases' || k === 'pg:me:idea-log');
  try {
    const parsed = JSON.parse(p) as { holdings?: unknown[] };
    return !parsed.holdings || parsed.holdings.length === 0;
  } catch {
    return false;
  }
}

const IDEA_LOG = 'pg:me:idea-log';

function parseLog(text: string | undefined): LogEntry[] {
  try {
    const log: unknown = JSON.parse(text ?? '[]');
    return Array.isArray(log) ? log as LogEntry[] : [];
  } catch { return []; }
}

const withoutLog = (b: VaultBundle) => {
  const items = { ...b.items };
  delete items[IDEA_LOG];
  return comparableForm(serializeBundle({ ...b, items }));
};

/** Both copies' names, each with its earliest date. The first copy's own text when it already has every name. */
function mergeIdeaLog(first: VaultBundle, second: VaultBundle, storage: KV): void {
  const base = parseLog(first.items[IDEA_LOG]);
  const merged = mergeLogs(base, parseLog(second.items[IDEA_LOG]));
  const text = merged === base ? first.items[IDEA_LOG] : JSON.stringify(merged);
  if (text) storage.setItem(IDEA_LOG, text);
}

/**
 * Takes the copy the member picked over the other. Past ideas of both are kept, except when a cleared
 * browser keeps its own, which must stay cleared.
 */
export function applyChoice(which: 'cloud' | 'local', cloud: VaultBundle, storage: KV = localStorage): void {
  const local = collectBundle(storage);
  const cleared = storage.getItem(CLEARED_KEY);
  if (which === 'cloud') applyBundle(cloud, storage);
  // Keeping this browser's copy leaves the mark until its upload succeeds (settleCleared).
  if (which === 'cloud') storage.removeItem(CLEARED_KEY);
  if (which === 'cloud' || !cleared) mergeIdeaLog(cloud, local, storage);
}

/**
 * Brings this browser and an unlocked cloud copy together where nothing needs choosing: `same` apart from
 * the idea log, or `restored` because this browser had nothing to protect. The log fills itself in, so the
 * two are merged rather than asked about. `choose` leaves this browser untouched, and is the answer for a browser
 * that was cleared while the cloud copy was not.
 */
export function reconcile(cloud: VaultBundle, storage: KV = localStorage): 'same' | 'restored' | 'choose' {
  const local = collectBundle(storage);
  const same = withoutLog(local) === withoutLog(cloud);
  if (!same && (!bundleIsEmpty(local) || storage.getItem(CLEARED_KEY))) return 'choose';
  storage.removeItem(CLEARED_KEY);
  if (!same) applyBundle(cloud, storage);
  // The cloud goes first, so nothing is uploaded when it already has every name.
  mergeIdeaLog(cloud, local, storage);
  return same ? 'same' : 'restored';
}

export interface BundleSummary {
  holdings: number;
  accounts: number;
  updatedAt: number | null;
  /** null without a playground. */
  pretendTrades: number | null;
}

function countPretendTrades(b: VaultBundle): number | null {
  try {
    return (JSON.parse(b.items['pg:me:playground'] ?? 'null') as { trades?: unknown[] } | null)?.trades?.length ?? null;
  } catch {
    return null;
  }
}

export function summarizeBundle(b: VaultBundle): BundleSummary {
  const pretendTrades = countPretendTrades(b);
  try {
    const p = JSON.parse(b.items['pg:me:portfolio'] ?? '{}') as { holdings?: { account?: string }[]; updatedAt?: number };
    const holdings = p.holdings ?? [];
    return {
      holdings: holdings.length,
      accounts: new Set(holdings.map(h => h.account)).size,
      updatedAt: typeof p.updatedAt === 'number' ? p.updatedAt : null,
      pretendTrades,
    };
  } catch {
    return { holdings: 0, accounts: 0, updatedAt: null, pretendTrades };
  }
}
