import React, { useState, useEffect, useMemo, useContext, useRef } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import { DB } from '../utils/db';
import { genId, today } from '../utils/formatters';
import { SectionNavigationContext, useModalScrollLock } from './SharedComponents';
import { validateImportFile, downloadImportTemplate, extractSheetRows, getImportRowVal, parseExcelDate } from '../utils/importSchemas';
import { ImportConfirmModal } from './ImportConfirmModal';
import {
  formatINR,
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
  getFamilyIncome
} from '../utils/financeEngines';
import { getFamilyAvatar as getOwnerAvatar } from '../utils/avatarHelper';
import { formatCurrencyLocalized, getCurrencySymbol, formatDateLocalized, getRegionVariant } from '../utils/localeConfig';

// Loan Type Colors & Donut Styling
const LOAN_TYPE_COLORS = {
  'Home Loan': { bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300', dot: '#10b981' },
  'Car Loan': { bg: 'bg-indigo-100', text: 'text-indigo-800', border: 'border-indigo-300', dot: '#6366f1' },
  'Personal Loan': { bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-300', dot: '#f59e0b' },
  'Education Loan': { bg: 'bg-sky-100', text: 'text-sky-800', border: 'border-sky-300', dot: '#0284c7' },
  'Gold Loan': { bg: 'bg-yellow-100', text: 'text-yellow-800', border: 'border-yellow-300', dot: '#eab308' },
  'Business Loan': { bg: 'bg-purple-100', text: 'text-purple-800', border: 'border-purple-300', dot: '#8b5cf6' },
  'Overdraft': { bg: 'bg-[#002d1f]/10', text: 'text-[#002d1f]', border: 'border-[#002d1f]/30', dot: '#002d1f' }
};

const bankBenchmarks = {
  'Home Loan': [
    { bank: 'SBI Home Loans', rate: 8.35, processingFee: '0.35%' },
    { bank: 'HDFC Bank', rate: 8.40, processingFee: '0.50%' },
    { bank: 'ICICI Bank', rate: 8.50, processingFee: '0.50%' },
    { bank: 'Bank of Baroda', rate: 8.40, processingFee: '0.25%' },
  ],
  'Car Loan': [
    { bank: 'SBI Auto Loan', rate: 8.65, processingFee: '0.50%' },
    { bank: 'HDFC Car Loan', rate: 8.75, processingFee: '0.50%' },
    { bank: 'ICICI Bank', rate: 8.85, processingFee: '0.50%' },
  ],
  'Personal Loan': [
    { bank: 'HDFC Bank', rate: 10.50, processingFee: '1.00%' },
    { bank: 'ICICI Bank', rate: 10.75, processingFee: '1.00%' },
    { bank: 'SBI Express Credit', rate: 11.00, processingFee: '1.00%' },
  ],
  'Education Loan': [
    { bank: 'SBI Student Loan', rate: 8.15, processingFee: '0.00%' },
    { bank: 'Bank of Baroda', rate: 8.55, processingFee: '0.00%' },
  ],
  'Gold Loan': [
    { bank: 'Muthoot Finance', rate: 9.50, processingFee: '0.50%' },
    { bank: 'SBI Gold Loan', rate: 8.65, processingFee: '0.25%' },
  ],
  'Business Loan': [
    { bank: 'HDFC SME', rate: 11.25, processingFee: '1.25%' },
    { bank: 'SBI MSME', rate: 10.85, processingFee: '1.00%' },
  ],
  'Overdraft': [
    { bank: 'SBI OD Facility', rate: 9.25, processingFee: '0.50%' },
    { bank: 'HDFC SmartOD', rate: 9.50, processingFee: '0.50%' },
  ]
};

// Standardized Currency Formatter
const fmtCurr = (val, compact = false) => {
  return formatCurrencyLocalized(val, compact);
};

// Utility for English Ordinal Date Suffixes (1st, 2nd, 3rd, 5th, 21st)
const getOrdinalSuffix = (num) => {
  const n = Number(num) || 0;
  if (!n) return '';
  const j = n % 10;
  const k = n % 100;
  if (j === 1 && k !== 11) return n + "st";
  if (j === 2 && k !== 12) return n + "nd";
  if (j === 3 && k !== 13) return n + "rd";
  return n + "th";
};

// Format raw string/number into numeric system
const formatIndianNumberStr = (val) => {
  if (val === null || val === undefined || val === '') return '';
  const cleanStr = String(val).replace(/[^0-9.]/g, '');
  if (!cleanStr) return '';
  const isUS = getRegionVariant() === 'US';
  const parts = cleanStr.split('.');
  let integerPart = parts[0];
  const decimalPart = parts.length > 1 ? '.' + parts[1] : '';

  if (isUS) {
    integerPart = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  } else if (integerPart.length > 3) {
    const lastThree = integerPart.substring(integerPart.length - 3);
    const otherNumbers = integerPart.substring(0, integerPart.length - 3);
    integerPart = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + lastThree;
  }
  return integerPart + decimalPart;
};

// Utility to extract raw float number from formatted string
const parseRawNumber = (val) => {
  if (!val) return 0;
  return Number(String(val).replace(/,/g, '')) || 0;
};

export default function LoansSection({ owners = [], showToast }) {
  const isUS = getRegionVariant() === 'US';
  const currencySymbol = getCurrencySymbol();
  const [data, setData] = useState(() => {
    const existing = DB.get('loans');
    return Array.isArray(existing) ? existing : [];
  });
  const [pendingImport, setPendingImport] = useState(null);

  useEffect(() => {
    const existing = DB.get('loans');
    if (Array.isArray(existing)) {
      setData(existing);
    }
  }, []);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // Filters & Controls
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('ALL');
  const [filterOwner, setFilterOwner] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [customPrepayAmount, setCustomPrepayAmount] = useState(100000);
  const [selectedCompareLoanId, setSelectedCompareLoanId] = useState(null);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [targetLenderChoice, setTargetLenderChoice] = useState('custom');
  const [customSimRate, setCustomSimRate] = useState(8.35);

  useModalScrollLock(showModal || !!confirmDeleteId || confirmClearAll || !!pendingImport || showCompareModal);

  // Interactive Hover & Scrollable Calendar Month Popup with Dynamic getBoundingClientRect Position
  const [activeCalendarPopup, setActiveCalendarPopup] = useState(null);
  const calendarContainerRef = useRef(null);
  const popoverTimeoutRef = useRef(null);

  const { goBack: backFn } = useContext(SectionNavigationContext) || {};

  const primaryOwner = owners.find(o => o.is_primary) || owners[0] || { id: 'owner_1', name: 'Primary Member' };
  const primaryOwnerObj = primaryOwner;

  const defaultForm = {
    name: '',
    lender: '',
    loanType: 'Home Loan',
    owner_id: owners[0]?.id || 'owner_1',
    sanctionedAmount: '',
    principal: '',
    outstanding: '',
    rate: '',
    emi: '',
    dueDate: '5',
    startDate: today(),
    endDate: '',
    collateral: '',
    notes: '',
    status: 'Active'
  };

  const [form, setForm] = useState(defaultForm);

  // Synchronize DB and handle persistence cleanly across refreshes
  const saveToDb = (updatedList) => {
    setData(updatedList);
    DB.set('loans', updatedList);
  };

  const openEditForm = (item) => {
    setEditing(item);
    const sanc = item.sanctionedAmount ?? item.sanctioned_amount ?? item.original_principal ?? item.principal ?? '';
    setForm({
      name: item.name || item.loanName || '',
      lender: item.lender || '',
      loanType: item.loanType || item.loan_type || 'Home Loan',
      owner_id: item.owner_id || item.owner || owners[0]?.id || '',
      sanctionedAmount: sanc ? formatIndianNumberStr(sanc) : '',
      principal: item.principal ? formatIndianNumberStr(item.principal) : '',
      outstanding: item.outstanding !== undefined ? formatIndianNumberStr(item.outstanding) : '',
      rate: item.rate ?? item.interest_rate ?? '',
      emi: item.emi !== undefined ? formatIndianNumberStr(item.emi) : '',
      dueDate: String(item.dueDate || item.emiDueDate || 5),
      startDate: item.startDate || item.disbursement_date || today(),
      endDate: item.endDate || item.maturity_date || '',
      collateral: item.collateral || '',
      notes: item.notes || '',
      status: item.status || 'Active'
    });
    setShowModal(true);
  };

  const handleInputChange = (field, rawVal) => {
    let val = rawVal;
    if (field === 'sanctionedAmount' || field === 'principal' || field === 'outstanding' || field === 'emi') {
      val = formatIndianNumberStr(rawVal);
    }
    setForm(prev => {
      const updated = { ...prev, [field]: val };
      if (field === 'sanctionedAmount') {
        updated.principal = val;
        if (!prev.outstanding) {
          updated.outstanding = val;
        }
      }
      return updated;
    });
  };

  const handleSave = () => {
    if (!form.name || !form.lender || (!form.sanctionedAmount && !form.principal)) {
      if (showToast) showToast('Please fill all required fields (*)', 'error');
      return;
    }

    const sanctionedAmount = parseRawNumber(form.sanctionedAmount || form.principal);
    const principal = sanctionedAmount;
    const outstanding = parseRawNumber(form.outstanding);
    const rate = Number(form.rate) || 0;
    const emi = parseRawNumber(form.emi);
    const dueDate = Number(form.dueDate) || 5;

    const payload = {
      ...form,
      sanctionedAmount,
      sanctioned_amount: sanctionedAmount,
      original_principal: principal,
      principal,
      outstanding,
      current_outstanding: outstanding,
      rate,
      interest_rate: rate,
      emi,
      EMI: emi,
      dueDate
    };

    const validation = validateLoanData(payload);
    if (!validation.isValid) {
      if (showToast) showToast(`Data Warning: ${validation.issues[0]}`, 'warning');
    }

    let updatedList = [];
    if (editing) {
      updatedList = data.map(r => r.id === editing.id ? { ...payload, id: editing.id } : r);
    } else {
      updatedList = [{ ...payload, id: genId() }, ...data];
    }

    saveToDb(updatedList);
    setShowModal(false);
    setEditing(null);
    setForm(defaultForm);
    if (showToast) showToast(editing ? 'Loan updated successfully!' : 'Loan recorded successfully!', 'success');
  };

  const handleDelete = (id) => {
    const updatedList = data.filter(r => r.id !== id);
    saveToDb(updatedList);
    setConfirmDeleteId(null);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    if (showToast) showToast('Loan record deleted successfully', 'success');
  };

  const handleClearAll = () => {
    saveToDb([]);
    setConfirmClearAll(false);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    if (showToast) showToast('All loans and liabilities deleted successfully', 'success');
  };

  // Excel / CSV Importer Parser
  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const dataBytes = new Uint8Array(evt.target.result);
        const wb = XLSX.read(dataBytes, { type: 'array', cellDates: true });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const rows = extractSheetRows(ws);

        const validation = validateImportFile(rows, 'loans');
        if (!validation.valid) {
          if (showToast) showToast(validation.error, 'error');
          return;
        }
        if (validation.unrecognizedColumns.length > 0) {
          if (showToast) showToast(`Unrecognized columns ignored: ${validation.unrecognizedColumns.join(', ')}`, 'warning');
        }

        const primaryOwnerObj = owners.find(o => o.is_primary) || owners[0] || { id: 'owner_1', name: 'Primary Member' };

        const imported = rows.map((r, index) => {
          const name = getImportRowVal(r, 'Loan Name', 'loans') || `Loan Account #${index + 1}`;
          const lender = getImportRowVal(r, 'Lender', 'loans') || 'HDFC Bank';
          const typeRaw = String(getImportRowVal(r, 'Loan Type', 'loans') || 'Home Loan');
          
          let loanType = 'Home Loan';
          const tLower = typeRaw.toLowerCase();
          if (tLower.includes('car') || tLower.includes('auto')) loanType = 'Car Loan';
          else if (tLower.includes('personal')) loanType = 'Personal Loan';
          else if (tLower.includes('edu')) loanType = 'Education Loan';
          else if (tLower.includes('gold')) loanType = 'Gold Loan';
          else if (tLower.includes('business')) loanType = 'Business Loan';
          else if (tLower.includes('draft') || tLower.includes('over')) loanType = 'Overdraft';

          const sanctionedAmount = parseRawNumber(getImportRowVal(r, 'Sanctioned Amount', 'loans') || getImportRowVal(r, 'Principal Amount', 'loans') || 0);
          const principal = sanctionedAmount;
          const outstanding = parseRawNumber(getImportRowVal(r, 'Outstanding Amount', 'loans') ?? sanctionedAmount);
          
          let rawRate = Number(String(getImportRowVal(r, 'Interest Rate', 'loans') || 0).replace(/[^0-9.]/g, '')) || 0;
          if (rawRate > 0 && rawRate < 1) rawRate = Number((rawRate * 100).toFixed(2));

          const emi = parseRawNumber(getImportRowVal(r, 'EMI Amount', 'loans') || 0);
          const dueDate = Number(String(getImportRowVal(r, 'EMI Due Date', 'loans') || getImportRowVal(r, 'EMI Date', 'loans') || 5).replace(/[^0-9]/g, '')) || 5;

          const rawMaturity = getImportRowVal(r, 'Maturity Date', 'loans');
          const endDateStr = parseExcelDate(rawMaturity, "");

          const ownerCode = getImportRowVal(r, 'Owner', 'loans');
          let matchedOwnerId = primaryOwnerObj.id;
          if (ownerCode) {
            const found = owners.find(o => o.name?.toLowerCase().includes(String(ownerCode).toLowerCase()) || o.id === ownerCode);
            if (found) matchedOwnerId = found.id;
          }

          const rawStatus = getImportRowVal(r, 'Status', 'loans') || (outstanding <= 0 ? 'Closed' : 'Active');

          return {
            id: `loan_${Date.now()}_${index}`,
            name,
            lender,
            loanType,
            owner_id: matchedOwnerId,
            fileOwner: ownerCode || '',
            ownerCode: ownerCode || '',
            sanctionedAmount,
            sanctioned_amount: sanctionedAmount,
            original_principal: principal,
            principal,
            outstanding,
            current_outstanding: outstanding,
            rate: rawRate,
            interest_rate: rawRate,
            emi,
            EMI: emi,
            dueDate,
            startDate: getImportRowVal(r, 'Start Date', 'loans') || today(),
            endDate: endDateStr,
            maturity_date: endDateStr,
            status: rawStatus,
            collateral: getImportRowVal(r, 'Collateral', 'loans') || '',
            notes: getImportRowVal(r, 'Notes', 'loans') || ''
          };
        });

        if (imported.length === 0) {
          if (showToast) showToast("No valid records found in file", "error");
          return;
        }

        setPendingImport({
          fileName: file.name,
          importedItems: imported,
          existingCount: data.length
        });
      } catch (err) {
        console.error('Loan Import error:', err);
        if (showToast) showToast('Error parsing file. Please check format.', 'error');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleConfirmImportAllocation = (result) => {
    if (!pendingImport) return;
    const allocatedItems = result?.allocatedItems || pendingImport.importedItems;
    const importMode = result?.importMode || (data.length > 0 ? 'append' : 'replace');
    const targetOwnerName = result?.selectedOwner?.name || owners[0]?.name || "Assigned Family Member";

    const finalData = importMode === 'replace' ? allocatedItems : [...data, ...allocatedItems];
    saveToDb(finalData);
    setPendingImport(null);
    const totalDebt = calculateActiveDebt(allocatedItems);
    if (showToast) showToast(`Allocated ${allocatedItems.length} Loans (${formatCurrencyLocalized(Math.round(totalDebt))}) to ${targetOwnerName}!`, 'success');
  };

  // Export Excel
  const handleExport = () => {
    if (!data.length) {
      if (showToast) showToast("No loan accounts to export", "info");
      return;
    }
    const headers = [
      'Loan / Liability Name',
      'Lender / Bank',
      'Loan Type',
      'Borrower / Owner',
      `Sanctioned Principal (${currencySymbol})`,
      `Current Outstanding (${currencySymbol})`,
      'Interest Rate (%)',
      `Monthly EMI (${currencySymbol})`,
      'EMI Due Day',
      'Disbursement Date',
      'Maturity Date',
      'Status',
      'Collateral Details',
      'Notes & Tax Benefits'
    ];

    let totalSanc = 0;
    let totalOut = 0;
    let totalEmi = 0;

    const rows = data.map(r => {
      const owner = owners.find(o => o.id === r.owner_id || o.id === r.owner);
      const sanc = Number(r.sanctionedAmount ?? r.sanctioned_amount ?? r.original_principal ?? r.principal ?? 0);
      const out = Number(r.outstanding ?? r.current_outstanding ?? 0);
      const emi = Number(r.emi ?? r.EMI ?? 0);
      const rate = Number(r.rate ?? r.interest_rate ?? 0);

      totalSanc += sanc;
      totalOut += out;
      totalEmi += emi;

      return [
        r.name || r.loanName || 'Loan Facility',
        r.lender || '—',
        r.loanType || r.loan_type || 'Personal Loan',
        owner ? owner.name : 'Primary Member',
        sanc,
        out,
        `${rate.toFixed(2)}%`,
        emi,
        r.dueDate ? `Day ${r.dueDate}` : '5th',
        r.startDate ? formatDateLocalized(r.startDate) : '—',
        (r.endDate || r.maturity_date) ? formatDateLocalized(r.endDate || r.maturity_date) : '—',
        r.status || 'Active',
        r.collateral || 'Unsecured',
        r.notes || '—'
      ];
    });

    const summaryRow = [
      'TOTAL / PORTFOLIO',
      `${data.length} Loans`,
      '',
      '',
      totalSanc,
      totalOut,
      '',
      totalEmi,
      '',
      '',
      '',
      'LIABILITIES TOTAL',
      '',
      ''
    ];

    exportStyledReport({
      filename: `MyCFO_Loans_Liabilities_${today()}.xlsx`,
      sheetName: 'Loans & Liabilities',
      title: 'MyCFO — Loans, Mortgages & Liabilities Report',
      subtitle: `Summary: ${data.length} Loans | Total Debt: ${currencySymbol}${totalOut.toLocaleString(isUS ? 'en-US' : 'en-IN', { maximumFractionDigits: 2 })} | Total Monthly EMI: ${currencySymbol}${totalEmi.toLocaleString(isUS ? 'en-US' : 'en-IN', { maximumFractionDigits: 2 })} | Generated on ${formatDateLocalized(today())}`,
      headers,
      rows,
      summaryRow,
      columnMeta: {
        4: { align: 'right' },
        5: { align: 'right' },
        6: { align: 'right' },
        7: { align: 'right' },
        8: { align: 'center' },
        9: { align: 'center' },
        10: { align: 'center' },
        11: { align: 'center', type: 'status' }
      }
    });

    if (showToast) showToast("Loans & Liabilities exported to Excel successfully!", "success");
  };

  // Standardized Dynamic Formulas & Summary Metrics Computation
  const summaryMetrics = useMemo(() => {
    const dbGetter = DB.get.bind(DB);
    const totalSanctioned = calculateTotalSanctioned(data);
    const totalOutstanding = calculateActiveDebt(data);
    const totalActiveEMI = calculateTotalActiveEMI(data);
    const principalRepaid = Math.max(0, totalSanctioned - totalOutstanding);
    const principalRepaymentPct = totalSanctioned > 0 ? (principalRepaid / totalSanctioned) * 100 : 0;
    
    const activeLoans = data.filter(l => isLoanActive(l));
    const activeLoansCount = activeLoans.length;

    // Portfolio Amortization Engine
    const portfolioAmort = calculatePortfolioAmortization(data);
    const totalEstInterest = portfolioAmort.totalRemainingInterest;

    // Standardized Total Gross Asset Base Computation Across All Portfolio Modules
    const netWorthData = calculateFamilyNetWorth(dbGetter);
    const totalAssets = netWorthData.totalAssets;
    
    // Standardized Formula: (Total Outstanding Debt / Total Gross Assets) * 100
    const debtToAssetRatio = calculateDebtToAssetRatio(totalOutstanding, totalAssets);

    // Dynamic Monthly Family Income
    const monthlyFamilyIncome = getFamilyIncome(dbGetter, 250000);
    const debtToIncomePct = calculateDebtToIncomeRatio(totalActiveEMI, monthlyFamilyIncome);

    // Track asset-backed loans using active outstanding balance
    let assetBackedOutstanding = 0;
    activeLoans.forEach(l => {
      const t = l.loanType || l.loan_type || '';
      const col = (l.collateral || '').toLowerCase();
      if (t === 'Home Loan' || t === 'Gold Loan' || t === 'Property Loan' || col.includes('property') || col.includes('house') || col.includes('flat') || col.includes('gold') || l.is_secured) {
        assetBackedOutstanding += Number(l.current_outstanding ?? l.outstanding ?? 0);
      }
    });
    const assetBackedConcentrationPct = totalOutstanding > 0 ? ((assetBackedOutstanding / totalOutstanding) * 100).toFixed(1) : "0.0";

    const highestRateLoan = activeLoans.length ? activeLoans.reduce((max, r) => (Number(r.rate ?? r.interest_rate ?? 0) > Number(max.rate ?? max.interest_rate ?? 0) ? r : max), activeLoans[0]) : null;

    // Closing Near-Term (within 12 months)
    let closingThisYearCount = 0;
    let closingThisYearVal = 0;
    const todayObj = new Date();
    const twelveMonthsMs = 365 * 24 * 60 * 60 * 1000;

    activeLoans.forEach(l => {
      const endDateStr = l.endDate || l.maturity_date || l.maturityDate;
      if (endDateStr) {
        const endObj = new Date(endDateStr);
        if (!isNaN(endObj.getTime())) {
          const diffMs = endObj.getTime() - todayObj.getTime();
          if (diffMs > 0 && diffMs <= twelveMonthsMs) {
            closingThisYearCount += 1;
            closingThisYearVal += Number(l.current_outstanding ?? l.outstanding ?? 0);
          }
        }
      }
    });

    const interestBurden = calculateInterestBurden(totalEstInterest, totalOutstanding);
    const repaymentEfficiencyScore = calculateRepaymentEfficiencyScore({
      totalSanctioned,
      totalOutstanding,
      totalEMI: totalActiveEMI,
      monthlyIncome: monthlyFamilyIncome,
      assetBackedConcentrationPct: Number(assetBackedConcentrationPct),
      totalEstInterest
    });

    let debtHealthStatus = 'Healthy';
    let debtHealthBadgeClass = 'bg-[#1b6b51]/15 text-[#1b6b51]';

    if (debtToIncomePct >= 50) {
      debtHealthStatus = 'High Risk';
      debtHealthBadgeClass = 'bg-red-100 text-[#ba1a1a]';
    } else if (debtToIncomePct >= 40) {
      debtHealthStatus = 'Caution';
      debtHealthBadgeClass = 'bg-amber-100 text-[#725c00]';
    }

    // Category Breakdown based ONLY on active loans
    const typeBreakdown = {
      'Home Loan': 0,
      'Car Loan': 0,
      'Personal Loan': 0,
      'Education Loan': 0,
      'Gold Loan': 0,
      'Business Loan': 0,
      'Overdraft': 0
    };
    activeLoans.forEach(l => {
      const t = l.loanType || l.loan_type || 'Home Loan';
      const o = Number(l.current_outstanding ?? l.outstanding ?? 0);
      if (typeBreakdown[t] !== undefined) typeBreakdown[t] += o;
      else typeBreakdown['Home Loan'] += o;
    });

    return {
      totalSanctioned,
      totalOutstanding,
      principalRepaid,
      principalRepaymentPct: principalRepaymentPct.toFixed(1),
      activeLoansCount,
      totalEMI: totalActiveEMI,
      totalEstInterest,
      typeBreakdown,
      debtToAssetRatio: debtToAssetRatio.toFixed(1),
      debtToIncomePct: Number(debtToIncomePct.toFixed(1)),
      monthlyFamilyIncome,
      totalAssets,
      highestRateLoan,
      assetBackedConcentrationPct,
      closingThisYearCount,
      closingThisYearVal,
      debtHealthStatus,
      debtHealthBadgeClass,
      portfolioAmort,
      interestBurden,
      repaymentEfficiencyScore
    };
  }, [data]);

  // AI Refinance & Bank Rate Switcher Calculation Engine
  const refinanceOpportunity = useMemo(() => {
    const activeLoans = data.filter(l => isLoanActive(l));
    if (!activeLoans.length) return null;

    let bestSavingLoan = null;
    let maxInterestSavings = 0;
    let bestTargetBank = null;
    let bestNewRate = 0;
    let monthlyEMISavings = 0;

    activeLoans.forEach(loan => {
      const type = loan.loanType || loan.loan_type || 'Home Loan';
      const benchmarks = bankBenchmarks[type] || bankBenchmarks['Home Loan'];
      const userRate = Number(loan.rate ?? loan.interest_rate ?? 0);
      const outstanding = Number(loan.current_outstanding ?? loan.outstanding ?? 0);

      if (userRate <= 0 || outstanding <= 0) return;

      benchmarks.forEach(bench => {
        if (bench.rate < userRate) {
          const benefit = calculateRefinancingBenefit(loan, bench.rate, bench.processingFee);
          if (benefit && benefit.isEconomical && benefit.totalInterestSaving > maxInterestSavings) {
            maxInterestSavings = benefit.totalInterestSaving;
            bestSavingLoan = loan;
            bestTargetBank = bench;
            bestNewRate = bench.rate;
            monthlyEMISavings = benefit.monthlySaving;
          }
        }
      });
    });

    if (!bestSavingLoan || maxInterestSavings <= 500) return null;

    return {
      loan: bestSavingLoan,
      targetBank: bestTargetBank,
      bestNewRate,
      monthlyEMISavings,
      maxInterestSavings
    };
  }, [data, bankBenchmarks]);

  // Family Member Ownership Distribution (Calculated dynamically using active outstanding total)
  const ownerBreakdown = useMemo(() => {
    const totals = {};
    const emiTotals = {};
    const sancTotals = {};
    const activeLoansCountByOwner = {};

    data.forEach(r => {
      const ownerId = r.owner_id || r.owner || owners[0]?.id || 'owner_1';
      const sanc = Number(r.sanctionedAmount ?? r.sanctioned_amount ?? r.principal ?? 0);
      sancTotals[ownerId] = (sancTotals[ownerId] || 0) + sanc;

      if (isLoanActive(r)) {
        const out = Number(r.current_outstanding ?? r.outstanding ?? 0);
        const emi = Number(r.EMI ?? r.emi ?? 0);
        totals[ownerId] = (totals[ownerId] || 0) + out;
        emiTotals[ownerId] = (emiTotals[ownerId] || 0) + emi;
        activeLoansCountByOwner[ownerId] = (activeLoansCountByOwner[ownerId] || 0) + 1;
      }
    });

    const grandTotal = summaryMetrics.totalOutstanding || 1;

    return owners.map(owner => {
      const amt = totals[owner.id] || 0;
      const emiAmt = emiTotals[owner.id] || 0;
      const sancAmt = sancTotals[owner.id] || 0;
      const count = activeLoansCountByOwner[owner.id] || 0;
      const pct = summaryMetrics.totalOutstanding > 0 ? (amt / grandTotal) * 100 : 0;
      const initials = (owner.name || "").split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2) || "FM";
      return { owner, initials, amt, sancAmt, emiAmt, count, pct: pct.toFixed(1) };
    }).sort((a, b) => b.amt - a.amt);
  }, [data, owners, summaryMetrics.totalOutstanding]);

  // Dynamic SVG Donut Slices based ONLY on active loan allocation
  const donutSlices = useMemo(() => {
    const total = Object.values(summaryMetrics.typeBreakdown).reduce((s, v) => s + v, 0) || 1;
    let accumulatedAngle = 0;

    return Object.entries(summaryMetrics.typeBreakdown)
      .filter(([_, val]) => val > 0)
      .map(([cat, val]) => {
        const pct = (val / total) * 100;
        const angle = (val / total) * 360;
        const startAngle = accumulatedAngle;
        accumulatedAngle += angle;

        return {
          cat,
          val,
          pct: pct.toFixed(1),
          startAngle,
          angle,
          color: LOAN_TYPE_COLORS[cat]?.dot || '#10b981'
        };
      });
  }, [summaryMetrics]);

  // Filtered Loans Table
  const filteredLoans = useMemo(() => {
    return data.filter(r => {
      const matchSearch = (r.name || r.loanName || '').toLowerCase().includes(search.toLowerCase()) ||
        (r.lender || '').toLowerCase().includes(search.toLowerCase()) ||
        (r.loanType || r.loan_type || '').toLowerCase().includes(search.toLowerCase());

      const matchType = filterType === 'ALL' || (r.loanType || r.loan_type) === filterType;
      const matchOwner = filterOwner === 'ALL' || (r.owner_id || r.owner) === filterOwner;
      
      const st = calculateLoanStatus(r);
      let matchStatus = true;
      if (filterStatus !== 'ALL') {
        matchStatus = st.toLowerCase() === filterStatus.toLowerCase();
      }

      return matchSearch && matchType && matchOwner && matchStatus;
    });
  }, [data, search, filterType, filterOwner, filterStatus]);

  // Prepayment Impact Calculation using full amortization engine
  const prepaymentImpact = useMemo(() => {
    return calculatePrepaymentImpact(data, customPrepayAmount);
  }, [data, customPrepayAmount]);

  // Dynamic Hover & Scrolling Popover Handler with getBoundingClientRect
  const handleCalendarMonthHover = (e, monthName, emiItems) => {
    if (popoverTimeoutRef.current) clearTimeout(popoverTimeoutRef.current);

    const rect = e.currentTarget.getBoundingClientRect();
    const popupWidth = 310;
    const popupHeight = 250;
    const viewportWidth = window.innerWidth;

    let left = rect.left + (rect.width / 2) - (popupWidth / 2);
    if (left < 16) left = 16;
    if (left + popupWidth > viewportWidth - 16) {
      left = viewportWidth - popupWidth - 16;
    }

    let top = rect.top - popupHeight - 12;
    let positionAbove = true;
    if (top < 16) {
      top = rect.bottom + 12;
      positionAbove = false;
    }

    setActiveCalendarPopup({
      monthName,
      emiItems,
      top,
      left,
      arrowLeft: Math.min(Math.max(20, rect.left + (rect.width / 2) - left), popupWidth - 20),
      positionAbove
    });
  };

  const handleCalendarMonthLeave = () => {
    popoverTimeoutRef.current = setTimeout(() => {
      setActiveCalendarPopup(null);
    }, 250);
  };

  const handlePopoverMouseEnter = () => {
    if (popoverTimeoutRef.current) clearTimeout(popoverTimeoutRef.current);
  };

  const handlePopoverMouseLeave = () => {
    popoverTimeoutRef.current = setTimeout(() => {
      setActiveCalendarPopup(null);
    }, 200);
  };

  useEffect(() => {
    const handleOutsideClick = (evt) => {
      if (activeCalendarPopup && !evt.target.closest('.calendar-popup-container')) {
        setActiveCalendarPopup(null);
      }
    };
    const handleScroll = () => {
      if (activeCalendarPopup) setActiveCalendarPopup(null);
    };
    const handleKeyDown = (evt) => {
      if (evt.key === 'Escape') setActiveCalendarPopup(null);
    };

    window.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeCalendarPopup]);

  const activeCompareLoan = useMemo(() => {
    const activeLoans = data.filter(l => isLoanActive(l));
    if (!activeLoans.length) return null;
    return activeLoans.find(l => l.id === selectedCompareLoanId) || activeLoans[0];
  }, [data, selectedCompareLoanId]);

  const openCompareModal = (loanItem = null) => {
    const targetLoan = loanItem || activeCompareLoan || data.find(l => isLoanActive(l)) || data[0];
    if (!targetLoan) {
      if (showToast) showToast('No active loans available to compare.', 'info');
      return;
    }
    setSelectedCompareLoanId(targetLoan.id);
    const type = targetLoan.loanType || targetLoan.loan_type || 'Home Loan';
    const benchmarks = bankBenchmarks[type] || bankBenchmarks['Home Loan'] || [];
    const lowerBenchmark = benchmarks.find(b => b.rate < Number(targetLoan.rate ?? targetLoan.interest_rate ?? 0));
    if (lowerBenchmark) {
      setTargetLenderChoice(lowerBenchmark.bank);
      setCustomSimRate(lowerBenchmark.rate);
    } else if (benchmarks.length > 0) {
      setTargetLenderChoice(benchmarks[0].bank);
      setCustomSimRate(benchmarks[0].rate);
    } else {
      setTargetLenderChoice('custom');
      setCustomSimRate(Math.max(6.0, Number(targetLoan.rate ?? 8.5) - 1.0));
    }
    setShowCompareModal(true);
  };

  const handleSelectLoanToCompare = (loanId) => {
    setSelectedCompareLoanId(loanId);
    const loan = data.find(l => l.id === loanId);
    if (loan) {
      const type = loan.loanType || loan.loan_type || 'Home Loan';
      const benchmarks = bankBenchmarks[type] || bankBenchmarks['Home Loan'] || [];
      const lowerBenchmark = benchmarks.find(b => b.rate < Number(loan.rate ?? loan.interest_rate ?? 0));
      if (lowerBenchmark) {
        setTargetLenderChoice(lowerBenchmark.bank);
        setCustomSimRate(lowerBenchmark.rate);
      } else if (benchmarks.length > 0) {
        setTargetLenderChoice(benchmarks[0].bank);
        setCustomSimRate(benchmarks[0].rate);
      }
    }
  };

  const compareLoanMetrics = useMemo(() => {
    if (!activeCompareLoan) return null;

    const currentRate = Number(activeCompareLoan.rate ?? activeCompareLoan.interest_rate ?? 0);
    const currentOutstanding = Number(activeCompareLoan.current_outstanding ?? activeCompareLoan.outstanding ?? activeCompareLoan.principal ?? 0);
    const currentEMI = Number(activeCompareLoan.emi ?? activeCompareLoan.EMI ?? 0);
    const currentLender = activeCompareLoan.lender || activeCompareLoan.bank || 'Current Lender';
    const loanType = activeCompareLoan.loanType || activeCompareLoan.loan_type || 'Home Loan';

    const currentAmort = calculateLoanAmortization(activeCompareLoan);
    const remainingMonths = currentAmort.monthsRemaining || 120;
    const currentRemainingInterest = currentAmort.totalInterest || Math.max(0, (currentEMI * remainingMonths) - currentOutstanding);

    // Get selected benchmark or custom
    const benchmarks = bankBenchmarks[loanType] || bankBenchmarks['Home Loan'] || [];
    let selectedBenchmark = null;
    let targetRate = customSimRate;
    let targetLenderName = 'Custom Lender / Negotiated Rate';
    let processingFeeStr = '0.50%';

    if (targetLenderChoice !== 'custom') {
      selectedBenchmark = benchmarks.find(b => b.bank === targetLenderChoice) || benchmarks[0];
      if (selectedBenchmark) {
        targetRate = Number(selectedBenchmark.rate) || customSimRate;
        targetLenderName = selectedBenchmark.bank;
        processingFeeStr = selectedBenchmark.processingFee || '0.50%';
      }
    } else {
      targetRate = customSimRate;
    }

    const newMonthlyRate = (targetRate / 100) / 12;
    let newEMI = 0;
    if (newMonthlyRate > 0 && remainingMonths > 0) {
      newEMI = Math.round((currentOutstanding * newMonthlyRate * Math.pow(1 + newMonthlyRate, remainingMonths)) / (Math.pow(1 + newMonthlyRate, remainingMonths) - 1));
    } else if (remainingMonths > 0) {
      newEMI = Math.round(currentOutstanding / remainingMonths);
    } else {
      newEMI = currentEMI;
    }

    const newTotalRepayment = newEMI * remainingMonths;
    const newRemainingInterest = Math.max(0, newTotalRepayment - currentOutstanding);

    const monthlyCashflowSaved = Math.max(0, currentEMI - newEMI);
    const totalInterestSaved = Math.max(0, currentRemainingInterest - newRemainingInterest);

    let fee = 0;
    if (typeof processingFeeStr === 'string' && processingFeeStr.includes('%')) {
      const pct = Number(processingFeeStr.replace(/[^0-9.]/g, '')) || 0;
      fee = Math.round((currentOutstanding * pct) / 100);
    } else {
      fee = Number(String(processingFeeStr).replace(/[^0-9.]/g, '')) || 0;
    }

    const netLifetimeSaved = Math.max(0, totalInterestSaved - fee);
    const breakEvenMonths = monthlyCashflowSaved > 0 ? Math.ceil(fee / monthlyCashflowSaved) : 0;
    const isRateLower = targetRate < currentRate;

    return {
      loan: activeCompareLoan,
      currentRate,
      currentOutstanding,
      currentEMI,
      currentLender,
      loanType,
      remainingMonths,
      currentRemainingInterest,
      targetRate,
      targetLenderName,
      processingFeeStr,
      fee,
      newEMI,
      newRemainingInterest,
      monthlyCashflowSaved,
      totalInterestSaved,
      netLifetimeSaved,
      breakEvenMonths,
      isRateLower,
      benchmarks
    };
  }, [activeCompareLoan, targetLenderChoice, customSimRate]);

  const handleApplySwitch = () => {
    if (!activeCompareLoan || !compareLoanMetrics) return;

    const { targetRate, targetLenderName, newEMI, monthlyCashflowSaved } = compareLoanMetrics;

    const updated = data.map(l => {
      if (l.id === activeCompareLoan.id) {
        return {
          ...l,
          lender: targetLenderChoice === 'custom' ? (l.lender || 'Refinanced Lender') : targetLenderName,
          rate: targetRate,
          interest_rate: targetRate,
          emi: newEMI,
          EMI: newEMI,
          notes: (l.notes ? l.notes + ' | ' : '') + `Refinanced to ${targetLenderName} @ ${targetRate.toFixed(2)}% p.a. on ${today()}`
        };
      }
      return l;
    });

    saveToDb(updated);
    setShowCompareModal(false);
    if (showToast) {
      showToast(`Successfully switched ${activeCompareLoan.name || activeCompareLoan.lender} to ${targetLenderName} @ ${targetRate.toFixed(2)}% p.a.! Saved ${fmtCurr(monthlyCashflowSaved)}/mo.`, 'success');
    }
  };

  return (
    <div className="w-full text-[#191c1a] antialiased max-w-full overflow-hidden">
      <div className="w-full py-2">

        {/* Page Header */}
        <header className="mb-8 flex flex-col xl:flex-row xl:items-center justify-between gap-5 border-b border-[#e1e3e0]/60 pb-6">
          <div className="space-y-1">
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#002d1f] tracking-tight m-0">Loans &amp; Liabilities</h1>
            <p className="text-xs sm:text-sm text-[#404944] mt-1 max-w-2xl leading-relaxed">
              Track sanctioned principal, active outstanding debt, EMI schedules, interest burden, and debt-free timelines.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto pb-1 max-w-full">
            {data.length > 0 && (
              <button 
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-rose-200 bg-rose-50/90 text-rose-700 hover:bg-rose-100 hover:border-rose-300 rounded-xl font-semibold text-xs cursor-pointer transition-all shadow-2xs whitespace-nowrap shrink-0"
                title="Delete all loans and liabilities"
              >
                <span className="material-symbols-outlined text-[17px]">delete_sweep</span>
                <span>Delete All</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => downloadImportTemplate('loans')}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="Download spreadsheet template for Loans & Liabilities"
            >
              <span className="material-symbols-outlined text-[17px] text-[#004532]">description</span>
              <span>Download Template</span>
            </button>

            {data.some(l => isLoanActive(l)) && (
              <button
                type="button"
                onClick={() => openCompareModal()}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#b3efd4] bg-[#e1f0da] text-[#002d1f] hover:bg-[#b3efd4] rounded-xl font-bold text-xs transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
                title="Compare & Switch Bank for your active loans"
              >
                <span className="material-symbols-outlined text-[17px] text-[#004532]">swap_horiz</span>
                <span>Compare &amp; Switch</span>
              </button>
            )}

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
              type="button"
              onClick={() => {
                setEditing(null);
                setForm(defaultForm);
                setShowModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-xl font-bold text-xs transition-all hover:bg-[#004532] shadow-xs hover:shadow active:scale-95 cursor-pointer border-none whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Add Loan</span>
            </button>
          </div>
        </header>

        {/* 5-KPI Metric Grid (Section 32) */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 mb-8">
          
          {/* KPI 1: TOTAL OUTSTANDING DEBT */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px] group">
            <div>
              <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">TOTAL OUTSTANDING DEBT</p>
              <h3 className="text-2xl font-black text-[#ba1a1a] tracking-tight group-hover:scale-105 transition-transform duration-200 origin-left">
                {fmtCurr(summaryMetrics.totalOutstanding, true)}
              </h3>
            </div>
            <div className="mt-2">
              <div className="flex justify-between items-center text-[10px] text-[#404944] mb-1">
                <span>Sanctioned: <strong>{fmtCurr(summaryMetrics.totalSanctioned, true)}</strong></span>
                <span className="text-[#1b6b51] font-bold">Repaid: {fmtCurr(summaryMetrics.principalRepaid, true)} ({summaryMetrics.principalRepaymentPct}%)</span>
              </div>
              <div className="h-1.5 w-full bg-[#ecefeb] rounded-full overflow-hidden flex">
                <div className="h-full bg-[#1b6b51]" style={{ width: `${Math.min(100, Math.max(0, Number(summaryMetrics.principalRepaymentPct)))}%` }} title="Principal Repaid"></div>
                <div className="h-full bg-[#ba1a1a]" style={{ width: `${Math.min(100, Math.max(0, 100 - Number(summaryMetrics.principalRepaymentPct)))}%` }} title="Outstanding Debt"></div>
              </div>
            </div>
          </div>

          {/* KPI 2: TOTAL ACTIVE EMI BURDEN */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px] group">
            <div>
              <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">TOTAL ACTIVE EMI</p>
              <h3 className="text-2xl font-black text-[#002d1f] tracking-tight group-hover:scale-105 transition-transform duration-200 origin-left">
                {fmtCurr(summaryMetrics.totalEMI)} / mo
              </h3>
            </div>
            <div className="mt-2">
              <p className="text-[#404944] text-[10px]">
                Across <strong>{summaryMetrics.activeLoansCount} Active Loans</strong>
              </p>
              <div className="mt-1.5 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
                <div className="h-full bg-[#002d1f]" style={{ width: summaryMetrics.activeLoansCount > 0 ? '100%' : '0%' }}></div>
              </div>
            </div>
          </div>

          {/* KPI 3: TOTAL ESTIMATED REMAINING INTEREST */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px] group">
            <div>
              <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">EST. REMAINING INTEREST</p>
              <h3 className="text-2xl font-black text-[#725c00] tracking-tight group-hover:scale-105 transition-transform duration-200 origin-left">
                {fmtCurr(summaryMetrics.totalEstInterest, true)}
              </h3>
            </div>
            <div className="mt-2">
              <div className="flex items-center gap-1 text-[10px] font-bold text-[#725c00]">
                <span className="material-symbols-outlined text-[14px]">calculate</span>
                <span>Amortized Reducing Balance</span>
              </div>
              <div className="mt-1.5 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
                <div className="h-full bg-[#725c00]" style={{ width: '100%' }}></div>
              </div>
            </div>
          </div>

          {/* KPI 4: DEBT-TO-ASSET RATIO */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px] group">
            <div>
              <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">DEBT-TO-ASSET RATIO</p>
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight group-hover:scale-105 transition-transform duration-200 origin-left">
                {summaryMetrics.debtToAssetRatio}%
              </h3>
            </div>
            <div className="mt-2">
              <p className="text-[#404944] text-[10px]">
                {summaryMetrics.debtToAssetRatio}% of Total Assets
              </p>
              <div className="mt-1.5 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
                <div className="h-full bg-[#1b6b51]" style={{ width: `${Math.min(100, Number(summaryMetrics.debtToAssetRatio))}%` }}></div>
              </div>
            </div>
          </div>

          {/* KPI 5: LOANS CLOSING THIS YEAR */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px] group">
            <div>
              <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">CLOSING NEAR-TERM</p>
              <h3 className="text-2xl font-black text-[#1b6b51] tracking-tight group-hover:scale-105 transition-transform duration-200 origin-left">
                {summaryMetrics.closingThisYearCount} Loans
              </h3>
            </div>
            <div className="mt-2">
              <p className="text-[#404944] text-[10px]">
                Valued at {fmtCurr(summaryMetrics.closingThisYearVal, true)}
              </p>
              <div className="mt-1.5 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
                <div className="h-full bg-[#1b6b51]" style={{ width: summaryMetrics.closingThisYearCount > 0 ? '100%' : '0%' }}></div>
              </div>
            </div>
          </div>

        </div>

        {/* AI LOAN & LIABILITY INTELLIGENCE HUB (Section 33) */}
        <div className="bg-[#002d1f] text-white rounded-xl p-6 shadow-md mb-8 border border-[#004532]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-[#b3efd4]/20 pb-3">
            <div className="flex items-center gap-3 text-[#b3efd4]">
              <span className="material-symbols-outlined">psychology</span>
              <h3 className="text-xs font-black uppercase tracking-wider">AI Loan &amp; Liability Intelligence Hub</h3>
            </div>
            <div className="flex items-center gap-2 bg-[#004532] px-3 py-1 rounded-full border border-[#b3efd4]/30 w-fit">
              <span className="material-symbols-outlined text-xs text-[#b3efd4]">shield</span>
              <span className="text-[11px] font-bold text-[#b3efd4] tracking-wide">
                Debt Ratio: {summaryMetrics.debtToAssetRatio}% of Total Assets • Health: {summaryMetrics.debtHealthStatus}
              </span>
            </div>
          </div>

          <ul className="space-y-4">
            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">account_balance</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Debt Portfolio Overview:</strong> Total Sanctioned Amount stands at <strong>{fmtCurr(summaryMetrics.totalSanctioned, true)}</strong> with <strong>{fmtCurr(summaryMetrics.principalRepaid, true)}</strong> ({summaryMetrics.principalRepaymentPct}%) principal repaid. Current Active Outstanding Debt is <strong>{fmtCurr(summaryMetrics.totalOutstanding, true)}</strong> across <strong>{summaryMetrics.activeLoansCount} active loans</strong>, generating a monthly EMI cashflow of <strong>{fmtCurr(summaryMetrics.totalEMI)} / mo</strong> ({summaryMetrics.debtToIncomePct}% of monthly income).
              </p>
            </li>

            {summaryMetrics.highestRateLoan && (
              <li className="flex items-start gap-3">
                <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">priority_high</span>
                <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                  <strong>Highest Interest Loan Opportunity:</strong> Prioritize accelerated prepayment on <strong>{summaryMetrics.highestRateLoan.name || summaryMetrics.highestRateLoan.loanName}</strong> ({summaryMetrics.highestRateLoan.lender}) compounding at <strong>{(Number(summaryMetrics.highestRateLoan.rate ?? summaryMetrics.highestRateLoan.interest_rate ?? 0)).toFixed(2)}% p.a.</strong> Prepaying this loan first reduces interest burden dramatically.
                </p>
              </li>
            )}

            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">receipt_long</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Tax Benefit Eligibility:</strong> {isUS ? 'Eligible for US mortgage interest deduction on primary residence debt and student loan interest deductions up to statutory limits.' : 'Eligible for Section 24(b) deduction claims up to ₹2,00,000/yr for Home Loan interest, and Section 80E full interest tax deductions for Education Loans under the Old Tax Regime.'}
              </p>
            </li>
          </ul>

          {/* Real-Time Bank Rate Switcher Recommendation Card */}
          {refinanceOpportunity && (
            <div className="mt-6 pt-5 border-t border-[#b3efd4]/20">
              <div className="bg-[#004532] p-4 rounded-xl border border-[#b3efd4]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-2xl text-[#b3efd4]">published_with_changes</span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="uppercase tracking-wider text-[#b3efd4] text-xs font-black m-0">
                        AI Bank Rate Switcher Recommendation
                      </h4>
                      <span className="px-2 py-0.5 bg-[#b3efd4] text-[#002d1f] text-[9px] font-black rounded-full uppercase">
                        Refinance Opportunity
                      </span>
                    </div>
                    <p className="opacity-90 text-xs text-[#eff1ee] m-0 mt-1">
                      Switch <strong>{refinanceOpportunity.loan.name || refinanceOpportunity.loan.loanName}</strong> ({refinanceOpportunity.loan.lender} @ {refinanceOpportunity.loan.rate ?? refinanceOpportunity.loan.interest_rate}%) to <strong>{refinanceOpportunity.targetBank.bank} @ {refinanceOpportunity.bestNewRate}% p.a.</strong> to lower monthly EMI by <strong>{fmtCurr(refinanceOpportunity.monthlyEMISavings)}/mo</strong> and save <strong>{fmtCurr(refinanceOpportunity.maxInterestSavings, true)}</strong> in remaining interest!
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    openCompareModal(refinanceOpportunity.loan);
                  }}
                  className="px-4 py-2 bg-[#b3efd4] text-[#002d1f] hover:bg-white rounded-lg font-black text-xs transition-all shadow-sm border-none cursor-pointer shrink-0 flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-base">swap_horiz</span>
                  Compare &amp; Switch Bank
                </button>
              </div>
            </div>
          )}

          {/* Sub-Card Strategy Section */}
          <div className="mt-4 pt-4 border-t border-[#b3efd4]/20">
            <div className="flex items-start gap-3 p-4 bg-[#004532]/60 rounded-lg border border-[#b3efd4]/20">
              <span className="material-symbols-outlined text-[#b3efd4]">lightbulb</span>
              <div>
                <h4 className="uppercase tracking-wider mb-1 text-[#b3efd4] text-xs font-black">
                  Prepayment &amp; Acceleration Strategy
                </h4>
                <p className="opacity-90 text-xs text-[#eff1ee] m-0">
                  Paying <strong>1 extra EMI per year</strong> (or {fmtCurr(summaryMetrics.totalEMI, true)}) will reduce total portfolio loan tenure by up to <strong>{prepaymentImpact.extraEMIMonthsSaved} months</strong> and save an estimated <strong>{fmtCurr(prepaymentImpact.extraEMIInterestSaved, true)}</strong> in remaining interest payments.
                </p>
              </div>
            </div>
          </div>

        </div>

        {/* Main Content Layout (Bento Grid: 1.618fr : 1fr) */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.618fr_1fr] gap-6 mb-8 min-w-0 w-full overflow-hidden">
          
          {/* LEFT COLUMN — Loan Allocation, Loan Directory, EMI Calendar & Prepayment Analysis */}
          <div className="space-y-6 min-w-0">
            
            {/* Card 1: Loan Allocation Intelligence (Section 16) */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm hover:shadow-md transition-all duration-300 space-y-4">
              <div className="flex items-center justify-between border-b border-[#e1e3e0] pb-3">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#002d1f] text-xl">pie_chart</span>
                    Loan Allocation
                  </h3>
                  <p className="text-xs text-[#5c6460] m-0 mt-0.5 font-medium">Institutional category breakdown based on active outstanding liabilities.</p>
                </div>
                <span className="px-2.5 py-1 bg-[#002d1f]/10 text-[#002d1f] rounded-full text-xs font-bold">
                  {donutSlices.length} Active Categories
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center pt-2">
                {/* Interactive SVG Donut Chart */}
                <div className="relative flex items-center justify-center h-52">
                  <svg viewBox="0 0 100 100" className="w-48 h-48 transform -rotate-90">
                    {donutSlices.map((slice, i) => {
                      const strokeDasharray = `${(slice.angle / 360) * 283} 283`;
                      const strokeDashoffset = -((slice.startAngle / 360) * 283);
                      return (
                        <circle
                          key={i}
                          cx="50"
                          cy="50"
                          r="45"
                          fill="transparent"
                          stroke={slice.color}
                          strokeWidth="10"
                          strokeDasharray={strokeDasharray}
                          strokeDashoffset={strokeDashoffset}
                          className="transition-all duration-500 hover:opacity-80 cursor-pointer"
                        />
                      );
                    })}
                  </svg>
                  <div className="absolute flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-extrabold text-[#5c6460] uppercase tracking-wider">Active Debt</span>
                    <span className="text-sm font-black text-[#ba1a1a]">{fmtCurr(summaryMetrics.totalOutstanding, true)}</span>
                  </div>
                </div>

                {/* Category Breakdown List */}
                <div className="space-y-2.5 max-h-52 overflow-y-auto custom-scrollbar pr-1">
                  {donutSlices.map(slice => (
                    <div key={slice.cat} className="flex justify-between items-center text-xs p-2 rounded-xl bg-[#f8faf6] border border-[#e1e3e0]">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: slice.color }}></span>
                        <span className="font-bold text-[#191c1a] text-xs truncate max-w-[120px]">{slice.cat}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-black text-[#ba1a1a] block text-xs">{fmtCurr(slice.val, true)}</span>
                        <span className="text-[10px] font-bold text-[#5c6460]">{slice.pct}%</span>
                      </div>
                    </div>
                  ))}
                  {donutSlices.length === 0 && (
                    <div className="text-center py-6 text-gray-400 italic text-xs">
                      No active debt liabilities
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Card 2: LOAN HOLDINGS DIRECTORY (Section 3) */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm hover:shadow-md transition-all duration-300 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#e1e3e0]">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#002d1f] text-xl">account_balance_wallet</span>
                    Loan Holdings Directory
                  </h3>
                  <p className="text-xs text-[#5c6460] m-0 mt-0.5 font-medium">Sanctioned amounts, outstanding balances, rates, EMIs, and maturity dates.</p>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  <div className="flex items-center gap-1.5 bg-[#f8faf6] border border-[#bec9c2] px-2.5 py-1 rounded-lg focus-within:ring-2 focus-within:ring-[#002d1f]/20 transition-all">
                    <span className="material-symbols-outlined text-gray-400 text-xs">search</span>
                    <input
                      type="text"
                      placeholder="Search..."
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      className="bg-transparent border-none outline-none text-[11px] w-20 sm:w-24 text-[#191c1a] font-semibold"
                    />
                  </div>

                  <select
                    value={filterType}
                    onChange={e => setFilterType(e.target.value)}
                    className="bg-[#f8faf6] border border-[#bec9c2] px-2 py-1 rounded-lg text-[11px] font-bold outline-none text-[#191c1a] hover:bg-[#f0f3ef] transition-colors cursor-pointer w-22 sm:w-24 truncate"
                  >
                    <option value="ALL">All Types</option>
                    <option value="Home Loan">Home Loan</option>
                    <option value="Car Loan">Car Loan</option>
                    <option value="Personal Loan">Personal Loan</option>
                    <option value="Education Loan">Education Loan</option>
                    <option value="Gold Loan">Gold Loan</option>
                    <option value="Business Loan">Business Loan</option>
                    <option value="Overdraft">Overdraft</option>
                  </select>

                  <select
                    value={filterOwner}
                    onChange={e => setFilterOwner(e.target.value)}
                    className="bg-[#f8faf6] border border-[#bec9c2] px-2 py-1 rounded-lg text-[11px] font-bold outline-none text-[#191c1a] hover:bg-[#f0f3ef] transition-colors cursor-pointer w-22 sm:w-24 truncate"
                  >
                    <option value="ALL">All Owners</option>
                    {owners.map(o => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>

                  <select
                    value={filterStatus}
                    onChange={e => setFilterStatus(e.target.value)}
                    className="bg-[#f8faf6] border border-[#bec9c2] px-2 py-1 rounded-lg text-[11px] font-bold outline-none text-[#191c1a] hover:bg-[#f0f3ef] transition-colors cursor-pointer w-20 sm:w-22 truncate"
                  >
                    <option value="ALL">All Status</option>
                    <option value="Active">Active</option>
                    <option value="Closed">Closed</option>
                    <option value="Matured">Matured</option>
                    <option value="Overdue">Overdue</option>
                  </select>
                </div>
              </div>

              {/* Table Container */}
              <div className="w-full overflow-x-auto overflow-y-auto max-h-[380px] rounded-xl border border-[#e1e3e0] custom-scrollbar min-w-0">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-[#f8faf6] shadow-xs">
                    <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#5c6460] font-extrabold uppercase text-[10px] tracking-wider">
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[20%]">Loan Name &amp; Lender</th>
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[12%]">Loan Type</th>
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[11%]">Owner</th>
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[13%]">Sanctioned</th>
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[13%]">Outstanding</th>
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[13%]">EMI &amp; Rate</th>
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[11%]">Due Date &amp; Maturity</th>
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[7%]">Status</th>
                      <th className="py-3 px-3.5 text-right bg-[#f8faf6] w-[5%]">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f3ef] bg-white">
                    {filteredLoans.map(item => {
                      const owner = owners.find(o => o.id === item.owner_id || o.id === item.owner);
                      const sanctioned = Number(item.sanctionedAmount ?? item.sanctioned_amount ?? item.original_principal ?? item.principal ?? 0);
                      const status = calculateLoanStatus(item);
                      const isActive = isLoanActive(item);

                      const outstanding = isActive ? Number(item.current_outstanding ?? item.outstanding ?? 0) : 0;
                      const emi = isActive ? Number(item.EMI ?? item.emi ?? 0) : 0;
                      const rate = Number(item.interest_rate ?? item.rate ?? 0);
                      const typeInfo = LOAN_TYPE_COLORS[item.loanType || item.loan_type] || LOAN_TYPE_COLORS['Home Loan'];

                      return (
                        <tr 
                          key={item.id} 
                          className="hover:bg-[#f8faf6]/90 transition-all duration-200 cursor-pointer group"
                          onClick={() => openEditForm(item)}
                        >
                          <td className="py-3.5 px-3.5">
                            <div className="font-extrabold text-[#191c1a] text-xs leading-snug group-hover:text-[#002d1f] transition-colors truncate max-w-[170px]">
                              {item.name || item.loanName || 'Loan Account'}
                            </div>
                            <div className="text-[11px] text-[#5c6460] font-medium mt-0.5 truncate max-w-[170px]">
                              {item.lender || item.bank || 'Lender'}
                            </div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide border ${typeInfo.bg} ${typeInfo.text} ${typeInfo.border} inline-block`}>
                              {item.loanType || item.loan_type || 'Home Loan'}
                            </span>
                          </td>

                          <td className="py-3.5 px-3.5">
                            {owner ? (
                              <div className="flex items-center gap-2">
                                <img src={getOwnerAvatar(owner.name)} alt={owner.name} referrerPolicy="no-referrer" className="w-5 h-5 rounded-full object-cover shadow-xs border border-white" />
                                <span className="font-semibold text-[#191c1a] text-xs truncate max-w-[85px]">{owner.name}</span>
                              </div>
                            ) : (
                              <span className="text-gray-400 font-medium">Primary</span>
                            )}
                          </td>

                          {/* Sanctioned Amount Column (Section 2 & 3) */}
                          <td className="py-3.5 px-3.5">
                            <div className="font-extrabold text-[#002d1f] text-xs">{fmtCurr(sanctioned, true)}</div>
                            <div className="text-[10px] text-[#5c6460] font-medium mt-0.5">Sanctioned</div>
                          </td>

                          {/* Outstanding Amount Column */}
                          <td className="py-3.5 px-3.5">
                            {isActive ? (
                              <div className="font-black text-[#ba1a1a] text-xs">{fmtCurr(outstanding, true)}</div>
                            ) : (
                              <div className="font-black text-gray-500 text-xs">{currencySymbol}0 / closed</div>
                            )}
                            <div className="text-[10px] text-[#5c6460] font-medium mt-0.5">Current</div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <div className="font-bold text-[#002d1f] text-xs">
                              {isActive ? `${fmtCurr(emi)} / mo` : `${currencySymbol}0 / mo`}
                            </div>
                            <div className="text-[10px] text-[#725c00] font-extrabold mt-0.5">{rate.toFixed(2)}% p.a.</div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <div className="font-bold text-[#191c1a] text-xs">Due: {getOrdinalSuffix(item.dueDate || item.emiDueDate || 5)}</div>
                            <div className="text-[10px] text-[#5c6460] font-medium mt-0.5">Ends: {item.endDate || item.maturity_date || item.maturityDate || 'N/A'}</div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                              status === 'CLOSED' || status === 'MATURED'
                                ? 'bg-gray-100 text-gray-700' 
                                : status === 'OVERDUE' 
                                ? 'bg-red-100 text-red-700' 
                                : 'bg-[#1b6b51]/15 text-[#1b6b51]'
                            }`}>
                              {status}
                            </span>
                          </td>

                          <td className="py-3.5 px-3.5 text-right" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1">
                              {isActive && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openCompareModal(item);
                                  }}
                                  className="p-1 text-[#5c6460] hover:text-[#004532] hover:bg-[#e1f0da] rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
                                  title="Compare & Switch Bank"
                                >
                                  <span className="material-symbols-outlined text-[16px]">swap_horiz</span>
                                </button>
                              )}

                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditForm(item);
                                }}
                                className="p-1 text-[#5c6460] hover:text-[#002d1f] hover:bg-[#e8ece7] rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
                                title="Edit Loan"
                              >
                                <span className="material-symbols-outlined text-[16px]">edit</span>
                              </button>

                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteId(item.id);
                                }}
                                className="p-1 text-[#5c6460] hover:text-[#ba1a1a] hover:bg-red-50 rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
                                title="Delete Loan"
                              >
                                <span className="material-symbols-outlined text-[16px]">delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredLoans.length === 0 && (
                      <tr>
                        <td colSpan="9" className="text-center py-8 text-gray-400 italic text-xs bg-[#f8faf6]/50">
                          No loan accounts match the selected filters. Click "Add Loan" or "Import Holdings" to record loans.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Card 3: EMI PAYMENT CALENDAR (Section 13) */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#e1e3e0] pb-3">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#002d1f] text-xl">calendar_month</span>
                    EMI Payment Calendar
                  </h3>
                  <p className="text-xs text-[#5c6460] m-0 mt-0.5 font-medium">
                    Horizontal 12-month schedule showing active EMI debits. Closed loans never appear in future months.
                  </p>
                </div>
                <span className="px-3 py-1 bg-[#002d1f]/10 text-[#002d1f] rounded-full text-xs font-bold shrink-0 self-start sm:self-auto">
                  Total Active EMI: {fmtCurr(summaryMetrics.totalEMI)} / mo
                </span>
              </div>

              {/* 12-Month Schedule Horizontal Alignment Container */}
              <div className="overflow-x-auto custom-scrollbar pb-2 w-full min-w-0" ref={calendarContainerRef}>
                <div className="flex items-center gap-2 min-w-[680px]">
                  {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m) => {
                    const dueLoans = data.filter(l => isLoanActive(l) && Number(l.EMI ?? l.emi ?? 0) > 0).map(l => ({
                      name: l.name || l.loanName || 'Loan Account',
                      lender: l.lender || l.bank || 'Lender',
                      type: l.loanType || l.loan_type || 'Home Loan',
                      emi: Number(l.EMI ?? l.emi ?? 0),
                      dueDate: l.dueDate || l.emiDueDate || 5,
                      owner: owners.find(o => o.id === l.owner_id || o.id === l.owner)?.name || primaryOwnerObj.name
                    }));

                    return (
                      <div 
                        key={m}
                        onMouseEnter={(e) => handleCalendarMonthHover(e, m, dueLoans)}
                        onMouseLeave={handleCalendarMonthLeave}
                        className="flex-1 min-w-[54px] bg-[#f8faf6] border border-[#e1e3e0] rounded-xl p-2.5 hover:border-[#002d1f] hover:shadow-md transition-all cursor-pointer flex flex-col justify-between min-h-[88px] group relative"
                      >
                        <div className="pb-1 border-b border-[#e1e3e0]/60 flex justify-between items-center">
                          <span className="font-extrabold text-xs text-[#002d1f]">{m}</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            {dueLoans.length}
                          </span>
                        </div>

                        <div className="mt-2 space-y-1.5">
                          <p className="text-[11px] font-black text-[#191c1a] m-0">{fmtCurr(summaryMetrics.totalEMI, true)}</p>
                          
                          {/* Color-coded loan type indicator dots */}
                          <div className="flex items-center gap-1 flex-wrap pt-0.5">
                            {dueLoans.map((l, lidx) => (
                              <span 
                                key={lidx} 
                                className="w-2 h-2 rounded-full transition-transform group-hover:scale-110" 
                                style={{ backgroundColor: LOAN_TYPE_COLORS[l.type]?.dot || '#10b981' }}
                                title={`${l.name} - ${fmtCurr(l.emi)}`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Loan Type Category Color Legend */}
              <div className="flex items-center gap-4 flex-wrap pt-2 border-t border-[#f0f3ef] text-[10px] text-[#5c6460] font-semibold">
                <span className="font-extrabold text-[#002d1f]">Loan Categories:</span>
                {Object.entries(LOAN_TYPE_COLORS).map(([type, cfg]) => (
                  <div key={type} className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cfg.dot }}></span>
                    <span>{type}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 4: Prepayment Impact Analysis (Sections 14 & 15) */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex justify-between items-center border-b border-[#e1e3e0] pb-3">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#002d1f] text-xl">speed</span>
                    Prepayment Impact Analysis
                  </h3>
                  <p className="text-xs text-[#5c6460] m-0 mt-0.5 font-medium">Dynamic month-by-month amortized tenure reduction and interest savings simulation.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
                {/* 1 Extra EMI Per Year Impact */}
                <div className="bg-[#f8faf6] border border-[#e1e3e0] p-4 rounded-xl space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#002d1f] m-0">1 Extra EMI Per Year Strategy</p>
                  <div className="flex items-baseline justify-between pt-1">
                    <span className="text-xs text-[#5c6460] font-semibold">Tenure Reduced:</span>
                    <span className="text-sm font-black text-[#1b6b51]">{prepaymentImpact.extraEMIMonthsSaved} Months</span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[#5c6460] font-semibold">Total Interest Saved:</span>
                    <span className="text-sm font-black text-[#1b6b51]">{fmtCurr(prepaymentImpact.extraEMIInterestSaved, true)}</span>
                  </div>
                </div>

                {/* Lump Sum Prepayment Simulator (Section 15) */}
                <div className="bg-[#f8faf6] border border-[#e1e3e0] p-4 rounded-xl space-y-2.5">
                  <div className="flex justify-between items-center">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#002d1f] m-0">Custom Prepayment Test</p>
                    <span className="text-xs font-black text-[#002d1f]">{fmtCurr(customPrepayAmount, true)}</span>
                  </div>

                  <input
                    type="range"
                    min="25000"
                    max="1000000"
                    step="25000"
                    value={customPrepayAmount}
                    onChange={e => setCustomPrepayAmount(Number(e.target.value))}
                    className="w-full h-1.5 bg-[#e1e3e0] rounded-lg appearance-none cursor-pointer accent-[#002d1f]"
                  />

                  <div className="flex justify-between text-xs pt-1 border-t border-[#e1e3e0]">
                    <span className="text-[#5c6460] font-semibold">Months Saved: <strong className="text-[#1b6b51]">{prepaymentImpact.lumpMonthsSaved} mo</strong></span>
                    <span className="text-[#5c6460] font-semibold">Interest Saved: <strong className="text-[#1b6b51]">{fmtCurr(prepaymentImpact.lumpInterestSaved, true)}</strong></span>
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN — Loan Health Analysis, Amortization Breakdown, Ownership Distribution, Debt Projection & Debt-Free Timeline */}
          <div className="space-y-6">
            
            {/* Card 1: Loan Health Analysis (Sections 21 & 22) */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex justify-between items-center border-b border-[#e1e3e0] pb-3">
                <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#002d1f] text-xl">analytics</span>
                  Loan Health Analysis
                </h3>
                <span className={`px-2.5 py-0.5 rounded text-[10px] font-black uppercase ${summaryMetrics.debtHealthBadgeClass}`}>
                  {summaryMetrics.debtHealthStatus}
                </span>
              </div>

              <div className="space-y-4 text-xs">
                {/* Debt-to-Income Score (Section 10) */}
                <div className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span className="text-[#5c6460]">Debt-to-Income Ratio (Target &lt;40%):</span>
                    <span className="font-bold text-[#002d1f]">{summaryMetrics.debtToIncomePct}%</span>
                  </div>
                  <div className="h-2 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-500 ${summaryMetrics.debtToIncomePct >= 50 ? 'bg-[#ba1a1a]' : summaryMetrics.debtToIncomePct >= 40 ? 'bg-amber-500' : 'bg-[#1b6b51]'}`} style={{ width: `${Math.min(100, summaryMetrics.debtToIncomePct)}%` }}></div>
                  </div>
                  <p className="text-[10px] text-[#5c6460] mt-0.5">Active Monthly EMI ({fmtCurr(summaryMetrics.totalEMI)}) / Income ({fmtCurr(summaryMetrics.monthlyFamilyIncome)})</p>
                </div>

                {/* Interest Burden Ratio (Section 21) */}
                <div className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span className="text-[#5c6460]">Interest Burden (Remaining Int / Principal):</span>
                    <span className="font-bold text-[#725c00]">{summaryMetrics.interestBurden.formatted}</span>
                  </div>
                  <div className="h-2 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                    <div className="h-full bg-[#725c00] rounded-full transition-all duration-500" style={{ width: `${Math.min(100, summaryMetrics.interestBurden.ratio)}%` }}></div>
                  </div>
                </div>

                {/* Repayment Efficiency Score (Section 22) */}
                <div className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span className="text-[#5c6460]">Repayment Efficiency Score:</span>
                    <span className="font-bold text-[#1b6b51]">{summaryMetrics.repaymentEfficiencyScore}% (High)</span>
                  </div>
                  <div className="h-2 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                    <div className="h-full bg-[#1b6b51] rounded-full transition-all duration-500" style={{ width: `${summaryMetrics.repaymentEfficiencyScore}%` }}></div>
                  </div>
                </div>

                {/* Debt Concentration Note */}
                <div className="bg-[#f8faf6] p-3 rounded-xl border border-[#e1e3e0] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-[#191c1a] text-xs">Collateral Security</span>
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[9px] font-black uppercase">
                      {summaryMetrics.assetBackedConcentrationPct}% Asset Backed
                    </span>
                  </div>
                  <p className="text-[10px] text-[#5c6460] m-0">
                    {summaryMetrics.assetBackedConcentrationPct}% of active total liabilities are secured against prime asset collateral.
                  </p>
                </div>
              </div>
            </div>

            {/* Card 2: Amortization Breakdown (Section 11) */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-[#e1e3e0] pb-3">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#002d1f] text-xl">bar_chart</span>
                    Amortization Breakdown
                  </h3>
                  <p className="text-xs text-[#5c6460] m-0 mt-0.5 font-medium">
                    Annual principal vs interest component breakdown from active amortization schedules.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {summaryMetrics.portfolioAmort.yearlyOutflows.map(item => (
                  <div key={item.year} className="bg-[#f8faf6] border border-[#e1e3e0] p-3 rounded-xl space-y-1.5">
                    <span className="text-[10px] font-extrabold text-[#5c6460] uppercase block">Year {item.year} Outflow</span>
                    <div className="flex justify-between font-bold text-[11px]">
                      <span className="text-[#1b6b51]">Principal: {fmtCurr(item.principal, true)}</span>
                      <span className="text-[#ba1a1a]">Interest: {fmtCurr(item.interest, true)}</span>
                    </div>
                    <div className="h-2 w-full bg-[#e1e3e0] rounded-full overflow-hidden flex">
                      <div className="h-full bg-[#1b6b51]" style={{ width: `${item.principalPct}%` }}></div>
                      <div className="h-full bg-[#ba1a1a]" style={{ width: `${item.interestPct}%` }}></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 3: Ownership Distribution (Section 17) */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                <span className="material-symbols-outlined text-[#002d1f] text-xl">groups</span>
                Ownership Distribution
              </h3>

              <div className="space-y-3 max-h-[260px] overflow-y-auto custom-scrollbar pr-1">
                {ownerBreakdown.map(o => (
                  <div key={o.owner.id} className="space-y-1 bg-[#f8faf6] p-3 rounded-xl border border-[#e1e3e0]">
                    <div className="flex justify-between items-center text-xs font-semibold">
                      <div className="flex items-center gap-2">
                        <img src={getOwnerAvatar(o.owner.name)} alt={o.owner.name} referrerPolicy="no-referrer" className="w-5 h-5 rounded-full object-cover border border-white" />
                        <span className="text-[#191c1a] font-extrabold">{o.owner.name}</span>
                      </div>
                      <span className="font-extrabold text-[#ba1a1a]">{fmtCurr(o.amt, true)} ({o.pct}%)</span>
                    </div>
                    <div className="flex justify-between items-center text-[10px] text-[#5c6460]">
                      <span>Sanctioned: {fmtCurr(o.sancAmt, true)}</span>
                      <span>Active EMI: {fmtCurr(o.emiAmt)}/mo</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#e1e3e0] rounded-full overflow-hidden">
                      <div className="h-full bg-[#ba1a1a] rounded-full transition-all duration-500" style={{ width: `${o.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 4: Debt Projection (Section 19) */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                <span className="material-symbols-outlined text-[#002d1f] text-xl">trending_down</span>
                Debt Projection
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-[#f8faf6] p-3.5 rounded-xl border border-[#e1e3e0] text-center space-y-1">
                  <span className="text-[10px] font-extrabold text-[#5c6460] uppercase">5-Year Debt</span>
                  <p className="text-base font-black text-[#ba1a1a] m-0">{fmtCurr(summaryMetrics.portfolioAmort.projection5Yr, true)}</p>
                  <span className="text-[10px] text-[#1b6b51] font-bold">
                    {summaryMetrics.totalOutstanding > 0 ? Math.round((1 - summaryMetrics.portfolioAmort.projection5Yr / summaryMetrics.totalOutstanding) * 100) : 100}% Cleared
                  </span>
                </div>

                <div className="bg-[#f8faf6] p-3.5 rounded-xl border border-[#e1e3e0] text-center space-y-1">
                  <span className="text-[10px] font-extrabold text-[#5c6460] uppercase">10-Year Debt</span>
                  <p className="text-base font-black text-[#ba1a1a] m-0">{fmtCurr(summaryMetrics.portfolioAmort.projection10Yr, true)}</p>
                  <span className="text-[10px] text-[#1b6b51] font-bold">
                    {summaryMetrics.totalOutstanding > 0 ? Math.round((1 - summaryMetrics.portfolioAmort.projection10Yr / summaryMetrics.totalOutstanding) * 100) : 100}% Cleared
                  </span>
                </div>

                <div className="bg-[#f8faf6] p-3.5 rounded-xl border border-[#e1e3e0] text-center space-y-1">
                  <span className="text-[10px] font-extrabold text-[#5c6460] uppercase">15-Year Debt</span>
                  <p className="text-base font-black text-[#1b6b51] m-0">
                    {summaryMetrics.portfolioAmort.projection15Yr > 0 ? fmtCurr(summaryMetrics.portfolioAmort.projection15Yr, true) : `${currencySymbol}0 (100% Free)`}
                  </p>
                  <span className="text-[10px] text-[#1b6b51] font-bold">Debt Free</span>
                </div>
              </div>
            </div>

            {/* Card 5: Debt-Free Timeline (Section 20) */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                <span className="material-symbols-outlined text-[#002d1f] text-xl">event_available</span>
                Debt-Free Timeline
              </h3>

              <div className="relative pl-5 border-l-2 border-[#002d1f]/20 space-y-3 py-1 max-h-[260px] overflow-y-auto custom-scrollbar pr-1">
                {data.map(l => {
                  const isActive = isLoanActive(l);
                  const amort = calculateLoanAmortization(l);
                  const expectedPayoff = l.endDate || l.maturity_date || l.maturityDate || (isActive ? amort.payoffDate : 'Closed');
                  const outstandingLeft = isActive ? Number(l.current_outstanding ?? l.outstanding ?? 0) : 0;

                  return (
                    <div key={l.id} className="relative group">
                      <div className={`absolute -left-[27px] top-1 w-3.5 h-3.5 rounded-full border-2 border-white ${!isActive ? 'bg-emerald-500' : 'bg-[#002d1f]'}`}></div>
                      <div className="flex justify-between items-center bg-[#f8faf6] p-2.5 rounded-xl border border-[#e1e3e0]">
                        <div className="min-w-0 pr-2">
                          <span className="text-xs font-black text-[#191c1a] truncate block">{l.name || l.loanName}</span>
                          <p className="text-[10px] text-[#5c6460] m-0 mt-0.5 truncate">
                            {l.lender || l.bank} • EMI: {!isActive ? `${currencySymbol}0/mo` : `${fmtCurr(l.EMI ?? l.emi)}/mo`}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-xs font-black text-[#002d1f]" title="Contractual Maturity Date">{expectedPayoff}</span>
                          {!isActive ? (
                            <p className="text-[10px] text-emerald-700 font-extrabold m-0 mt-0.5 uppercase tracking-wide">PAID OFF ({currencySymbol}0 left)</p>
                          ) : (
                            <p className="text-[10px] text-[#ba1a1a] font-bold m-0 mt-0.5">{fmtCurr(outstandingLeft, true)} left</p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

        </div>

        {/* Dynamic Hover Popover with Dynamic getBoundingClientRect */}
        {activeCalendarPopup && (
          <div 
            onMouseEnter={handlePopoverMouseEnter}
            onMouseLeave={handlePopoverMouseLeave}
            className="fixed bg-white border border-[#002d1f]/20 rounded-2xl p-4 shadow-2xl z-50 text-xs space-y-3 w-80 pointer-events-auto calendar-popup-container animate-in fade-in zoom-in-95 duration-150"
            style={{ top: activeCalendarPopup.top, left: activeCalendarPopup.left }}
          >
            <div 
              className={`absolute w-3 h-3 bg-white border-l border-t border-[#002d1f]/20 transform rotate-45 ${
                activeCalendarPopup.positionAbove ? '-bottom-1.5 border-l-0 border-t-0 border-r border-b' : '-top-1.5'
              }`}
              style={{ left: activeCalendarPopup.arrowLeft || 140 }}
            />

            <div className="flex items-center justify-between border-b border-[#e1e3e0] pb-2 relative z-10">
              <div>
                <h4 className="font-black text-[#002d1f] m-0 text-xs flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-sm text-[#002d1f]">calendar_month</span>
                  {activeCalendarPopup.monthName} EMI Auto-Debits
                </h4>
                <span className="text-[10px] font-bold text-[#1b6b51]">
                  {activeCalendarPopup.emiItems.length} {activeCalendarPopup.emiItems.length === 1 ? 'Active Loan Payment' : 'Active Loan Payments'}
                </span>
              </div>
              <button 
                type="button" 
                onClick={() => setActiveCalendarPopup(null)}
                className="p-1 text-gray-400 hover:text-black rounded-full hover:bg-gray-100 transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[14px]">close</span>
              </button>
            </div>

            <div 
              className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-1 pointer-events-auto overscroll-contain relative z-10"
              onWheel={(e) => e.stopPropagation()}
            >
              {activeCalendarPopup.emiItems.map((item, i) => {
                const ownerName = item.owner || primaryOwnerObj.name;
                const typeInfo = LOAN_TYPE_COLORS[item.type] || LOAN_TYPE_COLORS['Home Loan'];

                return (
                  <div key={i} className="bg-[#f8faf6] p-2.5 rounded-xl border border-[#e1e3e0] space-y-1.5 hover:border-[#002d1f]/40 transition-colors">
                    <div className="flex justify-between items-start">
                      <div className="pr-2 min-w-0">
                        <p className="font-extrabold text-[#191c1a] m-0 text-xs truncate max-w-[160px]">{item.name}</p>
                        <p className="text-[10px] text-[#5c6460] font-medium m-0 mt-0.5">{item.lender}</p>
                      </div>
                      <span className="font-black text-[#002d1f] text-xs shrink-0">{fmtCurr(item.emi)} / mo</span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-[#e1e3e0]/60 text-[10px]">
                      <div className="flex items-center gap-1.5">
                        <img src={getOwnerAvatar(ownerName)} alt={ownerName} referrerPolicy="no-referrer" className="w-4 h-4 rounded-full object-cover border border-white" />
                        <span className="font-semibold text-[#191c1a]">{ownerName}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${typeInfo.bg} ${typeInfo.text}`}>
                          {item.type}
                        </span>
                        <span className="font-bold text-[#002d1f]">Due: {getOrdinalSuffix(item.dueDate)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
              {activeCalendarPopup.emiItems.length === 0 && (
                <div className="py-6 text-center text-gray-400 italic text-xs">
                  No EMI payments due in {activeCalendarPopup.monthName}
                </div>
              )}
            </div>
          </div>
        )}

      </div>

      {/* Right Side Slide-Over Add/Edit Drawer */}
      {showModal && (() => {
        const modalContent = (
          <div className="fixed inset-0 z-50 overflow-hidden overscroll-contain">
            <div 
              className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity overscroll-contain" 
              onClick={() => setShowModal(false)}
              onWheel={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onTouchMove={(e) => { e.preventDefault(); e.stopPropagation(); }}
            />
            <div 
              className="asset-drawer-panel fixed inset-y-0 right-0 max-w-lg w-full max-h-screen h-full bg-white shadow-2xl z-50 flex flex-col overflow-hidden overscroll-contain"
              onWheel={(e) => e.stopPropagation()}
            >
              
              {/* Header */}
              <div className="p-6 border-b border-[#bec9c2] flex items-center justify-between bg-[#f8faf6] shrink-0">
                <div>
                  <h2 className="asset-drawer-title text-xl font-bold text-[#002d1f] tracking-tight m-0">
                    {editing ? 'Edit Loan Account' : 'Add Loan Account'}
                  </h2>
                  <p className="asset-drawer-subtitle text-xs text-[#404944] m-0 mt-1">
                    Record sanctioned principal, outstanding balance, interest rate, and EMI schedule.
                  </p>
                </div>
                <button 
                  type="button" 
                  onClick={() => setShowModal(false)}
                  className="p-2 hover:bg-[#f1f4f0] rounded-full transition-colors border-none bg-transparent cursor-pointer text-[#404944]"
                >
                  <span className="material-symbols-outlined text-lg">close</span>
                </button>
              </div>

              {/* Form Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar p-6 space-y-4">
              <div className="space-y-1">
                <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Loan Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Primary Residence Home Loan"
                  value={form.name}
                  onChange={e => handleInputChange('name', e.target.value)}
                  className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Lender Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. HDFC Bank"
                    value={form.lender}
                    onChange={e => handleInputChange('lender', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Loan Type</label>
                  <select
                    value={form.loanType}
                    onChange={e => handleInputChange('loanType', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  >
                    <option value="Home Loan">Home Loan</option>
                    <option value="Car Loan">Car Loan</option>
                    <option value="Personal Loan">Personal Loan</option>
                    <option value="Education Loan">Education Loan</option>
                    <option value="Gold Loan">Gold Loan</option>
                    <option value="Business Loan">Business Loan</option>
                    <option value="Overdraft">Overdraft</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Account Owner</label>
                  <select
                    value={form.owner_id}
                    onChange={e => handleInputChange('owner_id', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  >
                    {owners.map(o => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Status</label>
                  <select
                    value={form.status}
                    onChange={e => handleInputChange('status', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  >
                    <option value="Active">Active</option>
                    <option value="Closed">Closed</option>
                    <option value="Overdue">Overdue</option>
                    <option value="Pre-closure">Pre-closure</option>
                  </select>
                </div>
              </div>

              {/* Sanctioned Amount & Outstanding Amount (Sections 1, 2, 3) */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Sanctioned Amount ({currencySymbol}) *</label>
                  <input
                    type="text"
                    placeholder={isUS ? "e.g. 500,000" : "e.g. 60,00,000"}
                    value={form.sanctionedAmount || form.principal}
                    onChange={e => handleInputChange('sanctionedAmount', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Current Outstanding ({currencySymbol}) *</label>
                  <input
                    type="text"
                    placeholder={isUS ? "e.g. 350,000" : "e.g. 42,50,000"}
                    value={form.outstanding}
                    onChange={e => handleInputChange('outstanding', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 8.5"
                    value={form.rate}
                    onChange={e => handleInputChange('rate', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Monthly EMI ({currencySymbol})</label>
                  <input
                    type="text"
                    placeholder={isUS ? "e.g. 4,200" : "e.g. 52,400"}
                    value={form.emi}
                    onChange={e => handleInputChange('emi', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">EMI Due Day (1-31)</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    placeholder="e.g. 5"
                    value={form.dueDate}
                    onChange={e => handleInputChange('dueDate', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Maturity Date</label>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={e => handleInputChange('endDate', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Loan Start Date</label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={e => handleInputChange('startDate', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Collateral</label>
                  <input
                    type="text"
                    placeholder="e.g. Flat 4B Residential Property"
                    value={form.collateral}
                    onChange={e => handleInputChange('collateral', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Notes &amp; Tax Deductions</label>
                <input
                  type="text"
                  placeholder="e.g. Section 24(b) Tax Deduction Active"
                  value={form.notes}
                  onChange={e => handleInputChange('notes', e.target.value)}
                  className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                />
                </div>
              </div>

              {/* Action Buttons - Docked in Footer */}
              <div 
                className="p-4 border-t border-[#bec9c2] bg-white shrink-0 flex gap-3 overscroll-none"
                onWheel={(e) => { e.preventDefault(); e.stopPropagation(); }}
                onTouchMove={(e) => { e.preventDefault(); e.stopPropagation(); }}
              >
                {editing && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(editing.id)}
                    className="flex-1 py-3 px-4 bg-red-600 text-white rounded-lg font-bold text-xs hover:bg-red-700 active:scale-95 transition-all border-none cursor-pointer"
                  >
                    Delete
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-3 px-4 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-[#404944] hover:bg-[#f1f4f0] active:scale-95 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="flex-1 py-3 px-4 bg-[#002d1f] text-white rounded-lg font-bold text-xs hover:bg-[#002116] active:scale-95 transition-all border-none cursor-pointer shadow-sm"
                >
                  Save Loan
                </button>
              </div>

            </div>
          </div>
        );
        return typeof document !== 'undefined' && document.body ? createPortal(modalContent, document.body) : modalContent;
      })()}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl border border-[#bec9c2] text-center space-y-4">
            <span className="material-symbols-outlined text-4xl text-[#ba1a1a]">warning</span>
            <h3 className="text-base font-extrabold text-[#191c1a] m-0">Confirm Deletion</h3>
            <p className="text-xs text-[#404944] leading-relaxed">
              Are you sure you want to delete this Loan record? This action cannot be undone.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="px-4 py-2 bg-[#191c1a]/10 hover:bg-[#191c1a]/20 text-[#191c1a] rounded-xl font-bold text-xs border-none cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(confirmDeleteId)}
                className="px-4 py-2 bg-[#ba1a1a] hover:bg-red-800 text-white rounded-xl font-bold text-xs border-none cursor-pointer shadow-md"
              >
                Delete Record
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Confirmation Modal */}
      {confirmClearAll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fadeIn">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4 border border-[#bec9c2]">
            <div className="flex items-center gap-3 text-rose-600">
              <span className="material-symbols-outlined text-3xl">warning</span>
              <h3 className="text-lg font-extrabold text-[#191c1a]">Delete All Loans &amp; Liabilities</h3>
            </div>
            <p className="text-xs text-[#404944]">
              Are you sure you want to permanently delete all <strong>{data.length}</strong> loan and liability records? This will clear all debt balances and recalculate your family net worth. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button 
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="px-4 py-2 border border-[#bec9c2] rounded-lg text-xs font-bold text-[#404944] hover:bg-[#f1f4f0] cursor-pointer bg-white"
              >
                Cancel
              </button>
              <button 
                type="button"
                onClick={handleClearAll}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-sm cursor-pointer border-none"
              >
                Yes, Delete All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Confirmation & Allocation Modal */}
      <ImportConfirmModal
        isOpen={!!pendingImport}
        onClose={() => setPendingImport(null)}
        onConfirm={handleConfirmImportAllocation}
        pageName="Liabilities & Loans"
        assetLabel="Liabilities & Loans"
        assetType="loans"
        fileName={pendingImport?.fileName}
        existingCount={pendingImport?.existingCount || 0}
        importedItems={pendingImport?.importedItems || []}
        owners={owners}
      />

      {/* Compare & Switch Bank Refinancing Intelligence Modal */}
      {showCompareModal && compareLoanMetrics && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 animate-fadeIn overflow-y-auto"
          onClick={() => setShowCompareModal(false)}
        >
          <div 
            className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-[#bec9c2] overflow-hidden my-auto max-h-[92vh] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-[#002d1f] text-white p-5 sm:p-6 flex items-center justify-between border-b border-[#004532]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#b3efd4] text-[#002d1f] flex items-center justify-center shrink-0 shadow-sm">
                  <span className="material-symbols-outlined text-2xl font-bold">swap_horiz</span>
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-white m-0 tracking-tight flex items-center gap-2">
                    Compare &amp; Switch Bank
                    <span className="px-2 py-0.5 bg-[#b3efd4]/20 border border-[#b3efd4]/40 text-[#b3efd4] text-[10px] font-black rounded-full uppercase">
                      Refinance Engine
                    </span>
                  </h3>
                  <p className="text-xs text-[#b3efd4]/80 m-0 mt-0.5">
                    Live market benchmark comparison &amp; PMT amortization savings simulation
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                className="text-white/70 hover:text-white hover:bg-white/10 p-1.5 rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
                title="Close Modal"
              >
                <span className="material-symbols-outlined text-xl">close</span>
              </button>
            </div>

            {/* Modal Body - Scrollable */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-[#191c1a]">
              
              <p className="text-xs text-[#404944] leading-relaxed m-0 font-medium">
                Select an active credit line and compare it against real-time market lending rates synchronized from live benchmarks. Use the interactive rate slider to simulate custom refinancing and negotiation scenarios.
              </p>

              {/* 2-Column Selectors */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-black text-[#404944] uppercase tracking-wider">
                    1. Select Active Credit Line
                  </label>
                  <select
                    value={activeCompareLoan?.id || ''}
                    onChange={e => handleSelectLoanToCompare(e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-xl text-xs font-bold text-[#191c1a] focus:ring-2 focus:ring-[#002d1f] focus:border-[#002d1f] outline-none"
                  >
                    {data.filter(l => isLoanActive(l)).map(l => (
                      <option key={l.id} value={l.id}>
                        {l.name || l.loanName || l.loanType} ({l.lender || 'Lender'}) — {fmtCurr(l.current_outstanding ?? l.outstanding ?? 0)} @ {l.rate ?? l.interest_rate ?? 0}%
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-black text-[#404944] uppercase tracking-wider">
                    2. Select Target Benchmark Rate
                  </label>
                  <select
                    value={targetLenderChoice}
                    onChange={e => {
                      const choice = e.target.value;
                      setTargetLenderChoice(choice);
                      if (choice !== 'custom') {
                        const b = compareLoanMetrics.benchmarks.find(item => item.bank === choice);
                        if (b) setCustomSimRate(Number(b.rate));
                      }
                    }}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-xl text-xs font-bold text-[#191c1a] focus:ring-2 focus:ring-[#002d1f] focus:border-[#002d1f] outline-none"
                  >
                    {compareLoanMetrics.benchmarks.map(b => (
                      <option key={b.bank} value={b.bank}>
                        {b.bank} ({b.rate}% p.a. — Fee: {b.processingFee})
                      </option>
                    ))}
                    <option value="custom">Custom Simulation / Negotiated Rate...</option>
                  </select>
                </div>
              </div>

              {/* Interactive Rate Simulator Box */}
              <div className="bg-[#f1f4f0] p-4 sm:p-5 rounded-2xl border border-[#bec9c2]/40 space-y-3">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[18px] text-[#004532]">tune</span>
                    <span className="text-xs font-black text-[#002d1f] uppercase tracking-wider">
                      Simulate Custom Target Rate
                    </span>
                  </div>
                  <span className="px-3 py-1 bg-[#002d1f] text-[#b3efd4] font-black text-sm rounded-lg tracking-tight">
                    {customSimRate.toFixed(2)}% p.a.
                  </span>
                </div>

                <input
                  type="range"
                  min="5.00"
                  max="16.00"
                  step="0.05"
                  value={customSimRate}
                  onChange={e => {
                    const val = parseFloat(e.target.value);
                    setCustomSimRate(val);
                    const matching = compareLoanMetrics.benchmarks.find(b => b.rate === val);
                    setTargetLenderChoice(matching ? matching.bank : 'custom');
                  }}
                  className="w-full h-2.5 bg-[#bec9c2]/50 rounded-lg appearance-none cursor-pointer accent-[#002d1f]"
                />

                <div className="flex justify-between text-[11px] text-[#5c6460] font-semibold">
                  <span>5.0% (Prime Market Floor)</span>
                  <span className="font-bold text-[#002d1f]">{compareLoanMetrics.targetLenderName}</span>
                  <span>16.0%</span>
                </div>
              </div>

              {/* Side-by-Side Comparison Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Left Card: Current Position */}
                <div className="p-4 bg-amber-50/60 border border-amber-200/80 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between border-b border-amber-200/60 pb-2.5">
                    <span className="text-xs font-black text-[#725c00] uppercase tracking-wider flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-base">account_balance</span>
                      Current Position
                    </span>
                    <span className="px-2 py-0.5 bg-amber-200/60 text-[#725c00] text-[10px] font-black rounded-md uppercase">
                      Existing
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-[#5c6460] font-medium">Lender</span>
                      <span className="font-extrabold text-[#191c1a]">{compareLoanMetrics.currentLender}</span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-[#5c6460] font-medium">Interest Rate</span>
                      <span className="font-black text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                        {compareLoanMetrics.currentRate.toFixed(2)}% p.a.
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-[#5c6460] font-medium">Monthly EMI</span>
                      <span className="font-extrabold text-[#191c1a]">{fmtCurr(compareLoanMetrics.currentEMI)} / mo</span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-[#5c6460] font-medium">Remaining Tenure</span>
                      <span className="font-extrabold text-[#191c1a]">{compareLoanMetrics.remainingMonths} Months</span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-[#5c6460] font-medium">Outstanding Balance</span>
                      <span className="font-extrabold text-[#191c1a]">{fmtCurr(compareLoanMetrics.currentOutstanding, true)}</span>
                    </div>

                    <div className="flex justify-between items-center pt-2 border-t border-amber-200/60">
                      <span className="text-[#5c6460] font-medium">Remaining Interest</span>
                      <span className="font-black text-[#725c00]">{fmtCurr(compareLoanMetrics.currentRemainingInterest, true)}</span>
                    </div>
                  </div>
                </div>

                {/* Right Card: Refinanced Option */}
                <div className="p-4 bg-[#e1f0da]/60 border border-[#1b6b51]/30 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between border-b border-[#1b6b51]/20 pb-2.5">
                    <span className="text-xs font-black text-[#002d1f] uppercase tracking-wider flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-base text-[#1b6b51]">verified</span>
                      Refinanced Option
                    </span>
                    <span className="px-2 py-0.5 bg-[#b3efd4] text-[#002d1f] text-[10px] font-black rounded-md uppercase">
                      Simulated
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-[#5c6460] font-medium">Target Lender</span>
                      <span className="font-extrabold text-[#002d1f] truncate max-w-[170px]">{compareLoanMetrics.targetLenderName}</span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-[#5c6460] font-medium">Simulated Rate</span>
                      <span className="font-black text-[#002d1f] bg-[#b3efd4]/40 px-2 py-0.5 rounded border border-[#1b6b51]/30">
                        {compareLoanMetrics.targetRate.toFixed(2)}% p.a.
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-[#5c6460] font-medium">Estimated New EMI</span>
                      <span className="font-extrabold text-[#002d1f]">{fmtCurr(compareLoanMetrics.newEMI)} / mo</span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-[#5c6460] font-medium">Remaining Tenure</span>
                      <span className="font-extrabold text-[#002d1f]">{compareLoanMetrics.remainingMonths} Months</span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-[#5c6460] font-medium">Outstanding Balance</span>
                      <span className="font-extrabold text-[#002d1f]">{fmtCurr(compareLoanMetrics.currentOutstanding, true)}</span>
                    </div>

                    <div className="flex justify-between items-center pt-2 border-t border-[#1b6b51]/20">
                      <span className="text-[#5c6460] font-medium">Remaining Interest</span>
                      <span className="font-black text-[#002d1f]">{fmtCurr(compareLoanMetrics.newRemainingInterest, true)}</span>
                    </div>
                  </div>
                </div>

              </div>

              {/* Financial Impact / Savings Badges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-4 bg-[#002d1f]/5 border border-[#002d1f]/15 rounded-xl flex flex-col gap-1">
                  <span className="text-[10px] font-black text-[#404944] uppercase tracking-wider">
                    Monthly Cashflow Saved
                  </span>
                  <div className="text-2xl font-black text-[#002d1f]">
                    {compareLoanMetrics.monthlyCashflowSaved > 0 ? (
                      <>+{fmtCurr(compareLoanMetrics.monthlyCashflowSaved)} <span className="text-xs font-semibold text-[#5c6460]">/ month</span></>
                    ) : (
                      <span className="text-base text-gray-500">{currencySymbol}0 / month (Rates Equal)</span>
                    )}
                  </div>
                  <span className="text-[10px] text-[#5c6460]">Immediate monthly liquidity released</span>
                </div>

                <div className="p-4 bg-[#002d1f]/5 border border-[#002d1f]/15 rounded-xl flex flex-col gap-1">
                  <span className="text-[10px] font-black text-[#404944] uppercase tracking-wider">
                    Total Amortization Savings
                  </span>
                  <div className="text-2xl font-black text-[#002d1f]">
                    {compareLoanMetrics.totalInterestSaved > 0 ? (
                      <>+{fmtCurr(compareLoanMetrics.totalInterestSaved, true)}</>
                    ) : (
                      <span className="text-base text-gray-500">{currencySymbol}0 Total</span>
                    )}
                  </div>
                  <span className="text-[10px] text-[#5c6460]">
                    Total interest saved across remaining {compareLoanMetrics.remainingMonths} months
                  </span>
                </div>
              </div>

              {/* Processing Fee & Breakeven Insight */}
              {compareLoanMetrics.fee > 0 && compareLoanMetrics.monthlyCashflowSaved > 0 && (
                <div className="p-3 bg-emerald-50 border border-emerald-200/80 rounded-xl flex items-center justify-between text-xs text-emerald-900 font-medium">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-base text-emerald-700">timer</span>
                    <span>
                      Est. Processing Fee: <strong>{fmtCurr(compareLoanMetrics.fee)}</strong> ({compareLoanMetrics.processingFeeStr})
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 bg-emerald-200/80 text-emerald-900 font-bold rounded-lg text-[11px]">
                    Breakeven in {compareLoanMetrics.breakEvenMonths} {compareLoanMetrics.breakEvenMonths === 1 ? 'Month' : 'Months'}
                  </span>
                </div>
              )}

              {/* Disclaimer */}
              <div className="p-3 bg-[#f8faf6] rounded-xl border border-[#bec9c2]/40 text-[11px] text-[#5c6460] flex items-start gap-2">
                <span className="material-symbols-outlined text-base text-[#002d1f] shrink-0 mt-0.5">info</span>
                <span>
                  Projections use exact PMT amortization formulas. Click <strong>Apply Switch to Loan</strong> to instantly update this credit line's interest rate, lender, and EMI in your portfolio.
                </span>
              </div>

            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:p-5 border-t border-[#bec9c2]/40 bg-[#f8faf6] flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                className="px-4 py-2.5 border border-[#bec9c2] bg-white rounded-xl text-xs font-bold text-[#404944] hover:bg-[#f1f4f0] transition-colors cursor-pointer"
              >
                Close
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowCompareModal(false);
                  if (showToast) {
                    showToast(`Refinancing inquiry generated for ${compareLoanMetrics.targetLenderName} @ ${compareLoanMetrics.targetRate.toFixed(2)}% p.a.!`, 'success');
                  }
                }}
                className="px-4 py-2.5 border border-[#002d1f] bg-white text-[#002d1f] hover:bg-[#e1f0da] rounded-xl text-xs font-extrabold transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">send</span>
                Inquire Refinancing
              </button>

              <button
                type="button"
                onClick={handleApplySwitch}
                disabled={!compareLoanMetrics.isRateLower && targetLenderChoice === compareLoanMetrics.currentLender}
                className="px-5 py-2.5 bg-[#002d1f] text-white hover:bg-[#004532] active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-xs font-black transition-all shadow-md cursor-pointer flex items-center gap-1.5 border-none"
              >
                <span className="material-symbols-outlined text-[17px] text-[#b3efd4]">check_circle</span>
                Apply Switch to Loan
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
