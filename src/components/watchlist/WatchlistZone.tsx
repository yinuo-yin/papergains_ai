import { useRef, useState } from 'react';
import type { Position, WatchItem, HoldingBucket } from '../../types';
import type { useWatchData } from '../../hooks/useWatchData';
import { WATCH_CAP, canAddWatch, rangePosition, rangeWords } from '../../engine/watch';
import { TICKER_MIME } from './dragTicker';

// ── Bucket config ─────────────────────────────────────────────────────────────

interface BucketDef {
  id: HoldingBucket | 'add-watch';
  label: string;
  sublabel: string;
  color: string;
  dimColor: string;
  borderColor: string;
  holdingsOnly: boolean;
}

const BUCKETS: BucketDef[] = [
  { id: 'add-watch', label: 'Add Watch',  sublabel: 'New tickers',     color: '#60A5FA', dimColor: 'rgba(96,165,250,0.08)', borderColor: 'rgba(96,165,250,0.35)', holdingsOnly: false },
  { id: 'add',       label: 'Add',        sublabel: 'Buy more',         color: '#34D399', dimColor: 'rgba(52,211,153,0.08)', borderColor: 'rgba(52,211,153,0.35)', holdingsOnly: true  },
  { id: 'dip-buy',   label: 'Dip-Buy',    sublabel: 'Buy on weakness',  color: '#2DD4BF', dimColor: 'rgba(45,212,191,0.08)', borderColor: 'rgba(45,212,191,0.35)', holdingsOnly: true  },
  { id: 'hold',      label: 'Hold',       sublabel: 'Steady',           color: '#94A3B8', dimColor: 'rgba(148,163,184,0.08)', borderColor: 'rgba(148,163,184,0.3)', holdingsOnly: true  },
  { id: 'exit-watch',label: 'Exit Watch', sublabel: 'Considering sell', color: '#F59E0B', dimColor: 'rgba(245,158,11,0.08)', borderColor: 'rgba(245,158,11,0.35)', holdingsOnly: true  },
];

// ── Props ─────────────────────────────────────────────────────────────────────

interface Props {
  positions: Position[];      // all current portfolio positions
  watchItems: WatchItem[];
  watch: ReturnType<typeof useWatchData>;
  buckets: Record<string, HoldingBucket>;
  onSetBucket: (ticker: string, bucket: HoldingBucket | null) => void;
  onAddWatchItem: (ticker: string) => void;
  onRemoveWatchItem: (id: string) => void;
}

// ── Drag state ────────────────────────────────────────────────────────────────

