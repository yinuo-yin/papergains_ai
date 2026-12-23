import type { ProfileAnswers, UserProfile } from '../../types';
import { ProfileSection } from './ProfileSection';
import { ProfileHelper } from './ProfileHelper';
import { buddyAccess } from '../../engine/buddyChat';
import { useVaultController } from '../../vault/VaultContext';
import { Modal } from '../ui/Modal';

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
    <Modal title="Investment profile" maxWidth={560} onClose={onClose}>
      <p style={{ margin: '0 0 16px', fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.5 }}>
        Helps the buddy and Ideas fit you. Everything is optional and saved as you type.
      </p>

      {member && <ProfileHelper current={profile.global ?? EMPTY} onSave={onUpdateGlobal} />}

      <ProfileSection title="About you" answers={profile.global ?? EMPTY} showStyle picks onChange={onUpdateGlobal} />

      {accounts.length > 0 && (
        <details>
          <summary style={{ cursor: 'pointer', fontSize: '14px', fontWeight: 600, marginBottom: '12px' }}>Different for one account? (optional)</summary>
          {accounts.map(acct => (
            <ProfileSection key={acct} title={acct} answers={profile.accounts[acct] ?? EMPTY} onChange={patch => onUpdateAccount(acct, patch)} />
          ))}
        </details>
      )}

      <p style={{ marginTop: '8px', fontSize: '13px', color: 'var(--text-dim)' }}>
        Saved in this browser, and in your encrypted cloud copy if sync is on. Removing accounts doesn't clear it.
      </p>
    </Modal>
  );
}
