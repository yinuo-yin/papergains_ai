import { describe, it, expect, vi } from 'vitest';
import { loadActivity } from './activityStorage';
import { collectBundle, serializeBundle, parseBundle, applyBundle, clearLocalData, bundleIsEmpty, summarizeBundle, comparableForm, reconcile, settleCleared, clearPersonalMarks, clearCaches, applyChoice, CLEARED_KEY } from './vaultBundle';

function memStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    map: m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
  };
}

const portfolio = JSON.stringify({ userId: 'me', holdings: [{ account: 'Z1', ticker: 'AAPL' }, { account: 'Z2', ticker: 'MSFT' }], quotes: {}, dryPowder: null, updatedAt: 1700000000000 });

describe('vault bundle', () => {
  it('collects only the kept keys, not caches or other sites', () => {
    const s = memStorage({ 'pg:me:portfolio': portfolio, 'pg:me:finnhub-key': 'k', 'pg:me:signals': '{}', 'other': 'x' });
    const b = collectBundle(s);
    expect(Object.keys(b.items).sort()).toEqual(['pg:me:finnhub-key', 'pg:me:portfolio']);
  });

  it('serialize → parse round-trips and drops unknown keys', () => {
    const s = memStorage({ 'pg:me:portfolio': portfolio, 'pg:me:username': 'Nora' });
    const json = serializeBundle(collectBundle(s));
    expect(parseBundle(json)).toEqual(collectBundle(s));
    const withJunk = JSON.stringify({ schema: 1, items: { 'pg:me:username': 'A', 'evil': 'x', 'pg:me:profile': 5 } });
    expect(parseBundle(withJunk).items).toEqual({ 'pg:me:username': 'A' });
  });

  it('apply replaces kept keys, removes missing ones, and clears caches', () => {
    const s = memStorage({ 'pg:me:username': 'old', 'pg:me:watchlist': '[]', 'pg:me:signals': '{}', 'keep-me': '1' });
    applyBundle({ schema: 1, items: { 'pg:me:username': 'new', 'pg:me:portfolio': portfolio } }, s);
    expect(s.map.get('pg:me:username')).toBe('new');
    expect(s.map.get('pg:me:portfolio')).toBe(portfolio);
    expect(s.map.has('pg:me:watchlist')).toBe(false);
    expect(s.map.has('pg:me:signals')).toBe(false);
    expect(s.map.get('keep-me')).toBe('1');
  });

  it('clearLocalData removes all app keys', () => {
    const s = memStorage({ 'pg:me:portfolio': portfolio, 'pg:me:earnings-v2': '{}', 'pg:me:watch-data': '{}', 'pg:draft:manual-entry': '{}', 'pg:buddy-ack': '1', 'x': '1' });
    clearLocalData(s);
    expect([...s.map.keys()]).toEqual(['x']);
  });

  it('keeps the buddy notice acknowledgement on this device only', () => {
    const s = memStorage({ 'pg:buddy-ack': '1', 'pg:me:portfolio': portfolio });
    expect(collectBundle(s).items).not.toHaveProperty('pg:buddy-ack');
    applyBundle({ schema: 1, items: {} }, s);
    expect(s.map.get('pg:buddy-ack')).toBe('1');
  });

  it('empty and summary', () => {
    expect(bundleIsEmpty({ schema: 1, items: {} })).toBe(true);
    expect(bundleIsEmpty({ schema: 1, items: { 'pg:me:portfolio': JSON.stringify({ holdings: [] }) } })).toBe(true);
    const b = { schema: 1 as const, items: { 'pg:me:portfolio': portfolio } };
    expect(bundleIsEmpty(b)).toBe(false);
    expect(bundleIsEmpty({ schema: 1, items: { 'pg:me:activity': '{}', 'pg:me:account-aliases': '{}' } })).toBe(true);
    expect(summarizeBundle(b)).toEqual({ holdings: 2, accounts: 2, updatedAt: 1700000000000, pretendTrades: null });
  });
});

