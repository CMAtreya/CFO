// Finance engines: compound interest, FD maturity, SIP, CAGR helpers, Net Worth, Allocation, and Retirement simulations
// All rates are in percentage (e.g., 7.5 for 7.5%) or decimal as specified

export function formatINR(amount, compact = false) {
  const n = Math.round(Number(amount) || 0); // rupees should never show fractional paise in summary UI
  const absNum = Math.abs(n);
  const prefix = n < 0 ? '-' : '';
  if (compact) {
    if (absNum >= 1e7) {
      const cr = absNum / 1e7;
      return `${prefix}₹${cr % 1 === 0 ? cr.toFixed(0) : cr.toFixed(cr >= 10 ? 1 : 2)} Cr`;
    }
    if (absNum >= 1e5) {
      const l = absNum / 1e5;
      return `${prefix}₹${l % 1 === 0 ? l.toFixed(0) : l.toFixed(l >= 10 ? 1 : 2)} L`;
    }
    return `${prefix}₹${absNum.toLocaleString('en-IN')}`;
  }
  return `${prefix}₹${absNum.toLocaleString('en-IN')}`;
}

export function fvCompoundPeriodic(principal, annualRatePct, years, compoundingPerYear = 1) {
  const r = annualRatePct / 100;
  const n = compoundingPerYear;
  const N = Math.max(0, Math.round(n * years));
  if (N === 0) return principal;
  return principal * Math.pow(1 + r / n, N);
}

export function fvCompoundMonthly(principal, annualRatePct, years, monthlyContribution = 0) {
  // monthly compounding and monthly contributions (contrib at period end)
  const r = annualRatePct / 100;
  const m = 12;
  const N = Math.max(0, Math.round(m * years));
  const i = r / m;
  const fvPrincipal = principal * Math.pow(1 + i, N);
  if (monthlyContribution === 0) return fvPrincipal;
  const fvContrib = monthlyContribution * ((Math.pow(1 + i, N) - 1) / i);
  return fvPrincipal + fvContrib;
}

export function sipFutureValue(monthlyAmount, annualRatePct, years, stepUpPercent = 0) {
  // simple SIP with optional annual step-up on the SIP amount
  const r = annualRatePct / 100;
  const m = 12;
  let total = 0;
  let currentMonthly = monthlyAmount;
  for (let y = 0; y < years; y++) {
    // value after one year of contributions
    for (let month = 0; month < 12; month++) {
      const periodsLeft = (years - y) * 12 - month;
      total += currentMonthly * Math.pow(1 + r / m, periodsLeft);
    }
    currentMonthly *= 1 + stepUpPercent / 100;
  }
  return total;
}

export function generateYearlyScheduleCompoundMonthly(principal, annualRatePct, years, monthlyContribution = 0) {
  const schedule = [];
  for (let y = 1; y <= Math.max(1, Math.floor(years)); y++) {
    const closing = fvCompoundMonthly(principal, annualRatePct, y, monthlyContribution);
    const opening = fvCompoundMonthly(principal, annualRatePct, y - 1, monthlyContribution || 0);
    const interest = closing - opening - monthlyContribution * 12;
    const appreciation = closing - opening - monthlyContribution * 12;
    schedule.push({ year: new Date().getFullYear() + y, principalBalance: opening, yieldGenerated: interest, appreciation, closingValue: closing });
  }
  return schedule;
}

export function cagr(startValue, endValue, years) {
  if (startValue <= 0 || years <= 0) return 0;
  return Math.pow(endValue / startValue, 1 / years) - 1;
}

/**
 * Centralized Loan Status Calculation
 * Possible statuses: 'ACTIVE', 'CLOSED', 'MATURED', 'OVERDUE', 'PRE-CLOSURE', 'UPCOMING'
 */
export function calculateLoanStatus(loan, asOfDate = new Date()) {
  if (!loan) return 'CLOSED';
  const today = (asOfDate instanceof Date) 
    ? asOfDate 
    : (typeof asOfDate === 'string' && asOfDate ? new Date(asOfDate) : (typeof asOfDate === 'number' && asOfDate > 1000000000 ? new Date(asOfDate) : new Date()));
  const rawStatus = String(loan.status || '').trim().toUpperCase();

  if (rawStatus === 'CLOSED' || rawStatus === 'PAID' || rawStatus === 'SETTLED') {
    return 'CLOSED';
  }
  if (rawStatus === 'PRE-CLOSURE' || rawStatus === 'PRECLOSURE' || rawStatus === 'PRE_CLOSURE') {
    return 'PRE-CLOSURE';
  }

  // Check contractual maturity date
  const maturityStr = loan.maturity_date || loan.maturityDate || loan.endDate;
  if (maturityStr) {
    const matDate = new Date(maturityStr);
    if (!isNaN(matDate.getTime()) && matDate < today) {
      return 'MATURED';
    }
  }

  // Check start / disbursement date
  const startStr = loan.disbursement_date || loan.startDate || loan.start_date;
  if (startStr) {
    const startDate = new Date(startStr);
    if (!isNaN(startDate.getTime()) && startDate > today) {
      return 'UPCOMING';
    }
  }

  // Check overdue flag
  if (rawStatus === 'OVERDUE' || loan.is_overdue || loan.isOverdue) {
    return 'OVERDUE';
  }

  const outstanding = Number(loan.current_outstanding ?? loan.outstanding ?? loan.outstanding_amount ?? 0);
  if (outstanding <= 0) {
    return 'CLOSED';
  }

  return 'ACTIVE';
}

export function isLoanActive(loan, asOfDate = new Date()) {
  const st = calculateLoanStatus(loan, asOfDate);
  const outstanding = Number(loan.current_outstanding ?? loan.outstanding ?? loan.outstanding_amount ?? 0);
  return (st === 'ACTIVE' || st === 'OVERDUE') && outstanding > 0;
}

export function calculateTotalSanctioned(loans = []) {
  if (!Array.isArray(loans)) return 0;
  return loans.reduce((sum, loan) => {
    const sanctioned = Number(loan.sanctioned_amount ?? loan.sanctionedAmount ?? loan.original_principal ?? loan.principal ?? 0);
    return sum + (sanctioned > 0 ? sanctioned : 0);
  }, 0);
}

