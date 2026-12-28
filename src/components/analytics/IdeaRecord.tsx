import { useEffect, useReducer, useState } from 'react';
import type { BuddyAccess } from '../../engine/buddyChat';
import { compare, summarizeRecord, type LogEntry } from '../../engine/ideaRecord';
import { BENCHMARK } from '../../engine/playground';
import { updateIdeaPrices } from '../../services/ideaRecord';
import { fillIdeaLog, loadIdeaLog, loadIdeaPrices, type SavedPrices } from '../../storage/ideaRecordStorage';
import { t, usd } from '../../i18n';

interface Props {
  demo: boolean;
  access: BuddyAccess;
}

const FIRST = 3;
const DIM: React.CSSProperties = { margin: 0, fontSize: '13px', color: 'var(--text-dim)' };
const ROW: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '4px 16px', padding: '8px 0', borderTop: '1px solid var(--border-faint)' };

const percent = (v: number) => {
  const shown = Math.round(v * 10) / 10;
  return `${shown > 0 ? '+' : ''}${(shown || 0).toFixed(1)}%`;
};
const tone = (diff: number) => (diff > 0 ? 'var(--gain)' : diff < 0 ? 'var(--loss)' : 'var(--text-dim)');

function Row({ entry, row, loading, noPrice }: { entry: LogEntry; row: SavedPrices[string] | null; loading: boolean; noPrice: string }) {
  const words = t().ideaRecord;
  const benchmark = entry.ticker === BENCHMARK;
  const result = row && compare(row);

  return (
    <li style={ROW}>
      <div style={{ flex: '1 1 280px', minWidth: 0 }}>
        <strong>{entry.ticker}</strong> · {entry.name}
        <div style={DIM}>{words.shown(entry.date)}</div>
        {row && <div style={DIM}>{words.prices(usd(row.then), usd(row.now), row.asOf)}</div>}
      </div>
      <div style={{ fontSize: '13px' }}>
        {!result ? <span style={{ color: loading ? 'var(--text-dim)' : 'var(--loss)' }}>{loading ? t().common.loading : noPrice}</span>
          : result.early ? <span style={{ color: 'var(--text-dim)' }}>{words.early}</span>
          : benchmark ? <div>{entry.ticker} {percent(result.change)}</div>
          : (
            <>
              <div>{entry.ticker} {percent(result.change)} · {BENCHMARK} {percent(result.voo)}</div>
              <strong style={{ color: tone(result.diff) }}>{words.against(result.diff)}</strong>
            </>
          )}
        {benchmark && <div><span className="chip">{words.benchmark}</span></div>}
      </div>
    </li>
  );
}

/** Every idea ever shown, against VOO since that day. */
export function IdeaRecord({ demo, access }: Props) {
  const member = access === 'member';
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [showAll, setShowAll] = useState(false);
  const [loaded, setLoaded] = useState({ wanted: '', outdated: false });

  // Members only: their vault is open by then, so filling in cannot look like a difference from the cloud.
  useEffect(() => { if (member && fillIdeaLog(demo)) rerender(); }, [member, demo]);

  const log = loadIdeaLog();
  const visible = !demo && (member || log.length > 0);
  // Signing in loads again, as prices are refused without it.
  const wanted = visible && log.length ? `${member}|${log.map(e => `${e.ticker}:${e.date}`).join()}` : '';
  useEffect(() => {
    // A slower, earlier load must not mark the panel as still loading the current list.
    let current = true;
    if (wanted) void updateIdeaPrices(loadIdeaLog()).then(outdated => { if (current) setLoaded({ wanted, outdated }); });
    return () => { current = false; };
  }, [wanted]);

  if (!visible) return null;

  const words = t().ideaRecord;
  const loading = wanted !== loaded.wanted;
  const { rows, counted, beat, average, missing } = summarizeRecord(log, loadIdeaPrices());

  // Prices are refused to anyone but a member, unless this copy has no sign-in at all.
  const noPrice = access === 'member' || access === 'off' ? words.noPrice : words.priceLocked[access];

  return (
    <section id="idea-record" className="card" style={{ padding: '16px 20px', scrollMarginTop: '12px' }}>
      <h2 style={{ margin: '0 0 8px', fontSize: '16px' }}>{words.title}</h2>
      {log.length === 0 ? <p style={{ margin: 0 }}>{words.empty}</p> : (
        <>
          <p role="status" style={{ margin: '0 0 8px', fontWeight: 700 }}>
            {counted ? words.summary(beat, counted, average) : loading ? t().common.loading : words.nothingYet}
          </p>
          {!loading && missing > 0 && <p style={{ ...DIM, color: 'var(--loss)', marginBottom: '8px' }}>{words.leftOut(missing)}</p>}
          {!loading && loaded.outdated && <p role="alert" style={{ ...DIM, color: 'var(--loss)', marginBottom: '8px' }}>{words.outdated}</p>}
          <ul aria-label={words.title} style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {(showAll ? rows : rows.slice(0, FIRST)).map(r => (
              <Row key={r.entry.ticker} entry={r.entry} row={r.row} loading={loading} noPrice={noPrice} />
            ))}
          </ul>
          {rows.length > FIRST && (
            <button className="btn btn-sm" aria-expanded={showAll} onClick={() => setShowAll(v => !v)}>
              {showAll ? words.showFewer : words.showAll(rows.length)}
            </button>
          )}
        </>
      )}
      <ul style={{ ...DIM, margin: '12px 0 0', paddingLeft: '1.2em', listStyle: 'disc' }}>
        {words.about.map(line => <li key={line}>{line}</li>)}
      </ul>
    </section>
  );
}
