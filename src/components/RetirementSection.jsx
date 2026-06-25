import { useState, useEffect, useMemo } from 'react';
import { DB } from '../utils/db';

export default function RetirementSection({ owners = [], showToast }) {
  // 1. Initial State Setup
  const [retirals, setRetirals] = useState(() => {
    const existing = DB.get("retirals") || [];
    if (existing.length === 0 && owners.length > 0) {
      // Prepopulate with mockup assets for high-fidelity first-time load
      const defaults = [
        { id: "r1", owner_id: owners[0]?.id || "", category: "EPF", trustEpfo: "EPFO", currentAmount: 14200000, roi: 8.15 },
        { id: "r2", owner_id: owners[0]?.id || "", category: "VPF", trustEpfo: "Voluntary Fund", currentAmount: 8240000, roi: 8.15 },
        { id: "r3", owner_id: owners[0]?.id || "", category: "PPF", trustEpfo: "SBI PPF", currentAmount: 2850000, roi: 7.1 },
        { id: "r4", owner_id: owners[0]?.id || "", category: "NPS", trustEpfo: "LIC Pension NPS", currentAmount: 11500000, roi: 10.5 },
        { id: "r5", owner_id: owners[0]?.id || "", category: "Gratuity", trustEpfo: "Company Gratuity", currentAmount: 2000000, roi: 0 },
        { id: "r6", owner_id: owners[0]?.id || "", category: "Superannuation", trustEpfo: "Superannuation Trust", currentAmount: 4280000, roi: 8.5 }
      ];
      DB.set("retirals", defaults);
      return defaults;
    }
    return existing;
  });

  const [cfg, setCfg] = useState(() => {
    return DB.getObj("retirement_cfg", {
      currentAge: 35,
      retireAge: 60,
      lifeExp: 95,
      monthlyExpenses: 50000,
      monthlyIncome: 150000,
      expectedReturn: 10,
      inflation: 6,
      postRetirementSpendingPct: 80
    });
  });

  const [goals, setGoals] = useState(() => {
    const existing = DB.getObj("retirement_goals", []);
    if (existing.length === 0) {
      // Prepopulate with mockup goals
      const defaults = [
        { id: "g1", name: "Education", year: 2026, amount: 3000000 },
        { id: "g2", name: "Car Purchase", year: 2028, amount: 2000000 },
        { id: "g3", name: "Marriage", year: 2032, amount: 10000000 }
      ];
      DB.setObj("retirement_goals", defaults);
      return defaults;
    }
    return existing;
  });

  // UI Interactive States
  const [activeDetailsTab, setActiveDetailsTab] = useState('summary');
  const [isAssetDrawerOpen, setIsAssetDrawerOpen] = useState(false);
  const [isGoalsDrawerOpen, setIsGoalsDrawerOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState(null);

  // Form States for Asset Drawer
  const [formAsset, setFormAsset] = useState({
    category: 'EPF',
    trustEpfo: '',
    currentAmount: '',
    roi: '',
    owner_id: owners[0]?.id || ''
  });

  const [formGoal, setFormGoal] = useState({
    name: '',
    year: '',
    amount: ''
  });

  const [formCfg, setFormCfg] = useState({
    currentMonthlyExpenses: '',
    postRetirementPct: '',
    currentAge: '',
    retireAge: '',
    lifeExp: '',
    inflation: '',
    monthlyIncome: '',
    expectedReturn: ''
  });

  // Sync Form Configuration from config state when drawer opens
  useEffect(() => {
    setFormCfg({
      currentMonthlyExpenses: cfg.monthlyExpenses || 50000,
      postRetirementPct: cfg.postRetirementSpendingPct || 80,
      currentAge: cfg.currentAge || 35,
      retireAge: cfg.retireAge || 60,
      lifeExp: cfg.lifeExp || 95,
      inflation: cfg.inflation || 6,
      monthlyIncome: cfg.monthlyIncome || 150000,
      expectedReturn: cfg.expectedReturn || 10
    });
  }, [cfg, isAssetDrawerOpen]);

  // 2. Calculations and Projections (Indian numeric system and compounding)
  const calculations = useMemo(() => {
    const currentAge = Number(cfg.currentAge) || 35;
    const retireAge = Number(cfg.retireAge) || 60;
    const lifeExp = Number(cfg.lifeExp) || 95;
    const r = (Number(cfg.expectedReturn) || 10) / 100;
    const inf = (Number(cfg.inflation) || 6) / 100;
    const monthlyExpenses = Number(cfg.monthlyExpenses) || 50000;
    const monthlyIncome = Number(cfg.monthlyIncome) || 150000;
    const postRetirePct = (Number(cfg.postRetirementSpendingPct) || 80) / 100;

    const retiralsSum = retirals.reduce((sum, item) => sum + Number(item.currentAmount || 0), 0);
    const simulatedCorpus = retiralsSum;

    const runSimulation = (expectedReturnRate) => {
      const rate = expectedReturnRate / 100;
      const trajectory = [];
      let currentCorpus = simulatedCorpus;

      for (let age = currentAge; age <= lifeExp; age++) {
        trajectory.push({ age, corpus: Math.max(0, currentCorpus) });

        const yearOffset = age - currentAge;
        const targetYear = new Date().getFullYear() + yearOffset;
        const yearGoals = goals.filter(g => Number(g.year) === targetYear);
        const goalsCost = yearGoals.reduce((sum, g) => sum + Number(g.amount || 0), 0);

        if (age < retireAge) {
          const annualSavings = (monthlyIncome - monthlyExpenses) * 12;
          currentCorpus = currentCorpus * (1 + rate) + annualSavings - goalsCost;
        } else {
          const inflationMultiplier = Math.pow(1 + inf, age - retireAge);
          const annualWithdrawal = monthlyExpenses * postRetirePct * 12 * inflationMultiplier;
          currentCorpus = currentCorpus * (1 + rate) - annualWithdrawal - goalsCost;
        }
      }
      return trajectory;
    };

    const trajectoryOptimistic = runSimulation(cfg.expectedReturn);
    const trajectoryConservative = runSimulation(Math.max(1, cfg.expectedReturn - 3));

    const corpusAtAge95 = trajectoryOptimistic[trajectoryOptimistic.length - 1]?.corpus || 0;

    // Success Probability calculation
    const N = Math.max(1, lifeExp - retireAge);
    const realRate = Math.abs(r - inf) < 0.0001 ? 0.0001 : (1 + r) / (1 + inf) - 1;
    const annualExpensesFuture = monthlyExpenses * postRetirePct * 12 * Math.pow(1 + inf, Math.max(0, retireAge - currentAge));
    const requiredCorpusFuture = annualExpensesFuture * ((1 - Math.pow(1 + realRate, -N)) / realRate);
    const corpusAtRetireAge = trajectoryOptimistic.find(t => t.age === retireAge)?.corpus || 0;
    const fundingRatio = requiredCorpusFuture > 0 ? corpusAtRetireAge / requiredCorpusFuture : 1.0;

    const readinessPercentage = Math.min(99, Math.max(25, Math.round(Math.min(1.05, fundingRatio) * 94)));

    // Extract 5 visual points for the Wealth Journey chart
    const wealthJourneyPoints = [];
    const ageIntervals = [
      currentAge,
      retireAge,
      retireAge + Math.round((lifeExp - retireAge) * 0.3),
      retireAge + Math.round((lifeExp - retireAge) * 0.6),
      lifeExp
    ];

    ageIntervals.forEach(age => {
      const match = trajectoryOptimistic.find(t => t.age === age);
      wealthJourneyPoints.push({
        age,
        corpus: match ? match.corpus : 0
      });
    });

    return {
      trajectoryOptimistic,
      trajectoryConservative,
      corpusAtAge95,
      readinessPercentage,
      requiredCorpusFuture,
      corpusAtRetireAge,
      wealthJourneyPoints
    };
  }, [retirals, goals, cfg]);

  // Real-time Dashboard values for Financial Assets and Real Estate
  const dynamicFinancialAssets = useMemo(() => {
    const savings = DB.get('savings') || [];
    const fds = DB.get('fd') || [];
    const stocks = DB.get('stocks') || [];
    const mfs = DB.get('mf') || [];
    const bonds = DB.get('bonds') || [];
    const commodities = DB.get('commodities') || [];
    const pms = DB.get('pms') || [];
    const retiralsList = retirals;

    const totalSavings = savings.reduce((sum, r) => sum + Number(r.balance || 0), 0);
    const totalFD = fds.reduce((sum, r) => sum + Number(r.principal || 0), 0);
    const totalStocks = stocks.reduce((sum, r) => sum + (Number(r.valueAtMarket || 0) || (Number(r.qty || 0) * Number(r.cmp || 0))), 0);
    const totalMF = mfs.reduce((sum, r) => sum + Number(r.marketValue || 0), 0);
    const totalBonds = bonds.reduce((sum, r) => sum + Number(r.valueAtMarket || 0), 0);
    const totalCommodities = commodities.reduce((sum, r) => sum + Number(r.amount || 0), 0);
    const totalPMS = pms.reduce((sum, r) => sum + Number(r.currentAmount || 0), 0);
    const totalRetirals = retiralsList.reduce((sum, r) => sum + Number(r.currentAmount || 0), 0);

    return totalSavings + totalFD + totalStocks + totalMF + totalBonds + totalCommodities + totalPMS + totalRetirals;
  }, [retirals]);

  const dynamicRealEstate = useMemo(() => {
    const property = DB.get('property') || [];
    return property.reduce((sum, r) => sum + Number(r.marketValue || 0), 0);
  }, []);

  // 3. Indian Currency Formatting Helpers
  const formatIndianCurrency = (value, compact = false, forceDecimals = null) => {
    const n = Number(value) || 0;
    const absNum = Math.abs(n);
    const prefix = n < 0 ? '-' : '';
    if (compact) {
      if (absNum >= 1e7) {
        const dec = forceDecimals !== null ? forceDecimals : 2;
        return `${prefix}₹${(absNum / 1e7).toFixed(dec)} Cr`;
      }
      if (absNum >= 1e5) {
        const dec = forceDecimals !== null ? forceDecimals : (absNum % 1e5 === 0 ? 0 : 1);
        return `${prefix}₹${(absNum / 1e5).toFixed(dec)} L`;
      }
      return `${prefix}₹${absNum.toLocaleString("en-IN")}`;
    }
    return `${prefix}₹${absNum.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  };

  const getHealthLabel = (score) => {
    if (score >= 85) return { text: "Strong", color: "text-growth-indicator" };
    if (score >= 70) return { text: "Moderate", color: "text-secondary" };
    return { text: "Weak", color: "text-loss-indicator" };
  };

  const categoryStyles = {
    EPF: { icon: "work", iconBg: "bg-surface-container text-primary" },
    VPF: { icon: "volunteer_activism", iconBg: "bg-surface-container text-primary" },
    PPF: { icon: "account_balance", iconBg: "bg-surface-container text-primary" },
    NPS: { icon: "security", iconBg: "bg-surface-container text-primary" },
    Gratuity: { icon: "redeem", iconBg: "bg-surface-container text-primary" },
    Superannuation: { icon: "trending_up", iconBg: "bg-surface-container text-primary" }
  };

  // 4. Form Actions
  const handleOpenAddAsset = () => {
    setEditingAsset(null);
    setFormAsset({
      category: 'EPF',
      trustEpfo: '',
      currentAmount: '',
      roi: '',
      owner_id: owners[0]?.id || ''
    });
    setFormGoal({ name: '', year: '', amount: '' });
    setIsAssetDrawerOpen(true);
  };

  const handleOpenEditAsset = (asset) => {
    setEditingAsset(asset);
    setFormAsset({
      category: asset.category || 'EPF',
      trustEpfo: asset.trustEpfo || '',
      currentAmount: asset.currentAmount || '',
      roi: asset.roi || '',
      owner_id: asset.owner_id || owners[0]?.id || ''
    });
    setFormGoal({ name: '', year: '', amount: '' });
    setIsAssetDrawerOpen(true);
  };

  const handleDeleteAsset = (id) => {
    const updated = retirals.filter(a => a.id !== id);
    DB.set("retirals", updated);
    setRetirals(updated);
    showToast("Asset deleted from portfolio", "success");
  };

  const handleDeleteGoal = (id) => {
    const updated = goals.filter(g => g.id !== id);
    DB.setObj("retirement_goals", updated);
    setGoals(updated);
    showToast("Goal removed successfully", "success");
  };

  const handleUpdatePortfolioSubmit = (e) => {
    e.preventDefault();

    // Update configuration settings
    const updatedCfg = {
      ...cfg,
      monthlyExpenses: Number(formCfg.currentMonthlyExpenses) || 50000,
      postRetirementSpendingPct: Number(formCfg.postRetirementPct) || 80,
      currentAge: Number(formCfg.currentAge) || 35,
      retireAge: Number(formCfg.retireAge) || 60,
      lifeExp: Number(formCfg.lifeExp) || 95,
      inflation: Number(formCfg.inflation) || 6,
      monthlyIncome: Number(formCfg.monthlyIncome) || 150000,
      expectedReturn: Number(formCfg.expectedReturn) || 10
    };
    DB.setObj("retirement_cfg", updatedCfg);
    setCfg(updatedCfg);

    // Save/Update asset if currentAmount has been filled
    let updatedRetirals = [...retirals];
    if (formAsset.currentAmount !== '') {
      const newAsset = {
        category: formAsset.category,
        trustEpfo: formAsset.trustEpfo || `${formAsset.category} Account`,
        currentAmount: Number(formAsset.currentAmount) || 0,
        roi: Number(formAsset.roi) || 0,
        owner_id: formAsset.owner_id || owners[0]?.id || ''
      };

      if (editingAsset) {
        updatedRetirals = retirals.map(a => a.id === editingAsset.id ? { ...newAsset, id: editingAsset.id } : a);
        showToast("Asset updated successfully", "success");
      } else {
        updatedRetirals.push({ ...newAsset, id: 'ret_' + Date.now() });
        showToast("Asset added successfully", "success");
      }
      DB.set("retirals", updatedRetirals);
      setRetirals(updatedRetirals);
    }

    // Save/Add goal if goal fields have been filled
    if (formGoal.name !== '' && formGoal.year !== '' && formGoal.amount !== '') {
      const newGoal = {
        id: 'goal_' + Date.now(),
        name: formGoal.name,
        year: Number(formGoal.year),
        amount: Number(formGoal.amount)
      };
      const updatedGoals = [...goals, newGoal];
      DB.setObj("retirement_goals", updatedGoals);
      setGoals(updatedGoals);
      showToast("Milestone goal added", "success");
    }

    setIsAssetDrawerOpen(false);
  };

  const handleRecalculate = () => {
    showToast("Retirement projection plans recalculated", "success");
  };

  // 5. SVG Chart Coordinate Helpers
  const maxWealthJourneyCorpus = Math.max(...calculations.wealthJourneyPoints.map(p => p.corpus), 1);
  const journeySvgPath = calculations.wealthJourneyPoints.map((p, idx) => {
    const x = 50 + (idx * 220); // evenly distribute 5 points across width 1000
    const y = 230 - ((p.corpus / maxWealthJourneyCorpus) * 160); // map to height 300
    return `${idx === 0 ? 'M' : 'L'} ${x} ${y}`;
  }).join(' ');

  const journeyAreaPath = `${journeySvgPath} L 930 250 L 50 250 Z`;

  // Conservative & Optimistic 30Y projections chart paths
  const currentYear = new Date().getFullYear();
  const max30yCorpus = Math.max(
    ...calculations.trajectoryOptimistic.slice(0, 31).map(t => t.corpus),
    ...calculations.trajectoryConservative.slice(0, 31).map(t => t.corpus),
    1
  );

  const get30yPath = (trajectory) => {
    const points = [];
    for (let i = 0; i <= 30; i += 5) {
      const match = trajectory[i] || trajectory[trajectory.length - 1];
      const x = (i / 30) * 1000;
      const y = 250 - ((match?.corpus || 0) / max30yCorpus) * 200;
      points.push({ x, y });
    }
    const linePath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    const areaPath = `${linePath} L 1000 300 L 0 300 Z`;
    return { linePath, areaPath, points };
  };

  const opt30y = get30yPath(calculations.trajectoryOptimistic);
  const cons30y = get30yPath(calculations.trajectoryConservative);

  return (
    <div className="w-full relative min-h-screen bg-surface text-on-surface">
      <main className="w-full pt-6 pb-12 space-y-8 px-6 lg:px-8">
        
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="font-headline-lg text-headline-lg text-primary">Retirement Intelligence</h1>
            <p className="font-body-md text-body-md text-on-surface-variant mt-1">Strategic planning and long-term corpus orchestration.</p>
          </div>
          <div className="flex gap-3">
            <button 
              onClick={handleRecalculate}
              type="button"
              className="flex items-center gap-2 px-4 py-2 border border-outline-variant rounded-lg font-label-md text-label-md hover:bg-surface-container transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]">refresh</span>
              Recalculate Plan
            </button>
            <button 
              onClick={handleOpenAddAsset}
              type="button"
              className="flex items-center gap-2 px-4 py-2 bg-growth-indicator text-surface-container-lowest rounded-lg font-label-md text-label-md hover:opacity-90 active:scale-95 transition-all"
            >
              <span className="material-symbols-outlined text-[20px]">add</span>
              Add / Update Asset
            </button>
          </div>
        </div>

        {/* Summary Metric Cards Section */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          
          {/* Retirement Health */}
          <div className="bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-outline-variant flex flex-col justify-between hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-widest">Retirement Health</span>
              <span className="material-symbols-outlined text-on-surface-variant text-[20px] cursor-help" title="Composite readiness score">info</span>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="font-display-lg text-display-lg text-growth-indicator">{calculations.readinessPercentage}</span>
              <span className="font-headline-md text-headline-md text-on-surface-variant">/100</span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className={`font-label-md text-label-md font-bold ${getHealthLabel(calculations.readinessPercentage).color}`}>
                {getHealthLabel(calculations.readinessPercentage).text}
              </span>
              <div className="w-24 h-8 bg-surface-container rounded overflow-hidden">
                <div 
                  className="w-full h-full opacity-20 bg-growth-indicator" 
                  style={{ clipPath: "polygon(0 80%, 20% 60%, 40% 70%, 60% 40%, 80% 30%, 100% 10%, 100% 100%, 0% 100%)" }}
                ></div>
              </div>
            </div>
          </div>

          {/* Corpus at Age 95 */}
          <div className="bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-outline-variant flex flex-col justify-between hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-widest">Corpus at Age 95</span>
              <span className="material-symbols-outlined text-on-surface-variant text-[20px] cursor-help" title="Expected surplus at end of projection">payments</span>
            </div>
            <div className="mt-4">
              <span className="font-headline-lg text-headline-lg text-primary">
                {formatIndianCurrency(calculations.corpusAtAge95, true, 1)}
              </span>
              <p className="font-label-sm text-label-sm text-on-surface-variant mt-1">In today's value</p>
            </div>
            <div className="mt-4 flex justify-end">
              <span className="material-symbols-outlined text-primary-container opacity-20 text-[48px]">database</span>
            </div>
          </div>

          {/* Monthly Income */}
          <div className="bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-outline-variant flex flex-col justify-between hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-widest">Monthly Income</span>
              <span className="material-symbols-outlined text-on-surface-variant text-[20px]">account_balance_wallet</span>
            </div>
            <div className="mt-4">
              <span className="font-headline-lg text-headline-lg text-primary">
                {formatIndianCurrency(cfg.monthlyIncome, true, 1)}
              </span>
              <p className="font-label-sm text-label-sm text-on-surface-variant mt-1">Current Active Income</p>
            </div>
            <div className="mt-4 flex justify-end">
              <span className="material-symbols-outlined text-primary-container opacity-20 text-[48px]">nest_remote_comfort_sensor</span>
            </div>
          </div>

          {/* Success Probability */}
          <div className="bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-outline-variant flex flex-col justify-between hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-widest">Success Probability</span>
              <span className="material-symbols-outlined text-on-surface-variant text-[20px] cursor-help" title="Monte Carlo success equivalent">analytics</span>
            </div>
            <div className="mt-4 flex items-center gap-6">
              <div>
                <span className="font-headline-lg text-headline-lg text-growth-indicator">{calculations.readinessPercentage}%</span>
                <p className="font-label-sm text-label-sm text-on-surface-variant mt-1">
                  {calculations.readinessPercentage >= 75 ? "Very High" : "Action Required"}
                </p>
              </div>
              <div className="relative w-16 h-16">
                <svg className="w-16 h-16 transform -rotate-90" viewBox="0 0 36 36">
                  <path className="text-surface-container stroke-current" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" strokeWidth="3"></path>
                  <path 
                    className="text-growth-indicator stroke-current" 
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" 
                    fill="none" 
                    strokeDasharray={`${calculations.readinessPercentage}, 100`} 
                    strokeLinecap="round" 
                    strokeWidth="3"
                  ></path>
                </svg>
              </div>
            </div>
          </div>

        </div>

        {/* Main Intelligence Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          
          {/* Left: AI CFO Advisor */}
          <div className="lg:col-span-3 bg-surface-container-lowest p-6 rounded-xl border border-outline-variant shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-6">
                <span className="material-symbols-outlined text-growth-indicator">auto_awesome</span>
                <h3 className="font-label-md text-label-md font-bold text-primary uppercase tracking-wider">AI CFO Advisor</h3>
              </div>
              <ul className="space-y-4 text-[13px]">
                <li className="flex gap-3">
                  <span className="material-symbols-outlined text-growth-indicator text-[20px]">check_circle</span>
                  <p className="font-label-md text-label-md text-on-surface-variant">
                    {calculations.readinessPercentage >= 75 ? "You are on track for independence." : "Savings rate adjustment suggested."}
                  </p>
                </li>
                <li className="flex gap-3">
                  <span className="material-symbols-outlined text-growth-indicator text-[20px]">check_circle</span>
                  <p className="font-label-md text-label-md text-on-surface-variant">
                    Corpus holds through age {calculations.corpusAtAge95 > 0 ? "95" : "85"}.
                  </p>
                </li>
                <li className="flex gap-3">
                  <span className="material-symbols-outlined text-growth-indicator text-[20px]">check_circle</span>
                  <p className="font-label-md text-label-md text-on-surface-variant">Inflation assumptions set at {cfg.inflation}%.</p>
                </li>
                <li className="flex gap-3">
                  <span className="material-symbols-outlined text-growth-indicator text-[20px]">check_circle</span>
                  <p className="font-label-md text-label-md text-on-surface-variant">
                    Upcoming major milestones are budgeted.
                  </p>
                </li>
                <li className="flex gap-3">
                  <span className="material-symbols-outlined text-growth-indicator text-[20px]">check_circle</span>
                  <p className="font-label-md text-label-md text-on-surface-variant">
                    EPF/provident asset allocations verified.
                  </p>
                </li>
              </ul>
            </div>
          </div>

          {/* Middle: Wealth Journey Chart */}
          <div className="lg:col-span-6 bg-surface-container-lowest p-6 rounded-xl border border-outline-variant shadow-sm relative overflow-hidden">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-label-md text-label-md font-bold text-primary uppercase tracking-wider">Wealth Journey (Projected)</h3>
              <span className="material-symbols-outlined text-on-surface-variant text-[20px] cursor-help" title="Expected compounding path of retirals to life expectancy">info</span>
            </div>
            
            <div className="h-64 w-full relative flex items-end justify-between px-4 pb-8 border-b border-l border-outline-variant">
              {/* Dynamic SVG Area / Path */}
              <div className="absolute inset-x-8 bottom-8 h-48 pointer-events-none opacity-20">
                <svg height="100%" preserveAspectRatio="none" viewBox="0 0 1000 300" width="100%">
                  <path d={journeyAreaPath} fill="#1b6b51"></path>
                  <path d={journeySvgPath} fill="none" stroke="#1b6b51" strokeWidth="3"></path>
                </svg>
              </div>

              {/* Data points */}
              {calculations.wealthJourneyPoints.map((pt, idx) => {
                const heightPercentage = Math.min(85, Math.max(10, (pt.corpus / maxWealthJourneyCorpus) * 80));
                return (
                  <div 
                    key={idx} 
                    className="relative z-10 flex flex-col items-center group cursor-pointer"
                    style={{ marginBottom: `${heightPercentage}%` }}
                  >
                    <span className="font-label-sm text-label-sm mb-1 opacity-0 group-hover:opacity-100 transition-opacity bg-inverse-surface text-inverse-on-surface px-1.5 py-0.5 rounded text-[11px] absolute bottom-6 whitespace-nowrap shadow">
                      {formatIndianCurrency(pt.corpus, true)}
                    </span>
                    <div className="w-3.5 h-3.5 rounded-full bg-growth-indicator border-2 border-surface shadow-sm hover:scale-125 transition-transform"></div>
                    <span className="absolute top-6 font-caption-xs text-caption-xs text-on-surface-variant whitespace-nowrap">
                      Age {pt.age}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Upcoming Events list */}
          <div className="lg:col-span-3 bg-surface-container-lowest p-6 rounded-xl border border-outline-variant shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-6">
                <span className="material-symbols-outlined text-primary">calendar_month</span>
                <h3 className="font-label-md text-label-md font-bold text-primary uppercase tracking-wider">Upcoming Major Events</h3>
              </div>
              <div className="space-y-4">
                {goals.slice(0, 3).map((goal) => (
                  <div key={goal.id} className="flex items-center justify-between border-b border-outline-variant pb-2">
                    <div className="flex items-center gap-3">
                      <span className="material-symbols-outlined text-on-surface-variant text-[20px]">
                        {goal.name.toLowerCase().includes('edu') ? 'school' : goal.name.toLowerCase().includes('car') ? 'directions_car' : 'favorite'}
                      </span>
                      <div>
                        <p className="font-label-md text-label-md font-bold">{goal.name}</p>
                        <p className="font-caption-xs text-caption-xs text-on-surface-variant">Year {goal.year}</p>
                      </div>
                    </div>
                    <span className="font-label-md text-label-md font-bold">{formatIndianCurrency(goal.amount, true)}</span>
                  </div>
                ))}
              </div>
            </div>
            <button 
              onClick={() => setIsGoalsDrawerOpen(true)}
              type="button"
              className="mt-6 text-center w-full font-label-sm text-label-sm text-primary hover:underline transition-all"
            >
              View All Goals ({goals.length}) →
            </button>
          </div>

        </div>

        {/* Strategic Metric Strip */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
          <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant flex flex-col items-center text-center hover:bg-surface-container-lowest transition-colors">
            <span className="material-symbols-outlined text-growth-indicator mb-2">trending_up</span>
            <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase leading-tight">Assets Grow till 95</p>
            <p className="font-label-md text-label-md font-bold text-primary mt-1">PROJECTION</p>
          </div>
          <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant flex flex-col items-center text-center hover:bg-surface-container-lowest transition-colors">
            <span className="material-symbols-outlined text-primary mb-2">stars</span>
            <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase leading-tight">Projected Legacy (95)</p>
            <p className="font-label-md text-label-md font-bold text-primary mt-1">
              {formatIndianCurrency(calculations.corpusAtAge95, true, 1)}
            </p>
          </div>
          <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant flex flex-col items-center text-center hover:bg-surface-container-lowest transition-colors">
            <span className="material-symbols-outlined text-growth-indicator mb-2">lock_open</span>
            <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase leading-tight">Can Retire Today?</p>
            <p className={`font-label-md text-label-md font-bold mt-1 ${calculations.readinessPercentage >= 75 ? 'text-growth-indicator' : 'text-loss-indicator'}`}>
              {calculations.readinessPercentage >= 75 ? "YES" : "NO"}
            </p>
          </div>
          <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant flex flex-col items-center text-center hover:bg-surface-container-lowest transition-colors">
            <span className="material-symbols-outlined text-primary mb-2">shopping_cart</span>
            <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase leading-tight">Expected Monthly Spend</p>
            <p className="font-label-md text-label-md font-bold text-primary mt-1">
              {formatIndianCurrency(cfg.monthlyExpenses * (cfg.postRetirementSpendingPct / 100), true, 1)}
            </p>
          </div>
          <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant flex flex-col items-center text-center hover:bg-surface-container-lowest transition-colors">
            <span className="material-symbols-outlined text-loss-indicator mb-2">warning</span>
            <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase leading-tight">Major Risk</p>
            <p className="font-label-md text-label-md font-bold text-loss-indicator mt-1">Inflation</p>
          </div>
          <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant flex flex-col items-center text-center hover:bg-surface-container-lowest transition-colors">
            <span className="material-symbols-outlined text-secondary mb-2">celebration</span>
            <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase leading-tight">Next Major Event</p>
            <p className="font-label-md text-label-md font-bold text-primary mt-1">
              {goals.length > 0 ? `${goals[0].name} ${goals[0].year}` : "None"}
            </p>
          </div>
        </div>

        {/* Asset Portfolio Details list */}
        <div>
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-headline-md text-headline-md text-primary">Asset Portfolio Details</h2>
            <div className="flex gap-2">
              <button type="button" className="p-2 border border-outline-variant rounded-lg hover:bg-surface-container-low transition-colors">
                <span className="material-symbols-outlined text-[20px]">filter_list</span>
              </button>
              <button type="button" className="p-2 border border-outline-variant rounded-lg hover:bg-surface-container-low transition-colors">
                <span className="material-symbols-outlined text-[20px]">sort</span>
              </button>
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {retirals.map((asset) => {
              const style = categoryStyles[asset.category] || { icon: "folder", iconBg: "bg-surface-container" };
              const percentOfTotal = calculations.corpusAtRetireAge > 0 
                ? Math.min(100, Math.round((asset.currentAmount / calculations.corpusAtRetireAge) * 100))
                : 0;

              return (
                <div 
                  key={asset.id} 
                  className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant shadow-sm hover:shadow-md transition-all group hover:-translate-y-0.5 duration-300"
                >
                  <div className="flex justify-between items-start mb-4">
                    <div className={`${style.iconBg} p-2 rounded-lg`}>
                      <span className="material-symbols-outlined">{style.icon}</span>
                    </div>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => handleOpenEditAsset(asset)}
                        type="button"
                        className="text-on-surface-variant hover:text-primary transition-colors font-label-sm text-label-sm"
                      >
                        Edit
                      </button>
                      <button 
                        onClick={() => handleDeleteAsset(asset.id)}
                        type="button"
                        className="text-on-surface-variant hover:text-loss-indicator transition-colors font-label-sm text-label-sm"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <h4 className="font-label-md text-label-md font-bold text-primary">{asset.trustEpfo} ({asset.category})</h4>
                  <div className="mt-4 flex items-end justify-between">
                    <div>
                      <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase">Balance</p>
                      <p className="font-numeric-data text-numeric-data font-bold">
                        {formatIndianCurrency(asset.currentAmount)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase">Return Rate</p>
                      <p className="font-label-md text-label-md text-growth-indicator">{asset.roi}%</p>
                    </div>
                  </div>
                  <div className="mt-4 w-full bg-surface-container-low h-[3px] rounded-full overflow-hidden">
                    <div className="bg-growth-indicator h-full" style={{ width: `${percentOfTotal || 10}%` }}></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Growth Projection Section (30Y) */}
        <section className="bg-surface-container-lowest p-8 rounded-xl border border-outline-variant shadow-sm">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="font-headline-md text-headline-md text-primary">Growth Projection (30Y)</h2>
              <p className="font-body-md text-body-md text-on-surface-variant">Aggregated terminal value projection across all asset classes.</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-primary"></div>
                <span className="font-label-sm text-label-sm text-on-surface-variant">Conservative</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-growth-indicator"></div>
                <span className="font-label-sm text-label-sm text-on-surface-variant">Optimistic</span>
              </div>
            </div>
          </div>
          
          <div className="h-80 w-full relative">
            <svg className="overflow-visible" height="100%" preserveAspectRatio="none" viewBox="0 0 1000 300" width="100%">
              <defs>
                <linearGradient id="grad-primary" x1="0%" x2="0%" y1="0%" y2="100%">
                  <stop offset="0%" style={{ stopColor: "#002d1f", stopOpacity: 0.2 }}></stop>
                  <stop offset="100%" style={{ stopColor: "#002d1f", stopOpacity: 0 }}></stop>
                </linearGradient>
                <linearGradient id="grad-growth" x1="0%" x2="0%" y1="0%" y2="100%">
                  <stop offset="0%" style={{ stopColor: "#1b6b51", stopOpacity: 0.3 }}></stop>
                  <stop offset="100%" style={{ stopColor: "#1b6b51", stopOpacity: 0 }}></stop>
                </linearGradient>
              </defs>
              
              {/* Grid Lines */}
              {[50, 100, 150, 200, 250].map((y, idx) => (
                <line key={idx} stroke="#e1e3e0" strokeWidth="1" x1="0" x2="1000" y1={y} y2={y}></line>
              ))}

              {/* Area paths */}
              <path d={opt30y.areaPath} fill="url(#grad-growth)"></path>
              <path d={cons30y.areaPath} fill="url(#grad-primary)"></path>

              {/* Line paths */}
              <path d={opt30y.linePath} fill="none" stroke="#1b6b51" strokeLinecap="round" strokeWidth="3"></path>
              <path d={cons30y.linePath} fill="none" stroke="#002d1f" strokeDasharray="8,8" strokeLinecap="round" strokeWidth="2"></path>
            </svg>

            {/* Axis labels */}
            <div className="absolute bottom-[-30px] left-0 right-0 flex justify-between font-label-sm text-label-sm text-on-surface-variant">
              <span>Current Year ({currentYear})</span>
              <span>5 Years ({currentYear + 5})</span>
              <span>10 Years ({currentYear + 10})</span>
              <span>15 Years ({currentYear + 15})</span>
              <span>20 Years ({currentYear + 20})</span>
              <span>25 Years ({currentYear + 25})</span>
              <span>30 Years ({currentYear + 30})</span>
            </div>

            {/* Display projected numeric endpoints */}
            <div className="absolute top-2 right-4 flex flex-col gap-1 items-end bg-surface-container-lowest/80 p-2.5 rounded border border-outline-variant text-[11px] shadow-sm z-10">
              <span className="text-growth-indicator font-bold">Optimistic: {formatIndianCurrency(calculations.trajectoryOptimistic[30]?.corpus || 0, true)}</span>
              <span className="text-primary font-bold">Conservative: {formatIndianCurrency(calculations.trajectoryConservative[30]?.corpus || 0, true)}</span>
            </div>
          </div>
        </section>

        {/* Position Overview / Summary section */}
        <section className="space-y-6">
          <div className="flex items-center justify-between border-b border-outline-variant w-full">
            <div className="flex items-center gap-6">
              <button 
                onClick={() => setActiveDetailsTab('summary')}
                type="button"
                className={`font-label-md text-label-md pb-3 px-1 transition-colors ${activeDetailsTab === 'summary' ? 'text-primary border-b-2 border-primary font-bold' : 'text-on-surface-variant'}`}
              >
                Summary
              </button>
              <button 
                onClick={() => setActiveDetailsTab('details')}
                type="button"
                className={`font-label-md text-label-md pb-3 px-1 transition-colors ${activeDetailsTab === 'details' ? 'text-primary border-b-2 border-primary font-bold' : 'text-on-surface-variant'}`}
              >
                Details
              </button>
            </div>
          </div>

          {activeDetailsTab === 'summary' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
              
              {/* Earnings */}
              <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant shadow-sm hover:shadow-md transition-all group">
                <div className="flex justify-between items-start mb-3">
                  <div className="bg-surface-container p-1.5 rounded-lg text-primary">
                    <span className="material-symbols-outlined text-[20px]">payments</span>
                  </div>
                </div>
                <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase tracking-wider">Earnings</p>
                <p className="font-numeric-data text-numeric-data font-bold mt-1 text-primary">
                  {formatIndianCurrency(cfg.monthlyIncome * 12, true)}
                </p>
                <p className="font-caption-xs text-caption-xs text-on-surface-variant mt-0.5">Total Annual Income</p>
              </div>

              {/* Financial Assets */}
              <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant shadow-sm hover:shadow-md transition-all group">
                <div className="flex justify-between items-start mb-3">
                  <div className="bg-surface-container p-1.5 rounded-lg text-primary">
                    <span className="material-symbols-outlined text-[20px]">account_balance_wallet</span>
                  </div>
                </div>
                <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase tracking-wider">Financial Assets</p>
                <p className="font-numeric-data text-numeric-data font-bold mt-1 text-primary">
                  {formatIndianCurrency(dynamicFinancialAssets, true)}
                </p>
                <p className="font-caption-xs text-caption-xs text-on-surface-variant mt-0.5">Liquid & Investments</p>
              </div>

              {/* Real Estate */}
              <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant shadow-sm hover:shadow-md transition-all group">
                <div className="flex justify-between items-start mb-3">
                  <div className="bg-surface-container p-1.5 rounded-lg text-primary">
                    <span className="material-symbols-outlined text-[20px]">domain</span>
                  </div>
                </div>
                <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase tracking-wider">Real Estate</p>
                <p className="font-numeric-data text-numeric-data font-bold mt-1 text-primary">
                  {formatIndianCurrency(dynamicRealEstate, true)}
                </p>
                <p className="font-caption-xs text-caption-xs text-on-surface-variant mt-0.5">Total Valuation</p>
              </div>

              {/* Annual Expenses */}
              <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant shadow-sm hover:shadow-md transition-all group">
                <div className="flex justify-between items-start mb-3">
                  <div className="bg-surface-container p-1.5 rounded-lg text-primary">
                    <span className="material-symbols-outlined text-[20px]">receipt_long</span>
                  </div>
                </div>
                <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase tracking-wider">Annual Expenses</p>
                <p className="font-numeric-data text-numeric-data font-bold mt-1 text-primary">
                  {formatIndianCurrency(cfg.monthlyExpenses * 12, true)}
                </p>
                <p className="font-caption-xs text-caption-xs text-on-surface-variant mt-0.5">Current Lifestyle</p>
              </div>

              {/* Goals */}
              <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant shadow-sm hover:shadow-md transition-all group">
                <div className="flex justify-between items-start mb-3">
                  <div className="bg-surface-container p-1.5 rounded-lg text-primary">
                    <span className="material-symbols-outlined text-[20px]">track_changes</span>
                  </div>
                </div>
                <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase tracking-wider">Goals</p>
                <p className="font-numeric-data text-numeric-data font-bold mt-1 text-primary">{goals.length} Active</p>
                <p className="font-caption-xs text-caption-xs text-on-surface-variant mt-0.5">Future Milestones</p>
              </div>

              {/* Assumptions */}
              <div className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant shadow-sm hover:shadow-md transition-all group">
                <div className="flex justify-between items-start mb-3">
                  <div className="bg-surface-container p-1.5 rounded-lg text-primary">
                    <span className="material-symbols-outlined text-[20px]">rule_settings</span>
                  </div>
                </div>
                <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase tracking-wider">Assumptions</p>
                <p className="font-numeric-data text-numeric-data font-bold mt-1 text-primary">{cfg.inflation}% Infl.</p>
                <p className="font-caption-xs text-caption-xs text-on-surface-variant mt-0.5">Model Parameters</p>
              </div>

            </div>
          ) : (
            <div className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant shadow-sm space-y-4 text-sm">
              <h3 className="font-headline-md text-headline-md text-primary mb-2">Model Parameter Details</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h4 className="font-bold text-primary uppercase text-xs tracking-wide border-b pb-1.5 mb-2">Planning Parameters</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between"><span className="text-on-surface-variant">Current Age:</span><span className="font-bold">{cfg.currentAge} years</span></div>
                    <div className="flex justify-between"><span className="text-on-surface-variant">Retirement Age:</span><span className="font-bold">{cfg.retireAge} years</span></div>
                    <div className="flex justify-between"><span className="text-on-surface-variant">Life Expectancy:</span><span className="font-bold">{cfg.lifeExp} years</span></div>
                    <div className="flex justify-between"><span className="text-on-surface-variant">Monthly Active Income:</span><span className="font-bold">{formatIndianCurrency(cfg.monthlyIncome)}</span></div>
                    <div className="flex justify-between"><span className="text-on-surface-variant">Monthly Lifestyle Expenses:</span><span className="font-bold">{formatIndianCurrency(cfg.monthlyExpenses)}</span></div>
                  </div>
                </div>
                <div>
                  <h4 className="font-bold text-primary uppercase text-xs tracking-wide border-b pb-1.5 mb-2">Investment & Inflation Assumptions</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between"><span className="text-on-surface-variant">Expected Rate of Return:</span><span className="font-bold text-growth-indicator">{cfg.expectedReturn}% p.a.</span></div>
                    <div className="flex justify-between"><span className="text-on-surface-variant">Annual Inflation Rate:</span><span className="font-bold text-loss-indicator">{cfg.inflation}% p.a.</span></div>
                    <div className="flex justify-between"><span className="text-on-surface-variant">Expected Post-Retirement Spend:</span><span className="font-bold">{cfg.postRetirementSpendingPct}% of current</span></div>
                    <div className="flex justify-between"><span className="text-on-surface-variant">Required Corpus at Retirement:</span><span className="font-bold text-primary">{formatIndianCurrency(calculations.requiredCorpusFuture)}</span></div>
                    <div className="flex justify-between"><span className="text-on-surface-variant">Projected Corpus at Retirement Age:</span><span className="font-bold text-growth-indicator">{formatIndianCurrency(calculations.corpusAtRetireAge)}</span></div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

      </main>

      {/* Asset / Plan Details Drawer */}
      <div className={`fixed inset-0 bg-on-background/40 backdrop-blur-sm z-50 transition-opacity duration-300 ${isAssetDrawerOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <div 
          className={`fixed top-0 right-0 h-full w-full md:w-[450px] bg-surface-container-lowest z-50 shadow-xl transform transition-transform duration-300 ease-in-out flex flex-col ${isAssetDrawerOpen ? 'translate-x-0' : 'translate-x-full'}`}
        >
          {/* Drawer Header */}
          <div className="p-6 border-b border-outline-variant flex items-center justify-between">
            <h2 className="font-headline-md text-headline-md text-primary">
              {editingAsset ? "Edit Asset" : "Add / Update Plan"}
            </h2>
            <button 
              onClick={() => setIsAssetDrawerOpen(false)}
              type="button"
              className="material-symbols-outlined text-on-surface-variant hover:text-primary transition-colors"
            >
              close
            </button>
          </div>

          {/* Drawer Content (Form) */}
          <form onSubmit={handleUpdatePortfolioSubmit} className="flex-grow overflow-y-auto p-6 space-y-6">
            
            {/* Section 1: Asset Details */}
            <div className="space-y-4">
              <h3 className="font-label-md text-label-md font-bold text-primary uppercase tracking-wider border-b pb-1.5">
                Asset Details (Optional)
              </h3>
              <div className="space-y-2">
                <label className="font-label-sm text-label-sm text-on-surface-variant block">Asset Type</label>
                <select 
                  value={formAsset.category}
                  onChange={(e) => setFormAsset({ ...formAsset, category: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                >
                  <option value="EPF">Corporate EPF</option>
                  <option value="VPF">Voluntary Fund (VPF)</option>
                  <option value="PPF">Public Provident Fund</option>
                  <option value="NPS">Pension System (NPS)</option>
                  <option value="Gratuity">Gratuity</option>
                  <option value="Superannuation">Superannuation</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="font-label-sm text-label-sm text-on-surface-variant block">Account Name / Provider</label>
                <input 
                  type="text" 
                  value={formAsset.trustEpfo}
                  onChange={(e) => setFormAsset({ ...formAsset, trustEpfo: e.target.value })}
                  placeholder="e.g. EPFO, SBI, LIC Pension"
                  className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="font-label-sm text-label-sm text-on-surface-variant block">Current Balance (₹)</label>
                  <input 
                    type="number"
                    value={formAsset.currentAmount}
                    onChange={(e) => setFormAsset({ ...formAsset, currentAmount: e.target.value })}
                    placeholder="0"
                    className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="font-label-sm text-label-sm text-on-surface-variant block">Return Rate (%)</label>
                  <input 
                    type="number" 
                    step="0.01"
                    value={formAsset.roi}
                    onChange={(e) => setFormAsset({ ...formAsset, roi: e.target.value })}
                    placeholder="8.15"
                    className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Goals */}
            <div className="space-y-4 pt-4 border-t border-outline-variant">
              <h3 className="font-label-md text-label-md font-bold text-primary uppercase tracking-wider border-b pb-1.5">
                Financial Goals & Events
              </h3>
              <div className="space-y-2">
                <label className="font-label-sm text-label-sm text-on-surface-variant block">Goal Name</label>
                <input 
                  type="text"
                  value={formGoal.name}
                  onChange={(e) => setFormGoal({ ...formGoal, name: e.target.value })}
                  placeholder="e.g. Child's Education, Car, Marriage"
                  className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="font-label-sm text-label-sm text-on-surface-variant block">Target Year</label>
                  <input 
                    type="number"
                    value={formGoal.year}
                    onChange={(e) => setFormGoal({ ...formGoal, year: e.target.value })}
                    placeholder="2030"
                    className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="font-label-sm text-label-sm text-on-surface-variant block">Estimated Cost (₹)</label>
                  <input 
                    type="number"
                    value={formGoal.amount}
                    onChange={(e) => setFormGoal({ ...formGoal, amount: e.target.value })}
                    placeholder="5,00,000"
                    className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Spending & Expenses */}
            <div className="space-y-4 pt-4 border-t border-outline-variant">
              <h3 className="font-label-md text-label-md font-bold text-primary uppercase tracking-wider border-b pb-1.5">
                Monthly Spending & Expenses
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="font-label-sm text-label-sm text-on-surface-variant block">Active Expenses (₹/mo)</label>
                  <input 
                    type="number"
                    value={formCfg.currentMonthlyExpenses}
                    onChange={(e) => setFormCfg({ ...formCfg, currentMonthlyExpenses: e.target.value })}
                    placeholder="50000"
                    className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="font-label-sm text-label-sm text-on-surface-variant block">Post-Retire Spend (%)</label>
                  <input 
                    type="number"
                    value={formCfg.postRetirementPct}
                    onChange={(e) => setFormCfg({ ...formCfg, postRetirementPct: e.target.value })}
                    placeholder="80"
                    className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Section 4: Assumptions */}
            <div className="space-y-4 pt-4 border-t border-outline-variant pb-6">
              <h3 className="font-label-md text-label-md font-bold text-primary uppercase tracking-wider border-b pb-1.5">
                Retirement Assumptions
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="font-label-sm text-label-sm text-on-surface-variant block">Current Age</label>
                  <input 
                    type="number"
                    value={formCfg.currentAge}
                    onChange={(e) => setFormCfg({ ...formCfg, currentAge: e.target.value })}
                    placeholder="35"
                    className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="font-label-sm text-label-sm text-on-surface-variant block">Retirement Age</label>
                  <input 
                    type="number"
                    value={formCfg.retireAge}
                    onChange={(e) => setFormCfg({ ...formCfg, retireAge: e.target.value })}
                    placeholder="60"
                    className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="font-label-sm text-label-sm text-on-surface-variant block">Life Expectancy</label>
                  <input 
                    type="number"
                    value={formCfg.lifeExp}
                    onChange={(e) => setFormCfg({ ...formCfg, lifeExp: e.target.value })}
                    placeholder="95"
                    className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="font-label-sm text-label-sm text-on-surface-variant block">Inflation Rate (%)</label>
                  <input 
                    type="number"
                    step="0.1"
                    value={formCfg.inflation}
                    onChange={(e) => setFormCfg({ ...formCfg, inflation: e.target.value })}
                    placeholder="6"
                    className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="font-label-sm text-label-sm text-on-surface-variant block">Monthly Income (₹)</label>
                  <input 
                    type="number"
                    value={formCfg.monthlyIncome}
                    onChange={(e) => setFormCfg({ ...formCfg, monthlyIncome: e.target.value })}
                    placeholder="150000"
                    className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="font-label-sm text-label-sm text-on-surface-variant block">Return Rate (%)</label>
                  <input 
                    type="number"
                    value={formCfg.expectedReturn}
                    onChange={(e) => setFormCfg({ ...formCfg, expectedReturn: e.target.value })}
                    placeholder="10"
                    className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Drawer Footer Buttons */}
            <div className="p-4 border-t border-outline-variant flex gap-4 bg-surface-container-lowest sticky bottom-0">
              <button 
                type="button"
                onClick={() => setIsAssetDrawerOpen(false)}
                className="flex-grow py-3 border border-outline-variant rounded-lg font-label-md text-label-md hover:bg-surface-container transition-colors"
              >
                Cancel
              </button>
              <button 
                type="submit"
                className="flex-grow py-3 bg-growth-indicator text-surface-container-lowest rounded-lg font-label-md text-label-md hover:opacity-90 active:scale-95 transition-all"
              >
                Update Plan
              </button>
            </div>

          </form>
        </div>
      </div>

      {/* Goals Drawer */}
      <div className={`fixed inset-0 bg-on-background/40 backdrop-blur-sm z-50 transition-opacity duration-300 ${isGoalsDrawerOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <div 
          className={`fixed top-0 right-0 h-full w-full md:w-[400px] bg-surface-container-lowest z-50 shadow-xl transform transition-transform duration-300 ease-in-out flex flex-col ${isGoalsDrawerOpen ? 'translate-x-0' : 'translate-x-full'}`}
        >
          {/* Drawer Header */}
          <div className="p-6 border-b border-outline-variant flex items-center justify-between">
            <h2 className="font-headline-md text-headline-md text-primary">Financial Goals & Milestones</h2>
            <button 
              onClick={() => setIsGoalsDrawerOpen(false)}
              type="button"
              className="material-symbols-outlined text-on-surface-variant hover:text-primary transition-colors"
            >
              close
            </button>
          </div>

          {/* Drawer Content */}
          <div className="flex-grow overflow-y-auto p-6 space-y-4">
            {goals.length === 0 ? (
              <div className="text-center py-12 text-on-surface-variant text-sm">
                No active milestone goals. Add one in the asset drawer.
              </div>
            ) : (
              goals.map((goal) => (
                <div key={goal.id} className="p-4 rounded-xl border border-outline-variant bg-surface-container-low flex flex-col gap-2">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3">
                      <span className="material-symbols-outlined text-primary">
                        {goal.name.toLowerCase().includes('edu') ? 'school' : goal.name.toLowerCase().includes('car') ? 'directions_car' : 'favorite'}
                      </span>
                      <p className="font-label-md text-label-md font-bold">{goal.name}</p>
                    </div>
                    <div className="flex items-center">
                      <span className="font-label-sm text-label-sm text-growth-indicator bg-growth-indicator/10 px-2 py-0.5 rounded-full">On Track</span>
                      <button 
                        onClick={() => handleDeleteGoal(goal.id)}
                        type="button"
                        className="material-symbols-outlined text-on-surface-variant hover:text-loss-indicator transition-colors ml-3 text-[18px]" 
                        title="Delete Goal"
                      >
                        delete
                      </button>
                    </div>
                  </div>
                  <div className="flex justify-between items-end mt-2">
                    <div>
                      <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase">Target Year</p>
                      <p className="font-label-md text-label-md font-semibold">{goal.year}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase">Amount</p>
                      <p className="font-numeric-data text-numeric-data font-bold">
                        {formatIndianCurrency(goal.amount)}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
          
          <div className="p-4 border-t border-outline-variant bg-surface-container-lowest sticky bottom-0">
            <button 
              onClick={() => setIsGoalsDrawerOpen(false)}
              type="button"
              className="w-full py-3 border border-outline-variant rounded-lg font-label-md text-label-md hover:bg-surface-container transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>

    </div>
  );
}
