import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import ReactDOM, { createPortal } from 'react-dom';
import { useModalScrollLock } from '../hooks/useModalScrollLock';
import { DB } from '../utils/db';
import {
  formatINR,
  calculateInsuranceCoverage,
  calculateAgeFromDob,
  getOwnerAge,
  isSalaryIncomeSource,
  isOwnerRetired
} from '../utils/financeEngines';
import { IndianNumberInput } from './SharedComponents';
import KidsEducationForecastModal from './KidsEducationForecastModal';
import { formatCurrencyLocalized, getCurrencySymbol, formatDateLocalized, getRegionVariant } from '../utils/localeConfig';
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
  generateAICFOAdvisorInsights,
  runDeterministicEngine,
  generateAICFOAdvisorAnalysis,
  projectPortfolioYearByYear,
  buildWealthJourneyMilestones,
  getAssetClassBuckets,
  ASSET_CLASS_GROWTH_RATES,
  calculateAnnualExpenses,
  generateYearByYearSchedule
} from '../utils/retirementEngine';

const toTitleCase = (str) => {
  if (!str) return '';
  return String(str)
    .trim()
    .split(/\s+/)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
};

const getLifeEventIcon = (category, name = '') => {
  const cat = String(category || '').trim().toLowerCase();
  const nm = String(name || '').trim().toLowerCase();
  const combined = `${cat} ${nm}`;

  // Direct valid Material Symbol names passed as category
  if (['directions_car', 'school', 'home', 'favorite', 'flight', 'medical_services', 'business_center', 'celebration', 'flag'].includes(cat)) {
    return cat;
  }

  if (combined.includes('car') || combined.includes('vehicle') || combined.includes('mercedes') || combined.includes('bmw') || combined.includes('audi') || combined.includes('auto') || combined.includes('tesla') || combined.includes('bike') || combined.includes('motor')) return 'directions_car';
  if (combined.includes('school') || combined.includes('edu') || combined.includes('college') || combined.includes('child') || combined.includes('university') || combined.includes('mba') || combined.includes('fees') || combined.includes('tuition')) return 'school';
  if (combined.includes('home') || combined.includes('house') || combined.includes('prop') || combined.includes('real') || combined.includes('flat') || combined.includes('villa') || combined.includes('renov') || combined.includes('interior') || combined.includes('furnish')) return 'home';
  if (combined.includes('wed') || combined.includes('marry') || combined.includes('marriage') || combined.includes('ring') || combined.includes('anniversary')) return 'favorite';
  if (combined.includes('vacation') || combined.includes('travel') || combined.includes('trip') || combined.includes('flight') || combined.includes('tour') || combined.includes('euro') || combined.includes('holiday') || combined.includes('cruise')) return 'flight';
  if (combined.includes('health') || combined.includes('med') || combined.includes('hospital') || combined.includes('surgery') || combined.includes('wellness') || combined.includes('dental')) return 'medical_services';
  if (combined.includes('business') || combined.includes('startup') || combined.includes('venture') || combined.includes('office') || combined.includes('equip')) return 'business_center';
  if (combined.includes('jewel') || combined.includes('gold') || combined.includes('gift') || combined.includes('party')) return 'celebration';
  return 'flag';
};

