import { useCallback, useState } from 'react';
import type { WatchItem, HoldingBucket } from '../types';
import {
  loadWatchItems, saveWatchItems,
  loadBuckets, saveBuckets,
} from '../storage/watchlistStorage';
import { canAddWatch } from '../engine/watch';

export interface UseWatchlistReturn {
  watchItems: WatchItem[];
  buckets: Record<string, HoldingBucket>;
  addWatchItem: (ticker: string, note?: string) => void;
  removeWatchItem: (id: string) => void;
  updateWatchNote: (id: string, note: string) => void;
  setBucket: (ticker: string, bucket: HoldingBucket | null) => void;
}

export function useWatchlist(): UseWatchlistReturn {
  const [watchItems, setWatchItemsRaw] = useState<WatchItem[]>(() => loadWatchItems());
  const [buckets, setBucketsRaw]       = useState<Record<string, HoldingBucket>>(() => loadBuckets());

  function setWatchItems(items: WatchItem[]) {
    saveWatchItems(items);
    setWatchItemsRaw(items);
  }

  function setBucketsState(b: Record<string, HoldingBucket>) {
    saveBuckets(b);
    setBucketsRaw(b);
  }

  const addWatchItem = useCallback((ticker: string, note?: string) => {
    const t = ticker.trim().toUpperCase();
    const items = loadWatchItems();
    if (!t || !canAddWatch(items) || items.some(w => w.ticker.toUpperCase() === t)) return;
    setWatchItems([
      ...items,
      { id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, ticker: t, note, addedAt: Date.now() },
    ]);
  }, []);

  const removeWatchItem = useCallback((id: string) => {
    setWatchItems(loadWatchItems().filter(w => w.id !== id));
  }, []);

  const updateWatchNote = useCallback((id: string, note: string) => {
    setWatchItems(loadWatchItems().map(w => w.id === id ? { ...w, note } : w));
  }, []);

  const setBucket = useCallback((ticker: string, bucket: HoldingBucket | null) => {
    const t = ticker.toUpperCase();
    const current = loadBuckets();
    if (bucket === null) {
      const rest = { ...current };
      delete rest[t];
      setBucketsState(rest);
    } else {
      setBucketsState({ ...current, [t]: bucket });
    }
  }, []);

  return { watchItems, buckets, addWatchItem, removeWatchItem, updateWatchNote, setBucket };
}
