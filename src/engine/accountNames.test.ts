import { describe, it, expect } from 'vitest';
import { checkAccountName, addAlias, resolveAlias, defaultAccount, MAX_ACCOUNT_NAME, importNames } from './accountNames';

const accounts = ['Individual - TOD', 'Roth IRA'];

describe('checkAccountName', () => {
  it('accepts a new name, a trimmed name and a case-only change', () => {
    expect(checkAccountName('Taxable', 'Individual - TOD', accounts)).toBeNull();
    expect(checkAccountName('  Taxable  ', 'Individual - TOD', accounts)).toBeNull();
    expect(checkAccountName('individual - tod', 'Individual - TOD', accounts)).toBeNull();
  });

  it('refuses empty, over-long and duplicate names', () => {
    expect(checkAccountName('   ', 'Roth IRA', accounts)).toMatch(/Enter a name/);
    expect(checkAccountName('x'.repeat(MAX_ACCOUNT_NAME), 'Roth IRA', accounts)).toBeNull();
    expect(checkAccountName('x'.repeat(MAX_ACCOUNT_NAME + 1), 'Roth IRA', accounts)).toMatch(/40 characters/);
    expect(checkAccountName('ROTH ira', 'Individual - TOD', accounts)).toMatch(/already have/);
  });
});

describe('addAlias', () => {
  it('records old to new', () => {
    expect(addAlias({}, 'A', 'B')).toEqual({ A: 'B' });
  });

  it('flattens a chain: A to B then B to C gives A to C and B to C', () => {
    expect(addAlias({ A: 'B' }, 'B', 'C')).toEqual({ A: 'C', B: 'C' });
  });

  it('drops the alias when renaming back', () => {
    expect(addAlias({ A: 'B' }, 'B', 'A')).toEqual({ B: 'A' });
  });

  it('does not change the input', () => {
    const before = { A: 'B' };
    addAlias(before, 'B', 'C');
    expect(before).toEqual({ A: 'B' });
  });
});

describe('resolveAlias', () => {
  it('uses the alias when that account exists', () => {
    expect(resolveAlias('Old', { Old: 'Taxable' }, ['Taxable'])).toBe('Taxable');
  });

  it('ignores an alias pointing at a missing account, and unknown names', () => {
    expect(resolveAlias('Old', { Old: 'Gone' }, ['Taxable'])).toBe('Old');
    expect(resolveAlias('Other', { Old: 'Taxable' }, ['Taxable'])).toBe('Other');
  });
});

describe('defaultAccount', () => {
  it('picks the page account, else the first', () => {
    expect(defaultAccount('Roth IRA', accounts)).toBe('Roth IRA');
    expect(defaultAccount('all', accounts)).toBe('Individual - TOD');
    expect(defaultAccount('Gone', accounts)).toBe('Individual - TOD');
    expect(defaultAccount('all', [])).toBe('');
  });
});

describe('importNames', () => {
  const two = [{ accountNumber: 'X1110979', suggestedName: 'Individual' }, { accountNumber: 'X2221234', suggestedName: 'Individual' }];

  it('tells two accounts with one name apart by account number, keeping the first name', () => {
    expect(importNames(two, {}, ['Individual'])).toEqual({ X1110979: 'Individual', X2221234: 'Individual 1234' });
  });

  it('follows a rename of the second one', () => {
    expect(importNames(two, { 'Individual 1234': 'Joint' }, ['Individual', 'Joint']).X2221234).toBe('Joint');
  });

  it('stays distinct when the last digits match too', () => {
    const names = importNames([...two, { accountNumber: 'Y3331234', suggestedName: 'Individual' }], {}, []);
    expect(new Set(Object.values(names)).size).toBe(3);
  });
});
