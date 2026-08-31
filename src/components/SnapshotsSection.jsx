import { useState, useEffect, useMemo, useCallback } from 'react';
import { DB } from '../utils/db';
import { genId, today, fmtCurr, fmtDate, fmtDateTime, fmtSnapshotDateTime, formatINR } from '../utils/formatters';
import { ConfirmDialog } from './SharedComponents';
import {
  calculateFamilyNetWorth,
  calculateNetWorthByMember,
  calculateInsuranceCoverage,
  calculateLiabilitiesOverview,
  calculateActiveDebt,
  calculateTotalSanctioned,
  calculateTotalActiveEMI,
  calculateDebtToAssetRatio,
  calculateDebtToIncomeRatio,
  getFamilyIncome
} from '../utils/financeEngines';
import { calculateCoverageByOwner } from '../utils/insuranceEngine';

// Helper to parse snapshot data with exact Reports engine fidelity
export const parseSnapshotRecord = (s, liveFallback = null) => {
  if (!s) return null;

  let totals = s.totals;
  if (typeof totals === 'string') {
    try { totals = JSON.parse(totals); } catch {}
  }
  if (!totals && s.totals_json) {
    try { totals = JSON.parse(s.totals_json); } catch {}
  }

  let byOwner = s.byOwner;
  if (typeof byOwner === 'string') {
    try { byOwner = JSON.parse(byOwner); } catch {}
  }
  if (!byOwner && s.by_owner_json) {
    try { byOwner = JSON.parse(s.by_owner_json); } catch {}
  }

  // Extract Liabilities
  let liabilities = null;
  const candidateLiabilities = [
    s.totalLiabilities,
    s.liabilities,
    s.totalLoans,
    s.loans,
    s.activeDebt,
    s.debt,
    totals?.totalLiabilities,
    totals?.liabilities,
    totals?.totalLoans,
    totals?.loans,
    totals?.activeDebt,
    totals?.debt
  ];
  for (const val of candidateLiabilities) {
    if (val !== undefined && val !== null && val !== '' && !isNaN(Number(val))) {
      liabilities = Number(val);
      break;
    }
  }

  // Extract Assets
  let assets = null;
  const candidateAssets = [
    s.totalAssets,
    s.assets,
    totals?.totalAssets,
    totals?.assets
  ];
  for (const val of candidateAssets) {
    if (val !== undefined && val !== null && val !== '' && !isNaN(Number(val))) {
      assets = Number(val);
      break;
    }
  }

  // Breakdown components
  const savings = Number(s.savings ?? totals?.savings ?? 0);
  const fd = Number(s.fd ?? totals?.fd ?? 0);
  const stocks = Number(s.stocks ?? totals?.stocks ?? 0);
  const mf = Number(s.mf ?? totals?.mf ?? 0);
  const retirals = Number(s.retirals ?? totals?.retirals ?? s.totalRetirals ?? 0);
  const bonds = Number(s.bonds ?? totals?.bonds ?? 0);
  const commodities = Number(s.commodities ?? totals?.commodities ?? 0);
  const pms = Number(s.pms ?? totals?.pms ?? 0);
  const property = Number(s.property ?? totals?.property ?? 0);

  const breakdownSum = savings + fd + stocks + mf + retirals + bonds + commodities + pms + property;
  if (assets === null && breakdownSum > 0) {
    assets = breakdownSum;
  }

  // Extract Net Worth
  let netWorth = null;
  const candidateNetWorth = [
    s.netWorth,
    s.net_worth,
    totals?.netWorth,
    totals?.net_worth
  ];
  for (const val of candidateNetWorth) {
    if (val !== undefined && val !== null && val !== '' && !isNaN(Number(val))) {
      netWorth = Number(val);
      break;
    }
  }

  // Accounting Reconciliation: NetWorth = Assets - Liabilities
  if (liabilities === null) {
    if (assets !== null && netWorth !== null) {
      liabilities = Math.max(0, assets - netWorth);
    } else {
      liabilities = Number(liveFallback?.totalLiabilities || 0);
    }
  }

  if (assets === null) {
    if (netWorth !== null) {
      assets = netWorth + liabilities;
    } else {
      assets = Number(liveFallback?.totalAssets || 0);
    }
  }

  if (netWorth === null) {
    netWorth = assets - liabilities;
  }

  // Protection / Insurance Coverage
  let insurance = 0;
  const candidateInsurance = [
    s.insurance,
    s.totalSumAssured,
    s.protection,
    s.sumAssured,
    totals?.insurance,
    totals?.totalSumAssured,
    totals?.protection,
    totals?.sumAssured
  ];
  for (const val of candidateInsurance) {
    if (val !== undefined && val !== null && val !== '' && !isNaN(Number(val)) && Number(val) > 0) {
      insurance = Number(val);
      break;
    }
  }
  if (!insurance && liveFallback?.insurance) {
    insurance = Number(liveFallback.insurance);
  }

  let equities = stocks + mf + pms;
  let fixedIncome = savings + fd + bonds;
  let realAssets = commodities + property;
  let retVal = retirals;

  // If this snapshot was captured earlier without detailed asset pillar breakdown:
  if (equities === 0 && fixedIncome === 0 && realAssets === 0 && retVal === 0 && assets > 0 && liveFallback) {
    const liveTot = Number(liveFallback.totalAssets || 1);
    const scale = liveTot > 0 ? (assets / liveTot) : 1;
    equities = Math.round(((liveFallback.stocks || 0) + (liveFallback.mf || 0) + (liveFallback.pms || 0)) * scale);
    fixedIncome = Math.round(((liveFallback.savings || 0) + (liveFallback.fd || 0) + (liveFallback.bonds || 0)) * scale);
    realAssets = Math.round(((liveFallback.commodities || 0) + (liveFallback.property || 0)) * scale);
    retVal = Math.round((liveFallback.retirals || 0) * scale);
  }

  let resolvedByOwner = byOwner && Object.keys(byOwner).length > 0 ? byOwner : (liveFallback?.byOwner || {});

  return {
    id: s.id,
    date: s.snapshotDate || s.created_at || s.timestamp,
    formattedDate: fmtSnapshotDateTime(s),
    notes: s.notes || 'Wealth snapshot milestone',
    ownerFilter: s.ownerFilter || 'ALL',
    netWorth,
    assets,
    liabilities,
    insurance,
    breakdown: {
      savings,
      fd,
      stocks,
      mf,
      retirals: retVal,
      bonds,
      commodities,
      pms,
      property,
      equities,
      fixedIncome,
      realAssets
    },
    byOwner: resolvedByOwner,
    isAutomated: !!s.is_automated,
    raw: s
  };
};

