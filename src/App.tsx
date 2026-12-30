import { lazy, useEffect, useMemo, useState } from 'react';
import { loadUsername, saveUsername } from './storage/userStorage';
import { exportHoldingsToCsv } from './utils/exportCsv';
import { usePortfolio, type UndoResult } from './hooks/usePortfolio';
import { useProfile } from './hooks/useProfile';
import { buildSnapshot } from './engine/calc';
import { Sidebar } from './components/layout/Sidebar';
import { BottomNav } from './components/layout/BottomNav';
import { SettingsModal } from './components/layout/SettingsModal';
import { SummaryCard } from './components/layout/SummaryCard';
import { PanelTabs } from './components/layout/PanelTabs';
import { Icon } from './components/ui/Icon';
import { Section } from './components/ui/Section';
import { DashboardHeader } from './components/layout/DashboardHeader';
import { HoldingsTable } from './components/holdings/HoldingsTable';
import { IdeasView } from './components/analytics/IdeasView';
import { cashSummary, ideaAccount, ideaHoldings } from './engine/ideas';
import { usePlayground } from './hooks/usePlayground';
import type { Source } from './engine/playground';
import { loadIdeaLog } from './storage/ideaRecordStorage';
import { StandOut } from './components/holdings/StandOut';
import { CompanyModal } from './components/earnings/CompanyModal';
import { EmptyState } from './components/import/EmptyState';
import { ImportModal } from './components/import/ImportModal';
import { ManualEntryModal } from './components/import/ManualEntryModal';
import { PositionEditModal } from './components/holdings/PositionEditModal';
import { TradeModal } from './components/holdings/TradeModal';
import { CashModal } from './components/holdings/CashModal';
import { cashLines, defaultCashAccount } from './engine/cash';
import { RecentChanges } from './components/holdings/RecentChanges';
import { ChatPanel } from './components/chat/ChatPanel';
import { useBuddy } from './hooks/useBuddy';
import { PHONE, useMediaQuery } from './hooks/useMediaQuery';
import { updateLayout, useLayout } from './hooks/useLayout';
import { useBoardDrag } from './hooks/useBoardDrag';
import { toggleSection, type TabId } from './engine/layout';
import { canDropOnBoard } from './engine/watch';
import { useVaultController } from './vault/VaultContext';
import { ProfileModal } from './components/profile/ProfileModal';
import { ApiKeyModal } from './components/quotes/ApiKeyModal';
import { WatchlistZone } from './components/watchlist/WatchlistZone';
import { useWatchlist } from './hooks/useWatchlist';
import { useWatchData } from './hooks/useWatchData';
import { tickersNeedingQuotes } from './engine/quotes';
import { demoOnlyTickers, isDemoHolding } from './data/seed';
import { isProfileBlank } from './engine/buddyContext';
import { buddyAccess } from './engine/buddyChat';
import { ProfileReminder } from './components/profile/ProfileReminder';
import { useSignals } from './hooks/useSignals';
import { earningsTickers, useEarnings, useWatchEarnings } from './hooks/useEarnings';
import { useYearRanges } from './hooks/useYearRanges';
import { useWatchSignals } from './hooks/useWatchSignals';
import { daysBetween, localISODate } from './engine/earnings';
import { defaultAccount } from './engine/accountNames';
import { LazyArea } from './components/ui/LazyArea';
import { t, type Text } from './i18n';

