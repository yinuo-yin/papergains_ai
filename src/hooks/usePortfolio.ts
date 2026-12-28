import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { Holding, Quote, PortfolioSnapshot } from '../types';
import {
  loadHoldings, saveHoldings, loadQuotes, saveQuotes,
  loadDryPowder, clearAll,
} from '../storage/portfolioStorage';
import { loadFinnhubKey, saveFinnhubKey } from '../storage/apiKeyStorage';
import { fetchQuotes } from '../services/finnhub';
import { loadCompanyNames } from '../services/company';
import { NoKeyError } from '../services/marketData';
import { useHasMarketData } from './useHasMarketData';
import { buildSnapshot } from '../engine/calc';
import { tickersNeedingQuotes } from '../engine/quotes';
import { SEED_HOLDINGS, baseFor, demoId, isDemoAccount, isDemoHolding } from '../data/seed';
import { applyTrade, applyTrades, mergeDuplicates, tradeEntries, upsertHolding, type Trade } from '../engine/trade';
import { applyScreenshot, screenshotEntries, type ScreenshotHolding } from '../engine/screenshot';
import { cashIn, cashLines, setCash } from '../engine/cash';
import { snapshotChange, canUndo, undoChange, type ChangeSnapshot } from '../engine/undo';
import {
  appendActivity, describeTrade, describeImport, diffAccount, describeEdit, describeRemoval, describeAccountRemoval, describeRename, redateActivity, removeActivity,
  type ActivityEntry,
} from '../engine/activity';
import { loadActivity, saveActivity, clearActivity } from '../storage/activityStorage';
import { clearWatchItems } from '../storage/watchlistStorage';
import { clearWatchData } from '../storage/watchDataStorage';
import { clearCompanyCaches } from '../storage/companyStorage';
import { clearIdeas, saveIdeas, takeIdeas, type SavedIdeas } from '../storage/ideasStorage';
import { renameIdeaScope } from '../services/ideas';
import { clearPlayground } from '../storage/playgroundStorage';
import { clearIdeaRecord } from '../storage/ideaRecordStorage';
import { CLEARED_KEY, clearPersonalMarks } from '../storage/vaultBundle';
import { ideaScope, isCashLike } from '../engine/ideas';
import { loadAccountAliases, saveAccountAliases, clearAccountAliases } from '../storage/accountAliasStorage';
import { addAlias, checkAccountName, type AccountAliases } from '../engine/accountNames';
import { t, usd, useMessage, type Text } from '../i18n';

