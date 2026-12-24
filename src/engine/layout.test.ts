import { describe, it, expect } from 'vitest';
import { DEFAULT_LAYOUT, TAB_SECTIONS, parseLayout, toggleSection } from './layout';
import { en } from '../i18n/en';

describe('parseLayout', () => {
  it('uses the defaults when nothing is saved or the saved text is broken', () => {
    expect(parseLayout(null)).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout('{oops')).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout('null')).toEqual(DEFAULT_LAYOUT);
  });

  it('round-trips saved choices', () => {
    const prefs = { collapsed: [], hidden: ['board' as const], navOpen: false, accountsOpen: false };
    expect(parseLayout(JSON.stringify(prefs))).toEqual(prefs);
  });

  it('drops unknown sections and wrong types', () => {
    expect(parseLayout('{"collapsed":["signals","gone",3],"hidden":"board","navOpen":"no"}'))
      .toEqual({ ...DEFAULT_LAYOUT, collapsed: ['signals'] });
  });
});

describe('toggleSection', () => {
  it('adds, then removes, only in the named list', () => {
    const hidden = toggleSection(DEFAULT_LAYOUT, 'hidden', 'summary');
    expect(hidden).toEqual({ ...DEFAULT_LAYOUT, hidden: ['summary'] });
    expect(toggleSection(hidden, 'hidden', 'summary')).toEqual(DEFAULT_LAYOUT);
  });
});

it('every section can be reached from some tab', () => {
  expect(new Set(Object.values(TAB_SECTIONS).flat())).toEqual(new Set(Object.keys(en.sections)));
});