export function calculateActiveDebt(loans = [], asOfDate = new Date()) {
  if (!Array.isArray(loans)) return 0;
  return loans.reduce((sum, loan) => {
    if (isLoanActive(loan, asOfDate)) {
      const outstanding = Number(loan.current_outstanding ?? loan.outstanding ?? loan.outstanding_amount ?? 0);
      return sum + (outstanding > 0 ? outstanding : 0);
    }
    return sum;
  }, 0);
}

export function calculateTotalActiveEMI(loans = [], asOfDate = new Date()) {
  if (!Array.isArray(loans)) return 0;
  return loans.reduce((sum, loan) => {
    if (isLoanActive(loan, asOfDate)) {
      const emi = Number(loan.EMI ?? loan.emi ?? loan.monthlyEMI ?? 0);
      return sum + (emi > 0 ? emi : 0);
    }
    return sum;
  }, 0);
}

export function calculateDebtToAssetRatio(totalDebt, totalAssets) {
  const d = Number(totalDebt) || 0;
  const a = Number(totalAssets) || 0;
  return a > 0 ? (d / a) * 100 : 0;
}

export function calculateDebtToIncomeRatio(monthlyActiveEMI, monthlyGrossIncome) {
  const emi = Number(monthlyActiveEMI) || 0;
  const inc = Number(monthlyGrossIncome) || 0;
  return inc > 0 ? (emi / inc) * 100 : 0;
}

/**
 * Standard Reducing-Balance Monthly Amortization Engine
 */
export function calculateLoanAmortization(loan, options = {}) {
  const p = Number(loan?.current_outstanding ?? loan?.outstanding ?? loan?.outstanding_amount ?? 0);
  const annualRate = Number(loan?.interest_rate ?? loan?.rate ?? 0);
  let emi = Number(loan?.EMI ?? loan?.emi ?? 0);

  if (p <= 0 || annualRate <= 0) {
    return {
      schedule: [],
      totalInterest: 0,
      totalPrincipal: p,
      totalPayable: p,
      payoffDate: loan?.maturity_date || loan?.endDate || new Date().toISOString().split('T')[0],
      monthsRemaining: 0,
      monthlyInterest: 0,
      monthlyPrincipal: 0,
      balanceAtMonths: () => 0
    };
  }

  const monthlyRate = (annualRate / 100) / 12;

  // Fallback / sanity check for EMI
  if (emi <= p * monthlyRate) {
    // If EMI is insufficient to cover monthly interest, assume 120-month standard amortization
    emi = Math.round((p * monthlyRate * Math.pow(1 + monthlyRate, 120)) / (Math.pow(1 + monthlyRate, 120) - 1));
  }

  const extraEMIYearly = Number(options.extraEMIYearly || 0); // extra EMI paid once per 12 months
  const extraMonthly = Number(options.extraMonthly || 0);
  const lumpSum = options.lumpSum ? { amount: Number(options.lumpSum.amount || 0), month: Number(options.lumpSum.month || 1) } : null;

  let balance = p;
  let totalInterest = 0;
  let totalPrincipal = 0;
  const schedule = [];
  const startYear = new Date().getFullYear();
  const startMonth = new Date().getMonth(); // 0-indexed

  let monthIndex = 1;
  const maxMonths = 360; // 30-year safety ceiling

  while (balance > 0.01 && monthIndex <= maxMonths) {
    const openingBalance = balance;
    const interestPayment = openingBalance * monthlyRate;

    let plannedPayment = emi + extraMonthly;
    if (extraEMIYearly > 0 && monthIndex % 12 === 0) {
      plannedPayment += extraEMIYearly;
    }
    if (lumpSum && monthIndex === lumpSum.month && lumpSum.amount > 0) {
      plannedPayment += lumpSum.amount;
    }

    let principalPayment = plannedPayment - interestPayment;
    if (principalPayment >= openingBalance) {
      principalPayment = openingBalance;
      plannedPayment = openingBalance + interestPayment;
      balance = 0;
    } else {
      balance = openingBalance - principalPayment;
    }

    totalInterest += interestPayment;
    totalPrincipal += principalPayment;

    const dateObj = new Date(startYear, startMonth + monthIndex, 0);
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    const monthName = dateObj.toLocaleString('en-US', { month: 'short' });

    schedule.push({
      monthIndex,
      year: y,
      monthName,
      date: `${y}-${m}-${d}`,
      openingBalance: Math.round(openingBalance),
      payment: Math.round(plannedPayment),
      interest: Math.round(interestPayment),
      principal: Math.round(principalPayment),
      closingBalance: Math.round(balance),
      totalInterestToDate: Math.round(totalInterest),
      totalPrincipalToDate: Math.round(totalPrincipal)
    });

    monthIndex++;
  }

  const finalEntry = schedule[schedule.length - 1];
  const payoffDate = finalEntry ? finalEntry.date : (loan?.maturity_date || loan?.endDate || new Date().toISOString().split('T')[0]);

  return {
    schedule,
    totalInterest: Math.round(totalInterest),
    totalRemainingInterest: Math.round(totalInterest),
    totalPrincipal: Math.round(totalPrincipal),
    totalPayable: Math.round(totalPrincipal + totalInterest),
    payoffDate,
    monthsRemaining: schedule.length,
    monthlyInterest: schedule.length > 0 ? schedule[0].interest : 0,
    monthlyPrincipal: schedule.length > 0 ? schedule[0].principal : 0,
    balanceAtMonth: (targetMonth) => {
      if (targetMonth <= 0) return p;
      if (targetMonth > schedule.length) return 0;
      return schedule[targetMonth - 1]?.closingBalance || 0;
    }
  };
}

/**
 * Combined Portfolio Amortization Engine
 */
