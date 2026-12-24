/**
 * Firebase access for the encrypted vault. Loaded lazily, only when the
 * deployment has Firebase config and someone opens cloud sync.
 *
 * Firestore holds exactly one document per user: vaults/{uid}
 *   { envelope: string (encrypted JSON), rev: number, schema: 1, updatedAt: server time }
 * Security rules (firestore.rules) let only that signed-in member read or write it.
 * Access is invite-only: members/{uid} exists once a code was redeemed; invites/{sha256(code)}
 * are created by the owner (OWNER_UID) and marked used in the same batch as the member doc.
 * The server never receives the passphrase, the recovery key, or plaintext.
 */
import type { VaultEnvelope } from '../crypto/vault';
import { parseEnvelope } from '../crypto/vault';
import { t, TextError, type Text } from '../i18n';

export interface CloudUser {
  uid: string;
  email: string | null;
}

export interface InviteRow { hash: string; createdAt: number | null; usedBy: string | null; label: string }
export interface MemberRow { uid: string; inviteHash: string; joinedAt: number | null }

export interface CloudVaultDoc {
  envelope: VaultEnvelope;
  rev: number;
}

/** Firestore documents are capped at 1 MiB; leave headroom. */
export const MAX_ENVELOPE_BYTES = 900_000;

export class CloudConflictError extends TextError {
  constructor() {
    super(() => t().vault.errors.changedElsewhere);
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

/** Optional shortcut: firestore.rules is what actually decides who the owner is. */
const OWNER_UID = import.meta.env.VITE_OWNER_UID as string | undefined;
export const isOwnerUid = (uid: string): boolean => !!OWNER_UID && uid === OWNER_UID;
export const MAX_LABEL_LENGTH = 40;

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
  if (!isCloudConfigured()) throw new TextError(() => t().vault.errors.notSetUp);
  return (loading ??= load());
}

export async function watchUser(cb: (u: CloudUser | null) => void): Promise<() => void> {
  const { auth, a } = await sdk();
  return auth.onAuthStateChanged(a, u => cb(u ? { uid: u.uid, email: u.email } : null));
}

/** Current user's Firebase ID token for /api calls, or null when signed out or sync is not set up. */
export async function getIdToken(): Promise<string | null> {
  if (!isCloudConfigured()) return null;
  const { a } = await sdk();
  await a.authStateReady();
  return (await a.currentUser?.getIdToken()) ?? null;
}

export type SignInFailure = 'redirect' | 'cancelled' | 'failed';

/** Popup blocked or unsupported (iPhone Safari, in-app browsers) -> use a redirect; closing the popup is not an error. */
export function classifySignInError(code: string | undefined): SignInFailure {
  if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') return 'redirect';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'cancelled';
  return 'failed';
}

/** Plain-language text for a failed sign-in. */
export function signInErrorMessage(e: unknown): Text {
  const code = (e as { code?: string })?.code;
  if (code === 'auth/unauthorized-domain') return () => t().vault.errors.unauthorizedDomain;
  if (e instanceof TextError) return e.text;
  if (!(e instanceof Error)) return () => String(e);
  // Firebase writes its own messages in English only.
  return () => (e.name === 'FirebaseError' ? t().vault.errors.cloud(String(code), e.message) : e.message);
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
  if (json.length > MAX_ENVELOPE_BYTES) throw new TextError(() => t().vault.errors.tooLarge);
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

// ── invite-only access ───────────────────────────────────────────────────────

const millis = (t: { toMillis(): number } | null | undefined): number | null => t?.toMillis() ?? null;

/** Owner: VITE_OWNER_UID if set, else an owner-only read (list one invite) that the rules allow only for the owner. */
export async function isOwner(uid: string): Promise<boolean> {
  if (isOwnerUid(uid)) return true;
  const { fs, db } = await sdk();
  try {
    await fs.getDocs(fs.query(fs.collection(db, 'invites'), fs.limit(1)));
    return true;
  } catch {
    return false;
  }
}

/** The owner is always a member; everyone else needs members/{uid}. */
export async function isMember(uid: string): Promise<boolean> {
  if (await isOwner(uid)) return true;
  const { fs, db } = await sdk();
  return (await fs.getDoc(fs.doc(db, 'members', uid))).exists();
}

/** True if the batch was accepted; false if the rules refused it (unknown, used or made-up code). */
export async function redeemInvite(uid: string, codeHash: string): Promise<boolean> {
  const { fs, db } = await sdk();
  const batch = fs.writeBatch(db);
  batch.set(fs.doc(db, 'members', uid), { inviteHash: codeHash, joinedAt: fs.serverTimestamp() });
  batch.update(fs.doc(db, 'invites', codeHash), { usedBy: uid, usedAt: fs.serverTimestamp() });
  try {
    await batch.commit();
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied') return false;
    throw e;
  }
}

export async function listInvites(): Promise<InviteRow[]> {
  const { fs, db } = await sdk();
  const snap = await fs.getDocs(fs.collection(db, 'invites'));
  return snap.docs.map(d => ({ hash: d.id, createdAt: millis(d.data().createdAt), usedBy: d.data().usedBy ?? null, label: d.data().label ?? '' }));
}

export async function listMembers(): Promise<MemberRow[]> {
  const { fs, db } = await sdk();
  const snap = await fs.getDocs(fs.collection(db, 'members'));
  return snap.docs.map(d => ({ uid: d.id, inviteHash: d.data().inviteHash, joinedAt: millis(d.data().joinedAt) }));
}

export async function createInvite(codeHash: string, label = ''): Promise<void> {
  const { fs, db } = await sdk();
  const name = label.trim().slice(0, MAX_LABEL_LENGTH);
  await fs.setDoc(fs.doc(db, 'invites', codeHash), {
    createdAt: fs.serverTimestamp(), usedBy: null, usedAt: null, ...(name && { label: name }),
  });
}

export async function revokeInvite(codeHash: string): Promise<void> {
  const { fs, db } = await sdk();
  await fs.deleteDoc(fs.doc(db, 'invites', codeHash));
}

/** Removes access only; the member's encrypted vault stays (the owner cannot read or delete it). */
export async function removeMember(uid: string): Promise<void> {
  const { fs, db } = await sdk();
  await fs.deleteDoc(fs.doc(db, 'members', uid));
}
