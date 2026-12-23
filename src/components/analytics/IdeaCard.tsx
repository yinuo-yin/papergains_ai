import type { Idea } from '../../../api/_ideas';
import { canAddWatch } from '../../engine/watch';
import type { WatchItem } from '../../types';
import { CompanySnapshot } from '../earnings/CompanySnapshot';

interface Props {
  idea: Idea;
  change: { label: string; before: number; after: number };
  held: boolean;
  watchItems: WatchItem[];
  finnhubKey: string | null;
  onWatch: (ticker: string) => void;
  onAsk: (ticker: string, button: HTMLElement) => void;
}

const pct = (v: number) => `${v.toFixed(0)}%`;

export function IdeaCard({ idea, change, held, watchItems, finnhubKey, onWatch, onAsk }: Props) {
  const watched = watchItems.some(w => w.ticker.toUpperCase() === idea.ticker);
  const watchLabel = held ? 'You hold this' : watched ? 'On your watchlist' : canAddWatch(watchItems) ? 'Add to watchlist' : 'Watchlist is full';

  return (
    <article className="card" style={{ padding: '16px 20px' }}>
      <h3 style={{ margin: 0, fontSize: '16px' }}>{idea.ticker} <span style={{ fontWeight: 500 }}>· {idea.name}</span></h3>
      <div style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}>{idea.kind === 'fund' ? 'Broad fund' : idea.sector}</div>
      <p style={{ margin: '8px 0 4px' }}><strong>Why it fits:</strong> {idea.why}</p>
      <p style={{ margin: '0 0 8px' }}><strong>Main risk:</strong> {idea.risk}</p>
      <span className="chip" style={{ whiteSpace: 'normal' }}>{change.label} {pct(change.before)} → {pct(change.after)} if the chosen cash went into this one</span>
      {idea.kind === 'fund'
        ? <p style={{ margin: '10px 0 0', fontSize: '13px', color: 'var(--text-dim)' }}>Funds do not report growth, margins or valuation.</p>
        : <CompanySnapshot ticker={idea.ticker} finnhubKey={finnhubKey} compact />}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' }}>
        <button className="btn btn-sm" disabled={held || watched || !canAddWatch(watchItems)} onClick={() => onWatch(idea.ticker)}>{watchLabel}</button>
        <button className="btn btn-sm" onClick={e => onAsk(idea.ticker, e.currentTarget)}>Ask the buddy</button>
      </div>
    </article>
  );
}