export function calculatePortfolioAmortization(loans = [], options = {}) {
  const activeLoans = (loans || []).filter(l => isLoanActive(l));
  if (!activeLoans.length) {
    return {
      totalOutstanding: 0,
      totalActiveEMI: 0,
      totalRemainingInterest: 0,
      debtFreeDate: 'Debt Free',
      projection5Yr: 0,
      projection10Yr: 0,
      projection15Yr: 0,
      yearlyOutflows: []
    };
  }

  let totalOutstanding = 0;
  let totalActiveEMI = 0;
  let totalRemainingInterest = 0;
  let latestPayoffDate = '';
  let maxPayoffTime = 0;

  let balanceAt60 = 0;
  let balanceAt120 = 0;
  let balanceAt180 = 0;

  const loanAmortizations = activeLoans.map(loan => {
    const amort = calculateLoanAmortization(loan, options);
    const o = Number(loan.current_outstanding ?? loan.outstanding ?? 0);
    const emi = Number(loan.EMI ?? loan.emi ?? 0);

    totalOutstanding += o;
    totalActiveEMI += emi;
    totalRemainingInterest += amort.totalInterest;

    const payoffTime = new Date(amort.payoffDate).getTime();
    if (payoffTime > maxPayoffTime) {
      maxPayoffTime = payoffTime;
      latestPayoffDate = amort.payoffDate;
    }

    balanceAt60 += amort.balanceAtMonth(60);
    balanceAt120 += amort.balanceAtMonth(120);
    balanceAt180 += amort.balanceAtMonth(180);

    return { loan, amort };
  });

  // Calculate annual principal vs interest components across total debt tenure
  const yearlyOutflows = [1, 3, 5, 10].map(yr => {
    const targetMonth = yr * 12;
    let yrPrincipal = 0;
    let yrInterest = 0;

    loanAmortizations.forEach(({ amort }) => {
      const fromM = Math.max(0, targetMonth - 12);
      const toM = Math.min(amort.schedule.length, targetMonth);
      for (let m = fromM; m < toM; m++) {
        yrPrincipal += amort.schedule[m]?.principal || 0;
        yrInterest += amort.schedule[m]?.interest || 0;
      }
    });

    const yrTotal = yrPrincipal + yrInterest;
    const principalPct = yrTotal > 0 ? Math.round((yrPrincipal / yrTotal) * 100) : 50;
    const interestPct = yrTotal > 0 ? Math.max(0, 100 - principalPct) : 50;

    return {
      year: yr,
      principal: yrPrincipal,
      interest: yrInterest,
      principalPct,
      interestPct
    };
  });

  return {
    totalOutstanding,
    totalActiveEMI,
    totalRemainingInterest,
    debtFreeDate: latestPayoffDate || '2035-05-31',
    projection5Yr: balanceAt60,
    projection10Yr: balanceAt120,
    projection15Yr: balanceAt180,
    yearlyOutflows,
    loanAmortizations
  };
}

/**
 * Prepayment Impact Simulation Engine
 */
export function calculatePrepaymentImpact(loans = [], customLumpSum = 100000) {
  const activeLoans = (loans || []).filter(l => isLoanActive(l));
  if (!activeLoans.length) {
    return {
      extraEMIMonthsSaved: 0,
      extraEMIInterestSaved: 0,
      lumpMonthsSaved: 0,
      lumpInterestSaved: 0
    };
  }

  // 1. Baseline Portfolio
  const baseline = calculatePortfolioAmortization(activeLoans);

  // 2. Extra EMI per year strategy (allocated proportionally to highest rate active loan)
  let extraEMIInterestSavedTotal = 0;
  let maxMonthsSavedExtra = 0;

  activeLoans.forEach(loan => {
    const baseAmort = calculateLoanAmortization(loan);
    const emi = Number(loan.EMI ?? loan.emi ?? 0);
    const extraAmort = calculateLoanAmortization(loan, { extraEMIYearly: emi });
    const interestSaved = Math.max(0, baseAmort.totalInterest - extraAmort.totalInterest);
    const monthsSaved = Math.max(0, baseAmort.monthsRemaining - extraAmort.monthsRemaining);

    extraEMIInterestSavedTotal += interestSaved;
    if (monthsSaved > maxMonthsSavedExtra) {
      maxMonthsSavedExtra = monthsSaved;
    }
  });

  // 3. Custom Lump Sum Prepayment (applied against highest interest active loan)
  let lumpInterestSavedTotal = 0;
  let maxMonthsSavedLump = 0;

  // Find highest interest rate loan
  const sortedByRate = [...activeLoans].sort((a, b) => Number(b.rate || b.interest_rate || 0) - Number(a.rate || a.rate || 0));
  const primaryTargetLoan = sortedByRate[0];

  if (primaryTargetLoan) {
    const baseAmort = calculateLoanAmortization(primaryTargetLoan);
    const lumpAmort = calculateLoanAmortization(primaryTargetLoan, { lumpSum: { amount: Number(customLumpSum) || 100000, month: 1 } });
    lumpInterestSavedTotal = Math.max(0, baseAmort.totalInterest - lumpAmort.totalInterest);
    maxMonthsSavedLump = Math.max(0, baseAmort.monthsRemaining - lumpAmort.monthsRemaining);
  }

  return {
    extraEMIMonthsSaved: maxMonthsSavedExtra,
    extraEMIInterestSaved: extraEMIInterestSavedTotal,
    lumpMonthsSaved: maxMonthsSavedLump,
    lumpInterestSaved: lumpInterestSavedTotal
  };
}

/**
 * Refinancing Benefit Calculation
 */
export function calculateRefinancingBenefit(loan, targetRate, processingFeeStr = '0.50%') {
  if (!loan || !targetRate) return null;
  const outstanding = Number(loan.current_outstanding ?? loan.outstanding ?? 0);
  const currentEMI = Number(loan.EMI ?? loan.emi ?? 0);
  const userRate = Number(loan.interest_rate ?? loan.rate ?? 0);

  if (outstanding <= 0 || userRate <= 0 || targetRate >= userRate) return null;

  const currentAmort = calculateLoanAmortization(loan);
  const remMonths = currentAmort.monthsRemaining || 120;

  const newMonthlyRate = (targetRate / 100) / 12;
  let newEMI = 0;
  if (newMonthlyRate > 0) {
    newEMI = Math.round((outstanding * newMonthlyRate * Math.pow(1 + newMonthlyRate, remMonths)) / (Math.pow(1 + newMonthlyRate, remMonths) - 1));
  } else {
    newEMI = Math.round(outstanding / remMonths);
  }

  const newAmort = calculateLoanAmortization({
    ...loan,
    interest_rate: targetRate,
    rate: targetRate,
    emi: newEMI,
    EMI: newEMI
  });

  const currentRemainingInterest = currentAmort.totalInterest;
  const newRemainingInterest = newAmort.totalInterest;
  const totalInterestSaving = Math.max(0, currentRemainingInterest - newRemainingInterest);
  const monthlySaving = Math.max(0, currentEMI - newEMI);

  // Parse processing fee
  let fee = 0;
  if (typeof processingFeeStr === 'string' && processingFeeStr.includes('%')) {
    const pct = Number(processingFeeStr.replace(/[^0-9.]/g, '')) || 0;
    fee = Math.round((outstanding * pct) / 100);
  } else {
    fee = Number(String(processingFeeStr).replace(/[^0-9.]/g, '')) || 0;
  }

  const netLifetimeSaving = totalInterestSaving - fee;
  const breakEvenMonths = monthlySaving > 0 ? Math.ceil(fee / monthlySaving) : 0;
  const isEconomical = netLifetimeSaving > 0 && breakEvenMonths < remMonths;

  return {
    oldEMI: currentEMI,
    newEMI,
    monthlySaving,
    currentRemainingInterest,
    newRemainingInterest,
    totalInterestSaving,
    fee,
    netLifetimeSaving,
    breakEvenMonths,
    isEconomical
  };
}

