import { useState, useRef, useEffect } from 'react';
import type { Position, HoldingBucket } from '../../types';
import React from 'react';
import type { AccountFilter } from '../../hooks/usePortfolio';
import { TICKER_MIME } from '../watchlist/dragTicker';

interface Props {
  positions: Position[];
  selectedAccount: AccountFilter;
  onDeletePosition?: (ticker: string, account: string | null) => void;
  onEditPosition?: (ticker: string, account: string | null) => void;
  buckets?: Record<string, HoldingBucket>;
  onSetBucket?: (ticker: string, bucket: HoldingBucket | null) => void;
  onAsk?: (ticker: string, button: HTMLElement) => void;
  earningsDays?: Record<string, number>;   // ticker → days until next report
  earningsWindowDays?: number;              // show the badge when within this many days
}

type SortKey = 'ticker' | 'shares' | 'lastPrice' | 'marketValue' | 'weightPct' | 'totalGainLoss';
type SortDir = 'asc' | 'desc';

function sortPositions(positions: Position[], key: SortKey, dir: SortDir): Position[] {
  return [...positions].sort((a, b) => {
    let aVal: string | number;
    let bVal: string | number;
    switch (key) {
      case 'ticker':       aVal = a.ticker;                   bVal = b.ticker;                   break;
      case 'shares':       aVal = a.shares;                   bVal = b.shares;                   break;
      case 'lastPrice':    aVal = a.lastPrice;                bVal = b.lastPrice;                break;
      case 'marketValue':  aVal = a.marketValue;              bVal = b.marketValue;              break;
      case 'weightPct':    aVal = a.weightPct;                bVal = b.weightPct;                break;
      case 'totalGainLoss':aVal = a.totalGainLoss ?? -Infinity; bVal = b.totalGainLoss ?? -Infinity; break;
    }
    if (typeof aVal === 'string') {
      const cmp = aVal.localeCompare(bVal as string);
      return dir === 'asc' ? cmp : -cmp;
    }
    const cmp = (aVal as number) - (bVal as number);
    return dir === 'asc' ? cmp : -cmp;
  });
}

function fmtUsd(n: number): string {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });
}

function fmtPct(n: number, sign = false): string {
  return (sign && n >= 0 ? '+' : '') + n.toFixed(2) + '%';
}

function GainLossLine({ value, pct, size = '0.8rem' }: { value: number; pct?: number; size?: string }) {
  const positive = value >= 0;
  const color = positive ? 'var(--gain)' : 'var(--loss)';
  const arrow = positive ? '▲' : '▼';
  return (
    <span style={{ fontFamily: 'var(--font-mono)', color, fontSize: size, display: 'block' }}>
      {arrow} {(positive ? '+' : '') + fmtUsd(value)}
      {pct !== undefined && (
        <span style={{ marginLeft: '5px', opacity: 0.7 }}>({fmtPct(pct, true)})</span>
      )}
    </span>
  );
}

function GainLoss({ pos }: { pos: Position }) {
  const hasTotal = pos.totalGainLoss !== undefined;
  const hasToday = pos.dayGainLoss !== undefined;

  if (!hasTotal && !hasToday) return <span style={{ color: 'var(--text-dim)' }}>—</span>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
      {hasTotal && (
        <div>
          <span style={{ fontSize: '0.58rem', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: '1px' }}>Total</span>
          <GainLossLine value={pos.totalGainLoss!} pct={pos.gainLossPct} />
        </div>
      )}
      {hasToday && (
        <div>
          <span style={{ fontSize: '0.58rem', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: '1px' }}>Today</span>
          <GainLossLine value={pos.dayGainLoss!} size="0.75rem" />
        </div>
      )}
    </div>
  );
}

const COL_STYLE: React.CSSProperties = {
  padding: '10px 12px',
  fontSize: '0.8rem',
  color: 'var(--text)',
  borderBottom: '1px solid var(--border-faint)',
};

const NUM_STYLE: React.CSSProperties = {
  ...COL_STYLE,
  fontFamily: 'var(--font-mono)',
  textAlign: 'right',
  color: 'var(--text-bright)',
};

const HEADER_STYLE: React.CSSProperties = {
  padding: '8px 12px',
  fontSize: '0.65rem',
  color: 'var(--text-dim)',
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  textAlign: 'left',
  borderBottom: '1px solid var(--border)',
  fontWeight: 500,
};

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) return <span style={{ opacity: 0.25, marginLeft: '4px' }}>⇅</span>;
  return <span style={{ marginLeft: '4px', color: 'var(--accent)' }}>{dir === 'asc' ? '▲' : '▼'}</span>;
}

