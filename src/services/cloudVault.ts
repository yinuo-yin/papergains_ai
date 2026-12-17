/**
 * Firebase access for the encrypted vault. Loaded lazily, only when the
 * deployment has Firebase config and someone opens cloud sync.
 *
 * Firestore holds exactly one document per user: vaults/{uid}
 *   { envelope: string (encrypted JSON), rev: number, schema: 1, updatedAt: server time }
 * Security rules (firestore.rules) let only that signed-in user read or write it.
 * The server never receives the passphrase, the recovery key, or plaintext.
 */
import type { VaultEnvelope } from '../crypto/vault';
import { parseEnvelope } from '../crypto/vault';

export interface CloudUser {
  uid: string;
  email: string | null;
}

export interface CloudVaultDoc {
  envelope: VaultEnvelope;
  rev: number;
}

/** Firestore documents are capped at 1 MiB; leave headroom. */
export const MAX_ENVELOPE_BYTES = 900_000;

export class CloudConflictError extends Error {
  constructor() {
    super('The vault was changed from another device.');
    this.name = 'CloudConflictError';
  }
}

// Read each variable directly so Vite can inline it (and drop emulator code in production).
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

export function isCloudConfigured(): boolean {
  return !!(config.apiKey && config.authDomain && config.projectId && config.appId);
}

async function load() {
  const [{ initializeApp, getApps }, auth, fs] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/firestore/lite'),
  ]);
  const app = getApps()[0] ?? initializeApp(config);
  const a = auth.getAuth(app);
  const db = fs.getFirestore(app);
  if (import.meta.env.VITE_FIREBASE_EMULATOR === '1') {
    auth.connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true });
    fs.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    // Emulator-only test hook (Google popup needs apis.google.com, unavailable in CI).
    (globalThis as unknown as Record<string, unknown>).__pgEmulatorSignIn = async (email: string, password: string) => {
      try { await auth.signInWithEmailAndPassword(a, email, password); }
      catch { await auth.createUserWithEmailAndPassword(a, email, password); }
    };
  }
  return { auth, fs, a, db };
}

let loading: ReturnType<typeof load> | null = null;
function sdk() {
  if (!isCloudConfigured()) throw new Error('Cloud sync is not set up on this site.');
  return (loading ??= load());
}

export async function watchUser(cb: (u: CloudUser | null) => void): Promise<() => void> {
  const { auth, a } = await sdk();
  return auth.onAuthStateChanged(a, u => cb(u ? { uid: u.uid, email: u.email } : null));
}

export type SignInFailure = 'redirect' | 'cancelled' | 'failed';

/** Popup blocked or unsupported (iPhone Safari, in-app browsers) -> use a redirect; closing the popup is not an error. */
export function classifySignInError(code: string | undefined): SignInFailure {
  if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') return 'redirect';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'cancelled';
  return 'failed';
}

/** Plain-language text for a failed sign-in. */
export function signInErrorMessage(e: unknown): string {
  if ((e as { code?: string })?.code === 'auth/unauthorized-domain') return "This address isn't allowed in Firebase yet.";
  return e instanceof Error ? e.message : String(e);
}

/** Once at startup: surfaces a failed redirect sign-in (success arrives via onAuthStateChanged). */
export async function checkRedirectResult(): Promise<void> {
  const { auth, a } = await sdk();
  await auth.getRedirectResult(a);
}

/** Call from a tap handler: the popup must open from a user gesture. Returns false if the user cancelled. */
export async function signInWithGoogle(): Promise<boolean> {
  const { auth, a } = await sdk();
  const provider = new auth.GoogleAuthProvider();
  try {
    await auth.signInWithPopup(a, provider);
    return true;
  } catch (e) {
    const kind = classifySignInError((e as { code?: string }).code);
    if (kind === 'cancelled') return false;
    if (kind === 'failed') throw e;
    await auth.signInWithRedirect(a, provider); // page navigates away; onAuthStateChanged resumes on return
    return true;
  }
}

export async function signOutCloud(): Promise<void> {
  const { auth, a } = await sdk();
  await auth.signOut(a);
}

export async function fetchVault(uid: string): Promise<CloudVaultDoc | null> {
  const { fs, db } = await sdk();
  const snap = await fs.getDoc(fs.doc(db, 'vaults', uid));
  if (!snap.exists()) return null;
  const d = snap.data() as { envelope: string; rev: number };
  return { envelope: parseEnvelope(d.envelope), rev: d.rev };
}

/**
 * Write the envelope if the cloud copy is still at `expectedRev`
 * (0 = must not exist yet). Returns the new rev.
 * Throws CloudConflictError if another device saved in between.
 */
export async function saveVault(uid: string, envelope: VaultEnvelope, expectedRev: number): Promise<number> {
  const json = JSON.stringify(envelope);
  if (json.length > MAX_ENVELOPE_BYTES) throw new Error('Your data is too large for one cloud vault (900 KB).');
  const { fs, db } = await sdk();
  const ref = fs.doc(db, 'vaults', uid);
  return fs.runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    const current = snap.exists() ? (snap.data() as { rev: number }).rev : 0;
    if (current !== expectedRev) throw new CloudConflictError();
    const rev = current + 1;
    tx.set(ref, { envelope: json, rev, schema: 1, updatedAt: fs.serverTimestamp() });
    return rev;
  });
}

export async function deleteVault(uid: string): Promise<void> {
  const { fs, db } = await sdk();
  await fs.deleteDoc(fs.doc(db, 'vaults', uid));
}
