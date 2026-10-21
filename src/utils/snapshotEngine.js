// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Automated & Manual Portfolio Snapshot Engine
// Captures comprehensive wealth milestones with asset breakdown & owner allocation
// ═══════════════════════════════════════════════════════════════════════════════

import { today, genId } from './formatters.js';
import {
  calculateFamilyNetWorth,
  calculateActiveDebt,
  calculateTotalSanctioned,
  calculateTotalActiveEMI,
  calculateDebtToAssetRatio
} from './financeEngines.js';
import { calculateCoverageByOwner } from './insuranceEngine.js';

export const SNAPSHOT_TRIGGER_TABLES = {
  stocks: 'Stocks & Equities',
  mf: 'Mutual Funds',
  fd: 'Fixed Deposits',
  bonds: 'Bonds & Debentures',
  commodities: 'Commodities (Gold & Silver)',
  pms: 'PMS & Alternatives',
  property: 'Real Estate & Land',
  loans: 'Loans & Liabilities',
  insurance: 'Insurance Policies',
  retirals: 'Retirement Benefits (EPF/NPS)',
  savings: 'Savings Accounts',
  custom_asset_holdings: 'Custom Assets & Private Equity',
  custom_assets: 'Custom Assets & Private Equity',
  custom_asset_types: 'Custom Asset Categories',
  owners: 'Family Members & Owners'
};

/**
 * Builds a standardized live snapshot data object from current DB state
 * @param {Function} dbGetter - Function returning array for a table name (e.g. DB.get.bind(DB))
 * @param {Object} meta - Optional metadata { notes, snapshotDate, ownerFilter, isAutomated, id }
 * @returns {Object} Complete standardized snapshot record
 */
