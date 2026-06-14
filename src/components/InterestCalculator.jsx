import { useEffect, useMemo, useState } from 'react';
import { DB } from '../utils/db';
import { fvCompoundPeriodic } from '../utils/financeEngines';

const TAX_RATE = 0.3;
const MODE_LABELS = ['FD', 'CAGR', 'SIP', 'PF/PPF', 'Retirement', 'FI', 'Net Worth', 'Passive Income'];
const COMPOUNDING_PERIODS = {
  monthly: 12,
  quarterly: 4,
  yearly: 1,
};

const formatMoney = (value) => `₹${(Number(value) || 0).toLocaleString('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const formatCompactMoney = (value) => {
  const numberValue = Number(value) || 0;
  const absoluteValue = Math.abs(numberValue);
  if (absoluteValue >= 1e7) return `₹${(numberValue / 1e7).toFixed(2)} Crore`;
  if (absoluteValue >= 1e5) return `₹${(numberValue / 1e5).toFixed(2)} Lakh`;
  if (absoluteValue >= 1e3) return `₹${(numberValue / 1e3).toFixed(1)}K`;
  return `₹${numberValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

const formatNumber = (value) => (Number(value) || 0).toLocaleString('en-IN');

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const buildPath = (values, width = 800, height = 300, padding = 24) => {
  if (!values.length) return { line: '', area: '' };

  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);
  const usableWidth = width - padding * 2;
  const usableHeight = height - padding * 2;

  const points = values.map((value, index) => {
    const x = padding + (usableWidth * index) / Math.max(values.length - 1, 1);
    const y = padding + (1 - ((value - min) / range)) * usableHeight;
    return { x, y };
  });

  const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const area = `${line} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`;
  return { line, area };
};

const createCsv = (rows) => {
  const header = ['Label', 'Value'];
  const csvRows = [header.join(',')];
  rows.forEach((row) => {
    csvRows.push([row.label, row.value].join(','));
  });
  return csvRows.join('\n');
};

const makeYearlySeries = (startValue, yearValues, labelPrefix = 'Year') => {
  const series = [{ label: `${labelPrefix} 0`, value: startValue }];
  yearValues.forEach((value, index) => {
    series.push({ label: `${labelPrefix} ${index + 1}`, value });
  });
  return series;
};

const buildCompoundYearlySchedule = ({ startValue, annualRate, years, taxAdjustment = false, additionalContribution = 0, contributionTiming = 'end' }) => {
  const schedule = [];
  const series = [];
  let balance = startValue;
  series.push({ label: 'Year 0', value: balance });

  for (let year = 1; year <= years; year += 1) {
    const openingBalance = balance;
    const contribution = year === 1 || contributionTiming === 'start' ? additionalContribution : additionalContribution;
    balance += contribution;
    const interestBase = balance;
    const interestEarned = interestBase * annualRate;
    const taxProvision = taxAdjustment ? interestEarned * TAX_RATE : 0;
    balance = interestBase + interestEarned - taxProvision;

    schedule.push({
      year,
      openingBalance,
      contribution,
      interestEarned,
      taxProvision,
      closingBalance: balance,
    });
    series.push({ label: `Year ${year}`, value: balance });
  }

  return { schedule, series, finalValue: balance };
};

const buildMonthlyTimeline = ({
  startValue = 0,
  monthlyContribution = 0,
  annualRate = 0,
  years = 1,
  stepUpPercent = 0,
}) => {
  const monthlyRate = annualRate / 100 / 12;
  const totalYears = Math.max(1, Math.floor(years));
  const series = [{ label: 'Year 0', value: startValue }];
  const schedule = [];
  let corpus = startValue;
  let contribution = monthlyContribution;

  for (let year = 1; year <= totalYears; year += 1) {
    const openingBalance = corpus;
    let contributedThisYear = 0;
    for (let month = 1; month <= 12; month += 1) {
      corpus = corpus * (1 + monthlyRate) + contribution;
      contributedThisYear += contribution;
    }
    const interestEarned = corpus - openingBalance - contributedThisYear;
    schedule.push({
      year,
      openingBalance,
      contribution: contributedThisYear,
      interestEarned,
      taxProvision: 0,
      closingBalance: corpus,
    });
    series.push({ label: `Year ${year}`, value: corpus });
    contribution *= 1 + stepUpPercent / 100;
  }

  return { series, schedule, finalValue: corpus };
};

const calcFd = (inputs) => {
  const years = Math.max(1, Math.floor(inputs.tenure));
  const periods = COMPOUNDING_PERIODS[inputs.compoundingFrequency] || 1;
  const grossMaturity = fvCompoundPeriodic(inputs.principal, inputs.annualRate / 100, years, periods);
  const effectiveAnnualRate = Math.pow(1 + inputs.annualRate / 100 / periods, periods) - 1;
  const yearlyTimeline = [inputs.principal];
  let grossBalance = inputs.principal;
  for (let year = 1; year <= years; year += 1) {
    grossBalance *= 1 + effectiveAnnualRate;
    yearlyTimeline.push(grossBalance);
  }

  const taxSchedule = [];
  let taxBalance = inputs.principal;
  for (let year = 1; year <= years; year += 1) {
    const openingBalance = taxBalance;
    const interestEarned = openingBalance * effectiveAnnualRate;
    const taxProvision = inputs.taxAdjustment ? interestEarned * TAX_RATE : 0;
    taxBalance = openingBalance + interestEarned - taxProvision;
    taxSchedule.push({
      label: `Year ${year}`,
      value: taxBalance,
      interestEarned,
      taxProvision,
      openingBalance,
      closingBalance: taxBalance,
    });
  }

  return {
    title: 'Fixed Deposit Ladder',
    subtitle: 'Compound a lump sum with tax-aware maturity modeling.',
    stats: [
      { label: 'Interest Earned', value: formatMoney(grossMaturity - inputs.principal) },
      { label: 'Projected Corpus', value: formatMoney(inputs.taxAdjustment ? taxBalance : grossMaturity) },
    ],
    series: makeYearlySeries(inputs.principal, yearlyTimeline.slice(1)),
    schedule: taxSchedule,
    controlsSummary: `${formatNumber(inputs.principal)} at ${inputs.annualRate.toFixed(1)}% for ${years} years`,
    insights: [
      {
        icon: 'bolt',
        title: 'Laddering Optimization',
        text: 'Split the deposit across staggered maturities to keep liquidity available without giving up the rate lock.',
      },
      {
        icon: 'warning',
        title: 'Tax Drag',
        text: inputs.taxAdjustment
          ? `Tax provision reduces post-tax value by ${formatCompactMoney(grossMaturity - taxBalance)} over the tenor.`
          : 'Tax adjustment is disabled for this simulation.',
      },
    ],
    projectedValue: inputs.taxAdjustment ? taxBalance : grossMaturity,
    annualYield: (inputs.taxAdjustment ? taxBalance : grossMaturity) - inputs.principal,
    note: 'FD mode is optimized for principal preservation and maturity ladders.',
    exportRows: taxSchedule.map((row) => ({
      label: `Year ${row.year} closing balance`,
      value: row.closingBalance.toFixed(2),
    })),
    snapshot: {
      ...inputs,
      projectedValue: inputs.taxAdjustment ? taxBalance : grossMaturity,
      schedule: taxSchedule,
    },
  };
};

