import type { VaultPhase, SyncStatus } from './useVault';
import { t } from '../i18n';

export type StatusTone = 'ok' | 'busy' | 'warn' | 'off';
export interface StatusView { text: string; tone: StatusTone }

export function relativeTime(ts: number, now: number): string {
  const minutes = Math.floor((now - ts) / 60_000);
  if (minutes < 1) return t().sync.justNow;
  if (minutes < 60) return t().sync.minutes(minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t().sync.hours(hours);
  return t().sync.days(Math.floor(hours / 24));
}

/** Header / sidebar status for the current vault state; null when cloud sync is not set up. */
export function syncStatus(phase: VaultPhase, sync: SyncStatus, now: number): StatusView | null {
  const words = t().sync;
  switch (phase.kind) {
    case 'off': return null;
    case 'signed-out': return { text: words.notSignedIn, tone: 'off' };
    case 'starting':
    case 'checking': return { text: words.connecting, tone: 'busy' };
    case 'invite': return { text: words.invite, tone: 'warn' };
    case 'setup': return { text: words.setup, tone: 'warn' };
    case 'locked': return { text: words.locked, tone: 'warn' };
    case 'choose': return { text: words.choose, tone: 'warn' };
    case 'conflict': return { text: words.conflict, tone: 'warn' };
    case 'error': return { text: words.problem, tone: 'warn' };
    case 'synced':
      if (sync.error) return { text: words.saveFailed, tone: 'warn' };
      if (sync.saving) return { text: words.saving, tone: 'busy' };
      return { text: sync.lastSavedAt ? words.syncedAgo(relativeTime(sync.lastSavedAt, now)) : words.synced, tone: 'ok' };
  }
}
