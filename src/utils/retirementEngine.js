// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Standardized Shared Retirement Calculation Engine
// ═══════════════════════════════════════════════════════════════════════════════
import { DB } from './db.js';
import { formatINR } from './financeEngines.js';

/**
 * SECTION 1 & 2: Calculate Current Corpus across all live DB asset tables
 */
export function calculateCurrentCorpus(dbGetter = null) {
  const get = dbGetter || (typeof window !== 'undefined' && window.DB?.get ? window.DB.get.bind(window.DB) : () => []);
  
  const savings = (get('savings') || []).reduce((s, r) => s + Number(r.balance || r.amount || 0), 0);
  const fd = (get('fd') || []).reduce((s, r) => s + Number(r.principal || r.amount || 0), 0);
  const stocks = (get('stocks') || []).reduce((s, r) => s + (Number(r.valueAtMarket || 0) || (Number(r.qty || 0) * Number(r.cmp || 0))), 0);
  const mf = (get('mf') || []).reduce((s, r) => s + Number(r.marketValue || 0), 0);
  const retirals = (get('retirals') || []).reduce((s, r) => s + Number(r.currentAmount || 0), 0);
  const bonds = (get('bonds') || []).reduce((s, r) => s + Number(r.valueAtMarket || 0), 0);
  const commodities = (get('commodities') || []).reduce((s, r) => s + Number(r.amount || 0), 0);
  const pms = (get('pms') || []).reduce((s, r) => s + Number(r.currentAmount || 0), 0);
  const property = (get('property') || []).reduce((s, r) => s + Number(r.marketValue || 0), 0);

  const financialAssets = savings + fd + stocks + mf + retirals + bonds + commodities + pms;
  const realEstate = property;
  const totalCorpus = financialAssets + realEstate;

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
    financialAssets,
    realEstate,
    totalCorpus,
    liquidCash: savings + commodities
  };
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
    const amt = Number(evt.amount) || 0;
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
 * SECTION 4, 8 & 9: Full Mathematical Yearly Trajectory from Current Age to Target Age
 */
export function calculateRetirementTrajectory(params) {
  const currentAge = Number(params?.currentAge) || 35;
  const retirementAge = Number(params?.retirementAge) || 58;
  const targetAge = Number(params?.targetAge) || 95;
  const initialCorpus = Number(params?.currentCorpus) || 0;
  const monthlySavings = Number(params?.monthlySavings) || 0;
  const preRate = Number(params?.preRate) || 0.11;
  const postRate = Number(params?.postRate) || 0.07;
  const infRate = Number(params?.infRate) || 0.06;
  const monthlyExpenseAtRet = Number(params?.monthlyExpenseAtRetirement) || 0;
  const lifeEvents = params?.lifeEvents || [];

  const currentYear = new Date().getFullYear();
  const { eventsByYear } = calculateLifeEventCosts(lifeEvents, currentYear);

  const trajectory = [];
  let corpus = initialCorpus;
  let currentMonthlyExpense = monthlyExpenseAtRet;

  const monthlyPreRate = preRate / 12;
  const monthlyPostRate = postRate / 12;

  for (let age = currentAge; age <= targetAge; age++) {
    const year = currentYear + (age - currentAge);
    const isAccumulation = age < retirementAge;
    const isRetirementYear = age === retirementAge;
    const lifeEventDeduction = eventsByYear[year] || 0;

    trajectory.push({
      age,
      year,
      corpus: Math.max(0, Math.round(corpus)),
      phase: isAccumulation ? 'Accumulation' : isRetirementYear ? 'Retirement' : 'Drawdown',
      annualExpense: isAccumulation ? 0 : Math.round(currentMonthlyExpense * 12),
      lifeEventCost: lifeEventDeduction
    });

    if (isAccumulation) {
      // 12 months compounding with savings
      for (let m = 1; m <= 12; m++) {
        corpus = corpus * (1 + monthlyPreRate) + monthlySavings;
      }
      // Deduct any life event occurring in this year
      corpus = Math.max(0, corpus - lifeEventDeduction);
    } else {
      // 12 months drawdown with growth
      for (let m = 1; m <= 12; m++) {
        corpus = corpus * (1 + monthlyPostRate) - currentMonthlyExpense;
        currentMonthlyExpense = currentMonthlyExpense * (1 + infRate / 12);
        if (corpus < 0) {
          corpus = 0;
          break;
        }
      }
      // Deduct post-retirement life event
      corpus = Math.max(0, corpus - lifeEventDeduction);
    }
  }

  return trajectory;
}

/**
 * Gaussian Random Generator helper
 */
const gaussianRandom = () => {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
};