export function buildLivePortfolioSnapshot(dbGetter, meta = {}) {
  const get = typeof dbGetter === 'function' ? dbGetter : (t => []);
  const nwObj = calculateFamilyNetWorth(get);

  const rawOwners = get('owners') || [];
  const owners = Array.isArray(rawOwners) && rawOwners.length > 0
    ? rawOwners
    : [{ id: 'owner_1', name: 'Primary Account', relationship: 'Self', is_primary: 1 }];

  const loansList = get('loans') || [];
  const insuranceList = get('insurance') || [];

  const totalActiveDebt = calculateActiveDebt(loansList);
  const totalMonthlyEMI = calculateTotalActiveEMI(loansList);
  const totalSanctioned = calculateTotalSanctioned(loansList);
  const principalRepaid = Math.max(0, totalSanctioned - totalActiveDebt);
  const principalRepaidPct = totalSanctioned > 0 ? ((principalRepaid / totalSanctioned) * 100).toFixed(1) : '0.0';

  const totalAssets = nwObj.totalAssets || 0;
  const totalLiabilities = totalActiveDebt;
  const netWorth = nwObj.netWorth !== undefined ? nwObj.netWorth : (totalAssets - totalLiabilities);
  const debtToAssetRatio = calculateDebtToAssetRatio(totalLiabilities, totalAssets);

  // Per-owner breakdown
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

  sumAsset(get('savings'), r => Number(r.balance || r.amount || 0));
  sumAsset(get('fd'), r => Number(r.principal || r.amount || r.maturityAmt || 0));
  sumAsset(get('stocks'), r => Number(r.valueAtMarket || 0) || (Number(r.qty || r.quantity || 0) * Number(r.cmp || r.current_price || r.avgCost || 0)));
  sumAsset(get('mf'), r => Number(r.marketValue || r.current_value || ((Number(r.unitBalance || r.units || 0)) * Number(r.nav || r.current_nav || 0)) || r.costValue || 0));
  sumAsset(get('retirals'), r => Number(r.currentAmount || r.corpus_amount || r.target_amount || 0));
  sumAsset(get('bonds'), r => Number(r.valueAtMarket || r.valueAtCost || (Number(r.quantity || 0) * Number(r.purchase_price || r.face_value || 0)) || 0));
  sumAsset(get('commodities'), r => Number(r.amount || (Number(r.weight_grams || r.grams || r.quantity || 0) * Number(r.live_price_per_gram || r.ratePerGram || r.current_rate || 0)) || 0));
  sumAsset(get('pms'), r => Number(r.currentAmount || r.current_value || r.investedAmount || r.invested_amount || 0));
  sumAsset(get('property'), r => Number(r.marketValue || r.purchaseValue || r.current_value || 0));

  // Custom asset holdings and legacy custom assets by owner
  const customHoldings = get('custom_asset_holdings') || [];
  customHoldings.forEach(h => {
    const oId = h.owner_id || h.owner;
    const vals = typeof h.fieldValues === 'object' && h.fieldValues !== null
      ? h.fieldValues
      : (typeof h.field_values === 'string' ? JSON.parse(h.field_values || '{}') : (h.field_values || {}));
    const val = Number(vals.currentValue || vals.current_value || vals.amount || 0);
    if (oId && assetTotals[oId] !== undefined) {
      assetTotals[oId] += val;
    } else if (owners[0]?.id) {
      assetTotals[owners[0].id] += val;
    }
  });

  const legacyCustomAssets = get('custom_assets') || [];
  legacyCustomAssets.forEach(ca => {
    const oId = ca.owner_id || ca.owner;
    const val = Number(ca.currentValue || ca.marketValue || ca.balance || 0);
    if (oId && assetTotals[oId] !== undefined) {
      assetTotals[oId] += val;
    } else if (owners[0]?.id) {
      assetTotals[owners[0].id] += val;
    }
  });

  loansList.forEach(l => {
    const oId = l.owner_id || l.owner;
    const outstanding = Number(l.current_outstanding ?? l.outstanding ?? l.outstanding_amount ?? 0);
    const sanc = Number(l.sanctioned_amount ?? l.sanctioned ?? l.sanctionedAmount ?? 0);
    const emi = Number(l.emi || l.monthly_emi || 0);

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

  const sumTable = (table, getVal) => (get(table) || []).reduce((acc, row) => acc + Number(getVal(row) || 0), 0);

  const savingsVal = nwObj.breakdown?.savings ?? sumTable('savings', r => r.balance || r.amount);
  const fdVal = nwObj.breakdown?.fd ?? sumTable('fd', r => r.principal || r.amount || r.maturityAmt);
  const stocksVal = nwObj.breakdown?.stocks ?? sumTable('stocks', r => Number(r.valueAtMarket) || (Number(r.qty || 0) * Number(r.cmp || 0)));
  const mfVal = nwObj.breakdown?.mf ?? sumTable('mf', r => Number(r.marketValue) || (Number(r.unitBalance || r.units || 0) * Number(r.nav || 0)));
  const retiralsVal = nwObj.breakdown?.retirals ?? sumTable('retirals', r => r.currentAmount || r.corpus_amount);
  const bondsVal = nwObj.breakdown?.bonds ?? sumTable('bonds', r => r.valueAtMarket || r.principal);
  const commoditiesVal = nwObj.breakdown?.commodities ?? sumTable('commodities', r => Number(r.amount) || (Number(r.grams || 0) * Number(r.ratePerGram || 0)));
  const pmsVal = nwObj.breakdown?.pms ?? sumTable('pms', r => r.currentAmount || r.current_value);
  const propertyVal = nwObj.breakdown?.property ?? sumTable('property', r => r.marketValue || r.purchaseValue);

  const totalSumAssured = insuranceList.reduce((s, a) => s + Number(a.sumAssured ?? a.sum_assured ?? a.coverage ?? a.sumInsured ?? a.amount ?? a.insuredAmount ?? a.totalCoverage ?? 0), 0);
  const totalAnnualPremium = insuranceList.reduce((s, a) => s + Number(a.premiumAmount ?? a.premium ?? a.annualPremium ?? a.annual_premium ?? 0), 0);

  const calculatedTotalAssets = savingsVal + fdVal + stocksVal + mfVal + retiralsVal + bondsVal + commoditiesVal + pmsVal + propertyVal + (nwObj.breakdown?.customLiquid || 0) + (nwObj.breakdown?.customNonLiquid || 0);
  const finalTotalAssets = nwObj.totalAssets || calculatedTotalAssets;
  const finalNetWorth = nwObj.netWorth !== undefined ? nwObj.netWorth : (finalTotalAssets - totalLiabilities);

  const totals = {
    netWorth: finalNetWorth,
    totalAssets: finalTotalAssets,
    totalLiabilities,
    totalSanctioned,
    totalMonthlyEMI,
    principalRepaid,
    principalRepaidPct,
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
    debtToAssetRatio
  };

  const isAutomated = meta.isAutomated !== undefined ? !!meta.isAutomated : true;
  const snapshotId = meta.id || `snap_${isAutomated ? 'auto' : 'manual'}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();

  return {
    id: snapshotId,
    snapshotDate: meta.snapshotDate || today(),
    notes: meta.notes || (isAutomated ? `Auto Snapshot: Portfolio updated` : 'Periodic Wealth Allocation Snapshot'),
    ownerFilter: meta.ownerFilter || 'ALL',
    netWorth: finalNetWorth,
    totalAssets: finalTotalAssets,
    totalLiabilities,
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
    loans: totalLiabilities,
    totals,
    byOwner,
    by_owner_json: JSON.stringify(byOwner),
    totals_json: JSON.stringify(totals),
    is_automated: isAutomated,
    created_at: nowIso,
    timestamp: nowIso
  };
}

/**
 * Automatically captures a snapshot when a tracked asset/loan/insurance/owner table changes
 * @param {string} sourceTable - The table name that was modified (e.g. 'stocks', 'loans', 'insurance')
 * @param {Object} dbInstance - The DB singleton instance
 * @param {Object} options - Custom options (e.g. notes)
 * @returns {Promise<Object|null>} The captured snapshot record, or null if skipped
 */
export async function captureAutomaticSnapshot(sourceTable, dbInstance, options = {}) {
  if (!dbInstance || typeof dbInstance.get !== 'function' || typeof dbInstance.set !== 'function') {
    return null;
  }

  // Prevent re-entrancy
  if (dbInstance._isTakingAutoSnapshot) {
    return null;
  }

  const sourceLabel = SNAPSHOT_TRIGGER_TABLES[sourceTable] || sourceTable;
  const defaultNotes = `Auto Snapshot: ${sourceLabel} updated`;

  const snapshot = buildLivePortfolioSnapshot(dbInstance.get.bind(dbInstance), {
    notes: options.notes || defaultNotes,
    isAutomated: true,
    snapshotDate: today()
  });

  try {
    dbInstance._isTakingAutoSnapshot = true;

    const existing = dbInstance.get('snapshots') || [];
    const currentList = Array.isArray(existing) ? existing : [];

    // Append new snapshot and sort chronologically
    const updated = [...currentList, snapshot].sort((a, b) => {
      const timeA = new Date(a.created_at || a.timestamp || a.snapshotDate).getTime();
      const timeB = new Date(b.created_at || b.timestamp || b.snapshotDate).getTime();
      return timeA - timeB;
    });

    await dbInstance.set('snapshots', updated, { skipAutoSnapshot: true });

    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent('mycfo:snapshots-updated', { detail: { snapshot } }));
      } catch {}
    }

    return snapshot;
  } catch (err) {
    console.error(`Error capturing automatic snapshot for ${sourceTable}:`, err);
    return null;
  } finally {
    dbInstance._isTakingAutoSnapshot = false;
  }
}
