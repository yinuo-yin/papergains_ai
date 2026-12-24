import { useSyncExternalStore } from 'react';

/** Below 768: bottom bar and folded header. Below 1024: tables become cards. Matched in index.css. */
export const PHONE = '(max-width: 767.98px)';
export const NARROW = '(max-width: 1023.98px)';

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    onChange => {
      const media = window.matchMedia(query);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
  );
}
