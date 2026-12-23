import { useRef, useState } from 'react';
import { entryDay, isTradeDate, MIN_TRADE_DATE, type ActivityEntry } from '../../engine/activity';
import { localISODate } from '../../engine/earnings';
import type { UndoResult } from '../../hooks/usePortfolio';
import { INPUT } from './formStyles';

interface Props {
  entries: ActivityEntry[];
  undoText: string | null;
  onUndo: () => UndoResult;
  onSetDate: (entry: ActivityEntry, date: string) => void;
}

const SMALL_BUTTON = { whiteSpace: 'nowrap', flexShrink: 0, background: 'transparent', border: '1px solid var(--border)', borderRadius: '6px', padding: '3px 10px', fontSize: '0.72rem', color: 'var(--text)', cursor: 'pointer' };

function EntryDate({ entry, onSetDate }: { entry: ActivityEntry; onSetDate: Props['onSetDate'] }) {
  // null while not editing.
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const shown = entryDay(entry).toLocaleDateString();
  // Set on close so the date button takes focus back when it renders again.
  const refocus = useRef(false);

  function close() {
    refocus.current = true;
    setDraft(null);
  }

  if (draft === null) {
    return (
      <button
        ref={el => { if (el && refocus.current) { refocus.current = false; el.focus(); } }}
        onClick={() => { setDraft(localISODate(entryDay(entry))); setInvalid(false); }}
        aria-label={`Change date ${shown} of: ${entry.text}`}
        title="Change date"
        style={{ background: 'transparent', border: 'none', padding: 0, font: 'inherit', fontFamily: 'var(--font-mono)', color: 'var(--text-dim)', textDecoration: 'underline dotted', cursor: 'pointer', flexShrink: 0 }}
      >
        {shown}
      </button>
    );
  }

  return (
    <form
      noValidate
      onSubmit={e => {
        e.preventDefault();
        if (!isTradeDate(draft)) { setInvalid(true); return; }
        onSetDate(entry, draft);
        close();
      }}
      onKeyDown={e => { if (e.key === 'Escape') close(); }}
      style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}
    >
      <input autoFocus type="date" aria-label="Date" value={draft} min={MIN_TRADE_DATE} max={localISODate()} onChange={e => setDraft(e.target.value)} style={{ ...INPUT, width: 'auto', padding: '3px 6px', fontSize: '0.8rem' }} />
      <button type="submit" style={SMALL_BUTTON}>Save</button>
      <button type="button" onClick={close} style={SMALL_BUTTON}>Cancel</button>
      {invalid && <span role="alert" style={{ color: 'var(--loss)' }}>Pick a date from 1970 to today.</span>}
    </form>
  );
}

export function RecentChanges({ entries, undoText, onUndo, onSetDate }: Props) {
  // Tied to the log it was shown for, so any later log change (a new entry or an undo) hides it.
  const [blocked, setBlocked] = useState<{ message: string; log: ActivityEntry[] } | null>(null);

  function undo() {
    const result = onUndo();
    setBlocked(result.ok ? null : { message: result.message, log: entries });
  }

  return (
    <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden' }}>
      <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px 12px' }}>
        <span style={{ fontSize: '0.65rem', color: 'var(--text-dim)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>Recent changes</span>
        {undoText && (
          <button
            onClick={undo}
            title={`Undo: ${undoText}`}
            style={SMALL_BUTTON}
          >
            Undo last change
          </button>
        )}
      </div>
      {blocked?.log === entries && (
        <p style={{ margin: 0, padding: '10px 16px', fontSize: '0.78rem', color: 'var(--loss)' }}>{blocked.message}</p>
      )}
      {entries.length === 0 ? (
        <p style={{ margin: 0, padding: '14px 16px', fontSize: '0.8rem', color: 'var(--text-dim)' }}>
          Trades, edits, removals, renames and imports show up here.
        </p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: '260px', overflowY: 'auto' }}>
          {entries.map(e => (
            <li key={e.at + e.text} style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', padding: '8px 16px', borderTop: '1px solid var(--border)', fontSize: '0.8rem', color: 'var(--text)' }}>
              <EntryDate entry={e} onSetDate={onSetDate} />
              <span>{e.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
