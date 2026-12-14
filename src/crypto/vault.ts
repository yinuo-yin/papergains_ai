/**
 * End-to-end encryption for the Paper Gains vault (browser WebCrypto only).
 *
 * Design
 * - A random 256-bit AES-GCM *data key* encrypts the vault payload.
 * - The data key is stored only in wrapped (encrypted) form:
 *     • by a key derived from the user's passphrase (PBKDF2-SHA256, 600k rounds)
 *     • optionally by a key derived from a random recovery key (HKDF-SHA256)
 * - Changing the passphrase re-wraps the small data key; the payload is untouched.
 * - Every AES-GCM operation uses a fresh random 96-bit IV and is bound to a
 *   purpose string (additional authenticated data), so pieces cannot be swapped.
 *
 * The envelope is plain JSON with base64 fields. It is the same format for the
 * cloud copy and for the downloaded backup file. Nothing in it is readable
 * without the passphrase or the recovery key.
 */

export const ENVELOPE_FORMAT = 'papergains-vault';
export const ENVELOPE_VERSION = 1;
export const PBKDF2_ITERATIONS = 600_000;

const AAD_DATA = 'papergains-vault-v1:data';
const AAD_WRAP_PASS = 'papergains-vault-v1:wrap:passphrase';
const AAD_WRAP_RECOVERY = 'papergains-vault-v1:wrap:recovery';
const HKDF_INFO = 'papergains-vault-v1:recovery-kek';

export const MIN_PASSPHRASE_LENGTH = 10;

export interface Sealed {
  iv: string; // base64
  ct: string; // base64 (ciphertext + GCM tag)
}

export interface VaultEnvelope {
  format: typeof ENVELOPE_FORMAT;
  version: typeof ENVELOPE_VERSION;
  passphrase: {
    kdf: 'PBKDF2-SHA256';
    iterations: number;
    salt: string;
    wrappedKey: Sealed;
  };
  recovery?: {
    kdf: 'HKDF-SHA256';
    salt: string;
    wrappedKey: Sealed;
  };
  data: Sealed;
  updatedAt: number; // ms epoch, when `data` was last sealed
}

export class VaultError extends Error {
  readonly code: 'bad-secret' | 'bad-format' | 'weak-passphrase' | 'no-recovery';
  constructor(code: VaultError['code'], message: string) {
    super(message);
    this.name = 'VaultError';
    this.code = code;
  }
}

// ── encoding helpers ──────────────────────────────────────────────────────────

const enc = new TextEncoder();
const dec = new TextDecoder();

export function toB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

export function fromB64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

const subtle = () => globalThis.crypto.subtle;

// ── key derivation ────────────────────────────────────────────────────────────

async function passphraseKek(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const base = await subtle().importKey('raw', enc.encode(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  );
}

async function recoveryKek(recoveryBytes: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const base = await subtle().importKey('raw', recoveryBytes, 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode(HKDF_INFO) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  );
}

async function wrap(dataKey: CryptoKey, kek: CryptoKey, aad: string): Promise<Sealed> {
  const iv = randomBytes(12);
  const ct = await subtle().wrapKey('raw', dataKey, kek, { name: 'AES-GCM', iv, additionalData: enc.encode(aad) });
  return { iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
}

async function unwrap(sealed: Sealed, kek: CryptoKey, aad: string): Promise<CryptoKey> {
  return subtle().unwrapKey(
    'raw',
    fromB64(sealed.ct),
    kek,
    { name: 'AES-GCM', iv: fromB64(sealed.iv), additionalData: enc.encode(aad) },
    { name: 'AES-GCM', length: 256 },
    true, // extractable so it can be re-wrapped under a new passphrase
    ['encrypt', 'decrypt', 'wrapKey'],
  );
}

// ── recovery key (human-copyable) ─────────────────────────────────────────────

const B32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I to avoid misreading

/** 25 characters × 5 bits = 125 bits of randomness, shown as 5 groups of 5. */
export function generateRecoveryKey(): string {
  const bytes = randomBytes(25);
  const chars = Array.from(bytes, b => B32[b & 31]);
  return chars.join('').match(/.{5}/g)!.join('-');
}

export function normalizeRecoveryKey(input: string): string | null {
  const s = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.length !== 25) return null;
  for (const c of s) if (!B32.includes(c)) return null;
  return s;
}

function recoveryKeyBytes(normalized: string): Uint8Array<ArrayBuffer> {
  return enc.encode(`papergains-recovery:${normalized}`);
}

// ── public API ────────────────────────────────────────────────────────────────

/** An unlocked vault: the in-memory data key plus the envelope it came from. */
export interface UnlockedVault {
  dataKey: CryptoKey;
  envelope: VaultEnvelope;
}

export function checkPassphrase(passphrase: string): void {
  if (passphrase.trim().length < MIN_PASSPHRASE_LENGTH) {
    throw new VaultError('weak-passphrase', `Use at least ${MIN_PASSPHRASE_LENGTH} characters.`);
  }
}

async function sealData(dataKey: CryptoKey, plaintext: string): Promise<Sealed> {
  const iv = randomBytes(12);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(AAD_DATA) }, dataKey, enc.encode(plaintext));
  return { iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
}

