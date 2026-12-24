import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { MemberAccess } from './_auth';
import { IDEA_LIST, SECTORS } from './_ideaList';
import { MAX_HOLDINGS, checkIdeas, parseIdeaRequest, pickCandidates, type IdeaRequest } from './_ideas';
import { IDEA_LIMITS, makeHandler } from './ideas';
import { buildSnapshot } from '../src/engine/calc';
import { SECTORS as HEALTH_SECTORS } from '../src/engine/health';
import { IDEAS_PER_DAY, buildIdeaRequest } from '../src/engine/ideas';
import type { Holding } from '../src/types';

const auth = vi.hoisted(() => ({ result: { ok: true, shared: false, uid: 'member-1' } as MemberAccess }));
vi.mock('./_auth.js', () => ({ authorizeMember: async () => auth.result }));

const fetchMock = vi.fn();
beforeEach(() => {
  auth.result = { ok: true, shared: false, uid: 'member-1' };
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('ANTHROPIC_API_KEY', 'sekret');
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const message = (text: string, stop_reason = 'end_turn') => async () => json({
  id: 'msg_1', type: 'message', role: 'assistant', model: 'm', stop_reason, stop_sequence: null,
  content: [{ type: 'text', text }], usage: { input_tokens: 1, output_tokens: 1 },
});
const apiError = (status: number, type: string) => async () => json({ type: 'error', error: { type, message: 'secret upstream detail' } }, status);
const pick = (ticker: string, why = 'Adds a sector you lack.', risk = 'Demand can fall.') => ({ ticker, why, risk });
const reply = (...ideas: object[]) => message(JSON.stringify({ ideas }));

const request: IdeaRequest = { cashPct: 10, sector: 'Healthcare', sectors: [{ sector: 'Technology', pct: 60 }], holdings: [{ ticker: 'AAPL', pct: 60 }] };

function run(handler: ReturnType<typeof makeHandler>, body: unknown = request, method = 'POST') {
  const out = { status: 200, body: undefined as unknown };
  const res = {
    status(code: number) { out.status = code; return res; },
    setHeader() {},
    json(b: unknown) { out.body = b; return res; },
  };
  return handler({ method, body, headers: {} } as never, res as never).then(() => out);
}
const handlerForDay = () => makeHandler(undefined, () => 0);

describe('the daily limit', () => {
  it('is the one the app counts down from', () => expect(IDEAS_PER_DAY).toBe(IDEA_LIMITS.perDay));
});

describe('the idea list', () => {
  it('has no duplicates, valid tickers, enough names per sector and the health check sector names', () => {
    const tickers = IDEA_LIST.map(c => c.ticker);
    expect(new Set(tickers).size).toBe(tickers.length);
    expect(tickers.every(t => /^[A-Z]{1,5}(\.[A-Z])?$/.test(t))).toBe(true);
    expect(SECTORS).toEqual(HEALTH_SECTORS);
    for (const s of SECTORS) expect(IDEA_LIST.filter(c => c.sector === s).length).toBeGreaterThanOrEqual(10);
  });
});

describe('pickCandidates', () => {
  const holding = (...tickers: string[]) => tickers.map(ticker => ({ ticker, pct: 1 }));
  const picked = (over: Partial<IdeaRequest>, day = 0) => pickCandidates({ ...request, ...over }, day);

  it('excludes held tickers and share-class twins', () => {
    const list = picked({ sector: 'Communication', holdings: holding('GOOG') }).map(c => c.ticker);
    expect(list).not.toContain('GOOGL');
    for (const ticker of ['BRK-A', 'BRKB']) {
      expect(picked({ sector: 'Financials', holdings: holding(ticker) }).map(c => c.ticker)).not.toContain('BRK.B');
    }
  });

  it('takes the chosen sector, 20 at most, starting elsewhere the next day', () => {
    const list = picked({});
    expect(list).toHaveLength(20);
    expect(list.every(c => c.sector === 'Healthcare')).toBe(true);
    expect(picked({}, 1)[0]).not.toEqual(list[0]);
  });

  it('takes four from each of the four thinnest sectors plus three funds for best fit', () => {
    const sectors = SECTORS.map((sector, i) => ({ sector, pct: i < 4 ? 0 : 20 }));
    const list = picked({ sector: 'best', sectors, holdings: [] });
    expect(list.map(c => c.sector)).toEqual([...SECTORS.slice(0, 4).flatMap(s => [s, s, s, s]), ...Array(3).fill('Funds (not broken down)')]);
  });

  it('can have nothing left', () => {
    expect(picked({ holdings: holding(...IDEA_LIST.map(c => c.ticker)) })).toEqual([]);
  });
});

describe('parseIdeaRequest', () => {
  it.each([
    ['an unknown sector', { ...request, sector: 'Crypto' }],
    ['text for a ticker', { ...request, holdings: [{ ticker: 'My Roth $5,000', pct: 1 }] }],
    ['text for a sector', { ...request, sectors: [{ sector: 'My Roth', pct: 1 }] }],
    ['a figure over 100', { ...request, cashPct: 5000 }],
    ['no body', undefined],
  ])('refuses %s', (_name, body) => expect(parseIdeaRequest(body)).toBe('bad-request'));

  it('refuses too much, and drops extra fields', () => {
    expect(parseIdeaRequest({ ...request, holdings: Array(MAX_HOLDINGS + 1).fill(request.holdings[0]) })).toBe('too-long');
    expect(parseIdeaRequest({ ...request, uid: 'u', holdings: [{ ticker: 'AAPL', pct: 60, shares: 75 }] })).toEqual(request);
  });
});

describe('checkIdeas', () => {
  const candidates = IDEA_LIST.filter(c => c.sector === 'Healthcare');

  it('drops unlisted, repeated and figure-quoting ideas and keeps five', () => {
    const raw = [
      pick('AAPL'), pick('LLY'), pick('LLY'), pick('UNH', 'Grew 12 percent'), pick('JNJ', 'Cheap', 'Down $ lately'),
      ...['ABBV', 'MRK', 'PFE', 'TMO', 'ABT'].map(t => pick(t)),
    ];
    expect(checkIdeas(raw, candidates).map(i => i.ticker)).toEqual(['LLY', 'ABBV', 'MRK', 'PFE', 'TMO']);
    expect(checkIdeas('nonsense', candidates)).toEqual([]);
  });
});

describe('figures in idea text', () => {
  const candidates = IDEA_LIST.filter(c => c.sector === 'Industrials');
  const kept = (why: string) => checkIdeas([pick('MMM', why)], candidates).length === 1;

  it.each(['Tracks the S&P 500.', '3M sells to many industries.', 'Gains from 5G and 401(k) saving.'])(
    'keeps a number inside a name: %s', why => expect(kept(why)).toBe(true));

  it.each(['Costs $3M.', 'Grew 12% lately.', 'Up ten percent.', 'Trades at 30 times earnings.', 'Worth 5bn.', 'The S&P 500% rise.', 'Founded in 1902.'])(
    'drops a figure: %s', why => expect(kept(why)).toBe(false));
});

describe('/api/ideas', () => {
  it('returns named, checked ideas from a structured call limited to the candidates', async () => {
    fetchMock.mockImplementation(reply(pick('LLY')));
    expect(await run(handlerForDay())).toMatchObject({ status: 200, body: { ideas: [{ ticker: 'LLY', name: 'Eli Lilly', sector: 'Healthcare', kind: 'company' }] } });
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent.model).toBe('claude-haiku-5-5');
    expect(sent.max_tokens).toBe(4000);
    expect(sent.output_config.format.schema.properties.ideas.items.properties.ticker.enum).toContain('LLY');
  });

  it('sends no dollar figures, share counts or account names for a real portfolio', async () => {
    const holdings: Holding[] = [
      { id: '1', ticker: 'AAPL', name: 'Apple', shares: 137, costBasis: 151.25, lastPrice: 200, account: 'Zed Family Trust', assetType: 'stock' },
      { id: '2', ticker: 'CASH', shares: 8642, lastPrice: 1, account: 'Qux Rollover 401k', assetType: 'cash' },
    ];
    const answers = { goal: 'Retirement', style: 'Calm', rules: '', other: '', updatedAt: 1 };
    const accounts = ['Qux Rollover 401k', 'Zed Family Trust'];
    const body = buildIdeaRequest(buildSnapshot(holdings, {}).positions, {}, 'best', { profile: { global: null, accounts: { 'Zed Family Trust': answers } }, accounts });
    fetchMock.mockImplementation(reply(pick('VTI')));
    expect((await run(handlerForDay(), body)).status).toBe(200);
    const sent = fetchMock.mock.calls[0][1].body as string;
    expect(sent).toContain('Account 2');
    for (const secret of ['Zed', 'Qux', 'Rollover', '$5', '8642', '137', '151.25', '27400', '36042']) {
      expect(JSON.parse(sent).messages[0].content).not.toContain(secret);
    }
  });

  it('refuses signed-out, non-member, GET and bad bodies without calling the AI', async () => {
    auth.result = { ok: false, status: 401, error: 'sign-in-required' };
    expect(await run(handlerForDay())).toMatchObject({ status: 401 });
    auth.result = { ok: false, status: 403, error: 'members-only' };
    expect(await run(handlerForDay())).toMatchObject({ status: 403 });
    auth.result = { ok: true, shared: false, uid: 'member-1' };
    expect(await run(handlerForDay(), request, 'GET')).toMatchObject({ status: 405 });
    expect(await run(handlerForDay(), {})).toMatchObject({ status: 400 });
    expect(await run(handlerForDay(), { ...request, profile: 'x'.repeat(9000) })).toMatchObject({ status: 413, body: { error: 'too-long' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses the sixth set of the day', async () => {
    fetchMock.mockImplementation(reply(pick('LLY')));
    const handler = handlerForDay();
    for (let i = 0; i < IDEA_LIMITS.perDay; i++) expect((await run(handler)).status).toBe(200);
    expect(await run(handler)).toMatchObject({ status: 429, body: { error: 'rate-limited' } });
    expect(fetchMock).toHaveBeenCalledTimes(IDEA_LIMITS.perDay);
  });

  it('refuses a second request while one is running', async () => {
    let release = () => {};
    fetchMock.mockImplementation(() => new Promise(resolve => { release = () => resolve(reply(pick('LLY'))()); }));
    const handler = handlerForDay();
    const first = run(handler);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect((await run(handler)).status).toBe(429);
    release();
    expect((await first).status).toBe(200);
  });

  it.each([
    ['a cut-off reply', message('{"ideas":[', 'max_tokens'), 422, 'unreadable', 'stop-max-tokens'],
    ['bad JSON', message('{"ideas":['), 422, 'unreadable', 'bad-json'],
    ['nothing usable', reply(pick('AAPL')), 422, 'unreadable', 'no-ideas'],
    ['a used-up balance', apiError(402, 'billing_error'), 503, 'budget-used', undefined],
    ['a rate limit', apiError(429, 'rate_limit_error'), 429, 'rate-limited', undefined],
    ['a server error', apiError(500, 'api_error'), 503, 'unavailable', 'upstream-500'],
  ])('answers %s with a short code', async (_name, upstream, status, error, reason) => {
    fetchMock.mockImplementation(upstream);
    const out = await run(handlerForDay());
    expect(out).toMatchObject({ status, body: { error } });
    expect((out.body as { reason?: string }).reason).toBe(reason);
    expect(JSON.stringify(out.body)).not.toContain('secret upstream detail');
  });
});

describe('/api/ideas in Chinese', () => {
  it('adds the language to the rules and keeps it out of the data', async () => {
    fetchMock.mockImplementation(reply(pick('UNH')));
    await run(handlerForDay(), { ...request, language: 'zh' });
    await run(handlerForDay(), request);
    const [chinese, english] = fetchMock.mock.calls.map(call => JSON.parse(call[1].body));
    expect(chinese.system).toBe(`${english.system}\nAnswer in Simplified Chinese.`);
    expect(chinese.messages).toEqual(english.messages);
  });

  it('still drops figures, and keeps index names that carry a number', () => {
    const candidates = IDEA_LIST.slice(0, 1);
    const kept = (why: string) => checkIdeas([pick(candidates[0].ticker, why, '需求可能下降。')], candidates).length;
    expect(kept('跟踪标普 500 指数。')).toBe(1);
    expect(kept('跟踪纳斯达克100指数。')).toBe(1);
    for (const why of ['市盈率约２５倍。', '占比百分之二十。', '股价 ￥100。', '增长了 30％。', '营收约三成来自海外。', '年营收超过千亿美元。', '市值达数万亿。', '股价约五十美元。']) expect(kept(why), why).toBe(0);
    for (const why of ['业务模式一成不变。', '已完成转型，可能成为收入来源。', '以美元结算，受汇率影响。']) expect(kept(why), why).toBe(1);
  });
});
