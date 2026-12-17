import { describe, it, expect } from 'vitest';
import {
  createVault, unlockWithPassphrase, unlockWithRecoveryKey, openVault, resealVault,
  changePassphrase, parseEnvelope, generateRecoveryKey, normalizeRecoveryKey, VaultError,
  PBKDF2_ITERATIONS, addPasskey, unlockWithPasskey, removePasskey, canRemovePasskey, withPasskeys, newPasskeySalt,
  generateDeviceKey, wrapForDevice, unwrapFromDevice, toB64Url, fromB64Url,
} from './vault';

// Fewer PBKDF2 rounds keep tests fast; production uses PBKDF2_ITERATIONS.
const FAST = { iterations: 1000 };
const SECRET = '{"holdings":[{"account":"Z12345678","ticker":"NVDA","shares":42}]}';

describe('vault crypto', () => {
  it('round-trips through JSON with the passphrase', async () => {
    const v = await createVault(SECRET, 'correct horse battery', undefined, FAST);
    const json = JSON.stringify(v.envelope);
    expect(json).not.toContain('NVDA');
    expect(json).not.toContain('Z12345678');
    const again = await unlockWithPassphrase(parseEnvelope(json), 'correct horse battery');
    expect(await openVault(again)).toBe(SECRET);
  });

  it('defaults to 600k PBKDF2 iterations', async () => {
    expect(PBKDF2_ITERATIONS).toBe(600_000);
  });

  it('rejects a wrong passphrase', async () => {
    const v = await createVault(SECRET, 'correct horse battery', undefined, FAST);
    await expect(unlockWithPassphrase(v.envelope, 'wrong horse battery')).rejects.toMatchObject({ code: 'bad-secret' });
  });

  it('rejects short passphrases', async () => {
    await expect(createVault(SECRET, 'short', undefined, FAST)).rejects.toBeInstanceOf(VaultError);
  });

  it('unlocks with the recovery key, in any spacing or case', async () => {
    const rk = generateRecoveryKey();
    expect(rk).toMatch(/^[A-Z2-9]{5}(-[A-Z2-9]{5}){4}$/);
    const v = await createVault(SECRET, 'correct horse battery', rk, FAST);
    const messy = rk.toLowerCase().replace(/-/g, ' ');
    const r = await unlockWithRecoveryKey(v.envelope, messy);
    expect(await openVault(r)).toBe(SECRET);
    await expect(unlockWithRecoveryKey(v.envelope, generateRecoveryKey())).rejects.toMatchObject({ code: 'bad-secret' });
  });

  it('detects tampering with the payload', async () => {
    const v = await createVault(SECRET, 'correct horse battery', undefined, FAST);
    const ct = v.envelope.data.ct;
    const flipped = (ct[5] === 'A' ? 'B' : 'A');
    const bad = { ...v, envelope: { ...v.envelope, data: { ...v.envelope.data, ct: ct.slice(0, 5) + flipped + ct.slice(6) } } };
    await expect(openVault(bad)).rejects.toMatchObject({ code: 'bad-format' });
  });

  it('reseal uses a fresh IV and keeps the keys', async () => {
    const v = await createVault(SECRET, 'correct horse battery', undefined, FAST);
    const v2 = await resealVault(v, 'updated', 123);
    expect(v2.envelope.data.iv).not.toBe(v.envelope.data.iv);
    expect(v2.envelope.updatedAt).toBe(123);
    const again = await unlockWithPassphrase(v2.envelope, 'correct horse battery');
    expect(await openVault(again)).toBe('updated');
  });

  it('changePassphrase: new one works, old one fails, recovery still works', async () => {
    const rk = generateRecoveryKey();
    const v = await createVault(SECRET, 'correct horse battery', rk, FAST);
    const r = await unlockWithRecoveryKey(v.envelope, rk);
    const v2 = await changePassphrase(r, 'a brand new passphrase', FAST);
    await expect(unlockWithPassphrase(v2.envelope, 'correct horse battery')).rejects.toMatchObject({ code: 'bad-secret' });
    expect(await openVault(await unlockWithPassphrase(v2.envelope, 'a brand new passphrase'))).toBe(SECRET);
    expect(await openVault(await unlockWithRecoveryKey(v2.envelope, rk))).toBe(SECRET);
  });

  it('parseEnvelope rejects other files', () => {
    expect(() => parseEnvelope('Account,Ticker\nX,Y')).toThrow(VaultError);
    expect(() => parseEnvelope('{"format":"other"}')).toThrow(VaultError);
  });

  it('normalizeRecoveryKey rejects ambiguous or short input', () => {
    expect(normalizeRecoveryKey('ABCDE')).toBeNull();
    expect(normalizeRecoveryKey('O'.repeat(25))).toBeNull();
  });
});

const fakePrf = (seed: number) => Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + seed) & 255);
const newPasskey = (id: string, seed: number) => ({ id, salt: newPasskeySalt(), prfOutput: fakePrf(seed), label: id });

