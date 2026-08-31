// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Standardized Shared Retirement Calculation Engine (Asset-Class-Bucket Model)
// ═══════════════════════════════════════════════════════════════════════════════
import { DB } from './db.js';
import { formatINR, calculateInsuranceCoverage } from './financeEngines.js';
import { resolveFundCategory } from './mfCategoryEngine.js';

/**
 * STEP 1 — ASSET CLASS GROWTH CONFIG
 * Single editable configuration object for annual growth rates across asset classes
 */
export const ASSET_CLASS_GROWTH_RATES = {
  equity: 0.12,
  debt: 0.07,
  gold: 0.08,
  realEstate: 0.07,
  cash: 0.04,
  retirals: 0.08,
  alternatives: 0.14
};

/**
 * STEP 2 — LIVE BUCKET AGGREGATION (Pull From Every Asset Page)
 * Reuses the exact same live calculations established for each respective page's own KPI cards
 */
export function sumStocksCurrentValue(userDb) {
  const get = typeof userDb === 'function' ? userDb : (userDb?.get ? userDb.get.bind(userDb) : (DB?.get ? DB.get.bind(DB) : () => []));
  return (get('stocks') || []).reduce((s, r) => s + (Number(r.valueAtMarket || 0) || (Number(r.qty || 0) * Number(r.cmp || 0))), 0);
}

export function sumEquityMFCurrentValue(userDb) {
  const get = typeof userDb === 'function' ? userDb : (userDb?.get ? userDb.get.bind(userDb) : (DB?.get ? DB.get.bind(DB) : () => []));
  return (get('mf') || []).reduce((s, r) => {
    const res = resolveFundCategory(r.category, r.schemeName || r.name);
    const cat = typeof res === 'object' && res !== null ? res.category : res;
    if (cat !== 'Debt') {
      return s + (Number(r.marketValue || 0) || (Number(r.unitBalance || r.units || 0) * Number(r.nav || 0)));
    }
    return s;
  }, 0);
}

export function sumDebtMFCurrentValue(userDb) {
  const get = typeof userDb === 'function' ? userDb : (userDb?.get ? userDb.get.bind(userDb) : (DB?.get ? DB.get.bind(DB) : () => []));
  return (get('mf') || []).reduce((s, r) => {
    const res = resolveFundCategory(r.category, r.schemeName || r.name);
    const cat = typeof res === 'object' && res !== null ? res.category : res;
    if (cat === 'Debt') {
      return s + (Number(r.marketValue || 0) || (Number(r.unitBalance || r.units || 0) * Number(r.nav || 0)));
    }
    return s;
  }, 0);
}

export function sumFDMaturityValue(userDb) {
  const get = typeof userDb === 'function' ? userDb : (userDb?.get ? userDb.get.bind(userDb) : (DB?.get ? DB.get.bind(DB) : () => []));
  return (get('fd') || []).reduce((s, r) => s + Number(r.maturityAmount || r.maturity_amount || r.principal || r.amount || 0), 0);
}

export function sumBondsCurrentValue(userDb) {
  const get = typeof userDb === 'function' ? userDb : (userDb?.get ? userDb.get.bind(userDb) : (DB?.get ? DB.get.bind(DB) : () => []));
  return (get('bonds') || []).reduce((s, r) => s + Number(r.valueAtMarket || r.currentValue || r.principal || r.amount || 0), 0);
}

export function sumCommoditiesCurrentValue(userDb) {
  const get = typeof userDb === 'function' ? userDb : (userDb?.get ? userDb.get.bind(userDb) : (DB?.get ? DB.get.bind(DB) : () => []));
  return (get('commodities') || []).reduce((s, r) => s + (Number(r.amount || r.currentValue || 0) || (Number(r.grams || 0) * Number(r.ratePerGram || 0))), 0);
}

export function sumPropertyCurrentValue(userDb) {
  const get = typeof userDb === 'function' ? userDb : (userDb?.get ? userDb.get.bind(userDb) : (DB?.get ? DB.get.bind(DB) : () => []));
  return (get('property') || []).reduce((s, r) => s + Number(r.marketValue || r.value || r.amount || 0), 0);
}

export function sumSavingsBalance(userDb) {
  const get = typeof userDb === 'function' ? userDb : (userDb?.get ? userDb.get.bind(userDb) : (DB?.get ? DB.get.bind(DB) : () => []));
  return (get('savings') || []).reduce((s, r) => s + Number(r.balance || r.amount || 0), 0);
}

