import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { MemberAccess } from './_auth';
import { IDEA_LIST, SECTORS } from './_ideaList';
import { MAX_HOLDINGS, addConcerns, checkIdeas, parseIdeaRequest, peerTickers, pickCandidates, shortlist, type IdeaRequest } from './_ideas';
import { LOOKUP_TIME_MS, MAX_LOOKUPS, loadMetrics, resetMetricsCache, type Metrics } from './_metrics';
import { scoreSector } from './_score';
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
  vi.stubEnv('FINNHUB_API_KEY', '');
  resetMetricsCache();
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
    expect(fetchMock).toHaveBeenCalledTimes(2 * IDEA_LIMITS.perDay);
  });

  it('refuses a second request while one is running', async () => {
    let release = () => {};
    fetchMock.mockImplementation(reply(pick('LLY')));
    fetchMock.mockImplementationOnce(() => new Promise(resolve => { release = () => resolve(reply(pick('LLY'))()); }));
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
  it('asks for English and Chinese in one call, whatever the app language', async () => {
    fetchMock.mockImplementation(reply(pick('UNH')));
    await run(handlerForDay(), { ...request, language: 'zh' });
    await run(handlerForDay(), request);
    const [chinese, , english] = fetchMock.mock.calls.map(call => JSON.parse(call[1].body));
    expect(chinese).toEqual(english);
    expect(english.system).toContain('Simplified Chinese in the matching field ending in _zh');
    const item = english.output_config.format.schema.properties.ideas.items;
    expect(item.required).toEqual(['ticker', 'why', 'why_zh', 'risk', 'risk_zh']);
  });

  it('keeps the Chinese text beside the English, or neither', () => {
    const candidates = IDEA_LIST.slice(0, 2);
    const [a, b] = candidates.map(c => c.ticker);
    const ideas = checkIdeas([
      { ticker: a, why: 'Adds a new sector.', risk: 'Demand can fall.', why_zh: '增加一个新行业。', risk_zh: '需求可能下降。' },
      { ticker: b, why: 'Adds a new sector.', risk: 'Demand can fall.', why_zh: '增加一个新行业。' },
    ], candidates);
    expect(ideas[0].zh).toEqual({ why: '增加一个新行业。', risk: '需求可能下降。' });
    expect(ideas[1].zh).toBeUndefined();
    const withConcerns = addConcerns(ideas, [
      { ticker: a, concern: 'Rivals catch up.', concern_zh: '对手追上来。' },
      { ticker: b, concern: 'Rivals catch up.' },
    ]);
    expect(withConcerns[0]).toMatchObject({ concern: 'Rivals catch up.', zh: { concern: '对手追上来。' } });
    expect(withConcerns[1].concern).toBe('Rivals catch up.');
    expect(addConcerns([ideas[0]], [{ ticker: a, concern: 'Rivals catch up.' }])[0].concern).toBeUndefined();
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

const figures = (over: Partial<Metrics> = {}): Metrics => ({
  salesGrowth3y: 5, salesGrowth: 5, epsGrowth3y: 5, epsGrowth: 5, operatingMargin: 10, netMargin: 8, roe: 12,
  debtToEquity: 1, interestCover: 6, pe: 20, ps: 3, eps: 2, bookValue: 10, ...over,
});

describe('scoreSector', () => {
  const five = (...changes: Partial<Metrics>[]) => new Map(['A', 'B', 'C', 'D', 'E'].map((t, i) => [t, figures(changes[i])]));
  const margins = (operatingMargin: number) => ({ operatingMargin });

  it('grades by rank among peers and weighs the grades', () => {
    const cards = scoreSector('Technology', five(margins(1), margins(2), margins(3), margins(4), margins(5)));
    // Equal figures rank 0.5 (step 3). Operating margin ranks 0, .25, .5, .75, 1; profitability averages it with two 0.5s.
    expect(cards.get('A')!.grades).toEqual({ growth: 3, profitability: 2, debt: 3, value: 3 });
    expect(cards.get('E')!.grades.profitability).toBe(3);
    expect(cards.get('A')!.score).toBeCloseTo(0.35 * (1 / 3) + 0.65 * 0.5);
    expect(cards.get('E')!.score).toBeCloseTo(0.35 * (2 / 3) + 0.65 * 0.5);
  });

  it('leaves a missing grade out and reweights, and needs three grades', () => {
    const none = { salesGrowth3y: null, salesGrowth: null, epsGrowth3y: null, epsGrowth: null };
    const noDebt = { debtToEquity: null, interestCover: null };
    const cards = scoreSector('Technology', new Map([...five({ ...none, pe: 10, ps: 1 }, { ...none, ...noDebt }), ['F', figures()]]));
    expect(cards.get('A')!.grades).toMatchObject({ growth: null, value: 4 });
    expect(cards.get('A')!.score).toBeCloseTo((0.35 * 0.5 + 0.25 * 0.5 + 0.15 * 1) / 0.75);
    expect(cards.has('B')).toBe(false);
  });

  it('ranks a loss and negative equity weakest, never best', () => {
    const cards = scoreSector('Technology', five({ pe: null, eps: -1, ps: 0.1 }, { debtToEquity: -3, roe: 90 }, {}, {}, {}));
    expect(cards.get('A')).toMatchObject({ loss: true, grades: { value: 2 } }); // P/E rank 0, P/S rank 1, capped
    expect(cards.get('A')!.figures).not.toHaveProperty('pe');
    expect(cards.get('B')!.negativeEquity).toBe(true);
    expect(cards.get('B')!.figures).not.toHaveProperty('roe');
    expect(cards.get('B')!.figures).not.toHaveProperty('debtToEquity');
    expect(cards.get('B')!.grades).toMatchObject({ debt: 2, profitability: 2 });
    const worst = scoreSector('Technology', five({ pe: null, eps: -1, ps: null }));
    expect(worst.get('A')!.grades.value).toBe(1);
  });

  it('grades a loss on value and negative equity on debt no better than Fair, however good the other figure', () => {
    const cards = scoreSector('Technology', five({ pe: null, eps: -1, ps: 0.1 }, { bookValue: -1, interestCover: 99 }));
    expect(cards.get('A')!.grades.value).toBe(2);
    expect(cards.get('B')!.grades.debt).toBe(2);
    expect(cards.get('C')!.grades).toMatchObject({ debt: 3, value: 3 });
  });

  it('does not grade debt for Financials, which need two grades', () => {
    const none = { salesGrowth3y: null, salesGrowth: null, epsGrowth3y: null, epsGrowth: null };
    const card = scoreSector('Financials', five(none)).get('A')!;
    expect(card.grades).toMatchObject({ growth: null, debt: null, profitability: 3, value: 3 });
    expect(card.figures).not.toHaveProperty('debtToEquity');
  });

  it('needs five scored companies', () => {
    const four = five();
    four.delete('E');
    expect(scoreSector('Technology', four).size).toBe(0);
  });
});

const sectorFigures = (sector: string) =>
  new Map(IDEA_LIST.filter(c => c.sector === sector).map((c, i) => [c.ticker, figures({ operatingMargin: i })]));

describe('shortlist', () => {
  const thin: IdeaRequest = { cashPct: 10, sector: 'best', holdings: [], sectors: SECTORS.map((sector, i) => ({ sector, pct: i < 2 ? 0 : 20 })) };

  it('takes the top eight not held in a chosen sector; held names still count as peers', () => {
    const metrics = sectorFigures('Healthcare');
    const names = [...metrics.keys()];
    const held = names.at(-1)!;
    const holding: IdeaRequest = { ...request, holdings: [{ ticker: held, pct: 5 }] };
    expect(peerTickers(holding, 0)).toContain(held);
    const list = shortlist(holding, 0, metrics);
    expect(list.map(c => c.ticker)).toEqual(names.slice(-9, -1).reverse());
    expect(list.every(c => c.scorecard)).toBe(true);
  });

  it('takes the top four of the two thinnest sectors and three funds for best fit', () => {
    const [first, second] = SECTORS;
    expect(peerTickers(thin, 0)).toHaveLength(IDEA_LIST.filter(c => c.sector === first || c.sector === second).length);
    const list = shortlist(thin, 0, new Map([...sectorFigures(first), ...sectorFigures(second)]));
    expect(list.map(c => c.ticker).slice(0, 8)).toEqual([first, second].flatMap(s => [...sectorFigures(s).keys()].slice(-4).reverse()));
    expect(list.slice(8).map(c => c.sector)).toEqual(Array(3).fill('Funds (not broken down)'));
  });

  it('uses unscored names for a thin sector whose figures did not arrive', () => {
    const [first, second] = SECTORS;
    const list = shortlist(thin, 0, sectorFigures(first));
    expect(list.filter(c => c.sector === first).every(c => c.scorecard)).toBe(true);
    const others = list.filter(c => c.sector === second);
    expect(others).toHaveLength(4);
    expect(others.some(c => c.scorecard)).toBe(false);
  });

  it('makes a short list up with unscored names, and counts the peers compared', () => {
    const metrics = new Map([...sectorFigures('Healthcare')].slice(0, 5));
    const holdings = [...metrics.keys()].slice(1).map(ticker => ({ ticker, pct: 1 }));
    const list = shortlist({ ...request, holdings }, 0, metrics);
    expect(list).toHaveLength(4);
    expect(new Set(list.map(c => c.ticker)).size).toBe(4);
    expect(list[0].scorecard?.peers).toBe(4);
  });

  it('is the same as without figures when every scored name is held', () => {
    const metrics = new Map([...sectorFigures('Healthcare')].slice(0, 5));
    const held: IdeaRequest = { ...request, holdings: [...metrics.keys()].map(ticker => ({ ticker, pct: 1 })) };
    expect(shortlist(held, 0, metrics)).toEqual(pickCandidates(held, 0));
  });

  it('is the same as without figures when nothing can be scored, and scores nothing for funds', () => {
    expect(shortlist(thin, 3, new Map())).toEqual(pickCandidates(thin, 3));
    expect(peerTickers({ ...thin, sector: 'funds' }, 0)).toEqual([]);
  });

  it('never needs more lookups than the cap, whichever two sectors are thinnest', () => {
    const sizes = SECTORS.map(s => IDEA_LIST.filter(c => c.sector === s).length).sort((a, b) => b - a);
    expect(sizes[0] + sizes[1]).toBeLessThanOrEqual(MAX_LOOKUPS);
  });
});

const metricReply = (operatingMarginTTM: number) => json({ metric: {
  revenueGrowth3Y: 5, operatingMarginTTM, netProfitMarginTTM: 8, roeTTM: 12, 'totalDebt/totalEquityQuarterly': 1, peTTM: 20, psTTM: 3,
} });

describe('loadMetrics', () => {
  const tickers = Array.from({ length: 60 }, (_, i) => `T${i}`);

  it('looks up at most 45, five at a time, and reuses them for a day', async () => {
    let running = 0;
    let most = 0;
    fetchMock.mockImplementation(async () => {
      most = Math.max(most, ++running);
      await new Promise(resolve => setTimeout(resolve, 1));
      running--;
      return metricReply(1);
    });
    expect((await loadMetrics(tickers, 'fk', 0)).size).toBe(45);
    expect(fetchMock).toHaveBeenCalledTimes(45);
    expect(most).toBe(5);
    await loadMetrics(tickers.slice(0, 45), 'fk', 86_399_999);
    expect(fetchMock).toHaveBeenCalledTimes(45);
    await loadMetrics(tickers.slice(0, 1), 'fk', 86_400_000);
    expect(fetchMock).toHaveBeenCalledTimes(46);
  });

  it('does not keep failures', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 429)).mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(json({ error: 'x' }));
    for (let i = 0; i < 3; i++) expect((await loadMetrics(['AAPL'], 'fk')).size).toBe(0);
    fetchMock.mockImplementation(async () => metricReply(1));
    expect((await loadMetrics(['AAPL'], 'fk')).get('AAPL')).toMatchObject({ pe: 20, salesGrowth: null });
  });

  it('does not keep an empty reply', async () => {
    fetchMock.mockResolvedValueOnce(json({ metric: {} }));
    expect((await loadMetrics(['AAPL'], 'fk')).size).toBe(0);
    fetchMock.mockImplementation(async () => metricReply(1));
    expect((await loadMetrics(['AAPL'], 'fk')).size).toBe(1);
  });

  it('stops when the time is up', async () => {
    const stop = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(stop.signal);
    fetchMock.mockImplementation((_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))));
    const done = loadMetrics(tickers, 'fk');
    stop.abort();
    expect((await done).size).toBe(0);
    expect(timeout).toHaveBeenCalledWith(LOOKUP_TIME_MS);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    timeout.mockRestore();
  });
});