const newId = () => `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

/** `renamed` is set when the undo reversed a rename, so other per-account data can follow. */
export type UndoResult = { ok: true; renamed?: { from: string; to: string } } | { ok: false; message: Text };
export type RenameResult = { ok: true } | { ok: false; message: Text };

interface LastChange {
  /** The log lines this change added. */
  entries: ActivityEntry[];
  text: string;
  snapshot: ChangeSnapshot;
  rename?: { from: string; to: string; aliasesBefore: AccountAliases };
  /** Ideas of accounts this change removed. */
  ideas: Record<string, SavedIdeas>;
}

export type AccountFilter = 'all' | string;

export interface UsePortfolioReturn {
  holdings: Holding[];
  quotes: Record<string, Quote>;
  snapshot: PortfolioSnapshot;
  allSnapshot: PortfolioSnapshot;
  accounts: string[];
  selectedAccount: AccountFilter;
  setSelectedAccount: (a: AccountFilter) => void;
  addHolding: (h: Holding) => void;
  replaceAccount: (account: string, holdings: Holding[]) => void;
  importAccounts: (imports: { account: string; holdings: Holding[] }[]) => void;
  deleteHolding: (id: string) => void;
  deleteHoldingsByTicker: (ticker: string, account: string | null) => void;
  addSharesToHolding: (ticker: string, account: string, deltaShares: number, pricePerShare: number, date?: string) => void;
  saveTrades: (trades: Trade[]) => void;
  saveScreenshot: (account: string, rows: ScreenshotHolding[], cash?: number) => void;
  updateHoldingByTickerAccount: (ticker: string, account: string, patch: Partial<Holding>) => void;
  editHolding: (ticker: string, account: string, patch: Partial<Holding>) => void;
  updateHolding: (id: string, patch: Partial<Holding>) => void;
  editCash: (account: string, total: number) => void;
  clearAccount: (account: string) => void;
  renameAccount: (from: string, to: string) => RenameResult;
  /** `syncCleared` clears the cloud copy before the page reloads. */
  clearAllData: (syncCleared: () => Promise<void>) => Promise<void>;
  activity: ActivityEntry[];
  setActivityDate: (entry: ActivityEntry, date: string) => void;
  undoText: string | null;
  undoLastChange: () => UndoResult;
  hasDemo: boolean;
  loadDemo: () => void;
  clearDemo: () => void;
  dryPowder: Record<string, number> | null;
  // Quote refresh
  refreshQuotes: () => Promise<void>;
  quotesLoading: boolean;
  quotesError: string | null;
  quotesAsOf: number | null;
  finnhubKey: string | null;
  hasMarketData: boolean;
  setFinnhubKey: (key: string) => void;
}

export function usePortfolio(): UsePortfolioReturn {
  const [holdings, setHoldings]   = useState<Holding[]>(() => mergeDuplicates(loadHoldings()));
  const [activity, setActivity] = useState<ActivityEntry[]>(() => loadActivity());
  // Not saved: a restore or reload starts without undo, so it can never roll back across one.
  const [lastChange, setLastChange] = useState<LastChange | null>(null);
  const [quotes, setQuotes]       = useState<Record<string, Quote>>(() => loadQuotes());
  const [pickedAccount, setSelectedAccountRaw] = useState<AccountFilter>('all');
  const [dryPowder]               = useState<Record<string, number> | null>(() => loadDryPowder());
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [quotesError, setQuotesError]     = useMessage();
  const [finnhubKey, setFinnhubKeyState]  = useState<string | null>(() => loadFinnhubKey());
  const hasMarketData = useHasMarketData(finnhubKey);

  useEffect(() => {
    saveHoldings(holdings);
  }, [holdings]);

  // Always the newest list, so two updates in one tick both build on each other.
  const holdingsRef = useRef(holdings);
  const commit = useCallback((update: (prev: Holding[]) => Holding[]) => {
    const prev = holdingsRef.current;
    const next = update(prev);
    holdingsRef.current = next;
    setHoldings(next);
    // A removed account's ideas must not come back if its name is used again.
    const kept = new Set(next.map(h => h.account));
    const ideas = takeIdeas([...new Set(prev.map(h => h.account))].filter(a => !kept.has(a)).map(ideaScope));
    return { prev, next, ideas };
  }, []);

  const accounts = useMemo(
    () => [...new Set(holdings.map(h => h.account))].sort(),
    [holdings],
  );

  // An account that is gone (say, the demo's) falls back to all.
  const selectedAccount = accounts.includes(pickedAccount) ? pickedAccount : 'all';

  const setSelectedAccount = useCallback((a: AccountFilter) => {
    setSelectedAccountRaw(a);
  }, []);

  const filteredHoldings = useMemo(
    () => selectedAccount === 'all' ? holdings : holdings.filter(h => h.account === selectedAccount),
    [holdings, selectedAccount],
  );

  const snapshot    = useMemo(() => buildSnapshot(filteredHoldings, quotes), [filteredHoldings, quotes]);
  const allSnapshot = useMemo(() => buildSnapshot(holdings, quotes), [holdings, quotes]);

  // Most recent quote timestamp across all cached quotes
  const quotesAsOf = useMemo((): number | null => {
    const vals = Object.values(quotes);
    if (vals.length === 0) return null;
    return Math.max(...vals.map(q => q.asOf));
  }, [quotes]);

  const setFinnhubKey = useCallback((key: string) => {
    saveFinnhubKey(key);
    setFinnhubKeyState(key.trim() || null);
  }, []);

  const quotesInFlight = useRef(false);

  const refreshQuotes = useCallback(async () => {
    if (!hasMarketData || quotesInFlight.current) return;
    quotesInFlight.current = true;
    setQuotesLoading(true);
    setQuotesError(null);
    try {
      const tickers = holdings.map(h => h.ticker);

      // Names for holdings that have none arrive in their own time, so they never hold up prices.
      const needsName = holdings.filter(h => !h.name && !isCashLike(h)).map(h => h.ticker);
      void loadCompanyNames(needsName, finnhubKey).then(names => {
        if (Object.keys(names).length === 0) return;
        commit(prev => prev.map(h => {
          const name = names[h.ticker.toUpperCase()];
          return name && !h.name ? { ...h, name } : h;
        }));
      });

      const { quotes: fresh, failed } = await fetchQuotes(tickers, finnhubKey);

      // Update quotes
      const merged = { ...loadQuotes(), ...fresh };
      saveQuotes(merged);
      setQuotes(merged);

      if (failed.length > 0) {
        setQuotesError(() => t().errors.quotesFailedFor(failed.join(', ')));
      }
    } catch (err) {
      // No site key and no own key: the header now offers the key prompt instead of an error.
      if (!(err instanceof NoKeyError)) setQuotesError(() => t().errors.quotesFailed);
    } finally {
      quotesInFlight.current = false;
      setQuotesLoading(false);
    }
  }, [commit, finnhubKey, hasMarketData, holdings, setQuotesError]);

  // Load missing or stale quotes without a Refresh click (app open, demo, import). Each ticker is
  // tried once per session so a failing ticker cannot cause a retry loop.
  const autoTried = useRef(new Set<string>());
  useEffect(() => {
    if (!hasMarketData) return;
    const needing = tickersNeedingQuotes(holdings, quotes, Date.now());
    if (!needing.some(t => !autoTried.current.has(t))) return;
    needing.forEach(t => autoTried.current.add(t));
    void refreshQuotes();
  }, [holdings, quotes, hasMarketData, refreshQuotes]);

  // One change, one Undo, however many log lines it adds.
  const recordEntries = useCallback((entries: ActivityEntry[], update: (prev: Holding[]) => Holding[], rename?: LastChange['rename'], noun: 'trades' | 'changes' = 'trades') => {
    const { prev, next, ideas } = commit(update);
    if (entries.length === 0 || next === prev) return;
    const log = entries.reduce(appendActivity, loadActivity());
    saveActivity(log);
    setActivity(log);
    const text = entries.length === 1 ? entries[0].text : t().activity[noun](entries.length);
    setLastChange({ entries, text, snapshot: snapshotChange(prev, next), rename, ideas });
  }, [commit]);

  // Demo holdings are made-up, so changes to them are not logged (text null).
  const recordChange = useCallback((text: string | null, update: (prev: Holding[]) => Holding[], rename?: LastChange['rename'], date?: string) => {
    recordEntries(text ? [{ at: Date.now(), text, date }] : [], update, rename);
  }, [recordEntries]);

  const setActivityDate = useCallback((entry: ActivityEntry, date: string) => {
    const log = redateActivity(loadActivity(), entry, date);
    saveActivity(log);
    setActivity(log);
  }, []);

  const addHolding = useCallback((h: Holding) => {
    commit(prev => [...prev, h]);
  }, [commit]);

  const replaceAccount = useCallback((account: string, added: Holding[]) => {
    const incoming = mergeDuplicates(added);
    commit(prev => [...baseFor(prev, incoming).filter(h => h.account !== account), ...incoming]);
  }, [commit]);

  const importAccounts = useCallback((added: { account: string; holdings: Holding[] }[]) => {
    const imports = added.map(i => ({ ...i, holdings: mergeDuplicates(i.holdings) }));
    const diffs = imports.map(({ account, holdings: incoming }) => ({
      account,
      diff: diffAccount(holdingsRef.current.filter(h => h.account === account && !isDemoHolding(h)), incoming),
    }));
    const accounts = new Set(imports.map(i => i.account));
    const incoming = imports.flatMap(i => i.holdings);
    recordChange(describeImport(diffs), prev => [
      ...baseFor(prev, incoming).filter(h => !accounts.has(h.account)),
      ...incoming,
    ]);
  }, [recordChange]);

  const deleteHolding = useCallback((id: string) => {
    commit(prev => prev.filter(h => h.id !== id));
  }, [commit]);

  const deleteHoldingsByTicker = useCallback((ticker: string, account: string | null) => {
    const t = ticker.toUpperCase();
    const matches = (h: Holding) => h.ticker.toUpperCase() === t && (account === null || h.account === account);
    const text = holdingsRef.current.some(h => matches(h) && !isDemoHolding(h)) ? describeRemoval(t, account) : null;
    recordChange(text, prev => prev.filter(h => !matches(h)));
  }, [recordChange]);

  const addSharesToHolding = useCallback((ticker: string, account: string, deltaShares: number, pricePerShare: number, date?: string) => {
    const t = ticker.toUpperCase();
    const text = isDemoAccount(holdingsRef.current, account) ? null : describeTrade(t, deltaShares, pricePerShare, account);
    recordChange(text, prev => applyTrade(prev, ticker, account, deltaShares, pricePerShare, newId(), date), undefined, date);
  }, [recordChange]);

  const saveTrades = useCallback((trades: Trade[]) => {
    recordEntries(tradeEntries(holdingsRef.current, trades, Date.now()), prev => applyTrades(prev, trades, newId));
  }, [recordEntries]);

  const saveScreenshot = useCallback((account: string, rows: ScreenshotHolding[], cash?: number) => {
    // Rows and cash from a picture are real, so they never build on demo rows.
    const own = (hs: Holding[]) => baseFor(hs, cash === undefined ? rows : [...rows, { ticker: 'CASH' }]);
    recordEntries(screenshotEntries(own(holdingsRef.current), account, rows, Date.now(), cash), prev => applyScreenshot(own(prev), account, rows, newId, cash), undefined, 'changes');
  }, [recordEntries]);

  const updateHoldingByTickerAccount = useCallback((ticker: string, account: string, patch: Partial<Holding>) => {
    commit(prev => upsertHolding(prev, ticker, account, patch, newId()));
  }, [commit]);

  const editHolding = useCallback((ticker: string, account: string, patch: Partial<Holding>) => {
    const t = ticker.toUpperCase();
    const existing = holdingsRef.current.find(h => h.ticker.toUpperCase() === t && h.account === account);
    const text = existing && isDemoHolding(existing) ? null : describeEdit(t, account, patch.shares ?? existing?.shares ?? 0);
    recordChange(text, prev => upsertHolding(prev, t, account, patch, newId()));
  }, [recordChange]);

  const editCash = useCallback((account: string, total: number) => {
    const lines = cashLines(holdingsRef.current, account);
    const demo = (lines.length ? lines : holdingsRef.current.filter(h => h.account === account)).every(isDemoHolding);
    const text = demo ? null : t().activity.cash(account, usd(cashIn(holdingsRef.current, account)), usd(total));
    // A line added to a demo account is demo too, so it leaves with the demo.
    recordChange(text, prev => setCash(prev, account, total, demo ? demoId(newId()) : newId()));
  }, [recordChange]);

  const updateHolding = useCallback((id: string, patch: Partial<Holding>) => {
    commit(prev => prev.map(h => (h.id === id ? { ...h, ...patch } : h)));
  }, [commit]);

  const clearAccount = useCallback((account: string) => {
    const real = holdingsRef.current.filter(h => h.account === account && !isDemoHolding(h));
    recordChange(real.length > 0 ? describeAccountRemoval(account, real.length) : null, prev => prev.filter(h => h.account !== account));
    setSelectedAccountRaw(prev => (prev === account ? 'all' : prev));
  }, [recordChange]);

  const renameAccount = useCallback((from: string, to: string): RenameResult => {
    const name = to.trim();
    const taken = [...new Set(holdingsRef.current.map(h => h.account))];
    if (checkAccountName(name, from, taken)) return { ok: false, message: () => checkAccountName(name, from, taken)! };
    if (name === from) return { ok: true };
    const rows = holdingsRef.current.filter(h => h.account === from);
    if (!rows.some(h => !isDemoHolding(h))) return { ok: false, message: () => t().errors.demoRename };
    const aliasesBefore = loadAccountAliases();
    saveAccountAliases(addAlias(aliasesBefore, from, name));
    renameIdeaScope(ideaScope(from), ideaScope(name));
    recordChange(describeRename(from, name), prev => prev.map(h => (h.account === from ? { ...h, account: name } : h)), { from, to: name, aliasesBefore });
    setSelectedAccountRaw(prev => (prev === from ? name : prev));
    return { ok: true };
  }, [recordChange]);

  const undoLastChange = useCallback((): UndoResult => {
    if (!lastChange) return { ok: false, message: () => t().errors.nothingToUndo };
    if (!canUndo(holdingsRef.current, lastChange.snapshot)) return { ok: false, message: () => t().errors.undoBlocked };
    const { rename, ideas } = lastChange;
    // Before the commit, which drops the ideas of a name that goes away.
    if (rename) renameIdeaScope(ideaScope(rename.to), ideaScope(rename.from));
    commit(prev => undoChange(prev, lastChange.snapshot));
    Object.entries(ideas).forEach(([scope, saved]) => saveIdeas(scope, saved));
    const log = removeActivity(loadActivity(), lastChange.entries);
    saveActivity(log);
    setActivity(log);
    setLastChange(null);
    if (!rename) return { ok: true };
    saveAccountAliases(rename.aliasesBefore);
    setSelectedAccountRaw(prev => (prev === rename.to ? rename.from : prev));
    return { ok: true, renamed: { from: rename.to, to: rename.from } };
  }, [commit, lastChange]);

  const loadDemo = useCallback(() => {
    const accountNames = new Set(SEED_HOLDINGS.map(h => h.account));
    accountNames.forEach(account => replaceAccount(account, SEED_HOLDINGS.filter(h => h.account === account)));
  }, [replaceAccount]);

  const clearDemo = useCallback(() => {
    commit(prev => prev.filter(h => !isDemoHolding(h)));
    setSelectedAccountRaw('all');
  }, [commit]);

  const hasDemo = useMemo(() => holdings.some(isDemoHolding), [holdings]);

  const clearAllData = useCallback(async (syncCleared: () => Promise<void>) => {
    // Empty in memory too, so nothing still loading writes the old holdings back.
    commit(() => []);
    localStorage.setItem(CLEARED_KEY, '1');
    clearAll();
    clearActivity();
    clearAccountAliases();
    clearWatchItems();
    clearWatchData();
    clearCompanyCaches();
    clearIdeas();
    clearPlayground();
    clearIdeaRecord();
    clearPersonalMarks();
    await syncCleared();
    window.location.reload();
  }, [commit]);

  return {
    holdings, quotes, snapshot, allSnapshot, accounts,
    selectedAccount, setSelectedAccount,
    addHolding, replaceAccount, importAccounts, deleteHolding, deleteHoldingsByTicker,
    addSharesToHolding, saveTrades, saveScreenshot, updateHoldingByTickerAccount, editHolding, updateHolding, editCash,
    clearAccount, renameAccount, clearAllData, activity, setActivityDate, undoText: lastChange?.text ?? null, undoLastChange, hasDemo, loadDemo, clearDemo,
    dryPowder,
    refreshQuotes, quotesLoading, quotesError, quotesAsOf,
    finnhubKey, hasMarketData, setFinnhubKey,
  };
}
