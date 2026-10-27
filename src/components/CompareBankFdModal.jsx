// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Compare All Bank Fixed Deposit Rates Intelligence Modal
// Live Banking Portal Sync, Multi-Bank Pinboard, DICGC & Credit Rating Matrix
// ═══════════════════════════════════════════════════════════════════════════════

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useModalScrollLock } from '../hooks/useModalScrollLock';
import { 
  fetchLiveBankFdRates, 
  calculateFdPayout, 
  formatSyncTime, 
  MASTER_BANK_FD_REGISTRY 
} from '../utils/fdLiveRatesService';
import { formatCurrencyLocalized, getCurrencySymbol } from '../utils/localeConfig';

export default function CompareBankFdModal({
  isOpen,
  onClose,
  onSelectBankForAdd,
  showToast,
  initialDepositAmount = 100000,
  initialBankId = null
}) {
  const currencySymbol = getCurrencySymbol();

  // Background page scroll lock when comparison modal is displayed
  useModalScrollLock(isOpen);

  // Live Sync State
  const [bankRates, setBankRates] = useState(MASTER_BANK_FD_REGISTRY);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedTime, setLastSyncedTime] = useState(null);
  const [syncSource, setSyncSource] = useState('Institutional Banking Portals');

  // Filter & Search Controls
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL'); // 'ALL' | 'D-SIB' | 'COMMERCIAL' | 'SFB' | 'CORPORATE'
  const [selectedTenureFilter, setSelectedTenureFilter] = useState('ALL'); // 'ALL' | '12' | '15' | '24' | '36' | '60'
  const [isSeniorCitizen, setIsSeniorCitizen] = useState(false);
  const [simDepositAmount, setSimDepositAmount] = useState(initialDepositAmount || 100000);
  const [sortBy, setSortBy] = useState('rate_desc'); // 'rate_desc' | 'safety_desc' | 'name_asc' | 'min_amt_asc'

  // Side-by-Side Comparison Pinned Banks (IDs, max 3)
  const [pinnedBankIds, setPinnedBankIds] = useState(['sbi', 'hdfc', 'suryoday']);
  const [isPinboardCollapsed, setIsPinboardCollapsed] = useState(false);

  // Initial Data Load
  const loadRates = useCallback(async (forceRefresh = false) => {
    setIsSyncing(true);
    try {
      const result = await fetchLiveBankFdRates(forceRefresh);
      if (result && Array.isArray(result.rates) && result.rates.length > 0) {
        setBankRates(result.rates);
        setLastSyncedTime(result.lastSynced);
        if (result.source) setSyncSource(result.source);
      }
      if (forceRefresh && showToast) {
        showToast(`Synchronized live interest rates across ${(result?.rates || bankRates).length} financial institutions!`, 'success');
      }
    } catch (err) {
      console.warn('Error loading live FD rates:', err);
      if (forceRefresh && showToast) {
        showToast('Loaded verified institutional rate benchmarks.', 'info');
      }
    } finally {
      setIsSyncing(false);
    }
  }, [showToast, bankRates]);

  useEffect(() => {
    if (isOpen) {
      loadRates(false);
      if (initialDepositAmount) {
        setSimDepositAmount(Number(initialDepositAmount));
      }
      if (initialBankId) {
        const rawTarget = String(initialBankId).toLowerCase().trim();
        const rawList = Array.isArray(bankRates) && bankRates.length > 0 ? bankRates : MASTER_BANK_FD_REGISTRY;
        const matched = rawList.find(b => 
          b.id === rawTarget || 
          b.bankName.toLowerCase().includes(rawTarget) ||
          rawTarget.includes(b.bankName.toLowerCase()) ||
          (b.shortName && (b.shortName.toLowerCase().includes(rawTarget) || rawTarget.includes(b.shortName.toLowerCase())))
        );
        const resolvedId = matched ? matched.id : rawTarget;
        setPinnedBankIds(prev => prev.includes(resolvedId) ? prev : [resolvedId, ...prev.filter(id => id !== resolvedId).slice(0, 2)]);
      }
    }
  }, [isOpen, loadRates, initialDepositAmount, initialBankId]);

  // Handle ESC key dismiss
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Toggle Pinned Bank for Side-by-Side Comparison
  const togglePinBank = (bankId) => {
    setIsPinboardCollapsed(false);
    setPinnedBankIds(prev => {
      if (prev.includes(bankId)) {
        return prev.filter(id => id !== bankId);
      }
      if (prev.length >= 3) {
        if (showToast) showToast('You can compare up to 3 banks side-by-side.', 'info');
        return [prev[1], prev[2], bankId];
      }
      return [...prev, bankId];
    });
  };

  // Reset all filters
  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('ALL');
    setSelectedTenureFilter('ALL');
  };

  // Filtered & Sorted Bank List with ultra-defensive guards
  const processedBanks = useMemo(() => {
    const rawList = Array.isArray(bankRates) && bankRates.length > 0 ? bankRates : MASTER_BANK_FD_REGISTRY;

    return rawList
      .filter(b => {
        if (!b) return false;

        // Category Filter
        if (selectedCategory !== 'ALL') {
          const tier = String(b.tier || '');
          const category = String(b.category || '');
          if (selectedCategory === 'D-SIB' && tier !== 'D-SIB') return false;
          if (selectedCategory === 'COMMERCIAL' && !(tier.includes('Scheduled') || category.includes('Public') || category.includes('Commercial'))) return false;
          if (selectedCategory === 'SFB' && !(tier.includes('SFB') || category.includes('Small Finance'))) return false;
          if (selectedCategory === 'CORPORATE' && !(tier.includes('Corporate') || category.includes('Corporate') || category.includes('NBFC'))) return false;
        }

        // Search Query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const name = String(b.bankName || '').toLowerCase();
          const short = String(b.shortName || '').toLowerCase();
          const rating = String(b.rating || '').toLowerCase();
          const matchName = name.includes(q) || short.includes(q);
          const matchRating = rating.includes(q);
          if (!matchName && !matchRating) return false;
        }

        // Tenure Filter
        if (selectedTenureFilter !== 'ALL') {
          const targetMonths = Number(selectedTenureFilter);
          if (b.tenureRates && !b.tenureRates[targetMonths]) {
            const availableTenures = Object.keys(b.tenureRates).map(Number);
            const hasCloseTenure = availableTenures.some(t => Math.abs(t - targetMonths) <= 3);
            if (!hasCloseTenure) return false;
          }
        }

        return true;
      })
      .map(b => {
        const stdRate = Number(b.standardRate) || 7.0;
        const srRate = Number(b.seniorRate) || (stdRate + 0.5);
        let effectiveRate = isSeniorCitizen ? srRate : stdRate;
        let effectiveTenureMonths = Number(b.tenureMonths) || 12;
        let displayTenureLabel = b.specialTenureLabel || `${effectiveTenureMonths} Months`;

        if (selectedTenureFilter !== 'ALL') {
          const targetMonths = Number(selectedTenureFilter);
          if (b.tenureRates && b.tenureRates[targetMonths]) {
            effectiveTenureMonths = targetMonths;
            effectiveRate = isSeniorCitizen 
              ? Number((Number(b.tenureRates[targetMonths]) + (srRate - stdRate)).toFixed(2)) 
              : Number(b.tenureRates[targetMonths]);
            displayTenureLabel = `${targetMonths} Months (${targetMonths >= 12 ? (targetMonths / 12) + 'Y' : targetMonths + 'M'})`;
          } else if (b.tenureRates) {
            const keys = Object.keys(b.tenureRates).map(Number);
            const closest = keys.reduce((prev, curr) => Math.abs(curr - targetMonths) < Math.abs(prev - targetMonths) ? curr : prev, keys[0]);
            if (Math.abs(closest - targetMonths) <= 3) {
              effectiveTenureMonths = closest;
              effectiveRate = isSeniorCitizen 
                ? Number((Number(b.tenureRates[closest]) + (srRate - stdRate)).toFixed(2)) 
                : Number(b.tenureRates[closest]);
              displayTenureLabel = `${closest} Months (~${targetMonths / 12}Y)`;
            } else {
              effectiveTenureMonths = targetMonths;
            }
          } else {
            effectiveTenureMonths = targetMonths;
          }
        }

        const payout = calculateFdPayout({
          principal: simDepositAmount,
          rate: effectiveRate,
          tenureMonths: effectiveTenureMonths
        });

        return {
          ...b,
          effectiveRate,
          effectiveTenureMonths,
          displayTenureLabel,
          payout
        };
      })
      .sort((a, b) => {
        if (sortBy === 'rate_desc') return (b.effectiveRate || 0) - (a.effectiveRate || 0);
        if (sortBy === 'safety_desc') return (b.safetyScore || 0) - (a.safetyScore || 0);
        if (sortBy === 'name_asc') return String(a.bankName || '').localeCompare(String(b.bankName || ''));
        if (sortBy === 'min_amt_asc') return (a.minAmount || 0) - (b.minAmount || 0);
        return 0;
      });
  }, [bankRates, selectedCategory, searchQuery, selectedTenureFilter, isSeniorCitizen, simDepositAmount, sortBy]);

  // Pinned Banks Data for Comparison Matrix with tenure sensitivity
  const pinnedBanksData = useMemo(() => {
    const rawList = Array.isArray(bankRates) && bankRates.length > 0 ? bankRates : MASTER_BANK_FD_REGISTRY;
    return rawList
      .filter(b => b && pinnedBankIds.includes(b.id))
      .map(b => {
        const stdRate = Number(b.standardRate) || 7.0;
        const srRate = Number(b.seniorRate) || (stdRate + 0.5);
        let effectiveRate = isSeniorCitizen ? srRate : stdRate;
        let effectiveTenureMonths = Number(b.tenureMonths) || 12;
        let displayTenureLabel = b.specialTenureLabel || `${effectiveTenureMonths} Months`;

        if (selectedTenureFilter !== 'ALL') {
          const targetMonths = Number(selectedTenureFilter);
          if (b.tenureRates && b.tenureRates[targetMonths]) {
            effectiveTenureMonths = targetMonths;
            effectiveRate = isSeniorCitizen 
              ? Number((Number(b.tenureRates[targetMonths]) + (srRate - stdRate)).toFixed(2)) 
              : Number(b.tenureRates[targetMonths]);
            displayTenureLabel = `${targetMonths} Months`;
          } else if (b.tenureRates) {
            const keys = Object.keys(b.tenureRates).map(Number);
            const closest = keys.reduce((prev, curr) => Math.abs(curr - targetMonths) < Math.abs(prev - targetMonths) ? curr : prev, keys[0]);
            if (Math.abs(closest - targetMonths) <= 3) {
              effectiveTenureMonths = closest;
              effectiveRate = isSeniorCitizen 
                ? Number((Number(b.tenureRates[closest]) + (srRate - stdRate)).toFixed(2)) 
                : Number(b.tenureRates[closest]);
              displayTenureLabel = `${closest} Months`;
            }
          }
        }

        const payout = calculateFdPayout({
          principal: simDepositAmount,
          rate: effectiveRate,
          tenureMonths: effectiveTenureMonths
        });
        return { ...b, effectiveRate, effectiveTenureMonths, displayTenureLabel, payout };
      });
  }, [bankRates, pinnedBankIds, selectedTenureFilter, isSeniorCitizen, simDepositAmount]);

  if (!isOpen) return null;

  const modalContent = (
    <div 
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 md:p-6 overflow-y-auto overscroll-contain animate-fadeIn"
      style={{
        zIndex: 9999,
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100vh',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Consistent Full-Screen Backdrop with Flawless Glassmorphism Blur */}
      <div 
        className="fixed inset-0 transition-opacity duration-300"
        style={{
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
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Main Glassmorphic Modal Dialog Container */}
      <div 
        className="relative w-full max-w-6xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#bec9c2]/40 overflow-hidden flex flex-col z-10 my-auto animate-fadeIn"
        style={{
          maxHeight: '92vh',
          height: 'min(92vh, 880px)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* ─── 1. MODAL HEADER BAR ─── */}
        <div className="p-5 sm:p-6 border-b border-[#bec9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#004532] text-[#b3efd4] flex items-center justify-center shadow-sm shrink-0">
              <span className="material-symbols-outlined text-2xl">balance</span>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-black text-[#002d1f] tracking-tight m-0">
                  Bank Fixed Deposit Comparative Intelligence
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#10b981]/15 text-[#065f46] border border-[#10b981]/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] animate-pulse" />
                  Live Banking Portals
                </span>
              </div>
              <p className="text-xs text-[#5F6B7A] mt-0.5 m-0">
                Real-time interest rates, DICGC ₹5 Lakh sovereign insurance limits, CRISIL/ICRA ratings, and tenure optimization across {bankRates.length} financial institutions.
              </p>
            </div>
          </div>

          {/* Top Action Controls */}
          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              id="fd-sync-live-portal-btn"
              type="button"
              onClick={() => loadRates(true)}
              disabled={isSyncing}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border shadow-2xs ${
                isSyncing 
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-wait' 
                  : 'bg-white text-[#004532] border-[#004532]/30 hover:bg-[#004532]/10'
              }`}
              title="Refresh live portal rates from banking feeds"
            >
              <span className={`material-symbols-outlined text-[16px] ${isSyncing ? 'animate-spin' : ''}`}>
                sync
              </span>
              <span>{isSyncing ? 'Syncing Portals...' : 'Sync Live Rates'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer"
              title="Close modal (Esc)"
              aria-label="Close"
            >
              <span className="material-symbols-outlined text-lg">close</span>
            </button>
          </div>
        </div>

        {/* ─── SCROLLABLE MODAL BODY ─── */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar overscroll-contain flex flex-col">

          {/* ─── 2. EXECUTIVE HIGHLIGHT CARDS STRIP ─── */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 sm:px-6 bg-[#f8faf6] border-b border-[#bec9c2]/30 text-xs shrink-0">
          <div className="bg-white p-3 rounded-xl border border-[#004532]/15 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] font-bold text-[#5F6B7A] uppercase tracking-wider">Top D-SIB Safety Yield</span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-xl font-black text-[#004532]">7.40%</span>
              <span className="text-[10px] font-semibold text-[#004532]">Kotak / 7.25% HDFC</span>
            </div>
            <span className="text-[10px] text-[#065f46] font-medium">🛡️ Sovereign Systemic Fortress</span>
          </div>

          <div className="bg-white p-3 rounded-xl border border-[#725c00]/20 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] font-bold text-[#725c00] uppercase tracking-wider">Highest Scheduled SFB</span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-xl font-black text-[#854d0e]">8.60%</span>
              <span className="text-[10px] font-semibold text-[#854d0e]">Suryoday / 8.50% Utkarsh</span>
            </div>
            <span className="text-[10px] text-[#725c00] font-medium">⚖️ 100% DICGC Insured up to ₹5L</span>
          </div>

          <div className="bg-white p-3 rounded-xl border border-[#8b5cf6]/20 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] font-bold text-[#6d28d9] uppercase tracking-wider">Senior Citizen High</span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-xl font-black text-[#7c3aed]">9.10%</span>
              <span className="text-[10px] font-semibold text-[#6d28d9]">+0.50% to +0.75% Uplift</span>
            </div>
            <span className="text-[10px] text-[#6d28d9] font-medium">👴 Age 60+ Special Benefit</span>
          </div>

          <div className="bg-white p-3 rounded-xl border border-[#0284c7]/20 shadow-2xs flex flex-col justify-between">
            <span className="text-[10px] font-bold text-[#0369a1] uppercase tracking-wider">DICGC Sovereign Shield</span>
            <div className="flex items-baseline gap-1 mt-1">
              <span className="text-xl font-black text-[#0284c7]">₹5,00,000</span>
              <span className="text-[10px] font-semibold text-[#0369a1]">Per Bank / Depositor</span>
            </div>
            <span className="text-[10px] text-[#0369a1] font-medium">🔒 RBI Subsidiarity Guarantee</span>
          </div>
        </div>

        {/* ─── 3. SIDE-BY-SIDE PINBOARD (When 2 or 3 Banks Checked) ─── */}
        {pinnedBanksData.length >= 2 && (
          <div className="p-4 sm:px-6 bg-[#f0fdf4] border-b border-[#10b981]/30 shrink-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-lg bg-[#004532] text-white text-[10px] font-black uppercase tracking-wider">
                  Pinned Side-by-Side Comparison ({pinnedBanksData.length} Banks)
                </span>
                <span className="text-xs text-[#065f46] font-semibold">
                  Simulating returns on {currencySymbol}{simDepositAmount.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsPinboardCollapsed(prev => !prev)}
                  className="text-[11px] font-bold text-[#004532] hover:underline cursor-pointer bg-transparent border-none p-0 flex items-center gap-1"
                  title={isPinboardCollapsed ? 'Expand side-by-side comparison' : 'Minimize to view table'}
                >
                  <span>{isPinboardCollapsed ? 'Expand ▾' : 'Minimize ▴'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPinnedBankIds([])}
                  className="text-[11px] font-bold text-[#5F6B7A] hover:text-[#ba1a1a] cursor-pointer bg-transparent border-none p-0"
                  title="Clear all pinned banks"
                >
                  Clear Pinboard ✕
                </button>
              </div>
            </div>

            {!isPinboardCollapsed && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3 animate-fadeIn">
              {pinnedBanksData.map((pb) => (
                <div key={pb.id} className="bg-white rounded-xl p-3.5 border border-[#10b981]/40 shadow-xs flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <h4 className="font-black text-sm text-[#004532] m-0">{pb.bankName}</h4>
                        <span className="text-[10px] text-[#5F6B7A] font-semibold">{pb.category}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-[#ecfdf5] text-[#065f46] border border-[#10b981]/30">
                        {pb.effectiveRate.toFixed(2)}% p.a.
                      </span>
                    </div>

                    <div className="space-y-1 text-[11px] text-[#404944] pt-2 border-t border-gray-100">
                      <div className="flex justify-between">
                        <span>Safety Score:</span>
                        <strong className="text-[#004532]">{pb.safetyScore}/100 ({pb.rating})</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Best Scheme:</span>
                        <span className="font-semibold text-right">{pb.specialTenureLabel}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>DICGC Protection:</span>
                        <strong className={pb.dicgcCovered ? 'text-[#059669]' : 'text-amber-600'}>
                          {pb.dicgcCovered ? '100% Insured (₹5L)' : 'Corporate (No DICGC)'}
                        </strong>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-gray-100 text-[#004532]">
                        <span className="font-bold">Maturity Payout:</span>
                        <span className="font-black text-xs font-mono">{currencySymbol}{pb.payout.maturityAmt.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-2 border-t border-gray-100 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (onSelectBankForAdd) onSelectBankForAdd(pb);
                        onClose();
                      }}
                      className="flex-1 py-1.5 bg-[#004532] hover:bg-[#003426] text-white rounded-lg text-xs font-bold transition-colors cursor-pointer border-none flex items-center justify-center gap-1 shadow-2xs"
                    >
                      <span className="material-symbols-outlined text-[14px]">add</span>
                      <span>Add FD</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePinBank(pb.id)}
                      className="px-2 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg text-xs font-bold cursor-pointer border-none"
                      title="Unpin"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

        {/* ─── 4. INTERACTIVE FILTER & SEARCH TOOLBAR ─── */}
        <div className="p-4 sm:px-6 bg-white border-b border-[#bec9c2]/30 flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3 shrink-0">
          
          {/* Category Filter Buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
            {[
              { id: 'ALL', label: 'All Institutions' },
              { id: 'D-SIB', label: '🛡️ D-SIB (Fortress)' },
              { id: 'COMMERCIAL', label: '🏛️ Commercial & PSU' },
              { id: 'SFB', label: '⚖️ Small Finance Banks' },
              { id: 'CORPORATE', label: '💎 AAA Corporate' }
            ].map(cat => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all cursor-pointer border ${
                  selectedCategory === cat.id
                    ? 'bg-[#004532] text-white border-[#004532] shadow-2xs'
                    : 'bg-[#f8faf6] text-[#404944] border-[#bec9c2]/40 hover:bg-[#f1f4f0]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Quick Simulation Amount & Senior Citizen & Tenure Filters */}
          <div className="flex items-center gap-2.5 flex-wrap justify-between md:justify-end">
            {/* Senior Citizen Switch */}
            <label className="flex items-center gap-2 text-xs font-bold text-[#181c1a] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isSeniorCitizen}
                onChange={e => setIsSeniorCitizen(e.target.checked)}
                className="w-4 h-4 rounded text-[#004532] accent-[#004532] cursor-pointer"
              />
              <span>👴 Senior (+0.5%)</span>
            </label>

            {/* Tenure Filter Select */}
            <select
              value={selectedTenureFilter}
              onChange={e => setSelectedTenureFilter(e.target.value)}
              className="bg-[#f8faf6] px-2.5 py-1.5 rounded-xl border border-[#bec9c2]/40 text-xs font-bold text-[#404944] cursor-pointer outline-none"
              title="Filter by target deposit tenure"
            >
              <option value="ALL">All Tenures</option>
              <option value="12">1 Year (12M)</option>
              <option value="15">15 Months</option>
              <option value="24">2 Years (24M)</option>
              <option value="36">3 Years (36M)</option>
              <option value="60">5 Years (60M)</option>
            </select>

            {/* Deposit Amount Simulator */}
            <div className="flex items-center gap-1.5 bg-[#f8faf6] px-2.5 py-1 rounded-xl border border-[#bec9c2]/40 text-xs">
              <span className="text-[#5F6B7A] font-bold">Simulate:</span>
              <select
                value={simDepositAmount}
                onChange={e => setSimDepositAmount(Number(e.target.value))}
                className="bg-transparent font-black text-[#004532] border-none outline-none cursor-pointer"
              >
                {![50000, 100000, 200000, 500000, 1000000].includes(simDepositAmount) && (
                  <option value={simDepositAmount}>{currencySymbol}{simDepositAmount.toLocaleString('en-IN')}</option>
                )}
                <option value={50000}>{currencySymbol}50,000</option>
                <option value={100000}>{currencySymbol}1,00,000</option>
                <option value={200000}>{currencySymbol}2,00,000</option>
                <option value={500000}>{currencySymbol}5,00,000 (DICGC Max)</option>
                <option value={1000000}>{currencySymbol}10,00,000</option>
              </select>
            </div>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value)}
              className="bg-[#f8faf6] px-2.5 py-1.5 rounded-xl border border-[#bec9c2]/40 text-xs font-bold text-[#404944] cursor-pointer outline-none"
            >
              <option value="rate_desc">Highest Rate ↓</option>
              <option value="safety_desc">Safety Score ↓</option>
              <option value="name_asc">Bank Name (A-Z)</option>
              <option value="min_amt_asc">Lowest Minimum</option>
            </select>
          </div>
        </div>

        {/* Search Bar & Sync Status Header */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#fafbfa] border-b border-[#bec9c2]/20 flex flex-col sm:flex-row justify-between items-center gap-2 text-xs shrink-0">
          <div className="relative w-full sm:w-80">
            <span className="material-symbols-outlined absolute left-2.5 top-2 text-[#5F6B7A] text-[18px]">
              search
            </span>
            <input
              type="text"
              placeholder="Search bank name (SBI, HDFC, AU, Bajaj)..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#bec9c2]/40 bg-white text-xs outline-none focus:border-[#004532] transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#5F6B7A] w-full sm:w-auto justify-end flex-wrap">
            <span>Showing <strong>{processedBanks.length}</strong> of {bankRates.length} Institutions</span>
            <span>•</span>
            <span className="text-[#065f46] font-semibold">{syncSource}</span>
            <span>•</span>
            <span>Last Synced: <strong>{formatSyncTime(lastSyncedTime)}</strong></span>
          </div>
        </div>

          {/* ─── 5. MAIN COMPARATIVE TABLE VIEW ─── */}
          <div className="p-4 sm:px-6 py-4 flex-1">
            <div className="border border-[#bec9c2]/40 rounded-2xl overflow-x-auto shadow-2xs bg-white">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f0fdf4] text-[#004532] font-black border-b border-[#10b981]/30">
                  <th className="py-3 px-3.5 text-center w-12">Pin</th>
                  <th className="py-3 px-4">Financial Institution</th>
                  <th className="py-3 px-3.5 text-center">Safety Score</th>
                  <th className="py-3 px-4 text-right">Interest Rate</th>
                  <th className="py-3 px-4">Tenure Bucket</th>
                  <th className="py-3 px-4 text-center">DICGC Cover</th>
                  <th className="py-3 px-4 text-right">
                    Maturity {selectedTenureFilter !== 'ALL' ? `@ ${selectedTenureFilter}M ` : ''}({currencySymbol}{simDepositAmount.toLocaleString('en-IN')})
                  </th>
                  <th className="py-3 px-4">Key Advantages</th>
                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {processedBanks.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="py-12 text-center">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <span className="material-symbols-outlined text-4xl text-[#bec9c2]">search_off</span>
                        <h4 className="text-sm font-bold text-[#181c1a] m-0">No institutions match the active filter criteria</h4>
                        <p className="text-xs text-[#5F6B7A] m-0 max-w-sm">
                          {searchQuery 
                            ? `No records found for "${searchQuery}". Reset filters to see all available banks.`
                            : `Try switching categories or tenures to view available banking rates.`}
                        </p>
                        <button
                          type="button"
                          onClick={handleResetFilters}
                          className="mt-2 px-4 py-1.5 bg-[#004532] text-white rounded-xl text-xs font-bold border-none cursor-pointer hover:bg-[#003426] transition-colors shadow-2xs"
                        >
                          Reset All Filters
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  processedBanks.map((bank) => {
                    const isPinned = pinnedBankIds.includes(bank.id);
                    const rawInitial = initialBankId ? String(initialBankId).toLowerCase().trim() : null;
                    const isCurrentHolding = Boolean(
                      rawInitial && (
                        bank.id === rawInitial ||
                        bank.bankName.toLowerCase().includes(rawInitial) ||
                        rawInitial.includes(bank.bankName.toLowerCase()) ||
                        (bank.shortName && bank.shortName.toLowerCase().includes(rawInitial))
                      )
                    );

                    return (
                      <tr 
                        key={bank.id} 
                        className={`hover:bg-[#f8faf6] transition-colors ${isCurrentHolding ? 'bg-[#ecfdf5]/70 border-l-4 border-l-[#004532]' : isPinned ? 'bg-[#f0fdf4]/40' : ''}`}
                      >
                        {/* Checkbox Pin for Side-by-Side */}
                        <td className="py-3.5 px-3.5 text-center">
                          <input
                            type="checkbox"
                            checked={isPinned}
                            onChange={() => togglePinBank(bank.id)}
                            className="w-4 h-4 rounded text-[#004532] accent-[#004532] cursor-pointer"
                            title="Pin for side-by-side comparison"
                          />
                        </td>

                        {/* Bank Name & Category */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-[#181c1a] text-sm">
                                {bank.bankName}
                              </span>
                              {isCurrentHolding && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#004532] text-white tracking-wider uppercase">
                                  Your Current Holding
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-[#5F6B7A] font-semibold mt-0.5">
                              {bank.category}
                            </span>
                          </div>
                        </td>

                        {/* Safety Score & Credit Rating */}
                        <td className="py-3.5 px-3.5 text-center">
                          <div className="inline-flex flex-col items-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              bank.safetyScore >= 95
                                ? 'bg-emerald-100 text-emerald-800'
                                : bank.safetyScore >= 90
                                ? 'bg-teal-100 text-teal-800'
                                : bank.safetyScore >= 85
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-yellow-100 text-yellow-800'
                            }`}>
                              {bank.safetyScore} / 100
                            </span>
                            <span className="text-[9px] text-[#5F6B7A] font-semibold mt-0.5">
                              {bank.rating}
                            </span>
                          </div>
                        </td>

                        {/* Effective Interest Rate */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex flex-col items-end">
                            <span className="text-base font-black text-[#004532] font-mono">
                              {(bank.effectiveRate || 0).toFixed(2)}%
                            </span>
                            <span className="text-[9px] text-[#5F6B7A] font-semibold">
                              {isSeniorCitizen ? '👴 Senior Rate' : 'Standard Rate'}
                            </span>
                          </div>
                        </td>

                        {/* Best Tenure */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col">
                            <span className="font-bold text-[#181c1a]">
                              {bank.displayTenureLabel || bank.specialTenureLabel || `${bank.tenureMonths || 12} Months`}
                            </span>
                            <span className="text-[10px] text-[#5F6B7A]">
                              {selectedTenureFilter !== 'ALL' ? 'Simulated Bucket' : 'Optimal Yield Bucket'}
                            </span>
                          </div>
                        </td>

                        {/* DICGC Sovereign Guarantee */}
                        <td className="py-3.5 px-4 text-center">
                          {bank.dicgcCovered ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black" title="Insured by RBI DICGC up to ₹5,00,000 per depositor">
                              <span>🛡️</span> ₹5L Insured
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[10px] font-semibold" title="Corporate FD; Not covered by RBI DICGC">
                              <span>⚠️</span> Corporate FD
                            </span>
                          )}
                        </td>

                        {/* Projected Maturity Payout on Simulated Amount */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex flex-col items-end">
                            <span className="font-black text-[#004532] font-mono text-sm">
                              {currencySymbol}{(bank.payout?.maturityAmt || 0).toLocaleString('en-IN')}
                            </span>
                            <span className="text-[10px] text-[#059669] font-bold">
                              +{currencySymbol}{(bank.payout?.interestEarned || 0).toLocaleString('en-IN')} gain
                            </span>
                          </div>
                        </td>

                        {/* Pros & Institutional Strengths */}
                        <td className="py-3.5 px-4 max-w-xs">
                          <span className="text-[11px] text-[#404944] leading-relaxed line-clamp-2" title={bank.pros}>
                            {bank.pros}
                          </span>
                        </td>

                        {/* Action Button: Pre-populate and Add to Portfolio */}
                        <td className="py-3.5 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              if (onSelectBankForAdd) onSelectBankForAdd(bank);
                              onClose();
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#004532] hover:bg-[#003426] text-white font-bold text-xs transition-all cursor-pointer border-none flex items-center justify-center gap-1 shadow-2xs whitespace-nowrap mx-auto"
                            title={`Add new Fixed Deposit with ${bank.bankName}`}
                          >
                            <span className="material-symbols-outlined text-[14px]">add</span>
                            <span>Add FD</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

        {/* ─── 6. MODAL FOOTER BAR ─── */}
        <div className="p-3.5 sm:px-6 bg-[#f8faf6] border-t border-[#bec9c2]/30 flex flex-col sm:flex-row justify-between items-center gap-3 text-xs text-[#5F6B7A] shrink-0">
          <div className="flex items-center gap-2 text-[11px]">
            <span>💡 <strong>Private Wealth Insight:</strong> Split deposits over ₹5,00,000 across multiple scheduled banks to ensure 100% DICGC sovereign insurance protection.</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-xl font-bold transition-colors cursor-pointer border-none"
            >
              Done / Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(modalContent, document.body)
    : modalContent;
}
