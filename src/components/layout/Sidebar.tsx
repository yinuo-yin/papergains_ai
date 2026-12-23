import { useEffect, useState } from 'react';
import { SidebarVaultItem } from '../../vault/VaultModal';
import type { AccountFilter } from '../../hooks/usePortfolio';
import { updateLayout, useLayout } from '../../hooks/useLayout';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { TAB_LABELS, type TabId } from '../../engine/layout';
import { Icon, type IconName } from '../ui/Icon';

const TABS: { id: TabId; icon: IconName }[] = [
  { id: 'portfolio', icon: 'grid' },
  { id: 'earnings', icon: 'calendar' },
  { id: 'analytics', icon: 'chart' },
];

interface Props {
  username: string;
  accounts: string[];
  selected: AccountFilter;
  onSelect: (a: AccountFilter) => void;
  allValue: number;
  accountValues: Record<string, number>;
  onClearAccount: (name: string) => void;
  renamableAccounts: string[];
  /** Returns a message when the new name is refused, otherwise null. */
  onRenameAccount: (from: string, to: string) => string | null;
  onAddAccount: () => void;
  onEditProfile: () => void;
  onSettings: () => void;
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
}

function fmt(n: number): string {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}

export function Sidebar({ username, accounts, selected, onSelect, allValue, accountValues, onClearAccount, renamableAccounts, onRenameAccount, onAddAccount, onEditProfile, onSettings, activeTab, onTabChange }: Props) {
  const { navOpen, accountsOpen } = useLayout();
  const roomy = useMediaQuery('(min-width: 1200px)');
  // On narrower screens the open menu lies over the page, so it starts closed and is not remembered.
  const [drawer, setDrawer] = useState(false);
  const open = roomy ? navOpen : drawer;

  const [removing, setRemoving] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  useEffect(() => {
    if (roomy || !drawer) return;
    function onKeyDown(e: KeyboardEvent) { if (e.key === 'Escape') setDrawer(false); }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [roomy, drawer]);

  function toggleMenu() {
    if (roomy) updateLayout(p => ({ ...p, navOpen: !p.navOpen }));
    else setDrawer(v => !v);
  }

  function toggleAccounts() {
    if (open) { updateLayout(p => ({ ...p, accountsOpen: !p.accountsOpen })); return; }
    toggleMenu();
    updateLayout(p => ({ ...p, accountsOpen: true }));
  }

  /** Wraps a menu choice so the menu gets out of the way when it covers the page. */
  const pick = (action: () => void) => () => { setDrawer(false); action(); };

  return (
    <div style={{ width: open && roomy ? '236px' : '68px', flexShrink: 0 }}>
      {drawer && !roomy && <div onClick={() => setDrawer(false)} style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(20,24,26,0.35)' }} />}
      <nav
        aria-label="Main"
        style={{
          position: 'fixed', top: 0, bottom: 0, left: 0, width: open ? '236px' : '68px', zIndex: roomy ? 10 : 80,
          display: 'flex', flexDirection: 'column', gap: '4px', padding: '16px 12px', overflowY: 'auto',
          background: 'var(--bg-subtle)', borderRight: '1px solid var(--border)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: '44px', padding: open ? '0 0 8px 12px' : '0 0 8px 2px' }}>
          {open && (
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: '18px', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.3 }}>Paper Gains</span>
              {username && <span style={{ display: 'block', fontSize: '12.5px', color: 'var(--text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{username}</span>}
            </span>
          )}
          <button className="icon-btn" onClick={toggleMenu} aria-expanded={open} aria-label={open ? 'Collapse menu' : 'Expand menu'} style={{ minWidth: '40px', minHeight: '40px' }}><Icon name="menu" /></button>
        </div>

        {TABS.map(({ id, icon }) => (
          <button key={id} className="nav-item" aria-current={activeTab === id ? 'page' : undefined} aria-label={TAB_LABELS[id]} title={open ? undefined : TAB_LABELS[id]} onClick={pick(() => onTabChange(id))}>
            <Icon name={icon} />{open && TAB_LABELS[id]}
          </button>
        ))}

        <button className="nav-item" onClick={toggleAccounts} aria-expanded={open && accountsOpen} aria-label="Accounts" title={open ? undefined : 'Accounts'}>
          <Icon name="wallet" />
          {open && <><span style={{ flex: 1 }}>Accounts</span><Icon name="down" size={16} style={{ color: 'var(--text-dim)', transform: accountsOpen ? undefined : 'rotate(-90deg)' }} /></>}
        </button>
        {open && accountsOpen && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginLeft: '20px', paddingLeft: '8px', borderLeft: '1px solid var(--border)' }}>
            <AccountRow label="All accounts" value={allValue} active={selected === 'all'} onClick={pick(() => onSelect('all'))} />
            {accounts.map(acct => {
              if (renaming === acct) {
                return (
                  <RenameBox
                    key={acct}
                    current={acct}
                    onCancel={() => setRenaming(null)}
                    onSave={name => {
                      const message = onRenameAccount(acct, name);
                      if (!message) setRenaming(null);
                      return message;
                    }}
                  />
                );
              }
              if (removing === acct) {
                return (
                  <div key={acct} style={{ padding: '10px', borderRadius: '10px', background: 'var(--loss-dim)' }}>
                    <p style={{ margin: '0 0 8px', fontSize: '13px', overflowWrap: 'anywhere' }}>Remove <strong>{acct}</strong>?</p>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button className="btn btn-sm btn-danger" onClick={() => { onClearAccount(acct); setRemoving(null); }}>Remove</button>
                      <button className="btn btn-sm" autoFocus onClick={() => setRemoving(null)}>Cancel</button>
                    </div>
                  </div>
                );
              }
              return (
                <AccountRow
                  key={acct}
                  label={acct}
                  value={accountValues[acct] ?? 0}
                  active={selected === acct}
                  onClick={pick(() => onSelect(acct))}
                  onRename={renamableAccounts.includes(acct) ? () => setRenaming(acct) : undefined}
                  onRemove={() => setRemoving(acct)}
                />
              );
            })}
            <button className="nav-item" onClick={pick(onAddAccount)} style={{ minHeight: '38px', padding: '0 10px', fontSize: '13px', color: 'var(--accent)' }}>Add account</button>
          </div>
        )}

        <div style={{ flex: '1 0 16px' }} />
        <button className="nav-item quiet" onClick={pick(onEditProfile)} aria-label="Investment profile" title={open ? undefined : 'Investment profile'}><Icon name="user" />{open && 'Investment profile'}</button>
        <SidebarVaultItem expanded={open} />
        <button className="nav-item quiet" onClick={pick(onSettings)} aria-label="Settings" title={open ? undefined : 'Settings'}><Icon name="gear" />{open && 'Settings'}</button>
      </nav>
    </div>
  );
}

function AccountRow({ label, value, active, onClick, onRename, onRemove }: {
  label: string;
  value: number;
  active: boolean;
  onClick: () => void;
  onRename?: () => void;
  onRemove?: () => void;
}) {
  return (
    <div className="account-row" style={{ position: 'relative' }}>
      <button className="nav-item" aria-pressed={active} onClick={onClick} title={label} style={{ justifyContent: 'space-between', gap: '8px', minHeight: '38px', padding: '0 10px', fontSize: '13px', fontWeight: active ? 600 : 500 }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
        <span className="account-value" style={{ color: 'var(--text-dim)', fontWeight: 500 }}>{fmt(value)}</span>
      </button>
      {onRemove && (
        <span className="account-actions" style={{ position: 'absolute', right: '4px', top: '3px' }}>
          {onRename && <button className="icon-btn" onClick={onRename} aria-label={`Rename ${label}`} title={`Rename ${label}`}><Icon name="edit" size={15} /></button>}
          <button className="icon-btn" onClick={onRemove} aria-label={`Remove ${label}`} title={`Remove ${label}`}><Icon name="close" size={15} /></button>
        </span>
      )}
    </div>
  );
}

function RenameBox({ current, onCancel, onSave }: {
  current: string;
  onCancel: () => void;
  onSave: (name: string) => string | null;
}) {
  const [name, setName]   = useState(current);
  const [error, setError] = useState<string | null>(null);

  return (
    <form onSubmit={e => { e.preventDefault(); setError(onSave(name)); }} style={{ padding: '10px', borderRadius: '10px', background: 'var(--bg-elevated)' }}>
      <input
        value={name}
        autoFocus
        className="field"
        aria-label="New account name"
        onChange={e => setName(e.target.value)}
        onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onCancel(); } }}
        style={{ minHeight: '36px', padding: '4px 8px' }}
      />
      {error && <p role="alert" style={{ margin: '6px 0 0', fontSize: '12.5px', color: 'var(--loss)' }}>{error}</p>}
      <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
        <button type="submit" className="btn btn-sm btn-primary">Rename</button>
        <button type="button" className="btn btn-sm" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
