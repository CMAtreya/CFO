import { useState, useEffect, useMemo } from 'react';
import { DB } from '../utils/db';
import { genId, today, fmtCurr, fmtDate } from '../utils/formatters';
import { ConfirmDialog } from './SharedComponents';

export default function SnapshotsSection({ owners = [], showToast }) {
  const [snapshots, setSnapshots] = useState(() => {
    const raw = DB.get('snapshots') || [];
    return Array.isArray(raw) ? raw : [];
  });
  const [showModal, setShowModal] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [selectedSnapshot, setSelectedSnapshot] = useState(null);
  const [form, setForm] = useState({
    snapshotDate: today(),
    notes: '',
    ownerFilter: 'ALL'
  });

  // Reload snapshots on mount or when db changes
  useEffect(() => {
    const load = () => {
      const data = DB.get('snapshots') || [];
      if (Array.isArray(data)) {
        setSnapshots(data);
      }
    };
    load();
  }, []);

  // Compute live current portfolio figures to preview snapshot
  const livePortfolio = useMemo(() => {
    const savings = DB.get('savings') || [];
    const fds = DB.get('fd') || [];
    const stocks = DB.get('stocks') || [];
    const mfs = DB.get('mf') || [];
    const retirals = DB.get('retirals') || [];
    const bonds = DB.get('bonds') || [];
    const commodities = DB.get('commodities') || [];
    const pms = DB.get('pms') || [];
    const property = DB.get('property') || [];
    const loans = DB.get('loans') || [];
    const insurance = DB.get('insurance') || [];

    const savingsVal = savings.reduce((s, r) => s + Number(r.balance || 0), 0);
    const fdVal = fds.reduce((s, r) => s + Number(r.principal || 0), 0);
    const stocksVal = stocks.reduce((s, r) => s + Number(r.valueAtMarket || (Number(r.qty || 0) * Number(r.cmp || 0))), 0);
    const mfVal = mfs.reduce((s, r) => s + Number(r.marketValue || 0), 0);
    const retiralsVal = retirals.reduce((s, r) => s + Number(r.currentAmount || 0), 0);
    const bondsVal = bonds.reduce((s, r) => s + Number(r.valueAtMarket || r.valueAtCost || 0), 0);
    const commoditiesVal = commodities.reduce((s, r) => s + Number(r.amount || 0), 0);
    const pmsVal = pms.reduce((s, r) => s + Number(r.currentAmount || 0), 0);
    const propertyVal = property.reduce((s, r) => s + Number(r.marketValue || 0), 0);
    const insuranceVal = insurance.reduce((s, r) => s + Number(r.sumAssured || 0), 0);
    const loansVal = loans.reduce((s, r) => s + Number(r.outstanding || 0), 0);

    const totalAssets = savingsVal + fdVal + stocksVal + mfVal + retiralsVal + bondsVal + commoditiesVal + pmsVal + propertyVal;
    const netWorth = totalAssets - loansVal;

    // By owner calculation
    const byOwner = {};
    (owners || []).forEach(o => {
      const oid = o.id;
      const oSavings = savings.filter(r => r.owner_id === oid).reduce((s, r) => s + Number(r.balance || 0), 0);
      const oFd = fds.filter(r => r.owner_id === oid).reduce((s, r) => s + Number(r.principal || 0), 0);
      const oStocks = stocks.filter(r => r.owner_id === oid).reduce((s, r) => s + Number(r.valueAtMarket || (Number(r.qty || 0) * Number(r.cmp || 0))), 0);
      const oMf = mfs.filter(r => r.owner_id === oid).reduce((s, r) => s + Number(r.marketValue || 0), 0);
      const oRetirals = retirals.filter(r => r.owner_id === oid).reduce((s, r) => s + Number(r.currentAmount || 0), 0);
      const oBonds = bonds.filter(r => r.owner_id === oid).reduce((s, r) => s + Number(r.valueAtMarket || r.valueAtCost || 0), 0);
      const oCommodities = commodities.filter(r => r.owner_id === oid).reduce((s, r) => s + Number(r.amount || 0), 0);
      const oPms = pms.filter(r => r.owner_id === oid).reduce((s, r) => s + Number(r.currentAmount || 0), 0);
      const oProperty = property.filter(r => r.owner_id === oid).reduce((s, r) => s + Number(r.marketValue || 0), 0);
      const oLoans = loans.filter(r => r.owner_id === oid).reduce((s, r) => s + Number(r.outstanding || 0), 0);
      const oInsurance = insurance.filter(r => r.owner_id === oid).reduce((s, r) => s + Number(r.sumAssured || 0), 0);

      const oAssets = oSavings + oFd + oStocks + oMf + oRetirals + oBonds + oCommodities + oPms + oProperty;
      const oNetWorth = oAssets - oLoans;

      byOwner[oid] = {
        ownerName: o.name,
        relationship: o.relationship,
        netWorth: oNetWorth,
        totalAssets: oAssets,
        totalLiabilities: oLoans,
        savings: oSavings,
        fd: oFd,
        stocks: oStocks,
        mf: oMf,
        retirals: oRetirals,
        bonds: oBonds,
        commodities: oCommodities,
        pms: oPms,
        property: oProperty,
        insurance: oInsurance,
        loans: oLoans
      };
    });

    return {
      totalAssets,
      totalLiabilities: loansVal,
      netWorth,
      savings: savingsVal,
      fd: fdVal,
      stocks: stocksVal,
      mf: mfVal,
      retirals: retiralsVal,
      bonds: bondsVal,
      commodities: commoditiesVal,
      pms: pmsVal,
      property: propertyVal,
      insurance: insuranceVal,
      loans: loansVal,
      byOwner
    };
  }, [owners]);

  // Take new snapshot and persist permanently to DB & LocalStorage
  const handleTakeSnapshot = async (e) => {
    e.preventDefault();

    const snapshotId = genId();
    const totals = {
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
      loans: livePortfolio.totalLiabilities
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
    setDeleteConfirmId(null);
    if (selectedSnapshot?.id === id) setSelectedSnapshot(null);
    showToast?.('Snapshot removed from history', 'info');
  };

  // Sort latest first for display
  const sortedSnapshots = useMemo(() => {
    return [...snapshots].sort((a, b) => 
      new Date(b.snapshotDate || b.created_at) - new Date(a.snapshotDate || a.created_at)
    );
  }, [snapshots]);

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
              {snapshots.length} {snapshots.length === 1 ? 'Snapshot' : 'Snapshots'}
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
            <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">{snapshots.length}</h3>
            <p className="text-[10px] text-[#727974] mt-0.5">
              {snapshots.length > 0 ? `Earliest: ${fmtDate(snapshots[0]?.snapshotDate)}` : 'No snapshots taken yet'}
            </p>
          </div>
        </div>

        {/* Historical High */}
        <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-xs">
          <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Peak Historical Net Worth</p>
          <div className="flex flex-col mt-1">
            <h3 className="text-2xl font-black text-[#002d1f] tracking-tight">
              {fmtCurr(Math.max(livePortfolio.netWorth, ...snapshots.map(s => Number(s.netWorth || s.totals?.netWorth || 0))), true)}
            </h3>
            <p className="text-[10px] text-growth-indicator mt-0.5">
              Tracked across permanent storage
            </p>
          </div>
        </div>

        {/* Persistence Status */}
        <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-xs">
          <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Data Storage & Integrity</p>
          <div className="flex flex-col mt-1">
            <h3 className="text-xl font-black text-growth-indicator flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[20px]">verified</span>
              Encrypted & Synced
            </h3>
            <p className="text-[10px] text-[#727974] mt-0.5">
              Preserved across reloads and shutdowns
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

        {sortedSnapshots.length > 0 ? (
          <div className="space-y-4">
            {sortedSnapshots.map((snapshot, index) => {
              const nw = Number(snapshot.netWorth || snapshot.totals?.netWorth || 0);
              const assets = Number(snapshot.totalAssets || snapshot.totals?.totalAssets || 0);
              const debts = Number(snapshot.totalLiabilities || snapshot.loans || snapshot.totals?.loans || 0);
              const prevSnapshot = sortedSnapshots[index + 1];
              const prevNw = prevSnapshot ? Number(prevSnapshot.netWorth || prevSnapshot.totals?.netWorth || 0) : null;
              const delta = prevNw !== null ? nw - prevNw : null;
              const deltaPct = prevNw && prevNw > 0 ? ((delta / prevNw) * 100).toFixed(1) : null;

              const isExpanded = selectedSnapshot?.id === snapshot.id;
              const byOwnerObj = snapshot.byOwner || {};
              const ownersCount = Object.keys(byOwnerObj).length;

              const equities = Number(snapshot.stocks || snapshot.totals?.stocks || 0) + Number(snapshot.mf || snapshot.totals?.mf || 0) + Number(snapshot.pms || snapshot.totals?.pms || 0);
              const fixedIncome = Number(snapshot.savings || snapshot.totals?.savings || 0) + Number(snapshot.fd || snapshot.totals?.fd || 0) + Number(snapshot.bonds || snapshot.totals?.bonds || 0);
              const realAssets = Number(snapshot.commodities || snapshot.totals?.commodities || 0) + Number(snapshot.property || snapshot.totals?.property || 0);
              const retirals = Number(snapshot.retirals || snapshot.totals?.retirals || 0);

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
                            {fmtDate(snapshot.snapshotDate || snapshot.created_at)}
                          </h3>
                          {index === 0 && (
                            <span className="px-2 py-0.5 bg-emerald-100 text-[#004532] rounded text-[10px] font-black uppercase">
                              Latest
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#404944] mt-0.5">
                          {snapshot.notes || 'Wealth snapshot milestone'}
                          {ownersCount > 0 && <span className="text-on-surface-variant font-medium"> • {ownersCount} owner{ownersCount === 1 ? '' : 's'}</span>}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-6">
                      <div className="text-right">
                        <div className="text-base font-black text-[#004532]">
                          {fmtCurr(nw, true)}
                        </div>
                        <div className="text-[11px] text-[#727974] flex items-center justify-end gap-1.5">
                          <span>Assets: {fmtCurr(assets, true)}</span>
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
                      {/* Asset Class Allocation Bar */}
                      <div>
                        <div className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider mb-2">
                          Asset Class Allocation at this Milestone
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="bg-[#f9faf9] p-3 rounded-lg border border-[#ecefeb]">
                            <span className="text-[10px] text-on-surface-variant font-bold">Equities (Stocks & MF)</span>
                            <div className="text-sm font-black text-[#191c1a] mt-0.5">{fmtCurr(equities, true)}</div>
                            <div className="text-[9px] text-[#727974]">
                              {assets > 0 ? `${Math.round((equities / assets) * 100)}% of assets` : '0%'}
                            </div>
                          </div>

                          <div className="bg-[#f9faf9] p-3 rounded-lg border border-[#ecefeb]">
                            <span className="text-[10px] text-on-surface-variant font-bold">Fixed Income (FD & Bank)</span>
                            <div className="text-sm font-black text-[#191c1a] mt-0.5">{fmtCurr(fixedIncome, true)}</div>
                            <div className="text-[9px] text-[#727974]">
                              {assets > 0 ? `${Math.round((fixedIncome / assets) * 100)}% of assets` : '0%'}
                            </div>
                          </div>

                          <div className="bg-[#f9faf9] p-3 rounded-lg border border-[#ecefeb]">
                            <span className="text-[10px] text-on-surface-variant font-bold">Real Assets (Gold & Property)</span>
                            <div className="text-sm font-black text-[#191c1a] mt-0.5">{fmtCurr(realAssets, true)}</div>
                            <div className="text-[9px] text-[#727974]">
                              {assets > 0 ? `${Math.round((realAssets / assets) * 100)}% of assets` : '0%'}
                            </div>
                          </div>

                          <div className="bg-[#f9faf9] p-3 rounded-lg border border-[#ecefeb]">
                            <span className="text-[10px] text-on-surface-variant font-bold">Retirals & Protection</span>
                            <div className="text-sm font-black text-[#191c1a] mt-0.5">{fmtCurr(retirals, true)}</div>
                            <div className="text-[9px] text-[#727974]">
                              {assets > 0 ? `${Math.round((retirals / assets) * 100)}% of assets` : '0%'}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Owner breakdown table if present */}
                      {ownersCount > 0 && (
                        <div className="mt-4 pt-4 border-t border-outline-variant/40">
                          <div className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider mb-2">
                            Family Member Wealth at this Milestone
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                            {Object.entries(byOwnerObj).map(([ownerId, ow]) => (
                              <div key={ownerId} className="bg-[#f1f4f0]/60 p-3 rounded-lg border border-[#e1e3e0] flex justify-between items-center">
                                <div>
                                  <div className="text-xs font-bold text-[#191c1a]">{ow.ownerName || 'Member'}</div>
                                  <div className="text-[10px] text-[#727974]">{ow.relationship || 'Family'}</div>
                                </div>
                                <div className="text-right">
                                  <div className="text-xs font-black text-[#004532]">{fmtCurr(ow.netWorth, true)}</div>
                                  <div className="text-[9px] text-[#727974]">Assets: {fmtCurr(ow.totalAssets, true)}</div>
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
              <div className="bg-[#f1f4f0] p-4 rounded-xl border border-[#e1e3e0]">
                <div className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider mb-1">
                  Live Snapshot Preview
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-2xl font-black text-[#004532]">
                    {fmtCurr(livePortfolio.netWorth, true)}
                  </span>
                  <span className="text-xs text-[#404944] font-bold">
                    Assets: {fmtCurr(livePortfolio.totalAssets, true)}
                  </span>
                </div>
                <p className="text-[11px] text-[#727974] mt-1">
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
