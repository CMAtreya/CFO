// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Universal Family Office Owner & Asset Allocation Engine
// ═══════════════════════════════════════════════════════════════════════════════

import { DB } from './db.js';
import { genId, today } from './formatters.js';
import { getChildProfileByAge } from './financeEngines.js';

export const ASSET_TABLE_METADATA = [
  { id: 'stocks', label: 'Stocks & Equities', icon: 'trending_up', table: 'stocks', valueKey: 'valueAtMarket', fallbackValueKey: 'avgCost', countLabel: 'Holdings' },
  { id: 'mf', label: 'Mutual Funds', icon: 'pie_chart', table: 'mf', valueKey: 'marketValue', fallbackValueKey: 'costValue', countLabel: 'Funds' },
  { id: 'fd', label: 'Fixed Deposits', icon: 'savings', table: 'fd', valueKey: 'principal', fallbackValueKey: 'maturityAmount', countLabel: 'Deposits' },
  { id: 'savings', label: 'Savings & Bank Accounts', icon: 'account_balance', table: 'savings', valueKey: 'balance', fallbackValueKey: 'balance', countLabel: 'Accounts' },
  { id: 'bonds', label: 'Bonds & Debentures', icon: 'receipt_long', table: 'bonds', valueKey: 'valueAtMarket', fallbackValueKey: 'investedAmount', countLabel: 'Bonds' },
  { id: 'commodities', label: 'Gold, Silver & Commodities', icon: 'toll', table: 'commodities', valueKey: 'amount', fallbackValueKey: 'amount', countLabel: 'Assets' },
  { id: 'pms', label: 'PMS & AIFs', icon: 'business_center', table: 'pms', valueKey: 'currentAmount', fallbackValueKey: 'investedAmount', countLabel: 'Strategies' },
  { id: 'property', label: 'Real Estate & Properties', icon: 'apartment', table: 'property', valueKey: 'marketValue', fallbackValueKey: 'purchasePrice', countLabel: 'Properties' },
  { id: 'retirals', label: 'Retirement (EPF / NPS / PPF)', icon: 'work_history', table: 'retirals', valueKey: 'currentAmount', fallbackValueKey: 'balance', countLabel: 'Schemes' },
  { id: 'insurance', label: 'Insurance Policies', icon: 'health_and_safety', table: 'insurance', valueKey: 'sumAssured', fallbackValueKey: 'premium', countLabel: 'Policies' },
  { id: 'loans', label: 'Loans & Liabilities', icon: 'credit_card', table: 'loans', valueKey: 'outstanding', fallbackValueKey: 'principal', countLabel: 'Liabilities', isLiability: true },
  { id: 'custom_asset_holdings', label: 'Custom Assets & Private Equity', icon: 'diamond', table: 'custom_asset_holdings', valueKey: 'currentValue', fallbackValueKey: 'investedAmount', countLabel: 'Holdings' }
];

export const ALL_ASSET_TABLES = ASSET_TABLE_METADATA.map(m => m.table);

/**
 * Calculate the estimated monetary value of an individual asset row
 */
export function calculateItemValue(table, item) {
  if (!item || typeof item !== 'object') return 0;

  switch (table) {
    case 'stocks':
      if (item.valueAtMarket !== undefined && item.valueAtMarket !== null && !isNaN(Number(item.valueAtMarket))) {
        return Number(item.valueAtMarket);
      }
      return (Number(item.qty || 0) * Number(item.cmp || item.avgCost || 0)) || 0;

    case 'mf':
      if (item.marketValue !== undefined && item.marketValue !== null && !isNaN(Number(item.marketValue))) {
        return Number(item.marketValue);
      }
      return (Number(item.units || item.unitBalance || 0) * Number(item.nav || item.purchaseNav || 0)) || Number(item.costValue || 0);

    case 'fd':
      return Number(item.principal || item.amount || 0);

    case 'savings':
      return Number(item.balance || 0);

    case 'bonds':
      return Number(item.valueAtMarket || item.investedAmount || item.faceValue || 0);

    case 'commodities':
      return Number(item.amount || ((Number(item.qtyGrams || item.quantity || 0) * Number(item.currentRate || item.rate || 0)))) || 0;

    case 'pms':
      return Number(item.currentAmount || item.investedAmount || 0);

    case 'property':
      return Number(item.marketValue || item.purchasePrice || item.cost || 0);

    case 'retirals':
      return Number(item.currentAmount || item.balance || (Number(item.employeeShare || 0) + Number(item.employerShare || 0))) || 0;

    case 'insurance':
      return Number(item.sumAssured || item.coverAmount || item.premium || 0);

    case 'loans':
      return Number(item.outstanding || item.principal || 0);

    case 'custom_asset_holdings': {
      let fields = item.fieldValues || {};
      if (typeof item.field_values === 'string') {
        try { fields = JSON.parse(item.field_values); } catch {}
      }
      return Number(fields.currentValue || fields.current_valuation || fields.investedAmount || item.currentValue || item.invested_amount || 0);
    }

    default:
      return Number(item.valueAtMarket || item.marketValue || item.balance || item.principal || item.amount || item.currentAmount || 0);
  }
}

