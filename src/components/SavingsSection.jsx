import React, { useState, useEffect, useMemo, useContext } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import { DB } from '../utils/db';
import { genId } from '../utils/formatters';
import { SectionNavigationContext, IndianNumberInput, useModalScrollLock } from './SharedComponents';
import { validateImportFile, downloadImportTemplate, extractSheetRows, getImportRowVal } from '../utils/importSchemas';
import { exportStyledReport } from '../utils/excelStyler';
import { ImportConfirmModal } from './ImportConfirmModal';
import { getFamilyAvatar as getOwnerAvatar } from '../utils/avatarHelper';

import { formatCurrencyLocalized, getCurrencySymbol, getDepositInsuranceInfo, currLabel, formatDateLocalized, getRegionVariant } from '../utils/localeConfig';

const fmtCurr = (val, compact = false, decimals = 0) => {
  return formatCurrencyLocalized(val, compact, decimals > 0);
};

const getRate = (r) => {
  if (r.interestRate !== undefined && r.interestRate !== null && r.interestRate !== '') return Number(r.interestRate) || 0;
  if (r.rate !== undefined && r.rate !== null && r.rate !== '') return Number(r.rate) || 0;
  if (r.interest_rate !== undefined && r.interest_rate !== null && r.interest_rate !== '') return Number(r.interest_rate) || 0;
  return 0;
};

