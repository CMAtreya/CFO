import {
  calculateYearsHeld,
  calculateStockCAGR,
  calculateMultiLotCAGR,
  calculatePortfolioCAGR,
  formatCAGRDisplay
} from '../src/utils/cagrCalculator.js';

console.log('═════════════════════════════════════════════════════════════════');
console.log('   VALIDATING MATHEMATICALLY PRECISE CAGR CALCULATION ENGINE     ');
console.log('═════════════════════════════════════════════════════════════════\n');

let passedCount = 0;
let totalTests = 0;

function assertTest(name, condition, details = '') {
  totalTests++;
  if (condition) {
    passedCount++;
    console.log(`✅ [PASS] ${name} ${details ? '→ ' + details : ''}`);
  } else {
    console.error(`❌ [FAIL] ${name} ${details ? '→ ' + details : ''}`);
  }
}

// 1. Standard multi-year gain: ₹1,000 -> ₹1,500, held exactly 3 years (14.47%)
const asOfDate1 = new Date('2026-01-01');
const purchaseDate1 = new Date(asOfDate1.getTime() - (3 * 365.25 * 24 * 60 * 60 * 1000));
const res1 = calculateStockCAGR(1000, 1500, purchaseDate1, asOfDate1);
assertTest('Scenario 1: Standard multi-year gain', res1.cagr === 14.47, `CAGR: ${res1.cagr}% (Expected: 14.47%)`);

// 2. Standard multi-year loss: ₹1,000 -> ₹700, held exactly 2 years (-16.33%)
const asOfDate2 = new Date('2026-01-01');
const purchaseDate2 = new Date(asOfDate2.getTime() - (2 * 365.25 * 24 * 60 * 60 * 1000));
const res2 = calculateStockCAGR(1000, 700, purchaseDate2, asOfDate2);
assertTest('Scenario 2: Standard multi-year loss', res2.cagr === -16.33, `CAGR: ${res2.cagr}% (Expected: -16.33%)`);

// 3. Fractional year holding: ₹2,200 -> ₹2,850, purchased 15-Jan-2021, today 15-Aug-2026 (exact 4.75% for 5.58 years)
const asOfDate3 = new Date('2026-08-15');
const purchaseDate3 = new Date('2021-01-15');
const res3 = calculateStockCAGR(2200, 2850, purchaseDate3, asOfDate3);
assertTest('Scenario 3: Fractional year holding (2021 to 2026)', Math.abs(res3.cagr - 4.75) <= 0.05, `CAGR: ${res3.cagr}% over ${res3.yearsHeld} yrs (Exact: 4.75%)`);

// 4. Very short holding (5 days): ₹100 -> ₹102, held 5 days
const asOfDate4 = new Date('2026-08-15');
const purchaseDate4 = new Date(asOfDate4.getTime() - (5 * 24 * 60 * 60 * 1000));
const res4 = calculateStockCAGR(100, 102, purchaseDate4, asOfDate4);
assertTest('Scenario 4: Very short holding (5 days)', res4.cagr === null && res4.isShortTerm && res4.simpleReturnPercent === 2, `Simple Return: ${res4.simpleReturnPercent}%, Note: "${res4.note}"`);

// 5. Same-day purchase and valuation: ₹100 -> ₹100, held 0 days
const asOfDate5 = new Date('2026-08-15');
const purchaseDate5 = new Date('2026-08-15');
const res5 = calculateStockCAGR(100, 100, purchaseDate5, asOfDate5);
assertTest('Scenario 5: Same-day holding (0 days)', res5.cagr === null && res5.error !== undefined, `Error handled safely: "${res5.error}"`);

// 6. Multi-lot same stock: 3 lots of Reliance
const lots = [
  { quantity: 10, purchasePrice: 2000, purchaseDate: '2022-01-15' },
  { quantity: 10, purchasePrice: 2400, purchaseDate: '2023-06-15' },
  { quantity: 10, purchasePrice: 2800, purchaseDate: '2024-01-15' }
];
const currentPrice = 3000;
const xirrResult = calculateMultiLotCAGR(lots, currentPrice, new Date('2026-08-15'));
assertTest('Scenario 6: Multi-lot XIRR return', xirrResult !== null && xirrResult > 0, `XIRR: ${xirrResult}%`);

// 7. 100% loss: ₹500 -> ₹0
const asOfDate7 = new Date('2026-08-15');
const purchaseDate7 = new Date('2024-08-15');
const res7 = calculateStockCAGR(500, 0, purchaseDate7, asOfDate7);
assertTest('Scenario 7: 100% loss', res7.cagr === -100, `CAGR: ${res7.cagr}% (Expected: -100.00%)`);

// 8. Zero purchase price: ₹0
const res8 = calculateStockCAGR(0, 100, '2024-01-01');
assertTest('Scenario 8: Zero purchase price', res8.cagr === null && res8.error === 'Invalid purchase price', `Error: "${res8.error}"`);

// 9. Portfolio Weighted CAGR Test with 8 holdings (like Reliance, HDFC, Infosys, TCS, etc.)
const samplePortfolio = [
  { symbol: 'RELIANCE', qty: 20, avgCost: 2200, cmp: 2950, purchaseDate: '2021-03-15' },
  { symbol: 'HDFCBANK', qty: 30, avgCost: 1450, cmp: 1650, purchaseDate: '2022-05-10' },
  { symbol: 'INFY', qty: 50, avgCost: 1100, cmp: 1850, purchaseDate: '2020-06-15' },
  { symbol: 'TCS', qty: 15, avgCost: 3200, cmp: 4100, purchaseDate: '2021-11-20' },
  { symbol: 'WIPRO', qty: 100, avgCost: 480, cmp: 495, purchaseDate: '2026-08-10' }, // Recent purchase (<30 days)
  { symbol: 'ASIANPAINT', qty: 10, avgCost: 2900, cmp: 3100, purchaseDate: '2023-01-10' },
  { symbol: 'BAJFINANCE', qty: 8, avgCost: 6200, cmp: 7100, purchaseDate: '2022-09-05' },
  { symbol: 'ITC', qty: 150, avgCost: 210, cmp: 480, purchaseDate: '2021-08-12' }
];

const portfolioResult = calculatePortfolioCAGR(samplePortfolio, new Date('2026-08-15'));
console.log('\n--- Sample Portfolio CAGR Output ---');
console.log('Portfolio CAGR (Invested-Weighted):', portfolioResult.portfolioCagr, '%');
console.log('Included holdings count:', portfolioResult.includedCount, 'of', portfolioResult.totalCount);
console.log('Excluded holdings:', portfolioResult.excludedHoldings);

assertTest('Scenario 9: Invested-Weighted Portfolio CAGR', portfolioResult.portfolioCagr > 0 && portfolioResult.includedCount === 7 && portfolioResult.excludedHoldings.length === 1, `Weighted CAGR: ${portfolioResult.portfolioCagr}%, Excluded WIPRO (${portfolioResult.excludedHoldings[0]?.reason})`);

console.log(`\nResults: ${passedCount} / ${totalTests} tests passed.`);
if (passedCount === totalTests) {
  console.log('🎉 ALL MATHEMATICALLY PRECISE CAGR TESTS PASSED PERFECTLY!');
} else {
  process.exit(1);
}
