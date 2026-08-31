function projectPortfolioYearByYearTest({
  buckets,
  annualContributionToday = 0,
  annualExpenseToday = 0,
  inflationRate = 0.06,
  healthcareInflationRate = 0.08,
  currentAge = 35,
  retirementAge = 58,
  targetAge = 95,
  lifeEvents = [],
  preRetirementRate = 0.11,
  postRetirementRate = 0.07,
  growthRates = null
}) {
  let currentBuckets = {
    equity: Number(buckets?.equity || 0),
    debt: Number(buckets?.debt || 0),
    gold: Number(buckets?.gold || 0),
    realEstate: Number(buckets?.realEstate || 0),
    cash: Number(buckets?.cash || 0),
    retirals: Number(buckets?.retirals || 0),
    alternatives: Number(buckets?.alternatives || 0)
  };

  const ASSET_RATES = {
    equity: 0.12,
    debt: 0.07,
    gold: 0.08,
    realEstate: 0.07,
    cash: 0.04,
    retirals: 0.08,
    alternatives: 0.14
  };

  const yearlyResults = [];
  const currentYear = new Date().getFullYear();
  let expense = annualExpenseToday;

  for (let age = currentAge; age <= targetAge; age++) {
    const year = currentYear + (age - currentAge);
    const isRetired = age >= retirementAge;
    const grossTotalBeforeGrowth = Object.values(currentBuckets).reduce((a, b) => a + b, 0);

    // 1. Grow buckets according to Phase (Pre-retirement vs Post-retirement Rate Switch)
    const effectiveGrowthRate = isRetired ? (postRetirementRate ?? 0.07) : (preRetirementRate ?? 0.11);

    Object.keys(currentBuckets).forEach(key => {
      // If retired, shift to conservative postRetirementRate (e.g. 7%)
      // If accumulation, use bucket rates scaled to preRetirementRate
      let rate;
      if (isRetired) {
        rate = postRetirementRate;
      } else {
        rate = (growthRates && growthRates[key] !== undefined) ? growthRates[key] : (ASSET_RATES[key] || preRetirementRate);
      }
      currentBuckets[key] = currentBuckets[key] * (1 + rate);
    });

    const grossTotal = Object.values(currentBuckets).reduce((a, b) => a + b, 0);

    // 2. Calculate Inflows and Outflows
    // Pre-retirement: savings added, post-retirement: zero salary
    const yearContribution = isRetired ? 0 : annualContributionToday;

    // Inflate expense every year
    if (age > currentAge) {
      const inflationToApply = isRetired ? healthcareInflationRate : inflationRate;
      expense = expense * (1 + inflationToApply);
    }

    const lifeEventThisYear = (lifeEvents || [])
      .filter(e => {
        const evtAge = Number(e.eventAge ?? e.age ?? (e.year ? currentAge + (Number(e.year) - currentYear) : 0));
        return evtAge === age;
      })
      .reduce((sum, e) => sum + Number(e.eventAmount ?? e.amount ?? 0), 0);

    // Pre-retirement net cashflow = savings contribution - any milestone lump sum
    // Post-retirement net cashflow = -inflated annual living expense - any milestone lump sum
    const netCashflow = isRetired 
      ? (-expense - lifeEventThisYear)
      : (yearContribution - lifeEventThisYear);

    // 3. Apply net cashflow PROPORTIONALLY across all active buckets
    if (netCashflow !== 0 && grossTotal > 0) {
      Object.keys(currentBuckets).forEach(key => {
        const proportion = currentBuckets[key] / grossTotal;
        currentBuckets[key] = Math.max(0, currentBuckets[key] + netCashflow * proportion);
      });
    }

    const yearEndTotal = Math.round(Object.values(currentBuckets).reduce((a, b) => a + b, 0));

    yearlyResults.push({
      age,
      year,
      yearEndTotal,
      corpus: yearEndTotal,
      buckets: { ...currentBuckets },
      expenseThisYear: isRetired ? Math.round(expense) : 0,
      annualExpense: isRetired ? Math.round(expense) : 0,
      withdrawalAmount: isRetired ? Math.round(expense + lifeEventThisYear) : Math.round(lifeEventThisYear),
      rateApplied: `${Math.round(effectiveGrowthRate * 100)}%`,
      lifeEventCost: lifeEventThisYear,
      isRetired,
      phase: age < retirementAge ? 'Accumulation' : age === retirementAge ? 'Retirement' : 'Drawdown'
    });
  }

  return yearlyResults;
}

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

const res = projectPortfolioYearByYearTest({
  buckets,
  annualContributionToday: 1200000,
  annualExpenseToday: 388000,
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
  console.log(`${r.age} | ${r.phase} | ₹${(r.corpus / 10000000).toFixed(2)} Cr | ₹${(r.withdrawalAmount / 100000).toFixed(2)} L | Rate: ${r.rateApplied}`);
});