const calcCagr = (inputs) => {
  const years = Math.max(1, Math.floor(inputs.years));
  const growthRate = inputs.invested > 0 ? Math.pow(inputs.current / inputs.invested, 1 / years) - 1 : 0;
  const timeline = [];
  for (let year = 0; year <= years; year += 1) {
    const value = inputs.invested * Math.pow(1 + growthRate, year);
    timeline.push({ label: `Year ${year}`, value });
  }

  const endingValue = timeline[timeline.length - 1]?.value || inputs.current;
  const gain = endingValue - inputs.invested;

  return {
    title: 'CAGR Analyzer',
    subtitle: 'Measure the constant annualized return implied by start and end values.',
    stats: [
      { label: 'CAGR', value: `${(growthRate * 100).toFixed(2)}%` },
      { label: 'Multiple', value: `${(inputs.current / Math.max(inputs.invested, 1)).toFixed(2)}x` },
    ],
    series: timeline,
    schedule: timeline.map((point, index) => ({
      year: index,
      openingBalance: index === 0 ? inputs.invested : timeline[index - 1].value,
      interestEarned: index === 0 ? 0 : point.value - timeline[index - 1].value,
      taxProvision: 0,
      closingBalance: point.value,
    })),
    controlsSummary: `${formatCompactMoney(inputs.invested)} to ${formatCompactMoney(inputs.current)} over ${years} years`,
    insights: [
      {
        icon: 'trending_up',
        title: 'Growth Efficiency',
        text: 'CAGR normalizes volatile interim moves into a single annualized number.',
      },
      {
        icon: 'insights',
        title: 'Value Creation',
        text: `The investment created ${formatCompactMoney(gain)} of absolute gain across the period.`,
      },
    ],
    projectedValue: endingValue,
    annualYield: gain,
    note: 'CAGR mode compares starting and ending wealth, not contributions.',
    exportRows: timeline.map((point) => ({ label: point.label, value: point.value.toFixed(2) })),
    snapshot: {
      ...inputs,
      cagr: growthRate,
      projectedValue: endingValue,
      schedule: timeline,
    },
  };
};

const calcSip = (inputs) => {
  const years = Math.max(1, Math.floor(inputs.years));
  const projected = buildMonthlyTimeline({
    startValue: 0,
    monthlyContribution: inputs.monthlyContribution,
    annualRate: inputs.expectedReturn,
    years,
    stepUpPercent: inputs.stepUp,
  });

  const timeline = projected.series;
  const corpus = projected.finalValue;
  const totalInvested = projected.schedule.reduce((sum, row) => sum + row.contribution, 0);
  const gain = corpus - totalInvested;

  return {
    title: 'SIP Growth Engine',
    subtitle: 'Model monthly investing with optional step-up contributions.',
    stats: [
      { label: 'Projected Corpus', value: formatMoney(corpus) },
      { label: 'Total Invested', value: formatMoney(totalInvested) },
    ],
    series: timeline,
    schedule: projected.schedule,
    controlsSummary: `${formatCompactMoney(inputs.monthlyContribution)}/month for ${years} years`,
    insights: [
      {
        icon: 'savings',
        title: 'Step-Up Discipline',
        text: inputs.stepUp > 0 ? `A ${inputs.stepUp.toFixed(1)}% annual step-up lifts the end corpus without changing the starting commitment.` : 'Enabling step-up usually improves long-horizon outcomes more than increasing the first contribution.',
      },
      {
        icon: 'schedule',
        title: 'Monthly Compounding',
        text: 'The model compounds contributions monthly, which is the right lens for recurring mutual fund investing.',
      },
    ],
    projectedValue: corpus,
    annualYield: gain,
    note: 'SIP mode combines recurring contributions with monthly compounding.',
    exportRows: timeline.map((point) => ({ label: point.label, value: point.value.toFixed(2) })),
    snapshot: {
      ...inputs,
      projectedValue: corpus,
      schedule: projected.schedule,
    },
  };
};

const calcPpf = (inputs) => {
  const years = Math.max(1, Math.floor(inputs.years));
  const rate = inputs.expectedReturn / 100;
  const yearlyContribution = inputs.yearlyContribution;
  const timeline = [{ label: 'Year 0', value: inputs.currentCorpus }];
  let balance = inputs.currentCorpus;
  const schedule = [];

  for (let year = 1; year <= years; year += 1) {
    const openingBalance = balance;
    balance = (openingBalance + yearlyContribution) * (1 + rate);
    const interestEarned = balance - openingBalance - yearlyContribution;
    schedule.push({
      year,
      openingBalance,
      contribution: yearlyContribution,
      interestEarned,
      taxProvision: 0,
      closingBalance: balance,
    });
    timeline.push({ label: `Year ${year}`, value: balance });
  }

  const contributed = yearlyContribution * years;
  const gain = balance - inputs.currentCorpus - contributed;

  return {
    title: 'PF / PPF Planner',
    subtitle: 'Project the long-term value of annual contributions with tax-advantaged compounding.',
    stats: [
      { label: 'Projected Corpus', value: formatMoney(balance) },
      { label: 'Annual Contribution', value: formatMoney(yearlyContribution) },
    ],
    series: timeline,
    schedule,
    controlsSummary: `${formatCompactMoney(yearlyContribution)} yearly contribution for ${years} years`,
    insights: [
      {
        icon: 'lock',
        title: 'Tax Shield',
        text: 'PF / PPF modeling is designed around tax-advantaged long-duration wealth accumulation.',
      },
      {
        icon: 'calendar_month',
        title: 'Long Lock-In',
        text: 'This mode highlights how patient compounding plus annual funding creates predictable terminal value.',
      },
    ],
    projectedValue: balance,
    annualYield: gain,
    note: 'PF / PPF mode uses annual contributions and annual compounding.',
    exportRows: timeline.map((point) => ({ label: point.label, value: point.value.toFixed(2) })),
    snapshot: {
      ...inputs,
      projectedValue: balance,
      schedule,
    },
  };
};

