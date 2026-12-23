import { useEffect, useMemo, useState } from 'react';
import { loadUsername, saveUsername } from './storage/userStorage';
import { exportHoldingsToCsv } from './utils/exportCsv';
import { usePortfolio, type UndoResult } from './hooks/usePortfolio';
import { useProfile } from './hooks/useProfile';
import { buildSnapshot } from './engine/calc';
import { Sidebar, type SidebarTab } from './components/layout/Sidebar';
import { DashboardHeader } from './components/layout/DashboardHeader';
import { HoldingsTable } from './components/holdings/HoldingsTable';
import { ConcentrationChart } from './components/charts/ConcentrationChart';
import { EmptyState } from './components/import/EmptyState';
import { ImportModal } from './components/import/ImportModal';
import { ManualEntryModal } from './components/import/ManualEntryModal';
import { PositionEditModal } from './components/holdings/PositionEditModal';
import { TradeModal } from './components/holdings/TradeModal';
import { RecentChanges } from './components/holdings/RecentChanges';
import { ChatPanel } from './components/chat/ChatPanel';
import { useBuddy } from './hooks/useBuddy';
import { useMediaQuery } from './hooks/useMediaQuery';
import { useVaultController } from './vault/VaultContext';
import { ProfileModal } from './components/profile/ProfileModal';
import { ApiKeyModal } from './components/quotes/ApiKeyModal';
import { WatchlistZone } from './components/watchlist/WatchlistZone';
import { useWatchlist } from './hooks/useWatchlist';
import { useWatchData } from './hooks/useWatchData';
import { tickersNeedingQuotes } from './engine/quotes';
import { demoOnlyTickers, isDemoHolding } from './data/seed';
import { SignalsPanel } from './components/signals/SignalsPanel';
import { useSignals } from './hooks/useSignals';
import { useEarnings, useWatchEarnings } from './hooks/useEarnings';
import { useWatchSignals } from './hooks/useWatchSignals';
import { WatchSignals } from './components/signals/WatchSignals';
import { EarningsPanel } from './components/earnings/EarningsPanel';
import { daysBetween, localISODate } from './engine/earnings';
import { defaultAccount } from './engine/accountNames';

