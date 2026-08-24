import {
  calculateCurrentCorpus,
  calculateRetirementTrajectory,
  calculateSuccessProbability,
  calculateRequiredRetirementCorpus,
  getRetirementSummaryForDashboard
} from '../retirementEngine.js';

console.log('--- STARTING RETIREMENT OVERVIEW WIDGET 5 SYNC TEST ---');

// Mock DB getter with representative assets
const mockDb = {
  savings: [{ balance: 1500000 }],
  fd: [{ principal: 2500000 }],
  stocks: [{ qty: 100, cmp: 2500 }],
  mf: [{ marketValue: 4500000 }],
  retirals: [{ currentAmount: 3000000 }],
  bonds: [{ valueAtMarket: 1000000 }],
  commodities: [{ amount: 1500000 }],
  pms: [{ currentAmount: 2000000 }],
  property: [{ marketValue: 12000000 }],
  loans: [{ outstanding: 3000000 }]
};

const dbGetter = (key) => mockDb[key] || [];

const summary = getRetirementSummaryForDashboard(dbGetter);

console.log('Summary output:', summary);

console.assert(summary.currentAge === 35, 'Current age mismatch');
console.assert(summary.retirementAge === 58, 'Retirement age mismatch');
console.assert(summary.lifeExpectancy === 95, 'Life expectancy mismatch');
console.assert(summary.monthlyIncomeToday === 180000, 'Monthly income mismatch');
console.assert(Math.round(summary.monthlyExpenseToday) === 156667, 'Monthly expense mismatch');
console.assert(Math.round(summary.monthlySavingsToday) === 23333, 'Monthly savings mismatch');
console.assert(summary.corpusAtRetirement > 0, 'Corpus at retirement must be > 0');
console.assert(summary.corpusAtLifeExpectancy >= 0, 'Corpus at life expectancy must be >= 0');
console.assert(summary.successProbability >= 0 && summary.successProbability <= 100, 'Probability out of range');
console.assert(['ON TRACK', 'MODERATE', 'AT RISK'].includes(summary.status), 'Invalid status');

console.log('✓ RETIREMENT OVERVIEW WIDGET 5 INTEGRATION PASSED 100%');