describe('account aliases in the bundle', () => {
  const aliases = JSON.stringify({ v: 1, aliases: { Old: 'Taxable' } });

  it('syncs, is replaced on restore and is removed on forget', () => {
    const s = memStorage({ 'pg:me:portfolio': portfolio, 'pg:me:account-aliases': aliases });
    const b = collectBundle(s);
    expect(b.items['pg:me:account-aliases']).toBe(aliases);
    const other = memStorage({ 'pg:me:account-aliases': 'stale' });
    applyBundle(b, other);
    expect(other.map.get('pg:me:account-aliases')).toBe(aliases);
    applyBundle({ schema: 1, items: { 'pg:me:portfolio': portfolio } }, other);
    expect(other.map.has('pg:me:account-aliases')).toBe(false);
    clearLocalData(s);
    expect(s.map.has('pg:me:account-aliases')).toBe(false);
  });

  it('opens a v2.1.x bundle that has no alias key', () => {
    const b = parseBundle(JSON.stringify({ schema: 1, items: { 'pg:me:portfolio': portfolio } }));
    expect(b.items['pg:me:account-aliases']).toBeUndefined();
  });

  it('a changed alias counts as a real difference between devices', () => {
    const mk = (items: Record<string, string>) => serializeBundle({ schema: 1, items });
    expect(comparableForm(mk({ 'pg:me:portfolio': portfolio, 'pg:me:account-aliases': aliases })))
      .not.toBe(comparableForm(mk({ 'pg:me:portfolio': portfolio })));
  });
});

describe('activity log in the bundle', () => {
  const activity = JSON.stringify({ v: 1, entries: [{ at: 1, text: 'Bought 1 DEMO in Test' }] });

  it('is backed up, restored together with holdings, and forgotten on sign-out', () => {
    const s = memStorage({ 'pg:me:portfolio': portfolio, 'pg:me:activity': activity });
    const b = parseBundle(serializeBundle(collectBundle(s)));
    expect(b.items['pg:me:activity']).toBe(activity);

    const other = memStorage({ 'pg:me:activity': 'stale' });
    applyBundle(b, other);
    expect(other.map.get('pg:me:activity')).toBe(activity);
    applyBundle({ schema: 1, items: { 'pg:me:portfolio': portfolio } }, other);
    expect(other.map.has('pg:me:activity')).toBe(false);

    clearLocalData(s);
    expect(s.map.has('pg:me:activity')).toBe(false);
  });

  it('opens a v2.0.0 bundle that has no activity key', () => {
    const b = parseBundle(JSON.stringify({ schema: 1, items: { 'pg:me:portfolio': portfolio } }));
    expect(b.items['pg:me:activity']).toBeUndefined();
  });

  it('restore brings the log back, and nothing in it can drive an undo', () => {
    const entry = { at: 1, text: 'Bought 1 DEMO in Test' };
    const b = parseBundle(JSON.stringify({ schema: 1, items: { 'pg:me:portfolio': portfolio, 'pg:me:activity': activity } }));
    const s = memStorage({ 'pg:me:activity': JSON.stringify({ v: 1, entries: [{ at: 9, text: 'newer' }] }) });
    vi.stubGlobal('localStorage', s);
    applyBundle(b, s);
    expect(loadActivity()).toEqual([entry]);
    // Entries hold text only; the undo snapshot lives in memory, so a remount after restore has none.
    expect(Object.keys(loadActivity()[0]).sort()).toEqual(['at', 'text']);
    vi.unstubAllGlobals();
  });
});

describe('comparableForm', () => {
  const ser = (p: object) => serializeBundle({ schema: 1, items: { 'pg:me:portfolio': JSON.stringify(p) } });
  const base = { userId: 'me', holdings: [{ account: 'Z1', ticker: 'AAPL', shares: 1 }], quotes: {}, dryPowder: null, updatedAt: 1 };

  it('ignores updatedAt and cached quotes', () => {
    const later = { ...base, updatedAt: 2, quotes: { AAPL: { price: 5 } } };
    expect(comparableForm(ser(later))).toBe(comparableForm(ser(base)));
  });

  it('still differs when holdings change', () => {
    const edited = { ...base, holdings: [{ account: 'Z1', ticker: 'AAPL', shares: 2 }] };
    expect(comparableForm(ser(edited))).not.toBe(comparableForm(ser(base)));
  });
});

