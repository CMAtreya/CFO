// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Child Higher Education Financial Forecast & Planning Engine
// ═══════════════════════════════════════════════════════════════════════════════

import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { DB } from '../utils/db';
import { formatCurrencyLocalized, formatDateLocalized, getActiveRegionInfo } from '../utils/localeConfig';
import { getOwnerAge } from '../utils/financeEngines';
import { genId } from '../utils/formatters';
import { IndianNumberInput } from './SharedComponents';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

const EDUCATION_PRESETS_IN = [
  { id: 'in_eng', name: 'Indian Tech / Engineering (IIT/BITS/NIT)', cost: 2000000, tenureYears: 4 },
  { id: 'in_med', name: 'Indian Medical (MBBS / Specialization)', cost: 3500000, tenureYears: 5 },
  { id: 'in_mba', name: 'Indian Premier Management (IIM / Top MBA)', cost: 3000000, tenureYears: 2 },
  { id: 'us_ug', name: 'Overseas Bachelor’s (Global 4-Yr Degree in INR)', cost: 9000000, tenureYears: 4 },
  { id: 'us_ms', name: 'Overseas Master’s / MBA / STEM Graduate in INR', cost: 6500000, tenureYears: 2 },
  { id: 'custom', name: 'Custom Degree / Institution', cost: 2500000, tenureYears: 4 }
];

const EDUCATION_PRESETS_US = [
  { id: 'us_pub', name: 'US In-State Public University (4-Yr BS/BA)', cost: 110000, tenureYears: 4 },
  { id: 'us_priv', name: 'US Out-of-State / Private University (4-Yr)', cost: 240000, tenureYears: 4 },
  { id: 'us_ivy', name: 'US Ivy League / Elite University (4-Yr)', cost: 350000, tenureYears: 4 },
  { id: 'us_med', name: 'US Medical School (MD / Specialized)', cost: 280000, tenureYears: 4 },
  { id: 'us_grad', name: 'US Premier Graduate / STEM / MBA (2-Yr)', cost: 140000, tenureYears: 2 },
  { id: 'custom', name: 'Custom College / Institution', cost: 100000, tenureYears: 4 }
];

