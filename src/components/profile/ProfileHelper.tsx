import { useRef, useState } from 'react';
import type { ProfileAnswers } from '../../types';
import { ANSWER_KEYS, DRAFT_KEYS, MAX_ANSWER, type DraftAnswers, type ProfileDraft } from '../../../api/_profileDraft';
import { DRAFT_NOTICE, DRAFT_QUESTIONS } from '../../data/profileChoices';
import { DraftError, fetchDraft, giveDraftConsent, hasDraftConsent } from '../../services/profileDraft';

const BOX_LABELS: Record<keyof ProfileDraft, string> = {
  goal: 'Goal & time horizon', style: 'Investing style & risk tolerance', rules: 'Rules & limits', other: 'Anything else',
};
const NO_ANSWERS = Object.fromEntries(ANSWER_KEYS.map(k => [k, ''])) as DraftAnswers;
const PANEL: React.CSSProperties = { marginBottom: '16px', padding: '16px', border: '1px solid var(--border)', borderRadius: '8px' };
const NOTE: React.CSSProperties = { margin: '0 0 12px', fontSize: '14px', lineHeight: 1.6 };

/** Four questions, then an editable draft. The profile changes only on Save; nothing here is stored. */
export function ProfileHelper({ current, onSave }: { current: ProfileAnswers; onSave: (patch: Partial<ProfileAnswers>) => void }) {
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState(hasDraftConsent);
  const [answers, setAnswers] = useState(NO_ANSWERS);
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cancel moves this on, so a draft that arrives afterwards is dropped.
  const request = useRef(0);

  const close = () => { request.current++; setSending(false); setOpen(false); setAnswers(NO_ANSWERS); setDraft(null); setError(null); };

  async function send() {
    const id = ++request.current;
    const current = () => id === request.current;
    setSending(true);
    setError(null);
    try {
      const next = await fetchDraft(answers);
      if (current()) setDraft(next);
    } catch (e) {
      if (current()) setError(e instanceof DraftError ? e.message : new DraftError('unavailable').message);
    } finally {
      if (current()) setSending(false);
    }
  }

  function save(boxes: ProfileDraft) {
    // An empty draft box leaves what you already have.
    onSave(Object.fromEntries(DRAFT_KEYS.filter(k => boxes[k].trim()).map(k => [k, boxes[k].trim()])));
    close();
  }

  if (!open) return <button onClick={() => setOpen(true)} className="btn" style={{ marginBottom: '16px' }}>Help me fill this out</button>;

  if (!consent) {
    return (
      <div style={PANEL}>
        <p style={NOTE}>{DRAFT_NOTICE}</p>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button onClick={close} className="btn">Cancel</button>
          <button onClick={() => { giveDraftConsent(); setConsent(true); }} className="btn btn-primary">I understand</button>
        </div>
      </div>
    );
  }

  if (draft) {
    return (
      <div style={PANEL}>
        <p style={NOTE}>Edit anything, then save. Nothing changes until you do.</p>
        {DRAFT_KEYS.map(k => (
          <label key={k} style={{ display: 'block', marginBottom: '10px' }}>
            <span className="field-label">{BOX_LABELS[k]}</span>
            <textarea rows={2} value={draft[k]} onChange={e => setDraft({ ...draft, [k]: e.target.value })} className="field" />
            {draft[k].trim() && current[k].trim() && draft[k].trim() !== current[k].trim() && (
              <span style={{ display: 'block', fontSize: '13px', color: 'var(--warn)' }}>Replaces your current text.</span>
            )}
          </label>
        ))}
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button onClick={close} className="btn">Cancel</button>
          <button onClick={() => save(draft)} disabled={!DRAFT_KEYS.some(k => draft[k].trim())} className="btn btn-primary">Save</button>
        </div>
      </div>
    );
  }

  return (
    <div style={PANEL}>
      <p style={{ ...NOTE, color: 'var(--text-dim)', fontSize: '13px' }}>Answer what you like. Leave out names, account numbers and dollar amounts.</p>
      {DRAFT_QUESTIONS.map(q => (
        <label key={q.key} style={{ display: 'block', marginBottom: '10px' }}>
          <span className="field-label">{q.label}</span>
          <textarea rows={2} maxLength={MAX_ANSWER} value={answers[q.key]} onChange={e => setAnswers({ ...answers, [q.key]: e.target.value })} className="field" />
        </label>
      ))}
      {sending && <p role="status" style={NOTE}>Writing a draft…</p>}
      {error && <p role="alert" style={{ ...NOTE, color: 'var(--loss)' }}>{error}</p>}
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <button onClick={close} className="btn">Cancel</button>
        <button onClick={() => void send()} disabled={sending || !ANSWER_KEYS.some(k => answers[k].trim())} className="btn btn-primary">Write a draft</button>
      </div>
    </div>
  );
}
