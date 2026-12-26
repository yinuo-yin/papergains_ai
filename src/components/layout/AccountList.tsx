import { useState } from 'react';
import type { AccountFilter } from '../../hooks/usePortfolio';
import { Icon } from '../ui/Icon';
import { t, usd, useMessage, type Text } from '../../i18n';

export interface AccountListProps {
  accounts: string[];
  selected: AccountFilter;
  onSelect: (a: AccountFilter) => void;
  allValue: number;
  accountValues: Record<string, number>;
  onClearAccount: (name: string) => void;
  renamableAccounts: string[];
  /** Returns a message when the new name is refused, otherwise null. */
  onRenameAccount: (from: string, to: string) => Text | null;
  onAddAccount: () => void;
  /** The playground shows no real totals. */
  hideValues?: boolean;
}

const fmt = (n: number) => usd(n, { maximumFractionDigits: 0 });

export function AccountList({ accounts, selected, onSelect, allValue, accountValues, onClearAccount, renamableAccounts, onRenameAccount, onAddAccount, hideValues }: AccountListProps) {
  const [removing, setRemoving] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  return (
    <>
      <AccountRow label={t().common.allAccounts} value={hideValues ? undefined : allValue} active={selected === 'all'} onClick={() => onSelect('all')} />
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
              <p style={{ margin: '0 0 8px', fontSize: '13px', overflowWrap: 'anywhere' }}>{t().nav.removeAsk[0]}<strong>{acct}</strong>{t().nav.removeAsk[1]}</p>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button className="btn btn-sm btn-danger" onClick={() => { onClearAccount(acct); setRemoving(null); }}>{t().common.remove}</button>
                <button className="btn btn-sm" autoFocus onClick={() => setRemoving(null)}>{t().common.cancel}</button>
              </div>
            </div>
          );
        }
        return (
          <AccountRow
            key={acct}
            label={acct}
            value={hideValues ? undefined : accountValues[acct] ?? 0}
            active={selected === acct}
            onClick={() => onSelect(acct)}
            onRename={renamableAccounts.includes(acct) ? () => setRenaming(acct) : undefined}
            onRemove={() => setRemoving(acct)}
          />
        );
      })}
      <button className="nav-item" onClick={onAddAccount} style={{ minHeight: '38px', padding: '0 10px', fontSize: '13px', color: 'var(--accent)' }}>{t().nav.addAccount}</button>
    </>
  );
}

function AccountRow({ label, value, active, onClick, onRename, onRemove }: {
  label: string;
  value?: number;
  active: boolean;
  onClick: () => void;
  onRename?: () => void;
  onRemove?: () => void;
}) {
  return (
    <div className="account-row" style={{ position: 'relative' }}>
      <button className="nav-item" aria-pressed={active} onClick={onClick} title={label} style={{ justifyContent: 'space-between', gap: '8px', minHeight: '38px', padding: '0 10px', fontSize: '13px', fontWeight: active ? 600 : 500 }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
        <span className="account-value" style={{ color: 'var(--text-dim)', fontWeight: 500 }}>{value !== undefined && fmt(value)}</span>
      </button>
      {onRemove && (
        <span className="account-actions" style={{ position: 'absolute', right: '4px', top: '3px' }}>
          {onRename && <button className="icon-btn" onClick={onRename} aria-label={t().nav.rename(label)} title={t().nav.rename(label)}><Icon name="edit" size={15} /></button>}
          <button className="icon-btn" onClick={onRemove} aria-label={t().nav.remove(label)} title={t().nav.remove(label)}><Icon name="close" size={15} /></button>
        </span>
      )}
    </div>
  );
}

function RenameBox({ current, onCancel, onSave }: {
  current: string;
  onCancel: () => void;
  onSave: (name: string) => Text | null;
}) {
  const [name, setName]   = useState(current);
  const [error, setError] = useMessage();

  return (
    <form onSubmit={e => { e.preventDefault(); setError(onSave(name)); }} style={{ padding: '10px', borderRadius: '10px', background: 'var(--bg-elevated)' }}>
      <input
        value={name}
        autoFocus
        className="field"
        aria-label={t().nav.newName}
        onChange={e => setName(e.target.value)}
        onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onCancel(); } }}
        style={{ minHeight: '36px', padding: '4px 8px' }}
      />
      {error && <p role="alert" style={{ margin: '6px 0 0', fontSize: '12.5px', color: 'var(--loss)' }}>{error}</p>}
      <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
        <button type="submit" className="btn btn-sm btn-primary">{t().nav.renameAction}</button>
        <button type="button" className="btn btn-sm" onClick={onCancel}>{t().common.cancel}</button>
      </div>
    </form>
  );
}
