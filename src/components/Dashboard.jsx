import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { theme } from '../utils/constants';
import { DB } from '../utils/db';
import { Icon, ownerName } from './SharedComponents';
import {
  formatINR,
  calculateFamilyNetWorth,
  calculateNetWorthByMember,
  calculateLiabilitiesOverview,
  calculateInsuranceCoverage,
  getRetirementSummaryForDashboard,
  calculateAssetAllocation,
  generateDashboardRecommendations
} from '../utils/financeEngines';
import './dashboard.css';

const buildPath = (values, width = 1000, height = 200, padding = 12) => {
  if (!values || !values.length) {
    return { line: '', area: '' };
  }

  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);
  const usableWidth = width - padding * 2;
  const usableHeight = height - padding * 2;
  const points = values.map((value, index) => {
    const x = padding + (usableWidth * index) / Math.max(values.length - 1, 1);
    const y = padding + (1 - ((value - min) / range)) * usableHeight;
    return { x, y };
  });

  const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const area = `${line} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`;
  return { line, area };
};

const MEMBER_PALETTE = [
  { bg: 'bg-[#004532]', text: 'text-[#004532]', border: 'border-[#004532]', hex: '#004532', lightBg: 'bg-emerald-50' },
  { bg: 'bg-[#1b6b51]', text: 'text-[#1b6b51]', border: 'border-[#1b6b51]', hex: '#1b6b51', lightBg: 'bg-teal-50' },
  { bg: 'bg-[#725c00]', text: 'text-[#725c00]', border: 'border-[#725c00]', hex: '#725c00', lightBg: 'bg-amber-50' },
  { bg: 'bg-[#43657b]', text: 'text-[#43657b]', border: 'border-[#43657b]', hex: '#43657b', lightBg: 'bg-sky-50' },
  { bg: 'bg-[#7c4d79]', text: 'text-[#7c4d79]', border: 'border-[#7c4d79]', hex: '#7c4d79', lightBg: 'bg-purple-50' },
  { bg: 'bg-[#a36100]', text: 'text-[#a36100]', border: 'border-[#a36100]', hex: '#a36100', lightBg: 'bg-orange-50' },
  { bg: 'bg-[#ba1a1a]', text: 'text-[#ba1a1a]', border: 'border-[#ba1a1a]', hex: '#ba1a1a', lightBg: 'bg-rose-50' },
  { bg: 'bg-[#535f70]', text: 'text-[#535f70]', border: 'border-[#535f70]', hex: '#535f70', lightBg: 'bg-slate-50' },
];

const getFamilyAvatar = (member) => {
  const name = (member?.name || '').toLowerCase();
  const rel = (member?.relationship || '').toLowerCase();
  if (rel.includes('spouse') || rel.includes('wife') || name.includes('sarah') || name.includes('anita') || name.includes('priya') || name.includes('mother') || name.includes('mom')) {
    return 'https://lh3.googleusercontent.com/aida-public/AB6AXuBUJbD8qiXYFDCdcW5nOAo93BY8Sa2lQ94I-8xRPtK9xh7QJKhc7xepsAkanl4tUvOgf_Bd3hKqqZzHmjAO_4iWdW2dZ9gQF-xwimpn5iHx30ABV-wdZ9hekYvbtNys5twN7eVfizMbcKb3gQjYl9vporkCriNo6_dYMMdujabId2fEJnU5XHRRTeG3Wbu0DS_H0PijlgH7atGvkHqhwU9TR33ZoBxx7Bto2PAlhNzASQk51NeJXwObLnFTBQVFWWLsLZ9Q69_thZVR';
  }
  if (rel.includes('child') || rel.includes('son') || rel.includes('daughter') || rel.includes('kid')) {
    return 'https://lh3.googleusercontent.com/aida-public/AB6AXuCDGhE1Tn2RykUWcxXElYXkx4bhao-IV7pudIeepbG51xDUfsYqjApFj4rFg0gUcTiZxNyiR4m36knHAfeeS4-QWSYWx6_6B_-i99i4kSItyM97NieepL0Q7qerMKzGoAM-FBLJ_k6JxOPgaJj1o44UW0k7gOnmS7Mhr_QdG9OBCg-MmPGK8cPhQ5zpdNYQnGOkYw5hn1kosvs4KKUT5RDYtEw0jzjzYO-sh-aW66H_cGvlj5pxywUQflUUfJdm_wnOlbUTAxsGR_vC';
  }
  return 'https://lh3.googleusercontent.com/aida-public/AB6AXuD83rQxVvuyTDT1GdfA8FWPVO2-ivIByWZRp3glN0R8tisQDQYSi8iTS8ymplT2SU6nHJaEEIkjTX9F-LBfnKSqys3mbggquevdbnaFsqZIn9uph0MgkOX2lWbcRtzr-52Jjq5Kam0lGLHWWA2YGm3-mV3SJJdzt_Y6_gZcZXV80ilC1XDjX8qm-zB3c-863_rTF9JwpNp5laK5VCD_m4KWpc3tXIcVpUlvIyQeKSszTm7lPoNim-9OWz4ViZlfvTwX3wq6QUr_iD6A';
};

