/**
 * Runs against the Firebase emulators only:  npm run test:rules
 * Proves the security rules isolate users and that saves detect conflicts.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc } from 'firebase/firestore/lite';
import { fetchVault, saveVault, deleteVault, CloudConflictError } from './cloudVault';
import { createVault } from '../crypto/vault';

const ON = import.meta.env.VITE_FIREBASE_EMULATOR === '1';

describe.skipIf(!ON)('cloud vault + security rules (emulator)', () => {
  let auth: ReturnType<typeof getAuth>;
  let db: ReturnType<typeof getFirestore>;
  let alice = '';

  beforeAll(async () => {
    // Make sure the app exists before the service lazily wires emulators to it.
    await fetchVault('warmup').catch(() => undefined);
    const app = getApps()[0] ?? initializeApp({ apiKey: 'demo', projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID });
    auth = getAuth(app);
    db = getFirestore(app);
    try { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); } catch { /* already */ }
    try { connectFirestoreEmulator(db, '127.0.0.1', 8080); } catch { /* already */ }
    const stamp = Date.now();
    await createUserWithEmailAndPassword(auth, `bob${stamp}@example.com`, 'password123');
    alice = (await createUserWithEmailAndPassword(auth, `alice${stamp}@example.com`, 'password123')).user.uid;
    await signOut(auth);
    await signInWithEmailAndPassword(auth, `alice${stamp}@example.com`, 'password123');
    (globalThis as Record<string, unknown>).__emails = { alice: `alice${stamp}@example.com`, bob: `bob${stamp}@example.com` };
  });

  const env = async (text: string) => (await createVault(`SECRET-NVDA-Z12345678-${text}`, 'correct horse battery', undefined, { iterations: 1000 })).envelope;
  const emails = () => (globalThis as Record<string, unknown>).__emails as { alice: string; bob: string };

  it('owner can create, read, and update their vault with rev checks', async () => {
    expect(await fetchVault(alice)).toBeNull();
    expect(await saveVault(alice, await env('v1'), 0)).toBe(1);
    expect(await saveVault(alice, await env('v2'), 1)).toBe(2);
    const got = await fetchVault(alice);
    expect(got?.rev).toBe(2);
    await expect(saveVault(alice, await env('stale'), 1)).rejects.toBeInstanceOf(CloudConflictError);
  });

  it('stored document holds only ciphertext', async () => {
    const snap = await getDoc(doc(db, 'vaults', alice));
    expect(JSON.stringify(snap.data())).not.toContain('Z12345678');
  });

  it('owner cannot write junk fields or skip revs', async () => {
    await expect(setDoc(doc(db, 'vaults', alice), { envelope: 'x', rev: 99, schema: 1, updatedAt: new Date() })).rejects.toThrow();
    await expect(setDoc(doc(db, 'vaults', alice), { envelope: 'x', rev: 3, schema: 1, extra: true })).rejects.toThrow();
  });

  it('another user cannot read, overwrite, or delete it', async () => {
    await signOut(auth);
    await signInWithEmailAndPassword(auth, emails().bob, 'password123');
    await expect(fetchVault(alice)).rejects.toThrow();
    await expect(saveVault(alice, await env('evil'), 2)).rejects.toThrow();
    await expect(deleteVault(alice)).rejects.toThrow();
    await expect(setDoc(doc(db, 'other', 'x'), { a: 1 })).rejects.toThrow();
  });

  it('signed-out visitors cannot read it', async () => {
    await signOut(auth);
    await expect(fetchVault(alice)).rejects.toThrow();
  });

  it('owner can delete their vault', async () => {
    await signInWithEmailAndPassword(auth, emails().alice, 'password123');
    await deleteVault(alice);
    expect(await fetchVault(alice)).toBeNull();
  });
});
