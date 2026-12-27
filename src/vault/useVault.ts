/**
 * Vault controller: encrypted backup file + optional Firebase sync.
 *
 * Lives above <App> (see VaultRoot) so that restoring data can remount the app
 * (via `dataVersion`) without a page reload, which would lock the vault again.
 * The unlocked data key is held only in memory for this tab.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createVault, unlockWithPassphrase, unlockWithRecoveryKey, openVault, resealVault,
  changePassphrase, parseEnvelope, addPasskey as addPasskeyEntry, removePasskey as removePasskeyEntry,
  unlockWithPasskey, newPasskeySalt, withPasskeys, type UnlockedVault, type VaultEnvelope, type PasskeyEntry,
} from '../crypto/vault';
import { createPasskey, readPasskey } from './passkey';
import { BUDDY_ACK_KEY } from '../engine/buddyChat';
import { SCREENSHOT_ACK_KEY } from '../engine/screenshot';
import { DRAFT_ACK_KEY } from '../services/profileDraft';
import { forgetDevice, forgetOtherDevices, isRemembered, recallDevice, rememberDevice } from './rememberDevice';
import {
  collectBundle, serializeBundle, parseBundle, applyBundle, clearLocalData,
  summarizeBundle, comparableForm, reconcile, CLEARED_KEY, type VaultBundle, type BundleSummary,
} from '../storage/vaultBundle';
import * as cloudSvc from '../services/cloudVault';
import type { CloudUser } from '../services/cloudVault';
import { hashCode } from './inviteCode';
import { t, useMessage, type Text } from '../i18n';

export type VaultPhase =
  | { kind: 'off' }                         // Firebase not configured on this deployment
  | { kind: 'starting' }
  | { kind: 'signed-out' }
  | { kind: 'checking'; user: CloudUser }
  | { kind: 'invite'; user: CloudUser }     // signed in, not a member yet: needs an invitation code
  | { kind: 'setup'; user: CloudUser }      // signed in, no cloud vault yet
  | { kind: 'locked'; user: CloudUser; updatedAt: number; passkeys: boolean }
  | { kind: 'choose'; user: CloudUser; cloud: BundleSummary; cloudUpdatedAt: number; local: BundleSummary }
  | { kind: 'synced'; user: CloudUser }
  | { kind: 'conflict'; user: CloudUser }   // another device saved; reload needed
  | { kind: 'error'; user: CloudUser | null; message: string };

export interface SyncStatus {
  saving: boolean;
  lastSavedAt: number | null;
  error: string | null;
}

// As held in state: messages are worded when read.
type PhaseState = Exclude<VaultPhase, { kind: 'error' }> | { kind: 'error'; user: CloudUser | null; message: Text };
type SyncState = Omit<SyncStatus, 'error'> & { error: Text | null };

const AUTOSAVE_MS = 3000;

// The service module is small; the Firebase SDK inside it loads lazily.
const cloud = async () => cloudSvc;

function message(e: unknown): Text {
  return cloudSvc.signInErrorMessage(e);
}

export function downloadText(text: string, filename: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function backupFilename(now = new Date()): string {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `papergains-vault-${d}.pgvault`;
}

export function useVault(cloudConfigured: boolean) {
  const [phase, setPhase] = useState<PhaseState>(cloudConfigured ? { kind: 'starting' } : { kind: 'off' });
  const [sync, setSync] = useState<SyncState>({ saving: false, lastSavedAt: null, error: null });
  const [dataVersion, setDataVersion] = useState(0);
  const [passkeys, setPasskeys] = useState<PasskeyEntry[]>([]);
  const [deviceRemembered, setDeviceRemembered] = useState(false);
  const [deviceNotice, setDeviceNotice] = useMessage();

  const vault = useRef<UnlockedVault | null>(null);
  const rev = useRef(0);
  const lastSaved = useRef<string | null>(null);
  const pendingCloud = useRef<VaultBundle | null>(null);
  const lockedDoc = useRef<{ envelope: VaultEnvelope; rev: number } | null>(null);
  const busy = useRef(0);                  // save lock: autosave skips while held; others wait their turn
  const lockTail = useRef<Promise<void>>(Promise.resolve());
  const user = useRef<CloudUser | null>(null);
  // Changes whenever the buddy chat must be emptied.
  const [chatSession, setChatSession] = useState(0);
  const endChatSession = useCallback(() => setChatSession(n => n + 1), []);

  /** Run `fn` alone: after any in-flight save or envelope change has finished. */
  const exclusive = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    const prev = lockTail.current;
    let release!: () => void;
    lockTail.current = new Promise<void>(r => { release = r; });
    busy.current++;
    await prev;
    try { return await fn(); }
    finally { busy.current--; release(); }
  }, []);

  const remount = useCallback(() => setDataVersion(v => v + 1), []);

  const resetSession = useCallback(() => {
    vault.current = null;
    rev.current = 0;
    lastSaved.current = null;
    pendingCloud.current = null;
    lockedDoc.current = null;
    setPasskeys([]);
    setSync({ saving: false, lastSavedAt: null, error: null });
    endChatSession();
  }, [endChatSession]);

  /** Apply the decrypted cloud data to this session (shared by every way of unlocking). */
  const completeUnlock = useCallback(async (v: UnlockedVault, cloudJson: string, u: CloudUser) => {
    const cloudBundle = parseBundle(cloudJson);
    vault.current = v;
    lockedDoc.current = null;
    setPasskeys(v.envelope.passkeys ?? []);
    const cloudStr = serializeBundle(cloudBundle);
    const local = collectBundle();
    const outcome = reconcile(cloudBundle);
    // Anything merged in differs from this, so autosave uploads it.
    lastSaved.current = cloudStr;
    if (outcome === 'choose') {
      pendingCloud.current = cloudBundle;
      setPhase({ kind: 'choose', user: u, cloud: summarizeBundle(cloudBundle), cloudUpdatedAt: v.envelope.updatedAt, local: summarizeBundle(local) });
    } else {
      if (outcome === 'restored') remount();
      setPhase({ kind: 'synced', user: u });
    }
  }, [remount]);

  /** Unlock silently with this device's remembered key. False if there is none or it no longer fits. */
  const unlockRemembered = useCallback(async (u: CloudUser, doc: { envelope: VaultEnvelope; rev: number }): Promise<boolean> => {
    await forgetOtherDevices(u.uid);
    const { key: dataKey, failed } = await recallDevice(u.uid);
    setDeviceRemembered(isRemembered(u.uid));
    if (failed) setDeviceNotice(() => t().vault.errors.remembered);
    if (!dataKey) return false;
    try {
      const v = { dataKey, envelope: doc.envelope };
      const cloudJson = await openVault(v);
      rev.current = doc.rev;
      await completeUnlock(v, cloudJson, u);
      return true;
    } catch {
      await forgetDevice(u.uid);
      setDeviceRemembered(false);
      setDeviceNotice(() => t().vault.errors.remembered);
      return false;
    }
  }, [completeUnlock, setDeviceNotice]);

  const rememberKey = useCallback(async (uid: string, dataKey: CryptoKey) => {
    try { await rememberDevice(uid, dataKey); setDeviceRemembered(true); }
    catch { setSync(s => ({ ...s, error: () => t().vault.errors.cannotRemember })); }
  }, []);

  /** After sign-in: members go on to their vault, everyone else is asked for an invitation code. */
  const enter = useCallback(async (c: typeof cloudSvc, u: CloudUser) => {
    try {
      if (!await c.isMember(u.uid)) { setPhase({ kind: 'invite', user: u }); return; }
      const doc = await c.fetchVault(u.uid);
      if (!doc) { setPhase({ kind: 'setup', user: u }); return; }
      lockedDoc.current = doc;
      if (await unlockRemembered(u, doc)) return;
      setPhase({ kind: 'locked', user: u, updatedAt: doc.envelope.updatedAt, passkeys: !!doc.envelope.passkeys?.length });
    } catch (e) {
      setPhase({ kind: 'error', user: u, message: message(e) });
    }
  }, [unlockRemembered]);

  // ── auth state ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!cloudConfigured) return;
    let unsub: (() => void) | null = null;
    let cancelled = false;
    let redirectError: Text | null = null;
    cloud().then(async c => {
      await c.checkRedirectResult().catch(e => { redirectError = message(e); });
      return c;
    }).then(c => c.watchUser(async u => {
      resetSession();
      user.current = u;
      if (!u) {
        setPhase(redirectError ? { kind: 'error', user: null, message: redirectError } : { kind: 'signed-out' });
        redirectError = null;
        return;
      }
      setPhase({ kind: 'checking', user: u });
      await enter(c, u);
    })).then(fn => { if (cancelled) fn(); else unsub = fn; })
      .catch(e => setPhase({ kind: 'error', user: null, message: message(e) }));
    return () => { cancelled = true; unsub?.(); };
  }, [cloudConfigured, resetSession, enter]);

  // ── autosave while synced ──────────────────────────────────────────────────
  /** Upload this browser's data, after any save already on its way. */
  const save = useCallback(async () => {
    const u = user.current;
    if (!vault.current || !u) return;
    await exclusive(async () => {
      const v = vault.current;
      if (!v) return;
      const current = serializeBundle(collectBundle());
      if (lastSaved.current !== null && comparableForm(current) === comparableForm(lastSaved.current)) {
        localStorage.removeItem(CLEARED_KEY);
        return;
      }
      setSync(s => ({ ...s, saving: true }));
      try {
        const c = await cloud();
        const next = await resealVault(v, current);
        rev.current = await c.saveVault(u.uid, next.envelope, rev.current);
        vault.current = next;
        lastSaved.current = current;
        localStorage.removeItem(CLEARED_KEY);
        setSync({ saving: false, lastSavedAt: Date.now(), error: null });
      } catch (e) {
        const c = await cloud();
        if (e instanceof c.CloudConflictError) {
          vault.current = null;
          setPhase({ kind: 'conflict', user: u });
          setSync(s => ({ ...s, saving: false }));
        } else {
          setSync(s => ({ ...s, saving: false, error: message(e) }));
        }
      }
    });
  }, [exclusive]);

  const saveNow = useCallback(async () => {
    if (!busy.current) await save();
  }, [save]);

  /** After "Clear all data": clear the cloud copy too, when it is unlocked and in step with this browser. */
  const saveCleared = useCallback(async () => {
    if (phase.kind === 'synced') await save();
  }, [phase.kind, save]);

  useEffect(() => {
    if (phase.kind !== 'synced') return;
    const t = setInterval(() => { void saveNow(); }, AUTOSAVE_MS);
    const flush = () => { void saveNow(); };
    window.addEventListener('pagehide', flush);
    return () => { clearInterval(t); window.removeEventListener('pagehide', flush); };
  }, [phase.kind, saveNow]);

  // ── cloud actions ──────────────────────────────────────────────────────────
  const signIn = useCallback(async () => {
    try { await (await cloud()).signInWithGoogle(); }
    catch (e) { setPhase({ kind: 'error', user: null, message: message(e) }); }
  }, []);

  /** Returns false when the code is refused (wrong, used, or made up). */
  const redeemInvite = useCallback(async (code: string): Promise<boolean> => {
    const u = user.current;
    if (!u) return false;
    const c = await cloud();
    if (!await c.redeemInvite(u.uid, await hashCode(code))) return false;
    setPhase({ kind: 'checking', user: u });
    await enter(c, u);
    return true;
  }, [enter]);

  /** Sign out (always forgetting this device's remembered key). With `forget`, also remove this browser's copy of the data. */
  const signOut = useCallback(async (forget: boolean) => {
    await saveNow();
    const u = user.current;
    resetSession();
    if (u) await forgetDevice(u.uid);
    setDeviceRemembered(false);
    await (await cloud()).signOutCloud();
    if (forget) {
      clearLocalData();
      remount();
    }
  }, [saveNow, resetSession, remount]);

  /** First-time setup: encrypt this browser's data and create the cloud vault. */
  const createCloudVault = useCallback(async (passphrase: string, recoveryKey: string) => {
    const u = user.current;
    if (!u) return;
    const current = serializeBundle(collectBundle());
    const v = await createVault(current, passphrase, recoveryKey);
    rev.current = await (await cloud()).saveVault(u.uid, v.envelope, 0);
    vault.current = v;
    lastSaved.current = current;
    localStorage.removeItem(CLEARED_KEY);
    setSync({ saving: false, lastSavedAt: Date.now(), error: null });
    setPhase({ kind: 'synced', user: u });
  }, []);

  /**
   * Unlock the cloud vault. With the recovery key, `newPassphrase` is required
   * and replaces the old passphrase.
   */
  const unlock = useCallback(async (secret: string, mode: 'passphrase' | 'recovery', newPassphrase?: string, remember = false) => {
    const u = user.current;
    const doc = lockedDoc.current;
    if (!u || !doc) return;
    let v = mode === 'passphrase'
      ? await unlockWithPassphrase(doc.envelope, secret)
      : await unlockWithRecoveryKey(doc.envelope, secret);
    const cloudJson = await openVault(v);
    rev.current = doc.rev;
    if (mode === 'recovery') {
      if (!newPassphrase) throw new Error(t().vault.errors.newPassphrase);
      v = await changePassphrase(v, newPassphrase);
      rev.current = await (await cloud()).saveVault(u.uid, v.envelope, rev.current);
    }
    await completeUnlock(v, cloudJson, u);
    if (remember) await rememberKey(u.uid, v.dataKey);
  }, [completeUnlock, rememberKey]);

  /** Unlock with one of the vault's passkeys (one fingerprint or face check). */
  const unlockPasskey = useCallback(async (remember = false) => {
    const u = user.current;
    const doc = lockedDoc.current;
    if (!u || !doc) return;
    const { id, prfOutput } = await readPasskey(doc.envelope.passkeys ?? []);
    const v = await unlockWithPasskey(doc.envelope, id, prfOutput);
    const cloudJson = await openVault(v);
    rev.current = doc.rev;
    await completeUnlock(v, cloudJson, u);
    if (remember) await rememberKey(u.uid, v.dataKey);
  }, [completeUnlock, rememberKey]);

  /** Resolve a difference between this browser and the cloud. */
  const choose = useCallback(async (which: 'cloud' | 'local') => {
    const u = user.current;
    if (!u) return;
    if (which === 'cloud' && pendingCloud.current) {
      applyBundle(pendingCloud.current);
      remount();
    }
    pendingCloud.current = null;
    localStorage.removeItem(CLEARED_KEY);
    setPhase({ kind: 'synced', user: u });
    if (which === 'local') await saveNow();
  }, [remount, saveNow]);

  const lock = useCallback(async () => {
    await saveNow();
    const u = user.current;
    resetSession();
    if (!u) return;
    try {
      const doc = await (await cloud()).fetchVault(u.uid);
      if (doc) { lockedDoc.current = doc; setPhase({ kind: 'locked', user: u, updatedAt: doc.envelope.updatedAt, passkeys: !!doc.envelope.passkeys?.length }); }
      else setPhase({ kind: 'setup', user: u });
    } catch (e) { setPhase({ kind: 'error', user: u, message: message(e) }); }
  }, [saveNow, resetSession]);

  /** Permanently delete the cloud vault (this browser's copy is kept). */
  const deleteCloudVault = useCallback(async () => {
    const u = user.current;
    if (!u) return;
    await (await cloud()).deleteVault(u.uid);
    await forgetDevice(u.uid);
    setDeviceRemembered(false);
    resetSession();
    setPhase({ kind: 'setup', user: u });
  }, [resetSession]);

  // ── passkeys and this device ──────────────────────────────────────────────

  /**
   * Change the passkeys of the latest vault and save it. Runs under the save lock and reads
   * `vault.current` only once the lock is held, so newer data saved meanwhile is never overwritten.
   */
  const changePasskeys = useCallback((change: (latest: UnlockedVault) => Promise<UnlockedVault> | UnlockedVault) =>
    exclusive(async () => {
      const u = user.current;
      const latest = vault.current;
      if (!u || !latest) return;
      const next = withPasskeys(latest, (await change(latest)).envelope.passkeys);
      rev.current = await (await cloud()).saveVault(u.uid, next.envelope, rev.current);
      vault.current = next;
      setPasskeys(next.envelope.passkeys ?? []);
    }), [exclusive]);

  /** Make a passkey and add it as another way in. Saves nothing if the browser has no PRF. */
  const addPasskey = useCallback(async (label: string) => {
    const salt = newPasskeySalt();
    const { id, prfOutput } = await createPasskey(label, salt);
    await changePasskeys(latest => addPasskeyEntry(latest, { id, salt, prfOutput, label }));
  }, [changePasskeys]);

  const removePasskey = useCallback(async (id: string) => {
    await changePasskeys(latest => removePasskeyEntry(latest, id));
  }, [changePasskeys]);

  const forgetThisDevice = useCallback(async () => {
    if (user.current) await forgetDevice(user.current.uid);
    localStorage.removeItem(BUDDY_ACK_KEY);
    localStorage.removeItem(SCREENSHOT_ACK_KEY);
    localStorage.removeItem(DRAFT_ACK_KEY);
    setDeviceRemembered(false);
    endChatSession();
  }, [endChatSession]);

  // ── backup file (works with or without cloud) ─────────────────────────────

  /**
   * Download an encrypted backup. When synced, it uses the cloud vault's keys
   * (same passphrase and recovery key); otherwise `passphrase` is required.
   */
  const downloadBackup = useCallback(async (passphrase?: string) => {
    const current = serializeBundle(collectBundle());
    const envelope = vault.current
      ? (await resealVault(vault.current, current)).envelope
      : (await createVault(current, passphrase ?? '')).envelope;
    downloadText(JSON.stringify(envelope), backupFilename());
  }, []);

  /** Read a backup file; returns its summary and a function that applies it. */
  const openBackup = useCallback(async (fileText: string, secret: string) => {
    const envelope = parseEnvelope(fileText);
    let v: UnlockedVault;
    try {
      v = await unlockWithPassphrase(envelope, secret);
    } catch (e) {
      if (!envelope.recovery) throw e;
      v = await unlockWithRecoveryKey(envelope, secret).catch(() => { throw e; });
    }
    const bundle = parseBundle(await openVault(v));
    return {
      summary: summarizeBundle(bundle),
      savedAt: envelope.updatedAt,
      apply: () => { applyBundle(bundle); remount(); },
    };
  }, [remount]);

  return {
    phase: phase.kind === 'error' ? { ...phase, message: phase.message() } : phase,
    sync: { ...sync, error: sync.error?.() ?? null },
    dataVersion, chatSession, passkeys, deviceRemembered, deviceNotice,
    signIn, signOut, redeemInvite, createCloudVault, unlock, unlockPasskey, choose, addPasskey, removePasskey, forgetThisDevice, lock, deleteCloudVault,
    downloadBackup, openBackup, saveNow, saveCleared,
  };
}

export type VaultController = ReturnType<typeof useVault>;
