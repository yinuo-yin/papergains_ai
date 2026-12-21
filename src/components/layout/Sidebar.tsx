import { SidebarVaultItem } from '../../vault/VaultModal';
import { useRef, useState } from 'react';
import type { AccountFilter } from '../../hooks/usePortfolio';

const S = {
  bg:         '#1C3430',
  border:     'rgba(0,0,0,0.25)',
  text:       'rgba(232,228,218,0.75)',
  textBright: 'rgba(232,228,218,0.95)',
  textDim:    'rgba(232,228,218,0.35)',
  accent:     '#2DD4BF',
  activeBg:   'rgba(255,255,255,0.10)',
  hoverBg:    'rgba(255,255,255,0.05)',
  dangerText: '#F87171',
};

export type SidebarTab = 'portfolio' | 'earnings' | 'analytics';

interface Props {
  username: string;
  onUsernameChange: (name: string) => void;
  accounts: string[];
  selected: AccountFilter;
  onSelect: (a: AccountFilter) => void;
  allValue: number;
  accountValues: Record<string, number>;
  onClearAccount: (name: string) => void;
  renamableAccounts: string[];
  /** Returns a message when the new name is refused, otherwise null. */
  onRenameAccount: (from: string, to: string) => string | null;
  onClearAll: () => void;
  onAddAccount: () => void;
  onEditProfile: () => void;
  onExport: () => void;
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
}

function fmt(n: number): string {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}

