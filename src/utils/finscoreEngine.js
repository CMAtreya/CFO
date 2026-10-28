// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Comprehensive Financial Health Score (FinScore) Engine
// Standardized on Financial Health Network (FHN), CFPB & Private Wealth Frameworks
// ═══════════════════════════════════════════════════════════════════════════════

import {
  calculateActiveDebt,
  calculateAgeFromDob,
  getOwnerAge,
  isSalaryIncomeSource,
  isOwnerRetired
} from './financeEngines.js';

export const clamp = (val, min = 0, max = 100) => Math.min(max, Math.max(min, Number(val) || 0));

export const FIN_SCORE_TIERS = {
  FORTRESS: {
    min: 90,
    label: 'Financial Fortress',
    shortLabel: 'Fortress',
    color: '#10b981', // emerald
    bgLight: 'rgba(16, 185, 129, 0.12)',
    badgeBorder: 'rgba(16, 185, 129, 0.3)',
    percentile: 'Top 5%',
    description: 'Superior resilience, pristine balance sheet, and full multi-generational independence.'
  },
  PRIME: {
    min: 75,
    label: 'Prime Health',
    shortLabel: 'Prime',
    color: '#004532', // deep primary green
    bgLight: 'rgba(0, 69, 50, 0.12)',
    badgeBorder: 'rgba(0, 69, 50, 0.3)',
    percentile: 'Top 20%',
    description: 'Strong foundation with dependable cash flows and disciplined risk management.'
  },
  STABLE: {
    min: 55,
    label: 'Expanding & Stable',
    shortLabel: 'Stable',
    color: '#d97706', // amber / gold
    bgLight: 'rgba(217, 119, 6, 0.12)',
    badgeBorder: 'rgba(217, 119, 6, 0.3)',
    percentile: 'Top 50%',
    description: 'Solid asset base with actionable upside in liquidity reserves or diversification.'
  },
  ATTENTION: {
    min: 0,
    label: 'Needs Attention',
    shortLabel: 'Vulnerable',
    color: '#ef4444', // red
    bgLight: 'rgba(239, 68, 68, 0.12)',
    badgeBorder: 'rgba(239, 68, 68, 0.3)',
    percentile: 'Bottom 40%',
    description: 'Critical vulnerabilities identified in debt leverage, emergency runway, or concentration.'
  }
};

export function getFinScoreTier(score) {
  const s = clamp(score, 0, 100);
  if (s >= FIN_SCORE_TIERS.FORTRESS.min) return FIN_SCORE_TIERS.FORTRESS;
  if (s >= FIN_SCORE_TIERS.PRIME.min) return FIN_SCORE_TIERS.PRIME;
  if (s >= FIN_SCORE_TIERS.STABLE.min) return FIN_SCORE_TIERS.STABLE;
  return FIN_SCORE_TIERS.ATTENTION;
}

/**
 * Calculates the comprehensive 100-point Financial Health Score.
 * 
 * 5 Standard Pillars (20 points each):
 * 1. Liquidity & Emergency Runway (20 pts)
 * 2. Solvency & Debt Discipline (20 pts)
 * 3. Asset Allocation & Diversification (20 pts)
 * 4. Financial Freedom & Retirement Readiness (20 pts)
 * 5. Risk Protection & Insurance Adequacy (20 pts)
 */
