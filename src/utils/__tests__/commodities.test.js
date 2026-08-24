import { describe, it, expect } from 'vitest';
import { TROY_OZ_TO_GRAMS } from '../priceUpdater';

describe('Commodities Pricing & Valuation Engine', () => {
  it('converts USD per troy ounce to INR per gram correctly', () => {
    const usdGoldPrice = 2700; // USD per troy oz
    const usdInrRate = 86.5;
    const pricePerGramINR = (usdGoldPrice * usdInrRate) / TROY_OZ_TO_GRAMS;
    
    expect(TROY_OZ_TO_GRAMS).toBe(31.1035);
    expect(pricePerGramINR).toBeCloseTo(7508.8, 1);
  });

  it('calculates sample holdings exactly matching expected weights and valuations', () => {
    const sampleHoldings = [
      { name: 'Gold 24K Bullion Bar', commodityType: 'Gold', category: 'Gold Biscuits', grams: 100, ratePerGram: 4800 },
      { name: 'Gold Jewellery — Necklace Set', commodityType: 'Gold', category: 'Jewellery', grams: 80, ratePerGram: 4500 },
      { name: 'Gold Coin 10g', commodityType: 'Gold', category: 'Coins', grams: 20, ratePerGram: 5200 },
      { name: 'Silver Bar 1kg', commodityType: 'Silver', category: 'Silver Bars', grams: 1000, ratePerGram: 65 },
      { name: 'Silver Coins — Set of 10', commodityType: 'Silver', category: 'Silver Items', grams: 100, ratePerGram: 60 },
      { name: 'SGB 2023-24 Series II', commodityType: 'Gold', category: 'SGB', grams: 80, ratePerGram: 5926 },
      { name: 'Gold ETF — Nippon', commodityType: 'Gold', category: 'Gold ETF', grams: 50, ratePerGram: 4200 },
      { name: 'Digital Gold — MMTC', commodityType: 'Gold', category: 'Digital Gold', grams: 30, ratePerGram: 5200 },
    ];

    const goldHoldings = sampleHoldings.filter(h => h.commodityType === 'Gold');
    const silverHoldings = sampleHoldings.filter(h => h.commodityType === 'Silver');

    const totalGoldWeight = goldHoldings.reduce((sum, h) => sum + h.grams, 0);
    const totalSilverWeight = silverHoldings.reduce((sum, h) => sum + h.grams, 0);

    expect(totalGoldWeight).toBe(360); // 360g Total
    expect(totalSilverWeight).toBe(1100); // 1.1kg Total

    const liveGoldRatePerGram = 13614.28;
    const totalGoldValue = totalGoldWeight * liveGoldRatePerGram;
    expect(Math.round(totalGoldValue)).toBe(4901141);
  });

  it('computes holding gains and percentages accurately', () => {
    const holding = {
      grams: 100,
      ratePerGram: 5000,
      commodityType: 'Gold'
    };
    const liveGoldPrice = 8000;
    const currentValue = holding.grams * liveGoldPrice;
    const purchaseValue = holding.grams * holding.ratePerGram;
    const gain = currentValue - purchaseValue;
    const gainPercent = (gain / purchaseValue) * 100;

    expect(purchaseValue).toBe(500000);
    expect(currentValue).toBe(800000);
    expect(gain).toBe(300000);
    expect(gainPercent).toBe(60);
  });

  it('calculates localized commodity prices and bullion purity matrix accurately', async () => {
    const { calculateLocalizedCommodityPrices } = await import('../priceUpdater');
    const mockCommodityData = {
      Gold: { usdPrice: 2700, unitType: 'USD_PER_TROY_OZ', changePercent: 1.2 },
      Silver: { usdPrice: 32, unitType: 'USD_PER_TROY_OZ', changePercent: 0.8 },
      Copper: { usdPrice: 4.2, unitType: 'USD_PER_LB', changePercent: -0.5 },
      'WTI Crude': { usdPrice: 72, unitType: 'USD_PER_BARREL', changePercent: 2.1 }
    };
    const fxRates = {
      USD: 1.0,
      INR: 86.5,
      AED: 3.6725
    };

    // Test INR Location (Bengaluru)
    const inrLocation = { currency: 'INR', currencySymbol: '₹', spreadFactor: 1.0 };
    const inrPrices = calculateLocalizedCommodityPrices(mockCommodityData, fxRates, inrLocation);

    expect(inrPrices.Gold.localPrice).toBeCloseTo((2700 * 86.5) / 31.1035, 1);
    expect(inrPrices.GoldBreakdown.purity24K.per1g).toBe(inrPrices.Gold.localPrice);
    expect(inrPrices.GoldBreakdown.purity22K.per1g).toBeCloseTo(inrPrices.Gold.localPrice * (22 / 24), 1);
    expect(inrPrices.SilverBreakdown.per1kg).toBeCloseTo(inrPrices.Silver.localPrice * 1000, 1);

    // Test AED Location (Dubai)
    const aedLocation = { currency: 'AED', currencySymbol: 'AED ', spreadFactor: 1.0 };
    const aedPrices = calculateLocalizedCommodityPrices(mockCommodityData, fxRates, aedLocation);

    expect(aedPrices.Gold.localPrice).toBeCloseTo((2700 * 3.6725) / 31.1035, 1);
    expect(aedPrices.Gold.currency).toBe('AED');
    expect(aedPrices.Gold.currencySymbol).toBe('AED ');
  });

  it('merges GoodReturns verified city retail rates when available for Indian locations', async () => {
    const { calculateLocalizedCommodityPrices } = await import('../priceUpdater');
    const mockCommodityData = {
      Gold: { usdPrice: 2700, unitType: 'USD_PER_TROY_OZ' },
      Silver: { usdPrice: 32, unitType: 'USD_PER_TROY_OZ' }
    };
    const fxRates = { INR: 86.5 };
    const inrLocation = { city: 'Bengaluru', currency: 'INR', currencySymbol: '₹' };

    const mockGoodReturnsData = {
      city: 'Bengaluru',
      source: 'GoodReturns',
      gold: {
        purity24K: { per1g: 15566, per8g: 124528, per10g: 155660, perTola: 181538, per100g: 1556600 },
        purity22K: { per1g: 14270, per8g: 114160, per10g: 142700, perTola: 166442, per100g: 1427000 },
        purity18K: { per1g: 11676, per8g: 93408, per10g: 116760, per100g: 1167600 }
      },
      silver: {
        per1g: 250,
        per10g: 2500,
        per100g: 25000,
        per1kg: 250000
      }
    };

    const mergedPrices = calculateLocalizedCommodityPrices(mockCommodityData, fxRates, inrLocation, mockGoodReturnsData);

    expect(mergedPrices.Gold.localPrice).toBe(15566);
    expect(mergedPrices.Gold.source).toBe('GoodReturns');
    expect(mergedPrices.GoldBreakdown.purity24K.per1g).toBe(15566);
    expect(mergedPrices.GoldBreakdown.purity24K.per10g).toBe(155660);
    expect(mergedPrices.GoldBreakdown.purity22K.per1g).toBe(14270);
    expect(mergedPrices.GoldBreakdown.purity22K.per8g).toBe(114160);
    expect(mergedPrices.GoldBreakdown.purity18K.per1g).toBe(11676);
    expect(mergedPrices.Silver.localPrice).toBe(250);
    expect(mergedPrices.SilverBreakdown.per1kg).toBe(250000);
  });
});
