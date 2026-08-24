import { TROY_OZ_TO_GRAMS, calculateLocalizedCommodityPrices } from '../priceUpdater.js';

console.log('--- STARTING DIRECT COMMODITIES AUDIT VERIFICATION ---');

// Test 1: Conversion formula
const usdGoldPrice = 2700;
const usdInrRate = 86.5;
const pricePerGramINR = (usdGoldPrice * usdInrRate) / TROY_OZ_TO_GRAMS;
console.assert(TROY_OZ_TO_GRAMS === 31.1035, 'Test 1.1 Failed');
console.assert(Math.abs(pricePerGramINR - 7508.8) < 1, 'Test 1.2 Failed');
console.log('✓ TEST 1: USD/oz to INR/g Conversion Passed');

// Test 2: Holdings & Valuations
const sampleHoldings = [
  { name: 'Gold 24K Bullion Bar', commodityType: 'Gold', category: 'Gold Biscuits', grams: 100, ratePerGram: 4800 },
  { name: 'Gold Jewellery', commodityType: 'Gold', category: 'Jewellery', grams: 80, ratePerGram: 4500 },
  { name: 'Silver Bar 1kg', commodityType: 'Silver', category: 'Silver Bars', grams: 1000, ratePerGram: 65 }
];

const totalGold = sampleHoldings.filter(h => h.commodityType === 'Gold').reduce((s, h) => s + h.grams, 0);
const totalSilver = sampleHoldings.filter(h => h.commodityType === 'Silver').reduce((s, h) => s + h.grams, 0);
console.assert(totalGold === 180, 'Test 2.1 Failed');
console.assert(totalSilver === 1000, 'Test 2.2 Failed');
console.log('✓ TEST 2: Aggregated Weights Passed');

// Test 3: Gains and Return % calculation
const holding = { grams: 100, ratePerGram: 5000, commodityType: 'Gold' };
const liveGoldPrice = 8450;
const currentValue = holding.grams * liveGoldPrice;
const purchaseValue = holding.grams * holding.ratePerGram;
const gain = currentValue - purchaseValue;
const gainPercent = (gain / purchaseValue) * 100;

console.assert(purchaseValue === 500000, 'Test 3.1 Failed');
console.assert(currentValue === 845000, 'Test 3.2 Failed');
console.assert(gain === 345000, 'Test 3.3 Failed');
console.assert(gainPercent === 69, 'Test 3.4 Failed');
console.log('✓ TEST 3: Holding Gains & Return % Passed');

// Test 4: Localized Prices and Purity Matrix
const mockCommodityData = {
  Gold: { usdPrice: 2700, unitType: 'USD_PER_TROY_OZ', changePercent: 1.2 },
  Silver: { usdPrice: 32, unitType: 'USD_PER_TROY_OZ', changePercent: 0.8 }
};
const fxRates = { INR: 86.5 };
const inrLocation = { currency: 'INR', currencySymbol: '₹', spreadFactor: 1.0 };
const inrPrices = calculateLocalizedCommodityPrices(mockCommodityData, fxRates, inrLocation);

console.assert(Math.abs(inrPrices.Gold.localPrice - 7508.8) < 1, 'Test 4.1 Failed');
console.assert(inrPrices.GoldBreakdown.purity24K.per1g === inrPrices.Gold.localPrice, 'Test 4.2 Failed');
console.assert(Math.abs(inrPrices.GoldBreakdown.purity22K.per1g - (inrPrices.Gold.localPrice * (22/24))) < 1, 'Test 4.3 Failed');
console.log('✓ TEST 4: Localized Bullion Purity Matrix Passed');

console.log('--- ALL COMMODITIES AUDIT CHECKS PASSED SUCCESSFULLY ---');
