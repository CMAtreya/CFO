import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { DB } from '../utils/db';
import { ALL_MF_CATEGORIES, buildImportCategoryReport, inferCategoryFromFundName, resolveFundCategory } from '../utils/mfCategoryEngine';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

/**
 * Standardized Indian Currency Formatter
 */
const fmtCurr = (val) => {
  const num = Number(val) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(num);
};

export function ImportConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  pageName = 'Portfolio',
  assetLabel = '',
  assetType = '',
  fileName = '',
  existingCount = 0,
  importedCount = 0,
  incomingCount = 0,
  importedItems = [],
  owners = []
}) {
  const label = assetLabel || pageName || 'Portfolio Assets';
  const effectiveImportedCount = incomingCount || importedCount || (importedItems ? importedItems.length : 0);
  const typeLower = (assetType || label).toLowerCase();
  const isMutualFundImport = typeLower.includes('mf') || typeLower.includes('mutual');

  // Fetch family members / owners from DB if not passed directly
  const availableOwners = useMemo(() => {
    if (owners && owners.length > 0) return owners;
    const dbOwners = DB.get('owners');
    if (dbOwners && dbOwners.length > 0) return dbOwners;
    return [{ id: 'owner_cm', name: 'Chinmaya M', relationship: 'Self', is_primary: 1 }];
  }, [owners]);

  const primaryOwner = availableOwners.find(o => o.is_primary) || availableOwners[0] || { id: 'owner_cm', name: 'Primary Owner' };
  
  // Extract distinct owner names/codes present in the imported file
  const distinctOwnersInFile = useMemo(() => {
    if (!importedItems || !Array.isArray(importedItems)) return [];
    const set = new Set();
    importedItems.forEach(item => {
      const raw = item.fileOwner || item.Owner || item.ownerCode || item.owner_code || item.ownerName || (item.owner_id && item.owner_id !== primaryOwner.id ? item.owner_id : null);
      if (raw && String(raw).trim()) {
        set.add(String(raw).trim());
      }
    });
    return Array.from(set);
  }, [importedItems, primaryOwner]);

  const [assignmentMode, setAssignmentMode] = useState(
    distinctOwnersInFile.length > 1 ? 'perRow' : 'single'
  );
  const [singleOwnerId, setSingleOwnerId] = useState(primaryOwner.id);
  const [perRowOverrides, setPerRowOverrides] = useState({});
  const [categoryOverrides, setCategoryOverrides] = useState({});
  const [importMode, setImportMode] = useState(existingCount > 0 ? 'append' : 'replace');
  const [searchTerm, setSearchTerm] = useState('');

  // Category resolution report for Mutual Funds
  const categoryReport = useMemo(() => {
    if (!isMutualFundImport || !importedItems || !Array.isArray(importedItems)) {
      return { processed: [], needsReviewCount: 0, needsReview: [] };
    }
    return buildImportCategoryReport(importedItems);
  }, [isMutualFundImport, importedItems]);

  // Auto-resolved count for Stocks (broker codes or guessed tickers mapped to official NSE symbols)
  const autoResolvedCount = useMemo(() => {
    if (!importedItems || !Array.isArray(importedItems)) return 0;
    return importedItems.filter(item => item.wasAutoResolved).length;
  }, [importedItems]);

  // Helper to map a raw owner string from file to a known family member ID
  const mapFileOwnerToMemberId = (fileOwnerStr) => {
    if (!fileOwnerStr) return primaryOwner.id;
    const str = String(fileOwnerStr).trim().toLowerCase();
    
    // Direct ID match
    const byId = availableOwners.find(o => String(o.id).toLowerCase() === str);
    if (byId) return byId.id;

    // Direct Name match
    const byName = availableOwners.find(o => String(o.name).toLowerCase() === str);
    if (byName) return byName.id;

    // Partial name / first name match
    const byFirstName = availableOwners.find(o => String(o.name).toLowerCase().split(' ')[0] === str || str.includes(String(o.name).toLowerCase()));
    if (byFirstName) return byFirstName.id;

    // Initials match
    const byInitials = availableOwners.find(o => {
      const initials = o.name.split(' ').filter(Boolean).map(w => w[0]).join('').toLowerCase();
      return initials === str;
    });
    if (byInitials) return byInitials.id;

    return primaryOwner.id;
  };

  useEffect(() => {
    if (primaryOwner) {
      setSingleOwnerId(primaryOwner.id);
    }
    setImportMode(existingCount > 0 ? 'append' : 'replace');
    setAssignmentMode(distinctOwnersInFile.length > 1 ? 'perRow' : 'single');

    // Pre-populate per-row overrides matching file owners where possible
    if (importedItems && Array.isArray(importedItems)) {
      const initialOverrides = {};
      const initialCategoryOverrides = {};

      importedItems.forEach((item, idx) => {
        const rawOwner = item.fileOwner || item.Owner || item.ownerCode || item.owner_code || item.ownerName;
        if (rawOwner) {
          initialOverrides[idx] = mapFileOwnerToMemberId(rawOwner);
        } else if (item.owner_id) {
          initialOverrides[idx] = item.owner_id;
        } else {
          initialOverrides[idx] = primaryOwner.id;
        }

        // Initialize category override from report if available
        if (categoryReport.processed && categoryReport.processed[idx]) {
          initialCategoryOverrides[idx] = categoryReport.processed[idx].resolvedCategory;
        }
      });

      setPerRowOverrides(initialOverrides);
      setCategoryOverrides(initialCategoryOverrides);
    }
  }, [isOpen, primaryOwner, existingCount, distinctOwnersInFile.length, importedItems, categoryReport.processed]);

  // Compute portfolio valuation being imported across all 11 asset types
  const portfolioSummary = useMemo(() => {
    let totalInvested = 0;
    let totalCurrent = 0;
    const count = importedItems && importedItems.length > 0 ? importedItems.length : effectiveImportedCount;

    if (importedItems && Array.isArray(importedItems)) {
      importedItems.forEach(item => {
        if (typeLower.includes('mf') || typeLower.includes('mutual')) {
          const cost = Number(item.costValue || item.investedAmount || 0) || (Number(item.unitBalance || item.units || 0) * Number(item.purchaseNav || item.nav || 0));
          const mkt = Number(item.marketValue || 0) || (Number(item.unitBalance || item.units || 0) * Number(item.nav || item.currentNav || 0)) || cost;
          totalInvested += cost;
          totalCurrent += mkt;
        } else if (typeLower.includes('stock')) {
          const qty = Number(item.qty || item.quantity || 0);
          const cost = qty * Number(item.avgCost || item.avgPurchasePrice || 0);
          const mkt = qty * (Number(item.cmp || item.currentMarketPrice || 0) || Number(item.avgCost || item.avgPurchasePrice || 0));
          totalInvested += cost;
          totalCurrent += mkt;
        } else if (typeLower.includes('fd') || typeLower.includes('deposit')) {
          const principal = Number(item.principal || item.cost || item.amount || 0);
          const maturity = Number(item.maturityAmt || item.maturityAmount || principal);
          totalInvested += principal;
          totalCurrent += maturity;
        } else if (typeLower.includes('saving')) {
          const bal = Number(item.balance || item.currentBalance || item.amount || 0);
          totalInvested += bal;
          totalCurrent += bal;
        } else if (typeLower.includes('bond')) {
          const cost = Number(item.valueAtCost || item.cost || item.purchaseValue || 0);
          const mkt = Number(item.valueAtMarket || item.currentValue || cost);
          totalInvested += cost;
          totalCurrent += mkt;
        } else if (typeLower.includes('commodit') || typeLower.includes('gold')) {
          const grams = Number(item.grams || item.weight || 0);
          const rate = Number(item.ratePerGram || item.purchaseRate || 0);
          const cost = Number(item.amount || (grams * rate) || 0);
          totalInvested += cost;
          totalCurrent += cost;
        } else if (typeLower.includes('pms') || typeLower.includes('alter')) {
          const cost = Number(item.investedAmount || item.cost || 0);
          const mkt = Number(item.currentAmount || item.currentValue || cost);
          totalInvested += cost;
          totalCurrent += mkt;
        } else if (typeLower.includes('prop') || typeLower.includes('real estate')) {
          const cost = Number(item.purchaseValue || item.cost || 0);
          const mkt = Number(item.marketValue || item.currentValue || cost);
          totalInvested += cost;
          totalCurrent += mkt;
        } else if (typeLower.includes('loan') || typeLower.includes('liabilit')) {
          const principal = Number(item.principal || 0);
          const outstanding = Number(item.outstanding || principal);
          totalInvested += principal;
          totalCurrent += outstanding;
        } else if (typeLower.includes('insur')) {
          const premium = Number(item.premium || 0);
          const sumAssured = Number(item.sumAssured || item.maturityValue || 0);
          totalInvested += premium;
          totalCurrent += sumAssured;
        } else if (typeLower.includes('retir')) {
          const amt = Number(item.currentAmount || item.corpus_amount || item.corpusAmount || 0);
          totalInvested += amt;
          totalCurrent += amt;
        } else {
          const cost = Number(item.principal || item.cost || item.amount || item.purchaseValue || item.investedAmount || item.currentAmount || 0);
          const mkt = Number(item.marketValue || item.currentValue || item.balance || item.maturityAmount || item.currentAmount || cost);
          totalInvested += cost;
          totalCurrent += mkt;
        }
      });
    }

    const isLoan = typeLower.includes('loan') || typeLower.includes('liabilit');
    const isInsurance = typeLower.includes('insur');
    const isSavings = typeLower.includes('saving');
    const isRetiral = typeLower.includes('retir');
    const isFD = typeLower.includes('fd') || typeLower.includes('deposit');

    let costLabel = "Invested Cost";
    let valuationLabel = "Current Valuation";

    if (isLoan) {
      costLabel = "Total Borrowed (Principal)";
      valuationLabel = "Outstanding Debt";
    } else if (isInsurance) {
      costLabel = "Total Premium Outflow";
      valuationLabel = "Total Sum Assured";
    } else if (isSavings) {
      costLabel = "Total Bank Balance";
      valuationLabel = "Liquid Funds";
    } else if (isRetiral) {
      costLabel = "Accumulated Retirals";
      valuationLabel = "Retirement Corpus";
    } else if (isFD) {
      costLabel = "Total Principal Deposited";
      valuationLabel = "Maturity Valuation";
    }

    const gain = totalCurrent - totalInvested;
    const gainPct = totalInvested > 0 ? (gain / totalInvested) * 100 : 0;

    return {
      count,
      totalInvested,
      totalCurrent,
      costLabel,
      valuationLabel,
      gain,
      gainPct,
      isLoan,
      isInsurance,
      isSavings,
      isRetiral
    };
  }, [importedItems, typeLower, effectiveImportedCount]);

  const selectedSingleOwner = availableOwners.find(o => o.id === singleOwnerId) || primaryOwner;

  const handleProceed = () => {
    // Generate final allocated items applying owner assignment and resolved categories
    const allocatedItems = importedItems.map((item, idx) => {
      const assignedOwnerId = assignmentMode === 'single'
        ? singleOwnerId
        : (perRowOverrides[idx] || item.owner_id || primaryOwner.id);
      
      const ownerObj = availableOwners.find(o => o.id === assignedOwnerId || o.name === assignedOwnerId) || primaryOwner;
      
      // Determine final confirmed category for Mutual Funds
      let finalCategory = item.fundSubType || item.category || 'Large Cap';
      if (isMutualFundImport) {
        finalCategory = categoryOverrides[idx] || (categoryReport.processed && categoryReport.processed[idx]?.resolvedCategory) || item.fundSubType || item.category || 'Large Cap';
        if (finalCategory === 'Others' || finalCategory === 'Value / Contra' || !ALL_MF_CATEGORIES.includes(finalCategory)) {
          const inferred = inferCategoryFromFundName(item.schemeName || item.fundName || item.name);
          if (inferred && inferred !== 'Others') {
            finalCategory = inferred;
          }
        }
      }

      const fundType = finalCategory === 'Debt'
        ? 'Debt'
        : (finalCategory === 'Hybrid' || finalCategory === 'Multi Asset')
          ? 'Hybrid'
          : (finalCategory === 'Gold/Commodity')
            ? 'Commodity'
            : (finalCategory === 'International')
              ? 'International'
              : 'Equity';

      return {
        ...item,
        owner_id: ownerObj.id,
        ownerName: ownerObj.name,
        Owner: ownerObj.name,
        fundSubType: finalCategory,
        category: finalCategory,
        fundType: fundType
      };
    });

    if (typeof onConfirm === 'function') {
      onConfirm({
        allocatedItems,
        importedItems: allocatedItems,
        selectedOwnerId: singleOwnerId,
        selectedOwner: selectedSingleOwner,
        importMode,
        assignmentMode,
        portfolioSummary
      });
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

      <div 
        className="relative bg-[#ffffff] dark:bg-[#151c18] border border-solid border-[#bec9c2]/40 dark:border-[#3b4b42] rounded-2xl sm:rounded-3xl shadow-2xl max-w-3xl w-full my-auto text-[#191c1a] dark:text-[#e1e3e0] overflow-hidden flex flex-col max-h-[92vh] z-10 animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Modal Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-[#003822] via-[#004e30] to-[#006d44] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-white shadow-inner shrink-0">
              <span className="material-symbols-outlined text-2xl">
                {label.toLowerCase().includes('stock') ? 'show_chart' : 
                 label.toLowerCase().includes('mutual') ? 'pie_chart' : 
                 label.toLowerCase().includes('loan') ? 'credit_card' :
                 label.toLowerCase().includes('insur') ? 'health_and_safety' :
                 label.toLowerCase().includes('deposit') || label.toLowerCase().includes('fd') ? 'lock_clock' :
                 label.toLowerCase().includes('saving') ? 'savings' :
                 label.toLowerCase().includes('bond') ? 'verified_user' :
                 label.toLowerCase().includes('gold') || label.toLowerCase().includes('commodit') ? 'toll' :
                 label.toLowerCase().includes('prop') ? 'real_estate_agent' :
                 label.toLowerCase().includes('retir') ? 'elderly' : 'account_balance_wallet'}
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold tracking-tight m-0 text-white">
                  {label} Import & Verification
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white uppercase tracking-wider">
                  Verified Pipeline
                </span>
              </div>
              <p className="text-xs text-white/80 m-0 mt-0.5 truncate max-w-xs sm:max-w-md">
                Statement: <span className="font-semibold text-white">{fileName || 'Statement Document'}</span> ({portfolioSummary.count} {portfolioSummary.count === 1 ? 'holding' : 'holdings'})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-all cursor-pointer border-none shrink-0"
            title="Close"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 custom-scrollbar overscroll-contain">
          
          {/* Portfolio Value Summary Card */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[#f0f5f1] dark:bg-[#1c2620] border border-solid border-[#d2ded6] dark:border-[#2e3e34] shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold tracking-wider text-[#3d5045] dark:text-[#a0b5a8] uppercase flex items-center gap-1.5">
                <span className="material-symbols-outlined text-sm text-[#006d44] dark:text-[#38e49d]">account_balance</span>
                Statement Valuation Overview
              </span>
              <span className="text-xs font-bold text-[#006d44] dark:text-[#38e49d] bg-[#006d44]/10 dark:bg-[#38e49d]/10 px-2.5 py-0.5 rounded-full">
                {portfolioSummary.count} Records Ready to Import
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-white dark:bg-[#151c18] border border-[#bec9c2]/30 dark:border-[#324338]">
                <div className="text-[10px] uppercase font-bold text-[#5c6e64] dark:text-[#889d91] truncate">
                  {portfolioSummary.costLabel}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono text-[#191c1a] dark:text-[#e1e3e0] mt-0.5 truncate">
                  {portfolioSummary.totalInvested > 0 ? fmtCurr(portfolioSummary.totalInvested) : '—'}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white dark:bg-[#151c18] border border-[#bec9c2]/30 dark:border-[#324338]">
                <div className="text-[10px] uppercase font-bold text-[#5c6e64] dark:text-[#889d91] truncate">
                  {portfolioSummary.valuationLabel}
                </div>
                <div className={`text-base sm:text-lg font-bold font-mono mt-0.5 truncate ${portfolioSummary.isLoan ? 'text-[#ba1a1a] dark:text-[#ffb4ab]' : 'text-[#006d44] dark:text-[#38e49d]'}`}>
                  {portfolioSummary.totalCurrent > 0 ? fmtCurr(portfolioSummary.totalCurrent) : fmtCurr(portfolioSummary.totalInvested)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white dark:bg-[#151c18] border border-[#bec9c2]/30 dark:border-[#324338] col-span-2 sm:col-span-1">
                <div className="text-[10px] uppercase font-bold text-[#5c6e64] dark:text-[#889d91] truncate">
                  {portfolioSummary.isLoan ? 'EMI & Liability' : portfolioSummary.isInsurance ? 'Insurance Cover' : 'Unrealized Gain / P&L'}
                </div>
                <div className={`text-base sm:text-lg font-bold font-mono mt-0.5 truncate ${portfolioSummary.gain >= 0 ? 'text-[#00875a] dark:text-[#38e49d]' : 'text-[#ba1a1a] dark:text-[#ffb4ab]'}`}>
                  {(!portfolioSummary.isLoan && !portfolioSummary.isInsurance && !portfolioSummary.isSavings && !portfolioSummary.isRetiral && portfolioSummary.gain !== 0) ? (
                    <>
                      {portfolioSummary.gain >= 0 ? '+' : ''}{fmtCurr(portfolioSummary.gain)}
                      <span className="text-xs font-semibold ml-1">
                        ({portfolioSummary.gain >= 0 ? '+' : ''}{portfolioSummary.gainPct.toFixed(1)}%)
                      </span>
                    </>
                  ) : (
                    <span className="text-xs font-semibold text-[#5c6e64] dark:text-[#889d91]">
                      {portfolioSummary.count} Active Positions
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Auto-Resolved Stock Symbols Notification Banner */}
          {autoResolvedCount > 0 && (
            <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-emerald-500/5 border border-solid border-emerald-500/30 dark:border-emerald-500/20 shadow-sm flex items-start gap-3 animate-fade-in">
              <span className="material-symbols-outlined text-emerald-600 dark:text-emerald-400 text-xl flex-shrink-0 mt-0.5">auto_fix_high</span>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5 flex-wrap">
                  <span>{autoResolvedCount} Stock Code{autoResolvedCount > 1 ? 's' : ''} Automatically Resolved to Official NSE Tickers</span>
                  <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-600 text-white uppercase tracking-wider">
                    Smart Mapping
                  </span>
                </div>
                <div className="text-[11px] text-emerald-900/80 dark:text-emerald-300/80 mt-1 leading-relaxed">
                  We analyzed your spreadsheet details (ICICI Direct mnemonic codes, ISINs, and company names) and mapped them to official NSE symbols so real-time prices will stream without 404 errors or wrong quotes.
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Category Review Step for Mutual Funds (Triggered when categories are inferred or unresolved) */}
          {isMutualFundImport && categoryReport.needsReviewCount > 0 && (
            <div className="p-4 sm:p-5 rounded-2xl bg-[#fffbf0] dark:bg-[#2a2211] border border-solid border-[#e5ba55]/50 dark:border-[#7a5e20] shadow-sm space-y-3 animate-fade-in">
              <div className="flex items-center justify-between gap-2 border-b border-solid border-[#e5ba55]/30 pb-2">
                <h3 className="font-bold text-sm text-[#725c00] dark:text-[#fed978] m-0 flex items-center gap-2">
                  <span className="material-symbols-outlined text-lg">category</span>
                  Confirm Categories for {categoryReport.needsReviewCount} Fund{categoryReport.needsReviewCount > 1 ? 's' : ''}
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#725c00]/15 text-[#725c00] dark:text-[#fed978]">
                  Verification Required
                </span>
              </div>
              <p className="text-[11px] text-[#725c00] dark:text-[#e0c477] m-0">
                These categories were {categoryReport.needsReview.some(r => r.categorySource === 'unresolved') ? 'inferred or could not be determined' : 'inferred from the fund name'} since the file didn't specify a recognized category. Confirm or change them below.
              </p>

              <div className="border border-solid border-[#e5ba55]/30 dark:border-[#7a5e20] rounded-xl overflow-x-auto max-h-48 overflow-y-auto custom-scrollbar bg-white dark:bg-[#1c2620]">
                <table className="w-full min-w-[480px] text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-[#fdf5df] dark:bg-[#382d16] text-[10px] font-bold text-[#725c00] dark:text-[#fed978] uppercase border-b border-[#e5ba55]/30">
                    <tr>
                      <th className="p-2.5 pl-3">Fund Name</th>
                      <th className="p-2.5">Detected Category</th>
                      <th className="p-2.5 pr-3">Confirm / Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#bec9c2]/20 dark:divide-[#2e3e34]">
                    {categoryReport.needsReview.map((row) => {
                      const origIdx = categoryReport.processed.indexOf(row);
                      const currentSelectedCat = categoryOverrides[origIdx] || row.resolvedCategory;
                      const isUnresolved = row.categorySource === 'unresolved';

                      return (
                        <tr key={origIdx} className="hover:bg-[#fff9e8] dark:hover:bg-[#2f2716] transition-colors">
                          <td className="p-2.5 pl-3 font-medium text-[#191c1a] dark:text-[#e1e3e0] truncate max-w-[220px]" title={row['Fund Name'] || row.schemeName}>
                            {row['Fund Name'] || row.schemeName || `Fund #${origIdx + 1}`}
                          </td>
                          <td className="p-2.5">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isUnresolved
                                ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 border border-amber-300'
                                : 'bg-[#e2faec] dark:bg-[#004e30]/40 text-[#006d44] dark:text-[#38e49d]'
                            }`}>
                              {row.resolvedCategory} ({isUnresolved ? 'Unresolved' : 'Inferred'})
                            </span>
                          </td>
                          <td className="p-2.5 pr-3">
                            <select
                              value={currentSelectedCat}
                              onChange={e => setCategoryOverrides({
                                ...categoryOverrides,
                                [origIdx]: e.target.value
                              })}
                              className="w-full p-1.5 rounded-lg border border-[#bec9c2]/60 dark:border-[#3a4a3f] bg-white dark:bg-[#1c2620] text-[#191c1a] dark:text-[#e1e3e0] text-xs font-semibold focus:ring-2 focus:ring-[#006d44] outline-none"
                            >
                              {ALL_MF_CATEGORIES.map(cat => (
                                <option key={cat} value={cat}>{cat}</option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Owner Assignment Step */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#151c18] border border-solid border-[#bec9c2]/40 dark:border-[#324338] shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-solid border-[#bec9c2]/20 dark:border-[#2e3e34] pb-3">
              <div>
                <h3 className="font-bold text-sm text-[#191c1a] dark:text-[#e1e3e0] m-0 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#006d44] dark:text-[#38e49d] text-lg">person_add</span>
                  Assign Owner for {portfolioSummary.count} Imported Holdings
                </h3>
                {distinctOwnersInFile.length > 0 ? (
                  <p className="text-[11px] text-[#5c6e64] dark:text-[#889d91] m-0 mt-1">
                    File contains owner value{distinctOwnersInFile.length > 1 ? 's' : ''}: <strong className="font-semibold text-[#006d44] dark:text-[#38e49d]">{distinctOwnersInFile.join(', ')}</strong>. You can keep these or reassign below.
                  </p>
                ) : (
                  <p className="text-[11px] text-[#5c6e64] dark:text-[#889d91] m-0 mt-1">
                    Select a family member to assign ownership for all imported holdings, or assign individually per fund.
                  </p>
                )}
              </div>

              {availableOwners.length > 1 ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#006d44]/15 text-[#006d44] dark:text-[#38e49d]">
                  {availableOwners.length} Family Members Registered
                </span>
              ) : null}
            </div>

            {/* Assignment Mode Toggle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                assignmentMode === 'single'
                  ? 'bg-[#e2faec] dark:bg-[#004e30]/30 border-[#006d44] dark:border-[#38e49d]'
                  : 'bg-white dark:bg-[#1c2620] border-[#bec9c2]/40 dark:border-[#2e3e34]'
              }`}>
                <input
                  type="radio"
                  name="assignmentMode"
                  value="single"
                  checked={assignmentMode === 'single'}
                  onChange={() => setAssignmentMode('single')}
                  className="mt-0.5 text-[#006d44] focus:ring-[#006d44]"
                />
                <div>
                  <div className="text-xs font-bold text-[#191c1a] dark:text-[#e1e3e0]">
                    Assign all {portfolioSummary.count} holdings to one family member
                  </div>
                  <div className="text-[10px] text-[#5c6e64] dark:text-[#889d91] mt-0.5">
                    Sets the same owner for every holding in this statement.
                  </div>
                </div>
              </label>

              <label className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                assignmentMode === 'perRow'
                  ? 'bg-[#e2faec] dark:bg-[#004e30]/30 border-[#006d44] dark:border-[#38e49d]'
                  : 'bg-white dark:bg-[#1c2620] border-[#bec9c2]/40 dark:border-[#2e3e34]'
              }`}>
                <input
                  type="radio"
                  name="assignmentMode"
                  value="perRow"
                  checked={assignmentMode === 'perRow'}
                  onChange={() => setAssignmentMode('perRow')}
                  className="mt-0.5 text-[#006d44] focus:ring-[#006d44]"
                />
                <div>
                  <div className="text-xs font-bold text-[#191c1a] dark:text-[#e1e3e0]">
                    Assign owner individually per fund
                  </div>
                  <div className="text-[10px] text-[#5c6e64] dark:text-[#889d91] mt-0.5">
                    Customize the owner for each individual holding row.
                  </div>
                </div>
              </label>
            </div>

            {/* Mode 1: Single Owner Selection */}
            {assignmentMode === 'single' && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {availableOwners.map(owner => {
                    const isSelected = singleOwnerId === owner.id;
                    return (
                      <button
                        key={owner.id}
                        type="button"
                        onClick={() => setSingleOwnerId(owner.id)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                          isSelected
                            ? 'bg-[#e2faec] dark:bg-[#004e30]/30 border-[#006d44] dark:border-[#38e49d] ring-2 ring-[#006d44]/20'
                            : 'bg-white dark:bg-[#1c2620] border-[#bec9c2]/40 dark:border-[#2e3e34] hover:bg-[#f4f7f5] dark:hover:bg-[#232f28]'
                        }`}
                      >
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                          isSelected
                            ? 'bg-[#006d44] text-white'
                            : 'bg-[#e8ece9] dark:bg-[#2e3e34] text-[#3d5045] dark:text-[#c0d4c7]'
                        }`}>
                          {String(owner.name || 'P').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-[#191c1a] dark:text-[#e1e3e0] truncate">
                              {owner.name}
                            </span>
                            {owner.is_primary ? (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-[#006d44]/15 text-[#006d44] dark:text-[#38e49d] uppercase">
                                Primary
                              </span>
                            ) : null}
                          </div>
                          <span className="text-[10px] text-[#5c6e64] dark:text-[#889d91]">
                            {owner.relationship || 'Family Member'}
                          </span>
                        </div>
                        {isSelected ? (
                          <span className="material-symbols-outlined text-[#006d44] dark:text-[#38e49d] text-lg">
                            check_circle
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                <div className="p-3 rounded-xl bg-[#eef4f0] dark:bg-[#1a251e] border border-[#d2ded6] dark:border-[#2b3a30] text-xs text-[#2c3d33] dark:text-[#b4c9bc] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-base text-[#006d44] dark:text-[#38e49d]">verified</span>
                    <span>
                      Allocating all {portfolioSummary.count} holdings to: <strong className="font-bold text-[#191c1a] dark:text-[#ffffff]">{selectedSingleOwner.name}</strong> ({selectedSingleOwner.relationship || 'Member'})
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Mode 2: Per-Row Owner Assignment Table */}
            {assignmentMode === 'perRow' && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#3d5045] dark:text-[#a0b5a8] uppercase">
                    Individual Holding Owner Mapping
                  </span>
                  {portfolioSummary.count > 5 ? (
                    <input
                      type="text"
                      placeholder="Search fund name..."
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                      className="px-2 py-1 rounded-lg text-xs border border-[#bec9c2]/40 bg-white dark:bg-[#1c2620] text-[#191c1a] dark:text-[#e1e3e0] outline-none"
                    />
                  ) : null}
                </div>

                <div className="border border-solid border-[#bec9c2]/30 dark:border-[#2e3e34] rounded-xl overflow-x-auto max-h-60 overflow-y-auto custom-scrollbar">
                  <table className="w-full min-w-[480px] text-left text-xs border-collapse">
                    <thead className="sticky top-0 bg-[#e8ece9] dark:bg-[#232f28] text-[10px] font-bold text-[#404944] dark:text-[#a0b5a8] uppercase border-b border-[#bec9c2]/30">
                      <tr>
                        <th className="p-2.5 pl-3">Fund / Asset Name</th>
                        <th className="p-2.5">File Owner</th>
                        <th className="p-2.5 pr-3">Assign To</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#bec9c2]/20 dark:divide-[#2e3e34]">
                      {importedItems
                        .filter(item => {
                          if (!searchTerm.trim()) return true;
                          const name = item.schemeName || item.fundName || item.symbol || item.companyName || item.name || '';
                          return String(name).toLowerCase().includes(searchTerm.toLowerCase());
                        })
                        .map((item) => {
                          const originalIdx = importedItems.indexOf(item);
                          const name = item.schemeName || item.fundName || item.symbol || item.companyName || item.bankName || item.securityName || item.name || `Holding #${originalIdx + 1}`;
                          const rawFileOwner = item.fileOwner || item.Owner || item.ownerCode || item.owner_code || item.ownerName || '—';
                          const currentAssignedId = perRowOverrides[originalIdx] || item.owner_id || primaryOwner.id;

                          return (
                            <tr key={originalIdx} className="hover:bg-[#f0f5f1] dark:hover:bg-[#1a251e] transition-colors">
                              <td className="p-2.5 pl-3 font-medium text-[#191c1a] dark:text-[#e1e3e0] truncate max-w-[240px]" title={name}>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span>{name}</span>
                                  {item.wasAutoResolved && (
                                    <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60" title={`Auto-resolved from '${item.originalSymbol || ''}' to official NSE symbol '${item.symbol}'`}>
                                      NSE: {item.symbol}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="p-2.5 font-mono text-[11px] text-[#5c6e64] dark:text-[#889d91]">
                                {rawFileOwner}
                              </td>
                              <td className="p-2.5 pr-3">
                                <select
                                  value={currentAssignedId}
                                  onChange={e => setPerRowOverrides({
                                    ...perRowOverrides,
                                    [originalIdx]: e.target.value
                                  })}
                                  className="w-full p-1.5 rounded-lg border border-[#bec9c2]/60 dark:border-[#3a4a3f] bg-white dark:bg-[#1c2620] text-[#191c1a] dark:text-[#e1e3e0] text-xs font-semibold focus:ring-2 focus:ring-[#006d44] outline-none"
                                >
                                  {availableOwners.map(m => (
                                    <option key={m.id} value={m.id}>
                                      {m.name} {m.relationship ? `(${m.relationship})` : ''}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Import Action (Append vs Replace) */}
          {existingCount > 0 ? (
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[#191c1a] dark:text-[#e1e3e0] block">
                Choose Import Action
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                  importMode === 'append'
                    ? 'bg-[#e2faec] dark:bg-[#004e30]/30 border-[#006d44] dark:border-[#38e49d]'
                    : 'bg-white dark:bg-[#1c2620] border-[#bec9c2]/40 dark:border-[#2e3e34]'
                }`}>
                  <input
                    type="radio"
                    name="importMode"
                    value="append"
                    checked={importMode === 'append'}
                    onChange={() => setImportMode('append')}
                    className="mt-0.5 text-[#006d44] focus:ring-[#006d44]"
                  />
                  <div>
                    <div className="text-xs font-bold text-[#191c1a] dark:text-[#e1e3e0]">
                      Merge / Add to Existing ({existingCount} current)
                    </div>
                    <div className="text-[10px] text-[#5c6e64] dark:text-[#889d91] mt-0.5">
                      Preserves current records and adds or consolidates new positions per owner.
                    </div>
                  </div>
                </label>

                <label className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                  importMode === 'replace'
                    ? 'bg-[#ffebee] dark:bg-[#4a1c1d]/30 border-[#ba1a1a] dark:border-[#ffb4ab]'
                    : 'bg-white dark:bg-[#1c2620] border-[#bec9c2]/40 dark:border-[#2e3e34]'
                }`}>
                  <input
                    type="radio"
                    name="importMode"
                    value="replace"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                    className="mt-0.5 text-[#ba1a1a] focus:ring-[#ba1a1a]"
                  />
                  <div>
                    <div className="text-xs font-bold text-[#ba1a1a] dark:text-[#ffb4ab]">
                      Replace All Existing ({existingCount} records)
                    </div>
                    <div className="text-[10px] text-[#5c6e64] dark:text-[#889d91] mt-0.5">
                      Clears current {label} and replaces entirely with this statement.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          ) : null}

        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 bg-[#f4f7f5] dark:bg-[#121815] border-t border-solid border-[#bec9c2]/30 dark:border-[#2e3e34] flex items-center justify-end gap-3 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-solid border-[#bec9c2]/60 text-[#404944] dark:text-[#c0d4c7] font-bold text-xs hover:bg-[#e8ece9] dark:hover:bg-[#1c2620] transition-all cursor-pointer bg-transparent"
          >
            Cancel
          </button>
          
          <button
            type="button"
            onClick={handleProceed}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#006d44] to-[#00875a] text-white font-bold text-xs hover:opacity-95 transition-all cursor-pointer border-none flex items-center gap-2 shadow-lg shadow-[#006d44]/20 active:scale-[0.98]"
          >
            <span className="material-symbols-outlined text-base">check_circle</span>
            {assignmentMode === 'single'
              ? `Continue with ${portfolioSummary.count} holdings for ${selectedSingleOwner.name}`
              : `Continue with ${portfolioSummary.count} holdings`}
          </button>
        </div>

      </div>
    </div>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(modalContent, document.body)
    : modalContent;
}

export default ImportConfirmModal;
