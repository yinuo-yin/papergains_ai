import { useEffect, useState } from 'react';
import { SidebarVaultItem } from '../../vault/VaultModal';
import { updateLayout, useLayout } from '../../hooks/useLayout';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import type { TabId } from '../../engine/layout';
import { Icon } from '../ui/Icon';
import { AccountList, type AccountListProps } from './AccountList';
import { TABS } from './tabs';
import { t } from '../../i18n';

export interface NavProps extends AccountListProps {
  onEditProfile: () => void;
  onSettings: () => void;
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
}

interface Props extends NavProps {
  username: string;
}

export function Sidebar({ username, onEditProfile, onSettings, activeTab, onTabChange, ...list }: Props) {
  const { navOpen, accountsOpen } = useLayout();
  const roomy = useMediaQuery('(min-width: 1200px)');
  // On narrower screens the open menu lies over the page, so it starts closed and is not remembered.
  const [drawer, setDrawer] = useState(false);
  const open = roomy ? navOpen : drawer;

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
        aria-label={t().nav.main}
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
          <button className="icon-btn" onClick={toggleMenu} aria-expanded={open} aria-label={open ? t().nav.collapse : t().nav.expand} style={{ minWidth: '40px', minHeight: '40px' }}><Icon name="menu" /></button>
        </div>

        {TABS.map(({ id, icon }) => (
          <button key={id} className="nav-item" aria-current={activeTab === id ? 'page' : undefined} aria-label={t().tabs[id]} title={open ? undefined : t().tabs[id]} onClick={pick(() => onTabChange(id))}>
            <Icon name={icon} />{open && t().tabs[id]}
          </button>
        ))}

        <button className="nav-item" onClick={toggleAccounts} aria-expanded={open && accountsOpen} aria-label={t().nav.accounts} title={open ? undefined : t().nav.accounts}>
          <Icon name="wallet" />
          {open && <><span style={{ flex: 1 }}>{t().nav.accounts}</span><Icon name="down" size={16} style={{ color: 'var(--text-dim)', transform: accountsOpen ? undefined : 'rotate(-90deg)' }} /></>}
        </button>
        {open && accountsOpen && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginLeft: '20px', paddingLeft: '8px', borderLeft: '1px solid var(--border)' }}>
            <AccountList
              {...list}
              onSelect={a => { setDrawer(false); list.onSelect(a); }}
              onAddAccount={pick(list.onAddAccount)}
            />
          </div>
        )}

        <div style={{ flex: '1 0 16px' }} />
        <button className="nav-item quiet" onClick={pick(onEditProfile)} aria-label={t().nav.profile} title={open ? undefined : t().nav.profile}><Icon name="user" />{open && t().nav.profile}</button>
        <SidebarVaultItem expanded={open} />
        <button className="nav-item quiet" onClick={pick(onSettings)} aria-label={t().nav.settings} title={open ? undefined : t().nav.settings}><Icon name="gear" />{open && t().nav.settings}</button>
      </nav>
    </div>
  );
}
