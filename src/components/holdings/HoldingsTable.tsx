import { useState } from 'react';
import type { Position, HoldingBucket } from '../../types';
import type { AccountFilter } from '../../hooks/usePortfolio';
import { isCompany } from '../../engine/health';
import { Icon } from '../ui/Icon';
import { DecisionSelect } from '../watchlist/DecisionSelect';
import { decisionFor } from '../watchlist/decisions';
import { NARROW, useMediaQuery } from '../../hooks/useMediaQuery';
import { assetTypeName, locale, t, usd, holdingName } from '../../i18n';

interface Props {
  positions: Position[];
  selectedAccount: AccountFilter;
  onDeletePosition: (ticker: string, account: string | null) => void;
  onEditPosition: (ticker: string) => void;
  buckets: Record<string, HoldingBucket>;
  onSetBucket: (ticker: string, bucket: HoldingBucket | null) => void;
  onDragStart: (e: React.PointerEvent, ticker: string) => void;
  onAsk: (ticker: string, button: HTMLElement) => void;
  onSnapshot: (ticker: string) => void;
  earningsDays: Record<string, number>;   // ticker → days until next report
  earningsWindowDays: number;             // show the badge when within this many days
}

type SortKey = 'ticker' | 'shares' | 'lastPrice' | 'marketValue' | 'weightPct' | 'totalGainLoss';
type SortDir = 'asc' | 'desc';
const sortLabels = (): Record<SortKey, string> => ({
  marketValue: t().holdings.value, ticker: t().common.ticker, shares: t().common.shares, lastPrice: t().holdings.price, weightPct: t().holdings.weight, totalGainLoss: t().holdings.gainLoss,
});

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

const fmtUsd = (n: number) => usd(n, { minimumFractionDigits: 2 });
const sharesText = (n: number) => t().holdings.sharesCount(n, n.toLocaleString(locale()));
const SUB: React.CSSProperties = { fontSize: '12.5px', color: 'var(--text-dim)' };
const ROW_LINK: React.CSSProperties = { padding: '2px 4px', border: 0, borderRadius: '6px', background: 'none', color: 'var(--accent)', fontSize: '13px', fontWeight: 600, cursor: 'pointer' };

/** A gain or loss with an arrow, so it never relies on color alone. */
function Signed({ value, children }: { value: number; children: React.ReactNode }) {
  return <span style={{ color: value >= 0 ? 'var(--gain)' : 'var(--loss)', whiteSpace: 'nowrap' }}>{value >= 0 ? '▲ +' : '▼ '}{children}</span>;
}

/** A holding with no price yet has no value to show, which is not the same as $0. */
const valueText = (pos: Position) => (pos.marketValue === 0 && pos.lastPrice <= 0 ? '—' : fmtUsd(pos.marketValue));

function GainLoss({ pos }: { pos: Position }) {
  if (pos.totalGainLoss === undefined && pos.dayGainLoss === undefined) return <span style={{ color: 'var(--text-dim)' }}>—</span>;
  return (
    <>
      {pos.totalGainLoss !== undefined && (
        <div style={{ fontWeight: 600 }}>
          <Signed value={pos.totalGainLoss}>{fmtUsd(pos.totalGainLoss)}</Signed>
          {pos.gainLossPct !== undefined && <div style={{ fontSize: '12.5px', color: pos.gainLossPct >= 0 ? 'var(--gain)' : 'var(--loss)' }}>{pos.gainLossPct >= 0 && '+'}{pos.gainLossPct.toFixed(2)}%</div>}
        </div>
      )}
      {pos.dayGainLoss !== undefined && <div style={SUB}>{t().common.today} <Signed value={pos.dayGainLoss}>{fmtUsd(pos.dayGainLoss)}</Signed></div>}
    </>
  );
}

