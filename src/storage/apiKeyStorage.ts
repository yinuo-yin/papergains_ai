const KEY = 'pg:me:finnhub-key';

export function loadFinnhubKey(): string | null {
  return localStorage.getItem(KEY);
}

export function saveFinnhubKey(key: string): void {
  const trimmed = key.trim();
  if (trimmed) localStorage.setItem(KEY, trimmed);
  else localStorage.removeItem(KEY);
}
