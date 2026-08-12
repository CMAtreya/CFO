import React, { useState, useEffect, useMemo } from 'react';
import { DB } from '../utils/db';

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

  // Fetch owners from DB if not passed directly
  const availableOwners = useMemo(() => {
    if (owners && owners.length > 0) return owners;
    const dbOwners = DB.get('owners');
    if (dbOwners && dbOwners.length > 0) return dbOwners;
    return [{ id: 'owner_cm', name: 'Chinmaya M', relationship: 'Self', is_primary: 1 }];
  }, [owners]);

  const hasMultipleOwners = availableOwners.length > 1;
  const primaryOwner = availableOwners.find(o => o.is_primary) || availableOwners[0] || { id: 'owner_cm', name: 'Primary Owner' };
  
  const [selectedOwnerId, setSelectedOwnerId] = useState(primaryOwner.id);
  const [importMode, setImportMode] = useState(existingCount > 0 ? 'append' : 'replace');
  const [searchTerm, setSearchTerm] = useState('');
  const [allocationStrategy, setAllocationStrategy] = useState('single'); // 'single' | 'from_file'

  // Detect if imported items contain multiple distinct owners from file
  const fileOwnerNames = useMemo(() => {
    if (!importedItems || !Array.isArray(importedItems)) return [];
    const set = new Set();
    importedItems.forEach(item => {
      if (item.owner_id) set.add(item.owner_id);
    });
    return Array.from(set);
  }, [importedItems]);

  const canUseFileOwners = fileOwnerNames.length > 1;

  useEffect(() => {
    if (primaryOwner) {
      setSelectedOwnerId(primaryOwner.id);
    }
    setImportMode(existingCount > 0 ? 'append' : 'replace');
    setAllocationStrategy('single');
  }, [isOpen, primaryOwner, existingCount]);

  // Compute portfolio valuation being imported across all 11 asset types
  const portfolioSummary = useMemo(() => {
    let totalInvested = 0;
    let totalCurrent = 0;
    const count = importedItems && importedItems.length > 0 ? importedItems.length : effectiveImportedCount;
    const typeLower = (assetType || label).toLowerCase();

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
  }, [importedItems, assetType, label, effectiveImportedCount]);

  const selectedOwner = availableOwners.find(o => o.id === selectedOwnerId) || primaryOwner;

  const previewItems = useMemo(() => {
    if (!importedItems || !Array.isArray(importedItems)) return [];
    if (!searchTerm.trim()) return importedItems.slice(0, 50);
    const q = searchTerm.toLowerCase();
    return importedItems.filter(item => {
      const name = item.schemeName || item.fundName || item.symbol || item.companyName || item.bankName || item.securityName || item.name || item.propertyName || item.trustEpfo || '';
      return String(name).toLowerCase().includes(q);
    }).slice(0, 50);
  }, [importedItems, searchTerm]);

  if (!isOpen) return null;

  const handleProceed = () => {
    if (typeof onConfirm === 'function') {
      onConfirm({
        selectedOwnerId,
        importMode,
        allocationStrategy,
        selectedOwner,
        portfolioSummary,
        importedItems
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-3 sm:p-4 animate-fade-in overflow-y-auto">
      <div className="bg-[#ffffff] dark:bg-[#151c18] border border-solid border-[#bec9c2]/40 dark:border-[#3b4b42] rounded-3xl shadow-2xl max-w-2xl w-full my-6 text-[#191c1a] dark:text-[#e1e3e0] overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Modal Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-[#003822] via-[#004e30] to-[#006d44] text-white flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-white shadow-inner flex-shrink-0">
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
                <h2 className="font-syne text-lg sm:text-xl font-bold tracking-tight m-0 text-white">
                  {label} Import & Allocation
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white uppercase tracking-wider">
                  Verified Format
                </span>
              </div>
              <p className="text-xs text-white/80 m-0 mt-0.5 truncate max-w-xs sm:max-w-md">
                Statement: <span className="font-semibold text-white">{fileName || 'Statement Document'}</span> ({portfolioSummary.count} {portfolioSummary.count === 1 ? 'position' : 'positions'})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer border-none"
            title="Close"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 custom-scrollbar">
          
          {/* Portfolio Value Summary Card */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[#f0f5f1] dark:bg-[#1c2620] border border-solid border-[#d2ded6] dark:border-[#2e3e34] shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold tracking-wider text-[#3d5045] dark:text-[#a0b5a8] uppercase flex items-center gap-1.5">
                <span className="material-symbols-outlined text-sm text-[#006d44] dark:text-[#38e49d]">account_balance</span>
                Statement Portfolio Valuation
              </span>
              <span className="text-xs font-bold text-[#006d44] dark:text-[#38e49d] bg-[#006d44]/10 dark:bg-[#38e49d]/10 px-2.5 py-0.5 rounded-full">
                {portfolioSummary.count} Records Being Allocated
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {/* Cost / Invested Metric */}
              <div className="p-3 rounded-xl bg-white dark:bg-[#151c18] border border-[#bec9c2]/30 dark:border-[#324338]">
                <div className="text-[10px] uppercase font-bold text-[#5c6e64] dark:text-[#889d91] truncate">
                  {portfolioSummary.costLabel}
                </div>
                <div className="text-base sm:text-lg font-bold font-mono text-[#191c1a] dark:text-[#e1e3e0] mt-0.5 truncate">
                  {portfolioSummary.totalInvested > 0 ? fmtCurr(portfolioSummary.totalInvested) : '—'}
                </div>
              </div>

              {/* Valuation / Current Value Metric */}
              <div className="p-3 rounded-xl bg-white dark:bg-[#151c18] border border-[#bec9c2]/30 dark:border-[#324338]">
                <div className="text-[10px] uppercase font-bold text-[#5c6e64] dark:text-[#889d91] truncate">
                  {portfolioSummary.valuationLabel}
                </div>
                <div className={`text-base sm:text-lg font-bold font-mono mt-0.5 truncate ${portfolioSummary.isLoan ? 'text-[#ba1a1a] dark:text-[#ffb4ab]' : 'text-[#006d44] dark:text-[#38e49d]'}`}>
                  {portfolioSummary.totalCurrent > 0 ? fmtCurr(portfolioSummary.totalCurrent) : fmtCurr(portfolioSummary.totalInvested)}
                </div>
              </div>

              {/* Growth / Gain Metric (for investments) */}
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

          {/* Owner Allocation Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-[#191c1a] dark:text-[#e1e3e0] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base text-[#006d44] dark:text-[#38e49d]">person_add</span>
                Assign Portfolio Ownership
              </label>
              {hasMultipleOwners ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#006d44]/15 text-[#006d44] dark:text-[#38e49d]">
                  {availableOwners.length} Family Members Registered
                </span>
              ) : null}
            </div>

            {/* If multiple owners, show prominent notification banner */}
            {hasMultipleOwners ? (
              <div className="p-3 rounded-xl bg-[#e2faec] dark:bg-[#004e30]/30 border border-[#006d44]/30 dark:border-[#38e49d]/30 text-xs text-[#003822] dark:text-[#a0eec9] flex items-center gap-2.5 shadow-sm">
                <span className="material-symbols-outlined text-lg text-[#006d44] dark:text-[#38e49d] flex-shrink-0">
                  diversity_3
                </span>
                <div>
                  <strong className="font-bold">Multiple Family Members Detected:</strong> Please select which family member owns this {label} portfolio of <strong className="font-bold text-[#006d44] dark:text-[#38e49d]">{fmtCurr(portfolioSummary.totalCurrent || portfolioSummary.totalInvested)}</strong>.
                </div>
              </div>
            ) : null}

            {/* Owner Selection Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {availableOwners.map(owner => {
                const isSelected = selectedOwnerId === owner.id && allocationStrategy === 'single';
                return (
                  <button
                    key={owner.id}
                    type="button"
                    onClick={() => {
                      setSelectedOwnerId(owner.id);
                      setAllocationStrategy('single');
                    }}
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

            {/* Dynamic Allocation Value Callout */}
            <div className="p-3 rounded-xl bg-[#eef4f0] dark:bg-[#1a251e] border border-[#d2ded6] dark:border-[#2b3a30] text-xs text-[#2c3d33] dark:text-[#b4c9bc] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-base text-[#006d44] dark:text-[#38e49d]">verified</span>
                <span>
                  Allocating to: <strong className="font-bold text-[#191c1a] dark:text-[#ffffff]">{selectedOwner.name}</strong> ({selectedOwner.relationship || 'Member'})
                </span>
              </div>
              <span className="font-mono font-bold text-[#006d44] dark:text-[#38e49d] text-sm">
                {fmtCurr(portfolioSummary.totalCurrent || portfolioSummary.totalInvested)}
              </span>
            </div>
          </div>

          {/* Import Mode Selection (Append / Replace) */}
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
                      Preserves current records and adds or consolidates new positions.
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

          {/* Asset Preview Table */}
          {previewItems.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-[#191c1a] dark:text-[#e1e3e0]">
                  Statement Holdings Preview ({portfolioSummary.count})
                </label>
                {portfolioSummary.count > 5 ? (
                  <input
                    type="text"
                    placeholder="Filter preview..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    className="px-2 py-1 rounded-lg text-xs border border-[#bec9c2]/40 bg-white dark:bg-[#1c2620] text-[#191c1a] dark:text-[#e1e3e0] outline-none"
                  />
                ) : null}
              </div>

              <div className="border border-solid border-[#bec9c2]/30 dark:border-[#2e3e34] rounded-xl overflow-hidden max-h-48 overflow-y-auto custom-scrollbar">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-[#e8ece9] dark:bg-[#232f28] text-[10px] font-bold text-[#404944] dark:text-[#a0b5a8] uppercase border-b border-[#bec9c2]/30">
                    <tr>
                      <th className="p-2 pl-3">Asset / Scheme Name</th>
                      <th className="p-2 text-right">Units / Quantity</th>
                      <th className="p-2 text-right">{portfolioSummary.costLabel}</th>
                      <th className="p-2 text-right pr-3">{portfolioSummary.valuationLabel}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#bec9c2]/20 dark:divide-[#2e3e34]">
                    {previewItems.map((item, idx) => {
                      const name = item.schemeName || item.fundName || item.symbol || item.companyName || item.bankName || item.securityName || item.name || item.propertyName || item.trustEpfo || `Position #${idx + 1}`;
                      const units = Number(item.unitBalance || item.units || item.qty || item.quantity || item.grams || 0);
                      
                      let cost = Number(item.costValue || item.investedAmount || item.principal || item.purchaseValue || item.valueAtCost || item.amount || item.currentAmount || item.balance || 0);
                      if (!cost && units > 0 && item.avgCost) cost = units * item.avgCost;
                      if (!cost && units > 0 && item.purchaseNav) cost = units * item.purchaseNav;
                      if (!cost && units > 0 && item.ratePerGram) cost = units * item.ratePerGram;

                      let mkt = Number(item.marketValue || item.currentValue || item.currentAmount || item.outstanding || item.sumAssured || item.valueAtMarket || item.maturityAmt || item.balance || cost);
                      if (units > 0 && item.cmp) mkt = units * item.cmp;
                      if (units > 0 && item.nav) mkt = units * item.nav;

                      return (
                        <tr key={idx} className="hover:bg-[#f0f5f1] dark:hover:bg-[#1a251e] transition-colors">
                          <td className="p-2 pl-3 font-medium text-[#191c1a] dark:text-[#e1e3e0] truncate max-w-[200px]" title={name}>
                            {name}
                          </td>
                          <td className="p-2 text-right font-mono text-[#5c6e64] dark:text-[#889d91]">
                            {units > 0 ? units.toLocaleString('en-IN', { maximumFractionDigits: 3 }) : '—'}
                          </td>
                          <td className="p-2 text-right font-mono font-medium text-[#191c1a] dark:text-[#e1e3e0]">
                            {cost > 0 ? fmtCurr(cost) : '—'}
                          </td>
                          <td className="p-2 text-right font-mono font-bold text-[#006d44] dark:text-[#38e49d] pr-3">
                            {fmtCurr(mkt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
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
            Allocate {fmtCurr(portfolioSummary.totalCurrent || portfolioSummary.totalInvested)} to {selectedOwner.name}
          </button>
        </div>

      </div>
    </div>
  );
}

export default ImportConfirmModal;
