import React, { useState, useEffect, useMemo, useContext, useRef } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import { DB } from '../utils/db';
import { genId, today } from '../utils/formatters';
import { formatINR } from '../utils/financeEngines';
import { SectionNavigationContext, useModalScrollLock } from './SharedComponents';
import { validateImportFile, downloadImportTemplate, extractSheetRows, getImportRowVal, parseExcelDate } from '../utils/importSchemas';
import { exportStyledReport } from '../utils/excelStyler';
import { ImportConfirmModal } from './ImportConfirmModal';
import {
  ALL_INSURANCE_CATEGORIES,
  POLICY_TYPES,
  parseMoney,
  normalizePolicyType,
  normalizeFrequency,
  annualizePremium,
  parsePolicyDate,
  getCalculatedNextDueDateStr,
  calculatePolicyStatus,
  isPolicyActive,
  normalizeInsuranceRecord,
  categorizePoliciesByStatus,
  calculateCoverageAdequacy,
  calculateInsuranceHealthScore,
  buildInsuranceAllocation,
  calculateInsuranceSummary,
  calculateCoverageByOwner,
  calculatePremiumCalendar,
  calculateMaturityValueProjections,
  filterInsurancePolicies,
  validateInsuranceData
} from '../utils/insuranceEngine';
import { getFamilyAvatar as getOwnerAvatar } from '../utils/avatarHelper';
import { formatCurrencyLocalized, getCurrencySymbol, formatDateLocalized, getRegionVariant } from '../utils/localeConfig';