export function sumRetiralsCorpus(userDb) {
  const get = typeof userDb === 'function' ? userDb : (userDb?.get ? userDb.get.bind(userDb) : (DB?.get ? DB.get.bind(DB) : () => []));
  return (get('retirals') || []).reduce((s, r) => s + Number(r.currentAmount || r.balance || r.amount || 0), 0);
}

export function sumPMSCurrentValue(userDb) {
  const get = typeof userDb === 'function' ? userDb : (userDb?.get ? userDb.get.bind(userDb) : (DB?.get ? DB.get.bind(DB) : () => []));
  return (get('pms') || []).reduce((s, r) => s + Number(r.currentAmount || r.amount || r.currentValue || 0), 0);
}

export function getAssetClassBuckets(userDb) {
  return {
    equity: sumStocksCurrentValue(userDb) + sumEquityMFCurrentValue(userDb),
    debt: sumFDMaturityValue(userDb) + sumBondsCurrentValue(userDb) + sumDebtMFCurrentValue(userDb),
    gold: sumCommoditiesCurrentValue(userDb),
    realEstate: sumPropertyCurrentValue(userDb),
    cash: sumSavingsBalance(userDb),
    retirals: sumRetiralsCorpus(userDb),
    alternatives: sumPMSCurrentValue(userDb)
  };
}

/**
 * SECTION 1 & 2: Calculate Current Corpus across all live DB asset tables
 */
export function calculateCurrentCorpus(dbGetter = null) {
  const get = dbGetter || (typeof window !== 'undefined' && window.DB?.get ? window.DB.get.bind(window.DB) : () => []);
  
  const savings = sumSavingsBalance(get);
  const fd = (get('fd') || []).reduce((s, r) => s + Number(r.principal || r.amount || 0), 0);
  const stocks = sumStocksCurrentValue(get);
  const mf = (get('mf') || []).reduce((s, r) => s + (Number(r.marketValue || 0) || (Number(r.unitBalance || r.units || 0) * Number(r.nav || 0))), 0);
  const retirals = sumRetiralsCorpus(get);
  const bonds = sumBondsCurrentValue(get);
  const commodities = sumCommoditiesCurrentValue(get);
  const pms = sumPMSCurrentValue(get);
  const property = sumPropertyCurrentValue(get);

  const buckets = getAssetClassBuckets(get);

  const financialAssets = savings + fd + stocks + mf + retirals + bonds + commodities + pms;
  const realEstate = property;
  const totalCorpus = financialAssets + realEstate;
  const activeAssetTypesCount = [savings, fd, stocks, mf, retirals, bonds, commodities, pms].filter(v => v > 0).length;

  return {
    savings,
    fd,
    stocks,
    mf,
    retirals,
    bonds,
    commodities,
    pms,
    property,
    buckets,
    financialAssets,
    realEstate,
    totalCorpus,
    activeAssetTypesCount,
    liquidCash: savings + commodities
  };
}

/**
 * STEP 3 — YEAR-BY-YEAR PROJECTION ENGINE
 * Independent asset-class-bucket compounding, pre/post retirement rate switching, and proportional multi-bucket drawdown
 */
export function projectPortfolioYearByYear({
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
  let expense = Number(annualExpenseToday) || 0;
  const yearlyResults = [];
  const currentYear = new Date().getFullYear();

  for (let age = currentAge; age <= targetAge; age++) {
    const year = currentYear + (age - currentAge);
    const isRetired = age >= retirementAge;

    // 1. Grow every bucket independently with Rate Switching at Retirement Age Boundary
    Object.keys(currentBuckets).forEach(key => {
      let rate;
      if (isRetired) {
        // Post-retirement rate switch (conservative portfolio e.g. 7%)
        rate = Number(postRetirementRate) || 0.07;
      } else {
        // Pre-retirement growth rate (asset-class-specific or preRetirementRate)
        rate = (growthRates && growthRates[key] !== undefined) 
          ? growthRates[key] 
          : (ASSET_CLASS_GROWTH_RATES[key] !== undefined ? ASSET_CLASS_GROWTH_RATES[key] : (Number(preRetirementRate) || 0.11));
      }
      currentBuckets[key] = currentBuckets[key] * (1 + rate);
    });

    const grossTotal = Object.values(currentBuckets).reduce((a, b) => a + b, 0);

    // 2. Contributions & Inflation-Adjusted Expenses
    const yearContribution = isRetired ? 0 : Number(annualContributionToday || 0);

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

    // In pre-retirement: net cashflow = savings contribution - milestone lump-sums
    // In post-retirement: net cashflow = -(inflated annual living expense + milestone lump-sums)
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
      expenseThisYear: Math.round(expense),
      annualExpense: isRetired ? Math.round(expense) : 0,
      withdrawalAmount: isRetired ? Math.round(expense + lifeEventThisYear) : Math.round(lifeEventThisYear),
      rateApplied: isRetired ? Number(postRetirementRate || 0.07) : Number(preRetirementRate || 0.11),
      lifeEventCost: lifeEventThisYear,
      isRetired,
      phase: age < retirementAge ? 'Accumulation' : age === retirementAge ? 'Retirement' : 'Drawdown'
    });
  }

  return yearlyResults;
}

