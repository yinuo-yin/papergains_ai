import { useState, type ReactNode } from 'react';
import { useVault, type VaultPhase } from './useVault';
import { VaultContext } from './VaultContext';
import { VaultModal } from './VaultModal';
import { isCloudConfigured } from '../services/cloudVault';

const NEEDS_USER: VaultPhase['kind'][] = ['invite', 'setup', 'locked', 'choose', 'conflict', 'error'];

/**
 * Wraps the app with the vault controller and owns the one sync dialog. The
 * dialog opens by itself when sign-in leads to a step that needs the user
 * (passphrase, unlock, choose a copy). `children` is a render function so the
 * app can be remounted (re-reading localStorage) after a restore.
 */
export function VaultRoot({ children }: { children: (dataVersion: number) => ReactNode }) {
  const vault = useVault(isCloudConfigured());
  const [manualOpen, setManualOpen] = useState(false);
  const [dismissed, setDismissed] = useState<VaultPhase | null>(null);
  const open = manualOpen || (NEEDS_USER.includes(vault.phase.kind) && dismissed !== vault.phase);
  const close = () => { setManualOpen(false); setDismissed(vault.phase); };
  return (
    <VaultContext.Provider value={{ ...vault, showModal: () => setManualOpen(true) }}>
      {children(vault.dataVersion)}
      {open && <VaultModal onClose={close} />}
    </VaultContext.Provider>
  );
}