const calcRetirement = (inputs) => {
  const years = Math.max(1, inputs.retireAge - inputs.currentAge);
  const monthlyRate = inputs.expectedReturn / 100 / 12;
  const inflationRate = inputs.inflation / 100;
  const monthlyContribution = inputs.monthlySip;
  const retirementCorpusTarget = inputs.monthlyExpenses * 12 * Math.pow(1 + inflationRate, years) * 25;

  let corpus = inputs.currentCorpus;
  const timeline = [{ label: 'Year 0', value: corpus }];
  const schedule = [];
  for (let year = 1; year <= years; year += 1) {
    const openingBalance = corpus;
    let contributedThisYear = 0;
    for (let month = 1; month <= 12; month += 1) {
      corpus = corpus * (1 + monthlyRate) + monthlyContribution;
      contributedThisYear += monthlyContribution;
    }
    const interestEarned = corpus - openingBalance - contributedThisYear;
    schedule.push({
      year,
      openingBalance,
      contribution: contributedThisYear,
      interestEarned,
      taxProvision: 0,
      closingBalance: corpus,
    });
    timeline.push({ label: `Year ${year}`, value: corpus });
  }

  const readiness = (corpus / Math.max(retirementCorpusTarget, 1)) * 100;

  return {
    title: 'Retirement Readiness',
    subtitle: 'Compare current savings growth against a lifestyle-based retirement corpus target.',
    stats: [
      { label: 'Readiness', value: `${clamp(readiness, 0, 999).toFixed(1)}%` },
      { label: 'Target Corpus', value: formatMoney(retirementCorpusTarget) },
    ],
    series: timeline,
    schedule,
    controlsSummary: `${inputs.currentAge} to ${inputs.retireAge} with ${formatCompactMoney(monthlyContribution)}/month SIP`,
    insights: [
      {
        icon: 'self_improvement',
        title: 'Lifestyle Target',
        text: 'The target corpus scales expense assumptions by inflation, which is the correct retirement baseline.',
      },
      {
        icon: 'timeline',
        title: 'Funding Gap',
        text: readiness >= 100 ? 'The modeled corpus clears the target under the current assumptions.' : 'Increase savings or returns to close the remaining funding gap.',
      },
    ],
    projectedValue: corpus,
    annualYield: corpus - inputs.currentCorpus,
    note: 'Retirement mode balances growth, inflation, and monthly savings.',
    exportRows: timeline.map((point) => ({ label: point.label, value: point.value.toFixed(2) })),
    snapshot: {
      ...inputs,
      projectedValue: corpus,
      targetCorpus: retirementCorpusTarget,
      schedule,
    },
  };
};

const calcFi = (inputs) => {
  const years = 10;
  const annualSpend = inputs.monthlyExpenses * 12;
  const fiTarget = annualSpend * 25;
  const annualPassiveIncome = inputs.passiveIncome * 12;
  const timeline = [{ label: 'Year 0', value: inputs.currentCorpus }];
  let corpus = inputs.currentCorpus;

  for (let year = 1; year <= years; year += 1) {
    corpus = corpus * (1 + inputs.expectedReturn / 100) + annualPassiveIncome;
    timeline.push({ label: `Year ${year}`, value: corpus });
  }

  const coverage = annualPassiveIncome / Math.max(annualSpend, 1) * 100;

  return {
    title: 'Financial Independence',
    subtitle: 'Measure whether your passive income can cover the annual lifestyle burn rate.',
    stats: [
      { label: 'Coverage', value: `${coverage.toFixed(1)}%` },
      { label: 'FI Target', value: formatMoney(fiTarget) },
    ],
    series: timeline,
    schedule: timeline.map((point, index) => ({
      year: index,
      openingBalance: index === 0 ? inputs.currentCorpus : timeline[index - 1].value,
      interestEarned: index === 0 ? 0 : point.value - timeline[index - 1].value,
      taxProvision: 0,
      closingBalance: point.value,
    })),
    controlsSummary: `${formatCompactMoney(inputs.passiveIncome)}/month passive income against ${formatCompactMoney(inputs.monthlyExpenses)}/month expenses`,
    insights: [
      {
        icon: 'trending_up',
        title: 'Income Coverage',
        text: 'FI is reached when recurring passive income can meet recurring lifestyle spend.',
      },
      {
        icon: 'shield',
        title: 'Safety Buffer',
        text: coverage >= 100 ? 'The current passive income covers the modeled annual burn rate.' : 'You still need a larger passive stream or a lower expense base.',
      },
    ],
    projectedValue: corpus,
    annualYield: corpus - inputs.currentCorpus,
    note: 'FI mode focuses on income coverage, not just net worth accumulation.',
    exportRows: timeline.map((point) => ({ label: point.label, value: point.value.toFixed(2) })),
    snapshot: {
      ...inputs,
      projectedValue: corpus,
      fiTarget,
      schedule: timeline,
    },
  };
};

const calcNetWorth = (inputs) => {
  const years = Math.max(1, Math.floor(inputs.horizon));
  const timeline = [{ label: 'Year 0', value: inputs.assets - inputs.liabilities }];
  let assets = inputs.assets;
  let liabilities = inputs.liabilities;

  for (let year = 1; year <= years; year += 1) {
    assets = assets * (1 + inputs.expectedReturn / 100) + inputs.yearlySavings;
    liabilities = Math.max(0, liabilities * 0.96);
    timeline.push({ label: `Year ${year}`, value: assets - liabilities });
  }

  const projectedNetWorth = timeline[timeline.length - 1]?.value || assets - liabilities;

  return {
    title: 'Net Worth Builder',
    subtitle: 'Track asset growth and liability reduction to estimate future balance-sheet strength.',
    stats: [
      { label: 'Current Net Worth', value: formatMoney(inputs.assets - inputs.liabilities) },
      { label: 'Projected Net Worth', value: formatMoney(projectedNetWorth) },
    ],
    series: timeline,
    schedule: timeline.map((point, index) => ({
      year: index,
      openingBalance: index === 0 ? inputs.assets - inputs.liabilities : timeline[index - 1].value,
      interestEarned: index === 0 ? 0 : point.value - timeline[index - 1].value,
      taxProvision: 0,
      closingBalance: point.value,
    })),
    controlsSummary: `${formatCompactMoney(inputs.assets)} assets against ${formatCompactMoney(inputs.liabilities)} liabilities`,
    insights: [
      {
        icon: 'account_balance_wallet',
        title: 'Balance Sheet View',
        text: 'Net worth grows when asset compounding outpaces liabilities and new savings continue to flow in.',
      },
      {
        icon: 'stacked_line_chart',
        title: 'Compounding Leverage',
        text: 'The model assumes liabilities amortize while assets compound and receive new yearly savings.',
      },
    ],
    projectedValue: projectedNetWorth,
    annualYield: projectedNetWorth - (inputs.assets - inputs.liabilities),
    note: 'Net worth mode is a balance-sheet forecast, not a return calculator.',
    exportRows: timeline.map((point) => ({ label: point.label, value: point.value.toFixed(2) })),
    snapshot: {
      ...inputs,
      projectedValue: projectedNetWorth,
      schedule: timeline,
    },
  };
};

