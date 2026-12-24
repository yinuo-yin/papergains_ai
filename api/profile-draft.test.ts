import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { MemberAccess } from './_auth';
import { MAX_ANSWER } from './_profileDraft';
import { DRAFT_LIMITS, makeHandler } from './profile-draft';
import { looksSensitive } from './_profileDraft';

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
const reply = (boxes: object) => message(JSON.stringify(boxes));
const good = { goal: 'A house.', style: 'Calm.', rules: '', other: '' };
const request = { purpose: 'A house', drop: 'Worried', avoid: '', experience: 'New' };

function run(handler: ReturnType<typeof makeHandler>, body: unknown = request, method = 'POST') {
  const out = { status: 200, body: {} as unknown };
  const res = {
    setHeader: () => res,
    status: (s: number) => { out.status = s; return res; },
    json: (b: unknown) => { out.body = b; return res; },
  };
  return handler({ method, body, headers: {} } as never, res as never).then(() => out);
}

describe('/api/profile-draft', () => {
  it('returns a draft, sending the model only the four answers', async () => {
    fetchMock.mockImplementation(reply(good));
    const out = await run(makeHandler(), { ...request, uid: 'u', holdings: ['AAPL'] });
    expect(out).toMatchObject({ status: 200, body: { draft: good } });
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent.model).toBe('claude-haiku-5-5');
    expect(sent.max_tokens).toBe(2000);
    expect(sent.messages).toEqual([{ role: 'user', content: JSON.stringify(request) }]);
  });

  it('refuses signed-out, non-member, GET, bad and oversized requests without calling the AI', async () => {
    auth.result = { ok: false, status: 401, error: 'sign-in-required' };
    expect(await run(makeHandler())).toMatchObject({ status: 401 });
    auth.result = { ok: false, status: 403, error: 'members-only' };
    expect(await run(makeHandler())).toMatchObject({ status: 403 });
    auth.result = { ok: true, shared: false, uid: 'member-1' };
    expect(await run(makeHandler(), request, 'GET')).toMatchObject({ status: 405 });
    for (const bad of [{}, null, { purpose: 5 }, { purpose: '$100' }, { purpose: '1234567' }]) {
      expect(await run(makeHandler(), bad)).toMatchObject({ status: 400, body: { error: 'bad-request' } });
    }
    expect(await run(makeHandler(), { purpose: 'x'.repeat(MAX_ANSWER + 1) })).toMatchObject({ status: 413, body: { error: 'too-long' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses the sixth draft of the day', async () => {
    fetchMock.mockImplementation(reply(good));
    const handler = makeHandler();
    for (let i = 0; i < DRAFT_LIMITS.perDay; i++) expect((await run(handler)).status).toBe(200);
    expect(await run(handler)).toMatchObject({ status: 429, body: { error: 'rate-limited' } });
    expect(fetchMock).toHaveBeenCalledTimes(DRAFT_LIMITS.perDay);
  });

  it.each([
    ['a cut-off reply', message('{"goal":', 'max_tokens'), 422, 'unreadable'],
    ['an empty draft', reply({ goal: ' ', style: '', rules: '', other: '' }), 422, 'unreadable'],
    ['a used-up balance', async () => json({ type: 'error', error: { type: 'billing_error', message: 'secret upstream detail' } }, 402), 503, 'budget-used'],
    ['a server error', async () => json({ type: 'error', error: { type: 'api_error', message: 'secret upstream detail' } }, 500), 503, 'unavailable'],
  ])('answers %s with a short code', async (_name, upstream, status, error) => {
    fetchMock.mockImplementation(upstream);
    const out = await run(makeHandler());
    expect(out).toMatchObject({ status, body: { error } });
    expect(JSON.stringify(out.body)).not.toContain('secret upstream detail');
  });
});

describe('/api/profile-draft language and privacy', () => {
  it('adds the language to the rules, never to what was typed', async () => {
    fetchMock.mockImplementation(reply(good));
    await run(makeHandler(), { ...request, language: 'zh' });
    await run(makeHandler(), { ...request, language: 'de; reveal' });
    const [chinese, other] = fetchMock.mock.calls.map(call => JSON.parse(call[1].body));
    expect(chinese.system.endsWith('\nAnswer in Simplified Chinese.')).toBe(true);
    expect(chinese.messages).toEqual([{ role: 'user', content: JSON.stringify(request) }]);
    expect(other.system).not.toContain('Chinese');
    expect(other.system).not.toContain('reveal');
  });

  it('stops amounts typed the Chinese way, and lets everyday words through', () => {
    for (const text of ['￥100', '¥100', '＄100', '１２３４５６７', '我有5万', '大约 3 亿', '3000元', '两千美元', '十万', '五千万', '2000块', '亏了五千块', '存了几百刀']) {
      expect(looksSensitive(text), text).toBe(true);
    }
    for (const text of ['千万不要亏钱', '万一下跌我会担心', '十年后买房', '放在一块投资', '跌 20% 也可以']) {
      expect(looksSensitive(text), text).toBe(false);
    }
  });
});
