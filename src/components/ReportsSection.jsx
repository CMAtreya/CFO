import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { DB } from '../utils/db';
import { fmtSnapshotDateTime, fmtCurr } from '../utils/formatters';
import { useModalScrollLock } from './SharedComponents';
import {
  formatINR,
  getOrdinalSuffix,
  calculateLoanStatus,
  isLoanActive,
  calculateTotalSanctioned,
  calculateActiveDebt,
  calculateTotalActiveEMI,
  calculateDebtToAssetRatio,
  calculateDebtToIncomeRatio,
  calculatePortfolioAmortization,
  calculateInterestBurden,
  calculateRepaymentEfficiencyScore,
  calculateFamilyNetWorth,
  getFamilyIncome
} from '../utils/financeEngines';
import { calculateCoverageByOwner } from '../utils/insuranceEngine';
import { exportStyledReport, exportMultiSheetWorkbook } from '../utils/excelStyler';
import { getLastFiveFinancialYears, getCurrentFinancialYear, aggregateAllTaxData } from '../utils/taxComputationEngine';
import { generateTaxReportPDF, downloadTaxReportInBrowser } from '../utils/taxReportPdfGenerator';
import { getFamilyAvatar as getOwnerAvatar } from '../utils/avatarHelper';
import { formatCurrencyLocalized, getCurrencySymbol, formatDateLocalized, getRegionVariant, getFiscalYearInfo } from '../utils/localeConfig';

const LOAN_TYPE_BADGES = {
  'Home Loan': 'bg-emerald-100 text-emerald-800 border-emerald-300',
  'Car Loan': 'bg-indigo-100 text-indigo-800 border-indigo-300',
  'Personal Loan': 'bg-amber-100 text-amber-800 border-amber-300',
  'Education Loan': 'bg-sky-100 text-sky-800 border-sky-300',
  'Gold Loan': 'bg-yellow-100 text-yellow-800 border-yellow-300',
  'Business Loan': 'bg-purple-100 text-purple-800 border-purple-300',
  'Overdraft': 'bg-[#002d1f]/10 text-[#002d1f] border-[#002d1f]/30'
};