export function HoldingsTable({ positions, selectedAccount, onDeletePosition, buckets, earningsDays, earningsWindowDays, ...row }: Props) {
  const [sortKey, setSortKey] = useState<SortKey>('marketValue');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const narrow = useMediaQuery(NARROW);

  if (positions.length === 0) {
    return <p style={{ margin: 0, padding: '32px 20px', color: 'var(--text-dim)', textAlign: 'center' }}>{t().holdings.empty}</p>;
  }

  function handleSort(key: SortKey) {
    setSortDir(key === sortKey && sortDir === 'desc' ? 'asc' : 'desc');
    setSortKey(key);
  }

  const sortButton = (key: SortKey, label: string) => (
    <button onClick={() => handleSort(key)} style={{ minHeight: '28px', padding: 0, border: 0, background: 'none', color: key === sortKey ? 'var(--text-bright)' : 'inherit', fontWeight: 600, cursor: 'pointer' }}>
      {label}{key === sortKey && (sortDir === 'asc' ? ' ▲' : ' ▼')}
    </button>
  );
  const ariaSort = (...keys: SortKey[]) => (keys.includes(sortKey) ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined);

  const sorted = sortPositions(positions, sortKey, sortDir);
  const confirmText = (pos: Position) => t().holdings.removeAsk(pos.ticker, selectedAccount === 'all' && pos.accounts.length > 1 ? pos.accounts.map(a => a.account).join(' + ') : undefined);
  const rowProps = (pos: Position) => ({
    pos,
    showAccounts: selectedAccount === 'all',
    bucket: buckets[pos.ticker.toUpperCase()],
    reportsIn: earningsDays[pos.ticker.toUpperCase()],
    earningsWindowDays,
    onRemove: () => setConfirmDelete(pos.ticker),
    ...row,
  });
  const confirmProps = (pos: Position) => ({
    text: confirmText(pos),
    onConfirm: () => { onDeletePosition(pos.ticker, selectedAccount === 'all' ? null : selectedAccount); setConfirmDelete(null); },
    onCancel: () => setConfirmDelete(null),
  });

  if (narrow) {
    return (
      <>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '0 12px 8px' }}>
          <label htmlFor="holdings-sort" style={SUB}>{t().holdings.sortBy}</label>
          <select id="holdings-sort" className="field" style={{ flex: 1 }} value={sortKey} onChange={e => setSortKey(e.target.value as SortKey)}>
            {Object.entries(sortLabels()).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <button className="btn" onClick={() => setSortDir(sortDir === 'desc' ? 'asc' : 'desc')} aria-label={sortDir === 'desc' ? t().holdings.highToLow : t().holdings.lowToHigh}>{sortDir === 'desc' ? '▼' : '▲'}</button>
        </div>
        <ul aria-label={t().sections.holdings} style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {sorted.map(pos => (
            <li key={pos.ticker} style={{ borderTop: '1px solid var(--border-faint)' }}>
              {confirmDelete === pos.ticker ? <ConfirmBox {...confirmProps(pos)} /> : <PositionCard {...rowProps(pos)} />}
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <div style={{ position: 'relative', overflowX: 'auto' }}>
      <table className="data-table" aria-label={t().sections.holdings}>
        <thead>
          <tr>
            <th scope="col" className="left" aria-sort={ariaSort('ticker')}>{sortButton('ticker', t().holdings.holding)}</th>
            <th scope="col" aria-sort={ariaSort('lastPrice')}>{sortButton('lastPrice', t().holdings.price)}</th>
            <th scope="col" aria-sort={ariaSort('marketValue', 'shares')}>{sortButton('marketValue', t().holdings.value)} · {sortButton('shares', t().common.shares)}</th>
            <th scope="col" className="left" aria-sort={ariaSort('weightPct')}>{sortButton('weightPct', t().holdings.weight)}</th>
            <th scope="col" aria-sort={ariaSort('totalGainLoss')}>{sortButton('totalGainLoss', t().holdings.gainLoss)}</th>
            <th scope="col" className="left">{t().holdings.decision}</th>
            <th scope="col"><span className="sr-only">{t().holdings.editOrRemove}</span></th>
          </tr>
        </thead>
        <tbody>
          {sorted.map(pos => confirmDelete === pos.ticker ? (
            <tr key={pos.ticker}><td colSpan={7} className="left" style={{ padding: 0 }}><ConfirmBox {...confirmProps(pos)} /></td></tr>
          ) : (
            <PositionRow key={pos.ticker} {...rowProps(pos)} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ConfirmBox({ text, onConfirm, onCancel }: { text: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', padding: '10px 12px 10px 20px', background: 'var(--loss-dim)' }}>
      <span style={{ flex: '1 1 200px', fontSize: '14px', overflowWrap: 'anywhere' }}>{text}</span>
      <button onClick={onConfirm} className="btn btn-sm btn-danger">{t().common.remove}</button>
      <button onClick={onCancel} autoFocus className="btn btn-sm">{t().common.cancel}</button>
    </div>
  );
}

type RowProps = {
  pos: Position;
  showAccounts: boolean;
  bucket: HoldingBucket | undefined;
  reportsIn: number | undefined;
  onRemove: () => void;
} & Pick<Props, 'earningsWindowDays' | 'onEditPosition' | 'onSetBucket' | 'onDragStart' | 'onAsk' | 'onSnapshot'>;

function ReportsChip({ reportsIn, earningsWindowDays }: Pick<RowProps, 'reportsIn' | 'earningsWindowDays'>) {
  if (reportsIn === undefined || reportsIn < 0 || reportsIn > earningsWindowDays) return null;
  return <span className="chip" style={{ background: 'var(--warn-dim)', color: 'var(--warn)' }}>{t().holdings.reports(reportsIn)}</span>;
}

/** A holding on a narrow screen: a tap opens the details and every action. */
function PositionCard({ pos, showAccounts, bucket, reportsIn, earningsWindowDays, onRemove, onEditPosition, onSetBucket, onAsk, onSnapshot }: RowProps) {
  const [open, setOpen] = useState(false);
  const isCash = pos.assetType === 'cash';
  const decision = decisionFor(bucket);
  return (
    <>
      <button onClick={() => setOpen(v => !v)} aria-expanded={open} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', width: '100%', padding: '10px 20px', border: 0, background: 'none', textAlign: 'left', cursor: 'pointer' }}>
        <span style={{ minWidth: 0 }}>
          <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 8px' }}>
            <strong style={{ fontSize: '15px' }}>{pos.ticker}</strong>
            {decision && <span className="chip" style={{ color: decision.color, background: decision.background }}>{decision.label}</span>}
            <ReportsChip reportsIn={reportsIn} earningsWindowDays={earningsWindowDays} />
          </span>
          {pos.name && <span style={{ ...SUB, display: 'block' }}>{holdingName(pos.name)}</span>}
          <span style={{ ...SUB, display: 'block' }}>{t().holdings.ofPortfolio(`${pos.weightPct.toFixed(1)}%`)}</span>
        </span>
        <span style={{ textAlign: 'right', flexShrink: 0 }}>
          <span style={{ display: 'block', fontSize: '15px', fontWeight: 600 }}>{valueText(pos)}</span>
          {pos.totalGainLoss !== undefined && (
            <span style={{ display: 'block', fontSize: '13px' }}><Signed value={pos.totalGainLoss}>{fmtUsd(pos.totalGainLoss)}</Signed></span>
          )}
        </span>
      </button>
      {open && (
        <div style={{ padding: '4px 20px 14px', fontSize: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '8px' }}>
            <div>
              <div>{assetTypeName(pos.assetType)} · {sharesText(pos.shares)}</div>
              <div>{t().holdings.priceIs(pos.lastPrice > 0 ? `$${pos.lastPrice.toFixed(2)}` : '—')}</div>
            </div>
            <div style={{ textAlign: 'right' }}><GainLoss pos={pos} /></div>
          </div>
          {showAccounts && pos.accounts.map(a => <div key={a.account} style={{ ...SUB, overflowWrap: 'anywhere' }}>{a.account}: {fmtUsd(a.marketValue)}</div>)}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginTop: '10px' }}>
            {!isCash && (
              <>
                <DecisionSelect ticker={pos.ticker} bucket={bucket} onSetBucket={onSetBucket} />
                <button className="btn" onClick={e => onAsk(pos.ticker, e.currentTarget)}>{t().holdings.ask}</button>
                {isCompany(pos) && <button className="btn" onClick={() => onSnapshot(pos.ticker)}>{t().holdings.snapshot}</button>}
              </>
            )}
            <button className="btn" onClick={() => onEditPosition(pos.ticker)}>{t().common.edit}</button>
            <button className="btn" style={{ color: 'var(--loss)' }} onClick={onRemove}>{t().common.remove}</button>
          </div>
        </div>
      )}
    </>
  );
}

function PositionRow({ pos, showAccounts, bucket, reportsIn, earningsWindowDays, onRemove, onEditPosition, onSetBucket, onDragStart, onAsk, onSnapshot }: RowProps) {
  const isCash = pos.assetType === 'cash';
  return (
    <tr
      className="holding-row"
      onPointerDown={isCash ? undefined : e => onDragStart(e, pos.ticker)}
      style={{ cursor: isCash ? undefined : 'grab', userSelect: isCash ? undefined : 'none' }}
    >
      <td className="left" style={{ minWidth: '156px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 8px' }}>
          <strong style={{ fontSize: '15px' }}>{pos.ticker}</strong>
          <span style={SUB}>{assetTypeName(pos.assetType)}</span>
          {!isCash && (
            <span style={{ display: 'inline-flex', gap: '8px' }}>
              <button className="tap-target" onClick={e => onAsk(pos.ticker, e.currentTarget)} title={t().holdings.askAbout(pos.ticker)} style={ROW_LINK}>{t().holdings.ask}</button>
              {isCompany(pos) && (
                <button className="tap-target" onClick={() => onSnapshot(pos.ticker)} aria-label={t().holdings.snapshotOf(pos.ticker)} title={t().holdings.snapshotFor(pos.ticker)} style={ROW_LINK}>{t().holdings.snapshot}</button>
              )}
            </span>
          )}
          <ReportsChip reportsIn={reportsIn} earningsWindowDays={earningsWindowDays} />
        </div>
        {pos.name && <div style={SUB}>{holdingName(pos.name)}</div>}
        {showAccounts && <div style={SUB}>{pos.accounts.map((a, i) => <span key={a.account} title={`${a.account}: ${fmtUsd(a.marketValue)}`}>{i > 0 && ', '}{a.account}</span>)}</div>}
      </td>
      <td>{pos.lastPrice > 0 ? `$${pos.lastPrice.toFixed(2)}` : '—'}</td>
      <td>
        <div style={{ fontWeight: 600 }}>{valueText(pos)}</div>
        <div style={SUB}>{sharesText(pos.shares)}</div>
      </td>
      <td className="left">
        {pos.weightPct.toFixed(1)}%
        <div style={{ width: '56px', height: '6px', marginTop: '4px', borderRadius: '3px', background: 'var(--border)' }}>
          <div style={{ width: `${Math.min(pos.weightPct, 100)}%`, height: '100%', borderRadius: '3px', background: 'var(--bar)' }} />
        </div>
      </td>
      <td><GainLoss pos={pos} /></td>
      <td className="left">{!isCash && <DecisionSelect ticker={pos.ticker} bucket={bucket} onSetBucket={onSetBucket} />}</td>
      <td style={{ width: '32px' }}>
        <button className="icon-btn" onClick={() => onEditPosition(pos.ticker)} aria-label={t().holdings.editTicker(pos.ticker)} title={t().holdings.editTicker(pos.ticker)}><Icon name="edit" size={16} /></button>
        <button className="icon-btn" onClick={onRemove} aria-label={t().holdings.removeTicker(pos.ticker)} title={t().holdings.removeTicker(pos.ticker)}><Icon name="close" size={16} /></button>
      </td>
    </tr>
  );
}