export function calculateComprehensiveFinScore({
  savings = [],
  fd = [],
  stocks = [],
  mf = [],
  retirals = [],
  bonds = [],
  property = [],
  loans = [],
  commodities = [],
  pms = [],
  insurance = [],
  incomeSources = [],
  expenseCategories = [],
  retirementAssumptions = {},
  owners = [],
  snapshots = []
} = {}) {
  // ─── 1. Aggregations ────────────────────────────────────────────────────────
  const totals = {
    savings: savings.reduce((s, r) => s + Number(r.balance || 0), 0),
    fd: fd.reduce((s, r) => s + Number(r.principal || r.deposit_amount || 0), 0),
    stocks: stocks.reduce((s, r) => s + (Number(r.qty || 0) * Number(r.cmp || 0) || Number(r.valueAtMarket || 0)), 0),
    mf: mf.reduce((s, r) => s + Number(r.marketValue || r.current_value || 0), 0),
    retirals: retirals.reduce((s, r) => s + Number(r.currentAmount || r.current_balance || 0), 0),
    bonds: bonds.reduce((s, r) => s + Number(r.valueAtMarket || r.current_value || r.investmentAmount || 0), 0),
    property: property.reduce((s, r) => s + Number(r.marketValue || r.market_value || 0), 0),
    loans: Array.isArray(loans) ? loans.reduce((sum, loan) => {
      const active = !loan.status || String(loan.status).toUpperCase() === 'ACTIVE';
      if (!active) return sum;
      const outstanding = Number(loan.current_outstanding ?? loan.outstanding ?? loan.outstanding_amount ?? loan.principal ?? loan.sanctioned_amount ?? 0);
      return sum + (outstanding > 0 ? outstanding : 0);
    }, 0) : 0,
    commodities: commodities.reduce((s, r) => s + Number(r.amount || r.current_value || 0), 0),
    pms: pms.reduce((s, r) => s + Number(r.currentAmount || r.current_value || 0), 0)
  };

  const grossAssets = totals.savings + totals.fd + totals.stocks + totals.mf + totals.retirals +
                      totals.bonds + totals.property + totals.commodities + totals.pms;
  const totalLiabilities = totals.loans;
  const netWorth = grossAssets - totalLiabilities;

  // Liquid assets: Cash, FD, Liquid Bonds, Gold/Commodities
  const liquidAssets = totals.savings + totals.fd + totals.bonds + totals.commodities;
  // Investable financial assets: Liquid + Stocks + MF + Retirals + PMS
  const investableAssets = liquidAssets + totals.stocks + totals.mf + totals.retirals + totals.pms;

  // Demographics (Age from DOB / profile)
  const primaryOwner = owners.find(o => o.is_primary) || owners[0] || {};
  const assump = Array.isArray(retirementAssumptions) ? (retirementAssumptions[0] || {}) : (retirementAssumptions || {});
  const currentAge = getOwnerAge(primaryOwner, Number(assump.currentAge ?? assump.current_age) || 35);
  const retirementAge = Number(assump.retirementAge ?? assump.retirement_age) || 58;
  const isPrimaryRetired = currentAge >= retirementAge;

  // Income and Expense baseline (Salary drops to 0 after retirement)
  const rawAnnualIncome = incomeSources.reduce((sum, item) => {
    const isSalary = isSalaryIncomeSource(item);
    let ownerRetired = isPrimaryRetired;
    if (item.owner_id) {
      const owner = (owners || []).find(o => String(o.id) === String(item.owner_id));
      if (owner) {
        ownerRetired = isOwnerRetired(owner, retirementAge);
      }
    }
    if (isSalary && ownerRetired) {
      return sum; // Salary becomes 0 after retirement
    }
    const amt = Number(item.amount || 0);
    const freq = String(item.frequency || 'annual').toLowerCase();
    const multiplier = freq === 'monthly' ? 12 : freq === 'quarterly' ? 4 : 1;
    return sum + (amt * multiplier);
  }, 0);

  // If no income sources defined, check primary/family owners' salary
  let ownerSalary = 0;
  if (rawAnnualIncome === 0 && !isPrimaryRetired && Array.isArray(owners)) {
    ownerSalary = owners.reduce((sum, o) => {
      const oAge = getOwnerAge(o, currentAge);
      if (oAge >= retirementAge) return sum;
      return sum + Number(o.annualIncome || o.salary || o.income || 0);
    }, 0);
  }

  const effectiveRawIncome = rawAnnualIncome || ownerSalary;
  const annualIncome = effectiveRawIncome > 0
    ? effectiveRawIncome
    : (isPrimaryRetired ? 0 : (grossAssets > 0 ? grossAssets * 0.08 : 0));

  const insuranceRows = Array.isArray(insurance) ? insurance : [];
  const activeInsurance = insuranceRows.filter(p => {
    const st = (p.status || '').toLowerCase();
    return st !== 'inactive' && st !== 'lapsed' && st !== 'expired';
  });
  const insuranceAnnualPremium = activeInsurance.reduce((sum, p) => {
    const prem = Number(p.premium ?? p.premium_amount ?? p.annualPremium ?? p.annual_premium ?? p.premiumAmount ?? 0);
    return sum + prem;
  }, 0);

  const rawAnnualExpenses = (Array.isArray(expenseCategories) ? expenseCategories : []).reduce((sum, item) => {
    const monthlyAmt = Number(item.monthlyAmount ?? item.monthly_amount ?? 0);
    if (monthlyAmt > 0) return sum + (monthlyAmt * 12);
    const amt = Number(item.amount ?? item.value ?? 0);
    const freq = String(item.frequency || 'annual').toLowerCase();
    const multiplier = freq === 'monthly' ? 12 : freq === 'quarterly' ? 4 : 1;
    return sum + (amt * multiplier);
  }, 0);

  // Active loan EMI obligations
  const loansList = Array.isArray(loans) ? loans : [];
  const loanAnnualEmi = loansList.reduce((sum, l) => {
    const active = !l.status || String(l.status).toUpperCase() === 'ACTIVE';
    return active ? sum + (Number(l.emi || 0) * 12) : sum;
  }, 0);

  let annualExpenses = 0;
  if (rawAnnualExpenses > 0 || insuranceAnnualPremium > 0) {
    annualExpenses = rawAnnualExpenses + insuranceAnnualPremium;
  } else if (loanAnnualEmi > 0) {
    annualExpenses = loanAnnualEmi;
  } else if (annualIncome > 0) {
    annualExpenses = annualIncome * 0.70;
  } else {
    annualExpenses = 0;
  }

  const monthlyExpenses = annualExpenses > 0 ? (annualExpenses / 12) : 0;

  // ─── Pillar 1: Liquidity & Emergency Runway (Max 20 pts) ────────────────────
  const runwayMonths = monthlyExpenses > 0
    ? (liquidAssets / monthlyExpenses)
    : (liquidAssets > 0 ? 999 : 0);
  const liquidToDebtRatio = totalLiabilities > 0
    ? (liquidAssets / totalLiabilities)
    : (liquidAssets > 0 ? 999 : 0);
  const liquidShare = grossAssets > 0 ? (liquidAssets / grossAssets) : 0;

  let runwayScore = 0;
  if (liquidAssets === 0 || runwayMonths === 0) {
    runwayScore = 0;
  } else if (runwayMonths >= 12) {
    runwayScore = 14; // Optimal 1+ year runway for private wealth
  } else if (runwayMonths >= 6) {
    runwayScore = 10 + 4 * ((runwayMonths - 6) / 6);
  } else if (runwayMonths >= 3) {
    runwayScore = 5 + 5 * ((runwayMonths - 3) / 3);
  } else {
    runwayScore = 5 * (runwayMonths / 3);
  }

  let debtReserveScore = 0;
  if (grossAssets > 0 && totalLiabilities === 0) {
    debtReserveScore = 6;
  } else if (totalLiabilities > 0) {
    debtReserveScore = Math.min(6, (liquidToDebtRatio / 2.0) * 6);
  }
  const liquidityScore = clamp(Math.round(runwayScore + debtReserveScore), 0, 20);

  // ─── Pillar 2: Solvency & Debt Discipline (Max 20 pts) ──────────────────────
  const debtToAsset = grossAssets > 0 ? (totalLiabilities / grossAssets) : (totalLiabilities > 0 ? 1 : 0);
  let solvencyScore = 0;

  if (grossAssets === 0 && totalLiabilities === 0) {
    solvencyScore = 0;
  } else if (debtToAsset === 0) {
    solvencyScore = 20;
  } else if (debtToAsset <= 0.15) {
    solvencyScore = 18 + 2 * (1 - (debtToAsset / 0.15));
  } else if (debtToAsset <= 0.30) {
    solvencyScore = 14 + 4 * (1 - ((debtToAsset - 0.15) / 0.15));
  } else if (debtToAsset <= 0.50) {
    solvencyScore = 8 + 6 * (1 - ((debtToAsset - 0.30) / 0.20));
  } else {
    solvencyScore = Math.max(0, 8 * (1 - ((debtToAsset - 0.50) / 0.50)));
  }
  const debtScore = clamp(Math.round(solvencyScore), 0, 20);

  // ─── Pillar 3: Asset Allocation & Diversification (Max 20 pts) ──────────────
  const assetBuckets = [
    totals.savings,
    totals.fd,
    totals.stocks,
    totals.mf,
    totals.retirals,
    totals.bonds,
    totals.property,
    totals.commodities,
    totals.pms
  ];
  const activeBuckets = assetBuckets.filter(v => v > 0);
  const activeBucketCount = activeBuckets.length;
  const shares = assetBuckets.map(v => (grossAssets > 0 ? v / grossAssets : 0));
  
  // Herfindahl-Hirschman Index (HHI)
  const hhi = grossAssets > 0 ? shares.reduce((sum, w) => sum + (w * w), 0) : 0;
  const diversificationIndex = grossAssets > 0 ? Math.max(0, 1 - hhi) : 0;
  const maxConcentration = grossAssets > 0 ? Math.max(...shares, 0) : 0;

  // Diversification score components
  const baseDiversification = grossAssets > 0 ? Math.min(12, Math.max(0, (diversificationIndex / 0.75) * 12)) : 0;
  const breadthBonus = grossAssets > 0 ? Math.min(4, activeBucketCount * 0.8) : 0;
  let concentrationBonus = grossAssets > 0 ? 4 : 0;
  if (grossAssets > 0) {
    if (maxConcentration > 0.60) {
      concentrationBonus = 0;
    } else if (maxConcentration > 0.35) {
      concentrationBonus = 4 * (1 - ((maxConcentration - 0.35) / 0.25));
    }
  }
  const diversificationScore = clamp(Math.round(baseDiversification + breadthBonus + concentrationBonus), 0, 20);

  // ─── Pillar 4: Financial Freedom & Retirement Readiness (Max 20 pts) ────────
  const freedomMultiple = (annualExpenses > 0 && investableAssets > 0)
    ? (investableAssets / annualExpenses)
    : 0;
  const swrAnnualIncome = investableAssets * 0.04;
  const swrCoverageRate = annualExpenses > 0
    ? (swrAnnualIncome / annualExpenses) * 100
    : (investableAssets > 0 ? 100 : 0);

  // Age-adjusted target multiple
  let targetMultiple = 25;
  if (currentAge < 35) targetMultiple = 5;
  else if (currentAge < 45) targetMultiple = 10;
  else if (currentAge < 55) targetMultiple = 18;
  else targetMultiple = 25;

  let retirementScore = 0;
  if (investableAssets === 0 || grossAssets === 0) {
    retirementScore = 0;
  } else if (freedomMultiple >= targetMultiple) {
    retirementScore = 20;
  } else {
    retirementScore = (freedomMultiple / targetMultiple) * 20;
  }
  const retirementReadinessScore = clamp(Math.round(retirementScore), 0, 20);

  // ─── Pillar 5: Risk Protection & Insurance Adequacy (Max 20 pts) ────────────
  const healthCover = insuranceRows
    .filter(p => String(p.type || p.policy_type || '').toLowerCase().includes('health') || String(p.type || '').toLowerCase().includes('mediclaim'))
    .reduce((s, p) => s + Number(p.sum_assured || p.coverageAmount || 0), 0);
  
  const lifeCover = insuranceRows
    .filter(p => String(p.type || p.policy_type || '').toLowerCase().includes('term') || String(p.type || '').toLowerCase().includes('life'))
    .reduce((s, p) => s + Number(p.sum_assured || p.coverageAmount || 0), 0);

  const assetProtectionCount = insuranceRows
    .filter(p => {
      const t = String(p.type || p.policy_type || '').toLowerCase();
      return t.includes('vehicle') || t.includes('motor') || t.includes('property') || t.includes('home');
    }).length;

  // Health Component (8 pts)
  let healthScore = 0;
  if (healthCover >= 2500000) healthScore = 8;
  else if (healthCover >= 1000000) healthScore = 6;
  else if (healthCover > 0) healthScore = 4;
  else if (grossAssets >= 50000000) healthScore = 5; // self-insured reserve for multi-crore portfolios

  // Life Cover Component (7 pts)
  let lifeScore = 0;
  const isRetireeOrIndependent = (grossAssets > 0) && (currentAge >= 58 || freedomMultiple >= 30);
  if (isRetireeOrIndependent) {
    lifeScore = 7; // No human capital dependency remaining
  } else if (annualIncome > 0 && (lifeCover >= (annualIncome * 10) || lifeCover >= 10000000)) {
    lifeScore = 7;
  } else if (lifeCover >= 10000000) {
    lifeScore = 7;
  } else if (lifeCover > 0) {
    lifeScore = 4;
  } else if (grossAssets >= 50000000 && totalLiabilities === 0) {
    lifeScore = 5; // Self-insured balance sheet
  }

  // Asset Protection Component (5 pts)
  let assetProtScore = 0;
  if (assetProtectionCount >= 2) assetProtScore = 5;
  else if (assetProtectionCount >= 1) assetProtScore = 4;
  else if (totals.property > 0 && assetProtectionCount > 0) assetProtScore = 3;
  else if (grossAssets > 0 && totals.property > 0) assetProtScore = 2;
  else if (grossAssets > 0) assetProtScore = 1;
  else assetProtScore = 0;

  const protectionScore = clamp(Math.round(healthScore + lifeScore + assetProtScore), 0, 20);

  // ─── Total Composite Score (0 - 100) ───────────────────────────────────────
  const totalScore = (grossAssets === 0 && totalLiabilities === 0)
    ? 0
    : clamp(
        liquidityScore + debtScore + diversificationScore + retirementReadinessScore + protectionScore,
        0,
        100
      );

  const tier = getFinScoreTier(totalScore);

  // ─── 5 Structured Pillar Objects ──────────────────────────────────────────
  const pillars = [
    {
      id: 'liquidity',
      name: 'Liquidity & Runway',
      shortName: 'Liquidity',
      score: liquidityScore,
      max: 20,
      pct: (liquidityScore / 20) * 100,
      color: '#3b82f6', // blue
      icon: '💧',
      status: grossAssets === 0 ? 'No Data' : (liquidityScore >= 16 ? 'Excellent' : liquidityScore >= 12 ? 'Good' : 'Needs Attention'),
      primaryKpi: grossAssets === 0 ? '0.0 Months' : `${runwayMonths.toFixed(1)} Months`,
      kpiLabel: 'Emergency Living Runway',
      formulaText: 'Liquid Reserves / Monthly Operating Burn (Target: ≥ 12 Months)',
      insight: grossAssets === 0
        ? 'No liquid cash or bank balances recorded yet. Add your savings and FDs to establish your emergency living runway.'
        : (runwayMonths >= 12 
          ? `Exceptional cash buffer of ${runwayMonths.toFixed(1)} months provides immunity against market downturns.` 
          : `Runway stands at ${runwayMonths.toFixed(1)} months. Raising cash reserves to 12 months will boost score.`),
      metrics: [
        { label: 'Liquid Capital', value: liquidAssets },
        { label: 'Monthly Expenses', value: monthlyExpenses },
        { label: 'Runway Buffer', value: `${runwayMonths.toFixed(1)} Mo` },
        { label: 'Debt Coverage', value: totalLiabilities > 0 ? `${liquidToDebtRatio.toFixed(1)}x` : (grossAssets === 0 ? 'N/A' : 'N/A (Debt-Free)') }
      ],
      recommendation: grossAssets === 0
        ? 'Record bank savings and fixed deposits to establish an emergency runway.'
        : (runwayMonths >= 12 
          ? 'Maintain current high-yield liquid deployment and re-evaluate after major capital calls.'
          : 'Direct upcoming cash inflows to short-term liquid FDs to attain a 12-month runway.')
    },
    {
      id: 'solvency',
      name: 'Solvency & Debt Health',
      shortName: 'Solvency',
      score: debtScore,
      max: 20,
      pct: (debtScore / 20) * 100,
      color: '#10b981', // emerald
      icon: '🏛️',
      status: grossAssets === 0 ? 'No Data' : (debtScore >= 18 ? 'Pristine' : debtScore >= 14 ? 'Healthy' : 'Strained'),
      primaryKpi: grossAssets === 0 ? '0.0% (No Debt)' : (totalLiabilities === 0 ? '0.0% (Debt-Free)' : `${(debtToAsset * 100).toFixed(1)}% DTA`),
      kpiLabel: 'Debt-to-Asset Ratio',
      formulaText: 'Active Liabilities / Gross Assets (Target: < 15% DTA)',
      insight: grossAssets === 0
        ? 'No balance sheet liabilities or assets found. Add your assets and loans to calculate solvency health.'
        : (totalLiabilities === 0 
          ? 'Zero active debt across family office entities. 100% of balance sheet equity is unencumbered.'
          : `Debt ratio of ${(debtToAsset * 100).toFixed(1)}% is within standard leverage parameters.`),
      metrics: [
        { label: 'Total Liabilities', value: totalLiabilities },
        { label: 'Net Worth', value: netWorth },
        { label: 'Debt-to-Asset Ratio', value: `${(debtToAsset * 100).toFixed(1)}%` },
        { label: 'Solvency Ratio', value: `${((netWorth / Math.max(grossAssets, 1)) * 100).toFixed(1)}%` }
      ],
      recommendation: grossAssets === 0
        ? 'Keep track of active loans and mortgages to monitor balance sheet health.'
        : (totalLiabilities === 0 
          ? 'Continue debt-free posture for peace of mind and sovereign wealth control.'
          : 'Accelerate prepayment on high-interest loans to eliminate debt drag on returns.')
    },
    {
      id: 'diversification',
      name: 'Allocation & Diversification',
      shortName: 'Diversification',
      score: diversificationScore,
      max: 20,
      pct: (diversificationScore / 20) * 100,
      color: '#8b5cf6', // purple
      icon: '📊',
      status: grossAssets === 0 ? 'No Data' : (diversificationScore >= 16 ? 'High Diversification' : diversificationScore >= 12 ? 'Balanced' : 'Concentrated'),
      primaryKpi: grossAssets === 0 ? '0.0 / 100' : `${(diversificationIndex * 100).toFixed(1)} / 100`,
      kpiLabel: 'Herfindahl Diversification Index',
      formulaText: '1 - HHI (Herfindahl Concentration Index across 8 Asset Buckets)',
      insight: grossAssets === 0
        ? 'No investment assets recorded. Diversify across savings, equities, mutual funds, and fixed income.'
        : (maxConcentration <= 0.40 
          ? `Well-balanced allocation across ${activeBucketCount} asset classes without excessive single-bucket exposure.`
          : `Largest single asset bucket represents ${(maxConcentration * 100).toFixed(1)}% of net worth.`),
      metrics: [
        { label: 'Active Asset Classes', value: `${activeBucketCount} of 9` },
        { label: 'HHI Concentration', value: `${(hhi * 100).toFixed(1)}%` },
        { label: 'Max Bucket Share', value: `${(maxConcentration * 100).toFixed(1)}%` },
        { label: 'Investable Ratio', value: `${((investableAssets / Math.max(grossAssets, 1)) * 100).toFixed(1)}%` }
      ],
      recommendation: grossAssets === 0
        ? 'Add investments across mutual funds, stocks, and fixed income to build diversification.'
        : (maxConcentration <= 0.40
          ? 'Maintain periodic quarterly rebalancing between equity growth and fixed income yields.'
          : 'Shift marginal savings into underrepresented asset classes (e.g. Mutual Funds, Bonds) to lower concentration.')
    },
    {
      id: 'retirement',
      name: 'Retirement & FIRE Freedom',
      shortName: 'Freedom',
      score: retirementReadinessScore,
      max: 20,
      pct: (retirementReadinessScore / 20) * 100,
      color: '#f59e0b', // amber
      icon: '⏳',
      status: grossAssets === 0 ? 'No Data' : (retirementReadinessScore >= 18 ? 'Full Independence' : retirementReadinessScore >= 14 ? 'On Track' : 'Gap Exists'),
      primaryKpi: grossAssets === 0 ? '0.0x Annual Spend' : `${freedomMultiple.toFixed(1)}x Annual Spend`,
      kpiLabel: 'Freedom Multiple (4% SWR Safe)',
      formulaText: 'Investable Assets / Annual Living Burn (Target: ≥ 25x Spend)',
      insight: grossAssets === 0
        ? 'No investable corpus recorded yet. Accumulate investments toward the 25x annual spend freedom multiple benchmark.'
        : (freedomMultiple >= 25 
          ? `With ${freedomMultiple.toFixed(1)}x annual expenses in investable assets, financial independence is fully secured.`
          : `Current investable corpus covers ${freedomMultiple.toFixed(1)}x expenses against the ${targetMultiple}x age benchmark.`),
      metrics: [
        { label: 'Investable Corpus', value: investableAssets },
        { label: 'Annual Living Burn', value: annualExpenses },
        { label: 'Freedom Multiple', value: `${freedomMultiple.toFixed(1)}x` },
        { label: '4% SWR Coverage', value: `${swrCoverageRate.toFixed(1)}%` }
      ],
      recommendation: grossAssets === 0
        ? 'Start tracking monthly investments and mutual funds toward your retirement corpus.'
        : (freedomMultiple >= 25
          ? 'Corpus is self-sustaining. Review tax efficiency and legacy transfer structures.'
          : 'Increase monthly equity SIP contributions to accelerate trajectory toward 25x freedom multiple.')
    },
    {
      id: 'protection',
      name: 'Protection & Insurance',
      shortName: 'Protection',
      score: protectionScore,
      max: 20,
      pct: (protectionScore / 20) * 100,
      color: '#06b6d4', // cyan
      icon: '🛡️',
      status: grossAssets === 0 ? 'No Data' : (protectionScore >= 16 ? 'Well Protected' : protectionScore >= 12 ? 'Moderate' : 'Under-Insured'),
      primaryKpi: healthCover > 0
        ? `₹${(healthCover / 100000).toFixed(0)}L Health Cover`
        : (grossAssets >= 50000000 ? 'Self-Insured Tier' : (grossAssets === 0 ? 'No Policies' : 'Uninsured')),
      kpiLabel: 'Family Shield Adequacy',
      formulaText: 'Comprehensive Health Cover + Term Multiplier + Asset Shield',
      insight: grossAssets === 0
        ? 'No insurance policies recorded yet. Add comprehensive health and term life insurance to protect your family.'
        : (isRetireeOrIndependent 
          ? 'Substantial net worth and sovereign liquid assets provide an impenetrable self-insurance barrier.'
          : (healthCover >= 1000000 
            ? 'Active health insurance floater shields family corpus against major healthcare shocks.' 
            : 'Consider reviewing comprehensive health and term insurance to safeguard wealth creation.')),
      metrics: [
        { label: 'Health Cover', value: healthCover },
        { label: 'Life / Term Cover', value: lifeCover },
        { label: 'Asset Protection Policies', value: `${assetProtectionCount} active` },
        { label: 'Coverage Posture', value: grossAssets === 0 ? 'No Policies' : (isRetireeOrIndependent ? 'Self-Insured / Fortified' : (healthCover > 0 || lifeCover > 0 ? 'Active Policies' : 'Under-Insured')) }
      ],
      recommendation: grossAssets === 0
        ? 'Add your active health, term life, and motor insurance policies.'
        : (isRetireeOrIndependent
          ? 'Maintain high-deductible top-up health insurance for major hospitalizations.'
          : 'Ensure ₹25L+ super top-up health coverage is maintained across all family members.')
    }
  ];

  // ─── 6. Actionable Ranked Recommendations ──────────────────────────────────
  const recommendations = [];

  if (grossAssets === 0) {
    recommendations.push(
      {
        id: 'rec_add_liquid',
        title: 'Add Bank Savings & Fixed Deposits',
        priority: 'HIGH',
        points: 20,
        impact: 'Liquidity Runway',
        color: '#3b82f6',
        icon: '💧',
        detail: 'Record your bank accounts and fixed deposits to establish your emergency liquidity runway.',
        cta: 'Add Liquid Assets',
        targetSection: 'savings'
      },
      {
        id: 'rec_add_investments',
        title: 'Add Investments & Mutual Funds',
        priority: 'HIGH',
        points: 20,
        impact: 'Wealth Creation',
        color: '#10b981',
        icon: '📈',
        detail: 'Add your stocks, mutual funds, and retirement accounts to unlock portfolio diversification tracking.',
        cta: 'Add Mutual Funds',
        targetSection: 'mf'
      },
      {
        id: 'rec_add_insurance',
        title: 'Record Health & Term Insurance Policies',
        priority: 'MEDIUM',
        points: 20,
        impact: 'Family Risk Shield',
        color: '#06b6d4',
        icon: '🛡️',
        detail: 'Track active health and term life policies to evaluate your family protection score.',
        cta: 'Add Insurance',
        targetSection: 'insurance'
      }
    );
  } else {
    if (runwayMonths < 12) {
      recommendations.push({
        id: 'rec_liquidity',
        title: 'Expand Emergency Cash Buffer to 12 Months',
        priority: 'HIGH',
        points: Math.min(6, Math.round(14 - runwayScore)),
        impact: 'Liquidity Uplift',
        color: '#3b82f6',
        icon: '💧',
        detail: `Your current liquid reserves provide ${runwayMonths.toFixed(1)} months of runway. Increasing reserves to 12 months provides total market insulation.`,
        cta: 'View Liquid Assets',
        targetSection: 'savings'
      });
    }

    if (totalLiabilities > 0 && debtToAsset > 0.15) {
      recommendations.push({
        id: 'rec_debt',
        title: 'Accelerate High-Interest Debt Paydown',
        priority: 'HIGH',
        points: Math.min(6, Math.round(20 - debtScore)),
        impact: 'Solvency Uplift',
        color: '#ef4444',
        icon: '💳',
        detail: `Debt represents ${(debtToAsset * 100).toFixed(1)}% of total assets. Reducing outstanding loans will enhance solvency and lower cash flow drag.`,
        cta: 'Manage Loans',
        targetSection: 'loans'
      });
    }

    if (maxConcentration > 0.40) {
      recommendations.push({
        id: 'rec_diversification',
        title: 'Rebalance High Asset Concentration',
        priority: 'MEDIUM',
        points: Math.min(5, Math.round(20 - diversificationScore)),
        impact: 'Diversification Uplift',
        color: '#8b5cf6',
        icon: '⚖️',
        detail: `Your largest single holding category accounts for ${(maxConcentration * 100).toFixed(1)}% of your portfolio. Rebalance into diversified growth assets.`,
        cta: 'Rebalance Assets',
        targetSection: 'assets'
      });
    }

    if (freedomMultiple < 25) {
      const monthlySipEst = Math.max(5000, Math.round((annualExpenses * 0.15) / 12));
      recommendations.push({
        id: 'rec_sip',
        title: 'Boost Monthly SIPs Toward 25x Freedom Multiple',
        priority: 'MEDIUM',
        points: Math.min(6, Math.round(20 - retirementReadinessScore)),
        impact: 'Retirement Acceleration',
        color: '#f59e0b',
        icon: '📈',
        detail: `At ${freedomMultiple.toFixed(1)}x annual living expenses, increasing systematic investments by ₹${monthlySipEst.toLocaleString('en-IN')}/month accelerates your journey toward financial freedom.`,
        cta: 'Review Retirement Plan',
        targetSection: 'retirement'
      });
    }

    if (protectionScore < 16 && !isRetireeOrIndependent) {
      recommendations.push({
        id: 'rec_insurance',
        title: 'Enhance Family Health & Term Cover',
        priority: 'MEDIUM',
        points: Math.min(5, Math.round(20 - protectionScore)),
        impact: 'Risk Shield Uplift',
        color: '#06b6d4',
        icon: '🛡️',
        detail: 'Ensure adequate super top-up health insurance and term life coverage to protect your family investment corpus from unforeseen shocks.',
        cta: 'Manage Insurance',
        targetSection: 'insurance'
      });
    }

    // Default maintenance note if in top fortress tier
    if (recommendations.length === 0) {
      recommendations.push({
        id: 'rec_fortress',
        title: 'Portfolio Running at Peak Private Wealth Efficiency',
        priority: 'MAINTENANCE',
        points: 2,
        impact: 'Estate & Tax Shield',
        color: '#10b981',
        icon: '💎',
        detail: 'All five fitness dimensions are performing in the top 5th percentile. Maintain quarterly rebalancing and family office governance.',
        cta: 'View Reports',
        targetSection: 'reports'
      });
    }
  }

  // ─── 7. Monthly Historical Trajectory & Future Projection ───────────────────
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const monthlySavings = Math.max(0, (annualIncome - annualExpenses) / 12);
  const monthlyTimeline = [];

  if (grossAssets === 0) {
    for (let i = 0; i < 12; i++) {
      const monthsAgo = 11 - i;
      const targetDate = new Date(currentYear, currentMonth - monthsAgo, 1);
      const monthKey = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}`;
      const monthLabel = targetDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      const shortMonth = targetDate.toLocaleDateString('en-US', { month: 'short' });

      monthlyTimeline.push({
        monthIndex: i,
        monthsAgo,
        monthKey,
        monthLabel,
        shortMonth,
        year: targetDate.getFullYear(),
        score: 0,
        tier: getFinScoreTier(0),
        netWorth: 0,
        grossAssets: 0,
        liquidAssets: 0,
        runwayMonths: 0,
        freedomMultiple: 0,
        debtToAsset: 0,
        pillars: {
          liquidity: 0,
          solvency: 0,
          diversification: 0,
          retirement: 0,
          protection: 0
        },
        isCurrent: i === 11,
        hasRealSnapshot: false
      });
    }
  } else {
    for (let i = 0; i < 12; i++) {
      const monthsAgo = 11 - i;
      const targetDate = new Date(currentYear, currentMonth - monthsAgo, 1);
      const monthKey = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}`;
      const monthLabel = targetDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
      const shortMonth = targetDate.toLocaleDateString('en-US', { month: 'short' });

      if (i === 11) {
        // Current Month (Exact live values)
        monthlyTimeline.push({
          monthIndex: 11,
          monthsAgo: 0,
          monthKey,
          monthLabel,
          shortMonth,
          year: targetDate.getFullYear(),
          score: totalScore,
          tier: tier,
          netWorth,
          grossAssets,
          liquidAssets,
          runwayMonths: Number(runwayMonths.toFixed(1)),
          freedomMultiple: Number(freedomMultiple.toFixed(1)),
          debtToAsset: Number(debtToAsset.toFixed(3)),
          pillars: {
            liquidity: liquidityScore,
            solvency: debtScore,
            diversification: diversificationScore,
            retirement: retirementReadinessScore,
            protection: protectionScore
          },
          isCurrent: true,
          hasRealSnapshot: false
        });
        continue;
      }

      // Check for matching snapshot in database
      const matchingSnapshot = (snapshots || []).find(s => {
        const sDate = String(s.snapshotDate || s.date || '');
        return sDate.startsWith(monthKey);
      });

      let estGrossAssets, estLiabilities, estNetWorth, estLiquid, estInvestable;

      if (matchingSnapshot && (matchingSnapshot.totalAssets || matchingSnapshot.netWorth)) {
        estGrossAssets = Number(matchingSnapshot.totalAssets || matchingSnapshot.totals?.totalAssets || matchingSnapshot.netWorth || 0);
        estLiabilities = Number(matchingSnapshot.totalLiabilities || matchingSnapshot.totals?.totalLiabilities || 0);
        estNetWorth = Number(matchingSnapshot.netWorth || matchingSnapshot.totals?.netWorth || (estGrossAssets - estLiabilities));
        estLiquid = Number(matchingSnapshot.savings || matchingSnapshot.totals?.savings || 0) + Number(matchingSnapshot.fd || matchingSnapshot.totals?.fd || 0);
        estInvestable = estLiquid + Number(matchingSnapshot.stocks || matchingSnapshot.totals?.stocks || 0) + Number(matchingSnapshot.mf || matchingSnapshot.totals?.mf || 0);
      } else {
        // Actuarial back-cast: assets compounded backwards from historical savings and returns
        const compoundDiscount = Math.pow(1 + 0.0075, monthsAgo);
        estGrossAssets = Math.max(0, Math.round((grossAssets - (monthlySavings * monthsAgo * 0.8)) / compoundDiscount));
        // Amortized loans were slightly higher in the past
        estLiabilities = Math.min(estGrossAssets * 0.7, Math.round(totalLiabilities + (totalLiabilities * 0.012 * monthsAgo)));
        estNetWorth = estGrossAssets - estLiabilities;
        const assetRatio = estGrossAssets / Math.max(grossAssets, 1);
        estLiquid = Math.max(0, Math.round(liquidAssets * assetRatio));
        estInvestable = Math.max(0, Math.round(investableAssets * assetRatio));
      }

      // Pillar 1: Liquidity Runway
      const estRunway = estLiquid / Math.max(monthlyExpenses, 1);
      let p1 = 0;
      if (estRunway >= 12) p1 = 20;
      else if (estRunway >= 6) p1 = 14 + (6 * (estRunway - 6)) / 6;
      else if (estRunway >= 3) p1 = 8 + (6 * (estRunway - 3)) / 3;
      else p1 = Math.max(0, (estRunway / 3) * 8);

      // Pillar 2: Solvency & Debt
      const estDta = estGrossAssets > 0 ? estLiabilities / estGrossAssets : 0;
      let p2 = 0;
      if (estLiabilities === 0) p2 = 20;
      else if (estDta <= 0.15) p2 = 18 + 2 * (1 - (estDta / 0.15));
      else if (estDta <= 0.30) p2 = 14 + 4 * (1 - ((estDta - 0.15) / 0.15));
      else if (estDta <= 0.50) p2 = 8 + 6 * (1 - ((estDta - 0.30) / 0.20));
      else p2 = Math.max(0, 8 * (1 - ((estDta - 0.50) / 0.50)));

      // Pillar 3: Diversification (gradual rebalancing trend)
      const p3 = Math.max(0, Math.min(20, Math.round(diversificationScore - (monthsAgo * 0.15))));

      // Pillar 4: Freedom Multiple
      const estFreedomMult = annualExpenses > 0 ? (estInvestable / annualExpenses) : 0;
      let p4 = 0;
      if (estFreedomMult >= targetMultiple) p4 = 20;
      else p4 = (estFreedomMult / targetMultiple) * 20;

      // Pillar 5: Protection
      const p5 = protectionScore;

      const monthScore = clamp(Math.round(p1 + p2 + p3 + p4 + p5), 0, 100);

      monthlyTimeline.push({
        monthIndex: i,
        monthsAgo,
        monthKey,
        monthLabel,
        shortMonth,
        year: targetDate.getFullYear(),
        score: monthScore,
        tier: getFinScoreTier(monthScore),
        netWorth: Math.round(estNetWorth),
        grossAssets: Math.round(estGrossAssets),
        liquidAssets: Math.round(estLiquid),
        runwayMonths: Number(estRunway.toFixed(1)),
        freedomMultiple: Number(estFreedomMult.toFixed(1)),
        debtToAsset: Number(estDta.toFixed(3)),
        pillars: {
          liquidity: clamp(Math.round(p1), 0, 20),
          solvency: clamp(Math.round(p2), 0, 20),
          diversification: clamp(Math.round(p3), 0, 20),
          retirement: clamp(Math.round(p4), 0, 20),
          protection: clamp(Math.round(p5), 0, 20)
        },
        isCurrent: false,
        hasRealSnapshot: !!matchingSnapshot
      });
    }
  }

  const monthlyTrend = monthlyTimeline.map(m => m.score);
  const yearlyGrowth = totalScore - monthlyTrend[0];

  const projected3YrScore = grossAssets === 0 ? 0 : clamp(
    Math.round(totalScore + Math.max(2, (20 - liquidityScore) * 0.5 + (20 - diversificationScore) * 0.4 + (20 - retirementReadinessScore) * 0.3)),
    0,
    100
  );

  return {
    totalScore,
    tier,
    pillars,
    recommendations,
    monthlyTrend,
    monthlyTimeline,
    yearlyGrowth,
    projected3YrScore,
    aggregates: {
      grossAssets,
      totalLiabilities,
      netWorth,
      liquidAssets,
      investableAssets,
      annualIncome,
      annualExpenses,
      monthlyExpenses,
      runwayMonths,
      debtToAsset,
      freedomMultiple,
      swrCoverageRate,
      hhi,
      diversificationIndex,
      maxConcentration,
      activeBucketCount
    }
  };
}

