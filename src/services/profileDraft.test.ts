import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DRAFT_ACK_KEY, fetchDraft, giveDraftConsent, hasDraftConsent } from './profileDraft';
import { clearLocalData } from '../storage/vaultBundle';

const auth = vi.hoisted(() => ({ headers: {} as Record<string, string> }));
vi.mock('./marketData', () => ({ authHeaders: async () => auth.headers }));

const answers = { purpose: 'A house in 5 years', drop: 'Worried', avoid: '', experience: 'New' };
const draft = { goal: 'A house.', style: '', rules: '', other: '' };
const fetchMock = vi.fn();
const store = new Map<string, string>();
const storage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
};

beforeEach(() => {
  store.clear();
  auth.headers = { Authorization: 'Bearer t' };
  fetchMock.mockReset().mockImplementation(async () => new Response(JSON.stringify({ draft })));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('localStorage', storage);
});
afterEach(() => vi.unstubAllGlobals());

describe('profile draft request', () => {
  it('holds only the four answers', async () => {
    giveDraftConsent();
    const extra = { ...answers, holdings: 'AAPL', email: 'a@b.test' };
    expect(await fetchDraft(extra)).toEqual(draft);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ language: 'en', ...answers });
  });

  it('sends nothing before consent, signed out, or with an amount or long number', async () => {
    await expect(fetchDraft(answers)).rejects.toThrow();
    giveDraftConsent();
    auth.headers = {};
    await expect(fetchDraft(answers)).rejects.toThrow('sign in');
    auth.headers = { Authorization: 'Bearer t' };
    for (const bad of ['I have $5', 'account 12345678']) {
      await expect(fetchDraft({ ...answers, avoid: bad })).rejects.toThrow('Nothing was sent');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('says the daily limit plainly', async () => {
    giveDraftConsent();
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ error: 'rate-limited', retryAfter: 3600 }), { status: 429 }));
    await expect(fetchDraft(answers)).rejects.toThrow("today's 5 drafts");
  });

  it('forgets consent with the rest of this browser', () => {
    giveDraftConsent();
    clearLocalData(storage);
    expect(hasDraftConsent()).toBe(false);
    expect(store.has(DRAFT_ACK_KEY)).toBe(false);
  });
});