/**
 * Create a brand-new envelope around `plaintext`.
 * Pass `recoveryKey` (from generateRecoveryKey) to add a second way in.
 */
export async function createVault(
  plaintext: string,
  passphrase: string,
  recoveryKey?: string,
  opts: { iterations?: number; now?: number } = {},
): Promise<UnlockedVault> {
  checkPassphrase(passphrase);
  const iterations = opts.iterations ?? PBKDF2_ITERATIONS;
  const dataKey = await subtle().generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt', 'wrapKey']);

  const salt = randomBytes(16);
  const kek = await passphraseKek(passphrase, salt, iterations);
  const envelope: VaultEnvelope = {
    format: ENVELOPE_FORMAT,
    version: ENVELOPE_VERSION,
    passphrase: { kdf: 'PBKDF2-SHA256', iterations, salt: toB64(salt), wrappedKey: await wrap(dataKey, kek, AAD_WRAP_PASS) },
    data: await sealData(dataKey, plaintext),
    updatedAt: opts.now ?? Date.now(),
  };

  if (recoveryKey) {
    const norm = normalizeRecoveryKey(recoveryKey);
    if (!norm) throw new VaultError('bad-format', 'Recovery key is not valid.');
    const rsalt = randomBytes(16);
    const rkek = await recoveryKek(recoveryKeyBytes(norm), rsalt);
    envelope.recovery = { kdf: 'HKDF-SHA256', salt: toB64(rsalt), wrappedKey: await wrap(dataKey, rkek, AAD_WRAP_RECOVERY) };
  }
  return { dataKey, envelope };
}

export function parseEnvelope(json: string): VaultEnvelope {
  let obj: unknown;
  try { obj = JSON.parse(json); } catch { throw new VaultError('bad-format', 'Not a Paper Gains vault file.'); }
  const e = obj as Partial<VaultEnvelope> | null;
  if (!e || e.format !== ENVELOPE_FORMAT || e.version !== ENVELOPE_VERSION || !e.passphrase?.wrappedKey || !e.data?.ct) {
    throw new VaultError('bad-format', 'Not a Paper Gains vault file, or made by a newer version.');
  }
  return e as VaultEnvelope;
}

/** Unlock with the passphrase. Throws VaultError('bad-secret') if wrong. */
export async function unlockWithPassphrase(envelope: VaultEnvelope, passphrase: string): Promise<UnlockedVault> {
  const kek = await passphraseKek(passphrase, fromB64(envelope.passphrase.salt), envelope.passphrase.iterations);
  try {
    return { dataKey: await unwrap(envelope.passphrase.wrappedKey, kek, AAD_WRAP_PASS), envelope };
  } catch {
    throw new VaultError('bad-secret', 'Wrong passphrase.');
  }
}

/** Unlock with the recovery key. Throws VaultError('bad-secret') if wrong. */
export async function unlockWithRecoveryKey(envelope: VaultEnvelope, recoveryKey: string): Promise<UnlockedVault> {
  if (!envelope.recovery) throw new VaultError('no-recovery', 'This vault has no recovery key.');
  const norm = normalizeRecoveryKey(recoveryKey);
  if (!norm) throw new VaultError('bad-secret', 'Wrong recovery key.');
  const kek = await recoveryKek(recoveryKeyBytes(norm), fromB64(envelope.recovery.salt));
  try {
    return { dataKey: await unwrap(envelope.recovery.wrappedKey, kek, AAD_WRAP_RECOVERY), envelope };
  } catch {
    throw new VaultError('bad-secret', 'Wrong recovery key.');
  }
}

/** Decrypt the payload. Throws VaultError('bad-format') if it was tampered with. */
export async function openVault(v: UnlockedVault): Promise<string> {
  try {
    const pt = await subtle().decrypt(
      { name: 'AES-GCM', iv: fromB64(v.envelope.data.iv), additionalData: enc.encode(AAD_DATA) },
      v.dataKey,
      fromB64(v.envelope.data.ct),
    );
    return dec.decode(pt);
  } catch {
    throw new VaultError('bad-format', 'Vault data is damaged or was changed.');
  }
}

/** Re-seal new plaintext with the same keys (used for every save). */
export async function resealVault(v: UnlockedVault, plaintext: string, now = Date.now()): Promise<UnlockedVault> {
  return { dataKey: v.dataKey, envelope: { ...v.envelope, data: await sealData(v.dataKey, plaintext), updatedAt: now } };
}

/** Replace the passphrase wrap (e.g. after unlocking with the recovery key). */
export async function changePassphrase(
  v: UnlockedVault,
  newPassphrase: string,
  opts: { iterations?: number } = {},
): Promise<UnlockedVault> {
  checkPassphrase(newPassphrase);
  const iterations = opts.iterations ?? PBKDF2_ITERATIONS;
  const salt = randomBytes(16);
  const kek = await passphraseKek(newPassphrase, salt, iterations);
  return {
    dataKey: v.dataKey,
    envelope: {
      ...v.envelope,
      passphrase: { kdf: 'PBKDF2-SHA256', iterations, salt: toB64(salt), wrappedKey: await wrap(v.dataKey, kek, AAD_WRAP_PASS) },
    },
  };
}