export default function ReportsSection({ owners = [], setOwners, showToast, onNavigateToSection }) {
  const isUS = getRegionVariant() === 'US';
  const currencySymbol = getCurrencySymbol();
  const [filterType, setFilterType] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSnapshotId, setSelectedSnapshotId] = useState('LIVE');
  const [previewModalImg, setPreviewModalImg] = useState(null);
  const [hoveredRiskSegment, setHoveredRiskSegment] = useState(null);
  useModalScrollLock(!!previewModalImg);

  // Tax Report Generator State (Backend preserved for future implementation)
  const [generatingTaxPdf, setGeneratingTaxPdf] = useState(false);
  const [selectedTaxFY, setSelectedTaxFY] = useState(getCurrentFinancialYear());
  const [selectedTaxOwner, setSelectedTaxOwner] = useState('ALL');
  const [taxViewMode, setTaxViewMode] = useState('STATUTORY'); // 'STATUTORY' (Realized FY Sales) vs 'PROJECTED' (Full Portfolio)
  const [taxPreview, setTaxPreview] = useState(null);

  // Future implementation flag: CA-Grade Tax Computation Statement & Schedules preserved in backend, hidden from report page UI
  const SHOW_TAX_COMPUTATION_SECTION = false;

  useEffect(() => {
    let isMounted = true;
    if (SHOW_TAX_COMPUTATION_SECTION) {
      aggregateAllTaxData(DB.get.bind(DB), selectedTaxFY, selectedTaxOwner).then(res => {
        if (isMounted) setTaxPreview(res);
      });
    }
    return () => { isMounted = false; };
  }, [selectedTaxFY, selectedTaxOwner, SHOW_TAX_COMPUTATION_SECTION]);

  // 1. Load All Datasets (Always query live from DB)
  const loansList = useMemo(() => DB.get("loans") || [], []);
  const insuranceList = useMemo(() => DB.get("insurance") || [], []);
  const retiralsList = useMemo(() => DB.get("retirals") || [], []);
  const snapshotsList = useMemo(() => DB.get("snapshots") || [], []);

  // 2. Active Snapshot Record (if historical date selected)
  const activeSnapshot = useMemo(() => {
    if (selectedSnapshotId === 'LIVE') return null;
    return snapshotsList.find(s => s.id === selectedSnapshotId) || null;
  }, [selectedSnapshotId, snapshotsList]);

  // 3. Compute Aggregate Financial Indicators (Shared calculateFamilyNetWorth engine)
  const portfolioData = useMemo(() => {
    const liveNetWorthObj = calculateFamilyNetWorth(DB.get.bind(DB));
    
    // Determine asset class balances (Live or from Selected Historical Snapshot)
    let savings = liveNetWorthObj.breakdown.savings;
    let fd = liveNetWorthObj.breakdown.fd;
    let stocks = liveNetWorthObj.breakdown.stocks;
    let mf = liveNetWorthObj.breakdown.mf;
    let retirals = liveNetWorthObj.breakdown.retirals;
    let bonds = liveNetWorthObj.breakdown.bonds;
    let commodities = liveNetWorthObj.breakdown.commodities;
    let pms = liveNetWorthObj.breakdown.pms;
    let property = liveNetWorthObj.breakdown.property;
    
    // Centralized Dynamic Loans & Liabilities Calculations
    let totalSanctioned = calculateTotalSanctioned(loansList);
    let totalActiveDebt = calculateActiveDebt(loansList);
    let totalMonthlyEMI = calculateTotalActiveEMI(loansList);
    
    let totalSumAssured = insuranceList.reduce((s, a) => s + Number(a.sumAssured ?? a.sum_assured ?? a.coverage ?? 0), 0);
    let totalAnnualPremium = insuranceList.reduce((s, a) => s + Number(a.premiumAmount ?? a.premium ?? a.annualPremium ?? 0), 0);

    let totalRetiralsCorpus = retirals;
    const totalRetiralsSip = retiralsList.reduce((s, a) => s + Number(a.monthly_contribution ?? a.monthlyContribution ?? a.contribution ?? a.sipAmount ?? 0), 0);

    let totalAssets = liveNetWorthObj.totalAssets;
    let totalLiabilities = liveNetWorthObj.totalLiabilities;
    let netWorth = liveNetWorthObj.netWorth;

    // Overwrite ALL individual asset classes and KPI totals from Snapshot if selected
    if (activeSnapshot) {
      const snapTotals = activeSnapshot.totals || {};
      
      savings = Number(activeSnapshot.savings ?? snapTotals.savings ?? savings);
      fd = Number(activeSnapshot.fd ?? snapTotals.fd ?? fd);
      stocks = Number(activeSnapshot.stocks ?? snapTotals.stocks ?? stocks);
      mf = Number(activeSnapshot.mf ?? snapTotals.mf ?? mf);
      bonds = Number(activeSnapshot.bonds ?? snapTotals.bonds ?? bonds);
      commodities = Number(activeSnapshot.commodities ?? snapTotals.commodities ?? commodities);
      pms = Number(activeSnapshot.pms ?? snapTotals.pms ?? pms);
      property = Number(activeSnapshot.property ?? snapTotals.property ?? property);
      
      totalRetiralsCorpus = Number(activeSnapshot.retirals ?? activeSnapshot.totalRetirals ?? snapTotals.retirals ?? retirals);
      totalLiabilities = Number(activeSnapshot.totalLiabilities ?? activeSnapshot.loans ?? activeSnapshot.totalLoans ?? snapTotals.loans ?? snapTotals.totalLiabilities ?? totalLiabilities);
      
      const computedSnapAssets = savings + fd + stocks + mf + totalRetiralsCorpus + bonds + commodities + pms + property;
      totalAssets = Number(activeSnapshot.totalAssets ?? snapTotals.totalAssets ?? computedSnapAssets);
      netWorth = Number(activeSnapshot.netWorth ?? snapTotals.netWorth ?? (totalAssets - totalLiabilities));
      
      if (snapTotals.totalSumAssured !== undefined) totalSumAssured = Number(snapTotals.totalSumAssured);
      else if (activeSnapshot.insurance !== undefined) totalSumAssured = Number(activeSnapshot.insurance);

      if (snapTotals.totalAnnualPremium !== undefined) totalAnnualPremium = Number(snapTotals.totalAnnualPremium);
    }

    const principalRepaid = Math.max(0, totalSanctioned - totalLiabilities);
    const principalRepaidPct = totalSanctioned > 0 ? ((principalRepaid / totalSanctioned) * 100).toFixed(1) : "0.0";
    
    const activeLoans = loansList.filter(isLoanActive);
    const activeLoansCount = activeLoans.length;
    const closedLoansCount = loansList.length - activeLoansCount;

    // Portfolio Amortization Engine (Exact multi-year forecast)
    const portfolioAmort = calculatePortfolioAmortization(loansList);
    const totalEstInterest = portfolioAmort.totalRemainingInterest;

    const debtToAssetRatio = calculateDebtToAssetRatio(totalLiabilities, totalAssets);
    const monthlyIncome = getFamilyIncome(DB.get.bind(DB), 250000);
    const debtToIncomeRatio = calculateDebtToIncomeRatio(totalMonthlyEMI, monthlyIncome);
    const interestBurden = calculateInterestBurden(totalEstInterest, totalLiabilities);
    const repaymentEfficiency = calculateRepaymentEfficiencyScore({
      totalSanctioned,
      totalOutstanding: totalLiabilities,
      totalEMI: totalMonthlyEMI,
      monthlyIncome,
      assetBackedConcentrationPct: 83.5,
      totalEstInterest
    });

    // Modules Directory: ONLY balance-sheet Assets and Liabilities populated with current or snapshot values
    const modules = [
      { id: 'savings', name: 'Savings & Bank Accounts', category: 'Cash & Bank', amount: savings, type: 'asset', icon: 'account_balance', count: (DB.get("savings") || []).length },
      { id: 'fd', name: 'Fixed Deposits (FD)', category: 'Debt & Fixed Income', amount: fd, type: 'asset', icon: 'lock_clock', count: (DB.get("fd") || []).length },
      { id: 'stocks', name: 'Direct Equity Stocks', category: 'Equities', amount: stocks, type: 'asset', icon: 'trending_up', count: (DB.get("stocks") || []).length },
      { id: 'mf', name: 'Mutual Funds', category: 'Equities', amount: mf, type: 'asset', icon: 'pie_chart', count: (DB.get("mf") || []).length },
      { id: 'retirals', name: 'Retirement (EPF/PPF/NPS)', category: 'Retirement', amount: totalRetiralsCorpus, type: 'asset', icon: 'savings', count: retiralsList.length },
      { id: 'bonds', name: 'Bonds & Debentures', category: 'Debt & Fixed Income', amount: bonds, type: 'asset', icon: 'description', count: (DB.get("bonds") || []).length },
      { id: 'commodities', name: 'Commodities (Gold/Silver)', category: 'Alternatives', amount: commodities, type: 'asset', icon: 'diamond', count: (DB.get("commodities") || []).length },
      { id: 'pms', name: 'PMS & AIF Portfolios', category: 'Alternatives', amount: pms, type: 'asset', icon: 'query_stats', count: (DB.get("pms") || []).length },
      { id: 'property', name: 'Property & Real Estate', category: 'Real Estate', amount: property, type: 'asset', icon: 'home', count: (DB.get("property") || []).length },
      { id: 'loans', name: 'Loans & Liabilities', category: 'Liabilities', amount: totalLiabilities, type: 'liability', icon: 'credit_card', count: loansList.length, sanctioned: totalSanctioned, emi: totalMonthlyEMI },
    ];

    // Include dynamic custom asset classes in modules directory
    const customTypes = DB.get("custom_asset_types") || [];
    const customHoldings = DB.get("custom_asset_holdings") || [];

    customTypes.forEach(ct => {
      const typeHoldings = customHoldings.filter(h => String(h.asset_type_id) === String(ct.id));
      const typeSum = typeHoldings.reduce((sum, h) => {
        const vals = typeof h.fieldValues === 'object' && h.fieldValues !== null 
          ? h.fieldValues 
          : (typeof h.field_values === 'string' ? JSON.parse(h.field_values || '{}') : (h.field_values || {}));
        return sum + (Number(vals.currentValue || vals.current_value || vals.amount || 0) || 0);
      }, 0);

      modules.push({
        id: `custom_asset_${ct.id}`,
        name: ct.type_name || ct.typeName,
        category: (ct.liquidity_class || ct.liquidityClass) === 'Liquid' ? 'Liquid Assets' : 'Real Assets',
        amount: typeSum,
        type: 'asset',
        icon: ct.icon || 'category',
        count: typeHoldings.length
      });
    });

    const activeCount = modules.filter(m => m.amount > 0).length;

    return {
      totalAssets,
      totalLiabilities,
      totalSanctioned,
      principalRepaid,
      principalRepaidPct,
      netWorth,
      debtToAssetRatio,
      debtToIncomeRatio,
      totalMonthlyEMI,
      totalEstInterest,
      portfolioAmort,
      interestBurden,
      repaymentEfficiency,
      activeLoansCount,
      closedLoansCount,
      totalSumAssured,
      totalAnnualPremium,
      totalRetiralsCorpus,
      totalRetiralsSip,
      modules,
      activeCount
    };
  }, [loansList, insuranceList, retiralsList, activeSnapshot]);

  // 4. Compute Family Member Wealth & Coverage Breakdown using Shared calculateCoverageByOwner
  const ownerBreakdown = useMemo(() => {
    // If historical snapshot has recorded byOwner breakdown, use it directly
    if (activeSnapshot) {
      let snapByOwner = activeSnapshot.byOwner;
      if (typeof snapByOwner === 'string') {
        try { snapByOwner = JSON.parse(snapByOwner); } catch {}
      }
      if (!snapByOwner && activeSnapshot.by_owner_json) {
        try { snapByOwner = JSON.parse(activeSnapshot.by_owner_json); } catch {}
      }

      if (snapByOwner && typeof snapByOwner === 'object' && Object.keys(snapByOwner).length > 0) {
        const totalNW = portfolioData.netWorth || 1;
        return owners.map(o => {
          const oData = snapByOwner[o.id] || snapByOwner[o.name] || {};
          const nw = Number(oData.netWorth ?? oData.totalAssets ?? 0);
          const assets = Number(oData.assets ?? oData.totalAssets ?? nw);
          const liabilities = Number(oData.liabilities ?? oData.totalLiabilities ?? 0);
          const sanctioned = Number(oData.sanctioned ?? liabilities);
          const emi = Number(oData.emi ?? 0);
          const cover = Number(oData.insuranceCover ?? oData.coverage ?? 0);
          const pct = Math.max(0, ((nw / totalNW) * 100));
          return {
            owner: o,
            assets,
            liabilities,
            sanctioned,
            emi,
            insuranceCover: cover,
            netWorth: nw,
            pct: pct.toFixed(1)
          };
        }).sort((a, b) => b.netWorth - a.netWorth);
      }
    }

    const assetTotals = {};
    const liabilityTotals = {};
    const sancTotals = {};
    const emiTotals = {};

    const addVal = (ownerId, val, type = 'asset') => {
      const oid = ownerId || (owners[0]?.id) || 'primary';
      if (type === 'asset') {
        assetTotals[oid] = (assetTotals[oid] || 0) + val;
      } else if (type === 'liability') {
        liabilityTotals[oid] = (liabilityTotals[oid] || 0) + val;
      } else if (type === 'sanctioned') {
        sancTotals[oid] = (sancTotals[oid] || 0) + val;
      } else if (type === 'emi') {
        emiTotals[oid] = (emiTotals[oid] || 0) + val;
      }
    };

    (DB.get("savings") || []).forEach(a => addVal(a.owner_id || a.owner, Number(a.balance || 0), 'asset'));
    (DB.get("fd") || []).forEach(a => addVal(a.owner_id || a.owner, Number(a.principal || 0), 'asset'));
    (DB.get("stocks") || []).forEach(a => addVal(a.owner_id || a.owner, Number(a.qty || 0) * Number(a.cmp || 0), 'asset'));
    (DB.get("mf") || []).forEach(a => addVal(a.owner_id || a.owner, Number(a.marketValue || (Number(a.unitBalance || 0) * Number(a.nav || 0)) || 0), 'asset'));
    (DB.get("retirals") || []).forEach(a => addVal(a.owner_id || a.owner, Number(a.currentAmount || 0), 'asset'));
    (DB.get("bonds") || []).forEach(a => addVal(a.owner_id || a.owner, Number(a.valueAtMarket || a.valueAtCost || 0), 'asset'));
    (DB.get("commodities") || []).forEach(a => addVal(a.owner_id || a.owner, Number(a.amount || 0), 'asset'));
    (DB.get("pms") || []).forEach(a => addVal(a.owner_id || a.owner, Number(a.currentAmount || 0), 'asset'));
    (DB.get("property") || []).forEach(a => addVal(a.owner_id || a.owner, Number(a.marketValue || 0), 'asset'));

    // Dynamic loans integration for owner distribution
    loansList.forEach(l => {
      const sanc = Number(l.sanctionedAmount ?? l.sanctioned_amount ?? l.original_principal ?? l.principal ?? 0);
      addVal(l.owner_id || l.owner, sanc, 'sanctioned');

      if (isLoanActive(l)) {
        const out = Number(l.current_outstanding ?? l.outstanding ?? l.outstanding_amount ?? l.outstandingAmount ?? l.balance ?? l.amount ?? 0);
        const emi = Number(l.EMI ?? l.emi ?? l.monthlyEMI ?? 0);
        addVal(l.owner_id || l.owner, out, 'liability');
        addVal(l.owner_id || l.owner, emi, 'emi');
      }
    });

    // Unify Insurance Coverage Calculation across Insurance Page and Reports
    const coverageDistribution = calculateCoverageByOwner(insuranceList, owners);
    const insuranceCoverageMap = {};
    coverageDistribution.forEach(c => {
      insuranceCoverageMap[c.owner.id] = c.totalCoverage;
    });

    const totalNW = portfolioData.netWorth || 1;

    return owners.map(o => {
      const assets = assetTotals[o.id] || 0;
      const liabilities = liabilityTotals[o.id] || 0;
      const sanctioned = sancTotals[o.id] || 0;
      const emi = emiTotals[o.id] || 0;
      const cover = insuranceCoverageMap[o.id] ?? 0;
      const nw = assets - liabilities;
      const pct = Math.max(0, ((nw / totalNW) * 100));
      return {
        owner: o,
        assets,
        liabilities,
        sanctioned,
        emi,
        insuranceCover: cover,
        netWorth: nw,
        pct: pct.toFixed(1)
      };
    }).sort((a, b) => b.netWorth - a.netWorth);
  }, [owners, portfolioData.netWorth, loansList, insuranceList, activeSnapshot]);

  // Filtered modules
  const filteredModules = useMemo(() => {
    return portfolioData.modules.filter(m => {
      const matchSearch = m.name.toLowerCase().includes(searchQuery.toLowerCase()) || m.category.toLowerCase().includes(searchQuery.toLowerCase());
      const matchType = filterType === 'ALL' || (filterType === 'ASSETS' && m.type === 'asset') || (filterType === 'LIABILITIES' && m.type === 'liability');
      return matchSearch && matchType;
    });
  }, [portfolioData.modules, searchQuery, filterType]);

  // Asset Workspace Breakdown (Liquid, Non-Liquid & Risk Allocation synced to Snapshot or Live)
  const assetSectionBreakdown = useMemo(() => {
    const m = portfolioData.modules || [];
    const getModAmount = (id) => {
      const found = m.find(item => item.id === id);
      return found ? Number(found.amount || 0) : 0;
    };

    const savingsVal = getModAmount('savings');
    const fdVal = getModAmount('fd');
    const stocksVal = getModAmount('stocks');
    const mfVal = getModAmount('mf');
    const retiralsVal = getModAmount('retirals');
    const bondsVal = getModAmount('bonds');
    const commoditiesVal = getModAmount('commodities');
    const pmsVal = getModAmount('pms');
    const propertyVal = getModAmount('property');

    // Custom asset modules
    const customLiquidModules = m.filter(item => item.id.startsWith('custom_asset_') && item.category === 'Liquid Assets');
    const customNonLiquidModules = m.filter(item => item.id.startsWith('custom_asset_') && item.category === 'Real Assets');

    const customLiquidSum = customLiquidModules.reduce((s, c) => s + Number(c.amount || 0), 0);
    const customNonLiquidSum = customNonLiquidModules.reduce((s, c) => s + Number(c.amount || 0), 0);

    const liquidTotal = savingsVal + fdVal + stocksVal + mfVal + retiralsVal + bondsVal + commoditiesVal + pmsVal + customLiquidSum;
    const nonLiquidTotal = propertyVal + customNonLiquidSum;

    // Standard Risk Allocation across all classes
    const lowVal = savingsVal + fdVal + bondsVal + retiralsVal;
    const midVal = commoditiesVal + propertyVal + customNonLiquidSum;
    const highVal = stocksVal + mfVal + pmsVal + customLiquidSum;
    const totalRiskVal = Math.max(lowVal + midVal + highVal, 1);

    const lowPct = activeSnapshot?.lowRiskPct !== undefined ? Number(activeSnapshot.lowRiskPct) : Math.round((lowVal / totalRiskVal) * 100);
    const midPct = activeSnapshot?.modRiskPct !== undefined ? Number(activeSnapshot.modRiskPct) : Math.round((midVal / totalRiskVal) * 100);
    const highPct = activeSnapshot?.highRiskPct !== undefined ? Number(activeSnapshot.highRiskPct) : Math.min(100 - (lowPct + midPct), Math.round((highVal / totalRiskVal) * 100));

    const riskAllocation = [
      {
        id: 'low',
        label: 'Low Risk',
        subtitle: 'Capital Preservation & Fixed Income',
        val: lowVal,
        pct: lowPct,
        color: '#002d1f',
        assets: [
          { name: 'Savings Accounts', val: savingsVal },
          { name: 'Fixed Deposits', val: fdVal },
          { name: 'Bonds & Debentures', val: bondsVal },
          { name: 'Retirals (EPF/PPF/NPS)', val: retiralsVal }
        ]
      },
      {
        id: 'mid',
        label: 'Moderate Risk',
        subtitle: 'Real Assets & Inflation Hedges',
        val: midVal,
        pct: midPct,
        color: '#725c00',
        assets: [
          { name: 'Commodities & Gold', val: commoditiesVal },
          { name: 'Real Estate Holdings', val: propertyVal }
        ]
      },
      {
        id: 'high',
        label: 'High Risk',
        subtitle: 'Equity Growth & PMS Alternatives',
        val: highVal,
        pct: highPct,
        color: '#ba1a1a',
        assets: [
          { name: 'Direct Equity Stocks', val: stocksVal },
          { name: 'Mutual Funds', val: mfVal },
          { name: 'PMS & Alternatives', val: pmsVal }
        ]
      }
    ];

    const propertiesList = DB.get("property") || [];

    return {
      savingsVal,
      fdVal,
      stocksVal,
      mfVal,
      retiralsVal,
      bondsVal,
      commoditiesVal,
      pmsVal,
      propertyVal,
      customLiquidModules,
      customNonLiquidModules,
      liquidTotal,
      nonLiquidTotal,
      riskAllocation,
      propertiesList
    };
  }, [portfolioData.modules, activeSnapshot]);

  // Export Complete JSON Backup
  const handleExportJSON = () => {
    try {
      const backup = {
        exportDate: new Date().toISOString(),
        version: "2.0",
        owners: DB.get("owners"),
        savings: DB.get("savings"),
        fd: DB.get("fd"),
        stocks: DB.get("stocks"),
        mf: DB.get("mf"),
        retirals: DB.get("retirals"),
        bonds: DB.get("bonds"),
        commodities: DB.get("commodities"),
        pms: DB.get("pms"),
        property: DB.get("property"),
        loans: DB.get("loans"),
        insurance: DB.get("insurance"),
        snapshots: DB.get("snapshots")
      };

      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `MyCFO_Full_Backup_${new Date().toISOString().split('T')[0]}.json`;
      link.click();
      URL.revokeObjectURL(url);
      if (showToast) showToast("Full JSON Database backup exported successfully!", "success");
    } catch (err) {
      console.error("Export error:", err);
      if (showToast) showToast("Export failed: " + err.message, "error");
    }
  };

  // Import JSON Backup
  const handleImportJSON = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = JSON.parse(evt.target.result);
        if (data.owners && Array.isArray(data.owners)) {
          await DB.set("owners", data.owners);
          if (setOwners) setOwners(data.owners);
        }

        const keys = ["savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "pms", "property", "loans", "insurance", "snapshots"];
        for (const key of keys) {
          if (data[key] && Array.isArray(data[key])) {
            await DB.set(key, data[key]);
          }
        }

        if (showToast) showToast("Data restored successfully! Reloading...", "success");
        setTimeout(() => window.location.reload(), 1500);
      } catch (err) {
        console.error("Import error:", err);
        if (showToast) showToast("Import failed: " + err.message, "error");
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Clear Database
  const handleClearAll = async () => {
    if (!window.confirm("⚠️ WARNING: This will permanently delete ALL financial records. Are you sure?")) return;
    const keys = ["owners", "savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "pms", "property", "loans", "insurance", "snapshots"];
    for (const key of keys) {
      await DB.set(key, []);
    }
    if (setOwners) setOwners([]);
    if (showToast) showToast("All data cleared successfully! Reloading...", "success");
    setTimeout(() => window.location.reload(), 1000);
  };

  // Comprehensive Master Export (Multi-Sheet Color-Coded Workbook with Snapshot Comparisons)
  const handleExportComprehensiveCSV = () => {
    const snapshotLabel = activeSnapshot ? (activeSnapshot.date_formatted || activeSnapshot.snapshotDate) : 'Live_Data';
    const dateStr = new Date().toISOString().split('T')[0];
    const filename = `MyCFO_Master_Financial_Report_${snapshotLabel}_${dateStr}.xlsx`;

    // ──────────────────────────────────────────────────────────────────────────
    // SHEET 1: EXECUTIVE SUMMARY & FINANCIAL KPIS
    // ──────────────────────────────────────────────────────────────────────────
    const sheet1Headers = ['Metric / Financial Indicator', 'Category / Dimension', 'Scope', `Value (${currencySymbol})`, 'Benchmark / Context', 'Status'];
    const sheet1Rows = [
      ['Total Family Net Worth', 'Net Surplus (Assets − Debt)', 'All Entities', portfolioData.netWorth, 'Baseline Solvency', 'ACTIVE'],
      ['Total Gross Assets', 'Portfolio Capitalization', 'All Entities', portfolioData.totalAssets, 'Asset Base', 'ACTIVE'],
      ['Total Outstanding Debt', 'Liabilities & Borrowings', 'All Entities', portfolioData.totalLiabilities, `Debt-to-Asset: ${((portfolioData.totalLiabilities / (portfolioData.totalAssets || 1)) * 100).toFixed(1)}%`, portfolioData.totalLiabilities > 0 ? 'ACTIVE DEBT' : 'DEBT FREE'],
      ['Total Monthly EMI Outflow', 'Monthly Debt Servicing', 'All Entities', portfolioData.totalMonthlyEMI, 'Monthly Cashflow', 'CURRENT'],
      ['Total Life & Health Cover', 'Sum Assured Protection', 'All Entities', portfolioData.totalSumAssured, `Annual Premium: ${currencySymbol}${portfolioData.totalAnnualPremium}`, 'PROTECTED'],
      ['Total Retirement Corpus', 'Provident, NPS & Gratuity', 'All Entities', portfolioData.totalRetiralsCorpus, 'Accumulation Phase', 'COMPOUNDING'],
      ['Liquid Assets Pool', 'Bank, FDs, Stocks, MFs, Gold', 'All Entities', portfolioData.savings + portfolioData.fd + portfolioData.stocks + portfolioData.mf + portfolioData.commodities, 'High Liquidity Buffer', 'LIQUID'],
      ['Non-Liquid Capital', 'Real Estate, PMS & Private Equity', 'All Entities', portfolioData.property + portfolioData.pms + portfolioData.bonds, 'Illiquid Long Term', 'NON-LIQUID']
    ];
    const sheet1Summary = ['PORTFOLIO TOTAL NET WORTH', 'FAMILY WEALTH BASE', '', portfolioData.netWorth, '', 'CERTIFIED AUDIT'];

    // ──────────────────────────────────────────────────────────────────────────
    // SHEET 2: SNAPSHOT PROGRESSION & COMPARISON EVOLUTION
    // ──────────────────────────────────────────────────────────────────────────
    const sortedSnaps = [...snapshotsList].sort((a, b) => {
      const da = new Date(a.snapshotDate || a.date || a.timestamp || 0).getTime();
      const db = new Date(b.snapshotDate || b.date || b.timestamp || 0).getTime();
      return da - db;
    });

    const sheet2Headers = [
      'Snapshot Date',
      'Snapshot Label',
      `Net Worth (${currencySymbol})`,
      `Change vs Previous (${currencySymbol})`,
      'Growth (%)',
      `Gross Assets (${currencySymbol})`,
      `Total Debt (${currencySymbol})`,
      `Stocks (${currencySymbol})`,
      `Mutual Funds (${currencySymbol})`,
      `Fixed Deposits (${currencySymbol})`,
      `Real Estate (${currencySymbol})`,
      `Gold / Commodities (${currencySymbol})`,
      `Retirals (${currencySymbol})`,
      `Savings Bank (${currencySymbol})`
    ];

    let prevNw = null;
    const sheet2Rows = sortedSnaps.map((snap) => {
      const snapDate = snap.date_formatted || snap.snapshotDate || snap.date || 'Snapshot';
      const snapLabel = snap.label || snap.name || snapDate;
      const snapNw = Number(snap.netWorth ?? snap.totals?.netWorth ?? snap.totalNetWorth ?? 0);
      const snapAssets = Number(snap.totalAssets ?? snap.totals?.totalAssets ?? 0);
      const snapDebt = Number(snap.totalLiabilities ?? snap.totals?.totalLiabilities ?? snap.debt ?? 0);

      const snapStocks = Number(snap.stocks ?? snap.totals?.stocks ?? 0);
      const snapMf = Number(snap.mf ?? snap.totals?.mf ?? 0);
      const snapFd = Number(snap.fd ?? snap.totals?.fd ?? 0);
      const snapProp = Number(snap.property ?? snap.totals?.property ?? 0);
      const snapGold = Number(snap.commodities ?? snap.totals?.commodities ?? 0);
      const snapRet = Number(snap.retirals ?? snap.totals?.retirals ?? 0);
      const snapSav = Number(snap.savings ?? snap.totals?.savings ?? 0);

      let deltaChange = 0;
      let pctChange = '—';
      if (prevNw !== null) {
        deltaChange = snapNw - prevNw;
        const pct = prevNw !== 0 ? ((deltaChange / prevNw) * 100) : 0;
        pctChange = `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
      }
      prevNw = snapNw;

      return [
        snapDate,
        snapLabel,
        snapNw,
        deltaChange,
        pctChange,
        snapAssets,
        snapDebt,
        snapStocks,
        snapMf,
        snapFd,
        snapProp,
        snapGold,
        snapRet,
        snapSav
      ];
    });

    // Add Live comparison row at the end of Sheet 2
    if (sortedSnaps.length > 0) {
      const lastSnapNw = sortedSnaps[sortedSnaps.length - 1]?.netWorth || 0;
      const liveDelta = portfolioData.netWorth - lastSnapNw;
      const livePct = lastSnapNw !== 0 ? ((liveDelta / lastSnapNw) * 100).toFixed(2) + '%' : '—';
      sheet2Rows.push([
        'LIVE (Real-Time)',
        'Active Portfolio Balance',
        portfolioData.netWorth,
        liveDelta,
        livePct,
        portfolioData.totalAssets,
        portfolioData.totalLiabilities,
        portfolioData.stocks,
        portfolioData.mf,
        portfolioData.fd,
        portfolioData.property,
        portfolioData.commodities,
        portfolioData.retirals,
        portfolioData.savings
      ]);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // SHEET 3: ASSET ALLOCATION & CATEGORY BREAKDOWN
    // ──────────────────────────────────────────────────────────────────────────
    const assetCategories = [
      { name: 'Stocks & Direct Equities', val: portfolioData.stocks, tier: 'Liquid', risk: 'High Growth' },
      { name: 'Mutual Funds', val: portfolioData.mf, tier: 'Liquid', risk: 'Moderate / High Growth' },
      { name: 'Fixed Deposits', val: portfolioData.fd, tier: 'Semi-Liquid', risk: 'Capital Protection' },
      { name: 'Bonds & Debentures', val: portfolioData.bonds, tier: 'Semi-Liquid', risk: 'Fixed Income' },
      { name: 'Commodities (Gold & Silver)', val: portfolioData.commodities, tier: 'Liquid', risk: 'Hedge / Inflation Shield' },
      { name: 'Real Estate & Land', val: portfolioData.property, tier: 'Illiquid', risk: 'Real Assets' },
      { name: 'PMS & Alternative Investments', val: portfolioData.pms, tier: 'Semi-Liquid', risk: 'Alternative Alpha' },
      { name: 'Retirement Benefits (EPF/NPS)', val: portfolioData.totalRetiralsCorpus, tier: 'Locked until Retirement', risk: 'Pillar 1 Security' },
      { name: 'Savings Accounts (Cash)', val: portfolioData.savings, tier: 'Instant Cash', risk: 'Zero Risk' }
    ];

    const sheet3Headers = ['Asset Category', `Current Holding Value (${currencySymbol})`, 'Portfolio Weight (%)', 'Liquidity Tier', 'Risk Profile', 'Status'];
    const sheet3Rows = assetCategories.map(cat => {
      const wt = portfolioData.totalAssets > 0 ? ((cat.val / portfolioData.totalAssets) * 100).toFixed(2) + '%' : '0.00%';
      return [cat.name, cat.val, wt, cat.tier, cat.risk, cat.val > 0 ? 'ACTIVE' : 'EMPTY'];
    });
    const sheet3Summary = ['TOTAL ASSET CAPITALIZATION', portfolioData.totalAssets, '100.00%', 'All Classes', 'Blended Wealth', 'BALANCED'];

    // ──────────────────────────────────────────────────────────────────────────
    // SHEET 4: FAMILY MEMBER & OWNER BREAKDOWN
    // ──────────────────────────────────────────────────────────────────────────
    const sheet4Headers = ['Family Member / Entity', 'Relationship', 'Age', 'PAN / Tax ID', `Total Net Worth (${currencySymbol})`, `Total Assets (${currencySymbol})`, `Total Debt (${currencySymbol})`, 'Primary Owner'];
    const sheet4Rows = (owners || []).map(o => {
      const ownerSavings = (DB.get('savings') || []).filter(i => i.owner_id === o.id || i.owner === o.id).reduce((s, a) => s + Number(a.balance || 0), 0);
      const ownerFd = (DB.get('fd') || []).filter(i => i.owner_id === o.id || i.owner === o.id).reduce((s, a) => s + Number(a.principal || a.amount || 0), 0);
      const ownerStocks = (DB.get('stocks') || []).filter(i => i.owner_id === o.id || i.owner === o.id).reduce((s, a) => s + (Number(a.qty || a.quantity || 0) * Number(a.cmp || a.price || 0)), 0);
      const ownerMf = (DB.get('mf') || []).filter(i => i.owner_id === o.id || i.owner === o.id).reduce((s, a) => s + Number(a.current_value || a.marketValue || (Number(a.units || 0) * Number(a.current_nav || a.nav || 0))), 0);
      const ownerProp = (DB.get('property') || []).filter(i => i.owner_id === o.id || i.owner === o.id).reduce((s, a) => s + Number(a.currentValue || a.marketValue || 0), 0);
      const ownerLoans = (DB.get('loans') || []).filter(i => i.owner_id === o.id || i.owner === o.id && isLoanActive(i)).reduce((s, a) => s + Number(a.current_outstanding || a.outstanding || 0), 0);

      const totalOwnerAssets = ownerSavings + ownerFd + ownerStocks + ownerMf + ownerProp;
      const totalOwnerNw = totalOwnerAssets - ownerLoans;

      return [
        o.name || 'Member',
        o.relationship || 'Self',
        o.age || '—',
        o.pan || '—',
        totalOwnerNw,
        totalOwnerAssets,
        ownerLoans,
        o.is_primary ? 'YES (Primary)' : 'NO'
      ];
    });
    const sheet4Summary = ['FAMILY TOTAL', `${owners.length} Members`, '', '', portfolioData.netWorth, portfolioData.totalAssets, portfolioData.totalLiabilities, 'ALL MEMBERS'];

    // ──────────────────────────────────────────────────────────────────────────
    // SHEET 5: COMPREHENSIVE DETAILED HOLDINGS LEDGER (ALL ASSET CLASSES)
    // ──────────────────────────────────────────────────────────────────────────
    const sheet5Headers = ['Asset Class', 'Asset / Symbol / Scheme Name', 'Category / Subtype', 'Owner / Entity', 'Holdings Qty / Units', `Invested / Purchase (${currencySymbol})`, `Current Value (${currencySymbol})`, `Unrealized Gain / Loss (${currencySymbol})`, 'Status'];
    const sheet5Rows = [];

    // Stocks
    (DB.get('stocks') || []).forEach(st => {
      const owner = owners.find(o => o.id === st.owner_id || o.id === st.owner);
      const qty = Number(st.qty || st.quantity || 0);
      const buyPrice = Number(st.avg_price || st.buy_price || st.purchasePrice || 0);
      const cmp = Number(st.cmp || st.price || buyPrice);
      const invested = qty * buyPrice;
      const currVal = qty * cmp;
      const pl = currVal - invested;
      sheet5Rows.push(['Stocks', st.symbol || st.name || 'Equity', st.category || 'Large Cap', owner?.name || 'Primary Member', qty, invested, currVal, pl, 'HOLDING']);
    });

    // Mutual Funds
    (DB.get('mf') || []).forEach(m => {
      const owner = owners.find(o => o.id === m.owner_id || o.id === m.owner);
      const units = Number(m.units || 0);
      const buyNav = Number(m.purchase_nav || m.nav || 0);
      const curNav = Number(m.current_nav || m.nav || buyNav);
      const invested = Number(m.invested_amount || m.investmentAmount || (units * buyNav));
      const currVal = Number(m.current_value || m.marketValue || (units * curNav));
      const pl = currVal - invested;
      sheet5Rows.push(['Mutual Funds', m.scheme_name || m.name || 'Mutual Fund Scheme', m.category || 'Equity', owner?.name || 'Primary Member', units, invested, currVal, pl, 'ACTIVE SIP']);
    });

    // Fixed Deposits
    (DB.get('fd') || []).forEach(f => {
      const owner = owners.find(o => o.id === f.owner_id || o.id === f.owner);
      const principal = Number(f.principal || f.amount || 0);
      const maturity = Number(f.maturity_amount || f.maturityAmt || principal);
      sheet5Rows.push(['Fixed Deposits', `${f.bank_name || f.bank || 'Bank'} FD`, f.category || 'Cumulative', owner?.name || 'Primary Member', 1, principal, maturity, maturity - principal, 'ACTIVE FD']);
    });

    // Real Estate
    (DB.get('property') || []).forEach(p => {
      const owner = owners.find(o => o.id === p.owner_id || o.id === p.owner);
      const purchaseVal = Number(p.purchaseValue || p.cost || 0);
      const currVal = Number(p.currentValue || p.marketValue || purchaseVal);
      sheet5Rows.push(['Real Estate', p.propertyName || p.name || 'Property Asset', p.type || 'Residential', owner?.name || 'Primary Member', 1, purchaseVal, currVal, currVal - purchaseVal, 'OCCUPIED']);
    });

    // ──────────────────────────────────────────────────────────────────────────
    // SHEET 6: LOANS & LIABILITIES SCHEDULE
    // ──────────────────────────────────────────────────────────────────────────
    const sheet6Headers = ['Loan Facility Name', 'Loan Type', 'Lender / Bank', 'Borrower / Entity', `Sanctioned Limit (${currencySymbol})`, `Current Outstanding (${currencySymbol})`, `Monthly EMI (${currencySymbol})`, 'Interest Rate (%)', 'Tenure / End Date', 'Status'];
    const sheet6Rows = loansList.map(l => {
      const owner = owners.find(o => o.id === l.owner_id || o.id === l.owner);
      const sanctioned = Number(l.sanctioned_amount || l.sanctionedAmount || l.original_amount || 0);
      const outstanding = Number(l.current_outstanding || l.outstanding || 0);
      const emi = Number(l.EMI || l.emi || l.monthlyEMI || 0);
      const rate = Number(l.rate || l.interest_rate || l.interestRate || 0);
      return [
        l.name || l.loanName || 'Loan Facility',
        l.loanType || l.loan_type || 'Term Loan',
        l.bank_name || l.bank || l.lender || 'Bank',
        owner?.name || 'Primary Member',
        sanctioned,
        outstanding,
        emi,
        `${rate}%`,
        l.end_date || l.maturity_date || '—',
        calculateLoanStatus(l)
      ];
    });
    const sheet6Summary = ['TOTAL LIABILITIES', '', '', '', calculateTotalSanctioned(loansList), portfolioData.totalLiabilities, portfolioData.totalMonthlyEMI, '', '', 'ACTIVE DEBT'];

    // ──────────────────────────────────────────────────────────────────────────
    // SHEET 7: INSURANCE & RISK PROTECTION
    // ──────────────────────────────────────────────────────────────────────────
    const sheet7Headers = ['Policy Name / Plan', 'Insurance Type', 'Insurer / Company', 'Insured Member', `Sum Assured (${currencySymbol})`, `Annual Premium (${currencySymbol})`, 'Frequency', 'Policy No.', 'Status'];
    const sheet7Rows = insuranceList.map(i => {
      const owner = owners.find(o => o.id === i.owner_id || o.id === i.ownerId);
      const cover = Number(i.sumAssured ?? i.sum_assured ?? i.coverage ?? 0);
      const prem = Number(i.premiumAmount ?? i.premium ?? i.annualPremium ?? 0);
      return [
        i.policyName || i.name || 'Insurance Plan',
        i.policyType || i.type || 'Term Life',
        i.insurer || i.company || 'Life Insurer',
        owner?.name || 'Primary Member',
        cover,
        prem,
        i.premiumFrequency || 'Annual',
        i.policyNumber || i.policy_number || '—',
        i.status || 'Active'
      ];
    });
    const sheet7Summary = ['TOTAL PROTECTION COVER', '', '', '', portfolioData.totalSumAssured, portfolioData.totalAnnualPremium, '', '', 'COVERED'];

    // Compile into Multi-Sheet Workbook
    exportMultiSheetWorkbook({
      filename,
      sheets: [
        {
          sheetName: '1. Executive Summary',
          title: `MyCFO — Executive Financial Audit (${snapshotLabel})`,
          subtitle: `Total Family Net Worth: ${currencySymbol}${portfolioData.netWorth.toLocaleString(isUS ? 'en-US' : 'en-IN')} | Total Assets: ${currencySymbol}${portfolioData.totalAssets.toLocaleString(isUS ? 'en-US' : 'en-IN')} | Total Debt: ${currencySymbol}${portfolioData.totalLiabilities.toLocaleString(isUS ? 'en-US' : 'en-IN')}`,
          headers: sheet1Headers,
          rows: sheet1Rows,
          summaryRow: sheet1Summary,
          columnMeta: { 3: { align: 'right' }, 5: { type: 'status' } }
        },
        {
          sheetName: '2. Snapshot Evolution',
          title: 'MyCFO — Historical Snapshot Progression & Growth Evolution',
          subtitle: `${sortedSnaps.length} Historical Snapshots Tracked | Side-by-Side Progression & Net Worth Delta (${currencySymbol} & %)`,
          headers: sheet2Headers,
          rows: sheet2Rows,
          columnMeta: {
            2: { align: 'right' },
            3: { type: 'gainLoss', align: 'right' },
            4: { type: 'gainLoss', align: 'center' },
            5: { align: 'right' },
            6: { align: 'right' },
            7: { align: 'right' },
            8: { align: 'right' },
            9: { align: 'right' },
            10: { align: 'right' },
            11: { align: 'right' },
            12: { align: 'right' },
            13: { align: 'right' }
          }
        },
        {
          sheetName: '3. Asset Allocation',
          title: 'MyCFO — Strategic Asset Allocation & Liquidity Tiers',
          subtitle: `Total Capitalization: ${currencySymbol}${portfolioData.totalAssets.toLocaleString(isUS ? 'en-US' : 'en-IN')} | Across 9 Core Asset Classes`,
          headers: sheet3Headers,
          rows: sheet3Rows,
          summaryRow: sheet3Summary,
          columnMeta: { 1: { align: 'right' }, 2: { align: 'center' }, 5: { type: 'status' } }
        },
        {
          sheetName: '4. Family Ownership',
          title: 'MyCFO — Family Entity Ownership & Member Distribution',
          subtitle: `Total Family Wealth: ${currencySymbol}${portfolioData.netWorth.toLocaleString(isUS ? 'en-US' : 'en-IN')} | Across ${owners.length} Members`,
          headers: sheet4Headers,
          rows: sheet4Rows,
          summaryRow: sheet4Summary,
          columnMeta: { 4: { align: 'right' }, 5: { align: 'right' }, 6: { align: 'right' }, 7: { align: 'center' } }
        },
        {
          sheetName: '5. Detailed Holdings',
          title: 'MyCFO — Granular Master Holdings Ledger',
          subtitle: `${sheet5Rows.length} Total Registered Asset Positions`,
          headers: sheet5Headers,
          rows: sheet5Rows,
          columnMeta: { 4: { align: 'right' }, 5: { align: 'right' }, 6: { align: 'right' }, 7: { type: 'gainLoss', align: 'right' }, 8: { type: 'status' } }
        },
        {
          sheetName: '6. Liabilities Schedule',
          title: 'MyCFO — Debt Servicing & Amortization Schedule',
          subtitle: `Total Outstanding Debt: ${currencySymbol}${portfolioData.totalLiabilities.toLocaleString(isUS ? 'en-US' : 'en-IN')} | Monthly EMI: ${currencySymbol}${portfolioData.totalMonthlyEMI.toLocaleString(isUS ? 'en-US' : 'en-IN')}`,
          headers: sheet6Headers,
          rows: sheet6Rows,
          summaryRow: sheet6Summary,
          columnMeta: { 4: { align: 'right' }, 5: { align: 'right' }, 6: { align: 'right' }, 9: { type: 'status' } }
        },
        {
          sheetName: '7. Insurance Portfolio',
          title: 'MyCFO — Life, Health & Protection Risk Portfolio',
          subtitle: `Total Sum Assured: ${currencySymbol}${portfolioData.totalSumAssured.toLocaleString(isUS ? 'en-US' : 'en-IN')} | Annual Outflow: ${currencySymbol}${portfolioData.totalAnnualPremium.toLocaleString(isUS ? 'en-US' : 'en-IN')}`,
          headers: sheet7Headers,
          rows: sheet7Rows,
          summaryRow: sheet7Summary,
          columnMeta: { 4: { align: 'right' }, 5: { align: 'right' }, 8: { type: 'status' } }
        }
      ]
    });

    if (showToast) showToast("Master Multi-Sheet Financial Audit with Snapshot Comparisons exported to Excel!", "success");
  };

  // Generate Professional Tax Report (PDF)
  const handleGenerateTaxReport = async (overrideFY) => {
    const fyToUse = overrideFY || selectedTaxFY;
    try {
      setGeneratingTaxPdf(true);
      const activeOwnerObj = selectedTaxOwner !== 'ALL' ? owners.find(o => String(o.id) === String(selectedTaxOwner)) : null;
      const userName = activeOwnerObj ? activeOwnerObj.name : (owners[0]?.name ? `${owners[0].name} & Family` : 'Family Portfolio Client');

      const taxData = await aggregateAllTaxData(DB.get.bind(DB), fyToUse, selectedTaxOwner);
      const pdfBytes = await generateTaxReportPDF(taxData, fyToUse, userName);

      if (typeof window !== 'undefined' && window.api?.isElectron && typeof window.api?.tax?.generateReport === 'function') {
        let binary = '';
        const len = pdfBytes.byteLength;
        for (let i = 0; i < len; i++) {
          binary += String.fromCharCode(pdfBytes[i]);
        }
        const base64 = btoa(binary);

        const res = await window.api.tax.generateReport({
          financialYear: fyToUse,
          pdfBase64: base64
        });

        if (res && res.success) {
          if (showToast) showToast(`Tax Computation Statement saved to Downloads (${res.fileName || 'PDF'})`, 'success');
        } else {
          await downloadTaxReportInBrowser(pdfBytes, fyToUse, userName);
          if (showToast) showToast(`Tax Report (FY ${fyToUse}) downloaded successfully!`, 'success');
        }
      } else {
        await downloadTaxReportInBrowser(pdfBytes, fyToUse, userName);
        if (showToast) showToast(`Tax Report (FY ${fyToUse}) downloaded successfully!`, 'success');
      }
    } catch (err) {
      console.error('Tax PDF generation failed:', err);
      if (showToast) showToast('Failed to generate Tax Report: ' + err.message, 'error');
    } finally {
      setGeneratingTaxPdf(false);
    }
  };

  return (
    <div className="w-full text-[#191c1a] antialiased">
      <div className="w-full py-2">

        {/* Header Section */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Reports &amp; Analytics Workspace</h1>
            <p className="text-sm text-[#404944] mt-1">
              Audit wealth distribution, itemized asset modules, active loan liabilities, historical snapshots, and data backups.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto pb-1 max-w-full">
            {/* Snapshot Date Selector Dropdown */}
            <div className="inline-flex items-center gap-2 bg-[#f8faf6] border border-[#bec9c2] px-3.5 py-2 rounded-xl text-xs font-semibold text-[#191c1a] shadow-2xs whitespace-nowrap shrink-0">
              <span className="material-symbols-outlined text-[#004532] text-[17px]">history</span>
              <span className="text-[11px] font-bold text-[#404944] uppercase tracking-wider">Report Version:</span>
              <select
                value={selectedSnapshotId}
                onChange={(e) => setSelectedSnapshotId(e.target.value)}
                className="bg-transparent border-none outline-none font-extrabold text-xs text-[#002d1f] cursor-pointer max-w-[220px]"
              >
                <option value="LIVE">Live Real-Time Data (Current)</option>
                {snapshotsList.map((snap) => (
                  <option key={snap.id} value={snap.id}>
                    Snapshot: {fmtSnapshotDateTime(snap)} — {snap.owner_name || 'Family'} ({fmtCurr(snap.netWorth || snap.totalAssets, true)})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportComprehensiveCSV}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[17px] text-[#004532]">download</span>
              <span>Export Report (Excel)</span>
            </button>


          </div>
        </header>

        {/* Historical Snapshot Notification Banner */}
        {selectedSnapshotId !== 'LIVE' && activeSnapshot && (
          <div className="bg-[#fefce8] border border-[#fef08a] rounded-xl p-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-3 text-[#854d0e]">
              <span className="material-symbols-outlined text-2xl">history_toggle_off</span>
              <div>
                <h4 className="font-extrabold text-xs uppercase tracking-wider m-0">
                  Historical Portfolio Snapshot Report — {fmtSnapshotDateTime(activeSnapshot)}
                </h4>
                <p className="text-[11px] opacity-90 m-0 mt-0.5">
                  Captured for <strong>{activeSnapshot.owner_name || 'All Family Members'}</strong> • Historical Net Worth: <strong>{fmtCurr(activeSnapshot.netWorth || activeSnapshot.totalAssets, true)}</strong> • Risk Tier: Low {activeSnapshot.lowRiskPct || 0}% | Mod {activeSnapshot.modRiskPct || 0}% | High {activeSnapshot.highRiskPct || 0}%
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {activeSnapshot.imageData && (
                <button
                  type="button"
                  onClick={() => setPreviewModalImg(activeSnapshot.imageData)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#fef08a] text-[#854d0e] rounded-lg text-xs font-bold hover:bg-[#fefce8] cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">image</span>
                  View Snapshot Certificate
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedSnapshotId('LIVE')}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-[#002d1f] text-white rounded-lg text-xs font-bold hover:bg-[#002116] border-none cursor-pointer w-fit"
              >
                <span className="material-symbols-outlined text-sm">swap_horiz</span>
                Switch to Live Data
              </button>
            </div>
          </div>
        )}

        {/* 5-KPI Metric Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 mb-8">
          
          {/* KPI 1: NET WORTH */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">
              {selectedSnapshotId === 'LIVE' ? 'NET WORTH' : 'HISTORICAL NET WORTH'}
            </p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#002d1f] tracking-tight">
                {fmtCurr(portfolioData.netWorth, true)}
              </h3>
              <p className="text-[#1b6b51] text-[10px] font-bold mt-2">
                Assets minus Liabilities
              </p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#002d1f]" style={{ width: '100%' }}></div>
            </div>
          </div>

          {/* KPI 2: TOTAL ASSETS */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">TOTAL ASSETS</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {fmtCurr(portfolioData.totalAssets, true)}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">
                Across 9 Asset Classes
              </p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#1b6b51]" style={{ width: '100%' }}></div>
            </div>
          </div>

          {/* KPI 3: TOTAL LIABILITIES & LOANS (Fully Integrated) */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#ba1a1a]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <div>
              <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">TOTAL LIABILITIES</p>
              <h3 className="text-2xl font-black text-[#ba1a1a] tracking-tight">
                {fmtCurr(portfolioData.totalLiabilities, true)}
              </h3>
            </div>
            <div className="mt-2">
              <div className="flex justify-between items-center text-[10px] text-[#404944] mb-1">
                <span>Sanctioned: <strong>{fmtCurr(portfolioData.totalSanctioned, true)}</strong></span>
                <span className="text-[#1b6b51] font-bold">Repaid: {fmtCurr(portfolioData.principalRepaid, true)} ({portfolioData.principalRepaidPct}%)</span>
              </div>
              <div className="h-1.5 w-full bg-[#ecefeb] rounded-full overflow-hidden flex">
                <div className="h-full bg-[#1b6b51]" style={{ width: `${Math.min(100, Math.max(0, Number(portfolioData.principalRepaidPct)))}%` }} title="Principal Repaid"></div>
                <div className="h-full bg-[#ba1a1a]" style={{ width: `${Math.min(100, Math.max(0, 100 - Number(portfolioData.principalRepaidPct)))}%` }} title="Outstanding Debt"></div>
              </div>
            </div>
          </div>

          {/* KPI 4: INSURANCE RISK COVER */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">INSURANCE SUM ASSURED</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#004532] tracking-tight">
                {fmtCurr(portfolioData.totalSumAssured, true)}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">{insuranceList.length} Policies Active</p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#004532]" style={{ width: '100%' }}></div>
            </div>
          </div>

          {/* KPI 5: RETIREMENT CORPUS */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">RETIREMENT CORPUS</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#725c00] tracking-tight">
                {fmtCurr(portfolioData.totalRetiralsCorpus, true)}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">{fmtCurr(portfolioData.totalRetiralsSip)} / mo SIP</p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#725c00]" style={{ width: '100%' }}></div>
            </div>
          </div>

        </div>

        {/* Professional Tax Report Generator Hub (Hidden from UI, preserved in backend for future implementation) */}
        {SHOW_TAX_COMPUTATION_SECTION && (
          <div className="bg-gradient-to-br from-[#f8faf6] via-white to-[#f0fdf4] border border-[#004532]/25 rounded-2xl p-6 shadow-sm mb-8 relative overflow-hidden">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5 pb-5 border-b border-[#e1e3e0]">
            
            {/* Left Title & Description */}
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#002d1f] flex items-center justify-center text-[#b3efd4] shadow-sm shrink-0 ring-4 ring-[#002d1f]/5">
                <span className="material-symbols-outlined text-2xl">account_balance</span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <h3 className="font-black text-[#002d1f] text-base sm:text-lg tracking-tight m-0 leading-tight">
                    CA-Grade Tax Computation Statement &amp; Schedules
                  </h3>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black bg-[#002d1f] text-[#b3efd4] uppercase tracking-wider shadow-2xs shrink-0 border border-[#b3efd4]/20">
                    <span className="w-2 h-2 rounded-full bg-[#b3efd4] animate-pulse"></span>
                    FY {selectedTaxFY} • AY {parseInt(selectedTaxFY.split('-')[0]) + 1}-{String(parseInt(selectedTaxFY.split('-')[0]) + 2).slice(-2)}
                  </span>
                </div>
                <p className="text-xs text-[#404944] m-0 mt-1.5 font-medium leading-relaxed max-w-xl">
                  {taxViewMode === 'STATUTORY'
                    ? `Statutory FY Filing: Taxes apply strictly to realized trades sold in FY ${selectedTaxFY} and interest earned (FD/Savings principal is 100% exempt).`
                    : `Projected Planning: Showing notional tax liability if all active holdings in the portfolio were liquidated today.`}
                </p>
              </div>
            </div>

            {/* Right Controls Toolbar */}
            <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap shrink-0">
              
              {/* Statutory vs Projected Mode Toggle */}
              <div className="inline-flex items-center bg-[#ecefeb] p-1 rounded-xl border border-[#bec9c2]/60">
                <button
                  type="button"
                  onClick={() => setTaxViewMode('STATUTORY')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-none ${
                    taxViewMode === 'STATUTORY'
                      ? 'bg-[#002d1f] text-white shadow-xs'
                      : 'bg-transparent text-[#404944] hover:text-[#002d1f]'
                  }`}
                  title="Actual tax payable for FY filing (trades sold in FY only)"
                >
                  Statutory FY Filing
                </button>
                <button
                  type="button"
                  onClick={() => setTaxViewMode('PROJECTED')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-none ${
                    taxViewMode === 'PROJECTED'
                      ? 'bg-[#002d1f] text-white shadow-xs'
                      : 'bg-transparent text-[#404944] hover:text-[#002d1f]'
                  }`}
                  title="Projected tax liability if all current holdings were sold today"
                >
                  Projected Portfolio
                </button>
              </div>

              {/* Financial Year Selector */}
              <div className="inline-flex items-center gap-2.5 bg-white border border-[#bec9c2] hover:border-[#002d1f]/50 h-11 px-3.5 rounded-xl text-xs shadow-2xs transition-all">
                <span className="material-symbols-outlined text-[18px] text-[#004532] shrink-0">calendar_today</span>
                <div className="flex flex-col text-left">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-[#5c6460] leading-none">Financial Year</span>
                  <select
                    value={selectedTaxFY}
                    onChange={(e) => setSelectedTaxFY(e.target.value)}
                    className="bg-transparent border-none outline-none font-black text-xs text-[#002d1f] cursor-pointer pr-1 leading-normal mt-0.5"
                  >
                    {getLastFiveFinancialYears().map(fy => (
                      <option key={fy} value={fy}>FY {fy} (AY {parseInt(fy.split('-')[0]) + 1}-{String(parseInt(fy.split('-')[0]) + 2).slice(-2)})</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Taxpayer Filter */}
              <div className="inline-flex items-center gap-2.5 bg-white border border-[#bec9c2] hover:border-[#002d1f]/50 h-11 px-3.5 rounded-xl text-xs shadow-2xs transition-all">
                <span className="material-symbols-outlined text-[18px] text-[#004532] shrink-0">person</span>
                <div className="flex flex-col text-left">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-[#5c6460] leading-none">Taxpayer</span>
                  <select
                    value={selectedTaxOwner}
                    onChange={(e) => setSelectedTaxOwner(e.target.value)}
                    className="bg-transparent border-none outline-none font-black text-xs text-[#002d1f] cursor-pointer pr-1 leading-normal mt-0.5 max-w-[170px] truncate"
                  >
                    <option value="ALL">All Members (Family)</option>
                    {owners.map(o => (
                      <option key={o.id} value={o.id}>{o.name} ({o.relationship || 'Self'})</option>
                    ))}
                  </select>
                </div>
              </div>



            </div>
          </div>

          {/* Quick Metrics Strip */}
          {taxPreview && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-5">
              {/* Card 1: Equity STCG */}
              <div className="bg-white/90 border border-[#e1e3e0] hover:border-[#002d1f]/30 rounded-xl p-3.5 shadow-2xs transition-all flex flex-col justify-between">
                <div>
                  <p className="text-[10px] font-bold text-[#404944] uppercase tracking-wider m-0">
                    {taxViewMode === 'STATUTORY' ? 'Realized STCG (@20%)' : 'Unrealized STCG (@20%)'}
                  </p>
                  <h4 className="text-base font-black text-[#191c1a] m-0 mt-1 tracking-tight">
                    {formatINR(taxViewMode === 'STATUTORY' ? (taxPreview.realizedSummary?.stcgNet || 0) : (taxPreview.unrealizedSummary?.stcgNet || 0))}
                  </h4>
                </div>
                <span className="text-[9px] text-[#404944] font-semibold mt-1">
                  {taxViewMode === 'STATUTORY' ? 'Sales in FY u/s 111A' : 'Active <12m Holdings'}
                </span>
              </div>

              {/* Card 2: Equity LTCG */}
              <div className="bg-white/90 border border-[#e1e3e0] hover:border-[#002d1f]/30 rounded-xl p-3.5 shadow-2xs transition-all flex flex-col justify-between">
                <div>
                  <p className="text-[10px] font-bold text-[#404944] uppercase tracking-wider m-0">
                    {taxViewMode === 'STATUTORY' ? 'Realized LTCG (@12.5%)' : 'Unrealized LTCG (@12.5%)'}
                  </p>
                  <h4 className="text-base font-black text-[#191c1a] m-0 mt-1 tracking-tight">
                    {formatINR(taxViewMode === 'STATUTORY' ? (taxPreview.realizedSummary?.ltcgNet || 0) : (taxPreview.unrealizedSummary?.ltcgNet || 0))}
                  </h4>
                </div>
                <span className="text-[9px] text-[#004532] font-semibold mt-1">
                  {taxViewMode === 'STATUTORY' ? (isUS ? 'Statutory US Capital Gains Thresholds' : 'Exempt up to ₹1.25L u/s 112A') : 'Active ≥12m Holdings'}
                </span>
              </div>

              {/* Card 3: Debt Fund Gains or Total Unrealized Gains */}
              <div className="bg-white/90 border border-[#e1e3e0] hover:border-[#002d1f]/30 rounded-xl p-3.5 shadow-2xs transition-all flex flex-col justify-between">
                <div>
                  <p className="text-[10px] font-bold text-[#404944] uppercase tracking-wider m-0">
                    {taxViewMode === 'STATUTORY' ? 'Debt Fund Gains' : 'Total Unrealized Gains'}
                  </p>
                  <h4 className="text-base font-black text-[#725c00] m-0 mt-1 tracking-tight">
                    {formatINR(taxViewMode === 'STATUTORY' ? (taxPreview.realizedSummary?.debtGains || 0) : (taxPreview.unrealizedSummary?.totalUnrealizedGains || 0))}
                  </h4>
                </div>
                <span className="text-[9px] text-[#725c00] font-semibold mt-1">
                  {taxViewMode === 'STATUTORY' ? 'Taxed at Slab u/s 50AA' : 'Across Active Portfolio'}
                </span>
              </div>

              {/* Card 4: Interest Income */}
              <div className="bg-white/90 border border-[#e1e3e0] hover:border-[#002d1f]/30 rounded-xl p-3.5 shadow-2xs transition-all flex flex-col justify-between">
                <div>
                  <p className="text-[10px] font-bold text-[#404944] uppercase tracking-wider m-0">Interest Income</p>
                  <h4 className="text-base font-black text-[#191c1a] m-0 mt-1 tracking-tight">
                    {formatINR(taxPreview.summaryTotals?.interestTotal || 0)}
                  </h4>
                </div>
                <span className="text-[9px] text-[#404944] font-semibold mt-1">Interest Only (Principal Exempt)</span>
              </div>

              {/* Card 5: Eligible Deductions */}
              <div className="bg-white/90 border border-[#e1e3e0] hover:border-[#002d1f]/30 rounded-xl p-3.5 shadow-2xs transition-all flex flex-col justify-between">
                <div>
                  <p className="text-[10px] font-bold text-[#404944] uppercase tracking-wider m-0">Eligible Deductions</p>
                  <h4 className="text-base font-black text-[#004532] m-0 mt-1 tracking-tight">
                    {formatINR(taxPreview.summaryTotals?.totalDeductions || 0)}
                  </h4>
                </div>
                <span className="text-[9px] text-[#404944] font-semibold mt-1">80C, 80D, 80E, 24b</span>
              </div>

              {/* Card 6: Tax Liability */}
              <div className="bg-rose-50/90 border border-rose-200 hover:border-rose-300 rounded-xl p-3.5 shadow-2xs transition-all flex flex-col justify-between">
                <div>
                  <p className="text-[10px] font-bold text-rose-800 uppercase tracking-wider m-0">
                    {taxViewMode === 'STATUTORY' ? 'Statutory FY Tax' : 'Projected Total Tax'}
                  </p>
                  <h4 className="text-base font-black text-rose-700 m-0 mt-1 tracking-tight">
                    {formatINR(taxViewMode === 'STATUTORY' ? (taxPreview.realizedTaxLiability?.totalTaxLiability || 0) : (taxPreview.projectedTaxLiability?.totalTaxLiability || 0))}
                  </h4>
                </div>
                <span className="text-[9px] text-rose-600 font-semibold mt-1">
                  {taxViewMode === 'STATUTORY' ? 'Actual Tax for FY Filing' : 'If Portfolio Liquidated'}
                </span>
              </div>
            </div>
          )}
        </div>
        )}

        {/* Assets Section Breakdown (Liquid & Non-Liquid Assets side-by-side, dynamically synchronized with Report Version Snapshot) */}
        <div className="space-y-4 mb-8">
          
          {/* Section Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#e1e3e0]">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[#002d1f] text-2xl">account_balance_wallet</span>
              <div>
                <h2 className="text-lg font-black text-[#002d1f] tracking-tight m-0">
                  Asset Holdings Breakdown
                </h2>
                <p className="text-xs text-[#404944] m-0">
                  {selectedSnapshotId === 'LIVE' 
                    ? 'Real-time balance breakdown across Liquid and Non-Liquid asset categories.' 
                    : `Historical snapshot breakdown as of ${fmtSnapshotDateTime(activeSnapshot)}.`}
                </p>
              </div>
            </div>
            {selectedSnapshotId !== 'LIVE' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#fefce8] border border-[#fef08a] text-[#854d0e] rounded-full text-xs font-bold shadow-2xs">
                <span className="material-symbols-outlined text-sm">history</span>
                Showing Snapshot Data ({fmtCurr(portfolioData.totalAssets, true)} Total)
              </span>
            )}
          </div>

          {/* Side-by-Side 2-Column Grid: Liquid Assets (Left) | Non-Liquid Assets (Right with Vertical Scroll) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            
            {/* 1. Liquid Assets Column (Left) */}
            <section className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#e1e3e0]">
                <h3 className="text-sm font-extrabold text-[#191c1a] flex items-center gap-2 m-0">
                  <span className="material-symbols-outlined text-[#002d1f] text-lg">water_drop</span>
                  Liquid Assets
                </h3>
                <span className="text-[#002d1f] font-black text-xs px-3 py-1 bg-[#b3efd4]/30 rounded-full border border-[#002d1f]/10 font-numeric-data">
                  Total: {fmtCurr(assetSectionBreakdown.liquidTotal, true)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[480px] overflow-y-auto pr-1 custom-scrollbar">
                {/* Savings */}
                <div
                  onClick={() => onNavigateToSection?.('savings')}
                  className="bg-[#f8faf6] hover:bg-white border border-[#e1e3e0] hover:border-[#002d1f] rounded-xl p-3.5 shadow-2xs hover:shadow-xs transition-all text-left flex flex-col justify-between h-28 cursor-pointer group"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-1.5 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-8 h-8 flex items-center justify-center text-lg">
                    account_balance
                  </span>
                  <div>
                    <h4 className="text-[11px] font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors m-0">Savings</h4>
                    <p className="text-sm font-black text-[#191c1a] m-0 mt-0.5 tracking-tight font-numeric-data">
                      {fmtCurr(assetSectionBreakdown.savingsVal, true)}
                    </p>
                  </div>
                </div>

                {/* Fixed Deposits */}
                <div
                  onClick={() => onNavigateToSection?.('fd')}
                  className="bg-[#f8faf6] hover:bg-white border border-[#e1e3e0] hover:border-[#002d1f] rounded-xl p-3.5 shadow-2xs hover:shadow-xs transition-all text-left flex flex-col justify-between h-28 cursor-pointer group"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-1.5 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-8 h-8 flex items-center justify-center text-lg">
                    timer
                  </span>
                  <div>
                    <h4 className="text-[11px] font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors m-0">Fixed Deposits</h4>
                    <p className="text-sm font-black text-[#191c1a] m-0 mt-0.5 tracking-tight font-numeric-data">
                      {fmtCurr(assetSectionBreakdown.fdVal, true)}
                    </p>
                  </div>
                </div>

                {/* Stocks */}
                <div
                  onClick={() => onNavigateToSection?.('stocks')}
                  className="bg-[#f8faf6] hover:bg-white border border-[#e1e3e0] hover:border-[#002d1f] rounded-xl p-3.5 shadow-2xs hover:shadow-xs transition-all text-left flex flex-col justify-between h-28 cursor-pointer group"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-1.5 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-8 h-8 flex items-center justify-center text-lg">
                    show_chart
                  </span>
                  <div>
                    <h4 className="text-[11px] font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors m-0">Stocks</h4>
                    <p className="text-sm font-black text-[#191c1a] m-0 mt-0.5 tracking-tight font-numeric-data">
                      {fmtCurr(assetSectionBreakdown.stocksVal, true)}
                    </p>
                  </div>
                </div>

                {/* Mutual Funds */}
                <div
                  onClick={() => onNavigateToSection?.('mf')}
                  className="bg-[#f8faf6] hover:bg-white border border-[#e1e3e0] hover:border-[#002d1f] rounded-xl p-3.5 shadow-2xs hover:shadow-xs transition-all text-left flex flex-col justify-between h-28 cursor-pointer group"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-1.5 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-8 h-8 flex items-center justify-center text-lg">
                    pie_chart
                  </span>
                  <div>
                    <h4 className="text-[11px] font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors m-0">Mutual Funds</h4>
                    <p className="text-sm font-black text-[#191c1a] m-0 mt-0.5 tracking-tight font-numeric-data">
                      {fmtCurr(assetSectionBreakdown.mfVal, true)}
                    </p>
                  </div>
                </div>

                {/* Retirals */}
                <div
                  onClick={() => onNavigateToSection?.('retirals')}
                  className="bg-[#f8faf6] hover:bg-white border border-[#e1e3e0] hover:border-[#002d1f] rounded-xl p-3.5 shadow-2xs hover:shadow-xs transition-all text-left flex flex-col justify-between h-28 cursor-pointer group"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-1.5 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-8 h-8 flex items-center justify-center text-lg">
                    elderly
                  </span>
                  <div>
                    <h4 className="text-[11px] font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors m-0">Retirals</h4>
                    <p className="text-sm font-black text-[#191c1a] m-0 mt-0.5 tracking-tight font-numeric-data">
                      {fmtCurr(assetSectionBreakdown.retiralsVal, true)}
                    </p>
                  </div>
                </div>

                {/* Bonds */}
                <div
                  onClick={() => onNavigateToSection?.('bonds')}
                  className="bg-[#f8faf6] hover:bg-white border border-[#e1e3e0] hover:border-[#002d1f] rounded-xl p-3.5 shadow-2xs hover:shadow-xs transition-all text-left flex flex-col justify-between h-28 cursor-pointer group"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-1.5 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-8 h-8 flex items-center justify-center text-lg">
                    confirmation_number
                  </span>
                  <div>
                    <h4 className="text-[11px] font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors m-0">Bonds</h4>
                    <p className="text-sm font-black text-[#191c1a] m-0 mt-0.5 tracking-tight font-numeric-data">
                      {fmtCurr(assetSectionBreakdown.bondsVal, true)}
                    </p>
                  </div>
                </div>

                {/* Commodities */}
                <div
                  onClick={() => onNavigateToSection?.('commodities')}
                  className="bg-[#f8faf6] hover:bg-white border border-[#e1e3e0] hover:border-[#002d1f] rounded-xl p-3.5 shadow-2xs hover:shadow-xs transition-all text-left flex flex-col justify-between h-28 cursor-pointer group"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-1.5 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-8 h-8 flex items-center justify-center text-lg">
                    table_bar
                  </span>
                  <div>
                    <h4 className="text-[11px] font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors m-0">Commodities</h4>
                    <p className="text-sm font-black text-[#191c1a] m-0 mt-0.5 tracking-tight font-numeric-data">
                      {fmtCurr(assetSectionBreakdown.commoditiesVal, true)}
                    </p>
                  </div>
                </div>

                {/* PMS / Others */}
                <div
                  onClick={() => onNavigateToSection?.('pms')}
                  className="bg-[#f8faf6] hover:bg-white border border-[#e1e3e0] hover:border-[#002d1f] rounded-xl p-3.5 shadow-2xs hover:shadow-xs transition-all text-left flex flex-col justify-between h-28 cursor-pointer group"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-1.5 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-8 h-8 flex items-center justify-center text-lg">
                    more_horiz
                  </span>
                  <div>
                    <h4 className="text-[11px] font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors m-0">PMS / Others</h4>
                    <p className="text-sm font-black text-[#191c1a] m-0 mt-0.5 tracking-tight font-numeric-data">
                      {fmtCurr(assetSectionBreakdown.pmsVal, true)}
                    </p>
                  </div>
                </div>

                {/* Custom Liquid Asset Boxes */}
                {assetSectionBreakdown.customLiquidModules.map(cMod => (
                  <div
                    key={cMod.id}
                    onClick={() => onNavigateToSection?.(cMod.id)}
                    className="bg-[#f8faf6] hover:bg-white border border-[#004532]/30 hover:border-[#002d1f] rounded-xl p-3.5 shadow-2xs hover:shadow-xs transition-all text-left flex flex-col justify-between h-28 cursor-pointer group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="material-symbols-outlined text-[#004532] bg-[#b3efd4]/30 p-1.5 rounded-lg group-hover:bg-[#b3efd4]/50 transition-colors w-8 h-8 flex items-center justify-center text-lg">
                        {cMod.icon || 'category'}
                      </span>
                      <span className="text-[9px] font-bold uppercase tracking-wider text-[#004532] bg-[#eef8f2] border border-[#004532]/20 px-2 py-0.5 rounded-full">
                        Custom
                      </span>
                    </div>
                    <div>
                      <h4 className="text-[11px] font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors truncate m-0">
                        {cMod.name}
                      </h4>
                      <p className="text-sm font-black text-[#191c1a] m-0 mt-0.5 tracking-tight font-numeric-data">
                        {fmtCurr(cMod.amount, true)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 2. Non-Liquid Assets Column (Right, with Vertical Scroll) */}
            <section className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#e1e3e0]">
                <h3 className="text-sm font-extrabold text-[#191c1a] flex items-center gap-2 m-0">
                  <span className="material-symbols-outlined text-[#002d1f] text-lg">location_city</span>
                  Non-Liquid Assets
                </h3>
                <span className="text-[#002d1f] font-black text-xs px-3 py-1 bg-[#b3efd4]/30 rounded-full border border-[#002d1f]/10 font-numeric-data">
                  Total: {fmtCurr(assetSectionBreakdown.nonLiquidTotal, true)}
                </span>
              </div>

              {/* Vertical Scrolling Container for Non-Liquid Assets */}
              <div className="space-y-4 max-h-[480px] overflow-y-auto pr-1.5 custom-scrollbar">
                
                {/* Property Assets Card */}
                <div
                  onClick={() => onNavigateToSection?.('property')}
                  className="bg-[#f8faf6] hover:bg-white border border-[#e1e3e0] rounded-xl p-4 shadow-2xs hover:border-[#002d1f] hover:shadow-xs cursor-pointer transition-all duration-300 group"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-1.5 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-8 h-8 flex items-center justify-center text-lg">
                        home
                      </span>
                      <div>
                        <h4 className="font-extrabold text-xs text-[#191c1a] group-hover:text-[#002d1f] transition-colors m-0">
                          Property Assets ({fmtCurr(assetSectionBreakdown.propertyVal, true)})
                        </h4>
                        <p className="text-[10px] text-[#404944] m-0 mt-0.5">
                          Residential real estate, commercial buildings &amp; land plots.
                        </p>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-[#002d1f] opacity-0 group-hover:opacity-100 transition-opacity text-base">
                      arrow_forward
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {assetSectionBreakdown.propertiesList.map(prop => (
                      <div
                        key={prop.id}
                        className="flex items-center justify-between p-2 bg-white/70 hover:bg-[#eef8f2] border border-[#e1e3e0]/60 rounded-lg transition-colors text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="material-symbols-outlined text-[#404944] text-sm">
                            {prop.propertyName?.includes('Cabin') || prop.propertyType?.includes('Villa') ? 'bungalow' : 'apartment'}
                          </span>
                          <span className="text-[#191c1a] font-semibold truncate max-w-[180px]">{prop.propertyName}</span>
                        </div>
                        <span className="font-black text-[#191c1a] font-numeric-data">
                          {fmtCurr(prop.marketValue || 0, true)}
                        </span>
                      </div>
                    ))}

                    {assetSectionBreakdown.propertiesList.length === 0 && (
                      <div className="text-center py-3 text-xs text-[#404944] italic">
                        No property holdings recorded.
                      </div>
                    )}
                  </div>
                </div>

                {/* Custom Non-Liquid Asset Boxes */}
                {assetSectionBreakdown.customNonLiquidModules.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {assetSectionBreakdown.customNonLiquidModules.map(cMod => (
                      <div
                        key={cMod.id}
                        onClick={() => onNavigateToSection?.(cMod.id)}
                        className="bg-[#f8faf6] hover:bg-white border border-[#004532]/30 hover:border-[#002d1f] rounded-xl p-3.5 shadow-2xs hover:shadow-xs transition-all text-left flex flex-col justify-between h-28 cursor-pointer group"
                      >
                        <div className="flex items-center justify-between">
                          <span className="material-symbols-outlined text-[#004532] bg-[#b3efd4]/30 p-1.5 rounded-lg group-hover:bg-[#b3efd4]/50 transition-colors w-8 h-8 flex items-center justify-center text-lg">
                            {cMod.icon || 'domain'}
                          </span>
                          <span className="text-[9px] font-bold uppercase tracking-wider text-[#004532] bg-[#eef8f2] border border-[#004532]/20 px-2 py-0.5 rounded-full">
                            Real Asset
                          </span>
                        </div>
                        <div>
                          <h4 className="text-[11px] font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors truncate m-0">
                            {cMod.name}
                          </h4>
                          <p className="text-sm font-black text-[#191c1a] m-0 mt-0.5 tracking-tight font-numeric-data">
                            {fmtCurr(cMod.amount, true)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

          </div>
        </div>

        {/* AI Financial Audit Intelligence Hub */}
        <div className="bg-[#002d1f] text-white rounded-xl p-6 shadow-md mb-8 border border-[#004532]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-[#b3efd4]/20 pb-3">
            <div className="flex items-center gap-3 text-[#b3efd4]">
              <span className="material-symbols-outlined">psychology</span>
              <h3 className="text-xs font-black uppercase tracking-wider">
                AI Comprehensive Financial Health &amp; Risk Audit {activeSnapshot ? `(${activeSnapshot.date_formatted || activeSnapshot.snapshotDate})` : ''}
              </h3>
            </div>
            <div className="flex items-center gap-2 bg-[#004532] px-3 py-1 rounded-full border border-[#b3efd4]/30 w-fit">
              <span className="material-symbols-outlined text-xs text-[#b3efd4]">shield</span>
              <span className="text-[11px] font-bold text-[#b3efd4] tracking-wide">
                Solvency: {portfolioData.debtToAssetRatio.toFixed(1)}% Debt-to-Asset Ratio • DTI: {portfolioData.debtToIncomeRatio.toFixed(1)}%
              </span>
            </div>
          </div>

          <ul className="space-y-4">
            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">account_balance_wallet</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Net Worth &amp; Solvency Balance:</strong> Total portfolio assets stand at <strong>{fmtCurr(portfolioData.totalAssets, true)}</strong> against total active outstanding liabilities of <strong>{fmtCurr(portfolioData.totalLiabilities, true)}</strong> (Sanctioned Principal: <strong>{fmtCurr(portfolioData.totalSanctioned, true)}</strong>, Repaid: <strong>{fmtCurr(portfolioData.principalRepaid, true)}</strong> / {portfolioData.principalRepaidPct}%). Monthly debt servicing outflow is <strong>{fmtCurr(portfolioData.totalMonthlyEMI)} / mo</strong> ({portfolioData.debtToIncomeRatio.toFixed(1)}% of monthly income) across {portfolioData.activeLoansCount} active loans, leaving a net portfolio wealth of <strong>{fmtCurr(portfolioData.netWorth, true)}</strong>.
              </p>
            </li>

            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">verified_user</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Insurance Protection Audit:</strong> Total family insurance sum assured stands at <strong>{fmtCurr(portfolioData.totalSumAssured, true)}</strong> across {insuranceList.length} active policy contracts (Annual Premium Outflow: <strong>{fmtCurr(portfolioData.totalAnnualPremium)} / yr</strong>).
              </p>
            </li>

            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">savings</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Retirement Corpus Readiness:</strong> Dedicated retirement savings total <strong>{fmtCurr(portfolioData.totalRetiralsCorpus, true)}</strong> across {retiralsList.length} retiral accounts, with ongoing monthly contributions of <strong>{fmtCurr(portfolioData.totalRetiralsSip)} / mo</strong>.
              </p>
            </li>
          </ul>
        </div>

        {/* Main Bento Grid: 1.618fr : 1fr */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.618fr_1fr] gap-6 mb-12">
          
          {/* Left Column: Modules, Loans, Insurance, Retirals Tables */}
          <div className="space-y-6">
            
            {/* 1. Asset & Liability Modules Directory */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#e1e3e0]">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0">Asset &amp; Liability Modules Directory</h3>
                  <p className="text-xs text-[#404944] m-0 mt-0.5">Itemized valuation and allocation percentage across all categories.</p>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-2 bg-[#f8faf6] border border-[#bec9c2] px-3 py-1.5 rounded-xl">
                    <span className="material-symbols-outlined text-gray-400 text-base">search</span>
                    <input
                      type="text"
                      placeholder="Search category..."
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      className="bg-transparent border-none outline-none text-xs w-36 text-[#191c1a]"
                    />
                  </div>

                  <select
                    value={filterType}
                    onChange={e => setFilterType(e.target.value)}
                    className="bg-[#f8faf6] border border-[#bec9c2] px-2 py-1.5 rounded-lg text-xs font-semibold outline-none text-[#191c1a]"
                  >
                    <option value="ALL">All Categories</option>
                    <option value="ASSETS">Assets Only</option>
                    <option value="LIABILITIES">Liabilities Only</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[380px] overflow-y-auto pr-1 custom-scrollbar">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#404944] font-bold uppercase text-[10px] tracking-wider">
                      <th className="p-3">Category Name</th>
                      <th className="p-3">Type</th>
                      <th className="p-3">Asset Class</th>
                      <th className="p-3 text-right">Holdings</th>
                      <th className="p-3 text-right">Current Valuation</th>
                      <th className="p-3 text-right">% of Net Worth</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e3e0]/60">
                    {filteredModules.map(item => {
                      const pctOfNW = portfolioData.netWorth > 0 ? (item.amount / portfolioData.netWorth) * 100 : 0;
                      const isAsset = item.type === 'asset';

                      return (
                        <tr key={item.id} className="hover:bg-[#f8faf6] transition-colors">
                          <td className="p-3">
                            <div className="flex items-center gap-2">
                              <span className="material-symbols-outlined text-base text-[#004532]">{item.icon}</span>
                              <span className="font-extrabold text-[#191c1a] text-xs">{item.name}</span>
                            </div>
                          </td>

                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                              isAsset ? 'bg-[#e1f0da] text-[#1b6b51]' : 'bg-red-100 text-red-800'
                            }`}>
                              {isAsset ? 'Asset' : 'Liability'}
                            </span>
                          </td>

                          <td className="p-3 font-semibold text-[#404944]">{item.category}</td>
                          <td className="p-3 text-right font-bold text-[#191c1a]">{item.count} items</td>

                          <td className={`p-3 text-right font-black text-xs ${isAsset ? 'text-[#002d1f]' : 'text-[#ba1a1a]'}`}>
                            {fmtCurr(item.amount, true)}
                          </td>

                          <td className="p-3 text-right font-bold text-[#725c00]">
                            {pctOfNW.toFixed(1)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Fix 7: Visually and Structurally Separated Insurance Risk Cover Section */}
              <div className="bg-[#f0fdf4] border border-[#b3efd4] rounded-xl p-4 mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#004532] text-[#b3efd4] flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-xl">shield</span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-extrabold text-[#002d1f] text-xs uppercase tracking-wider m-0">Risk Cover &amp; Protection Directory</h4>
                      <span className="bg-[#004532]/10 text-[#004532] text-[9px] font-black uppercase px-2 py-0.5 rounded-full">
                        Not Included in Net Worth
                      </span>
                    </div>
                    <p className="text-[11px] text-[#404944] m-0 mt-0.5">
                      Contingent death &amp; health risk-cover payout. Excluded from liquid balance-sheet assets.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-right">
                  <div>
                    <span className="text-[10px] text-[#5c6460] font-semibold block">Total Sum Assured</span>
                    <span className="font-black text-[#004532] text-sm">{fmtCurr(portfolioData.totalSumAssured, true)}</span>
                  </div>
                  <div className="border-l border-[#b3efd4]/60 pl-3">
                    <span className="text-[10px] text-[#5c6460] font-semibold block">Annual Premium</span>
                    <span className="font-extrabold text-[#725c00] text-xs">{fmtCurr(portfolioData.totalAnnualPremium, true)}/yr</span>
                  </div>
                  <div className="border-l border-[#b3efd4]/60 pl-3">
                    <span className="text-[10px] text-[#5c6460] font-semibold block">Active Policies</span>
                    <span className="font-extrabold text-[#002d1f] text-xs">{insuranceList.length} Policies</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Detailed Loans & Liabilities Audit Table (Fully Integrated with Sanctioned, Outstanding, EMIs & Status) */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#e1e3e0] pb-3">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#ba1a1a] text-lg">credit_card</span>
                    Loans &amp; Liabilities Audit Report
                  </h3>
                  <p className="text-xs text-[#404944] m-0 mt-0.5">Itemized sanctioned amounts, active outstanding balances, monthly EMIs, and interest rates.</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-black text-[#002d1f] bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                    Sanctioned: {fmtCurr(portfolioData.totalSanctioned, true)}
                  </span>
                  <span className="text-[11px] font-black text-[#ba1a1a] bg-red-50 px-3 py-1 rounded-full border border-red-200">
                    Active Debt: {fmtCurr(portfolioData.totalLiabilities, true)}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[340px] overflow-y-auto pr-1 custom-scrollbar">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#404944] font-bold uppercase text-[10px] tracking-wider">
                      <th className="p-3">Loan Account &amp; Lender</th>
                      <th className="p-3">Type</th>
                      <th className="p-3 text-right">Sanctioned</th>
                      <th className="p-3 text-right">Current Outstanding</th>
                      <th className="p-3 text-right">Monthly EMI</th>
                      <th className="p-3 text-right">Rate</th>
                      <th className="p-3">Due / Maturity</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Borrower</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e3e0]/60">
                    {loansList.map(loan => {
                      const owner = owners.find(o => o.id === loan.owner_id || o.id === loan.owner);
                      const status = calculateLoanStatus(loan);
                      const isActive = isLoanActive(loan);
                      const sanctioned = Number(loan.sanctionedAmount ?? loan.sanctioned_amount ?? loan.original_principal ?? loan.principal ?? 0);
                      const outstanding = isActive ? Number(loan.current_outstanding ?? loan.outstanding ?? loan.outstanding_amount ?? 0) : 0;
                      const emi = isActive ? Number(loan.EMI ?? loan.emi ?? loan.monthlyEMI ?? 0) : 0;
                      const rate = Number(loan.rate ?? loan.interest_rate ?? loan.interestRate ?? 0);
                      const loanType = loan.loanType || loan.loan_type || loan.type || 'Home Loan';
                      const badgeClass = LOAN_TYPE_BADGES[loanType] || 'bg-gray-100 text-gray-800 border-gray-300';
                      const dueSuffix = getOrdinalSuffix(loan.dueDate || loan.emiDueDate || 5);

                      return (
                        <tr key={loan.id || loan.name} className="hover:bg-[#f8faf6] transition-colors">
                          <td className="p-3">
                            <div className="font-extrabold text-[#191c1a]">{loan.name || loan.loanName || 'Loan Account'}</div>
                            <div className="text-[10px] text-[#5c6460] font-medium mt-0.5">{loan.lender || loan.bank || 'Lender'}</div>
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wide border ${badgeClass}`}>
                              {loanType}
                            </span>
                          </td>
                          <td className="p-3 text-right font-extrabold text-[#002d1f]">{fmtCurr(sanctioned, true)}</td>
                          <td className="p-3 text-right">
                            {isActive ? (
                              <span className="font-black text-[#ba1a1a]">{fmtCurr(outstanding, true)}</span>
                            ) : (
                              <span className="font-bold text-gray-400">{currencySymbol}0 / closed</span>
                            )}
                          </td>
                          <td className="p-3 text-right">
                            {isActive ? (
                              <span className="font-bold text-[#ba1a1a]">{fmtCurr(emi)}/mo</span>
                            ) : (
                              <span className="font-bold text-gray-400">{currencySymbol}0/mo</span>
                            )}
                          </td>
                          <td className="p-3 text-right font-extrabold text-[#725c00]">{rate.toFixed(2)}%</td>
                          <td className="p-3 text-[#5c6460] font-medium text-[11px]">
                            <div>Due: {dueSuffix}</div>
                            <div className="text-[10px]">{loan.endDate || loan.maturity_date || 'N/A'}</div>
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                              status === 'CLOSED' || status === 'MATURED'
                                ? 'bg-gray-100 text-gray-700'
                                : status === 'OVERDUE'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-[#1b6b51]/15 text-[#1b6b51]'
                            }`}>
                              {status}
                            </span>
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-1.5">
                              <img src={getOwnerAvatar(owner ? owner.name : 'Primary')} alt="Avatar" referrerPolicy="no-referrer" className="w-4 h-4 rounded-full object-cover" />
                              <span className="font-semibold text-[#191c1a]">{owner ? owner.name : 'Primary'}</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {loansList.length === 0 && (
                      <tr>
                        <td colSpan="9" className="p-6 text-center text-xs text-gray-400 italic">No loan accounts found in database.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 3. Detailed Insurance Coverage Report Table (Fix 2: Distinct Policy Name and Insurer per row) */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-[#e1e3e0] pb-3">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#004532] text-lg">shield</span>
                    Insurance Policies &amp; Risk Coverage Report
                  </h3>
                  <p className="text-xs text-[#404944] m-0 mt-0.5">Itemized sum assured death benefit, annual premium outflows, and providers.</p>
                </div>
                <span className="text-xs font-black text-[#004532] bg-[#b3efd4]/30 px-3 py-1 rounded-full border border-[#b3efd4]">
                  Total Cover: {fmtCurr(portfolioData.totalSumAssured, true)}
                </span>
              </div>

              <div className="overflow-x-auto max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#404944] font-bold uppercase text-[10px] tracking-wider">
                      <th className="p-3">Policy Name</th>
                      <th className="p-3">Policy Type</th>
                      <th className="p-3">Insurer Provider</th>
                      <th className="p-3 text-right">Sum Assured (Cover)</th>
                      <th className="p-3 text-right">Annual Premium</th>
                      <th className="p-3">Frequency</th>
                      <th className="p-3">Policyholder</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e3e0]/60">
                    {insuranceList.map(ins => {
                      const owner = owners.find(o => o.id === ins.owner_id || o.id === ins.ownerId);
                      const pName = ins.policyName || ins.name || ins.policy_name || 'Insurance Policy';
                      const pType = ins.policyType || ins.type || 'Term Life';
                      const pInsurer = ins.insurer || ins.provider || ins.company || ins.insurance_company || 'Insurer';
                      const cover = Number(ins.sumAssured ?? ins.sum_assured ?? ins.coverage ?? 0);
                      const prem = Number(ins.premiumAmount ?? ins.premium ?? ins.annualPremium ?? 0);
                      const freq = ins.premiumFrequency || ins.frequency || 'Annual';

                      return (
                        <tr key={ins.id || pName} className="hover:bg-[#f8faf6] transition-colors">
                          <td className="p-3 font-extrabold text-[#191c1a]">{pName}</td>
                          <td className="p-3 font-semibold text-[#404944]">{pType}</td>
                          <td className="p-3 text-[#404944] font-medium">{pInsurer}</td>
                          <td className="p-3 text-right font-black text-[#004532]">{fmtCurr(cover, true)}</td>
                          <td className="p-3 text-right font-bold text-[#725c00]">{fmtCurr(prem)}/yr</td>
                          <td className="p-3 font-semibold text-[#404944]">{freq}</td>
                          <td className="p-3">
                            <span className="font-semibold text-[#191c1a]">{owner ? owner.name : (ins.ownerName || 'Primary')}</span>
                          </td>
                        </tr>
                      );
                    })}
                    {insuranceList.length === 0 && (
                      <tr>
                        <td colSpan="7" className="p-6 text-center text-xs text-gray-400 italic">No insurance policy records found in database.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>

          {/* Right Column: Category Breakdown, Outflows, Family Members, Data Security & Retirement Audit */}
          <div className="space-y-6">
            
            {/* Category Allocation Distribution */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-sm space-y-4">
              <h3 className="text-xs font-bold text-[#002d1f] uppercase tracking-wider m-0">Asset Class Distribution</h3>
              
              <div className="space-y-3">
                {[
                  { name: 'Equities (Stocks & MF)', val: (portfolioData.modules.find(m=>m.id==='stocks')?.amount||0) + (portfolioData.modules.find(m=>m.id==='mf')?.amount||0), color: '#002d1f', icon: 'trending_up' },
                  { name: 'Fixed Income & Debt', val: (portfolioData.modules.find(m=>m.id==='fd')?.amount||0) + (portfolioData.modules.find(m=>m.id==='bonds')?.amount||0), color: '#725c00', icon: 'lock_clock' },
                  { name: 'Real Estate', val: portfolioData.modules.find(m=>m.id==='property')?.amount||0, color: '#1b6b51', icon: 'home' },
                  { name: 'Retirement (NPS/EPF)', val: portfolioData.modules.find(m=>m.id==='retirals')?.amount||0, color: '#ba1a1a', icon: 'savings' },
                  { name: 'Alternatives & PMS', val: (portfolioData.modules.find(m=>m.id==='pms')?.amount||0) + (portfolioData.modules.find(m=>m.id==='commodities')?.amount||0), color: '#6b21a8', icon: 'diamond' },
                  { name: 'Cash & Savings', val: portfolioData.modules.find(m=>m.id==='savings')?.amount||0, color: '#2563eb', icon: 'account_balance' },
                ].map(item => {
                  const pct = portfolioData.totalAssets > 0 ? (item.val / portfolioData.totalAssets) * 100 : 0;
                  return (
                    <div key={item.name} className="space-y-1">
                      <div className="flex justify-between items-center text-xs font-bold">
                        <div className="flex items-center gap-1.5 text-[#191c1a]">
                          <span className="material-symbols-outlined text-sm" style={{ color: item.color }}>{item.icon}</span>
                          <span className="truncate max-w-[140px]">{item.name}</span>
                        </div>
                        <span className="text-[#002d1f] text-[11px]">{fmtCurr(item.val, true)} ({pct.toFixed(0)}%)</span>
                      </div>
                      <div className="h-1.5 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: item.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Monthly Outflows & Multi-Year Debt Projections Card */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-sm space-y-4">
              <h3 className="text-xs font-bold text-[#002d1f] uppercase tracking-wider m-0">Monthly &amp; Annual Outflows</h3>
              
              <div className="space-y-2.5 pt-1 border-t border-[#e1e3e0]">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-[#404944] font-semibold">Monthly EMI Outflow ({portfolioData.activeLoansCount} active)</span>
                  <span className="font-extrabold text-[#ba1a1a]">{fmtCurr(portfolioData.totalMonthlyEMI)}/mo</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-[#404944] font-semibold">Annual Debt Service Outflow</span>
                  <span className="font-extrabold text-[#ba1a1a]">{fmtCurr(portfolioData.totalMonthlyEMI * 12)}/yr</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-[#404944] font-semibold">Annual Insurance Premium</span>
                  <span className="font-extrabold text-[#725c00]">{fmtCurr(portfolioData.totalAnnualPremium)}/yr</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-[#404944] font-semibold">Monthly Retiral Contribution</span>
                  <span className="font-extrabold text-[#1b6b51]">{fmtCurr(portfolioData.totalRetiralsSip)}/mo</span>
                </div>
              </div>

              <div className="pt-3 border-t border-[#e1e3e0]">
                <h4 className="text-[10px] font-extrabold text-[#5c6460] uppercase tracking-wider mb-2">Multi-Year Debt Forecast</h4>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-[#f8faf6] p-2 rounded-lg border border-[#e1e3e0]">
                    <span className="text-[9px] font-bold text-[#5c6460] block">5-Yr Debt</span>
                    <span className="font-black text-[#ba1a1a] text-[11px]">{fmtCurr(portfolioData.portfolioAmort.projection5Yr, true)}</span>
                  </div>
                  <div className="bg-[#f8faf6] p-2 rounded-lg border border-[#e1e3e0]">
                    <span className="text-[9px] font-bold text-[#5c6460] block">10-Yr Debt</span>
                    <span className="font-black text-[#ba1a1a] text-[11px]">{fmtCurr(portfolioData.portfolioAmort.projection10Yr, true)}</span>
                  </div>
                  <div className="bg-[#f8faf6] p-2 rounded-lg border border-[#e1e3e0]">
                    <span className="text-[9px] font-bold text-[#1b6b51] block">15-Yr Debt</span>
                    <span className="font-black text-[#1b6b51] text-[11px]">{portfolioData.portfolioAmort.projection15Yr > 0 ? fmtCurr(portfolioData.portfolioAmort.projection15Yr, true) : `${currencySymbol}0 Free`}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Family Members Net Worth Table (Placed ABOVE Data Security & Backup) */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-sm space-y-4">
              <h3 className="font-extrabold text-[#002d1f] text-sm m-0">Family Member Wealth &amp; Coverage Distribution</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#404944] font-bold uppercase text-[10px] tracking-wider">
                      <th className="p-2.5">Member Name</th>
                      <th className="p-2.5 text-right">Assets</th>
                      <th className="p-2.5 text-right">Liabilities</th>
                      <th className="p-2.5 text-right">Cover</th>
                      <th className="p-2.5 text-right">Net Worth</th>
                      <th className="p-2.5 text-right">%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e3e0]/60">
                    {ownerBreakdown.map(o => (
                      <tr key={o.owner.id} className="hover:bg-[#f8faf6] transition-colors">
                        <td className="p-2.5">
                          <div className="flex items-center gap-1.5">
                            <img src={getOwnerAvatar(o.owner.name)} alt={o.owner.name} referrerPolicy="no-referrer" className="w-5 h-5 rounded-full object-cover" />
                            <span className="font-extrabold text-[#191c1a] truncate max-w-[80px]">{o.owner.name}</span>
                          </div>
                        </td>

                        <td className="p-2.5 text-right font-semibold text-[#002d1f]">{fmtCurr(o.assets, true)}</td>
                        <td className="p-2.5 text-right font-semibold text-[#ba1a1a]">{fmtCurr(o.liabilities, true)}</td>
                        <td className="p-2.5 text-right font-semibold text-[#004532]">{fmtCurr(o.insuranceCover, true)}</td>
                        <td className="p-2.5 text-right font-black text-[#002d1f]">{fmtCurr(o.netWorth, true)}</td>
                        <td className="p-2.5 text-right font-extrabold text-[#725c00]">{o.pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Backup & Data Governance Card */}
            <div className="bg-[#f0fdf4] border border-[#b3efd4] rounded-xl p-5 shadow-sm space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-black uppercase text-[#004532] tracking-wider">Data Security &amp; Backup</span>
                <span className="material-symbols-outlined text-[#004532] text-lg">verified_user</span>
              </div>
              <p className="text-xs text-[#004532] m-0 leading-relaxed">
                Your financial database is stored offline locally. Export routine JSON backups to preserve asset snapshots and restore data seamlessly on any workstation.
              </p>

              <div className="pt-2 border-t border-[#b3efd4]/40 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleExportJSON}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-[#002d1f] text-white rounded-lg text-xs font-bold hover:bg-[#002116] transition-colors border-none cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">download</span>
                  Export Backup (JSON)
                </button>

                <label className="w-full flex items-center justify-center gap-2 px-3 py-2 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-primary hover:bg-[#f1f4f0] cursor-pointer">
                  <span className="material-symbols-outlined text-sm">upload_file</span>
                  Restore Backup
                  <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
                </label>

                <button
                  type="button"
                  onClick={handleClearAll}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 rounded-lg font-bold text-xs cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">delete_forever</span>
                  Clear All Data
                </button>
              </div>
            </div>

            {/* Retirement & Retirals Portfolio Audit Report (Placed directly below Data Security & Backup) */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-[#e1e3e0] pb-3">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-sm m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#725c00] text-base">savings</span>
                    Retirement (EPF/PPF/NPS) Audit
                  </h3>
                  <p className="text-[11px] text-[#404944] m-0 mt-0.5">Itemized pension balances, SIP contributions &amp; 15-yr projections.</p>
                </div>
                <span className="text-[11px] font-black text-[#725c00] bg-[#fefce8] px-2.5 py-1 rounded-full border border-[#fef08a] shrink-0 font-numeric-data">
                  Corpus: {fmtCurr(portfolioData.totalRetiralsCorpus, true)}
                </span>
              </div>

              <div className="overflow-x-auto max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#404944] font-bold uppercase text-[10px] tracking-wider">
                      <th className="p-2.5">Scheme Name</th>
                      <th className="p-2.5">Type</th>
                      <th className="p-2.5 text-right">Corpus</th>
                      <th className="p-2.5 text-right">Monthly SIP</th>
                      <th className="p-2.5 text-right">Rate</th>
                      <th className="p-2.5 text-right">15-Yr Proj.</th>
                      <th className="p-2.5">Member</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e3e0]/60">
                    {retiralsList.map(ret => {
                      const owner = owners.find(o => o.id === ret.owner_id || o.id === ret.owner);
                      const corpus = Number(ret.currentAmount || ret.balance || 0);
                      const sip = Number(ret.monthly_contribution ?? ret.monthlyContribution ?? ret.contribution ?? ret.sipAmount ?? 0);
                      const rate = Number(ret.interestRate || 8.1);
                      const proj15 = Math.round(corpus * Math.pow(1 + rate/100, 15));

                      return (
                        <tr key={ret.id || ret.assetName} className="hover:bg-[#f8faf6] transition-colors">
                          <td className="p-2.5 font-extrabold text-[#191c1a]">
                            <div>{ret.assetName || ret.name || 'EPF Balance'}</div>
                            <div className="text-[10px] text-[#5c6460] font-medium">{ret.provider || 'EPFO'}</div>
                          </td>
                          <td className="p-2.5 font-semibold text-[#404944]">{ret.type || 'EPF'}</td>
                          <td className="p-2.5 text-right font-black text-[#002d1f] font-numeric-data">{fmtCurr(corpus, true)}</td>
                          <td className="p-2.5 text-right font-bold text-[#1b6b51] font-numeric-data">{sip > 0 ? `${fmtCurr(sip)}/mo` : '—'}</td>
                          <td className="p-2.5 text-right font-extrabold text-[#725c00] font-numeric-data">{rate}%</td>
                          <td className="p-2.5 text-right font-extrabold text-[#004532] font-numeric-data">{fmtCurr(proj15, true)}</td>
                          <td className="p-2.5">
                            <span className="font-semibold text-[#191c1a]">{owner ? owner.name : 'Primary'}</span>
                          </td>
                        </tr>
                      );
                    })}
                    {retiralsList.length === 0 && (
                      <tr>
                        <td colSpan="7" className="p-6 text-center text-xs text-gray-400 italic">No retiral records found in database.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>

        </div>

        {/* Snapshot Preview Modal */}
        {previewModalImg && typeof document !== 'undefined' && createPortal(
          <div 
            className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            style={{ backgroundColor: 'rgba(0, 31, 21, 0.72)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
            onClick={(e) => { if (e.target === e.currentTarget) setPreviewModalImg(null); }}
          >
            <div className="bg-white rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-[#bec9c2]/40 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
              <div className="flex justify-between items-center px-6 py-4 border-b border-[#bec9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-emerald-100/70 text-[#004532] flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-lg">image</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-extrabold text-[#002d1f] tracking-tight m-0">Historical Snapshot Certificate Preview</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewModalImg(null)}
                  className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto custom-scrollbar flex justify-center flex-1 min-h-0 bg-[#f8faf6]">
                <img src={previewModalImg} alt="Snapshot Certificate" className="max-w-full rounded-2xl border border-[#bec9c2]/40 shadow-lg object-contain" />
              </div>

              <div className="flex justify-end gap-3 p-4 border-t border-[#bec9c2]/30 bg-white shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewModalImg(null)}
                  className="px-4 py-2 border border-[#bec9c2] rounded-lg text-xs font-bold text-[#404944] hover:bg-[#f1f4f0] cursor-pointer bg-white"
                >
                  Close
                </button>
                <a
                  href={previewModalImg}
                  download={`Snapshot_Certificate_${Date.now()}.png`}
                  className="px-5 py-2 bg-[#002d1f] text-white font-bold text-xs rounded-lg hover:bg-[#002116] shadow-sm no-underline inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">download</span>
                  Download Image
                </a>
              </div>
            </div>
          </div>,
          document.body
        )}

      </div>
    </div>
  );
}
