import React, { useState, useEffect, useMemo } from 'react';
import { fmtCurr } from '../utils/formatters';
import {
  ASSET_TABLE_METADATA,
  getOwnershipMetrics,
  allocateAllAssetsToOneOwner,
  allocateCategoryToOneOwner,
  autoAllocateIfSingleMember,
  fixAllUnallocatedAssets
} from '../utils/ownerAssetEngine';

export default function OneShotAssetAllocationCard({ owners = [], showToast, onAllocationComplete }) {
  const [metrics, setMetrics] = useState(() => getOwnershipMetrics());
  const [selectedTargetOwner, setSelectedTargetOwner] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [categoryAssignments, setCategoryAssignments] = useState({});
  const [showCategoryMatrix, setShowCategoryMatrix] = useState(false);

  const refreshMetrics = () => {
    const fresh = getOwnershipMetrics();
    setMetrics(fresh);
    if (fresh.primaryOwner && !selectedTargetOwner) {
      setSelectedTargetOwner(fresh.primaryOwner.id);
    }
  };

  useEffect(() => {
    refreshMetrics();
    const handleUpdate = () => refreshMetrics();
    window.addEventListener('mycfo:owners-updated', handleUpdate);
    window.addEventListener('mycfo:assets-updated', handleUpdate);
    return () => {
      window.removeEventListener('mycfo:owners-updated', handleUpdate);
      window.removeEventListener('mycfo:assets-updated', handleUpdate);
    };
  }, [owners]);

  useEffect(() => {
    if (metrics.primaryOwner && !selectedTargetOwner) {
      setSelectedTargetOwner(metrics.primaryOwner.id);
    }
    // Initialize category assignments with primary owner or sole owner
    const initCat = {};
    ASSET_TABLE_METADATA.forEach(m => {
      initCat[m.table] = metrics.primaryOwner?.id || owners[0]?.id || '';
    });
    setCategoryAssignments(initCat);
  }, [metrics.primaryOwner, owners]);

  const isSingleMember = owners.length === 1;
  const soleMember = owners[0];

  // 1. One-Shot 100% Portfolio Reallocation
  const handleAllocateAllToOneOwner = async () => {
    if (!selectedTargetOwner) {
      showToast?.('Please select a target family member', 'error');
      return;
    }
    const targetObj = owners.find(o => o.id === selectedTargetOwner);
    if (!targetObj) return;

    if (!window.confirm(`Allocate 100% of all assets and liabilities across all 12 categories to ${targetObj.name}?`)) {
      return;
    }

    setIsProcessing(true);
    try {
      const res = await allocateAllAssetsToOneOwner(selectedTargetOwner);
      refreshMetrics();
      onAllocationComplete?.();
      showToast?.(`✅ 100% of portfolio (${res.totalItemsUpdated} holdings, ${fmtCurr(res.totalValueAllocated)}) allocated to ${targetObj.name} in one shot!`, 'success');
    } catch (err) {
      showToast?.(`Allocation error: ${err.message}`, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  // 2. Single Member Mode Auto-Allocation Trigger
  const handleSyncSingleMember = async () => {
    setIsProcessing(true);
    try {
      const res = await autoAllocateIfSingleMember();
      refreshMetrics();
      onAllocationComplete?.();
      showToast?.(`✅ All holdings verified and 100% linked to ${soleMember.name}!`, 'success');
    } catch (err) {
      showToast?.(`Sync error: ${err.message}`, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  // 3. Fix Unallocated Assets
  const handleFixUnallocated = async () => {
    setIsProcessing(true);
    try {
      const res = await fixAllUnallocatedAssets(selectedTargetOwner || metrics.primaryOwner?.id);
      refreshMetrics();
      onAllocationComplete?.();
      showToast?.(`✅ Fixed ${res.fixedCount} unassigned holdings and allocated to ${res.targetOwner.name}!`, 'success');
    } catch (err) {
      showToast?.(`Fix error: ${err.message}`, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  // 4. Batch Category Allocation
  const handleSaveCategoryAllocations = async () => {
    setIsProcessing(true);
    try {
      let totalCategoriesUpdated = 0;
      for (const meta of ASSET_TABLE_METADATA) {
        const assignedOwnerId = categoryAssignments[meta.table];
        if (assignedOwnerId) {
          await allocateCategoryToOneOwner(meta.table, assignedOwnerId);
          totalCategoriesUpdated += 1;
        }
      }
      refreshMetrics();
      onAllocationComplete?.();
      showToast?.(`✅ Successfully updated ownership across ${totalCategoriesUpdated} asset categories!`, 'success');
    } catch (err) {
      showToast?.(`Category allocation error: ${err.message}`, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="bg-white border border-[#bec9c2] rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
      {/* Title & Description */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#004532]/10 text-[#004532] flex items-center justify-center font-bold">
              <span className="material-symbols-outlined text-[24px]">hub</span>
            </div>
            <div>
              <h3 className="text-xl font-black text-[#002d1f] tracking-tight m-0">
                One-Shot Asset Allocation Center
              </h3>
              <p className="text-xs text-[#404944] mt-0.5">
                Instantly allocate 100% of holdings or entire asset categories to designated family members in one shot.
              </p>
            </div>
          </div>
        </div>

        {/* Global Stats Badge */}
        <div className="flex items-center gap-2 bg-[#f8faf6] px-3.5 py-2 rounded-2xl border border-[#e1e3e0] shrink-0">
          <div className="text-right">
            <span className="text-[10px] uppercase font-bold text-[#404944] block">Total Portfolio</span>
            <span className="text-sm font-black text-[#002d1f] font-numeric-data tabular-nums">{fmtCurr(metrics.grandTotalAssets)}</span>
          </div>
          <div className="h-7 w-[1px] bg-[#bec9c2]/50 mx-1"></div>
          <div className="text-right">
            <span className="text-[10px] uppercase font-bold text-[#404944] block">Total Items</span>
            <span className="text-sm font-black text-[#004532] font-numeric-data tabular-nums">{metrics.grandTotalItems}</span>
          </div>
        </div>
      </div>

      {/* Single Member Mode Banner */}
      {isSingleMember && (
        <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-2xl p-4.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <span className="material-symbols-outlined text-[22px]">verified_user</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-emerald-950 text-sm">Single Family Member Mode Active</span>
                <span className="px-2 py-0.5 bg-emerald-200/60 text-emerald-900 text-[10px] font-black rounded-full uppercase">100% Auto-Linked</span>
              </div>
              <p className="text-xs text-emerald-800 mt-0.5">
                All <strong>{metrics.grandTotalItems}</strong> holdings ({fmtCurr(metrics.grandTotalAssets)}) across all 12 categories are automatically assigned to <strong>{soleMember.name}</strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSyncSingleMember}
            disabled={isProcessing}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black rounded-xl shadow-xs transition-all cursor-pointer border-none shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]">sync</span>
            <span>Re-verify 100% Allocation</span>
          </button>
        </div>
      )}

      {/* Unallocated Warning Alert if Any */}
      {metrics.unassigned.itemCount > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-amber-600 text-[24px]">warning</span>
            <div>
              <p className="text-xs font-extrabold text-amber-900">
                {metrics.unassigned.itemCount} Unallocated Holdings Detected ({fmtCurr(metrics.unassigned.totalAssets)})
              </p>
              <p className="text-[11px] text-amber-800">
                Some assets do not have a valid family member assigned.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleFixUnallocated}
            disabled={isProcessing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer border-none shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]">auto_fix_high</span>
            <span>Assign All to {metrics.primaryOwner?.name || 'Primary Head'}</span>
          </button>
        </div>
      )}

      {/* ONE-SHOT 100% ALLOCATION CONTROL */}
      <div className="bg-[#f8faf6] border border-[#e1e3e0] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-extrabold text-[#002d1f] uppercase tracking-wider flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-[#004532]">electric_bolt</span>
              One-Shot 100% Portfolio Reallocation
            </span>
            <p className="text-xs text-[#404944]">
              Reassign every asset, mutual fund, stock, FD, account, property, and liability to a selected family member in one click.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <select
              value={selectedTargetOwner}
              onChange={(e) => setSelectedTargetOwner(e.target.value)}
              className="px-3.5 py-2.5 bg-white border border-[#bec9c2] rounded-xl text-xs font-bold text-[#002d1f] focus:outline-hidden focus:ring-2 focus:ring-[#004532]"
            >
              {owners.map(o => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.relationship || 'Self'}{o.is_primary ? ' — Primary' : ''})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleAllocateAllToOneOwner}
              disabled={isProcessing || !selectedTargetOwner}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#004532] hover:bg-[#002d1f] text-white text-xs font-black rounded-xl shadow-md hover:shadow-lg transition-all cursor-pointer border-none disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]">done_all</span>
              <span>Allocate 100% to Selected Member</span>
            </button>
          </div>
        </div>
      </div>

      {/* MEMBER ALLOCATION BREAKDOWN CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {owners.map(owner => {
          const stats = metrics.ownerMetrics[owner.id] || { totalAssets: 0, totalLiabilities: 0, netWorth: 0, assetCount: 0, sharePct: 0 };
          return (
            <div 
              key={owner.id} 
              className={`p-4.5 rounded-2xl border transition-all ${
                owner.is_primary 
                  ? 'bg-emerald-50/40 border-emerald-200 shadow-2xs' 
                  : 'bg-white border-[#e1e3e0] hover:border-[#bec9c2]'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#004532] text-white flex items-center justify-center font-black text-xs">
                    {owner.name?.slice(0, 2).toUpperCase() || 'FM'}
                  </div>
                  <div>
                    <h4 className="font-extrabold text-[#002d1f] text-sm leading-tight m-0">{owner.name}</h4>
                    <span className="text-[10px] text-[#404944] font-medium">{owner.relationship || 'Self'}</span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-[#004532]/10 text-[#004532] text-[10px] font-black font-numeric-data tabular-nums">
                  {stats.sharePct}% Share
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#e1e3e0]/60 text-xs">
                <div className="min-w-0">
                  <span className="text-[10px] text-[#404944] font-sans font-bold block uppercase truncate">Assets</span>
                  <span className="font-bold text-[#004532] font-numeric-data tabular-nums truncate block">{fmtCurr(stats.totalAssets)}</span>
                </div>
                <div className="text-right min-w-0">
                  <span className="text-[10px] text-[#404944] font-sans font-bold block uppercase truncate">Holdings</span>
                  <span className="font-bold text-[#002d1f] font-numeric-data tabular-nums truncate block">{stats.assetCount} items</span>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] text-[#404944] font-sans font-bold block uppercase truncate">Liabilities</span>
                  <span className="font-bold text-[#ba1a1a] font-numeric-data tabular-nums truncate block">{fmtCurr(stats.totalLiabilities)}</span>
                </div>
                <div className="text-right min-w-0">
                  <span className="text-[10px] text-[#404944] font-sans font-bold block uppercase truncate">Net Worth</span>
                  <span className="font-black text-[#002d1f] font-numeric-data tabular-nums truncate block">{fmtCurr(stats.netWorth)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* CATEGORY-WISE ONE-SHOT REASSIGNMENT ACCORDION */}
      <div className="border border-[#e1e3e0] rounded-2xl overflow-hidden bg-white">
        <button
          type="button"
          onClick={() => setShowCategoryMatrix(prev => !prev)}
          className="w-full px-5 py-4 flex items-center justify-between bg-[#f8faf6] hover:bg-[#f1f4f0] transition-colors border-none cursor-pointer text-left"
        >
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[20px] text-[#1b6b51]">category</span>
            <div>
              <span className="text-xs font-black text-[#002d1f] block uppercase tracking-wider">
                Category-by-Category One-Shot Assignment Matrix
              </span>
              <span className="text-[11px] text-[#404944]">
                Reassign entire categories (e.g. All Stocks, All Real Estate, All Mutual Funds) in one shot.
              </span>
            </div>
          </div>
          <span className="material-symbols-outlined text-gray-500 transition-transform">
            {showCategoryMatrix ? 'expand_less' : 'expand_more'}
          </span>
        </button>

        {showCategoryMatrix && (
          <div className="p-5 space-y-4 border-t border-[#e1e3e0] animate-fadeIn">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {ASSET_TABLE_METADATA.map(meta => {
                const catTotal = metrics.categoryTotals[meta.table] || { count: 0, value: 0 };
                return (
                  <div key={meta.table} className="p-3 bg-[#f8faf6] border border-[#e1e3e0] rounded-xl space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[18px] text-[#004532]">{meta.icon}</span>
                        <span className="font-extrabold text-xs text-[#002d1f]">{meta.label}</span>
                      </div>
                      <span className="text-[10px] font-numeric-data tabular-nums font-bold text-[#404944] bg-white px-1.5 py-0.5 rounded border border-[#e1e3e0]">
                        {catTotal.count} {meta.countLabel}
                      </span>
                    </div>

                    <div className="text-[11px] font-numeric-data tabular-nums text-[#002d1f] font-bold">
                      {fmtCurr(catTotal.value)}
                    </div>

                    <div className="pt-1">
                      <label className="block text-[10px] uppercase font-bold text-[#404944] mb-1">
                        Assign Category To:
                      </label>
                      <select
                        value={categoryAssignments[meta.table] || ''}
                        onChange={(e) => setCategoryAssignments(p => ({ ...p, [meta.table]: e.target.value }))}
                        className="w-full px-2.5 py-1.5 bg-white border border-[#bec9c2] rounded-lg text-xs font-bold text-[#002d1f]"
                      >
                        {owners.map(o => (
                          <option key={o.id} value={o.id}>{o.name} ({o.relationship || 'Self'})</option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-3 border-t border-[#e1e3e0]">
              <button
                type="button"
                onClick={handleSaveCategoryAllocations}
                disabled={isProcessing}
                className="px-5 py-2.5 bg-[#1b6b51] hover:bg-[#14533e] text-white text-xs font-black rounded-xl shadow-xs transition-all cursor-pointer border-none flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">save</span>
                <span>Apply Category-Wise Allocations</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
