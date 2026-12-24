import type { ProfileAnswers, UserProfile } from '../../types';
import { ProfileSection } from './ProfileSection';
import { ProfileHelper } from './ProfileHelper';
import { buddyAccess } from '../../engine/buddyChat';
import { useVaultController } from '../../vault/VaultContext';
import { Modal } from '../ui/Modal';
import { t } from '../../i18n';

interface Props {
  profile: UserProfile;
  accounts: string[];
  onUpdateGlobal: (patch: Partial<ProfileAnswers>) => void;
  onUpdateAccount: (account: string, patch: Partial<ProfileAnswers>) => void;
  onClose: () => void;
}

const EMPTY: ProfileAnswers = { goal: '', style: '', rules: '', other: '', updatedAt: 0 };

export function ProfileModal({ profile, accounts, onUpdateGlobal, onUpdateAccount, onClose }: Props) {
  const member = buddyAccess(useVaultController().phase.kind) === 'member';
  return (
    <Modal title={t().nav.profile} maxWidth={560} onClose={onClose}>
      <p style={{ margin: '0 0 16px', fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.5 }}>
        {t().profile.intro}
      </p>

      {member && <ProfileHelper current={profile.global ?? EMPTY} onSave={onUpdateGlobal} />}

      <ProfileSection title={t().profile.aboutYou} answers={profile.global ?? EMPTY} showStyle picks onChange={onUpdateGlobal} />

      {accounts.length > 0 && (
        <details>
          <summary style={{ cursor: 'pointer', fontSize: '14px', fontWeight: 600, marginBottom: '12px' }}>{t().profile.perAccount}</summary>
          {accounts.map(acct => (
            <ProfileSection key={acct} title={acct} answers={profile.accounts[acct] ?? EMPTY} onChange={patch => onUpdateAccount(acct, patch)} />
          ))}
        </details>
      )}

      <p style={{ marginTop: '8px', fontSize: '13px', color: 'var(--text-dim)' }}>
        {t().profile.saved}
      </p>
    </Modal>
  );
}
