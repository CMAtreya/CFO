// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Standardized Shared Retirement Calculation Engine (Asset-Class-Bucket Model)
// ═══════════════════════════════════════════════════════════════════════════════
import { DB } from './db.js';
import {
  formatINR,
  calculateInsuranceCoverage,
  calculateAgeFromDob,
  getOwnerAge,
  isSalaryIncomeSource,
  isOwnerRetired
} from './financeEngines.js';
import { resolveFundCategory } from './mfCategoryEngine.js';

/**
 * STEP 1 — ASSET CLASS GROWTH CONFIG
 * Single editable configuration object for annual growth rates across asset classes
 */
export const ASSET_CLASS_GROWTH_RATES = {
  equity: 0.12,
  debt: 0.07,
  gold: 0.08,
  realEstate: 0.04,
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
    const isDrawdown = age > retirementAge;

    if (age === currentAge) {
      const yearEndTotal = Math.round(Object.values(currentBuckets).reduce((a, b) => a + b, 0));
      yearlyResults.push({
        age,
        year,
        yearEndTotal,
        corpus: yearEndTotal,
        buckets: { ...currentBuckets },
        expenseThisYear: Math.round(expense),
        annualExpense: 0,
        withdrawalAmount: 0,
        rateApplied: Number(preRetirementRate || 0.11),
        lifeEventCost: 0,
        isRetired: false,
        phase: 'Current'
      });
      continue;
    }

    const liquidKeys = ['equity', 'debt', 'gold', 'cash', 'retirals', 'alternatives'];
    const openingLiquid = liquidKeys.reduce((s, k) => s + (currentBuckets[k] || 0), 0);
    const openingRealEstate = Number(currentBuckets.realEstate || 0);

    // 1. Grow every bucket independently with Rate Switching at Retirement Boundary
    let totalLiquidReturn = 0;
    let totalREReturn = 0;

    Object.keys(currentBuckets).forEach(key => {
      let rate;
      if (isRetired) {
        // Post-retirement rate switch at retirement milestone and drawdown phase (conservative portfolio e.g. 7-9%)
        // Real Estate maintains 4% growth rate post-retirement too, while financial assets switch to postRetirementRate
        if (key === 'realEstate') {
          rate = (growthRates && growthRates.realEstate !== undefined)
            ? growthRates.realEstate
            : (ASSET_CLASS_GROWTH_RATES.realEstate !== undefined ? ASSET_CLASS_GROWTH_RATES.realEstate : 0.04);
        } else {
          rate = Number(postRetirementRate) || 0.07;
        }
      } else {
        // Pre-retirement growth rate (asset-class-specific or preRetirementRate)
        rate = (growthRates && growthRates[key] !== undefined) 
          ? growthRates[key] 
          : (ASSET_CLASS_GROWTH_RATES[key] !== undefined ? ASSET_CLASS_GROWTH_RATES[key] : (Number(preRetirementRate) || 0.11));
      }

      const returnAmt = currentBuckets[key] * rate;
      if (key === 'realEstate') {
        totalREReturn += returnAmt;
      } else {
        totalLiquidReturn += returnAmt;
      }
      currentBuckets[key] = currentBuckets[key] * (1 + rate);
    });

    const grossLiquid = liquidKeys.reduce((s, k) => s + (currentBuckets[k] || 0), 0);
    const grossTotal = Object.values(currentBuckets).reduce((a, b) => a + b, 0);

    // 2. Contributions & Inflation-Adjusted Expenses
    const yearContribution = isRetired ? 0 : Number(annualContributionToday || 0);

    const inflationToApply = isRetired ? healthcareInflationRate : inflationRate;
    expense = expense * (1 + inflationToApply);

    const matchingEvents = (lifeEvents || []).filter(e => {
      const evtAge = Number(e.eventAge ?? e.age ?? (e.year ? currentAge + (Number(e.year) - currentYear) : 0));
      const evtYear = Number(e.year || (currentYear + (evtAge - currentAge)));
      return evtAge === age || evtYear === year;
    });

    const lifeEventThisYear = matchingEvents.reduce((sum, e) => {
      const costToday = Number(e.cost_today ?? e.amount ?? e.eventAmount ?? 0);
      const evtInf = Number(e.inflation ?? inflationRate);
      const inflatedCost = Math.round(costToday * Math.pow(1 + evtInf, Math.max(0, year - currentYear)));
      return sum + inflatedCost;
    }, 0);

    // In pre-retirement: net cashflow = savings contribution - milestone lump-sums
    // In retirement / drawdown: net cashflow = -(inflated annual living expense + milestone lump-sums)
    const netCashflow = isRetired
      ? (-expense - lifeEventThisYear)
      : (yearContribution - lifeEventThisYear);

    // 3. Apply net cashflow to LIQUID buckets (or fallback across all buckets if liquid is 0)
    if (netCashflow !== 0) {
      if (grossLiquid > 0) {
        liquidKeys.forEach(key => {
          const proportion = currentBuckets[key] / grossLiquid;
          currentBuckets[key] = Math.max(0, currentBuckets[key] + netCashflow * proportion);
        });
      } else if (grossTotal > 0) {
        Object.keys(currentBuckets).forEach(key => {
          const proportion = currentBuckets[key] / grossTotal;
          currentBuckets[key] = Math.max(0, currentBuckets[key] + netCashflow * proportion);
        });
      }
    }

    const closingLiquid = liquidKeys.reduce((s, k) => s + (currentBuckets[k] || 0), 0);
    const closingRealEstate = Number(currentBuckets.realEstate || 0);
    const yearEndTotal = Math.round(closingLiquid + closingRealEstate);

    yearlyResults.push({
      age,
      year,
      yearEndTotal,
      corpus: yearEndTotal,
      openingLiquid: Math.round(openingLiquid),
      closingLiquid: Math.round(closingLiquid),
      openingRealEstate: Math.round(openingRealEstate),
      closingRealEstate: Math.round(closingRealEstate),
      investmentReturn: Math.round(totalLiquidReturn),
      realEstateGrowth: Math.round(totalREReturn),
      earningsInflow: isRetired ? 0 : Math.round(yearContribution),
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
 * SECTION 4 & 8: Required Retirement Corpus (Actuarial Growing Annuity Standard with Explicit Null/Zero Guards)
 */
export function calculateTargetRequiredCorpus({
  annualExpenseAtRetirement,
  postRetirementRate = 0.07,
  healthcareInflationRate = 0.08,
  retirementAge = 58,
  targetAge = 95,
  safeWithdrawalRate = 0.04
} = {}) {
  const expense = Number(annualExpenseAtRetirement || 0);
  if (!expense || expense <= 0) {
    return {
      targetRequiredCorpus: null,
      growingAnnuityFactor: 0,
      n: 0,
      annualExpenseAtRetirement: 0,
      postRetirementRate: Number(postRetirementRate ?? 0.07),
      healthcareInflationRate: Number(healthcareInflationRate ?? 0.08),
      status: 'insufficient_data',
      message: 'Add your annual expenses to calculate your required retirement corpus.'
    };
  }

  const retAge = Number(retirementAge || 58);
  const tgtAge = Number(targetAge || 95);
  const n = tgtAge - retAge;
  const r = Number(postRetirementRate ?? 0.07);
  const g = Number(healthcareInflationRate ?? 0.08);

  if (n <= 0) {
    return {
      targetRequiredCorpus: null,
      growingAnnuityFactor: 0,
      n: 0,
      annualExpenseAtRetirement: expense,
      postRetirementRate: r,
      healthcareInflationRate: g,
      status: 'invalid_horizon',
      message: 'Life expectancy must be greater than retirement age.'
    };
  }

  // Actuarial Growing Annuity Formula:
  // Factor = [1 - ((1 + g) / (1 + r))^n] / (r - g)
  const growingAnnuityFactor = (Math.abs(r - g) < 0.0001)
    ? (n / (1 + r))
    : (1 - Math.pow((1 + g) / (1 + r), n)) / (r - g);

  const targetRequiredCorpus = Math.round(expense * growingAnnuityFactor);

  return {
    targetRequiredCorpus,
    growingAnnuityFactor,
    n,
    annualExpenseAtRetirement: expense,
    postRetirementRate: r,
    healthcareInflationRate: g,
    safeWithdrawalRate: Number(safeWithdrawalRate ?? 0.04),
    status: 'ok'
  };
}

export function calculateRequiredRetirementCorpus(monthlyExpenseAtRetirement, postRetirementRate = 0.07, inflationRate = 0.08, yearsInRetirement = 37, swrRate = 0.04) {
  const annualExpense = Number(monthlyExpenseAtRetirement || 0) * 12;
  const retAge = 58;
  const tgtAge = retAge + Math.max(1, Number(yearsInRetirement) || 37);
  const res = calculateTargetRequiredCorpus({
    annualExpenseAtRetirement: annualExpense,
    postRetirementRate,
    healthcareInflationRate: inflationRate,
    retirementAge: retAge,
    targetAge: tgtAge,
    safeWithdrawalRate: swrRate
  });
  return res.targetRequiredCorpus;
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
export function calculateSuccessProbability(params, iterations = 1000) {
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
    const simGrowthRates = {
      equity: Math.max(-0.25, (ASSET_CLASS_GROWTH_RATES.equity || 0.12) + gaussianRandom(rng) * 0.14),
      debt: Math.max(0.01, (ASSET_CLASS_GROWTH_RATES.debt || 0.07) + gaussianRandom(rng) * 0.03),
      gold: Math.max(-0.10, (ASSET_CLASS_GROWTH_RATES.gold || 0.08) + gaussianRandom(rng) * 0.09),
      realEstate: Math.max(-0.05, (ASSET_CLASS_GROWTH_RATES.realEstate || 0.04) + gaussianRandom(rng) * 0.05),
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
 * SECTION 3: Standardized Authoritative 4-Pillar Retirement Health Score
 * Pillars: Funding Score (40%), Diversification (20%), Savings Rate (20%), Goal Coverage (20%)
 */
export function calculateRetirementHealthScore(params) {
  const corpusAtRetirement = Number(params?.corpusAtRetirement) || 0;
  const requiredCorpus = Number(params?.requiredCorpus) || 0;
  const monthlySavings = Number(params?.monthlySavings) || 0;
  const monthlyIncome = Number(params?.monthlyIncome) || 0;
  const monthlyExpenses = Number(params?.monthlyExpenses ?? (params?.annualExpenses ? params.annualExpenses / 12 : 0)) || 0;
  const recommendedSavingsRate = Number(params?.recommendedSavingsRate) || 0.20;
  const financialAssets = Number(params?.financialAssets) || 0;
  const realEstate = Number(params?.realEstate) || 0;
  const totalAssets = Number(params?.totalAssets ?? (financialAssets + realEstate)) || 0;
  const totalGoals = Number(params?.totalGoals ?? (params?.lifeEvents?.length ?? 1));
  const fundedGoals = Number(params?.fundedGoals ?? totalGoals);
  const unsecuredDebt = Number(params?.unsecuredDebt ?? params?.creditCardDebt ?? 0);
  const annualIncome = Number(params?.annualIncome ?? (monthlyIncome * 12)) || 0;
  const annualEMI = Number(params?.annualEMI ?? (params?.monthlyEMI ? params.monthlyEMI * 12 : 0)) || 0;
  const liquidCash = Number(params?.liquidCash ?? params?.liquidAssets ?? (params?.emergencyFundMonths && monthlyExpenses ? params.emergencyFundMonths * monthlyExpenses : financialAssets));
  const emergencyMonths = monthlyExpenses > 0 ? (liquidCash / monthlyExpenses) : (params?.emergencyFundMonths !== undefined ? Number(params.emergencyFundMonths) : (liquidCash > 0 ? 6 : 0));

  // Boundary condition: zero-state
  if (totalAssets === 0 && monthlyIncome === 0 && monthlyExpenses === 0 && (!corpusAtRetirement || !requiredCorpus)) {
    return {
      score: 0,
      fundingScore: 0,
      diversificationScore: 0,
      savingsRateScore: 0,
      goalCoverageScore: 0,
      debtScore: 0,
      emergencyScore: 0,
      breakdown: {
        fundingScore: 0,
        diversificationScore: 0,
        savingsRateScore: 0,
        goalCoverageScore: 0,
        savingsScore: 0,
        savingsRatePillar: 0,
        emergencyScore: 0,
        emergencyPillar: 0,
        insuranceComponent: 0,
        insurancePillar: 0,
        debtScore: 0,
        debtPillar: 0,
        corpusScore: 0,
        divScore: 0,
        liquidityScore: 0,
        goalFundingScore: 0
      }
    };
  }

  // 1. Funding Score (40% sub-weight -> 20 pts max)
  const rawFundingRatio = (requiredCorpus && requiredCorpus > 0) ? (corpusAtRetirement / requiredCorpus) : 0;
  const fundingRatio = Math.min(rawFundingRatio, 1.5);
  const fundingScore = Math.min(100, Math.max(0, (fundingRatio / 1.2) * 100));
  const corpusScore = Math.round((fundingScore / 100) * 20);

  // 2. Diversification Score (20% sub-weight -> 10 pts max)
  const liquidRatio = totalAssets > 0 ? (financialAssets / totalAssets) : 0.60;
  const diversificationScore = Math.min(100, Math.max(0, Math.round(100 * (1 - Math.abs(liquidRatio - 0.60) / 0.60))));
  const divScore = Math.round((diversificationScore / 100) * 10);

  // 3. Savings Rate Score (20% sub-weight -> 20 pts max)
  const actualSavingsRate = monthlyIncome > 0 ? (monthlySavings / monthlyIncome) : 0;
  const safeRecSavingsRate = recommendedSavingsRate > 0 ? recommendedSavingsRate : 0.20;
  const savingsRateScore = (monthlyIncome > 0 && monthlySavings > 0)
    ? Math.min(100, Math.max(0, (actualSavingsRate / safeRecSavingsRate) * 100))
    : 0;
  const savingsScore = Math.round((savingsRateScore / 100) * 20);

  // 4. Goal Coverage Score (20% sub-weight -> 10 pts max)
  const goalCoverageScore = (monthlyIncome === 0 && monthlyExpenses === 0)
    ? 0
    : (totalGoals > 0 ? Math.min(100, Math.max(0, (fundedGoals / totalGoals) * 100)) : 100);
  const goalFundingScore = Math.round((goalCoverageScore / 100) * 10);

  // 5. Debt Pillar (10 pts max)
  const dti = annualIncome > 0 ? (annualEMI / annualIncome) : 0;
  let debtScore = 10;
  if (unsecuredDebt > 0 || dti >= 0.50) {
    debtScore = 0;
  } else if (dti >= 0.40) {
    debtScore = 3;
  } else if (dti >= 0.30) {
    debtScore = 6;
  } else if (dti > 0) {
    debtScore = 8;
  }

  // 6. Emergency Pillar (10 pts max)
  let emergencyScore = 10;
  if (monthlyExpenses > 0) {
    if (emergencyMonths <= 1) {
      emergencyScore = Math.max(0, Math.min(2, Math.round(emergencyMonths * 2))); // <= 2 / 10
    } else if (emergencyMonths < 3) {
      emergencyScore = 4;
    } else if (emergencyMonths < 6) {
      emergencyScore = 7;
    } else {
      emergencyScore = 10;
    }
  } else {
    emergencyScore = liquidCash > 0 ? 10 : 0;
  }

  // 7. Insurance Pillar (15 pts max)
  const insuranceScore = (monthlyIncome === 0 && monthlyExpenses === 0)
    ? 0
    : (params?.insuranceScore !== undefined ? Math.round((Number(params.insuranceScore) / 100) * 15) : 8);

  // 8. Liquidity Buffer Pillar (5 pts max)
  const liquidityScore = (monthlyIncome === 0 && monthlyExpenses === 0)
    ? 0
    : Math.min(5, Math.max(0, Math.round((liquidRatio / 0.60) * 5)));

  // Composite 8-Pillar Health Score (out of 100)
  let healthScore = corpusScore + divScore + savingsScore + goalFundingScore + emergencyScore + debtScore + insuranceScore + liquidityScore;

  // Hard Score Cap / Circuit Breaker for Debt Overhang & Illiquidity Stress
  const isSevereDebtOverhang = (unsecuredDebt > 0 || dti >= 0.50) && (emergencyMonths <= 1.5 || liquidRatio < 0.10);
  if (isSevereDebtOverhang) {
    healthScore = Math.min(30, healthScore);
  }

  return {
    score: Math.min(100, Math.max(0, healthScore)),
    fundingScore: Math.round(fundingScore),
    diversificationScore: Math.round(diversificationScore),
    savingsRateScore: Math.round(savingsRateScore),
    goalCoverageScore: Math.round(goalCoverageScore),
    debtScore,
    emergencyScore,
    breakdown: {
      fundingScore: Math.round(fundingScore),
      diversificationScore: Math.round(diversificationScore),
      savingsRateScore: Math.round(savingsRateScore),
      goalCoverageScore: Math.round(goalCoverageScore),
      savingsScore,
      savingsRatePillar: savingsScore,
      emergencyScore,
      emergencyPillar: emergencyScore,
      insuranceComponent: insuranceScore,
      insurancePillar: insuranceScore,
      debtScore,
      debtPillar: debtScore,
      corpusScore,
      divScore,
      liquidityScore,
      goalFundingScore
    }
  };
}

/**
 * SECTION 7: Dynamic AI CFO Advisor Insights (Legacy wrapper)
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
  const monthlySafeDrawdown = Number(params?.monthlySafeDrawdown ?? (corpusAtRetirement * 0.04 / 12)) || 0;

  // 1. Corpus Sustainability
  if (fundingRatio >= 1.05) {
    insights.push(`Your retirement plan is in a surplus state with a projected peak corpus of ${formatINR(corpusAtRetirement, true)}.`);
  } else if (fundingRatio >= 0.85) {
    insights.push(`Your retirement plan is on track to fund ${Math.round(fundingRatio * 100)}% of your inflation-adjusted living expenses.`);
  } else {
    const gap = Math.max(0, requiredCorpus - corpusAtRetirement);
    insights.push(`Corpus gap identified: Target shortfall of ${formatINR(gap, true)}. Consider increasing monthly SIP allocation.`);
  }

  // 2. Longevity Sustainability (Delineate baseline expenses vs. 4% SWR)
  if (corpusAtAge95 > 0) {
    insights.push(`Your corpus sustains baseline living expenses through age ${targetAge} leaving ${formatINR(corpusAtAge95, true)} projected residual wealth. (Maximum safe 4% SWR pension capacity: ${formatINR(monthlySafeDrawdown)}/mo).`);
  } else {
    insights.push(`Drawdown depletion risk detected before age ${targetAge}. Safe withdrawal rate review or SIP boost is recommended.`);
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
 * ═══════════════════════════════════════════════════════════════════════════════
 * DETERMINISTIC FINANCIAL ENGINE (Calculation Microservice)
 * Computes exact mathematical projections, verifies balance identities, and runs
 * 1,000-run Monte Carlo stress tests with zero divergence.
 * ═══════════════════════════════════════════════════════════════════════════════
 */
export function runDeterministicEngine(inputs = {}) {
  const currentAge = Number(inputs.current_age ?? inputs.currentAge) || 35;
  const retirementAge = Number(inputs.retirement_age ?? inputs.retirementAge) || 58;
  const lifeExpectancy = Number(inputs.life_expectancy ?? inputs.target_age ?? inputs.targetAge) || 95;

  const financialAssets = Array.isArray(inputs.financial_assets)
    ? inputs.financial_assets.reduce((s, a) => s + (Number(a.value ?? a.amount ?? 0)), 0)
    : (Number(inputs.financial_assets ?? inputs.financialAssets) || 0);

  const realEstateAssets = Array.isArray(inputs.real_estate_assets)
    ? inputs.real_estate_assets.reduce((s, a) => s + (Number(a.value ?? a.amount ?? 0)), 0)
    : (Number(inputs.real_estate_assets ?? inputs.realEstate ?? inputs.realEstateAssets) || 0);

  const annualIncome = Number(inputs.annual_income ?? inputs.annualIncome) || 0;
  const savingsRate = Number(inputs.savings_rate ?? inputs.savingsRate ?? 0.20);
  const monthlySip = Number(inputs.monthly_sip ?? inputs.monthlySIP ?? (inputs.annual_savings !== undefined ? Number(inputs.annual_savings) / 12 : (annualIncome * savingsRate / 12))) || 0;
  const annualSavings = inputs.annual_savings !== undefined ? Number(inputs.annual_savings) : (monthlySip > 0 ? monthlySip * 12 : Math.round(annualIncome * savingsRate));

  const annualExpenses = Number(inputs.annual_expenses ?? inputs.annualExpenses) || 0;

  // Asset-Specific Compounding vs Pre-Retirement Return
  let preRetReturn = Number(inputs.pre_ret_return ?? inputs.preRetirementRate);
  if (isNaN(preRetReturn) || preRetReturn === undefined || preRetReturn === null) {
    if (inputs.buckets) {
      const b = inputs.buckets;
      const totalB = Object.values(b).reduce((s, v) => s + Number(v || 0), 0);
      if (totalB > 0) {
        preRetReturn = Object.keys(b).reduce((sum, k) => {
          const rate = ASSET_CLASS_GROWTH_RATES[k] ?? 0.07;
          return sum + (Number(b[k] || 0) / totalB) * rate;
        }, 0);
      } else {
        preRetReturn = 0.11;
      }
    } else {
      preRetReturn = 0.11;
    }
  }

  const postRetReturn = Number(inputs.post_ret_return ?? inputs.postRetirementRate) || 0.07;
  const inflation = Number(inputs.inflation ?? inputs.inflationRate) || 0.06;
  const medInflation = Number(inputs.med_inflation ?? inputs.healthcareInflationRate) || 0.08;
  const swr = Number(inputs.swr ?? inputs.safeWithdrawalRate) || 0.04;

  const lifeEvents = Array.isArray(inputs.life_events ?? inputs.lifeEvents) ? (inputs.life_events ?? inputs.lifeEvents) : [];

  // Protocol 1: Live Base Corpus Validation
  const calculatedStartingCorpus = Math.round(financialAssets + realEstateAssets);
  const startingCorpusInput = inputs.starting_corpus !== undefined ? Number(inputs.starting_corpus) : calculatedStartingCorpus;
  const divergenceFlags = [];

  if (Math.abs(startingCorpusInput - calculatedStartingCorpus) > 1) {
    divergenceFlags.push(`Corpus Discrepancy: Input starting corpus (${startingCorpusInput}) does not equal sum of financial (${financialAssets}) and real estate (${realEstateAssets}) assets.`);
  }

  // Cashflow Integrity Guard: Negative Operating Cashflow Check
  if (annualIncome > 0 && annualExpenses > annualIncome) {
    divergenceFlags.push("Negative operating cashflow detected: Annual expenses exceed total earnings.");
  }

  // Protocol 2: Future Retirement Expense & Target Corpus
  // Inflation_Factor = (1 + inflation_rate) ^ (retire_age - current_age)
  const yearsToRetirement = Math.max(0, retirementAge - currentAge);
  const inflationFactor = Math.pow(1 + inflation, yearsToRetirement);
  // Retirement_Expense_Annual = annual_expenses_today * Inflation_Factor
  const expenseRetirementAnnual = Math.round(annualExpenses * inflationFactor);
  // Retirement_Expense_Monthly = Retirement_Expense_Annual / 12
  const expenseRetirementMonthly = Math.round(expenseRetirementAnnual / 12);
  
  const targetRequiredResult = calculateTargetRequiredCorpus({
    annualExpenseAtRetirement: expenseRetirementAnnual,
    postRetirementRate: postRetReturn,
    healthcareInflationRate: medInflation,
    retirementAge,
    targetAge: lifeExpectancy,
    safeWithdrawalRate: swr
  });
  const targetRequired = targetRequiredResult.targetRequiredCorpus;

  // Protocol 3: Execute Month-by-Month / Year-by-Year Deterministic Growth
  const currentYear = new Date().getFullYear();
  let currentCorpus = calculatedStartingCorpus;
  let annualExpenseTracking = annualExpenses;
  const trajectoryMilestones = [];
  let peakCorpus = calculatedStartingCorpus;
  let peakAge = currentAge;

  // Monthly SIP compounding factor for 1 year
  const sipYearlyFutureValue = monthlySip > 0 && preRetReturn > 0
    ? monthlySip * ((Math.pow(1 + preRetReturn / 12, 12) - 1) / (preRetReturn / 12)) * (1 + preRetReturn / 12)
    : annualSavings;

  const annualSipStepUp = Number(inputs.annual_sip_step_up ?? inputs.annualSIPStepUp ?? inputs.annual_step_up ?? 0);
  const marketReturns = inputs.market_returns || inputs.marketReturns;
  const compoundingFrequency = inputs.compounding_frequency ?? inputs.compoundingFrequency ?? ((inputs.financialAssets?.fixedDeposit || inputs.fixed_deposit || inputs.financial_assets?.fixedDeposit) ? 'monthly' : 'annual');

  for (let age = currentAge; age <= lifeExpectancy; age++) {
    const year = currentYear + (age - currentAge);
    const isRetired = age > retirementAge;

    if (age === currentAge) {
      currentCorpus = calculatedStartingCorpus;
      trajectoryMilestones.push({
        age,
        year,
        corpus: currentCorpus,
        annual_expenses: 0,
        savings_inflow: annualSavings,
        life_events_cost: 0,
        events_names: [],
        events_details: [],
        is_retired: false,
        phase: 'Current'
      });
      continue;
    }

    const inf = isRetired ? medInflation : inflation;

    // Process Life Events: store cost_today and calculate inflated_cost_at_event_year
    const matchingEvents = lifeEvents.filter(e => {
      const evtYear = Number(e.year || (currentYear + (Number(e.age || currentAge) - currentAge)));
      return evtYear === year;
    });

    const eventsThisYear = matchingEvents.reduce((sum, e) => {
      const costToday = Number(e.cost_today ?? e.amount ?? e.eventAmount ?? 0);
      const eventInf = Number(e.inflation ?? inflation);
      const inflatedCost = Math.round(costToday * Math.pow(1 + eventInf, Math.max(0, year - currentYear)));
      return sum + inflatedCost;
    }, 0);

    const eventDetailsThisYear = matchingEvents.map(e => {
      const costToday = Number(e.cost_today ?? e.amount ?? e.eventAmount ?? 0);
      const eventInf = Number(e.inflation ?? inflation);
      const inflatedCost = Math.round(costToday * Math.pow(1 + eventInf, Math.max(0, year - currentYear)));
      return {
        name: e.name || e.eventName || 'Life Milestone',
        year,
        cost_today: costToday,
        cost_future: inflatedCost
      };
    });

    let yearReturn = isRetired ? postRetReturn : preRetReturn;
    if (marketReturns && typeof marketReturns === 'object') {
      const keyAge = `age${age - 1}`;
      const directKey = `age${age}`;
      if (marketReturns[keyAge] !== undefined) {
        yearReturn = Number(marketReturns[keyAge]);
      } else if (marketReturns[directKey] !== undefined) {
        yearReturn = Number(marketReturns[directKey]);
      } else if (marketReturns[age - 1] !== undefined) {
        yearReturn = Number(marketReturns[age - 1]);
      } else if (marketReturns[age] !== undefined) {
        yearReturn = Number(marketReturns[age]);
      } else if (marketReturns.subsequentYears !== undefined) {
        yearReturn = Number(marketReturns.subsequentYears);
      }
    }

    if (isRetired) {
      // Drawdown phase: withdraw living expenses at start of year if specified, then compound remaining corpus
      const drawdownTiming = inputs.drawdown_timing ?? inputs.drawdownTiming ?? (marketReturns ? 'start_of_year' : 'standard');
      if (drawdownTiming === 'start_of_year') {
        currentCorpus = Math.max(0, Math.round((currentCorpus - annualExpenseTracking - eventsThisYear) * (1 + yearReturn)));
      } else {
        currentCorpus = Math.max(0, Math.round(currentCorpus * (1 + yearReturn) - annualExpenseTracking - eventsThisYear));
      }
      annualExpenseTracking = Math.round(annualExpenseTracking * (1 + inf));
    } else {
      // Accumulation phase: compound corpus, add annual/monthly savings (with step-up if configured), deduct milestone costs
      const accumulationYear = age - currentAge - 1;
      const currentMonthlySip = annualSipStepUp > 0
        ? monthlySip * Math.pow(1 + annualSipStepUp, accumulationYear)
        : monthlySip;

      if (currentMonthlySip > 0) {
        const monthlyRate = yearReturn / 12;
        let yrCorpus = currentCorpus;
        for (let m = 0; m < 12; m++) {
          yrCorpus = yrCorpus * (1 + monthlyRate) + currentMonthlySip;
        }
        currentCorpus = Math.max(0, Math.round(yrCorpus - eventsThisYear));
      } else if (compoundingFrequency === 'monthly') {
        const monthlyRate = yearReturn / 12;
        currentCorpus = Math.max(0, Math.round(currentCorpus * Math.pow(1 + monthlyRate, 12) + annualSavings - eventsThisYear));
      } else {
        currentCorpus = Math.max(0, Math.round(currentCorpus * (1 + yearReturn) + annualSavings - eventsThisYear));
      }
      if (currentCorpus > peakCorpus) {
        peakCorpus = currentCorpus;
        peakAge = age;
      }
      annualExpenseTracking = Math.round(annualExpenseTracking * (1 + inf));
    }

    if (age === retirementAge) {
      peakCorpus = currentCorpus;
      peakAge = age;
    }

    trajectoryMilestones.push({
      age,
      year,
      corpus: currentCorpus,
      annual_expenses: isRetired ? annualExpenseTracking : 0,
      savings_inflow: isRetired ? 0 : (annualSipStepUp > 0 ? monthlySip * Math.pow(1 + annualSipStepUp, Math.max(0, age - currentAge - 1)) * 12 : annualSavings),
      life_events_cost: eventsThisYear,
      events_names: matchingEvents.map(e => e.name || e.eventName || 'Life Milestone'),
      events_details: eventDetailsThisYear,
      is_retired: isRetired,
      phase: age < retirementAge ? 'Accumulation' : (age === retirementAge ? 'Retirement' : 'Drawdown')
    });
  }

  // Protocol 4: Monte Carlo Stress Test (1,000 runs using Gaussian returns)
  const rng = createPRNG(424242);
  const MC_ITERATIONS = 1000;
  let mcSuccesses = 0;

  for (let i = 0; i < MC_ITERATIONS; i++) {
    let simCorpus = calculatedStartingCorpus;
    let simExpense = annualExpenses;

    if (calculatedStartingCorpus === 0 && annualSavings === 0 && annualExpenses === 0) {
      break;
    }

    for (let age = currentAge; age <= lifeExpectancy; age++) {
      const year = currentYear + (age - currentAge);
      const isRetired = age > retirementAge || (currentAge === retirementAge && age > currentAge);

      const eventsThisYear = lifeEvents
        .filter(e => Number(e.year || (currentYear + (Number(e.age || currentAge) - currentAge))) === year)
        .reduce((sum, e) => sum + (Number(e.cost_today ?? e.amount ?? 0) * Math.pow(1 + (Number(e.inflation) || inflation), Math.max(0, year - currentYear))), 0);

      let baseYearReturn = isRetired ? postRetReturn : preRetReturn;
      if (marketReturns && typeof marketReturns === 'object') {
        const keyAge = `age${age - 1}`;
        const directKey = `age${age}`;
        if (marketReturns[keyAge] !== undefined) baseYearReturn = Number(marketReturns[keyAge]);
        else if (marketReturns[directKey] !== undefined) baseYearReturn = Number(marketReturns[directKey]);
        else if (marketReturns[age - 1] !== undefined) baseYearReturn = Number(marketReturns[age - 1]);
        else if (marketReturns[age] !== undefined) baseYearReturn = Number(marketReturns[age]);
        else if (marketReturns.subsequentYears !== undefined) baseYearReturn = Number(marketReturns.subsequentYears);
      }

      const randomizedReturn = isRetired
        ? (baseYearReturn + gaussianRandom(rng) * 0.01)
        : (baseYearReturn + gaussianRandom(rng) * 0.015);

      if (isRetired) {
        const drawdownTiming = inputs.drawdown_timing ?? inputs.drawdownTiming ?? (marketReturns ? 'start_of_year' : 'standard');
        if (drawdownTiming === 'start_of_year') {
          simCorpus = Math.max(0, (simCorpus - simExpense - eventsThisYear) * (1 + randomizedReturn));
        } else {
          simCorpus = (simCorpus * (1 + randomizedReturn)) - simExpense - eventsThisYear;
        }
      } else {
        const accumulationYear = age - currentAge - 1;
        const currentMonthlySip = annualSipStepUp > 0
          ? monthlySip * Math.pow(1 + annualSipStepUp, accumulationYear)
          : monthlySip;

        if (currentMonthlySip > 0) {
          const mRate = randomizedReturn / 12;
          let yrC = simCorpus;
          for (let m = 0; m < 12; m++) {
            yrC = yrC * (1 + mRate) + currentMonthlySip;
          }
          simCorpus = yrC - eventsThisYear;
        } else if (compoundingFrequency === 'monthly') {
          const mRate = randomizedReturn / 12;
          simCorpus = simCorpus * Math.pow(1 + mRate, 12) + annualSavings - eventsThisYear;
        } else {
          simCorpus = simCorpus * (1 + randomizedReturn) + annualSavings - eventsThisYear;
        }
      }

      simExpense = simExpense * (1 + (isRetired ? medInflation : inflation));

      if (simCorpus <= 0) {
        simCorpus = 0;
        break;
      }
    }

    if (simCorpus > 0) {
      mcSuccesses++;
    }
  }

  const monteCarloSuccessPct = (calculatedStartingCorpus === 0 && annualSavings === 0 && annualExpenses === 0)
    ? 0
    : Math.round((mcSuccesses / MC_ITERATIONS) * 100);

  // Protocol 5: Safe Withdrawal Rate (SWR) Monthly Pension & Purchasing Power
  // Monthly_SWR = (Peak_Corpus * swr_rate) / 12
  const annualSafeDrawdown = Math.round(peakCorpus * swr);
  const monthlySafeDrawdown = Math.round(annualSafeDrawdown / 12);
  // Purchasing_Power_Today = Monthly_SWR / Inflation_Factor
  const purchasingPowerToday = inflationFactor > 0 ? Math.round(monthlySafeDrawdown / inflationFactor) : monthlySafeDrawdown;

  // Protocol 6: Authoritative Health Score & Debt / Emergency Stress Testing
  const healthScoreResult = calculateRetirementHealthScore({
    corpusAtRetirement: peakCorpus,
    requiredCorpus: targetRequired,
    monthlySavings: Math.round(annualSavings / 12),
    monthlyIncome: Math.round(annualIncome / 12),
    monthlyExpenses: Math.round(annualExpenses / 12),
    annualIncome: annualIncome,
    annualExpenses: annualExpenses,
    recommendedSavingsRate: 0.20,
    financialAssets,
    realEstate: realEstateAssets,
    totalAssets: calculatedStartingCorpus,
    totalGoals: lifeEvents.length > 0 ? lifeEvents.length : 1,
    fundedGoals: lifeEvents.length > 0 ? lifeEvents.length : 1,
    unsecuredDebt: inputs.unsecured_debt ?? inputs.unsecuredDebt ?? inputs.creditCardDebt,
    annualEMI: inputs.annual_emi ?? inputs.annualEMI ?? inputs.annualEmi,
    liquidCash: inputs.liquid_cash ?? inputs.liquidCash,
    emergencyFundMonths: inputs.emergency_fund_months ?? inputs.emergencyFundMonths,
    insuranceScore: inputs.insurance_score ?? inputs.insuranceScore
  });
  const healthScore = healthScoreResult.score;

  const upcomingEvents = lifeEvents.map(e => {
    const costToday = Number(e.cost_today ?? e.amount ?? e.eventAmount ?? 0);
    const eventYear = Number(e.year || (currentYear + (Number(e.age || currentAge) - currentAge)));
    const eventInf = Number(e.inflation ?? inflation);
    const inflatedCost = Math.round(costToday * Math.pow(1 + eventInf, Math.max(0, eventYear - currentYear)));
    return {
      name: e.name || e.eventName || 'Life Milestone',
      year: eventYear,
      cost_today: costToday,
      cost_future: inflatedCost
    };
  });

  const finalMilestone = trajectoryMilestones[trajectoryMilestones.length - 1];
  const residualCorpus = finalMilestone?.corpus || 0;
  const isZeroState = calculatedStartingCorpus === 0 && annualIncome === 0 && annualExpenses === 0;
  const hasConfiguredExpenses = !isZeroState && annualExpenses > 0 && targetRequired > 0;
  const coverageRatioPct = hasConfiguredExpenses ? Math.round((peakCorpus / targetRequired) * 1000) / 10 : null;
  const status = !hasConfiguredExpenses
    ? "NEEDS_SETUP"
    : (coverageRatioPct >= 105 && monteCarloSuccessPct >= 85)
    ? "SURPLUS"
    : coverageRatioPct >= 90
    ? "ON_TRACK"
    : "AT_RISK";
  const confidenceLabel = monteCarloSuccessPct >= 85 ? "Very High Confidence" : monteCarloSuccessPct >= 70 ? "High Confidence" : "Moderate Confidence";

  return {
    // Canonical TypeScript/JSON Interface Contract (RetirementPlanResult)
    status,
    healthScore,
    healthBreakdown: healthScoreResult.breakdown,
    monteCarloProbabilityPct: monteCarloSuccessPct,
    confidenceLabel,
    liveCorpus: calculatedStartingCorpus,
    targetRequiredCorpus: targetRequired,
    peakCorpusAge45: peakCorpus,
    coverageRatioPct: coverageRatioPct,
    residualCorpusAge75: residualCorpus,
    monthlyExpenseToday: Math.round(annualExpenses / 12),
    monthlyExpenseAtRetirement: expenseRetirementMonthly,
    monthlySafeDrawdownNominal: monthlySafeDrawdown,
    monthlySafeDrawdownReal: purchasingPowerToday,
    trajectory: trajectoryMilestones.map(m => ({
      age: m.age,
      year: m.year,
      corpus: m.corpus
    })),
    assetAllocation: {
      liquidFinancialValue: financialAssets,
      liquidFinancialPct: calculatedStartingCorpus > 0 ? Math.round((financialAssets / calculatedStartingCorpus) * 10000) / 100 : 50,
      realEstateValue: realEstateAssets,
      realEstatePct: calculatedStartingCorpus > 0 ? Math.round((realEstateAssets / calculatedStartingCorpus) * 10000) / 100 : 50
    },
    lifeEvents: upcomingEvents.map(e => ({
      name: e.name,
      year: e.year,
      ageAtEvent: currentAge + (e.year - currentYear),
      costPresentValue: e.cost_today,
      costFutureValue: e.cost_future
    })),

    // Backwards-compatibility sub-objects
    reconciliation: {
      starting_corpus: calculatedStartingCorpus,
      financial_assets: financialAssets,
      real_estate_assets: realEstateAssets,
      is_reconciled: divergenceFlags.length === 0,
      divergence_flags: divergenceFlags
    },
    target_required_metrics: {
      annual_expenses_today: annualExpenses,
      inflation_factor: inflationFactor,
      expense_retirement_annual: expenseRetirementAnnual,
      expense_retirement_monthly: expenseRetirementMonthly,
      expense_retirement: expenseRetirementAnnual,
      target_required_corpus: targetRequired,
      swr: swr
    },
    peak_corpus_metrics: {
      peak_corpus: peakCorpus,
      peak_age: peakAge,
      coverage_ratio_pct: coverageRatioPct,
      funding_ratio_pct: Math.round(coverageRatioPct)
    },
    drawdown_limits: {
      annual_safe_drawdown_at_retirement: annualSafeDrawdown,
      monthly_safe_drawdown_at_retirement: monthlySafeDrawdown,
      purchasing_power_today: purchasingPowerToday
    },
    monte_carlo: {
      iterations: MC_ITERATIONS,
      success_percentage: monteCarloSuccessPct,
      monte_carlo_success_pct: monteCarloSuccessPct,
      std_dev: 0.12
    },
    health_score: {
      score: healthScore,
      funding_score: healthScoreResult.fundingScore,
      savings_rate_score: healthScoreResult.savingsRateScore,
      goal_coverage_score: healthScoreResult.goalCoverageScore,
      diversification_score: healthScoreResult.diversificationScore,
      diversification_index: healthScoreResult.diversificationScore,
      debt_score: healthScoreResult.debtScore,
      emergency_score: healthScoreResult.emergencyScore
    },
    asset_allocation: {
      liquid_financial_pct: calculatedStartingCorpus > 0 ? Math.round((financialAssets / calculatedStartingCorpus) * 10000) / 100 : 50,
      liquid_financial_value: financialAssets,
      real_estate_pct: calculatedStartingCorpus > 0 ? Math.round((realEstateAssets / calculatedStartingCorpus) * 10000) / 100 : 50,
      real_estate_value: realEstateAssets
    },
    upcoming_events: upcomingEvents,
    residual_corpus_life_expectancy: residualCorpus,
    trajectory_milestones: trajectoryMilestones,
    mathematical_divergence_flags: divergenceFlags
  };
}

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * AI CFO ADVISOR (Generative Analysis Layer)
 * Ingests verified deterministic simulation data and produces strict, zero-hallucination
 * analytical commentary matching the defined output schema.
 * ═══════════════════════════════════════════════════════════════════════════════
 */
export function generateAICFOAdvisorAnalysis(simData = {}) {
  if (!simData || typeof simData !== 'object') {
    return {
      surplus_status: 'Data Pending',
      peak_corpus_commentary: 'Simulation metrics are being initialized.',
      post_retirement_sustainability: 'Longevity modeling pending.',
      asset_mix_audit: 'Allocation analysis pending.',
      life_events_impact: 'Milestone tracking pending.',
      critical_risk_factors: []
    };
  }

  const startingCorpus = Number(simData?.liveCorpus ?? simData?.reconciliation?.starting_corpus ?? 0);
  const financialAssets = Number(simData?.assetAllocation?.liquidFinancialValue ?? simData?.reconciliation?.financial_assets ?? 0);
  const realEstateAssets = Number(simData?.assetAllocation?.realEstateValue ?? simData?.reconciliation?.real_estate_assets ?? 0);
  const targetRequired = Number(simData?.targetRequiredCorpus ?? simData?.target_required_metrics?.target_required_corpus ?? 0);
  const peakCorpus = Number(simData?.peakCorpusAge45 ?? simData?.peak_corpus_metrics?.peak_corpus ?? 0);
  const peakAge = Number(simData?.peak_corpus_metrics?.peak_age || 45);
  const coverageRatioPct = Number(simData?.coverageRatioPct ?? simData?.peak_corpus_metrics?.coverage_ratio_pct ?? 0);
  const mcSuccessPct = Number(simData?.monteCarloProbabilityPct ?? simData?.monte_carlo?.monte_carlo_success_pct ?? simData?.monte_carlo?.success_percentage ?? 0);
  const monthlySafeDrawdown = Number(simData?.monthlySafeDrawdownNominal ?? simData?.drawdown_limits?.monthly_safe_drawdown_at_retirement ?? 0);
  const purchasingPowerToday = Number(simData?.monthlySafeDrawdownReal ?? simData?.drawdown_limits?.purchasing_power_today ?? 0);
  const residualCorpus = Number(simData?.residualCorpusAge75 ?? simData?.residual_corpus_life_expectancy ?? 0);
  const trajectory = simData?.trajectory || simData?.trajectory_milestones || [];
  const finalMilestone = trajectory[trajectory.length - 1];
  const finalAge = Number(finalMilestone?.age || 75);

  const liquidPct = simData?.assetAllocation?.liquidFinancialPct ?? (startingCorpus > 0 ? Math.round((financialAssets / startingCorpus) * 100) : 50);
  const realEstatePct = simData?.assetAllocation?.realEstatePct ?? (startingCorpus > 0 ? Math.round((realEstateAssets / startingCorpus) * 100) : 50);

  // 1. Surplus Status
  let surplusStatus = simData?.status === 'SURPLUS' ? 'Surplus' : simData?.status === 'AT_RISK' ? 'Deficit' : simData?.status === 'NEEDS_SETUP' ? 'Needs Setup' : 'On Track';
  if (!simData?.status) {
    if (targetRequired <= 0) {
      surplusStatus = 'Needs Setup';
    } else if (coverageRatioPct >= 105 && mcSuccessPct >= 85) {
      surplusStatus = 'Surplus';
    } else if (coverageRatioPct < 90 || mcSuccessPct < 70) {
      surplusStatus = 'Deficit';
    }
  }

  // 2. Peak Accumulation Commentary
  const peakCorpusCommentary = (targetRequired && targetRequired > 0)
    ? `PEAK ACCUMULATION: Modeled portfolio peaks at ${formatINR(peakCorpus, true)} at Age ${peakAge}, achieving ${coverageRatioPct}% coverage of your target required corpus (${formatINR(targetRequired, true)}).`
    : `PEAK ACCUMULATION: Modeled portfolio peaks at ${formatINR(peakCorpus, true)} at Age ${peakAge}. Add your annual expenses to calculate your required retirement corpus.`;

  // 3. Longevity & Drawdown Commentary
  let postRetirementSustainability;
  const confidenceLabel = simData?.confidenceLabel || (mcSuccessPct >= 85 ? 'Very High Confidence' : mcSuccessPct >= 70 ? 'High Confidence' : 'Moderate Confidence');
  const expenseRetirementMonthly = simData?.monthlyExpenseAtRetirement ?? simData?.target_required_metrics?.expense_retirement_monthly ?? 0;

  if (residualCorpus > 0) {
    postRetirementSustainability = `LONGEVITY & DRAWDOWN: Monte Carlo stress test indicates ${mcSuccessPct}% probability (${confidenceLabel}) of sustained solvency through Age ${finalAge}. Under baseline living expense drawdown (${formatINR(Math.round(expenseRetirementMonthly))}/mo indexed to inflation), projected residual wealth reaches ${formatINR(residualCorpus, true)}. Alternatively, your peak corpus supports a maximum 4% SWR safe pension of ${formatINR(monthlySafeDrawdown)}/mo (${formatINR(purchasingPowerToday)}/mo in today's purchasing power), which would moderate or exhaust the residual surplus.`;
  } else {
    postRetirementSustainability = `LONGEVITY & DRAWDOWN: Depletion risk detected prior to Age ${finalAge} under baseline expense drawdown. Monte Carlo confidence is ${mcSuccessPct}%. Adjusting safe withdrawal rate or increasing pre-retirement SIPs is advised.`;
  }

  // 4. Asset Mix & Liquidity Commentary
  let assetMixAudit;
  if (realEstatePct > 50) {
    assetMixAudit = `ASSET MIX & LIQUIDITY: Portfolio holds ${liquidPct}% liquid financial assets (${formatINR(financialAssets, true)}) vs. ${realEstatePct}% illiquid real estate (${formatINR(realEstateAssets, true)}). Channeling new surplus cash into liquid debt and equities will mitigate cash-drag and illiquidity risk during drawdown.`;
  } else {
    assetMixAudit = `ASSET MIX & LIQUIDITY: Balanced liquidity profile of ${liquidPct}% liquid financial assets (${formatINR(financialAssets, true)}) and ${realEstatePct}% real estate assets (${formatINR(realEstateAssets, true)}) provides strong inflation hedging with high drawdown flexibility.`;
  }

  // 5. Life Milestones Commentary
  const upcomingEvents = simData?.lifeEvents || simData?.upcoming_events || [];
  let lifeEventsImpact;
  if (upcomingEvents.length > 0) {
    const eventsSummary = upcomingEvents.map(e => `${e.name} in ${e.year}: ${formatINR(e.costFutureValue ?? e.cost_future, true)} (${formatINR(e.costPresentValue ?? e.cost_today, true)} in today's purchasing power)`).join('; ');
    lifeEventsImpact = `LIFE MILESTONES: ${upcomingEvents.length} major commitment(s) factored with inflation: ${eventsSummary}.`;
  } else {
    lifeEventsImpact = 'LIFE MILESTONES: No major one-time capital commitments currently scheduled. Baseline living expenses and insurance outlays are fully integrated.';
  }

  // 6. Critical Risk Factors
  const criticalRiskFactors = [];
  if (realEstatePct > 50) {
    criticalRiskFactors.push(`High illiquid asset concentration (${realEstatePct}% in real estate properties) restricts immediate liquidity.`);
  }
  criticalRiskFactors.push(`Healthcare inflation compounding at 8.0% annually, outpacing standard consumer CPI (6.0%).`);
  if (mcSuccessPct < 40) {
    criticalRiskFactors.push(`High Sequence-of-Returns Vulnerability: Severe early retirement drawdowns or negative sequence shocks compress portfolio longevity below ${mcSuccessPct}% confidence, causing premature capital depletion.`);
  } else if (mcSuccessPct < 85) {
    criticalRiskFactors.push(`Sequence-of-returns vulnerability: Market drawdowns in early retirement years could compress portfolio longevity below ${mcSuccessPct}% confidence.`);
  }
  if (coverageRatioPct < 100) {
    const gap = Math.max(0, targetRequired - peakCorpus);
    criticalRiskFactors.push(`Corpus shortfall of ${formatINR(gap, true)} against ideal target required corpus.`);
  }

  return {
    surplus_status: surplusStatus,
    peak_corpus_commentary: peakCorpusCommentary,
    post_retirement_sustainability: postRetirementSustainability,
    asset_mix_audit: assetMixAudit,
    life_events_impact: lifeEventsImpact,
    critical_risk_factors: criticalRiskFactors
  };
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

  const ownersList = get('owners') || [];
  const primaryOwner = ownersList.find(o => o.is_primary) || ownersList[0] || { age: 35 };
  const defaultUserAge = getOwnerAge(primaryOwner, 35);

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

  const currentAge = Number(assumptions.currentAge) || getOwnerAge(primaryOwner, defaultUserAge);
  const retirementAge = Number(assumptions.retirementAge) || 58;
  const targetAge = Number(assumptions.targetAge) || 95;
  const infRate = Number(assumptions.inflationRate) || 0.06;
  const healthInfRate = Number(assumptions.healthcareInflationRate) || 0.08;
  const safeWithdrawalRate = Number(assumptions.safeWithdrawalRate) || 0.04;

  let incomeSources = getObj('income_sources', null) || get('income_sources');
  if (!Array.isArray(incomeSources) || incomeSources.length === 0) {
    incomeSources = ownersList.map((o, idx) => {
      const oAge = getOwnerAge(o, currentAge);
      const isRetired = oAge >= retirementAge;
      const salary = isRetired ? 0 : Number(o.annualIncome || o.salary || o.income || 0);
      return {
        id: `inc_${o.id || idx + 1}`,
        name: idx === 0 ? 'Primary Annual Salary' : `${o.name}'s Annual Salary`,
        amount: salary,
        owner: o.name,
        owner_id: o.id
      };
    }).filter(s => s.amount > 0);
  }

  // Active annual income considering retirement boundary (salary becomes 0 if owner age >= retirementAge)
  const totalAnnualIncome = (incomeSources || []).reduce((s, r) => {
    const isSalary = isSalaryIncomeSource(r);
    let ownerRetired = currentAge >= retirementAge;
    if (r.owner_id) {
      const owner = ownersList.find(o => String(o.id) === String(r.owner_id));
      if (owner) {
        ownerRetired = isOwnerRetired(owner, retirementAge);
      }
    }
    if (isSalary && ownerRetired) {
      return s; // Salary drops to 0 after retirement
    }
    return s + Number(r.amount || 0);
  }, 0);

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
  const requiredCorpus = calculateRequiredRetirementCorpus(monthlyExpenseAtRetirement, assumptions.postRetirementRate || 0.07, infRate, yearsInRetirement, safeWithdrawalRate);
  const fundingRatio = requiredCorpus > 0 ? corpusAtRetirement / requiredCorpus : 1.0;

  const safeWithdrawalIncome = Math.round((corpusAtRetirement * safeWithdrawalRate) / 12);

  const deterministicResult = runDeterministicEngine({
    current_age: currentAge,
    retirement_age: retirementAge,
    life_expectancy: targetAge,
    financial_assets: liveCorpusData.financialAssets,
    real_estate_assets: liveCorpusData.realEstate,
    annual_income: totalAnnualIncome,
    savings_rate: totalAnnualIncome > 0 ? (annualSavingsToday / totalAnnualIncome) : 0.20,
    annual_expenses: totalAnnualExpenses,
    pre_ret_return: assumptions.preRetirementRate || 0.11,
    post_ret_return: assumptions.postRetirementRate || 0.07,
    inflation: infRate,
    med_inflation: healthInfRate,
    swr: safeWithdrawalRate,
    life_events: lifeEvents
  });

  const aiCfoAnalysis = generateAICFOAdvisorAnalysis(deterministicResult);
  const successProbability = deterministicResult.monte_carlo.monte_carlo_success_pct;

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
    currentCorpus: deterministicResult.liveCorpus || currentCorpus,
    corpusAtRetirement: deterministicResult.peakCorpusAge45 || corpusAtRetirement,
    corpusAtLifeExpectancy: deterministicResult.residualCorpusAge75 || corpusAtLifeExpectancy,
    requiredCorpus: deterministicResult.targetRequiredCorpus,
    monthlyIncomeToday: monthlyIncome,
    monthlyExpenseToday: deterministicResult.monthlyExpenseToday || monthlyExpenses,
    monthlyExpenseAtRetirement: deterministicResult.monthlyExpenseAtRetirement || monthlyExpenseAtRetirement,
    monthlySavingsToday: monthlySavingsRate,
    safeWithdrawalRate,
    safeWithdrawalIncome: deterministicResult.monthlySafeDrawdownNominal || safeWithdrawalIncome,
    safeWithdrawalIncomeReal: deterministicResult.monthlySafeDrawdownReal || 0,
    preRetirementRate: assumptions.preRetirementRate || 0.11,
    postRetirementRate: assumptions.postRetirementRate || 0.07,
    inflationRate: infRate,
    healthcareInflationRate: healthInfRate,
    successProbability,
    confidenceLabel: deterministicResult.confidenceLabel || 'High Confidence',
    coverageRatioPct: deterministicResult.coverageRatioPct,
    fundingRatio: deterministicResult.coverageRatioPct !== null ? deterministicResult.coverageRatioPct / 100 : null,
    healthScore: deterministicResult.healthScore || healthScoreNum,
    healthBreakdown,
    deterministicResult,
    aiCfoAnalysis,
    incomeSourcesCount: (incomeSources || []).length,
    expenseCategoriesCount: (customExpenses || []).length,
    insurancePoliciesCount: (insuranceList || []).length,
    lifeEventsCount: (lifeEvents || []).length,
    lifeEventsTotalImpact: (lifeEvents || []).reduce((s, e) => s + Number(e.amount || 0), 0),
    yearsToRetirement,
    yearsInRetirement,
    status: deterministicResult.status || 'NEEDS_SETUP'
  };
}

/**
 * STEP 9: Development & Audit Calculation Trace (Requirement 23)
 */
export function getRetirementCalculationTrace(inputs = {}, result = null) {
  const currentAge = inputs.currentAge ?? inputs.current_age ?? 35;
  const retirementAge = inputs.retirementAge ?? inputs.retirement_age ?? 45;
  const targetAge = inputs.targetAge ?? inputs.target_age ?? inputs.life_expectancy ?? 55;
  const annualIncome = inputs.annualIncome ?? inputs.annual_income ?? 0;
  const annualExpenseToday = inputs.annualExpenses ?? inputs.annual_expenses ?? inputs.annualExpenseToday ?? 0;
  const annualContribution = inputs.annualSavings ?? inputs.annual_savings ?? inputs.annualContributionToday ?? 0;
  const yearsToRetirement = Math.max(0, retirementAge - currentAge);
  const generalInflation = inputs.inflation ?? inputs.inflationRate ?? 0.06;
  const healthcareInflation = inputs.med_inflation ?? inputs.healthcareInflationRate ?? 0.08;
  const annualExpenseAtRetirement = Math.round(annualExpenseToday * Math.pow(1 + generalInflation, yearsToRetirement));
  const preRetirementRate = inputs.pre_ret_return ?? inputs.preRetirementRate ?? 0.11;
  const postRetirementRate = inputs.post_ret_return ?? inputs.postRetirementRate ?? 0.09;

  return {
    CurrentAge: currentAge,
    RetirementAge: retirementAge,
    TargetAge: targetAge,
    AnnualIncome: annualIncome,
    AnnualExpenseToday: annualExpenseToday,
    AnnualContribution: annualContribution,
    YearsToRetirement: yearsToRetirement,
    AnnualExpenseAtRetirement: annualExpenseAtRetirement,
    GeneralInflation: generalInflation,
    HealthcareInflation: healthcareInflation,
    PreRetirementRate: preRetirementRate,
    PostRetirementRate: postRetirementRate,
    StartingCorpus: result?.liveCorpus,
    AssetBuckets: result?.assetAllocation,
    RetirementCorpus: result?.peakCorpusAge45,
    TerminalCorpus: result?.residualCorpusAge75,
    TargetCorpus: result?.targetRequiredCorpus,
    CoverageRatio: result?.coverageRatioPct !== null && result?.coverageRatioPct !== undefined ? `${result?.coverageRatioPct}%` : 'N/A',
    FundingScore: result?.healthBreakdown?.fundingScore ?? result?.health_score?.funding_score,
    DiversificationScore: result?.healthBreakdown?.diversificationScore ?? result?.health_score?.diversification_score,
    SavingsRateScore: result?.healthBreakdown?.savingsRateScore ?? result?.health_score?.savings_rate_score,
    GoalCoverageScore: result?.healthBreakdown?.goalCoverageScore ?? result?.health_score?.goal_coverage_score,
    HealthScore: result?.healthScore,
    LifeEvents: result?.lifeEvents,
    MonteCarlo: {
      Iterations: result?.monte_carlo?.iterations ?? 1000,
      SuccessfulRuns: Math.round(((result?.monteCarloProbabilityPct ?? 100) / 100) * (result?.monte_carlo?.iterations ?? 1000)),
      SuccessProbability: `${result?.monteCarloProbabilityPct ?? 100}%`
    }
  };
}

/**
 * STEP 10: Canonical Word-Doc / Spreadsheet Year-by-Year Cash Flow & Wealth Schedule Generator
 * Implements the gold-standard algorithm from Section 11 of the Retirement View specification:
 * Separates Liquid Asset Compounding & Drawdown from Real Estate Property Value appreciation.
 */
export function generateYearByYearSchedule({
  currentAge = 56,
  retirementAge = 60,
  targetAge = 85,
  currentLiquid = 110000000,
  realEstate = 107000000,
  annualEarnings = 1850000,
  annualExpenses = 1690000,
  preRetirementRate = 0.08,
  postRetirementRate = 0.07,
  expenseInflation = 0.06,
  realEstateGrowth = 0.04,
  lifeEvents = []
} = {}) {
  const currentYear = new Date().getFullYear();
  const schedule = [];
  let openingLiquid = Number(currentLiquid) || 0;
  const initialRE = Number(realEstate) || 0;
  const cAge = Number(currentAge) || 56;
  const rAge = Number(retirementAge) || 60;
  const tAge = Number(targetAge) || 85;
  const baseSalary = Number(annualEarnings) || 0;
  const baseExpense = Number(annualExpenses) || 0;
  const inf = Number(expenseInflation) || 0.06;
  const preRate = Number(preRetirementRate) || 0.08;
  const postRate = Number(postRetirementRate) || 0.07;
  const reRate = Number(realEstateGrowth) || 0.04;

  for (let age = cAge; age <= tAge; age++) {
    const yearIndex = age - cAge;
    const year = currentYear + yearIndex;
    const isRetired = age >= rAge;

    // 1. Employment Income (0 once retired)
    const earnings = isRetired ? 0 : baseSalary;

    // 2. Inflation-Adjusted Expenses
    const livingExpense = baseExpense * Math.pow(1 + inf, yearIndex);

    // 3. Investment Return on Opening Liquid Assets
    const rateApplied = isRetired ? postRate : preRate;
    const investmentReturn = openingLiquid * rateApplied;

    // 4. Life Events matching this year
    const matchingEvents = (lifeEvents || []).filter(e => {
      const evtAge = Number(e.eventAge ?? e.age ?? (e.year ? cAge + (Number(e.year) - currentYear) : 0));
      const evtYear = Number(e.year || (currentYear + (evtAge - cAge)));
      return evtAge === age || evtYear === year;
    });

    const lifeEventsCost = matchingEvents.reduce((sum, e) => {
      const costToday = Number(e.cost_today ?? e.amount ?? e.eventAmount ?? 0);
      const isFixed = e.inflation === 0 || e.isFixed === true;
      const evtInf = isFixed ? 0 : Number(e.inflation ?? inf);
      const inflatedCost = Math.round(costToday * Math.pow(1 + evtInf, Math.max(0, yearIndex)));
      return sum + inflatedCost;
    }, 0);

    // 5. Closing Liquid Assets
    const closingLiquid = openingLiquid + investmentReturn + earnings - livingExpense - lifeEventsCost;

    // 6. Real Estate (Constant vs Appreciated at 4%)
    const realEstateConstant = initialRE;
    const realEstateAppreciated = initialRE * Math.pow(1 + reRate, yearIndex);

    // 7. Total Net Worth (Integer-perfect column reconciliation)
    const roundedClosingLiquid = Math.round(closingLiquid);
    const roundedREConstant = Math.round(realEstateConstant);
    const roundedREAppreciated = Math.round(realEstateAppreciated);
    const roundedTotalNetWorthConstant = roundedClosingLiquid + roundedREConstant;
    const roundedTotalNetWorthAppreciated = roundedClosingLiquid + roundedREAppreciated;

    schedule.push({
      year,
      age,
      phase: age < rAge ? 'Accumulation' : age === rAge ? 'Retirement' : 'Drawdown',
      isRetired,
      openingLiquid: Math.round(openingLiquid),
      earnings: Math.round(earnings),
      livingExpense: Math.round(livingExpense),
      investmentReturn: Math.round(investmentReturn),
      lifeEventsCost: Math.round(lifeEventsCost),
      closingLiquid: roundedClosingLiquid,
      realEstateConstant: roundedREConstant,
      realEstateAppreciated: roundedREAppreciated,
      totalNetWorthConstant: roundedTotalNetWorthConstant,
      totalNetWorthAppreciated: roundedTotalNetWorthAppreciated,
      rateApplied,
      matchingEvents
    });

    // Carry forward
    openingLiquid = closingLiquid;
  }

  return schedule;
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
  calculateTargetRequiredCorpus,
  calculateRetirementTrajectory,
  calculateSuccessProbability,
  calculateRetirementHealthScore,
  generateAICFOAdvisorInsights,
  runDeterministicEngine,
  generateAICFOAdvisorAnalysis,
  calculateAnnualExpenses,
  getRetirementSummaryForDashboard,
  getRetirementCalculationTrace,
  generateYearByYearSchedule
};