interface DragState {
  ticker: string;
  sourceType: 'holding' | 'watch';
  sourceBucket: HoldingBucket | 'add-watch' | null;
  watchId?: string;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function WatchlistZone({ positions, watchItems, watch, buckets, onSetBucket, onAddWatchItem, onRemoveWatchItem }: Props) {
  const [drag, setDrag]         = useState<DragState | null>(null);
  const [overBucket, setOverBucket] = useState<string | null>(null);

  const holdingTickers = new Set(positions.map(p => p.ticker.toUpperCase()));

  // Items per bucket
  function itemsForBucket(bucketId: BucketDef['id']) {
    if (bucketId === 'add-watch') return watchItems;
    return positions.filter(p => buckets[p.ticker.toUpperCase()] === bucketId);
  }

  const totalItems = watchItems.length + Object.keys(buckets).length;

  // ── Drag handlers ───────────────────────────────────────────────────────────

  function handleDragStart(e: React.DragEvent, info: DragState) {
    e.dataTransfer.effectAllowed = 'move';
    setDrag(info);
  }

  function handleDragOver(e: React.DragEvent, targetBucket: BucketDef) {
    if (!drag) {
      // Row dragged from the holdings table: only the holdings columns take it.
      if (!e.dataTransfer.types.includes(TICKER_MIME)) return;
      if (!targetBucket.holdingsOnly) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setOverBucket(targetBucket.id);
      return;
    }
    e.preventDefault();
    // Validate constraint
    const isValid = targetBucket.holdingsOnly
      ? drag.sourceType === 'holding'
      : drag.sourceType === 'watch' || !holdingTickers.has(drag.ticker); // add-watch: new tickers only
    if (isValid || (targetBucket.id === drag.sourceBucket)) {
      e.dataTransfer.dropEffect = 'move';
      setOverBucket(targetBucket.id);
    } else {
      e.dataTransfer.dropEffect = 'none';
    }
  }

  function handleDrop(e: React.DragEvent, targetBucket: BucketDef) {
    e.preventDefault();
    setOverBucket(null);
    if (!drag) {
      const ticker = e.dataTransfer.getData(TICKER_MIME).toUpperCase();
      if (targetBucket.holdingsOnly && holdingTickers.has(ticker)) {
        onSetBucket(ticker, targetBucket.id as HoldingBucket);
      }
      return;
    }

    if (targetBucket.id === drag.sourceBucket) { setDrag(null); return; }

    if (targetBucket.id === 'add-watch') {
      // Only non-portfolio tickers can go here
      if (holdingTickers.has(drag.ticker)) { setDrag(null); return; }
      if (drag.watchId) { /* already in watch */ }
      else onAddWatchItem(drag.ticker);
    } else {
      // Holdings buckets: only existing holdings
      if (!holdingTickers.has(drag.ticker)) { setDrag(null); return; }
      if (drag.sourceType === 'watch' && drag.watchId) {
        onRemoveWatchItem(drag.watchId);
      }
      onSetBucket(drag.ticker, targetBucket.id as HoldingBucket);
    }
    setDrag(null);
  }

  function handleDragEnd() {
    setDrag(null);
    setOverBucket(null);
  }

  function handleRemove(bucketId: BucketDef['id'], ticker: string, watchId?: string) {
    if (bucketId === 'add-watch' && watchId) {
      onRemoveWatchItem(watchId);
    } else {
      onSetBucket(ticker, null);
    }
  }

  return (
    <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          Decision board
        </span>
        {totalItems > 0 && (
          <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
            {totalItems} item{totalItems !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {(watch.progress || watch.error) && (
        <div style={{ padding: '6px 16px', fontSize: '0.65rem', color: watch.error ? '#F59E0B' : 'var(--text-dim)', borderBottom: '1px solid var(--border-faint)' }}>
          {watch.error ?? `Loading watch prices: ${watch.progress!.done} of ${watch.progress!.total}`}
        </div>
      )}

      {/* Columns */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 0 }}>
        {BUCKETS.map((bucket, bi) => {
          const items = itemsForBucket(bucket.id);
          const isOver = overBucket === bucket.id;
          const canDrop = drag
            ? (bucket.holdingsOnly ? drag.sourceType === 'holding' : true)
            : bucket.holdingsOnly && overBucket === bucket.id;

          return (
            <div
              key={bucket.id}
              onDragOver={e => handleDragOver(e, bucket)}
              onDragLeave={() => setOverBucket(null)}
              onDrop={e => handleDrop(e, bucket)}
              style={{
                borderRight: bi < 4 ? '1px solid var(--border-faint)' : 'none',
                padding: '12px 10px',
                minHeight: '120px',
                background: isOver && canDrop ? bucket.dimColor : 'transparent',
                transition: 'background 0.12s',
              }}
            >
              {/* Bucket header */}
              <div style={{ marginBottom: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, color: bucket.color, letterSpacing: '-0.01em' }}>
                    {bucket.label}
                  </span>
                  {items.length > 0 && (
                    <span style={{ fontSize: '0.6rem', padding: '0 5px', borderRadius: '8px', background: bucket.dimColor, color: bucket.color, border: `1px solid ${bucket.borderColor}`, fontFamily: 'var(--font-mono)' }}>
                      {items.length}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.6rem', color: 'var(--text-dim)', letterSpacing: '0.02em' }}>
                  {bucket.sublabel}
                </div>
              </div>

              {/* Cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                {bucket.id === 'add-watch'
                  ? (items as WatchItem[]).map(w => (
                      <WatchCard
                        key={w.id}
                        ticker={w.ticker}
                        color={bucket.color}
                        dimColor={bucket.dimColor}
                        borderColor={bucket.borderColor}
                        dashed
                        detail={<WatchDetail held={holdingTickers.has(w.ticker.toUpperCase())} ticker={w.ticker.toUpperCase()} watch={watch} />}
                        onDragStart={e => handleDragStart(e, { ticker: w.ticker, sourceType: 'watch', sourceBucket: 'add-watch', watchId: w.id })}
                        onDragEnd={handleDragEnd}
                        onRemove={() => handleRemove(bucket.id, w.ticker, w.id)}
                      />
                    ))
                  : (items as Position[]).map(p => (
                      <WatchCard
                        key={p.ticker}
                        ticker={p.ticker}
                        color={bucket.color}
                        dimColor={bucket.dimColor}
                        borderColor={bucket.borderColor}
                        dashed={false}
                        onDragStart={e => handleDragStart(e, { ticker: p.ticker, sourceType: 'holding', sourceBucket: bucket.id as HoldingBucket })}
                        onDragEnd={handleDragEnd}
                        onRemove={() => handleRemove(bucket.id, p.ticker)}
                      />
                    ))
                }

                {/* Empty state */}
                {items.length === 0 && (
                  <div style={{ padding: '8px', textAlign: 'center', fontSize: '0.65rem', color: 'var(--text-dim)', opacity: drag && canDrop ? 0.8 : 0.35, border: `1px dashed ${isOver && canDrop ? bucket.borderColor : 'var(--border-faint)'}`, borderRadius: '5px', transition: 'all 0.12s' }}>
                    {drag && canDrop ? 'Drop here' : bucket.holdingsOnly ? 'Drag a holding here, or use ◈ in the table' : 'Empty'}
                  </div>
                )}
              </div>

              {/* Add Watch: inline ticker input */}
              {bucket.id === 'add-watch' && (
                <AddWatchInput
                  holdingTickers={holdingTickers}
                  full={!canAddWatch(watchItems)}
                  onAdd={ticker => onAddWatchItem(ticker)}
                  color={bucket.color}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── WatchCard ─────────────────────────────────────────────────────────────────

function WatchCard({ ticker, color, dimColor, borderColor, dashed, detail, onDragStart, onDragEnd, onRemove }: {
  ticker: string;
  color: string;
  dimColor: string;
  borderColor: string;
  dashed: boolean;
  detail?: React.ReactNode;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onRemove: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
        padding: '4px 8px',
        background: dimColor,
        border: `1px ${dashed ? 'dashed' : 'solid'} ${borderColor}`,
        borderRadius: '5px',
        cursor: 'grab',
        userSelect: 'none',
      }}
    >
      <div style={{ minWidth: 0 }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', fontWeight: 500, color }}>
          {ticker}
        </span>
        {detail}
      </div>
      {hovered && (
        <button
          onClick={e => { e.stopPropagation(); onRemove(); }}
          style={{ background: 'transparent', border: 'none', color, opacity: 0.6, cursor: 'pointer', padding: '0 2px', fontSize: '0.75rem', lineHeight: 1 }}
        >
          ×
        </button>
      )}
    </div>
  );
}

// ── WatchDetail ───────────────────────────────────────────────────────────────

const dim = { fontSize: '0.6rem', color: 'var(--text-dim)' } as const;

function WatchDetail({ ticker, held, watch }: { ticker: string; held: boolean; watch: Props['watch'] }) {
  const d = watch.data[ticker];
  const badge = (text: string) => (
    <span style={{ ...dim, marginLeft: '6px', padding: '0 4px', border: '1px solid var(--border-faint)', borderRadius: '6px' }}>{text}</span>
  );
  if (held) return badge('Held');
  const pos = d ? rangePosition(d) : null;
  return (
    <>
      {badge('Watching')}
      {d ? (
        <div style={{ marginTop: '2px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.65rem', color: 'var(--text)' }}>
            ${d.price.toFixed(2)}{' '}
            <span style={{ color: d.changePct >= 0 ? '#34D399' : '#F87171' }}>
              {d.changePct >= 0 ? '+' : ''}{d.changePct.toFixed(2)}%
            </span>
          </div>
          {d.name && <div style={{ ...dim, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</div>}
          {pos !== null && (
            <div title={`52-week range $${d.low52?.toFixed(2)} to $${d.high52?.toFixed(2)}`}>
              <div style={{ height: '3px', margin: '3px 0 1px', background: 'var(--border-faint)', borderRadius: '2px', position: 'relative' }}>
                <div style={{ position: 'absolute', left: `calc(${pos * 100}% - 2px)`, top: '-1px', width: '5px', height: '5px', borderRadius: '50%', background: '#60A5FA' }} />
              </div>
              <div style={dim}>{rangeWords(pos)}</div>
            </div>
          )}
        </div>
      ) : (
        <div style={{ ...dim, marginTop: '2px' }}>
          {watch.signInTickers.includes(ticker) ? 'Sign in for live prices' : watch.progress ? 'Loading…' : 'No price yet'}
        </div>
      )}
    </>
  );
}

// ── AddWatchInput ─────────────────────────────────────────────────────────────

function AddWatchInput({ holdingTickers, full, onAdd, color }: {
  holdingTickers: Set<string>;
  full: boolean;
  onAdd: (ticker: string) => void;
  color: string;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  function submit() {
    const t = value.trim().toUpperCase();
    if (!t || full) return;
    if (holdingTickers.has(t)) { setError(true); setTimeout(() => setError(false), 1500); return; }
    onAdd(t);
    setValue('');
  }

  return (
    <div style={{ marginTop: '8px' }}>
      <input
        ref={ref}
        value={value}
        onChange={e => { setValue(e.target.value.toUpperCase()); setError(false); }}
        onKeyDown={e => { if (e.key === 'Enter') submit(); }}
        placeholder="+ Add ticker"
        style={{
          width: '100%', boxSizing: 'border-box',
          background: 'transparent',
          border: `1px dashed ${error ? '#F87171' : 'rgba(96,165,250,0.3)'}`,
          borderRadius: '4px',
          padding: '4px 6px',
          fontSize: '0.7rem',
          color: error ? '#F87171' : color,
          fontFamily: 'var(--font-mono)',
          outline: 'none',
        }}
        title={error ? 'Already in your portfolio' : 'Type a ticker and press Enter'}
      />
      {full && <div style={{ fontSize: '0.6rem', color: '#F59E0B', marginTop: '4px' }}>Watching {WATCH_CAP} tickers is the limit. Remove one to add another.</div>}
    </div>
  );
}
