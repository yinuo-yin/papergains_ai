import type { ProfileAnswers } from '../../types';
import { pickGroups, type PickGroup } from '../../data/profileChoices';
import { isPicked, togglePick } from '../../engine/picks';
import { locale, t } from '../../i18n';

function fmtDate(ts: number): string | null {
  if (!ts) return null;
  return new Date(ts).toLocaleDateString(locale(), { month: 'short', day: 'numeric' });
}

export interface ProfileSectionProps {
  title: string;
  answers: ProfileAnswers;
  showStyle?: boolean;
  /** Offer the tap-to-pick choices above the boxes. */
  picks?: boolean;
  onChange: (patch: Partial<ProfileAnswers>) => void;
}

export function ProfileSection({ title, answers, showStyle = false, picks = false, onChange }: ProfileSectionProps) {
  const updated = fmtDate(answers.updatedAt);
  const choices = (field: PickGroup['field']) => picks && pickGroups().filter(g => g.field === field).map(g => (
    <div key={g.label} role="group" aria-label={g.label} style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
      <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>{g.label}:</span>
      {g.options.map(o => {
        const on = isPicked(answers[field], o.texts);
        const rivals = g.multi ? [] : g.options.filter(r => r !== o).flatMap(r => r.texts);
        return (
          <button key={o.label} type="button" aria-pressed={on} onClick={() => onChange({ [field]: togglePick(answers[field], o.texts, rivals) })} className="btn btn-sm"
            style={{ borderRadius: '99px', fontWeight: on ? 600 : 500, ...(on && { borderColor: 'var(--accent)', background: 'var(--accent-dim)', color: 'var(--accent)' }) }}>
            {o.label}
          </button>
        );
      })}
    </div>
  ));
  return (
    <div style={{ marginBottom: '16px', padding: '16px', background: 'var(--bg-elevated)', borderRadius: '8px', border: '1px solid var(--border-faint)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <span style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-bright)' }}>{title}</span>
        {updated && <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>{t().profile.updated(updated)}</span>}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div>
          <label className="field-label">{t().profile.boxes.goal}</label>
          {choices('goal')}
          <textarea rows={2} value={answers.goal} placeholder={t().profile.examples.goal}
            className="field"
            onChange={e => onChange({ goal: e.target.value })}
          />
        </div>
        {showStyle && (
          <div>
            <label className="field-label">{t().profile.boxes.style}</label>
            {choices('style')}
            <textarea rows={2} value={answers.style} placeholder={t().profile.examples.style}
              className="field"
              onChange={e => onChange({ style: e.target.value })}
            />
          </div>
        )}
        <div>
          <label className="field-label">{t().profile.boxes.rules}</label>
          {choices('rules')}
          <textarea rows={2} value={answers.rules} placeholder={t().profile.examples.rules}
            className="field"
            onChange={e => onChange({ rules: e.target.value })}
          />
        </div>
        <div>
          <label className="field-label">{t().profile.otherOptional}</label>
          <textarea rows={1} value={answers.other} placeholder={t().profile.examples.other}
            className="field" style={{ minHeight: '36px' }}
            onChange={e => onChange({ other: e.target.value })}
          />
        </div>
      </div>
    </div>
  );
}
