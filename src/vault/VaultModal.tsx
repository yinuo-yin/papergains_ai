import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { useVaultController } from './VaultContext';
import { generateRecoveryKey, MIN_PASSPHRASE_LENGTH } from '../crypto/vault';
import { passkeysAvailable } from './passkey';
import { downloadText } from './useVault';
import type { BundleSummary } from '../storage/vaultBundle';
import { syncStatus, type StatusTone } from './syncStatus';
import { isOwner, MAX_LABEL_LENGTH, listInvites, listMembers, createInvite, revokeInvite, removeMember, type InviteRow, type MemberRow } from '../services/cloudVault';
import { MAX_SEATS, formatCode, generateCode, hashCode, inviteMessage, normalizeCode, seatSummary, CODE_LENGTH } from './inviteCode';
import { loadHoldings } from '../storage/portfolioStorage';
import { loadProfile } from '../storage/profileStorage';
import { isDemoHolding } from '../data/seed';
import { isProfileBlank } from '../engine/buddyContext';
import { Modal } from '../components/ui/Modal';
import { Icon } from '../components/ui/Icon';

// ── shared styles ─────────────────────────────────────────────────────────────

const note: CSSProperties = { margin: '0 0 12px', fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.6 };
const sectionTitle: CSSProperties = { margin: '0 0 6px', fontSize: '14px', fontWeight: 600, color: 'var(--text-bright)' };

function Btn({ children, onClick, primary, danger, disabled }: { children: ReactNode; onClick: () => void; primary?: boolean; danger?: boolean; disabled?: boolean }) {
  const look = primary ? 'btn btn-primary' : danger ? 'btn btn-danger' : 'btn';
  return <button className={look} onClick={onClick} disabled={disabled}>{children}</button>;
}

function ErrorLine({ text }: { text: string | null }) {
  if (!text) return null;
  return <p style={{ margin: '8px 0 0', fontSize: '13px', color: 'var(--loss)' }}>⚠ {text}</p>;
}

function fmtTime(ts: number | null): string {
  if (!ts) return 'unknown';
  return new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function describe(s: BundleSummary): string {
  return `${s.holdings} holdings in ${s.accounts} account${s.accounts === 1 ? '' : 's'}`;
}

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Passphrase + confirm fields; reports the passphrase once both match. */
function NewPassphrase({ onChange }: { onChange: (p: string | null) => void }) {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const tooShort = a.length > 0 && a.trim().length < MIN_PASSPHRASE_LENGTH;
  const mismatch = b.length > 0 && a !== b;
  useEffect(() => { onChange(!tooShort && a.length > 0 && a === b ? a : null); }, [a, b, tooShort, onChange]);
  return (
    <>
      <label className="field-label mt-3">Vault passphrase (at least {MIN_PASSPHRASE_LENGTH} characters)</label>
      <input type="password" autoComplete="new-password" value={a} onChange={e => setA(e.target.value)} className="field" />
      <label className="field-label mt-3">Repeat passphrase</label>
      <input type="password" autoComplete="new-password" value={b} onChange={e => setB(e.target.value)} className="field" />
      <ErrorLine text={tooShort ? 'Too short.' : mismatch ? 'Passphrases do not match.' : null} />
    </>
  );
}

// ── cloud sections ────────────────────────────────────────────────────────────

function InviteCodeSection() {
  const v = useVaultController();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ready = normalizeCode(code).length === CODE_LENGTH;

  async function go() {
    setBusy(true); setErr(null);
    try { if (!await v.redeemInvite(code)) setErr("That code doesn't work. Check the code or ask for a new one."); }
    catch (e) { setErr(errText(e)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <p style={note}>Step 2 of 3: Paper Gains accounts are by invitation only. Please ask the owner for an invitation, then enter your code here. You can keep using the demo and local mode without one.</p>
      <label className="field-label mt-3">Enter your invitation code</label>
      <input
        value={code}
        onChange={e => setCode(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && ready && !busy) void go(); }}
        placeholder="XXXX-XXXX-XXXX"
        autoComplete="off"
        autoFocus
        className="field"
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginTop: '14px' }}>
        <Btn primary disabled={!ready || busy} onClick={() => { void go(); }}>{busy ? 'Checking…' : 'Join'}</Btn>
        <SignOutChoice />
      </div>
      <ErrorLine text={err} />
    </>
  );
}