/**
 * Simulates real-time scenario adjustments on the live FinScore:
 * - monthlySipUplift (+₹X / mo)
 * - liquidReserveInjection (+₹X)
 * - debtReductionPct (0 to 100%)
 * - equityRebalancePct (0 to 30%)
 */
export function simulateFinScoreScenario(baseDataset, {
  monthlySipUplift = 0,
  liquidReserveInjection = 0,
  debtReductionPct = 0,
  equityRebalancePct = 0
} = {}) {
  // Clone dataset
  const simulated = JSON.parse(JSON.stringify(baseDataset));

  // 1. Liquid Reserve Injection
  if (liquidReserveInjection > 0) {
    if (!simulated.savings) simulated.savings = [];
    simulated.savings.push({
      id: 'sim_liquid_boost',
      balance: Number(liquidReserveInjection)
    });
  }

  // 2. Debt Reduction
  if (debtReductionPct > 0 && Array.isArray(simulated.loans)) {
    const factor = Math.max(0, 1 - (debtReductionPct / 100));
    simulated.loans = simulated.loans.map(l => ({
      ...l,
      current_outstanding: Number(l.current_outstanding ?? l.outstanding ?? l.outstanding_amount ?? l.principal ?? 0) * factor,
      outstanding_amount: Number(l.outstanding_amount ?? l.principal ?? 0) * factor,
      principal: Number(l.principal || l.outstanding_amount || 0) * factor
    }));
  }

  // 3. Monthly SIP Uplift (projects 2 years of accelerated compounding)
  if (monthlySipUplift > 0) {
    const addedInvestable = Number(monthlySipUplift) * 24 * 1.08; // 2 yrs + return
    if (!simulated.mf) simulated.mf = [];
    simulated.mf.push({
      id: 'sim_sip_boost',
      marketValue: addedInvestable
    });
  }

  // 4. Equity Rebalance (shift physical property to liquid mutual funds)
  if (equityRebalancePct > 0 && Array.isArray(simulated.property) && simulated.property.length > 0) {
    const propTotal = simulated.property.reduce((s, p) => s + Number(p.marketValue || p.market_value || 0), 0);
    const shiftAmt = propTotal * (equityRebalancePct / 100);
    if (shiftAmt > 0) {
      const remainingFactor = Math.max(0, 1 - (equityRebalancePct / 100));
      simulated.property = simulated.property.map(p => ({
        ...p,
        marketValue: Number(p.marketValue || p.market_value || 0) * remainingFactor,
        market_value: Number(p.market_value || p.marketValue || 0) * remainingFactor
      }));
      if (!simulated.mf) simulated.mf = [];
      simulated.mf.push({
        id: 'sim_rebalance_mf',
        marketValue: shiftAmt
      });
    }
  }

  const simulatedResult = calculateComprehensiveFinScore(simulated);
  return simulatedResult;
}