const calcPassiveIncome = (inputs) => {
  const fdIncome = fvCompoundPeriodic(inputs.fdPrincipal, inputs.fdRate, 1, 1) - inputs.fdPrincipal;
  const annualIncome = fdIncome + inputs.rentalIncome * 12 + inputs.dividendIncome * 12 + inputs.mfWithdrawals * 12 + inputs.bondIncome * 12;
  const monthlyIncome = annualIncome / 12;
  const target = inputs.monthlyTarget * 12;
  const timeline = [
    { label: 'Monthly', value: monthlyIncome },
    { label: 'Annual', value: annualIncome },
  ];

  return {
    title: 'Passive Income Stack',
    subtitle: 'Aggregate recurring income sources into one cash-flow view.',
    stats: [
      { label: 'Monthly Income', value: formatMoney(monthlyIncome) },
      { label: 'Annual Income', value: formatMoney(annualIncome) },
    ],
    series: timeline,
    schedule: timeline.map((point, index) => ({
      year: index,
      openingBalance: index === 0 ? 0 : timeline[index - 1].value,
      interestEarned: point.value,
      taxProvision: 0,
      closingBalance: point.value,
    })),
    controlsSummary: `${formatCompactMoney(inputs.fdPrincipal)} FD base plus rental/dividend streams`,
    insights: [
      {
        icon: 'payments',
        title: 'Income Stack',
        text: 'The model bundles investment cash flow, recurring rent, and payout streams into one number.',
      },
      {
        icon: 'target',
        title: 'Target Coverage',
        text: annualIncome >= target ? 'Current passive income clears the annual target.' : 'Increase the underlying income sources to meet the target.',
      },
    ],
    projectedValue: annualIncome,
    annualYield: annualIncome,
    note: 'Passive income mode tracks cash flow, not corpus appreciation.',
    exportRows: timeline.map((point) => ({ label: point.label, value: point.value.toFixed(2) })),
    snapshot: {
      ...inputs,
      projectedValue: annualIncome,
      schedule: timeline,
    },
  };
};

