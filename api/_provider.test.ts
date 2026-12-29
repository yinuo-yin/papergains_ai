import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CUT_SHORT_NOTE, DEFAULT_GEMINI_MODEL, DEFAULT_MODEL, ProviderError, claudeProvider, geminiProvider, readScreenshot } from './_provider';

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

describe('readScreenshot', () => {
  it('tells the model how to read a Robinhood list, and to skip crypto', async () => {
    fetchMock.mockResolvedValue(message('{"rows":[{"ticker":"AAPL","shares":2}]}'));
    await readScreenshot('sekret', 'aGk=', 'image/png');
    const { system } = JSON.parse(fetchMock.mock.calls[0][1].body);
    for (const part of ['Robinhood', 'Total return', 'cryptocurrency', 'buying power', 'perShare', 'cashKind', 'without column headings']) expect(system).toContain(part);
  });
});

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
    expect(body).toMatchObject({ model: DEFAULT_MODEL, system: 'rules', output_config: { effort: 'medium' } });
    expect(body).not.toHaveProperty('tools');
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

const reply = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
const codeOf = (p: Promise<unknown>) => p.then(() => 'ok', (e: ProviderError) => e.code);

describe('claudeProvider lookups', () => {
  const toolUse = (...tickers: string[]) => json({
    id: 'msg_t', type: 'message', role: 'assistant', model: DEFAULT_MODEL, stop_reason: 'tool_use', stop_sequence: null,
    content: [{ type: 'thinking', thinking: '', signature: 's' }, ...tickers.map(ticker => ({ type: 'tool_use', id: `id-${ticker}`, name: 'look_up', input: { ticker } }))],
    usage: { input_tokens: 10, output_tokens: 5 },
  });
  const bodies = () => fetchMock.mock.calls.map(c => JSON.parse(c[1].body));
  const askWith = (lookUp: (t: string) => Promise<string>) => claudeProvider('k', undefined, lookUp).send([{ role: 'user', content: 'q' }]);

  it('runs the calls and sends every result back after the whole reply', async () => {
    fetchMock.mockResolvedValueOnce(toolUse('AAPL', 'MSFT')).mockResolvedValueOnce(message('done'));
    expect(await askWith(async t => `${t} data`)).toBe('done');
    const [first, second] = bodies();
    expect(first.tools[0].name).toBe('look_up');
    expect(second.messages[1].content.map((b: { type: string }) => b.type)).toEqual(['thinking', 'tool_use', 'tool_use']);
    expect(second.messages[2].content).toEqual([
      { type: 'tool_result', tool_use_id: 'id-AAPL', content: 'AAPL data' },
      { type: 'tool_result', tool_use_id: 'id-MSFT', content: 'MSFT data' },
    ]);
  });

  it('keeps what was written before a lookup', async () => {
    const reply = await toolUse('AAPL').json() as { content: object[] };
    reply.content.splice(1, 0, { type: 'text', text: 'Checking AAPL.' });
    fetchMock.mockResolvedValueOnce(json(reply)).mockResolvedValueOnce(message('done'));
    expect(await askWith(async () => 'data')).toBe('Checking AAPL.\n\n' + 'done');
  });

  it('still answers when a lookup throws', async () => {
    fetchMock.mockResolvedValueOnce(toolUse('AAPL')).mockResolvedValueOnce(message('done'));
    expect(await askWith(async () => { throw new Error('boom'); })).toBe('done');
    expect(bodies()[1].messages[2].content[0]).toMatchObject({ tool_use_id: 'id-AAPL', is_error: true });
  });

  it('stops offering the tool after three rounds', async () => {
    fetchMock.mockImplementation(async () => (bodies().at(-1).tool_choice ? message('enough') : toolUse('AAPL')));
    const lookUp = vi.fn(async () => 'data');
    expect(await askWith(lookUp)).toBe('enough');
    expect(lookUp).toHaveBeenCalledTimes(3);
    expect(bodies().at(-1).tool_choice).toEqual({ type: 'none' });
  });

  it('runs six lookups at most', async () => {
    const tickers = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    fetchMock.mockResolvedValueOnce(toolUse(...tickers)).mockResolvedValueOnce(message('done'));
    const lookUp = vi.fn(async () => 'data');
    await askWith(lookUp);
    expect(lookUp).toHaveBeenCalledTimes(6);
    expect(bodies()[1].messages[2].content[7]).toMatchObject({ is_error: true });
  });
});