/**
 * Repayment Efficiency Scoring Model (0 - 100)
 */
export function calculateRepaymentEfficiencyScore(params = {}) {
  const totalSanctioned = Number(params.totalSanctioned || 0);
  const totalOutstanding = Number(params.totalOutstanding || 0);
  const totalEMI = Number(params.totalEMI || 0);
  const monthlyIncome = Number(params.monthlyIncome || 250000);
  const assetBackedConcentrationPct = Number(params.assetBackedConcentrationPct || 0);
  const totalEstInterest = Number(params.totalEstInterest || 0);

  // 1. Principal Repayment Progress (0 - 35 pts)
  const principalRepaid = Math.max(0, totalSanctioned - totalOutstanding);
  const repayPct = totalSanctioned > 0 ? (principalRepaid / totalSanctioned) : 0;
  const progressScore = Math.min(35, Math.round(repayPct * 35));

  // 2. Debt-to-Income Affordability (0 - 30 pts)
  const dti = monthlyIncome > 0 ? (totalEMI / monthlyIncome) * 100 : 0;
  let dtiScore = 30;
  if (dti > 50) dtiScore = 5;
  else if (dti > 40) dtiScore = 15;
  else if (dti > 30) dtiScore = 24;

  // 3. Interest Burden Ratio (0 - 20 pts)
  const burdenRatio = totalOutstanding > 0 ? (totalEstInterest / totalOutstanding) : 0;
  let burdenScore = 20;
  if (burdenRatio > 0.8) burdenScore = 5;
  else if (burdenRatio > 0.5) burdenScore = 12;
  else if (burdenRatio > 0.3) burdenScore = 16;

  // 4. Asset Backed & Collateral Security (0 - 15 pts)
  const collateralScore = Math.min(15, Math.round((assetBackedConcentrationPct / 100) * 15));

  const totalScore = progressScore + dtiScore + burdenScore + collateralScore;
  return Math.min(100, Math.max(10, totalScore));
}

/**
 * Interest Burden Ratio & Label
 */
export function calculateInterestBurden(totalRemainingInterest, totalActiveDebt) {
  const rem = Number(totalRemainingInterest || 0);
  const debt = Number(totalActiveDebt || 0);
  const ratio = debt > 0 ? (rem / debt) * 100 : 0;
  const label = ratio > 60 ? 'High' : ratio > 35 ? 'Moderate' : 'Low';
  return {
    ratio: Math.round(ratio),
    label,
    formatted: `${Math.round(ratio)}% (${label})`
  };
}

/**
 * Data Integrity Validation for Loan Records
 */
export function validateLoanData(loan) {
  const issues = [];
  if (!loan) return { isValid: false, issues: ['Loan record is null or undefined'] };

  const sanctioned = Number(loan.sanctioned_amount ?? loan.sanctionedAmount ?? loan.principal ?? 0);
  const outstanding = Number(loan.current_outstanding ?? loan.outstanding ?? 0);
  const emi = Number(loan.EMI ?? loan.emi ?? 0);
  const rate = Number(loan.interest_rate ?? loan.rate ?? 0);
  const status = calculateLoanStatus(loan);

  if (outstanding < 0) {
    issues.push(`Negative outstanding balance: ${outstanding}`);
  }
  if (sanctioned > 0 && outstanding > sanctioned) {
    issues.push(`Outstanding balance (₹${outstanding}) exceeds sanctioned amount (₹${sanctioned})`);
  }
  if (!loan.owner_id && !loan.owner && !loan.ownerName) {
    issues.push('Missing loan owner identification');
  }
  if (rate < 0 || rate > 50) {
    issues.push(`Unusual or invalid interest rate: ${rate}%`);
  }
  if (emi < 0) {
    issues.push(`Negative monthly EMI: ${emi}`);
  }
  if (status === 'CLOSED' && emi > 0) {
    issues.push('Closed loan continues to have active EMI configured');
  }
  if (status === 'ACTIVE' && loan.endDate && new Date(loan.endDate) < new Date()) {
    issues.push('Active loan has past maturity date without closure');
  }

  return {
    isValid: issues.length === 0,
    issues
  };
}

/**
 * Shared calculation functions across all modules for Net Worth, Total Assets, Liabilities, and Family Income
 */
export function calculateFamilyNetWorth(dbGetter = null) {
  const get = dbGetter || (typeof window !== 'undefined' && window.DB?.get ? window.DB.get.bind(window.DB) : () => []);
  
  const savings = (get("savings") || []).reduce((s, a) => s + Number(a.balance || a.amount || 0), 0);
  const fd = (get("fd") || []).reduce((s, a) => s + Number(a.principal || a.amount || a.maturityAmt || 0), 0);
  const stocks = (get("stocks") || []).reduce((s, a) => s + (Number(a.valueAtMarket || 0) || (Number(a.qty || a.quantity || 0) * Number(a.cmp || a.current_price || a.avgCost || 0))), 0);
  const mf = (get("mf") || []).reduce((s, a) => s + Number(a.marketValue || a.current_value || ((Number(a.unitBalance || a.units || 0)) * Number(a.nav || a.current_nav || 0)) || a.costValue || 0), 0);
  const retirals = (get("retirals") || []).reduce((s, a) => s + Number(a.currentAmount || a.corpus_amount || a.target_amount || 0), 0);
  const bonds = (get("bonds") || []).reduce((s, a) => s + Number(a.valueAtMarket || a.valueAtCost || (Number(a.quantity || 0) * Number(a.purchase_price || a.face_value || 0)) || 0), 0);
  const commodities = (get("commodities") || []).reduce((s, a) => s + Number(a.amount || (Number(a.weight_grams || a.grams || a.quantity || 0) * Number(a.live_price_per_gram || a.ratePerGram || a.current_rate || 0)) || 0), 0);
  const pms = (get("pms") || []).reduce((s, a) => s + Number(a.currentAmount || a.current_value || a.investedAmount || a.invested_amount || 0), 0);
  const property = (get("property") || []).reduce((s, a) => s + Number(a.marketValue || a.purchaseValue || a.current_value || 0), 0);
  
  const totalAssets = savings + fd + stocks + mf + retirals + bonds + commodities + pms + property;
  
  const allLoans = get("loans") || [];
  const totalLiabilities = calculateActiveDebt(allLoans);

  return {
    netWorth: totalAssets - totalLiabilities,
    totalAssets,
    totalLiabilities,
    breakdown: {
      savings,
      fd,
      stocks,
      mf,
      retirals,
      bonds,
      commodities,
      pms,
      property,
      loans: totalLiabilities
    }
  };
}

