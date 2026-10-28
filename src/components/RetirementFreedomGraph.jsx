// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Premium Retirement & FIRE Freedom Trajectory Cockpit
// Actuarial Multi-Bucket Asset Compounding, 4% SWR & Growing Annuity Standards
// ═══════════════════════════════════════════════════════════════════════════════

import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { DB } from '../utils/db';
import { fmtCurr, formatINR } from '../utils/formatters';
import { getCurrencySymbol, getRegionVariant } from '../utils/localeConfig';
import { getOwnerAge, isSalaryIncomeSource, isOwnerRetired } from '../utils/financeEngines';
import {
  calculateCurrentCorpus,
  getAssetClassBuckets,
  projectPortfolioYearByYear,
  calculateTargetRequiredCorpus,
  calculateSuccessProbability,
  buildWealthJourneyMilestones,
  calculateInflationAdjustedExpenses,
  calculateSafeWithdrawalIncome,
  calculateAnnualExpenses,
  ASSET_CLASS_GROWTH_RATES
} from '../utils/retirementEngine';

// Actuarial Standard Benchmarks (CFA Institute & Actuarial Society Guidelines)
export const ACTUARIAL_STANDARDS = {
  PRE_RETIREMENT_RATE: 0.11,       // 11.0% p.a. pre-retirement growth
  POST_RETIREMENT_RATE: 0.07,      // 7.0% p.a. capital preservation return
  INFLATION_RATE: 0.06,            // 6.0% p.a. consumer price inflation (CPI)
  HEALTHCARE_INFLATION_RATE: 0.08, // 8.0% p.a. medical & lifestyle inflation in retirement
  SAFE_WITHDRAWAL_RATE: 0.04,      // 4.0% p.a. safe withdrawal rate (Trinity standard)
  RETIREMENT_AGE: 58,              // Standard target retirement age
  TARGET_AGE: 95,                  // Standard actuarial terminal life expectancy
  SAVINGS_RATE: 0.20               // 20% recommended savings rate
};

// Safe rate parser (handles both decimal 0.11 and percentage 11)
function parseRate(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const num = Number(val);
  if (isNaN(num) || num <= 0) return fallback;
  return num > 1 ? num / 100 : num;
}

