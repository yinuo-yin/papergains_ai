import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CUT_SHORT_NOTE, DEFAULT_GEMINI_MODEL, ProviderError, geminiProvider } from './_provider';

const fetchMock = vi.fn();
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => vi.unstubAllGlobals());

const reply = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
const codeOf = (p: Promise<unknown>) => p.then(() => 'ok', (e: ProviderError) => e.code);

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