export default function KidsEducationForecastModal({
  isOpen,
  onClose,
  owners = [],
  initialOwnerId = null,
  showToast
}) {
  // Find children from owners list
  const children = useMemo(() => {
    const list = (owners || []).filter(o => 
      (o.relationship || '').toLowerCase().includes('child') ||
      (o.relationship || '').toLowerCase().includes('son') ||
      (o.relationship || '').toLowerCase().includes('daughter')
    );
    return list.length > 0 ? list : (owners || []);
  }, [owners]);

  const [selectedChildId, setSelectedChildId] = useState(() => {
    if (initialOwnerId) return initialOwnerId;
    return children[0]?.id || 'custom_child';
  });

  const selectedChild = useMemo(() => {
    return (owners || []).find(o => String(o.id) === String(selectedChildId)) || null;
  }, [owners, selectedChildId]);

  const [childName, setChildName] = useState(() => selectedChild?.name || 'Child');
  const [currentAge, setCurrentAge] = useState(() => {
    if (selectedChild) {
      return getOwnerAge(selectedChild, 6);
    }
    return 6;
  });

  const regionInfo = getActiveRegionInfo();
  const isUS = regionInfo.code === 'US';
  const currencySym = regionInfo.currencySymbol;
  const presets = isUS ? EDUCATION_PRESETS_US : EDUCATION_PRESETS_IN;

  const [targetCollegeAge, setTargetCollegeAge] = useState(18);
  const [selectedPreset, setSelectedPreset] = useState(() => (isUS ? 'us_pub' : 'in_eng'));
  const [courseTenure, setCourseTenure] = useState(4);

  const [yearlyCosts, setYearlyCosts] = useState(() => {
    const preset = presets[0];
    const perYear = Math.round(preset.cost / preset.tenureYears);
    return Array.from({ length: preset.tenureYears }, () => perYear);
  });

  const [currentCost, setCurrentCost] = useState(() => {
    const preset = presets[0];
    return preset.cost;
  });

  const [inflationRate, setInflationRate] = useState(() => (isUS ? 5 : 9)); // 5% US vs 9% Indian college inflation
  const [expectedReturnRate, setExpectedReturnRate] = useState(() => (isUS ? 9 : 12)); // 9% US S&P vs 12% Indian equity CAGR
  const [allocatedSavings, setAllocatedSavings] = useState(0);

  // Sync state if child selector changes
  useEffect(() => {
    if (initialOwnerId && isOpen) {
      setSelectedChildId(initialOwnerId);
    }
  }, [initialOwnerId, isOpen]);

  useEffect(() => {
    if (selectedChild) {
      setChildName(selectedChild.name || 'Child');
      const age = getOwnerAge(selectedChild, 6);
      setCurrentAge(age);

      // Check if an existing plan was previously saved for this child
      const existingPlans = DB.getObj('kids_education_plans', []) || [];
      const childPlan = existingPlans.find(p => p.childId === selectedChild.id);
      if (childPlan) {
        if (childPlan.targetCollegeAge) setTargetCollegeAge(childPlan.targetCollegeAge);
        if (childPlan.preset) setSelectedPreset(childPlan.preset);
        if (childPlan.courseTenure) setCourseTenure(childPlan.courseTenure);
        if (childPlan.currentCost) setCurrentCost(childPlan.currentCost);
        if (Array.isArray(childPlan.yearlyCosts) && childPlan.yearlyCosts.length > 0) {
          setYearlyCosts(childPlan.yearlyCosts);
        }
      }
    }
  }, [selectedChild]);

  // Handle Preset selection
  const handleSelectPreset = (presetId) => {
    setSelectedPreset(presetId);
    const p = presets.find(item => item.id === presetId);
    if (p) {
      setCourseTenure(p.tenureYears);
      const perYear = Math.round(p.cost / p.tenureYears);
      setYearlyCosts(Array.from({ length: p.tenureYears }, () => perYear));
      setCurrentCost(p.cost);
    }
  };

  // Handle direct edit to "Today's Cost (₹)" in the left panel
  const handleTodayCostChange = (val) => {
    setCurrentCost(val);
    const numVal = Number(val) || 0;
    const t = Math.max(1, courseTenure);
    const perYear = Math.round(numVal / t);
    setYearlyCosts(Array.from({ length: t }, () => perYear));
  };

  // Handle direct edit to individual year outflow under "Annual Outflow During College"
  // All years are summed up and given in Today's Cost!
  const handleYearlyCostChange = (index, val) => {
    setYearlyCosts(prev => {
      const next = [...prev];
      next[index] = val;
      const sum = next.reduce((acc, curr) => acc + (Number(curr) || 0), 0);
      setCurrentCost(sum);
      return next;
    });
  };

  // Distribute Today's Cost equally across all tenure years
  const handleDistributeEvenly = () => {
    const t = Math.max(1, courseTenure);
    const total = Number(currentCost) || 0;
    const perYear = Math.round(total / t);
    setYearlyCosts(Array.from({ length: t }, () => perYear));
  };

  // Change course duration (2, 3, 4, 5, 6 years)
  const handleTenureChange = (newTenure) => {
    const t = Math.max(1, Math.min(10, Number(newTenure) || 4));
    setCourseTenure(t);
    setYearlyCosts(prev => {
      const currentSum = prev.reduce((a, b) => a + (Number(b) || 0), 0) || (Number(currentCost) || 0);
      const perYr = Math.round(currentSum / t);
      const next = Array.from({ length: t }, (_, i) => (prev[i] !== undefined ? prev[i] : perYr));
      const sum = next.reduce((a, b) => a + (Number(b) || 0), 0);
      setCurrentCost(sum);
      return next;
    });
  };

  // Calculations
  const yearsRemaining = Math.max(0, targetCollegeAge - currentAge);
  const collegeStartYear = new Date().getFullYear() + yearsRemaining;

  const calculations = useMemo(() => {
    const inf = Number(inflationRate) / 100;
    const r = Number(expectedReturnRate) / 100;
    const nYears = Math.max(1, yearsRemaining);

    // Calculate disbursement schedule for each year based on that year's editable today cost
    const disbursements = [];
    let futureCost = 0;
    for (let i = 0; i < courseTenure; i++) {
      const year = collegeStartYear + i;
      const rawCost = yearlyCosts[i];
      const todayAmount = (rawCost !== undefined && rawCost !== '')
        ? Number(rawCost)
        : (courseTenure > 0 ? Math.round(Number(currentCost || 0) / courseTenure) : Number(currentCost || 0));
      // Inflate each year's disbursement to that specific college year (nYears + i years from today)
      const yrCost = todayAmount * Math.pow(1 + inf, nYears + i);
      futureCost += yrCost;
      disbursements.push({
        year,
        yearNumber: i + 1,
        todayAmount: Math.round(todayAmount),
        amount: Math.round(yrCost)
      });
    }

    // Future Value of Existing Dedicated Savings
    const futureExistingSavings = Number(allocatedSavings || 0) * Math.pow(1 + r, nYears);

    // Net Future Gap
    const netGap = Math.max(0, futureCost - futureExistingSavings);

    // Monthly SIP required to fund the gap
    let monthlySIP = 0;
    const months = nYears * 12;
    const monthlyRate = r / 12;

    if (months > 0 && netGap > 0) {
      if (monthlyRate > 0) {
        monthlySIP = (netGap * monthlyRate) / (Math.pow(1 + monthlyRate, months) - 1);
      } else {
        monthlySIP = netGap / months;
      }
    }

    // Lump Sum required today
    const lumpSumToday = netGap / Math.pow(1 + r, nYears);

    return {
      futureCost: Math.round(futureCost),
      futureExistingSavings: Math.round(futureExistingSavings),
      netGap: Math.round(netGap),
      monthlySIP: Math.round(monthlySIP),
      lumpSumToday: Math.round(lumpSumToday),
      disbursements
    };
  }, [currentCost, yearlyCosts, inflationRate, expectedReturnRate, yearsRemaining, allocatedSavings, courseTenure, collegeStartYear]);

  // Sync to Life Events / Retirement Plan
  const handleSaveToLifeEvents = async () => {
    try {
      const existingEvents = DB.getObj('life_events', []) || [];
      const newEvent = {
        id: genId(),
        name: `${childName}'s Higher Education`,
        category: 'school',
        year: collegeStartYear,
        amount: calculations.futureCost,
        cost_today: Number(currentCost || 0),
        inflation: Number(inflationRate) / 100,
        owner: childName,
        owner_id: selectedChildId || 'child_1',
        tenure: courseTenure,
        yearly_breakdown: calculations.disbursements,
        notes: `Education Forecast: ${EDUCATION_PRESETS.find(p => p.id === selectedPreset)?.name || 'Degree'} (Target Age ${targetCollegeAge})`
      };

      const updated = [...existingEvents, newEvent];
      await DB.setObj('life_events', updated);

      // Also persist to kids_education_plans
      const existingPlans = DB.getObj('kids_education_plans', []) || [];
      const updatedPlans = [
        ...existingPlans.filter(p => p.childId !== selectedChildId),
        {
          childId: selectedChildId,
          childName,
          currentAge,
          targetCollegeAge,
          collegeStartYear,
          preset: selectedPreset,
          courseTenure,
          yearlyCosts: yearlyCosts.map(c => Number(c) || 0),
          currentCost: Number(currentCost || 0),
          futureCost: calculations.futureCost,
          monthlySIP: calculations.monthlySIP,
          updatedAt: new Date().toISOString()
        }
      ];
      await DB.setObj('kids_education_plans', updatedPlans);

      window.dispatchEvent(new CustomEvent('mycfo:life-events-updated'));
      if (showToast) {
        showToast(`✅ ${childName}'s Higher Education milestone synced to Retirement & Life Plan!`, 'success');
      }
      onClose();
    } catch (err) {
      if (showToast) showToast('Failed to save education goal: ' + err.message, 'error');
    }
  };

  useModalScrollLock(isOpen);

  if (!isOpen) return null;

  const modalContent = (
    <div 
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 md:p-6 overflow-y-auto overscroll-contain"
      style={{
        zIndex: 9999,
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 31, 21, 0.72)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >

      {/* Main Glassmorphic Modal Dialog Container */}
      <div 
        className="relative w-full max-w-5xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#bec9c2]/40 overflow-hidden flex flex-col z-10 my-auto animate-fadeIn max-h-[92vh]"
        style={{ fontFamily: 'Inter, system-ui, sans-serif' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-[#bec9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#004532] text-[#b3efd4] flex items-center justify-center text-2xl shadow-sm shrink-0">
              🎓
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-[#e1f0da] text-[#004532] text-[10px] font-black uppercase tracking-wider border border-[#b3efd4]">
                  Financial Actuary
                </span>
                <span className="text-xs text-[#727974] font-medium hidden sm:inline">Higher Education & College Modeling</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-[#002d1f] m-0 tracking-tight">
                Kids Education Financial Forecast
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
            aria-label="Close"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-6 sm:p-8 overflow-y-auto flex-1 custom-scrollbar overscroll-contain">
          {/* Main 2-Column Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Left Column: Form Controls (6 cols) */}
          <div className="lg:col-span-6 space-y-4">
            
            {/* Child Selector */}
            <div className="bg-[#f8faf6] p-4 rounded-2xl border border-[#bec9c2]/30">
              <label className="block text-xs font-bold text-[#181c1a] mb-1.5">
                Select Family Member / Child
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={selectedChildId}
                  onChange={(e) => setSelectedChildId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-[#bec9c2] rounded-xl outline-none focus:border-[#004532]"
                >
                  {children.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.relationship || 'Child'} • Age {getOwnerAge(c, 6)})
                    </option>
                  ))}
                  <option value="custom_child">+ Other / Custom Child</option>
                </select>

                <input
                  type="text"
                  value={childName}
                  onChange={(e) => setChildName(e.target.value)}
                  placeholder="Child's Full Name"
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-[#bec9c2] rounded-xl outline-none focus:border-[#004532]"
                />
              </div>

              {/* Age Sliders */}
              <div className="grid grid-cols-2 gap-4 mt-3 pt-3 border-t border-[#bec9c2]/20">
                <div>
                  <div className="flex justify-between text-xs font-bold text-[#404944] mb-1">
                    <span>Current Age</span>
                    <span className="text-[#004532] font-black">{currentAge} Yrs</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="22"
                    value={currentAge}
                    onChange={(e) => setCurrentAge(Number(e.target.value))}
                    className="w-full accent-[#004532]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-bold text-[#404944] mb-1">
                    <span>College Start Age</span>
                    <span className="text-[#004532] font-black">{targetCollegeAge} Yrs</span>
                  </div>
                  <input
                    type="range"
                    min="15"
                    max="26"
                    value={targetCollegeAge}
                    onChange={(e) => setTargetCollegeAge(Number(e.target.value))}
                    className="w-full accent-[#004532]"
                  />
                </div>
              </div>
            </div>

            {/* Target Program Preset & Tenure */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#181c1a]">
                  Target Degree & Educational Benchmark
                </label>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[#727974] font-semibold text-[11px]">Duration:</span>
                  <select
                    value={courseTenure}
                    onChange={(e) => handleTenureChange(Number(e.target.value))}
                    className="px-2 py-0.5 text-xs font-bold bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-[#004532] outline-none cursor-pointer"
                  >
                    {[1, 2, 3, 4, 5, 6].map(yrs => (
                      <option key={yrs} value={yrs}>{yrs} {yrs === 1 ? 'Year' : 'Years'}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {presets.map(preset => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                      selectedPreset === preset.id
                        ? 'bg-[#004532] text-white border-[#004532] shadow-xs'
                        : 'bg-[#f8faf6] hover:bg-[#ecefeb] text-[#404944] border-[#bec9c2]/40'
                    }`}
                  >
                    <div className="text-[11px] font-bold line-clamp-1 leading-tight">
                      {preset.name}
                    </div>
                    <div className={`text-[10px] mt-1 font-semibold ${selectedPreset === preset.id ? 'text-[#b3efd4]' : 'text-[#727974]'}`}>
                      {formatCurrencyLocalized(preset.cost, true)} • {preset.tenureYears}y
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Cost, Inflation & Return Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-[#181c1a]">
                    Today's Cost ({currencySym})
                  </label>
                  <span className="text-[10px] text-[#004532] font-semibold">Total</span>
                </div>
                <IndianNumberInput
                  value={currentCost}
                  onChange={handleTodayCostChange}
                  className="w-full px-3 py-2 text-xs font-bold bg-[#f8faf6] border border-[#bec9c2] rounded-xl outline-none focus:border-[#004532]"
                />
                <span className="text-[10px] text-[#727974] mt-0.5 block">
                  Sum of all {courseTenure} college years
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#181c1a] mb-1">
                  Education Inflation (%)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.5"
                    value={inflationRate}
                    onChange={(e) => setInflationRate(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-bold bg-[#f8faf6] border border-[#bec9c2] rounded-xl outline-none focus:border-[#004532]"
                  />
                  <span className="text-xs font-bold text-[#727974]">%</span>
                </div>
                <span className="text-[10px] text-[#727974] mt-0.5 block">
                  Historic avg: 8–10%
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#181c1a] mb-1">
                  Expected Return (%)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.5"
                    value={expectedReturnRate}
                    onChange={(e) => setExpectedReturnRate(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-bold bg-[#f8faf6] border border-[#bec9c2] rounded-xl outline-none focus:border-[#004532]"
                  />
                  <span className="text-xs font-bold text-[#727974]">%</span>
                </div>
                <span className="text-[10px] text-[#727974] mt-0.5 block">
                  Portfolio CAGR
                </span>
              </div>
            </div>

            {/* Existing Savings Dedicated for Child */}
            <div>
              <label className="block text-xs font-bold text-[#181c1a] mb-1">
                Existing Savings / Child Education Fund ({currencySym})
              </label>
              <IndianNumberInput
                value={allocatedSavings}
                onChange={(val) => setAllocatedSavings(Math.max(0, Number(val) || 0))}
                placeholder="0"
                className="w-full px-3 py-2 text-xs font-bold bg-[#f8faf6] border border-[#bec9c2] rounded-xl outline-none focus:border-[#004532]"
              />
              <span className="text-[10px] text-[#727974] mt-0.5 block">
                {isUS ? `Any 529 college savings plans, custodial brokerage, or savings earmarked for ${childName}.` : `Any mutual funds, Sukanya Samriddhi, or fixed deposits already earmarked for ${childName}.`}
              </span>
            </div>

          </div>

          {/* Right Column: Actuarial Forecast Card (6 cols) */}
          <div className="lg:col-span-6 flex flex-col justify-between space-y-4">
            <div 
              className="rounded-3xl p-5 sm:p-6 text-white relative overflow-hidden shadow-lg space-y-4 flex-1 flex flex-col justify-between"
              style={{
                background: 'linear-gradient(135deg, #002d1f 0%, #004532 50%, #013829 100%)',
                border: '1px solid rgba(179, 239, 212, 0.15)'
              }}
            >
              {/* Target Horizon Header */}
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <span className="text-xs text-[#b3efd4] font-black uppercase tracking-wider">
                  Target Horizon
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-white text-[11px] font-bold border border-white/20">
                  {yearsRemaining} Years Left ({collegeStartYear})
                </span>
              </div>

              {/* Future Cost Hero Metric */}
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-[11px] text-white/70 font-semibold block">
                    Future Projected College Cost
                  </span>
                  <div className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-0.5">
                    {formatCurrencyLocalized(calculations.futureCost, false)}
                  </div>
                  <div className="text-[10px] text-[#b3efd4] mt-0.5">
                    Today's Total: {formatCurrencyLocalized(currentCost, true)} • Inflating @ {inflationRate}% p.a.
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[10px] text-white/60 block">Net Deficit to Fund</span>
                  <div className="text-sm sm:text-base font-extrabold text-[#ffd27d]">
                    {formatCurrencyLocalized(calculations.netGap, true)}
                  </div>
                </div>
              </div>

              {/* Monthly SIP Recommendation Box */}
              <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 space-y-1">
                <div className="flex justify-between items-center">
                  <span className="text-xs text-[#b3efd4] font-bold">Recommended Monthly SIP</span>
                  <span className="text-[10px] text-white/60">@ {expectedReturnRate}% CAGR</span>
                </div>
                <div className="text-xl sm:text-2xl font-black text-[#5ce1b6]">
                  {formatCurrencyLocalized(calculations.monthlySIP, false)} / mo
                </div>
                <div className="text-[10px] text-white/70">
                  Or one-time lump-sum today: {formatCurrencyLocalized(calculations.lumpSumToday, true)}
                </div>
              </div>

              {/* Editable Annual Outflow During College Section */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] text-white font-bold flex items-center gap-1.5">
                      <span>Annual Outflow During College</span>
                      <span className="text-[10px] text-[#b3efd4] font-medium">({collegeStartYear}–{collegeStartYear + courseTenure - 1})</span>
                    </div>
                    <div className="text-[10px] text-white/60">
                      Editable per year in today's cost. Sum directly updates Today's Cost.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleDistributeEvenly}
                    className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[#b3efd4] hover:text-white text-[10px] font-bold border border-white/20 cursor-pointer transition-all flex items-center gap-1 shadow-2xs"
                    title="Split total cost equally across all college years"
                  >
                    <span>⚡</span>
                    <span>Split Evenly</span>
                  </button>
                </div>

                {/* Yearly Outflows Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                  {calculations.disbursements.map((d, idx) => (
                    <div 
                      key={d.yearNumber} 
                      className="bg-black/25 hover:bg-black/35 transition-colors p-2.5 rounded-xl border border-white/10 flex flex-col justify-between gap-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-white/90">
                          {`Year ${d.yearNumber}`} <span className="text-white/50 text-[10px]">({d.year})</span>
                        </span>
                        <span className="text-[10px] font-semibold text-[#b3efd4]" title="Future inflation-adjusted payout">
                          Outflow: {formatCurrencyLocalized(d.amount, true)}
                        </span>
                      </div>

                      <div>
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-white/60">{`Today (${currencySym}):`}</span>
                          <IndianNumberInput
                            value={yearlyCosts[idx] !== undefined ? yearlyCosts[idx] : d.todayAmount}
                            onChange={(val) => handleYearlyCostChange(idx, val)}
                            placeholder="0"
                            className="w-full px-2 py-1 text-xs font-extrabold bg-black/40 text-white border border-white/20 rounded-lg outline-none focus:border-[#5ce1b6] focus:bg-black/60 text-right"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Live Sum Bar */}
                <div className="bg-white/10 rounded-xl px-3 py-2 flex items-center justify-between text-xs border border-white/15">
                  <div className="flex items-center gap-1 text-[11px] text-white/80">
                    <span>Sum of All Years (Today's Cost):</span>
                  </div>
                  <div className="font-black text-[#5ce1b6] text-xs sm:text-sm">
                    {formatCurrencyLocalized(currentCost, false)}
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={handleSaveToLifeEvents}
                className="flex-1 py-3 px-4 bg-[#004532] hover:bg-[#002d1f] text-white rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer border-none shadow-md transition-all"
              >
                <span>💾</span>
                <span>Save to Life Events & Plan</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="py-3 px-4 bg-[#f8faf6] hover:bg-[#ecefeb] text-[#404944] rounded-2xl text-xs font-bold cursor-pointer border border-[#bec9c2]/50 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

  return typeof document !== 'undefined' && document.body
    ? createPortal(modalContent, document.body)
    : modalContent;
}
