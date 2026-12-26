import type { Idea } from '../../../api/_ideas';
import { canAddWatch } from '../../engine/watch';
import { mixLine } from '../../engine/ideas';
import type { WatchItem } from '../../types';
import { CompanySnapshot } from '../earnings/CompanySnapshot';
import { Scorecard } from './Scorecard';
import { sectorName, t, useLanguage } from '../../i18n';

interface Props {
  idea: Idea;
  change: { label: string; before: number; after: number };
  held: boolean;
  oneAccount: boolean;
  watchItems: WatchItem[];
  finnhubKey: string | null;
  onWatch: (ticker: string) => void;
  onAsk: (ticker: string, button: HTMLElement) => void;
  onTry: (ticker: string) => void;
}

export function IdeaCard({ idea, change, held, oneAccount, watchItems, finnhubKey, onWatch, onAsk, onTry }: Props) {
  // Written in both languages at once (from v5.1.0); older sets have only the language they were asked in.
  const text = useLanguage() === 'zh' && idea.zh ? idea.zh : idea;
  const watched = watchItems.some(w => w.ticker.toUpperCase() === idea.ticker);
  const watchLabel = held ? t().ideas.youHold : watched ? t().ideas.onWatchlist : canAddWatch(watchItems) ? t().ideas.addWatch : t().ideas.watchFull;

  return (
    <article className="card" style={{ padding: '16px 20px' }}>
      <h3 style={{ margin: 0, fontSize: '16px' }}>{idea.ticker} <span style={{ fontWeight: 500 }}>· {idea.name}</span></h3>
      <div style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}>{idea.kind === 'fund' ? t().ideas.fund : sectorName(idea.sector)}</div>
      <p style={{ margin: '8px 0 4px' }}><strong>{t().ideas.why}</strong> {text.why}</p>
      <p style={{ margin: '0 0 8px' }}><strong>{text.concern ? t().ideas.concern : t().ideas.risk}</strong> {text.concern ?? text.risk}</p>
      <span className="chip" style={{ whiteSpace: 'normal' }}>{mixLine(change, oneAccount)}</span>
      {idea.kind === 'fund'
        ? <p style={{ margin: '10px 0 0', fontSize: '13px', color: 'var(--text-dim)' }}>{t().ideas.noFigures}</p>
        : idea.scorecard
          ? <Scorecard card={idea.scorecard} sector={idea.sector} />
          : <CompanySnapshot ticker={idea.ticker} finnhubKey={finnhubKey} compact />}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' }}>
        <button className="btn btn-sm" disabled={held || watched || !canAddWatch(watchItems)} onClick={() => onWatch(idea.ticker)}>{watchLabel}</button>
        <button className="btn btn-sm" onClick={e => onAsk(idea.ticker, e.currentTarget)}>{t().ideas.askBuddy}</button>
        <button className="btn btn-sm" onClick={() => onTry(idea.ticker)}>{t().ideas.tryPlayground}</button>
      </div>
    </article>
  );
}
