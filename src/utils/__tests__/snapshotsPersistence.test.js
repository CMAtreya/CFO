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

describe('Wealth Allocation Snapshots Persistence & Integrity', () => {
  beforeEach(() => {
    globalThis.localStorage.clear();
    DB.clearMemoryCache();
  });

  it('stores wealth allocation snapshot with totals, flat values and byOwner breakdown', async () => {
    const mockSnapshot = {
      id: 'snap_001',
      snapshotDate: '2026-03-31',
      notes: 'FY26 Year End Wealth Milestone',
      netWorth: 15000000,
      totalAssets: 16000000,
      totalLiabilities: 1000000,
      savings: 2000000,
      fd: 3000000,
      stocks: 5000000,
      mf: 3000000,
      retirals: 1000000,
      bonds: 500000,
      commodities: 1000000,
      pms: 500000,
      property: 0,
      loans: 1000000,
      totals: {
        netWorth: 15000000,
        totalAssets: 16000000,
        totalLiabilities: 1000000,
        savings: 2000000,
        fd: 3000000,
        stocks: 5000000,
        mf: 3000000,
        retirals: 1000000,
        bonds: 500000,
        commodities: 1000000,
        pms: 500000,
        property: 0,
        loans: 1000000
      },
      byOwner: {
        'owner_1': {
          ownerName: 'Vikram',
          netWorth: 10000000,
          totalAssets: 11000000,
          totalLiabilities: 1000000
        },
        'owner_2': {
          ownerName: 'Anita',
          netWorth: 5000000,
          totalAssets: 5000000,
          totalLiabilities: 0
        }
      }
    };

    await DB.set('snapshots', [mockSnapshot]);
    const retrieved = DB.get('snapshots');

    expect(retrieved).toHaveLength(1);
    expect(retrieved[0].id).toBe('snap_001');
    expect(retrieved[0].netWorth).toBe(15000000);
    expect(retrieved[0].totals.netWorth).toBe(15000000);
    expect(retrieved[0].byOwner['owner_1'].ownerName).toBe('Vikram');
  });

  it('persists multiple historical snapshots and preserves history across memory cache resets (app refresh)', async () => {
    const snaps = [
      {
        id: 'snap_q1',
        snapshotDate: '2026-03-31',
        notes: 'Q1 Snapshot',
        netWorth: 10000000,
        totalAssets: 10000000,
        totalLiabilities: 0,
        stocks: 5000000,
        mf: 5000000
      },
      {
        id: 'snap_q2',
        snapshotDate: '2026-06-30',
        notes: 'Q2 Snapshot',
        netWorth: 12000000,
        totalAssets: 12500000,
        totalLiabilities: 500000,
        stocks: 6500000,
        mf: 6000000
      }
    ];

    await DB.set('snapshots', snaps);

    // Simulate page refresh by clearing in-memory DB cache
    DB.clearMemoryCache();

    // Verify data is retrieved intact from persistent storage
    const reloaded = DB.get('snapshots');
    expect(reloaded).toHaveLength(2);
    expect(reloaded[0].id).toBe('snap_q1');
    expect(reloaded[0].netWorth).toBe(10000000);
    expect(reloaded[1].id).toBe('snap_q2');
    expect(reloaded[1].netWorth).toBe(12000000);
    expect(reloaded[1].totals.netWorth).toBe(12000000);
  });

  it('re-normalizes stringified SQLite totals_json and by_owner_json fields automatically', async () => {
    const rawSqliteRow = {
      id: 'snap_sqlite',
      snapshotDate: '2026-01-15',
      notes: 'Imported from SQLite',
      netWorth: 8000000,
      totalAssets: 8000000,
      totalLiabilities: 0,
      totals_json: JSON.stringify({
        netWorth: 8000000,
        totalAssets: 8000000,
        stocks: 4000000,
        mf: 4000000
      }),
      by_owner_json: JSON.stringify({
        'owner_1': { ownerName: 'Primary', netWorth: 8000000 }
      })
    };

    localStorage.setItem('mycfo_u_guest_snapshots', JSON.stringify([rawSqliteRow]));
    DB.clearMemoryCache();

    const loaded = DB.get('snapshots');
    expect(loaded).toHaveLength(1);
    expect(loaded[0].totals.stocks).toBe(4000000);
    expect(loaded[0].byOwner['owner_1'].ownerName).toBe('Primary');
  });
});
