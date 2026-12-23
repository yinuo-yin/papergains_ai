import { useState } from 'react';
import { SidebarVaultItem } from '../../vault/VaultModal';
import { TAB_LABELS } from '../../engine/layout';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import { AccountList } from './AccountList';
import type { NavProps } from './Sidebar';
import { TABS } from './tabs';

/** The phone menu: tabs along the bottom, everything else under More. */
export function BottomNav({ onEditProfile, onSettings, activeTab, onTabChange, ...list }: NavProps) {
  const [more, setMore] = useState(false);
  const pick = (action: () => void) => () => { setMore(false); action(); };

  return (
    <>
      <nav aria-label="Main" className="bottom-nav">
        {TABS.map(({ id, icon }) => (
          <button key={id} aria-current={activeTab === id ? 'page' : undefined} onClick={() => { onTabChange(id); window.scrollTo(0, 0); }}>
            <Icon name={icon} />{TAB_LABELS[id]}
          </button>
        ))}
        <button aria-haspopup="dialog" onClick={() => setMore(true)}><Icon name="menu" />More</button>
      </nav>
      {more && (
        <Modal title="More" onClose={() => setMore(false)}>
          <div className="more-menu">
            <h3 style={{ margin: 0, fontSize: '13px', color: 'var(--text-dim)' }}>Accounts</h3>
            <AccountList {...list} onSelect={a => { setMore(false); list.onSelect(a); }} onAddAccount={pick(list.onAddAccount)} />
            <hr style={{ width: '100%', border: 0, borderTop: '1px solid var(--border)' }} />
            <button className="nav-item" onClick={pick(onEditProfile)}><Icon name="user" />Investment profile</button>
            <div onClick={() => setMore(false)}><SidebarVaultItem expanded /></div>
            <button className="nav-item" onClick={pick(onSettings)}><Icon name="gear" />Settings</button>
          </div>
        </Modal>
      )}
    </>
  );
}