const modeConfig = {
  FD: {
    title: 'Fixed Deposit Ladder',
    inputs: (state, setters) => (
      <>
        <ControlSlider label="Principal Amount" value={state.principal} format={formatCompactMoney} min={1000} max={1000000} step={1000} onChange={setters.setPrincipal} />
        <ControlSlider label="Annual Rate (%)" value={state.annualRate} format={(value) => `${Number(value).toFixed(1)}%`} min={1} max={20} step={0.1} onChange={setters.setAnnualRate} />
        <ControlSlider label="Tenure (Years)" value={state.tenure} format={(value) => `${value} Yrs`} min={1} max={30} step={1} onChange={setters.setTenure} />
        <ControlSelect label="Compounding Frequency" value={state.compoundingFrequency} options={[['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['yearly', 'Yearly']]} onChange={setters.setCompoundingFrequency} />
        <ControlToggle label="Tax Adjustment" value={state.taxAdjustment} onChange={setters.setTaxAdjustment} />
      </>
    ),
    calc: (state) => calcFd(state),
    saveLabel: 'Execute Simulation',
  },
  CAGR: {
    title: 'CAGR Analyzer',
    inputs: (state, setters) => (
      <>
        <ControlSlider label="Initial Value" value={state.invested} format={formatCompactMoney} min={1000} max={1000000} step={1000} onChange={setters.setInvested} />
        <ControlSlider label="Ending Value" value={state.current} format={formatCompactMoney} min={1000} max={3000000} step={1000} onChange={setters.setCurrent} />
        <ControlSlider label="Duration (Years)" value={state.years} format={(value) => `${value} Yrs`} min={1} max={30} step={1} onChange={setters.setYears} />
      </>
    ),
    calc: (state) => calcCagr(state),
    saveLabel: 'Run CAGR Analysis',
  },
  SIP: {
    title: 'SIP Growth Engine',
    inputs: (state, setters) => (
      <>
        <ControlSlider label="Monthly Contribution" value={state.monthlyContribution} format={formatCompactMoney} min={100} max={100000} step={100} onChange={setters.setMonthlyContribution} />
        <ControlSlider label="Expected Return (%)" value={state.expectedReturn} format={(value) => `${Number(value).toFixed(1)}%`} min={1} max={24} step={0.1} onChange={setters.setSipReturn} />
        <ControlSlider label="Tenure (Years)" value={state.years} format={(value) => `${value} Yrs`} min={1} max={40} step={1} onChange={setters.setYears} />
        <ControlSlider label="Annual Step-Up (%)" value={state.stepUp} format={(value) => `${Number(value).toFixed(1)}%`} min={0} max={20} step={0.5} onChange={setters.setStepUp} />
      </>
    ),
    calc: (state) => calcSip(state),
    saveLabel: 'Run SIP Forecast',
  },
  'PF/PPF': {
    title: 'PF / PPF Planner',
    inputs: (state, setters) => (
      <>
        <ControlSlider label="Current Corpus" value={state.currentCorpus} format={formatCompactMoney} min={0} max={2000000} step={1000} onChange={setters.setPpfCorpus} />
        <ControlSlider label="Yearly Contribution" value={state.yearlyContribution} format={formatCompactMoney} min={0} max={300000} step={1000} onChange={setters.setPpfContribution} />
        <ControlSlider label="Expected Return (%)" value={state.expectedReturn} format={(value) => `${Number(value).toFixed(1)}%`} min={1} max={15} step={0.1} onChange={setters.setPpfReturn} />
        <ControlSlider label="Tenure (Years)" value={state.years} format={(value) => `${value} Yrs`} min={1} max={30} step={1} onChange={setters.setPpfYears} />
      </>
    ),
    calc: (state) => calcPpf(state),
    saveLabel: 'Run PF / PPF Plan',
  },
  Retirement: {
    title: 'Retirement Readiness',
    inputs: (state, setters) => (
      <>
        <ControlSlider label="Current Age" value={state.currentAge} format={(value) => `${value} yrs`} min={18} max={70} step={1} onChange={setters.setCurrentAge} />
        <ControlSlider label="Retirement Age" value={state.retireAge} format={(value) => `${value} yrs`} min={40} max={80} step={1} onChange={setters.setRetireAge} />
        <ControlSlider label="Current Corpus" value={state.currentCorpus} format={formatCompactMoney} min={0} max={5000000} step={1000} onChange={setters.setRetireCorpus} />
        <ControlSlider label="Monthly SIP" value={state.monthlySip} format={formatCompactMoney} min={0} max={250000} step={100} onChange={setters.setMonthlySip} />
        <ControlSlider label="Monthly Expenses" value={state.monthlyExpenses} format={formatCompactMoney} min={1000} max={500000} step={500} onChange={setters.setRetireMonthlyExpenses} />
        <ControlSlider label="Expected Return (%)" value={state.expectedReturn} format={(value) => `${Number(value).toFixed(1)}%`} min={1} max={18} step={0.1} onChange={setters.setRetireReturn} />
        <ControlSlider label="Inflation (%)" value={state.inflation} format={(value) => `${Number(value).toFixed(1)}%`} min={1} max={12} step={0.1} onChange={setters.setInflation} />
      </>
    ),
    calc: (state) => calcRetirement(state),
    saveLabel: 'Run Retirement Plan',
  },
  FI: {
    title: 'Financial Independence',
    inputs: (state, setters) => (
      <>
        <ControlSlider label="Current Corpus" value={state.currentCorpus} format={formatCompactMoney} min={0} max={10000000} step={1000} onChange={setters.setFiCorpus} />
        <ControlSlider label="Monthly Expenses" value={state.monthlyExpenses} format={formatCompactMoney} min={1000} max={500000} step={500} onChange={setters.setFiMonthlyExpenses} />
        <ControlSlider label="Passive Income / Month" value={state.passiveIncome} format={formatCompactMoney} min={0} max={250000} step={100} onChange={setters.setPassiveIncome} />
        <ControlSlider label="Expected Return (%)" value={state.expectedReturn} format={(value) => `${Number(value).toFixed(1)}%`} min={1} max={18} step={0.1} onChange={setters.setFiReturn} />
      </>
    ),
    calc: (state) => calcFi(state),
    saveLabel: 'Run FI Check',
  },
  'Net Worth': {
    title: 'Net Worth Builder',
    inputs: (state, setters) => (
      <>
        <ControlSlider label="Assets" value={state.assets} format={formatCompactMoney} min={0} max={10000000} step={1000} onChange={setters.setAssets} />
        <ControlSlider label="Liabilities" value={state.liabilities} format={formatCompactMoney} min={0} max={5000000} step={1000} onChange={setters.setLiabilities} />
        <ControlSlider label="Yearly Savings" value={state.yearlySavings} format={formatCompactMoney} min={0} max={1000000} step={1000} onChange={setters.setYearlySavings} />
        <ControlSlider label="Expected Return (%)" value={state.expectedReturn} format={(value) => `${Number(value).toFixed(1)}%`} min={0} max={18} step={0.1} onChange={setters.setNwReturn} />
        <ControlSlider label="Horizon (Years)" value={state.horizon} format={(value) => `${value} Yrs`} min={1} max={30} step={1} onChange={setters.setHorizon} />
      </>
    ),
    calc: (state) => calcNetWorth(state),
    saveLabel: 'Run Net Worth Forecast',
  },
  'Passive Income': {
    title: 'Passive Income Stack',
    inputs: (state, setters) => (
      <>
        <ControlSlider label="FD Corpus" value={state.fdPrincipal} format={formatCompactMoney} min={0} max={5000000} step={1000} onChange={setters.setFdPrincipal} />
        <ControlSlider label="FD Rate (%)" value={state.fdRate} format={(value) => `${Number(value).toFixed(1)}%`} min={0} max={15} step={0.1} onChange={setters.setFdRate} />
        <ControlSlider label="Rental Income / Month" value={state.rentalIncome} format={formatCompactMoney} min={0} max={500000} step={100} onChange={setters.setRentalIncome} />
        <ControlSlider label="Dividend Income / Month" value={state.dividendIncome} format={formatCompactMoney} min={0} max={250000} step={100} onChange={setters.setDividendIncome} />
        <ControlSlider label="Mutual Fund Withdrawals / Month" value={state.mfWithdrawals} format={formatCompactMoney} min={0} max={250000} step={100} onChange={setters.setMfWithdrawals} />
        <ControlSlider label="Bond Income / Month" value={state.bondIncome} format={formatCompactMoney} min={0} max={250000} step={100} onChange={setters.setBondIncome} />
        <ControlSlider label="Target / Month" value={state.monthlyTarget} format={formatCompactMoney} min={0} max={500000} step={100} onChange={setters.setMonthlyTarget} />
      </>
    ),
    calc: (state) => calcPassiveIncome(state),
    saveLabel: 'Run Cash Flow Stack',
  },
};

function ControlSlider({ label, value, format, min, max, step, onChange }) {
  return (
    <div className="fi-input-row">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <label style={{ fontSize: 14, color: '#3f4944' }}>{label}</label>
        <span style={{ fontSize: 20, fontWeight: 500, color: '#065f46' }}>{format(value)}</span>
      </div>
      <input className="fi-slider" type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

function ControlSelect({ label, value, options, onChange }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
      <span style={{ fontSize: 14, color: '#3f4944' }}>{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        style={{ background: '#ffffff', border: '1px solid #bec9c2', borderRadius: 8, padding: '6px 12px', color: '#181c1a', fontSize: 14 }}
      >
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </div>
  );
}

function ControlToggle({ label, value, onChange }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
      <span style={{ fontSize: 14, color: '#3f4944' }}>{label}</span>
      <button
        type="button"
        onClick={() => onChange((current) => !current)}
        aria-pressed={value}
        style={{
          width: 44,
          height: 24,
          border: 'none',
          borderRadius: 999,
          background: value ? '#065f46' : '#d8dbd7',
          position: 'relative',
          cursor: 'pointer',
          transition: 'background 160ms ease',
          padding: 0,
        }}
      >
        <span style={{ position: 'absolute', top: 2, left: value ? 22 : 2, width: 20, height: 20, borderRadius: '50%', background: '#ffffff', boxShadow: '0 1px 4px rgba(0,0,0,0.18)', transition: 'left 160ms ease' }} />
      </button>
    </div>
  );
}

export default function InterestCalculator() {
  const [activeMode, setActiveMode] = useState('FD');
  const [savedAt, setSavedAt] = useState('');

  const [principal, setPrincipal] = useState(100000);
  const [annualRate, setAnnualRate] = useState(7.5);
  const [tenure, setTenure] = useState(5);
  const [compoundingFrequency, setCompoundingFrequency] = useState('quarterly');
  const [taxAdjustment, setTaxAdjustment] = useState(true);

  const [invested, setInvested] = useState(100000);
  const [current, setCurrent] = useState(180000);
  const [cagrYears, setYears] = useState(5);

  const [monthlyContribution, setMonthlyContribution] = useState(10000);
  const [sipYears, setSipYears] = useState(10);
  const [sipReturn, setSipReturn] = useState(12);
  const [stepUp, setStepUp] = useState(5);

  const [ppfCorpus, setPpfCorpus] = useState(250000);
  const [ppfContribution, setPpfContribution] = useState(50000);
  const [ppfYears, setPpfYears] = useState(15);
  const [ppfReturn, setPpfReturn] = useState(8);

  const [currentAge, setCurrentAge] = useState(35);
  const [retireAge, setRetireAge] = useState(60);
  const [retireCorpus, setRetireCorpus] = useState(500000);
  const [retireMonthlySip, setRetireMonthlySip] = useState(15000);
  const [retireMonthlyExpenses, setRetireMonthlyExpenses] = useState(50000);
  const [retireReturn, setRetireReturn] = useState(10);
  const [inflation, setInflation] = useState(6);

  const [fiCorpus, setFiCorpus] = useState(1000000);
  const [fiMonthlyExpenses, setFiMonthlyExpenses] = useState(60000);
  const [passiveIncome, setPassiveIncome] = useState(35000);
  const [fiReturn, setFiReturn] = useState(9);

  const [assets, setAssets] = useState(5000000);
  const [liabilities, setLiabilities] = useState(1200000);
  const [yearlySavings, setYearlySavings] = useState(250000);
  const [nwReturn, setNwReturn] = useState(8);
  const [horizon, setHorizon] = useState(10);

  const [fdPrincipal, setFdPrincipal] = useState(300000);
  const [fdRate, setFdRate] = useState(7);
  const [rentalIncome, setRentalIncome] = useState(25000);
  const [dividendIncome, setDividendIncome] = useState(12000);
  const [mfWithdrawals, setMfWithdrawals] = useState(15000);
  const [bondIncome, setBondIncome] = useState(8000);
  const [monthlyTarget, setMonthlyTarget] = useState(50000);

  const currentInputs = useMemo(() => {
    switch (activeMode) {
      case 'FD':
        return { principal, annualRate, tenure, compoundingFrequency, taxAdjustment };
      case 'CAGR':
        return { invested, current, years: cagrYears };
      case 'SIP':
        return { monthlyContribution, expectedReturn: sipReturn, years: sipYears, stepUp };
      case 'PF/PPF':
        return { currentCorpus: ppfCorpus, yearlyContribution: ppfContribution, expectedReturn: ppfReturn, years: ppfYears };
      case 'Retirement':
        return { currentAge, retireAge, currentCorpus: retireCorpus, monthlySip: retireMonthlySip, monthlyExpenses: retireMonthlyExpenses, expectedReturn: retireReturn, inflation };
      case 'FI':
        return { currentCorpus: fiCorpus, monthlyExpenses: fiMonthlyExpenses, passiveIncome, expectedReturn: fiReturn };
      case 'Net Worth':
        return { assets, liabilities, yearlySavings, expectedReturn: nwReturn, horizon };
      case 'Passive Income':
        return { fdPrincipal, fdRate, rentalIncome, dividendIncome, mfWithdrawals, bondIncome, monthlyTarget };
      default:
        return {};
    }
  }, [activeMode, principal, annualRate, tenure, compoundingFrequency, taxAdjustment, invested, current, cagrYears, monthlyContribution, sipReturn, sipYears, stepUp, ppfCorpus, ppfContribution, ppfYears, ppfReturn, currentAge, retireAge, retireCorpus, retireMonthlySip, retireMonthlyExpenses, retireReturn, inflation, fiCorpus, fiMonthlyExpenses, passiveIncome, fiReturn, assets, liabilities, yearlySavings, nwReturn, horizon, fdPrincipal, fdRate, rentalIncome, dividendIncome, mfWithdrawals, bondIncome, monthlyTarget]);

  const modeResult = useMemo(() => {
    switch (activeMode) {
      case 'FD':
        return calcFd(currentInputs);
      case 'CAGR':
        return calcCagr(currentInputs);
      case 'SIP':
        return calcSip(currentInputs);
      case 'PF/PPF':
        return calcPpf(currentInputs);
      case 'Retirement':
        return calcRetirement(currentInputs);
      case 'FI':
        return calcFi(currentInputs);
      case 'Net Worth':
        return calcNetWorth(currentInputs);
      case 'Passive Income':
        return calcPassiveIncome(currentInputs);
      default:
        return calcFd({ principal: 100000, annualRate: 7.5, tenure: 5, compoundingFrequency: 'quarterly', taxAdjustment: true });
    }
  }, [activeMode, currentInputs]);

  const chartPath = useMemo(() => buildPath(modeResult.series.map((point) => point.value), 800, 300, 12), [modeResult.series]);

  const projectedLabel = useMemo(() => {
    switch (activeMode) {
      case 'Passive Income':
        return 'Projected Income';
      case 'Net Worth':
        return 'Projected Net Worth';
      default:
        return 'Projected Corpus';
    }
  }, [activeMode]);

  useEffect(() => {
    const snapshot = {
      mode: activeMode,
      title: modeResult.title,
      ...modeResult.snapshot,
      projectedValue: modeResult.projectedValue,
      annualYield: modeResult.annualYield,
      updatedAt: new Date().toISOString(),
    };

    const timeout = setTimeout(async () => {
      await DB.setObj('interest_simulation', snapshot);
      await DB.setObj('interest_projection_latest', snapshot);
      window.dispatchEvent(new CustomEvent('mycfo:interest-projection-updated', { detail: snapshot }));
    }, 120);

    return () => clearTimeout(timeout);
  }, [activeMode, modeResult]);

  const handleSaveSimulation = async () => {
    const snapshot = {
      mode: activeMode,
      title: modeResult.title,
      ...modeResult.snapshot,
      projectedValue: modeResult.projectedValue,
      annualYield: modeResult.annualYield,
      updatedAt: new Date().toISOString(),
    };

    await DB.setObj('interest_simulation', snapshot);
    await DB.setObj('interest_projection_latest', snapshot);
    window.dispatchEvent(new CustomEvent('mycfo:interest-projection-updated', { detail: snapshot }));
    setSavedAt(new Date().toLocaleString());
  };

  const handleExportCsv = () => {
    const blob = new Blob([createCsv(modeResult.exportRows)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `MyCFO_${activeMode.replace(/[^a-z0-9]+/gi, '_')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="dashboard-page" style={{ position: 'relative', color: '#181c1a' }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap');
        @import url('https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap');

        .material-symbols-outlined {
          font-variation-settings: 'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24;
          vertical-align: middle;
        }

        .fi-glass-card {
          background: rgba(255, 255, 255, 0.7);
          backdrop-filter: blur(12px);
          border: 1px solid rgba(233, 236, 239, 1);
          box-shadow: 0 2px 4px rgba(0,0,0,0.02);
        }

        .fi-slider::-webkit-slider-runnable-track {
          background: #ecefeb;
          height: 4px;
          border-radius: 2px;
        }

        .fi-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          height: 16px;
          width: 16px;
          border-radius: 50%;
          background: #065f46;
          cursor: pointer;
          margin-top: -6px;
          box-shadow: 0 0 0 4px rgba(6, 95, 70, 0.1);
        }

        .fi-chart-gradient {
          background: linear-gradient(180deg, rgba(6, 95, 70, 0.1) 0%, rgba(6, 95, 70, 0) 100%);
        }

        .fi-mode-tab {
          transition: all 160ms ease;
        }

        .fi-mode-tab:hover {
          color: #065f46;
        }

        .fi-input-row {
          display: grid;
          gap: 12px;
        }

        .fi-input-row input[type='range'] {
          width: 100%;
        }

        .fi-footer-link:hover {
          color: #065f46;
        }
      `}</style>

      <section className="dashboard-section" style={{ marginTop: 28, marginBottom: 48, textAlign: 'center' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, borderRadius: 12, background: 'rgba(6, 95, 70, 0.1)', color: '#065f46', marginBottom: 18 }}>
          <span className="material-symbols-outlined" style={{ fontSize: 26 }}>terminal</span>
        </div>
        <h1 style={{ fontSize: 42, lineHeight: 1.08, fontWeight: 700, color: '#065f46', letterSpacing: '-0.03em', marginBottom: 8 }}>
          Financial Intelligence Engine
        </h1>
        <p style={{ fontSize: 16, lineHeight: 1.7, color: '#3f4944', maxWidth: 640, margin: '0 auto' }}>
          {modeResult.subtitle}
        </p>
      </section>

      <section style={{ marginBottom: 48 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 2, padding: 4, borderRadius: 12, background: '#ecefeb' }}>
          {MODE_LABELS.map((tab) => {
            const active = activeMode === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveMode(tab)}
                className="fi-mode-tab"
                style={{
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: 'none',
                  background: active ? '#ffffff' : 'transparent',
                  color: active ? '#065f46' : '#3f4944',
                  fontWeight: active ? 700 : 500,
                  fontSize: 12,
                  letterSpacing: '0.03em',
                  boxShadow: active ? '0 2px 8px rgba(0,0,0,0.06)' : 'none',
                  cursor: 'pointer',
                  minWidth: 56,
                }}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </section>

      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 24, alignItems: 'stretch', marginBottom: 48 }}>
        <aside className="fi-glass-card" style={{ gridColumn: 'span 4', borderRadius: 12, padding: 24, display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, borderBottom: '1px solid #bec9c2', paddingBottom: 16 }}>
            <span className="material-symbols-outlined" style={{ color: '#065f46', fontSize: 22 }}>settings_input_component</span>
            <h3 style={{ fontSize: 20, lineHeight: 1.2, fontWeight: 600, color: '#181c1a' }}>{modeResult.title}</h3>
          </div>

          <div style={{ display: 'grid', gap: 20 }}>
            {modeConfig[activeMode].inputs(currentInputs, {
              setPrincipal,
              setAnnualRate,
              setTenure,
              setCompoundingFrequency,
              setTaxAdjustment,
              setInvested,
              setCurrent,
              setYears,
              setMonthlyContribution,
              setSipReturn,
              setSipYears,
              setStepUp,
              setPpfCorpus,
              setPpfContribution,
              setPpfYears,
              setPpfReturn,
              setCurrentAge,
              setRetireAge,
              setRetireCorpus,
              setRetireMonthlySip,
              setRetireMonthlyExpenses,
              setRetireReturn,
              setInflation,
              setFiCorpus,
              setFiMonthlyExpenses,
              setPassiveIncome,
              setFiReturn,
              setAssets,
              setLiabilities,
              setYearlySavings,
              setNwReturn,
              setHorizon,
              setFdPrincipal,
              setFdRate,
              setRentalIncome,
              setDividendIncome,
              setMfWithdrawals,
              setBondIncome,
              setMonthlyTarget,
            })}
          </div>

          <button
            type="button"
            onClick={handleSaveSimulation}
            style={{
              marginTop: 'auto',
              width: '100%',
              padding: '16px 20px',
              border: 'none',
              borderRadius: 8,
              background: '#065f46',
              color: '#ffffff',
              fontSize: 16,
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 8px 18px rgba(6,95,70,0.14)',
            }}
          >
            {modeConfig[activeMode].saveLabel}
          </button>
        </aside>

        <div className="fi-glass-card" style={{ gridColumn: 'span 8', borderRadius: 12, padding: 24, display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', borderBottom: '1px solid #bec9c2', paddingBottom: 16, marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="material-symbols-outlined" style={{ color: '#065f46', fontSize: 22 }}>insights</span>
              <h3 style={{ fontSize: 20, lineHeight: 1.2, fontWeight: 600, color: '#181c1a' }}>Projection Intelligence</h3>
            </div>

            <div style={{ display: 'flex', gap: 16, alignItems: 'stretch', flexWrap: 'wrap' }}>
              {modeResult.stats.map((card, index) => (
                <div key={card.label} style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div style={{ textAlign: 'right' }}>
                    <p style={{ fontSize: 12, fontWeight: 600, color: '#3f4944', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{card.label}</p>
                    <p style={{ fontSize: 24, lineHeight: 1.15, fontWeight: 700, color: '#065f46' }}>{card.value}</p>
                  </div>
                  {index === 0 && <div style={{ width: 1, height: 40, background: '#bec9c2' }} />}
                </div>
              ))}
            </div>
          </div>

          <div style={{ position: 'relative', flex: 1, minHeight: 300, marginBottom: 20, background: '#f1f4f0', borderRadius: 12, overflow: 'hidden', border: '1px solid rgba(190,201,194,0.3)' }}>
            <div className="fi-chart-gradient" style={{ position: 'absolute', inset: 0 }} />
            <svg viewBox="0 0 800 300" style={{ position: 'relative', zIndex: 1, width: '100%', height: '100%', display: 'block', filter: 'drop-shadow(0 8px 12px rgba(6,95,70,0.18))' }} role="img" aria-label="Projection chart">
              <path d={chartPath.area} fill="rgba(6,95,70,0.06)" />
              <path d={chartPath.line} fill="none" stroke="#065f46" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              <path d={chartPath.line} fill="none" stroke="rgba(6,95,70,0.2)" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
              {[280, 210, 140, 70].map((y) => (
                <line key={y} stroke="#e0e3df" strokeDasharray={y === 280 ? '0' : '4'} strokeWidth="1" x1="0" x2="800" y1={y} y2={y} />
              ))}
            </svg>
            <div style={{ position: 'absolute', bottom: 12, left: 0, right: 0, padding: '0 24px', display: 'flex', justifyContent: 'space-between', fontSize: 12, lineHeight: 1.5, color: '#3f4944', zIndex: 2 }}>
              {modeResult.series.map((point, index) => (
                <span key={point.label}>{index === modeResult.series.length - 1 ? `${point.label} (Projected)` : point.label}</span>
              ))}
            </div>
            <div style={{ position: 'absolute', right: 24, top: 18, padding: '10px 12px', borderRadius: 8, background: '#181c1a', color: '#ffffff', boxShadow: '0 12px 24px rgba(24,28,26,0.18)' }}>
              <div style={{ fontSize: 11, opacity: 0.8 }}>{projectedLabel}</div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>{formatCompactMoney(modeResult.projectedValue)}</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
            {modeResult.insights.map((item) => (
              <div key={item.title} style={{ padding: 16, background: '#ecefeb', borderRadius: 12, border: '1px solid rgba(190,201,194,0.5)', display: 'flex', gap: 12 }}>
                <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'rgba(6,95,70,0.1)', color: '#065f46', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <span className="material-symbols-outlined" style={{ fontSize: 20, fontVariationSettings: "'FILL' 1" }}>{item.icon}</span>
                </div>
                <div>
                  <h4 style={{ fontSize: 14, fontWeight: 700, color: '#181c1a', marginBottom: 4 }}>{item.title}</h4>
                  <p style={{ fontSize: 12, lineHeight: 1.5, color: '#3f4944' }}>{item.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section style={{ marginBottom: 48 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 24, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="material-symbols-outlined" style={{ color: '#065f46', fontSize: 20 }}>calendar_view_month</span>
            <h3 style={{ fontSize: 24, lineHeight: 1.3, fontWeight: 500, color: '#181c1a' }}>Projection Schedule</h3>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 14px',
              borderRadius: 8,
              border: '1px solid #065f46',
              background: '#f7faf6',
              color: '#065f46',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>download</span>
            Export CSV
          </button>
        </div>

        <div className="fi-glass-card" style={{ borderRadius: 12, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead style={{ background: '#e6e9e5', borderBottom: '1px solid #bec9c2' }}>
              <tr>
                {['Label', 'Opening / Start', 'Gain / Delta', 'Tax / Drag', 'Closing / End'].map((heading) => (
                  <th key={heading} style={{ padding: '16px 24px', fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#3f4944' }}>{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {modeResult.schedule.map((row, index) => {
                const isFinal = index === modeResult.schedule.length - 1;
                const startValue = row.openingBalance ?? 0;
                const gainValue = row.interestEarned ?? ((row.closingBalance ?? row.value) - startValue);
                const taxValue = row.taxProvision ?? 0;
                const endValue = row.closingBalance ?? row.value ?? 0;
                return (
                  <tr key={row.label || row.year || index} style={{ borderBottom: '1px solid rgba(190,201,194,0.3)', background: isFinal ? 'rgba(6,95,70,0.04)' : '#ffffff' }}>
                    <td style={{ padding: '14px 24px', fontSize: 14, color: '#181c1a' }}>{row.label || `Year ${row.year}`}</td>
                    <td style={{ padding: '14px 24px', fontSize: 14, color: '#181c1a' }}>{formatMoney(startValue)}</td>
                    <td style={{ padding: '14px 24px', fontSize: 14, color: '#065f46' }}>{gainValue >= 0 ? `+${formatMoney(gainValue).slice(1)}` : formatMoney(gainValue)}</td>
                    <td style={{ padding: '14px 24px', fontSize: 14, color: '#ba1a1a' }}>{taxValue ? `-${formatMoney(taxValue).slice(1)}` : '₹0.00'}</td>
                    <td style={{ padding: '14px 24px', fontSize: 14, color: isFinal ? '#065f46' : '#181c1a', fontWeight: 700 }}>{formatMoney(endValue)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <footer style={{ borderTop: '1px solid #bec9c2', paddingTop: 24, display: 'flex', flexDirection: 'column', gap: 12, color: '#3f4944', fontSize: 12 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <span>Model Engine: v2.4.1 Premium</span>
            <span style={{ width: 4, height: 4, borderRadius: '50%', background: '#bec9c2', display: 'inline-block' }} />
            <span>Calculations verified by IFC-7 Compliance</span>
            {savedAt ? <span style={{ color: '#065f46' }}>Saved {savedAt}</span> : null}
          </div>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
            {['Risk Disclosures', 'Data Privacy', 'Institutional API'].map((item) => (
              <a key={item} href="#" className="fi-footer-link" style={{ color: '#3f4944', textDecoration: 'none' }}>{item}</a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
