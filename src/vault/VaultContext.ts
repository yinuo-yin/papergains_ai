import { createContext, useContext } from 'react';
import type { VaultController } from './useVault';

export type VaultUi = VaultController & { showModal: () => void };

export const VaultContext = createContext<VaultUi | null>(null);

export function useVaultController(): VaultUi {
  const v = useContext(VaultContext);
  if (!v) throw new Error('useVaultController must be used inside <VaultRoot>');
  return v;
}
