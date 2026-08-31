import { 
  getRetirementSummaryForDashboard,
  calculateRetirementHealthScore,
  calculateCurrentCorpus
} from '../src/utils/retirementEngine.js';
import { calculateInsuranceCoverage } from '../src/utils/financeEngines.js';

const mockDb = {
  owners: [{ id: '1', name: 'Primary Member', age: 35, annualIncome: 2400000, is_primary: true }],
  stocks: [{ qty: 200, cmp: 2500 }],
  mf: [{ category: 'Large Cap', marketValue: 1500000 }],
  fd: [{ principal: 1000000 }],
  commodities: [{ amount: 500000 }],
  property: [{ marketValue: 8000000 }],
  savings: [{ balance: 300000 }],
  retirals: [{ currentAmount: 1200000 }],
  insurance: [
    { id: 'ins_1', type: 'Term Life', status: 'Active', sumAssured: 10000000, premium: 35000 },
    { id: 'ins_2', type: 'Health Floater', status: 'Active', sumAssured: 1000000, premium: 25000 }
  ],
  expense_categories: [
    { id: 'exp_1', name: 'Groceries & Household', monthlyAmount: 35000 },
    { id: 'exp_2', name: 'Utilities & Rent', monthlyAmount: 25000 }
  ],
  loans: [],
  life_events: []
};

const mockDbGetter = (table) => mockDb[table] || [];
mockDbGetter.getObj = (key, def) => mockDb[key] || def;

const dashboardSummary = getRetirementSummaryForDashboard(mockDbGetter);

const liveCorpusData = calculateCurrentCorpus(mockDbGetter);
const monthlyIncome = 200000;
const monthlyExpenses = 65000;
const monthlySavings = 135000;
const insCoverage = calculateInsuranceCoverage(mockDbGetter);

const pageHealth = calculateRetirementHealthScore({
  monthlySavings,
  monthlyIncome,
  monthlyExpenses,
  liquidCash: liveCorpusData.liquidCash,
  totalAssets: liveCorpusData.totalCorpus,
  totalLiabilities: 0,
  corpusAtRetirement: dashboardSummary.corpusAtRetirement,
  requiredCorpus: dashboardSummary.requiredCorpus,
  insuranceScore: insCoverage.score,
  financialAssets: liveCorpusData.financialAssets,
  realEstate: liveCorpusData.realEstate
});

console.log("Dashboard Health Breakdown:", dashboardSummary.healthBreakdown, "Score:", dashboardSummary.healthScore);
console.log("Page Health Breakdown:", pageHealth.breakdown, "Score:", pageHealth.score);
