import { describe, it, expect, beforeEach } from 'vitest';
import { DB } from '../db';
import { customAssetsApi, POPULAR_ASSET_TEMPLATES } from '../customAssetsApi';
import { calculateFamilyNetWorth } from '../financeEngines';

if (typeof globalThis.localStorage === 'undefined') {
  let store = {};
  globalThis.localStorage = {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { store = {}; }
  };
}

describe('Custom Assets & Asset Workspace Engine', () => {
  beforeEach(() => {
    globalThis.localStorage.clear();
    DB.clearMemoryCache();
  });

  it('can store and retrieve custom liquid and non-liquid assets in DB', () => {
    const mockCustomAssets = [
      {
        id: 'ca_crypto',
        section: 'liquid',
        name: 'Crypto Treasury',
        assetType: 'Cryptocurrency & Web3',
        currentValue: 450000,
        investedValue: 300000,
        owner_id: 'owner_cm',
        icon: 'currency_bitcoin'
      },
      {
        id: 'ca_car',
        section: 'non_liquid',
        name: 'Porsche 911',
        assetType: 'Vehicles & Automobiles',
        currentValue: 12000000,
        investedValue: 10500000,
        owner_id: 'owner_cm',
        icon: 'directions_car'
      }
    ];

    DB.set('custom_assets', mockCustomAssets);
    const retrieved = DB.get('custom_assets');

    expect(retrieved).toHaveLength(2);
    expect(retrieved[0].name).toBe('Crypto Treasury');
    expect(retrieved[0].section).toBe('liquid');
    expect(retrieved[1].name).toBe('Porsche 911');
    expect(retrieved[1].section).toBe('non_liquid');
  });

  it('creates custom asset type and holding with popular templates (Sample 1: Crypto, Sample 2: Private Equity)', async () => {
    // 1. Create Crypto Treasury (Liquid)
    const cryptoTypeRes = await customAssetsApi.createType({
      typeName: 'Digital Asset Treasury',
      liquidityClass: 'Liquid',
      subCategory: 'Cryptocurrency & Web3',
      icon: 'currency_bitcoin',
      fieldSchema: POPULAR_ASSET_TEMPLATES.cryptocurrency.fields
    });

    expect(cryptoTypeRes.success).toBe(true);
    expect(cryptoTypeRes.assetType.id).toBeDefined();

    const cryptoHoldingRes = await customAssetsApi.addHolding({
      assetTypeId: cryptoTypeRes.assetType.id,
      owner: 'CM',
      fieldValues: {
        assetName: 'Digital Asset Treasury',
        currentValue: 850000,
        investedAmount: 520000,
        walletExchange: 'Coinbase & Ledger',
        notes: 'Held across Coinbase and a hardware wallet; long-term conviction position in BTC/ETH'
      }
    });

    expect(cryptoHoldingRes.success).toBe(true);

    // 2. Create Startup Angel Investments (Non-Liquid)
    const peTypeRes = await customAssetsApi.createType({
      typeName: 'Startup Angel Investments',
      liquidityClass: 'Non-Liquid',
      subCategory: 'Private Equity & Land',
      icon: 'business_center',
      fieldSchema: POPULAR_ASSET_TEMPLATES.privateEquity.fields
    });

    expect(peTypeRes.success).toBe(true);

    const peHoldingRes = await customAssetsApi.addHolding({
      assetTypeId: peTypeRes.assetType.id,
      owner: 'CM',
      fieldValues: {
        assetName: 'Startup Angel Investments',
        currentValue: 2200000,
        investedAmount: 1500000,
        notes: '3 seed-stage cheques across fintech and healthtech'
      }
    });

    expect(peHoldingRes.success).toBe(true);

    // 3. Fetch holdings
    const cryptoHoldings = await customAssetsApi.getHoldings(cryptoTypeRes.assetType.id);
    expect(cryptoHoldings.data).toHaveLength(1);
    expect(cryptoHoldings.data[0].fieldValues.currentValue).toBe(850000);

    const peHoldings = await customAssetsApi.getHoldings(peTypeRes.assetType.id);
    expect(peHoldings.data).toHaveLength(1);
    expect(peHoldings.data[0].fieldValues.currentValue).toBe(2200000);

    // 4. Verify shared calculateFamilyNetWorth integrates custom assets
    const netWorthObj = calculateFamilyNetWorth(DB.get.bind(DB));
    expect(netWorthObj.breakdown.customLiquid).toBe(850000);
    expect(netWorthObj.breakdown.customNonLiquid).toBe(2200000);
    expect(netWorthObj.totalAssets).toBe(850000 + 2200000);
    expect(netWorthObj.netWorth).toBe(3050000);
  });

  it('supports adding multiple holdings and updating KPI values', async () => {
    const typeRes = await customAssetsApi.createType({
      typeName: 'Custom Gold Bullion',
      liquidityClass: 'Liquid',
      subCategory: 'Custom Liquid Asset',
      icon: 'category',
      fieldSchema: POPULAR_ASSET_TEMPLATES.customLiquid.fields
    });

    await customAssetsApi.addHolding({
      assetTypeId: typeRes.assetType.id,
      owner: 'CM',
      fieldValues: { assetName: '100g Bar', currentValue: 700000, investedAmount: 500000 }
    });

    await customAssetsApi.addHolding({
      assetTypeId: typeRes.assetType.id,
      owner: 'Sarah',
      fieldValues: { assetName: '50g Mint Coin', currentValue: 350000, investedAmount: 250000 }
    });

    const allHoldings = await customAssetsApi.getHoldings(typeRes.assetType.id);
    expect(allHoldings.data).toHaveLength(2);

    const sumVal = allHoldings.data.reduce((s, h) => s + (h.fieldValues.currentValue || 0), 0);
    expect(sumVal).toBe(1050000);
  });

  it('accurately deletes custom asset class, removing its holdings and updating Net Worth', async () => {
    // 1. Create a custom asset type & holding
    const typeRes = await customAssetsApi.createType({
      typeName: 'P2P Micro Lending',
      liquidityClass: 'Liquid',
      subCategory: 'P2P Lending & Notes',
      icon: 'account_balance_wallet',
      fieldSchema: POPULAR_ASSET_TEMPLATES.p2pLending.fields
    });

    const holdingRes = await customAssetsApi.addHolding({
      assetTypeId: typeRes.assetType.id,
      owner: 'CM',
      fieldValues: { assetName: '12% Club Note', currentValue: 500000, investedAmount: 500000 }
    });

    expect(typeRes.success).toBe(true);
    expect(holdingRes.success).toBe(true);

    // Verify it exists in types & holdings
    const typesBefore = await customAssetsApi.getAllTypes();
    expect(typesBefore.data.some(t => String(t.id) === String(typeRes.assetType.id))).toBe(true);
    const holdingsBefore = await customAssetsApi.getHoldings(typeRes.assetType.id);
    expect(holdingsBefore.data).toHaveLength(1);

    // Verify net worth includes it
    const nwBefore = calculateFamilyNetWorth(DB.get.bind(DB));
    expect(nwBefore.breakdown.customLiquid).toBe(500000);

    // 2. Delete the custom asset class
    const deleteRes = await customAssetsApi.deleteType(typeRes.assetType.id);
    expect(deleteRes.success).toBe(true);

    // 3. Verify it is purged from types and holdings
    const typesAfter = await customAssetsApi.getAllTypes();
    expect(typesAfter.data.some(t => String(t.id) === String(typeRes.assetType.id))).toBe(false);

    const holdingsAfter = await customAssetsApi.getHoldings(typeRes.assetType.id);
    expect(holdingsAfter.data).toHaveLength(0);

    // 4. Verify Net Worth updates accurately
    const nwAfter = calculateFamilyNetWorth(DB.get.bind(DB));
    expect(nwAfter.breakdown.customLiquid).toBe(0);
    expect(nwAfter.totalAssets).toBe(0);
    expect(nwAfter.netWorth).toBe(0);
  });
});