/**
 * SECTION 6: Monte Carlo Simulation (Multi-iteration market & inflation variance)
 */
export function calculateSuccessProbability(params, iterations = 1000) {
  const currentAge = Number(params?.currentAge) || 35;
  const retirementAge = Number(params?.retirementAge) || 58;
  const targetAge = Number(params?.targetAge) || 95;
  const currentCorpus = Number(params?.currentCorpus) || 0;
  const monthlySavings = Number(params?.monthlyContribution) || 0;
  const meanPreRate = Number(params?.preRetirementRate) || 0.11;
  const meanPostRate = Number(params?.postRetirementRate) || 0.07;
  const baseExpenseAtRet = Number(params?.monthlyExpenseAtRetirement) || 0;
  const baseInfRate = Number(params?.inflationRate) || 0.06;
  const lifeEvents = params?.lifeEvents || [];

  const currentYear = new Date().getFullYear();
  const { eventsByYear } = calculateLifeEventCosts(lifeEvents, currentYear);

  let successCount = 0;
  const stdDevReturn = 0.14; // Equity / Multi-asset market volatility
  const stdDevInflation = 0.015; // Inflation uncertainty

  for (let i = 0; i < iterations; i++) {
    const simPreRate = Math.max(-0.15, meanPreRate + gaussianRandom() * stdDevReturn);
    const simPostRate = Math.max(0.01, meanPostRate + gaussianRandom() * (stdDevReturn * 0.6));
    const simInfRate = Math.max(0.02, baseInfRate + gaussianRandom() * stdDevInflation);

    let corpus = currentCorpus;
    let monthlyExp = baseExpenseAtRet;

    const monthlyPre = simPreRate / 12;
    const monthlyPost = simPostRate / 12;

    // Accumulation
    for (let age = currentAge; age < retirementAge; age++) {
      const yr = currentYear + (age - currentAge);
      for (let m = 1; m <= 12; m++) {
        corpus = corpus * (1 + monthlyPre) + monthlySavings;
      }
      corpus = Math.max(0, corpus - (eventsByYear[yr] || 0));
    }

    // Drawdown
    let depleted = false;
    for (let age = retirementAge; age <= targetAge; age++) {
      const yr = currentYear + (age - currentAge);
      for (let m = 1; m <= 12; m++) {
        corpus = corpus * (1 + monthlyPost) - monthlyExp;
        monthlyExp = monthlyExp * (1 + simInfRate / 12);
        if (corpus <= 0) {
          depleted = true;
          corpus = 0;
          break;
        }
      }
      corpus = Math.max(0, corpus - (eventsByYear[yr] || 0));
      if (depleted) break;
    }

    if (corpus > 0) {
      successCount++;
    }
  }

  return Math.round((successCount / iterations) * 100);
}

/**
 * SECTION 3: Retirement Health Score (8 Weighted Pillars strictly summing to 100 points)
 * 1. Savings rate = 20 pts
 * 2. Emergency fund = 10 pts
 * 3. Insurance adequacy = 15 pts
 * 4. Debt health = 10 pts
 * 5. Retirement corpus = 20 pts
 * 6. Diversification = 10 pts
 * 7. Liquidity = 5 pts
 * 8. Goal funding = 10 pts
 * Total = 100 pts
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
  const lifeEventsCount = Number(params?.lifeEventsCount) || 0;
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
  const monthlySavings = Number(params?.monthlySavings) || 0;
  const realEstatePct = Number(params?.realEstatePct) || 0;
  const lifeEventsCount = Number(params?.lifeEventsCount) || 0;
  const insuranceAdequacy = Number(params?.insuranceScore) || 80;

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
 * Summary computation specifically for Dashboard Widget 5 & Portfolio Overview
 */