/**
 * STEP 4 — WEALTH JOURNEY CHART: EVEN MILESTONE SPACING
 */
export function buildWealthJourneyMilestones(currentAge, retirementAge, targetAge) {
  const milestones = new Set([currentAge, retirementAge]);
  for (let age = retirementAge; age <= targetAge; age += 10) milestones.add(age);
  milestones.add(targetAge);
  return [...milestones].sort((a, b) => a - b);
}

/**
 * Wrapper for full trajectory using asset-class-bucket model
 */
export function calculateRetirementTrajectory(params) {
  const currentAge = Number(params?.currentAge) || 35;
  const retirementAge = Number(params?.retirementAge) || 58;
  const targetAge = Number(params?.targetAge) || 95;
  const initialCorpus = Number(params?.currentCorpus) || 0;
  const monthlySavings = Number(params?.monthlySavings) || 0;
  const annualContributionToday = Number(params?.annualContributionToday ?? (monthlySavings * 12)) || 0;
  const infRate = Number(params?.infRate ?? params?.inflationRate) || 0.06;
  const healthInfRate = Number(params?.healthcareInflationRate) || 0.08;
  const monthlyExpenseAtRet = Number(params?.monthlyExpenseAtRetirement) || 0;
  const annualExpenseToday = Number(params?.annualExpenseToday ?? (params?.monthlyExpenses ? params.monthlyExpenses * 12 : (monthlyExpenseAtRet * 12 / Math.pow(1 + infRate, Math.max(0, retirementAge - currentAge))))) || 0;
  const lifeEvents = params?.lifeEvents || [];
  const preRetirementRate = Number(params?.preRetirementRate) || 0.11;
  const postRetirementRate = Number(params?.postRetirementRate) || 0.07;

  let buckets = params?.buckets;
  if (!buckets) {
    if (initialCorpus > 0) {
      buckets = {
        equity: initialCorpus * 0.40,
        debt: initialCorpus * 0.20,
        gold: initialCorpus * 0.05,
        realEstate: initialCorpus * 0.20,
        cash: initialCorpus * 0.05,
        retirals: initialCorpus * 0.05,
        alternatives: initialCorpus * 0.05
      };
    } else {
      buckets = { equity: 0, debt: 0, gold: 0, realEstate: 0, cash: 0, retirals: 0, alternatives: 0 };
    }
  }

  return projectPortfolioYearByYear({
    buckets,
    annualContributionToday,
    annualExpenseToday: annualExpenseToday || (monthlyExpenseAtRet * 12),
    inflationRate: infRate,
    healthcareInflationRate: healthInfRate,
    currentAge,
    retirementAge,
    targetAge,
    lifeEvents,
    preRetirementRate,
    postRetirementRate,
    growthRates: params?.growthRates || ASSET_CLASS_GROWTH_RATES
  });
}

/**
 * SECTION 4: Inflation-Adjusted Expenses
 */
export function calculateInflationAdjustedExpenses(monthlyExpenses, inflationRate, years) {
  const n = Math.max(0, Number(years) || 0);
  const r = Number(inflationRate) || 0.06;
  return Math.round(Number(monthlyExpenses || 0) * Math.pow(1 + r, n));
}

/**
 * SECTION 4: Healthcare Costs with specific medical inflation (e.g. 8-10%)
 */
export function calculateHealthcareCosts(monthlyHealthcareExpense, healthcareInflationRate = 0.08, years = 0) {
  const n = Math.max(0, Number(years) || 0);
  const r = Number(healthcareInflationRate) || 0.08;
  return Math.round(Number(monthlyHealthcareExpense || 0) * Math.pow(1 + r, n));
}

/**
 * SECTION 9: Calculate Life Event Costs by Year
 */
export function calculateLifeEventCosts(lifeEvents = [], currentYear = new Date().getFullYear()) {
  const eventsByYear = {};
  let totalCost = 0;

  (lifeEvents || []).forEach(evt => {
    const yr = Number(evt.year) || currentYear;
    const amt = Number(evt.amount || evt.eventAmount || 0);
    eventsByYear[yr] = (eventsByYear[yr] || 0) + amt;
    totalCost += amt;
  });

  return {
    eventsByYear,
    totalCost,
    eventsCount: (lifeEvents || []).length
  };
}

