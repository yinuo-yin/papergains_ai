import { useState } from 'react';
import type { Holding } from '../../types';
import { dismissReminder, loadDismissal, showReminder } from '../../engine/reminder';
import { t } from '../../i18n';

export function ProfileReminder({ member, holdings, profileBlank, onFill }: { member: boolean; holdings: Holding[]; profileBlank: boolean; onFill: () => void }) {
  const [now] = useState(Date.now);
  const [dismissal, setDismissal] = useState(loadDismissal);
  if (!showReminder({ member, holdings, profileBlank, dismissal, now })) return null;
  return (
    <div className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px 12px', padding: '10px 12px 10px 20px' }}>
      <span><strong>{t().profile.reminderTitle}</strong> {t().profile.reminderNote}</span>
      <span style={{ display: 'flex', gap: '8px' }}>
        <button onClick={onFill} className="btn btn-sm btn-primary">{t().profile.fillIn}</button>
        <button onClick={() => setDismissal(dismissReminder(Date.now()))} className="btn btn-sm">{t().profile.notNow}</button>
      </span>
    </div>
  );
}
