import type { VaultPhase, SyncStatus } from './useVault';

export type StatusTone = 'ok' | 'busy' | 'warn' | 'off';
export interface StatusView { text: string; tone: StatusTone }

export function relativeTime(ts: number, now: number): string {
  const minutes = Math.floor((now - ts) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

/** Header / sidebar status for the current vault state; null when cloud sync is not set up. */
export function syncStatus(phase: VaultPhase, sync: SyncStatus, now: number): StatusView | null {
  switch (phase.kind) {
    case 'off': return null;
    case 'signed-out': return { text: 'Not signed in', tone: 'off' };
    case 'starting':
    case 'checking': return { text: 'Connecting…', tone: 'busy' };
    case 'invite': return { text: 'Invitation needed', tone: 'warn' };
    case 'setup': return { text: 'Finish setup', tone: 'warn' };
    case 'locked': return { text: 'Locked · unlock to sync', tone: 'warn' };
    case 'choose': return { text: 'Choose a copy to keep', tone: 'warn' };
    case 'conflict': return { text: 'Reload to merge', tone: 'warn' };
    case 'error': return { text: 'Sync problem', tone: 'warn' };
    case 'synced':
      if (sync.error) return { text: 'Save failed · will retry', tone: 'warn' };
      if (sync.saving) return { text: 'Saving…', tone: 'busy' };
      return { text: sync.lastSavedAt ? `Synced ${relativeTime(sync.lastSavedAt, now)}` : 'Synced', tone: 'ok' };
  }
}
