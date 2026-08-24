import React, { useState, useMemo } from 'react';
import { DB } from '../utils/db';
import {
  formatINR,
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
  getFamilyIncome
} from '../utils/financeEngines';

const getOwnerAvatar = (name) => {
  if (!name) return `https://api.dicebear.com/7.x/avataaars/svg?seed=Family`;
  const cleanName = name.trim();
  if (cleanName.toLowerCase().includes('chinmaya')) {
    return '/assets/ChatGPT Image May 13_ 2026_ 10_06_31 AM-AJtE1Evd.png';
  }
  return `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(cleanName)}`;
};

const LOAN_TYPE_BADGES = {
  'Home Loan': 'bg-emerald-100 text-emerald-800 border-emerald-300',
  'Car Loan': 'bg-indigo-100 text-indigo-800 border-indigo-300',
  'Personal Loan': 'bg-amber-100 text-amber-800 border-amber-300',
  'Education Loan': 'bg-sky-100 text-sky-800 border-sky-300',
  'Gold Loan': 'bg-yellow-100 text-yellow-800 border-yellow-300',
  'Business Loan': 'bg-purple-100 text-purple-800 border-purple-300',
  'Overdraft': 'bg-[#002d1f]/10 text-[#002d1f] border-[#002d1f]/30'
};

const fmtCurr = (val, compact = false) => formatINR(val, compact);