// Rarely opened parts, with the charts they use, load when first shown.
const PlaygroundView = lazy(() => import('./components/playground/PlaygroundView').then(m => ({ default: m.PlaygroundView })));
const PortfolioHealth = lazy(() => import('./components/analytics/PortfolioHealth').then(m => ({ default: m.PortfolioHealth })));
const SignalsPanel = lazy(() => import('./components/signals/SignalsPanel').then(m => ({ default: m.SignalsPanel })));
const WatchSignals = lazy(() => import('./components/signals/WatchSignals').then(m => ({ default: m.WatchSignals })));
const EarningsPanel = lazy(() => import('./components/earnings/EarningsPanel').then(m => ({ default: m.EarningsPanel })));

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
    saveTrades,
    saveScreenshot,
    updateHoldingByTickerAccount,
    editHolding,
    editCash,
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

  const ownHoldings = useMemo(() => holdings.filter(h => !isDemoHolding(h)), [holdings]);
  const profileBlank = isProfileBlank(profile, accounts);

  // Real holdings push the demo out, so its board marks go too.
  function unmarkDemo(added: { ticker: string }[]) {
    const kept = new Set(added.map(h => h.ticker.toUpperCase()));
    demoOnlyTickers(holdings).filter(t => !kept.has(t)).forEach(t => setBucket(t, null));
  }

  const pageAccount = defaultAccount(selectedAccount, accounts);

  function handleRename(from: string, to: string): Text | null {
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
  const [activeTab, setActiveTab] = useState<TabId>('portfolio');
  const [analyticsView, setAnalyticsView] = useState<'overview' | 'ideas'>('overview');
  const [showImport, setShowImport]     = useState(false);
  const [showManualEntry, setShowManualEntry] = useState(false);
  const [showTrade, setShowTrade] = useState(false);
  // `account` is set when the editor must start on it rather than on the page's account.
  const [editPosition, setEditPosition] = useState<{ ticker: string; account?: string } | null>(null);
  // The account the Update cash window starts on; null while closed.
  const [cashAccount, setCashAccount] = useState<string | null>(null);
  const [snapshotTicker, setSnapshotTicker] = useState<string | null>(null);
  // The button that opened the buddy panel (focus returns to it); null while closed.
  const [chatOpener, setChatOpener] = useState<HTMLElement | null>(null);
  const { chatSession, phase, saveCleared } = useVaultController();
  const buddy = useBuddy(chatSession);
  const wide = useMediaQuery('(min-width: 1024px)');
  const phone = useMediaQuery(PHONE);
  const [showProfile, setShowProfile] = useState(false);
  const [showApiKey, setShowApiKey]   = useState(false);
  const [excludeCash, setExcludeCash] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // When excludeCash is on, recompute snapshots with cash positions filtered out.
  // buildSnapshot is a pure function so this is cheap.
  const displaySnapshot = useMemo(() => {
    if (!excludeCash) return snapshot;
    const accountFiltered = selectedAccount === 'all'
      ? holdings
      : holdings.filter(h => h.account === selectedAccount);
    return buildSnapshot(accountFiltered.filter(h => h.assetType !== 'cash'), quotes);
  }, [excludeCash, snapshot, holdings, selectedAccount, quotes]);

  // Decisions are for holdings, not cash.
  const markable = useMemo(
    () => new Set(displaySnapshot.positions.filter(p => p.assetType !== 'cash').map(p => p.ticker.toUpperCase())),
    [displaySnapshot.positions],
  );
  const board = useBoardDrag(
    (item, zone) => canDropOnBoard(item, zone, markable),
    (item, zone) => { if (zone !== 'add-watch') setBucket(item.ticker, zone); },
  );
  const boardHidden = useLayout().hidden.includes('board');
  const toggleBoard = () => updateLayout(p => toggleSection(p, 'hidden', 'board'));

  const { signals, config: signalConfig, thesis, loading: signalsLoading, error: signalsError, refresh: refreshSignals, autoLoad: autoLoadSignals, retryFailed: retrySignals, updateConfig: updateSignalConfig, setThesisIntact } = useSignals(
    displaySnapshot.positions,
    buckets,
    finnhubKey,
  );

  // Opening the Analytics tab loads missing or stale price history; fresh data makes no calls.
  useEffect(() => {
    if (activeTab === 'analytics') void autoLoadSignals();
  }, [activeTab, autoLoadSignals]);

  // Every account's, as the buddy sees them all; the Earnings tab lists only the page's.
  const earnings = useEarnings(allSnapshot.positions, finnhubKey);

  // The buddy reads the same earnings, so opening it loads them too.
  const buddyOpen = chatOpener !== null && buddyAccess(phase.kind) === 'member';
  const wantsEarnings = activeTab === 'earnings' || buddyOpen;
  const ranges = useYearRanges(buddyOpen ? allSnapshot.positions : [], finnhubKey);

  // Opening the Earnings tab loads whatever is stale; fresh data makes no calls.
  const refreshEarnings = earnings.refresh;
  useEffect(() => {
    if (wantsEarnings && hasMarketData) void refreshEarnings(false, true);
  }, [wantsEarnings, hasMarketData, refreshEarnings]);

  // Watched tickers' earnings load after holdings earnings and watch prices, on the watch limiter.
  const watchEarningsTickers = useMemo(
    () => watch.tickers.filter(t => !watch.signInTickers.includes(t)),
    [watch.tickers, watch.signInTickers],
  );
  const watchEarnings = useWatchEarnings(watchEarningsTickers, finnhubKey);
  const refreshWatchEarnings = watchEarnings.refresh;
  useEffect(() => {
    if (wantsEarnings && hasMarketData && holdingsQuotesSettled && !earnings.loading && !watch.progress) {
      void refreshWatchEarnings(false, true);
    }
  }, [wantsEarnings, hasMarketData, holdingsQuotesSettled, earnings.loading, watch.progress, refreshWatchEarnings]);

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

  const ideas = useMemo(() => {
    const own = ideaHoldings(holdings);
    const positions = buildSnapshot(own.holdings, quotes).positions;
    const account = ideaAccount(own.holdings, selectedAccount);
    const selected = account === null ? null
      : { account, positions: buildSnapshot(own.holdings.filter(h => h.account === account), quotes).positions };
    return { ...own, positions, selected };
  }, [holdings, quotes, selectedAccount]);

  const { playground, sample: samplePlayground, update: updatePlayground } = usePlayground(ideas.demo);
  // A pretend buy asked for from an idea or a buddy answer, until its window closes.
  const [pretendPick, setPretendPick] = useState<{ ticker: string; source: Source } | null>(null);
  const [emptyPlayground, setEmptyPlayground] = useState(false);

  // ── Dialogs ─────────────────────────────────────────────────────────────────
  // Rendered in the same place with or without holdings, so a window stays open when the first ones arrive.

  const dialogs = (
    <>
      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          importAccounts={imports => { unmarkDemo(imports.flatMap(i => i.holdings)); importAccounts(imports); }}
          existingAccounts={renamableAccounts}
          holdings={ownHoldings}
          selectedAccount={selectedAccount}
          onSaveScreenshot={(account, rows, cash) => { unmarkDemo(rows); saveScreenshot(account, rows, cash); }}
          onManualEntry={() => { setShowImport(false); setShowManualEntry(true); }}
        />
      )}

      {showManualEntry && (
        <ManualEntryModal
          existingAccounts={renamableAccounts}
          replaceAccount={(account, added) => { unmarkDemo(added); replaceAccount(account, added); }}
          onClose={() => setShowManualEntry(false)}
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
    </>
  );

  // ── Empty state ─────────────────────────────────────────────────────────────

  if (holdings.length === 0) {
    if (emptyPlayground) {
      return (
        <main style={{ maxWidth: '720px', margin: '0 auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <button onClick={() => setEmptyPlayground(false)} className="btn" style={{ alignSelf: 'flex-start' }}>{t().common.back}</button>
          <LazyArea><PlaygroundView
            playground={playground}
            onChange={updatePlayground}
            cash={0}
            demo={false}
            finnhubKey={finnhubKey}
            pick={null}
            onPickDone={() => {}}
          /></LazyArea>
        </main>
      );
    }
    return (
      <>
        <EmptyState
          onImport={() => setShowImport(true)}
          onManualEntry={() => setShowManualEntry(true)}
          onDemo={loadDemo}
          onProfile={() => setShowProfile(true)}
          profileFilled={!profileBlank}
          onPlayground={playground ? () => setEmptyPlayground(true) : undefined}
        />
        {dialogs}
      </>
    );
  }

  // ── Dashboard ───────────────────────────────────────────────────────────────

  function openHealthCheck() {
    updateLayout(p => ({
      ...p,
      hidden: p.hidden.filter(id => id !== 'concentration'),
      collapsed: p.collapsed.filter(id => id !== 'concentration'),
    }));
    openAnalytics('overview');
  }

  function openAnalytics(view: typeof analyticsView) {
    setAnalyticsView(view);
    setActiveTab('analytics');
    window.scrollTo(0, 0);
  }

  function openIdeaRecord() {
    setPretendPick(null);
    openAnalytics('ideas');
    requestAnimationFrame(() => document.getElementById('idea-record')?.scrollIntoView());
  }

  function openTab(tab: TabId) {
    setPretendPick(null);
    setActiveTab(tab);
  }

  function tryInPlayground(ticker: string, source: Source) {
    setPretendPick({ ticker, source });
    setActiveTab('playground');
    if (!wide) setChatOpener(null);
    window.scrollTo(0, 0);
  }

  const openCash = (from = accounts) => setCashAccount(defaultCashAccount(holdings, from, selectedAccount));

  // A cash row is edited as cash, starting on an account that has it.
  function editRow(ticker: string) {
    const withCash = accounts.filter(a => cashLines(holdings, a).some(h => h.ticker.toUpperCase() === ticker.toUpperCase()));
    if (withCash.length) openCash(withCash);
    else setEditPosition({ ticker });
  }

  // Below 1024px the buddy is a full-screen sheet, so everything behind it is switched off.
  const behindSheet = chatOpener !== null && !wide;
  const boardInPanel = wide && activeTab === 'portfolio';

  const editAccounts = accounts.filter(a => holdings.some(h => h.account === a && h.ticker.toUpperCase() === editPosition?.ticker.toUpperCase()));

  const boardView = (
    <WatchlistZone
      positions={displaySnapshot.positions}
      markable={markable}
      watchItems={watchItems}
      watch={watch}
      buckets={buckets}
      drag={board.drag}
      onDragStart={board.start}
      onSetBucket={setBucket}
      onAddWatchItem={addWatchItem}
      onRemoveWatchItem={removeWatchItem}
    />
  );

  const nav = {
    accounts,
    selected: selectedAccount,
    // The playground is one for all accounts, so picking one there leaves it.
    onSelect: (account: string) => {
      setSelectedAccount(account);
      if (activeTab === 'playground') openTab('portfolio');
    },
    allValue: displayAllSnapshot.totalValue,
    accountValues,
    onClearAccount: clearAccount,
    renamableAccounts,
    onRenameAccount: handleRename,
    onAddAccount: () => setShowImport(true),
    onEditProfile: () => setShowProfile(true),
    onSettings: () => setShowSettings(true),
    activeTab,
    onTabChange: openTab,
    hideValues: activeTab === 'playground',
  };

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'flex-start' }}>
        <div inert={behindSheet}>
          {phone ? <BottomNav {...nav} /> : <Sidebar username={username} {...nav} />}
        </div>

        <main className="app-main" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px clamp(12px, 1.6vw, 28px) 32px' }}>
          <div inert={behindSheet}>
            <DashboardHeader
              tab={activeTab}
              selectedAccount={selectedAccount}
              excludeCash={excludeCash}
              onToggleCash={() => setExcludeCash(v => !v)}
              onOpenChat={setChatOpener}
              onRecordTrade={() => setShowTrade(true)}
              quotesLoading={quotesLoading}
              quotesError={quotesError}
              quotesAsOf={quotesAsOf}
              hasApiKey={hasMarketData}
              onRefresh={() => { void refreshQuotes().then(watch.refresh); }}
              onOpenApiKey={() => setShowApiKey(true)}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
          <div inert={behindSheet} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {hasDemo && (
              <div className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px 12px', padding: '10px 12px 10px 20px', background: 'var(--accent-dim)', borderColor: 'transparent' }}>
                <span>{t().app.demoBanner}</span>
                <button onClick={handleClearDemo} className="btn btn-sm">{t().app.clearDemo}</button>
              </div>
            )}

            {activeTab === 'analytics' && (
              <div role="group" aria-label={t().app.analyticsView} className="segmented" style={{ alignSelf: 'flex-start', border: '1px solid var(--border)' }}>
                {(['overview', 'ideas'] as const).map(view => (
                  <button key={view} aria-pressed={analyticsView === view} onClick={() => setAnalyticsView(view)} style={{ minWidth: '110px' }}>
                    {view === 'overview' ? t().app.overview : t().app.ideas}
                  </button>
                ))}
              </div>
            )}

            {activeTab !== 'playground' && <SummaryCard snapshot={displaySnapshot} selectedAccount={selectedAccount} finnhubKey={finnhubKey} hasMarketData={hasMarketData} />}

            {activeTab === 'portfolio' && (
              <>
                <ProfileReminder
                  member={buddyAccess(phase.kind) === 'member'}
                  holdings={holdings}
                  profileBlank={profileBlank}
                  onFill={() => setShowProfile(true)}
                />

                <StandOut
                  positions={displaySnapshot.positions}
                  allPositions={displayAllSnapshot.positions}
                  earnings={earnings.entries}
                  onOpenHealth={openHealthCheck}
                  onOpenSnapshot={setSnapshotTicker}
                  cashPct={cashSummary(ideas.selected?.positions ?? ideas.positions).pct}
                  onOpenIdeas={() => openAnalytics('ideas')}
                />

                <Section
                  id="holdings"
                  meta={t().app.positions(displaySnapshot.positions.length, excludeCash)}
                  actions={<>
                    {boardHidden && <button onClick={toggleBoard} className="btn btn-sm">{t().app.showBoard}</button>}
                    <button onClick={() => openCash()} className="btn btn-sm">{t().cash.update}</button>
                    <button onClick={() => exportHoldingsToCsv(holdings)} className="btn btn-sm" title={t().app.downloadCsv}>{t().common.export}</button>
                    <button onClick={() => setShowImport(true)} className="btn btn-sm">{t().common.import}</button>
                  </>}
                >
                  <HoldingsTable
                    positions={displaySnapshot.positions}
                    selectedAccount={selectedAccount}
                    onDeletePosition={deleteHoldingsByTicker}
                    onEditPosition={editRow}
                    buckets={buckets}
                    onSetBucket={setBucket}
                    onDragStart={(e, ticker) => board.start(e, { ticker, from: buckets[ticker.toUpperCase()] ?? null })}
                    onAsk={(ticker, button) => { buddy.prefill(ticker); setChatOpener(button); }}
                    onSnapshot={setSnapshotTicker}
                    earningsDays={earningsDays}
                    earningsWindowDays={signalConfig.earningsWindowDays}
                  />
                </Section>

                {!boardInPanel && <Section id="board"><div style={{ padding: '0 20px 20px' }}>{boardView}</div></Section>}

                <RecentChanges entries={activity} undoText={undoText} onUndo={handleUndo} onSetDate={setActivityDate} />
              </>
            )}

            {activeTab === 'earnings' && (
              <LazyArea><EarningsPanel
                positions={displaySnapshot.positions}
                tickers={earningsTickers(displaySnapshot.positions)}
                entries={earnings.entries}
                buckets={buckets}
                earningsWindowDays={signalConfig.earningsWindowDays}
                loading={earnings.loading}
                progress={earnings.progress}
                error={earnings.error}
                lastUpdated={earnings.lastUpdated}
                hasApiKey={hasMarketData}
                finnhubKey={finnhubKey}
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
              /></LazyArea>
            )}

            {activeTab === 'analytics' && analyticsView === 'ideas' && (
              <IdeasView
                key={selectedAccount}
                selected={ideas.selected}
                holdings={ideas.holdings}
                positions={ideas.positions}
                profile={profile}
                accounts={accounts}
                demo={ideas.demo}
                finnhubKey={finnhubKey}
                hasMarketData={hasMarketData}
                watchItems={watchItems}
                onWatch={addWatchItem}
                onAsk={(ticker, button) => { buddy.prefill(ticker, false); setChatOpener(button); }}
                onEditProfile={() => setShowProfile(true)}
                onTry={ticker => tryInPlayground(ticker, 'ideas')}
                onUpdateCash={() => openCash()}
              />
            )}

            {activeTab === 'playground' && (
              <LazyArea><PlaygroundView
                playground={playground}
                onChange={updatePlayground}
                cash={cashSummary(ideas.positions).value}
                demo={samplePlayground}
                finnhubKey={finnhubKey}
                pick={pretendPick}
                onPickDone={() => setPretendPick(null)}
                onOpenIdeas={() => { setPretendPick(null); openAnalytics('ideas'); }}
                onOpenRecord={!ideas.demo && (buddyAccess(phase.kind) === 'member' || loadIdeaLog().length > 0) ? openIdeaRecord : undefined}
                onOpenBuddy={setChatOpener}
              /></LazyArea>
            )}

            {activeTab === 'analytics' && analyticsView === 'overview' && (
              <LazyArea>
                <Section id="concentration" meta={t().app.healthMeta}>
                  <PortfolioHealth
                    positions={displaySnapshot.positions}
                    allPositions={displayAllSnapshot.positions}
                    finnhubKey={finnhubKey}
                    hasMarketData={hasMarketData}
                  />
                </Section>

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
              </LazyArea>
            )}

          </div>

          {!chatOpener && boardInPanel && !boardHidden && (
            <aside aria-label={t().sections.board} className="card side-panel">
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '12px' }}>
                <PanelTabs active="board" onSelect={setChatOpener} />
                <button onClick={toggleBoard} aria-label={t().app.hideBoard} title={t().app.hideBoard} className="icon-btn" style={{ minWidth: '36px', minHeight: '36px' }}><Icon name="close" /></button>
              </div>
              <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 12px 12px' }}>{boardView}</div>
            </aside>
          )}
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
            earnings={{ ...watchEarnings.entries, ...earnings.entries }}
            onEditProfile={() => setShowProfile(true)}
            market={{ holdings, quotes, viewing: selectedAccount, watchData: watch.data, ranges }}
            onTry={ticker => tryInPlayground(ticker, 'buddy')}
            onShowBoard={boardInPanel ? () => { if (boardHidden) toggleBoard(); setChatOpener(null); } : undefined}
          />
          )}
          </div>
        </main>
      </div>

      {dialogs}

      {board.drag && (
        <div aria-hidden="true" className="card" style={{ position: 'fixed', left: board.drag.x + 12, top: board.drag.y + 8, zIndex: 95, padding: '6px 12px', fontSize: '14px', fontWeight: 700, boxShadow: 'var(--shadow)', pointerEvents: 'none' }}>{board.drag.item.ticker}</div>
      )}

      {showTrade && (
        <TradeModal
          accounts={accounts}
          initialAccount={pageAccount}
          holdings={holdings}
          selectedAccount={selectedAccount}
          onTrade={addSharesToHolding}
          onSaveTrades={saveTrades}
          onUpdateCash={setCashAccount}
          onClose={() => setShowTrade(false)}
        />
      )}

      {editPosition !== null && (
        <PositionEditModal
          ticker={editPosition.ticker}
          accounts={editAccounts}
          initialAccount={editPosition.account ?? (selectedAccount === 'all' ? editAccounts[0] : selectedAccount)}
          holdings={holdings}
          onDirectEdit={editHolding}
          onClose={() => setEditPosition(null)}
        />
      )}

      {cashAccount !== null && (
        <CashModal
          accounts={accounts}
          initialAccount={cashAccount}
          holdings={holdings}
          quotes={quotes}
          onSave={editCash}
          onEditRow={(ticker, account) => { setCashAccount(null); setEditPosition({ ticker, account }); }}
          onClose={() => setCashAccount(null)}
        />
      )}

      {snapshotTicker !== null && (
        <CompanyModal
          ticker={snapshotTicker}
          earnings={earnings.entries[snapshotTicker.toUpperCase()]}
          finnhubKey={finnhubKey}
          onClose={() => setSnapshotTicker(null)}
        />
      )}

      {showApiKey && (
        <ApiKeyModal
          currentKey={finnhubKey}
          onSave={key => { setFinnhubKey(key); }}
          onClose={() => setShowApiKey(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          username={username}
          onUsernameChange={name => { setUsername(name); saveUsername(name); }}
          onExport={() => exportHoldingsToCsv(holdings)}
          onClearAll={() => { void clearAllData(saveCleared); }}
          onClose={() => setShowSettings(false)}
        />
      )}
    </>
  );
}