function RetirementInfoTooltip({ title, content, formula, details }) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const buttonRef = useRef(null);
  const tooltipRef = useRef(null);
  const closeTimeoutRef = useRef(null);

  const updatePosition = useCallback(() => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const tooltipWidth = Math.min(320, window.innerWidth - 32);
    
    // Center horizontally relative to button, clamped safely within viewport
    const centerX = rect.left + rect.width / 2;
    let left = centerX - tooltipWidth / 2;
    if (left < 16) left = 16;
    if (left + tooltipWidth > window.innerWidth - 16) {
      left = window.innerWidth - tooltipWidth - 16;
    }

    // Determine vertical placement: place above if space >= 220px, else below
    const showAbove = rect.top >= 220;
    const top = showAbove ? undefined : rect.bottom + 8;
    const bottom = showAbove ? window.innerHeight - rect.top + 8 : undefined;
    const arrowLeft = Math.max(12, Math.min(tooltipWidth - 16, centerX - left));

    setCoords({
      left,
      top,
      bottom,
      width: tooltipWidth,
      showAbove,
      arrowLeft
    });
  }, []);

  const handleOpen = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    updatePosition();
    setIsOpen(true);
  };

  const handleClose = () => {
    closeTimeoutRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 150);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleScrollOrResize = () => {
      updatePosition();
    };

    const handleClickOutside = (e) => {
      if (
        buttonRef.current && !buttonRef.current.contains(e.target) &&
        tooltipRef.current && !tooltipRef.current.contains(e.target)
      ) {
        setIsOpen(false);
      }
    };

    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);

    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isOpen, updatePosition]);

  return (
    <div className="relative inline-flex items-center">
      <button
        ref={buttonRef}
        type="button"
        onMouseEnter={handleOpen}
        onMouseLeave={handleClose}
        onClick={(e) => {
          e.stopPropagation();
          if (isOpen) {
            setIsOpen(false);
          } else {
            handleOpen();
          }
        }}
        className="w-5 h-5 rounded-full flex items-center justify-center text-[#727974] hover:text-[#002d1f] hover:bg-[#e1f0da] focus:outline-none transition-colors cursor-pointer bg-transparent border-none p-0"
        aria-label={title || "Information"}
        title={title || "Hover for details"}
      >
        <span className="material-symbols-outlined text-[16px] select-none pointer-events-none">info</span>
      </button>

      {isOpen && coords && typeof document !== 'undefined' && ReactDOM.createPortal(
        <div 
          ref={tooltipRef}
          onMouseEnter={handleOpen}
          onMouseLeave={handleClose}
          style={{
            position: 'fixed',
            left: `${coords.left}px`,
            top: coords.top !== undefined ? `${coords.top}px` : 'auto',
            bottom: coords.bottom !== undefined ? `${coords.bottom}px` : 'auto',
            width: `${coords.width}px`,
            zIndex: 99999
          }}
          className="p-4 bg-[#002d1f] text-white rounded-xl shadow-2xl text-left border border-[#b3efd4]/30 animate-in fade-in zoom-in-95 pointer-events-auto backdrop-blur-md"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Triangular Arrow Indicator */}
          <div 
            style={{ left: `${coords.arrowLeft}px` }}
            className={`absolute w-0 h-0 border-x-[6px] border-x-transparent -translate-x-1/2 ${
              coords.showAbove 
                ? 'top-full border-t-[7px] border-t-[#002d1f]' 
                : 'bottom-full border-b-[7px] border-b-[#002d1f]'
            }`}
          />

          {title && (
            <div className="flex items-center gap-2 pb-2 mb-2 border-b border-[#b3efd4]/20">
              <span className="material-symbols-outlined text-[16px] text-[#b3efd4]">help</span>
              <h5 className="text-xs font-extrabold text-[#b3efd4] m-0 tracking-tight">{title}</h5>
            </div>
          )}
          <p className="text-[11px] text-[#ecefeb] leading-relaxed m-0 font-normal">{content}</p>
          
          {formula && (
            <div className="mt-2.5 p-2 bg-[#004532]/90 rounded-lg border border-[#b3efd4]/20 text-[10px] font-mono text-[#b3efd4]">
              <span className="font-sans font-bold text-white uppercase text-[9px] block mb-0.5 tracking-wider">Methodology:</span>
              {formula}
            </div>
          )}

          {details && (
            <div className="mt-2.5 text-[10px] text-[#c0c8c3] leading-snug space-y-0.5 border-t border-[#b3efd4]/10 pt-2">
              {details}
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}

export default function RetirementSection({ owners = [], showToast, onNavigateToSection, onNavigateToTab }) {
  const isUS = getRegionVariant() === 'US';
  const currencySymbol = getCurrencySymbol();
  const [tick, setTick] = useState(0);

  const primaryOwner = useMemo(() => {
    return owners.find(o => o.is_primary) || owners[0] || { name: 'Primary Member', age: 35, id: 'owner_1' };
  }, [owners]);

  const defaultUserAge = getOwnerAge(primaryOwner, 35);

  // Accurate Family Member Name & Profile Resolvers
  const getOwnerName = (ownerId, fallbackName) => {
    if (ownerId === 'shared' || ownerId === 'all') return 'Household / Shared';
    const found = (owners || []).find(o => String(o.id) === String(ownerId) || (o.name && o.name.toLowerCase() === String(fallbackName || '').toLowerCase()));
    if (found) return found.name;
    return fallbackName || primaryOwner?.name || 'Primary Member';
  };

  const getOwnerRelationship = (ownerId, fallbackName) => {
    if (ownerId === 'shared' || ownerId === 'all') return 'Household';
    const found = (owners || []).find(o => String(o.id) === String(ownerId) || (o.name && o.name.toLowerCase() === String(fallbackName || '').toLowerCase()));
    return found?.relationship || '';
  };

  const defaultAssumptions = useMemo(() => ({
    currentAge: defaultUserAge,
    retirementAge: 58,
    targetAge: 95,
    preRetirementRate: 0.11, // 11%
    postRetirementRate: 0.07, // 7%
    inflationRate: 0.06,      // 6%
    healthcareInflationRate: 0.08, // 8%
    safeWithdrawalRate: 0.04, // 4%
    recommendedSavingsRate: 0.20 // 20%
  }), [defaultUserAge]);

  // 1. Assumptions State (Persisted in SQLite/DB)
  const [assumptions, setAssumptions] = useState(() => {
    const saved = DB.getObj('retirement_assumptions', null);
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      return { ...defaultAssumptions, ...saved };
    }
    return defaultAssumptions;
  });

  const safeAssumptions = useMemo(() => ({
    ...defaultAssumptions,
    ...(assumptions && typeof assumptions === 'object' && !Array.isArray(assumptions) ? assumptions : {})
  }), [defaultAssumptions, assumptions]);

  // 2. Income Sources State (Persisted in SQLite/DB)
  const [incomeSources, setIncomeSources] = useState(() => {
    const saved = DB.getObj('income_sources', null);
    if (Array.isArray(saved) && saved.length > 0) return saved;

    const retirementAge = Number(safeAssumptions.retirementAge) || 58;
    // Dynamically derive from registered family members only if they have recorded income
    const derived = (owners || []).map((o, idx) => {
      const ownerAge = getOwnerAge(o, defaultUserAge);
      const isRetired = ownerAge >= retirementAge;
      const salary = isRetired ? 0 : Number(o.annualIncome || o.salary || o.income || 0);
      return {
        id: `inc_${o.id || idx + 1}`,
        name: idx === 0 ? 'Primary Annual Salary' : `${o.name}'s Annual Salary`,
        amount: salary,
        owner: o.name,
        owner_id: o.id
      };
    }).filter(s => s.amount > 0);

    if (derived.length > 0) return derived;
    return Array.isArray(saved) ? saved : [];
  });

  // 3. Expense Categories State (Persisted in SQLite/DB)
  const [expenseCategories, setExpenseCategories] = useState(() => {
    const saved = DB.getObj('expense_categories', null);
    if (Array.isArray(saved)) return saved;
    return [];
  });

  // 4. Life Events State (Persisted in SQLite/DB)
  const [lifeEvents, setLifeEvents] = useState(() => {
    const saved = DB.getObj('life_events', null);
    if (Array.isArray(saved)) return saved;
    return [];
  });

  // Synchronize with database changes across tabs and family profile edits
  useEffect(() => {
    const handleSync = () => {
      setTick(t => t + 1);
      const savedInc = DB.getObj('income_sources', null);
      if (Array.isArray(savedInc)) setIncomeSources(savedInc);
      const savedExp = DB.getObj('expense_categories', null);
      if (Array.isArray(savedExp)) setExpenseCategories(savedExp);
      const savedEvt = DB.getObj('life_events', null);
      if (Array.isArray(savedEvt)) setLifeEvents(savedEvt);
      const savedAssump = DB.getObj('retirement_assumptions', null);
      if (savedAssump && typeof savedAssump === 'object' && !Array.isArray(savedAssump)) {
        setAssumptions(savedAssump);
      }
    };

    window.addEventListener('mycfo:owners-updated', handleSync);
    window.addEventListener('mycfo:profile-photo-updated', handleSync);
    window.addEventListener('mycfo:assets-updated', handleSync);
    window.addEventListener('mycfo:insurance-updated', handleSync);
    window.addEventListener('mycfo:retirement-updated', handleSync);
    window.addEventListener('mycfo:retirement-assumptions-updated', handleSync);
    window.addEventListener('mycfo:commodities-updated', handleSync);
    window.addEventListener('mycfo:snapshots-updated', handleSync);

    return () => {
      window.removeEventListener('mycfo:owners-updated', handleSync);
      window.removeEventListener('mycfo:profile-photo-updated', handleSync);
      window.removeEventListener('mycfo:assets-updated', handleSync);
      window.removeEventListener('mycfo:insurance-updated', handleSync);
      window.removeEventListener('mycfo:retirement-updated', handleSync);
      window.removeEventListener('mycfo:retirement-assumptions-updated', handleSync);
      window.removeEventListener('mycfo:commodities-updated', handleSync);
      window.removeEventListener('mycfo:snapshots-updated', handleSync);
    };
  }, []);

  // Modals & Drawers State
  const [activeModal, setActiveModal] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [showExpenseGapPopup, setShowExpenseGapPopup] = useState(false);
  const [showKidsEduModal, setShowKidsEduModal] = useState(false);
  const [scheduleREMode, setScheduleREMode] = useState('appreciated'); // 'appreciated' (4% appreciation) or 'constant'
  const [scheduleUnit, setScheduleUnit] = useState('cr'); // 'cr', 'lakh', 'inr'

  // Modal background scroll lock & escape listener
  useModalScrollLock(Boolean(activeModal || showKidsEduModal));

  useEffect(() => {
    if (!activeModal && !showKidsEduModal) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setActiveModal(null);
        setShowKidsEduModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeModal, showKidsEduModal]);

  // Wealth Journey Interactive Hover Tooltip State
  const [hoveredWealthPoint, setHoveredWealthPoint] = useState(null);
  const [hoverCursorPos, setHoverCursorPos] = useState(null);
  const svgContainerRef = useRef(null);

  // Form States (String based for smooth input handling)
  const [formAssumption, setFormAssumption] = useState({
    currentAge: String(defaultUserAge),
    retirementAge: '58',
    targetAge: '95',
    preRetirementRate: '11',
    postRetirementRate: '7',
    inflationRate: '6',
    healthcareInflationRate: '8',
    safeWithdrawalRate: '4',
    recommendedSavingsRate: '20'
  });
  const [formIncome, setFormIncome] = useState({
    name: '',
    amount: '',
    owner: primaryOwner?.name || 'Primary Member',
    owner_id: primaryOwner?.id || 'owner_1'
  });
  const [formExpense, setFormExpense] = useState({
    name: '',
    monthlyAmount: '',
    owner: 'Household / Shared',
    owner_id: 'shared'
  });
  const [formEvent, setFormEvent] = useState({
    name: '',
    year: '',
    amount: '',
    category: 'school',
    owner: primaryOwner?.name || 'Primary Member',
    owner_id: primaryOwner?.id || 'owner_1'
  });

  // Sync Form Assumption whenever modal opens
  useEffect(() => {
    if (activeModal === 'assumptions') {
      setFormAssumption({
        currentAge: String(assumptions.currentAge ?? defaultUserAge),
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
  }, [assumptions, activeModal, defaultUserAge]);

  // 5. Live Portfolio Integrations directly from DB
  const liveCorpusData = useMemo(() => {
    return calculateCurrentCorpus(DB.get.bind(DB));
  }, [tick]);

  // Active Insurance Policies & Premium Outflows (Auto-synced from Insurance Page)
  const activeInsurancePolicies = useMemo(() => {
    return (DB.get('insurance') || []).filter(p => {
      const st = (p.status || '').toLowerCase();
      return st !== 'inactive' && st !== 'lapsed' && st !== 'expired';
    });
  }, [tick]);

  const liveInsuranceAnnualPremium = useMemo(() => {
    return activeInsurancePolicies.reduce((sum, p) => {
      const prem = Number(p.premium ?? p.premium_amount ?? p.annualPremium ?? p.annual_premium ?? p.premiumAmount ?? 0);
      return sum + prem;
    }, 0);
  }, [activeInsurancePolicies]);

  const liveInsuranceMonthlyPremium = useMemo(() => {
    return Math.round(liveInsuranceAnnualPremium / 12);
  }, [liveInsuranceAnnualPremium]);

  const customExpenseCategories = useMemo(() => {
    return expenseCategories.filter(c => c.id !== 'exp_insurance' && !String(c.name || '').toLowerCase().includes('insurance'));
  }, [expenseCategories]);

  const totalAnnualIncome = useMemo(() => {
    const retirementAge = Number(safeAssumptions.retirementAge) || 58;
    return incomeSources.reduce((sum, r) => {
      const isSalary = isSalaryIncomeSource(r);
      const owner = (owners || []).find(o => String(o.id) === String(r.owner_id)) || (r.owner ? (owners || []).find(o => o.name === r.owner) : null) || primaryOwner;
      const ownerAge = getOwnerAge(owner, Number(safeAssumptions.currentAge) || defaultUserAge);
      const isRetired = ownerAge >= retirementAge;
      if (isSalary && isRetired) {
        return sum; // Salary becomes 0 after retirement
      }
      return sum + Number(r.amount || 0);
    }, 0);
  }, [incomeSources, owners, safeAssumptions.currentAge, safeAssumptions.retirementAge, primaryOwner, defaultUserAge]);

  const totalAnnualExpenses = useMemo(() => {
    const manualTotal = customExpenseCategories.reduce((sum, r) => sum + (Number(r.monthlyAmount || 0) * 12), 0);
    return manualTotal + liveInsuranceAnnualPremium;
  }, [customExpenseCategories, liveInsuranceAnnualPremium]);

  const totalLifeEventCost = useMemo(() => {
    return lifeEvents.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  }, [lifeEvents]);

  // One-time Expense Gap Popup on entering Retirement page
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hasShown = sessionStorage.getItem('mycfo_seen_expense_gap_popup');
    if (!hasShown && totalAnnualExpenses > 0 && (liveInsuranceAnnualPremium / totalAnnualExpenses) > 0.5) {
      setShowExpenseGapPopup(true);
      sessionStorage.setItem('mycfo_seen_expense_gap_popup', 'true');
    }
  }, [totalAnnualExpenses, liveInsuranceAnnualPremium]);

  // Year-by-Year Full Cash Flow Schedule (Canonical Word-Doc & Spreadsheet Gold Standard)
  const yearByYearSchedule = useMemo(() => {
    return generateYearByYearSchedule({
      currentAge: Number(safeAssumptions.currentAge) || defaultUserAge,
      retirementAge: Number(safeAssumptions.retirementAge) || 58,
      targetAge: Number(safeAssumptions.targetAge) || 95,
      currentLiquid: liveCorpusData.financialAssets,
      realEstate: liveCorpusData.realEstate,
      annualEarnings: totalAnnualIncome,
      annualExpenses: totalAnnualExpenses,
      preRetirementRate: Number(safeAssumptions.preRetirementRate) || 0.11,
      postRetirementRate: Number(safeAssumptions.postRetirementRate) || 0.07,
      expenseInflation: Number(safeAssumptions.inflationRate) || 0.06,
      realEstateGrowth: 0.04,
      lifeEvents: lifeEvents
    });
  }, [safeAssumptions, defaultUserAge, liveCorpusData, totalAnnualIncome, totalAnnualExpenses, lifeEvents]);

  // 6. Comprehensive Standardized Calculations Engine
  const calculations = useMemo(() => {
    const currentAge = Number(safeAssumptions.currentAge) || defaultUserAge;
    const retirementAge = Number(safeAssumptions.retirementAge) || 58;
    const targetAge = Number(safeAssumptions.targetAge) || 95;
    const infRate = Number(safeAssumptions.inflationRate) || 0.06;
    const healthInfRate = Number(safeAssumptions.healthcareInflationRate) || 0.08;
    const swr = Number(safeAssumptions.safeWithdrawalRate) || 0.04;

    const monthlyIncome = totalAnnualIncome > 0 ? totalAnnualIncome / 12 : 0;
    const monthlyExpenses = totalAnnualExpenses > 0 ? totalAnnualExpenses / 12 : 0;
    const monthlySavingsRate = Math.max(0, monthlyIncome - monthlyExpenses);
    const annualSavingsToday = monthlySavingsRate * 12;

    const currentCorpus = liveCorpusData.totalCorpus;
    const yearsToRetirement = Math.max(0, retirementAge - currentAge);
    const monthlyExpenseAtRetirement = calculateInflationAdjustedExpenses(monthlyExpenses, infRate, yearsToRetirement);

    // STEP 3: Project year-by-year using independent asset-class growth, rate switching, & proportional multi-bucket drawdown
    const trajectory = projectPortfolioYearByYear({
      buckets: liveCorpusData.buckets,
      annualContributionToday: annualSavingsToday,
      annualExpenseToday: totalAnnualExpenses,
      inflationRate: infRate,
      healthcareInflationRate: healthInfRate,
      currentAge,
      retirementAge,
      targetAge,
      lifeEvents,
      preRetirementRate: safeAssumptions.preRetirementRate || 0.11,
      postRetirementRate: safeAssumptions.postRetirementRate || 0.07
    });

    const retirementPoint = trajectory.find(p => p.age === retirementAge) || trajectory[trajectory.length - 1];
    const corpusAtRetirement = retirementPoint?.corpus || currentCorpus;

    const targetPoint = trajectory.find(p => p.age === targetAge) || trajectory[trajectory.length - 1];
    const corpusAtAge95 = targetPoint?.corpus || 0;

    const { monthlyIncome: monthlyIncomeAtRetirement } = calculateSafeWithdrawalIncome(corpusAtRetirement, swr);

    // STEP 7: Inflation-adjusted equivalent in today's purchasing power
    const realMonthlyIncomeAtRetirement = Math.round(monthlyIncomeAtRetirement / Math.pow(1 + infRate, yearsToRetirement));

    const yearsInRetirement = Math.max(1, targetAge - retirementAge);
    const requiredCorpus = calculateRequiredRetirementCorpus(monthlyExpenseAtRetirement, safeAssumptions.postRetirementRate || 0.07, infRate, yearsInRetirement, swr);

    // Deterministic Financial Engine (Calculation Microservice)
    const deterministicEngineResult = runDeterministicEngine({
      current_age: safeAssumptions.currentAge,
      retirement_age: safeAssumptions.retirementAge,
      life_expectancy: safeAssumptions.targetAge,
      financial_assets: liveCorpusData.financialAssets,
      real_estate_assets: liveCorpusData.realEstate,
      annual_income: totalAnnualIncome,
      savings_rate: totalAnnualIncome > 0 ? (annualSavingsToday / totalAnnualIncome) : 0.20,
      annual_expenses: totalAnnualExpenses,
      pre_ret_return: safeAssumptions.preRetirementRate,
      post_ret_return: safeAssumptions.postRetirementRate,
      inflation: safeAssumptions.inflationRate,
      med_inflation: safeAssumptions.healthcareInflationRate,
      swr: safeAssumptions.safeWithdrawalRate,
      life_events: lifeEvents
    });

    // Milestone points directly extracted from Year-by-Year Schedule (Canonical Source of Truth)
    const retM = (yearByYearSchedule || []).find(r => r.age === retirementAge) || (yearByYearSchedule || [])[0];
    const termM = (yearByYearSchedule && yearByYearSchedule.length > 0) ? yearByYearSchedule[yearByYearSchedule.length - 1] : null;

    const canonicalPeakCorpus = (scheduleREMode === 'appreciated' ? retM?.totalNetWorthAppreciated : retM?.totalNetWorthConstant)
      ?? retM?.totalNetWorthAppreciated
      ?? deterministicEngineResult.peakCorpusAge45
      ?? corpusAtRetirement;

    const canonicalRequiredCorpus = deterministicEngineResult.targetRequiredCorpus || requiredCorpus;

    const canonicalResidualCorpus = (scheduleREMode === 'appreciated' ? termM?.totalNetWorthAppreciated : termM?.totalNetWorthConstant)
      ?? termM?.totalNetWorthAppreciated
      ?? deterministicEngineResult.residualCorpusAge75
      ?? corpusAtAge95;

    // SWR Monthly Pension based on liquid closing corpus at retirement
    const liquidAtRetirement = retM?.closingLiquid ?? canonicalPeakCorpus;
    const annualSafeDrawdown = Math.round(liquidAtRetirement * swr);
    const canonicalMonthlyPension = Math.round(annualSafeDrawdown / 12);
    const canonicalRealMonthlyPension = Math.round(canonicalMonthlyPension / Math.pow(1 + infRate, yearsToRetirement));

    const fundingRatio = canonicalRequiredCorpus > 0 ? canonicalPeakCorpus / canonicalRequiredCorpus : 1.0;
    const successProbability = deterministicEngineResult.monteCarloProbabilityPct ?? deterministicEngineResult.monte_carlo?.monte_carlo_success_pct ?? 91;

    // AI CFO Advisor Generative Analysis Layer
    const aiCfoAnalysis = generateAICFOAdvisorAnalysis(deterministicEngineResult);

    // Insurance Score Integration
    const insCoverage = calculateInsuranceCoverage(DB.get.bind(DB));
    const insuranceScore = insCoverage?.score || 80;

    // Standardized 8-Pillar Health Score
    const healthScoreResult = calculateRetirementHealthScore({
      monthlySavings: monthlySavingsRate,
      monthlyIncome,
      monthlyExpenses,
      liquidCash: liveCorpusData.liquidCash,
      totalAssets: liveCorpusData.totalCorpus,
      totalLiabilities: (DB.get('loans') || []).reduce((s, l) => s + Number(l.current_outstanding ?? l.outstanding ?? 0), 0),
      corpusAtRetirement: canonicalPeakCorpus,
      requiredCorpus: canonicalRequiredCorpus,
      insuranceScore,
      financialAssets: liveCorpusData.financialAssets,
      realEstate: liveCorpusData.realEstate
    });

    const canonicalHealthScore = deterministicEngineResult.healthScore || healthScoreResult.score;

    // STEP 4: Build wealth journey milestones evenly
    const keyMilestones = buildWealthJourneyMilestones(currentAge, retirementAge, targetAge);

    // Chart trajectory derived directly from Year-by-Year Schedule (100% matched to table & milestones)
    const chartTrajectory = (yearByYearSchedule && yearByYearSchedule.length > 0)
      ? yearByYearSchedule.map(r => {
          const netWorth = scheduleREMode === 'appreciated' ? r.totalNetWorthAppreciated : r.totalNetWorthConstant;
          const matchMilestone = (deterministicEngineResult.trajectoryMilestones || []).find(m => m.age === r.age) || {};
          return {
            ...r,
            ...matchMilestone,
            age: r.age,
            year: r.year,
            corpus: netWorth,
            phase: r.phase,
            closingLiquid: r.closingLiquid,
            realEstate: scheduleREMode === 'appreciated' ? r.realEstateAppreciated : r.realEstateConstant,
            annualExpense: r.livingExpense,
            savingsInflow: r.earnings,
            lifeEventsCost: r.lifeEventsCost,
            rateApplied: r.rateApplied,
            eventsNames: (r.matchingEvents || []).map(e => e.name || e.eventName || 'Life Milestone'),
            eventsDetails: r.matchingEvents || []
          };
        })
      : (deterministicEngineResult.trajectory && deterministicEngineResult.trajectory.length > 0 ? deterministicEngineResult.trajectory : trajectory);

    const wealthJourneyPoints = keyMilestones.map(age => {
      const match = chartTrajectory.find(p => p.age === age) || {
        year: new Date().getFullYear() + (age - currentAge),
        corpus: age === currentAge ? (scheduleREMode === 'appreciated' ? yearByYearSchedule?.[0]?.totalNetWorthAppreciated : yearByYearSchedule?.[0]?.totalNetWorthConstant) : (age === retirementAge ? canonicalPeakCorpus : (age === targetAge ? canonicalResidualCorpus : 0)),
        phase: age < retirementAge ? 'Accumulation' : 'Drawdown'
      };
      return {
        age,
        year: match.year,
        corpus: match.corpus,
        phase: match.phase || (age < retirementAge ? 'Accumulation' : (age === retirementAge ? 'Retirement' : 'Drawdown')),
        closingLiquid: match.closingLiquid,
        realEstate: match.realEstate
      };
    });

    // Dynamic SVG Curve Generation
    const chartWidth = 500;
    const chartHeight = 200;
    const padding = 20;
    const maxVal = Math.max(...chartTrajectory.map(p => p.corpus), 1000000);
    const minVal = 0;
    const range = maxVal - minVal;

    const svgPoints = chartTrajectory.map((p, idx) => {
      const x = padding + (idx / Math.max(1, chartTrajectory.length - 1)) * (chartWidth - padding * 2);
      const y = chartHeight - padding - ((p.corpus - minVal) / range) * (chartHeight - padding * 2.5);
      
      const phase = p.phase || (p.age < retirementAge ? 'Accumulation' : (p.age === retirementAge ? 'Retirement' : 'Drawdown'));
      const annualExpense = Number(p.annualExpense ?? 0);
      const savingsInflow = Number(p.savingsInflow ?? (phase === 'Accumulation' ? annualSavingsToday : 0));
      const lifeEventsCost = Number(p.lifeEventsCost ?? 0);
      const eventsNames = p.eventsNames || [];
      const eventsDetails = p.eventsDetails || [];
      const rateApplied = Number(p.rateApplied ?? (p.age >= retirementAge ? safeAssumptions.postRetirementRate : safeAssumptions.preRetirementRate));

      return {
        ...p,
        x,
        y,
        age: p.age,
        year: p.year,
        corpus: p.corpus,
        phase,
        isRetired: p.age >= retirementAge,
        annualExpense,
        monthlyExpense: Math.round(annualExpense / 12),
        savingsInflow,
        monthlySavings: Math.round(savingsInflow / 12),
        lifeEventsCost,
        closingLiquid: p.closingLiquid ?? 0,
        realEstate: p.realEstate ?? 0,
        eventsNames,
        eventsDetails,
        rateApplied
      };
    });

    const linePath = svgPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${svgPoints[svgPoints.length - 1].x.toFixed(1)} ${chartHeight - padding} L ${svgPoints[0].x.toFixed(1)} ${chartHeight - padding} Z`;

    const milestoneSvgDots = wealthJourneyPoints.map(m => {
      const match = svgPoints.find(p => p.age === m.age) || svgPoints[0];
      return {
        ...match,
        ...m,
        x: match.x,
        y: match.y
      };
    });

    const realEstatePct = liveCorpusData.totalCorpus > 0 ? Math.round((liveCorpusData.realEstate / liveCorpusData.totalCorpus) * 100) : 0;

    // AI CFO Advisor Dynamic Insights List
    const insights = generateAICFOAdvisorInsights({
      fundingRatio,
      corpusAtRetirement: canonicalPeakCorpus,
      requiredCorpus: canonicalRequiredCorpus,
      corpusAtAge95: canonicalResidualCorpus,
      targetAge,
      monthlySavings: monthlySavingsRate,
      realEstatePct,
      lifeEventsCount: lifeEvents.length,
      insuranceScore
    });

    // Persist canonical simulation results to DB in background
    try {
      DB.setObj('retirement_simulation_results', deterministicEngineResult);
    } catch (e) {
      // ignore
    }

    return {
      healthScore: canonicalHealthScore,
      healthBreakdown: healthScoreResult.breakdown,
      corpusAtRetirement: canonicalPeakCorpus,
      corpusAtAge95: canonicalResidualCorpus,
      monthlyIncomeAtRetirement: canonicalMonthlyPension,
      realMonthlyIncomeAtRetirement: canonicalRealMonthlyPension,
      successProbability,
      fundingRatio,
      requiredCorpus: canonicalRequiredCorpus,
      wealthJourneyPoints,
      svgPoints,
      linePath,
      areaPath,
      milestoneSvgDots,
      insights,
      deterministicEngineResult,
      aiCfoAnalysis,
      realEstatePct,
      monthlySavingsRate,
      totalAnnualIncome,
      totalAnnualExpenses,
      yearsToRetirement,
      currentAge,
      retirementAge,
      targetAge,
      totalAssets: liveCorpusData.totalCorpus,
      financialAssets: liveCorpusData.financialAssets,
      realEstate: liveCorpusData.realEstate,
      status: deterministicEngineResult.status || 'NEEDS_SETUP'
    };
  }, [
    safeAssumptions,
    defaultUserAge,
    totalAnnualIncome,
    totalAnnualExpenses,
    liveCorpusData,
    lifeEvents,
    activeInsurancePolicies,
    tick,
    yearByYearSchedule,
    scheduleREMode
  ]);

  // Schedule CSV Export Handler
  const handleExportScheduleCSV = () => {
    if (!yearByYearSchedule || yearByYearSchedule.length === 0) return;
    const curCode = isUS ? 'USD' : 'INR';
    const headers = [
      'Year',
      'Age',
      'Phase',
      `Opening Liquid (${curCode})`,
      `Earnings / Inflow (${curCode})`,
      `Living Expenses (${curCode})`,
      `Investment Return (${curCode})`,
      `Life Events (${curCode})`,
      `Closing Liquid (${curCode})`,
      `Real Estate Constant (${curCode})`,
      `Real Estate Appreciated 4pct (${curCode})`,
      `Total Net Worth Constant (${curCode})`,
      `Total Net Worth Appreciated (${curCode})`
    ];
    const csvRows = [headers.join(',')];
    yearByYearSchedule.forEach(r => {
      csvRows.push([
        r.year,
        r.age,
        r.phase,
        r.openingLiquid,
        r.earnings,
        r.livingExpense,
        r.investmentReturn,
        r.lifeEventsCost,
        r.closingLiquid,
        r.realEstateConstant,
        r.realEstateAppreciated,
        r.totalNetWorthConstant,
        r.totalNetWorthAppreciated
      ].join(','));
    });
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `MyCFO_Retirement_Schedule_${new Date().getFullYear()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (showToast) showToast("Cash flow projection schedule exported to CSV", "success");
  };

  // Wealth Journey Interactive Hover Tooltip Handlers
  const handleSvgMouseMove = useCallback((e) => {
    if (!svgContainerRef.current || !calculations?.svgPoints || calculations.svgPoints.length === 0) return;
    const rect = svgContainerRef.current.getBoundingClientRect();
    const mouseX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const mouseY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    const svgWidth = rect.width;

    // Convert pixel mouseX to SVG viewBox 0-500 x coordinate
    const viewBoxX = (mouseX / Math.max(1, svgWidth)) * 500;
    
    // Find nearest svg point along x axis
    let closest = calculations.svgPoints[0];
    let minDiff = Math.abs(calculations.svgPoints[0].x - viewBoxX);
    
    for (let i = 1; i < calculations.svgPoints.length; i++) {
      const diff = Math.abs(calculations.svgPoints[i].x - viewBoxX);
      if (diff < minDiff) {
        minDiff = diff;
        closest = calculations.svgPoints[i];
      }
    }

    setHoveredWealthPoint(closest);
    setHoverCursorPos({
      x: closest.x,
      y: closest.y,
      pixelX: mouseX,
      pixelY: mouseY,
      containerWidth: rect.width,
      containerHeight: rect.height
    });
  }, [calculations?.svgPoints]);

  const handleSvgMouseLeave = useCallback(() => {
    setHoveredWealthPoint(null);
    setHoverCursorPos(null);
  }, []);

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
      safeWithdrawalRate: Number(assumptions.safeWithdrawalRate) || 0.04,
      recommendedSavingsRate: Number(assumptions.recommendedSavingsRate) || 0.20,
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
  const handleSaveIncome = async (e) => {
    e.preventDefault();
    if (!formIncome.name || !formIncome.amount) return;
    const cleanNum = (val) => {
      if (typeof val === 'number') return val;
      if (!val) return 0;
      return Number(String(val).replace(/,/g, '').trim()) || 0;
    };
    const selectedOwner = (owners || []).find(o => String(o.id) === String(formIncome.owner_id)) || primaryOwner;
    const resolvedOwnerName = selectedOwner?.name || formIncome.owner || primaryOwner?.name || 'Primary Member';
    const resolvedOwnerId = selectedOwner?.id || formIncome.owner_id || primaryOwner?.id || 'owner_1';

    let updated = [...incomeSources];
    if (editingItem) {
      updated = updated.map(item => item.id === editingItem.id ? {
        ...item,
        name: formIncome.name.trim(),
        amount: cleanNum(formIncome.amount),
        owner: resolvedOwnerName,
        owner_id: resolvedOwnerId
      } : item);
    } else {
      updated.push({
        id: `inc_${Date.now()}`,
        name: formIncome.name.trim(),
        amount: cleanNum(formIncome.amount),
        owner: resolvedOwnerName,
        owner_id: resolvedOwnerId
      });
    }
    await DB.setObj('income_sources', updated);
    setIncomeSources(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:retirement-updated', { detail: updated }));
    }
    handleCancelEditIncome();
    setActiveModal(null);
    if (showToast) showToast("Income sources saved to backend database", "success");
  };

  const handleStartEditIncome = (inc) => {
    setEditingItem(inc);
    setFormIncome({
      name: inc.name,
      amount: String(inc.amount),
      owner: inc.owner || primaryOwner?.name || 'Primary Member',
      owner_id: inc.owner_id || primaryOwner?.id || 'owner_1'
    });
  };

  const handleCancelEditIncome = () => {
    setEditingItem(null);
    setFormIncome({
      name: '',
      amount: '',
      owner: primaryOwner?.name || 'Primary Member',
      owner_id: primaryOwner?.id || 'owner_1'
    });
  };

  const handleDeleteIncome = async (id) => {
    if (editingItem && editingItem.id === id) {
      handleCancelEditIncome();
    }
    const updated = incomeSources.filter(item => item.id !== id);
    await DB.setObj('income_sources', updated);
    setIncomeSources(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:retirement-updated', { detail: updated }));
    }
    if (showToast) showToast("Income source deleted", "success");
  };

  // Save Expense Handler
  const handleSaveExpense = async (e) => {
    e.preventDefault();
    if (!formExpense.name || !formExpense.monthlyAmount) return;
    const cleanNum = (val) => {
      if (typeof val === 'number') return val;
      if (!val) return 0;
      return Number(String(val).replace(/,/g, '').trim()) || 0;
    };
    const selectedOwner = (owners || []).find(o => String(o.id) === String(formExpense.owner_id));
    const resolvedOwnerName = formExpense.owner_id === 'shared' ? 'Household / Shared' : (selectedOwner?.name || formExpense.owner || 'Household');
    const resolvedOwnerId = formExpense.owner_id || 'shared';

    let updated = [...expenseCategories];
    if (editingItem) {
      updated = updated.map(item => item.id === editingItem.id ? {
        ...item,
        name: formExpense.name.trim(),
        monthlyAmount: cleanNum(formExpense.monthlyAmount),
        owner: resolvedOwnerName,
        owner_id: resolvedOwnerId
      } : item);
    } else {
      updated.push({
        id: `exp_${Date.now()}`,
        name: formExpense.name.trim(),
        monthlyAmount: cleanNum(formExpense.monthlyAmount),
        owner: resolvedOwnerName,
        owner_id: resolvedOwnerId
      });
    }
    await DB.setObj('expense_categories', updated);
    setExpenseCategories(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:retirement-updated', { detail: updated }));
    }
    handleCancelEditExpense();
    setActiveModal(null);
    if (showToast) showToast("Expenses saved to backend database", "success");
  };

  const handleStartEditExpense = (exp) => {
    setEditingItem(exp);
    setFormExpense({
      name: exp.name,
      monthlyAmount: String(exp.monthlyAmount),
      owner: exp.owner || 'Household / Shared',
      owner_id: exp.owner_id || 'shared'
    });
  };

  const handleCancelEditExpense = () => {
    setEditingItem(null);
    setFormExpense({
      name: '',
      monthlyAmount: '',
      owner: 'Household / Shared',
      owner_id: 'shared'
    });
  };

  const handleDeleteExpense = async (id) => {
    if (editingItem && editingItem.id === id) {
      handleCancelEditExpense();
    }
    const updated = expenseCategories.filter(item => item.id !== id);
    await DB.setObj('expense_categories', updated);
    setExpenseCategories(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:retirement-updated', { detail: updated }));
    }
    if (showToast) showToast("Expense category deleted", "success");
  };

  // Save Life Event Handler
  const handleSaveLifeEvent = async (e) => {
    e.preventDefault();
    if (!formEvent.name || !formEvent.amount || !formEvent.year) return;
    const cleanNum = (val) => {
      if (typeof val === 'number') return val;
      if (!val) return 0;
      return Number(String(val).replace(/,/g, '').trim()) || 0;
    };
    const selectedOwner = (owners || []).find(o => String(o.id) === String(formEvent.owner_id));
    const resolvedOwnerName = formEvent.owner_id === 'shared' ? 'All Family' : (selectedOwner?.name || formEvent.owner || primaryOwner?.name || 'Primary Member');
    const resolvedOwnerId = formEvent.owner_id || primaryOwner?.id || 'owner_1';

    let updated = [...lifeEvents];
    if (editingItem) {
      updated = updated.map(item => item.id === editingItem.id ? {
        ...item,
        name: formEvent.name.trim(),
        year: Number(formEvent.year),
        amount: cleanNum(formEvent.amount),
        category: formEvent.category,
        owner: resolvedOwnerName,
        owner_id: resolvedOwnerId
      } : item);
    } else {
      updated.push({
        id: `evt_${Date.now()}`,
        name: formEvent.name.trim(),
        year: Number(formEvent.year),
        amount: cleanNum(formEvent.amount),
        category: formEvent.category,
        owner: resolvedOwnerName,
        owner_id: resolvedOwnerId
      });
    }
    await DB.setObj('life_events', updated);
    setLifeEvents(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:retirement-updated', { detail: updated }));
    }
    handleCancelEditLifeEvent();
    setActiveModal(null);
    if (showToast) showToast("Life event saved and synchronized with retirement plan", "success");
  };

  const handleStartEditLifeEvent = (evt) => {
    setEditingItem(evt);
    setFormEvent({
      name: evt.name || evt.eventName || '',
      year: String(evt.year || evt.target_year || ''),
      amount: String(evt.amount || evt.estimated_cost || ''),
      category: evt.category || 'school',
      owner: evt.owner || primaryOwner?.name || 'Primary Member',
      owner_id: evt.owner_id || primaryOwner?.id || 'owner_1'
    });
  };

  const handleCancelEditLifeEvent = () => {
    setEditingItem(null);
    setFormEvent({
      name: '',
      year: '',
      amount: '',
      category: 'school',
      owner: primaryOwner?.name || 'Primary Member',
      owner_id: primaryOwner?.id || 'owner_1'
    });
  };

  const handleDeleteLifeEvent = async (id) => {
    if (editingItem && editingItem.id === id) {
      handleCancelEditLifeEvent();
    }
    const updated = lifeEvents.filter(item => item.id !== id);
    await DB.setObj('life_events', updated);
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
        <header className="mb-8 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="max-w-xl">
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Retirement Intelligence</h1>
              <RetirementInfoTooltip
                title="Retirement Intelligence Engine"
                content="Live multi-bucket actuarial simulation modeling pre-retirement wealth accumulation and post-retirement longevity drawdown."
                formula="Multi-Asset Class Growth (Equity 12%, Debt 7%, Gold 8%, Real Estate 4%, Retirals 8%) + Proportional Drawdown"
                position="bottom-left"
              />
            </div>
            <p className="text-sm text-[#404944] mt-1">
              Live AI CFO planning engine — track growth trajectories, drawdown sustainability, life events, and health score.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 w-full xl:w-auto shrink-0">
            <button 
              type="button"
              onClick={() => setShowKidsEduModal(true)}
              className="w-full sm:w-[205px] h-10 px-3.5 flex items-center justify-center gap-2 border border-emerald-600/40 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 rounded-lg font-bold text-xs transition-all active:scale-[0.98] cursor-pointer shadow-2xs whitespace-nowrap"
              title="Child Higher Education Financial Forecast & Monthly SIP Calculator"
            >
              <span className="material-symbols-outlined text-[18px] text-emerald-700 shrink-0">school</span>
              <span>Kids Education Forecast</span>
            </button>

            <button 
              type="button"
              onClick={() => setActiveModal('schedule')}
              className="w-full sm:w-[205px] h-10 px-3.5 flex items-center justify-center gap-2 border border-[#1b6b51]/40 bg-[#e1f0da]/60 text-[#002d1f] hover:bg-[#e1f0da] rounded-lg font-bold text-xs transition-all active:scale-[0.98] cursor-pointer shadow-2xs whitespace-nowrap"
              title="View Full Year-by-Year Cash Flow Projection Table"
            >
              <span className="material-symbols-outlined text-[18px] text-[#1b6b51] shrink-0">calendar_view_month</span>
              <span>Year-by-Year Schedule</span>
            </button>

            <button 
              type="button"
              onClick={handleRecalculatePlan}
              className="w-full sm:w-[205px] h-10 px-3.5 flex items-center justify-center gap-2 border border-[#bec9c2] bg-white text-primary hover:bg-[#f1f4f0] rounded-lg font-bold text-xs transition-all active:scale-[0.98] cursor-pointer shadow-2xs whitespace-nowrap"
              title="Recalculate Retirement Plan with latest portfolio returns"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0">sync</span>
              <span>Recalculate Plan</span>
            </button>

            <button 
              type="button"
              onClick={() => setActiveModal('assumptions')}
              className="w-full sm:w-[205px] h-10 px-3.5 flex items-center justify-center gap-2 border border-transparent bg-[#1b6b51] text-white hover:bg-[#14533e] rounded-lg font-bold text-xs transition-all active:scale-[0.98] cursor-pointer shadow-xs whitespace-nowrap"
              title="Configure retirement age, life expectancy, inflation and return assumptions"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0">tune</span>
              <span>Retirement Plan Settings</span>
            </button>
          </div>
        </header>

        {/* Negative Operating Cashflow Alert */}
        {totalAnnualIncome > 0 && totalAnnualExpenses > totalAnnualIncome && (
          <div className="mb-6 p-4 bg-rose-50 border border-rose-300 rounded-xl flex items-start gap-3 text-rose-900 shadow-2xs">
            <span className="material-symbols-outlined text-rose-600 text-xl mt-0.5">warning</span>
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-rose-700 m-0">Negative Operating Cashflow Detected</h4>
              <p className="text-xs font-semibold text-rose-800 mt-1 mb-0 leading-relaxed">
                Annual expenses ({formatINR(totalAnnualExpenses, true)}/yr) exceed total earnings ({formatINR(totalAnnualIncome, true)}/yr). Your current savings rate is 0%. Please review income and expense frequencies.
              </p>
            </div>
          </div>
        )}

        {/* ─── TOP KPI GRID (4 Cards) ────────────────────────────────────────── */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          
          {/* KPI 1: Retirement Health (Standardized 8-Pillar Score) */}
          <div className="bg-white p-5 rounded-xl border border-[#bfc9c2]/30 shadow-xs flex flex-col justify-between relative overflow-hidden h-[135px]">
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-[#404944] tracking-widest uppercase">RETIREMENT HEALTH</span>
              <RetirementInfoTooltip
                title="8-Pillar Retirement Health Score"
                content="Comprehensive composite score rating your retirement preparedness and financial independence readiness out of 100."
                formula="Score = Savings (20) + Emergency (10) + Insurance (15) + Debt (10) + Corpus (20) + Diversification (10) + Liquidity (5) + Goal Funding (10)"
                position="bottom-left"
              />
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
              <span className="text-[10px] font-bold text-[#404944] tracking-widest uppercase">CORPUS AT AGE {safeAssumptions.targetAge}</span>
              <RetirementInfoTooltip
                title={`Corpus at Age ${safeAssumptions.targetAge}`}
                content="Projected remaining wealth at target life expectancy age, compounding remaining assets post-retirement after deducting annual living expenses and life events."
                formula="Yearly Bucket Growth (7%) - Inflation-Adjusted Expenses - Life Goals"
                position="bottom-left"
              />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#002d1f] truncate">{formatINR(calculations.corpusAtAge95, true)}</div>
              <p className="text-xs text-[#404944] mt-1">Life Expectancy Target</p>
            </div>
          </div>

          {/* KPI 3: Monthly Income at Retirement */}
          <div className="bg-white p-5 rounded-xl border border-[#bfc9c2]/30 shadow-xs flex flex-col justify-between min-h-[135px]">
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-[#404944] tracking-widest uppercase">MONTHLY INCOME AT RETIREMENT</span>
              <RetirementInfoTooltip
                title="Sustainable Monthly Withdrawal"
                content="The safe monthly income your accumulated nest egg can provide in retirement without risking premature depletion over a 35+ year span."
                formula="Monthly Withdrawal = (Corpus at Retirement × 4% SWR) / 12"
                details={`Equivalent to ${formatCurrencyLocalized(calculations.realMonthlyIncomeAtRetirement)}/mo in today's purchasing power (adjusted for inflation).`}
                position="bottom-left"
              />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-[#002d1f] truncate">{formatINR(calculations.monthlyIncomeAtRetirement, true)}</div>
              <p className="text-xs text-[#404944] mt-1">At age {safeAssumptions.retirementAge} ({Math.round(safeAssumptions.safeWithdrawalRate * 100)}% SWR)</p>
              <p className="text-[11px] font-semibold text-[#1b6b51] mt-0.5">
                ≈ {formatINR(calculations.realMonthlyIncomeAtRetirement, true)} in today's purchasing power
              </p>
            </div>
          </div>

          {/* KPI 4: Success Probability */}
          <div className="bg-white p-5 rounded-xl border border-[#bfc9c2]/30 shadow-xs flex flex-col justify-between relative h-[135px]">
            <div className="flex justify-between items-start">
              <span className="text-[10px] font-bold text-[#404944] tracking-widest uppercase">SUCCESS PROBABILITY</span>
              <RetirementInfoTooltip
                title="Monte Carlo Confidence Level"
                content="Probability that your portfolio survives through life expectancy across 500 stochastic market volatility and sequence-of-returns simulations."
                formula="Score = (Successful Runs with Positive Terminal Corpus / 500) × 100%"
                position="bottom-right"
              />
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
          <div className="col-span-1 lg:col-span-3 bg-[#004532] text-[#b3efd4] rounded-xl p-5 shadow-sm flex flex-col h-[400px]">
            <div className="flex items-center justify-between mb-3.5 pb-2.5 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-white">psychology</span>
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">AI CFO ADVISOR</h3>
              </div>
              <div className="flex items-center gap-1.5">
                <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold tracking-wide uppercase ${
                  calculations.aiCfoAnalysis?.surplus_status === 'Surplus'
                    ? 'bg-emerald-400 text-[#002d1f]'
                    : calculations.aiCfoAnalysis?.surplus_status === 'Deficit'
                    ? 'bg-rose-400 text-rose-950'
                    : calculations.aiCfoAnalysis?.surplus_status === 'Needs Setup'
                    ? 'bg-amber-400 text-amber-950'
                    : 'bg-amber-300 text-amber-950'
                }`}>
                  {calculations.aiCfoAnalysis?.surplus_status || (calculations.requiredCorpus && calculations.requiredCorpus > 0 ? 'On Track' : 'Needs Setup')}
                </span>
                <RetirementInfoTooltip
                  title="AI CFO Advisor Intelligence"
                  content="Automated deterministic & generative intelligence layer analyzing asset allocation, savings discipline, real estate exposure, life events, and sequence of returns risk."
                  position="bottom-left"
                />
              </div>
            </div>
            
            <div className="space-y-3 flex-1 overflow-y-auto pr-1 text-xs custom-scroll">
              <div className="p-2.5 bg-black/20 rounded-lg border border-white/10">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200 mb-1 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[13px]">trending_up</span> Peak Accumulation
                </div>
                <p className="opacity-95 leading-relaxed m-0">{calculations.aiCfoAnalysis?.peak_corpus_commentary}</p>
              </div>

              <div className="p-2.5 bg-black/20 rounded-lg border border-white/10">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200 mb-1 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[13px]">hourglass_top</span> Longevity &amp; Drawdown
                </div>
                <p className="opacity-95 leading-relaxed m-0">{calculations.aiCfoAnalysis?.post_retirement_sustainability}</p>
              </div>

              <div className="p-2.5 bg-black/20 rounded-lg border border-white/10">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200 mb-1 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[13px]">pie_chart</span> Asset Mix &amp; Liquidity
                </div>
                <p className="opacity-95 leading-relaxed m-0">{calculations.aiCfoAnalysis?.asset_mix_audit}</p>
              </div>

              {calculations.aiCfoAnalysis?.life_events_impact && (
                <div className="p-2.5 bg-black/20 rounded-lg border border-white/10">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200 mb-1 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px]">flag</span> Life Milestones
                  </div>
                  <p className="opacity-95 leading-relaxed m-0">{calculations.aiCfoAnalysis?.life_events_impact}</p>
                </div>
              )}

              {calculations.aiCfoAnalysis?.critical_risk_factors?.length > 0 && (
                <div className="p-2.5 bg-black/30 rounded-lg border border-rose-400/30">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300 mb-1 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px]">warning</span> Critical Risk Factors
                  </div>
                  <ul className="list-disc pl-3.5 space-y-1 m-0 opacity-90 leading-snug">
                    {calculations.aiCfoAnalysis.critical_risk_factors.map((risk, idx) => (
                      <li key={idx}>{risk}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Center Column: Wealth Journey Projected (6 cols - Dynamic Mathematical SVG) */}
          <div className="col-span-1 lg:col-span-6 bg-white p-6 rounded-xl shadow-xs border border-[#bfc9c2]/30 h-[400px] flex flex-col justify-between relative">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs font-bold text-[#191c1a] uppercase tracking-wider">WEALTH JOURNEY (PROJECTED)</h3>
                <RetirementInfoTooltip
                  title="Year-by-Year Freedom Trajectory"
                  content="Exact year-by-year wealth trajectory synchronized 1:1 with the Year-by-Year Cash Flow Schedule. Tracks liquid portfolio compounding and real estate appreciation separately. Hover over any point on the journey to inspect age details."
                  formula="Total Net Worth = Closing Liquid Assets + Physical Real Estate | Closing Liquid = Opening Liquid + Return + Earnings - Living Expense - Life Events"
                  position="bottom-left"
                />
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold text-[#1b6b51] bg-[#1b6b51]/10 px-2 py-0.5 rounded">
                  Peak: {formatINR(calculations.corpusAtRetirement, true)} (Age {safeAssumptions.retirementAge})
                </span>
                <span className="text-[10px] font-bold text-[#002d1f] bg-[#e1f0da] px-2 py-0.5 rounded border border-[#1b6b51]/20">
                  Target Required: {calculations.requiredCorpus && calculations.requiredCorpus > 0 ? formatINR(calculations.requiredCorpus, true) : 'Add expense data to see your target corpus'}
                </span>
                <div className="inline-flex items-center bg-[#f1f4f0] p-0.5 rounded-md border border-[#bfc9c2]/40 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setScheduleREMode('appreciated')}
                    title="Real Estate 4% p.a. appreciation"
                    className={`px-2 py-0.5 rounded font-bold transition-all ${
                      scheduleREMode === 'appreciated' ? 'bg-[#002d1f] text-white shadow-2xs' : 'text-[#404944] hover:text-[#191c1a]'
                    }`}
                  >
                    RE 4%
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleREMode('constant')}
                    title="Real Estate constant cost"
                    className={`px-2 py-0.5 rounded font-bold transition-all ${
                      scheduleREMode === 'constant' ? 'bg-[#002d1f] text-white shadow-2xs' : 'text-[#404944] hover:text-[#191c1a]'
                    }`}
                  >
                    RE Const
                  </button>
                </div>
              </div>
            </div>

            <div 
              ref={svgContainerRef}
              onMouseMove={handleSvgMouseMove}
              onMouseLeave={handleSvgMouseLeave}
              className="flex-1 relative w-full border-b border-l border-[#bfc9c2]/40 pl-2 pb-6 pt-4 cursor-crosshair group/chart"
            >
              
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

                {/* Vertical Guideline & Active Indicator on Hover */}
                {hoveredWealthPoint && (
                  <g className="pointer-events-none">
                    <line 
                      x1={hoveredWealthPoint.x} 
                      y1="10" 
                      x2={hoveredWealthPoint.x} 
                      y2="185" 
                      stroke="#1b6b51" 
                      strokeWidth="1.5" 
                      strokeDasharray="3 3"
                      strokeOpacity="0.6"
                    />
                    <circle 
                      cx={hoveredWealthPoint.x} 
                      cy={hoveredWealthPoint.y} 
                      r="9" 
                      className="fill-[#1b6b51]/20 stroke-[#1b6b51]/40" 
                      strokeWidth="1.5"
                    />
                    <circle 
                      cx={hoveredWealthPoint.x} 
                      cy={hoveredWealthPoint.y} 
                      r="5.5" 
                      className="fill-[#1b6b51] stroke-white" 
                      strokeWidth="2.5"
                    />
                  </g>
                )}

                {/* Dynamic Milestone Dots */}
                {calculations.milestoneSvgDots.map((dot, idx) => {
                  const isHovered = hoveredWealthPoint?.age === dot.age;
                  return (
                    <g 
                      key={dot.age || idx} 
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredWealthPoint(dot)}
                    >
                      <circle 
                        className={`transition-all duration-150 ${isHovered ? 'fill-[#1b6b51] stroke-white scale-125' : 'fill-white stroke-[#1b6b51] hover:fill-[#1b6b51]'}`} 
                        cx={dot.x} 
                        cy={dot.y} 
                        r={isHovered ? 6.5 : 5} 
                        strokeWidth="2.5"
                      />
                      <text 
                        className={`text-[10px] transition-all duration-150 ${isHovered ? 'font-black fill-[#1b6b51]' : 'font-extrabold fill-[#002d1f]'}`} 
                        textAnchor="middle" 
                        x={dot.x} 
                        y={Math.max(12, dot.y - 10)}
                      >
                        {formatINR(dot.corpus, true)}
                      </text>
                      {/* X-Axis Age Labels */}
                      <text 
                        className={`text-[10px] transition-all duration-150 ${isHovered ? 'font-black fill-[#1b6b51]' : 'font-bold fill-[#404944]'}`} 
                        textAnchor="middle" 
                        x={dot.x} 
                        y="196"
                      >
                        {dot.age}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Rich Floating Popover Card on Hover */}
              {hoveredWealthPoint && hoverCursorPos && (
                <div 
                  className="absolute pointer-events-none z-30 transition-all duration-75 ease-out shadow-xl rounded-xl border border-slate-700/60 bg-[#0c1e17]/95 backdrop-blur-md text-white p-3.5 w-64 text-left"
                  style={{
                    left: `${Math.max(10, Math.min(hoverCursorPos.containerWidth - 266, hoverCursorPos.pixelX - 130))}px`,
                    top: hoverCursorPos.pixelY > 150 ? `${Math.max(8, hoverCursorPos.pixelY - 150)}px` : `${Math.min(hoverCursorPos.containerHeight - 165, hoverCursorPos.pixelY + 15)}px`
                  }}
                >
                  {/* Popover Header */}
                  <div className="flex items-center justify-between border-b border-slate-700/50 pb-2 mb-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white tracking-wide">
                        Age {hoveredWealthPoint.age}
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">
                        ({hoveredWealthPoint.year})
                      </span>
                    </div>
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                      hoveredWealthPoint.age === Number(safeAssumptions.retirementAge)
                        ? 'bg-[#1b6b51] text-emerald-100 border border-emerald-400/30'
                        : hoveredWealthPoint.phase === 'Accumulation'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                    }`}>
                      {hoveredWealthPoint.age === Number(safeAssumptions.retirementAge) 
                        ? 'Retirement Point' 
                        : hoveredWealthPoint.phase === 'Accumulation' 
                        ? 'Accumulation' 
                        : 'Drawdown'}
                    </span>
                  </div>

                  {/* Popover Body */}
                  <div className="space-y-2 text-xs">
                    {/* Projected Total Net Worth */}
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 text-[11px]">Total Net Worth:</span>
                      <span className="font-extrabold text-emerald-400 text-xs">
                        {formatINR(hoveredWealthPoint.corpus, true)}
                      </span>
                    </div>

                    {/* Exact Full Value */}
                    <div className="text-[10px] text-slate-400/90 text-right -mt-1 font-mono">
                      {currencySymbol}{Number(hoveredWealthPoint.corpus || 0).toLocaleString(isUS ? 'en-US' : 'en-IN')}
                    </div>

                    {/* Liquid Assets & Real Estate Breakdown */}
                    {(hoveredWealthPoint.closingLiquid !== undefined || hoveredWealthPoint.realEstate !== undefined) && (
                      <div className="pt-1.5 border-t border-slate-700/60 text-[11px] space-y-0.5">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Liquid Portfolio:</span>
                          <span className="font-bold text-emerald-300">
                            {formatINR(hoveredWealthPoint.closingLiquid, true)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Real Estate ({scheduleREMode === 'appreciated' ? '4% Appr' : 'Cost'}):</span>
                          <span className="font-bold text-amber-300">
                            {formatINR(hoveredWealthPoint.realEstate, true)}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Return Rate Applied */}
                    {hoveredWealthPoint.rateApplied > 0 && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">Return Rate Applied:</span>
                        <span className="font-semibold text-slate-200">
                          {Math.round(hoveredWealthPoint.rateApplied * 1000) / 10}% / yr
                        </span>
                      </div>
                    )}

                    {/* Savings or Expenses */}
                    {hoveredWealthPoint.phase === 'Accumulation' ? (
                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-800/80">
                        <span className="text-slate-400">Annual Savings Inflow:</span>
                        <span className="font-semibold text-emerald-300">
                          +{formatINR(hoveredWealthPoint.savingsInflow, true)}/yr
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-800/80">
                        <span className="text-slate-400">Living Expense Drawdown:</span>
                        <span className="font-semibold text-amber-300">
                          -{formatINR(hoveredWealthPoint.annualExpense, true)}/yr
                        </span>
                      </div>
                    )}

                    {/* Monthly rate subtext */}
                    <div className="text-[10px] text-slate-400 text-right -mt-1">
                      {hoveredWealthPoint.phase === 'Accumulation'
                        ? `(≈ +${formatINR(hoveredWealthPoint.monthlySavings)}/mo)`
                        : `(≈ -${formatINR(hoveredWealthPoint.monthlyExpense)}/mo)`}
                    </div>

                    {/* Milestone Life Events (if any this year) */}
                    {hoveredWealthPoint.lifeEventsCost > 0 && (
                      <div className="mt-1.5 p-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-[10px] text-amber-200">
                        <div className="font-bold flex items-center gap-1">
                          <span>🎉</span> Life Milestone Outflow:
                        </div>
                        <div className="flex justify-between items-center mt-0.5">
                          <span className="truncate max-w-[130px] text-slate-300">
                            {hoveredWealthPoint.eventsNames?.join(', ') || 'Milestone'}
                          </span>
                          <span className="font-bold text-amber-300">
                            -{formatINR(hoveredWealthPoint.lifeEventsCost, true)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Captions */}
              <div className="absolute -bottom-1 w-full text-center text-[10px] font-bold text-[#404944] uppercase tracking-wider">
                AGE (YEARS)
              </div>
            </div>
          </div>

          {/* Right Column: Upcoming Major Events (3 cols) */}
          <div className="col-span-1 lg:col-span-3 bg-white p-6 rounded-xl shadow-xs border border-[#bfc9c2]/30 h-[400px] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-[#002d1f]">calendar_month</span>
                  <h3 className="text-xs font-bold text-[#191c1a] uppercase tracking-wider">UPCOMING MAJOR EVENTS</h3>
                </div>
                <RetirementInfoTooltip
                  title="Planned Life Milestones"
                  content="Lump-sum capital requirements (higher education, weddings, property purchases) deducted from your portfolio in their respective target years."
                  position="bottom-right"
                />
              </div>

              {lifeEvents.length > 0 ? (
                <div className="overflow-x-auto w-full">
                <table className="w-full min-w-[340px] text-left text-sm">
                  <thead>
                    <tr className="text-[#404944] text-[10px] font-bold uppercase tracking-wider border-b border-[#bfc9c2]/30">
                      <th className="pb-2">YEAR</th>
                      <th className="pb-2">EVENT</th>
                      <th className="pb-2 text-right">AMOUNT</th>
                      <th className="pb-2 text-right w-10">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#bfc9c2]/20 text-xs">
                    {lifeEvents.slice(0, 4).map((evt) => (
                      <tr key={evt.id} className="hover:bg-[#f8faf6] group">
                        <td className="py-2.5 font-bold text-[#002d1f] align-middle">
                          {evt.year}
                        </td>
                        <td className="py-2.5 align-middle">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-[#e1f0da] flex items-center justify-center text-[#1b6b51] shrink-0">
                              <span className="material-symbols-outlined text-[16px] leading-none select-none">
                                {getLifeEventIcon(evt.category, evt.name || evt.eventName)}
                              </span>
                            </div>
                            <span className="font-bold text-xs text-[#191c1a] block truncate">
                              {toTitleCase(evt.name || evt.eventName || 'Life Event')}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 text-right align-middle">
                          {(() => {
                            const costToday = Number(evt.cost_today ?? evt.amount ?? 0);
                            const currentYear = new Date().getFullYear();
                            const yearsAhead = Math.max(0, Number(evt.year || currentYear) - currentYear);
                            const inflatedCost = Math.round(costToday * Math.pow(1 + (Number(evt.inflation) || Number(safeAssumptions.inflationRate) || 0.06), yearsAhead));
                            return (
                              <div className="text-right">
                                <div className="font-bold text-xs text-[#191c1a]">
                                  {formatINR(costToday, true)} <span className="text-[10px] font-medium text-[#727974]">(Today's Value)</span>
                                </div>
                                <div className="text-[10px] font-semibold text-[#1b6b51]">
                                  • {formatINR(inflatedCost, true)} <span className="text-[9px] text-[#404944]">(Estimated {evt.year} Cost)</span>
                                </div>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-2.5 text-right align-middle">
                          <button 
                            type="button"
                            onClick={() => {
                              handleStartEditLifeEvent(evt);
                              setActiveModal('life_events');
                            }}
                            className="text-[#1b6b51] hover:text-[#002d1f] p-1 rounded hover:bg-[#e1f0da] cursor-pointer bg-transparent border-none"
                            title="Edit Event"
                          >
                            <span className="material-symbols-outlined text-[15px]">edit</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              ) : (
                <div className="py-8 text-center bg-[#f8faf6] rounded-xl border border-dashed border-[#bfc9c2]/40 p-4">
                  <span className="material-symbols-outlined text-2xl text-[#727974] mb-1">event_available</span>
                  <div className="text-xs font-bold text-[#191c1a]">No Major Life Events Added</div>
                  <div className="text-[11px] text-[#404944] mt-0.5">Plan upcoming milestones like education, vehicle purchase, or home upgrades.</div>
                </div>
              )}
            </div>

            <div className="flex gap-2 mt-4">
              <button 
                type="button"
                onClick={() => setShowKidsEduModal(true)}
                className="px-2.5 py-2 bg-gradient-to-r from-emerald-700 to-teal-800 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-1 hover:brightness-110 shadow-xs cursor-pointer"
                title="Forecast Child Higher Education & Required Monthly SIP"
              >
                <span className="material-symbols-outlined text-[15px]">school</span>
                Kids Education
              </button>
              <button 
                type="button"
                onClick={() => {
                  handleCancelEditLifeEvent();
                  setActiveModal('life_events');
                }}
                className="flex-1 py-2 text-[#002d1f] font-bold text-xs border border-[#bfc9c2]/50 rounded-lg flex items-center justify-center gap-1 hover:bg-[#f2f4f1] transition-colors cursor-pointer"
              >
                Manage ({lifeEvents.length})
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </button>
              <button 
                type="button"
                onClick={() => {
                  handleCancelEditLifeEvent();
                  setActiveModal('life_events');
                }}
                className="px-3 py-2 bg-[#1b6b51] text-white font-bold text-xs rounded-lg flex items-center justify-center gap-1 hover:bg-[#14533e] transition-colors cursor-pointer"
                title="Add New Life Event"
              >
                <span className="material-symbols-outlined text-[15px]">add</span>
                Add Event
              </button>
            </div>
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
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-[#1b6b51]">payments</span>
                        <span className="text-xs font-bold text-[#191c1a]">1. Earnings</span>
                      </div>
                      <RetirementInfoTooltip
                        title="Annual Salary & Incomes"
                        content="Active annual incomes recorded across all registered family members that feed into your monthly savings surplus."
                        position="top-right"
                      />
                    </div>
                    {totalAnnualIncome > 0 && incomeSources.length > 0 ? (
                      <>
                        <div className="text-base font-extrabold text-[#002d1f] mb-0.5 truncate">{formatINR(totalAnnualIncome, true)}</div>
                        <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">ANNUAL INCOME</div>
                        <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">{incomeSources.length} {incomeSources.length === 1 ? 'SOURCE' : 'SOURCES'}</div>
                      </>
                    ) : (
                      <div className="mb-3">
                        <p className="text-xs text-[#5c6460] font-medium leading-tight m-0">No income sources added yet — Add your first source</p>
                        <div className="text-[10px] font-bold text-[#1b6b51] uppercase tracking-wider mt-2 mb-2 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[13px]">add_circle</span> Tap Add Source below
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <button 
                      type="button"
                      onClick={() => {
                        handleCancelEditIncome();
                        setActiveModal('earnings');
                      }}
                      className="flex-1 py-1.5 text-[#002d1f] text-xs font-bold border border-[#bfc9c2]/40 rounded hover:bg-[#ecefeb] transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                    >
                      {incomeSources.length > 0 ? 'View' : 'Add Source'} <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        if (incomeSources.length > 0) {
                          handleStartEditIncome(incomeSources[0]);
                        } else {
                          handleCancelEditIncome();
                        }
                        setActiveModal('earnings');
                      }}
                      className="px-2 py-1.5 text-[#1b6b51] hover:text-[#002d1f] text-xs font-bold bg-[#e1f0da] hover:bg-[#1b6b51] hover:text-white rounded border border-[#1b6b51]/30 transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                      title="Edit Income Sources"
                    >
                      <span className="material-symbols-outlined text-[13px]">edit</span>
                      Edit
                    </button>
                  </div>
                </div>

                {/* Sub-card 2: Financial Assets */}
                <div className="bg-[#f8faf6] p-4 rounded-xl border border-[#bfc9c2]/30 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-[#002d1f]">pie_chart</span>
                        <span className="text-xs font-bold text-[#191c1a]">2. Financial Assets</span>
                      </div>
                      <RetirementInfoTooltip
                        title="Liquid Financial Portfolio"
                        content="Live market valuation of all liquid holdings: Mutual Funds, Equities, Retirals (EPF/NPS/PPF), FDs, Bonds, and Commodities synced from your database."
                        position="top-right"
                      />
                    </div>
                    <div className="text-base font-extrabold text-[#002d1f] mb-0.5 truncate">{formatINR(liveCorpusData.financialAssets, true)}</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">TOTAL VALUE</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">{liveCorpusData.activeAssetTypesCount || 0} ACTIVE TYPES</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button 
                      type="button"
                      onClick={() => {
                        if (onNavigateToTab) onNavigateToTab('assets');
                        if (onNavigateToSection) onNavigateToSection('assets');
                      }}
                      className="flex-1 py-1.5 text-[#002d1f] text-xs font-bold border border-[#bfc9c2]/40 rounded hover:bg-[#ecefeb] transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                    >
                      View <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        if (onNavigateToTab) onNavigateToTab('assets');
                        if (onNavigateToSection) onNavigateToSection('assets');
                      }}
                      className="px-2 py-1.5 text-[#1b6b51] hover:text-[#002d1f] text-xs font-bold bg-[#e1f0da] hover:bg-[#1b6b51] hover:text-white rounded border border-[#1b6b51]/30 transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                      title="Manage Financial Assets"
                    >
                      <span className="material-symbols-outlined text-[13px]">edit</span>
                      Edit
                    </button>
                  </div>
                </div>

                {/* Sub-card 3: Real Estate */}
                <div className="bg-[#f8faf6] p-4 rounded-xl border border-[#bfc9c2]/30 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-[#725c00]">home</span>
                        <span className="text-xs font-bold text-[#191c1a]">3. Real Estate</span>
                      </div>
                      <RetirementInfoTooltip
                        title="Real Estate Equity"
                        content="Current estimated valuation of physical and commercial real estate properties tracked in your portfolio database."
                        position="top-right"
                      />
                    </div>
                    <div className="text-base font-extrabold text-[#002d1f] mb-0.5 truncate">{formatINR(liveCorpusData.realEstate, true)}</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">TOTAL VALUE</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">{(DB.get('property') || []).length} {((DB.get('property') || []).length === 1) ? 'PROPERTY' : 'PROPERTIES'}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button 
                      type="button"
                      onClick={() => {
                        if (onNavigateToSection) onNavigateToSection('property');
                      }}
                      className="flex-1 py-1.5 text-[#002d1f] text-xs font-bold border border-[#bfc9c2]/40 rounded hover:bg-[#ecefeb] transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                    >
                      View <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        if (onNavigateToSection) onNavigateToSection('property');
                      }}
                      className="px-2 py-1.5 text-[#725c00] hover:text-[#544300] text-xs font-bold bg-amber-50 hover:bg-[#725c00] hover:text-white rounded border border-[#725c00]/30 transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                      title="Manage Real Estate Properties"
                    >
                      <span className="material-symbols-outlined text-[13px]">edit</span>
                      Edit
                    </button>
                  </div>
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
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-[#725c00]">shopping_cart</span>
                        <span className="text-xs font-bold text-[#191c1a]">4. Annual Expenses</span>
                      </div>
                      <RetirementInfoTooltip
                        title="Tracked Annual Outflows"
                        content="Total annual spending combining active insurance policy premiums with custom household living costs (rent, utilities, groceries)."
                        position="top-right"
                      />
                    </div>
                    <div className="text-base font-extrabold text-[#002d1f] mb-0.5 truncate">{formatINR(totalAnnualExpenses, true)}</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">TOTAL (TODAY)</div>
                    <div className="text-[10px] font-bold text-[#1b6b51] uppercase tracking-wider mb-2 flex items-center gap-1 truncate" title={`${activeInsurancePolicies.length} Insurance Policies + ${customExpenseCategories.length} Custom Categories`}>
                      <span className="material-symbols-outlined text-[13px]">verified_user</span>
                      {activeInsurancePolicies.length} Ins. + {customExpenseCategories.length} Custom
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button 
                      type="button"
                      onClick={() => {
                        handleCancelEditExpense();
                        setActiveModal('expenses');
                      }}
                      className="flex-1 py-1.5 text-[#002d1f] text-xs font-bold border border-[#bfc9c2]/40 rounded hover:bg-[#ecefeb] transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                    >
                      View <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        if (customExpenseCategories.length > 0) {
                          handleStartEditExpense(customExpenseCategories[0]);
                        } else {
                          handleCancelEditExpense();
                        }
                        setActiveModal('expenses');
                      }}
                      className="px-2 py-1.5 text-[#725c00] hover:text-[#544300] text-xs font-bold bg-amber-50 hover:bg-[#725c00] hover:text-white rounded border border-[#725c00]/30 transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                      title="Edit Expenses"
                    >
                      <span className="material-symbols-outlined text-[13px]">edit</span>
                      Edit
                    </button>
                  </div>
                </div>

                {/* Sub-card 5: Life Events */}
                <div className="bg-[#f8faf6] p-4 rounded-xl border border-[#bfc9c2]/30 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-[#ba1a1a]">flag</span>
                        <span className="text-xs font-bold text-[#191c1a]">5. Life Events</span>
                      </div>
                      <RetirementInfoTooltip
                        title="Future Capital Commitments"
                        content="Total committed capital across all planned life milestone events prior to and during retirement."
                        position="top-right"
                      />
                    </div>
                    <div className="text-base font-extrabold text-[#002d1f] mb-0.5">{lifeEvents.length} Goals</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-0.5">{totalLifeEventCost > 0 ? `${formatINR(totalLifeEventCost, true)} TOTAL` : 'NO EVENTS'}</div>
                    <div className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">{lifeEvents.length} PLANNED</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button 
                      type="button"
                      onClick={() => {
                        handleCancelEditLifeEvent();
                        setActiveModal('life_events');
                      }}
                      className="flex-1 py-1.5 text-[#002d1f] text-xs font-bold border border-[#bfc9c2]/40 rounded hover:bg-[#ecefeb] transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                    >
                      View <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        if (lifeEvents.length > 0) {
                          handleStartEditLifeEvent(lifeEvents[0]);
                        } else {
                          handleCancelEditLifeEvent();
                        }
                        setActiveModal('life_events');
                      }}
                      className="px-2 py-1.5 text-[#ba1a1a] hover:text-red-800 text-xs font-bold bg-rose-50 hover:bg-[#ba1a1a] hover:text-white rounded border border-[#ba1a1a]/30 transition-colors flex items-center justify-center gap-0.5 cursor-pointer"
                      title="Edit Life Events"
                    >
                      <span className="material-symbols-outlined text-[13px]">edit</span>
                      Edit
                    </button>
                  </div>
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
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px] text-[#002d1f]">tune</span>
                      <span className="text-xs font-bold text-[#191c1a]">6. Assumptions</span>
                    </div>
                    <RetirementInfoTooltip
                      title="Actuarial & Return Assumptions"
                      content="Configurable rates driving the planning engine: Pre-Retirement Returns, Post-Retirement Returns, CPI Inflation, and Medical Inflation."
                      position="top-right"
                    />
                  </div>
                  <div className="text-sm font-black text-[#002d1f] mb-1">
                    Ret. Age: {safeAssumptions.retirementAge} • Life Exp: {safeAssumptions.targetAge}
                  </div>
                  <div className="space-y-1 text-[11px] text-[#404944] mb-3">
                    <div>Target Corpus: <strong className="text-[#002d1f] font-black">{formatINR(calculations.requiredCorpus, true)}</strong></div>
                    <div>Returns: <strong>{(safeAssumptions.preRetirementRate * 100).toFixed(1)}% / {(safeAssumptions.postRetirementRate * 100).toFixed(1)}%</strong></div>
                    <div>Inflation: <strong>{(safeAssumptions.inflationRate * 100).toFixed(1)}%</strong> (Med: {((safeAssumptions.healthcareInflationRate || 0.08) * 100).toFixed(1)}%)</div>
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
      {activeModal === 'assumptions' && (typeof document !== 'undefined' ? createPortal(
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
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            backgroundColor: 'rgba(0, 31, 21, 0.72)'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveModal(null);
          }}
        >
          <div 
            className="relative bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#bfc9c2]/40 max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden animate-fadeIn my-auto z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 sm:p-6 pb-4 border-b border-[#bfc9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] flex justify-between items-center shrink-0">
              <h3 className="text-lg font-bold text-[#002d1f] flex items-center gap-2 m-0">
                <span className="material-symbols-outlined text-[#1b6b51]">tune</span>
                Retirement Plan Assumptions
              </h3>
              <button 
                type="button"
                onClick={() => setActiveModal(null)} 
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-xl">close</span>
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 custom-scrollbar overscroll-contain">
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
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-[#bfc9c2]/30">
                  <button type="button" onClick={() => setActiveModal(null)} className="px-4 py-2 border border-[#bfc9c2] rounded-xl text-xs font-bold cursor-pointer bg-white hover:bg-gray-50 transition-colors">Cancel</button>
                  <button type="submit" className="px-5 py-2 bg-[#004532] text-white rounded-xl text-xs font-bold hover:bg-[#002d1f] cursor-pointer border-none shadow-sm transition-colors">Save &amp; Recalculate</button>
                </div>
              </form>
            </div>
          </div>
        </div>,
        document.body
      ) : null)}

      {/* ─── MODAL 2: EARNINGS / INCOME SOURCES ───────────────────────────────── */}
      {activeModal === 'earnings' && (typeof document !== 'undefined' ? createPortal(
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
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            backgroundColor: 'rgba(0, 31, 21, 0.72)'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleCancelEditIncome();
              setActiveModal(null);
            }
          }}
        >
          <div 
            className="relative bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#bfc9c2]/40 max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden animate-fadeIn my-auto z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 sm:p-6 pb-4 border-b border-[#bfc9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] flex justify-between items-center shrink-0">
              <h3 className="text-lg font-bold text-[#002d1f] flex items-center gap-2 m-0">
                <span className="material-symbols-outlined text-[#1b6b51]">payments</span>
                Manage Income Sources &amp; Earnings
              </h3>
              <button 
                type="button"
                onClick={() => {
                  handleCancelEditIncome();
                  setActiveModal(null);
                }} 
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-xl">close</span>
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 custom-scrollbar overscroll-contain">

            {incomeSources.length > 0 ? (
              <div className="space-y-3 max-h-[240px] overflow-y-auto mb-4 pr-1">
                {incomeSources.map(inc => {
                  const resolvedName = getOwnerName(inc.owner_id, inc.owner);
                  const resolvedRel = getOwnerRelationship(inc.owner_id, inc.owner);
                  const isSalary = isSalaryIncomeSource(inc);
                  const owner = (owners || []).find(o => String(o.id) === String(inc.owner_id)) || (inc.owner ? (owners || []).find(o => o.name === inc.owner) : null) || primaryOwner;
                  const ownerAge = getOwnerAge(owner, Number(safeAssumptions.currentAge) || defaultUserAge);
                  const retirementAge = Number(safeAssumptions.retirementAge) || 58;
                  const isRetired = ownerAge >= retirementAge;

                  return (
                    <div key={inc.id} className={`flex items-center justify-between p-3 rounded-lg border text-sm transition-all ${
                      editingItem?.id === inc.id 
                        ? 'bg-[#e1f0da]/50 border-[#1b6b51]' 
                        : isRetired && isSalary ? 'bg-amber-50/50 border-amber-200' : 'bg-[#f8faf6] border-[#bfc9c2]/30'
                    }`}>
                      <div>
                        <div className="font-bold text-[#191c1a] flex items-center gap-1.5 flex-wrap">
                          {inc.name}
                          {editingItem?.id === inc.id && (
                            <span className="px-1.5 py-0.2 bg-[#1b6b51] text-white text-[9px] font-bold rounded">Editing</span>
                          )}
                          {isRetired && isSalary && (
                            <span className="px-2 py-0.5 bg-amber-100 text-[#725c00] border border-amber-300 text-[10px] font-black rounded-md flex items-center gap-1">
                              🌴 Retired (Age {ownerAge} ≥ {retirementAge}: Salary = {currencySymbol}0)
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#404944] flex items-center gap-1.5 mt-0.5">
                          <span className="px-2 py-0.5 bg-[#e1f0da] text-[#1b6b51] rounded-full text-[10px] font-bold border border-[#1b6b51]/20 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[12px]">person</span>
                            {resolvedName} {resolvedRel ? `(${resolvedRel})` : ''} • Age {ownerAge}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right mr-1">
                          {isRetired && isSalary ? (
                            <div>
                              <div className="font-black text-[#725c00] text-sm">{currencySymbol}0 / yr</div>
                              <div className="text-[10px] text-[#727974] line-through">{formatINR(inc.amount, true)}</div>
                            </div>
                          ) : (
                            <span className="font-bold text-[#002d1f]">{formatINR(inc.amount, true)} / yr</span>
                          )}
                        </div>
                        <button 
                          type="button"
                          onClick={() => handleStartEditIncome(inc)}
                          className="text-[#1b6b51] hover:text-[#002d1f] p-1 rounded hover:bg-[#e1f0da] cursor-pointer bg-transparent border-none flex items-center"
                          title="Edit Income"
                        >
                          <span className="material-symbols-outlined text-[18px]">edit</span>
                        </button>
                        <button 
                          type="button"
                          onClick={() => handleDeleteIncome(inc.id)}
                          className="text-[#ba1a1a] hover:text-red-800 p-1 rounded hover:bg-rose-50 cursor-pointer bg-transparent border-none flex items-center"
                          title="Delete"
                        >
                          <span className="material-symbols-outlined text-[18px]">delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-6 text-center bg-[#f8faf6] rounded-xl border border-dashed border-[#bfc9c2]/40 p-4 mb-4">
                <span className="material-symbols-outlined text-2xl text-[#727974] mb-1">payments</span>
                <div className="text-xs font-bold text-[#191c1a]">No Income Sources Added</div>
                <div className="text-[11px] text-[#404944] mt-0.5">Add your annual salary, business earnings, or rental cash flows below.</div>
              </div>
            )}

            <form onSubmit={handleSaveIncome} className="space-y-3 pt-3 border-t border-[#bfc9c2]/30">
              <div className="flex justify-between items-center">
                <h4 className="text-xs font-bold text-[#404944] uppercase tracking-wider">
                  {editingItem ? 'Edit Income Source' : 'Add New Income Source'}
                </h4>
                {editingItem && (
                  <button 
                    type="button" 
                    onClick={handleCancelEditIncome}
                    className="text-[11px] text-[#ba1a1a] font-bold hover:underline cursor-pointer bg-transparent border-none"
                  >
                    ✕ Cancel Edit Mode
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <input 
                  type="text" 
                  placeholder="Source Name (e.g. Salary)"
                  value={formIncome.name}
                  onChange={e => setFormIncome({ ...formIncome, name: e.target.value })}
                  className="px-3 py-2 border border-[#bfc9c2] rounded-lg text-xs focus:outline-none focus:border-[#1b6b51]"
                  required
                />
                <IndianNumberInput 
                  placeholder={isUS ? "Annual Amount ($)" : "Annual Amount (₹)"}
                  value={formIncome.amount}
                  onChange={val => setFormIncome({ ...formIncome, amount: val })}
                  className="px-3 py-2 border border-[#bfc9c2] rounded-lg text-xs focus:outline-none focus:border-[#1b6b51]"
                  required
                />
                <select
                  value={formIncome.owner_id || ''}
                  onChange={e => {
                    const selectedO = (owners || []).find(o => String(o.id) === String(e.target.value));
                    setFormIncome({
                      ...formIncome,
                      owner_id: e.target.value,
                      owner: selectedO?.name || formIncome.owner
                    });
                  }}
                  className="px-2.5 py-2 border border-[#bfc9c2] rounded-lg text-xs bg-white focus:outline-none focus:border-[#1b6b51]"
                >
                  {(owners || []).map(o => (
                    <option key={o.id} value={o.id}>
                      {o.name} {o.relationship ? `(${o.relationship})` : ''} {o.is_primary ? '• Primary' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button 
                  type="button" 
                  onClick={() => {
                    handleCancelEditIncome();
                    setActiveModal(null);
                  }} 
                  className="px-4 py-2 border border-[#bfc9c2] rounded-lg text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
                <button 
                  type="submit" 
                  className="px-4 py-2 bg-[#1b6b51] text-white rounded-lg text-xs font-bold hover:bg-[#14533e] cursor-pointer flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[15px]">{editingItem ? 'check' : 'add'}</span>
                  {editingItem ? 'Update Income' : 'Add Income'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>,
      document.body
    ) : null)}

      {/* ─── MODAL 3: ANNUAL EXPENSES & LIVE INSURANCE ─────────────────────────── */}
      {activeModal === 'expenses' && (typeof document !== 'undefined' ? createPortal(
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
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            backgroundColor: 'rgba(0, 31, 21, 0.72)'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleCancelEditExpense();
              setActiveModal(null);
            }
          }}
        >
          <div 
            className="relative bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#bfc9c2]/40 max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-fadeIn my-auto z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 sm:p-6 pb-4 border-b border-[#bfc9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] flex justify-between items-center shrink-0">
              <div>
                <h3 className="text-lg font-bold text-[#002d1f] flex items-center gap-2 m-0">
                  <span className="material-symbols-outlined text-[#725c00]">shopping_cart</span>
                  Annual Expenses &amp; Insurance Outflows
                </h3>
                <p className="text-xs text-[#404944] mt-0.5 m-0">
                  Total Annual Outflow: <strong className="text-[#002d1f] font-extrabold">{formatINR(totalAnnualExpenses, true)} / yr</strong> ({formatINR(Math.round(totalAnnualExpenses / 12))} / mo)
                </p>
              </div>
              <button 
                type="button"
                onClick={() => {
                  handleCancelEditExpense();
                  setActiveModal(null);
                }} 
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-xl">close</span>
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 custom-scrollbar overscroll-contain">

            {/* SECTION A: Live Insurance Portfolio Integration (Auto-synced from Insurance Module) */}
            <div className="mb-5 p-3.5 bg-[#f1f4f0] rounded-xl border border-[#bfc9c2]/40">
              <div className="flex justify-between items-center mb-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[#1b6b51] text-[18px]">verified_user</span>
                  <h4 className="text-xs font-bold text-[#002d1f] uppercase tracking-wider">
                    Live Insurance Portfolio (Auto-synced)
                  </h4>
                </div>
                <span className="px-2 py-0.5 bg-[#e1f0da] text-[#1b6b51] rounded text-[10px] font-bold border border-[#1b6b51]/20">
                  {formatINR(liveInsuranceAnnualPremium, true)} / yr ({formatINR(liveInsuranceMonthlyPremium)} / mo)
                </span>
              </div>

              {activeInsurancePolicies.length > 0 ? (
                <div className="space-y-2 max-h-[140px] overflow-y-auto pr-1">
                  {activeInsurancePolicies.map(pol => (
                    <div key={pol.id} className="flex items-center justify-between p-2 bg-white rounded-lg border border-[#bfc9c2]/30 text-xs">
                      <div>
                        <div className="font-bold text-[#191c1a]">{pol.policy_name || pol.policyName || 'Insurance Policy'}</div>
                        <div className="text-[10px] text-[#404944] flex items-center gap-1.5">
                          <span className="px-1.5 py-0.2 bg-[#f8faf6] rounded border border-outline-variant/40 font-semibold">{pol.type || pol.policy_type || 'Protection'}</span>
                          {pol.owner && <span>• {pol.owner}</span>}
                          {Number(pol.sum_assured || pol.sumAssured || 0) > 0 && (
                            <span>• Cover: {formatINR(pol.sum_assured || pol.sumAssured, true)}</span>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-[#002d1f]">
                          {formatINR(pol.premium ?? pol.premium_amount ?? pol.annualPremium ?? pol.annual_premium ?? pol.premiumAmount ?? 0, true)} / yr
                        </div>
                        <div className="text-[10px] text-[#404944]">
                          {formatINR(Math.round((pol.premium ?? pol.premium_amount ?? pol.annualPremium ?? pol.annual_premium ?? pol.premiumAmount ?? 0) / 12))} / mo
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-3 text-center bg-white rounded-lg border border-dashed border-[#bfc9c2]/40 text-xs text-[#404944]">
                  No active policies in Insurance Page. Any policy added in the Insurance page automatically flows into retirement expenses.
                </div>
              )}

              <div className="mt-2.5 pt-2 border-t border-[#bfc9c2]/30 flex justify-between items-center">
                <span className="text-[10px] text-[#404944] italic">
                  *Premiums update live whenever modified in Insurance
                </span>
                <button 
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    if (onNavigateToSection) onNavigateToSection('insurance');
                  }}
                  className="text-xs text-[#1b6b51] font-bold flex items-center gap-0.5 hover:underline cursor-pointer bg-transparent border-none p-0"
                >
                  Manage in Insurance Page <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                </button>
              </div>
            </div>

            {/* SECTION B: Custom Living & Household Expense Categories */}
            <div className="mb-4">
              <div className="flex justify-between items-center mb-2">
                <h4 className="text-xs font-bold text-[#404944] uppercase tracking-wider">
                  Custom Expense Categories ({customExpenseCategories.length})
                </h4>
                <span className="text-[11px] font-bold text-[#002d1f]">
                  Subtotal: {formatINR(customExpenseCategories.reduce((s, r) => s + (Number(r.monthlyAmount || 0) * 12), 0), true)} / yr
                </span>
              </div>

              {customExpenseCategories.length > 0 ? (
                <div className="space-y-2 max-h-[160px] overflow-y-auto pr-1">
                  {customExpenseCategories.map(exp => {
                    const resolvedOwner = exp.owner_id === 'shared' || !exp.owner_id ? 'Household / Shared' : getOwnerName(exp.owner_id, exp.owner);
                    return (
                      <div key={exp.id} className={`flex items-center justify-between p-2.5 rounded-lg border text-sm transition-all ${
                        editingItem?.id === exp.id 
                          ? 'bg-amber-50/60 border-[#725c00]' 
                          : 'bg-[#f8faf6] border-[#bfc9c2]/30'
                      }`}>
                        <div>
                          <div className="font-bold text-[#191c1a] flex items-center gap-1.5 text-xs">
                            {exp.name}
                            {editingItem?.id === exp.id && (
                              <span className="px-1.5 py-0.2 bg-[#725c00] text-white text-[9px] font-bold rounded">Editing</span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#404944] mt-0.5 flex items-center gap-1">
                            <span className="px-1.5 py-0.2 bg-white rounded border border-[#bfc9c2]/40 font-semibold text-[10px]">
                              {exp.owner_id === 'shared' || !exp.owner_id ? '🏠 Household / Shared' : `👤 ${resolvedOwner}`}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="text-right">
                            <div className="font-bold text-[#002d1f] text-xs">{formatINR(exp.monthlyAmount)} / mo</div>
                            <div className="text-[10px] text-[#404944]">{formatINR(Number(exp.monthlyAmount || 0) * 12, true)} / yr</div>
                          </div>
                          <button 
                            type="button"
                            onClick={() => handleStartEditExpense(exp)}
                            className="text-[#725c00] hover:text-[#544300] p-1 rounded hover:bg-amber-50 cursor-pointer bg-transparent border-none flex items-center"
                            title="Edit Category"
                          >
                            <span className="material-symbols-outlined text-[16px]">edit</span>
                          </button>
                          <button 
                            type="button"
                            onClick={() => handleDeleteExpense(exp.id)}
                            className="text-[#ba1a1a] hover:text-red-800 p-1 rounded hover:bg-rose-50 cursor-pointer bg-transparent border-none flex items-center"
                            title="Delete"
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-4 text-center bg-[#f8faf6] rounded-xl border border-dashed border-[#bfc9c2]/40 p-3">
                  <span className="material-symbols-outlined text-xl text-[#727974] mb-0.5">shopping_cart</span>
                  <div className="text-xs font-bold text-[#191c1a]">No Custom Expense Categories Added</div>
                  <div className="text-[10px] text-[#404944] mt-0.5">Add living expenses, rent, utilities, and discretionary spending below.</div>
                </div>
              )}
            </div>

            {/* SECTION C: Add / Update Custom Category Form */}
            <form onSubmit={handleSaveExpense} className="space-y-3 pt-3 border-t border-[#bfc9c2]/30">
              <div className="flex justify-between items-center">
                <h4 className="text-xs font-bold text-[#404944] uppercase tracking-wider">
                  {editingItem ? 'Edit Expense Category' : 'Add Custom Expense Category'}
                </h4>
                {editingItem && (
                  <button 
                    type="button" 
                    onClick={handleCancelEditExpense}
                    className="text-[11px] text-[#ba1a1a] font-bold hover:underline cursor-pointer bg-transparent border-none"
                  >
                    ✕ Cancel Edit Mode
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <input 
                  type="text" 
                  placeholder="Category (e.g. Rent, Groceries)"
                  value={formExpense.name}
                  onChange={e => setFormExpense({ ...formExpense, name: e.target.value })}
                  className="px-3 py-2 border border-[#bfc9c2] rounded-lg text-xs focus:outline-none focus:border-[#1b6b51]"
                  required
                />
                <IndianNumberInput 
                  placeholder={isUS ? "Monthly Amount ($)" : "Monthly Amount (₹)"}
                  value={formExpense.monthlyAmount}
                  onChange={val => setFormExpense({ ...formExpense, monthlyAmount: val })}
                  className="px-3 py-2 border border-[#bfc9c2] rounded-lg text-xs focus:outline-none focus:border-[#1b6b51]"
                  required
                />
                <select
                  value={formExpense.owner_id || 'shared'}
                  onChange={e => {
                    const val = e.target.value;
                    const selectedO = (owners || []).find(o => String(o.id) === String(val));
                    setFormExpense({
                      ...formExpense,
                      owner_id: val,
                      owner: val === 'shared' ? 'Household / Shared' : (selectedO?.name || 'Household')
                    });
                  }}
                  className="px-2.5 py-2 border border-[#bfc9c2] rounded-lg text-xs bg-white focus:outline-none focus:border-[#1b6b51]"
                >
                  <option value="shared">🏠 Household / Shared</option>
                  {(owners || []).map(o => (
                    <option key={o.id} value={o.id}>
                      👤 {o.name} {o.relationship ? `(${o.relationship})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button 
                  type="button" 
                  onClick={() => {
                    handleCancelEditExpense();
                    setActiveModal(null);
                  }} 
                  className="px-4 py-2 border border-[#bfc9c2] rounded-lg text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
                <button 
                  type="submit" 
                  className="px-4 py-2 bg-[#1b6b51] text-white rounded-lg text-xs font-bold hover:bg-[#14533e] cursor-pointer flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[15px]">{editingItem ? 'check' : 'add'}</span>
                  {editingItem ? 'Update Category' : 'Add Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>,
      document.body
    ) : null)}

      {/* ─── MODAL 4: LIFE EVENTS ─────────────────────────────────────────────── */}
      {activeModal === 'life_events' && (typeof document !== 'undefined' ? createPortal(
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
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            backgroundColor: 'rgba(0, 31, 21, 0.72)'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleCancelEditLifeEvent();
              setActiveModal(null);
            }
          }}
        >
          <div 
            className="relative bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#bfc9c2]/40 max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden animate-fadeIn my-auto z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 sm:p-6 pb-4 border-b border-[#bfc9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] flex justify-between items-center shrink-0">
              <h3 className="text-lg font-bold text-[#002d1f] flex items-center gap-2 m-0">
                <span className="material-symbols-outlined text-[#ba1a1a]">flag</span>
                Manage Planned Life Events
              </h3>
              <button 
                type="button"
                onClick={() => {
                  handleCancelEditLifeEvent();
                  setActiveModal(null);
                }} 
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-xl">close</span>
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 custom-scrollbar overscroll-contain">

            {lifeEvents.length > 0 ? (
              <div className="space-y-2 max-h-[240px] overflow-y-auto mb-4 pr-1">
                {lifeEvents.map(evt => {
                  const resolvedName = evt.owner_id === 'shared' || !evt.owner_id ? 'All Family' : getOwnerName(evt.owner_id, evt.owner);
                  return (
                    <div key={evt.id} className={`flex items-center justify-between p-3 rounded-lg border text-sm transition-all ${
                      editingItem?.id === evt.id 
                        ? 'bg-rose-50/60 border-[#ba1a1a]' 
                        : 'bg-[#f8faf6] border-[#bfc9c2]/30'
                    }`}>
                      <div>
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded bg-[#e1f0da] flex items-center justify-center text-[#1b6b51] shrink-0">
                            <span className="material-symbols-outlined text-[14px] leading-none select-none">
                              {getLifeEventIcon(evt.category, evt.name || evt.eventName)}
                            </span>
                          </div>
                          <span className="font-bold text-[#002d1f]">{evt.year}</span>
                          <span className="font-semibold text-[#191c1a]">{toTitleCase(evt.name || evt.eventName || 'Life Event')}</span>
                          {editingItem?.id === evt.id && (
                            <span className="px-1.5 py-0.2 bg-[#ba1a1a] text-white text-[9px] font-bold rounded">Editing</span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#404944] ml-8 mt-0.5">
                          <span className="px-1.5 py-0.2 bg-white rounded border border-[#bfc9c2]/40 font-semibold text-[10px]">
                            {evt.owner_id === 'shared' || !evt.owner_id ? '👨‍👩‍👧‍👦 All Family' : `👤 ${resolvedName}`}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {(() => {
                          const costToday = Number(evt.cost_today ?? evt.amount ?? 0);
                          const currentYear = new Date().getFullYear();
                          const yearsAhead = Math.max(0, Number(evt.year || currentYear) - currentYear);
                          const inflatedCost = Math.round(costToday * Math.pow(1 + (Number(evt.inflation) || Number(safeAssumptions.inflationRate) || 0.06), yearsAhead));
                          return (
                            <div className="text-right mr-1">
                              <div className="font-bold text-xs text-[#002d1f]">
                                {formatINR(costToday, true)} <span className="text-[9px] font-normal text-[#727974]">(Today's Value)</span>
                              </div>
                              <div className="text-[10px] font-semibold text-[#1b6b51]">
                                • {formatINR(inflatedCost, true)} <span className="text-[8px] text-[#404944]">(Estimated {evt.year} Cost)</span>
                              </div>
                            </div>
                          );
                        })()}
                        <button 
                          type="button"
                          onClick={() => handleStartEditLifeEvent(evt)}
                          className="text-[#1b6b51] hover:text-[#002d1f] p-1 rounded hover:bg-[#e1f0da] cursor-pointer bg-transparent border-none flex items-center"
                          title="Edit Life Event"
                        >
                          <span className="material-symbols-outlined text-[18px]">edit</span>
                        </button>
                        <button 
                          type="button"
                          onClick={() => handleDeleteLifeEvent(evt.id)}
                          className="text-[#ba1a1a] hover:text-red-800 p-1 rounded hover:bg-rose-50 cursor-pointer bg-transparent border-none flex items-center"
                          title="Delete"
                        >
                          <span className="material-symbols-outlined text-[18px]">delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-6 text-center bg-[#f8faf6] rounded-xl border border-dashed border-[#bfc9c2]/40 p-4 mb-4">
                <span className="material-symbols-outlined text-2xl text-[#727974] mb-1">flag</span>
                <div className="text-xs font-bold text-[#191c1a]">No Planned Life Events Added</div>
                <div className="text-[11px] text-[#404944] mt-0.5">Add major goals like higher education, weddings, or property purchases below.</div>
              </div>
            )}

            <form onSubmit={handleSaveLifeEvent} className="space-y-3 pt-3 border-t border-[#bfc9c2]/30">
              <div className="flex justify-between items-center">
                <h4 className="text-xs font-bold text-[#404944] uppercase tracking-wider">
                  {editingItem ? 'Edit Planned Life Event' : 'Add Planned Life Event'}
                </h4>
                {editingItem && (
                  <button 
                    type="button" 
                    onClick={handleCancelEditLifeEvent}
                    className="text-[11px] text-[#ba1a1a] font-bold hover:underline cursor-pointer bg-transparent border-none"
                  >
                    ✕ Cancel Edit Mode
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm">
                <input 
                  type="text" 
                  placeholder="Event (e.g. Higher Ed)"
                  value={formEvent.name}
                  onChange={e => setFormEvent({ ...formEvent, name: e.target.value })}
                  className="px-3 py-2 border border-[#bfc9c2] rounded-lg text-xs focus:outline-none focus:border-[#1b6b51]"
                  required
                />
                <input 
                  type="number" 
                  placeholder="Year (e.g. 2035)"
                  value={formEvent.year}
                  onChange={e => setFormEvent({ ...formEvent, year: e.target.value })}
                  className="px-3 py-2 border border-[#bfc9c2] rounded-lg text-xs focus:outline-none focus:border-[#1b6b51]"
                  required
                />
                <IndianNumberInput 
                  placeholder={isUS ? "Amount ($)" : "Amount (₹)"}
                  value={formEvent.amount}
                  onChange={val => setFormEvent({ ...formEvent, amount: val })}
                  className="px-3 py-2 border border-[#bfc9c2] rounded-lg text-xs focus:outline-none focus:border-[#1b6b51]"
                  required
                />
                <select
                  value={formEvent.owner_id || ''}
                  onChange={e => {
                    const val = e.target.value;
                    const selectedO = (owners || []).find(o => String(o.id) === String(val));
                    setFormEvent({
                      ...formEvent,
                      owner_id: val,
                      owner: val === 'shared' ? 'All Family' : (selectedO?.name || primaryOwner?.name || 'Primary Member')
                    });
                  }}
                  className="px-2.5 py-2 border border-[#bfc9c2] rounded-lg text-xs bg-white focus:outline-none focus:border-[#1b6b51]"
                >
                  <option value="shared">👨‍👩‍👧‍👦 All Family</option>
                  {(owners || []).map(o => (
                    <option key={o.id} value={o.id}>
                      👤 {o.name} {o.relationship ? `(${o.relationship})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button 
                  type="button" 
                  onClick={() => {
                    handleCancelEditLifeEvent();
                    setActiveModal(null);
                  }} 
                  className="px-4 py-2 border border-[#bfc9c2] rounded-lg text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
                <button 
                  type="submit" 
                  className="px-4 py-2 bg-[#1b6b51] text-white rounded-lg text-xs font-bold hover:bg-[#14533e] cursor-pointer flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[15px]">{editingItem ? 'check' : 'add'}</span>
                  {editingItem ? 'Update Event' : 'Add Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>,
      document.body
    ) : null)}

      {/* ─── MODAL 5: FINANCIAL ASSETS BREAKDOWN (Live Holdings) ────────────────── */}
      {activeModal === 'financial_assets' && (typeof document !== 'undefined' ? createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4"
          style={{
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            backgroundColor: 'rgba(0, 31, 21, 0.72)'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveModal(null);
          }}
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#bfc9c2]/40 max-w-lg w-full overflow-hidden flex flex-col my-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center p-5 border-b border-[#bfc9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4]">
              <h3 className="text-base sm:text-lg font-bold text-[#002d1f] flex items-center gap-2 m-0">
                <span className="material-symbols-outlined text-[#1b6b51]">pie_chart</span>
                Live Financial Assets Allocation
              </h3>
              <button 
                type="button" 
                onClick={() => setActiveModal(null)} 
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto max-h-[70vh]">
              <div className="text-sm text-[#404944] bg-[#f8faf6] p-3 rounded-xl border border-[#bfc9c2]/30 flex items-center justify-between">
                <span>Total Live Financial Assets:</span>
                <span className="font-extrabold text-[#002d1f] text-base sm:text-lg">{formatINR(liveCorpusData.financialAssets, true)}</span>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex justify-between p-3 bg-white rounded-xl border border-[#bfc9c2]/30 shadow-xs">
                  <span className="text-[#404944] font-medium">1. Mutual Funds</span>
                  <span className="font-bold text-[#002d1f]">{formatINR(liveCorpusData.mf, true)}</span>
                </div>
                <div className="flex justify-between p-3 bg-white rounded-xl border border-[#bfc9c2]/30 shadow-xs">
                  <span className="text-[#404944] font-medium">2. Direct Equities (Stocks)</span>
                  <span className="font-bold text-[#002d1f]">{formatINR(liveCorpusData.stocks, true)}</span>
                </div>
                <div className="flex justify-between p-3 bg-white rounded-xl border border-[#bfc9c2]/30 shadow-xs">
                  <span className="text-[#404944] font-medium">3. Retirals (EPF/NPS/PPF)</span>
                  <span className="font-bold text-[#002d1f]">{formatINR(liveCorpusData.retirals, true)}</span>
                </div>
                <div className="flex justify-between p-3 bg-white rounded-xl border border-[#bfc9c2]/30 shadow-xs">
                  <span className="text-[#404944] font-medium">4. Fixed Deposits &amp; Savings</span>
                  <span className="font-bold text-[#002d1f]">{formatINR(liveCorpusData.fd + liveCorpusData.savings, true)}</span>
                </div>
                <div className="flex justify-between p-3 bg-white rounded-xl border border-[#bfc9c2]/30 shadow-xs">
                  <span className="text-[#404944] font-medium">5. Bonds, Commodities &amp; PMS</span>
                  <span className="font-bold text-[#002d1f]">{formatINR(liveCorpusData.bonds + liveCorpusData.commodities + liveCorpusData.pms, true)}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-between items-center p-4 border-t border-[#bfc9c2]/30 bg-[#f8faf6]">
              <button 
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  if (onNavigateToTab) onNavigateToTab('assets');
                  if (onNavigateToSection) onNavigateToSection('assets');
                }} 
                className="px-4 py-2 bg-[#002d1f] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-[#002116] border-none transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">account_balance_wallet</span>
                Open Asset Workspace
              </button>
              <button 
                type="button" 
                onClick={() => setActiveModal(null)} 
                className="px-5 py-2 bg-[#1b6b51] hover:bg-[#14533f] text-white rounded-xl text-xs font-bold cursor-pointer border-none transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      ) : null)}

      {/* ─── MODAL: ONE-TIME EXPENSE GAP POPUP ──────────────────────────────────── */}
      {showExpenseGapPopup && (typeof document !== 'undefined' ? createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4"
          style={{
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            backgroundColor: 'rgba(0, 31, 21, 0.72)'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowExpenseGapPopup(false);
          }}
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#bfc9c2]/40 max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-200 my-auto">
            <div className="flex items-start gap-3.5 mb-4">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-800 shrink-0">
                <span className="material-symbols-outlined text-2xl">warning</span>
              </div>
              <div className="flex-1">
                <div className="flex justify-between items-start">
                  <h3 className="text-xs font-black text-[#573500] uppercase tracking-wide">
                    LIMITED EXPENSE DATA AFFECTING PROJECTIONS & SUCCESS PROBABILITY
                  </h3>
                  <button 
                    type="button"
                    onClick={() => setShowExpenseGapPopup(false)} 
                    className="w-7 h-7 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0 ml-2"
                  >
                    ✕
                  </button>
                </div>
                <p className="text-xs text-[#6e4400] mt-2.5 leading-relaxed font-medium">
                  Your plan currently assumes <strong>{formatINR(calculations.monthlyExpenseAtRetirement, true)}/month</strong> in retirement expenses, based on limited expense data (mostly insurance premiums). Add your real household expenses for an accurate projection — your actual retirement spending is likely much higher.
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-[#f8faf6] rounded-2xl border border-[#bfc9c2]/30 mb-5 text-xs text-[#404944] space-y-2">
              <div className="flex justify-between">
                <span>Insurance Premiums:</span>
                <span className="font-bold text-[#002d1f]">{formatINR(liveInsuranceAnnualPremium, true)} / yr</span>
              </div>
              <div className="flex justify-between">
                <span>Total Tracked Expenses:</span>
                <span className="font-bold text-[#002d1f]">{formatINR(totalAnnualExpenses, true)} / yr</span>
              </div>
              <div className="flex justify-between border-t border-[#bfc9c2]/20 pt-1.5">
                <span>Expense at Ret. (Age {safeAssumptions.retirementAge}):</span>
                <span className="font-bold text-[#ba1a1a]">{formatINR(calculations.monthlyExpenseAtRetirement, true)} / mo</span>
              </div>
            </div>

            <div className="flex gap-2.5 justify-end">
              <button 
                type="button" 
                onClick={() => setShowExpenseGapPopup(false)}
                className="px-4 py-2 text-xs font-bold text-[#404944] hover:text-[#191c1a] border border-[#bfc9c2]/50 hover:bg-[#ecefeb] rounded-xl transition-colors cursor-pointer"
              >
                Dismiss
              </button>
              <button 
                type="button" 
                onClick={() => {
                  setShowExpenseGapPopup(false);
                  handleCancelEditExpense();
                  setActiveModal('expenses');
                }}
                className="px-4 py-2 bg-[#805000] hover:bg-[#664000] text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer border-none shadow-xs"
              >
                <span className="material-symbols-outlined text-[15px]">add</span>
                Add Household Expenses
              </button>
            </div>
          </div>
        </div>,
        document.body
      ) : null)}

      {/* ─── MODAL: YEAR-BY-YEAR CASH FLOW & WEALTH SCHEDULE ─────────────────── */}
      {activeModal === 'schedule' && (typeof document !== 'undefined' ? createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6"
          style={{
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            backgroundColor: 'rgba(0, 31, 21, 0.72)'
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveModal(null);
          }}
        >
          <div 
            className="bg-white rounded-2xl shadow-2xl border border-[#bfc9c2]/40 max-w-6xl w-full flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200"
            style={{ height: 'min(92vh, 880px)', maxHeight: '92vh' }}
            onClick={(e) => e.stopPropagation()}
          >
            
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-[#bfc9c2]/30 bg-[#f8faf6] shrink-0">
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3.5">
                
                {/* Top Left: Close Button + Title */}
                <div className="flex items-center gap-3">
                  <button 
                    type="button"
                    onClick={() => setActiveModal(null)} 
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[#404944] hover:text-[#002d1f] hover:bg-[#e1f0da] border border-[#bfc9c2]/50 bg-white transition-all cursor-pointer shadow-2xs shrink-0 active:scale-95"
                    title="Close (Esc)"
                    aria-label="Close modal"
                  >
                    <span className="material-symbols-outlined text-[20px]">close</span>
                  </button>

                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#e1f0da] flex items-center justify-center text-[#1b6b51] shrink-0">
                      <span className="material-symbols-outlined text-[22px]">calendar_view_month</span>
                    </div>
                    <div>
                      <h3 className="text-lg sm:text-xl font-extrabold text-[#002d1f] tracking-tight leading-tight">
                        Year-by-Year Retirement Cash Flow &amp; Wealth Schedule
                      </h3>
                      <p className="text-[11px] text-[#404944] mt-0.5 hidden sm:block">
                        Canonical simulation modeling opening liquid assets, annual earnings, inflation living costs, life events &amp; physical real estate.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Controls: All in ONE single line and properly aligned */}
                <div className="flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto no-scrollbar">
                  {/* Real Estate Mode Toggle */}
                  <div className="flex items-center bg-white border border-[#bfc9c2]/60 rounded-lg p-0.5 text-xs shadow-2xs shrink-0">
                    <button 
                      type="button"
                      onClick={() => setScheduleREMode('appreciated')}
                      className={`px-3 py-1.5 rounded-md font-bold text-xs transition-colors cursor-pointer border-none whitespace-nowrap ${
                        scheduleREMode === 'appreciated' ? 'bg-[#002d1f] text-white shadow-2xs' : 'text-[#404944] hover:text-[#191c1a]'
                      }`}
                    >
                      4% RE Growth
                    </button>
                    <button 
                      type="button"
                      onClick={() => setScheduleREMode('constant')}
                      className={`px-3 py-1.5 rounded-md font-bold text-xs transition-colors cursor-pointer border-none whitespace-nowrap ${
                        scheduleREMode === 'constant' ? 'bg-[#002d1f] text-white shadow-2xs' : 'text-[#404944] hover:text-[#191c1a]'
                      }`}
                    >
                      Constant RE
                    </button>
                  </div>

                  {/* Unit Selector */}
                  <div className="flex items-center bg-white border border-[#bfc9c2]/60 rounded-lg p-0.5 text-xs shadow-2xs shrink-0">
                    <button 
                      type="button"
                      onClick={() => setScheduleUnit('cr')}
                      className={`px-3 py-1.5 rounded-md font-bold text-xs transition-colors cursor-pointer border-none whitespace-nowrap ${
                        scheduleUnit === 'cr' ? 'bg-[#1b6b51] text-white shadow-2xs' : 'text-[#404944] hover:text-[#191c1a]'
                      }`}
                    >
                      {isUS ? '$ Millions' : '₹ Cr'}
                    </button>
                    <button 
                      type="button"
                      onClick={() => setScheduleUnit('lakh')}
                      className={`px-3 py-1.5 rounded-md font-bold text-xs transition-colors cursor-pointer border-none whitespace-nowrap ${
                        scheduleUnit === 'lakh' ? 'bg-[#1b6b51] text-white shadow-2xs' : 'text-[#404944] hover:text-[#191c1a]'
                      }`}
                    >
                      {isUS ? '$ Thousands' : '₹ Lakh'}
                    </button>
                    <button 
                      type="button"
                      onClick={() => setScheduleUnit('inr')}
                      className={`px-3 py-1.5 rounded-md font-bold text-xs transition-colors cursor-pointer border-none whitespace-nowrap ${
                        scheduleUnit === 'inr' ? 'bg-[#1b6b51] text-white shadow-2xs' : 'text-[#404944] hover:text-[#191c1a]'
                      }`}
                    >
                      {isUS ? 'Exact $' : 'Exact ₹'}
                    </button>
                  </div>

                  {/* CSV Export Button */}
                  <button 
                    type="button"
                    onClick={handleExportScheduleCSV}
                    className="h-8 px-3.5 bg-white border border-[#bfc9c2]/80 text-[#002d1f] hover:bg-[#e1f0da] rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0 whitespace-nowrap active:scale-[0.98] transition-all"
                    title="Export Schedule to CSV"
                  >
                    <span className="material-symbols-outlined text-[16px] text-[#1b6b51] shrink-0">download</span>
                    <span>Export CSV</span>
                  </button>
                </div>

              </div>
            </div>

            {/* Modal Body & Milestone Overview Cards */}
            <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6">
              
              {/* Top Key Milestones Summary (Matching Word Doc Milestones) */}
              {(() => {
                const retM = yearByYearSchedule.find(r => r.age === Number(safeAssumptions.retirementAge)) || yearByYearSchedule[0];
                const age70M = yearByYearSchedule.find(r => r.age === 70) || yearByYearSchedule[Math.min(yearByYearSchedule.length - 1, 14)];
                const age80M = yearByYearSchedule.find(r => r.age === 80) || yearByYearSchedule[Math.min(yearByYearSchedule.length - 1, 24)];
                const termM = yearByYearSchedule[yearByYearSchedule.length - 1];

                const formatM = (val) => formatINR(val, true);

                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {/* Milestone 1: At Retirement */}
                    <div className="p-3.5 bg-[#e1f0da]/40 border border-[#1b6b51]/30 rounded-xl flex flex-col justify-between shadow-2xs">
                      <div>
                        <div className="flex items-center justify-between text-[10px] font-black uppercase text-[#1b6b51] tracking-wider mb-1">
                          <span>AT RETIREMENT (AGE {safeAssumptions.retirementAge})</span>
                          <span className="material-symbols-outlined text-[14px]">flag</span>
                        </div>
                        <div className="text-lg font-extrabold text-[#002d1f]">
                          {formatM(scheduleREMode === 'appreciated' ? retM?.totalNetWorthAppreciated : retM?.totalNetWorthConstant)}
                        </div>
                        <div className="text-[11px] text-[#404944] mt-1 space-y-0.5">
                          <div className="flex justify-between">
                            <span>Liquid Assets:</span>
                            <span className="font-bold text-[#002d1f]">{formatM(retM?.closingLiquid)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Real Estate:</span>
                            <span className="font-bold text-[#725c00]">{formatM(scheduleREMode === 'appreciated' ? retM?.realEstateAppreciated : retM?.realEstateConstant)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Milestone 2: At Age 70 */}
                    <div className="p-3.5 bg-white border border-[#bfc9c2]/40 rounded-xl flex flex-col justify-between shadow-2xs">
                      <div>
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#404944] tracking-wider mb-1">
                          <span>AT AGE 70</span>
                          <span className="material-symbols-outlined text-[14px]">schedule</span>
                        </div>
                        <div className="text-lg font-extrabold text-[#002d1f]">
                          {formatM(scheduleREMode === 'appreciated' ? age70M?.totalNetWorthAppreciated : age70M?.totalNetWorthConstant)}
                        </div>
                        <div className="text-[11px] text-[#404944] mt-1 space-y-0.5">
                          <div className="flex justify-between">
                            <span>Liquid Assets:</span>
                            <span className="font-bold text-[#002d1f]">{formatM(age70M?.closingLiquid)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Real Estate:</span>
                            <span className="font-bold text-[#725c00]">{formatM(scheduleREMode === 'appreciated' ? age70M?.realEstateAppreciated : age70M?.realEstateConstant)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Milestone 3: At Age 80 */}
                    <div className="p-3.5 bg-white border border-[#bfc9c2]/40 rounded-xl flex flex-col justify-between shadow-2xs">
                      <div>
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#404944] tracking-wider mb-1">
                          <span>AT AGE 80</span>
                          <span className="material-symbols-outlined text-[14px]">timeline</span>
                        </div>
                        <div className="text-lg font-extrabold text-[#002d1f]">
                          {formatM(scheduleREMode === 'appreciated' ? age80M?.totalNetWorthAppreciated : age80M?.totalNetWorthConstant)}
                        </div>
                        <div className="text-[11px] text-[#404944] mt-1 space-y-0.5">
                          <div className="flex justify-between">
                            <span>Liquid Assets:</span>
                            <span className="font-bold text-[#002d1f]">{formatM(age80M?.closingLiquid)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Real Estate:</span>
                            <span className="font-bold text-[#725c00]">{formatM(scheduleREMode === 'appreciated' ? age80M?.realEstateAppreciated : age80M?.realEstateConstant)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Milestone 4: Terminal at Target Age */}
                    <div className="p-3.5 bg-white border border-[#bfc9c2]/40 rounded-xl flex flex-col justify-between shadow-2xs">
                      <div>
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#404944] tracking-wider mb-1">
                          <span>AT LIFE EXPECTANCY (AGE {safeAssumptions.targetAge})</span>
                          <span className="material-symbols-outlined text-[14px]">elderly</span>
                        </div>
                        <div className="text-lg font-extrabold text-[#002d1f]">
                          {formatM(scheduleREMode === 'appreciated' ? termM?.totalNetWorthAppreciated : termM?.totalNetWorthConstant)}
                        </div>
                        <div className="text-[11px] text-[#404944] mt-1 space-y-0.5">
                          <div className="flex justify-between">
                            <span>Liquid Assets:</span>
                            <span className="font-bold text-[#002d1f]">{formatM(termM?.closingLiquid)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Real Estate:</span>
                            <span className="font-bold text-[#725c00]">{formatM(scheduleREMode === 'appreciated' ? termM?.realEstateAppreciated : termM?.realEstateConstant)}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Full Projection Table */}
              <div className="border border-[#bfc9c2]/40 rounded-xl overflow-hidden shadow-xs bg-white">
                <div className="overflow-x-auto max-h-[50vh]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#f1f4f0] text-[#002d1f] sticky top-0 z-10 border-b border-[#bfc9c2]/40 shadow-2xs">
                      <tr className="font-extrabold text-[11px]">
                        <th className="py-3 px-3">YEAR</th>
                        <th className="py-3 px-2 text-center">AGE</th>
                        <th className="py-3 px-2 text-center">PHASE</th>
                        <th className="py-3 px-3 text-right">OPENING LIQUID</th>
                        <th className="py-3 px-3 text-right">EARNINGS / INFLOW</th>
                        <th className="py-3 px-3 text-right">EXPENSE</th>
                        <th className="py-3 px-3 text-right">RETURN ({(safeAssumptions.preRetirementRate * 100).toFixed(0)}% / {(safeAssumptions.postRetirementRate * 100).toFixed(0)}%)</th>
                        <th className="py-3 px-3 text-right">LIFE EVENTS</th>
                        <th className="py-3 px-3 text-right bg-[#e1f0da]/40">CLOSING LIQUID</th>
                        <th className="py-3 px-3 text-right">REAL ESTATE {scheduleREMode === 'appreciated' ? '(@ 4%)' : '(CONST.)'}</th>
                        <th className="py-3 px-3 text-right bg-[#002d1f] text-white">TOTAL NET WORTH</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#bfc9c2]/20 font-medium">
                      {yearByYearSchedule.map((row) => {
                        const isRetAge = row.age === Number(safeAssumptions.retirementAge);
                        const isMilestoneAge = [70, 75, 80, 85, Number(safeAssumptions.targetAge)].includes(row.age);

                        const fmt = (val) => {
                          if (val === undefined || val === null || isNaN(val)) return '—';
                          if (val === 0) return '—';
                          if (isUS) {
                            if (scheduleUnit === 'cr') return `${currencySymbol}${(val / 1000000).toFixed(2)} M`;
                            if (scheduleUnit === 'lakh') return `${currencySymbol}${(val / 1000).toFixed(1)} K`;
                            return `${currencySymbol}${Math.round(val).toLocaleString('en-US')}`;
                          }
                          if (scheduleUnit === 'cr') return `₹${(val / 10000000).toFixed(2)} Cr`;
                          if (scheduleUnit === 'lakh') return `₹${(val / 100000).toFixed(2)} L`;
                          return `₹${Math.round(val).toLocaleString('en-IN')}`;
                        };

                        const reVal = scheduleREMode === 'appreciated' ? row.realEstateAppreciated : row.realEstateConstant;
                        const totVal = scheduleREMode === 'appreciated' ? row.totalNetWorthAppreciated : row.totalNetWorthConstant;

                        return (
                          <tr 
                            key={row.year} 
                            className={`transition-colors ${
                              isRetAge 
                                ? 'bg-emerald-50/80 font-bold' 
                                : isMilestoneAge 
                                ? 'bg-amber-50/40' 
                                : 'hover:bg-[#f8faf6]'
                            }`}
                          >
                            <td className="py-2.5 px-3 font-bold text-[#002d1f]">{row.year}</td>
                            <td className="py-2.5 px-2 text-center font-bold">{row.age}</td>
                            <td className="py-2.5 px-2 text-center">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                isRetAge 
                                  ? 'bg-[#1b6b51] text-white' 
                                  : row.phase === 'Accumulation' 
                                  ? 'bg-[#e1f0da] text-[#1b6b51]' 
                                  : 'bg-sky-100 text-sky-800'
                              }`}>
                                {isRetAge ? 'Retirement' : row.phase}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-700">{fmt(row.openingLiquid)}</td>
                            <td className="py-2.5 px-3 text-right font-mono text-emerald-700">
                              {row.earnings > 0 ? `+${fmt(row.earnings)}` : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-amber-700">
                              {row.livingExpense > 0 ? `-${fmt(row.livingExpense)}` : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-[#002d1f]">
                              +{fmt(row.investmentReturn)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-rose-700">
                              {row.lifeEventsCost > 0 ? (
                                <span className="font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                                  -{fmt(row.lifeEventsCost)}
                                </span>
                              ) : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-[#002d1f] bg-[#e1f0da]/30">
                              {fmt(row.closingLiquid)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-[#725c00]">
                              {fmt(reVal)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-extrabold text-[#002d1f] bg-[#f8faf6]">
                              {fmt(totVal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Methodology & Actuarial Formula Audit Callout */}
              <div className="p-4 bg-[#f8faf6] rounded-xl border border-[#bfc9c2]/40 text-xs text-[#404944] space-y-2">
                <div className="flex items-center gap-1.5 font-extrabold text-[#002d1f] text-xs uppercase tracking-wider">
                  <span className="material-symbols-outlined text-[16px] text-[#1b6b51]">verified</span>
                  Mathematical Formulas &amp; Actuarial Engine Specification
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] leading-relaxed pt-1">
                  <div>
                    <strong className="text-[#002d1f]">1. Liquid Compounding &amp; Drawdown:</strong>
                    <div className="font-mono text-[10px] bg-white p-1.5 rounded border border-[#bfc9c2]/30 mt-0.5 text-[#002d1f]">
                      ClosingLiquid(t) = OpeningLiquid(t) + Return(t) + Earnings(t) - LivingExpenses(t) - LifeEvents(t)
                    </div>
                  </div>
                  <div>
                    <strong className="text-[#002d1f]">2. Physical Real Estate Appreciation:</strong>
                    <div className="font-mono text-[10px] bg-white p-1.5 rounded border border-[#bfc9c2]/30 mt-0.5 text-[#725c00]">
                      RealEstate(t) = RealEstate(t-1) × (1 + 4% Appreciation) [Tracked separately from Liquid Pool]
                    </div>
                  </div>
                  <div>
                    <strong className="text-[#002d1f]">3. Inflation-Adjusted Living Expenses:</strong>
                    <div className="font-mono text-[10px] bg-white p-1.5 rounded border border-[#bfc9c2]/30 mt-0.5 text-amber-800">
                      LivingExpense(t) = CurrentExpense × (1 + {(safeAssumptions.inflationRate * 100).toFixed(1)}%)^(Year - {new Date().getFullYear()})
                    </div>
                  </div>
                  <div>
                    <strong className="text-[#002d1f]">4. Total Net Worth Balance:</strong>
                    <div className="font-mono text-[10px] bg-white p-1.5 rounded border border-[#bfc9c2]/30 mt-0.5 text-[#002d1f]">
                      TotalNetWorth(t) = ClosingLiquid(t) + RealEstate(t) - Liabilities(t)
                    </div>
                  </div>
                </div>
              </div>

            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-[#bfc9c2]/30 flex justify-between items-center bg-[#f8faf6] shrink-0">
              <div className="text-xs text-[#404944] font-medium">
                Showing {yearByYearSchedule.length} years of projection (Age {safeAssumptions.currentAge || defaultUserAge} → {safeAssumptions.targetAge || 95})
              </div>
              <button 
                type="button" 
                onClick={() => setActiveModal(null)} 
                className="px-5 py-2 bg-[#002d1f] text-white rounded-lg text-xs font-bold hover:bg-[#002116] cursor-pointer border-none shadow-xs"
              >
                Done
              </button>
            </div>

          </div>
        </div>,
        document.body
      ) : null)}

      {/* Kids Education Financial Forecast Modal */}
      <KidsEducationForecastModal
        isOpen={showKidsEduModal}
        onClose={() => setShowKidsEduModal(false)}
        owners={owners}
        showToast={showToast}
      />

    </div>
  );
}