function InvitesSection() {
  const v = useVaultController();
  const uid = 'user' in v.phase ? v.phase.user?.uid : undefined;
  const [owner, setOwner] = useState(false);
  useEffect(() => {
    if (uid) void isOwner(uid).then(setOwner);
  }, [uid]);
  return owner ? <OwnerInvites /> : null;
}

/** Owner only: make, list and revoke invitation codes; list and remove members. */
function OwnerInvites() {
  const [rows, setRows] = useState<{ invites: InviteRow[]; members: MemberRow[] } | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState('');

  const load = () => Promise.all([listInvites(), listMembers()]).then(([invites, members]) => setRows({ invites, members }));
  const run = (f: () => Promise<void>) => { setErr(null); f().then(load).catch(e => setErr(errText(e))); };
  useEffect(() => { load().catch(e => setErr(errText(e))); }, []);

  const open = rows?.invites.filter(i => !i.usedBy) ?? [];
  const seats = seatSummary(rows?.members.length ?? 0, open.length);

  /** Reload first so the seat count is current, then create. */
  async function create() {
    setBusy(true); setErr(null);
    try {
      const [invites, members] = await Promise.all([listInvites(), listMembers()]);
      setRows({ invites, members });
      if (seatSummary(members.length, invites.filter(i => !i.usedBy).length).full) return;
      const code = generateCode();
      await createInvite(await hashCode(code), label);
      setFresh(formatCode(code));
      setLabel('');
      await load();
    } catch (e) { setErr(errText(e)); }
    finally { setBusy(false); }
  }
  const labelOf = (m: MemberRow) => rows?.invites.find(i => i.hash === m.inviteHash)?.label;

  return (
    <>
      <div style={{ borderTop: '1px solid var(--border)', margin: '22px 0 18px' }} />
      <h3 style={sectionTitle}>Invites</h3>
      <p style={note}>{seats.used} of {MAX_SEATS} seats used (you, {rows?.members.length ?? 0} member{rows?.members.length === 1 ? '' : 's'}, {open.length} open invite{open.length === 1 ? '' : 's'}).</p>
      <input value={label} maxLength={MAX_LABEL_LENGTH} onChange={e => setLabel(e.target.value)} placeholder="Label (optional), e.g. Partner" className="field" style={{ marginBottom: '8px' }} />
      <Btn disabled={!rows || seats.full || busy} onClick={() => { void create(); }}>{busy ? 'Creating…' : 'Create invitation code'}</Btn>
      {seats.full && <p style={{ ...note, marginTop: '8px' }}>All seats are taken. Revoke an open invite or remove a member to make room.</p>}
      {fresh && (
        <p style={{ ...note, marginTop: '10px' }}>
          New code (shown once; only its hash is stored): <code style={{ userSelect: 'all', fontSize: '0.95rem', color: 'var(--text-bright)' }}>{fresh}</code>{' '}
          <Btn onClick={() => { void navigator.clipboard.writeText(inviteMessage(window.location.origin, fresh)); }}>Copy invite message</Btn>
        </p>
      )}
      {open.map(i => (
        <div key={i.hash} style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', margin: '8px 0', fontSize: '13px', color: 'var(--text)' }}>
          {i.label && <strong>{i.label}</strong>} <code>{i.hash.slice(0, 8)}</code> created {fmtTime(i.createdAt)}
          <Btn onClick={() => run(() => revokeInvite(i.hash))}>Revoke</Btn>
        </div>
      ))}
      {rows?.members.map(m => (
        <div key={m.uid} style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', margin: '8px 0', fontSize: '13px', color: 'var(--text)' }}>
          Member {labelOf(m) && <strong>{labelOf(m)}</strong>} <code>{m.uid.slice(0, 8)}</code> joined {fmtTime(m.joinedAt)}
          <Btn danger onClick={() => run(() => removeMember(m.uid))}>Remove</Btn>
        </div>
      ))}
      <ErrorLine text={err} />
    </>
  );
}

