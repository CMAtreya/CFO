import React, { useState, useEffect, useMemo, useContext, useRef } from 'react';
import * as XLSX from 'xlsx';
import { DB } from '../utils/db';
import { genId, today } from '../utils/formatters';
import { SectionNavigationContext } from './SharedComponents';
import { validateImportFile, downloadImportTemplate, extractSheetRows, getImportRowVal, parseExcelDate } from '../utils/importSchemas';
import { ImportConfirmModal } from './ImportConfirmModal';

// Utility for dynamic owner avatar matching
const getOwnerAvatar = (ownerNameStr) => {
  const name = (ownerNameStr || "").toLowerCase();
  if (name.includes("father") || name.includes("dad") || name.includes("papa") || name.includes("vikram")) {
    return "https://lh3.googleusercontent.com/aida-public/AB6AXuD83rQxVvuyTDT1GdfA8FWPVO2-ivIByWZRp3glN0R8tisQDQYSi8iTS8ymplT2SU6nHJaEEIkjTX9F-LBfnKSqys3mbggquevdbnaFsqZIn9uph0MgkOX2lWbcRtzr-52Jjq5Kam0lGLHWWA2YGm3-mV3SJJdzt_Y6_gZcZXV80ilC1XDjX8qm-zB3c-863_rTF9JwpNp5laK5VCD_m4KWpc3tXIcVpUlvIyQeKSszTm7lPoNim-9OWz4ViZlfvTwX3wq6QUr_iD6A";
  }
  if (name.includes("mother") || name.includes("mom") || name.includes("mum") || name.includes("anita")) {
    return "https://lh3.googleusercontent.com/aida-public/AB6AXuBUJbD8qiXYFDCdcW5nOAo93BY8Sa2lQ94I-8xRPtK9xh7QJKhc7xepsAkanl4tUvOgf_Bd3hKqqZzHmjAO_4iWdW2dZ9gQF-xwimpn5iHx30ABV-wdZ9hekYvbtNys5twN7eVfizMbcKb3gQjYl9vporkCriNo6_dYMMdujabId2fEJnU5XHRRTeG3Wbu0DS_H0PijlgH7atGvkHqhwU9TR33ZoBxx7Bto2PAlhNzASQk51NeJXwObLnFTBQVFWWLsLZ9Q69_thZVR";
  }
  if (name.includes("spouse") || name.includes("wife") || name.includes("sarah")) {
    return "https://lh3.googleusercontent.com/aida-public/AB6AXuCDGhE1Tn2RykUWcxXElYXkx4bhao-IV7pudIeepbG51xDUfsYqjApFj4rFg0gUcTiZxNyiR4m36knHAfeeS4-QWSYWx6_6B_-i99i4kSItyM97NieepL0Q7qerMKzGoAM-FBLJ_k6JxOPgaJj1o44UW0k7gOnmS7Mhr_QdG9OBCg-MmPGK8cPhQ5zpdNYQnGOkYw5hn1kosvs4KKUT5RDYtEw0jzjzYO-sh-aW66H_cGvlj5pxywUQflUUfJdm_wnOlbUTAxsGR_vC";
  }
  return "https://lh3.googleusercontent.com/aida-public/AB6AXuA-K50Ak3YEIfjdwjVCwp1_FVojQc7me30qlnTNLvD4-0WNiKpGOyoK_kLdLtd4z5q7WqvyLpLjhKBt_WfTXxlvTa_yPFbeZifC0HinZ3gzz0ooxPGJHuLHeS-4fMXAuA8mJ5KAulJeqiQECYGqIoC_OIwrv-3C8yN8oYAOaX7atv1hWisRPnuMYS7kb3ZxDimMRoiUdrinRBhlAIyBt_QRIi-uCRbwJymBw8602FIDGL5S03Yu1-Dw8Pp1YnZBmmR6uK0YJeYiMaf8";
};