export function Dashboard({ owners = [], onNavigateToSection, onNavigateToTab, showToast }) {
  const [lastUpdated, setLastUpdated] = useState(new Date());
  const [showAllRecsModal, setShowAllRecsModal] = useState(false);

  // Core Aggregations State (directly pulling from standardized financeEngines)
  const [metrics, setMetrics] = useState(() => {
    const dbGetter = DB.get.bind(DB);
    const nw = calculateFamilyNetWorth(dbGetter);
    const primary = owners.find(o => o.is_primary) || owners[0];
    const userAge = Number(primary?.age) || 35;
    const members = calculateNetWorthByMember(owners, dbGetter);
    const liabilities = calculateLiabilitiesOverview(dbGetter);
    const insurance = calculateInsuranceCoverage(dbGetter);
    const retirement = getRetirementSummaryForDashboard(dbGetter);
    const assetAllocation = calculateAssetAllocation(dbGetter, userAge);
    const recommendations = generateDashboardRecommendations({
      assetAllocation,
      insurance,
      liabilities,
      userAge
    }, userAge);

    return {
      netWorth: nw.netWorth,
      totalAssets: nw.totalAssets,
      totalLiabilities: nw.totalLiabilities,
      breakdown: nw.breakdown,
      members,
      liabilities,
      insurance,
      retirement,
      assetAllocation,
      recommendations,
      snapshots: DB.get('snapshots') || []
    };
  });

  const loadDashboardData = useCallback((isManualRefresh = false) => {
    try {
      const dbGetter = DB.get.bind(DB);
      const nw = calculateFamilyNetWorth(dbGetter);
      const primary = owners.find(o => o.is_primary) || owners[0];
      const userAge = Number(primary?.age) || 35;
      const members = calculateNetWorthByMember(owners, dbGetter);
      const liabilities = calculateLiabilitiesOverview(dbGetter);
      const insurance = calculateInsuranceCoverage(dbGetter);
      const retirement = getRetirementSummaryForDashboard(dbGetter);
      const assetAllocation = calculateAssetAllocation(dbGetter, userAge);
      const recommendations = generateDashboardRecommendations({
        assetAllocation,
        insurance,
        liabilities,
        userAge
      }, userAge);

      setMetrics({
        netWorth: nw.netWorth,
        totalAssets: nw.totalAssets,
        totalLiabilities: nw.totalLiabilities,
        breakdown: nw.breakdown,
        members,
        liabilities,
        insurance,
        retirement,
        assetAllocation,
        recommendations,
        snapshots: DB.get('snapshots') || []
      });

      const now = new Date();
      setLastUpdated(now);

      if (isManualRefresh && showToast) {
        showToast('Dashboard recalculated live from database', 'success');
      }
    } catch (error) {
      console.error('Dashboard load error:', error);
    }
  }, [owners, showToast]);

  useEffect(() => {
    loadDashboardData(false);

    const handleSync = () => loadDashboardData(false);
    window.addEventListener('mycfo:retirement-updated', handleSync);
    window.addEventListener('mycfo:retirement-assumptions-updated', handleSync);
    window.addEventListener('mycfo:insurance-updated', handleSync);
    window.addEventListener('mycfo:commodities-updated', handleSync);
    window.addEventListener('mycfo:assets-updated', handleSync);

    return () => {
      window.removeEventListener('mycfo:retirement-updated', handleSync);
      window.removeEventListener('mycfo:retirement-assumptions-updated', handleSync);
      window.removeEventListener('mycfo:insurance-updated', handleSync);
      window.removeEventListener('mycfo:commodities-updated', handleSync);
      window.removeEventListener('mycfo:assets-updated', handleSync);
    };
  }, [loadDashboardData]);

  // Primary User Details
  const primaryOwner = owners.find(o => o.is_primary) || owners[0];
  const ownerFirstName = primaryOwner ? primaryOwner.name.split(' ')[0] : 'Family';
  const userAge = Number(primaryOwner?.age) || 35;

  // Sparkline calculations from Snapshots History
  const trendSnapshots = useMemo(() => {
    const snaps = metrics.snapshots || [];
    if (snaps.length > 0) {
      return snaps.map(s => ({
        value: Number(s.totals?.netWorth ?? s.value ?? s.netWorth ?? 0),
        label: s.snapshotDate || ''
      }));
    }
    const nw = metrics.netWorth || 48150000;
    return [
      { value: nw * 0.90, label: 'Jan' },
      { value: nw * 0.92, label: 'Feb' },
      { value: nw * 0.91, label: 'Mar' },
      { value: nw * 0.95, label: 'Apr' },
      { value: nw * 0.98, label: 'May' },
      { value: nw, label: 'Jun' }
    ];
  }, [metrics.snapshots, metrics.netWorth]);

  const sparklinePoints = useMemo(() => {
    const values = trendSnapshots.map(pt => pt.value);
    if (!values.length) return [];
    const max = Math.max(...values, 1);
    const min = Math.min(...values, 0);
    const range = Math.max(max - min, 1);
    const padding = 8;
    const width = 400;
    const height = 100;
    const usableWidth = width - padding * 2;
    const usableHeight = height - padding * 2;
    return values.map((value, index) => {
      const x = padding + (usableWidth * index) / Math.max(values.length - 1, 1);
      const y = padding + (1 - ((value - min) / range)) * usableHeight;
      return { x, y };
    });
  }, [trendSnapshots]);

  const lastPoint = sparklinePoints[sparklinePoints.length - 1] || { x: 400, y: 10 };
  const sparklineData = useMemo(() => buildPath(trendSnapshots.map((point) => point.value), 400, 100, 8), [trendSnapshots]);

  const greeting = (() => {
    const hours = new Date().getHours();
    if (hours < 12) return 'Good Morning';
    if (hours < 17) return 'Good Afternoon';
    return 'Good Evening';
  })();

  const formatLastUpdated = (date) => {
    if (!date) return 'Today, 9:30 AM';
    const hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12;
    return `Today, ${displayHours}:${minutes}:${seconds} ${ampm}`;
  };

  // Asset Allocation calculations & SVG arcs
  const alloc = metrics.assetAllocation;
  const equityPct = alloc.breakdown.equity.percent;
  const debtPct = alloc.breakdown.debt.percent;
  const goldPct = alloc.breakdown.gold.percent;
  const rePct = alloc.breakdown.realEstate.percent;
  const othersPct = alloc.breakdown.others.percent;

  const equityDash = (equityPct / 100) * 251.3;
  const debtDash = (debtPct / 100) * 251.3;
  const goldDash = (goldPct / 100) * 251.3;
  const reDash = (rePct / 100) * 251.3;
  const othersDash = (othersPct / 100) * 251.3;

  const targetEquityPct = alloc.recommended.equity;
  const targetDebtPct = alloc.recommended.debt;
  const equityDiff = equityPct - targetEquityPct;
  const isBalanced = Math.abs(equityDiff) <= 8;

  // Liabilities SVG arcs
  const loans = metrics.liabilities;
  const homeLoan = (loans.breakdown || []).find(b => b.type.toLowerCase().includes('home') || b.type.toLowerCase().includes('property'))?.amount || 0;
  const personalLoan = (loans.breakdown || []).find(b => b.type.toLowerCase().includes('personal'))?.amount || 0;
  const creditCard = (loans.breakdown || []).find(b => b.type.toLowerCase().includes('credit') || b.type.toLowerCase().includes('card'))?.amount || 0;
  const otherLoans = Math.max(0, loans.total - (homeLoan + personalLoan + creditCard));

  const homePct = loans.total > 0 ? Math.round((homeLoan / loans.total) * 100) : 0;
  const personalPct = loans.total > 0 ? Math.round((personalLoan / loans.total) * 100) : 0;
  const creditCardPct = loans.total > 0 ? Math.round((creditCard / loans.total) * 100) : 0;

  const homeDash = (homePct / 100) * 251.3;
  const personalDash = (personalPct / 100) * 251.3;
  const creditCardDash = (creditCardPct / 100) * 251.3;

  // Insurance status
  const ins = metrics.insurance;
  const insuranceScore = ins.score;
  const insuranceColor = insuranceScore >= 80 ? 'growth-indicator' : insuranceScore >= 50 ? 'secondary' : 'loss-indicator';

  // Retirement status
  const ret = metrics.retirement;
  const onTrack = ret.status === 'ON TRACK';

  const scrollToRecommendations = () => {
    document.getElementById('recommended-actions')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleActionNavigation = (actionRoute, actionTab) => {
    if (actionTab && onNavigateToTab) {
      onNavigateToTab(actionTab);
    }
    if (actionRoute && onNavigateToSection) {
      onNavigateToSection(actionRoute);
    }
  };

  return (
    <div className="w-full pb-20 space-y-8 animate-fadeIn">
      {/* Welcome Header */}
      <header className="flex flex-col sm:flex-row justify-between sm:items-end gap-4 mb-8">
        <div>
          <h1 className="font-headline-lg text-headline-lg text-primary">{greeting}, {ownerFirstName}! 👋</h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">Here's your live financial overview and recommended actions for today.</p>
        </div>
        <div className="flex items-center gap-2 text-on-surface-variant font-label-sm">
          <span className="material-symbols-outlined text-sm">update</span>
          Last updated: {formatLastUpdated(lastUpdated)}
          <button 
            type="button"
            onClick={() => loadDashboardData(true)} 
            className="ml-4 flex items-center gap-1 text-primary font-bold hover:underline cursor-pointer bg-transparent border-none p-0"
          >
            <span className="material-symbols-outlined text-sm">refresh</span> Refresh
          </button>
        </div>
      </header>

      {/* Top Metrics Grid (Widgets 1, 2, 3) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Widget 1: Family Net Worth */}
        <section className="glass-card p-6 rounded-xl shadow-sm hover:shadow-md transition-all duration-300 relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-start mb-4">
              <div className="flex items-center gap-2">
                <span className="font-label-sm text-on-surface-variant uppercase">1. Family Net Worth</span>
                <span className="material-symbols-outlined text-sm text-outline cursor-help" title="Total net worth aggregated across all asset and liability tables">info</span>
              </div>
              <span className="bg-surface-container px-3 py-1 rounded-full text-[12px] font-bold text-primary">{formatINR(metrics.netWorth, true)}</span>
            </div>
            <div className="mt-2">
              <h2 className="font-display-lg text-display-lg text-primary tracking-tighter">{formatINR(metrics.netWorth, true)}</h2>
            </div>
            {/* Sparkline */}
            <div className="h-24 w-full mt-6 relative">
              <svg className="w-full h-full" viewBox="0 0 400 100">
                <path d={sparklineData.line} fill="none" stroke="#1b6b51" strokeLinecap="round" strokeWidth="3"></path>
                {sparklinePoints.length > 0 && (
                  <circle cx={lastPoint.x} cy={lastPoint.y} fill="#1b6b51" r="4"></circle>
                )}
              </svg>
            </div>
            <div className="grid grid-cols-3 mt-6 pt-4 border-t border-outline-variant">
              <div>
                <div className="text-[10px] text-growth-indicator font-bold uppercase tracking-wider mb-1">Assets</div>
                <div className="font-numeric-data text-xs sm:text-sm font-bold text-[#191c1a] truncate">{formatINR(metrics.totalAssets, true)}</div>
              </div>
              <div className="pl-3 border-l border-outline-variant">
                <div className="text-[10px] text-loss-indicator font-bold uppercase tracking-wider mb-1">Liabilities</div>
                <div className="font-numeric-data text-xs sm:text-sm font-bold text-loss-indicator truncate">{formatINR(metrics.totalLiabilities, true)}</div>
              </div>
              <div className="pl-3 border-l border-outline-variant">
                <div className="text-[10px] text-[#004532] font-bold uppercase tracking-wider mb-1">Protection</div>
                <div className="font-numeric-data text-xs sm:text-sm font-bold text-[#004532] truncate">{formatINR(ins.totalSumAssured, true)}</div>
              </div>
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <button 
              type="button"
              onClick={() => {
                if (onNavigateToTab) {
                  onNavigateToTab('assets');
                } else if (onNavigateToSection) {
                  onNavigateToSection('savings');
                }
              }} 
              className="text-label-md text-primary font-bold flex items-center gap-1 hover:gap-2 transition-all cursor-pointer bg-transparent border-none p-0"
            >
              View Details <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        </section>

        {/* Widget 2: Net Worth by Family */}
        <section className="glass-card p-6 rounded-xl shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-3">
              <div className="flex items-center gap-2">
                <span className="font-label-sm text-on-surface-variant uppercase">2. Net Worth by Family</span>
                <span className="material-symbols-outlined text-sm text-outline cursor-help" title="Individual net worth contributions across all registered family members">info</span>
              </div>
              <span className="bg-[#004532]/10 text-[#004532] px-2.5 py-0.5 rounded-full text-[11px] font-extrabold flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px]">groups</span>
                {metrics.members.length} {metrics.members.length === 1 ? 'Member' : 'Members'}
              </span>
            </div>

            {/* Segmented Family Wealth Distribution Bar */}
            <div className="mb-4">
              <div className="flex h-2.5 w-full rounded-full overflow-hidden bg-[#e1e3e0]/60 gap-0.5 p-0.5">
                {metrics.members.map((member, idx) => {
                  const palette = MEMBER_PALETTE[idx % MEMBER_PALETTE.length];
                  const pct = Math.max(member.sharePercent, member.netWorth > 0 ? 3 : 0);
                  if (member.netWorth <= 0 && member.sharePercent === 0) return null;
                  return (
                    <div
                      key={member.id || member.name}
                      style={{ width: `${pct}%` }}
                      className={`${palette.bg} h-full rounded-xs transition-all duration-500`}
                      title={`${member.name}: ${formatINR(member.netWorth, true)} (${member.sharePercent}%)`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Compact Family Members List */}
            <div className="space-y-1">
              <div className="flex justify-between items-center text-[10px] uppercase font-bold text-on-surface-variant px-2 pb-1 border-b border-outline-variant/50">
                <span>Member</span>
                <div className="flex gap-8 items-center">
                  <span className="w-24 text-right">Net Worth</span>
                  <span className="w-24 text-right">Share</span>
                </div>
              </div>
              
              <div className="h-44 overflow-y-auto custom-scroll pr-1 space-y-2.5">
                {metrics.members.map((member, idx) => {
                  const palette = MEMBER_PALETTE[idx % MEMBER_PALETTE.length];
                  const isMe = member.name.toLowerCase().includes(ownerFirstName.toLowerCase()) || member.isPrimary;
                  const avatarUrl = getFamilyAvatar(member);

                  return (
                    <div 
                      key={member.id || member.name} 
                      onClick={() => onNavigateToSection?.('owners')}
                      className="flex justify-between items-center text-label-md py-1.5 px-2 rounded-lg hover:bg-surface-container-low/70 transition-all cursor-pointer group"
                      title="Click to manage family member"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          <img 
                            src={avatarUrl} 
                            alt={member.name}
                            className={`w-7 h-7 rounded-full object-cover border-2 ${palette.border}`}
                          />
                          <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ${palette.bg} border border-white`}></span>
                        </div>
                        <div className="truncate">
                          <div className={`font-bold truncate text-xs ${isMe ? 'text-[#004532]' : 'text-on-surface'} group-hover:text-primary transition-colors flex items-center gap-1.5`}>
                            <span>{member.name}</span>
                            {isMe && (
                              <span className="bg-[#004532]/10 text-[#004532] px-1.5 py-0.2 rounded text-[9px] font-black uppercase">
                                You
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-on-surface-variant font-medium">
                            {member.relationship || 'Family'} {member.age ? `• ${member.age} yrs` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex gap-8 items-center shrink-0">
                        <div className="text-right w-24">
                          <div className="font-numeric-data text-xs font-black text-[#191c1a]">
                            {formatINR(member.netWorth, true)}
                          </div>
                          <div className="text-[9px] text-on-surface-variant">
                            {member.assets > 0 ? `Assets: ${formatINR(member.assets, true)}` : 'No assets'}
                          </div>
                        </div>
                        <div className="w-24 flex items-center justify-end gap-1.5">
                          <span className="text-xs font-black text-[#004532]">
                            {member.sharePercent}%
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-outline-variant flex justify-between items-center">
            <span className="text-[11px] text-on-surface-variant font-medium">
              {metrics.members.length} Registered Member{metrics.members.length === 1 ? '' : 's'}
            </span>
            <button 
              type="button"
              onClick={() => onNavigateToSection?.('owners')} 
              className="text-xs text-primary font-bold flex items-center gap-1 hover:gap-1.5 transition-all cursor-pointer bg-transparent border-none p-0"
            >
              <span className="material-symbols-outlined text-[15px]">manage_accounts</span>
              Manage Members
            </button>
          </div>
        </section>

        {/* Widget 3: Liabilities Overview */}
        <section className="glass-card p-6 rounded-xl shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-6">
              <span className="font-label-sm text-on-surface-variant uppercase">3. Liabilities Overview</span>
              <span className="material-symbols-outlined text-sm text-outline cursor-help" title="Outstanding active loans and debt breakdown">info</span>
            </div>
            <div className="flex gap-6 items-center">
              <div className="relative w-36 h-36 shrink-0">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" fill="transparent" r="40" stroke="#e1e3e0" strokeWidth="12"></circle>
                  {loans.total > 0 && (
                    <>
                      {/* Home Loan */}
                      <circle cx="50" cy="50" fill="transparent" r="40" stroke="#ba1a1a" strokeDasharray={`${homeDash} 251.3`} strokeWidth="12"></circle>
                      {/* Personal Loan */}
                      {personalDash > 0 && (
                        <circle cx="50" cy="50" fill="transparent" r="40" stroke="#725c00" strokeDasharray={`${personalDash} 251.3` } strokeDashoffset={-homeDash} strokeWidth="12"></circle>
                      )}
                      {/* Credit Card */}
                      {creditCardDash > 0 && (
                        <circle cx="50" cy="50" fill="transparent" r="40" stroke="#1b6b51" strokeDasharray={`${creditCardDash} 251.3` } strokeDashoffset={-(homeDash + personalDash)} strokeWidth="12"></circle>
                      )}
                    </>
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-bold text-sm text-center px-1 truncate max-w-full">{formatINR(loans.total, true)}</span>
                  <span className="text-[10px] text-on-surface-variant font-bold uppercase">Total</span>
                </div>
              </div>
              <div className="flex-grow space-y-3 min-w-0">
                <div>
                  <div className="font-numeric-data text-numeric-data truncate">{formatINR(loans.total, true)}</div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="w-3 h-3 rounded-sm bg-loss-indicator shrink-0"></div>
                      <span className="text-[11px] font-bold">Home Loan</span>
                    </div>
                    <span className="text-[11px] text-right truncate">{formatINR(homeLoan, true)} <span className="text-on-surface-variant">({homePct}%)</span></span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="w-3 h-3 rounded-sm bg-secondary shrink-0"></div>
                      <span className="text-[11px] font-bold">Personal Loan</span>
                    </div>
                    <span className="text-[11px] text-right truncate">{formatINR(personalLoan, true)} <span className="text-on-surface-variant">({personalPct}%)</span></span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="w-3 h-3 rounded-sm bg-growth-indicator shrink-0"></div>
                      <span className="text-[11px] font-bold">Credit Card</span>
                    </div>
                    <span className="text-[11px] text-right truncate">{formatINR(creditCard, true)} <span className="text-on-surface-variant">({creditCardPct}%)</span></span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-6 pt-3 border-t border-outline-variant flex justify-between items-center">
            <span className="text-[11px] text-on-surface-variant font-medium">
              {loans.activeCount} Active {loans.activeCount === 1 ? 'Loan' : 'Loans'}
            </span>
            <button 
              type="button"
              onClick={() => onNavigateToSection?.('loans')} 
              className="text-xs text-primary font-bold flex items-center gap-1 hover:gap-2 transition-all cursor-pointer bg-transparent border-none p-0"
            >
              View Liabilities <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        </section>
      </div>

      {/* Middle Metrics Grid (Widgets 4, 5, 6) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Widget 4: Insurance & Protection */}
        <section className="glass-card p-6 rounded-xl shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-5">
              <div className="flex items-center gap-2">
                <span className="font-label-sm text-on-surface-variant uppercase">4. Insurance Coverage</span>
                <span className="material-symbols-outlined text-sm text-outline cursor-help" title="Health, Life, Critical Illness and Accident policy sufficiency">info</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="bg-[#004532]/10 text-[#004532] px-2 py-0.5 rounded-full text-[10px] font-black">
                  {ins.activeCount} {ins.activeCount === 1 ? 'Policy' : 'Policies'}
                </span>
                <span className={`bg-${insuranceColor}/10 text-${insuranceColor} px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider`}>
                  {ins.statusLabel}
                </span>
              </div>
            </div>

            {/* Total Cover Banner */}
            <div className="bg-surface-container-lowest p-3 rounded-xl border border-outline-variant/60 mb-4 flex justify-between items-center">
              <div>
                <div className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider">Total Protection Pool</div>
                <div className="font-display-lg text-lg font-black text-[#004532]">
                  {formatINR(ins.totalSumAssured, true)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider">Annual Outlay</div>
                <div className="font-numeric-data text-xs font-black text-[#191c1a]">
                  {formatINR(ins.totalPremium, true)} / yr
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 items-center">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary text-lg">verified_user</span>
                    <div>
                      <div className="text-[9px] text-on-surface-variant font-bold uppercase">Life Cover</div>
                      <div className="font-bold text-xs">{formatINR(ins.lifeCover, true)}</div>
                    </div>
                  </div>
                  {ins.lifeCover > 0 ? (
                    <span className="material-symbols-outlined text-growth-indicator text-xs">check_circle</span>
                  ) : (
                    <span className="material-symbols-outlined text-loss-indicator text-xs">cancel</span>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-loss-indicator text-lg">favorite</span>
                    <div>
                      <div className="text-[9px] text-on-surface-variant font-bold uppercase">Health Cover</div>
                      <div className="font-bold text-xs">{formatINR(ins.healthCover, true)}</div>
                    </div>
                  </div>
                  {ins.healthCover >= 1500000 ? (
                    <span className="material-symbols-outlined text-growth-indicator text-xs">check_circle</span>
                  ) : (
                    <span className="material-symbols-outlined text-secondary text-xs" title="Recommended minimum ₹15L+">warning</span>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary text-lg">medical_services</span>
                    <div>
                      <div className="text-[9px] text-on-surface-variant font-bold uppercase">Critical Illness</div>
                      <div className="font-bold text-xs">{formatINR(ins.criticalIllnessCover, true)}</div>
                    </div>
                  </div>
                  {ins.criticalIllnessCover >= 1000000 ? (
                    <span className="material-symbols-outlined text-growth-indicator text-xs">check_circle</span>
                  ) : (
                    <span className="material-symbols-outlined text-secondary text-xs">warning</span>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary text-lg">emergency</span>
                    <div>
                      <div className="text-[9px] text-on-surface-variant font-bold uppercase">Personal Accident</div>
                      <div className="font-bold text-xs">{formatINR(ins.personalAccidentCover, true)}</div>
                    </div>
                  </div>
                  {ins.personalAccidentCover >= 1000000 ? (
                    <span className="material-symbols-outlined text-growth-indicator text-xs">check_circle</span>
                  ) : (
                    <span className="material-symbols-outlined text-secondary text-xs">warning</span>
                  )}
                </div>
              </div>

              <div className="flex flex-col items-center justify-center pl-2 border-l border-outline-variant/50">
                <div className="relative w-24 h-24">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" fill="transparent" r="38" stroke="#e1e3e0" strokeWidth="9"></circle>
                    <circle cx="50" cy="50" fill="transparent" r="38" stroke="#1b6b51" strokeDasharray={`${(insuranceScore / 100) * 238.76} 238.76`} strokeWidth="9"></circle>
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-black text-primary">{insuranceScore}</span>
                    <span className="text-[9px] text-on-surface-variant font-bold uppercase">/100</span>
                  </div>
                </div>
                <div className="mt-2 text-center">
                  <div className="text-[9px] font-bold uppercase tracking-widest text-on-surface-variant">Insurance Score</div>
                  <div className={`text-${insuranceColor} font-extrabold text-xs`}>{ins.statusLabel}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-outline-variant flex justify-between items-center">
            <span className="text-[11px] text-[#004532] font-semibold">
              {ins.activeCount > 0 ? `${ins.activeCount} Active Policy Contracts` : 'No active policies'}
            </span>
            <button 
              type="button"
              onClick={() => onNavigateToSection?.('insurance')} 
              className="text-xs text-primary font-bold flex items-center gap-1 hover:gap-1.5 transition-all bg-transparent border-none p-0 cursor-pointer"
            >
              Review Insurance <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        </section>

        {/* Widget 5: Retirement Overview */}
        <section className="glass-card p-6 rounded-xl shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center gap-2">
                <span className="font-label-sm text-on-surface-variant uppercase">5. Retirement Overview</span>
                <span className="material-symbols-outlined text-sm text-outline cursor-help" title="Retirement readiness projection derived from your shared Retirement Intelligence model">info</span>
              </div>
              <span className={`bg-${onTrack ? 'growth-indicator' : 'loss-indicator'}/10 text-${onTrack ? 'growth-indicator' : 'loss-indicator'} px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider`}>
                {ret.status}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-6 items-center">
              <div className="space-y-4">
                <div>
                  <div className="text-[10px] text-on-surface-variant font-bold uppercase mb-0.5">Corpus at Age {ret.lifeExpectancy}</div>
                  <div className="font-display-lg text-xl sm:text-2xl font-black text-primary">{formatINR(ret.corpusAtLifeExpectancy, true)}</div>
                </div>
                <div className="space-y-2">
                  <div>
                    <div className="text-[10px] text-on-surface-variant font-bold uppercase">Monthly Income (Today)</div>
                    <div className="font-bold text-xs">{formatINR(ret.monthlyIncomeToday, true)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-on-surface-variant font-bold uppercase">Monthly Expense (At Ret.)</div>
                    <div className="font-bold text-xs">{formatINR(ret.monthlyExpenseAtRetirement, true)}</div>
                  </div>
                </div>
                <div className="flex gap-4 pt-1">
                  <div>
                    <div className="text-[9px] text-on-surface-variant font-bold uppercase">Ret. Age</div>
                    <div className="font-bold text-primary text-xs">{ret.retirementAge} Yrs</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-on-surface-variant font-bold uppercase">Life Exp.</div>
                    <div className="font-bold text-primary text-xs">{ret.lifeExpectancy} Yrs</div>
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-center justify-center pl-2 border-l border-outline-variant/50">
                <div className="relative w-24 h-24">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" fill="transparent" r="38" stroke="#e1e3e0" strokeWidth="9"></circle>
                    <circle cx="50" cy="50" fill="transparent" r="38" stroke="#1b6b51" strokeDasharray={`${(ret.successProbability / 100) * 238.76} 238.76`} strokeWidth="9"></circle>
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-black text-primary">{ret.successProbability}%</span>
                    <span className="text-[9px] text-on-surface-variant font-bold uppercase">Ready</span>
                  </div>
                </div>
                <div className="mt-2 text-center">
                  <div className="text-[9px] font-bold uppercase tracking-widest text-on-surface-variant">Success Probability</div>
                  <div className={`text-${onTrack ? 'growth-indicator' : 'loss-indicator'} font-extrabold text-xs`}>{ret.status}</div>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-5 pt-3 border-t border-outline-variant flex justify-between items-center">
            <span className="text-[11px] text-on-surface-variant font-medium">
              Target Age {ret.retirementAge} Plan
            </span>
            <button 
              type="button"
              onClick={() => onNavigateToSection?.('retirement')} 
              className="text-xs text-primary font-bold flex items-center gap-1 hover:gap-2 transition-all cursor-pointer bg-transparent border-none p-0"
            >
              View Retirement Plan <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        </section>

        {/* Widget 6: Asset Allocation vs Rule of 110 */}
        <section className="glass-card p-6 rounded-xl shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-5">
              <div className="flex items-center gap-2">
                <span className="font-label-sm text-on-surface-variant uppercase">6. Asset Allocation</span>
                <span className="material-symbols-outlined text-sm text-outline cursor-help" title={`Industry Benchmark for Age ${userAge}: Rule of 110 (Target Equity = 110 - Age)`}>info</span>
              </div>
              <span className={`px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                isBalanced ? "bg-[#e1f0da] text-[#1b6b51]" : "bg-amber-100 text-amber-800"
              }`}>
                {isBalanced ? `Optimal (Age ${userAge})` : equityDiff > 8 ? "Over-Equity" : equityDiff < -8 ? "Under-Equity" : "Needs Rebalance"}
              </span>
            </div>

            <div className="flex gap-4 items-center">
              <div className="relative w-32 h-32 shrink-0">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  {alloc.total > 0 ? (
                    <>
                      {/* Equity */}
                      <circle cx="50" cy="50" fill="transparent" r="40" stroke="#004532" strokeDasharray={`${equityDash} 251.3`} strokeWidth="12"></circle>
                      {/* Debt */}
                      {debtDash > 0 && (
                        <circle cx="50" cy="50" fill="transparent" r="40" stroke="#78b299" strokeDasharray={`${debtDash} 251.3`} strokeDashoffset={-equityDash} strokeWidth="12"></circle>
                      )}
                      {/* Gold */}
                      {goldDash > 0 && (
                        <circle cx="50" cy="50" fill="transparent" r="40" stroke="#e2c466" strokeDasharray={`${goldDash} 251.3`} strokeDashoffset={-(equityDash + debtDash)} strokeWidth="12"></circle>
                      )}
                      {/* Real Estate */}
                      {reDash > 0 && (
                        <circle cx="50" cy="50" fill="transparent" r="40" stroke="#1b6b51" strokeDasharray={`${reDash} 251.3`} strokeDashoffset={-(equityDash + debtDash + goldDash)} strokeWidth="12"></circle>
                      )}
                      {/* Others */}
                      {othersDash > 0 && (
                        <circle cx="50" cy="50" fill="transparent" r="40" stroke="#bec9c2" strokeDasharray={`${othersDash} 251.3`} strokeDashoffset={-(equityDash + debtDash + goldDash + reDash)} strokeWidth="12"></circle>
                      )}
                    </>
                  ) : (
                    <circle cx="50" cy="50" fill="transparent" r="40" stroke="#e1e3e0" strokeWidth="12"></circle>
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xs font-bold text-center px-1 truncate max-w-full">{formatINR(alloc.total, true)}</span>
                </div>
              </div>

              <div className="flex-grow space-y-1.5 min-w-0 text-[10px]">
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#004532] shrink-0"></div>
                    <span className="font-bold">Equity</span>
                  </div>
                  <span className="text-right truncate font-semibold">{equityPct}% <span className="text-on-surface-variant">({formatINR(alloc.breakdown.equity.value, true)})</span></span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#78b299] shrink-0"></div>
                    <span className="font-bold">Debt</span>
                  </div>
                  <span className="text-right truncate font-semibold">{debtPct}% <span className="text-on-surface-variant">({formatINR(alloc.breakdown.debt.value, true)})</span></span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#e2c466] shrink-0"></div>
                    <span className="font-bold">Gold</span>
                  </div>
                  <span className="text-right truncate font-semibold">{goldPct}% <span className="text-on-surface-variant">({formatINR(alloc.breakdown.gold.value, true)})</span></span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#1b6b51] shrink-0"></div>
                    <span className="font-bold">Real Estate</span>
                  </div>
                  <span className="text-right truncate font-semibold">{rePct}% <span className="text-on-surface-variant">({formatINR(alloc.breakdown.realEstate.value, true)})</span></span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#bec9c2] shrink-0"></div>
                    <span className="font-bold">Others / Cash</span>
                  </div>
                  <span className="text-right truncate font-semibold">{othersPct}% <span className="text-on-surface-variant">({formatINR(alloc.breakdown.others.value, true)})</span></span>
                </div>
              </div>
            </div>

            {/* Benchmark Comparison */}
            <div className="mt-4 pt-3 border-t border-outline-variant">
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-[9px] font-bold uppercase text-on-surface-variant">vs Benchmark (Rule of 110)</span>
                <span className="text-[9px] font-extrabold text-[#002d1f] bg-[#f1f4f0] px-1.5 py-0.2 rounded">Target Equity: {targetEquityPct}%</span>
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-[#404944]">Target Debt: <strong>{targetDebtPct}%</strong></span>
                <span className="text-[#404944]">Allocation Total: <strong className="text-primary font-bold">100%</strong></span>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-outline-variant flex justify-between items-center">
            <span className="text-[11px] text-on-surface-variant font-medium">
              {isBalanced ? 'Balanced Portfolio' : 'Rebalance Recommended'}
            </span>
            <button 
              type="button"
              onClick={() => {
                if (onNavigateToTab) {
                  onNavigateToTab('assets');
                } else if (onNavigateToSection) {
                  onNavigateToSection('stocks');
                }
              }} 
              className="text-xs text-primary font-bold flex items-center gap-1 hover:gap-2 transition-all cursor-pointer bg-transparent border-none p-0"
            >
              Improve Allocation <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        </section>
      </div>

      {/* Recommended Actions Section (Dynamic Generation) */}
      <section id="recommended-actions" className="mt-12 bg-surface-container-low rounded-2xl p-6 sm:p-8 border border-outline-variant">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-secondary font-variation-settings: 'FILL' 1;">star</span>
            <h2 className="font-headline-md text-headline-md text-primary">Top Recommended Actions for You</h2>
          </div>
          <span className="text-xs font-bold text-on-surface-variant bg-white px-3 py-1 rounded-full border border-outline-variant">
            {metrics.recommendations.length} Tailored Insights
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {metrics.recommendations.slice(0, 4).map((rec, idx) => (
            <div 
              key={rec.title || idx} 
              className="bg-white p-6 rounded-xl shadow-sm border border-outline-variant/70 group hover:border-primary transition-all flex flex-col justify-between"
            >
              <div>
                <div className={`w-12 h-12 rounded-full bg-${rec.colorClass}/10 flex items-center justify-center mb-4 shrink-0`}>
                  <span className={`material-symbols-outlined text-${rec.colorClass}`}>{rec.icon}</span>
                </div>
                <h3 className="font-bold text-label-md mb-2 text-[#191c1a]">{rec.title}</h3>
                <p className="text-[11px] text-on-surface-variant mb-4 leading-relaxed">
                  {rec.description}
                </p>
              </div>
              <div>
                <div className="mb-5 bg-[#f9faf9] p-2.5 rounded-lg border border-outline-variant/40">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-on-surface-variant block mb-0.5">{rec.metricLabel}</span>
                  <div className={`text-xs font-black text-${rec.colorClass}`}>
                    {rec.metric}
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => handleActionNavigation(rec.actionRoute, rec.actionTab)} 
                  className="w-full text-xs text-primary font-bold flex items-center justify-between border-t border-outline-variant pt-3.5 group-hover:text-primary transition-colors cursor-pointer bg-transparent border-none p-0"
                >
                  Take Action <span className="material-symbols-outlined text-sm">chevron_right</span>
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 flex justify-center">
          <button 
            type="button"
            onClick={() => setShowAllRecsModal(!showAllRecsModal)} 
            className="px-8 py-3 bg-primary text-white rounded-full font-bold text-label-md flex items-center gap-3 hover:bg-primary-container transition-all hover:shadow-lg cursor-pointer border-none"
          >
            {showAllRecsModal ? 'Close Action Summary' : `View All Recommendations (${metrics.recommendations.length})`}
            <span className="material-symbols-outlined text-sm">{showAllRecsModal ? 'expand_less' : 'open_in_new'}</span>
          </button>
        </div>

        {/* Expanded Recommendations Drawer / Modal */}
        {showAllRecsModal && (
          <div className="mt-8 pt-6 border-t border-outline-variant animate-fadeIn">
            <h3 className="font-bold text-base text-primary mb-4">Complete Action & Optimization Audit</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {metrics.recommendations.map((rec, idx) => (
                <div key={idx} className="bg-white p-4 rounded-xl border border-outline-variant flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <span className={`material-symbols-outlined text-${rec.colorClass} mt-0.5`}>{rec.icon}</span>
                    <div>
                      <div className="font-bold text-xs text-[#191c1a]">{rec.title}</div>
                      <div className="text-[11px] text-[#404944] mt-0.5">{rec.description}</div>
                      <div className="text-[10px] font-extrabold text-primary mt-1">{rec.metricLabel}: {rec.metric}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleActionNavigation(rec.actionRoute, rec.actionTab)}
                    className="px-3 py-1.5 bg-[#002d1f] text-white rounded text-xs font-bold shrink-0 hover:bg-[#002116] cursor-pointer border-none"
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export default Dashboard;