function SetupSection() {
  const v = useVaultController();
  const recoveryKey = useMemo(() => generateRecoveryKey(), []);
  const [pass, setPass] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [holds] = useState(() => {
    const profile = loadProfile();
    return {
      holdings: loadHoldings().some(h => !isDemoHolding(h)),
      profile: !isProfileBlank(profile, Object.keys(profile.accounts)),
    };
  });

  async function create() {
    if (!pass) return;
    setBusy(true); setErr(null);
    try { await v.createCloudVault(pass, recoveryKey); }
    catch (e) { setErr(errText(e)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <p style={note}>
        Step 3 of 3: choose a passphrase. Your data is encrypted with it in this browser before upload, so nobody else, including the site owner, can read it.
        <strong> If you lose both the passphrase and the recovery key, the cloud copy cannot be recovered by anyone.</strong>
      </p>
      {(holds.holdings || holds.profile) && (
        <p role="alert" style={{ ...note, padding: '10px 14px', borderRadius: '8px', background: 'var(--warn-dim)', color: 'var(--text)' }}>
          This browser already holds {holds.holdings && 'holdings'}{holds.holdings && holds.profile && ' and '}{holds.profile && 'an investment profile'}, which will go into your new account.
          If these aren't yours, use your own device or browser profile.
        </p>
      )}
      <NewPassphrase onChange={setPass} />
      <label className="field-label mt-3">Recovery key (shown once): save it somewhere safe, like a password manager or paper</label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
        <code className="field" style={{ fontFamily: 'var(--font-mono)', width: 'auto', flex: 1, overflowWrap: 'anywhere', userSelect: 'all', fontSize: '14px' }}>{recoveryKey}</code>
        <Btn onClick={() => { void navigator.clipboard.writeText(recoveryKey); }}>Copy</Btn>
        <Btn onClick={() => downloadText(`Paper Gains recovery key\n\n${recoveryKey}\n\nKeep this private. It unlocks your encrypted vault if you forget your passphrase.\n`, 'papergains-recovery-key.txt')}>Save</Btn>
      </div>
      <label style={{ display: 'flex', gap: '8px', alignItems: 'center', margin: '14px 0', fontSize: '14px', color: 'var(--text)' }}>
        <input type="checkbox" checked={saved} onChange={e => setSaved(e.target.checked)} />
        I saved my recovery key
      </label>
      <Btn primary disabled={!pass || !saved || busy} onClick={() => { void create(); }}>
        {busy ? 'Encrypting…' : 'Encrypt and turn on sync'}
      </Btn>
      <ErrorLine text={err} />
    </>
  );
}

function LockedSection({ updatedAt, hasPasskey }: { updatedAt: number; hasPasskey: boolean }) {
  const v = useVaultController();
  const [mode, setMode] = useState<'passphrase' | 'recovery'>('passphrase');
  const [secret, setSecret] = useState('');
  const [newPass, setNewPass] = useState<string | null>(null);
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const usePasskey = hasPasskey && passkeysAvailable();

  async function attempt(unlock: () => Promise<void>) {
    setBusy(true); setErr(null);
    try { await unlock(); }
    catch (e) { setErr(errText(e)); }
    finally { setBusy(false); }
  }
  const go = () => attempt(async () => {
    await v.unlock(secret, mode, newPass ?? undefined, remember);
    v.showModal(); // stay open after a typed unlock, so the passkey offer below can be seen
  });
  const ready = secret.length > 0 && (mode === 'passphrase' || !!newPass);

  return (
    <>
      <p style={{ ...note, marginBottom: '6px' }}>Adding this device. Your cloud vault was last saved {fmtTime(updatedAt)}.</p>
      <ol style={{ ...note, margin: '0 0 12px', paddingLeft: '20px' }}>
        <li>You are signed in with Google. That only tells us who you are.</li>
        <li>Unlock your data. {usePasskey ? 'If this device already has a passkey, use it. Otherwise ' : ''}Type the passphrase you chose when the vault was first set up, or use the recovery key. We can't reset it for you. A wrong one is refused and nothing changes.</li>
        <li>Then add a passkey or tick "Remember this device" so next time is one step.</li>
      </ol>
      {usePasskey && (
        <div style={{ margin: '0 0 8px' }}>
          <Btn primary disabled={busy} onClick={() => { void attempt(() => v.unlockPasskey(remember)); }}>Unlock with passkey</Btn>
          <p style={{ ...note, margin: '8px 0 0', fontSize: '13px' }}>Or use your passphrase or recovery key.</p>
        </div>
      )}
      <label className="field-label mt-3">{mode === 'passphrase' ? 'Vault passphrase' : 'Recovery key'}</label>
      <input
        type={mode === 'passphrase' ? 'password' : 'text'}
        autoComplete={mode === 'passphrase' ? 'current-password' : 'off'}
        value={secret}
        onChange={e => setSecret(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && ready && !busy) void go(); }}
        placeholder={mode === 'recovery' ? 'XXXXX-XXXXX-XXXXX-XXXXX-XXXXX' : ''}
        autoFocus={!usePasskey}
        className="field"
      />
      {mode === 'recovery' && <NewPassphrase onChange={setNewPass} />}
      <label style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', margin: '14px 0 0', fontSize: '13px', color: 'var(--text)' }}>
        <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} style={{ marginTop: '3px' }} />
        <span>Remember this device<br /><span style={{ color: 'var(--text-dim)', fontSize: '13px' }}>Opens this vault without a passphrase next time. Anyone who uses this browser profile can open your data. Only use it on a device that is yours.</span></span>
      </label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginTop: '14px' }}>
        <Btn primary disabled={!ready || busy} onClick={() => { void go(); }}>{busy ? 'Unlocking…' : 'Unlock'}</Btn>
        <button
          onClick={() => { setMode(m => (m === 'passphrase' ? 'recovery' : 'passphrase')); setSecret(''); setErr(null); }}
          className="link-btn"
        >
          {mode === 'passphrase' ? 'Forgot passphrase? Use recovery key' : 'Use passphrase instead'}
        </button>
      </div>
      <ErrorLine text={err} />
      {v.deviceNotice && <p style={{ ...note, margin: '10px 0 0', fontSize: '13px' }}>{v.deviceNotice}</p>}
      <div style={{ display: 'flex', marginTop: '14px' }}><SignOutChoice /></div>
    </>
  );
}