export function calculateTotalAssets(dbGetter = null) {
  return calculateFamilyNetWorth(dbGetter).totalAssets;
}

export function calculateTotalLiabilities(dbGetter = null) {
  return calculateFamilyNetWorth(dbGetter).totalLiabilities;
}

export function calculateTotalNetWorth(dbGetter = null) {
  return calculateFamilyNetWorth(dbGetter).netWorth;
}

export function calculateAssetsForOwner(ownerIdOrName, dbGetter = null, ownersList = []) {
  const get = dbGetter || (typeof window !== 'undefined' && window.DB?.get ? window.DB.get.bind(window.DB) : () => []);
  const target = String(ownerIdOrName || '').toLowerCase().trim();
  
  const matchesOwner = (row) => {
    const rId = String(row?.owner_id || row?.owner || '').toLowerCase().trim();
    const rName = String(row?.ownerName || row?.owner_name || '').toLowerCase().trim();
    if (rId === target || rName === target) return true;
    const resolvedOwner = (ownersList || []).find(o => String(o.id).toLowerCase() === target || String(o.name).toLowerCase() === target);
    if (resolvedOwner && (String(resolvedOwner.id).toLowerCase() === rId || String(resolvedOwner.name).toLowerCase() === rName)) {
      return true;
    }
    return false;
  };

  const savings = (get("savings") || []).filter(matchesOwner).reduce((s, a) => s + Number(a.balance || a.amount || 0), 0);
  const fd = (get("fd") || []).filter(matchesOwner).reduce((s, a) => s + Number(a.principal || a.amount || 0), 0);
  const stocks = (get("stocks") || []).filter(matchesOwner).reduce((s, a) => s + (Number(a.valueAtMarket || 0) || (Number(a.qty || 0) * Number(a.cmp || 0))), 0);
  const mf = (get("mf") || []).filter(matchesOwner).reduce((s, a) => s + Number(a.marketValue || 0), 0);
  const retirals = (get("retirals") || []).filter(matchesOwner).reduce((s, a) => s + Number(a.currentAmount || 0), 0);
  const bonds = (get("bonds") || []).filter(matchesOwner).reduce((s, a) => s + Number(a.valueAtMarket || 0), 0);
  const commodities = (get("commodities") || []).filter(matchesOwner).reduce((s, a) => s + Number(a.amount || 0), 0);
  const pms = (get("pms") || []).filter(matchesOwner).reduce((s, a) => s + Number(a.currentAmount || 0), 0);
  const property = (get("property") || []).filter(matchesOwner).reduce((s, a) => s + Number(a.marketValue || 0), 0);

  return savings + fd + stocks + mf + retirals + bonds + commodities + pms + property;
}

export function calculateLiabilitiesForOwner(ownerIdOrName, dbGetter = null, ownersList = []) {
  const get = dbGetter || (typeof window !== 'undefined' && window.DB?.get ? window.DB.get.bind(window.DB) : () => []);
  const target = String(ownerIdOrName || '').toLowerCase().trim();
  
  const matchesOwner = (row) => {
    const rId = String(row?.owner_id || row?.owner || '').toLowerCase().trim();
    const rName = String(row?.ownerName || row?.owner_name || '').toLowerCase().trim();
    if (rId === target || rName === target) return true;
    const resolvedOwner = (ownersList || []).find(o => String(o.id).toLowerCase() === target || String(o.name).toLowerCase() === target);
    if (resolvedOwner && (String(resolvedOwner.id).toLowerCase() === rId || String(resolvedOwner.name).toLowerCase() === rName)) {
      return true;
    }
    return false;
  };

  const matchingLoans = (get("loans") || []).filter(matchesOwner);
  return calculateActiveDebt(matchingLoans);
}

export function calculateNetWorthByMember(owners = [], dbGetter = null) {
  const get = dbGetter || (typeof window !== 'undefined' && window.DB?.get ? window.DB.get.bind(window.DB) : () => []);
  const dbOwners = owners.length ? owners : (get("owners") || []);
  
  // If no explicitly registered members exist, return the primary account holder
  const memberList = dbOwners.length ? dbOwners : [{ id: 'primary_user', name: 'Primary Account', relationship: 'Self', is_primary: 1 }];
  const totalNetWorth = calculateFamilyNetWorth(dbGetter).netWorth;

  return memberList.map(member => {
    const assets = calculateAssetsForOwner(member.id || member.name, dbGetter, memberList);
    const liabilities = calculateLiabilitiesForOwner(member.id || member.name, dbGetter, memberList);
    const netWorth = assets - liabilities;
    const sharePercent = totalNetWorth > 0 ? Math.round((netWorth / totalNetWorth) * 100) : (100 / memberList.length);

    return {
      id: member.id,
      name: member.name,
      relationship: member.relationship || (member.is_primary ? 'Self' : 'Family Member'),
      isPrimary: !!member.is_primary,
      age: Number(member.age) || null,
      netWorth,
      assets,
      liabilities,
      sharePercent
    };
  });
}

