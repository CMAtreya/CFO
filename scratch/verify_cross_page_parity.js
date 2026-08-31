import { DB } from '../src/utils/db.js';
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

const dbGetter = DB.get.bind(DB);
const dashboardSummary = getRetirementSummaryForDashboard(dbGetter);

// Emulate RetirementSection.jsx calculation
const owners = DB.get('owners') || [];
const primaryOwner = owners.find(o => o.is_primary) || owners[0] || { age: 35 };
const defaultUserAge = Number(primaryOwner?.age) || 35;
const savedAssumptions = DB.getObj('retirement_assumptions', null);
const assumptions = savedAssumptions || {
  currentAge: defaultUserAge,
  retirementAge: 58,
  targetAge: 95,
  preRetirementRate: 0.11,
  postRetirementRate: 0.07,
  inflationRate: 0.06,
  healthcareInflationRate: 0.08,
  safeWithdrawalRate: 0.04,
  recommendedSavingsRate: 0.20
};

let incomeSources = DB.getObj('income_sources', null);
if (!Array.isArray(incomeSources) || incomeSources.length === 0) {
  incomeSources = owners.map((o, idx) => ({
    id: `inc_${o.id || idx + 1}`,
    name: idx === 0 ? 'Primary Annual Salary' : `${o.name}'s Annual Salary`,
    amount: Number(o.annualIncome || o.salary || o.income || 0),
    owner: o.name
  })).filter(s => s.amount > 0);
}

const activeInsurancePolicies = (DB.get('insurance') || []).filter(p => {
  const st = (p.status || '').toLowerCase();
  return st !== 'inactive' && st !== 'lapsed' && st !== 'expired';
});
const liveInsuranceAnnualPremium = activeInsurancePolicies.reduce((sum, p) => {
  const prem = Number(p.premium ?? p.premium_amount ?? p.annualPremium ?? p.annual_premium ?? p.premiumAmount ?? 0);
  return sum + prem;
}, 0);

const rawExpenseCategories = DB.getObj('expense_categories', null);
const customExpenseCategories = Array.isArray(rawExpenseCategories)
  ? rawExpenseCategories.filter(c => c.id !== 'exp_insurance' && !String(c.name || '').toLowerCase().includes('insurance'))
  : [];

let totalAnnualExpenses = customExpenseCategories.reduce((sum, r) => sum + (Number(r.monthlyAmount || 0) * 12), 0) + liveInsuranceAnnualPremium;
if (totalAnnualExpenses === 0) {
  const loansList = DB.get('loans') || [];
  const activeLoansAnnualEMI = loansList.reduce((sum, l) => sum + (Number(l.emi) || 0) * 12, 0);
  totalAnnualExpenses = activeLoansAnnualEMI + liveInsuranceAnnualPremium;
}

const totalAnnualIncome = incomeSources.reduce((sum, r) => sum + Number(r.amount || 0), 0);
const monthlyIncome = totalAnnualIncome > 0 ? totalAnnualIncome / 12 : 0;
const monthlyExpenses = totalAnnualExpenses > 0 ? totalAnnualExpenses / 12 : 0;
const monthlySavingsRate = Math.max(0, monthlyIncome - monthlyExpenses);
const annualSavingsToday = monthlySavingsRate * 12;

const liveCorpusData = calculateCurrentCorpus(dbGetter);
const currentCorpus = liveCorpusData.totalCorpus;
const yearsToRetirement = Math.max(0, assumptions.retirementAge - assumptions.currentAge);
const monthlyExpenseAtRetirement = calculateInflationAdjustedExpenses(monthlyExpenses, assumptions.inflationRate, yearsToRetirement);

const trajectory = projectPortfolioYearByYear({
  buckets: liveCorpusData.buckets,
  annualContributionToday: annualSavingsToday,
  annualExpenseToday: totalAnnualExpenses,
  inflationRate: assumptions.inflationRate,
  healthcareInflationRate: assumptions.healthcareInflationRate,
  currentAge: assumptions.currentAge,
  retirementAge: assumptions.retirementAge,
  targetAge: assumptions.targetAge,
  lifeEvents: DB.getObj('life_events', []) || [],
  preRetirementRate: assumptions.preRetirementRate,
  postRetirementRate: assumptions.postRetirementRate
});

const retirementPoint = trajectory.find(p => p.age === assumptions.retirementAge) || trajectory[trajectory.length - 1];
const corpusAtRetirement = retirementPoint?.corpus || currentCorpus;
const yearsInRetirement = Math.max(1, assumptions.targetAge - assumptions.retirementAge);
const requiredCorpus = calculateRequiredRetirementCorpus(monthlyExpenseAtRetirement, assumptions.postRetirementRate, assumptions.inflationRate, yearsInRetirement);

const pageSuccessProbability = calculateSuccessProbability({
  currentAge: assumptions.currentAge,
  targetAge: assumptions.targetAge,
  retirementAge: assumptions.retirementAge,
  currentCorpus,
  buckets: liveCorpusData.buckets,
  annualContributionToday: annualSavingsToday,
  annualExpenseToday: totalAnnualExpenses,
  inflationRate: assumptions.inflationRate,
  healthcareInflationRate: assumptions.healthcareInflationRate,
  lifeEvents: DB.getObj('life_events', []) || [],
  preRetirementRate: assumptions.preRetirementRate,
  postRetirementRate: assumptions.postRetirementRate
}, 500);

const insCoverage = calculateInsuranceCoverage(dbGetter);
const insuranceScore = insCoverage?.score || 80;

const pageHealthScoreResult = calculateRetirementHealthScore({
  monthlySavings: monthlySavingsRate,
  monthlyIncome,
  monthlyExpenses,
  liquidCash: liveCorpusData.liquidCash,
  totalAssets: liveCorpusData.totalCorpus,
  totalLiabilities: (DB.get('loans') || []).reduce((s, l) => s + Number(l.current_outstanding ?? l.outstanding ?? 0), 0),
  corpusAtRetirement,
  requiredCorpus,
  insuranceScore,
  financialAssets: liveCorpusData.financialAssets,
  realEstate: liveCorpusData.realEstate
});

console.log("=== COMPARISON RESULTS ===");
console.log("Success Probability:", {
  dashboard: dashboardSummary.successProbability,
  page: pageSuccessProbability,
  match: dashboardSummary.successProbability === pageSuccessProbability
});

console.log("Health Score:", {
  dashboard: dashboardSummary.healthScore,
  page: pageHealthScoreResult.score,
  match: dashboardSummary.healthScore === pageHealthScoreResult.score
});

console.log("Corpus at Retirement:", {
  dashboard: dashboardSummary.corpusAtRetirement,
  page: corpusAtRetirement,
  match: dashboardSummary.corpusAtRetirement === corpusAtRetirement
});

console.log("Required Corpus:", {
  dashboard: dashboardSummary.requiredCorpus,
  page: requiredCorpus,
  match: dashboardSummary.requiredCorpus === requiredCorpus
});