/**
 * SECTION 5: Safe Withdrawal Rate (SWR) Income Calculation
 */
export function calculateSafeWithdrawalIncome(corpusAtRetirement, safeWithdrawalRate = 0.04) {
  const corpus = Math.max(0, Number(corpusAtRetirement) || 0);
  const swr = Number(safeWithdrawalRate) || 0.04;
  const annualIncome = Math.round(corpus * swr);
  const monthlyIncome = Math.round(annualIncome / 12);
  return { annualIncome, monthlyIncome, swr };
}

/**
 * SECTION 4 & 8: Required Retirement Corpus (Present Value of Growing Annuity)
 */
export function calculateRequiredRetirementCorpus(monthlyExpenseAtRetirement, postRetirementRate = 0.07, inflationRate = 0.06, yearsInRetirement = 37) {
  const annualExpense = Number(monthlyExpenseAtRetirement || 0) * 12;
  const realRate = (1 + postRetirementRate) / (1 + inflationRate) - 1;
  const n = Math.max(1, yearsInRetirement);

  if (Math.abs(realRate) < 0.0001) {
    return Math.round(annualExpense * n);
  }

  const pvFactor = (1 - Math.pow(1 + realRate, -n)) / realRate;
  return Math.round(annualExpense * pvFactor);
}

/**
 * Gaussian Random Generator helper
 */