export default function App() {
  const {
    holdings,
    quotes,
    snapshot,
    allSnapshot,
    accounts,
    selectedAccount,
    setSelectedAccount,
    replaceAccount,
    importAccounts,
    clearAccount,
    renameAccount,
    clearAllData,
    hasDemo,
    loadDemo,
    clearDemo,
    deleteHoldingsByTicker,
    addSharesToHolding,
    updateHoldingByTickerAccount,
    editHolding,
    activity,
    setActivityDate,
    undoText,
    undoLastChange,
    dryPowder,
    refreshQuotes,
    quotesLoading,
    quotesError,
    quotesAsOf,
    finnhubKey,
    hasMarketData,
    setFinnhubKey,
  } = usePortfolio();

  const { profile, updateGlobal, updateAccount, renameAccount: renameProfileAccount } = useProfile();
  const { watchItems, buckets, addWatchItem, removeWatchItem, setBucket } = useWatchlist();
  const heldTickers = useMemo(() => new Set(holdings.map(h => h.ticker.toUpperCase())), [holdings]);
  const [openedAt] = useState(Date.now);
  // Settled = a quote load has finished (even one that fetched nothing, as when signed out), or none is needed.
  const [quotesTried, setQuotesTried] = useState(false);
  if (quotesLoading && !quotesTried) setQuotesTried(true);
  const holdingsQuotesSettled = !quotesLoading && (quotesTried || tickersNeedingQuotes(holdings, quotes, openedAt).length === 0);
  const watch = useWatchData(watchItems, heldTickers, finnhubKey, hasMarketData, holdingsQuotesSettled);

  const renamableAccounts = useMemo(
    () => accounts.filter(a => holdings.some(h => h.account === a && !isDemoHolding(h))),
    [accounts, holdings],
  );

  const pageAccount = defaultAccount(selectedAccount, accounts);

  function handleRename(from: string, to: string): string | null {
    const result = renameAccount(from, to);
    if (!result.ok) return result.message;
    renameProfileAccount(from, to.trim());
    return null;
  }

  function handleUndo(): UndoResult {
    const result = undoLastChange();
    if (result.ok && result.renamed) renameProfileAccount(result.renamed.from, result.renamed.to);
    return result;
  }

  function handleClearDemo() {
    demoOnlyTickers(holdings).forEach(t => setBucket(t, null));
    clearDemo();
  }

  const [username, setUsername] = useState(() => loadUsername());
  const [activeTab, setActiveTab] = useState<SidebarTab>('portfolio');
  const [showImport, setShowImport]     = useState(false);
  const [showManualEntry, setShowManualEntry] = useState(false);
  const [showTrade, setShowTrade] = useState(false);
  const [editPosition, setEditPosition] = useState<{ ticker: string | null; account: string | null } | null>(null);
  // The button that opened the buddy panel (focus returns to it); null while closed.
  const [chatOpener, setChatOpener] = useState<HTMLElement | null>(null);
  const { chatSession } = useVaultController();
  const buddy = useBuddy(chatSession);
  const wide = useMediaQuery('(min-width: 1024px)');
  const [showProfile, setShowProfile] = useState(false);
  const [showApiKey, setShowApiKey]   = useState(false);
  const [excludeCash, setExcludeCash] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // When excludeCash is on, recompute snapshots with cash positions filtered out.
  // buildSnapshot is a pure function so this is cheap.
  const displaySnapshot = useMemo(() => {
    if (!excludeCash) return snapshot;
    const accountFiltered = selectedAccount === 'all'
      ? holdings
      : holdings.filter(h => h.account === selectedAccount);
    return buildSnapshot(accountFiltered.filter(h => h.assetType !== 'cash'), quotes);
  }, [excludeCash, snapshot, holdings, selectedAccount, quotes]);

  const { signals, config: signalConfig, thesis, loading: signalsLoading, error: signalsError, refresh: refreshSignals, autoLoad: autoLoadSignals, retryFailed: retrySignals, updateConfig: updateSignalConfig, setThesisIntact } = useSignals(
    displaySnapshot.positions,
    buckets,
    finnhubKey,
  );

  // Opening the Analytics tab loads missing or stale price history; fresh data makes no calls.
  useEffect(() => {
    if (activeTab === 'analytics') void autoLoadSignals();
  }, [activeTab, autoLoadSignals]);

  const earnings = useEarnings(displaySnapshot.positions, finnhubKey);

  // Opening the Earnings tab loads whatever is stale; fresh data makes no calls.
  const refreshEarnings = earnings.refresh;
  useEffect(() => {
    if (activeTab === 'earnings' && hasMarketData) void refreshEarnings(false, true);
  }, [activeTab, hasMarketData, refreshEarnings]);

  // Watched tickers' earnings load after holdings earnings and watch prices, on the watch limiter.
  const watchEarningsTickers = useMemo(
    () => watch.tickers.filter(t => !watch.signInTickers.includes(t)),
    [watch.tickers, watch.signInTickers],
  );
  const watchEarnings = useWatchEarnings(watchEarningsTickers, finnhubKey);
  const refreshWatchEarnings = watchEarnings.refresh;
  useEffect(() => {
    if (activeTab === 'earnings' && hasMarketData && holdingsQuotesSettled && !earnings.loading && !watch.progress) {
      void refreshWatchEarnings(false, true);
    }
  }, [activeTab, hasMarketData, holdingsQuotesSettled, earnings.loading, watch.progress, refreshWatchEarnings]);

  const watchNames = useMemo(
    () => Object.fromEntries(Object.values(watch.data).map(d => [d.ticker, d.name])),
    [watch.data],
  );
  const watchSignals = useWatchSignals(watch.tickers, watch.data, watchEarnings.entries, signalConfig, activeTab === 'analytics');

  // Days until next report, per ticker, for the holdings-table badge
  const earningsDays = useMemo(() => {
    const today = localISODate();
    const map: Record<string, number> = {};
    for (const [t, e] of Object.entries(earnings.entries)) {
      if (e.next) map[t] = daysBetween(today, e.next.date);
    }
    return map;
  }, [earnings.entries]);

  const displayAllSnapshot = useMemo(() => {
    if (!excludeCash) return allSnapshot;
    return buildSnapshot(holdings.filter(h => h.assetType !== 'cash'), quotes);
  }, [excludeCash, allSnapshot, holdings, quotes]);

  const accountValues = useMemo(() => {
    const map: Record<string, number> = {};
    for (const aw of displayAllSnapshot.accounts) map[aw.account] = aw.value;
    return map;
  }, [displayAllSnapshot]);

  // ── Empty state ─────────────────────────────────────────────────────────────

  if (holdings.length === 0) {
    return (
      <>
        <EmptyState onImport={() => setShowImport(true)} onManualEntry={() => setShowManualEntry(true)} onDemo={loadDemo} />
        {showImport && (
          <ImportModal
            onClose={() => setShowImport(false)}
            importAccounts={importAccounts}
            existingAccounts={[]}
            onManualEntry={() => { setShowImport(false); setShowManualEntry(true); }}
          />
        )}
        {showManualEntry && (
          <ManualEntryModal
            existingAccounts={[]}
            replaceAccount={replaceAccount}
            onClose={() => setShowManualEntry(false)}
          />
        )}
      </>
    );
  }

  // ── Dashboard ───────────────────────────────────────────────────────────────

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'flex-start' }}>
        <div inert={chatOpener !== null && !wide} style={{ display: 'flex', alignItems: 'flex-start', flex: 1, minWidth: 0 }}>

        {/* Sidebar */}
        <div style={{ position: 'sticky', top: 0, height: '100vh', flexShrink: 0, overflowY: 'auto' }}>
          <Sidebar
            username={username}
            onUsernameChange={name => { setUsername(name); saveUsername(name); }}
            accounts={accounts}
            selected={selectedAccount}
            onSelect={setSelectedAccount}
            allValue={displayAllSnapshot.totalValue}
            accountValues={accountValues}
            onClearAccount={clearAccount}
            renamableAccounts={renamableAccounts}
            onRenameAccount={handleRename}
            onClearAll={() => setConfirmClearAll(true)}
            onAddAccount={() => setShowImport(true)}
            onEditProfile={() => setShowProfile(true)}
            onExport={() => exportHoldingsToCsv(holdings)}
            activeTab={activeTab}
            onTabChange={setActiveTab}
          />
        </div>

        {/* Main */}
        <div style={{ flex: 1, minWidth: 0 }}>
          {hasDemo && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '10px 32px', background: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)', fontSize: '0.8rem', color: 'var(--text)' }}>
              <span>You're viewing a demo portfolio with made-up numbers.</span>
              <button
                onClick={handleClearDemo}
                style={{ fontSize: '0.75rem', color: '#fff', background: 'var(--accent)', border: 'none', borderRadius: '4px', padding: '5px 12px', cursor: 'pointer' }}
              >
                Clear demo and add my own
              </button>
            </div>
          )}
          <DashboardHeader
            snapshot={displaySnapshot}
            selectedAccount={selectedAccount}
            excludeCash={excludeCash}
            onToggleCash={() => setExcludeCash(v => !v)}
            onOpenChat={setChatOpener}
            quotesLoading={quotesLoading}
            quotesError={quotesError}
            quotesAsOf={quotesAsOf}
            hasApiKey={hasMarketData}
            onRefresh={() => { void refreshQuotes().then(watch.refresh); }}
            onOpenApiKey={() => setShowApiKey(true)}
          />

          <div style={{ padding: '24px 32px', display: 'flex', flexDirection: 'column', gap: '24px' }}>

            {activeTab === 'portfolio' && (
              <>
                {/* Holdings */}
                <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
                  <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                      Holdings · {displaySnapshot.positions.length} positions
                      {excludeCash && <span style={{ marginLeft: '8px', color: 'var(--accent)' }}>· ex. cash</span>}
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        onClick={() => exportHoldingsToCsv(holdings)}
                        style={{ fontSize: '0.72rem', color: 'var(--text-dim)', background: 'transparent', border: '1px solid var(--border)', borderRadius: '4px', padding: '4px 10px', cursor: 'pointer' }}
                        title="Download all holdings as CSV"
                      >
                        ⬇ Export
                      </button>
                      <button
                        onClick={() => setShowTrade(true)}
                        style={{ fontSize: '0.72rem', color: 'var(--accent)', background: 'transparent', border: '1px solid var(--border)', borderRadius: '4px', padding: '4px 10px', cursor: 'pointer' }}
                        title="Record a buy or sell"
                      >
                        Record buy/sell
                      </button>
                      <button
                        onClick={() => setEditPosition({ ticker: null, account: null })}
                        style={{ fontSize: '0.72rem', color: 'var(--text-dim)', background: 'transparent', border: '1px solid var(--border)', borderRadius: '4px', padding: '4px 10px', cursor: 'pointer' }}
                        title="Add or update a position"
                      >
                        ＋ Quick entry
                      </button>
                      <button
                        onClick={() => setShowImport(true)}
                        style={{ fontSize: '0.72rem', color: 'var(--accent)', background: 'transparent', border: '1px solid var(--border)', borderRadius: '4px', padding: '4px 10px', cursor: 'pointer' }}
                      >
                        ↻ Update CSV
                      </button>
                    </div>
                  </div>
                  <HoldingsTable
                    positions={displaySnapshot.positions}
                    selectedAccount={selectedAccount}
                    onDeletePosition={(ticker, account) => deleteHoldingsByTicker(ticker, account)}
                    onEditPosition={(ticker, account) => setEditPosition({ ticker, account })}
                    buckets={buckets}
                    onSetBucket={setBucket}
                    onAsk={(ticker, button) => { buddy.prefill(ticker); setChatOpener(button); }}
                    earningsDays={earningsDays}
                    earningsWindowDays={signalConfig.earningsWindowDays}
                  />
                </div>

                <RecentChanges entries={activity} undoText={undoText} onUndo={handleUndo} onSetDate={setActivityDate} />

                {/* Decision board */}
                <WatchlistZone
                  positions={displaySnapshot.positions}
                  watchItems={watchItems}
                  watch={watch}
                  buckets={buckets}
                  onSetBucket={setBucket}
                  onAddWatchItem={addWatchItem}
                  onRemoveWatchItem={removeWatchItem}
                />
              </>
            )}

            {activeTab === 'earnings' && (
              <EarningsPanel
                positions={displaySnapshot.positions}
                tickers={earnings.tickers}
                entries={earnings.entries}
                buckets={buckets}
                earningsWindowDays={signalConfig.earningsWindowDays}
                loading={earnings.loading}
                progress={earnings.progress}
                error={earnings.error}
                lastUpdated={earnings.lastUpdated}
                hasApiKey={hasMarketData}
                watch={{
                  tickers: watchEarningsTickers,
                  entries: watchEarnings.entries,
                  names: watchNames,
                  loading: watchEarnings.loading,
                  progress: watchEarnings.progress,
                  error: watchEarnings.error,
                  onRetry: () => { void watchEarnings.retryFailed(); },
                }}
                onRefresh={force => { void earnings.refresh(force); }}
                onRetry={() => { void earnings.retryFailed(); }}
              />
            )}

            {activeTab === 'analytics' && (
              <>
                {/* Signals */}
                <SignalsPanel
                  positions={displaySnapshot.positions}
                  signals={signals}
                  config={signalConfig}
                  thesis={thesis}
                  buckets={buckets}
                  loading={signalsLoading}
                  error={signalsError}
                  onRefresh={refreshSignals}
                  onRetry={retrySignals}
                  onUpdateConfig={updateSignalConfig}
                  onSetThesis={setThesisIntact}
                  onSetBucket={setBucket}
                  onSetAssetType={(ticker, type) => {
                    const pos = displaySnapshot.positions.find(p => p.ticker === ticker);
                    if (!pos) return;
                    pos.accounts.forEach(a => updateHoldingByTickerAccount(ticker, a.account, { assetType: type }));
                  }}
                />

                <WatchSignals tickers={watch.tickers} data={watch.data} signals={watchSignals} config={signalConfig} />

                {/* Concentration */}
                <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
                  <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
                    <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                      Concentration
                    </span>
                  </div>

                  {displaySnapshot.concentrationFlags.length > 0 && (
                    <div style={{ padding: '16px 24px 0', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {displaySnapshot.concentrationFlags.map((flag, i) => (
                        <span key={i} style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', background: 'var(--loss-dim)', color: 'var(--loss)', border: '1px solid rgba(184,50,37,0.2)', borderRadius: '4px', padding: '3px 8px' }}>
                          ⚠ {flag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div style={{ padding: '24px', display: 'flex', gap: '32px', flexWrap: 'wrap' }}>
                    <div style={{ width: '440px', minWidth: '320px', flexShrink: 0 }}>
                      <ConcentrationChart sectorWeights={displaySnapshot.sectorWeights} />
                    </div>
                  </div>
                </div>
              </>
            )}

          </div>
        </div>
        </div>

        {chatOpener && (
          <ChatPanel
            buddy={buddy}
            wide={wide}
            opener={chatOpener}
            onClose={() => setChatOpener(null)}
            snapshot={displaySnapshot}
            profile={profile}
            accounts={accounts}
            dryPowder={dryPowder}
            watchItems={watchItems}
            buckets={buckets}
            earnings={earnings.entries}
            onEditProfile={() => setShowProfile(true)}
          />
        )}
      </div>

      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          importAccounts={importAccounts}
          existingAccounts={accounts}
          onManualEntry={() => { setShowImport(false); setShowManualEntry(true); }}
        />
      )}

      {showManualEntry && (
        <ManualEntryModal
          existingAccounts={accounts}
          replaceAccount={replaceAccount}
          onClose={() => setShowManualEntry(false)}
        />
      )}

      {showTrade && (
        <TradeModal
          accounts={accounts}
          initialAccount={pageAccount}
          holdings={holdings}
          onTrade={addSharesToHolding}
          onClose={() => setShowTrade(false)}
        />
      )}

      {editPosition !== null && (
        <PositionEditModal
          initialTicker={editPosition.ticker}
          initialAccount={editPosition.account ?? pageAccount}
          accounts={accounts}
          holdings={holdings}
          onAddShares={addSharesToHolding}
          onDirectEdit={editHolding}
          onClose={() => setEditPosition(null)}
        />
      )}

      {showApiKey && (
        <ApiKeyModal
          currentKey={finnhubKey}
          onSave={key => { setFinnhubKey(key); }}
          onClose={() => setShowApiKey(false)}
        />
      )}

      {showProfile && (
        <ProfileModal
          profile={profile}
          accounts={accounts}
          onUpdateGlobal={updateGlobal}
          onUpdateAccount={updateAccount}
          onClose={() => setShowProfile(false)}
        />
      )}

      {/* Clear-all confirmation */}
      {confirmClearAll && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(30,26,20,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: '24px' }}
          onClick={() => setConfirmClearAll(false)}
        >
          <div
            style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '12px', padding: '28px', maxWidth: '400px', width: '100%', boxShadow: '0 16px 48px rgba(30,26,20,0.2)' }}
            onClick={e => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 8px', fontSize: '1rem', fontWeight: 600, color: 'var(--text-bright)' }}>Clear all portfolio data?</h3>
            <p style={{ margin: '0 0 20px', fontSize: '0.82rem', color: 'var(--text-dim)', lineHeight: 1.5 }}>
              This permanently removes all holdings across all accounts and cached quotes. Your investment profile is kept. This cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button onClick={() => setConfirmClearAll(false)} style={{ fontSize: '0.875rem', padding: '8px 16px', background: 'transparent', border: '1px solid var(--border)', borderRadius: '8px', cursor: 'pointer', color: 'var(--text-dim)' }}>
                Cancel
              </button>
              <button
                onClick={() => { setConfirmClearAll(false); clearAllData(); }}
                style={{ fontSize: '0.875rem', padding: '8px 16px', background: 'var(--loss)', border: 'none', borderRadius: '8px', cursor: 'pointer', color: '#fff', fontWeight: 500 }}
              >
                Clear everything
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