export default function SavingsSection({ owners = [], showToast, onNavigateToSection, onNavigateToTab }) {
  const isUS = getRegionVariant() === 'US';
  const currencySymbol = getCurrencySymbol();
  const depositInsurance = getDepositInsuranceInfo();
  const [data, setData] = useState(() => DB.get('savings') || []);
  const [pendingImport, setPendingImport] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  useModalScrollLock(showModal || !!confirmDeleteId || confirmClearAll || !!pendingImport);

  const [search, setSearch] = useState('');
  const [filterOwner, setFilterOwner] = useState('ALL');

  const { goBack: backFn } = useContext(SectionNavigationContext) || {};

  const defaultForm = {
    bankName: '',
    branch: '',
    owner_id: owners[0]?.id || 'owner_cm',
    nominee: '',
    accountNo: '',
    balance: '',
    interestRate: ''
  };

  const [form, setForm] = useState(defaultForm);

  const loadDb = () => {
    const rows = DB.get('savings') || [];
    setData(rows);
  };

  useEffect(() => {
    loadDb();
  }, []);

  const handleInputChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const handleSave = () => {
    if (!form.bankName || !form.accountNo || !form.balance) {
      if (showToast) showToast('Please fill all required fields', 'error');
      return;
    }

    const bal = Number(String(form.balance).replace(/,/g, '')) || 0;
    const parsedRate = parseFloat(form.interestRate);
    const rate = isNaN(parsedRate) ? 0 : Number(parsedRate.toFixed(2));

    const payload = {
      ...form,
      balance: bal,
      interestRate: rate
    };

    let updatedList = [];
    if (editing) {
      updatedList = data.map(r => r.id === editing.id ? { ...payload, id: editing.id } : r);
    } else {
      updatedList = [{ ...payload, id: genId() }, ...data];
    }

    DB.set('savings', updatedList);
    setData(updatedList);
    setShowModal(false);
    setEditing(null);
    setForm(defaultForm);
    if (showToast) showToast(editing ? 'Savings account updated successfully!' : 'Savings account added successfully!', 'success');
  };

  const handleDelete = (id) => {
    const updatedList = data.filter(r => r.id !== id);
    DB.set('savings', updatedList);
    setData(updatedList);
    setConfirmDeleteId(null);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    if (showToast) showToast('Savings account deleted successfully', 'success');
  };

  const handleClearAll = () => {
    DB.set('savings', []);
    setData([]);
    setConfirmClearAll(false);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    if (showToast) showToast('All savings accounts deleted successfully', 'success');
  };

  // Excel / CSV Importer Parser
  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary', cellDates: true });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const rows = extractSheetRows(ws);

        const validation = validateImportFile(rows, 'savings');
        if (!validation.valid) {
          if (showToast) showToast(validation.error, 'error');
          return;
        }
        if (validation.unrecognizedColumns.length > 0) {
          if (showToast) showToast(`Unrecognized columns ignored: ${validation.unrecognizedColumns.join(', ')}`, 'warning');
        }

        const primaryOwner = owners.find(o => o.is_primary) || owners[0] || { id: 'owner_cm', name: 'CM' };

        const importedAccounts = rows.map((r, index) => {
          const bankName = getImportRowVal(r, 'Bank Name', 'savings') || `Bank Account #${index + 1}`;
          const branch = getImportRowVal(r, 'Branch Name', 'savings') || 'Main Branch';
          const accountNo = String(getImportRowVal(r, 'Account Number', 'savings') || `ACC-${1000 + index}`);
          const nominee = getImportRowVal(r, 'Nominee', 'savings') || 'Spouse';
          const balance = Number(String(getImportRowVal(r, 'Current Balance', 'savings') || 0).replace(/[^0-9.]/g, '')) || 0;

          // Parse Interest Rate with Precision
          let rawRate = 0;
          const rateVal = getImportRowVal(r, 'Interest Rate', 'savings');
          if (typeof rateVal === 'number') {
            rawRate = (rateVal < 1 && rateVal > 0) ? rateVal * 100 : rateVal;
          } else if (rateVal !== undefined && rateVal !== null && String(rateVal).trim() !== '') {
            const str = String(rateVal).replace(/[^0-9.]/g, '');
            const num = parseFloat(str);
            if (!isNaN(num)) {
              rawRate = (num < 1 && num > 0) ? num * 100 : num;
            }
          }
          const interestRate = Number(rawRate.toFixed(2));

          const ownerCode = getImportRowVal(r, 'Account Owner', 'savings') || getImportRowVal(r, 'Owner', 'savings');
          let matchedOwnerId = primaryOwner.id;
          if (ownerCode) {
            const found = owners.find(o => o.name?.toLowerCase().includes(String(ownerCode).toLowerCase()) || o.id === ownerCode);
            if (found) matchedOwnerId = found.id;
          }

          return {
            id: `sav_${Date.now()}_${index}`,
            owner_id: matchedOwnerId,
            fileOwner: ownerCode || '',
            ownerCode: ownerCode || '',
            bankName,
            branch,
            accountNo,
            nominee,
            balance,
            interestRate
          };
        });

        if (importedAccounts.length === 0) {
          if (showToast) showToast("No valid records found in file", "error");
          return;
        }

        setPendingImport({
          fileName: file.name,
          importedItems: importedAccounts,
          existingCount: data.length
        });
      } catch (err) {
        console.error('Savings Import error:', err);
        if (showToast) showToast('Error parsing file. Please check format.', 'error');
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  const handleConfirmImportAllocation = (result) => {
    if (!pendingImport) return;
    const allocatedItems = result?.allocatedItems || pendingImport.importedItems;
    const importMode = result?.importMode || (data.length > 0 ? 'append' : 'replace');
    const targetOwnerName = result?.selectedOwner?.name || owners[0]?.name || "Assigned Family Member";

    const finalData = importMode === 'replace' ? allocatedItems : [...data, ...allocatedItems];
    DB.set('savings', finalData);
    setData(finalData);
    setPendingImport(null);
    const totalBal = allocatedItems.reduce((sum, item) => sum + (Number(item.balance) || 0), 0);
    if (showToast) showToast(`Allocated ${allocatedItems.length} Savings accounts (${fmtCurr(Math.round(totalBal))}) to ${targetOwnerName}!`, 'success');
  };

  // Export Excel
  const handleExport = () => {
    if (!data.length) {
      if (showToast) showToast("No savings accounts to export", "info");
      return;
    }
    const headers = [
      'Bank / Institution',
      'Account Number',
      'Branch',
      'Account Owner',
      'Nominee',
      `Current Balance (${currencySymbol})`,
      'Interest Rate (%)'
    ];

    let totalBal = 0;

    const rows = data.map(r => {
      const owner = owners.find(o => o.id === r.owner_id);
      const bal = Number(r.balance) || 0;
      totalBal += bal;

      return [
        r.bankName || '—',
        r.accountNo || '—',
        r.branch || 'Main Branch',
        owner ? owner.name : 'Primary Member',
        r.nominee || '—',
        bal,
        `${Number(getRate(r)).toFixed(2)}%`
      ];
    });

    const summaryRow = [
      'TOTAL / PORTFOLIO',
      `${data.length} Accounts`,
      '',
      '',
      '',
      totalBal,
      ''
    ];

    exportStyledReport({
      filename: `MyCFO_Savings_Accounts_${new Date().toISOString().split('T')[0]}.xlsx`,
      sheetName: 'Savings Accounts',
      title: 'MyCFO — Liquid Savings & Bank Accounts Report',
      subtitle: `Summary: ${data.length} Accounts | Total Balance: ${fmtCurr(totalBal)} | Generated on ${formatDateLocalized(new Date(), 'short')}`,
      headers,
      rows,
      summaryRow,
      columnMeta: {
        5: { align: 'right' },
        6: { align: 'right' }
      }
    });

    if (showToast) showToast("Savings accounts exported to Excel successfully!", "success");
  };

  // Standardized Summary Metrics Computation
  const summaryMetrics = useMemo(() => {
    // 1. Total Savings Balance
    const totalBalance = data.reduce((s, r) => s + (Number(r.balance) || 0), 0);

    // 2. Weighted Average Interest Rate (% p.a.)
    const weightedRateSum = data.reduce((s, r) => s + (Number(r.balance) || 0) * getRate(r), 0);
    const avgRate = totalBalance > 0 ? (weightedRateSum / totalBalance) : 0;

    // 3. Estimated Annual Interest Income (Standard Sum of Compounded/Annual Interest)
    const estAnnualInterest = Math.round(data.reduce((s, r) => s + ((Number(r.balance) || 0) * (getRate(r) / 100)), 0));

    // 4. Bank Concentration
    const bankTotals = {};
    data.forEach(r => {
      bankTotals[r.bankName] = (bankTotals[r.bankName] || 0) + (Number(r.balance) || 0);
    });

    let topBank = null;
    let topBankVal = 0;
    Object.entries(bankTotals).forEach(([bank, val]) => {
      if (val > topBankVal) {
        topBankVal = val;
        topBank = bank;
      }
    });

    const topBankPct = totalBalance > 0 ? ((topBankVal / totalBalance) * 100).toFixed(1) : "0.0";

    // 5. Deposit Insurance Coverage Computation (FDIC in US vs DICGC in India)
    let insuredBalanceTotal = 0;
    let uninsuredBalanceTotal = 0;
    Object.values(bankTotals).forEach(val => {
      insuredBalanceTotal += Math.min(depositInsurance.limit, val);
      if (val > depositInsurance.limit) uninsuredBalanceTotal += (val - depositInsurance.limit);
    });

    const dicgcCoveragePct = totalBalance > 0 ? ((insuredBalanceTotal / totalBalance) * 100).toFixed(1) : "100.0";

    // 6. Extrema Accounts (Highest / Lowest Balance & Interest Rate)
    const highestBalanceAccount = data.length ? data.reduce((max, r) => (Number(r.balance) > Number(max.balance) ? r : max), data[0]) : null;
    const lowestBalanceAccount = data.length ? data.reduce((min, r) => (Number(r.balance) < Number(min.balance) ? r : min), data[0]) : null;
    const highestRateAccount = data.length ? data.reduce((max, r) => (getRate(r) > getRate(max) ? r : max), data[0]) : null;
    const lowestRateAccount = data.length ? data.reduce((min, r) => (getRate(r) < getRate(min) ? r : min), data[0]) : null;

    // 7. Net Worth Ratio Computation
    const allFD = (DB.get("fd") || []).reduce((s, a) => s + Number(a.principal || 0), 0);
    const allStocks = (DB.get("stocks") || []).reduce((s, a) => s + Number(a.qty || 0) * Number(a.cmp || 0), 0);
    const allMF = (DB.get("mf") || []).reduce((s, a) => s + Number(a.marketValue || 0), 0);
    const allRetirals = (DB.get("retirals") || []).reduce((s, a) => s + Number(a.currentAmount || 0), 0);
    const allBonds = (DB.get("bonds") || []).reduce((s, a) => s + Number(a.valueAtMarket || 0), 0);
    const allCommodities = (DB.get("commodities") || []).reduce((s, a) => s + Number(a.amount || 0), 0);
    const allProperty = (DB.get("property") || []).reduce((s, a) => s + Number(a.marketValue || 0), 0);
    const allPMS = (DB.get("pms") || []).reduce((s, a) => s + Number(a.currentAmount || 0), 0);

    const grandTotalAssets = totalBalance + allFD + allStocks + allMF + allRetirals + allBonds + allCommodities + allProperty + allPMS;
    const allocationPct = grandTotalAssets > 0 ? ((totalBalance / grandTotalAssets) * 100).toFixed(1) : "0.0";

    return {
      totalBalance,
      avgRate,
      estAnnualInterest,
      bankTotals,
      topBank,
      topBankVal,
      topBankPct,
      insuredBalanceTotal,
      uninsuredBalanceTotal,
      dicgcCoveragePct,
      highestBalanceAccount,
      lowestBalanceAccount,
      highestRateAccount,
      lowestRateAccount,
      grandTotalAssets,
      allocationPct
    };
  }, [data]);

  // Family Member Ownership Breakdown
  const ownerBreakdown = useMemo(() => {
    const totals = {};
    data.forEach(r => {
      const ownerId = r.owner_id || owners[0]?.id || 'owner_cm';
      totals[ownerId] = (totals[ownerId] || 0) + (Number(r.balance) || 0);
    });

    const grandTotal = Object.values(totals).reduce((s, v) => s + v, 0) || 1;

    return owners.map(owner => {
      const amt = totals[owner.id] || 0;
      const pct = (amt / grandTotal) * 100;
      const initials = (owner.name || "").split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2) || "FM";
      return { owner, initials, amt, pct: pct.toFixed(1) };
    }).sort((a, b) => b.amt - a.amt);
  }, [data, owners]);

  // Filtered Accounts
  const filteredAccounts = useMemo(() => {
    return data.filter(r => {
      const matchSearch = r.bankName?.toLowerCase().includes(search.toLowerCase()) ||
        r.accountNo?.toLowerCase().includes(search.toLowerCase()) ||
        r.branch?.toLowerCase().includes(search.toLowerCase());

      const matchOwner = filterOwner === 'ALL' || r.owner_id === filterOwner;

      return matchSearch && matchOwner;
    });
  }, [data, search, filterOwner]);

  return (
    <div className="w-full text-[#191c1a] antialiased">
      <div className="w-full py-2">

        {/* Breadcrumb Navigation: Assets > Savings */}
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
          <span className="font-bold text-[#191c1a]">Savings</span>
        </nav>

        {/* Header Section */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Savings Accounts Management</h1>
            <p className="text-sm text-[#404944] mt-1">
              Track liquid bank balances, sweep-in accounts, nominee assignments, and interest earnings.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto pb-1 max-w-full">
            {data.length > 0 && (
              <button 
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-rose-200 bg-rose-50/90 text-rose-700 hover:bg-rose-100 hover:border-rose-300 rounded-xl font-semibold text-xs cursor-pointer transition-all shadow-2xs whitespace-nowrap shrink-0"
                title="Delete all savings accounts"
              >
                <span className="material-symbols-outlined text-[17px]">delete_sweep</span>
                <span>Delete All</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => downloadImportTemplate('savings')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="Download spreadsheet template for Savings Accounts"
            >
              <span className="material-symbols-outlined text-[17px] text-[#004532]">description</span>
              <span>Download Template</span>
            </button>

            <button 
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[17px] text-[#004532]">download</span>
              <span>Export Report</span>
            </button>

            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0">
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
              <span>Add Savings Account</span>
            </button>
          </div>
        </header>

        {/* 4-KPI Metric Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-8">
          
          {/* KPI 1: TOTAL SAVINGS BALANCE */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">TOTAL SAVINGS BALANCE</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#002d1f] tracking-tight">
                {fmtCurr(summaryMetrics.totalBalance, true)}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">
                {summaryMetrics.allocationPct}% of Net Worth
              </p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#002d1f]" style={{ width: `${Math.min(100, Number(summaryMetrics.allocationPct))}%` }}></div>
            </div>
          </div>

          {/* KPI 2: ACTIVE BANK ACCOUNTS */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">ACTIVE BANK ACCOUNTS</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {data.length} Accounts
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">
                Across {Object.keys(summaryMetrics.bankTotals).length} Banks
              </p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#1b6b51]" style={{ width: '100%' }}></div>
            </div>
          </div>

          {/* KPI 3: WEIGHTED AVG SAVINGS RATE */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">AVG. SAVINGS RATE</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#725c00] tracking-tight">
                {summaryMetrics.avgRate.toFixed(2)}% p.a.
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">Weighted Interest Return</p>
            </div>
            <p className="mt-4 text-[#404944] text-[10px] font-semibold">
              Est. Interest: {fmtCurr(summaryMetrics.estAnnualInterest, true)}/yr
            </p>
          </div>

          {/* KPI 4: TOP BANK CONCENTRATION */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">TOP BANK CONCENTRATION</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {summaryMetrics.topBankPct}%
              </h3>
              <p className="text-[#404944] text-[10px] mt-2 truncate font-semibold">
                {summaryMetrics.topBank || 'N/A'} ({fmtCurr(summaryMetrics.topBankVal, true)})
              </p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#725c00]" style={{ width: `${summaryMetrics.topBankPct}%` }}></div>
            </div>
          </div>

        </div>

        {/* PMS-STYLE DARK EMERALD AI SAVINGS & LIQUIDITY INTELLIGENCE HUB */}
        <div className="bg-[#002d1f] text-white rounded-xl p-6 shadow-md mb-8 border border-[#004532]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-[#b3efd4]/20 pb-3">
            <div className="flex items-center gap-3 text-[#b3efd4]">
              <span className="material-symbols-outlined">psychology</span>
              <h3 className="text-xs font-black uppercase tracking-wider">AI Savings &amp; Liquidity Intelligence</h3>
            </div>
            <div className="flex items-center gap-2 bg-[#004532] px-3 py-1 rounded-full border border-[#b3efd4]/30 w-fit">
              <span className="material-symbols-outlined text-xs text-[#b3efd4]">shield</span>
              <span className="text-[11px] font-bold text-[#b3efd4] tracking-wide">
                Savings Ratio: {summaryMetrics.allocationPct}% of Net Worth • Instant Liquidity
              </span>
            </div>
          </div>

          <ul className="space-y-4">
            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">analytics</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Emergency Liquidity Buffer:</strong> Total liquid savings across {data.length} accounts stands at <strong>{fmtCurr(summaryMetrics.totalBalance, true)}</strong> ({summaryMetrics.allocationPct}% of net worth). Provides instant emergency fund coverage for unexpected cash outflows.
              </p>
            </li>

            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">payments</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Yield Drag &amp; Annual Payout:</strong> Earning a weighted savings rate of <strong>{summaryMetrics.avgRate.toFixed(2)}% p.a.</strong> (<strong>{fmtCurr(summaryMetrics.estAnnualInterest, true)} / yr</strong>). Idle cash above emergency needs creates a -2.5% p.a. real yield drag against 6.0% CPI inflation.
              </p>
            </li>

            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">shield</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>{depositInsurance.name} Protection &amp; Bank Concentration:</strong> Peak bank exposure is <strong>{summaryMetrics.topBankPct}% in {summaryMetrics.topBank || 'Primary Bank'}</strong> ({fmtCurr(summaryMetrics.topBankVal, true)}). {summaryMetrics.dicgcCoveragePct}% of total deposits ({fmtCurr(summaryMetrics.insuredBalanceTotal, true)}) are fully covered under the {depositInsurance.name} {depositInsurance.formattedLimit} statutory limit per bank.
              </p>
            </li>
          </ul>

          {/* Sub-Card Strategy Section */}
          <div className="mt-6 pt-6 border-t border-[#b3efd4]/20">
            <div className="flex items-start gap-3 p-4 bg-[#004532]/60 rounded-lg border border-[#b3efd4]/20">
              <span className="material-symbols-outlined text-[#b3efd4]">lightbulb</span>
              <div>
                <h4 className="uppercase tracking-wider mb-1 text-[#b3efd4] text-xs font-black">
                  Auto-Sweep &amp; Liquidity Optimization Strategy
                </h4>
                {summaryMetrics.totalBalance > 300000 ? (
                  <p className="opacity-90 text-xs text-[#eff1ee] m-0">
                    <strong>Sweep-In Optimization:</strong> You hold <strong>{fmtCurr(summaryMetrics.totalBalance, true)}</strong> in low-yield savings accounts. Activate <strong>Auto-Sweep / Flexi-FD</strong> facilities or sweep surplus cash into liquid mutual funds / short-term FDs to boost return to 7.0%+ while retaining 100% liquidity.
                  </p>
                ) : (
                  <p className="opacity-90 text-xs text-[#eff1ee] m-0">
                    <strong>Emergency Fund Reserve:</strong> Maintaining 3 to 6 months of living expenses in liquid savings provides a solid defensive foundation. Ensure all active accounts have designated nominees.
                  </p>
                )}
              </div>
            </div>
          </div>

        </div>

        {/* Main Content (Bento Grid: 1.618fr : 1fr) */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.618fr_1fr] gap-6 mb-16">
          
          {/* Left Column: Accounts Directory Table */}
          <div className="space-y-6">
            
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#e1e3e0]">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0">Savings Accounts Directory</h3>
                  <p className="text-xs text-[#404944] m-0 mt-0.5">Detailed liquid bank accounts, account numbers, and nominee assignments.</p>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-2 bg-[#f8faf6] border border-[#bec9c2] px-3 py-1.5 rounded-xl">
                    <span className="material-symbols-outlined text-gray-400 text-base">search</span>
                    <input
                      type="text"
                      placeholder="Search bank or account..."
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      className="bg-transparent border-none outline-none text-xs w-36 text-[#191c1a]"
                    />
                  </div>

                  <select
                    value={filterOwner}
                    onChange={e => setFilterOwner(e.target.value)}
                    className="bg-[#f8faf6] border border-[#bec9c2] px-2 py-1.5 rounded-lg text-xs font-semibold outline-none text-[#191c1a]"
                  >
                    <option value="ALL">All Owners</option>
                    {owners.map(o => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#404944] font-bold uppercase text-[10px] tracking-wider">
                      <th className="p-3">Bank Name &amp; Branch</th>
                      <th className="p-3">Account Number</th>
                      <th className="p-3">Owner</th>
                      <th className="p-3">Nominee</th>
                      <th className="p-3">Interest Rate</th>
                      <th className="p-3">Current Balance</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e3e0]/60">
                    {filteredAccounts.map(item => {
                      const owner = owners.find(o => o.id === item.owner_id);
                      const bal = Number(item.balance) || 0;
                      const rate = getRate(item);

                      return (
                        <tr key={item.id} className="hover:bg-[#f8faf6] transition-colors">
                          <td className="p-3">
                            <div className="font-extrabold text-[#191c1a] text-xs">{item.bankName}</div>
                            <div className="text-[10px] text-[#404944] mt-0.5">{item.branch || 'Main Branch'}</div>
                          </td>

                          <td className="p-3 font-semibold text-[#191c1a]">{item.accountNo || 'N/A'}</td>

                          <td className="p-3">
                            {owner ? (
                              <div className="flex items-center gap-1.5">
                                <img src={getOwnerAvatar(owner.name)} alt={owner.name} referrerPolicy="no-referrer" className="w-5 h-5 rounded-full object-cover" />
                                <span className="font-semibold text-[#191c1a]">{owner.name}</span>
                              </div>
                            ) : (
                              <span className="text-gray-400">N/A</span>
                            )}
                          </td>

                          <td className="p-3 font-medium text-[#404944]">{item.nominee || 'Not Specified'}</td>

                          <td className="p-3 font-extrabold text-[#725c00]">{rate.toFixed(2)}% p.a.</td>

                          <td className="p-3 font-black text-[#002d1f] text-sm">{fmtCurr(bal, true)}</td>

                          <td className="p-3 text-right" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => {
                                  setEditing(item);
                                  setForm({
                                    bankName: item.bankName || '',
                                    branch: item.branch || '',
                                    owner_id: item.owner_id || owners[0]?.id || '',
                                    nominee: item.nominee || '',
                                    accountNo: item.accountNo || '',
                                    balance: item.balance || '',
                                    interestRate: getRate(item) ? String(getRate(item)) : ''
                                  });
                                  setShowModal(true);
                                }}
                                className="p-1.5 text-[#404944] hover:text-[#002d1f] hover:bg-[#f1f4f0] rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
                                title="Edit Account"
                              >
                                <span className="material-symbols-outlined text-[18px]">edit</span>
                              </button>

                              <button
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="p-1.5 text-[#404944] hover:text-[#ba1a1a] hover:bg-red-50 rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
                                title="Delete Account"
                              >
                                <span className="material-symbols-outlined text-[18px]">delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredAccounts.length === 0 && (
                      <tr>
                        <td colSpan="7" className="text-center py-8 text-gray-400 italic text-xs">
                          No savings accounts recorded. Click "Add Savings Account" or "Import Excel" to upload bank accounts.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>

          {/* Right Column: Breakdown Cards (Sidebar) */}
          <div className="space-y-6">
            
            {/* Bank Balance Distribution Card */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-sm space-y-4">
              <h3 className="text-xs font-bold text-[#002d1f] uppercase tracking-wider m-0">Bank Exposure Distribution</h3>
              
              <div className="space-y-3">
                {Object.entries(summaryMetrics.bankTotals)
                  .sort((a, b) => b[1] - a[1])
                  .map(([bank, val]) => {
                    const pct = summaryMetrics.totalBalance > 0 ? (val / summaryMetrics.totalBalance) * 100 : 0;
                    return (
                      <div key={bank} className="space-y-1">
                        <div className="flex justify-between items-center text-xs font-semibold">
                          <span className="text-[#191c1a] font-bold">{bank}</span>
                          <span className="font-extrabold text-[#002d1f]">{fmtCurr(val, true)} ({pct.toFixed(1)}%)</span>
                        </div>
                        <div className="h-1.5 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                          <div className="h-full bg-[#002d1f] rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                {Object.keys(summaryMetrics.bankTotals).length === 0 && (
                  <div className="text-xs text-gray-400 italic text-center py-2">No bank data recorded</div>
                )}
              </div>
            </div>

            {/* Family Member Ownership Card */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-sm space-y-4">
              <h3 className="text-xs font-bold text-[#002d1f] uppercase tracking-wider m-0">Family Member Ownership</h3>
              
              <div className="space-y-3">
                {ownerBreakdown.map(o => (
                  <div key={o.owner.id} className="space-y-1">
                    <div className="flex justify-between items-center text-xs font-semibold">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-[#002d1f] text-white font-extrabold text-[9px] flex items-center justify-center">
                          {o.initials}
                        </span>
                        <span className="text-[#191c1a]">{o.owner.name}</span>
                      </div>
                      <span className="font-extrabold text-[#002d1f]">{fmtCurr(o.amt, true)} ({o.pct}%)</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                      <div className="h-full bg-[#002d1f] rounded-full transition-all duration-500" style={{ width: `${o.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>

        </div>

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
                    {editing ? 'Edit Savings Account' : 'Add Savings Account'}
                  </h2>
                  <p className="asset-drawer-subtitle text-xs text-[#404944] m-0 mt-1">
                    Record bank account details, balance, and nominee assignments.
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
                <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Bank Name *</label>
                <input
                  type="text"
                  placeholder="e.g. HDFC Bank"
                  value={form.bankName}
                  onChange={e => handleInputChange('bankName', e.target.value)}
                  className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Branch Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Koramangala"
                    value={form.branch}
                    onChange={e => handleInputChange('branch', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Account Owner</label>
                  <select
                    value={form.owner_id}
                    onChange={e => handleInputChange('owner_id', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  >
                    {owners.map(o => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Account Number *</label>
                  <input
                    type="text"
                    placeholder="e.g. 50100123456789"
                    value={form.accountNo}
                    onChange={e => handleInputChange('accountNo', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Nominee</label>
                  <input
                    type="text"
                    placeholder="e.g. Spouse Name"
                    value={form.nominee}
                    onChange={e => handleInputChange('nominee', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Current Balance ({currencySymbol}) *</label>
                  <IndianNumberInput
                    placeholder={isUS ? "e.g. 25,000" : "e.g. 2,50,000"}
                    value={form.balance}
                    onChange={val => handleInputChange('balance', val)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 7.25"
                    value={form.interestRate}
                    onChange={e => handleInputChange('interestRate', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>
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
                  Save Account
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
              Are you sure you want to delete this Savings account? This action cannot be undone.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-xs border-none cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(confirmDeleteId)}
                className="px-4 py-2 bg-[#ba1a1a] hover:bg-red-800 text-white rounded-xl font-bold text-xs border-none cursor-pointer shadow-md"
              >
                Delete Account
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
              <h3 className="text-lg font-extrabold text-[#191c1a]">Delete All Savings Accounts</h3>
            </div>
            <p className="text-xs text-[#404944]">
              Are you sure you want to permanently delete all <strong>{data.length}</strong> savings accounts? This will reset all savings records and update your total net worth. This action cannot be undone.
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
        pageName="Savings Accounts"
        assetLabel="Savings Accounts"
        assetType="savings"
        fileName={pendingImport?.fileName}
        existingCount={pendingImport?.existingCount || 0}
        importedItems={pendingImport?.importedItems || []}
        owners={owners}
      />

    </div>
  );
}
