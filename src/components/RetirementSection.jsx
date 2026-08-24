import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { DB } from '../utils/db';
import { formatINR, calculateInsuranceCoverage } from '../utils/financeEngines';
import {
  calculateCurrentCorpus,
  calculateInflationAdjustedExpenses,
  calculateHealthcareCosts,
  calculateLifeEventCosts,
  calculateSafeWithdrawalIncome,
  calculateRequiredRetirementCorpus,
  calculateRetirementTrajectory,
  calculateSuccessProbability,
  calculateRetirementHealthScore,
  generateAICFOAdvisorInsights
} from '../utils/retirementEngine';

export default function RetirementSection({ owners = [], showToast, onNavigateToSection, onNavigateToTab }) {
  // 1. Assumptions State (Persisted in SQLite/DB)
  const [assumptions, setAssumptions] = useState(() => {
    return DB.getObj('retirement_assumptions', {
      currentAge: 35,
      retirementAge: 58,
      targetAge: 95,
      preRetirementRate: 0.11, // 11%
      postRetirementRate: 0.07, // 7%
      inflationRate: 0.06,      // 6%
      safeWithdrawalRate: 0.04, // 4%
      recommendedSavingsRate: 0.20 // 20%
    });
  });

  // 2. Income Sources State (Persisted in SQLite/DB)
  const [incomeSources, setIncomeSources] = useState(() => {
    const defaultOwnerName = owners[0]?.name || 'Chinmaya M';
    const spouseName = owners[1]?.name || 'Sarah M';
    return DB.getObj('income_sources', [
      { id: 'inc_1', name: 'Primary Salary', amount: 1800000, owner: defaultOwnerName },
      { id: 'inc_2', name: 'Spouse Salary', amount: 480000, owner: spouseName },
      { id: 'inc_3', name: 'Rental Income', amount: 150000, owner: defaultOwnerName }
    ]);
  });

  // 3. Expense Categories State (Persisted in SQLite/DB)
  const [expenseCategories, setExpenseCategories] = useState(() => {
    return DB.getObj('expense_categories', [
      { id: 'exp_1', name: 'Household & Groceries', monthlyAmount: 60000 },
      { id: 'exp_2', name: 'Healthcare & Insurance', monthlyAmount: 25000 },
      { id: 'exp_3', name: 'Lifestyle & Dining', monthlyAmount: 30000 },
      { id: 'exp_4', name: 'Child Education', monthlyAmount: 20000 },
      { id: 'exp_5', name: 'Travel & Vacation', monthlyAmount: 15000 },
      { id: 'exp_6', name: 'Utilities & Misc', monthlyAmount: 6667 }
    ]);
  });

  // 4. Life Events State (Persisted in SQLite/DB)
  const [lifeEvents, setLifeEvents] = useState(() => {
    return DB.getObj('life_events', [
      { id: 'evt_1', name: 'Child Higher Education', year: 2028, amount: 3000000, category: 'school', colorClass: 'text-growth-indicator' },
      { id: 'evt_2', name: 'Vehicle Upgrade', year: 2030, amount: 2000000, category: 'directions_car', colorClass: 'text-primary' },
      { id: 'evt_3', name: 'Child Marriage', year: 2035, amount: 5000000, category: 'celebration', colorClass: 'text-[#ba1a1a]' },
      { id: 'evt_4', name: 'Home Renovation', year: 2038, amount: 1200000, category: 'format_paint', colorClass: 'text-[#725c00]' }
    ]);
  });

  // Modals & Drawers State
  const [activeModal, setActiveModal] = useState(null);
  const [editingItem, setEditingItem] = useState(null);

  // Form States (String based for smooth input handling)
  const [formAssumption, setFormAssumption] = useState({
    currentAge: '35',
    retirementAge: '58',
    targetAge: '95',
    preRetirementRate: '11',
    postRetirementRate: '7',
    inflationRate: '6',
    healthcareInflationRate: '8',
    safeWithdrawalRate: '4',
    recommendedSavingsRate: '20'
  });
  const [formIncome, setFormIncome] = useState({ name: '', amount: '', owner: owners[0]?.name || 'Chinmaya M' });
  const [formExpense, setFormExpense] = useState({ name: '', monthlyAmount: '' });
  const [formEvent, setFormEvent] = useState({ name: '', year: '', amount: '', category: 'school' });

  // Sync Form Assumption whenever modal opens
  useEffect(() => {
    if (activeModal === 'assumptions') {
      setFormAssumption({
        currentAge: String(assumptions.currentAge ?? 35),
        retirementAge: String(assumptions.retirementAge ?? 58),
        targetAge: String(assumptions.targetAge ?? 95),
        preRetirementRate: String(Math.round((assumptions.preRetirementRate ?? 0.11) * 1000) / 10),
        postRetirementRate: String(Math.round((assumptions.postRetirementRate ?? 0.07) * 1000) / 10),
        inflationRate: String(Math.round((assumptions.inflationRate ?? 0.06) * 1000) / 10),
        healthcareInflationRate: String(Math.round((assumptions.healthcareInflationRate ?? 0.08) * 1000) / 10),
        safeWithdrawalRate: String(Math.round((assumptions.safeWithdrawalRate ?? 0.04) * 1000) / 10),
        recommendedSavingsRate: String(Math.round((assumptions.recommendedSavingsRate ?? 0.20) * 1000) / 10),
      });
    }
  }, [assumptions, activeModal]);

  // 5. Live Portfolio Integrations directly from DB
  const liveCorpusData = useMemo(() => {
    return calculateCurrentCorpus(DB.get.bind(DB));
  }, []);

  const totalAnnualIncome = useMemo(() => {
    return incomeSources.reduce((sum, r) => sum + Number(r.amount || 0), 0);
  }, [incomeSources]);

  const totalAnnualExpenses = useMemo(() => {
    return expenseCategories.reduce((sum, r) => sum + (Number(r.monthlyAmount || 0) * 12), 0);
  }, [expenseCategories]);

  // 6. Comprehensive Standardized Calculations Engine
  const calculations = useMemo(() => {
    const currentAge = Number(assumptions.currentAge) || 35;
    const retirementAge = Number(assumptions.retirementAge) || 58;
    const targetAge = Number(assumptions.targetAge) || 95;
    const preRate = Number(assumptions.preRetirementRate) || 0.11;
    const postRate = Number(assumptions.postRetirementRate) || 0.07;
    const infRate = Number(assumptions.inflationRate) || 0.06;
    const swr = Number(assumptions.safeWithdrawalRate) || 0.04;

    const monthlyIncome = totalAnnualIncome > 0 ? totalAnnualIncome / 12 : 150000;
    const monthlyExpenses = totalAnnualExpenses > 0 ? totalAnnualExpenses / 12 : 65000;
    const monthlySavingsRate = Math.max(0, monthlyIncome - monthlyExpenses);

    const currentCorpus = liveCorpusData.totalCorpus;
    const yearsToRetirement = Math.max(0, retirementAge - currentAge);
    const monthlyExpenseAtRetirement = calculateInflationAdjustedExpenses(monthlyExpenses, infRate, yearsToRetirement);

    // Full yearly trajectory simulation accounting for life event deductions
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
    const corpusAtAge95 = targetPoint?.corpus || 0;

    const { monthlyIncome: monthlyIncomeAtRetirement } = calculateSafeWithdrawalIncome(corpusAtRetirement, swr);

    const yearsInRetirement = Math.max(1, targetAge - retirementAge);
    const requiredCorpus = calculateRequiredRetirementCorpus(monthlyExpenseAtRetirement, postRate, infRate, yearsInRetirement);
    const fundingRatio = requiredCorpus > 0 ? corpusAtRetirement / requiredCorpus : 1.0;

    // Monte Carlo Simulation (Section 6)
    const successProbability = calculateSuccessProbability({
      currentAge,
      targetAge,
      retirementAge,
      currentCorpus,
      monthlyContribution: monthlySavingsRate,
      preRetirementRate: preRate,
      postRetirementRate: postRate,
      monthlyExpenseAtRetirement,
      inflationRate: infRate,
      lifeEvents
    }, 500);

    // Insurance Score Integration
    const insCoverage = calculateInsuranceCoverage(DB.get.bind(DB));
    const insuranceScore = insCoverage?.score || 80;

    // Standardized 8-Pillar Health Score (Section 3: 100 points maximum)
    const healthScoreResult = calculateRetirementHealthScore({
      monthlySavings: monthlySavingsRate,
      monthlyIncome,
      monthlyExpenses,
      liquidCash: liveCorpusData.liquidCash,
      totalAssets: liveCorpusData.totalCorpus,
      totalLiabilities: (DB.get('loans') || []).reduce((s, l) => s + Number(l.outstanding || 0), 0),
      corpusAtRetirement,
      requiredCorpus,
      insuranceScore,
      lifeEventsCount: lifeEvents.length,
      financialAssets: liveCorpusData.financialAssets,
      realEstate: liveCorpusData.realEstate
    });

    // Milestone Ages for Visual Points along the Timeline Chart
    const keyMilestones = Array.from(new Set([
      currentAge,
      Math.min(currentAge + 5, retirementAge - 3),
      Math.min(currentAge + 10, retirementAge),
      retirementAge,
      Math.min(retirementAge + 10, targetAge - 5),
      targetAge
    ])).sort((a, b) => a - b);

    const wealthJourneyPoints = keyMilestones.map(age => {
      const match = trajectory.find(p => p.age === age) || trajectory[0];
      return {
        age,
        year: match.year,
        corpus: match.corpus,
        phase: match.phase
      };
    });

    // Dynamic SVG Curve Generation
    const chartWidth = 500;
    const chartHeight = 200;
    const padding = 20;
    const maxVal = Math.max(...trajectory.map(p => p.corpus), 1000000);
    const minVal = 0;
    const range = maxVal - minVal;

    const svgPoints = trajectory.map((p, idx) => {
      const x = padding + (idx / Math.max(1, trajectory.length - 1)) * (chartWidth - padding * 2);
      const y = chartHeight - padding - ((p.corpus - minVal) / range) * (chartHeight - padding * 2.5);
      return { ...p, x, y };
    });

    const linePath = svgPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${svgPoints[svgPoints.length - 1].x.toFixed(1)} ${chartHeight - padding} L ${svgPoints[0].x.toFixed(1)} ${chartHeight - padding} Z`;

    const milestoneSvgDots = wealthJourneyPoints.map(m => {
      const match = svgPoints.find(p => p.age === m.age) || svgPoints[0];
      return {
        ...m,
        x: match.x,
        y: match.y
      };
    });

    const realEstatePct = liveCorpusData.totalCorpus > 0 ? Math.round((liveCorpusData.realEstate / liveCorpusData.totalCorpus) * 100) : 0;

    // AI CFO Advisor Dynamic Insights
    const insights = generateAICFOAdvisorInsights({
      fundingRatio,
      corpusAtRetirement,
      requiredCorpus,
      corpusAtAge95,
      targetAge,
      monthlySavings: monthlySavingsRate,
      realEstatePct,
      lifeEventsCount: lifeEvents.length,
      insuranceScore
    });

    return {
      healthScore: healthScoreResult.score,
      healthBreakdown: healthScoreResult.breakdown,
      corpusAtRetirement,
      corpusAtAge95,
      monthlyIncomeAtRetirement,
      successProbability,
      fundingRatio,
      requiredCorpus,
      wealthJourneyPoints,
      svgPoints,
      linePath,
      areaPath,
      milestoneSvgDots,
      insights,
      realEstatePct,
      monthlySavingsRate
    };
  }, [assumptions, liveCorpusData, totalAnnualIncome, totalAnnualExpenses, lifeEvents]);

  // Recalculate Trigger
  const handleRecalculatePlan = () => {
    if (showToast) showToast("Retirement intelligence synchronized live with database", "success");
  };

  // Save Assumption Handler
  const handleSaveAssumptions = (e) => {
    e.preventDefault();

    const currAge = Math.max(18, Math.min(100, Math.round(Number(formAssumption.currentAge) || 35)));
    const retAge = Math.max(currAge + 1, Math.min(100, Math.round(Number(formAssumption.retirementAge) || 58)));
    const tgtAge = Math.max(retAge + 1, Math.min(120, Math.round(Number(formAssumption.targetAge) || 95)));

    const validated = {
      currentAge: currAge,
      retirementAge: retAge,
      targetAge: tgtAge,
      preRetirementRate: Math.max(0.01, Math.min(0.50, (Number(formAssumption.preRetirementRate) || 11) / 100)),
      postRetirementRate: Math.max(0.01, Math.min(0.30, (Number(formAssumption.postRetirementRate) || 7) / 100)),
      inflationRate: Math.max(0.01, Math.min(0.25, (Number(formAssumption.inflationRate) || 6) / 100)),
      healthcareInflationRate: Math.max(0.01, Math.min(0.30, (Number(formAssumption.healthcareInflationRate) || 8) / 100)),
      safeWithdrawalRate: Math.max(0.01, Math.min(0.15, (Number(formAssumption.safeWithdrawalRate) || 4) / 100)),
      recommendedSavingsRate: Math.max(0.05, Math.min(0.80, (Number(formAssumption.recommendedSavingsRate) || 20) / 100)),
    };

    DB.setObj('retirement_assumptions', validated);
    setAssumptions(validated);
    setActiveModal(null);

    // Notify any listening components
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:retirement-assumptions-updated', { detail: validated }));
      window.dispatchEvent(new CustomEvent('mycfo:retirement-updated', { detail: validated }));
    }

    if (showToast) showToast("Retirement assumptions updated and re-simulated", "success");
  };

  // Save Income Source Handler
  const handleSaveIncome = (e) => {
    e.preventDefault();
    if (!formIncome.name || !formIncome.amount) return;
    let updated = [...incomeSources];
    if (editingItem) {
      updated = updated.map(item => item.id === editingItem.id ? { ...item, name: formIncome.name, amount: Number(formIncome.amount), owner: formIncome.owner } : item);
    } else {
      updated.push({ id: `inc_${Date.now()}`, name: formIncome.name, amount: Number(formIncome.amount), owner: formIncome.owner });
    }
    DB.setObj('income_sources', updated);
    setIncomeSources(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:retirement-updated', { detail: updated }));
    }
    setFormIncome({ name: '', amount: '', owner: owners[0]?.name || 'Chinmaya M' });
    setEditingItem(null);
    setActiveModal(null);
    if (showToast) showToast("Income sources updated successfully", "success");
  };

  const handleDeleteIncome = (id) => {
    const updated = incomeSources.filter(item => item.id !== id);
    DB.setObj('income_sources', updated);
    setIncomeSources(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:retirement-updated', { detail: updated }));
    }
    if (showToast) showToast("Income source deleted", "success");
  };

  // Save Expense Handler
  const handleSaveExpense = (e) => {
    e.preventDefault();
    if (!formExpense.name || !formExpense.monthlyAmount) return;
    let updated = [...expenseCategories];
    if (editingItem) {
      updated = updated.map(item => item.id === editingItem.id ? { ...item, name: formExpense.name, monthlyAmount: Number(formExpense.monthlyAmount) } : item);
    } else {
      updated.push({ id: `exp_${Date.now()}`, name: formExpense.name, monthlyAmount: Number(formExpense.monthlyAmount) });
    }
    DB.setObj('expense_categories', updated);
    setExpenseCategories(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:retirement-updated', { detail: updated }));
    }
    setFormExpense({ name: '', monthlyAmount: '' });
    setEditingItem(null);
    setActiveModal(null);
    if (showToast) showToast("Expenses updated successfully", "success");
  };

  const handleDeleteExpense = (id) => {
    const updated = expenseCategories.filter(item => item.id !== id);
    DB.setObj('expense_categories', updated);
    setExpenseCategories(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:retirement-updated', { detail: updated }));
    }
    if (showToast) showToast("Expense category deleted", "success");
  };

  // Save Life Event Handler
  const handleSaveLifeEvent = (e) => {
    e.preventDefault();
    if (!formEvent.name || !formEvent.amount || !formEvent.year) return;
    let updated = [...lifeEvents];
    if (editingItem) {
      updated = updated.map(item => item.id === editingItem.id ? { ...item, name: formEvent.name, year: Number(formEvent.year), amount: Number(formEvent.amount), category: formEvent.category } : item);
    } else {
      updated.push({ id: `evt_${Date.now()}`, name: formEvent.name, year: Number(formEvent.year), amount: Number(formEvent.amount), category: formEvent.category });
    }
    DB.setObj('life_events', updated);
    setLifeEvents(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:retirement-updated', { detail: updated }));
    }
    setFormEvent({ name: '', year: '', amount: '', category: 'school' });
    setEditingItem(null);
    setActiveModal(null);
    if (showToast) showToast("Life event updated and deducted from retirement model", "success");
  };

  const handleDeleteLifeEvent = (id) => {
    const updated = lifeEvents.filter(item => item.id !== id);
    DB.setObj('life_events', updated);
    setLifeEvents(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:retirement-updated', { detail: updated }));
    }
    if (showToast) showToast("Life event removed from model", "success");
  };

  return (
    <div className="w-full text-[#191c1a] antialiased max-w-full overflow-hidden pb-16">
      <div className="w-full py-2">
        
        {/* ─── Page Header ──────────────────────────────────────────────────────── */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Retirement Intelligence</h1>
            <p className="text-sm text-[#404944] mt-1">
              Live AI CFO planning engine — track growth trajectories, drawdown sustainability, life events, and health score.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button 
              type="button"
              onClick={handleRecalculatePlan}
              className="flex items-center gap-2 px-4 py-2 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-primary hover:bg-[#f1f4f0] transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">sync</span>
              Recalculate Plan
            </button>

            <button 
              type="button"
              onClick={() => setActiveModal('assumptions')}
              className="flex items-center gap-2 px-4 py-2 bg-[#1b6b51] text-white rounded-lg font-bold text-xs hover:bg-[#14533e] transition-all cursor-pointer border-none shadow-xs"
            >
              <span className="material-symbols-outlined text-[18px]">tune</span>
              Plan Settings
            </button>
          </div>
        </header>

        {/* ─── TOP KPI GRID (4 Cards) ────────────────────────────────────────── */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          
          {/* KPI 1: Retirement Health (Standardized 8-Pillar Score) */}
          <div className="bg-white p-5 rounded-xl border border-[#bfc9c2]/30 shadow-xs flex flex-col justify-between relative overflow-hidden h-[135px]">
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-[#404944] tracking-widest uppercase">RETIREMENT HEALTH</span>
              <span className="material-symbols-outlined text-[16px] text-[#404944] cursor-help" title="Standardized 8-pillar composite score: Savings (20), Emergency (10), Insurance (15), Debt (10), Corpus (20), Diversification (10), Liquidity (5), Goal Funding (10)">info</span>
            </div>
            <div>
              <div className="flex items-baseline gap-1">
                <span className="text-[40px] font-extrabold text-[#1b6b51] leading-none">{calculations.healthScore}</span>
                <span className="text-xs font-semibold text-[#404944]">/100</span>
              </div>
              <p className="text-xs font-bold text-[#1b6b51] mt-1">
                {calculations.healthScore >= 85 ? 'Strong Readiness' : calculations.healthScore >= 65 ? 'Moderate' : 'Needs Attention'}
              </p>
            </div>
            <div className="absolute bottom-3 right-3 w-24 h-12 opacity-80 pointer-events-none">
              <svg className="w-full h-full stroke-[#1b6b51] fill-none" strokeLinecap="round" strokeWidth="3" viewBox="0 0 100 50">
                <path d="M0,40 Q20,35 40,25 T80,10 L100,5"></path>
                <circle className="fill-[#1b6b51]" cx="100" cy="5" r="3"></circle>
              </svg>
            </div>
          </div>

          {/* KPI 2: Corpus at Age 95 */}
          <div className="bg-white p-5 rounded-xl border border-[#bfc9c2]/30 shadow-xs flex flex-col justify-between h-[135px]">
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-[#404944] tracking-widest uppercase">CORPUS AT AGE {assumptions.targetAge}</span>
              <span className="material-symbols-outlined text-[16px] text-[#404944] cursor-help" title="Projected net worth at target life expectancy age">info</span>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#002d1f] truncate">{formatINR(calculations.corpusAtAge95, true)}</div>
              <p className="text-xs text-[#404944] mt-1">Life Expectancy Target</p>
            </div>
          </div>

          {/* KPI 3: Monthly Income at Retirement */}
          <div className="bg-white p-5 rounded-xl border border-[#bfc9c2]/30 shadow-xs flex flex-col justify-between h-[135px]">
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-[#404944] tracking-widest uppercase">MONTHLY INCOME AT RETIREMENT</span>
              <span className="material-symbols-outlined text-[16px] text-[#404944] cursor-help" title="Sustainable monthly inflation-adjusted withdrawal capacity via 4% SWR">info</span>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#002d1f] truncate">{formatINR(calculations.monthlyIncomeAtRetirement, true)}</div>
              <p className="text-xs text-[#404944] mt-1">At age {assumptions.retirementAge} (4% SWR)</p>
            </div>
          </div>

          {/* KPI 4: Success Probability */}
          <div className="bg-white p-5 rounded-xl border border-[#bfc9c2]/30 shadow-xs flex flex-col justify-between relative h-[135px]">
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-[#404944] tracking-widest uppercase">SUCCESS PROBABILITY</span>
              <span className="material-symbols-outlined text-[16px] text-[#404944] cursor-help" title="Monte Carlo simulation success rate across market iterations">info</span>
            </div>
            <div className="flex justify-between items-end">
              <div>
                <div className="text-2xl font-extrabold text-[#002d1f]">{calculations.successProbability}%</div>
                <p className="text-xs text-[#404944] mt-1">
                  {calculations.successProbability >= 85 ? 'Very High Confidence' : calculations.successProbability >= 65 ? 'Moderate Confidence' : 'Review Plan'}
                </p>
              </div>
              <div className="w-11 h-11 relative">
                <svg className="w-full h-full stroke-[#ecefeb] fill-none" strokeWidth="4" viewBox="0 0 36 36">
                  <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"></path>
                  <path className="stroke-[#002d1f]" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" strokeDasharray={`${calculations.successProbability}, 100`} strokeLinecap="round"></path>
                </svg>
              </div>
            </div>
          </div>

        </section>

        {/* ─── MAIN DASHBOARD GRID (3 Columns) ────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-10">
          
          {/* Left Column: AI CFO Advisor (3 cols) */}
          <div className="col-span-1 lg:col-span-3 bg-[#004532] text-[#b3efd4] rounded-xl p-6 shadow-sm flex flex-col h-[400px]">
            <div className="flex items-center gap-2 mb-5">
              <span className="material-symbols-outlined text-[20px] text-white">psychology</span>
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">AI CFO ADVISOR</h3>
            </div>
            <ul className="space-y-3.5 flex-1 overflow-y-auto pr-1 text-sm custom-scroll">
              {calculations.insights.map((bullet, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm">
                  <span className="material-symbols-outlined text-[16px] text-[#b3efd4] shrink-0 mt-0.5">check_circle</span>
                  <p className="opacity-95 leading-relaxed">{bullet}</p>
                </li>
              ))}
            </ul>
          </div>

          {/* Center Column: Wealth Journey Projected (6 cols - Dynamic Mathematical SVG) */}
          <div className="col-span-1 lg:col-span-6 bg-white p-6 rounded-xl shadow-xs border border-[#bfc9c2]/30 h-[400px] flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-[#191c1a] uppercase tracking-wider">WEALTH JOURNEY (PROJECTED)</h3>
                <span className="material-symbols-outlined text-[16px] text-[#404944] cursor-help" title="Exact mathematical trajectory: Accumulation phase with monthly compounding and life events, followed by inflation-adjusted drawdown phase">info</span>
              </div>
              <span className="text-[10px] font-bold text-[#1b6b51] bg-[#1b6b51]/10 px-2 py-0.5 rounded">
                Peak: {formatINR(calculations.corpusAtRetirement, true)} (Age {assumptions.retirementAge})
              </span>
            </div>

            <div className="flex-1 relative w-full border-b border-l border-[#bfc9c2]/40 pl-2 pb-6 pt-4">
              
              {/* Dynamic SVG Chart Area */}
              <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 500 200">
                <defs>
                  <linearGradient id="area-gradient" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#1b6b51" stopOpacity="0.30"></stop>
                    <stop offset="100%" stopColor="#1b6b51" stopOpacity="0.02"></stop>
                  </linearGradient>
                </defs>

                {/* Horizontal Grid lines */}
                <line className="stroke-[#bfc9c2]/20" x1="0" x2="500" y1="20" y2="20"></line>
                <line className="stroke-[#bfc9c2]/20" x1="0" x2="500" y1="70" y2="70"></line>
                <line className="stroke-[#bfc9c2]/20" x1="0" x2="500" y1="120" y2="120"></line>
                <line className="stroke-[#bfc9c2]/20" x1="0" x2="500" y1="170" y2="170"></line>

                {/* Shaded Area & Line Curve */}
                <path d={calculations.areaPath} fill="url(#area-gradient)"></path>
                <path className="stroke-[#1b6b51] fill-none" d={calculations.linePath} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"></path>

                {/* Dynamic Milestone Dots */}
                {calculations.milestoneSvgDots.map((dot, idx) => (
                  <g key={dot.age || idx} className="group cursor-pointer">
                    <circle 
                      className="fill-white stroke-[#1b6b51] hover:fill-[#1b6b51] transition-all" 
                      cx={dot.x} 
                      cy={dot.y} 
                      r="5" 
                      strokeWidth="2.5"
                    />
                    <text 
                      className="text-[10px] font-extrabold fill-[#002d1f]" 
                      textAnchor="middle" 
                      x={dot.x} 
                      y={Math.max(12, dot.y - 10)}
                    >
                      {formatINR(dot.corpus, true)}
                    </text>
                    {/* X-Axis Age Labels */}
                    <text 
                      className="text-[10px] font-bold fill-[#404944]" 
                      textAnchor="middle" 
                      x={dot.x} 
                      y="196"
                    >
                      {dot.age}
                    </text>
                  </g>
                ))}
              </svg>

              {/* Captions */}
              <div className="absolute -bottom-1 w-full text-center text-[10px] font-bold text-[#404944] uppercase tracking-wider">
                AGE (YEARS)
              </div>
            </div>
          </div>

          {/* Right Column: Upcoming Major Events (3 cols) */}
          <div className="col-span-1 lg:col-span-3 bg-white p-6 rounded-xl shadow-xs border border-[#bfc9c2]/30 h-[400px] flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <span className="material-symbols-outlined text-[20px] text-[#002d1f]">calendar_month</span>
                <h3 className="text-xs font-bold text-[#191c1a] uppercase tracking-wider">UPCOMING MAJOR EVENTS</h3>
              </div>

              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-[#404944] text-[10px] font-bold uppercase tracking-wider border-b border-[#bfc9c2]/30">
                    <th className="pb-2">YEAR</th>
                    <th className="pb-2">EVENT</th>
                    <th className="pb-2 text-right">AMOUNT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#bfc9c2]/20 text-xs">
                  {lifeEvents.slice(0, 4).map((evt) => (
                    <tr key={evt.id}>
                      <td className="py-2.5 font-bold text-[#002d1f]">
                        {evt.year}
                      </td>
                      <td className="py-2.5 flex items-center gap-1.5 font-medium truncate">
                        <span className={`material-symbols-outlined text-[15px] ${evt.colorClass || 'text-[#1b6b51]'}`}>
                          {evt.category || 'school'}
                        </span>
                        <span className="truncate">{evt.name}</span>
                      </td>
                      <td className="py-2.5 text-right font-bold text-[#191c1a]">
                        {formatINR(evt.amount, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button 
              type="button"
              onClick={() => setActiveModal('life_events')}
              className="w-full mt-4 py-2 text-[#002d1f] font-bold text-xs border border-[#bfc9c2]/50 rounded-lg flex items-center justify-center gap-1 hover:bg-[#f2f4f1] transition-colors cursor-pointer"
            >
              Manage Life Events ({lifeEvents.length})
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </button>
          </div>

        </div>

        {/* ─── DETAILS SECTION (6 Sub-Cards in 3 Category Blocks) ────────────────── */}
        <section className="mt-6">
          <div className="mb-6 flex items-center gap-2">
            <h2 className="text-2xl font-bold text-[#191c1a]">Details</h2>
            <span className="text-sm text-[#404944]">(Manage and fine-tune your retirement plan components)</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* WEALTH BLOCK (5 cols) */}
            <div className="col-span-1 lg:col-span-5 bg-white p-6 rounded-xl shadow-xs border border-[#bfc9c2]/30 flex flex-col justify-between">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 rounded-full bg-[#004532]/10 flex items-center justify-center text-[#1b6b51]">
                  <span className="material-symbols-outlined">account_balance_wallet</span>
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#191c1a] uppercase tracking-wider">WEALTH</h3>
                  <p className="text-xs text-[#404944]">All your income sources and assets</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                
                {/* Sub-card 1: Earnings */}
                <div className="bg-[#f8faf6] p-4 rounded-xl border border-[#bfc9c2]/30 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="material-symbols-outlined text-[16px] text-[#1b6b51]">payments</span>
                      <span className="text-xs font-bold text-[#191c1a]">1. Earnings</span>
                    </div>
                    <div className="text-base font-extrabold text-[#002d1f] mb-0.5 truncate">{formatINR(totalAnnualIncome, true)}</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">ANNUAL INCOME</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">{incomeSources.length} SOURCES</div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => setActiveModal('earnings')}
                    className="w-full py-1.5 text-[#002d1f] text-xs font-bold border border-[#bfc9c2]/40 rounded hover:bg-[#ecefeb] transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                  >
                    View Details <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                  </button>
                </div>

                {/* Sub-card 2: Financial Assets */}
                <div className="bg-[#f8faf6] p-4 rounded-xl border border-[#bfc9c2]/30 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="material-symbols-outlined text-[16px] text-[#002d1f]">pie_chart</span>
                      <span className="text-xs font-bold text-[#191c1a]">2. Financial Assets</span>
                    </div>
                    <div className="text-base font-extrabold text-[#002d1f] mb-0.5 truncate">{formatINR(liveCorpusData.financialAssets, true)}</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">TOTAL VALUE</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">8 ASSET TYPES</div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      if (onNavigateToTab) {
                        onNavigateToTab('assets');
                      }
                      if (onNavigateToSection) {
                        onNavigateToSection('assets');
                      }
                    }}
                    className="w-full py-1.5 text-[#002d1f] text-xs font-bold border border-[#bfc9c2]/40 rounded hover:bg-[#ecefeb] transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                  >
                    View Details <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                  </button>
                </div>

                {/* Sub-card 3: Real Estate */}
                <div className="bg-[#f8faf6] p-4 rounded-xl border border-[#bfc9c2]/30 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="material-symbols-outlined text-[16px] text-[#725c00]">home</span>
                      <span className="text-xs font-bold text-[#191c1a]">3. Real Estate</span>
                    </div>
                    <div className="text-base font-extrabold text-[#002d1f] mb-0.5 truncate">{formatINR(liveCorpusData.realEstate, true)}</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">TOTAL VALUE</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">{(DB.get('property') || []).length} PROPERTIES</div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => {
                      if (onNavigateToSection) onNavigateToSection('property');
                    }}
                    className="w-full py-1.5 text-[#002d1f] text-xs font-bold border border-[#bfc9c2]/40 rounded hover:bg-[#ecefeb] transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                  >
                    View Details <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                  </button>
                </div>

              </div>
            </div>

            {/* SPENDING BLOCK (4 cols) */}
            <div className="col-span-1 lg:col-span-4 bg-white p-6 rounded-xl shadow-xs border border-[#bfc9c2]/30 flex flex-col justify-between">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 rounded-full bg-[#fcdd7c]/20 flex items-center justify-center text-[#725c00]">
                  <span className="material-symbols-outlined">receipt_long</span>
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#191c1a] uppercase tracking-wider">SPENDING</h3>
                  <p className="text-xs text-[#404944]">Your expenses and life events</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                
                {/* Sub-card 4: Annual Expenses */}
                <div className="bg-[#f8faf6] p-4 rounded-xl border border-[#bfc9c2]/30 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="material-symbols-outlined text-[16px] text-[#725c00]">shopping_cart</span>
                      <span className="text-xs font-bold text-[#191c1a]">4. Annual Expenses</span>
                    </div>
                    <div className="text-base font-extrabold text-[#002d1f] mb-0.5 truncate">{formatINR(totalAnnualExpenses, true)}</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">TOTAL (TODAY)</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">{expenseCategories.length} CATEGORIES</div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => setActiveModal('expenses')}
                    className="w-full py-1.5 text-[#002d1f] text-xs font-bold border border-[#bfc9c2]/40 rounded hover:bg-[#ecefeb] transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                  >
                    View Details <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                  </button>
                </div>

                {/* Sub-card 5: Life Events */}
                <div className="bg-[#f8faf6] p-4 rounded-xl border border-[#bfc9c2]/30 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="material-symbols-outlined text-[16px] text-[#ba1a1a]">flag</span>
                      <span className="text-xs font-bold text-[#191c1a]">5. Life Events</span>
                    </div>
                    <div className="text-base font-extrabold text-[#002d1f] mb-0.5">{lifeEvents.length} Goals</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">FUNDED CAPACITY</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">{lifeEvents.length} PLANNED</div>
                  </div>
                  <button 
                    type="button"
                    onClick={() => setActiveModal('life_events')}
                    className="w-full py-1.5 text-[#002d1f] text-xs font-bold border border-[#bfc9c2]/40 rounded hover:bg-[#ecefeb] transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                  >
                    View Details <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                  </button>
                </div>

              </div>
            </div>

            {/* PLANNING BLOCK (3 cols) */}
            <div className="col-span-1 lg:col-span-3 bg-white p-6 rounded-xl shadow-xs border border-[#bfc9c2]/30 flex flex-col justify-between">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 rounded-full bg-[#004532]/10 flex items-center justify-center text-[#002d1f]">
                  <span className="material-symbols-outlined">settings_suggest</span>
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#191c1a] uppercase tracking-wider">PLANNING</h3>
                  <p className="text-xs text-[#404944]">Assumptions driving your plan</p>
                </div>
              </div>

              <div className="bg-[#f8faf6] p-4 rounded-xl border border-[#bfc9c2]/30 h-full flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <span className="material-symbols-outlined text-[16px] text-[#002d1f]">tune</span>
                    <span className="text-xs font-bold text-[#191c1a]">6. Assumptions</span>
                  </div>
                  <div className="text-sm font-black text-[#002d1f] mb-1">
                    Ret. Age: {assumptions.retirementAge} • Life Exp: {assumptions.targetAge}
                  </div>
                  <div className="space-y-1 text-[11px] text-[#404944] mb-3">
                    <div>Returns: <strong>{(assumptions.preRetirementRate * 100).toFixed(1)}% / {(assumptions.postRetirementRate * 100).toFixed(1)}%</strong></div>
                    <div>Inflation: <strong>{(assumptions.inflationRate * 100).toFixed(1)}%</strong> (Med: {((assumptions.healthcareInflationRate || 0.08) * 100).toFixed(1)}%)</div>
                    <div>SWR / Savings: <strong>{(assumptions.safeWithdrawalRate * 100).toFixed(1)}% / {(assumptions.recommendedSavingsRate * 100).toFixed(0)}%</strong></div>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setActiveModal('assumptions')}
                  className="w-full py-1.5 text-[#002d1f] text-xs font-bold border border-[#bfc9c2]/40 rounded hover:bg-[#ecefeb] transition-colors flex items-center justify-center gap-0.5 mt-auto cursor-pointer"
                >
                  Edit Assumptions <span className="material-symbols-outlined text-[14px]">tune</span>
                </button>
              </div>
            </div>

          </div>
        </section>

        {/* ─── FOOTER ─────────────────────────────────────────────────────────────── */}
        <footer className="bg-[#f2f4f1] border border-[#bfc9c2]/40 rounded-lg mt-10 py-3 px-5 flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-[#404944]">info</span>
          <span className="text-[10px] font-bold text-[#404944] uppercase tracking-wider">
            All projections update live when assets, liabilities, earnings, and expenses change in your private office database.
          </span>
        </footer>

      </div>

      {/* ─── MODAL 1: ASSUMPTIONS ───────────────────────────────────────────────── */}
      {activeModal === 'assumptions' && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-[#bfc9c2]/40 max-w-lg w-full p-6 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center pb-4 border-b border-[#bfc9c2]/30 mb-4">
              <h3 className="text-lg font-bold text-[#002d1f] flex items-center gap-2">
                <span className="material-symbols-outlined text-[#1b6b51]">tune</span>
                Retirement Plan Assumptions
              </h3>
              <button onClick={() => setActiveModal(null)} className="text-[#404944] hover:text-[#191c1a] text-xl cursor-pointer bg-transparent border-none">✕</button>
            </div>

            <form onSubmit={handleSaveAssumptions} className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Current Age</label>
                  <input 
                    type="number" 
                    min="18"
                    max="100"
                    value={formAssumption.currentAge} 
                    onChange={e => setFormAssumption({ ...formAssumption, currentAge: e.target.value })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Retirement Age</label>
                  <input 
                    type="number" 
                    min="25"
                    max="100"
                    value={formAssumption.retirementAge} 
                    onChange={e => setFormAssumption({ ...formAssumption, retirementAge: e.target.value })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Target Age (Life Expectancy)</label>
                  <input 
                    type="number" 
                    min="50"
                    max="120"
                    value={formAssumption.targetAge} 
                    onChange={e => setFormAssumption({ ...formAssumption, targetAge: e.target.value })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Pre-Retirement Return (%)</label>
                  <input 
                    type="number" 
                    step="0.1" 
                    min="1"
                    max="50"
                    value={formAssumption.preRetirementRate} 
                    onChange={e => setFormAssumption({ ...formAssumption, preRetirementRate: e.target.value })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Post-Retirement Return (%)</label>
                  <input 
                    type="number" 
                    step="0.1" 
                    min="1"
                    max="30"
                    value={formAssumption.postRetirementRate} 
                    onChange={e => setFormAssumption({ ...formAssumption, postRetirementRate: e.target.value })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Inflation Rate CPI (%)</label>
                  <input 
                    type="number" 
                    step="0.1" 
                    min="1"
                    max="25"
                    value={formAssumption.inflationRate} 
                    onChange={e => setFormAssumption({ ...formAssumption, inflationRate: e.target.value })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Healthcare Inflation (%)</label>
                  <input 
                    type="number" 
                    step="0.1" 
                    min="1"
                    max="30"
                    value={formAssumption.healthcareInflationRate} 
                    onChange={e => setFormAssumption({ ...formAssumption, healthcareInflationRate: e.target.value })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Safe Withdrawal Rate (%)</label>
                  <input 
                    type="number" 
                    step="0.1" 
                    min="1"
                    max="15"
                    value={formAssumption.safeWithdrawalRate} 
                    onChange={e => setFormAssumption({ ...formAssumption, safeWithdrawalRate: e.target.value })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Recommended Savings Rate (%)</label>
                  <input 
                    type="number" 
                    step="1" 
                    min="5"
                    max="80"
                    value={formAssumption.recommendedSavingsRate} 
                    onChange={e => setFormAssumption({ ...formAssumption, recommendedSavingsRate: e.target.value })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[#bfc9c2]/30">
                <button type="button" onClick={() => setActiveModal(null)} className="px-4 py-2 border border-[#bfc9c2] rounded-lg text-xs font-bold cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-[#1b6b51] text-white rounded-lg text-xs font-bold hover:bg-[#14533e] cursor-pointer">Save &amp; Recalculate</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 2: EARNINGS / INCOME SOURCES ───────────────────────────────── */}
      {activeModal === 'earnings' && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-[#bfc9c2]/40 max-w-lg w-full p-6 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center pb-3 border-b border-[#bfc9c2]/30 mb-4">
              <h3 className="text-lg font-bold text-[#002d1f] flex items-center gap-2">
                <span className="material-symbols-outlined text-[#1b6b51]">payments</span>
                Manage Income Sources
              </h3>
              <button onClick={() => setActiveModal(null)} className="text-[#404944] hover:text-[#191c1a] text-xl cursor-pointer bg-transparent border-none">✕</button>
            </div>

            <div className="space-y-3 max-h-[220px] overflow-y-auto mb-4 pr-1">
              {incomeSources.map(inc => (
                <div key={inc.id} className="flex items-center justify-between p-3 bg-[#f8faf6] rounded-lg border border-[#bfc9c2]/30 text-sm">
                  <div>
                    <div className="font-bold text-[#191c1a]">{inc.name}</div>
                    <div className="text-xs text-[#404944]">{inc.owner}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-[#002d1f]">{formatINR(inc.amount, true)} / yr</span>
                    <button 
                      type="button"
                      onClick={() => handleDeleteIncome(inc.id)}
                      className="text-[#ba1a1a] hover:text-red-800 text-lg cursor-pointer bg-transparent border-none"
                      title="Delete"
                    >
                      <span className="material-symbols-outlined text-[18px]">delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleSaveIncome} className="space-y-3 pt-3 border-t border-[#bfc9c2]/30">
              <h4 className="text-xs font-bold text-[#404944] uppercase tracking-wider">Add New Income Source</h4>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <input 
                  type="text" 
                  placeholder="Source Name (e.g. Salary)"
                  value={formIncome.name}
                  onChange={e => setFormIncome({ ...formIncome, name: e.target.value })}
                  className="px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm"
                  required
                />
                <input 
                  type="number" 
                  placeholder="Annual Amount (₹)"
                  value={formIncome.amount}
                  onChange={e => setFormIncome({ ...formIncome, amount: e.target.value })}
                  className="px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm"
                  required
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setActiveModal(null)} className="px-4 py-2 border border-[#bfc9c2] rounded-lg text-xs font-bold cursor-pointer">Close</button>
                <button type="submit" className="px-4 py-2 bg-[#1b6b51] text-white rounded-lg text-xs font-bold hover:bg-[#14533e] cursor-pointer">Add Income</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 3: ANNUAL EXPENSES ─────────────────────────────────────────── */}
      {activeModal === 'expenses' && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-[#bfc9c2]/40 max-w-lg w-full p-6 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center pb-3 border-b border-[#bfc9c2]/30 mb-4">
              <h3 className="text-lg font-bold text-[#002d1f] flex items-center gap-2">
                <span className="material-symbols-outlined text-[#725c00]">shopping_cart</span>
                Manage Expense Categories
              </h3>
              <button onClick={() => setActiveModal(null)} className="text-[#404944] hover:text-[#191c1a] text-xl cursor-pointer bg-transparent border-none">✕</button>
            </div>

            <div className="space-y-2 max-h-[220px] overflow-y-auto mb-4 pr-1">
              {expenseCategories.map(exp => (
                <div key={exp.id} className="flex items-center justify-between p-3 bg-[#f8faf6] rounded-lg border border-[#bfc9c2]/30 text-sm">
                  <div className="font-bold text-[#191c1a]">{exp.name}</div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-[#002d1f]">{formatINR(exp.monthlyAmount)} / mo</span>
                    <button 
                      type="button"
                      onClick={() => handleDeleteExpense(exp.id)}
                      className="text-[#ba1a1a] hover:text-red-800 text-lg cursor-pointer bg-transparent border-none"
                    >
                      <span className="material-symbols-outlined text-[18px]">delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleSaveExpense} className="space-y-3 pt-3 border-t border-[#bfc9c2]/30">
              <h4 className="text-xs font-bold text-[#404944] uppercase tracking-wider">Add Expense Category</h4>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <input 
                  type="text" 
                  placeholder="Category Name"
                  value={formExpense.name}
                  onChange={e => setFormExpense({ ...formExpense, name: e.target.value })}
                  className="px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm"
                  required
                />
                <input 
                  type="number" 
                  placeholder="Monthly Amount (₹)"
                  value={formExpense.monthlyAmount}
                  onChange={e => setFormExpense({ ...formExpense, monthlyAmount: e.target.value })}
                  className="px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm"
                  required
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setActiveModal(null)} className="px-4 py-2 border border-[#bfc9c2] rounded-lg text-xs font-bold cursor-pointer">Close</button>
                <button type="submit" className="px-4 py-2 bg-[#1b6b51] text-white rounded-lg text-xs font-bold hover:bg-[#14533e] cursor-pointer">Add Category</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 4: LIFE EVENTS ─────────────────────────────────────────────── */}
      {activeModal === 'life_events' && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-[#bfc9c2]/40 max-w-lg w-full p-6 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center pb-3 border-b border-[#bfc9c2]/30 mb-4">
              <h3 className="text-lg font-bold text-[#002d1f] flex items-center gap-2">
                <span className="material-symbols-outlined text-[#ba1a1a]">flag</span>
                Manage Planned Life Events
              </h3>
              <button onClick={() => setActiveModal(null)} className="text-[#404944] hover:text-[#191c1a] text-xl cursor-pointer bg-transparent border-none">✕</button>
            </div>

            <div className="space-y-2 max-h-[220px] overflow-y-auto mb-4 pr-1">
              {lifeEvents.map(evt => (
                <div key={evt.id} className="flex items-center justify-between p-3 bg-[#f8faf6] rounded-lg border border-[#bfc9c2]/30 text-sm">
                  <div>
                    <span className="font-bold mr-2 text-[#002d1f]">{evt.year}</span>
                    <span className="font-semibold text-[#191c1a]">{evt.name}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-[#002d1f]">{formatINR(evt.amount, true)}</span>
                    <button 
                      type="button"
                      onClick={() => handleDeleteLifeEvent(evt.id)}
                      className="text-[#ba1a1a] hover:text-red-800 text-lg cursor-pointer bg-transparent border-none"
                    >
                      <span className="material-symbols-outlined text-[18px]">delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleSaveLifeEvent} className="space-y-3 pt-3 border-t border-[#bfc9c2]/30">
              <h4 className="text-xs font-bold text-[#404944] uppercase tracking-wider">Add Planned Life Event</h4>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <input 
                  type="text" 
                  placeholder="Event Name"
                  value={formEvent.name}
                  onChange={e => setFormEvent({ ...formEvent, name: e.target.value })}
                  className="px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm"
                  required
                />
                <input 
                  type="number" 
                  placeholder="Year"
                  value={formEvent.year}
                  onChange={e => setFormEvent({ ...formEvent, year: e.target.value })}
                  className="px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm"
                  required
                />
                <input 
                  type="number" 
                  placeholder="Amount (₹)"
                  value={formEvent.amount}
                  onChange={e => setFormEvent({ ...formEvent, amount: e.target.value })}
                  className="px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm"
                  required
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setActiveModal(null)} className="px-4 py-2 border border-[#bfc9c2] rounded-lg text-xs font-bold cursor-pointer">Close</button>
                <button type="submit" className="px-4 py-2 bg-[#1b6b51] text-white rounded-lg text-xs font-bold hover:bg-[#14533e] cursor-pointer">Add Event</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 5: FINANCIAL ASSETS BREAKDOWN (Live Holdings) ────────────────── */}
      {activeModal === 'financial_assets' && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-[#bfc9c2]/40 max-w-lg w-full p-6 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center pb-3 border-b border-[#bfc9c2]/30 mb-4">
              <h3 className="text-lg font-bold text-[#002d1f] flex items-center gap-2">
                <span className="material-symbols-outlined text-[#1b6b51]">pie_chart</span>
                Live Financial Assets Allocation
              </h3>
              <button onClick={() => setActiveModal(null)} className="text-[#404944] hover:text-[#191c1a] text-xl cursor-pointer bg-transparent border-none">✕</button>
            </div>

            <div className="text-sm mb-4 text-[#404944]">
              Total Live Financial Assets: <span className="font-extrabold text-[#002d1f] text-lg ml-2">{formatINR(liveCorpusData.financialAssets, true)}</span>
            </div>

            <div className="space-y-2 text-sm mb-4">
              <div className="flex justify-between p-2.5 bg-[#f8faf6] rounded border border-[#bfc9c2]/20">
                <span>1. Mutual Funds</span>
                <span className="font-bold text-[#002d1f]">{formatINR(liveCorpusData.mf, true)}</span>
              </div>
              <div className="flex justify-between p-2.5 bg-[#f8faf6] rounded border border-[#bfc9c2]/20">
                <span>2. Direct Equities (Stocks)</span>
                <span className="font-bold text-[#002d1f]">{formatINR(liveCorpusData.stocks, true)}</span>
              </div>
              <div className="flex justify-between p-2.5 bg-[#f8faf6] rounded border border-[#bfc9c2]/20">
                <span>3. Retirals (EPF/NPS/PPF)</span>
                <span className="font-bold text-[#002d1f]">{formatINR(liveCorpusData.retirals, true)}</span>
              </div>
              <div className="flex justify-between p-2.5 bg-[#f8faf6] rounded border border-[#bfc9c2]/20">
                <span>4. Fixed Deposits &amp; Savings</span>
                <span className="font-bold text-[#002d1f]">{formatINR(liveCorpusData.fd + liveCorpusData.savings, true)}</span>
              </div>
              <div className="flex justify-between p-2.5 bg-[#f8faf6] rounded border border-[#bfc9c2]/20">
                <span>5. Bonds, Commodities &amp; PMS</span>
                <span className="font-bold text-[#002d1f]">{formatINR(liveCorpusData.bonds + liveCorpusData.commodities + liveCorpusData.pms, true)}</span>
              </div>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-[#bfc9c2]/30">
              <button 
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  if (onNavigateToTab) onNavigateToTab('assets');
                  if (onNavigateToSection) onNavigateToSection('assets');
                }} 
                className="px-4 py-2 bg-[#002d1f] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-[#002116] border-none"
              >
                <span className="material-symbols-outlined text-[16px]">account_balance_wallet</span>
                Open Asset Workspace
              </button>
              <button type="button" onClick={() => setActiveModal(null)} className="px-5 py-2 bg-[#1b6b51] text-white rounded-lg text-xs font-bold cursor-pointer border-none">Close</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