/**
 * Generates SVG radar chart polygon vertices for 5 or 6 dimensions.
 */
export function generateRadarVertices(pillars = [], radius = 100, cx = 140, cy = 140) {
  const count = pillars.length || 5;
  const angleStep = (2 * Math.PI) / count;
  
  // Benchmark standard for Top 10% private wealth
  const benchmarkPcts = [95, 95, 88, 92, 85]; // Liquidity, Solvency, Diversification, Freedom, Protection

  const userPoints = [];
  const benchmarkPoints = [];
  const targetPoints = [];
  const axisLines = [];
  const axisLabels = [];

  pillars.forEach((pillar, i) => {
    const angle = i * angleStep - Math.PI / 2; // start from top
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    // Axis outer point
    const outerX = cx + radius * cos;
    const outerY = cy + radius * sin;
    axisLines.push({ x1: cx, y1: cy, x2: outerX, y2: outerY });

    // Label coordinates
    const labelRadius = radius + 24;
    axisLabels.push({
      x: cx + labelRadius * cos,
      y: cy + labelRadius * sin,
      label: pillar.shortName,
      score: `${pillar.score}/${pillar.max}`,
      align: Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end'
    });

    // User score point
    const userPct = clamp(pillar.pct, 10, 100) / 100;
    const userX = cx + (radius * userPct) * cos;
    const userY = cy + (radius * userPct) * sin;
    userPoints.push(`${userX.toFixed(1)},${userY.toFixed(1)}`);

    // Benchmark point
    const benchPct = (benchmarkPcts[i] || 90) / 100;
    const benchX = cx + (radius * benchPct) * cos;
    const benchY = cy + (radius * benchPct) * sin;
    benchmarkPoints.push(`${benchX.toFixed(1)},${benchY.toFixed(1)}`);

    // Target 100% point
    targetPoints.push(`${outerX.toFixed(1)},${outerY.toFixed(1)}`);
  });

  return {
    userPolygon: userPoints.join(' '),
    benchmarkPolygon: benchmarkPoints.join(' '),
    targetPolygon: targetPoints.join(' '),
    axisLines,
    axisLabels
  };
}
