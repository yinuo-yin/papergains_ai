import { createContext, useContext } from 'react';
import type { VaultController } from './useVault';

export const VaultContext = createContext<VaultController | null>(null);

export function useVaultController(): VaultController {
  const v = useContext(VaultContext);
  if (!v) throw new Error('useVaultController must be used inside <VaultRoot>');
  return v;
}