describe('comparableForm keeps every real edit visible', () => {
  const mk = (items: Record<string, string>) => serializeBundle({ schema: 1, items });
  const portfolio = (extra: object = {}) => JSON.stringify({ userId: 'me', holdings: [], quotes: {}, dryPowder: null, updatedAt: 1, ...extra });

  it('differs when dry powder changes', () => {
    expect(comparableForm(mk({ 'pg:me:portfolio': portfolio({ dryPowder: { Z1: 5 } }) })))
      .not.toBe(comparableForm(mk({ 'pg:me:portfolio': portfolio() })));
  });

  it('differs when another synced key changes', () => {
    const p = portfolio();
    for (const key of ['pg:me:activity', 'pg:me:buckets', 'pg:me:watchlist', 'pg:me:thesis'] as const) {
      expect(comparableForm(mk({ 'pg:me:portfolio': p, [key]: '[1]' })))
        .not.toBe(comparableForm(mk({ 'pg:me:portfolio': p })));
    }
  });

  it('copes with a bundle that has no portfolio, or unparseable text', () => {
    const noPortfolio = mk({ 'pg:me:buckets': '{}' });
    expect(comparableForm(noPortfolio)).toBe(noPortfolio);
    expect(comparableForm('not json')).toBe('not json');
  });
});

describe('the idea log in the bundle', () => {
  const entry = (ticker: string, date = '2026-03-02') => ({ ticker, name: ticker, sector: 'Consumer', kind: 'company', date });
  const log = (...entries: ReturnType<typeof entry>[]) => JSON.stringify(entries);
  const bundle = (items: Record<string, string>) => collectBundle(memStorage(items));

  it('syncs, and does not count as something to protect', () => {
    expect(bundle({ 'pg:me:idea-log': log(entry('KO')), 'pg:me:idea-prices': '{}' }).items).toEqual({ 'pg:me:idea-log': log(entry('KO')) });
    expect(bundleIsEmpty(bundle({ 'pg:me:idea-log': log(entry('KO')) }))).toBe(true);
  });

  it('opens a vault saved without it', () => {
    const old = JSON.stringify({ schema: 1, items: { 'pg:me:portfolio': portfolio } });
    expect(serializeBundle(parseBundle(old))).toBe(old);
  });

  it('merges both copies on unlock, keeping the earliest date, so names not yet uploaded survive', () => {
    const s = memStorage({ 'pg:me:portfolio': portfolio, 'pg:me:idea-log': log(entry('KO', '2026-03-05'), entry('PEP')) });
    const cloud = bundle({ 'pg:me:portfolio': portfolio, 'pg:me:idea-log': log(entry('KO', '2026-03-01'), entry('MMM')) });
    expect(reconcile(cloud, s)).toBe('same');
    expect(JSON.parse(s.map.get('pg:me:idea-log')!)).toEqual([entry('KO', '2026-03-01'), entry('MMM'), entry('PEP')]);
  });

  it('takes the cloud text as it is when this browser adds nothing, so there is nothing to upload', () => {
    const cloud = bundle({ 'pg:me:idea-log': log(entry('KO'), entry('PEP')) });
    const s = memStorage({ 'pg:me:idea-log': log(entry('PEP', '2026-03-09')) });
    reconcile(cloud, s);
    expect(serializeBundle(collectBundle(s))).toBe(serializeBundle(cloud));
  });

  it('keeps this browser\'s list when the cloud has none, or only an older app saved there', () => {
    const s = memStorage({ 'pg:me:portfolio': portfolio, 'pg:me:idea-log': log(entry('KO')) });
    expect(reconcile(bundle({ 'pg:me:portfolio': portfolio }), s)).toBe('same');
    expect(s.map.get('pg:me:idea-log')).toBe(log(entry('KO')));
  });

  it('keeps the list when an empty browser is restored from the cloud', () => {
    const s = memStorage({ 'pg:me:idea-log': log(entry('KO')), 'pg:me:ideas': '{}' });
    expect(reconcile(bundle({ 'pg:me:portfolio': portfolio, 'pg:me:idea-log': log(entry('PEP')) }), s)).toBe('restored');
    expect(s.map.get('pg:me:portfolio')).toBe(portfolio);
    expect(JSON.parse(s.map.get('pg:me:idea-log')!).map((e: { ticker: string }) => e.ticker)).toEqual(['PEP', 'KO']);
    expect(s.map.has('pg:me:ideas')).toBe(false);
  });

  it.each(['pg:me:username', 'pg:me:watchlist', 'pg:me:playground', 'pg:me:profile', 'pg:me:activity'])(
    'asks which copy to keep, and writes nothing, when %s differs', key => {
      const s = memStorage({ 'pg:me:portfolio': portfolio, [key]: '"mine"', 'pg:me:idea-log': log(entry('KO')) });
      const before = [...s.map];
      expect(reconcile(bundle({ 'pg:me:portfolio': portfolio, 'pg:me:idea-log': log(entry('PEP')) }), s)).toBe('choose');
      expect([...s.map]).toEqual(before);
    });
});