export function calculateLiabilitiesOverview(dbGetter = null) {
  const get = dbGetter || (typeof window !== 'undefined' && window.DB?.get ? window.DB.get.bind(window.DB) : () => []);
  const allLoans = get("loans") || [];
  
  const activeLoans = allLoans.filter(l => isLoanActive(l));
  const totalOutstanding = calculateActiveDebt(allLoans);
  const totalSanctioned = calculateTotalSanctioned(allLoans);
  const totalActiveEMI = calculateTotalActiveEMI(allLoans);

  const byType = {};
  activeLoans.forEach(loan => {
    const t = loan.loanType || loan.loan_type || 'Other Loan';
    const o = Number(loan.current_outstanding ?? loan.outstanding ?? 0);
    byType[t] = (byType[t] || 0) + o;
  });

  return {
    total: totalOutstanding,
    totalSanctioned,
    totalActiveEMI,
    activeCount: activeLoans.length,
    breakdown: Object.entries(byType).map(([type, amount]) => ({
      type,
      amount,
      percent: totalOutstanding > 0 ? Math.round((amount / totalOutstanding) * 100) : 0
    }))
  };
}

export function calculateInsuranceCoverage(dbGetter = null) {
  const get = dbGetter || (typeof window !== 'undefined' && window.DB?.get ? window.DB.get.bind(window.DB) : () => []);
  const policies = (get("insurance") || []).filter(p => {
    const st = (p.status || '').toLowerCase();
    return st !== 'inactive' && st !== 'lapsed' && st !== 'expired';
  });

  const getPolicyType = (p) => String(p.type || p.policy_type || p.insuranceType || p.policyType || '').toLowerCase().trim();
  const getSumAssured = (p) => Number(p.sumAssured ?? p.sum_assured ?? p.coverage ?? 0);
  const getPremium = (p) => Number(p.premium ?? p.premium_amount ?? p.annualPremium ?? 0);

  const lifeCover = policies
    .filter(p => {
      const t = getPolicyType(p);
      return t.includes('term') || t.includes('life') || t.includes('endowment') || t.includes('ulip') || t.includes('pure term');
    })
    .reduce((sum, p) => sum + getSumAssured(p), 0);

  const healthCover = policies
    .filter(p => {
      const t = getPolicyType(p);
      return t.includes('health') || t.includes('mediclaim') || t.includes('floater') || t.includes('medical');
    })
    .reduce((sum, p) => sum + getSumAssured(p), 0);

  const criticalIllnessCover = policies
    .filter(p => {
      const t = getPolicyType(p);
      return t.includes('critical') || t.includes('illness') || t.includes('cancer');
    })
    .reduce((sum, p) => sum + getSumAssured(p), 0);

  const personalAccidentCover = policies
    .filter(p => {
      const t = getPolicyType(p);
      return t.includes('accident') || t.includes('motor') || t.includes('vehicle') || t.includes('travel') || t.includes('property');
    })
    .reduce((sum, p) => sum + getSumAssured(p), 0);

  const totalSumAssured = policies.reduce((sum, p) => sum + getSumAssured(p), 0);
  const totalPremium = policies.reduce((sum, p) => sum + getPremium(p), 0);
  const score = calculateInsuranceScore(lifeCover, healthCover, criticalIllnessCover, personalAccidentCover);

  return {
    lifeCover,
    healthCover,
    criticalIllnessCover,
    personalAccidentCover,
    totalSumAssured,
    totalPremium,
    activeCount: policies.length,
    score,
    statusLabel: score >= 80 ? 'Optimal Cover' : score >= 50 ? 'Moderate Cover' : 'Under Insured'
  };
}

export function calculateInsuranceScore(life, health, critical, accident) {
  let score = 0;
  if (life > 0) score += 40;
  if (health >= 1000000) score += 30;
  else if (health > 0) score += 15;
  if (critical >= 1000000) score += 20;
  else if (critical > 0) score += 10;
  if (accident > 0) score += 10;
  return Math.min(100, score);
}

// Project Corpus to Target Age with Accumulation & Inflation-Adjusted Post-Retirement Drawdown
export function projectCorpusToAge(
  currentAge,
  targetAge,
  retirementAge,
  currentCorpus,
  monthlyContribution,
  preRetirementRate,
  postRetirementRate,
  monthlyExpenseAtRetirement,
  cpiRate = 0.06
) {
  let corpus = Number(currentCorpus) || 0;
  const monthsToRetirement = Math.max(0, (retirementAge - currentAge) * 12);
  const monthlyPreRate = preRetirementRate / 12;
  const monthlyPostRate = postRetirementRate / 12;

  // 1. Pre-Retirement Accumulation Phase
  for (let m = 1; m <= monthsToRetirement; m++) {
    corpus = corpus * (1 + monthlyPreRate) + Number(monthlyContribution || 0);
  }

  if (targetAge <= retirementAge) {
    return Math.round(corpus);
  }

  // 2. Post-Retirement Drawdown Phase
  const monthsInRetirement = (targetAge - retirementAge) * 12;
  let monthlyWithdrawal = Number(monthlyExpenseAtRetirement || 0);

  for (let m = 1; m <= monthsInRetirement; m++) {
    corpus = corpus * (1 + monthlyPostRate) - monthlyWithdrawal;
    monthlyWithdrawal = monthlyWithdrawal * (1 + cpiRate / 12);
    if (corpus < 0) {
      corpus = 0;
      break;
    }
  }

  return Math.round(corpus);
}

const gaussianRandom = () => {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
};

export function calculateSuccessProbability(params, iterations = 300) {
  let successCount = 0;
  const meanReturn = params.preRetirementRate || 0.11;
  const stdDev = 0.15;

  for (let i = 0; i < iterations; i++) {
    const randomReturn = Math.max(-0.20, meanReturn + gaussianRandom() * stdDev);
    const finalCorpus = projectCorpusToAge(
      params.currentAge,
      params.targetAge,
      params.retirementAge,
      params.currentCorpus,
      params.monthlyContribution,
      randomReturn,
      params.postRetirementRate,
      params.monthlyExpenseAtRetirement,
      params.inflationRate
    );
    if (finalCorpus > 0) successCount++;
  }

  return Math.round((successCount / iterations) * 100);
}

import { getRetirementSummaryForDashboard as getSharedRetirementSummary } from './retirementEngine.js';

export function getRetirementSummaryForDashboard(dbGetter = null, userAssumptions = null) {
  return getSharedRetirementSummary(dbGetter, userAssumptions);
}

export function calculateMonthlyIncomeAtRetirement(corpusAtRetirement, safeWithdrawalRate = 0.04) {
  const annualIncome = (Number(corpusAtRetirement) || 0) * (Number(safeWithdrawalRate) || 0.04);
  return Math.round(annualIncome / 12);
}