function ChooseSection({ cloud, cloudUpdatedAt, local }: { cloud: BundleSummary; cloudUpdatedAt: number; local: BundleSummary }) {
  const v = useVaultController();
  const [busy, setBusy] = useState(false);
  const box: CSSProperties = { flex: 1, padding: '12px', border: '1px solid var(--border)', borderRadius: '8px', fontSize: '14px', color: 'var(--text)', lineHeight: 1.6 };
  async function pick(which: 'cloud' | 'local') {
    setBusy(true);
    try { await v.choose(which); } finally { setBusy(false); }
  }
  return (
    <>
      <p style={note}>This browser and your cloud vault hold different data. Pick which one to keep; the other is replaced.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
        <div style={box}><strong>This browser</strong><br />{describe(local)}<br />changed {fmtTime(local.updatedAt)}</div>
        <div style={box}><strong>Cloud vault</strong><br />{describe(cloud)}<br />saved {fmtTime(cloudUpdatedAt)}</div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
        <Btn disabled={busy} onClick={() => { void pick('local'); }}>Keep this browser's copy</Btn>
        <Btn primary disabled={busy} onClick={() => { void pick('cloud'); }}>Use cloud copy</Btn>
      </div>
    </>
  );
}

/** Sign out, asking whether this device keeps or forgets the data. */
function SignOutChoice() {
  const v = useVaultController();
  const [asking, setAsking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = (forget: boolean) => { setErr(null); v.signOut(forget).catch(e => setErr(errText(e))); };
  if (!asking) return <Btn onClick={() => setAsking(true)}>Sign out</Btn>;
  return (
    <div style={{ flexBasis: '100%', padding: '12px', border: '1px solid var(--border)', borderRadius: '8px', fontSize: '14px', color: 'var(--text)' }}>
      Sign out of this device. What should happen to the data stored in this browser?
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', margin: '10px 0 4px' }}>
        <Btn primary onClick={() => go(false)}>Keep data on this device</Btn>
        <Btn danger onClick={() => go(true)}>Forget (clear local data)</Btn>
        <Btn onClick={() => setAsking(false)}>Cancel</Btn>
      </div>
      <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>Your encrypted cloud copy is not affected either way. Signing out also forgets this device, so you will unlock again next time.</span>
      <ErrorLine text={err} />
    </div>
  );
}

/** Synced only: passkeys that unlock the vault, and this device's "remember" key. */
function PasskeySection() {
  const v = useVaultController();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (f: () => Promise<void>) => {
    setBusy(true); setErr(null);
    try { await f(); } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  return (
    <div style={{ marginTop: '14px' }}>
      <h3 style={sectionTitle}>Passkeys</h3>
      <p style={note}>New device? Add a passkey here so next time is one touch. Unlock with a fingerprint or face check instead of typing the passphrase. Your passphrase and recovery key keep working. Passkeys work on this web address only.</p>
      {v.passkeys.map(k => (
        <div key={k.id} style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', margin: '8px 0', fontSize: '13px', color: 'var(--text)' }}>
          <strong>{k.label}</strong> added {fmtTime(k.createdAt)}
          <Btn disabled={busy} onClick={() => { void run(() => v.removePasskey(k.id)); }}>Remove</Btn>
        </div>
      ))}
      {passkeysAvailable()
        ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <input value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="Name, e.g. My phone" className="field" />
            <Btn disabled={busy} onClick={() => { void run(async () => { await v.addPasskey(name.trim() || 'Passkey'); setName(''); }); }}>{busy ? 'Waiting…' : 'Add a passkey'}</Btn>
          </div>
        )
        : <p style={note}>This browser can't unlock with a passkey.</p>}
      <ErrorLine text={err} />
      {v.deviceRemembered && (
        <p style={{ ...note, marginTop: '12px' }}>
          This device is remembered: the vault opens here without a passphrase.{' '}
          <button onClick={() => { void v.forgetThisDevice(); }} className="link-btn">Forget this device</button>
        </p>
      )}
    </div>
  );
}

function SyncedSection({ email }: { email: string | null }) {
  const v = useVaultController();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = (f: () => Promise<void>) => { setErr(null); f().catch(e => setErr(errText(e))); };
  return (
    <>
      <p style={note}>
        Signed in as <strong>{email ?? 'unknown'}</strong>. Changes are encrypted and saved automatically.
        {v.sync.lastSavedAt && <> Last saved {fmtTime(v.sync.lastSavedAt)}.</>}
      </p>
      <ErrorLine text={v.sync.error} />
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
        <Btn onClick={() => run(v.lock)}>Lock</Btn>
        <SignOutChoice />
      </div>
      <PasskeySection />
      <div style={{ marginTop: '14px' }}>
        {!confirmDelete
          ? <button onClick={() => setConfirmDelete(true)} style={{ background: 'none', border: 'none', color: 'var(--loss)', fontSize: '13px', cursor: 'pointer', padding: 0 }}>Delete cloud vault…</button>
          : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', fontSize: '13px', color: 'var(--text)' }}>
              Delete the cloud copy for good? This browser keeps its data.
              <Btn danger onClick={() => run(v.deleteCloudVault)}>Delete</Btn>
              <Btn onClick={() => setConfirmDelete(false)}>Cancel</Btn>
            </div>
          )}
      </div>
      <ErrorLine text={err} />
    </>
  );
}

function CloudSection() {
  const v = useVaultController();
  const p = v.phase;
  switch (p.kind) {
    case 'off':
      return <p style={note}>Cloud sync is not set up on this site yet. Encrypted backup files below still work.</p>;
    case 'starting':
    case 'checking':
      return <p style={note}>Checking…</p>;
    case 'signed-out':
      return (
        <>
          <p style={note}>Step 1 of 3: sign in with Google. Google only identifies you. Your data is encrypted in this browser with a passphrase only you know, then synced to your other devices.</p>
          <Btn primary onClick={() => { void v.signIn(); }}>Sign in with Google</Btn>
        </>
      );
    case 'invite': return <InviteCodeSection />;
    case 'setup': return <SetupSection />;
    case 'locked': return <LockedSection updatedAt={p.updatedAt} hasPasskey={p.passkeys} />;
    case 'choose': return <ChooseSection cloud={p.cloud} cloudUpdatedAt={p.cloudUpdatedAt} local={p.local} />;
    case 'synced': return <SyncedSection email={p.user.email} />;
    case 'conflict':
      return (
        <>
          <p style={note}>Another device saved a newer version of your vault, so sync paused here. Nothing was overwritten. Reload to merge: unlock again and pick which copy to keep.</p>
          <Btn primary onClick={() => window.location.reload()}>Reload to merge</Btn>
        </>
      );
    case 'error':
      return (
        <>
          <ErrorLine text={p.message} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
            <Btn onClick={() => { if (p.user) window.location.reload(); else void v.signIn(); }}>Try again</Btn>
            {p.user && <SignOutChoice />}
          </div>
        </>
      );
  }
}

// ── backup section ────────────────────────────────────────────────────────────

function BackupSection() {
  const v = useVaultController();
  const synced = v.phase.kind === 'synced';
  const [pass, setPass] = useState<string | null>(null);
  const [showDownload, setShowDownload] = useState(false);
  const [fileText, setFileText] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [secret, setSecret] = useState('');
  const [opened, setOpened] = useState<Awaited<ReturnType<typeof v.openBackup>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function download() {
    setBusy(true); setErr(null);
    try { await v.downloadBackup(synced ? undefined : pass ?? undefined); setDone('Backup downloaded.'); setShowDownload(false); }
    catch (e) { setErr(errText(e)); }
    finally { setBusy(false); }
  }
  async function open() {
    if (!fileText) return;
    setBusy(true); setErr(null);
    try { setOpened(await v.openBackup(fileText, secret)); }
    catch (e) { setErr(errText(e)); }
    finally { setBusy(false); }
  }

  return (
    <>
      <p style={note}>
        A backup file is encrypted the same way. Keep it anywhere, for example iCloud Drive.
        {synced ? ' It opens with your vault passphrase or recovery key.' : ''}
      </p>
      {!showDownload
        ? <Btn onClick={() => (synced ? void download() : setShowDownload(true))} disabled={busy}>⬇ Download encrypted backup</Btn>
        : (
          <>
            <NewPassphrase onChange={setPass} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' }}>
              <Btn primary disabled={!pass || busy} onClick={() => { void download(); }}>{busy ? 'Encrypting…' : 'Encrypt and download'}</Btn>
              <Btn onClick={() => setShowDownload(false)}>Cancel</Btn>
            </div>
          </>
        )}

      <label className="field-label mt-3">Restore from a backup file</label>
      <input
        type="file"
        accept=".pgvault,application/json"
        onChange={async e => {
          const f = e.target.files?.[0];
          setOpened(null); setErr(null); setDone(null);
          if (!f) { setFileText(null); return; }
          setFileName(f.name);
          setFileText(await f.text());
        }}
        style={{ fontSize: '13px', color: 'var(--text)' }}
      />
      {fileText && !opened && (
        <>
          <label className="field-label mt-3">Passphrase or recovery key for {fileName}</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <input type="password" value={secret} onChange={e => setSecret(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void open(); }} className="field" />
            <Btn disabled={!secret || busy} onClick={() => { void open(); }}>{busy ? 'Opening…' : 'Open'}</Btn>
          </div>
        </>
      )}
      {opened && (
        <div style={{ marginTop: '12px', padding: '12px', border: '1px solid var(--border)', borderRadius: '8px', fontSize: '14px', color: 'var(--text)' }}>
          Backup from {fmtTime(opened.savedAt)}: {describe(opened.summary)}.<br />
          Restoring replaces this browser's data{synced ? ' and your cloud vault' : ''}.
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
            <Btn danger onClick={() => { opened.apply(); setOpened(null); setFileText(null); setSecret(''); setDone('Backup restored.'); }}>Replace with backup</Btn>
            <Btn onClick={() => setOpened(null)}>Cancel</Btn>
          </div>
        </div>
      )}
      <ErrorLine text={err} />
      {done && <p style={{ margin: '8px 0 0', fontSize: '13px', color: 'var(--gain)' }}>✓ {done}</p>}
    </>
  );
}

// ── modal + header button ────────────────────────────────────────────────────

export function VaultModal({ onClose }: { onClose: () => void }) {
  const { phase } = useVaultController();
  // Until the account is set up, the window shows only the next step.
  const settingUp = phase.kind === 'invite' || phase.kind === 'setup';
  return (
    <Modal title={settingUp ? 'Set up your account' : 'Backup and sync'} maxWidth={560} onClose={onClose}>
        {!settingUp && <h3 style={sectionTitle}>Encrypted cloud vault</h3>}
        <CloudSection />
        {!settingUp && (
          <>
            <InvitesSection />
            <div style={{ borderTop: '1px solid var(--border)', margin: '22px 0 18px' }} />
            <h3 style={sectionTitle}>Backup file</h3>
            <BackupSection />
          </>
        )}
    </Modal>
  );
}

function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

const TONE_COLOR: Record<StatusTone, string> = { ok: '#3FA34D', busy: '#D99A00', warn: 'var(--loss)', off: '#98A1A8' };

/** Dashboard header: a Sign in button for signed-out visitors, and the sync status when it needs attention. */
export function HeaderSyncStatus() {
  const v = useVaultController();
  const now = useNow();
  const status = syncStatus(v.phase, v.sync, now);
  return (
    <>
      {status?.tone === 'warn' && (
        <button onClick={v.showModal} title="Backup and sync" className="btn">
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: TONE_COLOR.warn }} />
          {status.text}
        </button>
      )}
      {(v.phase.kind === 'signed-out' || (v.phase.kind === 'error' && !v.phase.user)) && (
        <button onClick={() => { void v.signIn(); }} className="btn">Sign in</button>
      )}
    </>
  );
}

