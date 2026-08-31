import { 
  getRetirementSummaryForDashboard,
  calculateSuccessProbability,
  calculateRetirementHealthScore,
  calculateCurrentCorpus,
  calculateInflationAdjustedExpenses,
  calculateRequiredRetirementCorpus,
  projectPortfolioYearByYear,
  calculateAnnualExpenses
} from '../src/utils/retirementEngine.js';
import { calculateInsuranceCoverage } from '../src/utils/financeEngines.js';

const mockDb = {
  owners: [{ id: '1', name: 'Primary Member', age: 35, annualIncome: 2400000, is_primary: true }],
  stocks: [{ qty: 200, cmp: 2500 }], // 5,00,000
  mf: [{ category: 'Large Cap', marketValue: 1500000 }], // 15,00,000
  fd: [{ principal: 1000000 }], // 10,00,000
  commodities: [{ amount: 500000 }], // 5,00,000
  property: [{ marketValue: 8000000 }], // 80,00,000
  savings: [{ balance: 300000 }], // 3,00,000
  retirals: [{ currentAmount: 1200000 }], // 12,00,000
  insurance: [
    { id: 'ins_1', type: 'Term Life', status: 'Active', sumAssured: 10000000, premium: 35000 },
    { id: 'ins_2', type: 'Health Floater', status: 'Active', sumAssured: 1000000, premium: 25000 }
  ],
  expense_categories: [
    { id: 'exp_1', name: 'Groceries & Household', monthlyAmount: 35000 },
    { id: 'exp_2', name: 'Utilities & Rent', monthlyAmount: 25000 }
  ],
  loans: [],
  life_events: [
    { id: 'evt_1', name: 'Child Higher Education', year: 2036, amount: 2500000 }
  ]
};

const mockDbGetter = (table) => mockDb[table] || [];
mockDbGetter.getObj = (key, def) => mockDb[key] || def;

const dashboardSummary = getRetirementSummaryForDashboard(mockDbGetter);

const currentAge = 35;
const retirementAge = 58;
const targetAge = 95;
const infRate = 0.06;
const healthInfRate = 0.08;
const preRetRate = 0.11;
const postRetRate = 0.07;
const swr = 0.04;

const liveCorpusData = calculateCurrentCorpus(mockDbGetter);
const currentCorpus = liveCorpusData.totalCorpus;
const totalAnnualIncome = 2400000;
const monthlyIncome = 200000;
const totalAnnualExpenses = (35000 + 25000) * 12 + 60000; // 7,80,000
const monthlyExpenses = 65000;
const monthlySavings = monthlyIncome - monthlyExpenses; // 1,35,000
const annualSavingsToday = monthlySavings * 12; // 16,20,000

const yearsToRetirement = retirementAge - currentAge;
const monthlyExpenseAtRetirement = calculateInflationAdjustedExpenses(monthlyExpenses, infRate, yearsToRetirement);

const trajectory = projectPortfolioYearByYear({
  buckets: liveCorpusData.buckets,
  annualContributionToday: annualSavingsToday,
  annualExpenseToday: totalAnnualExpenses,
  inflationRate: infRate,
  healthcareInflationRate: healthInfRate,
  currentAge,
  retirementAge,
  targetAge,
  lifeEvents: mockDb.life_events,
  preRetirementRate: preRetRate,
  postRetirementRate: postRetRate
});

const retirementPoint = trajectory.find(p => p.age === retirementAge);
const corpusAtRetirement = retirementPoint.corpus;
const yearsInRetirement = targetAge - retirementAge;
const requiredCorpus = calculateRequiredRetirementCorpus(monthlyExpenseAtRetirement, postRetRate, infRate, yearsInRetirement);

const pageSuccessProbability = calculateSuccessProbability({
  currentAge,
  targetAge,
  retirementAge,
  currentCorpus,
  buckets: liveCorpusData.buckets,
  annualContributionToday: annualSavingsToday,
  annualExpenseToday: totalAnnualExpenses,
  inflationRate: infRate,
  healthcareInflationRate: healthInfRate,
  lifeEvents: mockDb.life_events,
  preRetirementRate: preRetRate,
  postRetirementRate: postRetRate
}, 500);

const insCoverage = calculateInsuranceCoverage(mockDbGetter);
const insuranceScore = insCoverage?.score || 80;

const pageHealthScore = calculateRetirementHealthScore({
  monthlySavings,
  monthlyIncome,
  monthlyExpenses,
  liquidCash: liveCorpusData.liquidCash,
  totalAssets: currentCorpus,
  totalLiabilities: 0,
  corpusAtRetirement,
  requiredCorpus,
  insuranceScore,
  financialAssets: liveCorpusData.financialAssets,
  realEstate: liveCorpusData.realEstate
});

console.log("=== CROSS-PAGE RETIREMENT RECONCILIATION ===");
console.log("1. Success Probability:", {
  dashboard: `${dashboardSummary.successProbability}%`,
  retirementPage: `${pageSuccessProbability}%`,
  exactMatch: dashboardSummary.successProbability === pageSuccessProbability
});

console.log("2. Retirement Health Score:", {
  dashboard: `${dashboardSummary.healthScore}/100`,
  retirementPage: `${pageHealthScore.score}/100`,
  exactMatch: dashboardSummary.healthScore === pageHealthScore.score
});

console.log("3. Peak Corpus at Ret:", {
  dashboard: dashboardSummary.corpusAtRetirement,
  retirementPage: corpusAtRetirement,
  exactMatch: dashboardSummary.corpusAtRetirement === corpusAtRetirement
});

console.log("4. Required Target Corpus:", {
  dashboard: dashboardSummary.requiredCorpus,
  retirementPage: requiredCorpus,
  exactMatch: dashboardSummary.requiredCorpus === requiredCorpus
});

console.log("5. Expense at Retirement:", {
  dashboard: dashboardSummary.monthlyExpenseAtRetirement,
  retirementPage: monthlyExpenseAtRetirement,
  exactMatch: dashboardSummary.monthlyExpenseAtRetirement === monthlyExpenseAtRetirement
});
