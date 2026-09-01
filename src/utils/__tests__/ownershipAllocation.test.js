import { describe, it, expect, beforeEach } from 'vitest';
import { DB } from '../db';
import {
  ALL_ASSET_TABLES,
  ASSET_TABLE_METADATA,
  getOwnershipMetrics,
  reallocateOwnerAssets,
  allocateAllAssetsToOneOwner,
  fixAllUnallocatedAssets,
  deleteOwnerSafely,
  autoAllocateIfSingleMember
} from '../ownerAssetEngine';

describe('Ownership Allocation & Safe Deletion Engine', () => {
  beforeEach(async () => {
    // Clear all asset tables
    for (const table of ALL_ASSET_TABLES) {
      await DB.set(table, []);
    }
    await DB.set('owners', [
      { id: 'owner_1', name: 'Alice', relationship: 'Self', is_primary: 1 },
      { id: 'owner_2', name: 'Bob', relationship: 'Spouse', is_primary: 0 }
    ]);
  });

  it('calculates ownership metrics accurately across diverse asset tables', async () => {
    await DB.set('stocks', [
      { id: 's1', symbol: 'INFY', qty: 10, cmp: 1500, valueAtMarket: 15000, owner_id: 'owner_1' },
      { id: 's2', symbol: 'TCS', qty: 5, cmp: 3000, valueAtMarket: 15000, owner_id: 'owner_2' }
    ]);
    await DB.set('mf', [
      { id: 'm1', schemeName: 'Nifty 50 Index', units: 100, nav: 50, marketValue: 5000, owner_id: 'owner_1' }
    ]);
    await DB.set('fd', [
      { id: 'f1', bankName: 'HDFC Bank', principal: 100000, owner_id: 'owner_2' }
    ]);

    const metrics = getOwnershipMetrics();
    expect(metrics.grandTotalItems).toBe(4);
    expect(metrics.ownerMetrics['owner_1'].assetCount).toBe(2);
    expect(metrics.ownerMetrics['owner_1'].totalAssets).toBe(15000 + 5000);

    expect(metrics.ownerMetrics['owner_2'].assetCount).toBe(2);
    expect(metrics.ownerMetrics['owner_2'].totalAssets).toBe(15000 + 100000);
  });

  it('reallocates holdings from one owner to another', async () => {
    await DB.set('stocks', [
      { id: 's1', symbol: 'RELIANCE', qty: 20, cmp: 2800, valueAtMarket: 56000, owner_id: 'owner_1' },
      { id: 's2', symbol: 'TATASTEEL', qty: 50, cmp: 150, valueAtMarket: 7500, owner_id: 'owner_1' }
    ]);
    await DB.set('fd', [
      { id: 'f1', bankName: 'SBI', principal: 50000, owner_id: 'owner_1' }
    ]);

    const result = await reallocateOwnerAssets('owner_1', 'owner_2');
    expect(result.success).toBe(true);
    expect(result.movedCount).toBe(3);

    const stocks = DB.get('stocks');
    expect(stocks.every(s => s.owner_id === 'owner_2')).toBe(true);

    const fds = DB.get('fd');
    expect(fds[0].owner_id === 'owner_2').toBe(true);
  });

  it('allocates 100% of all holdings to a single owner in one shot', async () => {
    await DB.set('stocks', [
      { id: 's1', symbol: 'INFY', qty: 10, valueAtMarket: 15000, owner_id: 'owner_2' },
      { id: 's2', symbol: 'TCS', qty: 5, valueAtMarket: 15000, owner_id: '' }
    ]);
    await DB.set('property', [
      { id: 'p1', propertyName: 'Bangalore Apartment', marketValue: 15000000, owner_id: null }
    ]);

    const result = await allocateAllAssetsToOneOwner('owner_1');
    expect(result.success).toBe(true);
    expect(result.totalItemsUpdated).toBe(3);

    expect(DB.get('stocks').every(s => s.owner_id === 'owner_1')).toBe(true);
    expect(DB.get('property')[0].owner_id === 'owner_1').toBe(true);
  });

  it('fixes all unallocated assets by mapping them to primary owner', async () => {
    await DB.set('stocks', [
      { id: 's1', symbol: 'HDFCBANK', qty: 10, valueAtMarket: 16000, owner_id: 'unknown_old_id' },
      { id: 's2', symbol: 'ITC', qty: 100, valueAtMarket: 45000, owner_id: null }
    ]);

    const result = await fixAllUnallocatedAssets('owner_1');
    expect(result.success).toBe(true);
    expect(result.fixedCount).toBe(2);

    expect(DB.get('stocks').every(s => s.owner_id === 'owner_1')).toBe(true);
  });

  it('safely deletes an owner and reallocates their holdings to the selected target owner', async () => {
    await DB.set('commodities', [
      { id: 'g1', assetName: '24K SGB', amount: 70000, owner_id: 'owner_2' }
    ]);
    await DB.set('retirals', [
      { id: 'r1', schemeName: 'PPF', currentAmount: 250000, owner_id: 'owner_2' }
    ]);

    const result = await deleteOwnerSafely('owner_2', 'owner_1');
    expect(result.success).toBe(true);
    expect(result.assetsReallocated).toBe(2);

    // Verify owner was removed from owners table
    const owners = DB.get('owners');
    expect(owners.length).toBe(1);
    expect(owners[0].id).toBe('owner_1');

    // Verify holdings are now owned by owner_1
    expect(DB.get('commodities')[0].owner_id).toBe('owner_1');
    expect(DB.get('retirals')[0].owner_id).toBe('owner_1');
  });

  it('safely promotes another owner to primary if the primary owner is deleted', async () => {
    await DB.set('stocks', [
      { id: 's1', symbol: 'WIPRO', qty: 100, valueAtMarket: 50000, owner_id: 'owner_1' }
    ]);

    const result = await deleteOwnerSafely('owner_1', 'owner_2');
    expect(result.success).toBe(true);

    const owners = DB.get('owners');
    expect(owners.length).toBe(1);
    expect(owners[0].id).toBe('owner_2');
    expect(owners[0].is_primary).toBe(1);

    expect(DB.get('stocks')[0].owner_id).toBe('owner_2');
  });

  it('auto-allocates 100% of holdings if single member exists in family office', async () => {
    await DB.set('owners', [
      { id: 'owner_solo', name: 'Sole Owner', relationship: 'Self', is_primary: 1 }
    ]);
    await DB.set('stocks', [
      { id: 's1', symbol: 'TATAMOTORS', qty: 50, valueAtMarket: 45000, owner_id: 'old_or_unassigned' }
    ]);

    const result = await autoAllocateIfSingleMember();
    expect(result.executed).toBe(true);
    expect(result.reallocatedCount).toBe(1);
    expect(DB.get('stocks')[0].owner_id).toBe('owner_solo');
  });
});