/**
 * Extract owner ID from an item with fallback normalization
 */
export function getItemOwnerId(item, owners = []) {
  if (!item || typeof item !== 'object') return null;
  if (item.owner_id && String(item.owner_id).trim()) return String(item.owner_id).trim();
  if (item.ownerId && String(item.ownerId).trim()) return String(item.ownerId).trim();
  
  // If owner is stored as a name, try to match to owner ID
  if (item.owner && typeof item.owner === 'string') {
    const clean = item.owner.trim().toLowerCase();
    const matched = (owners || []).find(o => o.id?.toLowerCase() === clean || o.name?.toLowerCase() === clean);
    if (matched) return matched.id;
  }
  return null;
}

/**
 * Dispatch UI events so all tabs, charts, tables, and headers re-render immediately
 */
export function dispatchOwnershipSyncEvents() {
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('mycfo:owners-updated'));
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
      window.dispatchEvent(new CustomEvent('mycfo:snapshots-updated'));
    } catch (e) {
      console.warn('Dispatch sync error:', e);
    }
  }
}

/**
 * Get comprehensive ownership and allocation metrics across all asset tables
 */
export function getOwnershipMetrics(customDb = null) {
  const db = customDb || DB;
  const rawOwners = db.get('owners') || [];
  const owners = Array.isArray(rawOwners) ? rawOwners : [];
  const primaryOwner = owners.find(o => o.is_primary) || owners[0] || null;

  const ownerMap = {};
  owners.forEach(o => {
    ownerMap[o.id] = {
      ...o,
      totalAssets: 0,
      totalLiabilities: 0,
      netWorth: 0,
      assetCount: 0,
      liabilityCount: 0,
      categories: {}
    };
    ALL_ASSET_TABLES.forEach(tbl => {
      ownerMap[o.id].categories[tbl] = { count: 0, value: 0 };
    });
  });

  const unassigned = {
    totalAssets: 0,
    totalLiabilities: 0,
    itemCount: 0,
    itemsByTable: {}
  };

  const categoryTotals = {};
  ALL_ASSET_TABLES.forEach(tbl => {
    categoryTotals[tbl] = { count: 0, value: 0, items: [] };
  });

  let grandTotalAssets = 0;
  let grandTotalLiabilities = 0;
  let grandTotalItems = 0;

  ALL_ASSET_TABLES.forEach(tbl => {
    const rawItems = db.get(tbl) || [];
    const items = Array.isArray(rawItems) ? rawItems : [];
    const meta = ASSET_TABLE_METADATA.find(m => m.table === tbl);
    const isLiability = Boolean(meta?.isLiability);

    items.forEach(item => {
      const val = calculateItemValue(tbl, item);
      const ownerId = getItemOwnerId(item, owners);
      grandTotalItems += 1;
      categoryTotals[tbl].count += 1;
      categoryTotals[tbl].value += val;

      if (isLiability) {
        grandTotalLiabilities += val;
      } else {
        grandTotalAssets += val;
      }

      if (ownerId && ownerMap[ownerId]) {
        ownerMap[ownerId].categories[tbl].count += 1;
        ownerMap[ownerId].categories[tbl].value += val;
        if (isLiability) {
          ownerMap[ownerId].totalLiabilities += val;
          ownerMap[ownerId].liabilityCount += 1;
        } else {
          ownerMap[ownerId].totalAssets += val;
          ownerMap[ownerId].assetCount += 1;
        }
      } else {
        unassigned.itemCount += 1;
        if (isLiability) {
          unassigned.totalLiabilities += val;
        } else {
          unassigned.totalAssets += val;
        }
        if (!unassigned.itemsByTable[tbl]) unassigned.itemsByTable[tbl] = 0;
        unassigned.itemsByTable[tbl] += 1;
      }
    });
  });

  // Calculate Net Worth for each owner
  Object.values(ownerMap).forEach(o => {
    o.netWorth = o.totalAssets - o.totalLiabilities;
    o.sharePct = grandTotalAssets > 0 ? Number(((o.totalAssets / grandTotalAssets) * 100).toFixed(2)) : 0;
  });

  const grandNetWorth = grandTotalAssets - grandTotalLiabilities;

  return {
    owners,
    primaryOwner,
    ownerMetrics: ownerMap,
    categoryTotals,
    unassigned,
    grandTotalAssets,
    grandTotalLiabilities,
    grandNetWorth,
    grandTotalItems,
    isSingleMember: owners.length === 1
  };
}

