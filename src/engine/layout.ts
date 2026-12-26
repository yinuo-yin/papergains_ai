/** Which sections and menus are open or hidden. A device-only preference: it holds no portfolio data. */
import { en, type Messages } from '../i18n/en';

export type TabId = 'portfolio' | 'earnings' | 'analytics' | 'playground';

export type SectionId = keyof Messages['sections'];

export const TAB_SECTIONS: Record<TabId, SectionId[]> = {
  portfolio: ['summary', 'standout', 'holdings', 'board', 'recent'],
  earnings: ['summary', 'earnings', 'earnings-watching'],
  analytics: ['summary', 'concentration', 'signals', 'signals-watching'],
  playground: [],
};

export interface LayoutPrefs {
  collapsed: SectionId[];
  hidden: SectionId[];
  navOpen: boolean;
  accountsOpen: boolean;
}

export const DEFAULT_LAYOUT: LayoutPrefs = { collapsed: ['recent'], hidden: [], navOpen: true, accountsOpen: true };

const sectionIds = (value: unknown): SectionId[] | null =>
  Array.isArray(value) ? value.filter((id): id is SectionId => typeof id === 'string' && Object.hasOwn(en.sections, id)) : null;

/** Reads saved preferences, falling back to the default for anything missing or unknown. */
export function parseLayout(raw: string | null): LayoutPrefs {
  try {
    const saved = JSON.parse(raw ?? '{}') as Record<string, unknown>;
    return {
      collapsed: sectionIds(saved.collapsed) ?? DEFAULT_LAYOUT.collapsed,
      hidden: sectionIds(saved.hidden) ?? DEFAULT_LAYOUT.hidden,
      navOpen: typeof saved.navOpen === 'boolean' ? saved.navOpen : DEFAULT_LAYOUT.navOpen,
      accountsOpen: typeof saved.accountsOpen === 'boolean' ? saved.accountsOpen : DEFAULT_LAYOUT.accountsOpen,
    };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export function toggleSection(prefs: LayoutPrefs, list: 'collapsed' | 'hidden', id: SectionId): LayoutPrefs {
  const current = prefs[list];
  return { ...prefs, [list]: current.includes(id) ? current.filter(x => x !== id) : [...current, id] };
}
