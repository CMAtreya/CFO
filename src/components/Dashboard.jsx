import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { theme } from '../utils/constants';
import { DB } from '../utils/db';
import { Icon, ownerName } from './SharedComponents';
import { genId, today } from '../utils/formatters';
import { formatDateLocalized, getRegionLocale } from '../utils/localeConfig';
import {
  formatINR,
  calculateFamilyNetWorth,
  calculateNetWorthByMember,
  calculateLiabilitiesOverview,
  calculateInsuranceCoverage,
  calculateActiveDebt,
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

const LOAN_PALETTE = [
  { bg: 'bg-[#ba1a1a]', stroke: '#ba1a1a', text: 'text-[#ba1a1a]' },      // Crimson Red
  { bg: 'bg-[#725c00]', stroke: '#725c00', text: 'text-[#725c00]' },      // Amber Gold
  { bg: 'bg-[#006a6a]', stroke: '#006a6a', text: 'text-[#006a6a]' },      // Teal
  { bg: 'bg-[#004532]', stroke: '#004532', text: 'text-[#004532]' },      // Forest Green
  { bg: 'bg-[#5b53a5]', stroke: '#5b53a5', text: 'text-[#5b53a5]' },      // Indigo Purple
  { bg: 'bg-[#a03f00]', stroke: '#a03f00', text: 'text-[#a03f00]' },      // Rust Orange
  { bg: 'bg-[#404944]', stroke: '#404944', text: 'text-[#404944]' }       // Slate
];

import { getFamilyAvatar, generateInitialsAvatarSvg } from '../utils/avatarHelper';

export function Dashboard({ owners = [], onNavigateToSection, onNavigateToTab, showToast }) {
  const [lastUpdated, setLastUpdated] = useState(new Date());
  const [showAllRecsModal, setShowAllRecsModal] = useState(false);
  const [hoveredSnapshotIndex, setHoveredSnapshotIndex] = useState(null);
  const [hasSeenTooltipHelp, setHasSeenTooltipHelp] = useState(() => {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('mycfo_seen_graph_tooltip_help') === 'true';
    }
    return false;
  });

  const dismissTooltipHelp = useCallback(() => {
    setHasSeenTooltipHelp(true);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('mycfo_seen_graph_tooltip_help', 'true');
      } catch {}
    }
  }, []);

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
    window.addEventListener('mycfo:snapshots-updated', handleSync);
    window.addEventListener('mycfo:retirement-updated', handleSync);
    window.addEventListener('mycfo:retirement-assumptions-updated', handleSync);
    window.addEventListener('mycfo:insurance-updated', handleSync);
    window.addEventListener('mycfo:commodities-updated', handleSync);
    window.addEventListener('mycfo:assets-updated', handleSync);

    return () => {
      window.removeEventListener('mycfo:snapshots-updated', handleSync);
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

  // Sub-aggregations references with safe fallback objects
  const ins = metrics.insurance || { totalSumAssured: 0, totalPremium: 0, score: 0, statusLabel: 'ADEQUATE', breakdown: [] };
  const loans = metrics.liabilities || { total: 0, activeCount: 0, breakdown: [] };
  const alloc = metrics.assetAllocation || { breakdown: { equity: { percent: 0 }, debt: { percent: 0 }, gold: { percent: 0 }, realEstate: { percent: 0 }, others: { percent: 0 } }, recommended: { equity: 60, debt: 40 } };
  const ret = metrics.retirement || { status: 'ON TRACK', corpusTarget: 0, currentCorpus: 0 };

  // Automated Month-End Snapshot Engine: Automatically triggers on load/at month-end if no snapshot exists for that month
  useEffect(() => {
    try {
      const existingSnaps = DB.get('snapshots') || [];
      const todayStr = today();
      const currentYearMonth = todayStr.slice(0, 7);

      // Check if a snapshot exists for this current calendar month
      const hasCurrentMonthSnap = existingSnaps.some(s => {
        const d = s.snapshotDate || s.created_at;
        return d && String(d).startsWith(currentYearMonth);
      });

      if (!hasCurrentMonthSnap) {
        const dbGetter = DB.get.bind(DB);
        const nwObj = calculateFamilyNetWorth(dbGetter);
        const insObj = calculateInsuranceCoverage(dbGetter);
        const loansList = DB.get('loans') || [];
        const activeDebt = calculateActiveDebt(loansList);
        const totalSumAssured = insObj.totalSumAssured || 0;

        const autoSnap = {
          id: genId(),
          snapshotDate: todayStr,
          notes: existingSnaps.length === 0 ? 'Initial Portfolio Snapshot' : 'Automated Month-End Wealth Snapshot',
          ownerFilter: 'ALL',
          netWorth: nwObj.netWorth,
          totalAssets: nwObj.totalAssets,
          totalLiabilities: activeDebt,
          savings: nwObj.breakdown.savings,
          fd: nwObj.breakdown.fd,
          stocks: nwObj.breakdown.stocks,
          mf: nwObj.breakdown.mf,
          retirals: nwObj.breakdown.retirals,
          bonds: nwObj.breakdown.bonds,
          commodities: nwObj.breakdown.commodities,
          pms: nwObj.breakdown.pms,
          property: nwObj.breakdown.property,
          insurance: totalSumAssured,
          loans: activeDebt,
          totals: {
            netWorth: nwObj.netWorth,
            totalAssets: nwObj.totalAssets,
            totalLiabilities: activeDebt,
            insurance: totalSumAssured,
            loans: activeDebt
          },
          created_at: new Date().toISOString(),
          is_automated: true
        };

        const updatedSnaps = [...existingSnaps, autoSnap].sort((a, b) => 
          new Date(a.snapshotDate || a.created_at) - new Date(b.snapshotDate || b.created_at)
        );

        DB.set('snapshots', updatedSnaps);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('mycfo:snapshots-updated'));
        }
      }
    } catch (err) {
      console.warn('Automated snapshot check failed:', err);
    }
  }, []);

  // Graph Data Points derived directly from User & Automated Monthly Snapshots (Zero Static Fake Data)
  const trendSnapshots = useMemo(() => {
    const rawSnaps = Array.isArray(metrics.snapshots) ? metrics.snapshots : [];
    const totalInsuranceCover = Number(metrics.insurance?.totalSumAssured || ins.totalSumAssured || 0);
    const currentLiabilities = Number(metrics.totalLiabilities || 0);
    const currentAssets = Number(metrics.totalAssets || 0);
    const currentNetWorth = Number(metrics.netWorth || 0);

    if (rawSnaps.length > 0) {
      // Sort snapshots chronologically ascending (oldest on left, latest on right corner)
      const sorted = [...rawSnaps].sort((a, b) => {
        const dateA = new Date(a.snapshotDate || a.created_at || 0).getTime();
        const dateB = new Date(b.snapshotDate || b.created_at || 0).getTime();
        return dateA - dateB;
      });

      return sorted.map((s, idx) => {
        const rawDate = s.snapshotDate || s.created_at;
        const dObj = rawDate ? new Date(rawDate) : new Date();
        const label = !isNaN(dObj.getTime())
          ? formatDateLocalized(dObj, 'short')
          : (s.date_formatted || `Snapshot #${idx + 1}`);
        const shortLabel = !isNaN(dObj.getTime())
          ? dObj.toLocaleDateString(getRegionLocale(), { month: 'short', year: '2-digit' })
          : `S${idx + 1}`;

        // Parse Liabilities from all possible snapshot schema formats
        let snapLiabilities = null;
        const candidateLiabilities = [
          s.totalLiabilities,
          s.liabilities,
          s.totalLoans,
          s.loans,
          s.activeDebt,
          s.debt,
          s.totals?.totalLiabilities,
          s.totals?.liabilities,
          s.totals?.totalLoans,
          s.totals?.loans,
          s.totals?.activeDebt,
          s.totals?.debt
        ];

        for (const val of candidateLiabilities) {
          if (val !== undefined && val !== null && val !== '' && !isNaN(Number(val))) {
            snapLiabilities = Number(val);
            break;
          }
        }

        // Protection / Insurance coverage (accurate match with Reports page & Snapshots DB)
        let snapInsurance = 0;
        const candidateInsurance = [
          s.insurance,
          s.totalSumAssured,
          s.protection,
          s.sumAssured,
          s.sum_assured,
          s.coverage,
          s.totalCoverage,
          s.totalInsurance,
          s.totals?.insurance,
          s.totals?.totalSumAssured,
          s.totals?.protection,
          s.totals?.sumAssured,
          s.totals?.sum_assured,
          s.totals?.coverage,
          s.totals?.totalCoverage,
          s.totals?.totalInsurance
        ];

        for (const val of candidateInsurance) {
          if (val !== undefined && val !== null && val !== '' && !isNaN(Number(val)) && Number(val) > 0) {
            snapInsurance = Number(val);
            break;
          }
        }

        // Also check byOwner if insurance was distributed per member
        if (!snapInsurance && s.byOwner && typeof s.byOwner === 'object') {
          const ownerCover = Object.values(s.byOwner).reduce((acc, ow) => acc + Number(ow.insuranceCover || ow.insurance || ow.coverage || 0), 0);
          if (ownerCover > 0) {
            snapInsurance = ownerCover;
          }
        }

        if (!snapInsurance) {
          snapInsurance = totalInsuranceCover;
        }

        // Parse Assets from all possible snapshot schema formats
        let snapAssets = null;
        const candidateAssets = [
          s.totalAssets,
          s.assets,
          s.totals?.totalAssets,
          s.totals?.assets
        ];

        for (const val of candidateAssets) {
          if (val !== undefined && val !== null && val !== '' && !isNaN(Number(val))) {
            snapAssets = Number(val);
            break;
          }
        }

        if (snapAssets === null) {
          const breakdownSum = Number(s.savings ?? s.totals?.savings ?? 0)
            + Number(s.fd ?? s.totals?.fd ?? 0)
            + Number(s.stocks ?? s.totals?.stocks ?? 0)
            + Number(s.mf ?? s.totals?.mf ?? 0)
            + Number(s.retirals ?? s.totals?.retirals ?? 0)
            + Number(s.bonds ?? s.totals?.bonds ?? 0)
            + Number(s.commodities ?? s.totals?.commodities ?? 0)
            + Number(s.pms ?? s.totals?.pms ?? 0)
            + Number(s.property ?? s.totals?.property ?? 0);
          
          if (breakdownSum > 0) {
            snapAssets = breakdownSum;
          }
        }

        // Parse Net Worth from all possible snapshot schema formats
        let snapNetWorth = null;
        const candidateNetWorth = [
          s.netWorth,
          s.net_worth,
          s.totals?.netWorth,
          s.totals?.net_worth
        ];

        for (const val of candidateNetWorth) {
          if (val !== undefined && val !== null && val !== '' && !isNaN(Number(val))) {
            snapNetWorth = Number(val);
            break;
          }
        }

        // Reconcile via Accounting Equation: NetWorth = Assets - Liabilities
        if (snapLiabilities === null) {
          if (snapAssets !== null && snapNetWorth !== null) {
            snapLiabilities = Math.max(0, snapAssets - snapNetWorth);
          } else {
            snapLiabilities = currentLiabilities;
          }
        }

        if (snapAssets === null) {
          if (snapNetWorth !== null) {
            snapAssets = snapNetWorth + snapLiabilities;
          } else {
            snapAssets = currentAssets;
          }
        }

        if (snapNetWorth === null) {
          snapNetWorth = snapAssets - snapLiabilities;
        }

        return {
          id: s.id || `snap_${idx}`,
          value: snapNetWorth,
          assets: snapAssets,
          liabilities: snapLiabilities,
          insurance: snapInsurance,
          date: rawDate,
          label,
          shortLabel,
          notes: s.notes || 'Saved Wealth Snapshot',
          isLive: false
        };
      });

      // If the latest snapshot is not from today, append the current Live point so user has full continuity to today
      const latestSnapDate = sorted[sorted.length - 1]?.snapshotDate || sorted[sorted.length - 1]?.created_at;
      const todayDateStr = today();
      const isLatestToday = latestSnapDate && String(latestSnapDate).startsWith(todayDateStr);

      if (!isLatestToday) {
        mappedSnaps.push({
          id: 'live_current',
          value: currentNetWorth,
          assets: currentAssets,
          liabilities: currentLiabilities,
          insurance: totalInsuranceCover,
          date: new Date().toISOString(),
          label: 'Live (Today)',
          shortLabel: 'Live',
          notes: 'Current Live Database Valuation',
          isLive: true
        });
      }

      return mappedSnaps;
    }

    // Pure real fallback if no snapshot records exist yet: single live point (No artificial static data)
    return [{
      id: 'live_current',
      value: currentNetWorth,
      assets: currentAssets,
      liabilities: currentLiabilities,
      insurance: totalInsuranceCover,
      label: 'Live (Today)',
      shortLabel: 'Live',
      notes: 'Current Live Database Valuation',
      isLive: true
    }];
  }, [metrics.snapshots, metrics.netWorth, metrics.totalAssets, metrics.totalLiabilities, metrics.insurance, ins.totalSumAssured]);

  const sparklineData = useMemo(() => {
    const values = trendSnapshots.map(pt => pt.value);
    if (!values.length) return { line: '', area: '', points: [] };
    const max = Math.max(...values, 1);
    const min = Math.min(...values, 0);
    const range = Math.max(max - min, 1);
    const paddingX = 16;
    const paddingY = 12;
    const width = 400;
    const height = 90;
    const usableWidth = width - paddingX * 2;
    const usableHeight = height - paddingY * 2;

    if (values.length === 1) {
      const val = values[0];
      const y = paddingY + (1 - ((val - min) / range)) * usableHeight;
      const rightX = width - paddingX;
      const leftX = paddingX;
      const singlePoint = { x: rightX, y, snapshot: trendSnapshots[0], value: val };
      const line = `M ${leftX} ${y.toFixed(1)} L ${rightX} ${y.toFixed(1)}`;
      const area = `M ${leftX} ${y.toFixed(1)} L ${rightX} ${y.toFixed(1)} L ${rightX} ${height} L ${leftX} ${height} Z`;
      return { line, area, points: [singlePoint], min, max };
    }

    const points = values.map((val, idx) => {
      const x = paddingX + (usableWidth * idx) / (values.length - 1);
      const y = paddingY + (1 - ((val - min) / range)) * usableHeight;
      return { x, y, snapshot: trendSnapshots[idx], value: val };
    });

    const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const area = `${line} L ${points[points.length - 1].x.toFixed(1)} ${height} L ${points[0].x.toFixed(1)} ${height} Z`;

    return { line, area, points, min, max };
  }, [trendSnapshots]);

  const handleGraphMouseMove = useCallback((e) => {
    if (!sparklineData.points || sparklineData.points.length === 0) return;
    
    if (sparklineData.points.length === 1) {
      setHoveredSnapshotIndex(0);
      if (!hasSeenTooltipHelp) dismissTooltipHelp();
      return;
    }

    const targetEl = e.currentTarget;
    const rect = targetEl.getBoundingClientRect();
    if (!rect.width) return;

    const clientX = e.touches && e.touches.length > 0 ? e.touches[0].clientX : e.clientX;
    const mouseX = clientX - rect.left;
    const svgX = Math.max(0, Math.min(400, (mouseX / rect.width) * 400));

    let closestIdx = 0;
    let minDiff = Infinity;
    sparklineData.points.forEach((pt, idx) => {
      const diff = Math.abs(pt.x - svgX);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = idx;
      }
    });

    setHoveredSnapshotIndex(closestIdx);
    if (!hasSeenTooltipHelp) dismissTooltipHelp();
  }, [sparklineData.points, hasSeenTooltipHelp, dismissTooltipHelp]);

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
  const equityPct = alloc.breakdown?.equity?.percent || 0;
  const debtPct = alloc.breakdown?.debt?.percent || 0;
  const goldPct = alloc.breakdown?.gold?.percent || 0;
  const rePct = alloc.breakdown?.realEstate?.percent || 0;
  const othersPct = alloc.breakdown?.others?.percent || 0;

  const equityDash = (equityPct / 100) * 251.3;
  const debtDash = (debtPct / 100) * 251.3;
  const goldDash = (goldPct / 100) * 251.3;
  const reDash = (rePct / 100) * 251.3;
  const othersDash = (othersPct / 100) * 251.3;

  const targetEquityPct = alloc.recommended?.equity || 60;
  const targetDebtPct = alloc.recommended?.debt || 40;
  const equityDiff = equityPct - targetEquityPct;
  const isBalanced = Math.abs(equityDiff) <= 8;

  // Dynamic Active Liabilities Segments (only user-added active loans with amount > 0)
  const activeLoanItems = useMemo(() => {
    return (loans.breakdown || []).filter(item => Number(item.amount || 0) > 0);
  }, [loans.breakdown]);

  const loanSegments = useMemo(() => {
    let cumulativeOffset = 0;
    const totalLiab = Number(loans.total) || 0;
    return activeLoanItems.map((item, idx) => {
      const amt = Number(item.amount || 0);
      const pct = totalLiab > 0 ? (amt / totalLiab) * 100 : 0;
      const dashLength = (pct / 100) * 251.3;
      const currentOffset = cumulativeOffset;
      cumulativeOffset += dashLength;
      const palette = LOAN_PALETTE[idx % LOAN_PALETTE.length];
      return {
        ...item,
        amount: amt,
        percent: pct,
        dashLength,
        offset: -currentOffset,
        palette
      };
    });
  }, [activeLoanItems, loans.total]);

  // Insurance status
  const insuranceScore = ins.score || 0;
  const insuranceColor = insuranceScore >= 80 ? 'growth-indicator' : insuranceScore >= 50 ? 'secondary' : 'loss-indicator';

  // Retirement status
  const onTrack = ret.status === 'ON TRACK' || (ret.successProbability || 0) >= 75;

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
          <div className="flex items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#004532]/10 border border-[#004532]/20 text-[#004532] text-xs font-black tracking-wide shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-[#10b981] animate-pulse" />
              MyCFO Private Family Office
            </span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#10b981]/15 text-[#065f46] text-[11px] font-black border border-[#10b981]/30">
              V10.2
            </span>
          </div>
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
        {/* Widget 1: Family Net Worth with Interactive Snapshots Graph */}
        <section className="glass-card p-6 rounded-xl shadow-sm hover:shadow-md transition-all duration-300 relative flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-start mb-2">
              <div className="flex items-center gap-2">
                <span className="font-label-sm text-on-surface-variant uppercase font-bold tracking-wider text-[11px]">1. Family Net Worth</span>
                <span className="material-symbols-outlined text-sm text-outline cursor-help" title="Net worth trajectory tracked across saved snapshots and live valuation">info</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (onNavigateToTab) onNavigateToTab('snapshots');
                  else if (onNavigateToSection) onNavigateToSection('snapshots');
                }}
                className="bg-[#004532]/10 hover:bg-[#004532]/20 text-[#004532] px-2.5 py-0.5 rounded-full text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-all border-none"
                title="View & take historical snapshots"
              >
                <span className="material-symbols-outlined text-[13px]">photo_camera</span>
                {(metrics.snapshots || []).length} {((metrics.snapshots || []).length === 1) ? 'Snapshot' : 'Snapshots'}
              </button>
            </div>

            <div className="mt-1 flex items-baseline justify-between">
              <h2 className="font-display-lg text-display-lg text-primary tracking-tighter m-0 transition-all">
                {formatINR(hoveredSnapshotIndex !== null && sparklineData.points[hoveredSnapshotIndex] ? sparklineData.points[hoveredSnapshotIndex].snapshot.value : metrics.netWorth, true)}
              </h2>
              {hoveredSnapshotIndex !== null && sparklineData.points[hoveredSnapshotIndex] ? (
                <span className="text-[11px] font-bold text-[#1b6b51] bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 animate-fadeIn flex items-center gap-1">
                  <span className="material-symbols-outlined text-[12px]">history</span>
                  <span>{sparklineData.points[hoveredSnapshotIndex].snapshot.label}</span>
                </span>
              ) : (
                <span className="text-[11px] font-bold text-[#004532] bg-[#004532]/10 px-2.5 py-0.5 rounded-md flex items-center gap-1.5 border border-[#004532]/20">
                  <span className="w-2 h-2 rounded-full bg-growth-indicator inline-block animate-pulse" />
                  <span>Live Current</span>
                </span>
              )}
            </div>

            {/* One-Time Interactive Guide / Help Tooltip */}
            {!hasSeenTooltipHelp && (
              <div className="mt-2 px-2.5 py-1 bg-emerald-50/90 border border-emerald-200/80 rounded-lg flex items-center justify-between text-[11px] text-[#004532] animate-fadeIn">
                <div className="flex items-center gap-1.5 font-medium">
                  <span className="material-symbols-outlined text-xs text-[#1b6b51]">touch_app</span>
                  <span>Hover over points on the graph to inspect snapshot history</span>
                </div>
                <button
                  type="button"
                  onClick={dismissTooltipHelp}
                  className="text-[#1b6b51] hover:text-[#004532] font-black text-xs cursor-pointer bg-transparent border-none p-0 ml-2 leading-none"
                  title="Dismiss"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Interactive Snapshots Net Worth Graph */}
            <div 
              className="h-28 w-full mt-3 relative select-none cursor-crosshair"
              onMouseMove={handleGraphMouseMove}
              onTouchMove={handleGraphMouseMove}
              onMouseLeave={() => setHoveredSnapshotIndex(null)}
              onTouchEnd={() => setHoveredSnapshotIndex(null)}
            >
              <svg 
                className="w-full h-full overflow-visible" 
                viewBox="0 0 400 90" 
                preserveAspectRatio="none"
                onMouseMove={handleGraphMouseMove}
                onTouchMove={handleGraphMouseMove}
              >
                <defs>
                  <linearGradient id="netWorthGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#1b6b51" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#1b6b51" stopOpacity="0.0" />
                  </linearGradient>
                  <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="2" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                </defs>

                {/* Shaded Area */}
                {sparklineData.area && (
                  <path d={sparklineData.area} fill="url(#netWorthGrad)" />
                )}

                {/* Trend Line */}
                {sparklineData.line && (
                  <path 
                    d={sparklineData.line} 
                    fill="none" 
                    stroke="#1b6b51" 
                    strokeLinecap="round" 
                    strokeLinejoin="round" 
                    strokeWidth="2.5" 
                  />
                )}

                {/* Vertical Guide Line on Hover */}
                {hoveredSnapshotIndex !== null && sparklineData.points[hoveredSnapshotIndex] && (
                  <line 
                    x1={sparklineData.points[hoveredSnapshotIndex].x} 
                    y1={0} 
                    x2={sparklineData.points[hoveredSnapshotIndex].x} 
                    y2={90} 
                    stroke="#1b6b51" 
                    strokeWidth="1.5" 
                    strokeDasharray="3 3" 
                    opacity="0.8" 
                  />
                )}

                {/* Interactive Data Point Nodes */}
                {sparklineData.points.map((pt, idx) => {
                  const isHovered = hoveredSnapshotIndex === idx;
                  const isLast = idx === sparklineData.points.length - 1;
                  return (
                    <g key={pt.snapshot.id || idx} className="cursor-pointer">
                      {/* Invisible larger hit target */}
                      <circle 
                        cx={pt.x} 
                        cy={pt.y} 
                        r="14" 
                        fill="transparent"
                        onMouseEnter={() => {
                          setHoveredSnapshotIndex(idx);
                          if (!hasSeenTooltipHelp) dismissTooltipHelp();
                        }}
                      />
                      {/* Outer ring on hover */}
                      {isHovered && (
                        <circle 
                          cx={pt.x} 
                          cy={pt.y} 
                          r="8" 
                          fill="#1b6b51" 
                          opacity="0.25" 
                        />
                      )}
                      {/* Data Point Dot */}
                      <circle 
                        cx={pt.x} 
                        cy={pt.y} 
                        r={isHovered ? 5.5 : (isLast ? 4 : 3)} 
                        fill={isHovered ? "#004532" : "#1b6b51"} 
                        stroke="#ffffff" 
                        strokeWidth={isHovered ? 2 : 1.5}
                        filter={isHovered ? "url(#glow)" : undefined}
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Floating Tooltip Card */}
              {hoveredSnapshotIndex !== null && sparklineData.points[hoveredSnapshotIndex] && (() => {
                const pt = sparklineData.points[hoveredSnapshotIndex];
                const pctX = (pt.x / 400) * 100;
                const alignRight = pctX > 65;
                const alignLeft = pctX < 35;

                return (
                  <div 
                    style={{ 
                      left: `${pctX}%`,
                      transform: alignRight ? 'translateX(-85%)' : alignLeft ? 'translateX(-15%)' : 'translateX(-50%)',
                      top: pt.y < 45 ? '38px' : '-52px'
                    }}
                    className="absolute pointer-events-none z-30 bg-[#002d1f] text-white p-2.5 rounded-lg shadow-xl border border-emerald-400/30 text-[10px] min-w-[135px] transition-all"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-emerald-500/30 pb-1">
                      <span className="font-extrabold text-[#b3efd4]">{pt.snapshot.label}</span>
                      {pt.snapshot.isLive ? (
                        <span className="bg-emerald-500/20 text-emerald-300 text-[8px] font-black px-1.5 py-0.2 rounded uppercase">Live</span>
                      ) : (
                        <span className="text-[8px] text-gray-300">Snapshot</span>
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="text-gray-300">Net Worth:</span>
                      <span className="font-black text-white">{formatINR(pt.snapshot.value, true)}</span>
                    </div>
                    {pt.snapshot.assets > 0 && (
                      <div className="flex items-center justify-between text-[9px] text-gray-300 mt-0.5">
                        <span>Assets:</span>
                        <span className="font-bold text-emerald-300">{formatINR(pt.snapshot.assets, true)}</span>
                      </div>
                    )}
                    {pt.snapshot.liabilities > 0 && (
                      <div className="flex items-center justify-between text-[9px] text-gray-300 mt-0.5">
                        <span>Debt:</span>
                        <span className="font-bold text-rose-300">{formatINR(pt.snapshot.liabilities, true)}</span>
                      </div>
                    )}
                    {pt.snapshot.insurance > 0 && (
                      <div className="flex items-center justify-between text-[9px] text-gray-300 mt-0.5">
                        <span>Cover:</span>
                        <span className="font-bold text-[#b3efd4]">{formatINR(pt.snapshot.insurance, true)}</span>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Timeline X-Axis Labels */}
            <div className="flex justify-between items-center text-[9px] text-on-surface-variant font-semibold px-2 mt-1">
              {sparklineData.points.length > 0 && (
                <>
                  <span className="truncate max-w-[80px]">{sparklineData.points[0]?.snapshot.shortLabel}</span>
                  {sparklineData.points.length > 2 && (
                    <span className="truncate max-w-[80px] text-center text-[8px] text-gray-400">
                      {sparklineData.points[Math.floor(sparklineData.points.length / 2)]?.snapshot.shortLabel}
                    </span>
                  )}
                  <span className="truncate max-w-[80px] text-right text-[#1b6b51] font-bold">
                    {sparklineData.points[sparklineData.points.length - 1]?.snapshot.shortLabel}
                  </span>
                </>
              )}
            </div>

            {/* Bottom Assets / Liabilities / Protection Grid */}
            <div className={`grid grid-cols-3 mt-4 pt-3 border-t border-outline-variant transition-all duration-200 ${hoveredSnapshotIndex !== null ? 'bg-[#002d1f]/[0.03] rounded-lg px-2 -mx-2' : ''}`}>
              <div>
                <div className="text-[10px] text-growth-indicator font-bold uppercase tracking-wider mb-0.5 flex items-center gap-1">
                  <span>Assets</span>
                  {hoveredSnapshotIndex !== null && <span className="w-1.5 h-1.5 rounded-full bg-growth-indicator inline-block animate-pulse" />}
                </div>
                <div className="font-numeric-data text-xs sm:text-sm font-bold text-[#191c1a] truncate transition-all">
                  {formatINR(
                    hoveredSnapshotIndex !== null && sparklineData.points[hoveredSnapshotIndex]
                      ? sparklineData.points[hoveredSnapshotIndex].snapshot.assets
                      : metrics.totalAssets,
                    true
                  )}
                </div>
              </div>
              <div className="pl-3 border-l border-outline-variant">
                <div className="text-[10px] text-loss-indicator font-bold uppercase tracking-wider mb-0.5 flex items-center gap-1">
                  <span>Liabilities</span>
                  {hoveredSnapshotIndex !== null && <span className="w-1.5 h-1.5 rounded-full bg-loss-indicator inline-block animate-pulse" />}
                </div>
                <div className="font-numeric-data text-xs sm:text-sm font-bold text-loss-indicator truncate transition-all">
                  {formatINR(
                    hoveredSnapshotIndex !== null && sparklineData.points[hoveredSnapshotIndex]
                      ? sparklineData.points[hoveredSnapshotIndex].snapshot.liabilities
                      : metrics.totalLiabilities,
                    true
                  )}
                </div>
              </div>
              <div className="pl-3 border-l border-outline-variant">
                <div className="text-[10px] text-[#004532] font-bold uppercase tracking-wider mb-0.5 flex items-center gap-1">
                  <span>Protection</span>
                  {hoveredSnapshotIndex !== null && <span className="w-1.5 h-1.5 rounded-full bg-[#004532] inline-block animate-pulse" />}
                </div>
                <div className="font-numeric-data text-xs sm:text-sm font-bold text-[#004532] truncate transition-all">
                  {formatINR(
                    hoveredSnapshotIndex !== null && sparklineData.points[hoveredSnapshotIndex]
                      ? sparklineData.points[hoveredSnapshotIndex].snapshot.insurance
                      : (ins.totalSumAssured || metrics.insurance?.totalSumAssured || 0),
                    true
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 flex justify-between items-center pt-2">
            <button
              type="button"
              onClick={() => {
                if (onNavigateToTab) onNavigateToTab('snapshots');
                else if (onNavigateToSection) onNavigateToSection('snapshots');
              }}
              className="text-[11px] text-on-surface-variant hover:text-primary font-bold flex items-center gap-1 cursor-pointer bg-transparent border-none p-0"
            >
              <span className="material-symbols-outlined text-sm">history</span>
              Manage Snapshots
            </button>

            <button 
              type="button"
              onClick={() => {
                if (onNavigateToTab) {
                  onNavigateToTab('assets');
                } else if (onNavigateToSection) {
                  onNavigateToSection('savings');
                }
              }} 
              className="text-label-md text-primary font-bold flex items-center gap-1 hover:gap-2 transition-all cursor-pointer bg-transparent border-none p-0 text-xs"
            >
              View Assets <span className="material-symbols-outlined text-sm">arrow_forward</span>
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
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = generateInitialsAvatarSvg(member.name, member.relationship);
                            }}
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
                          <div className="text-[9px] text-on-surface-variant flex items-center justify-end gap-1">
                            <span>{member.assets > 0 ? `Assets: ${formatINR(member.assets, true)}` : 'No assets'}</span>
                            {member.liabilities > 0 && (
                              <span className="text-loss-indicator font-semibold">• Debt: {formatINR(member.liabilities, true)}</span>
                            )}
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
            <div className="flex items-center justify-between gap-2 mb-6">
              <div className="flex items-center gap-2">
                <span className="font-label-sm text-on-surface-variant uppercase">3. Liabilities Overview</span>
                <span className="material-symbols-outlined text-sm text-outline cursor-help" title="Outstanding active loans and debt breakdown">info</span>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold flex items-center gap-1 ${
                loans.total > 0 ? 'bg-rose-50 text-[#ba1a1a] border border-rose-200' : 'bg-emerald-50 text-[#004532] border border-emerald-200'
              }`}>
                <span className="material-symbols-outlined text-[13px]">{loans.total > 0 ? 'credit_card' : 'verified'}</span>
                {loans.activeCount} Active {loans.activeCount === 1 ? 'Loan' : 'Loans'}
              </span>
            </div>
            <div className="liabilities-chart-container flex gap-6 items-center">
              <div className="relative w-36 h-36 shrink-0">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" fill="transparent" r="40" stroke="#e1e3e0" strokeWidth="12" />
                  {loans.total > 0 && loanSegments.map((seg) => (
                    <circle
                      key={seg.type}
                      cx="50"
                      cy="50"
                      fill="transparent"
                      r="40"
                      stroke={seg.palette.stroke}
                      strokeDasharray={`${seg.dashLength} 251.3`}
                      strokeDashoffset={seg.offset}
                      strokeWidth="12"
                      className="transition-all duration-500"
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-bold text-sm text-center px-1 truncate max-w-full font-numeric-data">
                    {formatINR(loans.total, true)}
                  </span>
                  <span className="text-[10px] text-on-surface-variant font-bold uppercase">Total Debt</span>
                </div>
              </div>
              <div className="flex-grow space-y-3 min-w-0">
                <div>
                  <div className="font-numeric-data text-numeric-data truncate font-bold text-base text-[#191c1a]">
                    {formatINR(loans.total, true)}
                  </div>
                </div>
                {loanSegments.length > 0 ? (
                  <div className="space-y-2 max-h-36 overflow-y-auto custom-scroll pr-1">
                    {loanSegments.map((seg) => (
                      <div key={seg.type} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 shrink-0 min-w-0">
                          <div className={`w-2.5 h-2.5 rounded-sm ${seg.palette.bg} shrink-0`} />
                          <span className="text-[11px] font-bold truncate max-w-[100px]" title={seg.type}>
                            {seg.type}
                          </span>
                        </div>
                        <span className="text-[11px] text-right truncate font-numeric-data font-semibold">
                          {formatINR(seg.amount, true)}{' '}
                          <span className="text-on-surface-variant text-[10px] font-normal">
                            ({Math.round(seg.percent)}%)
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-2">
                    <div className="flex items-center gap-1.5 text-growth-indicator font-bold text-xs">
                      <span className="material-symbols-outlined text-base">verified</span>
                      <span>Zero Active Debt</span>
                    </div>
                    <p className="text-[11px] text-on-surface-variant mt-1 m-0 leading-relaxed">
                      No active loan liabilities recorded in portfolio.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="mt-6 pt-3 border-t border-outline-variant flex justify-between items-center">
            <span className="text-[11px] text-on-surface-variant font-medium">
              {loans.activeCount > 0 ? `${loans.activeCount} Active ${loans.activeCount === 1 ? 'Liability' : 'Liabilities'}` : 'Debt Free'}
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
                    <span className="material-symbols-outlined text-secondary text-xs" title={`Recommended minimum ${formatINR(1500000, true)}+`}>warning</span>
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
            <div className="flex justify-between items-center mb-5">
              <div className="flex items-center gap-2">
                <span className="font-label-sm text-on-surface-variant uppercase">5. Retirement Overview</span>
                <span className="material-symbols-outlined text-sm text-outline cursor-help" title="Retirement readiness projection derived from your shared Retirement Intelligence model">info</span>
              </div>
              <span className={`px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                ret.status === 'SURPLUS' || ret.status === 'ON TRACK' || ret.status === 'ON_TRACK'
                  ? 'bg-[#e1f0da] text-[#1b6b51] border border-[#1b6b51]/20'
                  : ret.status === 'NEEDS_SETUP' || ret.status === 'NEEDS SETUP'
                  ? 'bg-amber-50 text-amber-900 border border-amber-300'
                  : ret.status === 'MODERATE'
                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}>
                {ret.status === 'NEEDS_SETUP' ? 'NEEDS SETUP' : ret.status === 'ON_TRACK' ? 'ON TRACK' : ret.status}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              {/* Left Column: Live Corpus & Cashflows */}
              <div className="space-y-3.5">
                <div>
                  <div className="text-[10px] text-on-surface-variant font-bold uppercase tracking-wider mb-0.5">
                    Peak Corpus at Age {ret.retirementAge || 58}
                  </div>
                  <div className="font-display-lg text-2xl sm:text-3xl font-black text-primary tracking-tight">
                    {formatINR(ret.corpusAtRetirement || 0, true)}
                  </div>
                  <div className="text-[10px] text-on-surface-variant flex items-center gap-1.5 mt-0.5">
                    <span>Target Required: <strong className="text-on-surface font-extrabold">{ret.requiredCorpus && ret.requiredCorpus > 0 ? formatINR(ret.requiredCorpus, true) : 'Add expense data to see your target corpus'}</strong></span>
                    <span>•</span>
                    <span>Live Corpus: <strong className="text-[#1b6b51] font-extrabold">{formatINR(ret.currentCorpus || 0, true)}</strong></span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1 border-t border-outline-variant/40">
                  <div>
                    <div className="text-[9px] text-on-surface-variant font-bold uppercase">Monthly Inflow (Today)</div>
                    <div className="font-bold text-xs text-on-surface mt-0.5">{formatINR(ret.monthlyIncomeToday || 0, true)} / mo</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-on-surface-variant font-bold uppercase">Expense at Ret. (Age {ret.retirementAge || 58})</div>
                    <div className="font-bold text-xs text-[#ba1a1a] mt-0.5">{formatINR(ret.monthlyExpenseAtRetirement || 0, true)} / mo</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1 border-t border-outline-variant/40">
                  <div>
                    <div className="text-[9px] text-on-surface-variant font-bold uppercase">Safe Monthly Pension</div>
                    <div className="font-bold text-xs text-[#1b6b51] mt-0.5">{formatINR(ret.safeWithdrawalIncome || 0, true)} / mo</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-on-surface-variant font-bold uppercase">Corpus at Age {ret.lifeExpectancy || 95}</div>
                    <div className="font-bold text-xs text-on-surface mt-0.5">{formatINR(ret.corpusAtLifeExpectancy || 0, true)}</div>
                  </div>
                </div>

                {/* Plan Settings Badges */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="px-2 py-0.5 bg-[#f1f4f0] text-[#002d1f] rounded-md text-[9px] font-extrabold border border-[#bec9c2]/50">
                    Age {ret.currentAge} → {ret.retirementAge || 58}y
                  </span>
                  <span className="px-2 py-0.5 bg-[#f1f4f0] text-[#002d1f] rounded-md text-[9px] font-extrabold border border-[#bec9c2]/50">
                    Life: {ret.lifeExpectancy || 95}y
                  </span>
                  <span className="px-2 py-0.5 bg-[#f8faf6] text-on-surface-variant rounded-md text-[9px] font-bold border border-outline-variant/50">
                    Pre: {Math.round((ret.preRetirementRate || 0.11) * 100)}%
                  </span>
                  <span className="px-2 py-0.5 bg-[#f8faf6] text-on-surface-variant rounded-md text-[9px] font-bold border border-outline-variant/50">
                    Post: {Math.round((ret.postRetirementRate || 0.07) * 100)}%
                  </span>
                  <span className="px-2 py-0.5 bg-[#f8faf6] text-on-surface-variant rounded-md text-[9px] font-bold border border-outline-variant/50">
                    Inf: {Math.round((ret.inflationRate || 0.06) * 100)}%
                  </span>
                  <span className="px-2 py-0.5 bg-[#f8faf6] text-on-surface-variant rounded-md text-[9px] font-bold border border-outline-variant/50">
                    SWR: {Math.round((ret.safeWithdrawalRate || 0.04) * 100)}%
                  </span>
                </div>
              </div>

              {/* Right Column: Circular Readiness Gauge & Health Score */}
              <div className="flex flex-col items-center justify-center pl-0 md:pl-3 border-t md:border-t-0 md:border-l border-outline-variant/50 pt-4 md:pt-0">
                <div className="relative w-28 h-28">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" fill="transparent" r="38" stroke="#e1e3e0" strokeWidth="8"></circle>
                    <circle 
                      cx="50" 
                      cy="50" 
                      fill="transparent" 
                      r="38" 
                      stroke={ret.status === 'SURPLUS' || ret.status === 'ON TRACK' || ret.status === 'ON_TRACK' ? '#1b6b51' : ret.status === 'MODERATE' ? '#d97706' : '#ba1a1a'} 
                      strokeDasharray={`${((ret.successProbability || 0) / 100) * 238.76} 238.76`} 
                      strokeWidth="8"
                      strokeLinecap="round"
                    ></circle>
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-black text-primary">{ret.successProbability || 0}%</span>
                    <span className="text-[9px] text-on-surface-variant font-bold uppercase tracking-wider">Ready</span>
                  </div>
                </div>

                <div className="mt-2.5 text-center space-y-0.5">
                  <div className="text-[9px] font-bold uppercase tracking-widest text-on-surface-variant">
                    Readiness Probability
                  </div>
                  <div className={`font-black text-xs ${
                    ret.status === 'SURPLUS' || ret.status === 'ON TRACK' || ret.status === 'ON_TRACK' ? 'text-[#1b6b51]' : ret.status === 'MODERATE' ? 'text-amber-800' : 'text-rose-800'
                  }`}>
                    {ret.status === 'ON_TRACK' ? 'ON TRACK' : ret.status}
                  </div>
                  <div className="text-[10px] text-on-surface-variant font-medium pt-0.5">
                    Health Score: <strong className="text-on-surface font-extrabold">{(typeof ret.healthScore === 'object' ? ret.healthScore?.score : ret.healthScore) || 0} / 100</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-outline-variant flex justify-between items-center">
            <span className="text-[11px] text-on-surface-variant font-medium">
              Target Age {ret.retirementAge || 58} Plan ({Math.max(0, (ret.retirementAge || 58) - (ret.currentAge || 35))} Yrs to Horizon)
            </span>
            <button 
              type="button"
              onClick={() => onNavigateToSection?.('retirement')} 
              className="text-xs text-primary font-bold flex items-center gap-1 hover:gap-2 transition-all cursor-pointer bg-transparent border-none p-0"
            >
              Open Retirement Engine <span className="material-symbols-outlined text-sm">arrow_forward</span>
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

            <div className="liabilities-chart-container flex gap-4 items-center">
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
                  <span className="text-right truncate font-semibold">{equityPct}% <span className="text-on-surface-variant">({formatINR(alloc.breakdown?.equity?.value || 0, true)})</span></span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#78b299] shrink-0"></div>
                    <span className="font-bold">Debt</span>
                  </div>
                  <span className="text-right truncate font-semibold">{debtPct}% <span className="text-on-surface-variant">({formatINR(alloc.breakdown?.debt?.value || 0, true)})</span></span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#e2c466] shrink-0"></div>
                    <span className="font-bold">Gold</span>
                  </div>
                  <span className="text-right truncate font-semibold">{goldPct}% <span className="text-on-surface-variant">({formatINR(alloc.breakdown?.gold?.value || 0, true)})</span></span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#1b6b51] shrink-0"></div>
                    <span className="font-bold">Real Estate</span>
                  </div>
                  <span className="text-right truncate font-semibold">{rePct}% <span className="text-on-surface-variant">({formatINR(alloc.breakdown?.realEstate?.value || 0, true)})</span></span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#bec9c2] shrink-0"></div>
                    <span className="font-bold">Others / Cash</span>
                  </div>
                  <span className="text-right truncate font-semibold">{othersPct}% <span className="text-on-surface-variant">({formatINR(alloc.breakdown?.others?.value || 0, true)})</span></span>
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