/**
 * If only one member is in the family office, allocate 100% of all assets across all tables to him
 */
export async function autoAllocateIfSingleMember(customDb = null) {
  const db = customDb || DB;
  const rawOwners = db.get('owners') || [];
  const owners = Array.isArray(rawOwners) ? rawOwners : [];

  if (owners.length !== 1) {
    return { executed: false, reason: 'Multiple members exist' };
  }

  const soleOwner = owners[0];
  const soleOwnerId = soleOwner.id;
  let reallocatedCount = 0;
  let totalValueAllocated = 0;
  const tablesUpdated = [];

  for (const tbl of ALL_ASSET_TABLES) {
    const rawItems = db.get(tbl) || [];
    const items = Array.isArray(rawItems) ? rawItems : [];
    let tableChanged = false;

    const updatedItems = items.map(item => {
      const currentOwnerId = getItemOwnerId(item, owners);
      if (currentOwnerId !== soleOwnerId) {
        tableChanged = true;
        reallocatedCount += 1;
        totalValueAllocated += calculateItemValue(tbl, item);
        return {
          ...item,
          owner_id: soleOwnerId,
          ownerId: soleOwnerId,
          owner: soleOwner.name
        };
      }
      return item;
    });

    if (tableChanged) {
      await db.set(tbl, updatedItems);
      tablesUpdated.push(tbl);
    }
  }

  // Ensure sole owner is marked is_primary
  if (!soleOwner.is_primary) {
    const updatedOwners = [{ ...soleOwner, is_primary: 1 }];
    await db.set('owners', updatedOwners);
  }

  dispatchOwnershipSyncEvents();

  return {
    executed: true,
    soleOwner,
    reallocatedCount,
    totalValueAllocated,
    tablesUpdated
  };
}

/**
 * One-Shot Asset Allocation: Allocate 100% of all assets across all tables to a specific owner
 */
export async function allocateAllAssetsToOneOwner(targetOwnerId, customDb = null) {
  if (!targetOwnerId) throw new Error('Target owner ID is required');

  const db = customDb || DB;
  const rawOwners = db.get('owners') || [];
  const owners = Array.isArray(rawOwners) ? rawOwners : [];
  const targetOwner = owners.find(o => o.id === targetOwnerId);

  if (!targetOwner) {
    throw new Error(`Owner with ID "${targetOwnerId}" does not exist`);
  }

  let totalItemsUpdated = 0;
  let totalValueAllocated = 0;
  const tablesUpdated = [];

  for (const tbl of ALL_ASSET_TABLES) {
    const rawItems = db.get(tbl) || [];
    const items = Array.isArray(rawItems) ? rawItems : [];
    if (items.length === 0) continue;

    let modified = false;
    const updated = items.map(item => {
      const currentOwnerId = getItemOwnerId(item, owners);
      const val = calculateItemValue(tbl, item);
      totalValueAllocated += val;
      totalItemsUpdated += 1;
      if (currentOwnerId !== targetOwnerId) modified = true;

      return {
        ...item,
        owner_id: targetOwnerId,
        ownerId: targetOwnerId,
        owner: targetOwner.name
      };
    });

    await db.set(tbl, updated);
    tablesUpdated.push(tbl);
  }

  dispatchOwnershipSyncEvents();

  return {
    success: true,
    targetOwner,
    totalItemsUpdated,
    totalValueAllocated,
    tablesUpdated
  };
}

/**
 * One-Shot Category Allocation: Allocate all items in a specific category table to a specific owner
 */
