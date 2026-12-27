import { t } from '../i18n';
export const MAX_ACCOUNT_NAME = 40;

/** Old account name to its current name. Names only. */
export type AccountAliases = Record<string, string>;

/** A plain message when `name` cannot be used for `current`, otherwise null. A case-only change is fine. */
export function checkAccountName(name: string, current: string, accounts: string[]): string | null {
  const clean = name.trim();
  if (!clean) return t().errors.accountNameNeeded;
  if (clean.length > MAX_ACCOUNT_NAME) return t().errors.nameTooLong(MAX_ACCOUNT_NAME);
  const taken = accounts.some(a => a !== current && a.toLowerCase() === clean.toLowerCase());
  return taken ? t().errors.nameTaken : null;
}

/**
 * Record a rename. Older names that pointed at `from` now point at `to`, so A to B then B to C
 * gives A to C and B to C. The current name is never an alias, so renaming back drops it.
 */
export function addAlias(aliases: AccountAliases, from: string, to: string): AccountAliases {
  const next: AccountAliases = {};
  for (const [old, current] of Object.entries({ ...aliases, [from]: from })) {
    next[old] = current === from ? to : current;
  }
  delete next[to];
  return next;
}

/** The name to pre-fill for an imported account: its alias when that account exists, else the name itself. */
export function resolveAlias(name: string, aliases: AccountAliases, accounts: string[]): string {
  const target = aliases[name];
  return target && accounts.includes(target) ? target : name;
}

/**
 * The name to pre-fill for each account in one file. The first keeps a shared name; later ones
 * add the last digits of their account number, so they are not merged.
 */
export function importNames(
  found: { accountNumber: string; suggestedName: string }[],
  aliases: AccountAliases,
  accounts: string[],
): Record<string, string> {
  const names: Record<string, string> = {};
  for (const { accountNumber, suggestedName } of found) {
    const taken = new Set(Object.values(names));
    let name = resolveAlias(suggestedName, aliases, accounts);
    for (let n = 1; taken.has(name); n++) {
      const tail = [accountNumber.slice(-4), n > 1 ? n : ''].join(' ').trim();
      name = resolveAlias(`${suggestedName.slice(0, MAX_ACCOUNT_NAME - tail.length - 1)} ${tail}`, aliases, accounts);
    }
    names[accountNumber] = name;
  }
  return names;
}

/** The account a new entry starts on: the page you are on, else the first account. */
export function defaultAccount(selected: string, accounts: string[]): string {
  return accounts.includes(selected) ? selected : accounts[0] ?? '';
}