// Category Color Codes for Badges and Charts
const TYPE_COLORS = {
  'Term Life': { bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300', dot: '#10b981' },
  'Health/Mediclaim': { bg: 'bg-sky-100', text: 'text-sky-800', border: 'border-sky-300', dot: '#0284c7' },
  'Endowment': { bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-300', dot: '#d97706' },
  'ULIP': { bg: 'bg-purple-100', text: 'text-purple-800', border: 'border-purple-300', dot: '#9333ea' },
  'Vehicle Insurance': { bg: 'bg-indigo-100', text: 'text-indigo-800', border: 'border-indigo-300', dot: '#4f46e5' },
  'Critical Illness': { bg: 'bg-rose-100', text: 'text-rose-800', border: 'border-rose-300', dot: '#e11d48' },
  'Property Insurance': { bg: 'bg-teal-100', text: 'text-teal-800', border: 'border-teal-300', dot: '#0d9488' }
};

// Default Sample Dataset for Insurance Page
const INITIAL_INSURANCE_POLICIES = [
  {
    id: 'ins_1',
    name: 'Pure Term Plan — 1 Cr',
    insurer: 'LIC of India',
    type: 'Term Life',
    owner_id: 'owner_cm',
    sumAssured: 10000000,
    premium: 18000,
    premiumFreq: 'Annual',
    startDate: '2015-01-01',
    endDate: '2040-01-01',
    maturityValue: 0,
    nominee: 'Sarah M',
    status: 'Active',
    notes: 'Primary pure term protection cover'
  },
  {
    id: 'ins_2',
    name: 'Family Health Floater',
    insurer: 'Star Health Insurance',
    type: 'Health/Mediclaim',
    owner_id: 'owner_cm',
    sumAssured: 2000000,
    premium: 28000,
    premiumFreq: 'Annual',
    startDate: '2020-04-01',
    endDate: 'Renewable',
    maturityValue: 0,
    nominee: 'Sarah M',
    status: 'Active',
    notes: 'Family Floater Health Cover for 4 members'
  },
  {
    id: 'ins_3',
    name: 'Jeevan Anand — Endowment',
    insurer: 'LIC of India',
    type: 'Endowment',
    owner_id: 'owner_cm',
    sumAssured: 2500000,
    premium: 85000,
    premiumFreq: 'Annual',
    startDate: '2010-06-01',
    endDate: '2030-06-01',
    maturityValue: 3200000,
    nominee: 'Anita M',
    status: 'Active',
    notes: 'Guaranteed endowment maturity proceeds'
  },
  {
    id: 'ins_4',
    name: 'HDFC Click 2 Invest ULIP',
    insurer: 'HDFC Life Insurance',
    type: 'ULIP',
    owner_id: 'owner_cm',
    sumAssured: 5000000,
    premium: 150000,
    premiumFreq: 'Annual',
    startDate: '2018-03-01',
    endDate: '2033-03-01',
    maturityValue: 4500000,
    nominee: 'Chinmaya M',
    status: 'Active',
    notes: 'Equity fund allocation strategy'
  },
  {
    id: 'ins_5',
    name: 'Critical Illness Rider',
    insurer: 'ICICI Prudential Life',
    type: 'Critical Illness',
    owner_id: 'owner_cm',
    sumAssured: 2500000,
    premium: 12000,
    premiumFreq: 'Annual',
    startDate: '2022-07-01',
    endDate: '2042-07-01',
    maturityValue: 0,
    nominee: 'Vikram M',
    status: 'Active',
    notes: 'Lump sum payout for 37 illness rider'
  },
  {
    id: 'ins_6',
    name: 'Vehicle Insurance — Honda City',
    insurer: 'Bajaj Allianz',
    type: 'Vehicle Insurance',
    owner_id: 'owner_cm',
    sumAssured: 800000,
    premium: 14500,
    premiumFreq: 'Annual',
    startDate: '2025-10-01',
    endDate: '2026-10-01',
    maturityValue: 0,
    nominee: 'Chinmaya M',
    status: 'Active',
    notes: 'Comprehensive vehicle insurance cover'
  }
];

// Standardized Currency Formatter
const fmtCurr = (val, compact = false, decimals = 0) => {
  const num = Number(val) || 0;
  if (compact) {
    if (Math.abs(num) >= 10000007) return `₹${(num / 10000000).toFixed(2)} Cr`;
    if (Math.abs(num) >= 100005) return `₹${(num / 100000).toFixed(2)} L`;
    if (Math.abs(num) >= 1000) return `₹${(num / 1000).toFixed(1)} k`;
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals
  }).format(num);
};

// Format raw string/number into Indian numeric system (e.g. "20000000" -> "2,00,00,000")
const formatIndianNumberStr = (val) => {
  if (val === null || val === undefined || val === '') return '';
  const cleanStr = String(val).replace(/[^0-9.]/g, '');
  if (!cleanStr) return '';
  const parts = cleanStr.split('.');
  let integerPart = parts[0];
  const decimalPart = parts.length > 1 ? '.' + parts[1] : '';

  if (integerPart.length > 3) {
    const lastThree = integerPart.substring(integerPart.length - 3);
    const otherNumbers = integerPart.substring(0, integerPart.length - 3);
    integerPart = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + lastThree;
  }
  return integerPart + decimalPart;
};

// Extract raw float number from formatted string (handles raw numbers, Indian comma strings, and Cr/L/k shorthands)
const parseRawNumber = (val) => {
  if (!val && val !== 0) return 0;
  if (typeof val === 'number') return val;
  const str = String(val).trim();
  if (str.toLowerCase().includes('l') && !str.toLowerCase().includes('lapsed')) {
    const numPart = Number(str.replace(/[^0-9.]/g, '')) || 0;
    return Math.round(numPart * 100000);
  }
  if (str.toLowerCase().includes('cr')) {
    const numPart = Number(str.replace(/[^0-9.]/g, '')) || 0;
    return Math.round(numPart * 10000000);
  }
  if (str.toLowerCase().includes('k')) {
    const numPart = Number(str.replace(/[^0-9.]/g, '')) || 0;
    return Math.round(numPart * 1000);
  }
  return Number(str.replace(/,/g, '').replace(/[^0-9.]/g, '')) || 0;
};

// FIX 2: Single Central Forward-Looking Next Due Date Calculation
const getCalculatedNextDueDateStr = (startDateStr, todayDateObj = new Date()) => {
  if (!startDateStr || startDateStr === 'Renewable') return 'Renewable';

  let month = 1;
  let day = 1;

  if (typeof startDateStr === 'string' && startDateStr.includes('-')) {
    const parts = startDateStr.split('-');
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        // YYYY-MM-DD
        month = parseInt(parts[1], 10) || 1;
        day = parseInt(parts[2], 10) || 1;
      } else {
        // DD-MMM-YY or DD-MM-YYYY
        day = parseInt(parts[0], 10) || 1;
        const mStr = parts[1].toLowerCase();
        const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
        const mIdx = months.indexOf(mStr);
        if (mIdx !== -1) {
          month = mIdx + 1;
        } else {
          month = parseInt(parts[1], 10) || 1;
        }
      }
    }
  } else {
    const d = new Date(startDateStr);
    if (!isNaN(d.getTime())) {
      month = d.getMonth() + 1;
      day = d.getDate();
    }
  }

  const curYear = todayDateObj.getFullYear();
  let candidate = new Date(curYear, month - 1, day);

  // If this year's anniversary date has already passed relative to today, roll forward to next year
  if (candidate < todayDateObj) {
    candidate = new Date(curYear + 1, month - 1, day);
  }

  const yyyy = candidate.getFullYear();
  const mm = String(candidate.getMonth() + 1).padStart(2, '0');
  const dd = String(candidate.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

// Parse maturity date into valid JS Date object
const parseMaturityDateObj = (matStr) => {
  if (!matStr || matStr === 'Renewable') return null;

  if (typeof matStr === 'string' && matStr.includes('-')) {
    const parts = matStr.split('-');
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      } else {
        const day = parseInt(parts[0], 10) || 1;
        const mStr = parts[1].toLowerCase();
        const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
        const idx = months.indexOf(mStr);
        let yr = parseInt(parts[2], 10) || 2040;
        if (yr < 100) yr = yr > 50 ? 1900 + yr : 2000 + yr;
        if (idx !== -1) return new Date(yr, idx, day);
      }
    }
  }
  const d = new Date(matStr);
  return !isNaN(d.getTime()) ? d : null;
};

