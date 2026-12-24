import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { MemberAccess } from './_auth';
import { MAX_IMAGE_CHARS, SCREENSHOT_LIMITS, makeHandler } from './import-screenshot';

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
const apiError = (status: number, type: string, text = 'secret upstream detail') => async () => json({ type: 'error', error: { type, message: text } }, status);
const rows = [{ ticker: 'AAPL', shares: 10, costPerShare: 190 }];
const picture = { image: '/9j/AAAA', mediaType: 'image/jpeg' };

function run(handler: ReturnType<typeof makeHandler>, body: unknown = picture, method = 'POST') {
  const out = { status: 200, body: undefined as unknown };
  const res = {
    status(code: number) { out.status = code; return res; },
    setHeader() {},
    json(b: unknown) { out.body = b; return res; },
  };
  return handler({ method, body, headers: {} } as never, res as never).then(() => out);
}

describe('/api/import-screenshot', () => {
  it('sends the image before the text with a JSON schema, and returns the rows', async () => {
    fetchMock.mockImplementation(message(JSON.stringify({ rows })));
    expect(await run(makeHandler())).toEqual({ status: 200, body: { rows } });
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent.model).toBe('claude-haiku-5-5');
    expect(sent.messages[0].content[0]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: '/9j/AAAA' } });
    expect(sent.messages[0].content[1].type).toBe('text');
    expect(sent.output_config.format).toMatchObject({ type: 'json_schema', schema: { additionalProperties: false, required: ['rows'] } });
  });

  it('refuses non-members without calling the AI', async () => {
    auth.result = { ok: false, status: 403, error: 'members-only' };
    expect(await run(makeHandler())).toMatchObject({ status: 403 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['a GET', picture, 'GET', 405],
    ['a wrong type', { image: 'R0lGOD', mediaType: 'image/gif' }, 'POST', 400],
    ['a mislabelled file', { image: 'R0lGOD', mediaType: 'image/png' }, 'POST', 400],
    ['no picture', {}, 'POST', 400],
    ['an oversized picture', { image: '/9j/' + 'A'.repeat(MAX_IMAGE_CHARS), mediaType: 'image/jpeg' }, 'POST', 413],
  ])('refuses %s', async (_name, body, method, status) => {
    expect((await run(makeHandler(), body, method)).status).toBe(status);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses the 11th of the day', async () => {
    fetchMock.mockImplementation(message(JSON.stringify({ rows })));
    const handler = makeHandler();
    for (let i = 0; i < SCREENSHOT_LIMITS.perDay; i++) expect((await run(handler)).status).toBe(200);
    expect(await run(handler)).toMatchObject({ status: 429, body: { error: 'rate-limited' } });
    expect(fetchMock).toHaveBeenCalledTimes(SCREENSHOT_LIMITS.perDay);
  });

  it('does not count failed reads toward the day, up to a looser cap', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const good = message(JSON.stringify({ rows }));
    const bad = message('{"rows":[]}');
    const handler = makeHandler();
    const read = async (upstream: typeof good) => {
      vi.advanceTimersByTime(7 * 60_000); // under the hourly limit
      fetchMock.mockImplementation(upstream);
      return (await run(handler)).status;
    };
    for (let i = 0; i < SCREENSHOT_LIMITS.attemptsPerDay - SCREENSHOT_LIMITS.perDay; i++) expect(await read(bad)).toBe(422);
    for (let i = 0; i < SCREENSHOT_LIMITS.perDay; i++) expect(await read(good)).toBe(200);
    expect(await read(good)).toBe(429);
    vi.useRealTimers();
  });

  it('holds failed reads to the hourly limit', async () => {
    fetchMock.mockImplementation(apiError(500, 'api_error'));
    const handler = makeHandler();
    for (let i = 0; i < SCREENSHOT_LIMITS.perHour; i++) await run(handler);
    expect((await run(handler)).status).toBe(429);
  });

  it('refuses a second request while one is running', async () => {
    let release = () => {};
    fetchMock.mockImplementation(() => new Promise(resolve => { release = () => resolve(message(JSON.stringify({ rows }))()); }));
    const handler = makeHandler();
    const first = run(handler);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect((await run(handler)).status).toBe(429);
    release();
    expect((await first).status).toBe(200);
  });

  it.each([
    ['a refusal', message('', 'refusal'), 422, 'unreadable', 'stop-refusal'],
    ['a cut-off reply', message(JSON.stringify({ rows }), 'max_tokens'), 422, 'unreadable', 'stop-max-tokens'],
    ['bad JSON', message('{"rows":['), 422, 'unreadable', 'bad-json'],
    ['no rows', message('{"rows":[]}'), 422, 'unreadable', 'no-rows'],
    ['a used-up balance', apiError(402, 'billing_error'), 503, 'budget-used', undefined],
    ['an empty balance sent as a 400', apiError(400, 'invalid_request_error', 'Your credit balance is too low'), 503, 'budget-used', undefined],
    ['a rate limit', apiError(429, 'rate_limit_error'), 429, 'rate-limited', undefined],
    ['a server error', apiError(500, 'api_error'), 503, 'unavailable', 'upstream-500'],
  ])('answers %s with a short code', async (_name, upstream, status, error, reason) => {
    fetchMock.mockImplementation(upstream);
    const out = await run(makeHandler());
    expect(out).toMatchObject({ status, body: { error } });
    expect((out.body as { reason?: string }).reason).toBe(reason);
    expect(JSON.stringify(out.body)).not.toMatch(/credit balance|api_error/);
  });
});
