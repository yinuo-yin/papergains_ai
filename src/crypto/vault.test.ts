import { describe, it, expect } from 'vitest';
import {
  createVault, unlockWithPassphrase, unlockWithRecoveryKey, openVault, resealVault,
  changePassphrase, parseEnvelope, generateRecoveryKey, normalizeRecoveryKey, VaultError,
  PBKDF2_ITERATIONS,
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