export async function allocateCategoryToOneOwner(tableKey, targetOwnerId, customDb = null) {
  if (!tableKey || !targetOwnerId) throw new Error('Table key and target owner ID are required');

  const db = customDb || DB;
  const rawOwners = db.get('owners') || [];
  const owners = Array.isArray(rawOwners) ? rawOwners : [];
  const targetOwner = owners.find(o => o.id === targetOwnerId);

  if (!targetOwner) throw new Error(`Target owner not found`);

  const rawItems = db.get(tableKey) || [];
  const items = Array.isArray(rawItems) ? rawItems : [];
  let totalVal = 0;

  const updated = items.map(item => {
    totalVal += calculateItemValue(tableKey, item);
    return {
      ...item,
      owner_id: targetOwnerId,
      ownerId: targetOwnerId,
      owner: targetOwner.name
    };
  });

  await db.set(tableKey, updated);
  dispatchOwnershipSyncEvents();

  return {
    success: true,
    tableKey,
    targetOwner,
    itemCount: items.length,
    totalVal
  };
}

/**
 * Reallocate all assets from one specific owner to another owner (e.g. during member deletion or handoff)
 */
export async function reallocateOwnerAssets(fromOwnerId, toOwnerId, customDb = null) {
  if (!fromOwnerId || !toOwnerId) throw new Error('Source and destination owner IDs are required');

  const db = customDb || DB;
  const rawOwners = db.get('owners') || [];
  const owners = Array.isArray(rawOwners) ? rawOwners : [];
  const toOwner = owners.find(o => o.id === toOwnerId);

  let movedCount = 0;
  let totalMovedValue = 0;
  const tablesUpdated = [];

  for (const tbl of ALL_ASSET_TABLES) {
    const rawItems = db.get(tbl) || [];
    const items = Array.isArray(rawItems) ? rawItems : [];
    let tableChanged = false;

    const updated = items.map(item => {
      const ownerId = getItemOwnerId(item, owners);
      if (ownerId === fromOwnerId) {
        tableChanged = true;
        movedCount += 1;
        totalMovedValue += calculateItemValue(tbl, item);
        return {
          ...item,
          owner_id: toOwnerId,
          ownerId: toOwnerId,
          owner: toOwner?.name || item.owner
        };
      }
      return item;
    });

    if (tableChanged) {
      await db.set(tbl, updated);
      tablesUpdated.push(tbl);
    }
  }

  dispatchOwnershipSyncEvents();

  return {
    success: true,
    movedCount,
    totalMovedValue,
    tablesUpdated
  };
}

/**
 * Scan all tables for unassigned or invalid owner assets and assign them to a fallback owner
 */
export async function fixAllUnallocatedAssets(fallbackOwnerId = null, customDb = null) {
  const db = customDb || DB;
  const rawOwners = db.get('owners') || [];
  const owners = Array.isArray(rawOwners) ? rawOwners : [];
  
  if (owners.length === 0) throw new Error('No family members available');

  const targetOwner = (fallbackOwnerId ? owners.find(o => o.id === fallbackOwnerId) : null) || owners.find(o => o.is_primary) || owners[0];
  const targetOwnerId = targetOwner.id;
  const validOwnerIds = new Set(owners.map(o => o.id));

  let fixedCount = 0;
  let fixedValue = 0;
  const tablesUpdated = [];

  for (const tbl of ALL_ASSET_TABLES) {
    const rawItems = db.get(tbl) || [];
    const items = Array.isArray(rawItems) ? rawItems : [];
    let tableChanged = false;

    const updated = items.map(item => {
      const currentOwnerId = getItemOwnerId(item, owners);
      if (!currentOwnerId || !validOwnerIds.has(currentOwnerId)) {
        tableChanged = true;
        fixedCount += 1;
        fixedValue += calculateItemValue(tbl, item);
        return {
          ...item,
          owner_id: targetOwnerId,
          ownerId: targetOwnerId,
          owner: targetOwner.name
        };
      }
      return item;
    });

    if (tableChanged) {
      await db.set(tbl, updated);
      tablesUpdated.push(tbl);
    }
  }

  dispatchOwnershipSyncEvents();

  return {
    success: true,
    targetOwner,
    fixedCount,
    fixedValue,
    tablesUpdated
  };
}

/**
 * Safely delete an owner with automatic or user-selected asset reallocation
 */
