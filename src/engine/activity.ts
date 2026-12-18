export const MAX_ACTIVITY = 200;

export interface ActivityEntry {
  at: number;
  text: string;
}

const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 });
const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

export function describeTrade(ticker: string, deltaShares: number, price: number, account: string): string {
  const verb = deltaShares > 0 ? 'Bought' : 'Sold';
  const at = price > 0 ? ` at ${money(price)}` : '';
  return `${verb} ${num(Math.abs(deltaShares))} ${ticker.toUpperCase()}${at} in ${account}`;
}

export function describeEdit(ticker: string, account: string, shares: number): string {
  return `Edited ${ticker.toUpperCase()} in ${account}: now ${num(shares)} shares`;
}

export function describeRemoval(ticker: string, account: string | null): string {
  return `Removed ${ticker.toUpperCase()} from ${account ?? 'all accounts'}`;
}

export function describeAccountRemoval(account: string, count: number): string {
  return `Removed account ${account} (${count} ${count === 1 ? 'holding' : 'holdings'})`;
}

/** Newest first, oldest dropped past the cap. */
export function appendActivity(log: ActivityEntry[], entry: ActivityEntry): ActivityEntry[] {
  return [entry, ...log].slice(0, MAX_ACTIVITY);
}
