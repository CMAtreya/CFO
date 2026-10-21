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

describe('Asset Addition & Removal Snapshot Behavior (No Auto-Snapshot on Asset Changes)', () => {
  beforeEach(async () => {
    globalThis.localStorage.clear();
    DB.clearMemoryCache();
    await DB.clearAll();
    await DB.set('owners', [
      { id: 'owner_1', name: 'Vikram Atreya', relationship: 'Self', is_primary: 1, age: 38 },
      { id: 'owner_2', name: 'Ananya Atreya', relationship: 'Spouse', is_primary: 0, age: 36 }
    ]);
    // Reset snapshots clean
    await DB.set('snapshots', []);
  });

  it('does NOT automatically capture a snapshot when stocks are added or updated', async () => {
    await DB.set('stocks', [
      { id: 's1', symbol: 'RELIANCE', qty: 100, cmp: 3000, valueAtMarket: 300000, owner_id: 'owner_1' },
      { id: 's2', symbol: 'TCS', qty: 50, cmp: 4000, valueAtMarket: 200000, owner_id: 'owner_2' }
    ]);

    const snapshots = DB.get('snapshots');
    expect(snapshots.length).toBe(0);
  });

  it('does NOT automatically capture a snapshot when stocks are removed', async () => {
    // Add initial stocks
    await DB.set('stocks', [
      { id: 's1', symbol: 'RELIANCE', qty: 100, cmp: 3000, valueAtMarket: 300000, owner_id: 'owner_1' },
      { id: 's2', symbol: 'TCS', qty: 50, cmp: 4000, valueAtMarket: 200000, owner_id: 'owner_2' }
    ]);
    expect(DB.get('snapshots').length).toBe(0);

    // Remove one stock
    await DB.set('stocks', [
      { id: 's1', symbol: 'RELIANCE', qty: 100, cmp: 3000, valueAtMarket: 300000, owner_id: 'owner_1' }
    ]);
    expect(DB.get('snapshots').length).toBe(0);

    // Clear stocks
    await DB.set('stocks', []);
    expect(DB.get('snapshots').length).toBe(0);
  });

  it('does NOT capture snapshots when mutual funds and fixed deposits are added or modified', async () => {
    await DB.set('mf', [
      { id: 'mf1', schemeName: 'Parag Parikh Flexi Cap', units: 1000, nav: 75, marketValue: 75000, owner_id: 'owner_1' }
    ]);

    let snapshots = DB.get('snapshots');
    expect(snapshots.length).toBe(0);

    await DB.set('fd', [
      { id: 'fd1', bankName: 'HDFC Bank', principal: 250000, owner_id: 'owner_1' }
    ]);

    snapshots = DB.get('snapshots');
    expect(snapshots.length).toBe(0);
  });

  it('does NOT capture snapshots when loans, insurance, property, bonds, commodities, pms, retirals are updated', async () => {
    await DB.set('loans', [
      { id: 'l1', loan_name: 'Home Loan', current_outstanding: 400000, sanctioned_amount: 500000, emi: 15000, owner_id: 'owner_1', status: 'ACTIVE' }
    ]);
    await DB.set('insurance', [
      { id: 'ins1', policyName: 'Term Life 1 Cr', sumAssured: 10000000, premiumAmount: 18000, owner_id: 'owner_1', status: 'Active' }
    ]);
    await DB.set('property', [
      { id: 'prop1', property_name: 'Bengaluru Villa', marketValue: 15000000, owner_id: 'owner_1' }
    ]);
    await DB.set('commodities', [
      { id: 'gold1', metalType: 'Gold', grams: 50, ratePerGram: 7200, amount: 360000, owner_id: 'owner_2' }
    ]);
    await DB.set('bonds', [
      { id: 'b1', bondName: 'GOI 7.18% 2033', valueAtMarket: 500000, owner_id: 'owner_1' }
    ]);
    await DB.set('pms', [
      { id: 'pms1', strategyName: 'Marcellus Consistent Compounders', currentAmount: 2500000, owner_id: 'owner_1' }
    ]);
    await DB.set('retirals', [
      { id: 'epf1', schemeName: 'EPF Account', currentAmount: 1200000, owner_id: 'owner_1' }
    ]);
    await DB.set('custom_asset_types', [
      { id: 'type_pe', type_name: 'Private Equity', category: 'Real Assets', liquidity_class: 'Non-Liquid' }
    ]);
    await DB.set('custom_asset_holdings', [
      { id: 'h1', asset_type_id: 'type_pe', fieldValues: { companyName: 'Fintech Startup', currentValue: 2000000 }, owner_id: 'owner_1' }
    ]);

    expect(DB.get('snapshots').length).toBe(0);
  });

  it('captures a snapshot when triggerAutoSnapshot: true is explicitly requested in options', async () => {
    await DB.set('stocks', [
      { id: 's1', symbol: 'RELIANCE', qty: 100, cmp: 3000, valueAtMarket: 300000, owner_id: 'owner_1' },
      { id: 's2', symbol: 'TCS', qty: 50, cmp: 4000, valueAtMarket: 200000, owner_id: 'owner_2' }
    ], { triggerAutoSnapshot: true });

    const snapshots = DB.get('snapshots');
    expect(snapshots.length).toBe(1);
    const snap = snapshots[0];
    expect(snap.is_automated).toBe(true);
    expect(snap.notes).toContain('Stocks & Equities');
    expect(snap.stocks).toBe(500000);
    expect(snap.totalAssets).toBe(500000);
    expect(snap.netWorth).toBe(500000);
    expect(snap.byOwner['owner_1'].totalAssets).toBe(300000);
    expect(snap.byOwner['owner_2'].totalAssets).toBe(200000);
  });

  it('captures custom asset snapshots when triggerAutoSnapshot: true is explicitly passed', async () => {
    await DB.set('custom_asset_types', [
      { id: 'type_pe', type_name: 'Private Equity', category: 'Real Assets', liquidity_class: 'Non-Liquid' }
    ]);
    await DB.set('custom_asset_holdings', [
      { id: 'h1', asset_type_id: 'type_pe', fieldValues: { companyName: 'Fintech Startup', currentValue: 2000000 }, owner_id: 'owner_1' }
    ], { triggerAutoSnapshot: true });

    const snapshots = DB.get('snapshots');
    expect(snapshots.length).toBe(1);
    const latest = snapshots[snapshots.length - 1];
    expect(latest.totalAssets).toBe(2000000);
    expect(latest.netWorth).toBe(2000000);
  });

  it('never recurses infinitely when setting snapshots table directly', async () => {
    const existingSnaps = DB.get('snapshots');
    const initialCount = existingSnaps.length;

    await DB.set('snapshots', [
      ...existingSnaps,
      {
        id: 'manual_snap_001',
        snapshotDate: '2026-06-30',
        notes: 'Manual Milestone',
        netWorth: 1000000,
        totalAssets: 1000000,
        totalLiabilities: 0,
        is_automated: false
      }
    ]);

    const reloaded = DB.get('snapshots');
    expect(reloaded.length).toBe(initialCount + 1);
    expect(reloaded[reloaded.length - 1].id).toBe('manual_snap_001');
    expect(reloaded[reloaded.length - 1].is_automated).toBe(false);
  });

  it('persists manual snapshot records across memory cache resets', async () => {
    await DB.set('snapshots', [
      {
        id: 'manual_snap_002',
        snapshotDate: '2026-07-01',
        notes: 'Manual Save',
        stocks: 80000,
        netWorth: 80000,
        totalAssets: 80000,
        totals: { stocks: 80000, netWorth: 80000, totalAssets: 80000 },
        byOwner: { 'owner_1': { totalAssets: 80000 } },
        is_automated: false
      }
    ]);

    expect(DB.get('snapshots').length).toBe(1);

    // Simulate page refresh
    DB.clearMemoryCache();

    const reloaded = DB.get('snapshots');
    expect(reloaded).toHaveLength(1);
    expect(reloaded[0].stocks).toBe(80000);
    expect(reloaded[0].is_automated).toBe(false);
    expect(reloaded[0].totals.stocks).toBe(80000);
    expect(reloaded[0].byOwner['owner_1'].totalAssets).toBe(80000);
  });
});
