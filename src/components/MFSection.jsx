import React, { useState, useEffect, useMemo, useContext } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import { DB } from '../utils/db';
import { genId, today } from '../utils/formatters';
import { SectionNavigationContext, IndianNumberInput, useModalScrollLock } from './SharedComponents';
import { validateImportFile, downloadImportTemplate, extractSheetRows, getImportRowVal, parseExcelDate } from '../utils/importSchemas';
import { exportStyledReport } from '../utils/excelStyler';
import { batchUpdateMutualFundNAVs, isDeviceOnline, subscribeToNetworkChanges } from '../utils/priceupdater';
import { ImportConfirmModal } from './ImportConfirmModal';
import ImportCASModal from './ImportCASModal';
import { ALL_MF_CATEGORIES, resolveFundCategory, inferCategoryFromFundName, buildCategoryAllocation } from '../utils/mfCategoryEngine';
import { getFamilyAvatar as getOwnerAvatar } from '../utils/avatarHelper';

const getCategoryBadgeClass = (subType) => {
  const st = (subType || '').toLowerCase();
  if (st.includes('large')) return 'bg-[#002d1f]/10 text-[#002d1f] border border-[#002d1f]/20';
  if (st.includes('mid')) return 'bg-[#725c00]/10 text-[#725c00] border border-[#725c00]/20';
  if (st.includes('small')) return 'bg-purple-900/10 text-purple-900 border border-purple-900/20';
  if (st.includes('multi asset') || st.includes('multi-asset')) return 'bg-cyan-900/10 text-cyan-900 border border-cyan-900/20';
  if (st.includes('flexi') || st.includes('multi')) return 'bg-blue-900/10 text-blue-900 border border-blue-900/20';
  if (st.includes('contra')) return 'bg-orange-900/10 text-orange-900 border border-orange-900/20';
  if (st.includes('value')) return 'bg-amber-800/10 text-amber-800 border border-amber-800/20';
  if (st.includes('elss')) return 'bg-emerald-800/10 text-emerald-800 border border-emerald-800/20';
  if (st.includes('index')) return 'bg-teal-900/10 text-teal-900 border border-teal-900/20';
  if (st.includes('debt') || st.includes('liquid') || st.includes('bond')) return 'bg-amber-900/10 text-amber-900 border border-amber-900/20';
  if (st.includes('hybrid') || st.includes('balanced')) return 'bg-indigo-900/10 text-indigo-900 border border-indigo-900/20';
  if (st.includes('sector') || st.includes('thematic') || st.includes('pharma') || st.includes('infra') || st.includes('tech')) return 'bg-rose-900/10 text-rose-900 border border-rose-900/20';
  if (st.includes('internat') || st.includes('global') || st.includes('us')) return 'bg-sky-900/10 text-sky-900 border border-sky-900/20';
  if (st.includes('gold') || st.includes('silver') || st.includes('commodit')) return 'bg-yellow-900/10 text-yellow-900 border border-yellow-900/20';
  return 'bg-[#002d1f]/10 text-[#002d1f] border border-[#002d1f]/20';
};

import { formatCurrencyLocalized, getCurrencySymbol, formatDateLocalized, getRegionVariant } from '../utils/localeConfig';

// Formatting regional currency
const fmtCurr = (val, compact = false, decimals = 0) => {
  return formatCurrencyLocalized(val, compact, decimals > 0);
};

