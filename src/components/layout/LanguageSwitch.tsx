import { getLanguage, setLanguage, t, type Language } from '../../i18n';

/** Each name is written in its own language, so it can be found from either. */
const NAMES: Record<Language, string> = { en: 'English', zh: '中文' };

export function LanguageSwitch() {
  return (
    <div role="group" aria-label={`${t().language.label}`} className="segmented" style={{ marginBottom: '20px', border: '1px solid var(--border)' }}>
      {(Object.keys(NAMES) as Language[]).map(l => (
        <button key={l} lang={l === 'zh' ? 'zh-CN' : 'en'} aria-pressed={getLanguage() === l} onClick={() => setLanguage(l)} style={{ minWidth: '96px' }}>{NAMES[l]}</button>
      ))}
    </div>
  );
}
