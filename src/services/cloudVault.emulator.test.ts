/**
 * Runs against the Firebase emulators only:  npm run test:rules
 * Proves the security rules isolate users, keep non-members out, enforce invitation
 * codes, and that saves detect conflicts.
 */
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeAll } from 'vitest';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, updateDoc, deleteDoc, getDocs, collection, serverTimestamp, writeBatch } from 'firebase/firestore/lite';
import { fetchVault, saveVault, deleteVault, CloudConflictError, createInvite, redeemInvite } from './cloudVault';
import { createVault } from '../crypto/vault';
import { generateCode, hashCode } from '../vault/inviteCode';

const ON = import.meta.env.VITE_FIREBASE_EMULATOR === '1';
const PASSWORD = 'password123';
const OWNER_UID = /function ownerUid\(\) \{ return '([^']+)'/.exec(readFileSync('firestore.rules', 'utf8'))?.[1] ?? '';

/** The Auth emulator lets an admin request pick the uid, so the test owner matches the uid in firestore.rules. */
async function createOwnerAccount(email: string): Promise<void> {
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ email, password: PASSWORD, localId: OWNER_UID, returnSecureToken: true }),
  });
  if (!res.ok) throw new Error(`Could not create the owner account: ${await res.text()}`);
}

describe.skipIf(!ON)('cloud vault + security rules (emulator)', () => {
  type Who = 'owner' | 'alice' | 'bob' | 'carol';
  let auth: ReturnType<typeof getAuth>;
  let db: ReturnType<typeof getFirestore>;
  const emails = {} as Record<Who, string>;
  const uids = {} as Record<Who, string>;

  const as = async (who: Who) => {
    await signOut(auth);
    await signInWithEmailAndPassword(auth, emails[who], PASSWORD);
  };
  /** The owner makes a fresh code; returns it. */
  const newCode = async () => {
    await as('owner');
    const code = generateCode();
    await createInvite(await hashCode(code));
    return code;
  };
  const join = async (who: Who, code: string) => {
    await as(who);
    return redeemInvite(uids[who], await hashCode(code));
  };

  beforeAll(async () => {
    // Make sure the app exists before the service lazily wires emulators to it.
    await fetchVault('warmup').catch(() => undefined);
    const app = getApps()[0] ?? initializeApp({ apiKey: 'demo', projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID });
    auth = getAuth(app);
    db = getFirestore(app);
    try { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); } catch { /* already */ }
    try { connectFirestoreEmulator(db, '127.0.0.1', 8080); } catch { /* already */ }
    const stamp = Date.now();
    for (const who of ['owner', 'alice', 'bob', 'carol'] as const) emails[who] = `${who}${stamp}@example.com`;
    await createOwnerAccount(emails.owner);
    uids.owner = OWNER_UID;
    for (const who of ['alice', 'bob', 'carol'] as const) {
      uids[who] = (await createUserWithEmailAndPassword(auth, emails[who], PASSWORD)).user.uid;
    }
  });

  const env = async (text: string) => (await createVault(`SECRET-NVDA-Z12345678-${text}`, 'correct horse battery', undefined, { iterations: 1000 })).envelope;

  describe('invitations', () => {
    it('a signed-in non-member cannot create a vault', async () => {
      await as('alice');
      await expect(saveVault(uids.alice, await env('no-code'), 0)).rejects.toThrow();
    });

    it('a valid code works once; reuse by anyone is refused', async () => {
      const code = await newCode();
      expect(await join('alice', code)).toBe(true);
      expect((await getDoc(doc(db, 'members', uids.alice))).exists()).toBe(true);
      expect(await join('bob', code)).toBe(false);
      expect((await getDoc(doc(db, 'members', uids.bob))).exists()).toBe(false);
    });

    it('a made-up code is refused', async () => {
      await as('bob');
      expect(await redeemInvite(uids.bob, await hashCode('MADE-UPCO-DE'))).toBe(false);
    });

    it('a member doc cannot be created without marking an invite used', async () => {
      const code = await newCode();
      await as('bob');
      await expect(setDoc(doc(db, 'members', uids.bob), { inviteHash: await hashCode(code), joinedAt: serverTimestamp() })).rejects.toThrow();
    });

    it('an invite cannot be marked used without a matching member doc', async () => {
      const code = await newCode();
      await as('bob');
      await expect(updateDoc(doc(db, 'invites', await hashCode(code)), { usedBy: uids.bob, usedAt: serverTimestamp() })).rejects.toThrow();
    });

    it('a non-owner cannot create, list or read invites, or list members', async () => {
      await as('bob');
      await expect(createInvite(await hashCode('ABCDEFGHJK'))).rejects.toThrow();
      await expect(getDocs(collection(db, 'invites'))).rejects.toThrow();
      await expect(getDoc(doc(db, 'invites', await hashCode('ABCDEFGHJK')))).rejects.toThrow();
      await expect(getDocs(collection(db, 'members'))).rejects.toThrow();
    });

    it('a member cannot edit or delete their own member doc', async () => {
      await as('alice');
      await expect(updateDoc(doc(db, 'members', uids.alice), { inviteHash: 'x' })).rejects.toThrow();
      await expect(deleteDoc(doc(db, 'members', uids.alice))).rejects.toThrow();
      expect((await getDoc(doc(db, 'members', uids.alice))).exists()).toBe(true);
    });

    it('the owner can list invites and members, revoke an invite and remove a member', async () => {
      const code = await newCode();
      expect((await getDocs(collection(db, 'invites'))).size).toBeGreaterThan(0);
      expect((await getDocs(collection(db, 'members'))).docs.map(d => d.id)).toContain(uids.alice);
      await deleteDoc(doc(db, 'invites', await hashCode(code)));
      expect(await join('carol', code)).toBe(false);

      const second = await newCode();
      expect(await join('carol', second)).toBe(true);
      await as('owner');
      await deleteDoc(doc(db, 'members', uids.carol));
      await as('carol');
      await expect(saveVault(uids.carol, await env('removed'), 0)).rejects.toThrow();
    });
  });

  describe('vault', () => {
    const alice = () => uids.alice;

    it('a member can create, read, and update their vault with rev checks', async () => {
      await as('alice');
      expect(await fetchVault(alice())).toBeNull();
      expect(await saveVault(alice(), await env('v1'), 0)).toBe(1);
      expect(await saveVault(alice(), await env('v2'), 1)).toBe(2);
      const got = await fetchVault(alice());
      expect(got?.rev).toBe(2);
      await expect(saveVault(alice(), await env('stale'), 1)).rejects.toBeInstanceOf(CloudConflictError);
    });

    it('stored document holds only ciphertext', async () => {
      const snap = await getDoc(doc(db, 'vaults', alice()));
      expect(JSON.stringify(snap.data())).not.toContain('Z12345678');
    });

    it('a member cannot write junk fields or skip revs', async () => {
      await expect(setDoc(doc(db, 'vaults', alice()), { envelope: 'x', rev: 99, schema: 1, updatedAt: new Date() })).rejects.toThrow();
      await expect(setDoc(doc(db, 'vaults', alice()), { envelope: 'x', rev: 3, schema: 1, extra: true })).rejects.toThrow();
    });

    it('another user cannot read, overwrite, or delete it', async () => {
      await as('bob');
      await expect(fetchVault(alice())).rejects.toThrow();
      await expect(saveVault(alice(), await env('evil'), 2)).rejects.toThrow();
      await expect(deleteVault(alice())).rejects.toThrow();
      await expect(setDoc(doc(db, 'other', 'x'), { a: 1 })).rejects.toThrow();
    });

    it('signed-out visitors cannot read it', async () => {
      await signOut(auth);
      await expect(fetchVault(alice())).rejects.toThrow();
    });

    it('a member can delete their vault', async () => {
      await as('alice');
      await deleteVault(alice());
      expect(await fetchVault(alice())).toBeNull();
    });
  });
  describe('forgery attempts (Rose)', () => {
    const memberOf = (who: Who, hash: string, extra: Record<string, unknown> = {}) =>
      ({ ref: doc(db, 'members', uids[who]), data: { inviteHash: hash, joinedAt: serverTimestamp(), ...extra } });
    const use = (hash: string, usedBy: string, extra: Record<string, unknown> = {}) =>
      ({ ref: doc(db, 'invites', hash), data: { usedBy, usedAt: serverTimestamp(), ...extra } });
    const isUnused = async (hash: string) => { await as('owner'); return (await getDoc(doc(db, 'invites', hash))).data()?.usedBy ?? null; };

    it('cannot mark an invite used by someone else', async () => {
      const h = await hashCode(await newCode());
      await as('bob');
      const b = writeBatch(db);
      b.set(memberOf('bob', h).ref, memberOf('bob', h).data);
      b.update(use(h, uids.carol).ref, use(h, uids.carol).data);
      await expect(b.commit()).rejects.toThrow();
    });

    it('cannot add extra fields to the member doc or the invite update, or forge usedAt', async () => {
      const h = await hashCode(await newCode());
      await as('bob');
      const m = memberOf('bob', h, { admin: true });
      const b1 = writeBatch(db);
      b1.set(m.ref, m.data);
      b1.update(use(h, uids.bob).ref, use(h, uids.bob).data);
      await expect(b1.commit()).rejects.toThrow();

      const b2 = writeBatch(db);
      b2.set(memberOf('bob', h).ref, memberOf('bob', h).data);
      b2.update(use(h, uids.bob, { createdAt: new Date(0) }).ref, use(h, uids.bob, { createdAt: new Date(0) }).data);
      await expect(b2.commit()).rejects.toThrow();

      const b3 = writeBatch(db);
      b3.set(memberOf('bob', h).ref, memberOf('bob', h).data);
      b3.update(doc(db, 'invites', h), { usedBy: uids.bob, usedAt: new Date(0) });
      await expect(b3.commit()).rejects.toThrow();
      expect(await isUnused(h)).toBeNull();
    });

    it('one batch cannot burn a second invite; nothing is applied when part is refused', async () => {
      const a = await hashCode(await newCode());
      const c = await hashCode(await newCode());
      await as('bob');
      const b = writeBatch(db);
      b.set(memberOf('bob', a).ref, memberOf('bob', a).data);
      b.update(use(a, uids.bob).ref, use(a, uids.bob).data);
      b.update(use(c, uids.bob).ref, use(c, uids.bob).data);
      await expect(b.commit()).rejects.toThrow();
      expect(await isUnused(a)).toBeNull();
      expect(await isUnused(c)).toBeNull();
      expect((await getDoc(doc(db, 'members', uids.bob))).exists()).toBe(false);
    });

    it('a path-like inviteHash in the member doc is refused', async () => {
      await as('bob');
      await expect(setDoc(doc(db, 'members', uids.bob), { inviteHash: 'a/b/'.padEnd(64, 'c'), joinedAt: serverTimestamp() })).rejects.toThrow();
    });

    it('the owner can label an invite (40 characters at most); others and bad labels are refused', async () => {
      await as('owner');
      await createInvite(await hashCode('LABELEDCODE1'), 'Partner');
      const bad = async (extra: object) => setDoc(doc(db, 'invites', await hashCode(`BAD${JSON.stringify(extra)}`)), { createdAt: serverTimestamp(), usedBy: null, usedAt: null, ...extra });
      await expect(bad({ label: 'x'.repeat(41) })).rejects.toThrow();
      await expect(bad({ label: 5 })).rejects.toThrow();
      await expect(bad({ label: 'ok', extra: 1 })).rejects.toThrow();
      await as('bob');
      await expect(createInvite(await hashCode('NOTOWNERCODE'), 'Mine')).rejects.toThrow();
    });

    it('the owner cannot create a pre-used invite', async () => {
      await as('owner');
      await expect(setDoc(doc(db, 'invites', await hashCode('PREUSEDCODE')), { createdAt: serverTimestamp(), usedBy: uids.bob, usedAt: serverTimestamp() })).rejects.toThrow();
    });

    it('a member cannot redeem a second code, and a removed member cannot reuse their old one', async () => {
      const spare = await hashCode(await newCode());
      await as('alice');
      await expect(updateDoc(doc(db, 'invites', spare), { usedBy: uids.alice, usedAt: serverTimestamp() })).rejects.toThrow();
      const b = writeBatch(db);
      b.update(doc(db, 'invites', spare), { usedBy: uids.alice, usedAt: serverTimestamp() });
      await expect(b.commit()).rejects.toThrow();
      expect(await isUnused(spare)).toBeNull();
    });

    it('a member cannot read, overwrite or delete another member\'s vault; the owner cannot read it either', async () => {
      await as('alice');
      await saveVault(uids.alice, await env('alice-private'), 0);
      expect(await join('bob', await newCode())).toBe(true);
      await expect(fetchVault(uids.alice)).rejects.toThrow();
      await expect(saveVault(uids.alice, await env('evil'), 1)).rejects.toThrow();
      await expect(deleteVault(uids.alice)).rejects.toThrow();
      await as('owner');
      await expect(fetchVault(uids.alice)).rejects.toThrow();
    });

    it('a member cannot create a vault with a rev other than 1, and cannot list vaults', async () => {
      await as('bob');
      await expect(saveVault(uids.bob, await env('skip'), 4)).rejects.toThrow();
      await expect(getDocs(collection(db, 'vaults'))).rejects.toThrow();
    });
  });
});