describe('/api/ideas with figures', () => {
  const healthcare = IDEA_LIST.filter(c => c.sector === 'Healthcare').map(c => c.ticker);
  const top = healthcare.at(-1)!;
  const concerns = (...list: object[]) => message(JSON.stringify({ concerns: list }));
  const aiCalls = () => fetchMock.mock.calls.filter(c => String(c[0]).includes('anthropic')).map(c => JSON.parse(c[1].body));

  /** Finnhub and the two AI calls, told apart by address and schema. */
  function serve(second: () => Promise<Response> = concerns({ ticker: top, concern: 'Rivals may catch up.' }), finnhub?: () => Promise<Response>, chosen = top) {
    fetchMock.mockImplementation((url: string | URL, init: { body: string }) => {
      const address = String(url);
      if (address.includes('finnhub')) {
        return finnhub?.() ?? Promise.resolve(metricReply(healthcare.indexOf(new URL(address).searchParams.get('symbol')!)));
      }
      return init.body.includes('"concerns"') ? second() : reply(pick(chosen))();
    });
  }

  beforeEach(() => vi.stubEnv('FINNHUB_API_KEY', 'finnkey'));

  it('returns a scorecard and what could go wrong, from two AI calls limited to the shortlist', async () => {
    serve();
    const out = await run(handlerForDay(), { ...request, profile: 'Calm and patient', holdings: [{ ticker: 'AAPL', pct: 60 }], uid: 'member-1' });
    expect(out.body).toMatchObject({ ideas: [{ ticker: top, concern: 'Rivals may catch up.', scorecard: { grades: { profitability: 3 } } }] });
    expect(JSON.stringify(out.body)).not.toContain('finnkey');
    const [first, second] = aiCalls();
    expect(aiCalls()).toHaveLength(2);
    expect(first.output_config.format.schema.properties.ideas.items.properties.ticker.enum).toEqual(healthcare.slice(-8).reverse());
    const sent = JSON.parse(first.messages[0].content);
    expect(Object.keys(sent).sort()).toEqual(['candidates', 'cashPct', 'holdings', 'profile', 'sector', 'sectors']);
    expect(Object.keys(sent.candidates[0]).sort()).toEqual(['figures', 'grades', 'name', 'score', 'sector', 'ticker']);
    const { picks, ...rest } = JSON.parse(second.messages[0].content);
    expect(rest).toEqual({});
    expect(picks.map((p: object) => Object.keys(p).sort())).toEqual([['figures', 'grades', 'name', 'sector', 'ticker']]);
    for (const secret of ['Calm and patient', 'AAPL', 'member-1', 'cashPct']) expect(JSON.stringify(second)).not.toContain(secret);
  });

  it('asks both AI calls for English and Chinese', async () => {
    serve();
    await run(handlerForDay(), { ...request, language: 'zh' });
    expect(aiCalls().map(c => c.system.includes('ending in _zh') && !c.system.includes('Answer in Simplified Chinese.'))).toEqual([true, true]);
  });

  it.each([
    ['fails', apiError(500, 'api_error')],
    ['has a figure', concerns({ ticker: top, concern: 'Could fall 20%.' })],
    ['is cut off', message('{"concerns":[', 'max_tokens')],
  ])('keeps the main risk when the second call %s', async (_name, second) => {
    serve(second);
    const out = await run(handlerForDay());
    expect(out).toMatchObject({ status: 200, body: { ideas: [{ ticker: top, risk: 'Demand can fall.' }] } });
    expect(JSON.stringify(out.body)).not.toContain('concern');
  });

  it('gives up on a slow second call after 15 seconds', async () => {
    vi.useFakeTimers();
    let hung = false;
    serve(() => new Promise(() => {}));
    const served = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url, init) => {
      if (!String(init.body).includes('"concerns"')) return served(url, init);
      hung = true;
      return new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
    });
    const done = run(handlerForDay());
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await done).toMatchObject({ status: 200, body: { ideas: [{ ticker: top }] } });
    expect(hung).toBe(true);
    vi.useRealTimers();
  });

  it.each([
    ['Finnhub is down', 'finnkey', () => Promise.reject(new Error('down'))],
    ['there is no key', '', undefined],
  ])('answers as before when %s', async (_name, key, finnhub) => {
    vi.stubEnv('FINNHUB_API_KEY', key);
    serve(undefined, finnhub, healthcare[0]);
    const out = await run(handlerForDay());
    expect(out.status).toBe(200);
    expect(JSON.stringify(out.body)).not.toContain('scorecard');
    expect(JSON.parse(aiCalls()[0].messages[0].content).candidates).toEqual(pickCandidates(request, 0).map(({ ticker, name, sector }) => ({ ticker, name, sector })));
    if (!key) expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('makes no lookups for a refused request', async () => {
    serve();
    await run(handlerForDay(), {});
    auth.result = { ok: false, status: 403, error: 'members-only' };
    await run(handlerForDay());
    auth.result = { ok: true, shared: false, uid: 'member-1' };
    expect(fetchMock).not.toHaveBeenCalled();
    const handler = makeHandler(() => ({ ok: false, retryAfterS: 60 }), () => 0);
    expect((await run(handler)).status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('addConcerns', () => {
  it('matches by ticker and ignores a reply that is not a list', () => {
    const ideas = checkIdeas([pick('LLY'), pick('UNH')], IDEA_LIST);
    expect(addConcerns(ideas, [{ ticker: 'UNH', concern: 'Rules may change.' }]).map(i => i.concern)).toEqual([undefined, 'Rules may change.']);
    expect(addConcerns(ideas, 'nonsense')).toEqual(ideas);
  });
});

describe('clip', () => {
  it('keeps short text and ends long text at a full sentence or word', async () => {
    const { clip } = await import('./_ideas.js');
    expect(clip(' Short. ')).toBe('Short.');
    const sentence = 'A steady business with loyal customers. '.repeat(20);
    const out = clip(sentence);
    expect(out.length).toBeLessThanOrEqual(600);
    expect(out.endsWith('customers.')).toBe(true);
    const words = 'word '.repeat(200);
    expect(clip(words).endsWith('word…')).toBe(true);
    expect(clip('很稳定的公司。'.repeat(100)).endsWith('。')).toBe(true);
  });
});
