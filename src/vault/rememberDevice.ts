/**
 * "Remember this device": the data key, wrapped by a non-extractable AES-GCM key
 * that lives in IndexedDB (per uid). The wrapped key sits in localStorage. Anyone
 * who can run code in this browser profile can open the vault, so it is opt-in.
 */
import { generateDeviceKey, unwrapFromDevice, wrapForDevice, type Sealed } from '../crypto/vault';

const DB_NAME = 'pg-vault';
const STORE = 'device-keys';
const KEY_PREFIX = 'pg:vault:remembered:';
const storageKey = (uid: string) => `${KEY_PREFIX}${uid}`;

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = run(d.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    d.close();
  }
}

export const isRemembered = (uid: string): boolean => localStorage.getItem(storageKey(uid)) !== null;

export async function rememberDevice(uid: string, dataKey: CryptoKey): Promise<void> {
  const deviceKey = await generateDeviceKey();
  await withStore('readwrite', s => s.put(deviceKey, uid));
  localStorage.setItem(storageKey(uid), JSON.stringify(await wrapForDevice(dataKey, deviceKey)));
}

export interface Recalled {
  key: CryptoKey | null;
  /** True when a remembered key existed but could not be used (it has been dropped). */
  failed: boolean;
}

/** The remembered data key, if any. A key that cannot be opened is dropped and reported as `failed`. */
export async function recallDevice(uid: string): Promise<Recalled> {
  const raw = localStorage.getItem(storageKey(uid));
  if (!raw) return { key: null, failed: false };
  try {
    const deviceKey = await withStore<CryptoKey | undefined>('readonly', s => s.get(uid));
    if (!deviceKey) throw new Error('missing device key');
    return { key: await unwrapFromDevice(JSON.parse(raw) as Sealed, deviceKey), failed: false };
  } catch {
    await forgetDevice(uid);
    return { key: null, failed: true };
  }
}

/** Drop remembered keys that belong to any account other than `uid`. */
export async function forgetOtherDevices(uid: string): Promise<void> {
  const others = Object.keys(localStorage)
    .filter(k => k.startsWith(KEY_PREFIX) && k !== storageKey(uid))
    .map(k => k.slice(KEY_PREFIX.length));
  await Promise.all(others.map(forgetDevice));
}

export async function forgetDevice(uid: string): Promise<void> {
  localStorage.removeItem(storageKey(uid));
  await withStore('readwrite', s => s.delete(uid)).catch(() => undefined);
}
