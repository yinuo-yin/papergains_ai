import App from './App';
import { useLanguage } from './i18n';
import { VaultRoot } from './vault/VaultRoot';

/** Re-renders everything on a language change, without remounting, so open windows and the chat stay. */
export function Root() {
  useLanguage();
  // VaultRoot remounts App (key) after a restore so every hook re-reads storage
  return <VaultRoot>{dataVersion => <App key={dataVersion} />}</VaultRoot>;
}
