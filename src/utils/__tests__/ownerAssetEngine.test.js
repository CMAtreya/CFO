import { describe, it, expect, beforeEach } from 'vitest';
import {
  calculateItemValue,
  getItemOwnerId,
  getOwnershipMetrics,
  autoAllocateIfSingleMember,
  allocateAllAssetsToOneOwner,
  allocateCategoryToOneOwner,
  reallocateOwnerAssets,
  fixAllUnallocatedAssets,
  deleteOwnerSafely,
  saveOwnerSafely,
  ALL_ASSET_TABLES
} from '../ownerAssetEngine';

describe('Universal Owner & Asset Allocation Engine', () => {
  let mockStorage = {};

  const mockDb = {
    get: (table) => mockStorage[table] || [],
    set: async (table, data) => {
      mockStorage[table] = data;
    },
    getObj: (key, def) => mockStorage[key] || def,
    setObj: async (key, val) => {
      mockStorage[key] = val;
    }
  };

  beforeEach(() => {
    mockStorage = {
      owners: [
        { id: 'owner_1', name: 'Chinmaya M', relationship: 'Self', is_primary: 1 },
        { id: 'owner_2', name: 'Sunita M', relationship: 'Spouse', is_primary: 0 }
      ],
      stocks: [
        { id: 's1', symbol: 'RELIANCE', qty: 10, cmp: 2500, valueAtMarket: 25000, owner_id: 'owner_1' },
        { id: 's2', symbol: 'TCS', qty: 5, cmp: 3500, valueAtMarket: 17500, owner_id: 'owner_2' }
      ],
      mf: [
        { id: 'mf1', schemeName: 'Parag Parikh Flexi Cap', units: 100, nav: 60, marketValue: 6000, owner_id: 'owner_1' },
        { id: 'mf2', schemeName: 'Mirae Large Cap', units: 200, nav: 100, marketValue: 20000, owner_id: 'owner_2' }
      ],
      fd: [
        { id: 'fd1', bank: 'HDFC Bank', principal: 100000, owner_id: 'owner_1' }
      ],
      savings: [
        { id: 'sav1', bankName: 'SBI', balance: 50000, owner_id: 'owner_2' }
      ],
      loans: [
        { id: 'l1', type: 'Home Loan', outstanding: 300000, owner_id: 'owner_1' }
      ]
    };
  });

  it('calculates item values correctly across different asset types', () => {
    expect(calculateItemValue('stocks', { valueAtMarket: 50000 })).toBe(50000);
    expect(calculateItemValue('stocks', { qty: 10, cmp: 1200 })).toBe(12000);
    expect(calculateItemValue('mf', { marketValue: 25000 })).toBe(25000);
    expect(calculateItemValue('fd', { principal: 80000 })).toBe(80000);
    expect(calculateItemValue('savings', { balance: 45000 })).toBe(45000);
    expect(calculateItemValue('loans', { outstanding: 150000 })).toBe(150000);
  });

  it('computes complete ownership metrics accurately', () => {
    const metrics = getOwnershipMetrics(mockDb);
    expect(metrics.owners).toHaveLength(2);
    expect(metrics.primaryOwner.id).toBe('owner_1');
    expect(metrics.grandTotalLiabilities).toBe(300000);
    
    // owner_1 assets: stocks(25000) + mf(6000) + fd(100000) = 131000, loan = 300000, nw = -169000
    const o1 = metrics.ownerMetrics['owner_1'];
    expect(o1.totalAssets).toBe(131000);
    expect(o1.totalLiabilities).toBe(300000);
    expect(o1.netWorth).toBe(-169000);

    // owner_2 assets: stocks(17500) + mf(20000) + savings(50000) = 87500, nw = 87500
    const o2 = metrics.ownerMetrics['owner_2'];
    expect(o2.totalAssets).toBe(87500);
    expect(o2.totalLiabilities).toBe(0);
    expect(o2.netWorth).toBe(87500);
  });

  it('allocates 100% of all assets to a single owner in one shot', async () => {
    const res = await allocateAllAssetsToOneOwner('owner_1', mockDb);
    expect(res.success).toBe(true);
    expect(res.targetOwner.name).toBe('Chinmaya M');

    // All stocks should now belong to owner_1
    const stocks = mockDb.get('stocks');
    expect(stocks.every(s => s.owner_id === 'owner_1')).toBe(true);

    // All mutual funds should belong to owner_1
    const mf = mockDb.get('mf');
    expect(mf.every(m => m.owner_id === 'owner_1')).toBe(true);

    // All savings should belong to owner_1
    const savings = mockDb.get('savings');
    expect(savings.every(s => s.owner_id === 'owner_1')).toBe(true);

    const metrics = getOwnershipMetrics(mockDb);
    expect(metrics.ownerMetrics['owner_1'].totalAssets).toBe(131000 + 87500);
    expect(metrics.ownerMetrics['owner_2'].totalAssets).toBe(0);
  });

  it('allocates a specific category to an owner in one shot', async () => {
    const res = await allocateCategoryToOneOwner('stocks', 'owner_2', mockDb);
    expect(res.success).toBe(true);
    expect(res.itemCount).toBe(2);

    const stocks = mockDb.get('stocks');
    expect(stocks.every(s => s.owner_id === 'owner_2')).toBe(true);

    // Mutual funds shouldn't be changed
    const mf = mockDb.get('mf');
    expect(mf.find(m => m.id === 'mf1').owner_id).toBe('owner_1');
    expect(mf.find(m => m.id === 'mf2').owner_id).toBe('owner_2');
  });

  it('automatically allocates 100% of assets to single member if only one member exists', async () => {
    // Set only 1 owner
    mockStorage.owners = [{ id: 'owner_sole', name: 'Sole Head', relationship: 'Self', is_primary: 1 }];
    
    const res = await autoAllocateIfSingleMember(mockDb);
    expect(res.executed).toBe(true);
    expect(res.soleOwner.id).toBe('owner_sole');

    const stocks = mockDb.get('stocks');
    expect(stocks.every(s => s.owner_id === 'owner_sole')).toBe(true);

    const mf = mockDb.get('mf');
    expect(mf.every(m => m.owner_id === 'owner_sole')).toBe(true);

    const fd = mockDb.get('fd');
    expect(fd.every(f => f.owner_id === 'owner_sole')).toBe(true);
  });

  it('safely deletes an owner and reallocates their assets to remaining owner', async () => {
    const delRes = await deleteOwnerSafely('owner_2', 'owner_1', mockDb);
    expect(delRes.success).toBe(true);
    expect(delRes.remainingOwners).toHaveLength(1);

    // Since only 1 owner remains, autoAllocateIfSingleMember also runs
    expect(mockDb.get('owners')).toHaveLength(1);
    expect(mockDb.get('owners')[0].id).toBe('owner_1');
    expect(mockDb.get('owners')[0].is_primary).toBe(1);

    const stocks = mockDb.get('stocks');
    expect(stocks.every(s => s.owner_id === 'owner_1')).toBe(true);

    const savings = mockDb.get('savings');
    expect(savings.every(s => s.owner_id === 'owner_1')).toBe(true);
  });

  it('fixes all unallocated assets by assigning to primary owner', async () => {
    // Inject unallocated assets
    mockStorage.stocks.push({ id: 's_un', symbol: 'INFY', qty: 10, cmp: 1500, valueAtMarket: 15000, owner_id: '' });
    mockStorage.mf.push({ id: 'mf_un', schemeName: 'SBI Small Cap', units: 50, nav: 100, marketValue: 5000, owner_id: 'unknown_deleted_owner' });

    const fixRes = await fixAllUnallocatedAssets(null, mockDb);
    expect(fixRes.success).toBe(true);
    expect(fixRes.fixedCount).toBe(2);

    const metrics = getOwnershipMetrics(mockDb);
    expect(metrics.unassigned.itemCount).toBe(0);
  });

  it('safely saves new owners and handles primary flag toggle', async () => {
    const newMemberData = {
      name: 'Aarav M',
      relationship: 'Child',
      age: 8,
      pan: 'ABCDE1234F',
      is_primary: 1
    };

    const saveRes = await saveOwnerSafely(newMemberData, mockDb);
    expect(saveRes.success).toBe(true);
    expect(saveRes.savedMember.name).toBe('Aarav M');
    expect(saveRes.savedMember.is_primary).toBe(1);
    expect(saveRes.savedMember.occupation).toBe('Student / Minor');
    expect(saveRes.savedMember.riskProfile).toBe('Growth / Aggressive');
    expect(saveRes.savedMember.taxRegime).toBe('Clubbed with Parent (Sec 64(1A))');

    // Previous primary should now be unflagged
    const owners = mockDb.get('owners');
    expect(owners.find(o => o.id === 'owner_1').is_primary).toBe(0);
  });

  it('automatically auto-profiles child of different age brackets for India', async () => {
    // High school child nearing college (age 16)
    const teenChild = {
      name: 'Rohan M',
      relationship: 'Child',
      age: 16
    };
    const resTeen = await saveOwnerSafely(teenChild, mockDb);
    expect(resTeen.savedMember.occupation).toBe('Student / Minor');
    expect(resTeen.savedMember.riskProfile).toBe('Moderate'); // Capital preservation for higher education
    expect(resTeen.savedMember.taxRegime).toBe('Clubbed with Parent (Sec 64(1A))');

    // College major child (age 20)
    const collegeChild = {
      name: 'Pooja M',
      relationship: 'Child',
      age: 20
    };
    const resCollege = await saveOwnerSafely(collegeChild, mockDb);
    expect(resCollege.savedMember.occupation).toBe('Student / Minor');
    expect(resCollege.savedMember.riskProfile).toBe('Growth / Aggressive');
    expect(resCollege.savedMember.taxRegime).toBe('New Regime (Sec 115BAC)');

    // Adult child (age 24)
    const adultChild = {
      name: 'Anil M',
      relationship: 'Child',
      age: 24
    };
    const resAdult = await saveOwnerSafely(adultChild, mockDb);
    expect(resAdult.savedMember.occupation).toBe('Executive / Salaried');
    expect(resAdult.savedMember.riskProfile).toBe('Growth / Aggressive');
    expect(resAdult.savedMember.taxRegime).toBe('New Regime (Sec 115BAC)');
  });
});
