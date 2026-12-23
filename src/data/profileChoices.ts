// The profile's tap-to-pick choices; their wording is in the dictionaries.
import { SECTORS } from '../engine/health';
import { DICTIONARIES, getLanguage, type Language, type Messages } from '../i18n';

export interface PickGroup {
  field: 'goal' | 'style' | 'rules';
  label: string;
  /** False: picking one replaces another from the same group. */
  multi?: boolean;
  /** `texts` is the sentence in the chosen language first, then in the other, so earlier picks still show. */
  options: { label: string; texts: [string, string] }[];
}

const GROUPS = [
  { id: 'purpose', field: 'goal' },
  { id: 'horizon', field: 'goal' },
  { id: 'income', field: 'goal' },
  { id: 'risk', field: 'style' },
  { id: 'experience', field: 'style' },
  { id: 'avoid', field: 'rules', multi: true },
  { id: 'limits', field: 'rules', multi: true },
] as const;

function options(words: Messages, id: typeof GROUPS[number]['id']): { label: string; text: string }[] {
  if (id !== 'avoid') return words.picks[id].options;
  const sectors: Record<string, string> = words.sectors;
  return [
    ...SECTORS.map(s => ({ label: sectors[s], text: words.picks.avoidSector(sectors[s]) })),
    ...words.picks.avoid.options,
  ];
}

export function pickGroups(): PickGroup[] {
  const language = getLanguage();
  const other: Language = language === 'en' ? 'zh' : 'en';
  return GROUPS.map(g => {
    const translated = options(DICTIONARIES[other], g.id);
    return {
      field: g.field,
      label: DICTIONARIES[language].picks[g.id].label,
      multi: 'multi' in g,
      options: options(DICTIONARIES[language], g.id).map((o, i) => ({ label: o.label, texts: [o.text, translated[i].text] })),
    };
  });
}
