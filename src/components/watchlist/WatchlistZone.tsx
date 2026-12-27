import { useState } from 'react';
import type { Position, WatchItem, HoldingBucket } from '../../types';
import type { useWatchData } from '../../hooks/useWatchData';
import type { BoardDrag } from '../../hooks/useBoardDrag';
import { WATCH_CAP, canAddWatch, canDropOnBoard, rangePosition, rangeWords, watchRefusal, type BoardDragItem, type BoardZone } from '../../engine/watch';
import { NARROW, useMediaQuery } from '../../hooks/useMediaQuery';
import { Tooltip } from '../ui/Tooltip';
import { Icon } from '../ui/Icon';
import { decisions } from './decisions';
import { t } from '../../i18n';

const zones = (): { id: BoardZone; label: string; hint: string; color: string; background: string }[] => [
  ...decisions(),
  { id: 'add-watch', label: t().board.watching, hint: t().board.newTickers, color: 'var(--watch)', background: 'var(--watch-dim)' },
];

interface Props {
  positions: Position[];      // all current portfolio positions
  markable: Set<string>;      // tickers a decision can be set on
  watchItems: WatchItem[];
  watch: ReturnType<typeof useWatchData>;
  buckets: Record<string, HoldingBucket>;
  drag: BoardDrag | null;
  onDragStart: (e: React.PointerEvent, item: BoardDragItem) => void;
  onSetBucket: (ticker: string, bucket: HoldingBucket | null) => void;
  onAddWatchItem: (ticker: string) => void;
  onRemoveWatchItem: (id: string) => void;
}

/** The decision board: stacked in the side panel, side by side where there is more room. */
export function WatchlistZone({ positions, markable, watchItems, watch, buckets, drag, onDragStart, onSetBucket, onAddWatchItem, onRemoveWatchItem }: Props) {
  // Without a mouse (or with holdings shown as cards) nothing can be dragged.
  const tapOnly = useMediaQuery(`(hover: none), ${NARROW}`);
  const holdingTickers = new Set(positions.map(p => p.ticker.toUpperCase()));

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(210px, 100%), 1fr))', gap: '8px' }}>
      {(watch.progress || watch.error) && (
        <p style={{ gridColumn: '1 / -1', margin: 0, fontSize: '12.5px', color: watch.error ? 'var(--warn)' : 'var(--text-dim)' }}>
          {watch.error ?? t().board.watchProgress(watch.progress!.done, watch.progress!.total)}
        </p>
      )}
      {zones().map(zone => {
        const cards = zone.id === 'add-watch'
          ? watchItems.map(w => ({ key: w.id, ticker: w.ticker, remove: () => onRemoveWatchItem(w.id) }))
          : positions.filter(p => buckets[p.ticker.toUpperCase()] === zone.id)
              .map(p => ({ key: p.ticker, ticker: p.ticker, remove: () => onSetBucket(p.ticker, null) }));
        const accepts = drag !== null && canDropOnBoard(drag.item, zone.id, markable);
        const over = drag?.over === zone.id;
        return (
          <section
            key={zone.id}
            data-zone={zone.id}
            aria-label={zone.label}
            style={{
              minWidth: 0, padding: '10px 12px', borderRadius: '12px',
              border: `1.5px ${over ? 'solid' : 'dashed'} ${accepts ? zone.color : 'var(--border-strong)'}`,
              background: over ? zone.background : 'transparent',
              opacity: drag && !accepts ? 0.55 : 1,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '14px', color: zone.color }}>{zone.label}</strong>
              <span style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}>{zone.hint}{cards.length > 0 && ` · ${cards.length}`}</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
              {cards.map(card => (
                <div
                  key={card.key}
                  onPointerDown={e => onDragStart(e, { ticker: card.ticker, from: zone.id })}
                  style={{ flex: zone.id === 'add-watch' ? '1 1 100%' : undefined, minWidth: 0, padding: '0 2px 0 10px', borderRadius: '8px', background: zone.background, cursor: 'grab', userSelect: 'none' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minHeight: '30px' }}>
                    <strong style={{ fontSize: '13px', color: zone.color }}>{card.ticker}</strong>
                    {zone.id === 'add-watch' && holdingTickers.has(card.ticker.toUpperCase()) && <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>{t().board.held}</span>}
                    <button onClick={card.remove} aria-label={t().board.removeFrom(card.ticker, zone.label)} className="icon-btn" style={{ minWidth: '28px', minHeight: '28px', marginLeft: 'auto', color: zone.color }}><Icon name="close" size={12} /></button>
                  </div>
                  {zone.id === 'add-watch' && !holdingTickers.has(card.ticker.toUpperCase()) && <WatchDetail ticker={card.ticker.toUpperCase()} watch={watch} />}
                </div>
              ))}
              {cards.length === 0 && (
                <span style={{ fontSize: '12.5px', color: 'var(--text-dim)', lineHeight: '30px' }}>
                  {zone.id === 'add-watch' ? t().board.nothing : tapOnly ? t().board.tap : t().board.drop}
                </span>
              )}
            </div>
            {zone.id === 'add-watch' && <AddWatchInput holdingTickers={holdingTickers} items={watchItems} full={!canAddWatch(watchItems)} onAdd={onAddWatchItem} />}
          </section>
        );
      })}
    </div>
  );
}

