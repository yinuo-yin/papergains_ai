/**
 * Member check for /api/finnhub and /api/history, with no service-account secret:
 *  1. verify the Firebase ID token (RS256) against Google's public keys;
 *  2. ask Firestore (REST, with that same token) whether members/{uid} exists, so firestore.rules decide.
 * The leading underscore keeps Vercel from turning this file into a function of its own.
 * Unset FIREBASE_PROJECT_ID turns the whole check off, so self-hosted copies keep working.
 */
import type { JsonWebKey } from 'node:crypto';
import type { VercelRequest } from '@vercel/node';
import { DEMO_TICKERS } from './_demoTickers.js';

const KEYS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const CLOCK_SKEW_S = 60;
const MEMBER_TTL_MS = 10 * 60_000;
const NON_MEMBER_TTL_MS = 60_000; // short, so someone who just redeemed a code is not locked out
const DEFAULT_KEY_TTL_S = 3600;
const KEY_REFETCH_MIN_MS = 60_000; // an unknown kid may refetch Google's keys, but only this often
const MEMBER_CACHE_MAX = 500;
const SUB_MAX_LENGTH = 128;

export class TokenError extends Error {}

type Jwk = JsonWebKey & { kid: string };
let keyCache: { keys: Jwk[]; expires: number; fetchedAt: number } | null = null;
const memberCache = new Map<string, { member: boolean; expires: number }>();

/** Test hook: forget cached Google keys and memberships. */
export function resetAuthCaches(): void {
  keyCache = null;
  memberCache.clear();
}

const decode = (part: string): Uint8Array => Uint8Array.from(Buffer.from(part, 'base64url'));
const parseJson = (part: string): Record<string, unknown> => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

async function googleKeys(now: number, kid?: string): Promise<Jwk[]> {
  if (keyCache && keyCache.expires > now) {
    const unknownKid = kid !== undefined && !keyCache.keys.some(k => k.kid === kid);
    if (!unknownKid || now - keyCache.fetchedAt < KEY_REFETCH_MIN_MS) return keyCache.keys;
  }
  const res = await fetch(KEYS_URL);
  if (!res.ok) throw new Error(`Google keys returned ${res.status}`);
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? DEFAULT_KEY_TTL_S);
  const { keys } = await res.json() as { keys: Jwk[] };
  keyCache = { keys, expires: now + maxAge * 1000, fetchedAt: now };
  return keys;
}

/** Returns the uid of a valid Firebase ID token for this project; throws TokenError otherwise. */
export async function verifyIdToken(token: string, projectId: string, now = Date.now()): Promise<string> {
  const parts = token.split('.');
  if (parts.length !== 3) throw new TokenError('malformed token');
  let header: Record<string, unknown>;
  let claims: Record<string, unknown>;
  try { header = parseJson(parts[0]); claims = parseJson(parts[1]); } catch { throw new TokenError('malformed token'); }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new TokenError('unsupported token');

  const jwk = (await googleKeys(now, header.kid)).find(k => k.kid === header.kid);
  if (!jwk) throw new TokenError('unknown signing key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, decode(parts[2]), signed)) throw new TokenError('bad signature');

  const nowS = Math.floor(now / 1000);
  const { iss, aud, exp, iat, sub } = claims;
  if (iss !== `https://securetoken.google.com/${projectId}`) throw new TokenError('wrong issuer');
  if (aud !== projectId) throw new TokenError('wrong audience');
  if (typeof exp !== 'number' || exp <= nowS) throw new TokenError('token expired');
  if (typeof iat !== 'number' || iat > nowS + CLOCK_SKEW_S) throw new TokenError('token issued in the future');
  if (typeof sub !== 'string' || !sub || sub.length > SUB_MAX_LENGTH) throw new TokenError('no subject');
  return sub;
}

/** HTTP status, with a 403 counted as 'denied' only when Firestore says PERMISSION_DENIED (not API disabled, quota...). */
async function firestoreGet(projectId: string, path: string, token: string): Promise<number> {
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${path}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status !== 403) return res.status;
  const body = await res.json().catch(() => null) as { error?: { status?: string } } | null;
  return body?.error?.status === 'PERMISSION_DENIED' ? 403 : 502;
}

/** Member = has a members/{uid} doc, or is the owner (no doc; FIREBASE_OWNER_UID, else may list invites). */
async function lookUpMember(uid: string, token: string, projectId: string): Promise<boolean> {
  if (uid === process.env.FIREBASE_OWNER_UID) return true;
  const memberStatus = await firestoreGet(projectId, `members/${encodeURIComponent(uid)}`, token);
  if (memberStatus === 200) return true;
  if (memberStatus !== 404 && memberStatus !== 403) throw new Error(`Firestore returned ${memberStatus}`);
  const inviteStatus = await firestoreGet(projectId, 'invites?pageSize=1', token);
  if (inviteStatus === 200) return true;
  if (inviteStatus !== 403) throw new Error(`Firestore returned ${inviteStatus}`);
  return false;
}

export async function isMember(uid: string, token: string, projectId: string, now = Date.now()): Promise<boolean> {
  const hit = memberCache.get(uid);
  if (hit && hit.expires > now) return hit.member;
  const member = await lookUpMember(uid, token, projectId);
  if (memberCache.size >= MEMBER_CACHE_MAX) memberCache.delete(memberCache.keys().next().value!);
  memberCache.set(uid, { member, expires: now + (member ? MEMBER_TTL_MS : NON_MEMBER_TTL_MS) });
  return member;
}

/** The site owner: FIREBASE_OWNER_UID, else whoever the rules let list invites. `uid` must already be a verified member. */
export async function isOwner(req: VercelRequest, uid: string): Promise<boolean> {
  if (uid === process.env.FIREBASE_OWNER_UID) return true;
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
  if (!projectId || !token) return false;
  return await firestoreGet(projectId, 'invites?pageSize=1', token).catch(() => 0) === 200;
}

export type Access =
  /** `shared`: same answer for everyone, so a CDN may cache it (demo tickers, or auth is off). */
  | { ok: true; shared: boolean }
  | { ok: false; status: 401 | 403 | 502; error: string };

/** A verified member, with the uid the token proved. */
export type MemberAccess = { ok: true; shared: false; uid: string } | Extract<Access, { ok: false }>;

/** Check the Bearer token and membership. The caller has already decided that auth is on (projectId is set). */
async function authorizeMemberAt(req: VercelRequest, projectId: string): Promise<MemberAccess> {
  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
  if (!token) return { ok: false, status: 401, error: 'sign-in-required' };
  try {
    const uid = await verifyIdToken(token, projectId);
    return await isMember(uid, token, projectId)
      ? { ok: true, shared: false, uid }
      : { ok: false, status: 403, error: 'members-only' };
  } catch (e) {
    if (e instanceof TokenError) return { ok: false, status: 401, error: 'sign-in-required' };
    return { ok: false, status: 502, error: 'Could not check membership' };
  }
}

/** Decide whether this request may fetch data for `symbol`. */
export async function authorize(req: VercelRequest, symbol: string): Promise<Access> {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) return { ok: true, shared: true };
  if (DEMO_TICKERS.has(symbol.toUpperCase())) return { ok: true, shared: true };
  return authorizeMemberAt(req, projectId);
}

/** Members only, no demo exception, and closed (not open) when FIREBASE_PROJECT_ID is unset: for routes that spend a paid or limited key. */
export async function authorizeMember(req: VercelRequest): Promise<MemberAccess> {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) return { ok: false, status: 403, error: 'members-only' };
  return authorizeMemberAt(req, projectId);
}
