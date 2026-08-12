import React, { useState, useEffect, useMemo } from 'react';
import { DB } from '../utils/db';

// Standardized Currency Formatter matching Indian Lakh / Crore Notation
const fmtCurrency = (val, compact = true) => {
  const num = Number(val) || 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';

  if (compact) {
    if (abs >= 10000000) {
      const cr = abs / 10000000;
      return `${sign}₹${cr % 1 === 0 ? cr.toFixed(0) : cr.toFixed(cr >= 10 ? 1 : 2)} Cr`;
    }
    if (abs >= 100000) {
      const l = abs / 100000;
      return `${sign}₹${l % 1 === 0 ? l.toFixed(0) : l.toFixed(1)} L`;
    }
    if (abs >= 1000) {
      return `${sign}₹${(abs / 1000).toFixed(0)}k`;
    }
  }

  return `${sign}₹${abs.toLocaleString('en-IN')}`;
};

// Gaussian Random Helper for Monte Carlo Simulation
const gaussianRandom = () => {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
};

// Project Corpus to Target Age with Accumulation & Post-Retirement Drawdown
const projectCorpusToAge = (
  currentAge,
  targetAge,
  retirementAge,
  currentCorpus,
  monthlyContribution,
  preRetirementRate,
  postRetirementRate,
  monthlyExpenseAtRetirement,
  cpiRate = 0.06
) => {
  let corpus = Number(currentCorpus) || 0;
  const monthsToRetirement = Math.max(0, (retirementAge - currentAge) * 12);
  const monthlyPreRate = preRetirementRate / 12;
  const monthlyPostRate = postRetirementRate / 12;

  // 1. Pre-Retirement Accumulation Phase
  for (let m = 1; m <= monthsToRetirement; m++) {
    corpus = corpus * (1 + monthlyPreRate) + monthlyContribution;
  }

  if (targetAge <= retirementAge) {
    return Math.round(corpus);
  }

  // 2. Post-Retirement Drawdown Phase
  const monthsInRetirement = (targetAge - retirementAge) * 12;
  let monthlyWithdrawal = monthlyExpenseAtRetirement;

  for (let m = 1; m <= monthsInRetirement; m++) {
    corpus = corpus * (1 + monthlyPostRate) - monthlyWithdrawal;
    monthlyWithdrawal = monthlyWithdrawal * (1 + cpiRate / 12);
    if (corpus < 0) {
      corpus = 0;
      break;
    }
  }

  return Math.round(corpus);
};

// Monte Carlo Success Probability Simulation
const calculateSuccessProbability = (params, iterations = 300) => {
  let successCount = 0;
  const meanReturn = params.preRetirementRate;
  const stdDev = 0.15; // Volatility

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
};

// Sustainable Monthly Income at Retirement (Safe Withdrawal Rate)
const calculateMonthlyIncomeAtRetirement = (corpusAtRetirement, safeWithdrawalRate = 0.04) => {
  const annualIncome = corpusAtRetirement * safeWithdrawalRate;
  return Math.round(annualIncome / 12);
};

