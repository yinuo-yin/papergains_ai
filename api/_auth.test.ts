import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { webcrypto } from 'node:crypto';
import { authorize, authorizeMember, isMember, resetAuthCaches, verifyIdToken, TokenError } from './_auth';

const PROJECT = 'demo-project';
const NOW = 1_800_000_000_000;
const b64 = (data: string | ArrayBuffer) => Buffer.from(typeof data === 'string' ? data : new Uint8Array(data)).toString('base64url');

async function newKey() {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  return { privateKey: pair.privateKey, jwk: { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' } };
}

const goodClaims = () => ({
  iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, sub: 'uid-1',
  iat: NOW / 1000 - 60, exp: NOW / 1000 + 3000,
});

async function sign(privateKey: webcrypto.CryptoKey, claims: object, kid = 'k1') {
  const head = b64(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
  const body = b64(JSON.stringify(claims));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64(sig)}`;
}

const fetchMock = vi.fn();
let key: Awaited<ReturnType<typeof newKey>>;

const jwksResponse = (maxAge = 3600) => new Response(JSON.stringify({ keys: [key.jwk] }), { headers: { 'cache-control': `public, max-age=${maxAge}` } });
const status = (code: number) => new Response(code === 403 ? '{"error":{"status":"PERMISSION_DENIED"}}' : '{}', { status: code });

beforeEach(async () => {
  key = await newKey();
  resetAuthCaches();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('FIREBASE_PROJECT_ID', PROJECT);
  vi.stubEnv('FIREBASE_OWNER_UID', '');
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('verifyIdToken', () => {
  it('accepts a valid token and returns the uid', async () => {
    fetchMock.mockResolvedValue(jwksResponse());
    expect(await verifyIdToken(await sign(key.privateKey, goodClaims()), PROJECT, NOW)).toBe('uid-1');
  });

  it.each([
    ['expired', { exp: NOW / 1000 - 1 }],
    ['wrong audience', { aud: 'other' }],
    ['wrong issuer', { iss: 'https://securetoken.google.com/other' }],
    ['issued in the future', { iat: NOW / 1000 + 3600 }],
    ['empty subject', { sub: '' }],
  ])('rejects %s', async (_name, override) => {
    fetchMock.mockResolvedValue(jwksResponse());
    await expect(verifyIdToken(await sign(key.privateKey, { ...goodClaims(), ...override }), PROJECT, NOW)).rejects.toBeInstanceOf(TokenError);
  });

  it('rejects a bad signature and an unknown key id', async () => {
    fetchMock.mockResolvedValue(jwksResponse());
    const other = await newKey();
    await expect(verifyIdToken(await sign(other.privateKey, goodClaims()), PROJECT, NOW)).rejects.toThrow('bad signature');
    await expect(verifyIdToken(await sign(key.privateKey, goodClaims(), 'nope'), PROJECT, NOW)).rejects.toThrow('unknown signing key');
  });

  it('rejects junk and non-RS256 tokens', async () => {
    await expect(verifyIdToken('abc', PROJECT, NOW)).rejects.toBeInstanceOf(TokenError);
    const none = `${b64('{"alg":"none"}')}.${b64('{}')}.`;
    await expect(verifyIdToken(none, PROJECT, NOW)).rejects.toBeInstanceOf(TokenError);
  });

  it('caches Google keys for max-age', async () => {
    fetchMock.mockImplementation(async () => jwksResponse(100));
    const token = await sign(key.privateKey, goodClaims());
    await verifyIdToken(token, PROJECT, NOW);
    await verifyIdToken(token, PROJECT, NOW + 99_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await verifyIdToken(token, PROJECT, NOW + 101_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('key rotation and limits', () => {
  it('refetches once on an unknown kid, at most once a minute', async () => {
    const stale = { ...key.jwk, kid: 'old' };
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ keys: [stale] }), { headers: { 'cache-control': 'max-age=3600' } }));
    await expect(verifyIdToken(await sign(key.privateKey, goodClaims(), 'k1'), PROJECT, NOW)).rejects.toThrow('unknown signing key');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockResolvedValue(jwksResponse());
    const token = await sign(key.privateKey, goodClaims(), 'k1');
    await expect(verifyIdToken(token, PROJECT, NOW + 30_000)).rejects.toThrow('unknown signing key');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await verifyIdToken(token, PROJECT, NOW + 61_000)).toBe('uid-1');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('rejects a subject longer than 128 characters', async () => {
    fetchMock.mockResolvedValue(jwksResponse());
    const token = await sign(key.privateKey, { ...goodClaims(), sub: 'x'.repeat(129) });
    await expect(verifyIdToken(token, PROJECT, NOW)).rejects.toBeInstanceOf(TokenError);
  });

  it('keeps at most 500 cached memberships, dropping the oldest', async () => {
    fetchMock.mockResolvedValue(status(200));
    for (let i = 0; i < 501; i++) await isMember(`u${i}`, 't', PROJECT, NOW);
    expect(fetchMock).toHaveBeenCalledTimes(501);
    await isMember('u500', 't', PROJECT, NOW);
    expect(fetchMock).toHaveBeenCalledTimes(501);
    await isMember('u0', 't', PROJECT, NOW);
    expect(fetchMock).toHaveBeenCalledTimes(502);
  });
});

describe('isMember', () => {
  it('looks up members/{uid} with the caller token and caches the answer for 10 minutes', async () => {
    fetchMock.mockResolvedValue(status(200));
    expect(await isMember('u1', 'tok', PROJECT, NOW)).toBe(true);
    expect(await isMember('u1', 'tok', PROJECT, NOW + 9 * 60_000)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/members/u1`);
    expect(fetchMock.mock.calls[0][1]).toEqual({ headers: { Authorization: 'Bearer tok' } });
    await isMember('u1', 'tok', PROJECT, NOW + 11 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('treats the owner (no member doc, may list invites) as a member', async () => {
    fetchMock.mockResolvedValueOnce(status(404)).mockResolvedValueOnce(status(200));
    expect(await isMember('owner', 'tok', PROJECT, NOW)).toBe(true);
    expect(fetchMock.mock.calls[1][0]).toContain('/documents/invites?pageSize=1');
  });

  it('knows the owner from FIREBASE_OWNER_UID without calling Firestore', async () => {
    vi.stubEnv('FIREBASE_OWNER_UID', 'owner');
    expect(await isMember('owner', 'tok', PROJECT, NOW)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a non-member, rechecking after a minute, and errors on a Firestore outage', async () => {
    fetchMock.mockResolvedValueOnce(status(404)).mockResolvedValueOnce(status(403));
    expect(await isMember('u2', 'tok', PROJECT, NOW)).toBe(false);
    expect(await isMember('u2', 'tok', PROJECT, NOW + 30_000)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fetchMock.mockResolvedValue(status(503));
    await expect(isMember('u3', 'tok', PROJECT, NOW)).rejects.toThrow();
  });
});

describe('Firestore 403', () => {
  it('is a non-member only for PERMISSION_DENIED; other 403s are errors', async () => {
    fetchMock.mockImplementation(async () => new Response('{"error":{"status":"PERMISSION_DENIED"}}', { status: 403 }));
    expect(await isMember('u8', 't', PROJECT, NOW)).toBe(false);
    fetchMock.mockImplementation(async () => new Response('{"error":{"status":"SERVICE_DISABLED"}}', { status: 403 }));
    await expect(isMember('u9', 't', PROJECT, NOW)).rejects.toThrow();
  });
});

describe('authorize', () => {
  const req = (authorization?: string) => ({ headers: authorization ? { authorization } : {} }) as never;

  it('is open when FIREBASE_PROJECT_ID is unset', async () => {
    vi.stubEnv('FIREBASE_PROJECT_ID', '');
    expect(await authorize(req(), 'TSLA')).toEqual({ ok: true, shared: true });
  });

  it('lets signed-out callers fetch demo tickers only', async () => {
    expect(await authorize(req(), 'aapl')).toEqual({ ok: true, shared: true });
    expect(await authorize(req(), 'TSLA')).toEqual({ ok: false, status: 401, error: 'sign-in-required' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 401 for a bad token, 403 for a non-member and data access for a member', async () => {
    const token = await sign(key.privateKey, { ...goodClaims(), iat: Date.now() / 1000 - 60, exp: Date.now() / 1000 + 3000 });
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes('securetoken')) return jwksResponse();
      return status(403);
    });
    expect(await authorize(req('Bearer garbage'), 'TSLA')).toMatchObject({ ok: false, status: 401 });
    expect(await authorize(req(`Bearer ${token}`), 'TSLA')).toMatchObject({ ok: false, status: 403 });

    resetAuthCaches();
    fetchMock.mockImplementation(async (url: string) => (url.includes('securetoken') ? jwksResponse() : status(200)));
    expect(await authorize(req(`Bearer ${token}`), 'TSLA')).toMatchObject({ ok: true, shared: false, uid: expect.any(String) });
  });

  it('does not let a bearer token or letter case widen the demo allowance', async () => {
    expect(await authorize(req(), '')).toMatchObject({ ok: false, status: 401 });
    expect(await authorize(req(), 'AAPLX')).toMatchObject({ ok: false, status: 401 });
    expect(await authorize(req('Bearer '), 'TSLA')).toMatchObject({ ok: false, status: 401 });
    expect(await authorize(req(), 'vti')).toEqual({ ok: true, shared: true });
  });
});

describe('authorizeMember', () => {
  const req = (authorization?: string) => ({ headers: authorization ? { authorization } : {} }) as never;

  it('is closed, not open, when FIREBASE_PROJECT_ID is unset', async () => {
    vi.stubEnv('FIREBASE_PROJECT_ID', '');
    expect(await authorizeMember(req('Bearer anything'))).toEqual({ ok: false, status: 403, error: 'members-only' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('has no demo exception: no token is a 401', async () => {
    expect(await authorizeMember(req())).toEqual({ ok: false, status: 401, error: 'sign-in-required' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 401 for a bad token, 403 for a non-member and ok for a member', async () => {
    const token = await sign(key.privateKey, { ...goodClaims(), iat: Date.now() / 1000 - 60, exp: Date.now() / 1000 + 3000 });
    fetchMock.mockImplementation(async (url: string) => (url.includes('securetoken') ? jwksResponse() : status(403)));
    expect(await authorizeMember(req('Bearer garbage'))).toMatchObject({ ok: false, status: 401 });
    expect(await authorizeMember(req(`Bearer ${token}`))).toMatchObject({ ok: false, status: 403, error: 'members-only' });

    resetAuthCaches();
    fetchMock.mockImplementation(async (url: string) => (url.includes('securetoken') ? jwksResponse() : status(200)));
    expect(await authorizeMember(req(`Bearer ${token}`))).toMatchObject({ ok: true, shared: false, uid: expect.any(String) });
  });
});