// Deterministic Seeded PRNG for Monte Carlo Simulation (guarantees exact cross-page repeatability)
function createPRNG(seed = 1337) {
  let s = seed >>> 0;
  return function() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const gaussianRandom = (rng = Math.random) => {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
};

/**
 * SECTION 6: Monte Carlo Simulation (Calls asset-class-bucket engine per iteration)
 */
export function calculateSuccessProbability(params, iterations = 500) {
  const currentAge = Number(params?.currentAge) || 35;
  const retirementAge = Number(params?.retirementAge) || 58;
  const targetAge = Number(params?.targetAge) || 95;
  const currentCorpus = Number(params?.currentCorpus) || 0;
  const monthlySavings = Number(params?.monthlyContribution ?? params?.monthlySavings) || 0;
  const annualContributionToday = Number(params?.annualContributionToday ?? (monthlySavings * 12)) || 0;
  const infRate = Number(params?.inflationRate ?? params?.infRate) || 0.06;
  const healthInfRate = Number(params?.healthcareInflationRate) || 0.08;
  const monthlyExpenseAtRet = Number(params?.monthlyExpenseAtRetirement) || 0;
  const annualExpenseToday = Number(params?.annualExpenseToday ?? (params?.monthlyExpenses ? params.monthlyExpenses * 12 : (monthlyExpenseAtRet * 12 / Math.pow(1 + infRate, Math.max(0, retirementAge - currentAge))))) || 0;
  const lifeEvents = params?.lifeEvents || [];

  let baseBuckets = params?.buckets;
  if (!baseBuckets) {
    if (currentCorpus > 0) {
      baseBuckets = {
        equity: currentCorpus * 0.40,
        debt: currentCorpus * 0.20,
        gold: currentCorpus * 0.05,
        realEstate: currentCorpus * 0.20,
        cash: currentCorpus * 0.05,
        retirals: currentCorpus * 0.05,
        alternatives: currentCorpus * 0.05
      };
    } else {
      baseBuckets = { equity: 0, debt: 0, gold: 0, realEstate: 0, cash: 0, retirals: 0, alternatives: 0 };
    }
  }

  const rng = createPRNG(987654321);
  let successCount = 0;

  for (let i = 0; i < iterations; i++) {
    // Generate randomized growth rates around baseline for each asset class using deterministic PRNG
    const simGrowthRates = {
      equity: Math.max(-0.25, (ASSET_CLASS_GROWTH_RATES.equity || 0.12) + gaussianRandom(rng) * 0.14),
      debt: Math.max(0.01, (ASSET_CLASS_GROWTH_RATES.debt || 0.07) + gaussianRandom(rng) * 0.03),
      gold: Math.max(-0.10, (ASSET_CLASS_GROWTH_RATES.gold || 0.08) + gaussianRandom(rng) * 0.09),
      realEstate: Math.max(-0.05, (ASSET_CLASS_GROWTH_RATES.realEstate || 0.07) + gaussianRandom(rng) * 0.05),
      cash: Math.max(0.01, (ASSET_CLASS_GROWTH_RATES.cash || 0.04) + gaussianRandom(rng) * 0.01),
      retirals: Math.max(0.03, (ASSET_CLASS_GROWTH_RATES.retirals || 0.08) + gaussianRandom(rng) * 0.02),
      alternatives: Math.max(-0.30, (ASSET_CLASS_GROWTH_RATES.alternatives || 0.14) + gaussianRandom(rng) * 0.16)
    };

    const simInfRate = Math.max(0.02, infRate + gaussianRandom(rng) * 0.015);
    const simHealthInfRate = Math.max(0.03, healthInfRate + gaussianRandom(rng) * 0.015);

    const simPreRate = Number(params?.preRetirementRate) || 0.11;
    const simPostRate = Math.max(0.02, (Number(params?.postRetirementRate) || 0.07) + gaussianRandom(rng) * 0.02);

    const results = projectPortfolioYearByYear({
      buckets: { ...baseBuckets },
      annualContributionToday,
      annualExpenseToday: annualExpenseToday || (monthlyExpenseAtRet * 12),
      inflationRate: simInfRate,
      healthcareInflationRate: simHealthInfRate,
      currentAge,
      retirementAge,
      targetAge,
      lifeEvents,
      preRetirementRate: simPreRate,
      postRetirementRate: simPostRate,
      growthRates: simGrowthRates
    });

    const finalCorpus = results[results.length - 1]?.yearEndTotal || 0;
    if (finalCorpus > 0) {
      successCount++;
    }
  }

  return Math.round((successCount / iterations) * 100);
}

/**
 * SECTION 3: Retirement Health Score (8 Weighted Pillars strictly summing to 100 points)
 */
export function calculateRetirementHealthScore(params) {
  const monthlySavings = Number(params?.monthlySavings) || 0;
  const monthlyIncome = Number(params?.monthlyIncome) || 1;
  const monthlyExpenses = Number(params?.monthlyExpenses) || 1;
  const liquidCash = Number(params?.liquidCash) || 0;
  const totalAssets = Number(params?.totalAssets) || 1;
  const totalLiabilities = Number(params?.totalLiabilities) || 0;
  const corpusAtRetirement = Number(params?.corpusAtRetirement) || 0;
  const requiredCorpus = Number(params?.requiredCorpus) || 1;
  const insuranceScore = Number(params?.insuranceScore) || 80;
  const financialAssets = Number(params?.financialAssets) || 0;
  const realEstate = Number(params?.realEstate) || 0;

  // 1. Savings Rate (20 pts): Target 20%+ savings rate
  const savingsRate = monthlyIncome > 0 ? (monthlySavings / monthlyIncome) : 0;
  const savingsScore = Math.min(20, Math.max(0, (savingsRate / 0.20) * 20));

  // 2. Emergency Fund (10 pts): 6 months of expenses
  const emergencyTarget = monthlyExpenses * 6;
  const emergencyScore = Math.min(10, Math.max(0, (liquidCash / Math.max(1, emergencyTarget)) * 10));

  // 3. Insurance Coverage (15 pts): Derived from insurance sufficiency score
  const insuranceComponent = Math.min(15, Math.max(0, (insuranceScore / 100) * 15));

  // 4. Debt Health (10 pts): Low Debt-to-Asset ratio (< 30%)
  const debtToAsset = totalAssets > 0 ? (totalLiabilities / totalAssets) : 0;
  let debtScore = 10;
  if (debtToAsset > 0.50) debtScore = 2;
  else if (debtToAsset > 0.30) debtScore = 6;
  else if (debtToAsset > 0.15) debtScore = 8;

  // 5. Retirement Corpus (20 pts): Funding ratio against required corpus
  const fundingRatio = requiredCorpus > 0 ? (corpusAtRetirement / requiredCorpus) : 1.0;
  const corpusScore = Math.min(20, Math.max(0, (fundingRatio / 1.0) * 20));

  // 6. Diversification (10 pts): Balanced mix of financial assets vs hard assets
  const realEstateRatio = totalAssets > 0 ? (realEstate / totalAssets) : 0;
  let divScore = 10;
  if (realEstateRatio > 0.85 || realEstateRatio < 0.05) divScore = 5;
  else if (realEstateRatio > 0.70 || realEstateRatio < 0.15) divScore = 8;

  // 7. Liquidity (5 pts): Liquid ratio >= 5% of total portfolio
  const liquidRatio = totalAssets > 0 ? (liquidCash / totalAssets) : 0;
  const liquidityScore = Math.min(5, Math.max(0, (liquidRatio / 0.05) * 5));

  // 8. Goal Funding (10 pts): Ability of surplus corpus to cover milestone life goals
  const goalFundingScore = fundingRatio >= 0.9 ? 10 : fundingRatio >= 0.7 ? 7 : 4;

  const totalScore = Math.round(
    savingsScore +
    emergencyScore +
    insuranceComponent +
    debtScore +
    corpusScore +
    divScore +
    liquidityScore +
    goalFundingScore
  );

  return {
    score: Math.min(100, Math.max(10, totalScore)),
    breakdown: {
      savingsScore: Math.round(savingsScore),
      emergencyScore: Math.round(emergencyScore),
      insuranceComponent: Math.round(insuranceComponent),
      debtScore: Math.round(debtScore),
      corpusScore: Math.round(corpusScore),
      divScore: Math.round(divScore),
      liquidityScore: Math.round(liquidityScore),
      goalFundingScore: Math.round(goalFundingScore)
    }
  };
}

/**
 * SECTION 7: Dynamic AI CFO Advisor Insights
 */
export function generateAICFOAdvisorInsights(params) {
  const insights = [];
  const fundingRatio = Number(params?.fundingRatio) || 1.0;
  const corpusAtRetirement = Number(params?.corpusAtRetirement) || 0;
  const requiredCorpus = Number(params?.requiredCorpus) || 0;
  const corpusAtAge95 = Number(params?.corpusAtAge95) || 0;
  const targetAge = Number(params?.targetAge) || 95;
  const realEstatePct = Number(params?.realEstatePct) || 0;
  const lifeEventsCount = Number(params?.lifeEventsCount) || 0;

  // 1. Corpus Sustainability
  if (fundingRatio >= 1.05) {
    insights.push(`Your retirement plan is in a surplus state with a projected peak corpus of ${formatINR(corpusAtRetirement, true)}.`);
  } else if (fundingRatio >= 0.85) {
    insights.push(`Your retirement plan is on track to fund ${Math.round(fundingRatio * 100)}% of your inflation-adjusted living expenses.`);
  } else {
    const gap = Math.max(0, requiredCorpus - corpusAtRetirement);
    insights.push(`Corpus gap identified: Target shortfall of ${formatINR(gap, true)}. Consider increasing monthly SIP allocation.`);
  }

  // 2. Longevity Sustainability
  if (corpusAtAge95 > 0) {
    insights.push(`Your corpus is modeled to sustain withdrawals beyond age ${targetAge} (${formatINR(corpusAtAge95, true)} residual).`);
  } else {
    insights.push(`Drawdown depletion risk detected before age ${targetAge}. Safe withdrawal rate review is recommended.`);
  }

  // 3. Asset Concentration
  if (realEstatePct > 65) {
    insights.push(`High real estate exposure (${realEstatePct}%). Rebalancing yields toward liquid debt and equities will enhance monthly cash flow.`);
  } else {
    insights.push(`Healthy asset mix: ${realEstatePct}% real estate provides a strong tangible asset hedge alongside financial instruments.`);
  }

  // 4. Life Events Goal Funding
  if (lifeEventsCount > 0) {
    insights.push(`${lifeEventsCount} planned life events are factored into your timeline and deducted at their respective milestone dates.`);
  }

  // 5. Risk & Inflation
  insights.push(`Key risks tracked: Healthcare inflation (assumed 8%), sequence of returns, and lifestyle inflation (6%).`);

  return insights;
}

/**
 * STEP 8: Shared Consistent Annual Expense Aggregation Function
 */
export function calculateAnnualExpenses(userDb) {
  const get = typeof userDb === 'function' ? userDb : (userDb?.get ? userDb.get.bind(userDb) : (DB?.get ? DB.get.bind(DB) : () => []));
  const getObj = (userDb?.getObj ? userDb.getObj.bind(userDb) : (DB?.getObj ? DB.getObj.bind(DB) : (key, def) => def));

  const rawExpenseCategories = getObj('expense_categories', null);
  const customExpenses = Array.isArray(rawExpenseCategories)
    ? rawExpenseCategories.filter(c => c.id !== 'exp_insurance' && !String(c.name || '').toLowerCase().includes('insurance'))
    : [];

  const manualAnnual = customExpenses.reduce((sum, r) => sum + (Number(r.monthlyAmount || r.amount || 0) * 12), 0);

  const insuranceList = (get('insurance') || []).filter(p => {
    const st = (p.status || '').toLowerCase();
    return st !== 'inactive' && st !== 'lapsed' && st !== 'expired';
  });
  const insuranceAnnual = insuranceList.reduce((sum, p) => {
    return sum + Number(p.premium ?? p.premium_amount ?? p.annualPremium ?? p.annual_premium ?? p.premiumAmount ?? 0);
  }, 0);

  return manualAnnual + insuranceAnnual;
}

/**
 * Summary computation specifically for Dashboard Widget 5 & Portfolio Overview
 */
export function getRetirementSummaryForDashboard(dbGetter = null, userAssumptions = null) {
  const get = typeof dbGetter === 'function' ? dbGetter : (dbGetter?.get ? dbGetter.get.bind(dbGetter) : (DB?.get ? DB.get.bind(DB) : () => []));
  const getObj = dbGetter?.getObj ? dbGetter.getObj.bind(dbGetter) : (DB?.getObj ? DB.getObj.bind(DB) : (typeof window !== 'undefined' && window.DB?.getObj ? window.DB.getObj.bind(window.DB) : (key, def) => def));

  const primaryOwner = (get('owners') || []).find(o => o.is_primary) || (get('owners') || [])[0] || { age: 35 };
  const defaultUserAge = Number(primaryOwner?.age) || 35;

  const savedAssumptions = getObj('retirement_assumptions', null) || (get('retirement_assumptions')?.length ? get('retirement_assumptions')[0] : null);
  const assumptions = userAssumptions || savedAssumptions || {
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

  let incomeSources = getObj('income_sources', null) || get('income_sources');
  if (!Array.isArray(incomeSources) || incomeSources.length === 0) {
    const ownersList = get('owners') || [];
    incomeSources = ownersList.map((o, idx) => ({
      id: `inc_${o.id || idx + 1}`,
      name: idx === 0 ? 'Primary Annual Salary' : `${o.name}'s Annual Salary`,
      amount: Number(o.annualIncome || o.salary || o.income || 0),
      owner: o.name
    })).filter(s => s.amount > 0);
  }

  const insuranceList = (get('insurance') || []).filter(p => {
    const st = (p.status || '').toLowerCase();
    return st !== 'inactive' && st !== 'lapsed' && st !== 'expired';
  });
  const insuranceTotalAnnual = insuranceList.reduce((sum, i) => sum + Number(i.premium ?? i.premium_amount ?? i.annualPremium ?? i.annual_premium ?? i.premiumAmount ?? 0), 0);
  const insuranceMonthly = Math.round(insuranceTotalAnnual / 12);

  let rawExpenseCategories = getObj('expense_categories', null) || get('expense_categories');
  let customExpenses = Array.isArray(rawExpenseCategories)
    ? rawExpenseCategories.filter(c => c.id !== 'exp_insurance' && !String(c.name || '').toLowerCase().includes('insurance'))
    : [];

  let totalAnnualExpenses = customExpenses.reduce((s, r) => s + (Number(r.monthlyAmount || r.amount || 0) * 12), 0) + insuranceTotalAnnual;
  if (totalAnnualExpenses === 0) {
    const loansList = get('loans') || [];
    const activeLoansAnnualEMI = loansList.reduce((sum, l) => sum + (Number(l.emi) || 0) * 12, 0);
    totalAnnualExpenses = activeLoansAnnualEMI + insuranceTotalAnnual;
  }
  const totalMonthlyExpenses = Math.round(totalAnnualExpenses / 12);

  const lifeEvents = getObj('life_events', null) || get('life_events') || [];

  const currentAge = Number(assumptions.currentAge) || defaultUserAge;
  const retirementAge = Number(assumptions.retirementAge) || 58;
  const targetAge = Number(assumptions.targetAge) || 95;
  const infRate = Number(assumptions.inflationRate) || 0.06;
  const healthInfRate = Number(assumptions.healthcareInflationRate) || 0.08;
  const safeWithdrawalRate = Number(assumptions.safeWithdrawalRate) || 0.04;

  const totalAnnualIncome = (incomeSources || []).reduce((s, r) => s + Number(r.amount || 0), 0);
  const monthlyIncome = totalAnnualIncome > 0 ? totalAnnualIncome / 12 : 0;
  const monthlyExpenses = totalMonthlyExpenses;
  const monthlySavingsRate = Math.max(0, monthlyIncome - monthlyExpenses);
  const annualSavingsToday = monthlySavingsRate * 12;

  const liveCorpusData = calculateCurrentCorpus(dbGetter);
  const currentCorpus = liveCorpusData.totalCorpus;
  const yearsToRetirement = Math.max(0, retirementAge - currentAge);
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
    lifeEvents,
    preRetirementRate: assumptions.preRetirementRate || 0.11,
    postRetirementRate: assumptions.postRetirementRate || 0.07
  });

  const retirementPoint = trajectory.find(p => p.age === retirementAge) || trajectory[trajectory.length - 1];
  const corpusAtRetirement = retirementPoint?.corpus || currentCorpus;

  const targetPoint = trajectory.find(p => p.age === targetAge) || trajectory[trajectory.length - 1];
  const corpusAtLifeExpectancy = targetPoint?.corpus || 0;

  const yearsInRetirement = Math.max(1, targetAge - retirementAge);
  const requiredCorpus = calculateRequiredRetirementCorpus(monthlyExpenseAtRetirement, assumptions.postRetirementRate || 0.07, infRate, yearsInRetirement);
  const fundingRatio = requiredCorpus > 0 ? corpusAtRetirement / requiredCorpus : 1.0;

  const safeWithdrawalIncome = Math.round((corpusAtRetirement * safeWithdrawalRate) / 12);

  const successProbability = calculateSuccessProbability({
    currentAge,
    targetAge,
    retirementAge,
    currentCorpus,
    buckets: liveCorpusData.buckets,
    annualContributionToday: annualSavingsToday,
    annualExpenseToday: totalAnnualExpenses,
    inflationRate: infRate,
    healthcareInflationRate: healthInfRate,
    lifeEvents,
    preRetirementRate: assumptions.preRetirementRate || 0.11,
    postRetirementRate: assumptions.postRetirementRate || 0.07
  }, 500);

  const insuranceCoverage = typeof calculateInsuranceCoverage === 'function' ? calculateInsuranceCoverage(dbGetter) : null;
  const insuranceScore = insuranceCoverage?.score || 80;

  const healthScoreResult = calculateRetirementHealthScore({
    monthlySavings: monthlySavingsRate,
    monthlyIncome,
    monthlyExpenses,
    liquidCash: liveCorpusData.savings + liveCorpusData.commodities,
    totalAssets: currentCorpus,
    totalLiabilities: (get('loans') || []).reduce((sum, l) => sum + (Number(l.current_outstanding ?? l.outstanding ?? 0)), 0),
    corpusAtRetirement,
    requiredCorpus,
    insuranceScore,
    financialAssets: liveCorpusData.financialAssets,
    realEstate: liveCorpusData.realEstate
  });

  const healthScoreNum = typeof healthScoreResult === 'object' && healthScoreResult !== null
    ? (Number(healthScoreResult.score) || 0)
    : (Number(healthScoreResult) || 0);
  const healthBreakdown = (typeof healthScoreResult === 'object' && healthScoreResult !== null) ? (healthScoreResult.breakdown || {}) : {};

  return {
    currentAge,
    retirementAge,
    lifeExpectancy: targetAge,
    targetAge,
    currentCorpus,
    corpusAtRetirement,
    corpusAtLifeExpectancy,
    requiredCorpus,
    monthlyIncomeToday: monthlyIncome,
    monthlyExpenseToday: monthlyExpenses,
    monthlyExpenseAtRetirement,
    monthlySavingsToday: monthlySavingsRate,
    safeWithdrawalRate,
    safeWithdrawalIncome,
    preRetirementRate: assumptions.preRetirementRate || 0.11,
    postRetirementRate: assumptions.postRetirementRate || 0.07,
    inflationRate: infRate,
    healthcareInflationRate: healthInfRate,
    successProbability,
    fundingRatio,
    healthScore: healthScoreNum,
    healthBreakdown,
    incomeSourcesCount: (incomeSources || []).length,
    expenseCategoriesCount: (customExpenses || []).length,
    insurancePoliciesCount: (insuranceList || []).length,
    lifeEventsCount: (lifeEvents || []).length,
    lifeEventsTotalImpact: (lifeEvents || []).reduce((s, e) => s + Number(e.amount || 0), 0),
    yearsToRetirement,
    yearsInRetirement,
    status: successProbability >= 85 ? 'ON TRACK' : successProbability >= 65 ? 'MODERATE' : 'AT RISK'
  };
}

export default {
  ASSET_CLASS_GROWTH_RATES,
  sumStocksCurrentValue,
  sumEquityMFCurrentValue,
  sumDebtMFCurrentValue,
  sumFDMaturityValue,
  sumBondsCurrentValue,
  sumCommoditiesCurrentValue,
  sumPropertyCurrentValue,
  sumSavingsBalance,
  sumRetiralsCorpus,
  sumPMSCurrentValue,
  getAssetClassBuckets,
  projectPortfolioYearByYear,
  buildWealthJourneyMilestones,
  calculateCurrentCorpus,
  calculateInflationAdjustedExpenses,
  calculateHealthcareCosts,
  calculateLifeEventCosts,
  calculateSafeWithdrawalIncome,
  calculateRequiredRetirementCorpus,
  calculateRetirementTrajectory,
  calculateSuccessProbability,
  calculateRetirementHealthScore,
  generateAICFOAdvisorInsights,
  calculateAnnualExpenses,
  getRetirementSummaryForDashboard
};