export function getRetirementSummaryForDashboard(dbGetter = null, userAssumptions = null) {
  const get = dbGetter || (typeof window !== 'undefined' && window.DB?.get ? window.DB.get.bind(window.DB) : () => []);
  const getObj = typeof window !== 'undefined' && window.DB?.getObj ? window.DB.getObj.bind(window.DB) : (key, def) => def;

  const assumptions = userAssumptions || getObj('retirement_assumptions', {
    currentAge: 35,
    retirementAge: 58,
    targetAge: 95,
    preRetirementRate: 0.11,
    postRetirementRate: 0.07,
    inflationRate: 0.06,
    healthcareInflationRate: 0.08,
    safeWithdrawalRate: 0.04,
    recommendedSavingsRate: 0.20
  });

  const incomeSources = getObj('income_sources', [
    { id: 'inc_1', name: 'Primary Salary', amount: 1800000, owner: 'Chinmaya M' },
    { id: 'inc_2', name: 'Other Income', amount: 360000, owner: 'Sarah M' }
  ]);

  const expenseCategories = getObj('expense_categories', [
    { id: 'exp_1', name: 'Household & Groceries', monthlyAmount: 60000 },
    { id: 'exp_2', name: 'Healthcare & Insurance', monthlyAmount: 25000 },
    { id: 'exp_3', name: 'Lifestyle & Dining', monthlyAmount: 30000 },
    { id: 'exp_4', name: 'Child Education', monthlyAmount: 20000 },
    { id: 'exp_5', name: 'Travel & Vacation', monthlyAmount: 15000 },
    { id: 'exp_6', name: 'Utilities & Misc', monthlyAmount: 6667 }
  ]);

  const lifeEvents = getObj('life_events', [
    { id: 'evt_1', name: 'Child Higher Education', year: 2028, amount: 3000000, category: 'school' },
    { id: 'evt_2', name: 'Vehicle Upgrade', year: 2030, amount: 2000000, category: 'directions_car' },
    { id: 'evt_3', name: 'Child Marriage', year: 2035, amount: 5000000, category: 'celebration' },
    { id: 'evt_4', name: 'Home Renovation', year: 2038, amount: 1200000, category: 'format_paint' }
  ]);

  const currentAge = Number(assumptions.currentAge) || 35;
  const retirementAge = Number(assumptions.retirementAge) || 58;
  const targetAge = Number(assumptions.targetAge) || 95;
  const preRate = Number(assumptions.preRetirementRate) || 0.11;
  const postRate = Number(assumptions.postRetirementRate) || 0.07;
  const infRate = Number(assumptions.inflationRate) || 0.06;

  const totalAnnualIncome = incomeSources.reduce((s, r) => s + Number(r.amount || 0), 0);
  const totalAnnualExpenses = expenseCategories.reduce((s, r) => s + (Number(r.monthlyAmount || 0) * 12), 0);

  const monthlyIncome = totalAnnualIncome > 0 ? totalAnnualIncome / 12 : 150000;
  const monthlyExpenses = totalAnnualExpenses > 0 ? totalAnnualExpenses / 12 : 65000;
  const monthlySavingsRate = Math.max(0, monthlyIncome - monthlyExpenses);

  const liveCorpusData = calculateCurrentCorpus(dbGetter);
  const currentCorpus = liveCorpusData.totalCorpus;
  const yearsToRetirement = Math.max(0, retirementAge - currentAge);
  const monthlyExpenseAtRetirement = calculateInflationAdjustedExpenses(monthlyExpenses, infRate, yearsToRetirement);

  const trajectory = calculateRetirementTrajectory({
    currentAge,
    retirementAge,
    targetAge,
    currentCorpus,
    monthlySavings: monthlySavingsRate,
    preRate,
    postRate,
    infRate,
    monthlyExpenseAtRetirement,
    lifeEvents
  });

  const retirementPoint = trajectory.find(p => p.age === retirementAge) || trajectory[trajectory.length - 1];
  const corpusAtRetirement = retirementPoint?.corpus || currentCorpus;

  const targetPoint = trajectory.find(p => p.age === targetAge) || trajectory[trajectory.length - 1];
  const corpusAtLifeExpectancy = targetPoint?.corpus || 0;

  const yearsInRetirement = Math.max(1, targetAge - retirementAge);
  const requiredCorpus = calculateRequiredRetirementCorpus(monthlyExpenseAtRetirement, postRate, infRate, yearsInRetirement);
  const fundingRatio = requiredCorpus > 0 ? corpusAtRetirement / requiredCorpus : 1.0;

  const successProbability = calculateSuccessProbability({
    currentAge,
    targetAge,
    retirementAge,
    currentCorpus,
    monthlyContribution: monthlySavingsRate,
    preRetirementRate: preRate,
    postRate,
    monthlyExpenseAtRetirement,
    inflationRate: infRate,
    lifeEvents
  }, 300);

  return {
    currentAge,
    retirementAge,
    lifeExpectancy: targetAge,
    currentCorpus,
    corpusAtRetirement,
    corpusAtLifeExpectancy,
    requiredCorpus,
    monthlyIncomeToday: monthlyIncome,
    monthlyExpenseToday: monthlyExpenses,
    monthlyExpenseAtRetirement,
    monthlySavingsToday: monthlySavingsRate,
    successProbability,
    fundingRatio,
    status: successProbability >= 85 ? 'ON TRACK' : successProbability >= 65 ? 'MODERATE' : 'AT RISK'
  };
}

export default {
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
  getRetirementSummaryForDashboard
};