describe('after "Clear all data"', () => {
  const cloud = { schema: 1 as const, items: { 'pg:me:portfolio': portfolio } };

  it('never refills the cleared browser from the cloud without asking', () => {
    const s = memStorage({ 'pg:cleared': '1' });
    expect(reconcile(cloud, s)).toBe('choose');
    expect(s.map.has('pg:me:portfolio')).toBe(false);
  });

  it('forgets the mark once a copy is taken, the two agree, or the device is forgotten', () => {
    const applied = memStorage({ 'pg:cleared': '1' });
    applyBundle(cloud, applied);
    const agreeing = memStorage({ 'pg:me:portfolio': portfolio, 'pg:cleared': '1' });
    expect(reconcile(cloud, agreeing)).toBe('same');
    const forgotten = memStorage({ 'pg:cleared': '1' });
    clearLocalData(forgotten);
    for (const s of [applied, agreeing, forgotten]) expect(s.map.has('pg:cleared')).toBe(false);
  });
});

describe('clearing', () => {
  it('keeps the cleared mark when the upload that finished holds the old holdings', () => {
    const s = memStorage({ 'pg:me:portfolio': portfolio });
    const uploading = serializeBundle(collectBundle(s));
    s.removeItem('pg:me:portfolio');
    s.setItem(CLEARED_KEY, '1');
    settleCleared(uploading, s);
    expect(s.map.get(CLEARED_KEY)).toBe('1');
    settleCleared(serializeBundle(collectBundle(s)), s);
    expect(s.map.has(CLEARED_KEY)).toBe(false);
  });

  it('removes the price, signal, earnings and company caches, and nothing kept', () => {
    const caches = ['pg:me:price-history', 'pg:me:signals', 'pg:me:earnings', 'pg:me:earnings-v2', 'pg:me:watch-data', 'pg:me:metrics', 'pg:me:sectors', 'pg:me:profiles'];
    const s = memStorage(Object.fromEntries([...caches, 'pg:me:profile'].map(k => [k, '{}'])));
    clearCaches(s);
    expect([...s.map.keys()]).toEqual(['pg:me:profile']);
  });

  it('removes decision labels, thesis ticks, the own key and the menu name, and keeps the profile', () => {
    const s = memStorage({ 'pg:me:buckets': '{}', 'pg:me:thesis': '{}', 'pg:me:finnhub-key': 'k', 'pg:me:username': 'Sam', 'pg:me:profile': '{}' });
    clearPersonalMarks(s);
    expect([...s.map.keys()]).toEqual(['pg:me:profile']);
  });
});

describe('choosing a copy', () => {
  const log = (ticker: string) => JSON.stringify([{ ticker, name: ticker, sector: 'x', kind: 'company', date: '2026-01-02' }]);
  const cloud = { schema: 1 as const, items: { 'pg:me:idea-log': log('CLOUD'), 'pg:me:playground': '{"trades":[{}]}' } };
  const tickers = (s: ReturnType<typeof memStorage>) => (JSON.parse(s.map.get('pg:me:idea-log')!) as { ticker: string }[]).map(e => e.ticker).sort();

  it.each(['cloud', 'local'] as const)('keeps the past ideas of both and only the picked playground: %s', which => {
    const s = memStorage({ 'pg:me:idea-log': log('LOCAL'), 'pg:me:playground': '{"trades":[]}' });
    applyChoice(which, cloud, s);
    expect(tickers(s)).toEqual(['CLOUD', 'LOCAL']);
    expect(summarizeBundle(collectBundle(s)).pretendTrades).toBe(which === 'cloud' ? 1 : 0);
  });

  it('leaves a cleared browser cleared when it keeps its own copy', () => {
    const s = memStorage({ [CLEARED_KEY]: '1' });
    applyChoice('local', cloud, s);
    expect([...s.map.keys()]).toEqual([CLEARED_KEY]);
    // Should that upload fail, the next unlock asks again rather than refilling the browser.
    expect(reconcile(cloud, s)).toBe('choose');
    settleCleared(serializeBundle(collectBundle(s)), s);
    expect(s.map.size).toBe(0);
  });
});
