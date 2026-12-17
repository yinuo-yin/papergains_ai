/**
 * "Remember this device": the data key, wrapped by a non-extractable AES-GCM key
 * that lives in IndexedDB (per uid). The wrapped key sits in localStorage. Anyone
 * who can run code in this browser profile can open the vault, so it is opt-in.
 */
import { generateDeviceKey, unwrapFromDevice, wrapForDevice, type Sealed } from '../crypto/vault';

const DB_NAME = 'pg-vault';
const STORE = 'device-keys';
const storageKey = (uid: string) => `pg:vault:remembered:${uid}`;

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

/** The remembered data key, or null if none (or it no longer opens, in which case it is dropped). */
export async function recallDevice(uid: string): Promise<CryptoKey | null> {
  const raw = localStorage.getItem(storageKey(uid));
  if (!raw) return null;
  try {
    const deviceKey = await withStore<CryptoKey | undefined>('readonly', s => s.get(uid));
    if (!deviceKey) throw new Error('missing device key');
    return await unwrapFromDevice(JSON.parse(raw) as Sealed, deviceKey);
  } catch {
    await forgetDevice(uid);
    return null;
  }
}

export async function forgetDevice(uid: string): Promise<void> {
  localStorage.removeItem(storageKey(uid));
  await withStore('readwrite', s => s.delete(uid)).catch(() => undefined);
}