export function HoldingsTable({ positions, selectedAccount, onDeletePosition, onEditPosition, buckets, onSetBucket, onAsk, earningsDays, earningsWindowDays = 14 }: Props) {
  const isConsolidated = selectedAccount === 'all';
  const [sortKey, setSortKey] = useState<SortKey>('marketValue');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null); // ticker

  function handleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  }

  const sorted = sortPositions(positions, sortKey, sortDir);

  if (positions.length === 0) {
    return (
      <div style={{ padding: '40px', color: 'var(--text-dim)', textAlign: 'center' }}>
        No holdings. Import a CSV or add one manually.
      </div>
    );
  }

  const thStyle = (col: SortKey, align: 'left' | 'right' = 'right'): React.CSSProperties => ({
    ...HEADER_STYLE,
    textAlign: align,
    cursor: 'pointer',
    userSelect: 'none',
    color: col === sortKey ? 'var(--text-bright)' : 'var(--text-dim)',
  });

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={thStyle('ticker', 'left')} onClick={() => handleSort('ticker')}>
              Ticker <SortIcon active={sortKey === 'ticker'} dir={sortDir} />
            </th>
            <th style={thStyle('shares')} onClick={() => handleSort('shares')}>
              Shares <SortIcon active={sortKey === 'shares'} dir={sortDir} />
            </th>
            <th style={thStyle('lastPrice')} onClick={() => handleSort('lastPrice')}>
              Price <SortIcon active={sortKey === 'lastPrice'} dir={sortDir} />
            </th>
            <th style={thStyle('marketValue')} onClick={() => handleSort('marketValue')}>
              Value <SortIcon active={sortKey === 'marketValue'} dir={sortDir} />
            </th>
            <th style={thStyle('weightPct')} onClick={() => handleSort('weightPct')}>
              Weight <SortIcon active={sortKey === 'weightPct'} dir={sortDir} />
            </th>
            <th style={thStyle('totalGainLoss')} onClick={() => handleSort('totalGainLoss')}>
              Gain / Loss <SortIcon active={sortKey === 'totalGainLoss'} dir={sortDir} />
            </th>
            {isConsolidated && <th style={{ ...HEADER_STYLE, textAlign: 'left' }}>Accounts</th>}
          </tr>
        </thead>
        <tbody>
          {sorted.map(pos => (
            <PositionRow
              key={pos.ticker}
              pos={pos}
              isConsolidated={isConsolidated}
              confirmDelete={confirmDelete}
              onRequestDelete={onDeletePosition ? () => setConfirmDelete(pos.ticker) : undefined}
              onConfirmDelete={onDeletePosition ? () => {
                const acct = isConsolidated ? null : (selectedAccount as string);
                onDeletePosition(pos.ticker, acct);
                setConfirmDelete(null);
              } : undefined}
              onCancelDelete={() => setConfirmDelete(null)}
              onEdit={onEditPosition ? () => {
                const acct = isConsolidated ? null : (selectedAccount as string);
                onEditPosition(pos.ticker, acct);
              } : undefined}
              currentBucket={buckets?.[pos.ticker.toUpperCase()] ?? null}
              onSetBucket={onSetBucket}
              onAsk={onAsk}
              earningsInDays={(() => {
                const d = earningsDays?.[pos.ticker.toUpperCase()];
                return d != null && d >= 0 && d <= earningsWindowDays ? d : null;
              })()}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PositionRow({ pos, isConsolidated, confirmDelete, onRequestDelete, onConfirmDelete, onCancelDelete, onEdit, currentBucket, onSetBucket, onAsk, earningsInDays }: {
  pos: Position;
  isConsolidated: boolean;
  confirmDelete: string | null;
  onRequestDelete?: () => void;
  onConfirmDelete?: () => void;
  onCancelDelete?: () => void;
  onEdit?: () => void;
  currentBucket: HoldingBucket | null;
  onSetBucket?: (ticker: string, bucket: HoldingBucket | null) => void;
  onAsk?: (ticker: string, button: HTMLElement) => void;
  earningsInDays: number | null;
}) {
  const typeLabel: Record<string, string> = { stock: 'STK', etf: 'ETF', cash: 'CASH' };
  const [hovered, setHovered] = useState(false);
  const isConfirming = confirmDelete === pos.ticker;

  const deleteLabel = isConsolidated && pos.accounts.length > 1
    ? `Remove ${pos.ticker} from ${pos.accounts.map(a => a.account).join(' + ')}?`
    : `Remove ${pos.ticker}?`;

  if (isConfirming) {
    return (
      <tr style={{ background: 'rgba(184,50,37,0.04)' }}>
        <td colSpan={isConsolidated ? 7 : 6} style={{ padding: '10px 12px', borderBottom: '1px solid var(--border-faint)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--loss)' }}>{deleteLabel}</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button onClick={onConfirmDelete} style={{ fontSize: '0.72rem', padding: '3px 12px', background: 'rgba(184,50,37,0.15)', border: '1px solid rgba(184,50,37,0.3)', borderRadius: '4px', color: 'var(--loss)', cursor: 'pointer' }}>Remove</button>
              <button onClick={onCancelDelete} style={{ fontSize: '0.72rem', padding: '3px 12px', background: 'transparent', border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--text-dim)', cursor: 'pointer' }}>Cancel</button>
            </div>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr
      draggable
      onDragStart={e => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData(TICKER_MIME, pos.ticker);
        e.dataTransfer.setData('text/plain', pos.ticker);
      }}
      style={{ cursor: 'grab', transition: 'background 0.1s', background: hovered ? 'var(--bg-elevated)' : 'transparent' }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Ticker + name */}
      <td style={COL_STYLE}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 500, color: 'var(--text-bright)', fontSize: '0.85rem' }}>
            {pos.ticker}
          </span>
          <span style={{ fontSize: '0.6rem', padding: '1px 5px', borderRadius: '3px', background: 'var(--bg-elevated)', color: 'var(--text-dim)', border: '1px solid var(--border)', letterSpacing: '0.05em' }}>
            {typeLabel[pos.assetType] ?? pos.assetType}
          </span>
          {earningsInDays != null && (
            <span
              title={`Reports earnings ${earningsInDays === 0 ? 'today' : `in ${earningsInDays} day${earningsInDays === 1 ? '' : 's'}`}`}
              style={{ fontSize: '0.6rem', padding: '1px 6px', borderRadius: '10px', color: '#B7791F', border: '1px solid rgba(183,121,31,0.35)', background: 'rgba(183,121,31,0.08)', whiteSpace: 'nowrap' }}
            >
              E {earningsInDays === 0 ? 'today' : `${earningsInDays}d`}
            </span>
          )}
          {onAsk && pos.assetType !== 'cash' && (
            <button className="tap-target" onClick={e => onAsk(pos.ticker, e.currentTarget)} title={`Ask the buddy about ${pos.ticker}`}
              style={{ background: 'transparent', border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--accent)', fontSize: '0.68rem', cursor: 'pointer', padding: '1px 8px' }}
            >Ask</button>
          )}
          {(onEdit || onRequestDelete || onSetBucket) && (
            <div style={{ marginLeft: 'auto', display: 'flex', gap: '4px', opacity: hovered ? 1 : 0, transition: 'opacity 0.1s' }}>
              {onSetBucket && pos.assetType !== 'cash' && (
                <BucketPicker
                  ticker={pos.ticker}
                  currentBucket={currentBucket}
                  onSetBucket={onSetBucket}
                />
              )}
              {onEdit && (
                <button onClick={e => { e.stopPropagation(); onEdit(); }} title={`Edit ${pos.ticker}`}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', fontSize: '0.75rem', cursor: 'pointer', padding: '1px 4px', lineHeight: 1 }}
                >✎</button>
              )}
              {onRequestDelete && (
                <button onClick={e => { e.stopPropagation(); onRequestDelete(); }} title={`Remove ${pos.ticker}`}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-dim)', fontSize: '0.85rem', cursor: 'pointer', padding: '1px 4px', lineHeight: 1 }}
                >×</button>
              )}
            </div>
          )}
        </div>
        {pos.name && (
          <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', marginTop: '2px' }}>{pos.name}</div>
        )}
      </td>

      {/* Shares */}
      <td style={{ ...NUM_STYLE, textAlign: 'right' }}>{pos.shares.toLocaleString()}</td>

      {/* Price */}
      <td style={{ ...NUM_STYLE, textAlign: 'right' }}>
        {pos.lastPrice > 0 ? `$${pos.lastPrice.toFixed(2)}` : '—'}
      </td>

      {/* Market Value */}
      <td style={{ ...NUM_STYLE, textAlign: 'right' }}>{fmtUsd(pos.marketValue)}</td>

      {/* Weight */}
      <td style={{ ...NUM_STYLE, textAlign: 'right' }}>
        <div className="flex flex-col items-end gap-1">
          <span>{pos.weightPct.toFixed(1)}%</span>
          {/* Weight bar */}
          <div
            style={{
              width: '60px',
              height: '2px',
              background: 'var(--border)',
              borderRadius: '1px',
            }}
          >
            <div
              style={{
                width: `${Math.min(pos.weightPct, 100)}%`,
                height: '100%',
                background: 'var(--accent)',
                borderRadius: '1px',
              }}
            />
          </div>
        </div>
      </td>

      {/* Gain / Loss */}
      <td style={{ ...NUM_STYLE, textAlign: 'right' }}>
        <GainLoss pos={pos} />
      </td>

      {/* Accounts (consolidated only) */}
      {isConsolidated && (
        <td style={{ ...COL_STYLE, maxWidth: '200px' }}>
          <div className="flex flex-wrap gap-1">
            {pos.accounts.map(a => (
              <span
                key={a.account}
                style={{
                  fontSize: '0.65rem',
                  padding: '1px 6px',
                  borderRadius: '3px',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-dim)',
                  border: '1px solid var(--border)',
                  fontFamily: 'var(--font-mono)',
                }}
                title={`${a.account}: ${fmtUsd(a.marketValue)}`}
              >
                {a.account}
              </span>
            ))}
          </div>
        </td>
      )}
    </tr>
  );
}

// ── BucketPicker ──────────────────────────────────────────────────────────────

const BUCKET_OPTIONS: { id: HoldingBucket; label: string; color: string }[] = [
  { id: 'add',         label: 'Add',        color: '#34D399' },
  { id: 'dip-buy',    label: 'Dip-Buy',    color: '#2DD4BF' },
  { id: 'hold',       label: 'Hold',       color: '#94A3B8' },
  { id: 'exit-watch', label: 'Exit Watch', color: '#F59E0B' },
];

function BucketPicker({ ticker, currentBucket, onSetBucket }: {
  ticker: string;
  currentBucket: HoldingBucket | null;
  onSetBucket: (ticker: string, bucket: HoldingBucket | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = BUCKET_OPTIONS.find(b => b.id === currentBucket);

  useEffect(() => {
    if (!open) return;
    function onOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        onClick={e => { e.stopPropagation(); setOpen(o => !o); }}
        title={current ? `Board: ${current.label} — click to change` : 'Add to decision board'}
        style={{
          background: 'transparent', border: 'none', cursor: 'pointer', padding: '1px 4px',
          lineHeight: 1, fontSize: '0.8rem',
          color: current ? current.color : 'var(--text-dim)',
        }}
      >
        ◈
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, zIndex: 200,
          background: 'var(--bg-subtle)', border: '1px solid var(--border)',
          borderRadius: '6px', padding: '4px',
          display: 'flex', flexDirection: 'column', gap: '1px',
          boxShadow: '0 4px 16px rgba(30,26,20,0.12)', minWidth: '110px',
        }}>
          {BUCKET_OPTIONS.map(b => (
            <button
              key={b.id}
              onClick={e => {
                e.stopPropagation();
                onSetBucket(ticker, currentBucket === b.id ? null : b.id);
                setOpen(false);
              }}
              style={{
                background: 'transparent', border: 'none', cursor: 'pointer',
                padding: '4px 8px', fontSize: '0.72rem', color: b.color,
                textAlign: 'left', borderRadius: '4px',
                fontWeight: currentBucket === b.id ? 600 : 400,
                display: 'flex', alignItems: 'center', gap: '5px',
              }}
            >
              <span style={{ fontSize: '0.6rem', opacity: currentBucket === b.id ? 1 : 0 }}>✓</span>
              {b.label}
            </button>
          ))}
          {currentBucket && (
            <>
              <div style={{ height: '1px', background: 'var(--border-faint)', margin: '2px 0' }} />
              <button
                onClick={e => { e.stopPropagation(); onSetBucket(ticker, null); setOpen(false); }}
                style={{
                  background: 'transparent', border: 'none', cursor: 'pointer',
                  padding: '4px 8px', fontSize: '0.68rem', color: 'var(--text-dim)',
                  textAlign: 'left', borderRadius: '4px',
                }}
              >
                Remove from board
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
