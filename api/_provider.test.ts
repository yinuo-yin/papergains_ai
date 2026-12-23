import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CUT_SHORT_NOTE, DEFAULT_MODEL, ProviderError, claudeProvider } from './_provider';

const fetchMock = vi.fn();
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => vi.unstubAllGlobals());

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const message = (text: string, stop_reason = 'end_turn') => json({
  id: 'msg_1', type: 'message', role: 'assistant', model: DEFAULT_MODEL, stop_reason, stop_sequence: null,
  content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text }],
  usage: { input_tokens: 10, output_tokens: 5 },
});
const apiError = (status: number, type: string, message = 'secret upstream detail') => json({ type: 'error', error: { type, message } }, status);
const failure = (p: Promise<unknown>) => p.then(() => null, (e: ProviderError) => ({ code: e.code, reason: e.reason, message: e.message }));
const ask = (key = 'sekret', model?: string) => claudeProvider(key, model).send([{ role: 'user', content: 'q' }]);

describe('claudeProvider', () => {
  it('sends the key in a header, the rules as system text, and the turns in order', async () => {
    fetchMock.mockResolvedValue(message('hi there'));
    const answer = await claudeProvider('sekret').send([
      { role: 'system', content: 'rules' }, { role: 'user', content: 'q1' }, { role: 'assistant', content: 'a1' }, { role: 'user', content: 'q2' },
    ]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(answer).toBe('hi there');
    expect(String(url)).toBe('https://api.anthropic.com/v1/messages');
    expect(String(url)).not.toContain('sekret');
    const headers = new Headers(init.headers);
    expect(headers.get('x-api-key') ?? headers.get('authorization')).toContain('sekret');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ model: DEFAULT_MODEL, system: 'rules', output_config: { effort: 'low' } });
    expect(body.messages.map((m: { role: string }) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(body.max_tokens).toBeGreaterThan(0);
  });

  it('uses the configured model', async () => {
    fetchMock.mockResolvedValue(message('x'));
    await ask('k', 'claude-custom');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).model).toBe('claude-custom');
  });

  it('marks an answer that hit the token limit as cut short', async () => {
    fetchMock.mockResolvedValue(message('partial', 'max_tokens'));
    expect(await ask()).toBe('partial' + CUT_SHORT_NOTE);
  });

  it.each([
    ['a used-up prepaid balance', () => apiError(402, 'billing_error'), { code: 'budget-used' }],
    ['an empty balance sent as a 400', () => apiError(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API. secret upstream detail'), { code: 'budget-used' }],
    ['any other bad request', () => apiError(400, 'invalid_request_error'), { code: 'buddy-unavailable', reason: 'upstream-400' }],
    ['a rate limit', () => apiError(429, 'rate_limit_error'), { code: 'rate-limited' }],
    ['a bad key', () => apiError(401, 'authentication_error'), { code: 'buddy-unavailable', reason: 'upstream-401' }],
    ['a refusal', () => message('', 'refusal'), { code: 'buddy-unavailable', reason: 'declined' }],
    ['an empty answer', () => message('  '), { code: 'buddy-unavailable', reason: 'empty-answer' }],
  ] as const)('turns %s into a short code without the upstream text', async (_name, res, expected) => {
    fetchMock.mockImplementation(async () => res());
    const err = await failure(ask());
    expect(err).toMatchObject(expected);
    expect(JSON.stringify(err)).not.toContain('secret upstream detail');
  });

  it('reports a network failure as a short code', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    expect(await failure(ask())).toMatchObject({ code: 'buddy-unavailable', reason: 'network' });
  });
});