export default function ReportsSection({ owners = [], setOwners, showToast }) {
  const [filterType, setFilterType] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSnapshotId, setSelectedSnapshotId] = useState('LIVE');
  const [previewModalImg, setPreviewModalImg] = useState(null);

  // 1. Load All Datasets
  const loansList = useMemo(() => DB.get("loans") || [], []);
  const insuranceList = useMemo(() => DB.get("insurance") || [], []);
  const retiralsList = useMemo(() => DB.get("retirals") || [], []);
  const snapshotsList = useMemo(() => DB.get("snapshots") || [], []);

  // 2. Active Snapshot Record (if historical date selected)
  const activeSnapshot = useMemo(() => {
    if (selectedSnapshotId === 'LIVE') return null;
    return snapshotsList.find(s => s.id === selectedSnapshotId) || null;
  }, [selectedSnapshotId, snapshotsList]);

  // 3. Compute Aggregate Financial Indicators (Live or Historical Snapshot)
  const portfolioData = useMemo(() => {
    const savings = (DB.get("savings") || []).reduce((s, a) => s + Number(a.balance || 0), 0);
    const fd = (DB.get("fd") || []).reduce((s, a) => s + Number(a.principal || 0), 0);
    const stocks = (DB.get("stocks") || []).reduce((s, a) => s + Number(a.qty || 0) * Number(a.cmp || 0), 0);
    const mf = (DB.get("mf") || []).reduce((s, a) => s + Number(a.marketValue || 0), 0);
    const retirals = (DB.get("retirals") || []).reduce((s, a) => s + Number(a.currentAmount || 0), 0);
    const bonds = (DB.get("bonds") || []).reduce((s, a) => s + Number(a.valueAtMarket || a.valueAtCost || 0), 0);
    const commodities = (DB.get("commodities") || []).reduce((s, a) => s + Number(a.amount || 0), 0);
    const pms = (DB.get("pms") || []).reduce((s, a) => s + Number(a.currentAmount || 0), 0);
    const property = (DB.get("property") || []).reduce((s, a) => s + Number(a.marketValue || 0), 0);
    
    // Centralized Dynamic Loans & Liabilities Calculations
    const totalSanctioned = calculateTotalSanctioned(loansList);
    const totalActiveDebt = calculateActiveDebt(loansList);
    const totalMonthlyEMI = calculateTotalActiveEMI(loansList);
    const principalRepaid = Math.max(0, totalSanctioned - totalActiveDebt);
    const principalRepaidPct = totalSanctioned > 0 ? ((principalRepaid / totalSanctioned) * 100).toFixed(1) : "0.0";
    
    const activeLoans = loansList.filter(isLoanActive);
    const activeLoansCount = activeLoans.length;
    const closedLoansCount = loansList.length - activeLoansCount;

    // Portfolio Amortization Engine
    const portfolioAmort = calculatePortfolioAmortization(loansList);
    const totalEstInterest = portfolioAmort.totalRemainingInterest;

    const totalSumAssured = insuranceList.reduce((s, a) => s + Number(a.sumAssured || a.coverage || 0), 0);
    const totalAnnualPremium = insuranceList.reduce((s, a) => s + Number(a.premium || a.annualPremium || 0), 0);

    let totalRetiralsCorpus = retirals;
    const totalRetiralsSip = retiralsList.reduce((s, a) => s + Number(a.monthlyContribution || 0), 0);

    let totalAssets = savings + fd + stocks + mf + retirals + bonds + commodities + pms + property;
    let totalLiabilities = totalActiveDebt;
    let netWorth = totalAssets - totalLiabilities;

    // Overwrite with Historical Snapshot Data if selected
    if (activeSnapshot) {
      if (activeSnapshot.netWorth !== undefined) netWorth = Number(activeSnapshot.netWorth) || 0;
      if (activeSnapshot.totalAssets !== undefined) totalAssets = Number(activeSnapshot.totalAssets) || netWorth;
      if (activeSnapshot.totalLoans !== undefined) totalLiabilities = Number(activeSnapshot.totalLoans) || 0;
      if (activeSnapshot.totalRetirals !== undefined) totalRetiralsCorpus = Number(activeSnapshot.totalRetirals) || retirals;
    }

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
      { id: 'insurance', name: 'Insurance Sum Assured', category: 'Risk Cover', amount: totalSumAssured, type: 'cover', icon: 'shield', count: insuranceList.length },
      { id: 'loans', name: 'Loans & Liabilities', category: 'Liabilities', amount: totalLiabilities, type: 'liability', icon: 'credit_card', count: loansList.length, sanctioned: totalSanctioned, emi: totalMonthlyEMI },
    ];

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

  // 4. Compute Family Member Wealth & Coverage Breakdown with Precise Loan Integration
  const ownerBreakdown = useMemo(() => {
    const assetTotals = {};
    const liabilityTotals = {};
    const insuranceTotals = {};
    const sancTotals = {};
    const emiTotals = {};

    const addVal = (ownerId, val, type = 'asset') => {
      const oid = ownerId || (owners[0]?.id) || 'primary';
      if (type === 'asset') {
        assetTotals[oid] = (assetTotals[oid] || 0) + val;
      } else if (type === 'liability') {
        liabilityTotals[oid] = (liabilityTotals[oid] || 0) + val;
      } else if (type === 'insurance') {
        insuranceTotals[oid] = (insuranceTotals[oid] || 0) + val;
      } else if (type === 'sanctioned') {
        sancTotals[oid] = (sancTotals[oid] || 0) + val;
      } else if (type === 'emi') {
        emiTotals[oid] = (emiTotals[oid] || 0) + val;
      }
    };

    (DB.get("savings") || []).forEach(a => addVal(a.owner_id, Number(a.balance || 0), 'asset'));
    (DB.get("fd") || []).forEach(a => addVal(a.owner_id, Number(a.principal || 0), 'asset'));
    (DB.get("stocks") || []).forEach(a => addVal(a.owner_id, Number(a.qty || 0) * Number(a.cmp || 0), 'asset'));
    (DB.get("mf") || []).forEach(a => addVal(a.owner_id, Number(a.marketValue || 0), 'asset'));
    (DB.get("retirals") || []).forEach(a => addVal(a.owner_id, Number(a.currentAmount || 0), 'asset'));
    (DB.get("bonds") || []).forEach(a => addVal(a.owner_id, Number(a.valueAtMarket || a.valueAtCost || 0), 'asset'));
    (DB.get("commodities") || []).forEach(a => addVal(a.owner_id, Number(a.amount || 0), 'asset'));
    (DB.get("pms") || []).forEach(a => addVal(a.owner_id, Number(a.currentAmount || 0), 'asset'));
    (DB.get("property") || []).forEach(a => addVal(a.owner_id, Number(a.marketValue || 0), 'asset'));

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

    insuranceList.forEach(a => addVal(a.owner_id, Number(a.sumAssured || a.coverage || 0), 'insurance'));

    const totalNW = portfolioData.netWorth || 1;

    return owners.map(o => {
      const assets = assetTotals[o.id] || 0;
      const liabilities = liabilityTotals[o.id] || 0;
      const sanctioned = sancTotals[o.id] || 0;
      const emi = emiTotals[o.id] || 0;
      const cover = insuranceTotals[o.id] || 0;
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
  }, [owners, portfolioData.netWorth, loansList, insuranceList]);

  // Filtered modules
  const filteredModules = useMemo(() => {
    return portfolioData.modules.filter(m => {
      const matchSearch = m.name.toLowerCase().includes(searchQuery.toLowerCase()) || m.category.toLowerCase().includes(searchQuery.toLowerCase());
      const matchType = filterType === 'ALL' || (filterType === 'ASSETS' && m.type === 'asset') || (filterType === 'LIABILITIES' && m.type === 'liability');
      return matchSearch && matchType;
    });
  }, [portfolioData.modules, searchQuery, filterType]);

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

  // Comprehensive Export CSV (Includes Asset Modules, Loans, Insurance, Retirals)
  const handleExportComprehensiveCSV = () => {
    let csvString = '';

    // 1. EXECUTIVE SUMMARY
    csvString += `--- PORTFOLIO REPORT (${activeSnapshot ? 'HISTORICAL SNAPSHOT: ' + (activeSnapshot.date_formatted || activeSnapshot.snapshotDate) : 'LIVE REAL-TIME DATA'}) ---\n`;
    csvString += 'Metric,Value (INR)\n';
    csvString += `Net Worth,${portfolioData.netWorth}\n`;
    csvString += `Total Assets,${portfolioData.totalAssets}\n`;
    csvString += `Total Outstanding Liabilities,${portfolioData.totalLiabilities}\n`;
    csvString += `Total Sanctioned Principal,${portfolioData.totalSanctioned}\n`;
    csvString += `Total Principal Repaid,${portfolioData.principalRepaid}\n`;
    csvString += `Insurance Sum Assured Cover,${portfolioData.totalSumAssured}\n`;
    csvString += `Total Monthly EMI Obligation,${portfolioData.totalMonthlyEMI}\n`;
    csvString += `Total Annual Insurance Premium,${portfolioData.totalAnnualPremium}\n`;
    csvString += `Retirement Savings Corpus,${portfolioData.totalRetiralsCorpus}\n\n`;

    // 2. LOANS & LIABILITIES AUDIT
    csvString += '--- LOANS & MORTGAGES AUDIT ---\n';
    csvString += 'Loan Name,Loan Type,Lender,Sanctioned Amount (INR),Current Outstanding (INR),Monthly EMI (INR),Interest Rate %,Due Date,Maturity Date,Status,Owner\n';
    loansList.forEach(l => {
      const owner = owners.find(o => o.id === l.owner_id || o.id === l.owner);
      const sanc = Number(l.sanctionedAmount ?? l.sanctioned_amount ?? l.original_principal ?? l.principal ?? 0);
      const out = isLoanActive(l) ? Number(l.current_outstanding ?? l.outstanding ?? l.outstanding_amount ?? 0) : 0;
      const emi = isLoanActive(l) ? Number(l.EMI ?? l.emi ?? l.monthlyEMI ?? 0) : 0;
      const rate = Number(l.rate ?? l.interest_rate ?? l.interestRate ?? 0);
      const status = calculateLoanStatus(l);
      csvString += `"${l.name || l.loanName || 'Loan'}","${l.loanType || l.loan_type || 'Home Loan'}","${l.lender || 'Bank'}",${sanc},${out},${emi},${rate}%,${l.dueDate || l.emiDueDate || 5},"${l.endDate || l.maturity_date || ''}","${status}","${owner ? owner.name : 'Primary'}"\n`;
    });
    csvString += '\n';

    // 3. INSURANCE POLICIES
    csvString += '--- INSURANCE & RISK COVERAGE AUDIT ---\n';
    csvString += 'Policy Name,Type,Provider,Sum Assured (INR),Annual Premium (INR),Frequency,Policyholder\n';
    insuranceList.forEach(i => {
      const owner = owners.find(o => o.id === i.owner_id);
      csvString += `"${i.policyName || 'Policy'}","${i.type || 'Life'}","${i.provider || 'Insurer'}",${i.sumAssured || i.coverage || 0},${i.premium || i.annualPremium || 0},"${i.frequency || 'Annual'}","${owner ? owner.name : 'Primary'}"\n`;
    });
    csvString += '\n';

    // 4. RETIREMENT & RETIRALS
    csvString += '--- RETIREMENT & PENSION ASSETS ---\n';
    csvString += 'Scheme Name,Type,Provider,Current Corpus (INR),Monthly SIP Contribution (INR),Expected Return %,Owner\n';
    retiralsList.forEach(r => {
      const owner = owners.find(o => o.id === r.owner_id);
      csvString += `"${r.assetName || r.name || 'Retiral'}","${r.type || 'EPF'}","${r.provider || 'Govt'}",${r.currentAmount || 0},${r.monthlyContribution || 0},${r.interestRate || 0}%,"${owner ? owner.name : 'Primary'}"\n`;
    });

    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const encodedUri = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `MyCFO_Report_${activeSnapshot ? 'Snapshot_' + (activeSnapshot.date_formatted || activeSnapshot.id) : 'Live'}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(encodedUri);
    if (showToast) showToast("Financial Report CSV exported successfully!", "success");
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

          <div className="flex items-center gap-3 flex-wrap">
            {/* Snapshot Date Selector Dropdown */}
            <div className="flex items-center gap-2 bg-[#f8faf6] border border-[#bec9c2] px-3 py-2 rounded-xl text-xs font-semibold text-[#191c1a]">
              <span className="material-symbols-outlined text-[#004532] text-lg">history</span>
              <span className="text-[11px] font-bold text-[#404944] uppercase tracking-wider">Report Version:</span>
              <select
                value={selectedSnapshotId}
                onChange={(e) => setSelectedSnapshotId(e.target.value)}
                className="bg-transparent border-none outline-none font-extrabold text-xs text-[#002d1f] cursor-pointer max-w-[220px]"
              >
                <option value="LIVE">Live Real-Time Data (Current)</option>
                {snapshotsList.map((snap) => (
                  <option key={snap.id} value={snap.id}>
                    Snapshot: {snap.date_formatted || snap.snapshotDate || new Date(snap.timestamp).toLocaleDateString('en-IN')} — {snap.owner_name} ({fmtCurr(snap.netWorth || snap.totalAssets, true)})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportComprehensiveCSV}
              className="flex items-center gap-2 px-4 py-2 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-primary hover:bg-[#f1f4f0] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">download</span>
              Export Report (CSV)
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
                  Historical Portfolio Snapshot Report — {activeSnapshot.date_formatted || activeSnapshot.snapshotDate}
                </h4>
                <p className="text-[11px] opacity-90 m-0 mt-0.5">
                  Captured for <strong>{activeSnapshot.owner_name}</strong> • Historical Net Worth: <strong>{fmtCurr(activeSnapshot.netWorth || activeSnapshot.totalAssets, true)}</strong> • Risk Tier: Low {activeSnapshot.lowRiskPct || 0}% | Mod {activeSnapshot.modRiskPct || 0}% | High {activeSnapshot.highRiskPct || 0}%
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
                      const isCover = item.type === 'cover';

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
                              isAsset ? 'bg-[#e1f0da] text-[#1b6b51]' : isCover ? 'bg-[#b3efd4]/30 text-[#004532]' : 'bg-red-100 text-red-800'
                            }`}>
                              {isAsset ? 'Asset' : isCover ? 'Risk Cover' : 'Liability'}
                            </span>
                          </td>

                          <td className="p-3 font-semibold text-[#404944]">{item.category}</td>
                          <td className="p-3 text-right font-bold text-[#191c1a]">{item.count} items</td>

                          <td className={`p-3 text-right font-black text-xs ${isAsset ? 'text-[#002d1f]' : isCover ? 'text-[#004532]' : 'text-[#ba1a1a]'}`}>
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
                              <span className="font-bold text-gray-400">₹0 / closed</span>
                            )}
                          </td>
                          <td className="p-3 text-right">
                            {isActive ? (
                              <span className="font-bold text-[#ba1a1a]">{fmtCurr(emi)}/mo</span>
                            ) : (
                              <span className="font-bold text-gray-400">₹0/mo</span>
                            )}
                          </td>
                          <td className="p-3 text-right font-extrabold text-[#725c00]">{rate.toFixed(2)}%</td>
                          <td className="p-3 text-[#5c6460] font-medium text-[11px]">
                            <div>Due: {loan.dueDate || loan.emiDueDate || 5}th</div>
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
                              <img src={getOwnerAvatar(owner ? owner.name : 'Primary')} alt="Avatar" className="w-4 h-4 rounded-full object-cover" />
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

            {/* 3. Detailed Insurance Coverage Report Table */}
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
                      const owner = owners.find(o => o.id === ins.owner_id);
                      const cover = Number(ins.sumAssured || ins.coverage || 0);
                      const prem = Number(ins.premium || ins.annualPremium || 0);

                      return (
                        <tr key={ins.id || ins.policyName} className="hover:bg-[#f8faf6] transition-colors">
                          <td className="p-3 font-extrabold text-[#191c1a]">{ins.policyName || 'Term Plan'}</td>
                          <td className="p-3 font-semibold text-[#404944]">{ins.type || 'Term Life'}</td>
                          <td className="p-3 text-[#404944] font-medium">{ins.provider || 'HDFC Life'}</td>
                          <td className="p-3 text-right font-black text-[#004532]">{fmtCurr(cover, true)}</td>
                          <td className="p-3 text-right font-bold text-[#725c00]">{fmtCurr(prem)}/yr</td>
                          <td className="p-3 font-semibold text-[#404944]">{ins.frequency || 'Annual'}</td>
                          <td className="p-3">
                            <span className="font-semibold text-[#191c1a]">{owner ? owner.name : 'Primary'}</span>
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

            {/* 4. Detailed Retirement & Retirals Portfolio Audit */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-[#e1e3e0] pb-3">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#725c00] text-lg">savings</span>
                    Retirement (EPF / PPF / NPS / Gratuity) Audit Report
                  </h3>
                  <p className="text-xs text-[#404944] m-0 mt-0.5">Itemized pension balances, monthly contributions, and 15-year projections.</p>
                </div>
                <span className="text-xs font-black text-[#725c00] bg-[#fefce8] px-3 py-1 rounded-full border border-[#fef08a]">
                  Corpus: {fmtCurr(portfolioData.totalRetiralsCorpus, true)}
                </span>
              </div>

              <div className="overflow-x-auto max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#404944] font-bold uppercase text-[10px] tracking-wider">
                      <th className="p-3">Retiral Scheme Name</th>
                      <th className="p-3">Asset Type</th>
                      <th className="p-3">Provider</th>
                      <th className="p-3 text-right">Current Corpus</th>
                      <th className="p-3 text-right">Monthly SIP</th>
                      <th className="p-3 text-right">Interest Rate</th>
                      <th className="p-3 text-right">15-Yr Projected</th>
                      <th className="p-3">Member</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e3e0]/60">
                    {retiralsList.map(ret => {
                      const owner = owners.find(o => o.id === ret.owner_id);
                      const corpus = Number(ret.currentAmount || ret.balance || 0);
                      const sip = Number(ret.monthlyContribution || 0);
                      const rate = Number(ret.interestRate || 8.1);
                      const proj15 = Math.round(corpus * Math.pow(1 + rate/100, 15));

                      return (
                        <tr key={ret.id || ret.assetName} className="hover:bg-[#f8faf6] transition-colors">
                          <td className="p-3 font-extrabold text-[#191c1a]">{ret.assetName || ret.name || 'EPF Balance'}</td>
                          <td className="p-3 font-semibold text-[#404944]">{ret.type || 'EPF'}</td>
                          <td className="p-3 text-[#404944] font-medium">{ret.provider || 'EPFO'}</td>
                          <td className="p-3 text-right font-black text-[#002d1f]">{fmtCurr(corpus, true)}</td>
                          <td className="p-3 text-right font-bold text-[#1b6b51]">{sip > 0 ? `${fmtCurr(sip)}/mo` : '—'}</td>
                          <td className="p-3 text-right font-extrabold text-[#725c00]">{rate}%</td>
                          <td className="p-3 text-right font-extrabold text-[#004532]">{fmtCurr(proj15, true)}</td>
                          <td className="p-3">
                            <span className="font-semibold text-[#191c1a]">{owner ? owner.name : 'Primary'}</span>
                          </td>
                        </tr>
                      );
                    })}
                    {retiralsList.length === 0 && (
                      <tr>
                        <td colSpan="8" className="p-6 text-center text-xs text-gray-400 italic">No retiral records found in database.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>

          {/* Right Column: Category Breakdown & Quick Actions Panel */}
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
                    <span className="font-black text-[#1b6b51] text-[11px]">{portfolioData.portfolioAmort.projection15Yr > 0 ? fmtCurr(portfolioData.portfolioAmort.projection15Yr, true) : '₹0 Free'}</span>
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
                            <img src={getOwnerAvatar(o.owner.name)} alt={o.owner.name} className="w-5 h-5 rounded-full object-cover" />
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

          </div>

        </div>

        {/* Snapshot Preview Modal */}
        {previewModalImg && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-6 max-w-4xl w-full max-h-[90vh] overflow-y-auto space-y-4 shadow-2xl relative">
              <div className="flex justify-between items-center border-b border-[#e1e3e0] pb-3">
                <h3 className="text-base font-extrabold text-[#002d1f] m-0">Historical Snapshot Certificate Preview</h3>
                <button
                  onClick={() => setPreviewModalImg(null)}
                  className="p-1.5 text-gray-500 hover:text-gray-900 rounded-lg border-none bg-transparent cursor-pointer"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>
              
              <div className="w-full flex justify-center">
                <img src={previewModalImg} alt="Snapshot Certificate" className="max-w-full rounded-xl border shadow-md" />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  onClick={() => setPreviewModalImg(null)}
                  className="px-4 py-2 bg-[#f1f4f0] text-[#191c1a] font-bold text-xs rounded-lg border-none cursor-pointer"
                >
                  Close
                </button>
                <a
                  href={previewModalImg}
                  download={`Snapshot_Certificate_${Date.now()}.png`}
                  className="px-4 py-2 bg-[#002d1f] text-white font-bold text-xs rounded-lg no-underline inline-block"
                >
                  Download Image
                </a>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
