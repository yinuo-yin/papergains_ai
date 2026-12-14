import type { ReactNode } from 'react';
import { useVault } from './useVault';
import { VaultContext } from './VaultContext';
import { isCloudConfigured } from '../services/cloudVault';

/**
 * Wraps the app with the vault controller. `children` is a render function so
 * the app can be remounted (re-reading localStorage) after a restore.
 */
export function VaultRoot({ children }: { children: (dataVersion: number) => ReactNode }) {
  const vault = useVault(isCloudConfigured());
  return <VaultContext.Provider value={vault}>{children(vault.dataVersion)}</VaultContext.Provider>;
}
