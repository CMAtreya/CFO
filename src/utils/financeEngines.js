// Finance engines: compound interest, FD maturity, SIP, CAGR helpers
// All rates are in percentage (e.g., 7.5 for 7.5%) unless noted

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
    const interest = closing - opening - monthlyContribution * 12; // approximate interest earned in that year
    const appreciation = closing - opening - monthlyContribution * 12;
    schedule.push({ year: new Date().getFullYear() + y, principalBalance: opening, yieldGenerated: interest, appreciation, closingValue: closing });
  }
  return schedule;
}

export function cagr(startValue, endValue, years) {
  if (startValue <= 0 || years <= 0) return 0;
  return Math.pow(endValue / startValue, 1 / years) - 1;
}

export default {
  fvCompoundPeriodic,
  fvCompoundMonthly,
  sipFutureValue,
  generateYearlyScheduleCompoundMonthly,
  cagr,
};
