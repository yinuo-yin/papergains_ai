import { describe, it, expect } from 'vitest';
import { relativeTime, syncStatus } from './syncStatus';
import type { SyncStatus, VaultPhase } from './useVault';

const user = { uid: 'u1', email: 'a@example.com' };
const idle: SyncStatus = { saving: false, lastSavedAt: null, error: null };
const NOW = 1_700_000_000_000;

describe('relativeTime', () => {
  it('rounds down to minutes, hours, days', () => {
    expect(relativeTime(NOW - 20_000, NOW)).toBe('just now');
    expect(relativeTime(NOW - 2 * 60_000 - 5_000, NOW)).toBe('2 min ago');
    expect(relativeTime(NOW - 3 * 3_600_000, NOW)).toBe('3 h ago');
    expect(relativeTime(NOW - 50 * 3_600_000, NOW)).toBe('2 d ago');
  });
});

describe('syncStatus', () => {
  it('shows nothing when cloud sync is not configured', () => {
    expect(syncStatus({ kind: 'off' }, idle, NOW)).toBeNull();
  });

  it('says Not signed in for signed-out visitors', () => {
    expect(syncStatus({ kind: 'signed-out' }, idle, NOW)).toEqual({ text: 'Not signed in', tone: 'off' });
  });

  it('shows Synced with age, Saving and save failures when synced', () => {
    const synced: VaultPhase = { kind: 'synced', user };
    expect(syncStatus(synced, { ...idle, lastSavedAt: NOW - 120_000 }, NOW)?.text).toBe('Synced 2 min ago');
    expect(syncStatus(synced, { ...idle, saving: true }, NOW)).toEqual({ text: 'Saving…', tone: 'busy' });
    expect(syncStatus(synced, { ...idle, error: 'offline' }, NOW)?.tone).toBe('warn');
  });

  it('flags states that need the user', () => {
    expect(syncStatus({ kind: 'conflict', user }, idle, NOW)?.text).toBe('Reload to merge');
    expect(syncStatus({ kind: 'locked', user, updatedAt: 1, passkeys: false }, idle, NOW)?.tone).toBe('warn');
  });
});
