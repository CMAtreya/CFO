import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

/**
 * Standardized Currency Formatter
 */
const fmtCurr = (val) => {
  const num = Number(val) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(num);
};

export function AssetImportAllocationModal({
  isOpen,
  onClose,
  onConfirm,
  assetLabel = 'Assets',
  assetType = 'mf', // 'mf' | 'stocks' | 'general'
  fileName = '',
  existingCount = 0,
  importedItems = [],
  owners = []
}) {
  const primaryOwner = owners.find(o => o.is_primary) || owners[0] || { id: 'owner_cm', name: 'Primary Owner' };
  const [selectedOwnerId, setSelectedOwnerId] = useState(primaryOwner.id);
  const [importMode, setImportMode] = useState(existingCount > 0 ? 'append' : 'replace');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (primaryOwner) {
      setSelectedOwnerId(primaryOwner.id);
    }
    setImportMode(existingCount > 0 ? 'append' : 'replace');
  }, [isOpen, primaryOwner, existingCount]);

  // Compute total portfolio value being imported
  const portfolioSummary = useMemo(() => {
    let totalInvested = 0;
    let totalCurrent = 0;
    let count = importedItems.length;

    importedItems.forEach(item => {
      // Mutual funds: costValue / marketValue or units * nav
      if (assetType === 'mf' || assetLabel.toLowerCase().includes('mutual')) {
        const cost = Number(item.costValue || item.investedAmount || 0) || (Number(item.unitBalance || item.units || 0) * Number(item.purchaseNav || item.nav || 0));
        const mkt = Number(item.marketValue || 0) || (Number(item.unitBalance || item.units || 0) * Number(item.nav || item.currentNav || 0)) || cost;
        totalInvested += cost;
        totalCurrent += mkt;
      } 
      // Stocks: qty * avgCost / qty * cmp
      else if (assetType === 'stocks' || assetLabel.toLowerCase().includes('stock')) {
        const qty = Number(item.qty || item.quantity || 0);
        const cost = qty * Number(item.avgCost || item.avgPurchasePrice || 0);
        const mkt = qty * (Number(item.cmp || item.currentMarketPrice || 0) || Number(item.avgCost || item.avgPurchasePrice || 0));
        totalInvested += cost;
        totalCurrent += mkt;
      }
      // General assets: principal / amount / invested
      else {
        const cost = Number(item.principal || item.cost || item.amount || item.purchaseValue || item.investedAmount || item.currentAmount || 0);
        const mkt = Number(item.marketValue || item.currentValue || item.balance || item.maturityAmount || item.currentAmount || cost);
        totalInvested += cost;
        totalCurrent += mkt;
      }
    });

    const gain = totalCurrent - totalInvested;
    const gainPct = totalInvested > 0 ? (gain / totalInvested) * 100 : 0;

    return {
      count,
      totalInvested,
      totalCurrent,
      gain,
      gainPct
    };
  }, [importedItems, assetType, assetLabel]);

  const selectedOwner = owners.find(o => o.id === selectedOwnerId) || primaryOwner;

  const filteredPreviewItems = useMemo(() => {
    if (!searchTerm.trim()) return importedItems.slice(0, 50);
    const q = searchTerm.toLowerCase();
    return importedItems.filter(item => {
      const name = item.schemeName || item.fundName || item.symbol || item.companyName || item.name || '';
      return String(name).toLowerCase().includes(q);
    }).slice(0, 50);
  }, [importedItems, searchTerm]);

  if (!isOpen) return null;

  const handleProceed = () => {
    onConfirm({
      selectedOwnerId,
      importMode,
      selectedOwner,
      portfolioSummary
    });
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
        className="relative bg-[#ffffff] dark:bg-[#151c18] border border-solid border-[#bec9c2]/40 dark:border-[#3b4b42] rounded-2xl sm:rounded-3xl shadow-2xl max-w-2xl w-full my-auto text-[#191c1a] dark:text-[#e1e3e0] overflow-hidden flex flex-col max-h-[92vh] z-10 animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Modal Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-[#003822] via-[#004e30] to-[#006d44] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-white shadow-inner shrink-0">
              <span className="material-symbols-outlined text-2xl">
                {assetType === 'stocks' ? 'show_chart' : assetType === 'mf' ? 'pie_chart' : 'account_balance_wallet'}
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold tracking-tight m-0 text-white">
                  {assetLabel} Import & Allocation
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white uppercase tracking-wider">
                  Verified Format
                </span>
              </div>
              <p className="text-xs text-white/80 m-0 mt-0.5 truncate max-w-xs sm:max-w-md">
                Source File: <span className="font-semibold text-white">{fileName || 'Statement Document'}</span> ({portfolioSummary.count} records)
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
                Allocated Portfolio Valuation Summary
              </span>
              <span className="text-xs font-bold text-[#006d44] dark:text-[#38e49d] bg-[#006d44]/10 dark:bg-[#38e49d]/10 px-2.5 py-0.5 rounded-full">
                {portfolioSummary.count} Positions Detected
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {/* Invested Cost */}
              <div className="p-3 rounded-xl bg-white dark:bg-[#151c18] border border-[#bec9c2]/30 dark:border-[#324338]">
                <div className="text-[10px] uppercase font-bold text-[#5c6e64] dark:text-[#889d91]">Invested Cost</div>
                <div className="text-base sm:text-lg font-bold font-mono text-[#191c1a] dark:text-[#e1e3e0] mt-0.5 truncate">
                  {fmtCurr(portfolioSummary.totalInvested)}
                </div>
              </div>

              {/* Current Value */}
              <div className="p-3 rounded-xl bg-white dark:bg-[#151c18] border border-[#bec9c2]/30 dark:border-[#324338]">
                <div className="text-[10px] uppercase font-bold text-[#5c6e64] dark:text-[#889d91]">Current Valuation</div>
                <div className="text-base sm:text-lg font-bold font-mono text-[#006d44] dark:text-[#38e49d] mt-0.5 truncate">
                  {fmtCurr(portfolioSummary.totalCurrent)}
                </div>
              </div>

              {/* Estimated P&L / Returns */}
              <div className="p-3 rounded-xl bg-white dark:bg-[#151c18] border border-[#bec9c2]/30 dark:border-[#324338] col-span-2 sm:col-span-1">
                <div className="text-[10px] uppercase font-bold text-[#5c6e64] dark:text-[#889d91]">Unrealized Gain / P&L</div>
                <div className={`text-base sm:text-lg font-bold font-mono mt-0.5 truncate ${portfolioSummary.gain >= 0 ? 'text-[#00875a] dark:text-[#38e49d]' : 'text-[#ba1a1a] dark:text-[#ffb4ab]'}`}>
                  {portfolioSummary.gain >= 0 ? '+' : ''}{fmtCurr(portfolioSummary.gain)}
                  <span className="text-xs font-semibold ml-1">
                    ({portfolioSummary.gain >= 0 ? '+' : ''}{portfolioSummary.gainPct.toFixed(1)}%)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Family Member Owner Allocation */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-[#191c1a] dark:text-[#e1e3e0] flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-base text-[#006d44] dark:text-[#38e49d]">person_add</span>
                Allocate These Assets To Family Member
              </span>
              <span className="text-[10px] font-normal text-[#5c6e64] dark:text-[#889d91]">
                Assigns portfolio ownership
              </span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {owners.map(owner => {
                const isSelected = selectedOwnerId === owner.id;
                return (
                  <button
                    key={owner.id}
                    type="button"
                    onClick={() => setSelectedOwnerId(owner.id)}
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

            {/* Dynamic Allocation Note */}
            <div className="p-2.5 rounded-lg bg-[#eef4f0] dark:bg-[#1a251e] border border-[#d2ded6] dark:border-[#2b3a30] text-[11px] text-[#2c3d33] dark:text-[#b4c9bc] flex items-center gap-2">
              <span className="material-symbols-outlined text-sm text-[#006d44] dark:text-[#38e49d]">info</span>
              <span>
                All <strong className="font-semibold">{portfolioSummary.count} records</strong> totaling <strong className="font-semibold text-[#006d44] dark:text-[#38e49d]">{fmtCurr(portfolioSummary.totalCurrent)}</strong> will be credited to <strong className="font-semibold">{selectedOwner.name}</strong>'s portfolio.
              </span>
            </div>
          </div>

          {/* Import Mode Selection */}
          {existingCount > 0 ? (
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[#191c1a] dark:text-[#e1e3e0] block">
                Select Import Action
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
                      Preserves existing records and appends/consolidates new positions.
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
                      Clears current {assetLabel} and replaces entirely with this file.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          ) : null}

          {/* Asset Preview Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-[#191c1a] dark:text-[#e1e3e0]">
                Assets Preview ({portfolioSummary.count})
              </label>
              {portfolioSummary.count > 5 ? (
                <input
                  type="text"
                  placeholder="Filter preview items..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="px-2 py-1 rounded-lg text-xs border border-[#bec9c2]/40 bg-white dark:bg-[#1c2620] text-[#191c1a] dark:text-[#e1e3e0] outline-none"
                />
              ) : null}
            </div>

            <div className="border border-solid border-[#bec9c2]/30 dark:border-[#2e3e34] rounded-xl overflow-x-auto max-h-48 overflow-y-auto custom-scrollbar">
              <table className="w-full min-w-[480px] text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-[#e8ece9] dark:bg-[#232f28] text-[10px] font-bold text-[#404944] dark:text-[#a0b5a8] uppercase border-b border-[#bec9c2]/30">
                  <tr>
                    <th className="p-2 pl-3">Asset / Scheme Name</th>
                    <th className="p-2 text-right">Units / Qty</th>
                    <th className="p-2 text-right">Invested Value</th>
                    <th className="p-2 text-right pr-3">Current Valuation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#bec9c2]/20 dark:divide-[#2e3e34]">
                  {filteredPreviewItems.map((item, idx) => {
                    const name = item.schemeName || item.fundName || item.symbol || item.companyName || item.name || `Position #${idx + 1}`;
                    const units = Number(item.unitBalance || item.units || item.qty || item.quantity || 0);
                    
                    let cost = Number(item.costValue || item.investedAmount || 0);
                    if (!cost && units > 0 && item.avgCost) cost = units * item.avgCost;
                    if (!cost && units > 0 && item.purchaseNav) cost = units * item.purchaseNav;

                    let mkt = Number(item.marketValue || item.currentValue || 0);
                    if (!mkt && units > 0 && item.cmp) mkt = units * item.cmp;
                    if (!mkt && units > 0 && item.nav) mkt = units * item.nav;
                    if (!mkt) mkt = cost;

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
            Allocate & Import {fmtCurr(portfolioSummary.totalCurrent)} to {selectedOwner.name}
          </button>
        </div>

      </div>
    </div>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(modalContent, document.body)
    : modalContent;
}

export default AssetImportAllocationModal;
