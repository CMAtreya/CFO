import { useState, useEffect, useMemo, useContext } from 'react';
import { createPortal } from 'react-dom';
import { theme } from '../utils/constants';
import { DB } from '../utils/db';
import { today, genId, daysUntil, fmtDaysUntil, parseCSVLine } from '../utils/formatters';
import { ConfirmDialog, ownerName, SectionNavigationContext, IndianNumberInput, useModalScrollLock } from './SharedComponents';
import * as XLSX from 'xlsx';
import { validateImportFile, downloadImportTemplate, extractSheetRows, getImportRowVal, parseExcelDate } from '../utils/importSchemas';
import { exportStyledReport } from '../utils/excelStyler';
import { ImportConfirmModal } from './ImportConfirmModal';

import { formatCurrencyLocalized, getCurrencySymbol, getDepositInsuranceInfo, formatDateLocalized, getRegionVariant } from '../utils/localeConfig';
import { formatIndianNumber } from '../utils/numberFormat';
import { generateSmartFdRecommendations, INSTITUTIONAL_FD_DATA } from '../utils/fdRecommendationEngine';
import CompareBankFdModal from './CompareBankFdModal';
import { calculateFdPayout } from '../utils/fdLiveRatesService';

// Format currency according to active region
const formatIndianCurrency = (value, showSymbol = true, decimals = 0) => {
  const num = Number(value) || 0;
  const isUS = getRegionVariant() === 'US';
  const sym = isUS ? '$' : '₹';
  const locale = isUS ? 'en-US' : 'en-IN';
  const formatted = num.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return showSymbol ? `${sym}${formatted}` : formatted;
};

// Format raw input value as number string with regional comma grouping
const formatIndianNumberString = (val) => {
  return formatIndianNumber(val);
};

// Helper to calculate linear accrued value down to the millisecond
const getLiveAccruedValue = (fd) => {
  const principal = Number(fd.principal) || 0;
  const rate = Number(fd.rate) || 0;
  const start = new Date(fd.investedDate).getTime();
  const end = new Date(fd.maturityDate).getTime();
  const now = Date.now();

  if (now <= start) return principal;

  const maturityAmt = Number(fd.maturityAmt) || (principal + (principal * (rate / 100) * ((end - start) / (365 * 24 * 3600 * 1000))));

  if (now >= end) return maturityAmt;

  const total = end - start;
  const elapsed = now - start;

  return principal + (maturityAmt - principal) * (elapsed / total);
};

const getBankStyle = (bankName, index) => {
  const name = bankName.toLowerCase();
  if (name.includes("icici")) {
    return { icon: "account_balance", bg: "bg-[#a6f2d1] text-[#00513b]", iconBg: "bg-[#065f46]/20" };
  } else if (name.includes("dbs")) {
    return { icon: "payments", bg: "bg-[#ffe081] text-[#564500]", iconBg: "bg-[#725c00]/20" };
  } else if (name.includes("yes")) {
    return { icon: "account_balance_wallet", bg: "bg-[#ffdad6] text-[#73332f]", iconBg: "bg-[#823f3a]/20" };
  } else if (name.includes("shriram")) {
    return { icon: "apartment", bg: "bg-[#e6e9e5] text-[#181c1a]", iconBg: "bg-[#3f4944]/20" };
  } else {
    const iconList = ["account_balance", "payments", "account_balance_wallet", "apartment"];
    const bgList = ["bg-[#a6f2d1] text-[#00513b]", "bg-[#ffe081] text-[#564500]", "bg-[#ffdad6] text-[#73332f]", "bg-[#e6e9e5] text-[#181c1a]"];
    const iconBgList = ["bg-[#065f46]/20", "bg-[#725c00]/20", "bg-[#823f3a]/20", "bg-[#3f4944]/20"];
    const idx = index % 4;
    return {
      icon: iconList[idx],
      bg: bgList[idx],
      iconBg: iconBgList[idx]
    };
  }
};

const INITIAL_FORM = {
  bankName: "",
  category: "Bank FD",
  fdNo: "",
  owner_id: "",
  nominee: "",
  principal: "",
  maturityAmt: "",
  rate: "",
  cumulative: 1,
  investedDate: today(),
  maturityDate: ""
};

