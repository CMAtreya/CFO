import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { formatCurrencyLocalized } from '../utils/localeConfig';
import { useModalScrollLock } from '../hooks/useModalScrollLock';

export function StockMergeModal({
  isOpen,
  onClose,
  mergesNeeded = [],
  itemsToInsert = [],
  brokerFormatLabel = '',
  onConfirm
}) {
  const [selectedMerges, setSelectedMerges] = useState({});

  useEffect(() => {
    if (mergesNeeded && mergesNeeded.length > 0) {
      const initial = {};
      mergesNeeded.forEach((m, idx) => {
        initial[idx] = true; // Default all merges to checked (enabled)
      });
      setSelectedMerges(initial);
    }
  }, [mergesNeeded]);

  if (!isOpen) return null;

  const toggleMerge = (idx) => {
    setSelectedMerges(prev => ({
      ...prev,
      [idx]: !prev[idx]
    }));
  };

  const handleSelectAll = (shouldSelect) => {
    const updated = {};
    mergesNeeded.forEach((_, idx) => {
      updated[idx] = shouldSelect;
    });
    setSelectedMerges(updated);
  };

  const handleApply = () => {
    const activeMerges = mergesNeeded.filter((_, idx) => selectedMerges[idx]);
    const skippedMerges = mergesNeeded.filter((_, idx) => !selectedMerges[idx]);
    onConfirm(activeMerges, itemsToInsert, skippedMerges);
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
        className="relative bg-white rounded-2xl sm:rounded-3xl border border-[#bec9c2]/40 shadow-2xl max-w-2xl w-full text-[#191c1a] max-h-[92vh] flex flex-col z-10 my-auto animate-fadeIn overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-[#bec9c2]/30 flex items-center justify-between bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#004532] text-[#b3efd4] flex items-center justify-center shadow-xs shrink-0">
              <span className="material-symbols-outlined text-xl">merge_type</span>
            </div>
            <div>
              <h3 className="text-lg font-black text-[#002d1f] m-0 tracking-tight">
                Merge Existing Stock Positions
              </h3>
              <p className="text-xs text-[#6f7973] m-0 mt-0.5">
                {brokerFormatLabel ? `${brokerFormatLabel} Import` : 'Stock Import Consolidation'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
            aria-label="Close"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Informational Subtext */}
        <div className="p-3.5 bg-surface-container-low rounded-xl border border-solid border-outline-variant/20 mb-4 text-xs leading-relaxed text-on-surface flex items-start gap-2 flex-shrink-0">
          <span className="material-symbols-outlined text-primary text-base mt-0.5">info</span>
          <div>
            The following stocks in your import file match existing holdings in your portfolio. Merging will aggregate holdings into a single position with a recalculated weighted-average purchase price.
          </div>
        </div>

        {/* Selection Toolbar */}
        <div className="flex items-center justify-between text-xs text-outline mb-2 px-1 flex-shrink-0">
          <span>{mergesNeeded.length} matching {mergesNeeded.length === 1 ? 'position' : 'positions'} found</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleSelectAll(true)}
              className="text-primary font-bold hover:underline cursor-pointer bg-transparent border-none p-0"
            >
              Merge All
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => handleSelectAll(false)}
              className="text-outline font-medium hover:underline cursor-pointer bg-transparent border-none p-0"
            >
              Skip All
            </button>
          </div>
        </div>

        {/* Merges List */}
        <div className="overflow-y-auto space-y-3 pr-1 custom-scrollbar flex-1 mb-4">
          {mergesNeeded.map((m, idx) => {
            const isChecked = !!selectedMerges[idx];
            const stockName = m.newItem?.companyName || m.existingItem?.companyName || m.newItem?.symbol || 'Stock';
            const ticker = m.newItem?.symbol || m.existingItem?.symbol || '';
            const existingQty = m.existingItem?.qty || 0;
            const existingPrice = m.existingItem?.avgCost || 0;
            const newQty = m.newItem?.qty || 0;
            const newPrice = m.newItem?.avgCost || 0;
            const mergedQty = m.updatedQuantity;
            const mergedPrice = m.updatedAvgPrice;

            return (
              <div
                key={idx}
                className={`p-4 rounded-xl border transition-all ${
                  isChecked
                    ? 'bg-white border-[#1b6b51]/40 shadow-sm'
                    : 'bg-surface-container-low/60 border-outline-variant/20 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-on-surface">{stockName}</span>
                    {ticker && (
                      <span className="px-2 py-0.5 rounded bg-surface-container-high text-[11px] font-mono text-outline font-semibold">
                        {ticker}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleMerge(idx)}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                      isChecked
                        ? 'bg-[#1b6b51]/10 border-[#1b6b51] text-[#1b6b51]'
                        : 'bg-surface-container-high border-outline/30 text-outline'
                    }`}
                  >
                    <span className="material-symbols-outlined text-sm">
                      {isChecked ? 'check_circle' : 'do_not_disturb_on'}
                    </span>
                    {isChecked ? 'Will Merge' : 'Skip'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs bg-surface-container-low p-2.5 rounded-lg border border-solid border-outline-variant/15">
                  <div>
                    <div className="text-[10px] text-outline uppercase font-semibold tracking-wider">Existing Position</div>
                    <div className="font-bold text-on-surface mt-0.5">
                      {existingQty} shares @ {formatCurrencyLocalized(existingPrice, false, false)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-primary uppercase font-semibold tracking-wider">Import Position</div>
                    <div className="font-bold text-primary mt-0.5">
                      +{newQty} shares @ {formatCurrencyLocalized(newPrice, false, false)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#1b6b51] uppercase font-semibold tracking-wider">Merged Position</div>
                    <div className="font-bold text-[#1b6b51] mt-0.5">
                      {mergedQty} shares @ {formatCurrencyLocalized(mergedPrice, false, false)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-3 border-t border-outline-variant/20 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg border border-solid border-outline/30 text-on-surface font-medium text-xs hover:bg-surface-container-high transition-all cursor-pointer bg-transparent"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="px-5 py-2.5 rounded-lg bg-[#002d1f] text-white font-bold text-xs hover:bg-[#002116] transition-all cursor-pointer border-none flex items-center gap-1.5 shadow-sm active:scale-[0.98]"
          >
            <span className="material-symbols-outlined text-base">published_with_changes</span>
            Confirm & Apply ({Object.values(selectedMerges).filter(Boolean).length} Merges, {itemsToInsert.length} New)
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(modalContent, document.body)
    : modalContent;
}

export default StockMergeModal;