/** Menu row: sync status, opens the Backup and sync window. */
export function SidebarVaultItem({ expanded }: { expanded: boolean }) {
  const v = useVaultController();
  const now = useNow();
  const status = syncStatus(v.phase, v.sync, now);
  const text = status?.text ?? 'Backup file only';
  return (
    <button onClick={v.showModal} className="nav-item quiet" aria-label={`Backup and sync: ${text}`} title={`Backup and sync: ${text}`}>
      <span style={{ position: 'relative', display: 'flex' }}>
        <Icon name="cloud" />
        <span style={{ position: 'absolute', right: '-3px', bottom: '-2px', width: '9px', height: '9px', borderRadius: '50%', border: '1.5px solid var(--bg-subtle)', background: TONE_COLOR[status?.tone ?? 'off'] }} />
      </span>
      {expanded && (
        <span style={{ minWidth: 0 }}>
          Backup and sync
          <span style={{ display: 'block', fontSize: '12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{text}</span>
        </span>
      )}
    </button>
  );
}

/** Front-page card: sign in, or take the next step of signing in (or open a backup file). */
export function RestoreFromCloudCard() {
  const v = useVaultController();
  const cloudOn = v.phase.kind !== 'off';
  const signedOut = v.phase.kind === 'signed-out' || (v.phase.kind === 'error' && !v.phase.user);
  const [title, detail] = signedOut ? ['Sign in with Google', 'New members: have your invitation code ready.']
    : v.phase.kind === 'off' ? ['Restore from a backup', 'Open an encrypted backup file.']
    : v.phase.kind === 'invite' ? ['Enter your invitation code', "You're signed in. One more code, then a passphrase."]
    : v.phase.kind === 'setup' ? ['Finish setting up your account', 'Choose a passphrase to protect your data.']
    : v.phase.kind === 'locked' ? ['Unlock your data', 'Enter your vault passphrase and your data loads.']
    : ['Backup and sync', 'See the status of your account.'];
  return (
    <>
      {v.phase.kind === 'synced' ? <div style={{ height: '28px' }} /> : (
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', width: '100%', maxWidth: '420px', margin: '28px 0 18px', color: 'var(--text-dim)', fontSize: '13px' }}>
          <span style={{ flex: 1, height: '1px', background: 'var(--border)' }} />{cloudOn ? 'Have an invitation or an account?' : 'already use Paper Gains?'}<span style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
        </div>
      )}
      <button
        onClick={() => { if (signedOut) void v.signIn(); else v.showModal(); }}
        style={{ display: 'flex', alignItems: 'center', gap: '16px', width: '100%', maxWidth: '420px', padding: '18px 20px', borderRadius: '14px', border: '1px solid var(--border)', background: 'var(--bg-subtle)', cursor: 'pointer', textAlign: 'left' }}
      >
        <span style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'var(--accent-dim)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.25rem', flexShrink: 0 }}><Icon name="cloud" size={22} /></span>
        <span style={{ display: 'flex', flexDirection: 'column', gap: '3px', flex: 1 }}>
          <span style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-bright)' }}>{title}</span>
          <span style={{ fontSize: '13px', color: 'var(--text-dim)', lineHeight: 1.45 }}>{detail}</span>
        </span>
        <span style={{ color: 'var(--accent)', fontSize: '1.1rem' }}>→</span>
      </button>
      {cloudOn && signedOut && (
        <button onClick={v.showModal} className="link-btn" style={{ marginTop: '10px' }}>
          or restore from a backup file
        </button>
      )}
    </>
  );
}