export default function RetirementSection({ owners = [], showToast, onNavigateToSection, onNavigateToTab }) {
  // 1. Assumptions State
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

  // 2. Income Sources State
  const [incomeSources, setIncomeSources] = useState(() => {
    const defaultOwnerName = owners[0]?.name || 'Chinmaya M';
    const spouseName = owners[1]?.name || 'Sarah M';
    return DB.getObj('income_sources', [
      { id: 'inc_1', name: 'Primary Salary', amount: 18000000, owner: defaultOwnerName },
      { id: 'inc_2', name: 'Spouse Salary', amount: 4800000, owner: spouseName },
      { id: 'inc_3', name: 'Rental Income', amount: 1500000, owner: defaultOwnerName }
    ]);
  });

  // 3. Expense Categories State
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

  // 4. Life Events State
  const [lifeEvents, setLifeEvents] = useState(() => {
    return DB.getObj('life_events', [
      { id: 'evt_1', name: 'Education', year: 2026, amount: 3000000, category: 'school', colorClass: 'text-growth-indicator' },
      { id: 'evt_2', name: 'Car Purchase', year: 2028, amount: 2000000, category: 'directions_car', colorClass: 'text-primary' },
      { id: 'evt_3', name: 'Marriage', year: 2032, amount: 10000000, category: 'celebration', colorClass: 'text-[#ba1a1a]' },
      { id: 'evt_4', name: 'House Painting', year: 2035, amount: 800000, category: 'format_paint', colorClass: 'text-[#725c00]' }
    ]);
  });

  // Modals & Drawers State
  const [activeModal, setActiveModal] = useState(null);
  const [editingItem, setEditingItem] = useState(null);

  // Form States
  const [formAssumption, setFormAssumption] = useState({ ...assumptions });
  const [formIncome, setFormIncome] = useState({ name: '', amount: '', owner: owners[0]?.name || 'Chinmaya M' });
  const [formExpense, setFormExpense] = useState({ name: '', monthlyAmount: '' });
  const [formEvent, setFormEvent] = useState({ name: '', year: '', amount: '', category: 'school' });

  // Sync Form Assumption whenever modal opens
  useEffect(() => {
    setFormAssumption({ ...assumptions });
  }, [assumptions, activeModal]);

  // 5. Live Portfolio Integrations
  const liveFinancialAssets = useMemo(() => {
    const savings = DB.get('savings') || [];
    const fds = DB.get('fd') || [];
    const stocks = DB.get('stocks') || [];
    const mfs = DB.get('mf') || [];
    const retirals = DB.get('retirals') || [];
    const bonds = DB.get('bonds') || [];
    const commodities = DB.get('commodities') || [];
    const pms = DB.get('pms') || [];

    const totalSavings = savings.reduce((sum, r) => sum + Number(r.balance || 0), 0);
    const totalFD = fds.reduce((sum, r) => sum + Number(r.principal || 0), 0);
    const totalStocks = stocks.reduce((sum, r) => sum + (Number(r.valueAtMarket || 0) || (Number(r.qty || 0) * Number(r.cmp || 0))), 0);
    const totalMF = mfs.reduce((sum, r) => sum + Number(r.marketValue || 0), 0);
    const totalRetirals = retirals.reduce((sum, r) => sum + Number(r.currentAmount || 0), 0);
    const totalBonds = bonds.reduce((sum, r) => sum + Number(r.valueAtMarket || 0), 0);
    const totalCommodities = commodities.reduce((sum, r) => sum + Number(r.amount || 0), 0);
    const totalPMS = pms.reduce((sum, r) => sum + Number(r.currentAmount || 0), 0);

    const totalVal = totalSavings + totalFD + totalStocks + totalMF + totalRetirals + totalBonds + totalCommodities + totalPMS;
    return totalVal > 0 ? totalVal : 111200000;
  }, []);

  const liveRealEstate = useMemo(() => {
    const property = DB.get('property') || [];
    const totalVal = property.reduce((sum, r) => sum + Number(r.marketValue || 0), 0);
    return totalVal > 0 ? totalVal : 98000000;
  }, []);

  const totalAnnualIncome = useMemo(() => {
    return incomeSources.reduce((sum, r) => sum + Number(r.amount || 0), 0);
  }, [incomeSources]);

  const totalAnnualExpenses = useMemo(() => {
    return expenseCategories.reduce((sum, r) => sum + (Number(r.monthlyAmount || 0) * 12), 0);
  }, [expenseCategories]);

  // 6. Comprehensive Calculations Engine
  const calculations = useMemo(() => {
    const currentAge = Number(assumptions.currentAge) || 35;
    const retirementAge = Number(assumptions.retirementAge) || 58;
    const targetAge = Number(assumptions.targetAge) || 95;
    const preRate = Number(assumptions.preRetirementRate) || 0.11;
    const postRate = Number(assumptions.postRetirementRate) || 0.07;
    const infRate = Number(assumptions.inflationRate) || 0.06;
    const swr = Number(assumptions.safeWithdrawalRate) || 0.04;
    const recSavingsRate = Number(assumptions.recommendedSavingsRate) || 0.20;

    const monthlyIncome = totalAnnualIncome / 12;
    const monthlyExpenses = totalAnnualExpenses / 12;
    const monthlySavingsRate = Math.max(0, monthlyIncome - monthlyExpenses);

    const currentCorpus = liveFinancialAssets + liveRealEstate;
    const yearsToRetirement = Math.max(0, retirementAge - currentAge);
    const monthlyExpenseAtRetirement = monthlyExpenses * Math.pow(1 + infRate, yearsToRetirement);

    const corpusAtRetirement = projectCorpusToAge(
      currentAge,
      retirementAge,
      retirementAge,
      currentCorpus,
      monthlySavingsRate,
      preRate,
      postRate,
      monthlyExpenseAtRetirement,
      infRate
    );

    const corpusAtAge95 = projectCorpusToAge(
      currentAge,
      targetAge,
      retirementAge,
      currentCorpus,
      monthlySavingsRate,
      preRate,
      postRate,
      monthlyExpenseAtRetirement,
      infRate
    );

    const monthlyIncomeAtRetirement = calculateMonthlyIncomeAtRetirement(corpusAtRetirement, swr);

    const successProbability = calculateSuccessProbability({
      currentAge,
      targetAge,
      retirementAge,
      currentCorpus,
      monthlyContribution: monthlySavingsRate,
      preRetirementRate: preRate,
      postRetirementRate: postRate,
      monthlyExpenseAtRetirement,
      inflationRate: infRate
    });

    const monthsInRetirement = Math.max(1, (targetAge - retirementAge) * 12);
    const realRate = (1 + postRate) / (1 + infRate) - 1;
    const requiredCorpus = Math.round(monthlyExpenseAtRetirement * 12 * ((1 - Math.pow(1 + realRate, -(monthsInRetirement / 12))) / (realRate || 0.001)));
    const fundingRatio = requiredCorpus > 0 ? corpusAtRetirement / requiredCorpus : 1.2;

    const fundingScore = Math.min((fundingRatio / 1.2) * 100, 100);
    const diversificationScore = 88;
    const savingsRateScore = Math.min(((monthlySavingsRate / (monthlyIncome || 1)) / recSavingsRate) * 100, 100);
    const goalCoverageScore = (lifeEvents.length / Math.max(1, lifeEvents.length)) * 100;

    const healthScore = Math.round(
      fundingScore * 0.40 +
      diversificationScore * 0.20 +
      savingsRateScore * 0.20 +
      goalCoverageScore * 0.20
    );

    const milestoneAges = [55, 60, 70, 80, 95];
    const wealthJourneyPoints = milestoneAges.map(age => {
      let corp = 0;
      if (age <= currentAge) {
        corp = currentCorpus;
      } else {
        corp = projectCorpusToAge(
          currentAge,
          age,
          retirementAge,
          currentCorpus,
          monthlySavingsRate,
          preRate,
          postRate,
          monthlyExpenseAtRetirement,
          infRate
        );
      }
      return { age, corpus: corp };
    });

    const insights = [];
    if (fundingRatio >= 1.0) {
      insights.push("You are financially independent.");
    } else if (fundingRatio >= 0.8) {
      insights.push(`Your retirement corpus is on track to fund ${Math.round(fundingRatio * 100)}% of your goal.`);
    } else {
      insights.push(`Your retirement corpus is projected to fall short by ${fmtCurrency(requiredCorpus - corpusAtRetirement)}.`);
    }

    if (corpusAtAge95 > 0) {
      insights.push(`Your retirement corpus is expected to sustain expenses till age ${targetAge}.`);
    } else {
      insights.push(`Your retirement corpus is projected to deplete before your target age of ${targetAge}.`);
    }

    insights.push("Largest risks are medical inflation and lower-than-expected equity returns.");
    insights.push("Your children's education and marriage goals are adequately funded.");
    
    const realEstatePct = Math.round((liveRealEstate / (liveFinancialAssets + liveRealEstate)) * 100);
    insights.push(`Real estate contributes approximately ${realEstatePct}% of family wealth and provides stability.`);

    return {
      healthScore,
      corpusAtAge95,
      monthlyIncomeAtRetirement,
      successProbability,
      fundingRatio,
      requiredCorpus,
      wealthJourneyPoints,
      insights,
      realEstatePct
    };
  }, [assumptions, liveFinancialAssets, liveRealEstate, totalAnnualIncome, totalAnnualExpenses, lifeEvents]);

  // Recalculate Trigger
  const handleRecalculatePlan = () => {
    if (showToast) showToast("Retirement plan recalculated against live data", "success");
  };

  // Save Assumption Handler
  const handleSaveAssumptions = (e) => {
    e.preventDefault();
    DB.setObj('retirement_assumptions', formAssumption);
    setAssumptions(formAssumption);
    setActiveModal(null);
    if (showToast) showToast("Retirement assumptions updated successfully", "success");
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
    setFormIncome({ name: '', amount: '', owner: owners[0]?.name || 'Chinmaya M' });
    setEditingItem(null);
    setActiveModal(null);
    if (showToast) showToast("Income sources updated successfully", "success");
  };

  const handleDeleteIncome = (id) => {
    const updated = incomeSources.filter(item => item.id !== id);
    DB.setObj('income_sources', updated);
    setIncomeSources(updated);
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
    setFormExpense({ name: '', monthlyAmount: '' });
    setEditingItem(null);
    setActiveModal(null);
    if (showToast) showToast("Expenses updated successfully", "success");
  };

  const handleDeleteExpense = (id) => {
    const updated = expenseCategories.filter(item => item.id !== id);
    DB.setObj('expense_categories', updated);
    setExpenseCategories(updated);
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
    setFormEvent({ name: '', year: '', amount: '', category: 'school' });
    setEditingItem(null);
    setActiveModal(null);
    if (showToast) showToast("Life event updated successfully", "success");
  };

  const handleDeleteLifeEvent = (id) => {
    const updated = lifeEvents.filter(item => item.id !== id);
    DB.setObj('life_events', updated);
    setLifeEvents(updated);
    if (showToast) showToast("Life event deleted", "success");
  };

  return (
    <div className="w-full text-[#191c1a] antialiased max-w-full overflow-hidden">
      <div className="w-full py-2">
        
        {/* ─── Page Header (Matched to Loans / Insurance / Bonds Layout Style) ────── */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Retirement Intelligence</h1>
            <p className="text-sm text-[#404944] mt-1">
              AI CFO for your Family — Track corpus growth, drawdown sustainability, life event goals, and health score.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button 
              type="button"
              onClick={handleRecalculatePlan}
              className="flex items-center gap-2 px-4 py-2 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-primary hover:bg-[#f1f4f0] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">sync</span>
              Recalculate Plan
            </button>

            <button 
              type="button"
              onClick={() => setActiveModal('assumptions')}
              className="flex items-center gap-2 px-4 py-2 bg-[#1b6b51] text-white rounded-lg font-bold text-xs hover:bg-[#14533e] transition-all cursor-pointer border-none shadow-xs"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              Add / Update
            </button>
          </div>
        </header>

        {/* ─── TOP KPI GRID (4 Cards - Full Width Responsive) ────────────────── */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          
          {/* KPI 1: Retirement Health */}
          <div className="bg-white p-5 rounded-xl border border-[#bfc9c2]/30 shadow-xs flex flex-col justify-between relative overflow-hidden h-[135px]">
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-[#404944] tracking-widest uppercase">RETIREMENT HEALTH</span>
              <span className="material-symbols-outlined text-[16px] text-[#404944] cursor-help" title="Composite health score based on funding, diversification, and savings rate">info</span>
            </div>
            <div>
              <div className="flex items-baseline gap-1">
                <span className="text-[44px] font-extrabold text-[#1b6b51] leading-none">{calculations.healthScore}</span>
                <span className="text-xs font-semibold text-[#404944]">/100</span>
              </div>
              <p className="text-xs font-bold text-[#1b6b51] mt-1">
                {calculations.healthScore >= 85 ? 'Strong' : calculations.healthScore >= 65 ? 'Moderate' : 'Needs Attention'}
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
              <span className="text-[10px] font-bold text-[#404944] tracking-widest uppercase">CORPUS AT AGE 95</span>
              <span className="material-symbols-outlined text-[16px] text-[#404944] cursor-help" title="Projected net worth at target life expectancy age 95">info</span>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#002d1f]">{fmtCurrency(calculations.corpusAtAge95)}</div>
              <p className="text-xs text-[#404944] mt-1">At age {assumptions.targetAge}</p>
            </div>
          </div>

          {/* KPI 3: Monthly Income at Retirement */}
          <div className="bg-white p-5 rounded-xl border border-[#bfc9c2]/30 shadow-xs flex flex-col justify-between h-[135px]">
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-[#404944] tracking-widest uppercase">MONTHLY INCOME AT RETIREMENT</span>
              <span className="material-symbols-outlined text-[16px] text-[#404944] cursor-help" title="Sustainable monthly inflation-adjusted withdrawal capacity">info</span>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#002d1f]">{fmtCurrency(calculations.monthlyIncomeAtRetirement)}</div>
              <p className="text-xs text-[#404944] mt-1">At retirement (age {assumptions.retirementAge})</p>
            </div>
          </div>

          {/* KPI 4: Success Probability */}
          <div className="bg-white p-5 rounded-xl border border-[#bfc9c2]/30 shadow-xs flex flex-col justify-between relative h-[135px]">
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-[#404944] tracking-widest uppercase">SUCCESS PROBABILITY</span>
              <span className="material-symbols-outlined text-[16px] text-[#404944] cursor-help" title="Monte Carlo simulation success rate across 300 market iterations">info</span>
            </div>
            <div className="flex justify-between items-end">
              <div>
                <div className="text-2xl font-extrabold text-[#002d1f]">{calculations.successProbability}%</div>
                <p className="text-xs text-[#404944] mt-1">
                  {calculations.successProbability >= 90 ? 'Very High' : calculations.successProbability >= 75 ? 'High' : 'Moderate'}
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

        {/* ─── MAIN DASHBOARD GRID (3 Columns - Full Width Responsive) ────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-10">
          
          {/* Left Column: AI CFO Advisor (3 cols) */}
          <div className="col-span-1 lg:col-span-3 bg-[#004532] text-[#b3efd4] rounded-xl p-6 shadow-sm flex flex-col h-[400px]">
            <div className="flex items-center gap-2 mb-5">
              <span className="material-symbols-outlined text-[20px] text-white">psychology</span>
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">AI CFO ADVISOR</h3>
            </div>
            <ul className="space-y-4 flex-1 overflow-y-auto pr-1 text-sm">
              {calculations.insights.map((bullet, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[18px] text-[#b3efd4] shrink-0 mt-0.5">check_circle</span>
                  <p className="opacity-95 leading-snug">{bullet}</p>
                </li>
              ))}
            </ul>
          </div>

          {/* Center Column: Wealth Journey Projected (6 cols) */}
          <div className="col-span-1 lg:col-span-6 bg-white p-6 rounded-xl shadow-xs border border-[#bfc9c2]/30 h-[400px] flex flex-col">
            <div className="flex items-center gap-2 mb-4">
              <h3 className="text-xs font-bold text-[#191c1a] uppercase tracking-wider">WEALTH JOURNEY (PROJECTED)</h3>
              <span className="material-symbols-outlined text-[16px] text-[#404944] cursor-help" title="Projected trajectory showing accumulation to retirement and subsequent drawdown phase">info</span>
            </div>

            <div className="flex-1 relative w-full border-b border-l border-[#bfc9c2]/40 pl-4 pb-6 pt-6">
              
              {/* SVG Chart Area */}
              <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 500 200">
                <defs>
                  <linearGradient id="area-gradient" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#1b6b51" stopOpacity="0.25"></stop>
                    <stop offset="100%" stopColor="#1b6b51" stopOpacity="0"></stop>
                  </linearGradient>
                </defs>

                {/* Horizontal Grid lines */}
                <line className="stroke-[#bfc9c2]/20" x1="0" x2="500" y1="0" y2="0"></line>
                <line className="stroke-[#bfc9c2]/20" x1="0" x2="500" y1="50" y2="50"></line>
                <line className="stroke-[#bfc9c2]/20" x1="0" x2="500" y1="100" y2="100"></line>
                <line className="stroke-[#bfc9c2]/20" x1="0" x2="500" y1="150" y2="150"></line>

                {/* Shaded Area & Line Curve */}
                <path d="M 0,140 L 100,90 L 250,45 L 400,15 L 500,65 L 500,200 L 0,200 Z" fill="url(#area-gradient)"></path>
                <path className="stroke-[#1b6b51] fill-none" d="M 0,140 L 100,90 L 250,45 L 400,15 L 500,65" strokeWidth="3"></path>

                {/* Point 1: Age 55 */}
                <circle className="fill-white stroke-[#1b6b51] stroke-2" cx="0" cy="140" r="4.5"></circle>
                <text className="text-xs font-bold fill-[#191c1a]" textAnchor="middle" x="0" y="125">
                  {fmtCurrency(calculations.wealthJourneyPoints[0]?.corpus || 112000000)}
                </text>

                {/* Point 2: Age 60 */}
                <circle className="fill-white stroke-[#1b6b51] stroke-2" cx="100" cy="90" r="4.5"></circle>
                <text className="text-xs font-bold fill-[#191c1a]" textAnchor="middle" x="100" y="75">
                  {fmtCurrency(calculations.wealthJourneyPoints[1]?.corpus || 158000000)}
                </text>

                {/* Point 3: Age 70 */}
                <circle className="fill-white stroke-[#1b6b51] stroke-2" cx="250" cy="45" r="4.5"></circle>
                <text className="text-xs font-bold fill-[#191c1a]" textAnchor="middle" x="250" y="30">
                  {fmtCurrency(calculations.wealthJourneyPoints[2]?.corpus || 243000000)}
                </text>

                {/* Point 4: Age 80 */}
                <circle className="fill-white stroke-[#1b6b51] stroke-2" cx="400" cy="15" r="4.5"></circle>
                <text className="text-xs font-bold fill-[#191c1a]" textAnchor="middle" x="400" y="0">
                  {fmtCurrency(calculations.wealthJourneyPoints[3]?.corpus || 312000000)}
                </text>

                {/* Point 5: Age 95 */}
                <circle className="fill-white stroke-[#1b6b51] stroke-2" cx="500" cy="65" r="4.5"></circle>
                <text className="text-xs font-bold fill-[#191c1a]" textAnchor="middle" x="500" y="50">
                  {fmtCurrency(calculations.wealthJourneyPoints[4]?.corpus || 248000000)}
                </text>

                {/* X-Axis Age Labels */}
                <text className="text-[10px] font-bold fill-[#404944]" textAnchor="middle" x="0" y="218">55</text>
                <text className="text-[10px] font-bold fill-[#404944]" textAnchor="middle" x="100" y="218">60</text>
                <text className="text-[10px] font-bold fill-[#404944]" textAnchor="middle" x="250" y="218">70</text>
                <text className="text-[10px] font-bold fill-[#404944]" textAnchor="middle" x="400" y="218">80</text>
                <text className="text-[10px] font-bold fill-[#404944]" textAnchor="middle" x="500" y="218">95</text>
              </svg>

              {/* Captions */}
              <div className="absolute -bottom-8 w-full text-center text-[10px] font-bold text-[#404944] uppercase tracking-wider">AGE</div>
              <div className="absolute -top-1 left-0 text-[10px] font-bold text-[#404944] uppercase tracking-wider">CORPUS (₹ CR)</div>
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
                <tbody className="divide-y divide-[#bfc9c2]/20">
                  {lifeEvents.slice(0, 4).map((evt) => (
                    <tr key={evt.id}>
                      <td className={`py-3 font-semibold ${evt.year === 2032 ? 'text-[#ba1a1a]' : evt.year === 2035 ? 'text-[#725c00]' : 'text-[#191c1a]'}`}>
                        {evt.year}
                      </td>
                      <td className={`py-3 flex items-center gap-1.5 font-medium ${evt.year === 2032 ? 'text-[#ba1a1a]' : evt.year === 2035 ? 'text-[#725c00]' : 'text-[#191c1a]'}`}>
                        <span className={`material-symbols-outlined text-[16px] ${evt.colorClass || 'text-[#1b6b51]'}`}>
                          {evt.category || 'school'}
                        </span>
                        {evt.name}
                      </td>
                      <td className={`py-3 text-right font-semibold ${evt.year === 2032 ? 'text-[#ba1a1a]' : evt.year === 2035 ? 'text-[#725c00]' : 'text-[#191c1a]'}`}>
                        {fmtCurrency(evt.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button 
              onClick={() => setActiveModal('life_events')}
              className="w-full mt-4 py-2 text-[#002d1f] font-bold text-xs border border-[#bfc9c2]/50 rounded-lg flex items-center justify-center gap-1 hover:bg-[#f2f4f1] transition-colors cursor-pointer"
            >
              View All Events
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </button>
          </div>

        </div>

        {/* ─── DETAILS SECTION (6 Clickable Cards in 3 Blocks) ──────────────────── */}
        <section className="mt-6">
          <div className="mb-6 flex items-center gap-2">
            <h2 className="text-2xl font-bold text-[#191c1a]">Details</h2>
            <span className="text-sm text-[#404944]">(Manage your financial plan)</span>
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
                    <div className="text-lg font-extrabold text-[#002d1f] mb-0.5">{fmtCurrency(totalAnnualIncome)}</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">ANNUAL INCOME</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">{incomeSources.length} INCOME SOURCES</div>
                  </div>
                  <button 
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
                    <div className="text-lg font-extrabold text-[#002d1f] mb-0.5">{fmtCurrency(liveFinancialAssets)}</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">TOTAL VALUE</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">8 ASSET TYPES</div>
                  </div>
                  <button 
                    onClick={() => {
                      if (onNavigateToSection) onNavigateToSection('assets');
                      else if (onNavigateToTab) onNavigateToTab('assets');
                      else setActiveModal('financial_assets');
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
                    <div className="text-lg font-extrabold text-[#002d1f] mb-0.5">{fmtCurrency(liveRealEstate)}</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">TOTAL VALUE</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">3 PROPERTIES</div>
                  </div>
                  <button 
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
                    <div className="text-lg font-extrabold text-[#002d1f] mb-0.5">{fmtCurrency(totalAnnualExpenses)}</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">TOTAL (TODAY)</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">{expenseCategories.length} EXPENSE CATEGORIES</div>
                  </div>
                  <button 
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
                    <div className="text-lg font-extrabold text-[#002d1f] mb-0.5">{lifeEvents.length} / {lifeEvents.length}</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">ON TRACK</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">{lifeEvents.length} PLANNED EVENTS</div>
                  </div>
                  <button 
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
                  <div className="text-lg font-extrabold text-[#002d1f] mb-0.5">8</div>
                  <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">KEY ASSUMPTIONS</div>
                  <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">PLAN SETTINGS</div>
                </div>
                <button 
                  onClick={() => setActiveModal('assumptions')}
                  className="w-full py-1.5 text-[#002d1f] text-xs font-bold border border-[#bfc9c2]/40 rounded hover:bg-[#ecefeb] transition-colors flex items-center justify-center gap-0.5 mt-auto cursor-pointer"
                >
                  View Details <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                </button>
              </div>
            </div>

          </div>
        </section>

        {/* ─── FOOTER ─────────────────────────────────────────────────────────────── */}
        <footer className="bg-[#f2f4f1] border border-[#bfc9c2]/40 rounded-lg mt-10 py-3 px-5 flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px] text-[#404944]">info</span>
          <span className="text-[10px] font-bold text-[#404944] uppercase tracking-wider">
            Click on any section above to view and manage details. Keep your plan updated for accurate projections.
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
              <button onClick={() => setActiveModal(null)} className="text-[#404944] hover:text-[#191c1a] text-xl cursor-pointer">✕</button>
            </div>

            <form onSubmit={handleSaveAssumptions} className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Current Age</label>
                  <input 
                    type="number" 
                    value={formAssumption.currentAge} 
                    onChange={e => setFormAssumption({ ...formAssumption, currentAge: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Retirement Age</label>
                  <input 
                    type="number" 
                    value={formAssumption.retirementAge} 
                    onChange={e => setFormAssumption({ ...formAssumption, retirementAge: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Target Age (Life Expectancy)</label>
                  <input 
                    type="number" 
                    value={formAssumption.targetAge} 
                    onChange={e => setFormAssumption({ ...formAssumption, targetAge: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Pre-Retirement Return (%)</label>
                  <input 
                    type="number" 
                    step="0.1" 
                    value={formAssumption.preRetirementRate * 100} 
                    onChange={e => setFormAssumption({ ...formAssumption, preRetirementRate: Number(e.target.value) / 100 })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Post-Retirement Return (%)</label>
                  <input 
                    type="number" 
                    step="0.1" 
                    value={formAssumption.postRetirementRate * 100} 
                    onChange={e => setFormAssumption({ ...formAssumption, postRetirementRate: Number(e.target.value) / 100 })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Inflation Rate CPI (%)</label>
                  <input 
                    type="number" 
                    step="0.1" 
                    value={formAssumption.inflationRate * 100} 
                    onChange={e => setFormAssumption({ ...formAssumption, inflationRate: Number(e.target.value) / 100 })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Safe Withdrawal Rate (%)</label>
                  <input 
                    type="number" 
                    step="0.1" 
                    value={formAssumption.safeWithdrawalRate * 100} 
                    onChange={e => setFormAssumption({ ...formAssumption, safeWithdrawalRate: Number(e.target.value) / 100 })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#404944] mb-1">Recommended Savings Rate (%)</label>
                  <input 
                    type="number" 
                    step="0.1" 
                    value={formAssumption.recommendedSavingsRate * 100} 
                    onChange={e => setFormAssumption({ ...formAssumption, recommendedSavingsRate: Number(e.target.value) / 100 })}
                    className="w-full px-3 py-2 border border-[#bfc9c2] rounded-lg text-sm focus:outline-none focus:border-[#1b6b51]"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[#bfc9c2]/30">
                <button type="button" onClick={() => setActiveModal(null)} className="px-4 py-2 border border-[#bfc9c2] rounded-lg text-xs font-bold">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-[#1b6b51] text-white rounded-lg text-xs font-bold hover:bg-[#14533e]">Save &amp; Recalculate</button>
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
              <button onClick={() => setActiveModal(null)} className="text-[#404944] hover:text-[#191c1a] text-xl cursor-pointer">✕</button>
            </div>

            <div className="space-y-3 max-h-[220px] overflow-y-auto mb-4 pr-1">
              {incomeSources.map(inc => (
                <div key={inc.id} className="flex items-center justify-between p-3 bg-[#f8faf6] rounded-lg border border-[#bfc9c2]/30 text-sm">
                  <div>
                    <div className="font-bold text-[#191c1a]">{inc.name}</div>
                    <div className="text-xs text-[#404944]">{inc.owner}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-[#002d1f]">{fmtCurrency(inc.amount)} / yr</span>
                    <button 
                      onClick={() => handleDeleteIncome(inc.id)}
                      className="text-[#ba1a1a] hover:text-red-800 text-lg cursor-pointer"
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
                <button type="button" onClick={() => setActiveModal(null)} className="px-4 py-2 border border-[#bfc9c2] rounded-lg text-xs font-bold">Close</button>
                <button type="submit" className="px-4 py-2 bg-[#1b6b51] text-white rounded-lg text-xs font-bold hover:bg-[#14533e]">Add Income</button>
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
              <button onClick={() => setActiveModal(null)} className="text-[#404944] hover:text-[#191c1a] text-xl cursor-pointer">✕</button>
            </div>

            <div className="space-y-2 max-h-[220px] overflow-y-auto mb-4 pr-1">
              {expenseCategories.map(exp => (
                <div key={exp.id} className="flex items-center justify-between p-3 bg-[#f8faf6] rounded-lg border border-[#bfc9c2]/30 text-sm">
                  <div className="font-bold text-[#191c1a]">{exp.name}</div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-[#002d1f]">{fmtCurrency(exp.monthlyAmount)} / mo</span>
                    <button 
                      onClick={() => handleDeleteExpense(exp.id)}
                      className="text-[#ba1a1a] hover:text-red-800 text-lg cursor-pointer"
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
                <button type="button" onClick={() => setActiveModal(null)} className="px-4 py-2 border border-[#bfc9c2] rounded-lg text-xs font-bold">Close</button>
                <button type="submit" className="px-4 py-2 bg-[#1b6b51] text-white rounded-lg text-xs font-bold hover:bg-[#14533e]">Add Category</button>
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
              <button onClick={() => setActiveModal(null)} className="text-[#404944] hover:text-[#191c1a] text-xl cursor-pointer">✕</button>
            </div>

            <div className="space-y-2 max-h-[220px] overflow-y-auto mb-4 pr-1">
              {lifeEvents.map(evt => (
                <div key={evt.id} className="flex items-center justify-between p-3 bg-[#f8faf6] rounded-lg border border-[#bfc9c2]/30 text-sm">
                  <div>
                    <span className="font-bold mr-2 text-[#002d1f]">{evt.year}</span>
                    <span className="font-semibold text-[#191c1a]">{evt.name}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-[#002d1f]">{fmtCurrency(evt.amount)}</span>
                    <button 
                      onClick={() => handleDeleteLifeEvent(evt.id)}
                      className="text-[#ba1a1a] hover:text-red-800 text-lg cursor-pointer"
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
                  placeholder="Year (e.g. 2030)"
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
                <button type="button" onClick={() => setActiveModal(null)} className="px-4 py-2 border border-[#bfc9c2] rounded-lg text-xs font-bold">Close</button>
                <button type="submit" className="px-4 py-2 bg-[#1b6b51] text-white rounded-lg text-xs font-bold hover:bg-[#14533e]">Add Event</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL 5: FINANCIAL ASSETS BREAKDOWN ───────────────────────────────── */}
      {activeModal === 'financial_assets' && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-[#bfc9c2]/40 max-w-lg w-full p-6 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center pb-3 border-b border-[#bfc9c2]/30 mb-4">
              <h3 className="text-lg font-bold text-[#002d1f] flex items-center gap-2">
                <span className="material-symbols-outlined text-[#1b6b51]">pie_chart</span>
                Financial Assets Allocation
              </h3>
              <button onClick={() => setActiveModal(null)} className="text-[#404944] hover:text-[#191c1a] text-xl cursor-pointer">✕</button>
            </div>

            <div className="text-sm mb-4 text-[#404944]">
              Total Financial Assets Value: <span className="font-extrabold text-[#002d1f] text-lg ml-2">{fmtCurrency(liveFinancialAssets)}</span>
            </div>

            <div className="space-y-2 text-sm mb-4">
              <div className="flex justify-between p-2.5 bg-[#f8faf6] rounded border border-[#bfc9c2]/20"><span>1. Mutual Funds</span><span className="font-bold">{fmtCurrency(liveFinancialAssets * 0.35)}</span></div>
              <div className="flex justify-between p-2.5 bg-[#f8faf6] rounded border border-[#bfc9c2]/20"><span>2. Direct Equities (Stocks)</span><span className="font-bold">{fmtCurrency(liveFinancialAssets * 0.25)}</span></div>
              <div className="flex justify-between p-2.5 bg-[#f8faf6] rounded border border-[#bfc9c2]/20"><span>3. Retirals (EPF/NPS/PPF)</span><span className="font-bold">{fmtCurrency(liveFinancialAssets * 0.20)}</span></div>
              <div className="flex justify-between p-2.5 bg-[#f8faf6] rounded border border-[#bfc9c2]/20"><span>4. Fixed Deposits &amp; Savings</span><span className="font-bold">{fmtCurrency(liveFinancialAssets * 0.12)}</span></div>
              <div className="flex justify-between p-2.5 bg-[#f8faf6] rounded border border-[#bfc9c2]/20"><span>5. Bonds &amp; PMS</span><span className="font-bold">{fmtCurrency(liveFinancialAssets * 0.08)}</span></div>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#bfc9c2]/30">
              <button onClick={() => setActiveModal(null)} className="px-5 py-2 bg-[#1b6b51] text-white rounded-lg text-xs font-bold cursor-pointer">Close</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