/** Watch price, today's move and where it sits in its 52-week range. */
function WatchDetail({ ticker, watch }: { ticker: string; watch: Props['watch'] }) {
  const d = watch.data[ticker];
  if (!d) {
    return (
      <p style={{ margin: 0, paddingBottom: '8px', fontSize: '12.5px', color: 'var(--text-dim)' }}>
        {watch.signInTickers.includes(ticker) ? t().board.signIn : watch.progress ? t().common.loading : t().board.noPrice}
      </p>
    );
  }
  const pos = rangePosition(d);
  return (
    <div style={{ padding: '0 8px 8px 0', fontSize: '12.5px', color: 'var(--text-dim)' }}>
      <span style={{ color: 'var(--text-bright)', fontWeight: 600 }}>${d.price.toFixed(2)}</span>{' '}
      <span style={{ color: d.changePct >= 0 ? 'var(--gain)' : 'var(--loss)', fontWeight: 600 }}>{d.changePct >= 0 ? '+' : ''}{d.changePct.toFixed(2)}%</span>
      {d.name && <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</div>}
      {pos !== null && (
        <Tooltip block text={t().board.range(`$${d.low52?.toFixed(2)}`, `$${d.high52?.toFixed(2)}`)}>
          <div style={{ position: 'relative', height: '4px', margin: '6px 0 4px', borderRadius: '2px', background: 'var(--border-strong)' }}>
            <div style={{ position: 'absolute', left: `calc(${pos * 100}% - 4px)`, top: '-2px', width: '8px', height: '8px', borderRadius: '50%', background: 'var(--watch)' }} />
          </div>
          {rangeWords(pos)}
        </Tooltip>
      )}
    </div>
  );
}

function AddWatchInput({ holdingTickers, items, full, onAdd }: {
  holdingTickers: Set<string>;
  items: WatchItem[];
  full: boolean;
  onAdd: (ticker: string) => void;
}) {
  const [value, setValue] = useState('');
  const [refused, setRefused] = useState<ReturnType<typeof watchRefusal>>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = value.trim().toUpperCase();
    if (!t || full) return;
    const why = watchRefusal(t, holdingTickers, items);
    if (why) { setRefused(why); return; }
    onAdd(t);
    setValue('');
  }

  return (
    <form onSubmit={submit} style={{ marginTop: '8px' }}>
      <div style={{ display: 'flex', gap: '6px' }}>
        <input
          className="field"
          aria-label={t().board.tickerToWatch}
          placeholder={t().board.addTicker}
          value={value}
          onChange={e => { setValue(e.target.value.toUpperCase()); setRefused(null); }}
          style={{ minWidth: 0, minHeight: '34px', padding: '4px 10px', fontSize: '13px' }}
        />
        <button type="submit" className="btn btn-sm" disabled={full || !value.trim()} style={{ minHeight: '34px', whiteSpace: 'nowrap' }}>{t().board.watch}</button>
      </div>
      {refused && <p role="alert" style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--loss)' }}>{{ bad: t().errors.badTicker, held: t().board.alreadyHeld, watched: t().board.alreadyWatched }[refused]}</p>}
      {full && <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--warn)' }}>{t().board.full(WATCH_CAP)}</p>}
    </form>
  );
}