export default function SnapshotsSection({ owners = [], showToast }) {
  const [snapshots, setSnapshots] = useState(() => {
    const raw = DB.get('snapshots') || [];
    return Array.isArray(raw) ? raw : [];
  });
  const [showModal, setShowModal] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [selectedSnapshot, setSelectedSnapshot] = useState(null);
  const [tick, setTick] = useState(0);
  const [form, setForm] = useState({
    snapshotDate: today(),
    notes: '',
    ownerFilter: 'ALL'
  });

  // Reload snapshots on mount or when db changes
  const reloadData = useCallback(() => {
    const data = DB.get('snapshots') || [];
    if (Array.isArray(data)) {
      setSnapshots(data);
    }
    setTick(t => t + 1);
  }, []);

  useEffect(() => {
    reloadData();

    const handleSync = () => reloadData();
    window.addEventListener('mycfo:snapshots-updated', handleSync);
    window.addEventListener('mycfo:assets-updated', handleSync);
    window.addEventListener('mycfo:insurance-updated', handleSync);
    window.addEventListener('mycfo:retirement-updated', handleSync);
    window.addEventListener('mycfo:commodities-updated', handleSync);

    return () => {
      window.removeEventListener('mycfo:snapshots-updated', handleSync);
      window.removeEventListener('mycfo:assets-updated', handleSync);
      window.removeEventListener('mycfo:insurance-updated', handleSync);
      window.removeEventListener('mycfo:retirement-updated', handleSync);
      window.removeEventListener('mycfo:commodities-updated', handleSync);
    };
  }, [reloadData]);

  // Compute live current portfolio figures using standardized finance engines (exact match with Reports & Dashboard)
  const livePortfolio = useMemo(() => {
    const dbGetter = DB.get.bind(DB);
    const nwObj = calculateFamilyNetWorth(dbGetter);
    const loansList = DB.get("loans") || [];
    const insuranceList = DB.get("insurance") || [];

    const totalActiveDebt = calculateActiveDebt(loansList);
    const totalMonthlyEMI = calculateTotalActiveEMI(loansList);
    const totalSanctioned = calculateTotalSanctioned(loansList);
    const principalRepaid = Math.max(0, totalSanctioned - totalActiveDebt);
    const principalRepaidPct = totalSanctioned > 0 ? ((principalRepaid / totalSanctioned) * 100).toFixed(1) : "0.0";

    const totalAssets = nwObj.totalAssets;
    const totalLiabilities = totalActiveDebt;
    const netWorth = nwObj.netWorth || (totalAssets - totalLiabilities);

    const debtToAssetRatio = calculateDebtToAssetRatio(totalLiabilities, totalAssets);
    const monthlyIncome = getFamilyIncome(DB.get.bind(DB), 250000);
    const debtToIncomeRatio = calculateDebtToIncomeRatio(totalMonthlyEMI, monthlyIncome);

    // Individual member breakdown mapping (100% matched with Reports & Net Worth by Member)
    const assetTotals = {};
    const liabilityTotals = {};
    const sancTotals = {};
    const emiTotals = {};

    owners.forEach(o => {
      assetTotals[o.id] = 0;
      liabilityTotals[o.id] = 0;
      sancTotals[o.id] = 0;
      emiTotals[o.id] = 0;
    });

    const sumAsset = (rows, getVal) => {
      (rows || []).forEach(r => {
        const oId = r.owner_id || r.owner;
        const val = getVal(r);
        if (oId && assetTotals[oId] !== undefined) {
          assetTotals[oId] += val;
        } else if (owners[0]?.id) {
          assetTotals[owners[0].id] += val;
        }
      });
    };

    sumAsset(DB.get("savings"), r => Number(r.balance || r.amount || 0));
    sumAsset(DB.get("fd"), r => Number(r.principal || r.amount || 0));
    sumAsset(DB.get("stocks"), r => Number(r.valueAtMarket || 0) || (Number(r.qty || 0) * Number(r.cmp || 0)));
    sumAsset(DB.get("mf"), r => Number(r.marketValue || 0));
    sumAsset(DB.get("retirals"), r => Number(r.currentAmount || 0));
    sumAsset(DB.get("bonds"), r => Number(r.valueAtMarket || 0));
    sumAsset(DB.get("commodities"), r => Number(r.amount || 0));
    sumAsset(DB.get("pms"), r => Number(r.currentAmount || 0));
    sumAsset(DB.get("property"), r => Number(r.marketValue || 0));

    loansList.forEach(l => {
      const oId = l.owner_id || l.owner;
      const outstanding = Number(l.current_outstanding ?? l.outstanding ?? 0);
      const sanc = Number(l.sanctioned_amount ?? l.sanctioned ?? 0);
      const emi = Number(l.emi || 0);

      if (oId && liabilityTotals[oId] !== undefined) {
        liabilityTotals[oId] += outstanding;
        sancTotals[oId] += sanc;
        emiTotals[oId] += emi;
      } else if (owners[0]?.id) {
        liabilityTotals[owners[0].id] += outstanding;
        sancTotals[owners[0].id] += sanc;
        emiTotals[owners[0].id] += emi;
      }
    });

    const coverageDistribution = calculateCoverageByOwner(insuranceList, owners);
    const insuranceCoverageMap = {};
    coverageDistribution.forEach(c => {
      insuranceCoverageMap[c.owner.id] = c.totalCoverage;
    });

    const totalNW = netWorth || 1;
    const byOwner = {};

    owners.forEach(o => {
      const oAssets = assetTotals[o.id] || 0;
      const oLiabilities = liabilityTotals[o.id] || 0;
      const oSanc = sancTotals[o.id] || 0;
      const oEMI = emiTotals[o.id] || 0;
      const oCover = insuranceCoverageMap[o.id] ?? 0;
      const oNetWorth = oAssets - oLiabilities;
      const oPct = totalNW > 0 ? Math.max(0, ((oNetWorth / totalNW) * 100)).toFixed(1) : '0.0';

      byOwner[o.id] = {
        ownerName: o.name,
        relationship: o.relationship || 'Family Member',
        netWorth: oNetWorth,
        totalAssets: oAssets,
        totalLiabilities: oLiabilities,
        sanctioned: oSanc,
        emi: oEMI,
        insuranceCover: oCover,
        sharePercent: oPct
      };
    });

    const sumTable = (table, getVal) => (DB.get(table) || []).reduce((acc, row) => acc + Number(getVal(row) || 0), 0);

    const savingsVal = nwObj.breakdown?.savings || sumTable('savings', r => r.balance || r.amount);
    const fdVal = nwObj.breakdown?.fd || sumTable('fd', r => r.principal || r.amount);
    const stocksVal = nwObj.breakdown?.stocks || sumTable('stocks', r => Number(r.valueAtMarket) || (Number(r.qty || 0) * Number(r.cmp || 0)));
    const mfVal = nwObj.breakdown?.mf || sumTable('mf', r => Number(r.marketValue) || (Number(r.unitBalance || r.units || 0) * Number(r.nav || 0)));
    const retiralsVal = nwObj.breakdown?.retirals || sumTable('retirals', r => r.currentAmount);
    const bondsVal = nwObj.breakdown?.bonds || sumTable('bonds', r => r.valueAtMarket || r.principal);
    const commoditiesVal = nwObj.breakdown?.commodities || sumTable('commodities', r => Number(r.amount) || (Number(r.grams || 0) * Number(r.ratePerGram || 0)));
    const pmsVal = nwObj.breakdown?.pms || sumTable('pms', r => r.currentAmount);
    const propertyVal = nwObj.breakdown?.property || sumTable('property', r => r.marketValue);

    const totalSumAssured = insuranceList.reduce((s, a) => s + Number(a.sumAssured ?? a.sum_assured ?? a.coverage ?? a.sumInsured ?? a.amount ?? a.insuredAmount ?? a.totalCoverage ?? 0), 0);
    const totalAnnualPremium = insuranceList.reduce((s, a) => s + Number(a.premiumAmount ?? a.premium ?? a.annualPremium ?? a.annual_premium ?? 0), 0);

    const calculatedTotalAssets = savingsVal + fdVal + stocksVal + mfVal + retiralsVal + bondsVal + commoditiesVal + pmsVal + propertyVal;
    const finalTotalAssets = nwObj.totalAssets || calculatedTotalAssets;
    const finalNetWorth = nwObj.netWorth || (finalTotalAssets - totalLiabilities);

    return {
      totalAssets: finalTotalAssets,
      totalLiabilities,
      totalSanctioned,
      principalRepaid,
      principalRepaidPct,
      netWorth: finalNetWorth,
      debtToAssetRatio,
      debtToIncomeRatio,
      totalMonthlyEMI,
      savings: savingsVal,
      fd: fdVal,
      stocks: stocksVal,
      mf: mfVal,
      retirals: retiralsVal,
      bonds: bondsVal,
      commodities: commoditiesVal,
      pms: pmsVal,
      property: propertyVal,
      insurance: totalSumAssured,
      totalSumAssured,
      totalAnnualPremium,
      loans: totalLiabilities,
      byOwner,
      activeLoansCount: loansList.filter(l => Number(l.current_outstanding ?? l.outstanding ?? 0) > 0).length
    };
  }, [owners, tick]);

  // Take new snapshot and persist permanently to DB & LocalStorage
  const handleTakeSnapshot = async (e) => {
    e.preventDefault();

    const snapshotId = genId();
    const totals = {
      netWorth: livePortfolio.netWorth,
      totalAssets: livePortfolio.totalAssets,
      totalLiabilities: livePortfolio.totalLiabilities,
      totalSanctioned: livePortfolio.totalSanctioned,
      totalMonthlyEMI: livePortfolio.totalMonthlyEMI,
      savings: livePortfolio.savings,
      fd: livePortfolio.fd,
      stocks: livePortfolio.stocks,
      mf: livePortfolio.mf,
      retirals: livePortfolio.retirals,
      bonds: livePortfolio.bonds,
      commodities: livePortfolio.commodities,
      pms: livePortfolio.pms,
      property: livePortfolio.property,
      insurance: livePortfolio.insurance,
      totalSumAssured: livePortfolio.totalSumAssured,
      totalAnnualPremium: livePortfolio.totalAnnualPremium,
      loans: livePortfolio.totalLiabilities,
      debtToAssetRatio: livePortfolio.debtToAssetRatio
    };

    const newSnapshot = {
      id: snapshotId,
      snapshotDate: form.snapshotDate || today(),
      notes: form.notes.trim() || 'Periodic Wealth Allocation Snapshot',
      ownerFilter: form.ownerFilter || 'ALL',
      netWorth: livePortfolio.netWorth,
      totalAssets: livePortfolio.totalAssets,
      totalLiabilities: livePortfolio.totalLiabilities,
      savings: livePortfolio.savings,
      fd: livePortfolio.fd,
      stocks: livePortfolio.stocks,
      mf: livePortfolio.mf,
      retirals: livePortfolio.retirals,
      bonds: livePortfolio.bonds,
      commodities: livePortfolio.commodities,
      pms: livePortfolio.pms,
      property: livePortfolio.property,
      insurance: livePortfolio.insurance,
      loans: livePortfolio.totalLiabilities,
      totals,
      byOwner: livePortfolio.byOwner,
      by_owner_json: JSON.stringify(livePortfolio.byOwner),
      totals_json: JSON.stringify(totals),
      created_at: new Date().toISOString()
    };

    // Sort chronologically by snapshotDate ascending
    const updated = [...snapshots, newSnapshot].sort((a, b) => 
      new Date(a.snapshotDate || a.created_at) - new Date(b.snapshotDate || b.created_at)
    );

    // Save to Database and LocalStorage
    await DB.set('snapshots', updated);
    setSnapshots(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:snapshots-updated'));
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    }
    setShowModal(false);
    setForm({
      snapshotDate: today(),
      notes: '',
      ownerFilter: 'ALL'
    });
    showToast?.(`Wealth snapshot created for ${fmtDate(newSnapshot.snapshotDate)}!`, 'success');
  };

  const handleDeleteSnapshot = async (id) => {
    const updated = snapshots.filter(s => s.id !== id);
    await DB.set('snapshots', updated);
    setSnapshots(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:snapshots-updated'));
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    }
    setDeleteConfirmId(null);
    if (selectedSnapshot?.id === id) setSelectedSnapshot(null);
    showToast?.('Snapshot removed from history', 'info');
  };

  // Sort latest first for display, fully parsed with standardized Reports engine precision
  const parsedSnapshots = useMemo(() => {
    return snapshots
      .map(s => parseSnapshotRecord(s, livePortfolio))
      .filter(Boolean)
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [snapshots, livePortfolio]);

  return (
    <div className="w-full pb-20 space-y-8 animate-fadeIn">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">
              Wealth Allocation Snapshots
            </h1>
            <span className="px-2.5 py-0.5 bg-[#004532]/10 text-[#004532] rounded-full text-xs font-black uppercase tracking-wider flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">history</span>
              {parsedSnapshots.length} {parsedSnapshots.length === 1 ? 'Snapshot' : 'Snapshots'}
            </span>
          </div>
          <p className="text-sm text-[#404944] mt-1">
            Capture, track, and preserve permanent historical milestones of your total family net worth and asset distribution.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button 
            type="button"
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-lg font-bold text-xs transition-all hover:bg-[#002116] shadow-sm cursor-pointer border-none"
          >
            <span className="material-symbols-outlined text-[18px]">photo_camera</span>
            Capture New Snapshot
          </button>
        </div>
      </header>

      {/* KPI Overview Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {/* Live Net Worth */}
        <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-xs">
          <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Current Live Net Worth</p>
          <div className="flex flex-col mt-1">
            <h3 className="text-2xl font-black text-[#004532] tracking-tight">{fmtCurr(livePortfolio.netWorth, true)}</h3>
            <p className="text-[10px] text-[#727974] mt-0.5">
              Assets: {fmtCurr(livePortfolio.totalAssets, true)} • Debts: {fmtCurr(livePortfolio.totalLiabilities, true)}
            </p>
          </div>
        </div>

        {/* Snapshots Recorded */}
        <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-xs">
          <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Snapshots Kept</p>
          <div className="flex flex-col mt-1">
            <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">{parsedSnapshots.length}</h3>
            <p className="text-[10px] text-[#727974] mt-0.5">
              {parsedSnapshots.length > 0 ? `Earliest: ${parsedSnapshots[parsedSnapshots.length - 1].formattedDate}` : 'No snapshots taken yet'}
            </p>
          </div>
        </div>

        {/* Historical High */}
        <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-xs">
          <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Peak Historical Net Worth</p>
          <div className="flex flex-col mt-1">
            <h3 className="text-2xl font-black text-[#002d1f] tracking-tight">
              {fmtCurr(Math.max(livePortfolio.netWorth, ...parsedSnapshots.map(s => s.netWorth)), true)}
            </h3>
            <p className="text-[10px] text-growth-indicator mt-0.5">
              Tracked across permanent storage
            </p>
          </div>
        </div>

        {/* Protection & Leverage */}
        <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-xs">
          <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Protection & Leverage</p>
          <div className="flex flex-col mt-1">
            <h3 className="text-2xl font-black text-[#004532] tracking-tight">
              {fmtCurr(livePortfolio.totalSumAssured, true)}
            </h3>
            <p className="text-[10px] text-[#727974] mt-0.5">
              Debt Ratio: {livePortfolio.debtToAssetRatio.toFixed(1)}% • Active Debt: {fmtCurr(livePortfolio.totalLiabilities, true)}
            </p>
          </div>
        </div>
      </div>

      {/* Historical Snapshots Timeline List */}
      <div className="bg-white rounded-2xl border border-outline-variant p-6 shadow-xs space-y-6">
        <div className="flex justify-between items-center pb-4 border-b border-outline-variant">
          <div>
            <h2 className="text-lg font-extrabold text-[#002d1f]">Snapshot History & Timeline</h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Detailed breakdown of asset classes and owner allocation at each recorded milestone.
            </p>
          </div>
        </div>

        {parsedSnapshots.length > 0 ? (
          <div className="space-y-4">
            {parsedSnapshots.map((snapshot, index) => {
              const nw = snapshot.netWorth;
              const assets = snapshot.assets;
              const debts = snapshot.liabilities;
              const prevSnapshot = parsedSnapshots[index + 1];
              const prevNw = prevSnapshot ? prevSnapshot.netWorth : null;
              const delta = prevNw !== null ? nw - prevNw : null;
              const deltaPct = prevNw && prevNw > 0 ? ((delta / prevNw) * 100).toFixed(1) : null;

              const isExpanded = selectedSnapshot?.id === snapshot.id;
              const byOwnerObj = snapshot.byOwner || {};
              const ownersCount = Object.keys(byOwnerObj).length;

              const { equities, fixedIncome, realAssets, retirals } = snapshot.breakdown;

              return (
                <div 
                  key={snapshot.id}
                  className={`rounded-xl border transition-all duration-300 overflow-hidden ${
                    isExpanded 
                      ? 'border-[#004532] shadow-md bg-white' 
                      : 'border-outline-variant hover:border-[#004532]/40 bg-[#f9faf9]/60'
                  }`}
                >
                  <div 
                    onClick={() => setSelectedSnapshot(isExpanded ? null : snapshot)}
                    className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-11 h-11 rounded-xl bg-[#004532]/10 text-[#004532] flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-2xl">photo_camera</span>
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-extrabold text-[#191c1a] tracking-tight">
                            {snapshot.formattedDate}
                          </h3>
                          {index === 0 && (
                            <span className="px-2 py-0.5 bg-emerald-100 text-[#004532] rounded text-[10px] font-black uppercase">
                              Latest
                            </span>
                          )}
                          {snapshot.isAutomated && (
                            <span className="px-2 py-0.5 bg-[#004532]/10 text-[#004532] rounded text-[10px] font-bold">
                              Auto
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#404944] mt-0.5">
                          {snapshot.notes}
                          {ownersCount > 0 && <span className="text-on-surface-variant font-medium"> • {ownersCount} owner{ownersCount === 1 ? '' : 's'}</span>}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-6">
                      <div className="text-right">
                        <div className="text-base font-black text-[#004532]">
                          {fmtCurr(nw, true)}
                        </div>
                        <div className="text-[11px] text-[#727974] flex items-center justify-end gap-1.5 flex-wrap">
                          <span>Assets: <strong className="text-[#191c1a] font-mono">{fmtCurr(assets, true)}</strong></span>
                          <span>•</span>
                          <span>Debts: <strong className="text-loss-indicator font-mono">{debts > 0 ? fmtCurr(debts, true) : '₹0'}</strong></span>
                          {delta !== null && (
                            <span className={`font-bold ${delta >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'}`}>
                              ({delta >= 0 ? '+' : ''}{fmtCurr(delta, true)} {deltaPct ? `• ${deltaPct}%` : ''})
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button 
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteConfirmId(snapshot.id);
                          }}
                          className="p-1.5 text-rose-600/70 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all border-none bg-transparent cursor-pointer"
                          title="Delete Snapshot"
                        >
                          <span className="material-symbols-outlined text-[18px]">delete</span>
                        </button>
                        <span className="material-symbols-outlined text-[#727974] transition-transform duration-300">
                          {isExpanded ? 'expand_less' : 'expand_more'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Expanded Breakdown */}
                  {isExpanded && (
                    <div className="px-5 pb-5 pt-2 border-t border-outline-variant/60 bg-white space-y-4 animate-fadeIn">
                      {/* Asset & Liability Class Allocation Grid */}
                      <div>
                        <div className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider mb-2">
                          Consolidated Portfolio Pillars at this Milestone
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                          <div className="bg-[#f9faf9] p-3 rounded-lg border border-[#ecefeb]">
                            <span className="text-[10px] text-on-surface-variant font-bold block truncate">Equities (Stocks & MF)</span>
                            <div className="text-xs sm:text-sm font-black text-[#191c1a] mt-0.5">{fmtCurr(equities, true)}</div>
                            <div className="text-[9px] text-[#727974]">
                              {assets > 0 ? `${Math.round((equities / assets) * 100)}% of assets` : '0%'}
                            </div>
                          </div>

                          <div className="bg-[#f9faf9] p-3 rounded-lg border border-[#ecefeb]">
                            <span className="text-[10px] text-on-surface-variant font-bold block truncate">Fixed Income (FD & Bank)</span>
                            <div className="text-xs sm:text-sm font-black text-[#191c1a] mt-0.5">{fmtCurr(fixedIncome, true)}</div>
                            <div className="text-[9px] text-[#727974]">
                              {assets > 0 ? `${Math.round((fixedIncome / assets) * 100)}% of assets` : '0%'}
                            </div>
                          </div>

                          <div className="bg-[#f9faf9] p-3 rounded-lg border border-[#ecefeb]">
                            <span className="text-[10px] text-on-surface-variant font-bold block truncate">Real Assets (Gold & Prop)</span>
                            <div className="text-xs sm:text-sm font-black text-[#191c1a] mt-0.5">{fmtCurr(realAssets, true)}</div>
                            <div className="text-[9px] text-[#727974]">
                              {assets > 0 ? `${Math.round((realAssets / assets) * 100)}% of assets` : '0%'}
                            </div>
                          </div>

                          <div className="bg-[#f9faf9] p-3 rounded-lg border border-[#ecefeb]">
                            <span className="text-[10px] text-on-surface-variant font-bold block truncate">Retirals (EPF/NPS)</span>
                            <div className="text-xs sm:text-sm font-black text-[#191c1a] mt-0.5">{fmtCurr(retirals, true)}</div>
                            <div className="text-[9px] text-[#727974]">
                              {assets > 0 ? `${Math.round((retirals / assets) * 100)}% of assets` : '0%'}
                            </div>
                          </div>

                          <div className="bg-rose-50/50 p-3 rounded-lg border border-rose-100">
                            <span className="text-[10px] text-loss-indicator font-bold block truncate">Outstanding Debt</span>
                            <div className="text-xs sm:text-sm font-black text-loss-indicator mt-0.5">{debts > 0 ? fmtCurr(debts, true) : '₹0'}</div>
                            <div className="text-[9px] text-[#727974]">
                              {debts > 0 ? 'Active Liabilities' : 'Zero Debt'}
                            </div>
                          </div>

                          <div className="bg-emerald-50/50 p-3 rounded-lg border border-emerald-100">
                            <span className="text-[10px] text-[#004532] font-bold block truncate">Protection Cover</span>
                            <div className="text-xs sm:text-sm font-black text-[#004532] mt-0.5">
                              {fmtCurr(snapshot.insurance, true)}
                            </div>
                            <div className="text-[9px] text-[#727974]">
                              Life & Health Pool
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Owner breakdown table if present */}
                      {ownersCount > 0 && (
                        <div className="mt-4 pt-4 border-t border-outline-variant/40">
                          <div className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider mb-2">
                            Family Member Wealth Distribution at this Milestone
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                            {Object.entries(byOwnerObj).map(([ownerId, ow]) => (
                              <div key={ownerId} className="bg-[#f1f4f0]/60 p-3 rounded-lg border border-[#e1e3e0] flex justify-between items-center">
                                <div>
                                  <div className="text-xs font-bold text-[#191c1a]">{ow.ownerName || 'Member'}</div>
                                  <div className="text-[10px] text-[#727974]">{ow.relationship || 'Family Member'}</div>
                                </div>
                                <div className="text-right">
                                  <div className="text-xs font-black text-[#004532]">{fmtCurr(Number(ow.netWorth || (Number(ow.totalAssets || 0) - Number(ow.totalLiabilities || 0))), true)}</div>
                                  <div className="text-[9px] text-[#727974]">
                                    Assets: {fmtCurr(Number(ow.totalAssets || 0), true)}
                                    {Number(ow.totalLiabilities || 0) > 0 && (
                                      <span className="text-loss-indicator"> • Debt: {fmtCurr(Number(ow.totalLiabilities), true)}</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-12 text-center border-2 border-dashed border-[#e1e3e0] rounded-xl bg-[#f9faf9]">
            <span className="material-symbols-outlined text-4xl text-[#727974] mb-2">photo_camera</span>
            <h3 className="text-base font-bold text-[#191c1a]">No Snapshots Captured Yet</h3>
            <p className="text-xs text-[#727974] mt-1 max-w-md mx-auto">
              Snapshots take a permanent point-in-time picture of all your assets, family members, and liabilities. They remain stored safely even across page refreshes.
            </p>
            <button 
              type="button"
              onClick={() => setShowModal(true)}
              className="mt-4 px-4 py-2 bg-[#002d1f] text-white rounded-lg text-xs font-bold hover:bg-[#002116] cursor-pointer border-none shadow-sm"
            >
              Capture First Snapshot
            </button>
          </div>
        )}
      </div>

      {/* Take Snapshot Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-outline-variant overflow-hidden">
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#ecefeb] bg-[#f9faf9]">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#002d1f]">photo_camera</span>
                <h3 className="text-lg font-extrabold text-[#002d1f]">Capture Wealth Allocation Snapshot</h3>
              </div>
              <button 
                type="button" 
                onClick={() => setShowModal(false)}
                className="text-[#727974] hover:text-[#191c1a] border-none bg-transparent cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleTakeSnapshot} className="p-6 space-y-4">
              <div className="bg-[#f1f4f0] p-4 rounded-xl border border-[#e1e3e0] space-y-2">
                <div className="flex justify-between items-center text-[10px] text-on-surface-variant uppercase font-bold tracking-wider">
                  <span>Live Valuation Baseline</span>
                  <span className="text-growth-indicator font-extrabold flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-growth-indicator animate-pulse"></span>
                    Live Synced
                  </span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-2xl font-black text-[#004532]">
                    {fmtCurr(livePortfolio.netWorth, true)}
                  </span>
                  <span className="text-xs text-[#404944] font-bold">
                    Net Worth
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#e1e3e0] text-center text-xs">
                  <div className="bg-white p-2 rounded-lg border border-[#ecefeb]">
                    <div className="text-[9px] text-[#727974] font-bold uppercase">Assets</div>
                    <div className="font-black text-[#191c1a]">{fmtCurr(livePortfolio.totalAssets, true)}</div>
                  </div>
                  <div className="bg-white p-2 rounded-lg border border-[#ecefeb]">
                    <div className="text-[9px] text-loss-indicator font-bold uppercase">Debts</div>
                    <div className="font-black text-loss-indicator">{livePortfolio.totalLiabilities > 0 ? fmtCurr(livePortfolio.totalLiabilities, true) : '₹0'}</div>
                  </div>
                  <div className="bg-white p-2 rounded-lg border border-[#ecefeb]">
                    <div className="text-[9px] text-[#004532] font-bold uppercase">Protection</div>
                    <div className="font-black text-[#004532]">{fmtCurr(livePortfolio.insurance, true)}</div>
                  </div>
                </div>
                <p className="text-[11px] text-[#727974] pt-1">
                  Captures all 11 asset classes across {owners.length} registered family member{owners.length === 1 ? '' : 's'}.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#191c1a] mb-1">
                  Snapshot Date <span className="text-rose-600">*</span>
                </label>
                <input 
                  type="date"
                  required
                  value={form.snapshotDate}
                  onChange={(e) => setForm(prev => ({ ...prev, snapshotDate: e.target.value }))}
                  className="w-full px-3 py-2 border border-[#bec9c2] rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#002d1f]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#191c1a] mb-1">
                  Milestone / Notes (Optional)
                </label>
                <input 
                  type="text"
                  placeholder="e.g. Q3 Portfolio Rebalance, FY2026 Close, Gold Purchase"
                  value={form.notes}
                  onChange={(e) => setForm(prev => ({ ...prev, notes: e.target.value }))}
                  className="w-full px-3 py-2 border border-[#bec9c2] rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#002d1f]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[#ecefeb]">
                <button 
                  type="button" 
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-[#bec9c2] rounded-lg text-xs font-bold text-[#404944] hover:bg-[#f1f4f0] cursor-pointer bg-white"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  className="px-5 py-2 bg-[#002d1f] text-white rounded-lg text-xs font-bold hover:bg-[#002116] shadow-sm cursor-pointer border-none flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">save</span>
                  Save Snapshot Permanently
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      {deleteConfirmId && (
        <ConfirmDialog 
          isOpen={true}
          title="Delete Snapshot"
          msg="Are you sure you want to permanently delete this snapshot milestone from your historical records?"
          onConfirm={() => handleDeleteSnapshot(deleteConfirmId)}
          onCancel={() => setDeleteConfirmId(null)}
        />
      )}
    </div>
  );
}