describe('geminiProvider', () => {
  it('sends the key in a header, never the URL, and maps roles and the system text', async () => {
    fetchMock.mockResolvedValue(reply('hi there'));
    const answer = await geminiProvider('sekret').send([
      { role: 'system', content: 'rules' }, { role: 'user', content: 'q1' }, { role: 'assistant', content: 'a1' }, { role: 'user', content: 'q2' },
    ]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(answer).toBe('hi there');
    expect(url).toBe(`https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_GEMINI_MODEL}:generateContent`);
    expect(url).not.toContain('sekret');
    expect(init.headers['x-goog-api-key']).toBe('sekret');
    const body = JSON.parse(init.body);
    expect(body.systemInstruction.parts[0].text).toBe('rules');
    expect(body.contents.map((c: { role: string }) => c.role)).toEqual(['user', 'model', 'user']);
    expect(body.generationConfig.maxOutputTokens).toBeGreaterThan(0);
  });

  it('uses the configured model', async () => {
    fetchMock.mockResolvedValue(reply('x'));
    await geminiProvider('k', 'gemini-custom').send([{ role: 'user', content: 'q' }]);
    expect(fetchMock.mock.calls[0][0]).toContain('/models/gemini-custom:generateContent');
  });

  it('maps 429 to rate-limited, and other failures, throws and empty answers to buddy-unavailable', async () => {
    const send = () => geminiProvider('k', undefined, []).send([{ role: 'user', content: 'q' }]); // no fallback here
    fetchMock.mockResolvedValueOnce(new Response('{"error":"quota for key k"}', { status: 429 }));
    expect(await codeOf(send())).toBe('rate-limited');
    fetchMock.mockResolvedValueOnce(new Response('oops', { status: 500 }));
    expect(await codeOf(send())).toBe('buddy-unavailable');
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 403 }));
    expect(await codeOf(send())).toBe('buddy-unavailable');
    fetchMock.mockRejectedValueOnce(new Error('network down'));
    expect(await codeOf(send())).toBe('buddy-unavailable');
    fetchMock.mockResolvedValueOnce(new Response('{"candidates":[{"finishReason":"SAFETY"}]}'));
    expect(await codeOf(send())).toBe('buddy-unavailable');
  });

  it('gives a short fixed reason for each failure, never upstream text', async () => {
    const reasonOf = (p: Promise<unknown>) => p.then(() => null, e => (e as ProviderError).reason);
    const send = () => geminiProvider('k', undefined, []).send([{ role: 'user', content: 'q' }]); // no fallback here
    fetchMock.mockResolvedValueOnce(new Response('{"error":"model not found for key k"}', { status: 404 }));
    expect(await reasonOf(send())).toBe('tried-404');
    fetchMock.mockRejectedValueOnce(new Error('network down'));
    expect(await reasonOf(send())).toBe('tried-network');
    fetchMock.mockRejectedValueOnce(Object.assign(new Error('t'), { name: 'TimeoutError' }));
    expect(await reasonOf(send())).toBe('tried-timeout');
    fetchMock.mockResolvedValueOnce(new Response('{"candidates":[]}'));
    expect(await reasonOf(send())).toBe('empty-answer');
  });

  it('moves down the model list on busy, slow or missing models, but not on 4xx', async () => {
    const send = () => geminiProvider('k', 'main-m', ['next-m', 'lite-m']).send([{ role: 'user', content: 'q' }]);
    fetchMock.mockResolvedValueOnce(new Response('busy', { status: 503 }));
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 404 }));
    fetchMock.mockResolvedValueOnce(new Response('{"candidates":[{"content":{"parts":[{"text":"hi"}]}}]}'));
    expect(await send()).toBe('hi');
    expect(String(fetchMock.mock.calls.at(-1)?.[0])).toContain('lite-m');
    fetchMock.mockClear();
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 403 }));
    await send().catch(() => null);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockClear();
    fetchMock.mockResolvedValue(new Response('busy', { status: 503 }));
    const e = await send().then(() => null, err => err as ProviderError);
    expect(e?.reason).toBe('tried-503-503-503');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    fetchMock.mockReset();
  });

  it('skips thought parts and marks an answer that hit the token limit', async () => {
    const send = () => geminiProvider('k', undefined, []).send([{ role: 'user', content: 'q' }]);
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ candidates: [{ finishReason: 'MAX_TOKENS',
      content: { parts: [{ text: 'thinking...', thought: true }, { text: '1. Overlap' }] } }] })));
    expect(await send()).toBe('1. Overlap' + CUT_SHORT_NOTE);
  });
});