export default function FDSection({ owners: dbOwners, showToast, onNavigateToSection, onNavigateToTab }) {
  const isUS = getRegionVariant() === 'US';
  const currencySymbol = getCurrencySymbol();
  const depositInsurance = getDepositInsuranceInfo();
  const [fds, setFds] = useState([]);
  const [pendingImport, setPendingImport] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedFD, setSelectedFD] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState([]);
  const [selectedStrategyTab, setSelectedStrategyTab] = useState('dicgc_yield');

  const [showCompareAllBanksModal, setShowCompareAllBanksModal] = useState(false);
  const [compareDepositAmount, setCompareDepositAmount] = useState(100000);
  const [compareInitialBankId, setCompareInitialBankId] = useState(null);

  useModalScrollLock(drawerOpen || !!deleteId || confirmClearAll || !!pendingImport || showCompareAllBanksModal);

  const openCompareModal = (depositAmount = 100000, bankId = null) => {
    setCompareDepositAmount(depositAmount || 100000);
    setCompareInitialBankId(bankId || null);
    setShowCompareAllBanksModal(true);
  };
  
  // Ticking state for live updates (static now)
  const [liveTime] = useState(Date.now());
  const [activeMemberIndex, setActiveMemberIndex] = useState(0);
  const [expandedCards, setExpandedCards] = useState({});

  const { goBack } = useContext(SectionNavigationContext) || {};

  // Fetch FD rows
  const loadFds = () => {
    const data = DB.get("fd") || [];
    setFds(data);
  };

  useEffect(() => {
    loadFds();
  }, []);

  const owners = useMemo(() => {
    return dbOwners || [];
  }, [dbOwners]);

  // Unified list of active Fixed Deposits
  const activeFds = useMemo(() => {
    return fds || [];
  }, [fds]);

  // Compute live accrued values
  const fdsWithLiveAccruals = useMemo(() => {
    return activeFds.map(fd => ({
      ...fd,
      liveValue: getLiveAccruedValue(fd)
    }));
  }, [activeFds, liveTime]);

  // Summary Metrics calculations with standardized quarterly compounding & accurate next maturity
  const summaryMetrics = useMemo(() => {
    const totalInvested = fdsWithLiveAccruals.reduce((sum, fd) => sum + (Number(fd.principal) || 0), 0);
    const liveTotalInvested = fdsWithLiveAccruals.reduce((sum, fd) => sum + (fd.liveValue || Number(fd.principal) || 0), 0);

    // Standardized Quarterly Compounding Maturity Formula A = P * (1 + r/400)^(4*t) if maturityAmt missing
    const totalMaturityAmt = fdsWithLiveAccruals.reduce((sum, fd) => {
      const p = Number(fd.principal) || 0;
      if (p <= 0) return sum;
      let m = Number(fd.maturityAmt) || 0;
      if (m <= 0) {
        const r = Number(fd.rate) || 0;
        let t = 1;
        const startVal = fd.startDate || fd.investedDate;
        if (startVal && fd.maturityDate) {
          const d1 = new Date(startVal);
          const d2 = new Date(fd.maturityDate);
          const diffMs = d2.getTime() - d1.getTime();
          if (diffMs > 0) t = diffMs / (1000 * 60 * 60 * 24 * 365.25);
        } else if (fd.tenureMonths) {
          t = Number(fd.tenureMonths) / 12;
        }
        m = Math.round(p * Math.pow(1 + r / 400, 4 * t));
      }
      return sum + m;
    }, 0);

    // Annual Interest Cashflow (Yearly Yield in INR)
    const annualInterest = fdsWithLiveAccruals.reduce((sum, fd) => {
      const p = Number(fd.principal) || 0;
      const r = Number(fd.rate) || 0;
      return sum + (p * (r / 100));
    }, 0);

    const weightedRateSum = fdsWithLiveAccruals.reduce((sum, fd) => sum + (Number(fd.principal) || 0) * (Number(fd.rate) || 0), 0);
    const avgRate = totalInvested > 0 ? (weightedRateSum / totalInvested) : 0;
    const effectiveAnnualYield = totalInvested > 0 ? (Math.pow(1 + avgRate / 400, 4) - 1) * 100 : 0;

    // Accurate Next Maturity calculation
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    
    // Sort active deposits with maturity dates
    const withDates = fdsWithLiveAccruals.filter(fd => fd.maturityDate);
    const futureMaturities = withDates
      .filter(fd => fd.maturityDate >= todayStr)
      .sort((a, b) => new Date(a.maturityDate) - new Date(b.maturityDate));

    const upcoming = futureMaturities.length > 0 ? futureMaturities[0] : (
      withDates.sort((a, b) => new Date(a.maturityDate) - new Date(b.maturityDate))[0]
    );

    const daysLeft = upcoming ? daysUntil(upcoming.maturityDate) : null;

    return {
      totalInvested,
      liveTotalInvested,
      totalMaturityAmt,
      annualInterest,
      effectiveAnnualYield,
      avgRate,
      nextMaturity: upcoming,
      nextMaturityDays: daysLeft
    };
  }, [fdsWithLiveAccruals]);

  // Liquidity Matrix Data Preparation (Dynamic without static fallback banks)
  const liquidityMatrix = useMemo(() => {
    const banks = [...new Set(activeFds.map(fd => fd.bankName).filter(Boolean))];

    const rows = owners.map(owner => {
      const ownerFds = activeFds.filter(fd => String(fd.owner_id) === String(owner.id));
      const bankContributions = banks.map(bank => {
        const sum = ownerFds
          .filter(fd => fd.bankName === bank)
          .reduce((s, fd) => s + (Number(fd.principal) || 0), 0);
        return { bank, sum };
      });
      const total = ownerFds.reduce((s, fd) => s + (Number(fd.principal) || 0), 0);
      const ownerDepositCount = ownerFds.length;
      
      const initials = (owner.name || "").split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2) || "FM";

      return {
        owner,
        initials,
        bankContributions,
        total,
        ownerDepositCount
      };
    });

    const bankTotals = banks.map(bank => {
      const sum = activeFds
        .filter(fd => fd.bankName === bank)
        .reduce((s, fd) => s + (Number(fd.principal) || 0), 0);
      return { bank, sum };
    });

    const grandTotal = activeFds.reduce((s, fd) => s + (Number(fd.principal) || 0), 0);

    return {
      banks,
      rows,
      bankTotals,
      grandTotal
    };
  }, [activeFds, owners]);

  // Concentration alert logic
  const concentrationAlert = useMemo(() => {
    if (activeFds.length === 0) return null;
    const totals = activeFds.reduce((acc, fd) => {
      acc[fd.bankName] = (acc[fd.bankName] || 0) + (Number(fd.principal) || 0);
      return acc;
    }, {});

    const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    const topBank = sorted[0];
    const secondBank = sorted[1];
    
    const totalInvested = summaryMetrics.totalInvested || 1;
    const topPct = topBank ? (topBank[1] / totalInvested) * 100 : 0;
    const secondPct = secondBank ? (secondBank[1] / totalInvested) * 100 : 0;
    const remainingPct = 100 - topPct - secondPct;

    // Check if any owner has total holdings in a single bank exceeding the insurance limit (FDIC $250K in US, DICGC 5L in IN)
    const dicgcViolations = [];
    const ownerBankTotals = {};
    activeFds.forEach(fd => {
      const key = `${fd.owner_id}_${fd.bankName}`;
      ownerBankTotals[key] = (ownerBankTotals[key] || 0) + (Number(fd.principal) || 0);
    });

    Object.entries(ownerBankTotals).forEach(([key, sum]) => {
      if (sum > depositInsurance.limit) {
        const [ownerId, bankName] = key.split('_');
        dicgcViolations.push({
          ownerId,
          bankName,
          sum
        });
      }
    });

    return {
      topBankName: topBank ? topBank[0] : "None",
      topPct: Math.round(topPct),
      secondBankName: secondBank ? secondBank[0] : null,
      secondPct: Math.round(secondPct),
      remainingPct: Math.round(remainingPct),
      dicgcViolations
    };
  }, [activeFds, summaryMetrics.totalInvested]);

  // Yield Matrix Data Preparation (Cross-tabulation identical to Liquidity Matrix)
  const yieldMatrix = useMemo(() => {
    const banks = [...new Set(activeFds.map(fd => fd.bankName).filter(Boolean))];

    const rows = owners.map(owner => {
      const ownerFds = activeFds.filter(fd => String(fd.owner_id) === String(owner.id));
      const bankContributions = banks.map(bank => {
        const bankFds = ownerFds.filter(fd => fd.bankName === bank);
        const sumInterest = bankFds.reduce((s, fd) => {
          const maturityGain = (Number(fd.maturityAmt) || 0) - (Number(fd.principal) || 0);
          const annualInterest = (Number(fd.principal) || 0) * (Number(fd.rate) || 0) / 100;
          return s + (maturityGain > 0 ? maturityGain : annualInterest);
        }, 0);
        const avgRate = bankFds.length > 0
          ? bankFds.reduce((s, fd) => s + (Number(fd.rate) || 0), 0) / bankFds.length
          : 0;

        return { bank, sum: sumInterest, avgRate, count: bankFds.length };
      });

      const totalInterest = ownerFds.reduce((s, fd) => {
        const maturityGain = (Number(fd.maturityAmt) || 0) - (Number(fd.principal) || 0);
        const annualInterest = (Number(fd.principal) || 0) * (Number(fd.rate) || 0) / 100;
        return s + (maturityGain > 0 ? maturityGain : annualInterest);
      }, 0);

      const ownerDepositCount = ownerFds.length;
      const initials = (owner.name || "").split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2) || "FM";

      return {
        owner,
        initials,
        bankContributions,
        total: totalInterest,
        ownerDepositCount
      };
    });

    const bankTotals = banks.map(bank => {
      const bankFds = activeFds.filter(fd => fd.bankName === bank);
      const sumInterest = bankFds.reduce((s, fd) => {
        const maturityGain = (Number(fd.maturityAmt) || 0) - (Number(fd.principal) || 0);
        const annualInterest = (Number(fd.principal) || 0) * (Number(fd.rate) || 0) / 100;
        return s + (maturityGain > 0 ? maturityGain : annualInterest);
      }, 0);

      return { bank, sum: sumInterest, count: bankFds.length };
    });

    const grandTotalInterest = activeFds.reduce((s, fd) => {
      const maturityGain = (Number(fd.maturityAmt) || 0) - (Number(fd.principal) || 0);
      const annualInterest = (Number(fd.principal) || 0) * (Number(fd.rate) || 0) / 100;
      return s + (maturityGain > 0 ? maturityGain : annualInterest);
    }, 0);

    return {
      banks,
      rows,
      bankTotals,
      grandTotal: grandTotalInterest
    };
  }, [activeFds, owners]);

  // Folder bank groupings
  const bankFolders = useMemo(() => {
    const grouped = activeFds.reduce((acc, fd) => {
      if (!acc[fd.bankName]) acc[fd.bankName] = [];
      acc[fd.bankName].push(fd);
      return acc;
    }, {});

    return Object.entries(grouped).map(([bankName, bankFds], index) => {
      const style = getBankStyle(bankName, index);
      return {
        bankName,
        fds: bankFds,
        activeEntries: bankFds.length,
        style
      };
    });
  }, [activeFds]);

  // Multi-Criteria Institutional FD Yield & Risk Recommendation
  const yieldOptimizationRecommend = useMemo(() => {
    if (!activeFds || activeFds.length === 0) return null;
    return generateSmartFdRecommendations(activeFds);
  }, [activeFds]);

  // Maturity timeline list
  const timelineMaturities = useMemo(() => {
    return [...fdsWithLiveAccruals]
      .filter(fd => fd.maturityDate)
      .sort((a, b) => new Date(a.maturityDate) - new Date(b.maturityDate));
  }, [fdsWithLiveAccruals]);

  // Donut chart calculations (Category-based: e.g. Bank FD, NBFC FD, Corporate FD)
  const donutChartData = useMemo(() => {
    const totalsByCategory = activeFds.reduce((acc, fd) => {
      const cat = fd.category || "Bank FD";
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    }, {});

    const sorted = Object.entries(totalsByCategory).sort((a, b) => b[1] - a[1]);
    const colors = ["#004532", "#725c00", "#652925", "#bec9c2"];

    let total = activeFds.length || 1;
    let cumPercent = 0;

    const sectors = sorted.map(([category, count], idx) => {
      const pct = (count / total) * 100;
      const strokeDasharray = `${pct.toFixed(1)} 100`;
      const strokeDashoffset = `-${cumPercent.toFixed(1)}`;
      cumPercent += pct;

      return {
        category,
        count,
        pct: Math.round(pct),
        strokeDasharray,
        strokeDashoffset,
        color: colors[idx % colors.length]
      };
    });

    const topCategory = sorted[0] ? sorted[0][0] : "—";

    return {
      sectors,
      topCategory
    };
  }, [activeFds]);

  // Actions & CRUD handlers
  // Actions & CRUD handlers
  const openAddDrawer = () => {
    setSelectedFD(null);
    const initialOwnerId = owners?.[0]?.id || 'owner_1';
    setForm({
      ...INITIAL_FORM,
      investedDate: today(),
      owner_id: initialOwnerId
    });
    setFormErrors([]);
    setDrawerOpen(true);
  };

  const handleApplyTenure = (months) => {
    const baseDate = form.investedDate ? new Date(form.investedDate) : new Date();
    const targetMonth = baseDate.getMonth() + months;
    const matDate = new Date(baseDate.getFullYear(), targetMonth, baseDate.getDate());
    if (matDate.getMonth() !== ((targetMonth % 12) + 12) % 12) {
      matDate.setDate(0);
    }
    const matDateStr = matDate.toISOString().split('T')[0];

    const p = Number(String(form.principal || '').replace(/,/g, ''));
    const r = Number(form.rate || 0);
    let newMaturity = form.maturityAmt;
    if (p > 0 && r > 0) {
      const timeYears = months / 12;
      newMaturity = String(Math.round(p * Math.pow(1 + r / 400, 4 * timeYears)));
    }

    setForm(prev => ({
      ...prev,
      tenureMonths: months,
      maturityDate: matDateStr,
      maturityAmt: newMaturity
    }));
  };

  const handleSelectBankFromCompare = (bankPreset) => {
    setSelectedFD(null);
    const todayStr = today();
    const months = bankPreset.effectiveTenureMonths || bankPreset.tenureMonths || 12;
    
    // Safely calculate maturity date without JavaScript month overflow
    const now = new Date();
    const targetMonth = now.getMonth() + months;
    const matDate = new Date(now.getFullYear(), targetMonth, now.getDate());
    if (matDate.getMonth() !== ((targetMonth % 12) + 12) % 12) {
      matDate.setDate(0); // clamp to last day of target month
    }
    const matDateStr = matDate.toISOString().split('T')[0];

    const principalAmt = bankPreset.payout?.principal || Math.max(100000, bankPreset.minAmount || 10000);
    const effectiveRate = bankPreset.effectiveRate || bankPreset.standardRate || 7.25;
    const payout = calculateFdPayout({
      principal: principalAmt,
      rate: effectiveRate,
      tenureMonths: months
    });

    setForm({
      ...INITIAL_FORM,
      bankName: bankPreset.bankName || bankPreset.shortName || '',
      fdNo: `FD-${Date.now().toString().slice(-6)}`,
      rate: effectiveRate,
      principal: String(principalAmt),
      maturityAmt: String(payout.maturityAmt),
      startDate: todayStr,
      investedDate: todayStr,
      maturityDate: matDateStr,
      tenureMonths: months,
      owner_id: owners?.[0]?.id || 'owner_1',
      category: bankPreset.category?.includes('Small Finance') ? 'Small Finance Bank' : bankPreset.category?.includes('Corporate') ? 'Corporate FD' : 'Bank FD'
    });
    setFormErrors([]);
    setDrawerOpen(true);
    if (showToast) {
      showToast(`Pre-populated FD details for ${bankPreset.shortName || bankPreset.bankName} (${months}M @ ${effectiveRate.toFixed(2)}% p.a.)`, 'info');
    }
  };

  const openEditDrawer = (fd) => {
    setSelectedFD(fd);
    setForm({
      ...fd,
      principal: String(fd.principal || ''),
      maturityAmt: String(fd.maturityAmt || ''),
      rate: String(fd.rate || '')
    });
    setFormErrors([]);
    setDrawerOpen(true);
  };

  const handleFormSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setFormErrors([]);

    const rawPrincipal = form.principal ? String(form.principal).replace(/,/g, '').trim() : '';
    let rawMaturityAmt = form.maturityAmt ? String(form.maturityAmt).replace(/,/g, '').trim() : '';
    const rawRate = form.rate !== undefined && form.rate !== null ? String(form.rate).replace(/,/g, '').trim() : '';
    const bankName = (form.bankName || '').trim();
    const ownerId = form.owner_id || owners?.[0]?.id || 'owner_1';
    let fdNo = (form.fdNo || '').trim();

    // Auto-generate reference FD number if not provided
    if (!fdNo) {
      fdNo = `FD-${Date.now().toString().slice(-6)}`;
    }

    const errors = [];
    if (!bankName) errors.push("Please enter the Bank / Issuer name");
    if (!rawPrincipal || Number(rawPrincipal) <= 0 || isNaN(Number(rawPrincipal))) {
      errors.push("Please enter a valid positive principal amount");
    }
    if (!rawRate || Number(rawRate) <= 0 || isNaN(Number(rawRate))) {
      errors.push("Please enter a valid interest rate");
    }
    if (!form.investedDate) {
      errors.push("Please enter an invested date");
    }
    if (!form.maturityDate) {
      errors.push("Please enter a maturity date");
    }

    if (errors.length > 0) {
      setFormErrors(errors);
      if (showToast) showToast(errors[0], "error");
      return;
    }

    const d1 = new Date(form.investedDate);
    const d2 = new Date(form.maturityDate);
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) {
      setFormErrors(["Please enter valid dates"]);
      if (showToast) showToast("Invalid dates entered", "error");
      return;
    }

    if (d2 <= d1) {
      setFormErrors(["Maturity date must be after the investment date"]);
      if (showToast) showToast("Maturity date must be after investment date", "error");
      return;
    }

    // Auto-calculate maturity amount if left blank or <= 0
    if (!rawMaturityAmt || Number(rawMaturityAmt) <= 0 || isNaN(Number(rawMaturityAmt))) {
      const diffMs = d2.getTime() - d1.getTime();
      const t = diffMs / (1000 * 60 * 60 * 24 * 365.25);
      const r = Number(rawRate);
      const p = Number(rawPrincipal);
      rawMaturityAmt = String(Math.round(p * Math.pow(1 + r / 400, 4 * Math.max(t, 0.05))));
    }

    // Check duplicate receipt numbers
    const currentList = DB.get("fd") || [];
    const duplicate = currentList.some(item => item.fdNo && item.fdNo.toLowerCase() === fdNo.toLowerCase() && item.id !== (selectedFD?.id || ""));
    if (duplicate) {
      setFormErrors(["A Fixed Deposit with this receipt number already exists"]);
      if (showToast) showToast("Duplicate FD Receipt", "error");
      return;
    }

    const formToSave = {
      ...form,
      bankName,
      fdNo,
      owner_id: ownerId,
      principal: Number(rawPrincipal),
      maturityAmt: Number(rawMaturityAmt),
      rate: Number(rawRate)
    };

    let updatedList;
    if (selectedFD) {
      updatedList = currentList.map(item => item.id === selectedFD.id ? { ...formToSave, id: selectedFD.id } : item);
    } else {
      updatedList = [...currentList, { ...formToSave, id: genId() }];
    }

    await DB.set("fd", updatedList);
    setFds(updatedList);
    setDrawerOpen(false);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    if (showToast) showToast(selectedFD ? "Fixed Deposit updated successfully" : "Fixed Deposit added successfully", "success");
  };

  const handleDeleteConfirm = async (id) => {
    const currentList = DB.get("fd") || [];
    const updatedList = currentList.filter(item => item.id !== id);
    await DB.set("fd", updatedList);
    setFds(updatedList);
    setDeleteId(null);
    setDrawerOpen(false);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    showToast("Fixed Deposit deleted successfully", "success");
  };

  const handleClearAll = async () => {
    await DB.set("fd", []);
    setFds([]);
    setConfirmClearAll(false);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    showToast("All Fixed Deposits deleted successfully", "success");
  };

  const toggleDetails = (id) => {
    setExpandedCards(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const handleExport = () => {
    if (fds.length === 0) {
      showToast("No fixed deposits to export", "info");
      return;
    }
    const headers = [
      "Bank / Institution",
      "FD Type",
      "Receipt / Account No",
      "Owner",
      "Nominee",
      `Principal Amount (${currencySymbol})`,
      `Maturity Amount (${currencySymbol})`,
      `Interest Earned (${currencySymbol})`,
      "Interest Rate (%)",
      "Deposit Date",
      "Maturity Date",
      "Status"
    ];

    let totalPrincipal = 0;
    let totalMaturity = 0;

    const rows = fds.map(item => {
      const principal = Number(item.principal) || 0;
      const maturity = Number(item.maturityAmt) || principal;
      const interest = maturity - principal;
      const rate = Number(item.rate) || 0;
      const owner = owners.find(o => o.id === item.owner_id);

      totalPrincipal += principal;
      totalMaturity += maturity;

      const isMatured = item.maturityDate && new Date(item.maturityDate) < new Date();

      return [
        item.bankName || "—",
        item.category || "Standard Bank FD",
        item.fdNo || "—",
        owner ? owner.name : "Primary Member",
        item.nominee || "—",
        principal,
        maturity,
        interest,
        `${rate.toFixed(2)}%`,
        item.investedDate || "—",
        item.maturityDate || "—",
        isMatured ? "MATURED" : "ACTIVE"
      ];
    });

    const totalInterest = totalMaturity - totalPrincipal;

    const summaryRow = [
      "TOTAL / PORTFOLIO",
      `${fds.length} Deposits`,
      "",
      "",
      "",
      totalPrincipal,
      totalMaturity,
      totalInterest,
      "",
      "",
      "",
      "ACTIVE PORTFOLIO"
    ];

    exportStyledReport({
      filename: `MyCFO_Fixed_Deposits_${today()}.xlsx`,
      sheetName: "Fixed Deposits",
      title: "MyCFO — Fixed Deposits & Term Deposits Report",
      subtitle: `Summary: ${fds.length} Deposits | Principal: ${formatIndianCurrency(totalPrincipal)} | Maturity Value: ${formatIndianCurrency(totalMaturity)} | Generated on ${formatDateLocalized(new Date(), 'short')}`,
      headers,
      rows,
      summaryRow,
      columnMeta: {
        5: { align: 'right' },
        6: { align: 'right' },
        7: { align: 'right', type: 'gainLoss' },
        8: { align: 'right' },
        9: { align: 'center' },
        10: { align: 'center' },
        11: { align: 'center', type: 'status' }
      }
    });

    showToast("Fixed Deposits exported to Excel successfully!", "success");
  };

  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        let importedItems = [];

        const parseExcelDate = (val) => {
          if (!val) return '';
          if (typeof val === 'number' || !isNaN(Number(val))) {
            const serial = Number(val);
            const utc_days  = Math.floor(serial - 25569);
            const utc_value = utc_days * 86400;
            const date_info = new Date(utc_value * 1000);
            const timezoneOffset = date_info.getTimezoneOffset() * 60 * 1000;
            const adjustedDate = new Date(date_info.getTime() + timezoneOffset);
            return adjustedDate.toISOString().split('T')[0];
          }
          const cleanStr = String(val).trim();
          if (cleanStr.includes('/')) {
            const parts = cleanStr.split('/');
            if (parts.length === 3) {
              if (parts[2].length === 4) {
                return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
              } else if (parts[0].length === 4) {
                return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
              }
            }
          }
          return cleanStr;
        };

        const findOwnerId = (ownerStr) => {
          if (!ownerStr) return owners[0]?.id || "";
          const lowerStr = String(ownerStr).trim().toLowerCase();
          const found = owners.find(o => {
            const nameLower = o.name.toLowerCase();
            if (nameLower === lowerStr) return true;
            const initials = o.name.split(' ').map(w => w[0]).join('').toLowerCase();
            if (initials === lowerStr) return true;
            if (nameLower.includes(lowerStr)) return true;
            return false;
          });
          return found ? found.id : (owners[0]?.id || "");
        };
        
        if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
          const data = new Uint8Array(event.target.result);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const objectRows = extractSheetRows(worksheet);

          const validation = validateImportFile(objectRows, 'fixedDeposits');
          if (!validation.valid) {
            showToast(validation.error, "error");
            return;
          }
          if (validation.unrecognizedColumns.length > 0) {
            showToast(`Unrecognized columns ignored: ${validation.unrecognizedColumns.join(', ')}`, "warning");
          }

          importedItems = objectRows.map((r, index) => {
            const bankName = String(getImportRowVal(r, 'Bank Name', 'fixedDeposits') || "Unnamed Bank").trim();
            const category = String(getImportRowVal(r, 'Category', 'fixedDeposits') || "Bank FD").trim();
            const fdNo = String(getImportRowVal(r, 'Receipt/FD Number', 'fixedDeposits') || "").trim();
            const ownerRaw = getImportRowVal(r, 'Owner', 'fixedDeposits');
            const nominee = String(getImportRowVal(r, 'Nominee Name', 'fixedDeposits') || "").trim();

            const principalRaw = getImportRowVal(r, 'Principal Amount', 'fixedDeposits');
            const principal = Number(String(principalRaw).replace(/[^0-9.]/g, '')) || 0;

            const maturityAmtRaw = getImportRowVal(r, 'Maturity Amount', 'fixedDeposits');
            const maturityAmt = Number(String(maturityAmtRaw).replace(/[^0-9.]/g, '')) || 0;

            const rateRaw = getImportRowVal(r, 'Interest Rate', 'fixedDeposits');
            let rate = Number(rateRaw) || 0;
            if (rate > 0 && rate <= 0.15) {
              rate = rate * 100;
            }

            const cumulativeRaw = getImportRowVal(r, 'Maturity Instruction', 'fixedDeposits');
            const cumulative = String(cumulativeRaw).toLowerCase().includes('non') ? 0 : 1;

            const investedDateRaw = getImportRowVal(r, 'Invested Date', 'fixedDeposits');
            const investedDate = parseExcelDate(investedDateRaw, today());

            const maturityDateRaw = getImportRowVal(r, 'Maturity Date', 'fixedDeposits');
            const maturityDate = parseExcelDate(maturityDateRaw, "");

            return {
              id: genId(),
              bankName,
              category,
              fdNo,
              owner_id: findOwnerId(ownerRaw),
              fileOwner: ownerRaw || '',
              ownerCode: ownerRaw || '',
              nominee,
              principal,
              maturityAmt,
              rate,
              cumulative,
              investedDate,
              maturityDate
            };
          });
        } else {
          // Fallback to CSV text reader
          const text = new TextDecoder().decode(event.target.result);
          const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").map(l => l.trim()).filter(Boolean);
          if (lines.length <= 1) {
            showToast("CSV file is empty", "error");
            return;
          }
          
          for (let i = 1; i < lines.length; i++) {
            const parts = parseCSVLine(lines[i]);
            if (parts.length < 8) continue;
            
            const [bankName, category, fdNo, owner_id, nominee, principal, maturityAmt, rate, cumulative, investedDate, maturityDate] = parts;
            importedItems.push({
              id: genId(),
              bankName: bankName || "Unnamed Bank",
              category: category || "Bank FD",
              fdNo: fdNo || "",
              owner_id: owner_id || (owners[0]?.id || ""),
              fileOwner: owner_id || '',
              nominee: nominee || "",
              principal: Number(String(principal).replace(/,/g, '')) || 0,
              maturityAmt: Number(String(maturityAmt).replace(/,/g, '')) || 0,
              rate: Number(rate) || 0,
              cumulative: Number(cumulative) || 1,
              investedDate: investedDate || today(),
              maturityDate: maturityDate || ""
            });
          }
        }

        if (importedItems.length === 0) {
          showToast("No valid records found in the sheet", "error");
          return;
        }

        // Sort the entire list by Maturity Date ascending (earliest first), and by Principal descending (highest first)
        const sortedList = [...importedItems].sort((a, b) => {
          const dateA = a.maturityDate ? new Date(a.maturityDate) : new Date('9999-12-31');
          const dateB = b.maturityDate ? new Date(b.maturityDate) : new Date('9999-12-31');
          if (dateA - dateB !== 0) {
            return dateA - dateB;
          }
          return (Number(b.principal) || 0) - (Number(a.principal) || 0);
        });

        setPendingImport({
          fileName: file.name,
          importedItems: sortedList,
          existingCount: fds.length
        });
      } catch (err) {
        showToast("Error parsing file: " + err.message, "error");
      }
    };
    
    reader.readAsArrayBuffer(file);
    e.target.value = "";
  };

  const handleConfirmImportAllocation = async (result) => {
    if (!pendingImport) return;
    const allocatedItems = result?.allocatedItems || pendingImport.importedItems;
    const importMode = result?.importMode || (fds.length > 0 ? 'append' : 'replace');
    const targetOwnerName = result?.selectedOwner?.name || owners[0]?.name || "Assigned Family Member";

    const finalData = importMode === 'replace' ? allocatedItems : [...fds, ...allocatedItems];
    await DB.set("fd", finalData);
    setFds(finalData);
    setPendingImport(null);
    const totalPrincipal = allocatedItems.reduce((sum, item) => sum + (Number(item.principal) || 0), 0);
    showToast(`Allocated ${allocatedItems.length} Fixed Deposits (${formatIndianCurrency(Math.round(totalPrincipal))}) to ${targetOwnerName}!`, "success");
  };

  return (
    <div className="w-full text-[#181c1a] antialiased font-sans">
      <style>{`
        .mini-pulse {
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          border-left: 3px solid transparent;
        }
        .mini-pulse:hover {
          transform: translateY(-4px);
          border-left-color: #004532;
          box-shadow: 0 12px 24px -8px rgba(0,0,0,0.08);
        }
        .yield-transition {
          transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .ledger-row {
          transition: all 0.2s ease;
        }
        .ledger-row:hover {
          background-color: #f1f4f0;
        }
        .details-content {
          max-height: 0;
          overflow: hidden;
          transition: max-height 0.3s ease-out;
        }
        .details-content.expanded {
          max-height: 500px;
        }
        .chevron-icon {
          transition: transform 0.3s ease-in-out;
        }
        .chevron-icon.rotated {
          transform: rotate(180deg);
        }
        .timeline-scroll {
          max-height: 280px;
          overflow-y: auto;
          padding-right: 8px;
        }
        .timeline-scroll::-webkit-scrollbar {
          width: 4px;
        }
        .timeline-scroll::-webkit-scrollbar-track {
          background: #f1f4f0;
          border-radius: 4px;
        }
        .timeline-scroll::-webkit-scrollbar-thumb {
          background: #bec9c2;
          border-radius: 4px;
        }
        .timeline-scroll::-webkit-scrollbar-thumb:hover {
          background: #004532;
          border-radius: 4px;
        }
      `}</style>

      {/* Page wrapper */}
      <div className="w-full py-2">

        {/* Breadcrumb Navigation: Assets > Fixed deposits */}
        <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-2 text-xs text-[#404944]">
          <button
            type="button"
            onClick={() => {
              if (onNavigateToSection) onNavigateToSection('assets');
              if (onNavigateToTab) onNavigateToTab('assets');
            }}
            className="text-[#004532] hover:text-[#002d1f] font-bold hover:underline transition-colors bg-transparent border-none cursor-pointer p-0"
          >
            Assets
          </button>
          <span className="text-[#bec9c2] font-semibold">›</span>
          <span className="font-bold text-[#191c1a]">Fixed deposits</span>
        </nav>

        {/* Hero Header */}
        <header className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Fixed Deposits</h1>
            <p className="text-sm text-[#404944] mt-1">Algorithmic management of fixed-term yields and maturity timelines.</p>
          </div>
          
          <div className="flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto pb-1 max-w-full">
            {fds.length > 0 && (
              <button 
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-rose-200 bg-rose-50/90 text-rose-700 hover:bg-rose-100 hover:border-rose-300 rounded-xl font-semibold text-xs cursor-pointer transition-all shadow-2xs whitespace-nowrap shrink-0"
                title="Delete all fixed deposits"
              >
                <span className="material-symbols-outlined text-[17px]">delete_sweep</span>
                <span>Delete All</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => downloadImportTemplate('fixedDeposits')}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="Download spreadsheet template for Fixed Deposits"
            >
              <span className="material-symbols-outlined text-[17px] text-[#004532]">description</span>
              <span>Download Template</span>
            </button>

            <button 
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[17px] text-[#004532]">download</span>
              <span>Export Report</span>
            </button>

            <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0">
              <span className="material-symbols-outlined text-[17px] text-[#004532]">upload_file</span>
              <span>Import Holdings</span>
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImport} className="hidden" />
            </label>

            <button
              id="fd-compare-all-banks-btn"
              type="button"
              onClick={() => openCompareModal()}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#004532]/30 bg-[#004532]/10 hover:bg-[#004532]/20 text-[#004532] rounded-xl font-bold text-xs transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="Compare live FD interest rates, tenures, and DICGC safety across 18 major banks"
            >
              <span className="material-symbols-outlined text-[17px] text-[#004532]">balance</span>
              <span>Compare All Bank FD Rates</span>
            </button>

            <button 
              id="btn-add-fixed-deposit"
              type="button"
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-xl font-bold text-xs transition-all hover:bg-[#004532] shadow-xs hover:shadow active:scale-95 cursor-pointer border-none whitespace-nowrap shrink-0"
              onClick={openAddDrawer}
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Add Fixed Deposit</span>
            </button>
          </div>
        </header>

        {/* Summary Metric Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 mb-6">
          
          {/* Card 1: Total Invested Value */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between">
            <div>
              <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Invested Value</p>
              <h3 className="text-2xl font-black text-[#002d1f] tracking-tight transition-all duration-300 font-numeric-data">
                {formatIndianCurrency(summaryMetrics.totalInvested, true, 2)}
              </h3>
            </div>
            <p className="text-[#404944] text-[10px] mt-2 font-semibold flex items-center justify-between">
              <span>Active Principal</span>
              <span className="text-[#002d1f] font-black">{activeFds.length} Deposit{activeFds.length !== 1 ? 's' : ''}</span>
            </p>
          </div>

          {/* Card 2: Total Maturity Value */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between">
            <div>
              <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Maturity Value</p>
              <h3 className="text-2xl font-black text-[#004532] tracking-tight transition-all duration-300 font-numeric-data">
                {formatIndianCurrency(summaryMetrics.totalMaturityAmt, true, 2)}
              </h3>
            </div>
            <p className="text-[#404944] text-[10px] mt-2 font-semibold flex items-center justify-between">
              <span>Maturity Gain</span>
              <span className="text-[#004532] font-black">+{formatIndianCurrency(Math.max(0, summaryMetrics.totalMaturityAmt - summaryMetrics.totalInvested))}</span>
            </p>
          </div>

          {/* Card 3: Yearly Yield (placed beside Total Maturity Value) */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow hover:border-[#1b6b51]/40 transition-all duration-300 flex flex-col justify-between">
            <div>
              <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Yearly Yield</p>
              <h3 className="text-2xl font-black text-[#1b6b51] tracking-tight transition-all duration-300 font-numeric-data">
                {formatIndianCurrency(summaryMetrics.annualInterest, true, 2)}
              </h3>
            </div>
            <p className="text-[#404944] text-[10px] mt-2 font-semibold flex items-center justify-between">
              <span>Annual Inflow</span>
              <span className="text-[#1b6b51] font-black">{summaryMetrics.avgRate.toFixed(2)}% p.a.</span>
            </p>
          </div>

          {/* Card 4: Avg. Interest Rate */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow hover:border-[#725c00]/30 transition-all duration-300 flex flex-col justify-between">
            <div>
              <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Avg. Interest Rate</p>
              <h3 className="text-2xl font-black text-[#725c00] tracking-tight font-numeric-data">
                {summaryMetrics.avgRate.toFixed(2)}%
              </h3>
            </div>
            <p className="text-[#404944] text-[10px] mt-2 font-semibold flex items-center justify-between">
              <span>Weighted Avg</span>
              <span className="text-[#725c00] font-black">{summaryMetrics.effectiveAnnualYield.toFixed(2)}% eff.</span>
            </p>
          </div>

          {/* Card 5: Next Maturity */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow hover:border-[#ba1a1a]/30 transition-all duration-300 flex flex-col justify-between">
            <div>
              <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Next Maturity</p>
              {summaryMetrics.nextMaturity ? (
                <>
                  <h3 className="text-2xl font-black text-[#ba1a1a] tracking-tight font-numeric-data">
                    {summaryMetrics.nextMaturityDays} Days
                  </h3>
                  <p className="text-[#404944] text-[10px] mt-2 font-semibold truncate">
                    {summaryMetrics.nextMaturity.bankName} • {formatIndianCurrency(summaryMetrics.nextMaturity.principal)}
                  </p>
                </>
              ) : (
                <>
                  <h3 className="text-2xl font-black text-[#ba1a1a] tracking-tight">—</h3>
                  <p className="text-[#404944] text-[10px] mt-2 font-semibold">No active maturities</p>
                </>
              )}
            </div>
          </div>

        </div>

        {/* PMS-Style Dark Emerald AI Fixed Income & Cash Intelligence Hub */}
        <div className="bg-[#002d1f] text-white rounded-xl p-6 shadow-md mb-6 border border-[#004532]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-[#b3efd4]/20 pb-3">
            <div className="flex items-center gap-3 text-[#b3efd4]">
              <span className="material-symbols-outlined">psychology</span>
              <h3 className="text-xs font-black uppercase tracking-wider">AI Fixed Income &amp; Cash Intelligence</h3>
            </div>
            <div className="flex items-center gap-2 bg-[#004532] px-3 py-1 rounded-full border border-[#b3efd4]/30 w-fit">
              <span className="material-symbols-outlined text-xs text-[#b3efd4]">shield</span>
              <span className="text-[11px] font-bold text-[#b3efd4] tracking-wide">
                Avg Yield: {summaryMetrics.avgRate.toFixed(2)}% p.a. • Capital Preservation
              </span>
            </div>
          </div>

          <ul className="space-y-4">
            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">analytics</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Capital Buffer &amp; Maturity Corpus:</strong> Total Fixed Deposit capital is <strong>{formatIndianCurrency(summaryMetrics.totalInvested, true)}</strong> across {activeFds.length} active deposits. Total guaranteed maturity value will compound to <strong>{formatIndianCurrency(summaryMetrics.totalMaturityAmt, true)}</strong> at maturity.
              </p>
            </li>

            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">payments</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Interest Cashflow &amp; Real Yield:</strong> Portfolio weighted average interest rate is <strong>{summaryMetrics.avgRate.toFixed(2)}% p.a.</strong> Generating an estimated annual interest payout of <strong>{formatIndianCurrency(Math.round(summaryMetrics.totalInvested * (summaryMetrics.avgRate / 100)))} / yr</strong>. Real inflation-adjusted net return (after 6.0% CPI inflation) is <strong>+{(summaryMetrics.avgRate - 6.0).toFixed(2)}% p.a.</strong>
              </p>
            </li>

            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">shield</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>{depositInsurance.name} Guarantee &amp; Single-Issuer Risk:</strong> {concentrationAlert ? (
                  <>
                    Single-bank peak concentration is <strong>{concentrationAlert.topPct}% in {concentrationAlert.topBankName}</strong>. {concentrationAlert.dicgcViolations && concentrationAlert.dicgcViolations.length > 0 ? (
                      <span className="text-[#ffb4ab]"> Warning: {concentrationAlert.dicgcViolations.length} deposit account(s) exceed the {depositInsurance.formattedLimit} government {depositInsurance.name} insurance ceiling.</span>
                    ) : (
                      <span> Deposits are well-buffered within {depositInsurance.name} safety guidelines.</span>
                    )}
                  </>
                ) : (
                  <span>Deposits are distributed across banking partners within {depositInsurance.name} government insurance parameters.</span>
                )}
              </p>
            </li>
          </ul>

          {/* Sub-Card Strategy Section */}
          <div className="mt-6 pt-6 border-t border-[#b3efd4]/20">
            <div className="flex items-start gap-3 p-4 bg-[#004532]/60 rounded-lg border border-[#b3efd4]/20">
              <span className="material-symbols-outlined text-[#b3efd4]">lightbulb</span>
              <div>
                <h4 className="uppercase tracking-wider mb-1 text-[#b3efd4] text-xs font-black">
                  Yield Optimization &amp; FD Laddering Strategy
                </h4>
                {summaryMetrics.avgRate < 7.5 ? (
                  <p className="opacity-90 text-xs text-[#eff1ee] m-0">
                    <strong>Yield Optimization:</strong> Your average FD rate ({summaryMetrics.avgRate.toFixed(2)}%) is below top Small Finance Bank rates (e.g. Suryoday 8.10%, Utkarsh 8.10%, Jana 8.00%). Consider laddering maturing FDs into 1-to-3 year tenure high-yield RBI-regulated SFB deposits for +0.85% extra net yield.
                  </p>
                ) : (
                  <p className="opacity-90 text-xs text-[#eff1ee] m-0">
                    <strong>FD Laddering Strategy:</strong> Your fixed income portfolio is earning a healthy weighted yield of <strong>{summaryMetrics.avgRate.toFixed(2)}% p.a.</strong> Continue staggering maturity dates across 1-year to 3-year brackets to maintain steady liquidity cashflows.
                  </p>
                )}
              </div>
            </div>
          </div>

        </div>

        {/* Liquidity Matrix Section */}
        <section className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#004532]/10 flex items-center justify-center text-[#004532]">
                <span className="material-symbols-outlined text-xl">grid_view</span>
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#181c1a] m-0 font-syne tracking-tight">Liquidity Matrix</h2>
                <p className="text-xs text-[#404944] mt-0.5">Cross-allocation of fixed deposits across family members and banking institutions</p>
              </div>
            </div>
            {liquidityMatrix.banks.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#e8f5e9] text-[#004532] border border-[#004532]/15 shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-[#00a86b] animate-pulse"></span>
                  {liquidityMatrix.banks.length} Institution{liquidityMatrix.banks.length !== 1 ? 's' : ''} • {activeFds.length} Active Deposit{activeFds.length !== 1 ? 's' : ''}
                </span>
              </div>
            )}
          </div>

          {liquidityMatrix.banks.length === 0 ? (
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-10 text-center shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-[#f4f6f4] text-[#6f7973] flex items-center justify-center mx-auto mb-3">
                <span className="material-symbols-outlined text-2xl">account_balance</span>
              </div>
              <h3 className="text-base font-bold text-[#181c1a] mb-1">No Active Fixed Deposits</h3>
              <p className="text-xs text-[#6f7973] max-w-md mx-auto mb-4">
                Add your fixed deposits or import data via spreadsheet to view your real-time liquidity matrix and institutional allocation.
              </p>
              <button
                type="button"
                onClick={openAddDrawer}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#004532] text-white hover:bg-[#003828] transition-colors shadow-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">add</span>
                Add Fixed Deposit
              </button>
            </div>
          ) : (
            <div className="bg-white border border-[#e1e3e0] rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
              <div className="overflow-x-auto no-scrollbar">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-[#f7faf8] border-b border-[#e1e3e0]">
                      <th className="py-3.5 px-5 font-bold text-xs uppercase tracking-wider text-[#404944] min-w-[220px]">
                        Family Member
                      </th>
                      {liquidityMatrix.banks.map((bank) => (
                        <th 
                          key={bank} 
                          className="py-3.5 px-4 font-bold text-xs uppercase tracking-wider text-[#404944] text-right min-w-[150px]"
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="material-symbols-outlined text-[15px] text-[#004532]">account_balance</span>
                            <span>{bank}</span>
                          </div>
                        </th>
                      ))}
                      <th className="py-3.5 px-5 font-extrabold text-xs uppercase tracking-wider text-[#004532] text-right min-w-[170px] bg-[#f0f8f4]/80">
                        Total FD Assets
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef1ee]">
                    {liquidityMatrix.rows.map((row, rIdx) => {
                      const memberShare = liquidityMatrix.grandTotal > 0 
                        ? ((row.total / liquidityMatrix.grandTotal) * 100).toFixed(1) 
                        : '0.0';

                      return (
                        <tr 
                          key={row.owner.id || rIdx} 
                          className="hover:bg-[#fbfdfb] transition-colors group"
                        >
                          {/* Family Member Info */}
                          <td className="py-4 px-5">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-[#004532]/10 text-[#004532] flex items-center justify-center font-black text-xs shrink-0 border border-[#004532]/15 shadow-2xs">
                                {row.initials}
                              </div>
                              <div>
                                <span className="font-bold text-sm text-[#181c1a] group-hover:text-[#004532] transition-colors block">
                                  {row.owner.name}
                                </span>
                                <span className="text-[11px] text-[#6f7973]">
                                  {row.owner.relationship || 'Self'} • {row.ownerDepositCount} deposit{row.ownerDepositCount !== 1 ? 's' : ''}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Bank Matrix Cells */}
                          {row.bankContributions.map((contrib, cIdx) => (
                            <td key={`${row.owner.id}-${contrib.bank}-${cIdx}`} className="py-4 px-4 text-right">
                              {contrib.sum > 0 ? (
                                <div>
                                  <span className="font-bold text-sm text-[#181c1a] font-numeric-data block">
                                    {formatIndianCurrency(contrib.sum)}
                                  </span>
                                  {row.total > 0 && (
                                    <span className="text-[10px] text-[#004532] font-semibold">
                                      {((contrib.sum / row.total) * 100).toFixed(0)}% of member
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[#a0aaa3] text-sm font-medium select-none">—</span>
                              )}
                            </td>
                          ))}

                          {/* Member Total Column */}
                          <td className="py-4 px-5 text-right bg-[#f0f8f4]/40">
                            <div>
                              <span className="font-black text-base text-[#004532] font-numeric-data block">
                                {formatIndianCurrency(row.total)}
                              </span>
                              <span className="text-[10px] text-[#6f7973] font-semibold">
                                {memberShare}% of total
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  {/* Summary Footer */}
                  <tfoot>
                    <tr className="bg-[#f3f7f4] border-t-2 border-[#004532]/20 font-bold">
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black uppercase text-[#004532] tracking-wider">
                            Total by Bank
                          </span>
                        </div>
                        <span className="text-[11px] text-[#6f7973]">
                          Across all {owners.length} family member{owners.length !== 1 ? 's' : ''}
                        </span>
                      </td>

                      {/* Bank Column Totals */}
                      {liquidityMatrix.bankTotals.map((tot, tIdx) => {
                        const bankShare = liquidityMatrix.grandTotal > 0 
                          ? ((tot.sum / liquidityMatrix.grandTotal) * 100).toFixed(1) 
                          : '0.0';

                        return (
                          <td key={`tot-${tot.bank}-${tIdx}`} className="py-4 px-4 text-right">
                            <span className="font-black text-sm text-[#181c1a] font-numeric-data block">
                              {formatIndianCurrency(tot.sum)}
                            </span>
                            <span className="text-[10px] text-[#004532] font-bold">
                              {bankShare}% share
                            </span>
                          </td>
                        );
                      })}

                      {/* Grand Total */}
                      <td className="py-4 px-5 text-right bg-[#004532] text-white">
                        <span className="text-[10px] uppercase font-bold tracking-wider opacity-80 block mb-0.5">
                          Portfolio Total
                        </span>
                        <span className="font-black text-lg text-white font-numeric-data tracking-tight block">
                          {formatIndianCurrency(liquidityMatrix.grandTotal)}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* Yield Map Section */}
        <section className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#725c00]/10 flex items-center justify-center text-[#725c00]">
                <span className="material-symbols-outlined text-xl">trending_up</span>
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#181c1a] m-0 font-syne tracking-tight">Yield Map</h2>
                <p className="text-xs text-[#404944] mt-0.5">Projected interest and yield distribution across family members and banking institutions</p>
              </div>
            </div>
            {yieldMatrix.banks.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#fff8e1] text-[#725c00] border border-[#725c00]/20 shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-[#f59e0b] animate-pulse"></span>
                  Total Projected Interest: {formatIndianCurrency(yieldMatrix.grandTotal, true, 2)}
                </span>
              </div>
            )}
          </div>

          {yieldMatrix.banks.length === 0 ? (
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-10 text-center shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-[#f4f6f4] text-[#6f7973] flex items-center justify-center mx-auto mb-3">
                <span className="material-symbols-outlined text-2xl">percent</span>
              </div>
              <h3 className="text-base font-bold text-[#181c1a] mb-1">No Active Interest Inflows</h3>
              <p className="text-xs text-[#6f7973] max-w-md mx-auto mb-4">
                Add fixed deposits to calculate and project interest yields across family members and institutions.
              </p>
              <button
                type="button"
                onClick={openAddDrawer}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#004532] text-white hover:bg-[#003828] transition-colors shadow-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">add</span>
                Add Fixed Deposit
              </button>
            </div>
          ) : (
            <div className="bg-white border border-[#e1e3e0] rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
              <div className="overflow-x-auto no-scrollbar">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-[#fcfdfa] border-b border-[#e1e3e0]">
                      <th className="py-3.5 px-5 font-bold text-xs uppercase tracking-wider text-[#404944] min-w-[220px]">
                        Family Member
                      </th>
                      {yieldMatrix.banks.map((bank) => (
                        <th 
                          key={bank} 
                          className="py-3.5 px-4 font-bold text-xs uppercase tracking-wider text-[#404944] text-right min-w-[150px]"
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="material-symbols-outlined text-[15px] text-[#725c00]">account_balance</span>
                            <span>{bank}</span>
                          </div>
                        </th>
                      ))}
                      <th className="py-3.5 px-5 font-extrabold text-xs uppercase tracking-wider text-[#725c00] text-right min-w-[180px] bg-[#fffbf0]/80">
                        Total Projected Interest
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef1ee]">
                    {yieldMatrix.rows.map((row, rIdx) => {
                      const memberShare = yieldMatrix.grandTotal > 0 
                        ? ((row.total / yieldMatrix.grandTotal) * 100).toFixed(1) 
                        : '0.0';

                      return (
                        <tr 
                          key={row.owner.id || rIdx} 
                          className="hover:bg-[#fdfdf9] transition-colors group"
                        >
                          {/* Family Member Info */}
                          <td className="py-4 px-5">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-[#725c00]/10 text-[#725c00] flex items-center justify-center font-black text-xs shrink-0 border border-[#725c00]/20 shadow-2xs">
                                {row.initials}
                              </div>
                              <div>
                                <span className="font-bold text-sm text-[#181c1a] group-hover:text-[#725c00] transition-colors block">
                                  {row.owner.name}
                                </span>
                                <span className="text-[11px] text-[#6f7973]">
                                  {row.owner.relationship || 'Self'} • {row.ownerDepositCount} deposit{row.ownerDepositCount !== 1 ? 's' : ''}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Bank Yield Cells */}
                          {row.bankContributions.map((contrib, cIdx) => (
                            <td key={`${row.owner.id}-${contrib.bank}-${cIdx}`} className="py-4 px-4 text-right">
                              {contrib.sum > 0 ? (
                                <div>
                                  <span className="font-bold text-sm text-[#725c00] font-numeric-data block">
                                    {formatIndianCurrency(contrib.sum, true, 2)}
                                  </span>
                                  {contrib.avgRate > 0 && (
                                    <span className="text-[10px] text-[#404944] font-semibold">
                                      ~{contrib.avgRate.toFixed(2)}% p.a.
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[#a0aaa3] text-sm font-medium select-none">—</span>
                              )}
                            </td>
                          ))}

                          {/* Member Total Yield Column */}
                          <td className="py-4 px-5 text-right bg-[#fffbf0]/40">
                            <div>
                              <span className="font-black text-base text-[#725c00] font-numeric-data block">
                                {formatIndianCurrency(row.total, true, 2)}
                              </span>
                              <span className="text-[10px] text-[#6f7973] font-semibold">
                                {memberShare}% of family return
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  {/* Summary Footer */}
                  <tfoot>
                    <tr className="bg-[#fbfbf6] border-t-2 border-[#725c00]/20 font-bold">
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black uppercase text-[#725c00] tracking-wider">
                            Total Interest by Bank
                          </span>
                        </div>
                        <span className="text-[11px] text-[#6f7973]">
                          Across all {owners.length} family member{owners.length !== 1 ? 's' : ''}
                        </span>
                      </td>

                      {/* Bank Column Yield Totals */}
                      {yieldMatrix.bankTotals.map((tot, tIdx) => {
                        const bankShare = yieldMatrix.grandTotal > 0 
                          ? ((tot.sum / yieldMatrix.grandTotal) * 100).toFixed(1) 
                          : '0.0';

                        return (
                          <td key={`yield-tot-${tot.bank}-${tIdx}`} className="py-4 px-4 text-right">
                            <span className="font-black text-sm text-[#181c1a] font-numeric-data block">
                              {formatIndianCurrency(tot.sum, true, 2)}
                            </span>
                            <span className="text-[10px] text-[#725c00] font-bold">
                              {bankShare}% share
                            </span>
                          </td>
                        );
                      })}

                      {/* Grand Total Family Yield */}
                      <td className="py-4 px-5 text-right bg-[#725c00] text-white">
                        <span className="text-[10px] uppercase font-bold tracking-wider opacity-90 block mb-0.5">
                          Total Family Return
                        </span>
                        <span className="font-black text-lg text-white font-numeric-data tracking-tight block">
                          {formatIndianCurrency(yieldMatrix.grandTotal, true, 2)}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* Bank Portfolio Folders Ledger Section */}
        <section className="mb-6 pt-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-[#191c1a] m-0">Bank Portfolio Folders</h2>
            <span className="text-xs text-[#404944] uppercase font-bold tracking-wider">Modular Ledger View</span>
          </div>

          <div className="space-y-4">
            {bankFolders.map((folder) => (
              <div key={folder.bankName} className="group-bank">
                {/* Folder Header */}
                <div className="flex items-center gap-3 mb-2 px-2">
                  <div className={`w-9 h-9 ${folder.style.bg} rounded-lg flex items-center justify-center font-bold`}>
                    <span className="material-symbols-outlined text-base">{folder.style.icon}</span>
                  </div>
                  <h3 className="text-lg font-bold text-[#181c1a]">{folder.bankName}</h3>
                  <span className="text-[10px] font-bold bg-[#e6e9e5] px-2 py-0.5 rounded text-[#3f4944]">
                    {folder.activeEntries} Active {folder.activeEntries === 1 ? 'Entry' : 'Entries'}
                  </span>
                </div>

                {/* Ledger entries */}
                <div className="bg-white border border-[#bec9c2] rounded-xl overflow-hidden divide-y divide-[#bec9c2]/20 shadow-sm">
                  {folder.fds.map((fd) => {
                    const ownerNameText = ownerName(fd.owner_id, owners);
                    const ownerInit = ownerNameText !== '—' ? ownerNameText.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase() : 'UA';

                    return (
                      <div key={fd.id} className="grid grid-cols-2 md:grid-cols-7 gap-3 p-3 items-center ledger-row text-xs">
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Category</span>
                          <span className="font-semibold text-[#004532]">{fd.category || 'Bank FD'}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">FD Number</span>
                          <span className="font-mono">{fd.fdNo}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Owner</span>
                          <div className="flex items-center gap-1.5">
                            <div className="w-5 h-5 rounded-full bg-[#725c00]/15 text-[#725c00] flex items-center justify-center text-[9px] font-bold">
                              {ownerInit}
                            </div>
                            <span className="font-medium">{ownerNameText}</span>
                          </div>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Principal</span>
                          <span className="font-bold">{formatIndianCurrency(fd.principal, true, 2)}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Rate</span>
                          <span className="font-medium">{Number(fd.rate).toFixed(2)}%</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Maturity Date</span>
                          <span>{formatDateLocalized(fd.maturityDate, 'short')}</span>
                        </div>
                        <div className="flex flex-col text-right">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Live Value</span>
                          <span className="font-black text-[#004532]">
                            {formatIndianCurrency(getLiveAccruedValue(fd), true, 2)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Dynamic Portfolio list & Sidebar panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2">
          
          {/* Active Portfolio Cards list */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between px-2">
              <h2 className="text-lg font-bold text-[#191c1a]">Active Portfolio Cards</h2>
              <div className="flex gap-1">
                <button className="p-2 rounded-lg hover:bg-[#e6e9e5] text-[#3f4944] transition-colors bg-transparent border-none cursor-pointer">
                  <span className="material-symbols-outlined text-sm">filter_list</span>
                </button>
                <button className="p-2 rounded-lg hover:bg-[#e6e9e5] text-[#3f4944] transition-colors bg-transparent border-none cursor-pointer">
                  <span className="material-symbols-outlined text-sm">sort</span>
                </button>
              </div>
            </div>

            {/* Institutional Multi-Criteria FD Recommendation Intelligence */}
            {yieldOptimizationRecommend && (
              <div className="border border-[#004532]/25 rounded-2xl p-5 relative overflow-hidden shadow-sm bg-gradient-to-br from-white via-[#f8faf6] to-[#ecfdf5] transition-all">
                <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
                  <span className="material-symbols-outlined text-[96px] text-[#004532]">
                    account_balance
                  </span>
                </div>

                {/* Header Strip */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4 pb-3 border-b border-[#004532]/10 relative z-10">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-[#004532] text-[#b3efd4] flex items-center justify-center shadow-xs">
                      <span className="material-symbols-outlined text-lg">auto_awesome</span>
                    </div>
                    <div>
                      <h3 className="text-xs font-black uppercase tracking-wider text-[#004532] m-0">
                        Institutional FD Intelligence &amp; Recommendation
                      </h3>
                      <p className="text-[11px] text-[#5F6B7A] m-0">
                        Evaluating D-SIB systemic safety, DICGC ₹5 Lakh coverage, credit rating, and optimal tenures
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openCompareModal()}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-white text-[#004532] border border-[#004532]/30 hover:bg-[#f1f4f0] transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                    >
                      <span className="material-symbols-outlined text-[13px]">balance</span>
                      <span>Compare All 18+ Banks Live →</span>
                    </button>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#004532]/10 text-[#004532] border border-[#004532]/20">
                      RBI &amp; DICGC Benchmarked
                    </span>
                  </div>
                </div>

                {/* Strategy Tabs */}
                <div className="flex gap-2 mb-4 overflow-x-auto pb-1 relative z-10">
                  {yieldOptimizationRecommend.recommendations.map((rec) => {
                    const isSelected = selectedStrategyTab === rec.strategyId || (!yieldOptimizationRecommend.recommendations.some(r => r.strategyId === selectedStrategyTab) && rec === yieldOptimizationRecommend.recommendations[0]);
                    return (
                      <button
                        key={rec.strategyId}
                        type="button"
                        onClick={() => setSelectedStrategyTab(rec.strategyId)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap border ${
                          isSelected
                            ? 'bg-[#004532] text-white border-[#004532] shadow-xs'
                            : 'bg-white text-[#3f4944] border-[#bec9c2]/50 hover:bg-[#f1f4f0]'
                        }`}
                      >
                        <span>{rec.badge}</span>
                        <span>{rec.title}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Active Strategy Detailed Card */}
                {(() => {
                  const activeRec = yieldOptimizationRecommend.recommendations.find(r => r.strategyId === selectedStrategyTab) || yieldOptimizationRecommend.recommendations[0];
                  if (!activeRec) return null;

                  return (
                    <div className="space-y-4 relative z-10 text-sm">
                      <div className="bg-white rounded-xl p-4 border border-[#004532]/15 shadow-2xs space-y-3">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-[#e1e3e0] pb-2.5">
                          <div>
                            <span className="text-[10px] font-bold text-[#5F6B7A] uppercase tracking-wider block">
                              Recommended Institution
                            </span>
                            <div className="flex items-center gap-2">
                              <h4 className="text-base font-black text-[#004532] m-0">
                                {activeRec.bankName}
                              </h4>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#ecfdf5] text-[#065f46] border border-[#10b981]/30">
                                {activeRec.rating}
                              </span>
                            </div>
                          </div>

                          <div className="text-left sm:text-right">
                            <span className="text-[10px] font-bold text-[#5F6B7A] uppercase tracking-wider block">
                              Recommended Yield
                            </span>
                            <div className="flex items-baseline gap-1">
                              <span className="text-xl font-black text-[#059669]">
                                {(Number(activeRec.recommendedRate) || Number(activeRec.bank?.standardRate) || 7.0).toFixed(2)}%
                              </span>
                              <span className="text-xs text-[#5F6B7A] font-semibold">p.a.</span>
                              {activeRec.seniorRate != null && (
                                <span className="text-[10px] text-[#065f46] font-bold ml-1">
                                  ({(Number(activeRec.seniorRate) || 7.5).toFixed(2)}% Sr.)
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Multi-Criteria Matrix Badges */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                          <div className="bg-[#f8faf6] rounded-lg p-2.5 border border-[#bec9c2]/40">
                            <span className="text-[10px] font-bold text-[#5F6B7A] uppercase block">Safety Score</span>
                            <span className="text-sm font-black text-[#004532]">{activeRec.safetyScore || 90} / 100</span>
                            <span className="text-[9px] text-[#065f46] block font-semibold">Institutional Grade</span>
                          </div>

                          <div className="bg-[#f8faf6] rounded-lg p-2.5 border border-[#bec9c2]/40">
                            <span className="text-[10px] font-bold text-[#5F6B7A] uppercase block">Deposit Insurance</span>
                            <span className="text-sm font-black text-[#0284c7]">DICGC ₹5 Lakh</span>
                            <span className="text-[9px] text-[#0369a1] block font-semibold">100% Sovereign Covered</span>
                          </div>

                          <div className="bg-[#f8faf6] rounded-lg p-2.5 border border-[#bec9c2]/40">
                            <span className="text-[10px] font-bold text-[#5F6B7A] uppercase block">Optimal Tenure</span>
                            <span className="text-sm font-black text-[#d97706]">{activeRec.tenureLabel || 'Optimal'}</span>
                            <span className="text-[9px] text-[#b45309] block font-semibold">Sweet-Spot Curve</span>
                          </div>

                          <div className="bg-[#f8faf6] rounded-lg p-2.5 border border-[#bec9c2]/40">
                            <span className="text-[10px] font-bold text-[#5F6B7A] uppercase block">Net Annual Gain</span>
                            <span className="text-sm font-black text-[#059669]">
                              +{formatIndianCurrency(activeRec.extraAnnualInterest || 0)}
                            </span>
                            <span className="text-[9px] text-[#065f46] block font-semibold">+{(Number(activeRec.diff) || 0).toFixed(2)}% over current</span>
                          </div>
                        </div>

                        {/* Rationale & DICGC Insurance Guidance Note */}
                        <div className="p-3 bg-[#f0fdf4] rounded-xl border border-[#10b981]/25 text-xs text-[#065f46] space-y-1">
                          <div className="font-bold flex items-center gap-1.5">
                            <span>🛡️</span>
                            <span>{activeRec.dicgcNote}</span>
                          </div>
                          <div className="text-[11px] text-[#3f4944] leading-relaxed">
                            {activeRec.rationale}
                          </div>
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div className="flex flex-wrap gap-3 pt-1">
                        <button 
                          type="button"
                          onClick={openAddDrawer}
                          className="px-4 py-2.5 bg-[#004532] text-white rounded-xl font-bold hover:bg-[#065f46] transition-all shadow-sm border-none text-xs cursor-pointer flex items-center gap-1.5"
                        >
                          <span className="material-symbols-outlined text-sm">add_circle</span>
                          {activeRec.actionText}
                        </button>
                        <button 
                          type="button"
                          onClick={() => showToast(`Preclosure request logged for ${yieldOptimizationRecommend.lowestFd.bankName} receipt ${yieldOptimizationRecommend.lowestFd.fdNo || ''}. Reinvesting in ${activeRec.shortName}.`, "info")}
                          className="px-4 py-2.5 border border-[#004532] text-[#004532] bg-white rounded-xl font-bold hover:bg-[#004532]/5 transition-all text-xs cursor-pointer"
                        >
                          Execute Preclosure &amp; Reinvest
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* List of active cards */}
            {fdsWithLiveAccruals.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-12 bg-white rounded-xl border border-dashed border-[#bec9c2] text-center w-full min-h-[300px] md:col-span-2">
                <span className="material-symbols-outlined text-[48px] text-[#8e9192] mb-3">account_balance_wallet</span>
                <h3 className="font-bold text-lg text-[#181c1a] mb-1">No Fixed Deposits</h3>
                <p className="text-sm text-[#3f4944] mb-4">You haven't added any fixed deposits to your workspace yet.</p>
                <div className="flex items-center gap-3 flex-wrap justify-center">
                  <button 
                    id="btn-add-fd-empty-portfolio"
                    type="button"
                    onClick={openAddDrawer} 
                    className="px-4 py-2 bg-[#004532] text-white rounded-lg font-bold hover:bg-[#065f46] transition-all shadow-sm border-none text-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-sm">add</span>
                    Add Fixed Deposit
                  </button>
                  <button 
                    type="button"
                    onClick={() => openCompareModal(100000)} 
                    className="px-4 py-2 bg-white border border-[#004532] text-[#004532] rounded-lg font-bold hover:bg-[#004532]/10 transition-all text-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-sm">balance</span>
                    Compare Live Bank FD Rates
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                {fdsWithLiveAccruals.map((fd) => {
                  const expanded = expandedCards[fd.id];
                  const todayStr = new Date().toISOString().split('T')[0];
                  const daysLeft = daysUntil(fd.maturityDate);

                  let isMatured = false;
                  let isMaturingSoon = false;

                  if (fd.maturityDate && fd.maturityDate < todayStr) {
                    isMatured = true;
                  } else if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 30) {
                    isMaturingSoon = true;
                  }

                  return (
                    <div key={fd.id} className={`bg-white rounded-xl border shadow-sm overflow-hidden transition-all duration-200 hover:shadow-md flex flex-col ${
                      isMatured ? 'border-red-300' : isMaturingSoon ? 'border-amber-300' : 'border-[#bec9c2]'
                    }`}>
                      <div className="p-4 flex flex-col gap-3">
                        
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 flex items-center justify-center rounded-full border ${
                              isMatured ? 'bg-red-50 border-red-200 text-red-700' : isMaturingSoon ? 'bg-amber-50 border-amber-200 text-amber-700' : 'bg-[#f7faf6] border-[#bec9c2]/50 text-[#004532]'
                            }`}>
                              <span className="material-symbols-outlined text-[20px]">
                                {isMatured ? 'event_busy' : isMaturingSoon ? 'alarm' : 'account_balance'}
                              </span>
                            </div>
                            <div>
                              <h3 className="font-bold text-sm text-[#181c1a]">{fd.bankName}</h3>
                              <span className="text-[10px] font-bold text-[#3f4944]">FD No: {fd.fdNo || 'N/A'}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {isMatured ? (
                              <span className="px-2 py-0.5 font-black text-[9px] rounded uppercase bg-red-100 text-red-800 border border-red-300">
                                Matured
                              </span>
                            ) : isMaturingSoon ? (
                              <span className="px-2 py-0.5 font-black text-[9px] rounded uppercase bg-amber-100 text-amber-800 border border-amber-300">
                                Maturing in {daysLeft}d
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 font-bold text-[9px] rounded uppercase bg-[#b3efd4]/30 text-[#00513b]">
                                Active ({daysLeft !== null ? `${daysLeft}d` : 'Current'})
                              </span>
                            )}

                            <button 
                              className="p-1 rounded-full hover:bg-[#f1f4f0] transition-colors border-none bg-transparent cursor-pointer flex items-center"
                              onClick={() => toggleDetails(fd.id)}
                            >
                              <span className={`material-symbols-outlined text-[#3f4944] chevron-icon ${expanded ? 'rotated' : ''}`}>
                                expand_more
                              </span>
                            </button>
                          </div>
                        </div>

                        {/* Notification Alert Banners */}
                        {isMatured && (
                          <div className="bg-red-50 border border-red-200 rounded-lg p-2.5 flex items-start gap-2 text-xs text-red-800 font-bold">
                            <span className="material-symbols-outlined text-red-600 text-base mt-0.5">report_problem</span>
                            <div>
                              <span>Deposit Matured: Matured on {formatDateLocalized(fd.maturityDate, 'short')}. Please collect payout or renew.</span>
                            </div>
                          </div>
                        )}

                        {isMaturingSoon && (
                          <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 flex items-start gap-2 text-xs text-amber-800 font-bold">
                            <span className="material-symbols-outlined text-amber-600 text-base mt-0.5">alarm</span>
                            <div>
                              <span>Maturing Soon: Reaches maturity in {daysLeft} days on {formatDateLocalized(fd.maturityDate, 'short')}.</span>
                            </div>
                          </div>
                        )}

                        <div className="flex justify-between items-end">
                          <div>
                            <span className="text-xs text-[#404944] font-bold block uppercase tracking-wider">Invested Principal</span>
                            <span className="text-xl font-black text-[#004532] block">
                              {formatIndianCurrency(fd.principal, true, 2)}
                            </span>
                          </div>

                          <div className="text-right">
                            <span className="text-[10px] text-[#725c00] font-bold block uppercase tracking-wider">Rate</span>
                            <span className="text-sm font-extrabold text-[#725c00]">
                              {Number(fd.rate).toFixed(2)}% p.a.
                            </span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[#e1e3e0] flex justify-between items-center text-xs">
                          <button 
                            className="text-[#004532] font-bold text-xs bg-transparent border-none cursor-pointer hover:underline p-0"
                            onClick={() => toggleDetails(fd.id)}
                          >
                            {expanded ? 'Hide Full Breakdown' : 'View Full Breakdown'}
                          </button>
                          <span className="text-[10px] font-bold text-[#404944]">
                            Live Accrued: {formatIndianCurrency(fd.liveValue || getLiveAccruedValue(fd), true, 2)}
                          </span>
                        </div>

                      </div>

                      {/* Collapsible details pane */}
                      <div className={`details-content ${expanded ? 'expanded' : ''}`}>
                        <div className="p-4 grid grid-cols-2 gap-y-2 gap-x-2 bg-[#f7faf6]/50 border-t border-[#bec9c2]/30 text-xs">
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Invested Principal</span>
                            <span className="font-semibold text-sm">{formatIndianCurrency(fd.principal)}</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Guaranteed Maturity</span>
                            <span className="font-semibold text-sm text-[#004532]">{formatIndianCurrency(fd.maturityAmt)}</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Maturity Date</span>
                            <span className="font-medium">{fd.maturityDate ? formatDateLocalized(fd.maturityDate, 'short') : '—'}</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Interest Rate</span>
                            <span className="font-medium">{Number(fd.rate).toFixed(2)}% p.a.</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Account Holder</span>
                            <span className="font-medium">{ownerName(fd.owner_id, owners)}</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Nominee</span>
                            <span className="font-medium text-[#3f4944]">{fd.nominee || 'Not Specified'}</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Invested Date</span>
                            <span className="font-medium">{(fd.investedDate || fd.startDate) ? formatDateLocalized(fd.investedDate || fd.startDate, 'short') : '—'}</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Tenure</span>
                            <span className="font-medium">{fd.tenureMonths ? `${fd.tenureMonths} Months` : '12 Months'}</span>
                          </div>
                          
                          <div className="flex flex-col gap-1 col-span-2 border-t border-[#bec9c2]/20 pt-3">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Reinvestment Instruction</span>
                            <div className="flex items-center gap-1.5 font-medium">
                              {fd.cumulative ? (
                                <>
                                  <span className="text-[#181c1a]">{'Cumulative Reinvestment'}</span>
                                  <span className="material-symbols-outlined text-sm text-[#3f4944]">refresh</span>
                                </>
                              ) : (
                                <>
                                  <span className="px-2 py-0.5 rounded bg-[#725c00]/10 text-[#725c00] font-bold text-[10px] uppercase">
                                    Payout Maturity Interest (Non-Cumulative)
                                  </span>
                                  <span className="material-symbols-outlined text-sm text-[#725c00]">payments</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex gap-2 col-span-2 mt-2">
                            <button 
                              onClick={() => openEditDrawer(fd)}
                              className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-white border border-[#bec9c2] text-[#004532] hover:bg-[#004532]/5 rounded transition-all text-xs font-bold cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[16px]">edit</span>Edit
                            </button>
                            <button 
                              onClick={() => showToast("FD certificate downloaded successfully.", "success")}
                              className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-white border border-[#bec9c2] text-[#004532] hover:bg-[#004532]/5 rounded transition-all text-xs font-bold cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[16px]">download</span>Certificate
                            </button>
                            <button 
                              type="button"
                              onClick={() => openCompareModal(Number(fd.principal), fd.bankName?.toLowerCase())}
                              className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-emerald-50 border border-emerald-300 text-[#004532] hover:bg-emerald-100 rounded transition-all text-xs font-bold cursor-pointer"
                              title="Compare this deposit against live bank rates"
                            >
                              <span className="material-symbols-outlined text-[16px]">balance</span>Compare Rates
                            </button>
                          </div>
                        </div>
                      </div>

                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right sidebar */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="sticky top-20 space-y-4">
              
              {/* Maturity Timeline Card */}
              <div className="bg-white border border-[#bec9c2] rounded-xl p-4 shadow-sm">
                <h3 className="font-bold text-sm text-[#181c1a] uppercase tracking-wider mb-4 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#004532]">calendar_month</span>
                  Maturity Timeline
                </h3>
                
                <div className="timeline-scroll">
                  <div className="relative pl-4 border-l-2 border-[#bec9c2]/30 space-y-4 py-1">
                    {timelineMaturities.map((fd) => {
                      const parsedDate = new Date(fd.maturityDate);
                      const dateText = parsedDate.toLocaleDateString(isUS ? 'en-US' : 'en-IN', { month: 'short', year: 'numeric' });
                      
                      return (
                        <div key={fd.id} className="relative group">
                          {/* Timeline marker */}
                          <div className="absolute -left-[21px] top-0.5 w-3 h-3 bg-white border-2 border-[#725c00] rounded-full group-hover:scale-125 transition-transform" />
                          <span className="text-[10px] text-[#725c00] font-black uppercase tracking-wider block mb-1">{dateText}</span>
                          <h4 className="font-bold text-xs text-[#181c1a]">{fd.bankName}</h4>
                          <p className="text-[11px] text-[#3f4944] mt-0.5">{formatIndianCurrency(fd.maturityAmt)}</p>
                        </div>
                      );
                    })}
                    
                    {timelineMaturities.length === 0 && (
                      <div className="text-xs text-[#3f4944] italic py-2">No upcoming maturities.</div>
                    )}
                  </div>
                </div>
              </div>

              {/* Category Allocation Donut Chart */}
              <div className="bg-white border border-[#bec9c2] rounded-xl p-4 shadow-sm">
                <h3 className="font-bold text-sm text-[#181c1a] uppercase tracking-wider mb-4">Category Allocation</h3>
                
                <div className="flex flex-col items-center gap-4">
                  {/* SVG Donut */}
                  <div className="relative w-40 h-40 flex items-center justify-center">
                    <svg width="160" height="160" viewBox="0 0 36 36" className="transform -rotate-90">
                      <circle cx="18" cy="18" r="16" fill="transparent" stroke="#f1f4f0" strokeWidth="3" />
                      {donutChartData.sectors.map((sector) => (
                        <circle
                          key={sector.category}
                          cx="18"
                          cy="18"
                          r="16"
                          fill="transparent"
                          stroke={sector.color}
                          strokeWidth="3.5"
                          strokeDasharray={sector.strokeDasharray}
                          strokeDashoffset={sector.strokeDashoffset}
                          className="transition-all duration-500"
                        />
                      ))}
                    </svg>
                    
                    <div className="absolute flex flex-col items-center text-center px-3 max-w-full">
                      <span className="text-[9px] text-[#3f4944] uppercase font-bold tracking-wider">Top Category</span>
                      <span className="text-xs font-black text-[#004532] truncate w-24 block">{donutChartData.topCategory}</span>
                    </div>
                  </div>

                  {/* Legends */}
                  <div className="w-full space-y-2.5 text-xs font-medium">
                    {donutChartData.sectors.map((sector) => (
                      <div key={sector.category} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: sector.color }} />
                          <span className="text-[#3f4944] truncate w-32 inline-block">{sector.category}</span>
                        </div>
                        <span className="font-bold text-[#181c1a]">{sector.pct}% ({sector.count})</span>
                      </div>
                    ))}
                  </div>

                </div>
              </div>

            </div>
          </aside>

        </div>

      </div>

      {/* Drawer Form Modal */}
      {(() => {
        const modalContent = (
          <div 
            className={`fixed inset-0 z-[9999] overscroll-contain ${drawerOpen ? "visible pointer-events-auto" : "invisible pointer-events-none"}`}
          >
            <div 
              className={`fixed inset-0 transition-opacity duration-300 ${drawerOpen ? "opacity-100" : "opacity-0"}`}
              style={{
                backgroundColor: 'rgba(0, 31, 21, 0.72)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)'
              }}
              onClick={() => setDrawerOpen(false)}
              onWheel={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onTouchMove={(e) => { e.preventDefault(); e.stopPropagation(); }}
            />
            <div 
              className={`asset-drawer-panel fixed inset-y-0 right-0 h-full max-h-screen w-full max-w-lg bg-white shadow-2xl border-l border-[#bec9c2] transform transition-transform duration-300 ease-in-out flex flex-col overflow-hidden overscroll-contain ${drawerOpen ? "translate-x-0" : "translate-x-full"}`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
            <div className="p-6 border-b border-[#bec9c2] flex items-center justify-between bg-[#f8faf6] shrink-0">
              <div>
                <h2 className="asset-drawer-title text-xl font-bold text-[#002d1f] tracking-tight m-0">
                  {selectedFD ? "Edit Fixed Deposit" : "Add Fixed Deposit"}
                </h2>
                <p className="asset-drawer-subtitle text-xs text-[#404944] m-0 mt-1">
                  {selectedFD ? "Update term deposit records" : "Record a new fixed-term certificate"}
                </p>
              </div>
              <button
                type="button"
                className="p-2 hover:bg-[#e6e9e5] rounded-full transition-all active:scale-95 border-none bg-transparent cursor-pointer flex items-center"
                onClick={() => setDrawerOpen(false)}
              >
                <span className="material-symbols-outlined text-[#3f4944]">close</span>
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleFormSubmit} noValidate className="flex flex-col flex-grow overflow-hidden overscroll-contain">
              <div className="p-6 flex-grow overflow-y-auto space-y-5 overscroll-contain">
                {formErrors.length > 0 && (
                  <div className="p-4 bg-[#ffdad6] border border-[#ba1a1a]/20 rounded-lg text-xs font-semibold text-[#ba1a1a] space-y-1">
                    {formErrors.map((err, idx) => (
                      <div key={idx}>• {err}</div>
                    ))}
                  </div>
                )}
                
                {/* Bank Name */}
                <div className="flex flex-col gap-1.5">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Bank Name *</label>
                  <input
                    type="text"
                    value={form.bankName}
                    onChange={e => setForm({ ...form, bankName: e.target.value })}
                    placeholder="e.g. ICICI Bank, HDFC Bank, SBI"
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a] transition-all"
                  />
                </div>

                {/* Category & Receipt Number */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Category *</label>
                    <select
                      value={form.category}
                      onChange={e => setForm({ ...form, category: e.target.value })}
                      className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a] transition-all"
                    >
                      <option value="Bank FD">Bank FD</option>
                      <option value="NBFC FD">NBFC FD</option>
                      <option value="Corporate FD">Corporate FD</option>
                      <option value="Small Finance Bank">Small Finance Bank</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Receipt / FD Number</label>
                    <input
                      type="text"
                      value={form.fdNo}
                      onChange={e => setForm({ ...form, fdNo: e.target.value })}
                      placeholder="e.g. FD-90123 (Auto-generated if empty)"
                      className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a] transition-all"
                    />
                  </div>
                </div>

                {/* Holder & Nominee */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Holder / Owner *</label>
                    <select
                      value={form.owner_id || (owners?.[0]?.id || '')}
                      onChange={e => setForm({ ...form, owner_id: e.target.value })}
                      className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a] transition-all"
                    >
                      {owners.length === 0 ? (
                        <option value="owner_1">Primary Account Holder</option>
                      ) : (
                        owners.map(o => (
                          <option key={o.id} value={o.id}>{o.name}</option>
                        ))
                      )}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Nominee Name</label>
                    <input
                      type="text"
                      value={form.nominee}
                      onChange={e => setForm({ ...form, nominee: e.target.value })}
                      placeholder="e.g. Spouse / Family Member"
                      className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a] transition-all"
                    />
                  </div>
                </div>

                {/* Principal & Maturity Value */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Principal Amount ({currencySymbol}) *</label>
                    <IndianNumberInput
                      placeholder="e.g. 1,00,000"
                      value={form.principal}
                      onChange={val => {
                        setForm(prev => {
                          const updated = { ...prev, principal: val };
                          const p = Number(val || 0);
                          const r = Number(updated.rate || 0);
                          if (p > 0 && r > 0 && updated.investedDate && updated.maturityDate) {
                            const d1 = new Date(updated.investedDate);
                            const d2 = new Date(updated.maturityDate);
                            const diffMs = d2.getTime() - d1.getTime();
                            if (diffMs > 0) {
                              const t = diffMs / (1000 * 60 * 60 * 24 * 365.25);
                              updated.maturityAmt = String(Math.round(p * Math.pow(1 + r / 400, 4 * t)));
                            }
                          }
                          return updated;
                        });
                      }}
                      className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a] transition-all"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Maturity Amount ({currencySymbol})</label>
                      <button
                        type="button"
                        onClick={() => {
                          const p = Number(String(form.principal || '').replace(/,/g, ''));
                          const r = Number(form.rate || 0);
                          if (p > 0 && r > 0 && form.investedDate && form.maturityDate) {
                            const d1 = new Date(form.investedDate);
                            const d2 = new Date(form.maturityDate);
                            const diffMs = d2.getTime() - d1.getTime();
                            if (diffMs > 0) {
                              const t = diffMs / (1000 * 60 * 60 * 24 * 365.25);
                              const calculated = Math.round(p * Math.pow(1 + r / 400, 4 * t));
                              setForm(prev => ({ ...prev, maturityAmt: String(calculated) }));
                            }
                          }
                        }}
                        className="text-[10px] font-bold text-[#004532] hover:underline bg-transparent border-none p-0 cursor-pointer"
                        title="Auto-calculate compound maturity based on principal, rate and dates"
                      >
                        Auto-calculate
                      </button>
                    </div>
                    <IndianNumberInput
                      placeholder="Auto-calculated if blank"
                      value={form.maturityAmt}
                      onChange={val => setForm(prev => ({ ...prev, maturityAmt: val }))}
                      className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a] transition-all"
                    />
                  </div>
                </div>

                {/* Interest Rate & Reinvestment */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Interest Rate (% p.a.) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={form.rate}
                      onChange={e => {
                        const newRate = e.target.value;
                        setForm(prev => {
                          const updated = { ...prev, rate: newRate };
                          const p = Number(String(updated.principal || '').replace(/,/g, ''));
                          const r = Number(newRate || 0);
                          if (p > 0 && r > 0 && updated.investedDate && updated.maturityDate) {
                            const d1 = new Date(updated.investedDate);
                            const d2 = new Date(updated.maturityDate);
                            const diffMs = d2.getTime() - d1.getTime();
                            if (diffMs > 0) {
                              const t = diffMs / (1000 * 60 * 60 * 24 * 365.25);
                              updated.maturityAmt = String(Math.round(p * Math.pow(1 + r / 400, 4 * t)));
                            }
                          }
                          return updated;
                        });
                      }}
                      placeholder="e.g. 7.5"
                      className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a] transition-all"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Maturity Instruction</label>
                    <select
                      value={form.cumulative}
                      onChange={e => setForm({ ...form, cumulative: Number(e.target.value) })}
                      className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a] transition-all"
                    >
                      <option value="1">Cumulative (Compounded on Maturity)</option>
                      <option value="0">Non-Cumulative (Regular Interest Payout)</option>
                    </select>
                  </div>
                </div>

                {/* Quick Tenure Selection */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Quick Tenure Selection</label>
                    <span className="text-[10px] text-[#404944]">Click to auto-set maturity date</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {[
                      { label: '6 Months', months: 6 },
                      { label: '1 Year', months: 12 },
                      { label: '2 Years', months: 24 },
                      { label: '3 Years', months: 36 },
                      { label: '5 Years', months: 60 }
                    ].map(t => (
                      <button
                        key={t.label}
                        type="button"
                        onClick={() => handleApplyTenure(t.months)}
                        className="px-3 py-1.5 text-xs font-bold rounded-lg border border-[#bec9c2] hover:border-[#004532] hover:bg-[#004532]/10 text-[#004532] transition-colors cursor-pointer bg-white active:scale-95 shadow-2xs"
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dates */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Invested Date *</label>
                    <input
                      type="date"
                      value={form.investedDate}
                      onChange={e => setForm({ ...form, investedDate: e.target.value })}
                      className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a] transition-all"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Maturity Date *</label>
                    <input
                      type="date"
                      value={form.maturityDate}
                      onChange={e => {
                        const newMatDate = e.target.value;
                        setForm(prev => {
                          const updated = { ...prev, maturityDate: newMatDate };
                          const p = Number(String(updated.principal || '').replace(/,/g, ''));
                          const r = Number(updated.rate || 0);
                          if (p > 0 && r > 0 && updated.investedDate && newMatDate) {
                            const d1 = new Date(updated.investedDate);
                            const d2 = new Date(newMatDate);
                            const diffMs = d2.getTime() - d1.getTime();
                            if (diffMs > 0) {
                              const t = diffMs / (1000 * 60 * 60 * 24 * 365.25);
                              updated.maturityAmt = String(Math.round(p * Math.pow(1 + r / 400, 4 * t)));
                            }
                          }
                          return updated;
                        });
                      }}
                      className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a] transition-all"
                    />
                  </div>
                </div>

                {/* Live Maturity Summary Badge */}
                {Number(String(form.principal || '').replace(/,/g, '')) > 0 && Number(form.rate || 0) > 0 && (
                  <div className="p-3 bg-[#e8f5ee] border border-[#004532]/20 rounded-xl text-xs flex items-center justify-between text-[#004532]">
                    <div className="flex items-center gap-1.5 font-bold">
                      <span className="material-symbols-outlined text-[16px]">trending_up</span>
                      <span>Estimated Return:</span>
                    </div>
                    <div className="text-right">
                      <div className="font-numeric-data font-black text-sm">
                        {formatIndianCurrency(Number(String(form.maturityAmt || form.principal || '0').replace(/,/g, '')), true, 0)}
                      </div>
                      <div className="text-[10px] text-[#004532]/70 font-semibold">
                        + {formatIndianCurrency(Math.max(0, Number(String(form.maturityAmt || '0').replace(/,/g, '')) - Number(String(form.principal || '0').replace(/,/g, ''))), true, 0)} gain
                      </div>
                    </div>
                  </div>
                )}

                <div className="text-[10px] text-[#3f4944] italic">
                  * Denotes a required field. If maturity amount is left blank, it will automatically compound quarterly.
                </div>
              </div>

              {/* Fixed Sticky Footer Actions */}
              <div 
                className="p-4 border-t border-[#bec9c2] bg-white shrink-0 flex items-center gap-3 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] sticky bottom-0 z-20 overscroll-none"
                onWheel={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
              >
                {selectedFD && (
                  <button
                    type="button"
                    onClick={() => setDeleteId(selectedFD.id)}
                    className="px-4 py-2 bg-white border border-[#ba1a1a] text-[#ba1a1a] hover:bg-[#ba1a1a]/5 font-bold rounded-lg transition-all text-xs cursor-pointer mr-auto"
                  >
                    Delete FD
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="px-5 py-2.5 bg-white border border-[#bec9c2] text-[#181c1a] hover:bg-[#f1f4f0] font-bold rounded-lg transition-all text-xs cursor-pointer ml-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="btn-save-fixed-deposit"
                  className="px-6 py-2.5 bg-[#004532] text-white hover:bg-[#065f46] active:scale-95 font-bold rounded-lg transition-all text-xs cursor-pointer border-none shadow-md flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">check_circle</span>
                  <span>{selectedFD ? "Save Changes" : "Add Fixed Deposit"}</span>
                </button>
              </div>

            </form>
          </div>
        </div>
        );
        return typeof document !== 'undefined' && document.body ? createPortal(modalContent, document.body) : modalContent;
      })()}

      {/* Clear All Confirmation Modal */}
      {confirmClearAll && (
        <ConfirmDialog
          title="Delete All Fixed Deposits"
          msg={`Are you sure you want to permanently delete all ${fds.length} Fixed Deposit records? This action cannot be undone.`}
          onConfirm={handleClearAll}
          onCancel={() => setConfirmClearAll(false)}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteId && (
        <ConfirmDialog
          msg="Are you sure you want to delete this Fixed Deposit receipt? This action cannot be undone."
          onConfirm={() => handleDeleteConfirm(deleteId)}
          onCancel={() => setDeleteId(null)}
        />
      )}

      {/* Import Confirmation & Allocation Modal */}
      <ImportConfirmModal
        isOpen={!!pendingImport}
        onClose={() => setPendingImport(null)}
        onConfirm={handleConfirmImportAllocation}
        pageName="Fixed Deposits"
        assetLabel="Fixed Deposits"
        assetType="fixedDeposits"
        fileName={pendingImport?.fileName}
        existingCount={pendingImport?.existingCount || 0}
        importedItems={pendingImport?.importedItems || []}
        owners={owners}
      />

      {/* Compare All Bank FD Rates Modal */}
      <CompareBankFdModal
        isOpen={showCompareAllBanksModal}
        onClose={() => setShowCompareAllBanksModal(false)}
        onSelectBankForAdd={handleSelectBankFromCompare}
        showToast={showToast}
        initialDepositAmount={compareDepositAmount}
        initialBankId={compareInitialBankId}
      />

    </div>
  );
}