export function calculateRequiredRetirementCorpus(monthlyExpenseAtRetirement, postRate = 0.07, infRate = 0.06, yearsInRetirement = 37) {
  const realRate = (1 + postRate) / (1 + infRate) - 1;
  const annualExpense = Number(monthlyExpenseAtRetirement || 0) * 12;
  if (Math.abs(realRate) < 0.0001) {
    return Math.round(annualExpense * yearsInRetirement);
  }
  const pvFactor = (1 - Math.pow(1 + realRate, -yearsInRetirement)) / realRate;
  return Math.round(annualExpense * pvFactor);
}

export function calculateRetirementTrajectory(
  currentAge = 35,
  retirementAge = 58,
  targetAge = 95,
  currentCorpus = 0,
  monthlyContribution = 0,
  preRate = 0.11,
  postRate = 0.07,
  monthlyExpenseAtRetirement = 0,
  infRate = 0.06
) {
  const currentYear = new Date().getFullYear();
  const trajectory = [];
  let corpus = Number(currentCorpus) || 0;
  let monthlyExpense = Number(monthlyExpenseAtRetirement) || 0;

  const monthlyPreRate = preRate / 12;
  const monthlyPostRate = postRate / 12;

  // Yearly simulation
  for (let age = currentAge; age <= targetAge; age++) {
    const year = currentYear + (age - currentAge);
    const isAccumulation = age < retirementAge;
    const isRetirementYear = age === retirementAge;

    trajectory.push({
      age,
      year,
      corpus: Math.round(corpus),
      phase: isAccumulation ? 'Accumulation' : 'Drawdown',
      annualExpense: isAccumulation ? 0 : Math.round(monthlyExpense * 12)
    });

    if (isAccumulation) {
      for (let m = 1; m <= 12; m++) {
        corpus = corpus * (1 + monthlyPreRate) + Number(monthlyContribution || 0);
      }
    } else {
      for (let m = 1; m <= 12; m++) {
        corpus = corpus * (1 + monthlyPostRate) - monthlyExpense;
        monthlyExpense = monthlyExpense * (1 + infRate / 12);
        if (corpus < 0) {
          corpus = 0;
          break;
        }
      }
    }
  }

  return trajectory;
}

export function calculateRetirementHealthScore(params) {
  const fundingRatio = Number(params?.fundingRatio) || 1.0;
  const monthlySavingsRate = Number(params?.monthlySavingsRate) || 0;
  const monthlyIncome = Number(params?.monthlyIncome) || 1;
  const recSavingsRate = Number(params?.recSavingsRate) || 0.20;
  const diversificationScore = Number(params?.diversificationScore) || 85;
  const lifeEventsCount = Number(params?.lifeEventsCount) || 1;

  const fundingScore = Math.min(100, Math.max(0, (fundingRatio / 1.1) * 100));
  const savingsRatePct = monthlyIncome > 0 ? (monthlySavingsRate / monthlyIncome) : 0;
  const savingsScore = Math.min(100, Math.max(0, (savingsRatePct / recSavingsRate) * 100));
  const goalCoverageScore = Math.min(100, Math.max(0, lifeEventsCount > 0 ? (fundingRatio >= 0.8 ? 100 : 75) : 100));

  const composite = Math.round(
    fundingScore * 0.40 +
    diversificationScore * 0.20 +
    savingsScore * 0.20 +
    goalCoverageScore * 0.20
  );

  return Math.min(100, Math.max(10, composite));
}

export function calculateAssetAllocation(dbGetter = null, userAge = 35) {
  const get = dbGetter || (typeof window !== 'undefined' && window.DB?.get ? window.DB.get.bind(window.DB) : () => []);
  
  const stocksVal = (get("stocks") || []).reduce((s, a) => s + (Number(a.valueAtMarket || 0) || (Number(a.qty || 0) * Number(a.cmp || 0))), 0);
  const equityMfVal = (get("mf") || []).reduce((s, a) => {
    const cat = String(a.category || a.type || '').toLowerCase();
    if (cat.includes('debt') || cat.includes('liquid') || cat.includes('arbitrage')) return s;
    return s + Number(a.marketValue || 0);
  }, 0);
  const pmsVal = (get("pms") || []).reduce((s, a) => s + Number(a.currentAmount || 0), 0);
  const equity = stocksVal + equityMfVal + pmsVal;

  const fdVal = (get("fd") || []).reduce((s, a) => s + Number(a.principal || 0), 0);
  const bondsVal = (get("bonds") || []).reduce((s, a) => s + Number(a.valueAtMarket || 0), 0);
  const retiralsVal = (get("retirals") || []).reduce((s, a) => s + Number(a.currentAmount || 0), 0);
  const debtMfVal = (get("mf") || []).reduce((s, a) => {
    const cat = String(a.category || a.type || '').toLowerCase();
    if (cat.includes('debt') || cat.includes('liquid') || cat.includes('arbitrage')) return s + Number(a.marketValue || 0);
    return s;
  }, 0);
  const debt = fdVal + bondsVal + retiralsVal + debtMfVal;

  const gold = (get("commodities") || []).reduce((s, a) => s + Number(a.amount || 0), 0);
  const realEstate = (get("property") || []).reduce((s, a) => s + Number(a.marketValue || 0), 0);
  const others = (get("savings") || []).reduce((s, a) => s + Number(a.balance || 0), 0);

  const total = equity + debt + gold + realEstate + others;

  const rawEquityPct = total > 0 ? Math.round((equity / total) * 100) : 0;
  const rawDebtPct = total > 0 ? Math.round((debt / total) * 100) : 0;
  const rawGoldPct = total > 0 ? Math.round((gold / total) * 100) : 0;
  const rawRePct = total > 0 ? Math.round((realEstate / total) * 100) : 0;
  
  // Guarantee exact 100% sum: 5th category absorbs remainder
  const othersPct = total > 0 ? Math.max(0, 100 - (rawEquityPct + rawDebtPct + rawGoldPct + rawRePct)) : 0;

  const recommendedEquityPercent = Math.max(20, Math.min(80, 110 - userAge));
  const recommendedDebtPercent = 100 - recommendedEquityPercent;

  return {
    total,
    breakdown: {
      equity: { value: equity, percent: rawEquityPct },
      debt: { value: debt, percent: rawDebtPct },
      gold: { value: gold, percent: rawGoldPct },
      realEstate: { value: realEstate, percent: rawRePct },
      others: { value: others, percent: othersPct }
    },
    recommended: {
      equity: recommendedEquityPercent,
      debt: recommendedDebtPercent,
      gold: 0,
      realEstate: 0,
      others: 0
    }
  };
}