const TYPE_COLORS = {
  'Term Life': { bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300', dot: '#10b981' },
  'Health/Mediclaim': { bg: 'bg-sky-100', text: 'text-sky-800', border: 'border-sky-300', dot: '#0284c7' },
  'Endowment': { bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-300', dot: '#d97706' },
  'ULIP': { bg: 'bg-purple-100', text: 'text-purple-800', border: 'border-purple-300', dot: '#9333ea' },
  'Vehicle Insurance': { bg: 'bg-indigo-100', text: 'text-indigo-800', border: 'border-indigo-300', dot: '#4f46e5' },
  'Critical Illness': { bg: 'bg-rose-100', text: 'text-rose-800', border: 'border-rose-300', dot: '#e11d48' },
  'Property Insurance': { bg: 'bg-teal-100', text: 'text-teal-800', border: 'border-teal-300', dot: '#0d9488' },
  'Business Insurance': { bg: 'bg-slate-100', text: 'text-slate-800', border: 'border-slate-300', dot: '#475569' },
  'Others': { bg: 'bg-gray-100', text: 'text-gray-800', border: 'border-gray-300', dot: '#6b7280' }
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

export default function InsuranceSection({ owners = [], showToast }) {
  const isUS = getRegionVariant() === 'US';
  const currencySymbol = getCurrencySymbol();
  const [data, setData] = useState(() => {
    const existing = DB.get('insurance');
    return Array.isArray(existing) ? existing : [];
  });

  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const existing = DB.get('insurance');
    if (Array.isArray(existing)) {
      setData(existing);
    }
  }, []);

  const [showModal, setShowModal] = useState(false);
  const [pendingImport, setPendingImport] = useState(null);
  const [editing, setEditing] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  useModalScrollLock(showModal || !!confirmDeleteId || confirmClearAll || !!pendingImport);


  // Filters & Controls
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('ALL');
  const [filterOwner, setFilterOwner] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');

  // Hover & Scrollable Month Popup State
  const [activeCalendarPopup, setActiveCalendarPopup] = useState(null);
  const calendarContainerRef = useRef(null);
  const popoverTimeoutRef = useRef(null);

  const { goBack: backFn } = useContext(SectionNavigationContext) || {};

  // Stored Family Annual Income Source of Truth
  const annualFamilyIncome = useMemo(() => {
    const profile = DB.get('profile') || {};
    const familyProfile = DB.get('family_profile') || {};
    return Number(profile.annualIncome || familyProfile.annualIncome || 3000000);
  }, []);

  const primaryOwnerObj = useMemo(() => {
    return owners.find(o => o.is_primary) || owners[0] || { id: 'owner_cm', name: 'Chinmaya M' };
  }, [owners]);

  const defaultForm = {
    name: '',
    insurer: '',
    type: 'Term Life',
    owner_id: primaryOwnerObj.id,
    sumAssured: '',
    maturityValue: '',
    premium: '',
    premiumFreq: 'Annual',
    startDate: today(),
    endDate: '',
    nextPremiumDate: '',
    nominee: '',
    notes: '',
    status: 'Active'
  };

  const [form, setForm] = useState(defaultForm);

  const saveToDb = (updatedList) => {
    // Normalize entire list before persistence to maintain pristine canonical records
    const normalizedList = updatedList.map(item => normalizeInsuranceRecord(item, { owners }));
    setData(normalizedList);
    DB.set('insurance', normalizedList);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:insurance-updated', { detail: normalizedList }));
    }
  };

  const openEditForm = (item) => {
    setEditing(item);
    setForm({
      name: item.policyName || item.name || '',
      insurer: item.insurer || '',
      type: item.policyType || item.type || 'Term Life',
      owner_id: item.ownerId || item.owner_id || primaryOwnerObj.id,
      sumAssured: item.sumAssured ? formatIndianNumberStr(item.sumAssured) : '',
      maturityValue: item.maturityValue ? formatIndianNumberStr(item.maturityValue) : '',
      premium: item.premiumAmount || item.premium ? formatIndianNumberStr(item.premiumAmount || item.premium) : '',
      premiumFreq: item.premiumFrequency || item.premiumFreq || 'Annual',
      startDate: item.startDate || today(),
      endDate: item.maturityDate || item.endDate || '',
      nextPremiumDate: item.nextDueDate || item.nextPremiumDate || '',
      nominee: item.nominee || '',
      notes: item.notes || '',
      status: item.status || 'Active'
    });
    setShowModal(true);
  };

  const handleInputChange = (field, rawVal) => {
    let val = rawVal;
    if (field === 'sumAssured' || field === 'maturityValue' || field === 'premium') {
      val = formatIndianNumberStr(rawVal);
    }
    setForm(prev => ({ ...prev, [field]: val }));
  };

  const handleSave = () => {
    const validation = validateInsuranceData({
      name: form.name,
      insurer: form.insurer,
      type: form.type,
      sumAssured: parseMoney(form.sumAssured),
      premium: parseMoney(form.premium)
    });

    if (!validation.isValid) {
      if (showToast) showToast(validation.issues.join('. '), 'error');
      return;
    }

    const sumAssured = parseMoney(form.sumAssured);
    const maturityValue = parseMoney(form.maturityValue);
    const premiumAmount = parseMoney(form.premium);

    const canonicalItem = normalizeInsuranceRecord({
      id: editing ? editing.id : genId(),
      policyName: form.name,
      name: form.name,
      insurer: form.insurer,
      policyType: form.type,
      type: form.type,
      ownerId: form.owner_id,
      owner_id: form.owner_id,
      sumAssured,
      premiumAmount,
      premium: premiumAmount,
      premiumFrequency: form.premiumFreq,
      premiumFreq: form.premiumFreq,
      startDate: form.startDate,
      nextDueDate: form.nextPremiumDate || getCalculatedNextDueDateStr(form.startDate),
      nextPremiumDate: form.nextPremiumDate || getCalculatedNextDueDateStr(form.startDate),
      maturityDate: form.endDate,
      endDate: form.endDate,
      maturityValue,
      nominee: form.nominee,
      notes: form.notes,
      status: form.status
    }, { owners });

    let updatedList = [];
    if (editing) {
      updatedList = data.map(r => r.id === editing.id ? canonicalItem : r);
    } else {
      updatedList = [canonicalItem, ...data];
    }

    saveToDb(updatedList);
    setShowModal(false);
    setEditing(null);
    setForm(defaultForm);
    if (showToast) showToast(editing ? 'Policy updated successfully!' : 'Policy recorded successfully!', 'success');
  };

  const handleDelete = (id) => {
    const updatedList = data.filter(r => r.id !== id);
    saveToDb(updatedList);
    setConfirmDeleteId(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    }
    if (showToast) showToast('Policy record deleted successfully', 'success');
  };

  const handleClearAll = () => {
    saveToDb([]);
    setConfirmClearAll(false);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    }
    if (showToast) showToast('All insurance policies deleted successfully', 'success');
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

        const validation = validateImportFile(rows, 'insurance');
        if (!validation.valid) {
          if (showToast) showToast(validation.error, 'error');
          return;
        }
        if (validation.unrecognizedColumns.length > 0) {
          if (showToast) showToast(`Unrecognized columns ignored: ${validation.unrecognizedColumns.join(', ')}`, 'warning');
        }

        const imported = rows.map((r, index) => {
          const name = getImportRowVal(r, 'Policy Name', 'insurance') || `Insurance Policy #${index + 1}`;
          const insurer = getImportRowVal(r, 'Insurer', 'insurance') || 'LIC';
          const typeRaw = getImportRowVal(r, 'Policy Type', 'insurance') || 'Term Life';
          const sumAssured = parseMoney(getImportRowVal(r, 'Sum Assured', 'insurance') || 0);
          const premiumAmount = parseMoney(getImportRowVal(r, 'Premium Amount', 'insurance') || 0);
          const maturityValue = parseMoney(getImportRowVal(r, 'Maturity Value', 'insurance') || 0);
          const rawStart = getImportRowVal(r, 'Policy Start Date', 'insurance');
          const startDateStr = parseExcelDate(rawStart, today());
          const rawEnd = getImportRowVal(r, 'Maturity Date', 'insurance');
          const endDateStr = String(rawEnd).toLowerCase().includes('renew') ? 'Renewable' : parseExcelDate(rawEnd, '2045-12-31');
          const rawDue = getImportRowVal(r, 'Next Due Date', 'insurance');
          const nextDueDateStr = rawDue ? parseExcelDate(rawDue, '') : getCalculatedNextDueDateStr(startDateStr);
          const ownerCode = getImportRowVal(r, 'Owner', 'insurance');

          return normalizeInsuranceRecord({
            id: `ins_${Date.now()}_${index}`,
            policyName: name,
            name,
            insurer,
            policyType: typeRaw,
            type: typeRaw,
            ownerId: ownerCode,
            owner_id: ownerCode,
            fileOwner: ownerCode || '',
            ownerCode: ownerCode || '',
            sumAssured,
            premiumAmount,
            premium: premiumAmount,
            premiumFrequency: getImportRowVal(r, 'Premium Frequency', 'insurance') || 'Annual',
            premiumFreq: getImportRowVal(r, 'Premium Frequency', 'insurance') || 'Annual',
            startDate: startDateStr,
            nextDueDate: nextDueDateStr,
            maturityDate: endDateStr,
            endDate: endDateStr,
            maturityValue,
            nominee: getImportRowVal(r, 'Nominee', 'insurance') || '',
            status: getImportRowVal(r, 'Status', 'insurance') || 'Active',
            notes: getImportRowVal(r, 'Notes', 'insurance') || ''
          }, { owners });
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
        console.error('Insurance Import error:', err);
        if (showToast) showToast('Error parsing file. Please check format.', 'error');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleConfirmImportAllocation = (result) => {
    if (!pendingImport) return;
    const allocatedItems = (result?.allocatedItems || pendingImport.importedItems).map(item => {
      // If user assigned a target owner in modal
      if (result?.selectedOwner?.id) {
        return normalizeInsuranceRecord({ ...item, ownerId: result.selectedOwner.id, owner_id: result.selectedOwner.id, ownerName: result.selectedOwner.name }, { owners });
      }
      return normalizeInsuranceRecord(item, { owners });
    });

    const importMode = result?.importMode || (data.length > 0 ? 'append' : 'replace');
    const targetOwnerName = result?.selectedOwner?.name || owners[0]?.name || "Assigned Family Member";

    const finalData = importMode === 'replace' ? allocatedItems : [...data, ...allocatedItems];
    saveToDb(finalData);
    setPendingImport(null);
    const totalCover = allocatedItems.reduce((sum, item) => sum + (Number(item.sumAssured) || 0), 0);
    if (showToast) showToast(`Allocated ${allocatedItems.length} Insurance Policies (${formatINR(totalCover, true)}) to ${targetOwnerName}!`, 'success');
  };

  // Export Excel
  const handleExport = () => {
    if (!data.length) {
      if (showToast) showToast("No insurance policies to export", "info");
      return;
    }
    const headers = [
      'Policy Name',
      'Insurance Provider',
      'Policy Type',
      'Policy Holder / Owner',
      `Sum Assured / Life Cover (${currencySymbol})`,
      `Installment Premium (${currencySymbol})`,
      'Premium Frequency',
      `Annualized Premium (${currencySymbol})`,
      'Commencement Date',
      'Next Premium Due Date',
      'Maturity Date',
      `Estimated Maturity (${currencySymbol})`,
      'Nominee / Beneficiary',
      'Policy Status'
    ];

    let totalSumAssured = 0;
    let totalAnnualPremium = 0;
    let totalMaturityValue = 0;

    const rows = data.map(raw => {
      const r = normalizeInsuranceRecord(raw, { owners });
      const sa = Number(r.sumAssured) || 0;
      const prem = Number(r.premiumAmount) || 0;
      const annPrem = annualizePremium(prem, r.premiumFrequency);
      const matVal = Number(r.maturityValue) || 0;

      totalSumAssured += sa;
      totalAnnualPremium += annPrem;
      totalMaturityValue += matVal;

      return [
        r.policyName || 'Insurance Policy',
        r.insurer || '—',
        r.policyType || 'Term Life',
        r.ownerName || 'Primary Member',
        sa,
        prem,
        r.premiumFrequency || 'Annual',
        annPrem,
        r.startDate ? formatDateLocalized(r.startDate) : '—',
        r.nextDueDate ? formatDateLocalized(r.nextDueDate) : '—',
        r.maturityDate ? formatDateLocalized(r.maturityDate) : '—',
        matVal,
        r.nominee || '—',
        r.status || 'Active'
      ];
    });

    const summaryRow = [
      'TOTAL / PORTFOLIO',
      `${data.length} Policies`,
      '',
      '',
      totalSumAssured,
      '',
      '',
      totalAnnualPremium,
      '',
      '',
      '',
      totalMaturityValue,
      '',
      'PORTFOLIO ACTIVE'
    ];

    exportStyledReport({
      filename: `MyCFO_Insurance_Policies_${today()}.xlsx`,
      sheetName: 'Insurance Policies',
      title: 'MyCFO — Insurance Policies & Risk Protection Report',
      subtitle: `Summary: ${data.length} Policies | Total Protection: ${currencySymbol}${totalSumAssured.toLocaleString(isUS ? 'en-US' : 'en-IN', { maximumFractionDigits: 2 })} | Annual Outlay: ${currencySymbol}${totalAnnualPremium.toLocaleString(isUS ? 'en-US' : 'en-IN', { maximumFractionDigits: 2 })} | Generated on ${formatDateLocalized(today())}`,
      headers,
      rows,
      summaryRow,
      columnMeta: {
        4: { align: 'right' },
        5: { align: 'right' },
        6: { align: 'center' },
        7: { align: 'right' },
        8: { align: 'center' },
        9: { align: 'center' },
        10: { align: 'center' },
        11: { align: 'right' },
        13: { align: 'center', type: 'status' }
      }
    });

    if (showToast) showToast("Insurance policies exported to Excel successfully!", "success");
  };

  // Derived Single Source of Truth Summary Engine
  const summaryMetrics = useMemo(() => {
    return calculateInsuranceSummary(data, {
      annualFamilyIncome,
      owners,
      todayDateObj: new Date()
    });
  }, [data, owners, annualFamilyIncome]);

  // Derived Maturity Projections via Engine
  const discreteMaturityProjections = useMemo(() => {
    return calculateMaturityValueProjections(data, new Date());
  }, [data]);

  // Derived Family Coverage Map via Engine
  const familyCoverageMap = useMemo(() => {
    return calculateCoverageByOwner(data, owners);
  }, [data, owners]);

  // Derived 12-Month Premium Calendar via Engine
  const premiumCalendarData = useMemo(() => {
    return calculatePremiumCalendar(data, new Date());
  }, [data]);

  // Dynamic SVG Donut Slices
  const donutSlices = useMemo(() => {
    const total = Object.values(summaryMetrics.allocation).reduce((s, v) => s + v, 0) || 1;
    let accumulatedAngle = 0;

    return Object.entries(summaryMetrics.allocation)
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
          color: TYPE_COLORS[cat]?.dot || '#10b981'
        };
      });
  }, [summaryMetrics]);

  // Filtered Policies Table using multi-filter engine
  const filteredData = useMemo(() => {
    return filterInsurancePolicies(data, {
      search,
      filterType,
      filterOwner,
      filterStatus,
      owners
    });
  }, [data, search, filterType, filterOwner, filterStatus, owners]);

  // Sorted Maturity Timeline policies
  const maturityTimelinePolicies = useMemo(() => {
    return [...data]
      .map(p => normalizeInsuranceRecord(p, { owners }))
      .sort((a, b) => {
        const da = parsePolicyDate(a.maturityDate || a.endDate);
        const db = parsePolicyDate(b.maturityDate || b.endDate);
        if (!da && !db) return 0;
        if (!da) return 1;
        if (!db) return -1;
        return da.getTime() - db.getTime();
      });
  }, [data, owners]);

  // Hover & Scrolling Popover Handlers
  const handleCalendarMonthHover = (e, monthName, emiItems) => {
    if (popoverTimeoutRef.current) clearTimeout(popoverTimeoutRef.current);

    const rect = e.currentTarget.getBoundingClientRect();
    const popupWidth = 310;
    const popupHeight = 250;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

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

  return (
    <div className="w-full text-[#191c1a] antialiased max-w-full overflow-hidden">
      <div className="w-full py-2">

        {/* Page Header */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Insurance</h1>
            <p className="text-sm text-[#404944] mt-1">
              Track policy coverage, premium schedules, maturity values, and family protection adequacy.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto pb-1 max-w-full">
            {data.length > 0 && (
              <button 
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-rose-200 bg-rose-50/90 text-rose-700 hover:bg-rose-100 hover:border-rose-300 rounded-xl font-semibold text-xs cursor-pointer transition-all shadow-2xs whitespace-nowrap shrink-0"
                title="Delete all insurance policies"
              >
                <span className="material-symbols-outlined text-[17px]">delete_sweep</span>
                <span>Delete All</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => downloadImportTemplate('insurance')}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="Download spreadsheet template for Insurance"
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
              type="button"
              onClick={() => {
                setEditing(null);
                setForm(defaultForm);
                setShowModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-xl font-bold text-xs transition-all hover:bg-[#004532] shadow-xs hover:shadow active:scale-95 cursor-pointer border-none whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Add Policy</span>
            </button>
          </div>
        </header>

        {/* 5-KPI Metric Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 mb-8">
          
          {/* KPI 1: TOTAL SUM ASSURED */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px] group">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">TOTAL SUM ASSURED</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#002d1f] tracking-tight group-hover:scale-105 transition-transform duration-200 origin-left">
                {formatINR(summaryMetrics.totalSumAssured, true)}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">Combined Family Protection</p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#002d1f]" style={{ width: summaryMetrics.totalSumAssured > 0 ? '100%' : '0%' }}></div>
            </div>
          </div>

          {/* KPI 2: ANNUAL PREMIUM OUTFLOW */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px] group">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">ANNUAL PREMIUM OUTFLOW</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight group-hover:scale-105 transition-transform duration-200 origin-left">
                {formatINR(summaryMetrics.annualPremium, true)}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">
                Equiv. {formatINR(summaryMetrics.monthlyPremium)} / mo
              </p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#1b6b51]" style={{ width: summaryMetrics.annualPremium > 0 ? '100%' : '0%' }}></div>
            </div>
          </div>

          {/* KPI 3: TOTAL MATURITY VALUE */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px] group">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">TOTAL MATURITY VALUE</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#1b6b51] tracking-tight group-hover:scale-105 transition-transform duration-200 origin-left">
                {formatINR(summaryMetrics.totalMaturityValue, true)}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">Expected Endowment &amp; ULIP Proceeds</p>
            </div>
            <div className="mt-4 flex items-center gap-1 text-[10px] font-bold text-[#1b6b51]">
              <span className="material-symbols-outlined text-[14px]">trending_up</span>
              <span>Guaranteed &amp; Fund Payouts</span>
            </div>
          </div>

          {/* KPI 4: COVERAGE ADEQUACY SCORE */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px] group">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">TERM COVERAGE ADEQUACY</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#002d1f] tracking-tight group-hover:scale-105 transition-transform duration-200 origin-left">
                {summaryMetrics.coverageAdequacy}%
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">Pure Term vs 10× Income Benchmark</p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#1b6b51]" style={{ width: `${summaryMetrics.coverageAdequacy}%` }}></div>
            </div>
          </div>

          {/* KPI 5: POLICIES EXPIRING SOON */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px] group">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">POLICIES EXPIRING SOON</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#725c00] tracking-tight group-hover:scale-105 transition-transform duration-200 origin-left">
                {summaryMetrics.expiringSoonCount} {summaryMetrics.expiringSoonCount === 1 ? 'Policy' : 'Policies'}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">Expiring in Next 90 Days</p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-amber-500" style={{ width: summaryMetrics.expiringSoonCount > 0 ? '100%' : '0%' }}></div>
            </div>
          </div>

        </div>

        {/* AI INSURANCE INTELLIGENCE HUB */}
        <div className="bg-[#002d1f] text-white rounded-xl p-6 shadow-md mb-8 border border-[#004532]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-[#b3efd4]/20 pb-3">
            <div className="flex items-center gap-3 text-[#b3efd4]">
              <span className="material-symbols-outlined">psychology</span>
              <h3 className="text-xs font-black uppercase tracking-wider">AI Insurance &amp; Family Protection Intelligence Hub</h3>
            </div>
            <div className="flex items-center gap-2 bg-[#004532] px-3 py-1 rounded-full border border-[#b3efd4]/30 w-fit">
              <span className="material-symbols-outlined text-xs text-[#b3efd4]">verified_user</span>
              <span className="text-[11px] font-bold text-[#b3efd4] tracking-wide">
                Term Adequacy: {summaryMetrics.coverageAdequacy}% • Health Status: {summaryMetrics.healthStatus}
              </span>
            </div>
          </div>

          <ul className="space-y-4">
            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">shield</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Life Protection Benchmark:</strong> Pure Term Life cover is <strong>{formatINR(summaryMetrics.currentTermCover, true)}</strong>. Recommended 10× annual family income (based on {formatINR(annualFamilyIncome, true)} annual income) is <strong>{formatINR(summaryMetrics.recommendedTermCover, true)}</strong>. {summaryMetrics.protectionGap > 0 ? `Identified protection gap of ${formatINR(summaryMetrics.protectionGap, true)}.` : 'Family is fully protected against income replacement benchmark.'}
              </p>
            </li>

            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">receipt_long</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Tax Insights:</strong> {isUS ? 'Potential tax deductions may apply. Health insurance premiums may qualify for pre-tax deduction under Section 125 / HSA / FSA, and life insurance death benefits are generally received income tax-free under US Code § 101(a).' : 'Potential deductions may apply depending on policy eligibility. Term Life & eligible ULIP premiums qualify under Section 80C (up to ₹1.50 L/yr), and Health Insurance premiums qualify under Section 80D (up to ₹75,000/yr for self, family & parents).'}
              </p>
            </li>
          </ul>
        </div>

        {/* Main Content Layout (Bento Grid: 1.618fr : 1fr) */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.618fr_1fr] gap-6 mb-8 min-w-0 w-full overflow-hidden">
          
          {/* LEFT COLUMN — Insurance Allocation, Holdings Directory, Premium Calendar & Coverage Adequacy */}
          <div className="space-y-6 min-w-0">
            
            {/* Card 1: Insurance Allocation */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm hover:shadow-md transition-all duration-300 space-y-4">
              <div className="flex items-center justify-between border-b border-[#e1e3e0] pb-3">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#002d1f] text-xl">pie_chart</span>
                    Insurance Allocation
                  </h3>
                  <p className="text-xs text-[#5c6460] m-0 mt-0.5 font-medium">Category breakdown of active sum assured.</p>
                </div>
                <span className="px-2.5 py-1 bg-[#002d1f]/10 text-[#002d1f] rounded-full text-xs font-bold">
                  {donutSlices.length} Categories
                </span>
              </div>

              {donutSlices.length > 0 ? (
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
                      <span className="text-[10px] font-extrabold text-[#5c6460] uppercase tracking-wider">Total Cover</span>
                      <span className="text-sm font-black text-[#002d1f]">{formatINR(summaryMetrics.totalSumAssured, true)}</span>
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
                          <span className="font-black text-[#002d1f] block text-xs">{formatINR(slice.val, true)}</span>
                          <span className="text-[10px] font-bold text-[#5c6460]">{slice.pct}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center text-[#5c6460] italic text-xs">
                  No active insurance policies to display in allocation chart.
                </div>
              )}
            </div>

            {/* Card 2: POLICY HOLDINGS DIRECTORY */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm hover:shadow-md transition-all duration-300 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#e1e3e0]">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#002d1f] text-xl">folder_shared</span>
                    Policy Holdings Directory
                  </h3>
                  <p className="text-xs text-[#5c6460] m-0 mt-0.5 font-medium">Detailed active insurance policies, premiums, and maturity schedules.</p>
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
                    {ALL_INSURANCE_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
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
                    className="bg-[#f8faf6] border border-[#bec9c2] px-2 py-1 rounded-lg text-[11px] font-bold outline-none text-[#191c1a] hover:bg-[#f0f3ef] transition-colors cursor-pointer w-22 sm:w-24 truncate"
                  >
                    <option value="ALL">All Status</option>
                    <option value="ACTIVE">Active</option>
                    <option value="RENEWABLE">Renewable</option>
                    <option value="EXPIRING_SOON">Expiring Soon</option>
                    <option value="LAPSED">Lapsed</option>
                    <option value="MATURED">Matured</option>
                    <option value="CLOSED">Closed</option>
                  </select>
                </div>
              </div>

              {/* Table Container */}
              <div className="w-full overflow-x-auto overflow-y-auto max-h-[380px] rounded-xl border border-[#e1e3e0] custom-scrollbar min-w-0">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-[#f8faf6] shadow-xs">
                    <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#5c6460] font-extrabold uppercase text-[10px] tracking-wider">
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[22%]">Policy Name &amp; Insurer</th>
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[13%]">Policy Type</th>
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[13%]">Owner</th>
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[13%]">Sum Assured</th>
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[13%]">Premium &amp; Freq</th>
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[12%]">Next Due</th>
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[11%]">Maturity Date &amp; Value</th>
                      <th className="py-3 px-3.5 bg-[#f8faf6] w-[7%]">Status</th>
                      <th className="py-3 px-3.5 text-right bg-[#f8faf6] w-[5%]">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f3ef] bg-white">
                    {filteredData.map(item => {
                      const typeInfo = TYPE_COLORS[item.policyType] || TYPE_COLORS['Others'];
                      const isLapsed = item.status === 'LAPSED';
                      const isMatured = item.status === 'MATURED';
                      const isExpiring = item.status === 'EXPIRING_SOON';

                      return (
                        <tr 
                          key={item.id} 
                          className="hover:bg-[#f8faf6]/90 transition-all duration-200 cursor-pointer group"
                          onClick={() => openEditForm(item)}
                        >
                          <td className="py-3.5 px-3.5">
                            <div className="font-extrabold text-[#191c1a] text-xs leading-snug group-hover:text-[#002d1f] transition-colors truncate max-w-[180px]">
                              {item.policyName || item.policy_name || item.name || 'Insurance Policy'}
                            </div>
                            <div className="text-[11px] text-[#5c6460] font-medium mt-0.5 truncate max-w-[180px]">
                              {item.insurer}
                            </div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide border ${typeInfo.bg} ${typeInfo.text} ${typeInfo.border} inline-block`}>
                              {item.policyType}
                            </span>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <div className="flex items-center gap-2">
                              <img src={getOwnerAvatar(item.ownerName)} alt={item.ownerName} referrerPolicy="no-referrer" className="w-5 h-5 rounded-full object-cover shadow-xs border border-white" />
                              <span className="font-semibold text-[#191c1a] text-xs truncate max-w-[90px]">{item.ownerName}</span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <div className="font-black text-[#002d1f] text-xs">{formatINR(item.sumAssured, true)}</div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <div className="font-bold text-[#191c1a] text-xs">{formatINR(item.premiumAmount)}</div>
                            <div className="text-[10px] text-[#5c6460] font-medium mt-0.5">{item.premiumFrequency || 'Annual'}</div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <div className="font-bold text-[#002d1f] text-xs">{item.nextDueDate || 'Renewable'}</div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <div className="font-bold text-[#1b6b51] text-xs">{item.maturityValue > 0 ? formatINR(item.maturityValue, true) : 'Pure Cover'}</div>
                            <div className="text-[10px] text-[#5c6460] font-medium mt-0.5">{item.maturityDate || 'Renewable'}</div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                              isLapsed ? 'bg-red-100 text-red-700' :
                              isMatured ? 'bg-gray-100 text-gray-700' :
                              isExpiring ? 'bg-amber-100 text-amber-800' :
                              item.status === 'RENEWABLE' ? 'bg-sky-100 text-sky-800' :
                              'bg-[#1b6b51]/15 text-[#1b6b51]'
                            }`}>
                              {item.status}
                            </span>
                          </td>

                          <td className="py-3.5 px-3.5 text-right" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditForm(item);
                                }}
                                className="p-1 text-[#5c6460] hover:text-[#002d1f] hover:bg-[#e8ece7] rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
                                title="Edit Policy"
                              >
                                <span className="material-symbols-outlined text-[16px]">edit</span>
                              </button>

                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteId(item.id);
                                }}
                                className="p-1 text-[#5c6460] hover:text-[#ba1a1a] hover:bg-red-50 rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
                                title="Delete Policy"
                              >
                                <span className="material-symbols-outlined text-[16px]">delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredData.length === 0 && (
                      <tr>
                        <td colSpan="9" className="text-center py-10 text-gray-400 italic text-xs bg-[#f8faf6]/50">
                          {data.length === 0 ? 'No insurance policies recorded yet. Add a policy or import your insurance portfolio.' : 'No insurance policies match the active filter criteria.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Card 3: PREMIUM PAYMENT CALENDAR */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#002d1f] text-xl">event</span>
                    Premium Payment Calendar
                  </h3>
                  <p className="text-xs text-[#5c6460] m-0 mt-0.5 font-medium">
                    Horizontal 12-month schedule showing recurring premium outflows. Hover over any month to inspect due policies.
                  </p>
                </div>
                <span className="px-2.5 py-1 bg-[#002d1f]/10 text-[#002d1f] rounded-full text-xs font-bold">
                  Annual Outflow: {formatINR(summaryMetrics.annualPremium, true)}
                </span>
              </div>

              <div className="overflow-x-auto custom-scrollbar pb-2 w-full min-w-0" ref={calendarContainerRef}>
                <div className="flex items-center gap-2 min-w-[680px]">
                  {premiumCalendarData.calendar.map((mObj) => {
                    const duePolicies = mObj.policies;
                    const totalMonthPremium = mObj.totalAmount;

                    return (
                      <div 
                        key={mObj.monthName}
                        onMouseEnter={(e) => handleCalendarMonthHover(e, mObj.monthName, duePolicies)}
                        onMouseLeave={handleCalendarMonthLeave}
                        className="flex-1 min-w-[54px] bg-[#f8faf6] border border-[#e1e3e0] rounded-xl p-2.5 hover:border-[#002d1f] hover:shadow-md transition-all cursor-pointer flex flex-col justify-between min-h-[88px] group relative"
                      >
                        <div className="pb-1 border-b border-[#e1e3e0]/60 flex justify-between items-center">
                          <span className="font-extrabold text-xs text-[#002d1f]">{mObj.monthName}</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            {duePolicies.length}
                          </span>
                        </div>

                        <div className="mt-2 space-y-1">
                          <p className="text-[11px] font-black text-[#191c1a] m-0">{formatINR(totalMonthPremium, true)}</p>
                          
                          {/* Color-coded policy dots */}
                          <div className="flex items-center gap-1 pt-0.5 flex-wrap">
                            {duePolicies.map((p, pidx) => (
                              <span 
                                key={pidx} 
                                className="w-2 h-2 rounded-full transition-transform group-hover:scale-110" 
                                style={{ backgroundColor: TYPE_COLORS[p.type]?.dot || '#10b981' }}
                                title={`${p.name} - ${formatINR(p.amount)}`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Policy Category Color Legend */}
              <div className="flex items-center gap-4 flex-wrap pt-2 border-t border-[#f0f3ef] text-[10px] text-[#5c6460] font-semibold">
                <span className="font-extrabold text-[#002d1f]">Policy Categories:</span>
                {Object.entries(TYPE_COLORS).map(([type, cfg]) => (
                  <div key={type} className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cfg.dot }}></span>
                    <span>{type}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 4: Coverage Adequacy & Protection Breakdown */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex justify-between items-center border-b border-[#e1e3e0] pb-3">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#002d1f] text-xl">speed</span>
                    Coverage Adequacy &amp; Protection Breakdown
                  </h3>
                  <p className="text-xs text-[#5c6460] m-0 mt-0.5 font-medium">Pure Term Life coverage adequacy vs 10× Income benchmark and pure protection share.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
                {/* 10x Income Term Life Benchmark Box */}
                <div className="bg-[#f8faf6] border border-[#e1e3e0] p-4 rounded-xl space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#002d1f] m-0">10× Income Term Life Benchmark</p>
                  <div className="flex items-baseline justify-between pt-1">
                    <span className="text-xs text-[#5c6460] font-semibold">Current Term Cover:</span>
                    <span className="text-sm font-black text-[#002d1f]">{formatINR(summaryMetrics.currentTermCover, true)}</span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[#5c6460] font-semibold">Recommended Target (10×):</span>
                    <span className="text-sm font-black text-[#1b6b51]">{formatINR(summaryMetrics.recommendedTermCover, true)}</span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[#5c6460] font-semibold">Adequacy Score:</span>
                    <span className="text-sm font-black text-[#1b6b51]">{summaryMetrics.coverageAdequacy}%</span>
                  </div>
                  <div className="h-2 w-full bg-[#e1e3e0] rounded-full overflow-hidden mt-1">
                    <div className="h-full bg-[#1b6b51]" style={{ width: `${summaryMetrics.coverageAdequacy}%` }}></div>
                  </div>
                </div>

                {/* Pure Non-Investment Protection Stat */}
                <div className="bg-[#f8faf6] border border-[#e1e3e0] p-4 rounded-xl space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#002d1f] m-0">Pure Protection Breakdown</p>
                  <div className="flex items-baseline justify-between pt-1">
                    <span className="text-xs text-[#5c6460] font-semibold">Pure Protection Total:</span>
                    <span className="text-sm font-black text-[#002d1f]">{formatINR(summaryMetrics.pureProtectionTotal, true)}</span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[#5c6460] font-semibold">% of Total Cover:</span>
                    <span className="text-sm font-black text-[#1b6b51]">{summaryMetrics.pureProtectionPercentage}%</span>
                  </div>
                  <p className="text-[10px] text-[#5c6460] m-0 pt-1">
                    Includes Term Life, Health, Critical Illness, and Vehicle policies (excluding Endowment &amp; ULIP).
                  </p>
                </div>
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN — Insurance Health Analysis, Family Coverage Map, Future Maturity Projections & Policy Maturity Timeline */}
          <div className="space-y-6">
            
            {/* Card 1: Insurance Health Analysis */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex justify-between items-center border-b border-[#e1e3e0] pb-3">
                <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#002d1f] text-xl">analytics</span>
                  Insurance Health Analysis
                </h3>
                <span className={`px-2.5 py-0.5 rounded text-[10px] font-black uppercase ${summaryMetrics.healthAnalysis.badgeClass}`}>
                  {summaryMetrics.healthAnalysis.status}
                </span>
              </div>

              <div className="space-y-4 text-xs">
                {/* Term Life Adequacy */}
                <div className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span className="text-[#5c6460]">Term Life Adequacy Score:</span>
                    <span className="font-bold text-[#002d1f]">{summaryMetrics.coverageAdequacy}%</span>
                  </div>
                  <div className="h-2 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                    <div className="h-full bg-[#1b6b51] rounded-full transition-all duration-500" style={{ width: `${summaryMetrics.coverageAdequacy}%` }}></div>
                  </div>
                </div>

                {/* Premium-to-Income Ratio */}
                <div className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span className="text-[#5c6460]">Premium-to-Income Ratio (Target &lt;15%):</span>
                    <span className="font-bold text-[#1b6b51]">{summaryMetrics.premiumToIncomeRatio}%</span>
                  </div>
                  <div className="h-2 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                    <div className="h-full bg-[#1b6b51] rounded-full transition-all duration-500" style={{ width: `${Math.min(100, summaryMetrics.premiumToIncomeRatio * 5)}%` }}></div>
                  </div>
                </div>

                {/* Health Protection Score */}
                <div className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span className="text-[#5c6460]">Health &amp; Critical Score:</span>
                    <span className="font-bold text-[#002d1f]">{summaryMetrics.healthAnalysis.score}%</span>
                  </div>
                  <div className="h-2 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                    <div className="h-full bg-sky-600 rounded-full transition-all duration-500" style={{ width: `${summaryMetrics.healthAnalysis.score}%` }}></div>
                  </div>
                </div>

                {/* Methodology Transparency */}
                <div className="bg-[#f8faf6] p-3 rounded-xl border border-[#e1e3e0] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-[#191c1a] text-xs">Methodology</span>
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[9px] font-black uppercase">
                      Transparent Model
                    </span>
                  </div>
                  <p className="text-[10px] text-[#5c6460] m-0">
                    {summaryMetrics.healthAnalysis.methodology}
                  </p>
                </div>
              </div>
            </div>

            {/* Card 2: Family Coverage Map */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                <span className="material-symbols-outlined text-[#002d1f] text-xl">groups</span>
                Family Coverage Map
              </h3>

              <div className="space-y-3 max-h-[320px] overflow-y-auto custom-scrollbar pr-1">
                {familyCoverageMap.map(item => (
                  <div key={item.owner.id} className="space-y-2 bg-[#f8faf6] p-3.5 rounded-xl border border-[#e1e3e0]">
                    <div className="flex justify-between items-center text-xs font-semibold border-b border-[#e1e3e0]/60 pb-2">
                      <div className="flex items-center gap-2">
                        <img src={getOwnerAvatar(item.owner.name)} alt={item.owner.name} referrerPolicy="no-referrer" className="w-6 h-6 rounded-full object-cover border border-white shadow-xs" />
                        <div>
                          <span className="text-[#191c1a] font-extrabold block text-xs">{item.owner.name}</span>
                          <span className="text-[10px] text-[#5c6460] font-normal">{item.policyCount} Active Policies</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="font-black text-[#002d1f] block text-xs">{formatINR(item.totalCoverage, true)}</span>
                        <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${item.statusClass}`}>
                          {item.protectionStatus}
                        </span>
                      </div>
                    </div>

                    {/* Itemized Category Breakdown */}
                    <div className="grid grid-cols-2 gap-2 text-[10px] pt-1">
                      <div className="bg-white p-2 rounded-lg border border-[#e1e3e0] flex justify-between">
                        <span className="text-[#5c6460] font-semibold">Term Life:</span>
                        <span className="font-extrabold text-[#002d1f]">{formatINR(item.termCover, true)}</span>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-[#e1e3e0] flex justify-between">
                        <span className="text-[#5c6460] font-semibold">Health Cover:</span>
                        <span className="font-extrabold text-sky-700">{formatINR(item.healthCover, true)}</span>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-[#e1e3e0] flex justify-between">
                        <span className="text-[#5c6460] font-semibold">Critical Illness:</span>
                        <span className="font-extrabold text-rose-700">{formatINR(item.criticalCover, true)}</span>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-[#e1e3e0] flex justify-between">
                        <span className="text-[#5c6460] font-semibold">Other Cover:</span>
                        <span className="font-extrabold text-[#191c1a]">{formatINR(item.otherCover, true)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 3: Future Maturity Projections */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div>
                <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#002d1f] text-xl">savings</span>
                  Future Maturity Projections
                </h3>
                <p className="text-xs text-[#5c6460] m-0 mt-0.5 font-medium">
                  Cumulative expected investment proceeds based on policy maturity dates.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-[#f8faf6] p-3.5 rounded-xl border border-[#e1e3e0] text-center space-y-1">
                  <span className="text-[10px] font-extrabold text-[#5c6460] uppercase">5-Year</span>
                  <p className="text-base font-black text-[#1b6b51] m-0">{formatINR(discreteMaturityProjections.val5, true)}</p>
                  <span className="text-[10px] text-[#1b6b51] font-bold">Endowment Maturity</span>
                </div>

                <div className="bg-[#f8faf6] p-3.5 rounded-xl border border-[#e1e3e0] text-center space-y-1">
                  <span className="text-[10px] font-extrabold text-[#5c6460] uppercase">10-Year</span>
                  <p className="text-base font-black text-[#1b6b51] m-0">{formatINR(discreteMaturityProjections.val10, true)}</p>
                  <span className="text-[10px] text-[#1b6b51] font-bold">+ ULIP Proceeds</span>
                </div>

                <div className="bg-[#f8faf6] p-3.5 rounded-xl border border-[#e1e3e0] text-center space-y-1">
                  <span className="text-[10px] font-extrabold text-[#5c6460] uppercase">15-Year</span>
                  <p className="text-base font-black text-[#002d1f] m-0">{formatINR(discreteMaturityProjections.val15, true)}</p>
                  <span className="text-[10px] text-[#002d1f] font-bold">Cumulative Total</span>
                </div>
              </div>
            </div>

            {/* Card 4: Policy Maturity Timeline */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                <span className="material-symbols-outlined text-[#002d1f] text-xl">event_available</span>
                Policy Maturity Timeline
              </h3>

              <div className="relative pl-5 border-l-2 border-[#002d1f]/20 space-y-3 py-1 max-h-[260px] overflow-y-auto custom-scrollbar pr-1">
                {maturityTimelinePolicies.map(p => {
                  return (
                    <div key={p.id} className="relative group">
                      <div className="absolute -left-[27px] top-1 w-3.5 h-3.5 rounded-full bg-[#002d1f] border-2 border-white"></div>
                      <div className="flex justify-between items-center bg-[#f8faf6] p-2.5 rounded-xl border border-[#e1e3e0]">
                        <div className="min-w-0 pr-2">
                          <span className="text-xs font-black text-[#191c1a] truncate block">{p.policyName}</span>
                          <p className="text-[10px] text-[#5c6460] m-0 mt-0.5 truncate">{p.insurer} • {p.ownerName}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-xs font-black text-[#002d1f]">{p.maturityDate || 'Renewable'}</span>
                          <p className="text-[10px] text-[#1b6b51] font-bold m-0 mt-0.5">{p.maturityValue > 0 ? formatINR(p.maturityValue, true) : 'Pure Cover'}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

        </div>

        {/* Hover Popover with Dynamic getBoundingClientRect & Inner Scroll */}
        {activeCalendarPopup && (
          <div 
            onMouseEnter={handlePopoverMouseEnter}
            onMouseLeave={handlePopoverMouseLeave}
            className="fixed bg-white border border-[#002d1f]/20 rounded-2xl p-4 shadow-2xl z-50 text-xs space-y-3 w-80 pointer-events-auto calendar-popup-container animate-in fade-in zoom-in-95 duration-150"
            style={{ top: activeCalendarPopup.top, left: activeCalendarPopup.left }}
          >
            {/* Pointing Arrow */}
            <div 
              className={`absolute w-3 h-3 bg-white border-l border-t border-[#002d1f]/20 transform rotate-45 ${
                activeCalendarPopup.positionAbove ? '-bottom-1.5 border-l-0 border-t-0 border-r border-b' : '-top-1.5'
              }`}
              style={{ left: activeCalendarPopup.arrowLeft || 140 }}
            />

            <div className="flex items-center justify-between border-b border-[#e1e3e0] pb-2 relative z-10">
              <div>
                <h4 className="font-black text-[#002d1f] m-0 text-xs flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-sm text-[#002d1f]">event</span>
                  {activeCalendarPopup.monthName} Premium Schedule
                </h4>
                <span className="text-[10px] font-bold text-[#1b6b51]">
                  {activeCalendarPopup.emiItems.length} {activeCalendarPopup.emiItems.length === 1 ? 'Policy Due' : 'Policies Due'}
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

            {/* Smooth Inner Scroll Container */}
            <div 
              className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-1 pointer-events-auto overscroll-contain relative z-10"
              onWheel={(e) => e.stopPropagation()}
            >
              {activeCalendarPopup.emiItems.map((item, i) => {
                const typeInfo = TYPE_COLORS[item.type] || TYPE_COLORS['Others'];

                return (
                  <div key={i} className="bg-[#f8faf6] p-2.5 rounded-xl border border-[#e1e3e0] space-y-1.5 hover:border-[#002d1f]/40 transition-colors">
                    <div className="flex justify-between items-start">
                      <div className="pr-2 min-w-0">
                        <p className="font-extrabold text-[#191c1a] m-0 text-xs truncate max-w-[160px]">{item.name}</p>
                        <p className="text-[10px] text-[#5c6460] font-medium m-0 mt-0.5">{item.insurer}</p>
                      </div>
                      <span className="font-black text-[#002d1f] text-xs shrink-0">{formatINR(item.amount)}</span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-[#e1e3e0]/60 text-[10px]">
                      <div className="flex items-center gap-1.5">
                        <img src={getOwnerAvatar(item.ownerName)} alt={item.ownerName} referrerPolicy="no-referrer" className="w-4 h-4 rounded-full object-cover border border-white" />
                        <span className="font-semibold text-[#191c1a]">{item.ownerName}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${typeInfo.bg} ${typeInfo.text}`}>
                          {item.type}
                        </span>
                        <span className="font-bold text-[#002d1f]">Due: {item.dueDate || 'Renewable'}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
              {activeCalendarPopup.emiItems.length === 0 && (
                <div className="py-6 text-center text-gray-400 italic text-xs">
                  No premium payments due in {activeCalendarPopup.monthName}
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
                    {editing ? 'Edit Insurance Policy' : 'Add Insurance Policy'}
                  </h2>
                  <p className="asset-drawer-subtitle text-xs text-[#404944] m-0 mt-1">
                    Record sum assured, premium schedule, insurer details, and maturity benefits.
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
                <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Policy Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Pure Term Plan — 1 Cr"
                  value={form.name}
                  onChange={e => handleInputChange('name', e.target.value)}
                  className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Insurer Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. LIC of India"
                    value={form.insurer}
                    onChange={e => handleInputChange('insurer', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Policy Type</label>
                  <select
                    value={form.type}
                    onChange={e => handleInputChange('type', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  >
                    {ALL_INSURANCE_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Policy Owner / Insured</label>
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
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Premium Frequency</label>
                  <select
                    value={form.premiumFreq}
                    onChange={e => handleInputChange('premiumFreq', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  >
                    <option value="Annual">Annual</option>
                    <option value="Half-Yearly">Half-Yearly</option>
                    <option value="Quarterly">Quarterly</option>
                    <option value="Monthly">Monthly</option>
                    <option value="Single">Single</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Sum Assured ({currencySymbol}) *</label>
                  <input
                    type="text"
                    placeholder={isUS ? "e.g. 1,000,000" : "e.g. 1,00,00,000"}
                    value={form.sumAssured}
                    onChange={e => handleInputChange('sumAssured', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Premium Amount ({currencySymbol}) *</label>
                  <input
                    type="text"
                    placeholder={isUS ? "e.g. 1,800" : "e.g. 18,000"}
                    value={form.premium}
                    onChange={e => handleInputChange('premium', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Start Date</label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={e => handleInputChange('startDate', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Maturity Date</label>
                  <input
                    type="text"
                    placeholder="e.g. 2040-01-01 or Renewable"
                    value={form.endDate}
                    onChange={e => handleInputChange('endDate', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Maturity Value ({currencySymbol})</label>
                  <input
                    type="text"
                    placeholder={isUS ? "e.g. 320,000" : "e.g. 32,00,000"}
                    value={form.maturityValue}
                    onChange={e => handleInputChange('maturityValue', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Nominee</label>
                  <input
                    type="text"
                    placeholder="e.g. Sarah M"
                    value={form.nominee}
                    onChange={e => handleInputChange('nominee', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Policy Status</label>
                <select
                  value={form.status}
                  onChange={e => handleInputChange('status', e.target.value)}
                  className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                >
                  <option value="Active">Active</option>
                  <option value="Renewable">Renewable</option>
                  <option value="Lapsed">Lapsed</option>
                  <option value="Matured">Matured</option>
                  <option value="Closed">Closed</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Notes</label>
                <input
                  type="text"
                  placeholder="e.g. Pure term protection cover"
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
                  Save Policy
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
              Are you sure you want to delete this Insurance Policy record? This action cannot be undone.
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
              <h3 className="text-lg font-extrabold text-[#191c1a]">Delete All Insurance Policies</h3>
            </div>
            <p className="text-xs text-[#404944]">
              Are you sure you want to permanently delete all <strong>{data.length}</strong> insurance policy records? This will clear all protection coverages. This action cannot be undone.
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
        pageName="Insurance Policies"
        assetLabel="Insurance Policies"
        assetType="insurance"
        fileName={pendingImport?.fileName}
        existingCount={pendingImport?.existingCount || 0}
        importedItems={pendingImport?.importedItems || []}
        owners={owners}
      />

    </div>
  );
}