export function Sidebar({ username, onUsernameChange, accounts, selected, onSelect, allValue, accountValues, onClearAccount, renamableAccounts, onRenameAccount, onClearAll, onAddAccount, onEditProfile, onExport, activeTab, onTabChange }: Props) {
  const [pendingClear, setPendingClear] = useState<string | null>(null);
  const [renaming, setRenaming]         = useState<string | null>(null);
  const [editingName, setEditingName]   = useState(false);
  const [nameInput, setNameInput]       = useState(username);
  const inputRef = useRef<HTMLInputElement>(null);

  function commitName() {
    setEditingName(false);
    onUsernameChange(nameInput);
  }

  function handleClearConfirm(name: string) {
    onClearAccount(name);
    setPendingClear(null);
  }

  return (
    <aside
      style={{
        width: '200px', height: '100%',
        borderRight: `1px solid ${S.border}`,
        background: S.bg,
        display: 'flex', flexDirection: 'column',
        padding: '20px 12px',
        gap: '2px',
      }}
    >
      {/* ── User identity block ─────────────────────────────────────────── */}
      <div style={{ padding: '4px 10px 16px', marginBottom: '8px', borderBottom: `1px solid rgba(232,228,218,0.08)` }}>

        {/* Wordmark — tiny, above name */}
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.6rem', color: S.textDim, letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: '10px' }}>
          paper<span style={{ color: S.accent }}>gains</span>
        </div>

        {/* Username — click to edit */}
        {editingName ? (
          <input
            ref={inputRef}
            value={nameInput}
            autoFocus
            onChange={e => setNameInput(e.target.value)}
            onBlur={commitName}
            onKeyDown={e => { if (e.key === 'Enter') commitName(); if (e.key === 'Escape') { setNameInput(username); setEditingName(false); } }}
            style={{
              width: '100%',
              background: 'rgba(255,255,255,0.06)',
              border: `1px solid ${S.accent}`,
              borderRadius: '4px',
              padding: '3px 6px',
              color: S.textBright,
              fontFamily: 'var(--font-display)',
              fontSize: '1rem',
              fontWeight: 500,
              outline: 'none',
              letterSpacing: '-0.01em',
              boxSizing: 'border-box',
            }}
          />
        ) : (
          <button
            onClick={() => { setNameInput(username); setEditingName(true); }}
            title="Click to edit name"
            style={{
              display: 'flex', alignItems: 'center', gap: '5px',
              background: 'transparent', border: 'none', padding: 0,
              cursor: 'text', textAlign: 'left', width: '100%',
            }}
          >
            <span style={{ fontFamily: 'var(--font-display)', color: S.textBright, fontSize: '1rem', fontWeight: 500, letterSpacing: '-0.01em', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {username || 'My Portfolio'}
            </span>
            <span style={{ color: S.textDim, fontSize: '0.6rem', flexShrink: 0 }}>✎</span>
          </button>
        )}

        {/* Profile button */}
        <button
          onClick={onEditProfile}
          style={{
            marginTop: '8px',
            display: 'flex', alignItems: 'center', gap: '5px',
            background: 'rgba(45,212,191,0.08)',
            border: `1px solid rgba(45,212,191,0.2)`,
            borderRadius: '5px',
            padding: '4px 8px',
            cursor: 'pointer',
            width: '100%',
          }}
          onMouseEnter={e => (e.currentTarget.style.background = 'rgba(45,212,191,0.14)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'rgba(45,212,191,0.08)')}
        >
          <span style={{ color: S.accent, fontSize: '0.65rem' }}>◈</span>
          <span style={{ color: S.accent, fontSize: '0.72rem', letterSpacing: '0.01em' }}>Investment profile</span>
        </button>
      </div>

      {/* ── Tab navigation ──────────────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: '4px', padding: '0 2px 14px', borderBottom: `1px solid rgba(232,228,218,0.08)`, marginBottom: '10px' }}>
        {(['portfolio', 'earnings', 'analytics'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => onTabChange(tab)}
            style={{
              flex: 1, padding: '5px 4px', border: 'none', borderRadius: '4px', cursor: 'pointer',
              fontSize: '0.65rem', letterSpacing: '0.04em', fontWeight: activeTab === tab ? 500 : 400,
              background: activeTab === tab ? 'rgba(255,255,255,0.10)' : 'transparent',
              color: activeTab === tab ? S.accent : S.textDim,
              transition: 'all 0.12s',
            }}
          >
            {tab === 'portfolio' ? 'Portfolio' : tab === 'earnings' ? 'Earnings' : 'Analytics'}
          </button>
        ))}
      </div>

      {/* ── Accounts section ────────────────────────────────────────────── */}
      <p style={{ color: S.textDim, fontSize: '0.6rem', letterSpacing: '0.1em', textTransform: 'uppercase', padding: '0 10px', marginBottom: '4px' }}>
        Accounts
      </p>

      <SidebarItem
        label="All Accounts" value={allValue}
        active={selected === 'all'} onClick={() => onSelect('all')}
        onClear={null} pendingClear={null} onCancelClear={() => {}} onConfirmClear={() => {}}
      />

      {accounts.map(acct => renaming === acct ? (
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
      ) : (
        <SidebarItem
          key={acct}
          label={acct}
          value={accountValues[acct] ?? 0}
          active={selected === acct}
          onClick={() => { if (pendingClear !== acct) onSelect(acct); }}
          onRename={renamableAccounts.includes(acct) ? () => setRenaming(acct) : null}
          onClear={() => setPendingClear(acct)}
          pendingClear={pendingClear}
          onCancelClear={() => setPendingClear(null)}
          onConfirmClear={() => handleClearConfirm(acct)}
        />
      ))}

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '2px', paddingTop: '8px', borderTop: `1px solid rgba(232,228,218,0.08)` }}>
        <SidebarVaultItem />
        <button
          onClick={onAddAccount}
          style={{ color: S.textDim, fontSize: '0.75rem', border: 'none', background: 'transparent', cursor: 'pointer', padding: '6px 10px', textAlign: 'left', letterSpacing: '0.01em' }}
          onMouseEnter={e => ((e.currentTarget as HTMLElement).style.color = S.textBright)}
          onMouseLeave={e => ((e.currentTarget as HTMLElement).style.color = S.textDim)}
        >
          + Add account
        </button>
        <button
          onClick={onExport}
          style={{ color: S.textDim, fontSize: '0.72rem', border: 'none', background: 'transparent', cursor: 'pointer', padding: '4px 10px', textAlign: 'left', opacity: 0.7 }}
          onMouseEnter={e => ((e.currentTarget as HTMLElement).style.opacity = '1')}
          onMouseLeave={e => ((e.currentTarget as HTMLElement).style.opacity = '0.7')}
        >
          ⬇ Export data
        </button>
        <button
          onClick={onClearAll}
          style={{ color: S.dangerText, fontSize: '0.72rem', border: 'none', background: 'transparent', cursor: 'pointer', padding: '4px 10px', textAlign: 'left', opacity: 0.7 }}
          onMouseEnter={e => ((e.currentTarget as HTMLElement).style.opacity = '1')}
          onMouseLeave={e => ((e.currentTarget as HTMLElement).style.opacity = '0.7')}
        >
          ⊗ Clear all data
        </button>
      </div>
    </aside>
  );
}

// ── SidebarItem ───────────────────────────────────────────────────────────────

interface ItemProps {
  label: string;
  value: number;
  active: boolean;
  onClick: () => void;
  onRename?: (() => void) | null;
  onClear: (() => void) | null;
  pendingClear: string | null;
  onCancelClear: () => void;
  onConfirmClear: () => void;
}

function SidebarItem({ label, value, active, onClick, onRename, onClear, pendingClear, onCancelClear, onConfirmClear }: ItemProps) {
  const [hovered, setHovered] = useState(false);
  const isConfirming = pendingClear === label;

  if (isConfirming) {
    return (
      <div style={{ padding: '8px 10px', borderRadius: '6px', background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.25)' }}>
        <div style={{ fontSize: '0.7rem', color: 'rgba(248,113,113,0.9)', marginBottom: '6px', lineHeight: 1.3 }}>
          Remove <strong>{label}</strong>?
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button onClick={onConfirmClear} style={{ flex: 1, fontSize: '0.68rem', padding: '4px 0', background: 'rgba(248,113,113,0.2)', border: '1px solid rgba(248,113,113,0.3)', borderRadius: '4px', color: '#F87171', cursor: 'pointer' }}>
            Remove
          </button>
          <button onClick={onCancelClear} style={{ flex: 1, fontSize: '0.68rem', padding: '4px 0', background: 'transparent', border: `1px solid rgba(232,228,218,0.15)`, borderRadius: '4px', color: 'rgba(232,228,218,0.5)', cursor: 'pointer' }}>
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', flexDirection: 'column', gap: '2px',
        padding: '8px 10px', borderRadius: '6px', border: 'none',
        cursor: 'pointer', textAlign: 'left', width: '100%',
        background: active ? S.activeBg : hovered ? S.hoverBg : 'transparent',
        transition: 'background 0.12s',
        position: 'relative',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '0.8rem', fontWeight: active ? 500 : 400, color: active ? S.textBright : S.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
          {label}
        </span>
        {onRename && hovered && (
          <span
            onClick={e => { e.stopPropagation(); onRename(); }}
            title={`Rename ${label}`}
            aria-label={`Rename ${label}`}
            role="button"
            style={{ fontSize: '0.7rem', color: S.textDim, lineHeight: 1, padding: '2px', cursor: 'pointer', flexShrink: 0 }}
            onMouseEnter={e => ((e.currentTarget as HTMLElement).style.color = S.textBright)}
            onMouseLeave={e => ((e.currentTarget as HTMLElement).style.color = S.textDim)}
          >
            ✎
          </span>
        )}
        {onClear && hovered && (
          <span
            onClick={e => { e.stopPropagation(); onClear(); }}
            title={`Remove ${label}`}
            style={{ fontSize: '0.7rem', color: 'rgba(248,113,113,0.7)', lineHeight: 1, padding: '2px', cursor: 'pointer', flexShrink: 0 }}
            onMouseEnter={e => ((e.currentTarget as HTMLElement).style.color = '#F87171')}
            onMouseLeave={e => ((e.currentTarget as HTMLElement).style.color = 'rgba(248,113,113,0.7)')}
          >
            ×
          </span>
        )}
      </div>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: active ? S.accent : S.textDim }}>
        {fmt(value)}
      </span>
    </button>
  );
}

// ── RenameBox ─────────────────────────────────────────────────────────────────

interface RenameBoxProps {
  current: string;
  onCancel: () => void;
  onSave: (name: string) => string | null;
}

function RenameBox({ current, onCancel, onSave }: RenameBoxProps) {
  const [name, setName]   = useState(current);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      onSubmit={e => { e.preventDefault(); setError(onSave(name)); }}
      style={{ padding: '8px 10px', borderRadius: '6px', background: 'rgba(255,255,255,0.06)', border: `1px solid ${S.accent}` }}
    >
      <input
        value={name}
        autoFocus
        aria-label="New account name"
        onChange={e => setName(e.target.value)}
        onKeyDown={e => { if (e.key === 'Escape') onCancel(); }}
        style={{ width: '100%', boxSizing: 'border-box', background: 'transparent', border: 'none', borderBottom: `1px solid ${S.textDim}`, color: S.textBright, fontSize: '0.8rem', outline: 'none', padding: '2px 0' }}
      />
      {error && <div style={{ fontSize: '0.68rem', color: S.dangerText, marginTop: '4px', lineHeight: 1.3 }}>{error}</div>}
      <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
        <button type="submit" style={{ flex: 1, fontSize: '0.68rem', padding: '4px 0', background: 'rgba(45,212,191,0.15)', border: '1px solid rgba(45,212,191,0.3)', borderRadius: '4px', color: S.accent, cursor: 'pointer' }}>
          Rename
        </button>
        <button type="button" onClick={onCancel} style={{ flex: 1, fontSize: '0.68rem', padding: '4px 0', background: 'transparent', border: '1px solid rgba(232,228,218,0.15)', borderRadius: '4px', color: 'rgba(232,228,218,0.5)', cursor: 'pointer' }}>
          Cancel
        </button>
      </div>
    </form>
  );
}