export function generateDashboardRecommendations(data, userAge = 35) {
  const recommendations = [];
  const alloc = data.assetAllocation || calculateAssetAllocation(null, userAge);
  const ins = data.insurance || calculateInsuranceCoverage(null);
  const loans = data.liabilities || calculateLiabilitiesOverview(null);

  // 1. Equity Rebalance
  if (alloc.breakdown.equity.percent < alloc.recommended.equity - 5) {
    const targetEquityValue = alloc.total * (alloc.recommended.equity / 100);
    const gap = Math.max(0, Math.round(targetEquityValue - alloc.breakdown.equity.value));
    recommendations.push({
      icon: 'trending_up',
      colorClass: 'growth-indicator',
      title: 'Increase Equity Allocation',
      description: `Add ${formatINR(gap, true)} more to equity mutual funds for optimal long-term growth.`,
      metricLabel: 'POTENTIAL GAIN',
      metric: `+${formatINR(Math.round(gap * 0.75), true)} at age 95`,
      actionRoute: 'mf',
      actionTab: 'assets'
    });
  } else {
    recommendations.push({
      icon: 'trending_up',
      colorClass: 'growth-indicator',
      title: 'Maintain Equity Momentum',
      description: `Your equity exposure is well-calibrated for age ${userAge}. Continue SIP disciplined investing.`,
      metricLabel: 'ALLOCATION',
      metric: `${alloc.breakdown.equity.percent}% (Optimal)`,
      actionRoute: 'mf',
      actionTab: 'assets'
    });
  }

  // 2. Health Cover
  if (ins.healthCover < 1500000) {
    const gap = Math.max(0, 1500000 - ins.healthCover);
    recommendations.push({
      icon: 'health_and_safety',
      colorClass: 'secondary',
      title: 'Improve Health Coverage',
      description: `Increase family health cover to at least ₹15 Lakhs. You are currently under-insured.`,
      metricLabel: 'COVERAGE GAP',
      metric: `${formatINR(gap, true)} identified`,
      actionRoute: 'insurance'
    });
  } else {
    recommendations.push({
      icon: 'health_and_safety',
      colorClass: 'growth-indicator',
      title: 'Health Coverage Adequate',
      description: `Your health cover of ${formatINR(ins.healthCover, true)} meets recommended baseline benchmarks.`,
      metricLabel: 'STATUS',
      metric: 'Protected',
      actionRoute: 'insurance'
    });
  }

  // 3. Debt Optimization
  const highInterestLoans = (loans.breakdown || []).filter(b => 
    b.type.toLowerCase().includes('personal') || b.type.toLowerCase().includes('credit')
  );
  const highInterestTotal = highInterestLoans.reduce((s, b) => s + b.amount, 0);

  if (highInterestTotal > 0) {
    const interestSavings = Math.round(highInterestTotal * 0.035);
    recommendations.push({
      icon: 'percent',
      colorClass: 'primary',
      title: 'Reduce Interest Outgo',
      description: `Optimize high-interest debt (${formatINR(highInterestTotal, true)}) via balance transfer or prepayments.`,
      metricLabel: 'ANNUAL SAVINGS',
      metric: `${formatINR(interestSavings, true)} / yr`,
      actionRoute: 'loans'
    });
  } else {
    recommendations.push({
      icon: 'percent',
      colorClass: 'growth-indicator',
      title: 'Healthy Debt Profile',
      description: `No unsecured high-interest debt detected. Outstanding liabilities are well managed.`,
      metricLabel: 'DEBT OUTGO',
      metric: 'Optimized',
      actionRoute: 'loans'
    });
  }

  // 4. Tax Efficiency & Estate Planning
  const taxSavings = Math.round(alloc.total * 0.0012);
  recommendations.push({
    icon: 'group',
    colorClass: 'tertiary-container',
    title: 'Family Tax Efficiency',
    description: `Rebalance yields and capital gains across registered family entities to optimize tax slabs.`,
    metricLabel: 'POTENTIAL TAX SAVINGS',
    metric: `${formatINR(taxSavings, true)} in taxes`,
    actionRoute: 'profile'
  });

  return recommendations;
}

export function getFamilyIncome(dbGetter = null, fallback = 150000) {
  const get = dbGetter || (typeof window !== 'undefined' && window.DB?.get ? window.DB.get.bind(window.DB) : () => []);
  const incomeSources = get("income_sources") || [];
  if (incomeSources.length > 0) {
    return incomeSources.reduce((s, inc) => {
      const amt = Number(inc.amount || 0);
      const freq = (inc.frequency || 'Monthly').toLowerCase();
      if (freq === 'annual' || freq === 'yearly') return s + (amt / 12);
      return s + amt;
    }, 0);
  }
  return fallback;
}

export default {
  formatINR,
  fvCompoundPeriodic,
  fvCompoundMonthly,
  sipFutureValue,
  generateYearlyScheduleCompoundMonthly,
  cagr,
  calculateLoanStatus,
  isLoanActive,
  calculateTotalSanctioned,
  calculateActiveDebt,
  calculateTotalActiveEMI,
  calculateDebtToAssetRatio,
  calculateDebtToIncomeRatio,
  calculateLoanAmortization,
  calculatePortfolioAmortization,
  calculatePrepaymentImpact,
  calculateRefinancingBenefit,
  calculateRepaymentEfficiencyScore,
  calculateInterestBurden,
  validateLoanData,
  calculateFamilyNetWorth,
  calculateTotalAssets,
  calculateTotalLiabilities,
  calculateTotalNetWorth,
  calculateAssetsForOwner,
  calculateLiabilitiesForOwner,
  calculateNetWorthByMember,
  calculateLiabilitiesOverview,
  calculateInsuranceCoverage,
  calculateInsuranceScore,
  projectCorpusToAge,
  calculateSuccessProbability,
  calculateMonthlyIncomeAtRetirement,
  calculateRequiredRetirementCorpus,
  calculateRetirementTrajectory,
  calculateRetirementHealthScore,
  getRetirementSummaryForDashboard,
  calculateAssetAllocation,
  generateDashboardRecommendations,
  getFamilyIncome
};


