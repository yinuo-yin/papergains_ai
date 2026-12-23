import type { AccountFilter } from '../../hooks/usePortfolio';
import { HeaderSyncStatus } from '../../vault/VaultModal';
import { useVaultController } from '../../vault/VaultContext';
import { useNeedsSignIn } from '../../hooks/useHasMarketData';
import { TAB_LABELS, type TabId } from '../../engine/layout';
import { Icon } from '../ui/Icon';
import { CustomizeMenu } from './CustomizeMenu';
import { Popover } from '../ui/Popover';
import { PHONE, useMediaQuery } from '../../hooks/useMediaQuery';

interface Props {
  tab: TabId;
  selectedAccount: AccountFilter;
  excludeCash: boolean;
  onToggleCash: () => void;
  onOpenChat: (opener: HTMLElement) => void;
  onRecordTrade: () => void;
  // Quote refresh
  quotesLoading: boolean;
  quotesError: string | null;
  quotesAsOf: number | null;
  hasApiKey: boolean;
  onRefresh: () => void;
  onOpenApiKey: () => void;
}

function fmtQuoteTime(ts: number): string {
  const d = new Date(ts);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === new Date().toDateString()) return time;
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${time}`;
}

export function DashboardHeader({ tab, selectedAccount, excludeCash, onToggleCash, onOpenChat, onRecordTrade, quotesLoading, quotesError, quotesAsOf, hasApiKey, onRefresh, onOpenApiKey }: Props) {
  const vault = useVaultController();
  const phone = useMediaQuery(PHONE);
  const signInForPrices = useNeedsSignIn() && quotesAsOf === null;
  const isWeekend = [0, 6].includes(new Date().getDay());
  const isStale = quotesAsOf !== null && new Date(quotesAsOf).toDateString() !== new Date().toDateString();

  const tools = (
    <>
      <HeaderSyncStatus />
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: '40px', padding: '0 6px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
        <input type="checkbox" checked={!excludeCash} onChange={onToggleCash} style={{ width: '17px', height: '17px', accentColor: 'var(--accent)' }} />
        Include cash
      </label>
      <button className="btn" onClick={hasApiKey ? onRefresh : onOpenApiKey} disabled={quotesLoading} title={hasApiKey ? 'Refresh live quotes' : 'Add Finnhub API key to enable live quotes'}>
        <Icon name="refresh" size={16} style={{ animation: quotesLoading ? 'spin 1s linear infinite' : undefined }} />
        {quotesLoading ? 'Refreshing…' : hasApiKey ? 'Refresh' : 'Add quotes key'}
      </button>
      <CustomizeMenu key={tab} tab={tab} />
    </>
  );

  return (
    <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px 16px' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '24px', lineHeight: 1.3, fontWeight: 700, letterSpacing: '-0.02em' }}>{TAB_LABELS[tab]}</h1>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 10px', fontSize: '13px', color: 'var(--text-dim)' }}>
          <span style={{ overflowWrap: 'anywhere' }}>{selectedAccount === 'all' ? 'All accounts' : selectedAccount}</span>
          {quotesError && <span style={{ color: 'var(--loss)' }}>⚠ {quotesError}</span>}
          {!quotesError && quotesAsOf !== null && (
            <>
              <span>Quotes as of {fmtQuoteTime(quotesAsOf)}</span>
              {isStale && (isWeekend
                ? <span className="chip" style={{ background: 'var(--border)' }}>market closed</span>
                : <span className="chip" style={{ background: 'var(--warn-dim)', color: 'var(--warn)' }}>stale</span>)}
            </>
          )}
          {signInForPrices && (
            <button className="link-btn" onClick={vault.phase.kind === 'signed-out' ? () => { void vault.signIn(); } : vault.showModal}>Sign in for live prices</button>
          )}
          {!signInForPrices && !quotesError && quotesAsOf === null && !hasApiKey && (
            <button className="link-btn" onClick={onOpenApiKey}>Add Finnhub key for live prices</button>
          )}
        </div>
      </div>

      <div className="header-actions" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
        {phone
          ? <Popover key={tab} label={<><Icon name="sliders" size={16} />Options</>}><div className="card popover-panel header-tools">{tools}</div></Popover>
          : tools}
        <button className="btn" onClick={e => onOpenChat(e.currentTarget)}><Icon name="chat" size={16} />Buddy</button>
        <button className="btn btn-primary" onClick={onRecordTrade}>Record buy/sell</button>
      </div>
    </header>
  );
}