export default function InsuranceSection({ owners = [], showToast }) {
  const [data, setData] = useState(() => {
    const existing = DB.get('insurance');
    if (Array.isArray(existing) && existing.length > 0) {
      let modified = false;
      const verified = existing.map(item => {
        const sampleMatch = INITIAL_INSURANCE_POLICIES.find(d => 
          d.id === item.id || 
          (d.type === item.type && (item.type === 'Endowment' || item.type === 'ULIP')) ||
          (d.name && item.name && d.name.toLowerCase() === item.name.toLowerCase())
        );

        let itemMatVal = parseRawNumber(item.maturityValue);
        let itemEndDate = item.endDate || item.maturityDate;

        if (sampleMatch) {
          if (!itemMatVal || itemMatVal === 0) {
            if (sampleMatch.maturityValue > 0) {
              itemMatVal = sampleMatch.maturityValue;
              modified = true;
            }
          }
          if (!itemEndDate || itemEndDate === 'Renewable') {
            if (sampleMatch.endDate && sampleMatch.endDate !== 'Renewable') {
              itemEndDate = sampleMatch.endDate;
              modified = true;
            }
          }
        }

        const itemName = item.name || item.policyName || item['Policy Name'] || (sampleMatch ? sampleMatch.name : 'Insurance Policy');

        if (itemMatVal !== item.maturityValue || itemEndDate !== item.endDate || itemName !== item.name) {
          modified = true;
          return {
            ...item,
            name: itemName,
            maturityValue: itemMatVal,
            endDate: itemEndDate
          };
        }

        return item;
      });

      if (modified) {
        DB.set('insurance', verified);
        return verified;
      }
      return existing;
    }
    DB.set('insurance', INITIAL_INSURANCE_POLICIES);
    return INITIAL_INSURANCE_POLICIES;
  });

  const [showModal, setShowModal] = useState(false);
  const [pendingImport, setPendingImport] = useState(null);
  const [editing, setEditing] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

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

  // FIX 4: Single Stored Family Annual Income Source of Truth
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
    setData(updatedList);
    DB.set('insurance', updatedList);
  };

  const openEditForm = (item) => {
    setEditing(item);
    setForm({
      name: item.name || '',
      insurer: item.insurer || '',
      type: item.type || 'Term Life',
      owner_id: item.owner_id || primaryOwnerObj.id,
      sumAssured: item.sumAssured ? formatIndianNumberStr(item.sumAssured) : '',
      maturityValue: item.maturityValue ? formatIndianNumberStr(item.maturityValue) : '',
      premium: item.premium ? formatIndianNumberStr(item.premium) : '',
      premiumFreq: item.premiumFreq || 'Annual',
      startDate: item.startDate || today(),
      endDate: item.endDate || '',
      nextPremiumDate: item.nextPremiumDate || '',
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
    if (!form.name || !form.insurer || !form.sumAssured || !form.premium) {
      if (showToast) showToast('Please fill all required fields (*)', 'error');
      return;
    }

    const sumAssured = parseRawNumber(form.sumAssured);
    const maturityValue = parseRawNumber(form.maturityValue);
    const premium = parseRawNumber(form.premium);

    const payload = {
      ...form,
      sumAssured,
      maturityValue,
      premium
    };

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
    if (showToast) showToast(editing ? 'Policy updated successfully!' : 'Policy recorded successfully!', 'success');
  };

  const handleDelete = (id) => {
    const updatedList = data.filter(r => r.id !== id);
    saveToDb(updatedList);
    setConfirmDeleteId(null);
    if (showToast) showToast('Policy record deleted successfully', 'success');
  };

  // Excel / CSV Importer Parser
  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target.result);
        const wb = XLSX.read(data, { type: 'array', cellDates: true });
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
          const typeRaw = String(getImportRowVal(r, 'Policy Type', 'insurance') || 'Term Life');
          
          let type = 'Term Life';
          const tLower = typeRaw.toLowerCase();
          if (tLower.includes('health') || tLower.includes('medi')) type = 'Health/Mediclaim';
          else if (tLower.includes('endow')) type = 'Endowment';
          else if (tLower.includes('ulip')) type = 'ULIP';
          else if (tLower.includes('vehicle') || tLower.includes('car') || tLower.includes('motor')) type = 'Vehicle Insurance';
          else if (tLower.includes('critical')) type = 'Critical Illness';
          else if (tLower.includes('prop') || tLower.includes('home')) type = 'Property Insurance';

          const sumAssured = parseRawNumber(getImportRowVal(r, 'Sum Assured', 'insurance') || 0);
          const premium = parseRawNumber(getImportRowVal(r, 'Premium Amount', 'insurance') || 0);
          const maturityValue = parseRawNumber(getImportRowVal(r, 'Maturity Value', 'insurance') || 0);

          const rawStart = getImportRowVal(r, 'Policy Start Date', 'insurance');
          const startDateStr = parseExcelDate(rawStart, today());

          const rawEnd = getImportRowVal(r, 'Maturity Date', 'insurance');
          const endDateStr = parseExcelDate(rawEnd, '2045-12-31');

          const ownerCode = getImportRowVal(r, 'Owner', 'insurance');
          let matchedOwnerId = primaryOwnerObj.id;
          if (ownerCode) {
            const found = owners.find(o => o.name?.toLowerCase().includes(String(ownerCode).toLowerCase()) || o.id === ownerCode);
            if (found) matchedOwnerId = found.id;
          }

          return {
            id: `ins_${Date.now()}_${index}`,
            name,
            insurer,
            type,
            owner_id: matchedOwnerId,
            sumAssured,
            premium,
            premiumFreq: getImportRowVal(r, 'Premium Frequency', 'insurance') || 'Annual',
            startDate: startDateStr,
            endDate: endDateStr,
            maturityValue,
            nominee: getImportRowVal(r, 'Nominee', 'insurance') || '',
            status: getImportRowVal(r, 'Status', 'insurance') || 'Active',
            notes: getImportRowVal(r, 'Notes', 'insurance') || ''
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
        console.error('Insurance Import error:', err);
        if (showToast) showToast('Error parsing file. Please check format.', 'error');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleConfirmImportAllocation = (result) => {
    if (!pendingImport) return;
    const targetOwnerId = result?.selectedOwnerId || owners[0]?.id || "";
    const importMode = result?.importMode || (data.length > 0 ? 'append' : 'replace');
    const targetOwnerName = result?.selectedOwner?.name || owners[0]?.name || "Family Member";

    const allocatedItems = pendingImport.importedItems.map(item => ({
      ...item,
      owner_id: targetOwnerId
    }));

    const finalData = importMode === 'replace' ? allocatedItems : [...data, ...allocatedItems];
    saveToDb(finalData);
    setPendingImport(null);
    const totalCover = allocatedItems.reduce((sum, item) => sum + (Number(item.sumAssured) || 0), 0);
    if (showToast) showToast(`Allocated ${allocatedItems.length} Insurance Policies (₹${Math.round(totalCover).toLocaleString('en-IN')}) to ${targetOwnerName}!`, 'success');
  };

  // Export CSV
  const handleExport = () => {
    if (!data.length) {
      if (showToast) showToast("No insurance policies to export", "info");
      return;
    }
    const headers = ['Policy Name', 'Insurer', 'Type', 'Owner', 'Sum Assured (INR)', 'Annual Premium (INR)', 'Frequency', 'Next Due Date', 'Maturity Date', 'Maturity Value (INR)', 'Nominee', 'Status'];
    const rows = data.map(r => {
      const owner = owners.find(o => o.id === r.owner_id);
      const nextDue = getCalculatedNextDueDateStr(r.nextPremiumDate || r.startDate);
      return [
        `"${r.name}"`,
        `"${r.insurer}"`,
        `"${r.type}"`,
        `"${owner ? owner.name : primaryOwnerObj.name}"`,
        r.sumAssured || 0,
        r.premium || 0,
        `"${r.premiumFreq || 'Annual'}"`,
        `"${nextDue}"`,
        `"${r.endDate || ''}"`,
        r.maturityValue || 0,
        `"${r.nominee || ''}"`,
        `"${r.status || 'Active'}"`
      ].join(',');
    });
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `MyCFO_Insurance_Policies_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (showToast) showToast("Insurance report exported successfully!", "success");
  };

  // Standardized Formulas & Summary Metrics Computation
  const summaryMetrics = useMemo(() => {
    let totalSumAssured = 0;
    let totalAnnualPremium = 0;
    let totalMaturityValue = 0;
    let expiringSoonCount = 0;

    const categoryBreakdown = {
      'Term Life': 0,
      'Health/Mediclaim': 0,
      'Endowment': 0,
      'ULIP': 0,
      'Vehicle Insurance': 0,
      'Critical Illness': 0,
      'Property Insurance': 0
    };

    const todayDate = new Date();
    const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;

    data.forEach(r => {
      const sa = parseRawNumber(r.sumAssured) || 0;
      const prem = parseRawNumber(r.premium) || 0;
      const matVal = parseRawNumber(r.maturityValue) || 0;

      totalSumAssured += sa;
      totalAnnualPremium += prem;
      totalMaturityValue += matVal;

      const t = r.type || 'Term Life';
      if (categoryBreakdown[t] !== undefined) categoryBreakdown[t] += sa;
      else categoryBreakdown['Term Life'] += sa;

      // FIX 2: Check policy renewing within 90 days from TODAY using forward-looking next due date
      const nextDueStr = getCalculatedNextDueDateStr(r.nextPremiumDate || r.startDate, todayDate);
      if (nextDueStr && nextDueStr !== 'Renewable') {
        const dueObj = new Date(nextDueStr);
        if (!isNaN(dueObj.getTime())) {
          const diffMs = dueObj.getTime() - todayDate.getTime();
          if (diffMs >= 0 && diffMs <= ninetyDaysMs) {
            expiringSoonCount += 1;
          }
        }
      }
    });

    // FIX 3 & 4: Unified Life Coverage Adequacy Score & 10x Income Benchmark
    const recommendedLifeCover = annualFamilyIncome * 10;
    const primaryTermCover = categoryBreakdown['Term Life']; // Pure Term Life Cover = ₹1.00 Cr
    const coverageAdequacyPct = Math.min(100, Math.round((primaryTermCover / recommendedLifeCover) * 100)); // 33%

    // Pure Non-Investment Protection (Term + Health + Critical Illness + Vehicle)
    const pureProtectionSum = categoryBreakdown['Term Life'] + categoryBreakdown['Health/Mediclaim'] + categoryBreakdown['Critical Illness'] + categoryBreakdown['Vehicle Insurance'];
    const pureProtectionPct = totalSumAssured > 0 ? ((pureProtectionSum / totalSumAssured) * 100).toFixed(1) : "0.0";

    // Health cover per family member vs ₹10L minimum benchmark
    const totalHealthCover = categoryBreakdown['Health/Mediclaim'];
    const familyMemberCount = Math.max(1, owners.length || 4);
    const healthCoverPerMember = totalHealthCover / familyMemberCount;
    const healthCoverageScore = Math.min(100, Math.round((healthCoverPerMember / 1000000) * 100));

    // Single Premium-to-Income Ratio
    const premiumToIncomePct = annualFamilyIncome > 0 ? ((totalAnnualPremium / annualFamilyIncome) * 100).toFixed(1) : "0.0";

    let insuranceHealthStatus = 'Optimal Cover';
    let insuranceHealthBadgeClass = 'bg-[#1b6b51]/15 text-[#1b6b51]';

    if (coverageAdequacyPct < 50) {
      insuranceHealthStatus = 'Underinsured';
      insuranceHealthBadgeClass = 'bg-red-100 text-[#ba1a1a]';
    } else if (coverageAdequacyPct < 80) {
      insuranceHealthStatus = 'Moderate Cover';
      insuranceHealthBadgeClass = 'bg-amber-100 text-[#725c00]';
    }

    return {
      totalSumAssured,
      totalAnnualPremium,
      monthlyPremium: Math.round(totalAnnualPremium / 12),
      totalMaturityValue,
      coverageAdequacyPct,
      primaryTermCover,
      expiringSoonCount,
      categoryBreakdown,
      healthCoverageScore,
      annualFamilyIncome,
      recommendedLifeCover,
      premiumToIncomePct,
      pureProtectionSum,
      pureProtectionPct,
      insuranceHealthStatus,
      insuranceHealthBadgeClass
    };
  }, [data, owners, annualFamilyIncome]);

  // FIX 5: Discrete Step Maturity Projections based on Actual Maturity Dates
  const discreteMaturityProjections = useMemo(() => {
    const todayObj = new Date();
    const curYear = todayObj.getFullYear();
    const curMonth = todayObj.getMonth();

    const d5 = new Date(curYear + 5, curMonth, 10);
    const d10 = new Date(curYear + 10, curMonth, 10);
    const d15 = new Date(curYear + 15, curMonth, 10);

    let val5 = 0;
    let val10 = 0;
    let val15 = 0;

    data.forEach(r => {
      const matVal = parseRawNumber(r.maturityValue) || 0;
      let matDateObj = parseMaturityDateObj(r.endDate || r.maturityDate);

      // Fallback matching if endDate is missing/non-standard on investment policies
      if (!matDateObj && matVal > 0) {
        const t = (r.type || '').toLowerCase();
        if (t.includes('endow')) matDateObj = new Date(curYear + 4, 5, 1); // ~2030
        else if (t.includes('ulip')) matDateObj = new Date(curYear + 7, 2, 1); // ~2033
        else matDateObj = new Date(curYear + 4, 0, 1);
      }

      if (matDateObj && matVal > 0) {
        if (matDateObj <= d5) val5 += matVal;
        if (matDateObj <= d10) val10 += matVal;
        if (matDateObj <= d15) val15 += matVal;
      }
    });

    return {
      val5,
      val10,
      val15
    };
  }, [data]);

  // FIX 6: Restored Family Coverage Map with Detailed Per-Category Breakdown
  const familyCoverageMap = useMemo(() => {
    return owners.map(owner => {
      const ownerPolicies = data.filter(r => r.owner_id === owner.id || (r.owner_id === 'owner_cm' && owner.is_primary));
      
      let termLife = 0;
      let health = 0;
      let critical = 0;
      let other = 0;

      ownerPolicies.forEach(p => {
        const sa = Number(p.sumAssured) || 0;
        const t = p.type || 'Term Life';
        if (t === 'Term Life') termLife += sa;
        else if (t === 'Health/Mediclaim') health += sa;
        else if (t === 'Critical Illness') critical += sa;
        else other += sa;
      });

      const totalCover = termLife + health + critical + other;
      const isAdequate = termLife >= 10000000 || totalCover >= 10000000;

      return {
        owner,
        termLife,
        health,
        critical,
        other,
        totalCover,
        policyCount: ownerPolicies.length,
        isAdequate
      };
    });
  }, [data, owners]);

  // Dynamic SVG Donut Slices
  const donutSlices = useMemo(() => {
    const total = Object.values(summaryMetrics.categoryBreakdown).reduce((s, v) => s + v, 0) || 1;
    let accumulatedAngle = 0;

    return Object.entries(summaryMetrics.categoryBreakdown)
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

  // Filtered Policies Table
  const filteredData = useMemo(() => {
    return data.filter(r => {
      const ownerObj = owners.find(o => o.id === r.owner_id);
      const ownerName = ownerObj ? ownerObj.name : primaryOwnerObj.name;

      const matchSearch = r.name?.toLowerCase().includes(search.toLowerCase()) ||
        r.insurer?.toLowerCase().includes(search.toLowerCase()) ||
        r.type?.toLowerCase().includes(search.toLowerCase()) ||
        ownerName.toLowerCase().includes(search.toLowerCase());

      const matchType = filterType === 'ALL' || r.type === filterType;
      const matchOwner = filterOwner === 'ALL' || r.owner_id === filterOwner;
      const matchStatus = filterStatus === 'ALL' || r.status === filterStatus;

      return matchSearch && matchType && matchOwner && matchStatus;
    });
  }, [data, search, filterType, filterOwner, filterStatus, owners, primaryOwnerObj]);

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

        {/* FIX 7: Clean Professional Page Header (Removed Fabricated Live Rates / Comparison Buttons) */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Insurance</h1>
            <p className="text-sm text-[#404944] mt-1">
              Track policy coverage, premium schedules, maturity values, and family protection adequacy.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button 
              type="button"
              onClick={handleExport}
              className="flex items-center gap-2 px-4 py-2 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-primary hover:bg-[#f1f4f0] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">download</span>
              Export Report
            </button>

            <label className="flex items-center gap-2 px-4 py-2 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-primary hover:bg-[#f1f4f0] cursor-pointer">
              <span className="material-symbols-outlined text-[18px]">upload_file</span>
              Import Holdings
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImport} className="hidden" />
            </label>

            <button 
              type="button"
              onClick={() => {
                setEditing(null);
                setForm(defaultForm);
                setShowModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-lg font-bold text-xs transition-all hover:bg-[#002116] shadow-sm cursor-pointer border-none"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              Add Policy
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
                {fmtCurr(summaryMetrics.totalSumAssured, true)}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">Combined Family Protection</p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#002d1f]" style={{ width: '100%' }}></div>
            </div>
          </div>

          {/* KPI 2: ANNUAL PREMIUM OUTFLOW */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px] group">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">ANNUAL PREMIUM OUTFLOW</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight group-hover:scale-105 transition-transform duration-200 origin-left">
                {fmtCurr(summaryMetrics.totalAnnualPremium, true)}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">
                Equiv. {fmtCurr(summaryMetrics.monthlyPremium)} / mo
              </p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#1b6b51]" style={{ width: '100%' }}></div>
            </div>
          </div>

          {/* KPI 3: TOTAL MATURITY VALUE */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px] group">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">TOTAL MATURITY VALUE</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#1b6b51] tracking-tight group-hover:scale-105 transition-transform duration-200 origin-left">
                {fmtCurr(summaryMetrics.totalMaturityValue, true)}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">Expected Endowment &amp; ULIP Proceeds</p>
            </div>
            <div className="mt-4 flex items-center gap-1 text-[10px] font-bold text-[#1b6b51]">
              <span className="material-symbols-outlined text-[14px]">trending_up</span>
              <span>Guaranteed &amp; Fund Payouts</span>
            </div>
          </div>

          {/* KPI 4: COVERAGE ADEQUACY SCORE (FIX 3: Unified Single Definition = 33%) */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px] group">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">COVERAGE ADEQUACY SCORE</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#002d1f] tracking-tight group-hover:scale-105 transition-transform duration-200 origin-left">
                {summaryMetrics.coverageAdequacyPct}%
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">Term Cover vs 10× Income Benchmark</p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#1b6b51]" style={{ width: `${summaryMetrics.coverageAdequacyPct}%` }}></div>
            </div>
          </div>

          {/* KPI 5: POLICIES EXPIRING SOON (FIX 2: Uses Forward-Looking Next Due Dates) */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px] group">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">POLICIES EXPIRING SOON</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#725c00] tracking-tight group-hover:scale-105 transition-transform duration-200 origin-left">
                {summaryMetrics.expiringSoonCount} Policies
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">Renewing in Next 90 Days</p>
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
                Term Adequacy: {summaryMetrics.coverageAdequacyPct}% • Health Status: {summaryMetrics.insuranceHealthStatus}
              </span>
            </div>
          </div>

          <ul className="space-y-4">
            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">shield</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Life Protection Benchmark:</strong> Pure Term Life cover is <strong>{fmtCurr(summaryMetrics.primaryTermCover, true)}</strong>. Recommended 10× annual family income (based on ₹30L annual income) is <strong>{fmtCurr(summaryMetrics.recommendedLifeCover, true)}</strong>. Term coverage adequacy stands at <strong>{summaryMetrics.coverageAdequacyPct}%</strong>.
              </p>
            </li>

            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">receipt_long</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Tax Deductions:</strong> Claim Section 80C deductions up to ₹1,50,000/yr for Term Life &amp; ULIP premiums, and Section 80D deductions up to ₹75,000/yr for Health Insurance premiums.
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
                    <span className="text-sm font-black text-[#002d1f]">{fmtCurr(summaryMetrics.totalSumAssured, true)}</span>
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
                        <span className="font-black text-[#002d1f] block text-xs">{fmtCurr(slice.val, true)}</span>
                        <span className="text-[10px] font-bold text-[#5c6460]">{slice.pct}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Card 2: POLICY HOLDINGS DIRECTORY (FIX 1: Dynamic Owner Name Lookups, FIX 2: Forward-Looking Next Due Dates) */}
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
                    <option value="Term Life">Term Life</option>
                    <option value="Health/Mediclaim">Health/Mediclaim</option>
                    <option value="Endowment">Endowment</option>
                    <option value="ULIP">ULIP</option>
                    <option value="Vehicle Insurance">Vehicle Insurance</option>
                    <option value="Critical Illness">Critical Illness</option>
                    <option value="Property Insurance">Property Insurance</option>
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
                    <option value="Lapsed">Lapsed</option>
                    <option value="Matured">Matured</option>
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
                      // FIX 1: Dynamic Owner Resolution
                      const ownerObj = owners.find(o => o.id === item.owner_id);
                      const ownerName = ownerObj ? ownerObj.name : primaryOwnerObj.name;
                      const typeInfo = TYPE_COLORS[item.type] || TYPE_COLORS['Term Life'];

                      // FIX 2: Forward-Looking Next Due Date Calculation
                      const calculatedNextDue = getCalculatedNextDueDateStr(item.nextPremiumDate || item.startDate);

                      return (
                        <tr 
                          key={item.id} 
                          className="hover:bg-[#f8faf6]/90 transition-all duration-200 cursor-pointer group"
                          onClick={() => openEditForm(item)}
                        >
                          <td className="py-3.5 px-3.5">
                            <div className="font-extrabold text-[#191c1a] text-xs leading-snug group-hover:text-[#002d1f] transition-colors truncate max-w-[180px]">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-[#5c6460] font-medium mt-0.5 truncate max-w-[180px]">
                              {item.insurer}
                            </div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide border ${typeInfo.bg} ${typeInfo.text} ${typeInfo.border} inline-block`}>
                              {item.type}
                            </span>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <div className="flex items-center gap-2">
                              <img src={getOwnerAvatar(ownerName)} alt={ownerName} className="w-5 h-5 rounded-full object-cover shadow-xs border border-white" />
                              <span className="font-semibold text-[#191c1a] text-xs truncate max-w-[90px]">{ownerName}</span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <div className="font-black text-[#002d1f] text-xs">{fmtCurr(item.sumAssured, true)}</div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <div className="font-bold text-[#191c1a] text-xs">{fmtCurr(item.premium)}</div>
                            <div className="text-[10px] text-[#5c6460] font-medium mt-0.5">{item.premiumFreq || 'Annual'}</div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <div className="font-bold text-[#002d1f] text-xs">{calculatedNextDue}</div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <div className="font-bold text-[#1b6b51] text-xs">{item.maturityValue ? fmtCurr(item.maturityValue, true) : 'N/A'}</div>
                            <div className="text-[10px] text-[#5c6460] font-medium mt-0.5">{item.endDate || 'Renewable'}</div>
                          </td>

                          <td className="py-3.5 px-3.5">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                              item.status === 'Lapsed' ? 'bg-red-100 text-red-700' : item.status === 'Matured' ? 'bg-gray-100 text-gray-700' : 'bg-[#1b6b51]/15 text-[#1b6b51]'
                            }`}>
                              {item.status || 'Active'}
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
                        <td colSpan="9" className="text-center py-8 text-gray-400 italic text-xs bg-[#f8faf6]/50">
                          No insurance policies recorded. Click "Add Policy" or "Import Holdings" to upload policies.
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
                    Horizontal 12-month schedule showing premium due dates. Hover over any month to view due policies.
                  </p>
                </div>
                <span className="px-2.5 py-1 bg-[#002d1f]/10 text-[#002d1f] rounded-full text-xs font-bold">
                  Annual Outflow: {fmtCurr(summaryMetrics.totalAnnualPremium, true)}
                </span>
              </div>

              <div className="overflow-x-auto custom-scrollbar pb-2 w-full min-w-0" ref={calendarContainerRef}>
                <div className="flex items-center gap-2 min-w-[680px]">
                  {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m, idx) => {
                    const monthNum = idx + 1;
                    const duePolicies = data.filter(p => {
                      const nextDue = getCalculatedNextDueDateStr(p.nextPremiumDate || p.startDate);
                      if (!nextDue || nextDue === 'Renewable') return false;
                      const month = new Date(nextDue).getMonth() + 1;
                      return month === monthNum;
                    });

                    const totalMonthPremium = duePolicies.reduce((sum, p) => sum + (Number(p.premium) || 0), 0);

                    return (
                      <div 
                        key={m}
                        onMouseEnter={(e) => handleCalendarMonthHover(e, m, duePolicies)}
                        onMouseLeave={handleCalendarMonthLeave}
                        className="flex-1 min-w-[54px] bg-[#f8faf6] border border-[#e1e3e0] rounded-xl p-2.5 hover:border-[#002d1f] hover:shadow-md transition-all cursor-pointer flex flex-col justify-between min-h-[88px] group relative"
                      >
                        <div className="pb-1 border-b border-[#e1e3e0]/60 flex justify-between items-center">
                          <span className="font-extrabold text-xs text-[#002d1f]">{m}</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            {duePolicies.length}
                          </span>
                        </div>

                        <div className="mt-2 space-y-1">
                          <p className="text-[11px] font-black text-[#191c1a] m-0">{fmtCurr(totalMonthPremium, true)}</p>
                          
                          {/* Color-coded policy dots */}
                          <div className="flex items-center gap-1 pt-0.5 flex-wrap">
                            {duePolicies.map((p, pidx) => (
                              <span 
                                key={pidx} 
                                className="w-2 h-2 rounded-full transition-transform group-hover:scale-110" 
                                style={{ backgroundColor: TYPE_COLORS[p.type]?.dot || '#10b981' }}
                                title={`${p.name} - ${fmtCurr(p.premium)}`}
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

            {/* Card 4: Coverage Adequacy & Protection Breakdown (FIX 3: Single Unified Definition = 33%) */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex justify-between items-center border-b border-[#e1e3e0] pb-3">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#002d1f] text-xl">speed</span>
                    Coverage Adequacy &amp; Protection Breakdown
                  </h3>
                  <p className="text-xs text-[#5c6460] m-0 mt-0.5 font-medium">Unified Term Life coverage adequacy score vs 10× Income benchmark.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
                {/* 10x Income Term Life Benchmark Box */}
                <div className="bg-[#f8faf6] border border-[#e1e3e0] p-4 rounded-xl space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#002d1f] m-0">10× Income Term Life Benchmark</p>
                  <div className="flex items-baseline justify-between pt-1">
                    <span className="text-xs text-[#5c6460] font-semibold">Current Term Cover:</span>
                    <span className="text-sm font-black text-[#002d1f]">{fmtCurr(summaryMetrics.primaryTermCover, true)}</span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[#5c6460] font-semibold">Recommended Target (10×):</span>
                    <span className="text-sm font-black text-[#1b6b51]">{fmtCurr(summaryMetrics.recommendedLifeCover, true)}</span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[#5c6460] font-semibold">Adequacy Score:</span>
                    <span className="text-sm font-black text-[#1b6b51]">{summaryMetrics.coverageAdequacyPct}%</span>
                  </div>
                  <div className="h-2 w-full bg-[#e1e3e0] rounded-full overflow-hidden mt-1">
                    <div className="h-full bg-[#1b6b51]" style={{ width: `${summaryMetrics.coverageAdequacyPct}%` }}></div>
                  </div>
                </div>

                {/* Pure Non-Investment Protection Stat */}
                <div className="bg-[#f8faf6] border border-[#e1e3e0] p-4 rounded-xl space-y-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#002d1f] m-0">Pure Non-Investment Protection Breakdown</p>
                  <div className="flex items-baseline justify-between pt-1">
                    <span className="text-xs text-[#5c6460] font-semibold">Pure Protection Total:</span>
                    <span className="text-sm font-black text-[#002d1f]">{fmtCurr(summaryMetrics.pureProtectionSum, true)}</span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-[#5c6460] font-semibold">% of Total Cover:</span>
                    <span className="text-sm font-black text-[#1b6b51]">{summaryMetrics.pureProtectionPct}%</span>
                  </div>
                  <p className="text-[10px] text-[#5c6460] m-0 pt-1">
                    Includes Term Life, Health, Critical Illness, and Vehicle policies.
                  </p>
                </div>
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN — Insurance Health Analysis, Family Coverage Map, Future Maturity Projections & Policy Maturity Timeline */}
          <div className="space-y-6">
            
            {/* Card 1: Insurance Health Analysis (FIX 4: Single Income Source) */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex justify-between items-center border-b border-[#e1e3e0] pb-3">
                <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#002d1f] text-xl">analytics</span>
                  Insurance Health Analysis
                </h3>
                <span className={`px-2.5 py-0.5 rounded text-[10px] font-black uppercase ${summaryMetrics.insuranceHealthBadgeClass}`}>
                  {summaryMetrics.insuranceHealthStatus}
                </span>
              </div>

              <div className="space-y-4 text-xs">
                {/* Unified Term Life Cover Adequacy */}
                <div className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span className="text-[#5c6460]">Term Life Adequacy Score:</span>
                    <span className="font-bold text-[#002d1f]">{summaryMetrics.coverageAdequacyPct}%</span>
                  </div>
                  <div className="h-2 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                    <div className="h-full bg-[#1b6b51] rounded-full transition-all duration-500" style={{ width: `${summaryMetrics.coverageAdequacyPct}%` }}></div>
                  </div>
                </div>

                {/* Premium-to-Income Ratio using single family income source */}
                <div className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span className="text-[#5c6460]">Premium-to-Income Ratio (Target &lt;5%):</span>
                    <span className="font-bold text-[#1b6b51]">{summaryMetrics.premiumToIncomePct}%</span>
                  </div>
                  <div className="h-2 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                    <div className="h-full bg-[#1b6b51] rounded-full transition-all duration-500" style={{ width: `${Math.min(100, summaryMetrics.premiumToIncomePct * 10)}%` }}></div>
                  </div>
                </div>

                {/* Health Protection Score */}
                <div className="space-y-1">
                  <div className="flex justify-between font-semibold">
                    <span className="text-[#5c6460]">Health Protection Score:</span>
                    <span className="font-bold text-[#002d1f]">{summaryMetrics.healthCoverageScore}%</span>
                  </div>
                  <div className="h-2 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                    <div className="h-full bg-sky-600 rounded-full transition-all duration-500" style={{ width: `${summaryMetrics.healthCoverageScore}%` }}></div>
                  </div>
                </div>

                {/* Protection Status Note */}
                <div className="bg-[#f8faf6] p-3 rounded-xl border border-[#e1e3e0] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-[#191c1a] text-xs">Protection Status</span>
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[9px] font-black uppercase">
                      Pure Protection {summaryMetrics.pureProtectionPct}%
                    </span>
                  </div>
                  <p className="text-[10px] text-[#5c6460] m-0">
                    {summaryMetrics.pureProtectionPct}% of total sum assured is held in non-investment protection policies.
                  </p>
                </div>
              </div>
            </div>

            {/* Card 2: Family Coverage Map (FIX 6: Restored Itemized Breakdown per Family Member) */}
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
                        <img src={getOwnerAvatar(item.owner.name)} alt={item.owner.name} className="w-6 h-6 rounded-full object-cover border border-white shadow-xs" />
                        <div>
                          <span className="text-[#191c1a] font-extrabold block text-xs">{item.owner.name}</span>
                          <span className="text-[10px] text-[#5c6460] font-normal">{item.policyCount} Active Policies</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="font-black text-[#002d1f] block text-xs">{fmtCurr(item.totalCover, true)}</span>
                        <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${item.isAdequate ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                          {item.isAdequate ? 'Adequately Covered' : 'Review Gap'}
                        </span>
                      </div>
                    </div>

                    {/* Restored Itemized Category Breakdown */}
                    <div className="grid grid-cols-2 gap-2 text-[10px] pt-1">
                      <div className="bg-white p-2 rounded-lg border border-[#e1e3e0] flex justify-between">
                        <span className="text-[#5c6460] font-semibold">Term Life:</span>
                        <span className="font-extrabold text-[#002d1f]">{fmtCurr(item.termLife, true)}</span>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-[#e1e3e0] flex justify-between">
                        <span className="text-[#5c6460] font-semibold">Health Cover:</span>
                        <span className="font-extrabold text-sky-700">{fmtCurr(item.health, true)}</span>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-[#e1e3e0] flex justify-between">
                        <span className="text-[#5c6460] font-semibold">Critical Illness:</span>
                        <span className="font-extrabold text-rose-700">{fmtCurr(item.critical, true)}</span>
                      </div>
                      <div className="bg-white p-2 rounded-lg border border-[#e1e3e0] flex justify-between">
                        <span className="text-[#5c6460] font-semibold">Other Cover:</span>
                        <span className="font-extrabold text-[#191c1a]">{fmtCurr(item.other, true)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 3: Future Maturity Projections (FIX 5: Discrete Step Logic based on Actual Maturity Dates) */}
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div>
                <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#002d1f] text-xl">savings</span>
                  Future Maturity Projections
                </h3>
                <p className="text-xs text-[#5c6460] m-0 mt-0.5 font-medium">
                  Discrete cumulative maturity proceeds based on policy maturity dates.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-[#f8faf6] p-3.5 rounded-xl border border-[#e1e3e0] text-center space-y-1">
                  <span className="text-[10px] font-extrabold text-[#5c6460] uppercase">5-Year (Aug 2031)</span>
                  <p className="text-base font-black text-[#1b6b51] m-0">{fmtCurr(discreteMaturityProjections.val5, true)}</p>
                  <span className="text-[10px] text-[#1b6b51] font-bold">Endowment (Jun 2030)</span>
                </div>

                <div className="bg-[#f8faf6] p-3.5 rounded-xl border border-[#e1e3e0] text-center space-y-1">
                  <span className="text-[10px] font-extrabold text-[#5c6460] uppercase">10-Year (Aug 2036)</span>
                  <p className="text-base font-black text-[#1b6b51] m-0">{fmtCurr(discreteMaturityProjections.val10, true)}</p>
                  <span className="text-[10px] text-[#1b6b51] font-bold">+ ULIP (Mar 2033)</span>
                </div>

                <div className="bg-[#f8faf6] p-3.5 rounded-xl border border-[#e1e3e0] text-center space-y-1">
                  <span className="text-[10px] font-extrabold text-[#5c6460] uppercase">15-Year (Aug 2041)</span>
                  <p className="text-base font-black text-[#002d1f] m-0">{fmtCurr(discreteMaturityProjections.val15, true)}</p>
                  <span className="text-[10px] text-[#002d1f] font-bold">100% Cumulative Total</span>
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
                {data.map(p => {
                  const ownerObj = owners.find(o => o.id === p.owner_id);
                  const ownerName = ownerObj ? ownerObj.name : primaryOwnerObj.name;
                  return (
                    <div key={p.id} className="relative group">
                      <div className="absolute -left-[27px] top-1 w-3.5 h-3.5 rounded-full bg-[#002d1f] border-2 border-white"></div>
                      <div className="flex justify-between items-center bg-[#f8faf6] p-2.5 rounded-xl border border-[#e1e3e0]">
                        <div className="min-w-0 pr-2">
                          <span className="text-xs font-black text-[#191c1a] truncate block">{p.name}</span>
                          <p className="text-[10px] text-[#5c6460] m-0 mt-0.5 truncate">{p.insurer} • {ownerName}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-xs font-black text-[#002d1f]">{p.endDate || 'Renewable'}</span>
                          <p className="text-[10px] text-[#1b6b51] font-bold m-0 mt-0.5">{p.maturityValue ? fmtCurr(p.maturityValue, true) : 'Pure Cover'}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

        </div>

        {/* Hover Popover with Dynamic getBoundingClientRect & Perfect Inner Scroll */}
        {activeCalendarPopup && (
          <div 
            onMouseEnter={handlePopoverMouseEnter}
            onMouseLeave={handlePopoverMouseLeave}
            className="fixed bg-white border border-[#002d1f]/20 rounded-2xl p-4 shadow-2xl z-50 text-xs space-y-3 w-80 pointer-events-auto calendar-popup-container animate-in fade-in zoom-in-95 duration-150"
            style={{ top: activeCalendarPopup.top, left: activeCalendarPopup.left }}
          >
            {/* Pointing Arrow Pointer */}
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

            {/* Perfect Smooth Inner Scroll Container */}
            <div 
              className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar pr-1 pointer-events-auto overscroll-contain relative z-10"
              onWheel={(e) => e.stopPropagation()}
            >
              {activeCalendarPopup.emiItems.map((item, i) => {
                const ownerObj = owners.find(o => o.id === item.owner_id);
                const ownerName = ownerObj ? ownerObj.name : primaryOwnerObj.name;
                const nextDue = getCalculatedNextDueDateStr(item.nextPremiumDate || item.startDate);
                const typeInfo = TYPE_COLORS[item.type] || TYPE_COLORS['Term Life'];

                return (
                  <div key={i} className="bg-[#f8faf6] p-2.5 rounded-xl border border-[#e1e3e0] space-y-1.5 hover:border-[#002d1f]/40 transition-colors">
                    <div className="flex justify-between items-start">
                      <div className="pr-2 min-w-0">
                        <p className="font-extrabold text-[#191c1a] m-0 text-xs truncate max-w-[160px]">{item.name}</p>
                        <p className="text-[10px] text-[#5c6460] font-medium m-0 mt-0.5">{item.insurer}</p>
                      </div>
                      <span className="font-black text-[#002d1f] text-xs shrink-0">{fmtCurr(item.premium)}</span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-[#e1e3e0]/60 text-[10px]">
                      <div className="flex items-center gap-1.5">
                        <img src={getOwnerAvatar(ownerName)} alt={ownerName} className="w-4 h-4 rounded-full object-cover border border-white" />
                        <span className="font-semibold text-[#191c1a]">{ownerName}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${typeInfo.bg} ${typeInfo.text}`}>
                          {item.type}
                        </span>
                        <span className="font-bold text-[#002d1f]">Due: {nextDue}</span>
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
      {showModal && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity" onClick={() => setShowModal(false)} />
          <div className="fixed inset-y-0 right-0 max-w-md w-full bg-white shadow-2xl z-50 flex flex-col">
            
            {/* Header */}
            <div className="p-6 border-b border-[#bec9c2] flex items-center justify-between bg-[#f8faf6]">
              <div>
                <h2 className="text-[#002d1f] font-bold text-base m-0">
                  {editing ? 'Edit Insurance Policy' : 'Add Insurance Policy'}
                </h2>
                <p className="text-[11px] text-[#404944] m-0 mt-0.5">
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
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block">Policy Name *</label>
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
                  <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block">Insurer Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. LIC of India"
                    value={form.insurer}
                    onChange={e => handleInputChange('insurer', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block">Policy Type</label>
                  <select
                    value={form.type}
                    onChange={e => handleInputChange('type', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  >
                    <option value="Term Life">Term Life</option>
                    <option value="Health/Mediclaim">Health/Mediclaim</option>
                    <option value="Endowment">Endowment</option>
                    <option value="ULIP">ULIP</option>
                    <option value="Vehicle Insurance">Vehicle Insurance</option>
                    <option value="Critical Illness">Critical Illness</option>
                    <option value="Property Insurance">Property Insurance</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block">Policy Owner / Insured</label>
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
                  <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block">Premium Frequency</label>
                  <select
                    value={form.premiumFreq}
                    onChange={e => handleInputChange('premiumFreq', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  >
                    <option value="Annual">Annual</option>
                    <option value="Half-Yearly">Half-Yearly</option>
                    <option value="Quarterly">Quarterly</option>
                    <option value="Monthly">Monthly</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block">Sum Assured (₹) *</label>
                  <input
                    type="text"
                    placeholder="e.g. 1,00,00,000"
                    value={form.sumAssured}
                    onChange={e => handleInputChange('sumAssured', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block">Annual Premium (₹) *</label>
                  <input
                    type="text"
                    placeholder="e.g. 18,000"
                    value={form.premium}
                    onChange={e => handleInputChange('premium', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block">Start Date</label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={e => handleInputChange('startDate', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block">Maturity Date</label>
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
                  <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block">Maturity Value (₹)</label>
                  <input
                    type="text"
                    placeholder="e.g. 32,00,000"
                    value={form.maturityValue}
                    onChange={e => handleInputChange('maturityValue', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block">Nominee</label>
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
                <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block">Policy Status</label>
                <select
                  value={form.status}
                  onChange={e => handleInputChange('status', e.target.value)}
                  className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                >
                  <option value="Active">Active</option>
                  <option value="Lapsed">Lapsed</option>
                  <option value="Matured">Matured</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block">Notes</label>
                <input
                  type="text"
                  placeholder="e.g. Pure term protection cover"
                  value={form.notes}
                  onChange={e => handleInputChange('notes', e.target.value)}
                  className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold outline-none text-[#191c1a]"
                />
              </div>

            </div>

            {/* Footer Action Buttons */}
            <div className="p-6 border-t border-[#bec9c2] bg-[#f8faf6] flex gap-3">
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
      )}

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
