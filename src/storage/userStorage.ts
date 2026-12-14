const KEY = 'pg:me:username';

export function loadUsername(): string {
  return localStorage.getItem(KEY) ?? '';
}

export function saveUsername(name: string): void {
  if (name.trim()) {
    localStorage.setItem(KEY, name.trim());
  } else {
    localStorage.removeItem(KEY);
  }
}
