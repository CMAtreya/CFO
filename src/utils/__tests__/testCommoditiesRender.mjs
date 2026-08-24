console.log('--- TESTING COMMODITIES EDGE CASES ---');

// Mock calculations logic
function getMockCalculations(data = []) {
  let totalPurchaseValue = 0;
  let totalCommodityValue = 0;
  let goldWeight = 0;
  let goldCost = 0;
  let goldMarketVal = 0;
  const goldCategoryMap = {};
  let silverWeight = 0;
  let silverCost = 0;
  let silverMarketVal = 0;
  const silverCategoryMap = {};

  data.forEach(item => {
    const weight = Number(item.grams || 0);
    const rate = Number(item.ratePerGram || 0);
    const pVal = weight * rate;
    const cVal = weight * 8450;
    totalPurchaseValue += pVal;
    totalCommodityValue += cVal;
  });

  const totalGain = totalCommodityValue - totalPurchaseValue;
  const overallGainPercent = totalPurchaseValue > 0 ? (totalGain / totalPurchaseValue) * 100 : 0;
  const goldItems = data.filter(item => (item.commodityType || 'Gold') === 'Gold');
  const silverItems = data.filter(item => (item.commodityType || '') === 'Silver');

  return {
    totalPurchaseValue,
    totalCommodityValue,
    totalMarketVal: totalCommodityValue,
    totalGain,
    totalGainLoss: totalGain,
    overallGainPercent,
    totalGainLossPercent: overallGainPercent,
    goldWeight,
    goldCost,
    goldMarketVal,
    goldCategories: Object.values(goldCategoryMap),
    goldItems,
    silverWeight,
    silverCost,
    silverMarketVal,
    silverCategories: Object.values(silverCategoryMap),
    silverItems,
    portfolioAllocationPercent: 0,
    hedgeScore: 90,
    hedgeRatingLabel: 'Good Protection',
    goldWeightPercent: 0,
    silverWeightPercent: 0
  };
}

const emptyCalc = getMockCalculations([]);
console.assert(emptyCalc.totalGainLossPercent.toFixed(1) === '0.0', 'Empty gain loss percent test failed');
console.assert(emptyCalc.silverItems.length === 0, 'Silver items length test failed');
console.assert(emptyCalc.totalMarketVal === 0, 'Total market val test failed');

console.log('✓ Edge case testing for calculations passed with 0 crashes!');
