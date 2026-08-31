import { projectPortfolioYearByYear, ASSET_CLASS_GROWTH_RATES } from '../src/utils/retirementEngine.js';

// Test case with Rs 19.1 Cr corpus, 35 to 95 age, retirement at 58
const initialCorpus = 191000000; // 19.1 Cr
const buckets = {
  equity: initialCorpus * 0.40,
  debt: initialCorpus * 0.20,
  gold: initialCorpus * 0.05,
  realEstate: initialCorpus * 0.20,
  cash: initialCorpus * 0.05,
  retirals: initialCorpus * 0.05,
  alternatives: initialCorpus * 0.05
};

const res = projectPortfolioYearByYear({
  buckets,
  annualContributionToday: 1200000, // 12L/yr savings
  annualExpenseToday: 388000,       // 3.88L/yr
  inflationRate: 0.06,
  healthcareInflationRate: 0.08,
  currentAge: 35,
  retirementAge: 58,
  targetAge: 75,
  lifeEvents: [],
  preRetirementRate: 0.11,
  postRetirementRate: 0.07
});

console.log("Age | Phase | Corpus | Withdrawal | Rate Applied");
res.forEach(r => {
  console.log(`${r.age} | ${r.phase} | ₹${(r.corpus / 10000000).toFixed(2)} Cr | ₹${(r.expenseThisYear / 100000).toFixed(2)} L | ${r.rateApplied || (r.isRetired ? '7%' : '11%')}`);
});