export default function MFSection({ owners = [], showToast, onNavigateToSection, onNavigateToTab }) {
  const isUS = getRegionVariant() === 'US';
  const currencySymbol = getCurrencySymbol();
  const [data, setData] = useState(() => {
    const list = DB.get('mf') || [];
    let updated = false;
    const sanitized = list.map(item => {
      const currentCat = item.fundSubType || item.category;
      if (!currentCat || currentCat === 'Value / Contra' || currentCat === 'Others' || !ALL_MF_CATEGORIES.includes(currentCat)) {
        const { category: resolved } = resolveFundCategory(currentCat, item.schemeName || item.fundName);
        if (resolved && resolved !== currentCat) {
          updated = true;
          return {
            ...item,
            category: resolved,
            fundSubType: resolved,
            fundType: resolved === 'Debt' ? 'Debt' : (resolved === 'Hybrid' || resolved === 'Multi Asset' ? 'Hybrid' : (resolved === 'Gold/Commodity' ? 'Commodity' : (resolved === 'International' ? 'International' : 'Equity')))
          };
        }
      }
      return item;
    });
    if (updated) {
      DB.set('mf', sanitized);
    }
    return sanitized;
  });
  const [pendingImport, setPendingImport] = useState(null);
  const [showCasModal, setShowCasModal] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [selectedFund, setSelectedFund] = useState(null);
  const [search, setSearch] = useState('');

  useModalScrollLock(showModal || !!selectedFund || confirmClearAll || !!confirmDeleteId || !!pendingImport || showCasModal);
  const [filterCap, setFilterCap] = useState('ALL');
  const [filterOwner, setFilterOwner] = useState('ALL');
  const [isSyncingNavs, setIsSyncingNavs] = useState(false);
  const [isOnline, setIsOnline] = useState(() => isDeviceOnline());
  const [lastNavSyncTime, setLastNavSyncTime] = useState(() => new Date());
  const [navSyncProgress, setNavSyncProgress] = useState({ current: 0, total: 0 });

  const { goBack: backFn } = useContext(SectionNavigationContext) || {};

  const defaultForm = {
    owner_id: owners[0]?.id || 'owner_cm',
    folioNo: '',
    isin: '',
    fundHouse: '',
    schemeName: '',
    costValue: '',
    unitBalance: '',
    navDate: today(),
    nav: '',
    marketValue: '',
    fundType: 'Equity',
    fundSubType: 'Large Cap',
    category: 'Large Cap',
    investmentType: 'SIP',
    sipAmount: '',
    purchaseDate: today()
  };

  const [form, setForm] = useState(defaultForm);

  // Sync MF data from DB
  const loadDb = () => {
    const rows = DB.get('mf') || [];
    setData(rows);
  };

  useEffect(() => {
    loadDb();
  }, []);

  // Real-Time Live NAV Sync function using official AMFI / MFAPI endpoint
  const syncMutualFundNAVs = async (targetFunds = null, isAuto = false) => {
    const list = targetFunds || DB.get('mf') || data;
    if (!list || list.length === 0) {
      if (!isAuto && showToast) showToast("No mutual fund holdings found to sync", "info");
      return;
    }

    // Offline connectivity guard
    if (!isDeviceOnline()) {
      setIsOnline(false);
      if (!isAuto && showToast) {
        showToast("You are currently offline. Live NAV sync will automatically resume once internet is back.", "warning");
      }
      return;
    }

    setIsSyncingNavs(true);
    try {
      const res = await batchUpdateMutualFundNAVs(list, (curr, tot) => {
        setNavSyncProgress({ current: curr, total: tot });
      });
      if (res && res.updated && res.updated.length > 0) {
        const updatedMap = new Map(res.updated.map(u => [u.id, u]));
        const newList = list.map(item => updatedMap.get(item.id) || item);
        await DB.set('mf', newList);
        setData(newList);
        setLastNavSyncTime(new Date());
        setIsOnline(true);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
        }
        if (!isAuto && showToast) {
          showToast(`✅ Live NAVs updated for ${res.updated.length} mutual funds!`, 'success');
        }
      } else if (!isAuto && showToast) {
        showToast(`Holdings already up to date with latest available NAVs`, 'info');
      }
    } catch (err) {
      console.error('MF NAV sync error:', err);
      if (!isAuto && showToast) showToast(`Failed to update live NAVs: ${err.message}`, 'error');
    } finally {
      setIsSyncingNavs(false);
    }
  };

  // Live Auto-Sync for Real-Time Mutual Fund NAVs (Mount sync + 10m recurring interval + Auto-resume on internet reconnect)
  useEffect(() => {
    // 1. Subscribe to network online/offline events
    const unsubscribeNetwork = subscribeToNetworkChanges(
      // On Reconnect / Online
      () => {
        setIsOnline(true);
        const currentList = DB.get('mf') || [];
        if (currentList.length > 0) {
          syncMutualFundNAVs(currentList, true);
        }
      },
      // On Disconnect / Offline
      () => {
        setIsOnline(false);
      }
    );

    // 2. Tab focus / visibility change handler (catch up if 10m passed)
    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible' && isDeviceOnline()) {
        const currentList = DB.get('mf') || [];
        if (currentList.length > 0) {
          syncMutualFundNAVs(currentList, true);
        }
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    }

    if (!data || data.length === 0) {
      return () => {
        unsubscribeNetwork();
        window.removeEventListener('focus', handleVisibilityOrFocus);
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
        }
      };
    }
    
    // 3. Immediately sync on mount / load if online
    if (isDeviceOnline()) {
      const currentList = DB.get('mf') || [];
      syncMutualFundNAVs(currentList, true);
    }

    // 4. Regular 10-Minute Recurring Auto-Sync Interval
    const autoSyncInterval = setInterval(() => {
      if (isDeviceOnline()) {
        const list = DB.get('mf') || [];
        syncMutualFundNAVs(list, true);
      }
    }, 10 * 60 * 1000); // Exactly 10 minutes interval

    return () => {
      clearInterval(autoSyncInterval);
      unsubscribeNetwork();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      }
    };
  }, [data.length]);

  const handleInputChange = (field, value) => {
    setForm(prev => {
      const updated = { ...prev, [field]: value };
      // Auto-calculate marketValue if units and NAV present
      if ((field === 'unitBalance' || field === 'nav') && updated.unitBalance && updated.nav) {
        const u = Number(updated.unitBalance) || 0;
        const n = Number(updated.nav) || 0;
        updated.marketValue = (u * n).toFixed(2);
      }
      // Synchronize category, fundSubType, and fundType when user modifies category dropdown
      if (field === 'fundSubType' || field === 'category') {
        const cat = value;
        updated.fundSubType = cat;
        updated.category = cat;
        updated.fundType = cat === 'Debt'
          ? 'Debt'
          : (cat === 'Hybrid' || cat === 'Multi Asset')
            ? 'Hybrid'
            : (cat === 'Gold/Commodity')
              ? 'Commodity'
              : (cat === 'International')
                ? 'International'
                : 'Equity';
      }
      // STEP 6: Auto-suggest category from fund name when adding a new fund
      if (field === 'schemeName' && value && !editing) {
        const suggestedCat = inferCategoryFromFundName(value);
        if (suggestedCat && suggestedCat !== 'Others') {
          updated.fundSubType = suggestedCat;
          updated.category = suggestedCat;
          updated.fundType = suggestedCat === 'Debt'
            ? 'Debt'
            : (suggestedCat === 'Hybrid' || suggestedCat === 'Multi Asset')
              ? 'Hybrid'
              : (suggestedCat === 'Gold/Commodity')
                ? 'Commodity'
                : (suggestedCat === 'International')
                  ? 'International'
                  : 'Equity';
        }
      }
      return updated;
    });
  };

  // Handle Save Mutual Fund
  const handleSave = () => {
    if (!form.schemeName || !form.costValue || !form.marketValue) {
      if (showToast) showToast('Please fill all required fields', 'error');
      return;
    }

    const cost = Number(String(form.costValue).replace(/,/g, '')) || 0;
    const mkt = Number(String(form.marketValue).replace(/,/g, '')) || 0;
    const units = Number(String(form.unitBalance).replace(/,/g, '')) || 0;
    const navVal = Number(String(form.nav).replace(/,/g, '')) || (units > 0 ? mkt / units : 0);
    const sipVal = Number(String(form.sipAmount).replace(/,/g, '')) || 0;

    const chosenCat = form.fundSubType || form.category || 'Large Cap';
    const computedFundType = form.fundType || (chosenCat === 'Debt'
      ? 'Debt'
      : (chosenCat === 'Hybrid' || chosenCat === 'Multi Asset')
        ? 'Hybrid'
        : (chosenCat === 'Gold/Commodity')
          ? 'Commodity'
          : (chosenCat === 'International')
            ? 'International'
            : 'Equity');

    const payload = {
      ...form,
      fundSubType: chosenCat,
      category: chosenCat,
      fundType: computedFundType,
      costValue: cost,
      marketValue: mkt,
      unitBalance: units,
      nav: navVal,
      sipAmount: sipVal,
      gain: mkt - cost,
      gainPct: cost > 0 ? ((mkt - cost) / cost) * 100 : 0
    };

    let updatedList = [];
    if (editing) {
      updatedList = data.map(r => r.id === editing.id ? { ...payload, id: editing.id } : r);
    } else {
      updatedList = [{ ...payload, id: genId() }, ...data];
    }

    DB.set('mf', updatedList);
    setData(updatedList);
    setShowModal(false);
    setEditing(null);
    setForm(defaultForm);
    if (showToast) showToast(editing ? 'Mutual Fund scheme updated successfully!' : 'Mutual Fund scheme added successfully!', 'success');
  };

  // Handle Delete
  const handleDelete = (id) => {
    const updatedList = data.filter(r => r.id !== id);
    DB.set('mf', updatedList);
    setData(updatedList);
    setConfirmDeleteId(null);
    if (selectedFund && selectedFund.id === id) setSelectedFund(null);
    if (showToast) showToast('Mutual Fund record deleted successfully', 'success');
  };

  const handleClearAll = () => {
    DB.set('mf', []);
    setData([]);
    setConfirmClearAll(false);
    setSelectedFund(null);
    if (showToast) showToast('All Mutual Fund holdings deleted successfully', 'success');
  };

  // Excel / CSV Importer Parser
  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const dataBuffer = new Uint8Array(evt.target.result);
        const wb = XLSX.read(dataBuffer, { type: 'array', cellDates: true });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const rows = extractSheetRows(ws);

        const validation = validateImportFile(rows, 'mutualFunds');
        if (!validation.valid) {
          if (showToast) showToast(validation.error, 'error');
          return;
        }
        if (validation.unrecognizedColumns.length > 0) {
          if (showToast) showToast(`Unrecognized columns ignored: ${validation.unrecognizedColumns.join(', ')}`, 'warning');
        }

        const primaryOwner = owners.find(o => o.is_primary) || owners[0] || { id: 'owner_cm', name: 'CM' };

        const importedFunds = rows.map((r, index) => {
          const schemeName = getImportRowVal(r, 'Fund Name', 'mutualFunds') || `MF Scheme #${index + 1}`;
          
          let fundHouse = getImportRowVal(r, 'Fund House', 'mutualFunds');
          if (!fundHouse) {
            const sUpper = String(schemeName).toUpperCase();
            if (sUpper.includes('MIRAE')) fundHouse = 'Mirae Asset Mutual Fund';
            else if (sUpper.includes('AXIS')) fundHouse = 'Axis Mutual Fund';
            else if (sUpper.includes('PARAG') || sUpper.includes('PPFAS')) fundHouse = 'PPFAS Mutual Fund';
            else if (sUpper.includes('SBI')) fundHouse = 'SBI Mutual Fund';
            else if (sUpper.includes('HDFC')) fundHouse = 'HDFC Mutual Fund';
            else if (sUpper.includes('ICICI')) fundHouse = 'ICICI Prudential Mutual Fund';
            else if (sUpper.includes('NIPPON')) fundHouse = 'Nippon India Mutual Fund';
            else fundHouse = String(schemeName).split(' ')[0] + ' Mutual Fund';
          }

          const folioNo = String(getImportRowVal(r, 'Folio No', 'mutualFunds') || getImportRowVal(r, 'Folio Number', 'mutualFunds') || `FOL-${1000 + index}`);
          const isin = String(getImportRowVal(r, 'ISIN', 'mutualFunds') || `INF${index}001`);
          
          // STEP 3: Multi-tier category resolution
          const rawCategory = getImportRowVal(r, 'Category', 'mutualFunds');
          const { category: resolvedCategory, source: categorySource } = resolveFundCategory(rawCategory, schemeName);

          const units = Number(String(getImportRowVal(r, 'Units', 'mutualFunds') || 0).replace(/[^0-9.]/g, '')) || 0;
          const purNav = Number(String(getImportRowVal(r, 'Purchase NAV', 'mutualFunds') || 0).replace(/[^0-9.]/g, '')) || 0;
          const currNav = Number(String(getImportRowVal(r, 'Current NAV', 'mutualFunds') || 0).replace(/[^0-9.]/g, '')) || 0;

          let costValue = Number(String(getImportRowVal(r, 'Investment Amount', 'mutualFunds') || 0).replace(/[^0-9.]/g, '')) || 0;
          if (costValue === 0 && units > 0 && purNav > 0) {
            costValue = units * purNav;
          }

          let marketValue = Number(String(getImportRowVal(r, 'Current Value', 'mutualFunds') || getImportRowVal(r, 'Market Value', 'mutualFunds') || 0).replace(/[^0-9.]/g, '')) || 0;
          if (marketValue === 0 && units > 0 && currNav > 0) {
            marketValue = units * currNav;
          } else if (marketValue === 0) {
            marketValue = costValue;
          }

          const nav = currNav || (units > 0 ? marketValue / units : purNav);
          const sipAmount = Number(String(getImportRowVal(r, 'SIP Amount', 'mutualFunds') || 0).replace(/[^0-9.]/g, '')) || 0;
          const invType = getImportRowVal(r, 'Investment Type', 'mutualFunds') || (sipAmount > 0 ? 'SIP' : 'Lumpsum');

          const rawDate = getImportRowVal(r, 'Purchase Date', 'mutualFunds');
          const pDate = parseExcelDate(rawDate, today());

          const ownerCode = getImportRowVal(r, 'Owner', 'mutualFunds');
          let matchedOwnerId = primaryOwner.id;
          if (ownerCode) {
            const found = owners.find(o => o.name?.toLowerCase().includes(String(ownerCode).toLowerCase()) || o.id === ownerCode);
            if (found) matchedOwnerId = found.id;
          }

          const fundType = resolvedCategory === 'Debt'
            ? 'Debt'
            : (resolvedCategory === 'Hybrid' || resolvedCategory === 'Multi Asset')
              ? 'Hybrid'
              : (resolvedCategory === 'Gold/Commodity')
                ? 'Commodity'
                : (resolvedCategory === 'International')
                  ? 'International'
                  : 'Equity';

          return {
            id: `mf_${Date.now()}_${index}`,
            owner_id: matchedOwnerId,
            fileOwner: ownerCode || '',
            ownerCode: ownerCode || '',
            folioNo,
            isin,
            fundHouse,
            schemeName,
            costValue,
            marketValue,
            unitBalance: units,
            nav,
            navDate: today(),
            purchaseDate: pDate,
            rawCategory: rawCategory || '',
            category: resolvedCategory,
            fundSubType: resolvedCategory,
            fundType,
            categorySource,
            investmentType: invType,
            sipAmount,
            gain: marketValue - costValue,
            gainPct: costValue > 0 ? ((marketValue - costValue) / costValue) * 100 : 0
          };
        });

        if (importedFunds.length === 0) {
          if (showToast) showToast("No valid records found in file", "error");
          return;
        }

        // Open rich allocation modal
        setPendingImport({
          fileName: file.name,
          importedItems: importedFunds,
          existingCount: data.length
        });
      } catch (err) {
        console.error('MF Import error:', err);
        if (showToast) showToast('Error parsing file. Please check format.', 'error');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleConfirmImportAllocation = (result) => {
    if (!pendingImport) return;
    const allocatedItems = result?.allocatedItems || pendingImport.importedItems;
    const importMode = result?.importMode || (data.length > 0 ? 'append' : 'replace');
    const targetOwnerName = result?.selectedOwner?.name || 'Assigned Family Member';

    let finalData = [];
    if (importMode === 'replace') {
      finalData = allocatedItems;
    } else {
      // Step 4: Intelligent per-owner merge detection
      let updatedList = [...data];
      let mergedCount = 0;
      let insertedCount = 0;

      allocatedItems.forEach(newItem => {
        // Match existing holding by (schemeName / isin / folio) under the ASSIGNED owner
        const existingIdx = updatedList.findIndex(existing => {
          const matchOwner = String(existing.owner_id) === String(newItem.owner_id);
          if (!matchOwner) return false;

          const matchIsin = existing.isin && newItem.isin && existing.isin.toUpperCase() === newItem.isin.toUpperCase();
          const matchFolio = existing.folioNo && newItem.folioNo && existing.folioNo !== 'N/A' && newItem.folioNo !== 'N/A' && existing.folioNo.trim().toLowerCase() === newItem.folioNo.trim().toLowerCase();
          const matchName = (existing.schemeName || existing.fundName || '').trim().toLowerCase() === (newItem.schemeName || newItem.fundName || '').trim().toLowerCase();

          return (matchIsin && matchFolio) || (matchFolio && matchName) || matchIsin || matchName;
        });

        if (existingIdx >= 0) {
          // Merge with existing position under the SAME owner
          const prev = updatedList[existingIdx];
          const prevUnits = Number(prev.unitBalance || prev.units) || 0;
          const newUnits = Number(newItem.unitBalance || newItem.units) || 0;
          const totalUnits = prevUnits + newUnits;
          
          const prevCost = Number(prev.costValue || prev.investedAmount) || 0;
          const newCost = Number(newItem.costValue || newItem.investedAmount) || 0;
          const totalCost = prevCost + newCost;

          const latestNav = Number(newItem.nav || newItem.currentNav || prev.nav) || 0;
          const totalMarket = totalUnits > 0 && latestNav > 0 ? totalUnits * latestNav : ((Number(prev.marketValue) || 0) + (Number(newItem.marketValue) || 0));

          updatedList[existingIdx] = {
            ...prev,
            ...newItem,
            id: prev.id,
            owner_id: prev.owner_id,
            unitBalance: totalUnits,
            costValue: totalCost,
            marketValue: totalMarket,
            nav: latestNav,
            gain: totalMarket - totalCost,
            gainPct: totalCost > 0 ? ((totalMarket - totalCost) / totalCost) * 100 : 0
          };
          mergedCount++;
        } else {
          // Insert as separate holding under the assigned owner
          updatedList.push(newItem);
          insertedCount++;
        }
      });
      finalData = updatedList;
    }

    DB.set('mf', finalData);
    setData(finalData);
    setPendingImport(null);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    }

    const totalMarketVal = allocatedItems.reduce((s, it) => s + (Number(it.marketValue) || 0), 0);
    if (showToast) {
      showToast(`Successfully imported ${allocatedItems.length} Mutual Funds (${fmtCurr(totalMarketVal)})! Updating live NAVs...`, 'success');
    }
    // Automatically fetch real-time official NAVs from AMFI / MFAPI
    syncMutualFundNAVs(finalData, false);
  };

  // Handle CAS PDF Import Completion (with intelligent merge logic)
  const handleCasImportComplete = ({ importedSchemes, ownerId, ownerName, mergeMode }) => {
    if (!importedSchemes || importedSchemes.length === 0) return;

    const sanitizedSchemes = importedSchemes.map(s => {
      const { category: resolvedCat } = resolveFundCategory(s.fundSubType || s.category, s.schemeName || s.fundName);
      const cat = resolvedCat || s.fundSubType || 'Flexi Cap';
      return {
        ...s,
        category: cat,
        fundSubType: cat,
        fundType: cat === 'Debt'
          ? 'Debt'
          : (cat === 'Hybrid' || cat === 'Multi Asset')
            ? 'Hybrid'
            : (cat === 'Gold/Commodity')
              ? 'Commodity'
              : (cat === 'International')
                ? 'International'
                : 'Equity'
      };
    });

    let updatedList = [...data];
    let updatedCount = 0;
    let insertedCount = 0;

    if (mergeMode === 'merge') {
      sanitizedSchemes.forEach(newScheme => {
        // Match existing scheme by ISIN, Folio No, or Scheme Name under this owner
        const existingIdx = updatedList.findIndex(item => {
          const matchOwner = String(item.owner_id) === String(ownerId);
          if (!matchOwner) return false;

          const matchIsin = item.isin && newScheme.isin && item.isin.toUpperCase() === newScheme.isin.toUpperCase();
          const matchFolio = item.folioNo && newScheme.folioNo && item.folioNo !== 'N/A' && newScheme.folioNo !== 'N/A' && item.folioNo.trim().toLowerCase() === newScheme.folioNo.trim().toLowerCase();
          const matchName = (item.schemeName || item.fundName || '').trim().toLowerCase() === (newScheme.schemeName || newScheme.fundName || '').trim().toLowerCase();

          return (matchIsin && matchFolio) || (matchFolio && matchName) || matchIsin || matchName;
        });

        if (existingIdx >= 0) {
          // Replace with freshly parsed position while preserving custom DB ID and user notes
          const prev = updatedList[existingIdx];
          updatedList[existingIdx] = {
            ...prev,
            ...newScheme,
            id: prev.id,
            owner_id: ownerId
          };
          updatedCount++;
        } else {
          updatedList.unshift(newScheme);
          insertedCount++;
        }
      });
    } else {
      // Replace only this owner's funds
      const otherOwnersFunds = updatedList.filter(item => String(item.owner_id) !== String(ownerId));
      updatedList = [...sanitizedSchemes, ...otherOwnersFunds];
      insertedCount = sanitizedSchemes.length;
    }

    DB.set('mf', updatedList);
    setData(updatedList);
    setShowCasModal(false);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    }

    if (showToast) {
      const msg = mergeMode === 'merge'
        ? `CAS Statement imported: Updated ${updatedCount} and added ${insertedCount} schemes for ${ownerName || 'selected member'}! Updating live NAVs...`
        : `CAS Statement imported: Replaced portfolio with ${insertedCount} schemes for ${ownerName || 'selected member'}! Updating live NAVs...`;
      showToast(msg, 'success');
    }
    // Automatically update latest NAVs
    syncMutualFundNAVs(updatedList, false);
  };

  // Export Excel
  const handleExport = () => {
    if (!data.length) {
      if (showToast) showToast("No mutual fund holdings to export", "info");
      return;
    }
    const headers = [
      'Scheme Name',
      'Fund House',
      'Category',
      'Owner',
      'Folio Number',
      'Units',
      `Purchase NAV (${currencySymbol})`,
      `Current NAV (${currencySymbol})`,
      `Invested Amount (${currencySymbol})`,
      `Current Value (${currencySymbol})`,
      `Unrealized Gain / Loss (${currencySymbol})`,
      'Return (%)',
      'Investment Type',
      `Monthly SIP (${currencySymbol})`,
      'Purchase Date'
    ];

    let totalCost = 0;
    let totalMkt = 0;
    let totalSip = 0;

    const rows = data.map(r => {
      const owner = owners.find(o => o.id === r.owner_id);
      const cost = Number(r.costValue) || 0;
      const mkt = Number(r.marketValue) || 0;
      const gain = mkt - cost;
      const gainPct = cost > 0 ? (gain / cost) * 100 : 0;
      const sip = Number(r.sipAmount) || 0;
      const resolvedCatObj = resolveFundCategory(r.category || r.fundSubType, r.schemeName);
      const resolvedCat = resolvedCatObj?.category || r.category || r.fundSubType || 'Others';

      totalCost += cost;
      totalMkt += mkt;
      totalSip += sip;

      return [
        r.schemeName,
        r.fundHouse || '—',
        resolvedCat,
        owner ? owner.name : 'Primary Member',
        r.folioNo || '—',
        Number(r.unitBalance) || 0,
        Number(r.purchasePrice || r.avgNav || (r.unitBalance > 0 ? (cost / r.unitBalance) : 0)).toFixed(2),
        Number(r.nav || 0).toFixed(2),
        cost,
        mkt,
        gain,
        `${gainPct >= 0 ? '+' : ''}${gainPct.toFixed(2)}%`,
        r.investmentType || 'SIP',
        sip,
        r.purchaseDate || '—'
      ];
    });

    const totalGain = totalMkt - totalCost;
    const totalGainPct = totalCost > 0 ? (totalGain / totalCost) * 100 : 0;

    const summaryRow = [
      'TOTAL / PORTFOLIO',
      `${data.length} Funds`,
      '',
      '',
      '',
      '',
      '',
      '',
      totalCost,
      totalMkt,
      totalGain,
      `${totalGainPct >= 0 ? '+' : ''}${totalGainPct.toFixed(2)}%`,
      '',
      totalSip,
      ''
    ];

    exportStyledReport({
      filename: `MyCFO_Mutual_Funds_${today()}.xlsx`,
      sheetName: 'Mutual Funds',
      title: 'MyCFO — Mutual Funds Portfolio Report',
      subtitle: `Summary: ${data.length} holdings | Valuation: ${currencySymbol}${totalMkt.toLocaleString(isUS ? 'en-US' : 'en-IN', { maximumFractionDigits: 2 })} | Generated on ${formatDateLocalized(today())}`,
      headers,
      rows,
      summaryRow,
      columnMeta: {
        5: { align: 'right' },
        6: { align: 'right' },
        7: { align: 'right' },
        8: { align: 'right' },
        9: { align: 'right' },
        10: { align: 'right', type: 'gainLoss' },
        11: { align: 'right', type: 'gainLoss' },
        12: { align: 'center' },
        13: { align: 'right' },
        14: { align: 'center' }
      }
    });

    if (showToast) showToast("Mutual Fund holdings exported to Excel successfully!", "success");
  };

  // Standardized Formulas & Summary Metrics Computation
  const summaryMetrics = useMemo(() => {
    let totalCost = 0;
    let totalMarket = 0;
    let monthlySIP = 0;
    let weightedCagrSum = 0;
    let totalWeight = 0;

    // STEP 7: Guarded Category Allocation
    const capBreakdown = buildCategoryAllocation(data);
    const amcBreakdown = {};

    data.forEach(r => {
      const cost = Number(r.costValue) || 0;
      const mkt = Number(r.marketValue) || 0;
      const sip = Number(r.sipAmount) || 0;
      const amc = r.fundHouse || 'Other AMC';

      totalCost += cost;
      totalMarket += mkt;
      monthlySIP += sip;

      // AMC concentration
      amcBreakdown[amc] = (amcBreakdown[amc] || 0) + mkt;

      // Compound return / CAGR estimate per fund
      if (cost > 0 && mkt > 0) {
        const yearsHeld = 3; // Standard 3-year trailing horizon approximation
        const cagr = (Math.pow(mkt / cost, 1 / yearsHeld) - 1) * 100;
        weightedCagrSum += mkt * cagr;
        totalWeight += mkt;
      }
    });

    const totalGain = totalMarket - totalCost;
    const gainPct = totalCost > 0 ? (totalGain / totalCost) * 100 : 0;
    const weightedCAGR = totalWeight > 0 ? (weightedCagrSum / totalWeight) : 0;

    // Age-Based Asset Allocation Intelligence (Rule of 110)
    const validAges = owners.map(o => Number(o.age)).filter(a => !isNaN(a) && a > 0);
    const avgAge = validAges.length > 0 ? Math.round(validAges.reduce((s, a) => s + a, 0) / validAges.length) : 38;
    
    // Ideal Age-Adjusted Equity Target % = 110 - Avg Age
    const targetEquityPct = Math.max(20, Math.min(90, 110 - avgAge));
    
    // Actual Equity Valuation across All Asset Classes
    const allSavings = (DB.get("savings") || []).reduce((s, a) => s + Number(a.balance || 0), 0);
    const allFD = (DB.get("fd") || []).reduce((s, a) => s + Number(a.principal || 0), 0);
    const allStocks = (DB.get("stocks") || []).reduce((s, a) => s + Number(a.qty || 0) * Number(a.cmp || 0), 0);
    const allBonds = (DB.get("bonds") || []).reduce((s, a) => s + Number(a.valueAtMarket || 0), 0);
    const allCommodities = (DB.get("commodities") || []).reduce((s, a) => s + Number(a.amount || 0), 0);
    const allProperty = (DB.get("property") || []).reduce((s, a) => s + Number(a.marketValue || 0), 0);
    const allRetirals = (DB.get("retirals") || []).reduce((s, a) => s + Number(a.currentAmount || 0), 0);
    const allPMS = (DB.get("pms") || []).reduce((s, a) => s + Number(a.currentAmount || 0), 0);

    const grandTotalAssets = allSavings + allFD + allStocks + totalMarket + allBonds + allCommodities + allProperty + allRetirals + allPMS;
    const equityAssetsVal = allStocks + totalMarket + allPMS;
    const actualEquityPct = grandTotalAssets > 0 ? Number(((equityAssetsVal / grandTotalAssets) * 100).toFixed(1)) : 0;

    // Market Cap Allocations in %
    const largeCapPct = totalMarket > 0 ? ((capBreakdown['Large Cap'] || 0) / totalMarket) * 100 : 0;
    const midCapPct = totalMarket > 0 ? ((capBreakdown['Mid Cap'] || 0) / totalMarket) * 100 : 0;
    const smallCapPct = totalMarket > 0 ? ((capBreakdown['Small Cap'] || 0) / totalMarket) * 100 : 0;
    const flexiCapPct = totalMarket > 0 ? (((capBreakdown['Flexi Cap'] || 0) + (capBreakdown['Multi Cap'] || 0)) / totalMarket) * 100 : 0;
    const valuePct = totalMarket > 0 ? ((capBreakdown['Value'] || 0) / totalMarket) * 100 : 0;
    const contraPct = totalMarket > 0 ? ((capBreakdown['Contra'] || 0) / totalMarket) * 100 : 0;
    const elssPct = totalMarket > 0 ? ((capBreakdown['ELSS'] || 0) / totalMarket) * 100 : 0;
    const indexPct = totalMarket > 0 ? ((capBreakdown['Index'] || 0) / totalMarket) * 100 : 0;
    const debtPct = totalMarket > 0 ? (((capBreakdown['Debt'] || 0) + (capBreakdown['Hybrid'] || 0)) / totalMarket) * 100 : 0;

    // AMC Concentration Check
    let topAMC = null;
    let topAMCPct = 0;
    Object.entries(amcBreakdown).forEach(([amc, mkt]) => {
      const pct = totalMarket > 0 ? (mkt / totalMarket) * 100 : 0;
      if (pct > topAMCPct) {
        topAMCPct = pct;
        topAMC = amc;
      }
    });

    return {
      totalCost,
      totalMarket,
      totalGain,
      gainPct,
      monthlySIP,
      weightedCAGR,
      capBreakdown,
      amcBreakdown,
      avgAge,
      targetEquityPct,
      actualEquityPct,
      grandTotalAssets,
      largeCapPct,
      midCapPct,
      smallCapPct,
      flexiCapPct,
      valuePct,
      contraPct,
      elssPct,
      indexPct,
      debtPct,
      topAMC,
      topAMCPct: Math.round(topAMCPct)
    };
  }, [data, owners]);

  // Family Member Ownership Breakdown
  const ownerBreakdown = useMemo(() => {
    const totals = {};
    data.forEach(r => {
      const ownerId = r.owner_id || owners[0]?.id || 'owner_cm';
      totals[ownerId] = (totals[ownerId] || 0) + (Number(r.marketValue) || 0);
    });

    const grandTotal = Object.values(totals).reduce((s, v) => s + v, 0) || 1;

    return owners.map(owner => {
      const amt = totals[owner.id] || 0;
      const pct = (amt / grandTotal) * 100;
      const initials = (owner.name || "").split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2) || "FM";
      return { owner, initials, amt, pct: pct.toFixed(1) };
    }).sort((a, b) => b.amt - a.amt);
  }, [data, owners]);

  // Filtered Mutual Funds List
  const filteredFunds = useMemo(() => {
    return data.filter(r => {
      const matchSearch = r.schemeName?.toLowerCase().includes(search.toLowerCase()) ||
        r.fundHouse?.toLowerCase().includes(search.toLowerCase()) ||
        r.folioNo?.toLowerCase().includes(search.toLowerCase()) ||
        r.isin?.toLowerCase().includes(search.toLowerCase());

      const itemCat = r.fundSubType || r.category || inferCategoryFromFundName(r.schemeName);
      const matchCap = filterCap === 'ALL' || itemCat === filterCap || r.fundSubType === filterCap || r.category === filterCap;
      const matchOwner = filterOwner === 'ALL' || r.owner_id === filterOwner;

      return matchSearch && matchCap && matchOwner;
    });
  }, [data, search, filterCap, filterOwner]);

  return (
    <div className="w-full text-[#191c1a] antialiased">
      <div className="w-full py-2">

        {/* Breadcrumb Navigation: Assets > Mutual Funds */}
        <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-2 text-xs text-[#404944]">
          <button
            type="button"
            onClick={() => {
              if (onNavigateToSection) onNavigateToSection('assets');
              if (onNavigateToTab) onNavigateToTab('assets');
            }}
            className="text-[#004532] hover:text-[#002d1f] font-bold hover:underline transition-colors bg-transparent border-none cursor-pointer p-0"
          >
            Assets
          </button>
          <span className="text-[#bec9c2] font-semibold">›</span>
          <span className="font-bold text-[#191c1a]">Mutual Funds</span>
        </nav>

        {/* Header Section */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Mutual Funds Management</h1>
            <p className="text-sm text-[#404944] mt-1">
              Track equity &amp; debt mutual funds, SIP cashflows, market cap distribution, and age-based intelligence.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto pb-1 max-w-full">
            <button
              type="button"
              onClick={() => syncMutualFundNAVs(null, false)}
              disabled={isSyncingNavs || data.length === 0}
              className={`inline-flex items-center gap-1.5 px-3 py-2 border rounded-xl font-bold text-xs transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0 ${
                isSyncingNavs 
                  ? 'bg-emerald-50 border-emerald-300 text-[#004532]' 
                  : !isOnline
                  ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                  : 'bg-white border-[#004532]/30 text-[#004532] hover:bg-[#e1f0da] hover:border-[#004532]'
              } disabled:opacity-50`}
              title={
                !isOnline 
                  ? "Offline — Live NAV sync will automatically resume once internet reconnects" 
                  : `Sync latest official NAVs from AMFI / MFAPI (Auto-syncs every 10 mins). Last synced: ${lastNavSyncTime.toLocaleTimeString(isUS ? 'en-US' : 'en-IN')}`
              }
            >
              <span className={`material-symbols-outlined text-[17px] ${!isOnline ? 'text-amber-700' : 'text-[#004532]'} ${isSyncingNavs ? 'animate-spin' : ''}`}>
                {!isOnline ? 'wifi_off' : 'sync'}
              </span>
              <span>{isSyncingNavs ? "Syncing NAVs..." : (!isOnline ? "Offline (Queued)" : "Sync Live NAVs")}</span>
            </button>

            {data.length > 0 && (
              <button 
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-rose-200 bg-rose-50/90 text-rose-700 hover:bg-rose-100 hover:border-rose-300 rounded-xl font-semibold text-xs cursor-pointer transition-all shadow-2xs whitespace-nowrap shrink-0"
                title="Delete all mutual fund holdings"
              >
                <span className="material-symbols-outlined text-[17px]">delete_sweep</span>
                <span>Delete All</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCasModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#eef8f2] text-[#004532] border border-[#004532]/25 hover:bg-[#d8efe2] hover:border-[#004532]/40 rounded-xl font-semibold text-xs transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="Import Consolidated Account Statement (CAS) PDF"
            >
              <span className="material-symbols-outlined text-[17px]">lock</span>
              <span>Import CAS (PDF)</span>
            </button>

            <button
              type="button"
              onClick={() => downloadImportTemplate('mutualFunds')}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="Download spreadsheet template for Mutual Funds"
            >
              <span className="material-symbols-outlined text-[17px] text-[#004532]">description</span>
              <span>Download Template</span>
            </button>

            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[17px] text-[#004532]">download</span>
              <span>Export Report</span>
            </button>

            <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0">
              <span className="material-symbols-outlined text-[17px] text-[#004532]">upload_file</span>
              <span>Import Holdings</span>
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImport} className="hidden" />
            </label>

            <button 
              type="button"
              onClick={() => {
                setEditing(null);
                setForm(defaultForm);
                setShowModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-xl font-bold text-xs transition-all hover:bg-[#004532] shadow-xs hover:shadow active:scale-95 cursor-pointer border-none whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Add Mutual Fund</span>
            </button>
          </div>
        </header>

        {/* 5-KPI Metric Grid (Matching Savings Management Card Design) */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 mb-8">
          
          {/* KPI 1: TOTAL MARKET VALUE */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">TOTAL MARKET VALUE</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#002d1f] tracking-tight">
                {fmtCurr(summaryMetrics.totalMarket, true)}
              </h3>
              <p className="text-[#1b6b51] text-[10px] font-bold mt-2">
                +{summaryMetrics.gainPct.toFixed(1)}% Absolute Return
              </p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#002d1f]" style={{ width: `${Math.min(100, Math.max(0, (summaryMetrics.totalCost / (summaryMetrics.totalMarket || 1)) * 100))}%` }}></div>
            </div>
          </div>

          {/* KPI 2: INVESTED CAPITAL */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">INVESTED CAPITAL</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {fmtCurr(summaryMetrics.totalCost, true)}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">
                {data.length} Active Schemes
              </p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#1b6b51]" style={{ width: '100%' }}></div>
            </div>
          </div>

          {/* KPI 3: UNREALIZED GAIN */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">TOTAL UNREALIZED GAIN</p>
            <div className="flex flex-col mt-2">
              <h3 className={`text-2xl font-black tracking-tight ${summaryMetrics.totalGain >= 0 ? 'text-[#1b6b51]' : 'text-red-600'}`}>
                {summaryMetrics.totalGain >= 0 ? '+' : ''}{fmtCurr(summaryMetrics.totalGain, true)}
              </h3>
              <p className={`text-[10px] font-bold mt-2 ${summaryMetrics.totalGain >= 0 ? 'text-[#1b6b51]' : 'text-red-600'}`}>
                {summaryMetrics.totalGain >= 0 ? '+' : ''}{summaryMetrics.gainPct.toFixed(1)}%
              </p>
            </div>
            <div className="mt-4 flex items-center gap-1 text-[10px] font-bold text-[#1b6b51]">
              <span className="material-symbols-outlined text-[14px]">trending_up</span>
              <span>Equity Alpha</span>
            </div>
          </div>

          {/* KPI 4: WEIGHTED PORTFOLIO CAGR */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">WEIGHTED PORTFOLIO CAGR</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#725c00] tracking-tight">
                {summaryMetrics.weightedCAGR.toFixed(1)}% p.a.
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">Trailing Horizon</p>
            </div>
            <p className="mt-4 text-[#404944] text-[10px] font-semibold">
              Benchmark: Nifty 500 (14.2%)
            </p>
          </div>

          {/* KPI 5: MONTHLY SIP CASHFLOW */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">MONTHLY SIP CASHFLOW</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#002d1f] tracking-tight">
                {fmtCurr(summaryMetrics.monthlySIP)} / mo
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">Active Auto-Debits</p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#002d1f]" style={{ width: summaryMetrics.monthlySIP > 0 ? '100%' : '0%' }}></div>
            </div>
          </div>

        </div>

        {/* PMS-STYLE DARK EMERALD AI MUTUAL FUND INTELLIGENCE HUB (Savings Page Theme) */}
        <div className="bg-[#002d1f] text-white rounded-xl p-6 shadow-md mb-8 border border-[#004532]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-[#b3efd4]/20 pb-3">
            <div className="flex items-center gap-3 text-[#b3efd4]">
              <span className="material-symbols-outlined">psychology</span>
              <h3 className="text-xs font-black uppercase tracking-wider">AI Mutual Fund &amp; Age Allocation Intelligence</h3>
            </div>
            <div className="flex items-center gap-2 bg-[#004532] px-3 py-1 rounded-full border border-[#b3efd4]/30 w-fit">
              <span className="material-symbols-outlined text-xs text-[#b3efd4]">shield</span>
              <span className="text-[11px] font-bold text-[#b3efd4] tracking-wide">
                Age Equity Target: {summaryMetrics.targetEquityPct}% vs Actual: {summaryMetrics.actualEquityPct}%
              </span>
            </div>
          </div>

          <ul className="space-y-4">
            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">family_restroom</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Family Age Capacity (Avg Age: {summaryMetrics.avgAge} yrs):</strong> According to institutional age benchmarks (Rule of 110), your target equity exposure is <strong>{summaryMetrics.targetEquityPct}%</strong> of total net worth. Current actual equity allocation across Mutual Funds &amp; Stocks is <strong>{summaryMetrics.actualEquityPct}%</strong> (<strong>{fmtCurr(summaryMetrics.totalMarket, true)}</strong> in Mutual Funds out of <strong>{fmtCurr(summaryMetrics.grandTotalAssets, true)}</strong> net worth).
              </p>
            </li>

            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">pie_chart</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Market Cap Distribution:</strong> Portfolio is allocated into <strong>{summaryMetrics.largeCapPct.toFixed(0)}% Large Cap</strong> (Core Stability), <strong>{summaryMetrics.midCapPct.toFixed(0)}% Mid Cap</strong> (Growth), <strong>{summaryMetrics.smallCapPct.toFixed(0)}% Small Cap</strong> (Aggressive Alpha), <strong>{summaryMetrics.flexiCapPct.toFixed(0)}% Flexi/ELSS</strong>, and <strong>{summaryMetrics.debtPct.toFixed(0)}% Debt/Hybrid</strong>.
              </p>
            </li>

            {summaryMetrics.topAMC && (
              <li className="flex items-start gap-3">
                <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">domain</span>
                <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                  <strong>AMC Concentration:</strong> Peak fund house exposure is <strong>{summaryMetrics.topAMCPct}% in {summaryMetrics.topAMC}</strong>. {summaryMetrics.topAMCPct >= 35 ? 'Consider routing new SIP cashflows into alternative AMCs to lower operational risk.' : 'AMC exposure is well-diversified across multiple fund houses.'}
                </p>
              </li>
            )}
          </ul>

          {/* Sub-Card Strategy Section */}
          <div className="mt-6 pt-6 border-t border-[#b3efd4]/20">
            <div className="flex items-start gap-3 p-4 bg-[#004532]/60 rounded-lg border border-[#b3efd4]/20">
              <span className="material-symbols-outlined text-[#b3efd4]">lightbulb</span>
              <div>
                <h4 className="uppercase tracking-wider mb-1 text-[#b3efd4] text-xs font-black">
                  SIP &amp; Age-Adjusted Growth Strategy
                </h4>
                {summaryMetrics.smallCapPct > 35 ? (
                  <p className="opacity-90 text-xs text-[#eff1ee] m-0">
                    <strong>Rebalancing Opportunity:</strong> Small Cap allocation ({summaryMetrics.smallCapPct.toFixed(0)}%) is currently high for family average age ({summaryMetrics.avgAge} yrs). Consider routing new monthly SIP cashflows (<strong>{fmtCurr(summaryMetrics.monthlySIP)}/mo</strong>) into Large Cap / Flexi Cap index funds for lower volatility.
                  </p>
                ) : summaryMetrics.monthlySIP > 0 ? (
                  <p className="opacity-90 text-xs text-[#eff1ee] m-0">
                    <strong>SIP Cashflow Optimization:</strong> Active monthly SIP auto-debits total <strong>{fmtCurr(summaryMetrics.monthlySIP)} / mo</strong> ({fmtCurr(summaryMetrics.monthlySIP * 12)} / yr). Your weighted portfolio CAGR is compounding at <strong>{summaryMetrics.weightedCAGR.toFixed(1)}% p.a.</strong>
                  </p>
                ) : (
                  <p className="opacity-90 text-xs text-[#eff1ee] m-0">
                    <strong>SIP Recommendation:</strong> No monthly SIPs registered yet. Setting up systematic investment plans (SIP) helps rupee-cost-average market cycles and compound wealth towards retirement.
                  </p>
                )}
              </div>
            </div>
          </div>

        </div>

        {/* Main Content (Bento Grid: 1.618fr : 1fr - Matching Savings Page) */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.618fr_1fr] gap-6 mb-16">
          
          {/* Left Column: Modern Sleek Holdings Directory Table */}
          <div className="space-y-6">
            
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-6 shadow-sm hover:shadow-md transition-all duration-300 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#e1e3e0]">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#002d1f] text-xl">dataset</span>
                    Mutual Fund Holdings Directory
                  </h3>
                  <p className="text-xs text-[#5c6460] m-0 mt-0.5 font-medium">Detailed scheme holdings, units, NAVs, and return performance.</p>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-2 bg-[#f8faf6] border border-[#bec9c2] px-3.5 py-2 rounded-xl focus-within:ring-2 focus-within:ring-[#002d1f]/20 transition-all">
                    <span className="material-symbols-outlined text-gray-400 text-base">search</span>
                    <input
                      type="text"
                      placeholder="Search scheme or AMC..."
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      className="bg-transparent border-none outline-none text-xs w-36 text-[#191c1a] font-semibold"
                    />
                  </div>

                  <select
                    value={filterCap}
                    onChange={e => setFilterCap(e.target.value)}
                    className="bg-[#f8faf6] border border-[#bec9c2] px-3 py-2 rounded-xl text-xs font-bold outline-none text-[#191c1a] hover:bg-[#f0f3ef] transition-colors cursor-pointer"
                  >
                    <option value="ALL">All Categories</option>
                    {ALL_MF_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>

                  <select
                    value={filterOwner}
                    onChange={e => setFilterOwner(e.target.value)}
                    className="bg-[#f8faf6] border border-[#bec9c2] px-3 py-2 rounded-xl text-xs font-bold outline-none text-[#191c1a] hover:bg-[#f0f3ef] transition-colors cursor-pointer"
                  >
                    <option value="ALL">All Owners</option>
                    {owners.map(o => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Table Container with Vertical & Horizontal Scrollbar */}
              <div className="overflow-x-auto overflow-y-auto max-h-[480px] rounded-xl border border-[#e1e3e0] custom-scrollbar">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-[#f8faf6] shadow-xs">
                    <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#5c6460] font-extrabold uppercase text-[10px] tracking-wider">
                      <th className="py-3.5 px-4 bg-[#f8faf6]">Scheme Name &amp; AMC</th>
                      <th className="py-3.5 px-4 bg-[#f8faf6]">Category</th>
                      <th className="py-3.5 px-4 bg-[#f8faf6]">Owner</th>
                      <th className="py-3.5 px-4 bg-[#f8faf6]">Units &amp; NAV</th>
                      <th className="py-3.5 px-4 bg-[#f8faf6]">Invested Cost</th>
                      <th className="py-3.5 px-4 bg-[#f8faf6]">Market Value</th>
                      <th className="py-3.5 px-4 bg-[#f8faf6]">Unrealized Gain</th>
                      <th className="py-3.5 px-4 text-right bg-[#f8faf6]">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f3ef] bg-white">
                    {filteredFunds.map(item => {
                      const owner = owners.find(o => o.id === item.owner_id);
                      const cost = Number(item.costValue) || 0;
                      const mkt = Number(item.marketValue) || 0;
                      const gain = mkt - cost;
                      const gainPct = cost > 0 ? (gain / cost) * 100 : 0;
                      const units = Number(item.unitBalance) || 0;
                      const navVal = Number(item.nav) || (units > 0 ? mkt / units : 0);

                      return (
                        <tr 
                          key={item.id} 
                          className="hover:bg-[#f8faf6]/90 transition-all duration-200 cursor-pointer group"
                          onClick={() => setSelectedFund(item)}
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-extrabold text-[#191c1a] text-xs leading-snug group-hover:text-[#002d1f] transition-colors">
                              {item.schemeName}
                            </div>
                            <div className="text-[11px] text-[#5c6460] font-medium mt-1 flex items-center gap-1.5">
                              <span>{item.fundHouse || 'Mutual Fund'}</span>
                              <span>•</span>
                              <span className="font-semibold text-[#404944]">Folio: {item.folioNo || 'N/A'}</span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex flex-col items-start gap-1">
                              <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wide inline-flex items-center gap-1 ${getCategoryBadgeClass(item.fundSubType)}`}>
                                {item.fundSubType || 'Large Cap'}
                              </span>
                              {item.sipAmount > 0 && (
                                <span className="px-2 py-0.5 rounded bg-[#725c00]/15 text-[#725c00] font-black text-[9px] uppercase tracking-wider inline-block">
                                  SIP: {currencySymbol}{Number(item.sipAmount).toLocaleString(isUS ? 'en-US' : 'en-IN')}/mo
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            {owner ? (
                              <div className="flex items-center gap-2">
                                <img src={getOwnerAvatar(owner.name)} alt={owner.name} referrerPolicy="no-referrer" className="w-6 h-6 rounded-full object-cover shadow-xs border border-white" />
                                <span className="font-semibold text-[#191c1a] text-xs">{owner.name}</span>
                              </div>
                            ) : (
                              <span className="text-gray-400 font-medium">N/A</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-bold text-[#191c1a] text-xs">{units.toFixed(3)} Units</div>
                            <div className="text-[10px] text-[#5c6460] font-medium mt-0.5">NAV: {currencySymbol}{navVal.toFixed(2)}</div>
                          </td>

                          <td className="py-3.5 px-4 font-bold text-[#404944] text-xs">{fmtCurr(cost, true)}</td>
                          
                          <td className="py-3.5 px-4 font-black text-[#002d1f] text-sm">{fmtCurr(mkt, true)}</td>

                          <td className="py-3.5 px-4">
                            <div className="flex flex-col">
                              <span className={`font-extrabold text-xs ${gain >= 0 ? 'text-[#1b6b51]' : 'text-red-600'}`}>
                                {gain >= 0 ? '+' : ''}{fmtCurr(gain, true)}
                              </span>
                              <span className={`text-[10px] font-bold ${gain >= 0 ? 'text-[#1b6b51]' : 'text-red-600'}`}>
                                {gain >= 0 ? '+' : ''}{gainPct.toFixed(1)}%
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-right" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => {
                                  setEditing(item);
                                  const editingCat = item.fundSubType || item.category || 'Large Cap';
                                  setForm({
                                    owner_id: item.owner_id || owners[0]?.id || '',
                                    folioNo: item.folioNo || '',
                                    isin: item.isin || '',
                                    fundHouse: item.fundHouse || '',
                                    schemeName: item.schemeName || '',
                                    costValue: item.costValue || '',
                                    unitBalance: item.unitBalance || '',
                                    navDate: item.navDate || today(),
                                    nav: item.nav || '',
                                    marketValue: item.marketValue || '',
                                    fundType: item.fundType || (editingCat === 'Debt' ? 'Debt' : (editingCat === 'Hybrid' || editingCat === 'Multi Asset' ? 'Hybrid' : 'Equity')),
                                    fundSubType: editingCat,
                                    category: editingCat,
                                    investmentType: item.investmentType || 'SIP',
                                    sipAmount: item.sipAmount || ''
                                  });
                                  setShowModal(true);
                                }}
                                className="p-1.5 text-[#5c6460] hover:text-[#002d1f] hover:bg-[#e8ece7] rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
                                title="Edit Mutual Fund"
                              >
                                <span className="material-symbols-outlined text-[18px]">edit</span>
                              </button>

                              <button
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="p-1.5 text-[#5c6460] hover:text-[#ba1a1a] hover:bg-red-50 rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
                                title="Delete Mutual Fund"
                              >
                                <span className="material-symbols-outlined text-[18px]">delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredFunds.length === 0 && (
                      <tr>
                        <td colSpan="8" className="text-center py-10 text-gray-400 italic text-xs bg-[#f8faf6]/50">
                          No mutual fund schemes recorded. Click "Add Mutual Fund" or "Import" to upload holdings.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>

          {/* Right Column: Breakdown Cards (Sidebar - Savings Page Style) */}
          <div className="space-y-6">
            
            {/* Market Cap Distribution Card */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-sm space-y-4">
              <h3 className="text-xs font-bold text-[#002d1f] uppercase tracking-wider m-0">Market Cap Allocation</h3>
              
              <div className="space-y-3">
                {Object.entries(summaryMetrics.capBreakdown)
                  .filter(([_, val]) => val > 0)
                  .map(([cap, val]) => {
                    const pct = summaryMetrics.totalMarket > 0 ? (val / summaryMetrics.totalMarket) * 100 : 0;
                    return (
                      <div key={cap} className="space-y-1">
                        <div className="flex justify-between items-center text-xs font-semibold">
                          <span className="text-[#191c1a] font-bold">{cap}</span>
                          <span className="font-extrabold text-[#002d1f]">{fmtCurr(val, true)} ({pct.toFixed(1)}%)</span>
                        </div>
                        <div className="h-1.5 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                          <div className="h-full bg-[#002d1f] rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                {summaryMetrics.totalMarket === 0 && (
                  <div className="text-xs text-gray-400 italic text-center py-2">No mutual fund holdings recorded</div>
                )}
              </div>
            </div>

            {/* AMC Exposure Distribution Card */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-sm space-y-4">
              <h3 className="text-xs font-bold text-[#002d1f] uppercase tracking-wider m-0">AMC Exposure Distribution</h3>
              
              <div className="space-y-3">
                {Object.entries(summaryMetrics.amcBreakdown)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 5)
                  .map(([amc, val]) => {
                    const pct = summaryMetrics.totalMarket > 0 ? (val / summaryMetrics.totalMarket) * 100 : 0;
                    return (
                      <div key={amc} className="space-y-1">
                        <div className="flex justify-between items-center text-xs font-semibold">
                          <span className="text-[#191c1a] font-bold truncate max-w-[140px]">{amc}</span>
                          <span className="font-extrabold text-[#002d1f]">{fmtCurr(val, true)} ({pct.toFixed(1)}%)</span>
                        </div>
                        <div className="h-1.5 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                          <div className="h-full bg-[#1b6b51] rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                {Object.keys(summaryMetrics.amcBreakdown).length === 0 && (
                  <div className="text-xs text-gray-400 italic text-center py-2">No AMC data recorded</div>
                )}
              </div>
            </div>

            {/* Family Member Ownership Card */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-sm space-y-4">
              <h3 className="text-xs font-bold text-[#002d1f] uppercase tracking-wider m-0">Family Member Ownership</h3>
              
              <div className="space-y-3">
                {ownerBreakdown.map(o => (
                  <div key={o.owner.id} className="space-y-1">
                    <div className="flex justify-between items-center text-xs font-semibold">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-[#002d1f] text-white font-extrabold text-[9px] flex items-center justify-center">
                          {o.initials}
                        </span>
                        <span className="text-[#191c1a]">{o.owner.name}</span>
                      </div>
                      <span className="font-extrabold text-[#002d1f]">{fmtCurr(o.amt, true)} ({o.pct}%)</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                      <div className="h-full bg-[#002d1f] rounded-full transition-all duration-500" style={{ width: `${o.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>

        </div>

      </div>

      {/* Right Side Slide-Over Add/Edit Drawer */}
      {showModal && (() => {
        const modalContent = (
          <div className="fixed inset-0 z-50 overflow-hidden overscroll-contain">
            <div 
              className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity" 
              onClick={() => setShowModal(false)}
              onWheel={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onTouchMove={(e) => { e.preventDefault(); e.stopPropagation(); }}
            />
            <div className="asset-drawer-panel fixed inset-y-0 right-0 max-w-lg w-full max-h-screen h-full bg-white shadow-2xl z-50 flex flex-col overflow-hidden overscroll-contain">
              
              {/* Header */}
              <div className="p-6 border-b border-[#bec9c2] flex items-center justify-between bg-[#f8faf6] shrink-0">
                <div>
                  <h2 className="asset-drawer-title text-xl font-bold text-[#002d1f] tracking-tight m-0">
                    {editing ? 'Edit Mutual Fund Scheme' : 'Add Mutual Fund Scheme'}
                  </h2>
                  <p className="asset-drawer-subtitle text-xs text-[#404944] m-0 mt-1">
                    Record folio details, NAV, invested cost, and market valuation.
                  </p>
                </div>
                <button 
                  type="button" 
                  onClick={() => setShowModal(false)}
                  className="p-2 hover:bg-[#f1f4f0] rounded-full transition-colors border-none bg-transparent cursor-pointer text-[#404944]"
                >
                  <span className="material-symbols-outlined text-lg">close</span>
                </button>
              </div>

              {/* Form Body */}
              <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4 overscroll-contain">
                <div className="space-y-1">
                <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Scheme Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Parag Parikh Flexi Cap Fund Direct"
                  value={form.schemeName}
                  onChange={e => handleInputChange('schemeName', e.target.value)}
                  className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Fund House / AMC</label>
                  <input
                    type="text"
                    placeholder="e.g. PPFAS Mutual Fund"
                    value={form.fundHouse}
                    onChange={e => handleInputChange('fundHouse', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Account Owner</label>
                  <select
                    value={form.owner_id}
                    onChange={e => handleInputChange('owner_id', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  >
                    {owners.map(o => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Folio Number</label>
                  <input
                    type="text"
                    placeholder="e.g. 1029384756"
                    value={form.folioNo}
                    onChange={e => handleInputChange('folioNo', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Category / Cap</label>
                  <select
                    value={form.fundSubType}
                    onChange={e => handleInputChange('fundSubType', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  >
                    {ALL_MF_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Invested Cost ({currencySymbol}) *</label>
                  <IndianNumberInput
                    placeholder={isUS ? "e.g. 150,000" : "e.g. 1,50,000"}
                    value={form.costValue}
                    onChange={val => handleInputChange('costValue', val)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Market Value ({currencySymbol}) *</label>
                  <IndianNumberInput
                    placeholder={isUS ? "e.g. 210,000" : "e.g. 2,10,000"}
                    value={form.marketValue}
                    onChange={val => handleInputChange('marketValue', val)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Unit Balance</label>
                  <input
                    type="number"
                    step="0.001"
                    placeholder="e.g. 1254.382"
                    value={form.unitBalance}
                    onChange={e => handleInputChange('unitBalance', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Current NAV ({currencySymbol})</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 167.42"
                    value={form.nav}
                    onChange={e => handleInputChange('nav', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Investment Type</label>
                  <select
                    value={form.investmentType}
                    onChange={e => handleInputChange('investmentType', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  >
                    <option value="SIP">SIP</option>
                    <option value="Lumpsum">Lumpsum</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Monthly SIP Amount ({currencySymbol})</label>
                  <IndianNumberInput
                    placeholder={isUS ? "e.g. 5,000" : "e.g. 5,000"}
                    value={form.sipAmount}
                    onChange={val => handleInputChange('sipAmount', val)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>
              </div>

              </div>

              {/* Action Buttons - Docked in Footer */}
              <div 
                className="p-4 border-t border-[#bec9c2] bg-white shrink-0 flex gap-3 overscroll-none"
                onWheel={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
              >
                {editing && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(editing.id)}
                    className="flex-1 py-3 px-4 bg-red-600 text-white rounded-lg font-bold text-xs hover:bg-red-700 active:scale-95 transition-all border-none cursor-pointer"
                  >
                    Delete
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-3 px-4 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-[#404944] hover:bg-[#f1f4f0] active:scale-95 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="flex-1 py-3 px-4 bg-[#002d1f] text-white rounded-lg font-bold text-xs hover:bg-[#002116] active:scale-95 transition-all border-none cursor-pointer shadow-sm"
                >
                  Save Scheme
                </button>
              </div>

            </div>
          </div>
        );
        return typeof document !== 'undefined' && document.body ? createPortal(modalContent, document.body) : modalContent;
      })()}

      {/* Detail View Fund Modal */}
      {selectedFund && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl border border-[#bec9c2] space-y-4">
            <div className="flex items-center justify-between border-b border-[#bec9c2] pb-3">
              <div>
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wide inline-flex items-center gap-1 ${getCategoryBadgeClass(selectedFund.fundSubType)}`}>
                  {selectedFund.fundSubType || 'Large Cap'}
                </span>
                <h3 className="text-base font-extrabold text-[#191c1a] m-0 mt-2">{selectedFund.schemeName}</h3>
                <p className="text-xs text-[#404944] m-0 mt-0.5">{selectedFund.fundHouse} • Folio: {selectedFund.folioNo}</p>
              </div>
              <button
                onClick={() => setSelectedFund(null)}
                className="p-1.5 hover:bg-[#f1f4f0] rounded-full transition-colors border-none bg-transparent cursor-pointer text-[#404944]"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="bg-[#f8faf6] p-3.5 rounded-xl border border-[#e1e3e0]">
                <p className="text-[10px] text-[#404944] uppercase font-bold m-0">Invested Cost</p>
                <p className="text-sm font-black text-[#191c1a] m-0 mt-1">{fmtCurr(selectedFund.costValue)}</p>
              </div>

              <div className="bg-[#f8faf6] p-3.5 rounded-xl border border-[#e1e3e0]">
                <p className="text-[10px] text-[#404944] uppercase font-bold m-0">Current Market Value</p>
                <p className="text-sm font-black text-[#002d1f] m-0 mt-1">{fmtCurr(selectedFund.marketValue)}</p>
              </div>

              <div className="bg-[#f8faf6] p-3.5 rounded-xl border border-[#e1e3e0]">
                <p className="text-[10px] text-[#404944] uppercase font-bold m-0">Unrealized Gain</p>
                <p className={`text-sm font-black m-0 mt-1 ${selectedFund.marketValue - selectedFund.costValue >= 0 ? 'text-[#1b6b51]' : 'text-red-600'}`}>
                  {selectedFund.marketValue - selectedFund.costValue >= 0 ? '+' : ''}{fmtCurr(selectedFund.marketValue - selectedFund.costValue)} ({((selectedFund.marketValue - selectedFund.costValue) / (selectedFund.costValue || 1) * 100).toFixed(1)}%)
                </p>
              </div>

              <div className="bg-[#f8faf6] p-3.5 rounded-xl border border-[#e1e3e0]">
                <p className="text-[10px] text-[#404944] uppercase font-bold m-0">Unit Balance &amp; NAV</p>
                <p className="text-sm font-black text-[#191c1a] m-0 mt-1">{(Number(selectedFund.unitBalance) || 0).toFixed(3)} Units @ {currencySymbol}{(Number(selectedFund.nav) || 0).toFixed(2)}</p>
              </div>
            </div>

            {selectedFund.sipAmount > 0 && (
              <div className="bg-[#002d1f]/5 border border-[#002d1f]/20 p-3.5 rounded-xl text-xs flex items-center justify-between">
                <span className="font-extrabold text-[#002d1f]">Active Monthly SIP:</span>
                <span className="font-black text-[#002d1f] text-sm">{currencySymbol}{Number(selectedFund.sipAmount).toLocaleString(isUS ? 'en-US' : 'en-IN')} / month</span>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setSelectedFund(null)}
                className="px-4 py-2 bg-[#002d1f] hover:bg-[#002116] text-white rounded-xl font-bold text-xs border-none cursor-pointer shadow-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl border border-[#bec9c2] text-center space-y-4">
            <span className="material-symbols-outlined text-4xl text-[#ba1a1a]">warning</span>
            <h3 className="text-base font-extrabold text-[#191c1a] m-0">Confirm Deletion</h3>
            <p className="text-xs text-[#404944] leading-relaxed">
              Are you sure you want to delete this Mutual Fund record? This action cannot be undone.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="px-4 py-2 bg-[#191c1a]/10 hover:bg-[#191c1a]/20 text-[#191c1a] rounded-xl font-bold text-xs border-none cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(confirmDeleteId)}
                className="px-4 py-2 bg-[#ba1a1a] hover:bg-red-800 text-white rounded-xl font-bold text-xs border-none cursor-pointer shadow-md"
              >
                Delete Scheme
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Confirmation Modal */}
      {confirmClearAll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fadeIn">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4 border border-[#bec9c2]">
            <div className="flex items-center gap-3 text-rose-600">
              <span className="material-symbols-outlined text-3xl">warning</span>
              <h3 className="text-lg font-extrabold text-[#191c1a]">Delete All Mutual Funds</h3>
            </div>
            <p className="text-xs text-[#404944]">
              Are you sure you want to permanently delete all <strong>{data.length}</strong> mutual fund holdings? This will reset all MF portfolios and update your total net worth. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button 
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="px-4 py-2 border border-[#bec9c2] rounded-lg text-xs font-bold text-[#404944] hover:bg-[#f1f4f0] cursor-pointer bg-white"
              >
                Cancel
              </button>
              <button 
                type="button"
                onClick={handleClearAll}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-sm cursor-pointer border-none"
              >
                Yes, Delete All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import & Owner Allocation Confirmation Modal */}
      <ImportConfirmModal
        isOpen={!!pendingImport}
        onClose={() => setPendingImport(null)}
        onConfirm={handleConfirmImportAllocation}
        pageName="Mutual Funds"
        assetLabel="Mutual Funds"
        assetType="mf"
        fileName={pendingImport?.fileName}
        existingCount={pendingImport?.existingCount || 0}
        importedItems={pendingImport?.importedItems || []}
        owners={owners}
      />

      {/* Import CAS Statement PDF Modal */}
      <ImportCASModal
        isOpen={showCasModal}
        onClose={() => setShowCasModal(false)}
        owners={owners}
        onImportComplete={handleCasImportComplete}
        showToast={showToast}
      />

    </div>
  );
}