export async function deleteOwnerSafely(ownerIdToDelete, reallocateToOwnerId = null, customDb = null) {
  const db = customDb || DB;
  const rawOwners = db.get('owners') || [];
  const owners = Array.isArray(rawOwners) ? rawOwners : [];

  if (owners.length <= 1) {
    throw new Error('Cannot delete the sole family member. Add another member before removing.');
  }

  const remainingOwners = owners.filter(o => o.id !== ownerIdToDelete);
  if (remainingOwners.length === 0) {
    throw new Error('Cannot delete all owners');
  }

  // Determine recipient for assets
  const targetRecipientId = reallocateToOwnerId || remainingOwners.find(o => o.is_primary)?.id || remainingOwners[0].id;

  // 1. Move all assets belonging to the deleted owner
  const moveRes = await reallocateOwnerAssets(ownerIdToDelete, targetRecipientId, db);

  // 2. Ensure at least one remaining owner is primary
  let updatedOwners = remainingOwners;
  if (!updatedOwners.some(o => o.is_primary)) {
    updatedOwners = updatedOwners.map((o, idx) => idx === 0 ? { ...o, is_primary: 1 } : o);
  }

  // 3. Save updated owners
  await db.set('owners', updatedOwners);

  // 4. If only 1 member remains, auto-allocate 100% of everything to that member
  if (updatedOwners.length === 1) {
    await autoAllocateIfSingleMember(db);
  }

  dispatchOwnershipSyncEvents();

  return {
    success: true,
    deletedId: ownerIdToDelete,
    remainingOwners,
    assetsReallocated: moveRes.movedCount,
    reallocatedValue: moveRes.totalMovedValue,
    recipientId: targetRecipientId
  };
}

/**
 * Add or update a family member with robust primary status management
 */
export async function saveOwnerSafely(ownerData, customDb = null) {
  if (!ownerData || !ownerData.name || !ownerData.name.trim()) {
    throw new Error('Member name is required');
  }

  const db = customDb || DB;
  const rawOwners = db.get('owners') || [];
  const owners = Array.isArray(rawOwners) ? rawOwners : [];
  const isEditing = Boolean(ownerData.id);
  const isFirstOwner = owners.length === 0;

  const memberAge = ownerData.age !== undefined && ownerData.age !== '' ? Number(ownerData.age) : 35;
  const isChild = (ownerData.relationship || 'Self') === 'Child';
  const autoChild = isChild ? getChildProfileByAge(memberAge) : null;

  const cleanMember = {
    id: ownerData.id || genId(),
    name: ownerData.name.trim(),
    relationship: ownerData.relationship || 'Self',
    dob: (ownerData.dob || '').trim(),
    age: memberAge,
    pan: (ownerData.pan || '').trim().toUpperCase(),
    aadhaar: (ownerData.aadhaar || '').trim(),
    ckyc: (ownerData.ckyc || '').trim(),
    email: (ownerData.email || '').trim(),
    phone: (ownerData.phone || '').trim(),
    occupation: ownerData.occupation || (autoChild ? autoChild.occupation : 'Executive / Salaried'),
    riskProfile: ownerData.riskProfile || (autoChild ? autoChild.riskProfile : 'Moderate'),
    taxRegime: (isChild && autoChild?.isMinor && (!ownerData.taxRegime || ownerData.taxRegime === 'New Regime (Sec 115BAC)'))
      ? autoChild.taxRegime 
      : (ownerData.taxRegime || (autoChild ? autoChild.taxRegime : 'New Regime (Sec 115BAC)')),
    emergencyContact: (ownerData.emergencyContact || '').trim(),
    nomineeName: (ownerData.nomineeName || '').trim(),
    notes: (ownerData.notes || '').trim(),
    photo: ownerData.photo || ownerData.avatar || '',
    avatar: ownerData.photo || ownerData.avatar || '',
    is_primary: isFirstOwner || Boolean(ownerData.is_primary) ? 1 : 0,
    created_at: ownerData.created_at || today()
  };

  let updatedOwners;
  if (isEditing) {
    updatedOwners = owners.map(o => {
      if (o.id === cleanMember.id) {
        return cleanMember;
      }
      if (cleanMember.is_primary) {
        return { ...o, is_primary: 0 };
      }
      return o;
    });
  } else {
    if (cleanMember.is_primary) {
      updatedOwners = owners.map(o => ({ ...o, is_primary: 0 })).concat(cleanMember);
    } else {
      updatedOwners = [...owners, cleanMember];
    }
  }

  // Ensure at least one primary
  if (!updatedOwners.some(o => o.is_primary)) {
    updatedOwners[0].is_primary = 1;
  }

  await db.set('owners', updatedOwners);

  // If there is only 1 member, ensure all assets are allocated to him
  if (updatedOwners.length === 1) {
    await autoAllocateIfSingleMember(db);
  }

  dispatchOwnershipSyncEvents();

  return {
    success: true,
    savedMember: cleanMember,
    owners: updatedOwners
  };
}
