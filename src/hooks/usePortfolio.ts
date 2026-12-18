import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { Holding, Quote, PortfolioSnapshot } from '../types';
import {
  loadHoldings, saveHoldings, loadQuotes, saveQuotes,
  replaceAccountHoldings, clearAccount as storeClearAccount,
  loadDryPowder, clearAll,
} from '../storage/portfolioStorage';
import { loadFinnhubKey, saveFinnhubKey } from '../storage/apiKeyStorage';
import { fetchQuotes, fetchCompanyNames } from '../services/finnhub';
import { NoKeyError } from '../services/marketData';
import { useHasMarketData } from './useHasMarketData';
import { buildSnapshot } from '../engine/calc';
import { tickersNeedingQuotes } from '../engine/quotes';
import { SEED_HOLDINGS, isDemoHolding } from '../data/seed';
import { applyTrade } from '../engine/trade';
import {
  appendActivity, describeTrade, describeEdit, describeRemoval, describeAccountRemoval,
  type ActivityEntry,
} from '../engine/activity';
import { loadActivity, saveActivity, clearActivity } from '../storage/activityStorage';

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
  deleteHolding: (id: string) => void;
  deleteHoldingsByTicker: (ticker: string, account: string | null) => void;
  addSharesToHolding: (ticker: string, account: string, deltaShares: number, pricePerShare: number) => void;
  updateHoldingByTickerAccount: (ticker: string, account: string, patch: Partial<Holding>) => void;
  editHolding: (ticker: string, account: string, patch: Partial<Holding>) => void;
  updateHolding: (id: string, patch: Partial<Holding>) => void;
  clearAccount: (account: string) => void;
  clearAllData: () => void;
  activity: ActivityEntry[];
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
  const [holdings, setHoldings]   = useState<Holding[]>(() => loadHoldings());
  const [activity, setActivity] = useState<ActivityEntry[]>(() => loadActivity());
  const [quotes, setQuotes]       = useState<Record<string, Quote>>(() => loadQuotes());
  const [selectedAccount, setSelectedAccountRaw] = useState<AccountFilter>('all');
  const [dryPowder]               = useState<Record<string, number> | null>(() => loadDryPowder());
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [quotesError, setQuotesError]     = useState<string | null>(null);
  const [finnhubKey, setFinnhubKeyState]  = useState<string | null>(() => loadFinnhubKey());
  const hasMarketData = useHasMarketData(finnhubKey);

  useEffect(() => {
    saveHoldings(holdings);
  }, [holdings]);

  const accounts = useMemo(
    () => [...new Set(holdings.map(h => h.account))].sort(),
    [holdings],
  );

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

      // Holdings that still have no company name — fetch in parallel with quotes
      const needsName = holdings
        .filter(h => !h.name && h.assetType !== 'cash')
        .map(h => h.ticker);

      const [{ quotes: fresh, failed }, fetchedNames] = await Promise.all([
        fetchQuotes(tickers, finnhubKey),
        needsName.length > 0
          ? fetchCompanyNames(needsName, finnhubKey)
          : Promise.resolve({} as Record<string, string>),
      ]);

      // Update quotes
      const merged = { ...loadQuotes(), ...fresh };
      saveQuotes(merged);
      setQuotes(merged);

      // Batch-update names for holdings that now have one
      if (Object.keys(fetchedNames).length > 0) {
        setHoldings(prev => prev.map(h => {
          const name = fetchedNames[h.ticker.toUpperCase()];
          return name && !h.name ? { ...h, name } : h;
        }));
      }

      if (failed.length > 0) {
        setQuotesError(`Couldn't fetch quotes for: ${failed.join(', ')}`);
      }
    } catch (err) {
      // No site key and no own key: the header now offers the key prompt instead of an error.
      if (!(err instanceof NoKeyError)) setQuotesError('Quote refresh failed — check your connection and try again.');
    } finally {
      quotesInFlight.current = false;
      setQuotesLoading(false);
    }
  }, [finnhubKey, hasMarketData, holdings]);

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

  // Demo holdings are made-up, so changes to them are not logged.
  const logActivity = useCallback((text: string) => {
    const next = appendActivity(loadActivity(), { at: Date.now(), text });
    saveActivity(next);
    setActivity(next);
  }, []);

  const addHolding = useCallback((h: Holding) => {
    setHoldings(prev => [...prev, h]);
  }, []);

  const replaceAccount = useCallback((account: string, incoming: Holding[]) => {
    setHoldings(replaceAccountHoldings(account, incoming));
  }, []);

  const deleteHolding = useCallback((id: string) => {
    setHoldings(prev => prev.filter(h => h.id !== id));
  }, []);

  const deleteHoldingsByTicker = useCallback((ticker: string, account: string | null) => {
    const t = ticker.toUpperCase();
    const matches = (h: Holding) => h.ticker.toUpperCase() === t && (account === null || h.account === account);
    if (holdings.some(h => matches(h) && !isDemoHolding(h))) logActivity(describeRemoval(t, account));
    setHoldings(prev => prev.filter(h => !matches(h)));
  }, [holdings, logActivity]);

  const addSharesToHolding = useCallback((ticker: string, account: string, deltaShares: number, pricePerShare: number) => {
    const id = `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const next = applyTrade(holdings, ticker, account, deltaShares, pricePerShare, id);
    if (next === holdings) return;
    const t = ticker.toUpperCase();
    const touchesDemo = holdings.some(h => h.ticker.toUpperCase() === t && h.account === account && isDemoHolding(h));
    if (!touchesDemo) logActivity(describeTrade(t, deltaShares, pricePerShare, account));
    setHoldings(next);
  }, [holdings, logActivity]);

  const updateHoldingByTickerAccount = useCallback((ticker: string, account: string, patch: Partial<Holding>) => {
    const t = ticker.toUpperCase();
    setHoldings(prev => {
      const idx = prev.findIndex(h => h.ticker.toUpperCase() === t && h.account === account);
      if (idx === -1) {
        // No existing holding — create one from the patch fields
        const isCash = ['CASH', 'SPAXX', 'FCASH', 'CORE'].includes(t);
        return [...prev, {
          id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ticker: t,
          account,
          shares: patch.shares ?? 0,
          costBasis: patch.costBasis,
          lastPrice: isCash ? 1 : (patch.lastPrice ?? patch.costBasis ?? 0),
          assetType: isCash ? 'cash' as const : 'stock' as const,
        }];
      }
      return prev.map((h, i) => i === idx ? { ...h, ...patch } : h);
    });
  }, []);

  const editHolding = useCallback((ticker: string, account: string, patch: Partial<Holding>) => {
    const t = ticker.toUpperCase();
    const existing = holdings.find(h => h.ticker.toUpperCase() === t && h.account === account);
    if (!existing || !isDemoHolding(existing)) logActivity(describeEdit(t, account, patch.shares ?? existing?.shares ?? 0));
    updateHoldingByTickerAccount(t, account, patch);
  }, [holdings, logActivity, updateHoldingByTickerAccount]);

  const updateHolding = useCallback((id: string, patch: Partial<Holding>) => {
    setHoldings(prev => prev.map(h => (h.id === id ? { ...h, ...patch } : h)));
  }, []);

  const clearAccount = useCallback((account: string) => {
    const real = holdings.filter(h => h.account === account && !isDemoHolding(h));
    if (real.length > 0) logActivity(describeAccountRemoval(account, real.length));
    setHoldings(storeClearAccount(account));
    setSelectedAccountRaw(prev => (prev === account ? 'all' : prev));
  }, [holdings, logActivity]);

  const loadDemo = useCallback(() => {
    const accountNames = new Set(SEED_HOLDINGS.map(h => h.account));
    accountNames.forEach(account => replaceAccount(account, SEED_HOLDINGS.filter(h => h.account === account)));
  }, [replaceAccount]);

  const clearDemo = useCallback(() => {
    setHoldings(prev => prev.filter(h => !isDemoHolding(h)));
    setSelectedAccountRaw('all');
  }, []);

  const hasDemo = useMemo(() => holdings.some(isDemoHolding), [holdings]);

  const clearAllData = useCallback(() => {
    clearAll();
    clearActivity();
    window.location.reload();
  }, []);

  return {
    holdings, quotes, snapshot, allSnapshot, accounts,
    selectedAccount, setSelectedAccount,
    addHolding, replaceAccount, deleteHolding, deleteHoldingsByTicker,
    addSharesToHolding, updateHoldingByTickerAccount, editHolding, updateHolding,
    clearAccount, clearAllData, activity, hasDemo, loadDemo, clearDemo,
    dryPowder,
    refreshQuotes, quotesLoading, quotesError, quotesAsOf,
    finnhubKey, hasMarketData, setFinnhubKey,
  };
}
