import { describe, it, expect, beforeEach } from 'vitest';
import { DB } from '../db';

// Node environment localStorage polyfill for vitest
if (typeof globalThis.localStorage === 'undefined') {
  let store = {};
  globalThis.localStorage = {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { store = {}; }
  };
}

describe('User Registration Fresh Database Isolation', () => {
  beforeEach(() => {
    globalThis.localStorage.clear();
    DB.clearMemoryCache();
  });

  it('creates a 100% fresh empty database for newly registered users with only the user as primary owner', async () => {
    // Put some static legacy data in old localStorage keys to verify no leakage occurs
    globalThis.localStorage.setItem('mycfo_stocks', JSON.stringify([{ id: 'old_1', symbol: 'OLDSTOCK' }]));
    globalThis.localStorage.setItem('mycfo_savings', JSON.stringify([{ id: 'old_sav', bankName: 'Old Bank' }]));
    globalThis.localStorage.setItem('mycfo_owners', JSON.stringify([{ id: 'old_owner', name: 'Old User' }]));

    // Register new user Alice
    const res = await DB.registerWebUser({
      username: 'AliceWealth',
      password: 'password123'
    });

    expect(res.success).toBe(true);

    // Log in Alice
    const loginRes = await DB.loginWebUser({
      username: 'AliceWealth',
      password: 'password123'
    });
    expect(loginRes.success).toBe(true);

    await DB.loadAll('AliceWealth');

    // All portfolio asset tables must be empty
    expect(DB.get('stocks')).toEqual([]);
    expect(DB.get('savings')).toEqual([]);
    expect(DB.get('fd')).toEqual([]);
    expect(DB.get('mf')).toEqual([]);
    expect(DB.get('retirals')).toEqual([]);
    expect(DB.get('bonds')).toEqual([]);
    expect(DB.get('commodities')).toEqual([]);
    expect(DB.get('pms')).toEqual([]);
    expect(DB.get('property')).toEqual([]);
    expect(DB.get('loans')).toEqual([]);
    expect(DB.get('insurance')).toEqual([]);
    expect(DB.get('snapshots')).toEqual([]);

    // Owners table should have ONLY Alice
    const owners = DB.get('owners');
    expect(owners).toHaveLength(1);
    expect(owners[0].name).toBe('AliceWealth');
    expect(owners[0].relationship).toBe('Self');
    expect(owners[0].is_primary).toBe(1);
  });

  it('maintains strict isolation between two different user accounts', async () => {
    // Register User 1: Bob
    await DB.registerWebUser({ username: 'BobTrader', password: 'password123' });
    await DB.loginWebUser({ username: 'BobTrader', password: 'password123' });
    await DB.loadAll('BobTrader');

    // Add Bob's stock
    await DB.set('stocks', [{ id: 's1', symbol: 'INFY', qty: 10 }]);
    expect(DB.get('stocks')).toHaveLength(1);

    // Register User 2: Charlie
    await DB.registerWebUser({ username: 'CharlieInvestor', password: 'password123' });
    await DB.loginWebUser({ username: 'CharlieInvestor', password: 'password123' });
    await DB.loadAll('CharlieInvestor');

    // Charlie must have clean 0 stocks
    expect(DB.get('stocks')).toEqual([]);
    expect(DB.get('owners')[0].name).toBe('CharlieInvestor');

    // Switch back to Bob
    await DB.loginWebUser({ username: 'BobTrader', password: 'password123' });
    await DB.loadAll('BobTrader');
    expect(DB.get('stocks')).toHaveLength(1);
    expect(DB.get('stocks')[0].symbol).toBe('INFY');
    expect(DB.get('owners')[0].name).toBe('BobTrader');
  });
});