describe('passkeys', () => {
  it('wraps and unwraps the same data key with a faked PRF output', async () => {
    const v = await createVault(SECRET, 'correct horse battery', undefined, FAST);
    const p = newPasskey('cred-1', 1);
    const withKey = await addPasskey(v, p, 5);
    expect(withKey.envelope.passkeys).toEqual([expect.objectContaining({ id: 'cred-1', salt: p.salt, createdAt: 5, label: 'cred-1' })]);
    const json = JSON.stringify(withKey.envelope);
    const opened = await unlockWithPasskey(parseEnvelope(json), 'cred-1', p.prfOutput);
    expect(await openVault(opened)).toBe(SECRET);
    expect(json).not.toContain(toB64Url(p.prfOutput));
  });

  it('refuses another PRF output or an unknown passkey', async () => {
    const v = await addPasskey(await createVault(SECRET, 'correct horse battery', undefined, FAST), newPasskey('a', 1));
    await expect(unlockWithPasskey(v.envelope, 'a', fakePrf(2))).rejects.toMatchObject({ code: 'bad-secret' });
    await expect(unlockWithPasskey(v.envelope, 'b', fakePrf(1))).rejects.toMatchObject({ code: 'bad-secret' });
  });

  it('does not let one passkey entry stand in for another', async () => {
    const v = await createVault(SECRET, 'correct horse battery', undefined, FAST);
    const both = await addPasskey(await addPasskey(v, newPasskey('a', 1)), newPasskey('b', 1));
    const [a, b] = both.envelope.passkeys!;
    const swapped = { ...both.envelope, passkeys: [{ ...a, wrapped: b.wrapped, iv: b.iv }, b] };
    await expect(unlockWithPasskey(swapped, 'a', fakePrf(1))).rejects.toMatchObject({ code: 'bad-secret' });
  });

  it('keeps passphrase and recovery key working, and old envelopes without passkeys', async () => {
    const rk = generateRecoveryKey();
    const v = await addPasskey(await createVault(SECRET, 'correct horse battery', rk, FAST), newPasskey('a', 1));
    expect(await openVault(await unlockWithPassphrase(v.envelope, 'correct horse battery'))).toBe(SECRET);
    expect(await openVault(await unlockWithRecoveryKey(v.envelope, rk))).toBe(SECRET);
    expect(() => parseEnvelope(JSON.stringify({ ...v.envelope, passkeys: 'x' }))).toThrow(VaultError);
    const old = await createVault(SECRET, 'correct horse battery', undefined, FAST);
    expect(parseEnvelope(JSON.stringify(old.envelope)).passkeys).toBeUndefined();
  });

  it('reseal and passphrase change keep the passkeys', async () => {
    const v = await addPasskey(await createVault(SECRET, 'correct horse battery', undefined, FAST), newPasskey('a', 1));
    const next = await changePassphrase(await resealVault(v, 'updated'), 'a brand new passphrase', FAST);
    const opened = await unlockWithPasskey(next.envelope, 'a', fakePrf(1));
    expect(await openVault(opened)).toBe('updated');
  });

  it('removes a passkey, and refuses to remove the last way in', async () => {
    const v = await addPasskey(await createVault(SECRET, 'correct horse battery', undefined, FAST), newPasskey('a', 1));
    const gone = removePasskey(v, 'a');
    expect(gone.envelope.passkeys).toBeUndefined();
    await expect(unlockWithPasskey(gone.envelope, 'a', fakePrf(1))).rejects.toMatchObject({ code: 'bad-secret' });

    const onlyPasskey = { ...v, envelope: { ...v.envelope, passphrase: undefined as never } };
    expect(canRemovePasskey(onlyPasskey.envelope, 'a')).toBe(false);
    expect(() => removePasskey(onlyPasskey, 'a')).toThrow(expect.objectContaining({ code: 'last-way-in' }));
    const two = await addPasskey(onlyPasskey, newPasskey('b', 2));
    expect(canRemovePasskey(two.envelope, 'a')).toBe(true);
  });

  it('base64url round-trips', () => {
    const bytes = Uint8Array.from([251, 255, 254, 0, 1]);
    expect(toB64Url(bytes)).toBe('-__-AAE');
    expect(Array.from(fromB64Url('-__-AAE'))).toEqual(Array.from(bytes));
  });
});

describe('remember this device', () => {
  it('wraps the data key with a non-extractable device key and opens the vault with it', async () => {
    const v = await createVault(SECRET, 'correct horse battery', undefined, FAST);
    const deviceKey = await generateDeviceKey();
    expect(deviceKey.extractable).toBe(false);
    const sealed = await wrapForDevice(v.dataKey, deviceKey);
    const dataKey = await unwrapFromDevice(sealed, deviceKey);
    expect(await openVault({ dataKey, envelope: v.envelope })).toBe(SECRET);
    await expect(unwrapFromDevice(sealed, await generateDeviceKey())).rejects.toThrow();
  });
});

describe('withPasskeys', () => {
  it('replaces only the passkeys and keeps newer data', async () => {
    const stale = await createVault(SECRET, 'correct horse battery', undefined, FAST);
    const latest = await resealVault(stale, 'newer data');
    const next = withPasskeys(latest, [{ id: 'a', salt: 's', iv: 'i', wrapped: 'w', createdAt: 1, label: 'x' }]);
    expect(next.envelope.data).toEqual(latest.envelope.data);
    expect(next.envelope.data).not.toEqual(stale.envelope.data);
    expect(next.envelope.passkeys?.map(k => k.id)).toEqual(['a']);
    expect(withPasskeys(next, []).envelope.passkeys).toBeUndefined();
  });
});
