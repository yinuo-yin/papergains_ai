import { useRef, useState } from 'react';
import { entryDay, isTradeDate, MIN_TRADE_DATE, type ActivityEntry } from '../../engine/activity';
import { localISODate } from '../../engine/earnings';
import type { UndoResult } from '../../hooks/usePortfolio';
import { NARROW, useMediaQuery } from '../../hooks/useMediaQuery';
import { Section } from '../ui/Section';
import { getLanguage, locale, t, type Text } from '../../i18n';

interface Props {
  entries: ActivityEntry[];
  undoText: string | null;
  onUndo: () => UndoResult;
  onSetDate: (entry: ActivityEntry, date: string) => void;
}

function EntryDate({ entry, onSetDate }: { entry: ActivityEntry; onSetDate: Props['onSetDate'] }) {
  // null while not editing.
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const shown = entryDay(entry).toLocaleDateString(getLanguage() === 'zh' ? locale() : undefined);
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
        aria-label={t().recent.changeDate(shown, entry.text)}
        title={t().recent.changeDateTitle}
        className="link-btn"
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
      <input autoFocus type="date" aria-label={t().recent.date} value={draft} min={MIN_TRADE_DATE} max={localISODate()} onChange={e => setDraft(e.target.value)} className="field" style={{ width: 'auto', minHeight: '32px', padding: '3px 8px' }} />
      <button type="submit" className="btn btn-sm">{t().common.save}</button>
      <button type="button" onClick={close} className="btn btn-sm">{t().common.cancel}</button>
      {invalid && <span role="alert" style={{ color: 'var(--loss)' }}>{t().recent.badDate}</span>}
    </form>
  );
}

export function RecentChanges({ entries, undoText, onUndo, onSetDate }: Props) {
  // Tied to the log it was shown for, so any later log change (a new entry or an undo) hides it.
  const [blocked, setBlocked] = useState<{ message: Text; log: ActivityEntry[] } | null>(null);

  const narrow = useMediaQuery(NARROW);

  function undo() {
    const result = onUndo();
    setBlocked(result.ok ? null : { message: result.message, log: entries });
  }

  return (
    <Section
      id="recent"
      meta={entries.length > 0 && t().recent.entries(entries.length)}
      actions={undoText && <button onClick={undo} title={t().recent.undoTitle(undoText)} className="btn btn-sm">{t().recent.undo}</button>}
    >
      {narrow && undoText && <p style={{ margin: 0, padding: '0 20px 10px', fontSize: '13px', color: 'var(--text-dim)' }}>{t().recent.willReverse(undoText)}</p>}
      {blocked?.log === entries && (
        <p style={{ margin: 0, padding: '10px 20px', fontSize: '13px', color: 'var(--loss)' }}>{blocked.message()}</p>
      )}
      {entries.length === 0 ? (
        <p style={{ margin: 0, padding: '4px 20px 20px', fontSize: '14px', color: 'var(--text-dim)' }}>
          {t().recent.empty}
        </p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: '320px', overflowY: 'auto' }}>
          {entries.map(e => (
            <li key={e.at + e.text} style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', padding: '10px 20px', borderTop: '1px solid var(--border-faint)', fontSize: '14px', color: 'var(--text)' }}>
              <EntryDate entry={e} onSetDate={onSetDate} />
              <span>{e.text}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