export default function RetirementFreedomGraph({
  rawDataset,
  aggregates,
  variant = 'cockpit', // 'cockpit' | 'overview' | 'modal'
  onNavigateToTab,
  onNavigateToSection,
  showToast
}) {
  const isUS = getRegionVariant() === 'US';
  const currencySymbol = getCurrencySymbol();
  const svgContainerRef = useRef(null);

  // ─── 1. Demographics & Standard Base Values ────────────────────────────────
  const primaryOwner = useMemo(() => {
    return (rawDataset?.owners || []).find(o => o.is_primary) || rawDataset?.owners?.[0] || {};
  }, [rawDataset?.owners]);

  const standardBase = useMemo(() => {
    const rawAssumptions = rawDataset?.retirementAssumptions || {};
    const assumptions = Array.isArray(rawAssumptions) ? (rawAssumptions[0] || {}) : rawAssumptions;
    const currAge = getOwnerAge(primaryOwner, Number(assumptions.currentAge || assumptions.current_age) || 35);
    const retAge = Number(assumptions.retirementAge || assumptions.retirement_age) || ACTUARIAL_STANDARDS.RETIREMENT_AGE;
    const tgtAge = Number(assumptions.targetAge || assumptions.lifeExpectancy || assumptions.life_expectancy || assumptions.target_age) || ACTUARIAL_STANDARDS.TARGET_AGE;

    const preRate = parseRate(assumptions.preRetirementRate ?? assumptions.pre_ret_return ?? assumptions.pre_retirement_roi, ACTUARIAL_STANDARDS.PRE_RETIREMENT_RATE);
    const postRate = parseRate(assumptions.postRetirementRate ?? assumptions.post_ret_return ?? assumptions.post_retirement_roi, ACTUARIAL_STANDARDS.POST_RETIREMENT_RATE);
    const infRate = parseRate(assumptions.inflationRate ?? assumptions.inflation_rate ?? assumptions.inflation, ACTUARIAL_STANDARDS.INFLATION_RATE);
    const healthInfRate = parseRate(assumptions.healthcareInflationRate ?? assumptions.med_inflation ?? assumptions.healthcare_inflation_rate, ACTUARIAL_STANDARDS.HEALTHCARE_INFLATION_RATE);
    const swr = parseRate(assumptions.safeWithdrawalRate ?? assumptions.swr ?? assumptions.safe_withdrawal_rate, ACTUARIAL_STANDARDS.SAFE_WITHDRAWAL_RATE);

    return {
      currentAge: Math.max(18, Math.min(80, currAge)),
      retirementAge: Math.max(currAge, Math.min(75, retAge)),
      targetAge: Math.max(retAge + 5, Math.min(105, tgtAge)),
      preRetirementRate: preRate,
      postRetirementRate: postRate,
      inflationRate: infRate,
      healthcareInflationRate: healthInfRate,
      safeWithdrawalRate: swr
    };
  }, [primaryOwner, rawDataset?.retirementAssumptions]);

  // ─── 2. Interactive Sensitivity Simulator Levers ───────────────────────────
  const [simRetirementAge, setSimRetirementAge] = useState(standardBase.retirementAge);
  const [simMonthlySipUplift, setSimMonthlySipUplift] = useState(0);
  const [simPreReturn, setSimPreReturn] = useState(standardBase.preRetirementRate * 100);
  const [simPostReturn, setSimPostReturn] = useState(standardBase.postRetirementRate * 100);
  const [simInflation, setSimInflation] = useState(standardBase.inflationRate * 100);
  const [simHealthInflation, setSimHealthInflation] = useState(standardBase.healthcareInflationRate * 100);
  const [simSWR, setSimSWR] = useState(standardBase.safeWithdrawalRate * 100);

  // Display & Feature Toggles
  const [curveMode, setCurveMode] = useState('both'); // 'both' | 'nominal' | 'real'
  const [chartView, setChartView] = useState('curve'); // 'curve' | 'stacked'
  const [showTargetLine, setShowTargetLine] = useState(true);
  const [showMonteCarloBand, setShowMonteCarloBand] = useState(true);
  const [showSWRTrack, setShowSWRTrack] = useState(true);
  const [showExpenseTrack, setShowExpenseTrack] = useState(variant !== 'overview');
  const [showLevers, setShowLevers] = useState(variant === 'cockpit');
  const [showLedgerTable, setShowLedgerTable] = useState(false);
  const [ledgerFilter, setLedgerFilter] = useState('all'); // 'all' | 'accumulation' | 'drawdown'

  // Hover & Touch Scrub State
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const [hoverCursorPos, setHoverCursorPos] = useState(null);

  // Sync simulator state if standardBase changes
  useEffect(() => {
    setSimRetirementAge(standardBase.retirementAge);
    setSimPreReturn(standardBase.preRetirementRate * 100);
    setSimPostReturn(standardBase.postRetirementRate * 100);
    setSimInflation(standardBase.inflationRate * 100);
    setSimHealthInflation(standardBase.healthcareInflationRate * 100);
    setSimSWR(standardBase.safeWithdrawalRate * 100);
  }, [
    standardBase.retirementAge,
    standardBase.preRetirementRate,
    standardBase.postRetirementRate,
    standardBase.inflationRate,
    standardBase.healthcareInflationRate,
    standardBase.safeWithdrawalRate
  ]);

  // Check if current simulation matches standard actuarial baseline
  const isMatchingStandards = useMemo(() => {
    return (
      simRetirementAge === standardBase.retirementAge &&
      simMonthlySipUplift === 0 &&
      Math.abs(simPreReturn - ACTUARIAL_STANDARDS.PRE_RETIREMENT_RATE * 100) < 0.05 &&
      Math.abs(simPostReturn - ACTUARIAL_STANDARDS.POST_RETIREMENT_RATE * 100) < 0.05 &&
      Math.abs(simInflation - ACTUARIAL_STANDARDS.INFLATION_RATE * 100) < 0.05 &&
      Math.abs(simHealthInflation - ACTUARIAL_STANDARDS.HEALTHCARE_INFLATION_RATE * 100) < 0.05 &&
      Math.abs(simSWR - ACTUARIAL_STANDARDS.SAFE_WITHDRAWAL_RATE * 100) < 0.05
    );
  }, [
    simRetirementAge,
    standardBase.retirementAge,
    simMonthlySipUplift,
    simPreReturn,
    simPostReturn,
    simInflation,
    simHealthInflation,
    simSWR
  ]);

  const handleResetToStandard = () => {
    setSimRetirementAge(standardBase.retirementAge);
    setSimMonthlySipUplift(0);
    setSimPreReturn(ACTUARIAL_STANDARDS.PRE_RETIREMENT_RATE * 100);
    setSimPostReturn(ACTUARIAL_STANDARDS.POST_RETIREMENT_RATE * 100);
    setSimInflation(ACTUARIAL_STANDARDS.INFLATION_RATE * 100);
    setSimHealthInflation(ACTUARIAL_STANDARDS.HEALTHCARE_INFLATION_RATE * 100);
    setSimSWR(ACTUARIAL_STANDARDS.SAFE_WITHDRAWAL_RATE * 100);
    if (showToast) {
      showToast('Reset to Standard Actuarial Benchmarks (11% Pre · 7% Post · 6% Inf · 8% Med · 4% SWR)', 'info');
    }
  };

  // ─── 3. Live Balance Sheet & Actuarial Compounding Engine ──────────────────
  const modelData = useMemo(() => {
    const dbGetter = (table) => {
      if (rawDataset && rawDataset[table] !== undefined) return rawDataset[table];
      return DB.get(table) || [];
    };

    const liveCorpus = calculateCurrentCorpus(dbGetter);
    const liveBuckets = getAssetClassBuckets(dbGetter);

    // Baseline annual expenses and income
    let annualExpenses = Number(aggregates?.annualExpenses);
    if (!annualExpenses || isNaN(annualExpenses) || annualExpenses <= 0) {
      annualExpenses = calculateAnnualExpenses(dbGetter);
    }
    if (!annualExpenses || annualExpenses <= 0) {
      const loansList = dbGetter('loans') || [];
      const activeEmi = loansList.reduce((sum, l) => sum + (Number(l.emi || 0) * 12), 0);
      annualExpenses = activeEmi > 0 ? activeEmi : 0;
    }

    let annualIncome = Number(aggregates?.annualIncome);
    if (!annualIncome || isNaN(annualIncome) || annualIncome <= 0) {
      const incList = Array.isArray(rawDataset?.incomeSources)
        ? rawDataset.incomeSources
        : (DB.getObj('income_sources', []) || DB.get('income_sources') || []);
      const derivedInc = incList.reduce((s, r) => {
        const amt = Number(r.amount || 0);
        const freq = String(r.frequency || 'annual').toLowerCase();
        const mult = freq === 'monthly' ? 12 : freq === 'quarterly' ? 4 : 1;
        return s + (amt * mult);
      }, 0);
      annualIncome = derivedInc > 0 ? derivedInc : 0;
    }

    // Mutual estimation only if one is present and the other is 0
    if (annualIncome > 0 && annualExpenses === 0) {
      annualExpenses = Math.round(annualIncome * 0.7);
    } else if (annualExpenses > 0 && annualIncome === 0) {
      annualIncome = Math.round(annualExpenses / 0.7);
    }

    const monthlyExpenses = annualExpenses / 12;
    const baseAnnualSavings = Math.max(0, annualIncome - annualExpenses);
    const effectiveAnnualContribution = baseAnnualSavings + (simMonthlySipUplift * 12);

    const activeRetirementAge = Number(simRetirementAge) || standardBase.retirementAge;
    const activeCurrentAge = standardBase.currentAge;
    const activeTargetAge = standardBase.targetAge;
    const activePreReturn = Number(simPreReturn) / 100;
    const activePostReturn = Number(simPostReturn) / 100;
    const activeInflation = Number(simInflation) / 100;
    const activeHealthInflation = Number(simHealthInflation) / 100;
    const activeSWR = Number(simSWR) / 100;

    const lifeEvents = Array.isArray(rawDataset?.lifeEvents)
      ? rawDataset.lifeEvents
      : (DB.getObj('life_events', []) || DB.get('life_events') || []);

    const yearsToRetirement = Math.max(0, activeRetirementAge - activeCurrentAge);

    // Standard Actuarial Target Required Corpus (Growing Annuity Formula)
    const annualExpenseAtRetirement = calculateInflationAdjustedExpenses(monthlyExpenses, activeInflation, yearsToRetirement) * 12;
    const targetCorpusResult = calculateTargetRequiredCorpus({
      annualExpenseAtRetirement,
      postRetirementRate: activePostReturn,
      healthcareInflationRate: activeHealthInflation,
      retirementAge: activeRetirementAge,
      targetAge: activeTargetAge,
      safeWithdrawalRate: activeSWR
    });
    const targetRequiredCorpus = targetCorpusResult.targetRequiredCorpus || 0;
    const growingAnnuityFactor = targetCorpusResult.growingAnnuityFactor || 0;

    // SWR 25x FIRE Benchmark Comparison
    const fire25xTargetCorpus = Math.round(annualExpenseAtRetirement * (1 / activeSWR));

    // Dynamic Multi-Bucket Growth Rates scaled with activePreReturn
    const growthRatio = activePreReturn / ACTUARIAL_STANDARDS.PRE_RETIREMENT_RATE;
    const scaledGrowthRates = {
      equity: Math.max(0.01, (ASSET_CLASS_GROWTH_RATES.equity || 0.12) * growthRatio),
      debt: Math.max(0.01, (ASSET_CLASS_GROWTH_RATES.debt || 0.07) * growthRatio),
      gold: Math.max(0.01, (ASSET_CLASS_GROWTH_RATES.gold || 0.08) * growthRatio),
      realEstate: Math.max(0.01, (ASSET_CLASS_GROWTH_RATES.realEstate || 0.04) * growthRatio),
      cash: Math.max(0.01, (ASSET_CLASS_GROWTH_RATES.cash || 0.04) * growthRatio),
      retirals: Math.max(0.01, (ASSET_CLASS_GROWTH_RATES.retirals || 0.08) * growthRatio),
      alternatives: Math.max(0.01, (ASSET_CLASS_GROWTH_RATES.alternatives || 0.14) * growthRatio)
    };

    // Full Year-by-Year Multi-Bucket Compounding Trajectory
    const rawTrajectory = projectPortfolioYearByYear({
      buckets: liveBuckets,
      annualContributionToday: effectiveAnnualContribution,
      annualExpenseToday: annualExpenses,
      inflationRate: activeInflation,
      healthcareInflationRate: activeHealthInflation,
      currentAge: activeCurrentAge,
      retirementAge: activeRetirementAge,
      targetAge: activeTargetAge,
      lifeEvents,
      preRetirementRate: activePreReturn,
      postRetirementRate: activePostReturn,
      growthRates: scaledGrowthRates
    });

    const currentYear = new Date().getFullYear();

    // Enrich trajectory with Real Purchasing Power, SWR capacity, and Monte Carlo Volatility Bounds
    const trajectory = rawTrajectory.map((p) => {
      const yearsFromStart = Math.max(0, p.age - activeCurrentAge);
      const deflator = Math.pow(1 + activeInflation, yearsFromStart);
      const realCorpus = Math.round(p.corpus / deflator);
      const swrAnnual = Math.round(p.corpus * activeSWR);
      const swrMonthly = Math.round(swrAnnual / 12);
      const realSwrAnnual = Math.round(swrAnnual / deflator);
      const realSwrMonthly = Math.round(swrMonthly / deflator);
      const expenseThisYear = p.expenseThisYear || p.annualExpense || 0;
      const realExpense = Math.round(expenseThisYear / deflator);

      // Match life events scheduled for this age
      const matchedEvents = (lifeEvents || []).filter(e => {
        const evtAge = Number(e.eventAge ?? e.age ?? (e.year ? activeCurrentAge + (Number(e.year) - currentYear) : 0));
        return evtAge === p.age;
      });

      // Monte Carlo volatility dispersion corridor (P10 stress test and P90 bull market)
      const sigmaAnnual = 0.10; // 10% blended multi-asset portfolio volatility
      const cumulativeSigma = sigmaAnnual * Math.sqrt(Math.max(1, yearsFromStart));
      const p90Corpus = yearsFromStart === 0 ? p.corpus : Math.round(p.corpus * Math.exp(1.28 * cumulativeSigma - 0.5 * cumulativeSigma * cumulativeSigma));
      const p10Corpus = yearsFromStart === 0 ? p.corpus : Math.max(0, Math.round(p.corpus * Math.exp(-1.28 * cumulativeSigma - 0.5 * cumulativeSigma * cumulativeSigma)));

      return {
        ...p,
        realCorpus,
        swrAnnual,
        swrMonthly,
        realSwrAnnual,
        realSwrMonthly,
        expenseThisYear,
        realExpense,
        p90Corpus,
        p10Corpus,
        deflator,
        matchedEvents
      };
    });

    // Extract Key Milestone Points
    const currentPoint = trajectory.find(p => p.age === activeCurrentAge) || trajectory[0];
    const retirementPoint = trajectory.find(p => p.age === activeRetirementAge) || trajectory[trajectory.length - 1];
    const targetPoint = trajectory.find(p => p.age === activeTargetAge) || trajectory[trajectory.length - 1];

    const currentInvestable = liveCorpus.financialAssets || (liveCorpus.totalCorpus - liveCorpus.realEstate) || liveCorpus.totalCorpus;
    const peakCorpus = retirementPoint?.corpus || currentInvestable;
    const residualCorpusAt95 = targetPoint?.corpus || 0;
    const residualRealCorpusAt95 = targetPoint?.realCorpus || 0;

    // SWR Calculations at Retirement Peak
    const { annualIncome: peakSwrAnnual, monthlyIncome: peakSwrMonthly } = calculateSafeWithdrawalIncome(peakCorpus, activeSWR);
    const peakRealSwrMonthly = Math.round(peakSwrMonthly / Math.pow(1 + activeInflation, yearsToRetirement));

    // Freedom Multiple (Investable Assets / Annual Living Burn)
    const freedomMultiple = annualExpenses > 0 ? (currentInvestable / annualExpenses) : 0;

    // Funding Gap / Surplus
    const corpusSurplus = peakCorpus - targetRequiredCorpus;
    const fundingRatio = targetRequiredCorpus > 0 ? (peakCorpus / targetRequiredCorpus) : 1.0;

    // FIRE Freedom Crossover Age (when projected corpus first meets or exceeds required corpus or 25x living burn)
    const firePoint = trajectory.find(p => p.corpus >= targetRequiredCorpus || (p.expenseThisYear > 0 && p.corpus >= p.expenseThisYear * (1 / activeSWR)));
    const fireAge = firePoint?.age || null;

    // Depletion Year Detection
    const depletionPoint = trajectory.find(p => p.age > activeRetirementAge && p.corpus <= 0);
    const depletionAge = depletionPoint?.age || null;
    const isInfiniteLongevity = !depletionAge;

    // Monte Carlo Probability of Success (1000 Seeded Iterations)
    const monteCarloProb = calculateSuccessProbability({
      currentAge: activeCurrentAge,
      retirementAge: activeRetirementAge,
      targetAge: activeTargetAge,
      currentCorpus: liveCorpus.totalCorpus,
      annualContributionToday: effectiveAnnualContribution,
      annualExpenseToday: annualExpenses,
      inflationRate: activeInflation,
      healthcareInflationRate: activeHealthInflation,
      preRetirementRate: activePreReturn,
      postRetirementRate: activePostReturn,
      buckets: liveBuckets
    }, 1000);

    // Build Comprehensive Milestone Ages
    const milestoneAges = buildWealthJourneyMilestones(activeCurrentAge, activeRetirementAge, activeTargetAge);
    if (fireAge && !milestoneAges.includes(fireAge)) {
      milestoneAges.push(fireAge);
    }
    (lifeEvents || []).forEach(e => {
      const evtAge = Number(e.eventAge ?? e.age ?? (e.year ? activeCurrentAge + (Number(e.year) - currentYear) : 0));
      if (evtAge >= activeCurrentAge && evtAge <= activeTargetAge && !milestoneAges.includes(evtAge)) {
        milestoneAges.push(evtAge);
      }
    });
    milestoneAges.sort((a, b) => a - b);

    return {
      liveCorpus,
      liveBuckets,
      trajectory,
      currentAge: activeCurrentAge,
      retirementAge: activeRetirementAge,
      targetAge: activeTargetAge,
      yearsToRetirement,
      annualExpenses,
      monthlyExpenses,
      annualIncome,
      effectiveAnnualContribution,
      currentInvestable,
      peakCorpus,
      residualCorpusAt95,
      residualRealCorpusAt95,
      targetRequiredCorpus,
      growingAnnuityFactor,
      fire25xTargetCorpus,
      corpusSurplus,
      fundingRatio,
      peakSwrAnnual,
      peakSwrMonthly,
      peakRealSwrMonthly,
      freedomMultiple,
      fireAge,
      depletionAge,
      isInfiniteLongevity,
      monteCarloProb,
      milestoneAges,
      lifeEvents,
      activePreReturn,
      activePostReturn,
      activeInflation,
      activeHealthInflation,
      activeSWR,
      currentPoint,
      retirementPoint,
      targetPoint
    };
  }, [
    rawDataset,
    aggregates?.annualExpenses,
    aggregates?.annualIncome,
    standardBase,
    simRetirementAge,
    simMonthlySipUplift,
    simPreReturn,
    simPostReturn,
    simInflation,
    simHealthInflation,
    simSWR
  ]);

  // Set default inspector point to retirement point on initial load
  useEffect(() => {
    if (!hoveredPoint && modelData?.retirementPoint) {
      setHoveredPoint(modelData.retirementPoint);
    }
  }, [modelData?.retirementPoint]);

  // ─── 4. SVG Chart Coordinates & Rendering Geometry ─────────────────────────
  const chartGeometry = useMemo(() => {
    const trajectory = modelData.trajectory;
    if (!trajectory || !trajectory.length) {
      return {
        svgPoints: [],
        linePath: '',
        areaPath: '',
        realLinePath: '',
        realAreaPath: '',
        targetY: null,
        swrPath: '',
        expensePath: '',
        mcAreaPath: '',
        milestoneDots: [],
        chartWidth: 760,
        chartHeight: 240
      };
    }

    const chartWidth = 760;
    const chartHeight = variant === 'overview' ? 250 : 270;
    const padTop = 26;
    const padBottom = 34;
    const padLeft = 28;
    const padRight = 36;

    const availableWidth = chartWidth - padLeft - padRight;
    const availableHeight = chartHeight - padTop - padBottom;

    const allNominalValues = trajectory.map(p => Number(p.corpus) || 0);
    const allRealValues = trajectory.map(p => Number(p.realCorpus) || 0);
    const allP90Values = trajectory.map(p => Number(p.p90Corpus) || 0);
    const targetVal = Number(modelData.targetRequiredCorpus) || 0;
    const maxVal = Math.max(...allNominalValues, ...allRealValues, ...allP90Values, targetVal, 1000000) * 1.12;
    const minVal = 0;
    const valRange = maxVal - minVal || 1;

    // Map each year point to SVG coordinate
    const svgPoints = trajectory.map((p, idx) => {
      const x = padLeft + (idx / Math.max(1, trajectory.length - 1)) * availableWidth;
      const y = chartHeight - padBottom - ((p.corpus - minVal) / valRange) * availableHeight;
      const realY = chartHeight - padBottom - ((p.realCorpus - minVal) / valRange) * availableHeight;
      const swrY = chartHeight - padBottom - ((p.swrAnnual - minVal) / valRange) * availableHeight;
      const expenseThisYear = p.expenseThisYear || p.annualExpense || 0;
      const expenseY = chartHeight - padBottom - ((expenseThisYear - minVal) / valRange) * availableHeight;
      const p90Y = chartHeight - padBottom - (((p.p90Corpus || p.corpus) - minVal) / valRange) * availableHeight;
      const p10Y = chartHeight - padBottom - (((p.p10Corpus || 0) - minVal) / valRange) * availableHeight;

      return {
        ...p,
        x,
        y: Math.max(padTop, Math.min(chartHeight - padBottom, y)),
        realY: Math.max(padTop, Math.min(chartHeight - padBottom, realY)),
        swrY: Math.max(padTop, Math.min(chartHeight - padBottom, swrY)),
        expenseY: Math.max(padTop, Math.min(chartHeight - padBottom, expenseY)),
        p90Y: Math.max(padTop, Math.min(chartHeight - padBottom, p90Y)),
        p10Y: Math.max(padTop, Math.min(chartHeight - padBottom, p10Y)),
        isFireYear: p.age === modelData.fireAge,
        isRetirementYear: p.age === modelData.retirementAge,
        isCurrentYear: p.age === modelData.currentAge,
        isDepletionYear: p.age === modelData.depletionAge
      };
    });

    // Nominal Wealth Path
    const linePath = svgPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${svgPoints[svgPoints.length - 1].x.toFixed(1)} ${chartHeight - padBottom} L ${svgPoints[0].x.toFixed(1)} ${chartHeight - padBottom} Z`;

    // Real Wealth Path (Today's Purchasing Power)
    const realLinePath = svgPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.realY.toFixed(1)}`).join(' ');
    const realAreaPath = `${realLinePath} L ${svgPoints[svgPoints.length - 1].x.toFixed(1)} ${chartHeight - padBottom} L ${svgPoints[0].x.toFixed(1)} ${chartHeight - padBottom} Z`;

    // Monte Carlo Confidence Band Area (P10 to P90)
    const mcTopPath = svgPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.p90Y.toFixed(1)}`).join(' ');
    const mcBottomReversed = [...svgPoints].reverse().map(pt => `L ${pt.x.toFixed(1)} ${pt.p10Y.toFixed(1)}`).join(' ');
    const mcAreaPath = `${mcTopPath} ${mcBottomReversed} Z`;

    // 4% SWR Safe Income Track Path
    const swrPath = svgPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.swrY.toFixed(1)}`).join(' ');

    // Living Burn Track Path
    const expensePath = svgPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.expenseY.toFixed(1)}`).join(' ');

    // Actuarial Target Benchmark Line Y
    const targetY = targetVal > 0
      ? chartHeight - padBottom - ((targetVal - minVal) / valRange) * availableHeight
      : null;

    // Milestone Dots
    const milestoneDots = modelData.milestoneAges.map(age => {
      return svgPoints.find(p => p.age === age) || null;
    }).filter(Boolean);

    // Phase boundary X coordinates
    const retPoint = svgPoints.find(p => p.age === modelData.retirementAge) || svgPoints[svgPoints.length - 1];
    const accumulationWidth = Math.max(0, retPoint.x - padLeft);

    // Multi-bucket stacked area calculations (for Stacked View)
    const bucketKeys = ['equity', 'debt', 'retirals', 'realEstate', 'gold', 'cash', 'alternatives'];
    const bucketColors = {
      equity: '#10b981',      // emerald
      debt: '#0284c7',        // sky
      retirals: '#8b5cf6',    // purple
      realEstate: '#f59e0b',  // amber
      gold: '#eab308',        // gold
      cash: '#065f46',        // deep green
      alternatives: '#ec4899' // pink
    };

    const stackedLayers = [];
    if (chartView === 'stacked') {
      let previousHeights = svgPoints.map(() => 0);
      bucketKeys.forEach(key => {
        const topCoords = svgPoints.map((pt, idx) => {
          const val = Number(pt.buckets?.[key] || 0);
          const currentTotal = previousHeights[idx] + val;
          const y = chartHeight - padBottom - ((currentTotal - minVal) / valRange) * availableHeight;
          return { x: pt.x, y: Math.max(padTop, y) };
        });

        const bottomCoords = svgPoints.map((pt, idx) => {
          const currentTotal = previousHeights[idx];
          const y = chartHeight - padBottom - ((currentTotal - minVal) / valRange) * availableHeight;
          return { x: pt.x, y: Math.max(padTop, y) };
        });

        const topPath = topCoords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
        const bottomReversed = [...bottomCoords].reverse().map(c => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
        const layerAreaPath = `${topPath} ${bottomReversed} Z`;

        stackedLayers.push({
          key,
          name: key === 'realEstate' ? 'Real Estate' : key.charAt(0).toUpperCase() + key.slice(1),
          color: bucketColors[key],
          path: layerAreaPath
        });

        previousHeights = previousHeights.map((h, idx) => h + Number(svgPoints[idx].buckets?.[key] || 0));
      });
    }

    return {
      chartWidth,
      chartHeight,
      padTop,
      padBottom,
      padLeft,
      padRight,
      maxVal,
      svgPoints,
      linePath,
      areaPath,
      realLinePath,
      realAreaPath,
      mcAreaPath,
      swrPath,
      expensePath,
      targetY: targetY !== null ? Math.max(padTop, Math.min(chartHeight - padBottom, targetY)) : null,
      milestoneDots,
      retX: retPoint.x,
      accumulationWidth,
      stackedLayers
    };
  }, [modelData, variant, chartView]);

  // ─── 5. Mouse & Touch Scrubbing Handlers ────────────────────────────────────
  const handleScrub = useCallback((clientX, clientY) => {
    if (!svgContainerRef.current || !chartGeometry.svgPoints.length) return;
    const rect = svgContainerRef.current.getBoundingClientRect();
    const mouseX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const mouseY = Math.max(0, Math.min(rect.height, clientY - rect.top));

    const viewBoxX = (mouseX / Math.max(1, rect.width)) * chartGeometry.chartWidth;

    let closest = chartGeometry.svgPoints[0];
    let minDiff = Math.abs(closest.x - viewBoxX);

    for (let i = 1; i < chartGeometry.svgPoints.length; i++) {
      const diff = Math.abs(chartGeometry.svgPoints[i].x - viewBoxX);
      if (diff < minDiff) {
        minDiff = diff;
        closest = chartGeometry.svgPoints[i];
      }
    }

    setHoveredPoint(closest);
    setHoverCursorPos({
      pixelX: mouseX,
      pixelY: mouseY,
      containerWidth: rect.width,
      containerHeight: rect.height
    });
  }, [chartGeometry]);

  const handleMouseMove = useCallback((e) => {
    handleScrub(e.clientX, e.clientY);
  }, [handleScrub]);

  const handleTouchMove = useCallback((e) => {
    if (e.touches && e.touches[0]) {
      handleScrub(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, [handleScrub]);

  const handleMouseLeave = useCallback(() => {
    setHoverCursorPos(null);
  }, []);

  // ─── 6. CSV Export of Year-by-Year Actuarial Ledger ─────────────────────────
  const handleExportCSV = useCallback(() => {
    if (!modelData?.trajectory?.length) return;
    const headers = [
      'Age',
      'Year',
      'Phase',
      `Nominal Wealth (${currencySymbol})`,
      `Real Purchasing Power (${currencySymbol})`,
      `Annual Living Burn (${currencySymbol})`,
      `4% SWR Annual Income (${currencySymbol})`,
      `4% SWR Monthly Income (${currencySymbol})`,
      `Real Monthly Income (${currencySymbol})`,
      'Rate Applied (%)'
    ];

    const rows = modelData.trajectory.map(r => [
      r.age,
      r.year,
      r.phase,
      r.corpus,
      r.realCorpus,
      r.expenseThisYear || r.annualExpense || 0,
      r.swrAnnual,
      r.swrMonthly,
      r.realSwrMonthly,
      ((r.rateApplied || 0) * 100).toFixed(1) + '%'
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `MyCFO_Retirement_Actuarial_Ledger_Age_${modelData.currentAge}_to_${modelData.targetAge}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    if (showToast) showToast('📥 Actuarial ledger exported to CSV successfully', 'success');
  }, [modelData, currencySymbol, showToast]);

  // Filtered trajectory for ledger table
  const filteredTrajectory = useMemo(() => {
    if (ledgerFilter === 'accumulation') {
      return modelData.trajectory.filter(p => p.age <= modelData.retirementAge);
    }
    if (ledgerFilter === 'drawdown') {
      return modelData.trajectory.filter(p => p.age >= modelData.retirementAge);
    }
    return modelData.trajectory;
  }, [modelData.trajectory, ledgerFilter, modelData.retirementAge]);

  const activeInspectPoint = hoveredPoint || modelData.retirementPoint || modelData.trajectory[0];

  return (
    <div className={`w-full flex flex-col ${variant === 'overview' ? 'gap-4' : 'gap-6'}`}>

      {/* ─── A. ACTUARIAL STANDARDS BENCHMARK RIBBON ─── */}
      <div className="bg-[#f0fdf4] rounded-2xl p-3 sm:p-4 border border-[#10b981]/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 shadow-2xs">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#004532] text-white text-[11px] font-black uppercase tracking-wider">
            <span>🛡️ Actuarial Standards</span>
          </div>
          <span className="text-xs font-bold text-[#065f46]">
            Age {ACTUARIAL_STANDARDS.RETIREMENT_AGE} Ret · 95 Longevity · 11% Pre · 7% Post · 6% CPI · 8% Med · 4% SWR
          </span>
          {isMatchingStandards ? (
            <span className="px-2 py-0.5 rounded-full bg-[#10b981]/20 text-[#065f46] text-[10px] font-bold flex items-center gap-1">
              <span>✓</span> Standard Baseline Active
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#92400e] text-[10px] font-bold flex items-center gap-1 border border-[#f59e0b]/30">
              <span>⚡</span> Custom Scenario Active
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {!isMatchingStandards && (
            <button
              type="button"
              onClick={handleResetToStandard}
              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white text-[#004532] border border-[#10b981]/40 hover:bg-[#e1e3e0] transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
            >
              ↺ Reset to Standards
            </button>
          )}
          {variant === 'overview' && onNavigateToTab && (
            <button
              type="button"
              onClick={() => onNavigateToTab('retirement')}
              className="px-3 py-1 rounded-lg text-xs font-black bg-[#004532] text-white hover:bg-[#003426] transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
            >
              Open Full Cockpit →
            </button>
          )}
        </div>
      </div>

      {/* ─── B. EXECUTIVE FREEDOM METRIC STRIP ─── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        
        {/* Metric 1: Current Investable Capital */}
        <div className="bg-white rounded-xl p-3 border border-[#bec9c2]/50 shadow-2xs flex flex-col justify-between hover:border-[#004532]/40 transition-colors">
          <div className="flex items-center justify-between text-[10px] font-bold text-[#5F6B7A] uppercase tracking-wider mb-1">
            <span>Investable Now</span>
            <span className="text-xs">💼</span>
          </div>
          <span className="text-base sm:text-lg font-black text-[#004532]">
            {fmtCurr(modelData.currentInvestable, true)}
          </span>
          <span className="text-[10px] text-[#5F6B7A] mt-0.5">
            Age {modelData.currentAge} Baseline
          </span>
        </div>

        {/* Metric 2: Projected Peak Corpus */}
        <div className="bg-white rounded-xl p-3 border border-[#10b981]/40 shadow-2xs flex flex-col justify-between hover:border-[#10b981] transition-colors">
          <div className="flex items-center justify-between text-[10px] font-bold text-[#065f46] uppercase tracking-wider mb-1">
            <span>Peak at Age {modelData.retirementAge}</span>
            <span className="text-xs">🏆</span>
          </div>
          <span className="text-base sm:text-lg font-black text-[#059669]">
            {fmtCurr(modelData.peakCorpus, true)}
          </span>
          <span className="text-[10px] text-[#065f46] font-semibold mt-0.5">
            {modelData.currentInvestable > 0 ? `${(modelData.peakCorpus / modelData.currentInvestable).toFixed(1)}x Growth` : 'Compounded'}
          </span>
        </div>

        {/* Metric 3: Actuarial Required Corpus */}
        <div className="bg-white rounded-xl p-3 border border-[#f59e0b]/40 shadow-2xs flex flex-col justify-between hover:border-[#f59e0b] transition-colors">
          <div className="flex items-center justify-between text-[10px] font-bold text-[#b45309] uppercase tracking-wider mb-1">
            <span>Target Required</span>
            <span className="text-xs">🎯</span>
          </div>
          <span className="text-base sm:text-lg font-black text-[#d97706]">
            {fmtCurr(modelData.targetRequiredCorpus, true)}
          </span>
          <span className="text-[10px] text-[#b45309] mt-0.5">
            Growing Annuity (Age {modelData.targetAge})
          </span>
        </div>

        {/* Metric 4: Safe Monthly SWR Income */}
        <div className="bg-white rounded-xl p-3 border border-[#06b6d4]/40 shadow-2xs flex flex-col justify-between hover:border-[#0284c7] transition-colors">
          <div className="flex items-center justify-between text-[10px] font-bold text-[#0891b2] uppercase tracking-wider mb-1">
            <span>4% SWR Income</span>
            <span className="text-xs">💧</span>
          </div>
          <span className="text-base sm:text-lg font-black text-[#0284c7]">
            {fmtCurr(modelData.peakSwrMonthly, true)} <span className="text-[10px] font-normal text-[#5F6B7A]">/ mo</span>
          </span>
          <span className="text-[10px] text-[#0891b2] font-semibold mt-0.5">
            {fmtCurr(modelData.peakSwrAnnual, true)} / yr
          </span>
        </div>

        {/* Metric 5: Real Purchasing Power at Retirement */}
        <div className="bg-white rounded-xl p-3 border border-[#0d9488]/40 shadow-2xs flex flex-col justify-between hover:border-[#0d9488] transition-colors">
          <div className="flex items-center justify-between text-[10px] font-bold text-[#0f766e] uppercase tracking-wider mb-1">
            <span>Real Monthly Value</span>
            <span className="text-xs">🛒</span>
          </div>
          <span className="text-base sm:text-lg font-black text-[#0d9488]">
            {fmtCurr(modelData.peakRealSwrMonthly, true)} <span className="text-[10px] font-normal text-[#5F6B7A]">/ mo</span>
          </span>
          <span className="text-[10px] text-[#0f766e] font-semibold mt-0.5">
            Today's Buying Power
          </span>
        </div>

        {/* Metric 6: Surplus / Shortfall Status */}
        <div className={`rounded-xl p-3 border shadow-2xs flex flex-col justify-between ${
          modelData.corpusSurplus >= 0 ? 'bg-[#ecfdf5] border-[#10b981]/50' : 'bg-[#fff1f2] border-[#f43f5e]/50'
        }`}>
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider mb-1">
            <span className={modelData.corpusSurplus >= 0 ? 'text-[#065f46]' : 'text-[#9f1239]'}>
              {modelData.corpusSurplus >= 0 ? 'Corpus Surplus' : 'Funding Deficit'}
            </span>
            <span className="text-xs">{modelData.corpusSurplus >= 0 ? '🛡️' : '⚠️'}</span>
          </div>
          <span className={`text-base sm:text-lg font-black ${
            modelData.corpusSurplus >= 0 ? 'text-[#059669]' : 'text-[#e11d48]'
          }`}>
            {modelData.corpusSurplus >= 0 ? `+${fmtCurr(modelData.corpusSurplus, true)}` : fmtCurr(modelData.corpusSurplus, true)}
          </span>
          <span className={`text-[10px] font-bold mt-0.5 ${
            modelData.corpusSurplus >= 0 ? 'text-[#065f46]' : 'text-[#9f1239]'
          }`}>
            {(modelData.fundingRatio * 100).toFixed(0)}% Funded to Age {modelData.targetAge}
          </span>
        </div>

        {/* Metric 7: FIRE Crossover Age */}
        <div className="bg-white rounded-xl p-3 border border-[#eab308]/40 shadow-2xs flex flex-col justify-between hover:border-[#eab308] transition-colors">
          <div className="flex items-center justify-between text-[10px] font-bold text-[#854d0e] uppercase tracking-wider mb-1">
            <span>FIRE Freedom Age</span>
            <span className="text-xs">🚀</span>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-base sm:text-lg font-black text-[#a16207]">
              {modelData.fireAge ? `Age ${modelData.fireAge}` : 'In Progress'}
            </span>
          </div>
          <span className="text-[10px] text-[#854d0e] mt-0.5">
            {modelData.fireAge && modelData.fireAge <= modelData.retirementAge
              ? `${modelData.retirementAge - modelData.fireAge} Yrs Ahead of Plan`
              : `${modelData.freedomMultiple.toFixed(1)}x Annual Spend`}
          </span>
        </div>

        {/* Metric 8: Monte Carlo Success Probability */}
        <div className="bg-white rounded-xl p-3 border border-[#8b5cf6]/40 shadow-2xs flex flex-col justify-between hover:border-[#8b5cf6] transition-colors">
          <div className="flex items-center justify-between text-[10px] font-bold text-[#6d28d9] uppercase tracking-wider mb-1">
            <span>Monte Carlo Prob</span>
            <span className="text-xs">🎲</span>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-base sm:text-lg font-black text-[#7c3aed]">
              {modelData.monteCarloProb}%
            </span>
            <span className="text-[10px] font-bold text-[#6d28d9]">
              {modelData.monteCarloProb >= 85 ? 'Fortified' : 'Viable'}
            </span>
          </div>
          <span className="text-[10px] text-[#5F6B7A] mt-0.5">
            1,000 Stress Scenarios
          </span>
        </div>
      </div>

      {/* ─── C. MAIN INTERACTIVE SVG GRAPH CONTAINER ─── */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-[#bec9c2]/50 shadow-sm flex flex-col gap-4">
        
        {/* Graph Header Toolbar */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#bec9c2]/30 pb-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-black text-[#004532] tracking-tight">
                Retirement & FIRE Freedom Trajectory
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-[#10b981]/15 text-[#065f46] text-[10px] font-black uppercase tracking-wider">
                11% Pre · 7% Post · 6% CPI · 8% Med · 4% SWR
              </span>
              {modelData.fireAge && (
                <span className="px-2 py-0.5 rounded-full bg-[#e9c349]/25 text-[#725c00] text-[10px] font-bold flex items-center gap-1">
                  <span>🚀</span> FIRE at Age {modelData.fireAge}
                </span>
              )}
              {modelData.depletionAge && (
                <span className="px-2 py-0.5 rounded-full bg-[#fee2e2] text-[#991b1b] text-[10px] font-bold flex items-center gap-1">
                  <span>⚠️</span> Depletes at Age {modelData.depletionAge}
                </span>
              )}
              {modelData.isInfiniteLongevity && (
                <span className="px-2 py-0.5 rounded-full bg-[#ecfdf5] text-[#065f46] text-[10px] font-bold flex items-center gap-1">
                  <span>🛡️</span> Funded to Age {modelData.targetAge}+
                </span>
              )}
            </div>
            <p className="text-xs text-[#5F6B7A] mt-0.5">
              Dual-layer multi-bucket compounding curve with 4% SWR safe withdrawal floor, inflation discounting, and milestone goals.
            </p>
          </div>

          {/* Quick Graph Toggles */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Trajectory View vs Stacked Area View */}
            <div className="flex bg-[#f1f4f0] p-0.5 rounded-lg text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setChartView('curve')}
                className={`px-2 py-1 rounded-md cursor-pointer transition-all ${
                  chartView === 'curve' ? 'bg-[#004532] text-white shadow-2xs' : 'text-[#5F6B7A] hover:text-[#181c1a]'
                }`}
              >
                📈 Trajectory
              </button>
              <button
                type="button"
                onClick={() => setChartView('stacked')}
                className={`px-2 py-1 rounded-md cursor-pointer transition-all ${
                  chartView === 'stacked' ? 'bg-[#004532] text-white shadow-2xs' : 'text-[#5F6B7A] hover:text-[#181c1a]'
                }`}
              >
                📊 Stacked Buckets
              </button>
            </div>

            {/* Nominal vs Real Curve Toggle */}
            {chartView === 'curve' && (
              <div className="flex bg-[#f1f4f0] p-0.5 rounded-lg text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setCurveMode('nominal')}
                  className={`px-2 py-1 rounded-md cursor-pointer transition-all ${
                    curveMode === 'nominal' ? 'bg-white text-[#004532] shadow-2xs' : 'text-[#5F6B7A] hover:text-[#181c1a]'
                  }`}
                  title="Show future nominal values"
                >
                  Nominal
                </button>
                <button
                  type="button"
                  onClick={() => setCurveMode('real')}
                  className={`px-2 py-1 rounded-md cursor-pointer transition-all ${
                    curveMode === 'real' ? 'bg-white text-[#004532] shadow-2xs' : 'text-[#5F6B7A] hover:text-[#181c1a]'
                  }`}
                  title="Show purchasing power in today's terms"
                >
                  Real
                </button>
                <button
                  type="button"
                  onClick={() => setCurveMode('both')}
                  className={`px-2 py-1 rounded-md cursor-pointer transition-all ${
                    curveMode === 'both' ? 'bg-white text-[#004532] shadow-2xs' : 'text-[#5F6B7A] hover:text-[#181c1a]'
                  }`}
                  title="Show both nominal and real curves"
                >
                  Both
                </button>
              </div>
            )}

            {/* Target Line Toggle */}
            <button
              type="button"
              onClick={() => setShowTargetLine(!showTargetLine)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                showTargetLine ? 'bg-[#fef3c7] text-[#92400e] border border-[#f59e0b]/40' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
              }`}
            >
              <span>🎯</span> Target
            </button>

            {/* Monte Carlo Band Toggle */}
            {chartView === 'curve' && (
              <button
                type="button"
                onClick={() => setShowMonteCarloBand(!showMonteCarloBand)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  showMonteCarloBand ? 'bg-[#f5f3ff] text-[#6d28d9] border border-[#8b5cf6]/40' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                }`}
              >
                <span>🎲</span> Monte Carlo Band
              </button>
            )}

            {/* SWR Track Toggle */}
            <button
              type="button"
              onClick={() => setShowSWRTrack(!showSWRTrack)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                showSWRTrack ? 'bg-[#e0f2fe] text-[#0369a1] border border-[#0284c7]/40' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
              }`}
            >
              <span>💧</span> 4% SWR
            </button>

            {/* Expense Track Toggle */}
            <button
              type="button"
              onClick={() => setShowExpenseTrack(!showExpenseTrack)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                showExpenseTrack ? 'bg-[#fee2e2] text-[#991b1b] border border-[#ef4444]/40' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
              }`}
            >
              <span>🛒</span> Burn
            </button>

            {/* Levers Toggle */}
            <button
              type="button"
              onClick={() => setShowLevers(!showLevers)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                showLevers ? 'bg-[#004532] text-white shadow-2xs' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <span>⚙️</span> Actuarial Levers
            </button>

            {/* Ledger Toggle */}
            <button
              type="button"
              onClick={() => setShowLedgerTable(!showLedgerTable)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                showLedgerTable ? 'bg-[#004532] text-white shadow-2xs' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <span>📋</span> Ledger
            </button>
          </div>
        </div>

        {/* Dynamic Milestone Quick Jump Horizon Chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs no-scrollbar">
          <span className="text-[10px] font-bold text-[#5F6B7A] uppercase tracking-wider whitespace-nowrap">
            Key Horizons:
          </span>
          {chartGeometry.milestoneDots.map((m) => {
            const isHovered = activeInspectPoint?.age === m.age;
            const isRetirement = m.age === modelData.retirementAge;
            const isFire = m.age === modelData.fireAge;
            const hasLifeEvent = m.matchedEvents && m.matchedEvents.length > 0;

            return (
              <button
                key={m.age}
                type="button"
                onClick={() => setHoveredPoint(m)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer border ${
                  isHovered
                    ? 'bg-[#004532] text-white border-[#004532] shadow-2xs scale-102'
                    : isRetirement
                    ? 'bg-[#ecfdf5] text-[#065f46] border-[#10b981]/40'
                    : isFire
                    ? 'bg-[#fef9c3] text-[#713f12] border-[#eab308]/40'
                    : hasLifeEvent
                    ? 'bg-[#fdf4ff] text-[#86198f] border-[#d946ef]/40'
                    : 'bg-[#f8faf6] text-[#3f4944] border-[#bec9c2]/40 hover:bg-white'
                }`}
              >
                {`${isRetirement ? '🏆' : isFire ? '🚀' : hasLifeEvent ? '🚩' : '📍'} Age ${m.age} (${fmtCurr(m.corpus, true)})`}
              </button>
            );
          })}
        </div>

        {/* ─── D. SVG INTERACTIVE CANVAS ─── */}
        <div
          ref={svgContainerRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onTouchStart={handleTouchMove}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleMouseLeave}
          className="relative w-full rounded-2xl border border-[#bec9c2]/40 bg-gradient-to-b from-[#f8faf6] to-white p-2 cursor-crosshair select-none overflow-visible shadow-2xs"
          style={{ height: variant === 'overview' ? '260px' : '290px' }}
        >
          <svg
            className="w-full h-full overflow-visible"
            viewBox={`0 0 ${chartGeometry.chartWidth} ${chartGeometry.chartHeight}`}
            preserveAspectRatio="none"
          >
            <defs>
              {/* Nominal Wealth Curve Gradient */}
              <linearGradient id="retirementGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.38" />
                <stop offset="45%" stopColor="#059669" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#004532" stopOpacity="0.0" />
              </linearGradient>

              {/* Real Wealth Curve Gradient */}
              <linearGradient id="realWealthGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0d9488" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#0f766e" stopOpacity="0.0" />
              </linearGradient>

              {/* Monte Carlo P10 - P90 Corridor Gradient */}
              <linearGradient id="mcBandGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0.05" />
              </linearGradient>

              {/* Phase Background Shading */}
              <linearGradient id="accumPhaseGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
              </linearGradient>

              <linearGradient id="drawdownPhaseGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.04" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0.08" />
              </linearGradient>
            </defs>

            {/* 1. Background Phase Regions */}
            {chartGeometry.accumulationWidth > 0 && (
              <rect
                x={chartGeometry.padLeft}
                y={chartGeometry.padTop}
                width={chartGeometry.accumulationWidth}
                height={chartGeometry.chartHeight - chartGeometry.padTop - chartGeometry.padBottom}
                fill="url(#accumPhaseGrad)"
                rx="6"
                className="pointer-events-none"
              />
            )}
            {chartGeometry.accumulationWidth > 0 && (
              <rect
                x={chartGeometry.padLeft + chartGeometry.accumulationWidth}
                y={chartGeometry.padTop}
                width={chartGeometry.chartWidth - chartGeometry.padRight - (chartGeometry.padLeft + chartGeometry.accumulationWidth)}
                height={chartGeometry.chartHeight - chartGeometry.padTop - chartGeometry.padBottom}
                fill="url(#drawdownPhaseGrad)"
                rx="6"
                className="pointer-events-none"
              />
            )}

            {/* Horizontal Gridlines & Y-Axis Scale Markers */}
            {[0.2, 0.4, 0.6, 0.8].map((pct, idx) => {
              const yPos = chartGeometry.padTop + (chartGeometry.chartHeight - chartGeometry.padTop - chartGeometry.padBottom) * pct;
              const valAtLine = chartGeometry.maxVal * (1 - pct);
              return (
                <g key={idx} className="pointer-events-none">
                  <line
                    x1={chartGeometry.padLeft}
                    y1={yPos}
                    x2={chartGeometry.chartWidth - chartGeometry.padRight}
                    y2={yPos}
                    stroke="#e2e8f0"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                  <text
                    x={chartGeometry.padLeft + 4}
                    y={yPos - 3}
                    fill="#94a3b8"
                    fontSize="8.5"
                    fontWeight="bold"
                  >
                    {fmtCurr(valAtLine, true)}
                  </text>
                </g>
              );
            })}

            {/* 2. Monte Carlo Stochastic Confidence Band (P10 - P90) */}
            {showMonteCarloBand && chartView === 'curve' && chartGeometry.mcAreaPath && (
              <g className="pointer-events-none">
                <path d={chartGeometry.mcAreaPath} fill="url(#mcBandGrad)" />
              </g>
            )}

            {/* 3. Actuarial Target Benchmark Line */}
            {showTargetLine && chartGeometry.targetY !== null && chartGeometry.targetY >= chartGeometry.padTop && (
              <g className="pointer-events-none">
                <line
                  x1={chartGeometry.padLeft}
                  y1={chartGeometry.targetY}
                  x2={chartGeometry.chartWidth - chartGeometry.padRight}
                  y2={chartGeometry.targetY}
                  stroke="#d97706"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                  strokeOpacity="0.9"
                />
                <rect
                  x={chartGeometry.chartWidth - chartGeometry.padRight - 150}
                  y={Math.max(4, chartGeometry.targetY - 18)}
                  width="150"
                  height="16"
                  rx="4"
                  fill="#fef3c7"
                  stroke="#f59e0b"
                  strokeWidth="0.8"
                />
                <text
                  x={chartGeometry.chartWidth - chartGeometry.padRight - 75}
                  y={Math.max(16, chartGeometry.targetY - 6)}
                  textAnchor="middle"
                  fill="#92400e"
                  fontSize="9"
                  fontWeight="bold"
                >
                  🎯 Target: {fmtCurr(modelData.targetRequiredCorpus, true)}
                </text>
              </g>
            )}

            {/* 4. Retirement Milestone Vertical Beacon */}
            {chartGeometry.retX && (
              <g className="pointer-events-none">
                <line
                  x1={chartGeometry.retX}
                  y1={chartGeometry.padTop}
                  x2={chartGeometry.retX}
                  y2={chartGeometry.chartHeight - chartGeometry.padBottom}
                  stroke="#059669"
                  strokeWidth="1.8"
                  strokeDasharray="3 3"
                  strokeOpacity="0.8"
                />
                <text
                  x={chartGeometry.retX}
                  y={chartGeometry.padTop - 8}
                  textAnchor="middle"
                  fill="#065f46"
                  fontSize="9.5"
                  fontWeight="black"
                >
                  Age {modelData.retirementAge} (Peak)
                </text>
              </g>
            )}

            {/* 5. SWR Safe Passive Income Track (Secondary Curve) */}
            {showSWRTrack && chartGeometry.swrPath && (
              <g className="pointer-events-none">
                <path
                  d={chartGeometry.swrPath}
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth="2"
                  strokeDasharray="5 3"
                  strokeOpacity="0.85"
                />
              </g>
            )}

            {/* 6. Living Burn Track (Escalating Living Expense Curve) */}
            {showExpenseTrack && chartGeometry.expensePath && (
              <g className="pointer-events-none">
                <path
                  d={chartGeometry.expensePath}
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth="1.8"
                  strokeDasharray="3 3"
                  strokeOpacity="0.75"
                />
              </g>
            )}

            {/* 7. Stacked Area Multi-Bucket Layers (When Stacked View is active) */}
            {chartView === 'stacked' && chartGeometry.stackedLayers && chartGeometry.stackedLayers.map((layer) => (
              <path
                key={layer.key}
                d={layer.path}
                fill={layer.color}
                fillOpacity="0.35"
                stroke={layer.color}
                strokeWidth="1.2"
                className="transition-all duration-200"
              />
            ))}

            {/* 8. Trajectory Mode Curves (When Curve View is active) */}
            {chartView === 'curve' && (
              <>
                {/* Real (Purchasing Power) Area & Line */}
                {(curveMode === 'real' || curveMode === 'both') && chartGeometry.realAreaPath && (
                  <path d={chartGeometry.realAreaPath} fill="url(#realWealthGrad)" />
                )}
                {(curveMode === 'real' || curveMode === 'both') && chartGeometry.realLinePath && (
                  <path
                    d={chartGeometry.realLinePath}
                    fill="none"
                    stroke="#0d9488"
                    strokeWidth="2.2"
                    strokeDasharray={curveMode === 'both' ? '6 3' : 'none'}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Nominal Wealth Area & Line */}
                {(curveMode === 'nominal' || curveMode === 'both') && chartGeometry.areaPath && (
                  <path d={chartGeometry.areaPath} fill="url(#retirementGrad)" />
                )}
                {(curveMode === 'nominal' || curveMode === 'both') && chartGeometry.linePath && (
                  <path
                    d={chartGeometry.linePath}
                    fill="none"
                    stroke="#004532"
                    strokeWidth="3.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </>
            )}

            {/* 9. Milestone Nodes */}
            {chartGeometry.milestoneDots.map((dot, idx) => {
              const isHovered = activeInspectPoint?.age === dot.age;
              const isRetirement = dot.age === modelData.retirementAge;
              const isFire = dot.age === modelData.fireAge;
              const hasLifeEvent = dot.matchedEvents && dot.matchedEvents.length > 0;

              const circleFill = isHovered
                ? '#004532'
                : isRetirement
                ? '#10b981'
                : isFire
                ? '#eab308'
                : hasLifeEvent
                ? '#d946ef'
                : '#ffffff';
              const circleStroke = isRetirement ? '#004532' : isFire ? '#854d0e' : hasLifeEvent ? '#86198f' : '#004532';

              return (
                <g
                  key={dot.age || idx}
                  className="cursor-pointer"
                  onClick={() => setHoveredPoint(dot)}
                >
                  <circle
                    cx={dot.x}
                    cy={dot.y}
                    r={isHovered ? 7.5 : isRetirement ? 6.5 : hasLifeEvent ? 5.5 : 4}
                    fill={circleFill}
                    stroke={circleStroke}
                    strokeWidth="2"
                    className="transition-all duration-150"
                  />
                  <text
                    x={dot.x}
                    y={chartGeometry.chartHeight - chartGeometry.padBottom + 14}
                    textAnchor="middle"
                    fill={isHovered ? '#004532' : '#5F6B7A'}
                    fontSize="9.5"
                    fontWeight={isHovered ? 'black' : 'bold'}
                  >
                    {dot.age}
                  </text>
                </g>
              );
            })}

            {/* 10. Hover Crosshair Guideline & Beacon */}
            {activeInspectPoint && (
              <g className="pointer-events-none">
                <line
                  x1={activeInspectPoint.x}
                  y1={chartGeometry.padTop}
                  x2={activeInspectPoint.x}
                  y2={chartGeometry.chartHeight - chartGeometry.padBottom}
                  stroke="#004532"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                  strokeOpacity="0.8"
                />
                <circle
                  cx={activeInspectPoint.x}
                  cy={activeInspectPoint.y}
                  r="10"
                  fill="rgba(16, 185, 129, 0.25)"
                  stroke="#10b981"
                  strokeWidth="1.5"
                />
                <circle
                  cx={activeInspectPoint.x}
                  cy={activeInspectPoint.y}
                  r="5"
                  fill="#004532"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                {curveMode === 'both' && chartView === 'curve' && (
                  <circle
                    cx={activeInspectPoint.x}
                    cy={activeInspectPoint.realY}
                    r="4"
                    fill="#0d9488"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                )}
              </g>
            )}
          </svg>

          {/* ─── EMPTY STATE OVERLAY FOR NEW / ZERO-DATA ACCOUNTS ─── */}
          {modelData.currentInvestable === 0 && modelData.targetRequiredCorpus === 0 && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/90 backdrop-blur-xs p-6 text-center rounded-2xl">
              <span className="text-3xl mb-2">⏳</span>
              <h4 className="text-sm font-bold text-[#004532]">Retirement Trajectory Unconfigured</h4>
              <p className="text-xs text-[#5F6B7A] max-w-md mt-1 mb-3">
                No investment holdings or living expenses recorded yet. Add your assets in Portfolio or expenses in Retirement settings to project your actuarial compounding and 4% SWR freedom journey to Age 95.
              </p>
              {onNavigateToSection && (
                <button
                  type="button"
                  onClick={() => onNavigateToSection('mf')}
                  className="px-4 py-2 rounded-xl bg-[#004532] hover:bg-[#003426] text-white text-xs font-bold transition-all cursor-pointer shadow-xs"
                >
                  + Add Assets in Portfolio
                </button>
              )}
            </div>
          )}

          {/* ─── FLOATING GLASSMORPHIC HUD (Non-clipping smart positioning) ─── */}
          {hoverCursorPos && hoveredPoint && (
            <div
              className="absolute pointer-events-none z-30 transition-all duration-75 ease-out shadow-2xl rounded-2xl border border-white/20 bg-[#002d1f]/95 backdrop-blur-md text-white p-3.5 w-76 text-left"
              style={{
                left: `${Math.max(8, Math.min(hoverCursorPos.containerWidth - 310, hoverCursorPos.pixelX - 155))}px`,
                top: hoverCursorPos.pixelY > 150
                  ? `${Math.max(6, hoverCursorPos.pixelY - 185)}px`
                  : `${Math.min(hoverCursorPos.containerHeight - 160, hoverCursorPos.pixelY + 16)}px`
              }}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-black text-white">
                    Age {hoveredPoint.age}
                  </span>
                  <span className="text-[10px] text-white/60 font-semibold">
                    ({hoveredPoint.year})
                  </span>
                </div>
                <span className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${
                  hoveredPoint.age === modelData.retirementAge
                    ? 'bg-[#10b981] text-[#002d1f] font-black'
                    : hoveredPoint.isFireYear
                    ? 'bg-[#fef08a] text-[#713f12] font-black'
                    : hoveredPoint.phase === 'Accumulation'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                }`}>
                  {hoveredPoint.age === modelData.retirementAge ? 'Retirement Peak' : hoveredPoint.isFireYear ? '🚀 FIRE Freedom' : hoveredPoint.phase}
                </span>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-white/70 text-[11px]">Nominal Wealth:</span>
                  <span className="font-black text-[#a7f3d0] text-sm">
                    {fmtCurr(hoveredPoint.corpus, true)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-white/70">Real Value (Today's Power):</span>
                  <span className="font-bold text-[#5eead4]">
                    {fmtCurr(hoveredPoint.realCorpus, true)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-white/10">
                  <span className="text-white/70">4% SWR Safe Income:</span>
                  <span className="font-bold text-[#38bdf8]">
                    {fmtCurr(hoveredPoint.swrMonthly, true)} / mo
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-white/70">
                    {hoveredPoint.phase === 'Accumulation' ? 'Annual Living Expense:' : 'Drawdown Living Burn:'}
                  </span>
                  <span className="font-semibold text-[#fef08a]">
                    {fmtCurr(hoveredPoint.expenseThisYear || hoveredPoint.annualExpense, true)} / yr
                  </span>
                </div>

                {hoveredPoint.matchedEvents && hoveredPoint.matchedEvents.length > 0 && (
                  <div className="bg-pink-900/40 border border-pink-500/40 rounded-lg p-1.5 text-[10px] text-pink-200 mt-1">
                    {hoveredPoint.matchedEvents.map((evt, eIdx) => (
                      <div key={eIdx} className="flex justify-between items-center">
                        <span className="font-bold">🚩 {evt.name || 'Life Event'}</span>
                        <span>{fmtCurr(evt.amount || evt.cost_today || 0, true)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ─── E. PERSISTENT LIVE INSPECTOR STRIP ─── */}
        <div className="bg-[#f8faf6] rounded-xl p-3 border border-[#bec9c2]/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-lg bg-[#004532] text-white font-black text-xs">
              {activeInspectPoint ? `Age ${activeInspectPoint.age} (${activeInspectPoint.year})` : 'Timeline Inspector'}
            </span>
            <span className="font-bold text-[#5F6B7A]">
              Phase: <strong className="text-[#004532]">{activeInspectPoint?.phase || 'Accumulation'}</strong>
            </span>
          </div>

          <div className="flex items-center gap-4 flex-wrap">
            <div>
              <span className="text-[#5F6B7A] text-[10px] uppercase font-bold block">Nominal Wealth</span>
              <span className="text-sm font-black text-[#004532]">{fmtCurr(activeInspectPoint?.corpus || 0, true)}</span>
            </div>
            <div>
              <span className="text-[#5F6B7A] text-[10px] uppercase font-bold block">Real Purchasing Power</span>
              <span className="text-sm font-black text-[#0d9488]">{fmtCurr(activeInspectPoint?.realCorpus || 0, true)}</span>
            </div>
            <div>
              <span className="text-[#5F6B7A] text-[10px] uppercase font-bold block">4% SWR Safe Pension</span>
              <span className="text-sm font-black text-[#0284c7]">{fmtCurr(activeInspectPoint?.swrMonthly || 0, true)} / mo</span>
            </div>
            <div>
              <span className="text-[#5F6B7A] text-[10px] uppercase font-bold block">Living Burn</span>
              <span className="text-sm font-bold text-[#b45309]">{fmtCurr((activeInspectPoint?.expenseThisYear || activeInspectPoint?.annualExpense || 0) / 12, true)} / mo</span>
            </div>
          </div>
        </div>

        {/* X-Axis Horizon Legend */}
        <div className="flex justify-between items-center text-[10px] text-[#5F6B7A] font-bold px-1 uppercase tracking-wider">
          <span>Start: Age {modelData.currentAge}</span>
          <span className="text-[#059669]">Retirement: Age {modelData.retirementAge} (Peak)</span>
          <span>Longevity Horizon: Age {modelData.targetAge}</span>
        </div>

        {/* Chart Color Legend Bar */}
        <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-[#bec9c2]/30 text-xs text-[#5F6B7A]">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-[#004532]" />
              <strong className="text-[#181c1a]">Projected Wealth Curve</strong>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-4 h-0.5 border-t-2 border-dashed border-[#0d9488]" />
              <strong className="text-[#0d9488]">Real Value (Purchasing Power)</strong>
            </span>
            {showMonteCarloBand && (
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-[#8b5cf6]/20 border border-[#8b5cf6]/40" />
                <strong className="text-[#6d28d9]">Monte Carlo Band (P10 - P90)</strong>
              </span>
            )}
            {showTargetLine && (
              <span className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t-2 border-dashed border-[#d97706]" />
                <strong className="text-[#d97706]">Target Required ({fmtCurr(modelData.targetRequiredCorpus, true)})</strong>
              </span>
            )}
            {showSWRTrack && (
              <span className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t-2 border-dashed border-[#0284c7]" />
                <strong className="text-[#0284c7]">4% SWR Income</strong>
              </span>
            )}
            {showExpenseTrack && (
              <span className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t-2 border-dashed border-[#ef4444]" />
                <strong className="text-[#ef4444]">Annual Living Burn</strong>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ─── F. INTERACTIVE ACTUARIAL LEVERS (WHAT-IF SENSITIVITY LAB) ─── */}
      {showLevers && (
        <div className="bg-[#f8faf6] rounded-2xl p-5 border border-[#bec9c2]/50 shadow-2xs flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-[#bec9c2]/30 pb-3">
            <div>
              <h4 className="text-sm font-black text-[#004532] uppercase tracking-wider flex items-center gap-1.5">
                <span>⚙️</span> Interactive Actuarial Levers (What-If Simulation)
              </h4>
              <p className="text-xs text-[#5F6B7A] mt-0.5">
                Simulate how adjusting retirement age, savings rate, or market returns shifts your trajectory in real time.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetToStandard}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-[#004532] border border-[#bec9c2]/50 hover:bg-[#e1e3e0] transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
            >
              ↺ Reset to Standard Actuarial Benchmarks
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {/* Lever 1: Retirement Age */}
            <div className="flex flex-col gap-1.5 bg-white p-3 rounded-xl border border-[#bec9c2]/40">
              <div className="flex justify-between items-center text-xs">
                <label className="font-bold text-[#181c1a]">Retirement Age</label>
                <span className="font-black text-[#004532] bg-[#f8faf6] px-2 py-0.5 rounded border border-[#bec9c2]/30">
                  {simRetirementAge} Yrs
                </span>
              </div>
              <input
                type="range"
                min={standardBase.currentAge}
                max="75"
                step="1"
                value={simRetirementAge}
                onChange={(e) => setSimRetirementAge(Number(e.target.value))}
                className="w-full accent-[#004532] cursor-pointer"
              />
              <div className="flex justify-between text-[9px] text-[#5F6B7A]">
                <span>Age {standardBase.currentAge}</span>
                <span className="font-bold text-[#065f46]">Standard: 58</span>
                <span>Age 75</span>
              </div>
            </div>

            {/* Lever 2: Monthly SIP Uplift */}
            <div className="flex flex-col gap-1.5 bg-white p-3 rounded-xl border border-[#bec9c2]/40">
              <div className="flex justify-between items-center text-xs">
                <label className="font-bold text-[#181c1a]">Monthly SIP Uplift</label>
                <span className="font-black text-[#004532] bg-[#f8faf6] px-2 py-0.5 rounded border border-[#bec9c2]/30">
                  +{currencySymbol}{simMonthlySipUplift.toLocaleString(isUS ? 'en-US' : 'en-IN')}/mo
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="200000"
                step="5000"
                value={simMonthlySipUplift}
                onChange={(e) => setSimMonthlySipUplift(Number(e.target.value))}
                className="w-full accent-[#004532] cursor-pointer"
              />
              <div className="flex justify-between text-[9px] text-[#5F6B7A]">
                <span>{currencySymbol}0</span>
                <span>{isUS ? `${currencySymbol}100K` : '₹1 Lakh'}</span>
                <span>{isUS ? `${currencySymbol}200K` : '₹2 Lakh'}</span>
              </div>
            </div>

            {/* Lever 3: Pre-Retirement Return */}
            <div className="flex flex-col gap-1.5 bg-white p-3 rounded-xl border border-[#bec9c2]/40">
              <div className="flex justify-between items-center text-xs">
                <label className="font-bold text-[#181c1a]">Pre-Ret Return</label>
                <span className="font-black text-[#004532] bg-[#f8faf6] px-2 py-0.5 rounded border border-[#bec9c2]/30">
                  {simPreReturn.toFixed(1)}% p.a.
                </span>
              </div>
              <input
                type="range"
                min="6"
                max="16"
                step="0.2"
                value={simPreReturn}
                onChange={(e) => setSimPreReturn(Number(e.target.value))}
                className="w-full accent-[#004532] cursor-pointer"
              />
              <div className="flex justify-between text-[9px] text-[#5F6B7A]">
                <span>6.0%</span>
                <span className="font-bold text-[#065f46]">Standard: 11.0%</span>
                <span>16.0%</span>
              </div>
            </div>

            {/* Lever 4: Post-Retirement Return */}
            <div className="flex flex-col gap-1.5 bg-white p-3 rounded-xl border border-[#bec9c2]/40">
              <div className="flex justify-between items-center text-xs">
                <label className="font-bold text-[#181c1a]">Post-Ret Return</label>
                <span className="font-black text-[#004532] bg-[#f8faf6] px-2 py-0.5 rounded border border-[#bec9c2]/30">
                  {simPostReturn.toFixed(1)}% p.a.
                </span>
              </div>
              <input
                type="range"
                min="4.0"
                max="10.0"
                step="0.1"
                value={simPostReturn}
                onChange={(e) => setSimPostReturn(Number(e.target.value))}
                className="w-full accent-[#004532] cursor-pointer"
              />
              <div className="flex justify-between text-[9px] text-[#5F6B7A]">
                <span>4.0%</span>
                <span className="font-bold text-[#065f46]">Standard: 7.0%</span>
                <span>10.0%</span>
              </div>
            </div>

            {/* Lever 5: General Inflation */}
            <div className="flex flex-col gap-1.5 bg-white p-3 rounded-xl border border-[#bec9c2]/40">
              <div className="flex justify-between items-center text-xs">
                <label className="font-bold text-[#181c1a]">CPI Inflation</label>
                <span className="font-black text-[#004532] bg-[#f8faf6] px-2 py-0.5 rounded border border-[#bec9c2]/30">
                  {simInflation.toFixed(1)}% p.a.
                </span>
              </div>
              <input
                type="range"
                min="3.0"
                max="9.0"
                step="0.1"
                value={simInflation}
                onChange={(e) => setSimInflation(Number(e.target.value))}
                className="w-full accent-[#004532] cursor-pointer"
              />
              <div className="flex justify-between text-[9px] text-[#5F6B7A]">
                <span>3.0%</span>
                <span className="font-bold text-[#065f46]">Standard: 6.0%</span>
                <span>9.0%</span>
              </div>
            </div>

            {/* Lever 6: Safe Withdrawal Rate */}
            <div className="flex flex-col gap-1.5 bg-white p-3 rounded-xl border border-[#bec9c2]/40">
              <div className="flex justify-between items-center text-xs">
                <label className="font-bold text-[#181c1a]">SWR Rate</label>
                <span className="font-black text-[#004532] bg-[#f8faf6] px-2 py-0.5 rounded border border-[#bec9c2]/30">
                  {simSWR.toFixed(2)}% p.a.
                </span>
              </div>
              <input
                type="range"
                min="2.5"
                max="6.0"
                step="0.25"
                value={simSWR}
                onChange={(e) => setSimSWR(Number(e.target.value))}
                className="w-full accent-[#004532] cursor-pointer"
              />
              <div className="flex justify-between text-[9px] text-[#5F6B7A]">
                <span>2.5%</span>
                <span className="font-bold text-[#065f46]">Standard: 4.0%</span>
                <span>6.0%</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── G. EXPANDABLE YEAR-BY-YEAR ACTUARIAL LEDGER ─── */}
      {showLedgerTable && (
        <div className="bg-white rounded-2xl p-5 border border-[#bec9c2]/50 shadow-sm flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#bec9c2]/30 pb-3">
            <div>
              <h4 className="text-sm font-black text-[#004532] flex items-center gap-1.5">
                <span>📋</span> Year-by-Year Actuarial Schedule & Drawdown Ledger
              </h4>
              <p className="text-xs text-[#5F6B7A]">
                Comprehensive schedule from Age {modelData.currentAge} to Age {modelData.targetAge} ({modelData.trajectory.length} simulation years).
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Phase Filter Buttons */}
              <div className="flex bg-[#f1f4f0] p-0.5 rounded-lg text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setLedgerFilter('all')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer transition-all ${
                    ledgerFilter === 'all' ? 'bg-[#004532] text-white shadow-2xs' : 'text-[#5F6B7A] hover:text-[#181c1a]'
                  }`}
                >
                  All ({modelData.trajectory.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerFilter('accumulation')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer transition-all ${
                    ledgerFilter === 'accumulation' ? 'bg-[#004532] text-white shadow-2xs' : 'text-[#5F6B7A] hover:text-[#181c1a]'
                  }`}
                >
                  Accumulation
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerFilter('drawdown')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer transition-all ${
                    ledgerFilter === 'drawdown' ? 'bg-[#004532] text-white shadow-2xs' : 'text-[#5F6B7A] hover:text-[#181c1a]'
                  }`}
                >
                  Drawdown
                </button>
              </div>

              {/* CSV Export Button */}
              <button
                type="button"
                onClick={handleExportCSV}
                className="px-3 py-1 rounded-lg text-xs font-bold bg-[#004532] text-white hover:bg-[#003828] cursor-pointer flex items-center gap-1 shadow-2xs"
              >
                📥 Export CSV
              </button>

              <button
                type="button"
                onClick={() => setShowLedgerTable(false)}
                className="text-xs font-bold text-[#5F6B7A] hover:text-[#181c1a] cursor-pointer px-2 py-1"
              >
                ✕ Close
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-xl border border-[#bec9c2]/30">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-[#f8faf6] sticky top-0 text-[10px] font-black uppercase text-[#5F6B7A] border-b border-[#bec9c2]/30 z-10">
                <tr>
                  <th className="p-2.5">Age</th>
                  <th className="p-2.5">Year</th>
                  <th className="p-2.5">Phase</th>
                  <th className="p-2.5 text-right">Nominal Wealth</th>
                  <th className="p-2.5 text-right">Real Value (Today's)</th>
                  <th className="p-2.5 text-right">Living Burn</th>
                  <th className="p-2.5 text-right">4% SWR Safe / mo</th>
                  <th className="p-2.5 text-right">Real SWR / mo</th>
                  <th className="p-2.5 text-right">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e1e3e0]">
                {filteredTrajectory.map((row) => {
                  const isRetirement = row.age === modelData.retirementAge;
                  const isFire = row.age === modelData.fireAge;
                  const isCurrent = row.age === modelData.currentAge;

                  return (
                    <tr
                      key={row.age}
                      className={`hover:bg-[#f8faf6] transition-colors ${
                        isRetirement
                          ? 'bg-[#ecfdf5] font-bold text-[#065f46]'
                          : isFire
                          ? 'bg-[#fef9c3]/50 font-bold text-[#713f12]'
                          : isCurrent
                          ? 'bg-[#f0fdf4]'
                          : ''
                      }`}
                    >
                      <td className="p-2.5 font-bold flex items-center gap-1">
                        {isRetirement ? '🏆 ' : isFire ? '🚀 ' : isCurrent ? '📍 ' : ''}
                        {row.age}
                      </td>
                      <td className="p-2.5 text-[#5F6B7A]">{row.year}</td>
                      <td className="p-2.5">
                        <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                          row.phase === 'Accumulation'
                            ? 'bg-emerald-100 text-emerald-800'
                            : row.phase === 'Retirement'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-indigo-100 text-indigo-800'
                        }`}>
                          {row.phase}
                        </span>
                      </td>
                      <td className="p-2.5 text-right font-black text-[#004532]">
                        {fmtCurr(row.corpus, true)}
                      </td>
                      <td className="p-2.5 text-right font-bold text-[#0d9488]">
                        {fmtCurr(row.realCorpus, true)}
                      </td>
                      <td className="p-2.5 text-right text-[#b45309]">
                        {fmtCurr(row.expenseThisYear || row.annualExpense || 0, true)}
                      </td>
                      <td className="p-2.5 text-right text-[#0284c7] font-semibold">
                        {fmtCurr(row.swrMonthly, true)}
                      </td>
                      <td className="p-2.5 text-right text-[#0891b2]">
                        {fmtCurr(row.realSwrMonthly, true)}
                      </td>
                      <td className="p-2.5 text-right text-[#5F6B7A]">
                        {((row.rateApplied || 0) * 100).toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── H. ACTUARIAL STANDARDS REFERENCE CARD ─── */}
      {variant === 'cockpit' && (
        <div className="bg-[#f0fdf4] rounded-2xl p-4 border border-[#10b981]/30 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="flex items-start gap-2.5">
            <span className="text-xl">🛡️</span>
            <div>
              <h5 className="text-xs font-black text-[#065f46] uppercase tracking-wider">
                Actuarial Zero-Hallucination Standards
              </h5>
              <p className="text-[11px] text-[#065f46]/80 mt-0.5">
                Calculations strictly decouple pre-retirement capital compounding (11.0% p.a.) from post-retirement capital preservation (7.0% p.a.), and apply dual-inflation indexing (6.0% CPI living burn vs 8.0% medical inflation in retirement drawdown). Target required corpus executes the growing annuity integral: <span className="font-mono font-bold">C_target = E_ret · [1 - ((1+g)/(1+r))^n] / (r - g)</span>.
              </p>
            </div>
          </div>
          {onNavigateToSection && (
            <button
              type="button"
              onClick={() => onNavigateToSection('retirement')}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#004532] text-white hover:bg-[#003828] cursor-pointer whitespace-nowrap shadow-2xs ml-auto"
            >
              Configure In Retirement Section →
            </button>
          )}
        </div>
      )}

    </div>
  );
}
