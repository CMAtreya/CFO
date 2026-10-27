import React, { useState, useEffect, useMemo, useContext } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import { DB } from '../utils/db';
import { genId, today } from '../utils/formatters';
import { SectionNavigationContext, IndianNumberInput, useModalScrollLock } from './SharedComponents';
import { validateImportFile, downloadImportTemplate, extractSheetRows, getImportRowVal, parseExcelDate } from '../utils/importSchemas';
import { exportStyledReport } from '../utils/excelStyler';
import { ImportConfirmModal } from './ImportConfirmModal';
import { calculateActiveDebt } from '../utils/financeEngines';
import { getFamilyAvatar as getOwnerAvatar } from '../utils/avatarHelper';
import { formatCurrencyLocalized, getCurrencySymbol, formatDateLocalized, getRegionVariant } from '../utils/localeConfig';

// Regional currency formatting
const fmtCurr = (val, compact = false, decimals = 0) => {
  return formatCurrencyLocalized(val, compact, decimals > 0);
};

export default function PropertySection({ owners = [], showToast, onNavigateToSection, onNavigateToTab }) {
  const isUS = getRegionVariant() === 'US';
  const currencySymbol = getCurrencySymbol();
  const [properties, setProperties] = useState(() => DB.get('property') || []);
  const [pendingImport, setPendingImport] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState(null);

  useModalScrollLock(showAddModal || !!deletingId || confirmClearAll || !!pendingImport || !!selectedProperty);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('ALL');
  const [filterOccupancy, setFilterOccupancy] = useState('ALL');

  const { goBack: backFn } = useContext(SectionNavigationContext) || {};

  const defaultForm = {
    owner_id: owners[0]?.id || 'owner_cm',
    propertyName: '',
    type: 'Residential',
    location: '',
    area: '',
    areaUnit: 'sqft',
    purchaseDate: today(),
    purchaseValue: '',
    marketValue: '',
    rentalIncome: '',
    occupancyStatus: 'Rented',
    taxAmount: ''
  };

  const [formData, setFormData] = useState(defaultForm);
  const [hoverYearIndex, setHoverYearIndex] = useState(null);
  const [activePropertyFilter, setActivePropertyFilter] = useState('ALL');

  // Sync properties from DB on mount
  const loadDb = () => {
    let data = DB.get('property') || [];
    const cleanData = data.filter(p => !p.id || !String(p.id).startsWith('prop_sample_'));
    if (cleanData.length !== data.length) {
      DB.set('property', cleanData);
    }
    setProperties(cleanData);
  };

  useEffect(() => {
    loadDb();
  }, []);

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  // Handle Save / Edit Property
  const handleSave = () => {
    if (!formData.propertyName || !formData.purchaseValue || !formData.marketValue) {
      if (showToast) showToast('Please fill all required fields', 'error');
      return;
    }

    const cleanNum = (val) => {
      if (typeof val === 'number') return val;
      if (!val) return 0;
      return Number(String(val).replace(/,/g, '').trim()) || 0;
    };

    const pVal = cleanNum(formData.purchaseValue);
    const mVal = cleanNum(formData.marketValue);
    const rent = cleanNum(formData.rentalIncome);
    const tax = cleanNum(formData.taxAmount);
    const apprec = mVal - pVal;
    const yieldPct = mVal > 0 ? ((rent * 12) / mVal) * 100 : 0;

    const payload = {
      ...formData,
      purchaseValue: pVal,
      marketValue: mVal,
      rentalIncome: rent,
      taxAmount: tax,
      appreciation: apprec,
      rentalYield: yieldPct
    };

    let updatedList = [];
    if (editingItem) {
      updatedList = properties.map(p => p.id === editingItem.id ? { ...payload, id: editingItem.id } : p);
    } else {
      updatedList = [{ ...payload, id: genId() }, ...properties];
    }

    DB.set('property', updatedList);
    setProperties(updatedList);
    setShowAddModal(false);
    setEditingItem(null);
    setFormData(defaultForm);
    if (showToast) showToast(editingItem ? 'Property updated successfully!' : 'Property added successfully!', 'success');
  };

  // Handle Delete
  const handleDelete = (id) => {
    const updatedList = properties.filter(p => p.id !== id);
    DB.set('property', updatedList);
    setProperties(updatedList);
    setDeletingId(null);
    if (selectedProperty && selectedProperty.id === id) setSelectedProperty(null);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    if (showToast) showToast('Property deleted successfully', 'success');
  };

  const handleClearAll = () => {
    DB.set('property', []);
    setProperties([]);
    setConfirmClearAll(false);
    setSelectedProperty(null);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    if (showToast) showToast('All properties deleted successfully', 'success');
  };

  // Native Excel (.xlsx, .xls) & CSV Import Parser
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary', cellDates: true });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const rows = extractSheetRows(ws);

        const validation = validateImportFile(rows, 'property');
        if (!validation.valid) {
          if (showToast) showToast(validation.error, 'error');
          return;
        }
        if (validation.unrecognizedColumns.length > 0) {
          if (showToast) showToast(`Unrecognized columns ignored: ${validation.unrecognizedColumns.join(', ')}`, 'warning');
        }

        const primaryOwner = owners.find(o => o.is_primary) || owners[0] || { id: 'owner_cm', name: 'CM' };

        const importedProperties = rows.map((r, index) => {
          const name = getImportRowVal(r, 'Property Name', 'property') || `Property #${index + 1}`;
          const type = getImportRowVal(r, 'Property Type', 'property') || 'Residential';
          const location = getImportRowVal(r, 'City', 'property') || 'Bengaluru, Karnataka';
          const areaRaw = String(getImportRowVal(r, 'Area', 'property') || '');
          const areaVal = areaRaw.replace(/[^0-9.]/g, '');
          const areaUnit = areaRaw.includes('acre') ? 'acres' : 'sqft';

          const purchaseValue = Number(String(getImportRowVal(r, 'Purchase Value', 'property') || 0).replace(/[^0-9.]/g, '')) || 0;
          const marketValue = Number(String(getImportRowVal(r, 'Current Value', 'property') || 0).replace(/[^0-9.]/g, '')) || 0;
          const rentalIncome = Number(String(getImportRowVal(r, 'Rental Income', 'property') || 0).replace(/[^0-9.]/g, '')) || 0;
          const taxAmount = Number(String(getImportRowVal(r, 'Tax Amount', 'property') || 0).replace(/[^0-9.]/g, '')) || 0;
          const occupancyStatus = getImportRowVal(r, 'Occupancy Status', 'property') || (rentalIncome > 0 ? 'Rented' : 'Owner Occupied');
          
          const rawDate = getImportRowVal(r, 'Purchase Date', 'property');
          const purchaseDate = parseExcelDate(rawDate, today());

          const ownerCode = getImportRowVal(r, 'Owner', 'property');
          let matchedOwnerId = primaryOwner.id;
          if (ownerCode) {
            const found = owners.find(o => o.name?.toLowerCase().includes(String(ownerCode).toLowerCase()) || o.id === ownerCode);
            if (found) matchedOwnerId = found.id;
          }

          const appreciation = marketValue - purchaseValue;
          const rentalYield = marketValue > 0 ? ((rentalIncome * 12) / marketValue) * 100 : 0;

          return {
            id: `prop_${Date.now()}_${index}`,
            owner_id: matchedOwnerId,
            fileOwner: ownerCode || '',
            ownerCode: ownerCode || '',
            propertyName: name,
            type,
            location,
            area: areaVal || '1000',
            areaUnit,
            purchaseDate,
            purchaseValue,
            marketValue,
            appreciation,
            rentalIncome,
            rentalYield,
            occupancyStatus,
            taxAmount
          };
        });

        if (importedProperties.length === 0) {
          if (showToast) showToast("No valid records found in file", "error");
          return;
        }

        setPendingImport({
          fileName: file.name,
          importedItems: importedProperties,
          existingCount: properties.length
        });
      } catch (err) {
        console.error('Import error:', err);
        if (showToast) showToast('Error parsing Excel file. Please check format.', 'error');
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  const handleConfirmImportAllocation = (result) => {
    if (!pendingImport) return;
    const allocatedItems = result?.allocatedItems || pendingImport.importedItems;
    const importMode = result?.importMode || (properties.length > 0 ? 'append' : 'replace');
    const targetOwnerName = result?.selectedOwner?.name || owners[0]?.name || "Assigned Family Member";

    const finalData = importMode === 'replace' ? allocatedItems : [...properties, ...allocatedItems];
    DB.set('property', finalData);
    setProperties(finalData);
    setPendingImport(null);
    const totalMkt = allocatedItems.reduce((sum, item) => sum + (Number(item.marketValue) || Number(item.purchaseValue) || 0), 0);
    if (showToast) showToast(`Allocated ${allocatedItems.length} Real Estate Properties (${formatCurrencyLocalized(Math.round(totalMkt))}) to ${targetOwnerName}!`, 'success');
  };

  // Export Excel
  const handleExport = () => {
    if (!properties.length) {
      if (showToast) showToast("No property holdings to export", "info");
      return;
    }
    const headers = [
      'Property Name',
      'Property Type',
      'Owner',
      'Location / City',
      'Area',
      `Purchase Cost (${currencySymbol})`,
      `Current Market Value (${currencySymbol})`,
      `Capital Appreciation (${currencySymbol})`,
      'Appreciation (%)',
      `Monthly Rent (${currencySymbol})`,
      `Annual Rent (${currencySymbol})`,
      'Occupancy Status',
      `Property Tax (${currencySymbol})`,
      'Purchase Date'
    ];

    let totalCost = 0;
    let totalMkt = 0;
    let totalMonthlyRent = 0;
    let totalTax = 0;

    const rows = properties.map(p => {
      const owner = owners.find(o => o.id === p.owner_id);
      const cost = Number(p.purchaseValue) || 0;
      const mkt = Number(p.marketValue) || cost;
      const gain = mkt - cost;
      const gainPct = cost > 0 ? (gain / cost) * 100 : 0;
      const rent = Number(p.rentalIncome) || 0;
      const tax = Number(p.taxAmount) || 0;

      totalCost += cost;
      totalMkt += mkt;
      totalMonthlyRent += rent;
      totalTax += tax;

      return [
        p.propertyName || 'Real Estate Asset',
        p.type || 'Residential',
        owner ? owner.name : 'Primary Member',
        p.location || '—',
        `${p.area || 0} ${p.areaUnit || 'sqft'}`,
        cost,
        mkt,
        gain,
        `${gainPct >= 0 ? '+' : ''}${gainPct.toFixed(2)}%`,
        rent,
        rent * 12,
        p.occupancyStatus || 'Rented',
        tax,
        p.purchaseDate ? formatDateLocalized(p.purchaseDate) : '—'
      ];
    });

    const totalGain = totalMkt - totalCost;
    const totalGainPct = totalCost > 0 ? (totalGain / totalCost) * 100 : 0;

    const summaryRow = [
      'TOTAL / PORTFOLIO',
      `${properties.length} Properties`,
      '',
      '',
      '',
      totalCost,
      totalMkt,
      totalGain,
      `${totalGainPct >= 0 ? '+' : ''}${totalGainPct.toFixed(2)}%`,
      totalMonthlyRent,
      totalMonthlyRent * 12,
      '',
      totalTax,
      ''
    ];

    exportStyledReport({
      filename: `MyCFO_Real_Estate_Portfolio_${today()}.xlsx`,
      sheetName: 'Real Estate',
      title: 'MyCFO — Real Estate & Property Portfolio Report',
      subtitle: `Summary: ${properties.length} Properties | Total Valuation: ${currencySymbol}${totalMkt.toLocaleString(isUS ? 'en-US' : 'en-IN', { maximumFractionDigits: 2 })} | Annual Rent: ${currencySymbol}${(totalMonthlyRent * 12).toLocaleString(isUS ? 'en-US' : 'en-IN', { maximumFractionDigits: 2 })} | Generated on ${formatDateLocalized(today())}`,
      headers,
      rows,
      summaryRow,
      columnMeta: {
        5: { align: 'right' },
        6: { align: 'right' },
        7: { align: 'right', type: 'gainLoss' },
        8: { align: 'right', type: 'gainLoss' },
        9: { align: 'right' },
        10: { align: 'right' },
        11: { align: 'center', type: 'status' },
        12: { align: 'right' },
        13: { align: 'center' }
      }
    });

    if (showToast) showToast("Property holdings exported to Excel successfully!", "success");
  };

  // Compute Aggregates & Financial Indicators
  const aggregates = useMemo(() => {
    let totalMarketVal = 0;
    let totalPurchaseVal = 0;
    let totalMonthlyRent = 0;
    let totalTax = 0;

    const typeBreakdown = { Residential: 0, Commercial: 0, Land: 0, Agricultural: 0 };
    const occupancyCounts = { 'Owner Occupied': 0, 'Rented': 0, 'Vacant': 0, 'Partial': 0 };

    properties.forEach(p => {
      const mVal = Number(p.marketValue) || 0;
      const pVal = Number(p.purchaseValue) || 0;
      const rent = Number(p.rentalIncome) || 0;
      const tax = Number(p.taxAmount) || 0;

      totalMarketVal += mVal;
      totalPurchaseVal += pVal;
      totalMonthlyRent += rent;
      totalTax += tax;

      if (typeBreakdown[p.type] !== undefined) typeBreakdown[p.type] += mVal;
      else typeBreakdown['Residential'] += mVal;

      const occ = p.occupancyStatus || (rent > 0 ? 'Rented' : 'Owner Occupied');
      if (occupancyCounts[occ] !== undefined) occupancyCounts[occ] += 1;
      else occupancyCounts['Rented'] += 1;
    });

    const totalAppreciation = totalMarketVal - totalPurchaseVal;
    const gainPct = totalPurchaseVal > 0 ? (totalAppreciation / totalPurchaseVal) * 100 : 0;
    const annualRentalCashflow = totalMonthlyRent * 12;
    const portfolioYield = totalMarketVal > 0 ? (annualRentalCashflow / totalMarketVal) * 100 : 0;
    
    // Net Operating Income (NOI = Gross Annual Rent, do NOT subtract tax)
    const netAnnualRentalIncome = annualRentalCashflow;
    const netRentalYield = portfolioYield;

    // Commercial vs Residential Yield Breakdown
    const commProps = properties.filter(p => p.type === 'Commercial');
    const commMarket = commProps.reduce((s, p) => s + (Number(p.marketValue) || 0), 0);
    const commRent = commProps.reduce((s, p) => s + (Number(p.rentalIncome) || 0), 0) * 12;
    const commYield = commMarket > 0 ? (commRent / commMarket) * 100 : 0;

    const resProps = properties.filter(p => p.type === 'Residential');
    const resMarket = resProps.reduce((s, p) => s + (Number(p.marketValue) || 0), 0);
    const resRent = resProps.reduce((s, p) => s + (Number(p.rentalIncome) || 0), 0) * 12;
    const resYield = resMarket > 0 ? (resRent / resMarket) * 100 : 0;

    // Fix 5 — Weighted Historical CAGR (weighted by purchase value, using exact purchaseDate)
    let weightedCagrSum = 0;
    let totalPurchaseWeight = 0;
    const nowMs = Date.now();

    properties.forEach(p => {
      const pVal = Number(p.purchaseValue) || 0;
      const mVal = Number(p.marketValue) || 0;
      if (pVal > 0 && mVal > 0) {
        let yearsHeld = 1;
        if (p.purchaseDate) {
          const pMs = new Date(p.purchaseDate).getTime();
          const diffMs = nowMs - pMs;
          if (diffMs > 0) {
            yearsHeld = diffMs / (365.25 * 24 * 60 * 60 * 1000);
          }
        }
        if (yearsHeld < 0.1) yearsHeld = 0.1;

        const cagr = (Math.pow(mVal / pVal, 1 / yearsHeld) - 1) * 100;
        weightedCagrSum += pVal * cagr; // Weighted by purchase value
        totalPurchaseWeight += pVal;
      }
    });
    const weightedPortfolioCAGR = totalPurchaseWeight > 0 ? (weightedCagrSum / totalPurchaseWeight) : 0;

    // Mortgages & LTV Ratio Check
    const allLoans = DB.get("loans") || [];
    const homeLoans = allLoans.filter(l => (l.loanType || l.loan_type || l.type || l.category || "").toLowerCase().includes("home") || (l.name || "").toLowerCase().includes("property") || (l.name || "").toLowerCase().includes("housing"));
    const totalMortgageBalance = calculateActiveDebt(homeLoans);
    const ltvRatio = totalMarketVal > 0 ? (totalMortgageBalance / totalMarketVal) * 100 : 0;

    // Fix 6 — Dynamic Net Worth Denominator (Sum of current values across all active asset modules with entered data)
    const activeModulesSum = [
      (DB.get("savings") || []).reduce((s, a) => s + Number(a.balance || 0), 0),
      (DB.get("fd") || []).reduce((s, a) => s + Number(a.principal || 0), 0),
      (DB.get("stocks") || []).reduce((s, a) => s + Number(a.qty || 0) * Number(a.cmp || 0), 0),
      (DB.get("mf") || []).reduce((s, a) => s + Number(a.marketValue || 0), 0),
      (DB.get("retirals") || []).reduce((s, a) => s + Number(a.currentAmount || 0), 0),
      (DB.get("bonds") || []).reduce((s, a) => s + Number(a.valueAtMarket || a.valueAtCost || 0), 0),
      (DB.get("commodities") || []).reduce((s, a) => s + Number(a.amount || 0), 0),
      (DB.get("pms") || []).reduce((s, a) => s + Number(a.currentAmount || 0), 0),
      totalMarketVal
    ].reduce((sum, val) => sum + (val > 0 ? val : 0), 0);

    const allocationPct = activeModulesSum > 0 
      ? ((totalMarketVal / activeModulesSum) * 100).toFixed(1) 
      : "100.0";

    return {
      totalMarketVal,
      totalPurchaseVal,
      totalAppreciation,
      gainPct,
      totalMonthlyRent,
      annualRentalCashflow,
      portfolioYield,
      netRentalYield,
      totalTax,
      netAnnualRentalIncome,
      typeBreakdown,
      occupancyCounts,
      allocationPct,
      grandTotalAssets: activeModulesSum,
      commYield,
      resYield,
      weightedPortfolioCAGR,
      totalMortgageBalance,
      ltvRatio
    };
  }, [properties]);

  // Family Ownership Breakdown
  const ownerBreakdown = useMemo(() => {
    const totals = {};
    properties.forEach(p => {
      const ownerId = p.owner_id || owners[0]?.id || 'owner_cm';
      totals[ownerId] = (totals[ownerId] || 0) + (Number(p.marketValue) || 0);
    });

    const grandTotal = Object.values(totals).reduce((s, v) => s + v, 0) || 1;

    return owners.map(owner => {
      const amt = totals[owner.id] || 0;
      const pct = Math.round((amt / grandTotal) * 100);
      const initials = (owner.name || "").split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2) || "FM";
      return { owner, initials, amt, pct };
    }).sort((a, b) => b.amt - a.amt);
  }, [properties, owners]);

  // Fix 3 & Fix 4 — 15-Year Future Projection (Consistent single flat rate of 8.0% p.a.)
  const projectionVal = useMemo(() => {
    const startVal = aggregates.totalMarketVal || 0;
    const rate = 1.08; // Flat 8% per annum growth rate

    const val5y = startVal * Math.pow(rate, 5);   // 5yr: ~6.33 Cr
    const val10y = startVal * Math.pow(rate, 10); // 10yr: ~9.30 Cr
    const val15y = startVal * Math.pow(rate, 15); // 15yr: ~13.67 Cr

    return { val5y, val10y, val15y };
  }, [aggregates.totalMarketVal]);

  // Multi-Property 15-Year Compounding Growth Graph Data
  const graphData = useMemo(() => {
    if (!properties.length) return null;
    const years = [0, 3, 6, 9, 12, 15];
    const colors = ["#002d1f", "#725c00", "#1b6b51", "#ba1a1a", "#6b21a8", "#2563eb"];

    const propertyCurves = properties.map((p, idx) => {
      const curVal = Number(p.marketValue) || Number(p.purchaseValue) || 0;
      const points = years.map(y => ({
        year: y,
        val: Math.round(curVal * Math.pow(1.08, y))
      }));
      return {
        id: p.id,
        name: p.propertyName,
        curVal,
        val15: Math.round(curVal * Math.pow(1.08, 15)),
        color: colors[idx % colors.length],
        points
      };
    });

    const totalPoints = years.map(y => {
      const totalVal = propertyCurves.reduce((sum, pc) => {
        const pt = pc.points.find(p => p.year === y);
        return sum + (pt ? pt.val : 0);
      }, 0);
      return { year: y, val: totalVal };
    });

    const maxVal = Math.max(...totalPoints.map(p => p.val)) || 1;

    return { years, propertyCurves, totalPoints, maxVal };
  }, [properties]);

  // Filtered Properties
  const filteredProperties = useMemo(() => {
    return properties.filter(p => {
      const matchSearch = p.propertyName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.location?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.type?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchType = filterType === 'ALL' || p.type === filterType;
      const matchOcc = filterOccupancy === 'ALL' || (p.occupancyStatus || 'Rented') === filterOccupancy;

      return matchSearch && matchType && matchOcc;
    });
  }, [properties, searchQuery, filterType, filterOccupancy]);

  // CAGR calculation helper
  const calcCAGR = (pVal, mVal, pDate) => {
    const purchase = Number(pVal) || 0;
    const current = Number(mVal) || 0;
    if (purchase <= 0 || current <= 0) return 0;
    const pYear = pDate ? new Date(pDate).getFullYear() : 2018;
    const nowYear = new Date().getFullYear();
    const years = Math.max(1, nowYear - pYear);
    return (Math.pow(current / purchase, 1 / years) - 1) * 100;
  };

  return (
    <div className="w-full text-[#191c1a] antialiased">
      <style>{`
        .bento-grid {
          display: grid;
          grid-template-columns: 1.618fr 1fr;
          gap: 24px;
        }
        @media (max-width: 1024px) {
          .bento-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <div className="w-full py-2">
        {/* Breadcrumb Navigation: Assets > Real Estate */}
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
          <span className="font-bold text-[#191c1a]">Real Estate</span>
        </nav>

        {/* Header Section (PMS Style Layout) */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Property &amp; Real Estate</h1>
            <p className="text-sm text-[#404944] mt-1">
              Track property holdings, rental yield cashflows, market appreciation, and 15-year wealth compounding.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto pb-1 max-w-full">
            {properties.length > 0 && (
              <button 
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-rose-200 bg-rose-50/90 text-rose-700 hover:bg-rose-100 hover:border-rose-300 rounded-xl font-semibold text-xs cursor-pointer transition-all shadow-2xs whitespace-nowrap shrink-0"
                title="Delete all properties"
              >
                <span className="material-symbols-outlined text-[17px]">delete_sweep</span>
                <span>Delete All</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => downloadImportTemplate('property')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="Download spreadsheet template for Real Estate & Property"
            >
              <span className="material-symbols-outlined text-[17px] text-[#004532]">description</span>
              <span>Download Template</span>
            </button>

            <button 
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[17px] text-[#004532]">download</span>
              <span>Export Report</span>
            </button>

            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0">
              <span className="material-symbols-outlined text-[17px] text-[#004532]">upload_file</span>
              <span>Import Holdings</span>
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} className="hidden" />
            </label>

            <button 
              type="button"
              onClick={() => {
                setEditingItem(null);
                setFormData(defaultForm);
                setShowAddModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-xl font-bold text-xs transition-all hover:bg-[#004532] shadow-xs hover:shadow active:scale-95 cursor-pointer border-none whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Add Property</span>
            </button>
          </div>
        </header>

        {/* 5-KPI Grid (PMS Style Layout) */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 mb-8">
          
          {/* KPI 1: TOTAL PROPERTY VALUE */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">TOTAL PROPERTY VALUE</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {fmtCurr(aggregates.totalMarketVal, true)}
              </h3>
              <p className="text-[#1b6b51] text-[10px] font-bold mt-2">
                +{aggregates.gainPct.toFixed(1)}% Total Growth
              </p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#002d1f]" style={{ width: `${Math.min(100, Math.max(0, (aggregates.totalPurchaseVal / (aggregates.totalMarketVal || 1)) * 100))}%` }}></div>
            </div>
          </div>

          {/* KPI 2: PURCHASE CAPITAL */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">PURCHASE CAPITAL</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {fmtCurr(aggregates.totalPurchaseVal, true)}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">
                {properties.length} Active Holdings
              </p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#1b6b51]" style={{ width: '100%' }}></div>
            </div>
          </div>

          {/* KPI 3: CAPITAL APPRECIATION */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">CAPITAL APPRECIATION</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black tracking-tight text-[#1b6b51]">
                +{fmtCurr(aggregates.totalAppreciation, true)}
              </h3>
              <p className="text-[10px] font-bold text-[#1b6b51] mt-2">
                +{aggregates.gainPct.toFixed(1)}% Unrealized Gain
              </p>
            </div>
            <div className="mt-4 flex items-center gap-1 text-[10px] font-bold text-[#1b6b51]">
              <span className="material-symbols-outlined text-[14px]">trending_up</span>
              <span>Capital Growth</span>
            </div>
          </div>

          {/* KPI 4: ANNUAL RENTAL CASH FLOW */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">ANNUAL RENT CASHFLOW</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#725c00] tracking-tight">
                {fmtCurr(aggregates.annualRentalCashflow, true)}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">{fmtCurr(aggregates.totalMonthlyRent)} / mo</p>
            </div>
            <p className="mt-4 text-[#404944] text-[10px] font-semibold">
              Gross Yield: {aggregates.portfolioYield.toFixed(1)}%
            </p>
          </div>

          {/* KPI 5: PORTFOLIO ALLOCATION */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">PORTFOLIO ALLOCATION</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {aggregates.allocationPct}%
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">of Total Wealth</p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#725c00]" style={{ width: `${Math.min(100, Number(aggregates.allocationPct))}%` }}></div>
            </div>
          </div>

        </div>

        {/* Main Content (Bento Grid: 1.618fr : 1fr) */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.618fr_1fr] gap-6 mb-16">
          
          {/* Left Column: AI Intelligence & Holdings Table */}
          <div className="space-y-6">
            
            {/* AI Real Estate Intelligence Card (Matching PMS AI Intelligence styling) */}
            <div className="bg-[#002d1f] text-white rounded-xl p-6 shadow-md">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-[#b3efd4]/20 pb-3">
                <div className="flex items-center gap-3 text-[#b3efd4]">
                  <span className="material-symbols-outlined">psychology</span>
                  <h3 className="text-xs font-black uppercase tracking-wider">AI Real Estate Intelligence &amp; Cash Flow Engine</h3>
                </div>
                <div className="flex items-center gap-2 bg-[#004532] px-3 py-1 rounded-full border border-[#b3efd4]/30 w-fit">
                  <span className="material-symbols-outlined text-xs text-[#b3efd4]">shield</span>
                  <span className="text-[11px] font-bold text-[#b3efd4] tracking-wide">
                    Real Estate Ratio: {aggregates.allocationPct}% of Net Worth
                  </span>
                </div>
              </div>

              <ul className="space-y-4">
                <li className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">analytics</span>
                  <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                    <strong>Capital Growth &amp; Historical CAGR:</strong> Real Estate holdings total <strong>{fmtCurr(aggregates.totalMarketVal, true)}</strong> across {properties.length} properties ({aggregates.allocationPct}% of net worth). Historical weighted portfolio CAGR is <strong>{aggregates.weightedPortfolioCAGR.toFixed(1)}% p.a.</strong> with an unrealized capital gain of <strong>+{fmtCurr(aggregates.totalAppreciation, true)}</strong> (+{aggregates.gainPct.toFixed(1)}%).
                  </p>
                </li>

                <li className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">payments</span>
                  <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                    <strong>Rental Cashflow &amp; NOI:</strong> Gross annual rental income &amp; Net Operating Income (NOI) is <strong>{fmtCurr(aggregates.annualRentalCashflow, true)} / yr</strong> ({fmtCurr(aggregates.totalMonthlyRent)} / mo) with a gross yield of <strong>{aggregates.portfolioYield.toFixed(1)}% p.a.</strong> Total Acquisition Tax (one-time registration taxes) stands at <strong>{fmtCurr(aggregates.totalTax)}</strong>.
                  </p>
                </li>

                <li className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">domain</span>
                  <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                    <strong>Occupancy &amp; Debt Risk:</strong> Occupancy rate is <strong>{properties.length > 0 ? (((aggregates.occupancyCounts['Rented'] || 0) / properties.length) * 100).toFixed(0) : 0}%</strong> ({aggregates.occupancyCounts['Rented'] || 0} Rented, {aggregates.occupancyCounts['Owner Occupied'] || 0} Owner Occupied, {aggregates.occupancyCounts['Vacant'] || 0} Vacant). Property Mortgage LTV Ratio is <strong>{aggregates.ltvRatio.toFixed(1)}%</strong> ({fmtCurr(aggregates.totalMortgageBalance, true)} outstanding).
                  </p>
                </li>
              </ul>

              {/* Sub-Card Strategy Section */}
              <div className="mt-6 pt-6 border-t border-[#b3efd4]/20">
                <div className="flex items-start gap-3 p-4 bg-[#004532]/60 rounded-lg border border-[#b3efd4]/20">
                  <span className="material-symbols-outlined text-[#b3efd4]">lightbulb</span>
                  <div>
                    <h4 className="uppercase tracking-wider mb-1 text-[#b3efd4] text-xs font-black">
                      Real Estate Optimization Strategy
                    </h4>
                    {properties.length > 0 ? (
                      aggregates.commYield > aggregates.resYield && aggregates.resYield > 0 ? (
                        <>
                          <p className="opacity-90 mb-1 text-xs text-[#eff1ee]">
                            Commercial properties generate a superior gross rental yield of <strong>{aggregates.commYield.toFixed(1)}% p.a.</strong> compared to residential properties at <strong>{aggregates.resYield.toFixed(1)}% p.a.</strong>
                          </p>
                          <p className="text-xs font-bold text-[#b3efd4]">
                            Strategy: Consider indexing future capital additions into commercial real estate or REITs to maximize regular cashflows.
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="opacity-90 mb-1 text-xs text-[#eff1ee]">
                            Your real estate portfolio has a net operating income of <strong>{fmtCurr(aggregates.netAnnualRentalIncome, true)}</strong> with an overall portfolio yield of <strong>{aggregates.portfolioYield.toFixed(1)}% p.a.</strong>
                          </p>
                          <p className="text-xs font-bold text-[#b3efd4]">
                            Strategy: Review property tax deductions and maintain regular tenant lease agreements for consistent rental compounding.
                          </p>
                        </>
                      )
                    ) : (
                      <>
                        <p className="opacity-90 mb-1 text-xs text-[#eff1ee]">
                          No real estate holdings recorded yet. Real estate acts as an essential inflation-hedged physical asset class.
                        </p>
                        <p className="text-xs font-bold text-[#b3efd4]">
                          Strategy: Import your property spreadsheet or record property holdings to track rental yield and long-term capital compounding.
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </div>

            </div>

            {/* Holdings Table Card (Matching PMS Table Layout) */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#e1e3e0]">
                <div>
                  <h3 className="font-extrabold text-[#002d1f] text-base m-0">Property Holdings Directory</h3>
                  <p className="text-xs text-[#404944] m-0 mt-0.5">Detailed real estate assets and rental yield performance.</p>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-2 bg-[#f8faf6] border border-[#bec9c2] px-3 py-1.5 rounded-xl">
                    <span className="material-symbols-outlined text-gray-400 text-base">search</span>
                    <input
                      type="text"
                      placeholder="Search property or location..."
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      className="bg-transparent border-none outline-none text-xs w-36 text-[#191c1a]"
                    />
                  </div>

                  <select
                    value={filterType}
                    onChange={e => setFilterType(e.target.value)}
                    className="bg-[#f8faf6] border border-[#bec9c2] px-2 py-1.5 rounded-lg text-xs font-semibold outline-none text-[#191c1a]"
                  >
                    <option value="ALL">All Types</option>
                    <option value="Residential">Residential</option>
                    <option value="Commercial">Commercial</option>
                    <option value="Land">Land</option>
                    <option value="Agricultural">Agricultural</option>
                  </select>
                </div>
              </div>

              {/* Table with Vertical Scroll */}
              <div className="overflow-x-auto max-h-[500px] overflow-y-auto pr-1 custom-scrollbar">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#404944] font-bold uppercase text-[10px] tracking-wider">
                      <th className="p-3">Property Name &amp; Location</th>
                      <th className="p-3">Type &amp; Area</th>
                      <th className="p-3">Owner</th>
                      <th className="p-3">Cost Value</th>
                      <th className="p-3">Market Value</th>
                      <th className="p-3">Appreciation</th>
                      <th className="p-3">Rent &amp; Yield</th>
                      <th className="p-3">Occupancy</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e3e0]/60">
                    {filteredProperties.map(item => {
                      const owner = owners.find(o => o.id === item.owner_id);
                      const pVal = Number(item.purchaseValue) || 0;
                      const mVal = Number(item.marketValue) || 0;
                      const gain = mVal - pVal;
                      const gainPct = pVal > 0 ? (gain / pVal) * 100 : 0;
                      const rent = Number(item.rentalIncome) || 0;
                      const rYield = mVal > 0 ? ((rent * 12) / mVal) * 100 : 0;

                      const occColor = item.occupancyStatus === 'Rented' ? 'bg-[#e1f0da] text-[#1b6b51]' :
                        item.occupancyStatus === 'Owner Occupied' ? 'bg-[#b3efd4]/30 text-[#002d1f]' :
                        item.occupancyStatus === 'Vacant' ? 'bg-[#fef3c7] text-[#725c00]' : 'bg-[#f3e8ff] text-[#6b21a8]';

                      return (
                        <tr 
                          key={item.id} 
                          className="hover:bg-[#f8faf6] transition-colors cursor-pointer"
                          onClick={() => setSelectedProperty(item)}
                        >
                          <td className="p-3">
                            <div className="font-extrabold text-[#191c1a] text-xs">{item.propertyName}</div>
                            <div className="text-[10px] text-[#404944] flex items-center gap-1 mt-0.5">
                              <span className="material-symbols-outlined text-[12px] text-gray-400">location_on</span>
                              {item.location}
                            </div>
                          </td>

                          <td className="p-3">
                            <div className="font-semibold text-[#191c1a]">{item.type}</div>
                            <div className="text-[10px] text-[#404944]">{item.area} {item.areaUnit || 'sqft'}</div>
                          </td>

                          <td className="p-3">
                            {owner ? (
                              <div className="flex items-center gap-1.5">
                                <img src={getOwnerAvatar(owner.name)} alt={owner.name} referrerPolicy="no-referrer" className="w-5 h-5 rounded-full object-cover" />
                                <span className="font-semibold text-[#191c1a]">{owner.name}</span>
                              </div>
                            ) : (
                              <span className="text-gray-400">N/A</span>
                            )}
                          </td>

                          <td className="p-3 font-semibold text-[#404944]">{fmtCurr(pVal, true)}</td>
                          <td className="p-3 font-black text-[#002d1f]">{fmtCurr(mVal, true)}</td>

                          <td className="p-3 font-extrabold text-[#1b6b51]">
                            +{fmtCurr(gain, true)} ({gainPct.toFixed(1)}%)
                          </td>

                          <td className="p-3">
                            {rent > 0 ? (
                              <div>
                                <span className="font-bold text-[#725c00]">{fmtCurr(rent)}/mo</span>
                                <span className="text-[10px] text-gray-500 block">{rYield.toFixed(1)}% Yield</span>
                              </div>
                            ) : (
                              <span className="text-gray-400 text-[10px]">No Rent</span>
                            )}
                          </td>

                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${occColor}`}>
                              {item.occupancyStatus || 'Rented'}
                            </span>
                          </td>

                          <td className="p-3 text-right" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => {
                                  setEditingItem(item);
                                  setFormData({
                                    owner_id: item.owner_id || owners[0]?.id || '',
                                    propertyName: item.propertyName || '',
                                    type: item.type || 'Residential',
                                    location: item.location || '',
                                    area: item.area || '',
                                    areaUnit: item.areaUnit || 'sqft',
                                    purchaseDate: item.purchaseDate || today(),
                                    purchaseValue: item.purchaseValue || '',
                                    marketValue: item.marketValue || '',
                                    rentalIncome: item.rentalIncome || '',
                                    occupancyStatus: item.occupancyStatus || 'Rented',
                                    taxAmount: item.taxAmount || ''
                                  });
                                  setShowAddModal(true);
                                }}
                                className="p-1.5 text-[#404944] hover:text-[#002d1f] hover:bg-[#f1f4f0] rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
                                title="Edit Property"
                              >
                                <span className="material-symbols-outlined text-[18px]">edit</span>
                              </button>

                              <button
                                onClick={() => setDeletingId(item.id)}
                                className="p-1.5 text-[#404944] hover:text-[#ba1a1a] hover:bg-red-50 rounded-lg transition-colors border-none bg-transparent cursor-pointer flex items-center justify-center"
                                title="Delete Property"
                              >
                                <span className="material-symbols-outlined text-[18px]">delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredProperties.length === 0 && (
                      <tr>
                        <td colSpan="9" className="text-center py-8 text-gray-400 italic text-xs">
                          No property holdings recorded. Click "Add Property" or "Import" to upload real estate assets.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>

          {/* Right Column: Breakdown Cards (Matching PMS Sidebar Styling) */}
          <div className="space-y-6">
            
            {/* Asset Type Category Breakdown Card */}
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-sm space-y-4">
              <h3 className="text-xs font-bold text-[#002d1f] uppercase tracking-wider m-0">Asset Class Allocation</h3>
              
              <div className="space-y-3">
                {[
                  { type: 'Residential', color: '#002d1f', icon: 'home' },
                  { type: 'Commercial', color: '#725c00', icon: 'storefront' },
                  { type: 'Land', color: '#1b6b51', icon: 'landscape' },
                  { type: 'Agricultural', color: '#ba1a1a', icon: 'agriculture' }
                ].map(item => {
                  const val = aggregates.typeBreakdown[item.type] || 0;
                  const pct = aggregates.totalMarketVal > 0 ? (val / aggregates.totalMarketVal) * 100 : 0;
                  return (
                    <div key={item.type} className="space-y-1">
                      <div className="flex justify-between items-center text-xs font-bold">
                        <div className="flex items-center gap-1.5 text-[#191c1a]">
                          <span className="material-symbols-outlined text-sm" style={{ color: item.color }}>{item.icon}</span>
                          <span>{item.type}</span>
                        </div>
                        <span className="text-[#002d1f] text-[11px]">{fmtCurr(val, true)} ({pct.toFixed(0)}%)</span>
                      </div>
                      <div className="h-1.5 w-full bg-[#f1f4f0] rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: item.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Family Ownership Distribution Card */}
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

            {/* Property 15-Year Future Projection Card */}
            <div className="bg-[#fefce8] border border-[#fef08a] rounded-xl p-5 shadow-sm space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-black uppercase text-[#854d0e] tracking-wider">15-Year Property Projection</span>
                <span className="material-symbols-outlined text-[#854d0e] text-lg">trending_up</span>
              </div>
              <p className="text-xs text-[#a16207] m-0">
                Compounded asset valuation modeled at a consistent 8.0% p.a. growth rate:
              </p>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#fef08a]">
                <div>
                  <span className="text-[9px] font-bold text-[#854d0e] block uppercase">5-Yr (8.0%)</span>
                  <span className="text-xs font-black text-[#854d0e] block mt-0.5">{fmtCurr(projectionVal.val5y, true)}</span>
                  <span className="text-[9px] text-[#a16207] block">+{fmtCurr(projectionVal.val5y - aggregates.totalMarketVal, true)}</span>
                </div>
                <div>
                  <span className="text-[9px] font-bold text-[#854d0e] block uppercase">10-Yr (8.0%)</span>
                  <span className="text-xs font-black text-[#854d0e] block mt-0.5">{fmtCurr(projectionVal.val10y, true)}</span>
                  <span className="text-[9px] text-[#a16207] block">+{fmtCurr(projectionVal.val10y - aggregates.totalMarketVal, true)}</span>
                </div>
                <div>
                  <span className="text-[9px] font-bold text-[#854d0e] block uppercase">15-Yr (8.0%)</span>
                  <span className="text-xs font-black text-[#854d0e] block mt-0.5">{fmtCurr(projectionVal.val15y, true)}</span>
                  <span className="text-[9px] text-[#a16207] block">+{fmtCurr(projectionVal.val15y - aggregates.totalMarketVal, true)}</span>
                </div>
              </div>
            </div>

            {/* Innovative & Informative 15-Year Property Compounding SVG Graph */}
            {graphData && (
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#e1e3e0] pb-3">
                  <div>
                    <h3 className="text-xs font-black uppercase text-[#002d1f] tracking-wider m-0">15-Year Asset Compounding Trajectory</h3>
                    <p className="text-[10px] text-[#404944] m-0 mt-0.5">Interactive growth path per property modeled at 8.0% p.a. CAGR</p>
                  </div>
                  <div className="flex items-center gap-1.5 bg-[#004532]/10 px-2.5 py-1 rounded-full text-[10px] font-bold text-[#004532] w-fit">
                    <span className="material-symbols-outlined text-xs text-[#004532]">show_chart</span>
                    <span>Multi-Property Model</span>
                  </div>
                </div>

                {/* SVG Graph Viewport */}
                <div className="relative w-full h-[220px]">
                  <svg viewBox="0 0 400 180" className="w-full h-full overflow-visible">
                    <defs>
                      <linearGradient id="propTotalAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#002d1f" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#002d1f" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>

                    {/* Grid lines & Year Labels */}
                    {[0, 3, 6, 9, 12, 15].map((year, i) => {
                      const x = 35 + (i * 330) / 5;
                      return (
                        <g key={year}>
                          <line x1={x} y1="15" x2={x} y2="145" stroke="#e1e3e0" strokeDasharray="3 3" strokeWidth="1" />
                          <text x={x} y="162" textAnchor="middle" className="text-[9px] font-bold fill-[#404944]">Yr {year}</text>
                        </g>
                      );
                    })}

                    {/* Total Area Gradient Fill */}
                    {(() => {
                      const pts = graphData.totalPoints.map((pt, i) => {
                        const x = 35 + (i * 330) / 5;
                        const y = 145 - (pt.val / graphData.maxVal) * 120;
                        return `${x},${y}`;
                      }).join(" L ");
                      const areaD = `M ${pts} L ${35 + 330},145 L 35,145 Z`;
                      return <path d={areaD} fill="url(#propTotalAreaGrad)" />;
                    })()}

                    {/* Individual Property Curves */}
                    {graphData.propertyCurves.map((pc) => {
                      if (activePropertyFilter !== 'ALL' && activePropertyFilter !== pc.id) return null;
                      const d = pc.points.map((pt, i) => {
                        const x = 35 + (i * 330) / 5;
                        const y = 145 - (pt.val / graphData.maxVal) * 120;
                        return `${i === 0 ? 'M' : 'L'} ${x},${y}`;
                      }).join(" ");

                      return (
                        <g key={pc.id}>
                          <path d={d} fill="none" stroke={pc.color} strokeWidth="2" strokeLinecap="round" opacity={activePropertyFilter === 'ALL' || activePropertyFilter === pc.id ? "0.85" : "0.2"} />
                          {pc.points.map((pt, i) => {
                            const x = 35 + (i * 330) / 5;
                            const y = 145 - (pt.val / graphData.maxVal) * 120;
                            return (
                              <circle key={i} cx={x} cy={y} r="3" fill={pc.color} className="transition-all hover:r-5 cursor-pointer" />
                            );
                          })}
                        </g>
                      );
                    })}

                    {/* Total Portfolio Line */}
                    {(() => {
                      const d = graphData.totalPoints.map((pt, i) => {
                        const x = 35 + (i * 330) / 5;
                        const y = 145 - (pt.val / graphData.maxVal) * 120;
                        return `${i === 0 ? 'M' : 'L'} ${x},${y}`;
                      }).join(" ");
                      return <path d={d} fill="none" stroke="#002d1f" strokeWidth="3" strokeLinecap="round" />;
                    })()}

                    {/* Interactive Milestone Hover Nodes */}
                    {graphData.totalPoints.map((pt, i) => {
                      const x = 35 + (i * 330) / 5;
                      const y = 145 - (pt.val / graphData.maxVal) * 120;
                      const isHovered = hoverYearIndex === i;

                      return (
                        <g key={i} onMouseEnter={() => setHoverYearIndex(i)} onMouseLeave={() => setHoverYearIndex(null)} className="cursor-pointer">
                          <circle cx={x} cy={y} r={isHovered ? "7" : "4.5"} fill="#002d1f" stroke="#ffffff" strokeWidth="2" />
                        </g>
                      );
                    })}
                  </svg>

                  {/* Interactive Floating Tooltip Card (NO SCROLL, filters by active selection) */}
                  {hoverYearIndex !== null && (
                    <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-[#002d1f] text-white p-3.5 rounded-xl shadow-2xl text-xs z-20 border border-[#b3efd4]/40 min-w-[240px] pointer-events-none">
                      <div className="flex justify-between items-center pb-2 border-b border-[#b3efd4]/20 mb-2">
                        <span className="font-extrabold text-[#b3efd4] text-[11px] uppercase tracking-wider">
                          Year {graphData.years[hoverYearIndex]} Milestone
                        </span>
                        <span className="font-black text-white text-xs">
                          {activePropertyFilter === 'ALL' 
                            ? fmtCurr(graphData.totalPoints[hoverYearIndex].val, true)
                            : fmtCurr(graphData.propertyCurves.find(pc => pc.id === activePropertyFilter)?.points[hoverYearIndex]?.val || 0, true)
                          }
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {graphData.propertyCurves
                          .filter(pc => activePropertyFilter === 'ALL' || pc.id === activePropertyFilter)
                          .map(pc => {
                            const valAtYr = pc.points[hoverYearIndex]?.val || 0;
                            return (
                              <div key={pc.id} className="flex justify-between text-[10px] items-center gap-3">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: pc.color }} />
                                  <span className="truncate opacity-95 font-semibold text-white">{pc.name}</span>
                                </div>
                                <span className="font-extrabold text-[#b3efd4] shrink-0">{fmtCurr(valAtYr, true)}</span>
                              </div>
                            );
                          })
                        }
                      </div>
                    </div>
                  )}
                </div>

                {/* Property Filter Pills / Legend */}
                <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-[#e1e3e0]">
                  <button
                    onClick={() => setActivePropertyFilter('ALL')}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors cursor-pointer border-none ${
                      activePropertyFilter === 'ALL' ? 'bg-[#002d1f] text-white' : 'bg-[#f1f4f0] text-[#404944] hover:bg-[#e1e3e0]'
                    }`}
                  >
                    All Properties (Total)
                  </button>
                  {graphData.propertyCurves.map(pc => (
                    <button
                      key={pc.id}
                      onClick={() => setActivePropertyFilter(pc.id)}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors cursor-pointer border-none ${
                        activePropertyFilter === pc.id ? 'bg-[#002d1f] text-white' : 'bg-[#f1f4f0] text-[#404944] hover:bg-[#e1e3e0]'
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: pc.color }} />
                      <span className="truncate max-w-[100px]">{pc.name}</span>
                      <span className="opacity-75">({fmtCurr(pc.val15, true)})</span>
                    </button>
                  ))}
                </div>

                {/* Selected Property Option Details Panel */}
                {(() => {
                  if (activePropertyFilter === 'ALL') {
                    return (
                      <div className="bg-[#f8faf6] border border-[#e1e3e0] rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 text-[#002d1f] font-extrabold">
                          <span className="material-symbols-outlined text-[#004532] text-sm">domain</span>
                          <span>All Properties Combined Portfolio</span>
                        </div>
                        <div className="flex items-center gap-3 text-[10px] font-semibold text-[#404944] flex-wrap">
                          <span>Base: <strong className="text-[#002d1f] font-black">{fmtCurr(aggregates.totalMarketVal, true)}</strong></span>
                          <span>15-Yr Proj: <strong className="text-[#725c00] font-black">{fmtCurr(projectionVal.val15y, true)}</strong></span>
                          <span>Growth: <strong className="text-[#1b6b51] font-black">+{fmtCurr(projectionVal.val15y - aggregates.totalMarketVal, true)}</strong></span>
                        </div>
                      </div>
                    );
                  }

                  const selectedProp = properties.find(p => p.id === activePropertyFilter);
                  if (!selectedProp) return null;

                  const curVal = Number(selectedProp.marketValue) || Number(selectedProp.purchaseValue) || 0;
                  const proj15Val = Math.round(curVal * Math.pow(1.08, 15));
                  const gain15 = proj15Val - curVal;
                  const moRent = Number(selectedProp.rentalIncome) || 0;
                  const est15Rent = moRent * 12 * 15;

                  return (
                    <div className="bg-[#f0fdf4] border border-[#b3efd4] rounded-xl p-3.5 space-y-2 text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#b3efd4]/40 pb-2">
                        <div className="flex items-center gap-2">
                          <span className="material-symbols-outlined text-[#004532] text-sm">home</span>
                          <span className="font-extrabold text-[#002d1f] text-xs">{selectedProp.propertyName}</span>
                          <span className="px-2 py-0.5 rounded-full bg-[#004532]/10 text-[#004532] text-[9px] font-bold uppercase">{selectedProp.type}</span>
                        </div>
                        <div className="text-[10px] text-[#404944] font-semibold">
                          Location: <span className="font-bold text-[#191c1a]">{selectedProp.location}</span> ({selectedProp.area} {selectedProp.areaUnit || 'sqft'})
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[10px]">
                        <div>
                          <span className="text-[9px] text-[#404944] uppercase font-bold block">Current Value</span>
                          <span className="font-black text-[#002d1f] text-xs">{fmtCurr(curVal, true)}</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-[#404944] uppercase font-bold block">15-Yr Projected</span>
                          <span className="font-black text-[#725c00] text-xs">{fmtCurr(proj15Val, true)}</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-[#404944] uppercase font-bold block">Asset Growth</span>
                          <span className="font-black text-[#1b6b51] text-xs">+{fmtCurr(gain15, true)}</span>
                        </div>
                        <div>
                          <span className="text-[9px] text-[#404944] uppercase font-bold block">Est. 15-Yr Rent</span>
                          <span className="font-black text-[#004532] text-xs">{moRent > 0 ? fmtCurr(est15Rent, true) : 'Owner Occupied'}</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

              </div>
            )}

          </div>

        </div>

      </div>

      {/* Property Detail Modal */}
      {selectedProperty && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-xl shadow-2xl border border-[#bec9c2] space-y-4 max-h-[90vh] overflow-y-auto">
            
            <div className="flex justify-between items-start pb-3 border-b border-[#e1e3e0]">
              <div>
                <span className="px-2 py-0.5 bg-[#002d1f]/10 text-[#002d1f] rounded text-[10px] font-extrabold uppercase tracking-wider">
                  {selectedProperty.type} Property
                </span>
                <h2 className="text-xl font-extrabold text-[#002d1f] mt-1 m-0">{selectedProperty.propertyName}</h2>
                <p className="text-xs text-[#404944] m-0 mt-0.5 flex items-center gap-1">
                  <span className="material-symbols-outlined text-xs">location_on</span> {selectedProperty.location}
                </p>
              </div>
              <button 
                type="button" 
                onClick={() => setSelectedProperty(null)}
                className="text-gray-400 hover:text-black border-none bg-transparent cursor-pointer font-bold text-lg"
              >
                ✕
              </button>
            </div>

            {/* Modal Detail Cards */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-[#f8faf6] p-4 rounded-xl border border-[#e1e3e0]">
                <span className="text-[11px] font-bold text-[#404944] block">CURRENT MARKET VALUE</span>
                <span className="text-2xl font-black text-[#002d1f] mt-1 block">{fmtCurr(selectedProperty.marketValue)}</span>
                <span className="text-xs text-[#1b6b51] font-extrabold mt-1 block">
                  +{fmtCurr(Number(selectedProperty.marketValue) - Number(selectedProperty.purchaseValue), true)} Gain
                </span>
              </div>

              <div className="bg-[#f8faf6] p-4 rounded-xl border border-[#e1e3e0]">
                <span className="text-[11px] font-bold text-[#404944] block">HISTORICAL CAGR</span>
                <span className="text-2xl font-black text-[#725c00] mt-1 block">
                  {calcCAGR(selectedProperty.purchaseValue, selectedProperty.marketValue, selectedProperty.purchaseDate).toFixed(1)}% p.a.
                </span>
                <span className="text-xs text-[#404944] font-semibold mt-1 block">
                  Purchased on {selectedProperty.purchaseDate || 'N/A'}
                </span>
              </div>
            </div>

            <div className="space-y-2 text-xs border-t border-[#e1e3e0] pt-3">
              <div className="flex justify-between py-1.5 border-b border-[#e1e3e0]/40">
                <span className="text-gray-500 font-medium">Purchase Value</span>
                <span className="font-bold text-[#191c1a]">{fmtCurr(selectedProperty.purchaseValue)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#e1e3e0]/40">
                <span className="text-gray-500 font-medium">Property Size / Area</span>
                <span className="font-bold text-[#191c1a]">{selectedProperty.area} {selectedProperty.areaUnit || 'sqft'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#e1e3e0]/40">
                <span className="text-gray-500 font-medium">Monthly Rental Income</span>
                <span className="font-bold text-[#725c00]">{fmtCurr(selectedProperty.rentalIncome)} / mo</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#e1e3e0]/40">
                <span className="text-gray-500 font-medium">Gross Rental Yield</span>
                <span className="font-bold text-[#002d1f]">
                  {selectedProperty.marketValue > 0 ? (((Number(selectedProperty.rentalIncome) * 12) / Number(selectedProperty.marketValue)) * 100).toFixed(2) : 0}%
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-gray-500 font-medium">Annual Property Tax Outlay</span>
                <span className="font-bold text-[#ba1a1a]">{fmtCurr(selectedProperty.taxAmount)}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#e1e3e0] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedProperty(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-xs border-none cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Right Side Slide-Over Drawer (Matching PMS & Alternative Page Drawer Architecture) */}
      {showAddModal && (() => {
        const modalContent = (
          <div className="fixed inset-0 z-50 overflow-hidden overscroll-contain">
            <div 
              className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity overscroll-contain" 
              onClick={() => setShowAddModal(false)}
              onWheel={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onTouchMove={(e) => { e.preventDefault(); e.stopPropagation(); }}
            />
            <div 
              className="asset-drawer-panel fixed inset-y-0 right-0 max-w-lg w-full max-h-screen h-full bg-white shadow-2xl z-50 flex flex-col overflow-hidden overscroll-contain"
              onWheel={(e) => e.stopPropagation()}
            >
              
              {/* Header */}
              <div className="p-6 border-b border-[#bec9c2] flex items-center justify-between bg-[#f8faf6] shrink-0">
                <div>
                  <h2 className="asset-drawer-title text-xl font-bold text-[#002d1f] tracking-tight m-0">
                    {editingItem ? 'Edit Property Record' : 'Add Property Asset'}
                  </h2>
                  <p className="asset-drawer-subtitle text-xs text-[#404944] m-0 mt-1">
                    Record real estate property details, valuation &amp; rental yields.
                  </p>
                </div>
                <button 
                  type="button" 
                  onClick={() => setShowAddModal(false)}
                  className="p-2 hover:bg-[#f1f4f0] rounded-full transition-colors border-none bg-transparent cursor-pointer text-[#404944]"
                >
                  <span className="material-symbols-outlined text-lg">close</span>
                </button>
              </div>

              {/* Form Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar p-6 space-y-4">
                <div className="space-y-1">
                <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Property Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Sharma Family Residence"
                  value={formData.propertyName}
                  onChange={e => handleInputChange('propertyName', e.target.value)}
                  className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Property Type</label>
                  <select
                    value={formData.type}
                    onChange={e => handleInputChange('type', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  >
                    <option value="Residential">Residential</option>
                    <option value="Commercial">Commercial</option>
                    <option value="Land">Land</option>
                    <option value="Agricultural">Agricultural</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Property Owner</label>
                  <select
                    value={formData.owner_id}
                    onChange={e => handleInputChange('owner_id', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  >
                    {owners.map(o => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Location / City</label>
                <input
                  type="text"
                  placeholder="e.g. Bengaluru, Karnataka"
                  value={formData.location}
                  onChange={e => handleInputChange('location', e.target.value)}
                  className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Area Size</label>
                  <input
                    type="text"
                    placeholder="e.g. 2400"
                    value={formData.area}
                    onChange={e => handleInputChange('area', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Area Unit</label>
                  <select
                    value={formData.areaUnit}
                    onChange={e => handleInputChange('areaUnit', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  >
                    <option value="sqft">sqft</option>
                    <option value="acres">acres</option>
                    <option value="sqm">sqm</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Purchase Value ({currencySymbol}) *</label>
                  <IndianNumberInput
                    placeholder={isUS ? "e.g. 500,000" : "e.g. 80,00,000"}
                    value={formData.purchaseValue}
                    onChange={val => handleInputChange('purchaseValue', val)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Market Value ({currencySymbol}) *</label>
                  <IndianNumberInput
                    placeholder={isUS ? "e.g. 750,000" : "e.g. 1,40,00,000"}
                    value={formData.marketValue}
                    onChange={val => handleInputChange('marketValue', val)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Monthly Rent ({currencySymbol})</label>
                  <IndianNumberInput
                    placeholder={isUS ? "e.g. 2,800" : "e.g. 28,000"}
                    value={formData.rentalIncome}
                    onChange={val => handleInputChange('rentalIncome', val)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Occupancy Status</label>
                  <select
                    value={formData.occupancyStatus}
                    onChange={e => handleInputChange('occupancyStatus', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  >
                    <option value="Owner Occupied">Owner Occupied</option>
                    <option value="Rented">Rented</option>
                    <option value="Vacant">Vacant</option>
                    <option value="Partial">Partial</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Purchase Date</label>
                  <input
                    type="date"
                    value={formData.purchaseDate}
                    onChange={e => handleInputChange('purchaseDate', e.target.value)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Property Tax ({currencySymbol}/yr)</label>
                  <IndianNumberInput
                    placeholder={isUS ? "e.g. 8,400" : "e.g. 8,40,000"}
                    value={formData.taxAmount}
                    onChange={val => handleInputChange('taxAmount', val)}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-[#002d1f]/20 outline-none text-[#191c1a]"
                  />
                </div>
              </div>

              {/* PMS-style Live Real-Time Financial Gains Preview Card */}
              {formData.purchaseValue && formData.marketValue && (() => {
                const pVal = typeof formData.purchaseValue === 'number' ? formData.purchaseValue : Number(String(formData.purchaseValue).replace(/,/g, '')) || 0;
                const mVal = typeof formData.marketValue === 'number' ? formData.marketValue : Number(String(formData.marketValue).replace(/,/g, '')) || 0;
                const rent = typeof formData.rentalIncome === 'number' ? formData.rentalIncome : Number(String(formData.rentalIncome).replace(/,/g, '')) || 0;
                const diff = mVal - pVal;
                return (
                  <div className="p-4 bg-[#f8faf6] border border-[#bec9c2] rounded-lg space-y-1.5 text-xs font-bold text-[#002d1f]">
                    <div className="flex justify-between items-center">
                      <span className="text-[#404944]">Capital Appreciation:</span>
                      <span className={diff >= 0 ? 'text-[#1b6b51]' : 'text-red-600'}>
                        {fmtCurr(diff)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[#404944]">Unrealized Return %:</span>
                      <span className={diff >= 0 ? 'text-[#1b6b51]' : 'text-red-600'}>
                        {((diff / (pVal || 1)) * 100).toFixed(1)}%
                      </span>
                    </div>
                    {rent > 0 && (
                      <div className="flex justify-between items-center pt-1 border-t border-[#bec9c2]/40">
                        <span className="text-[#404944]">Gross Rental Yield:</span>
                        <span className="text-[#725c00]">
                          {(((rent * 12) / (mVal || 1)) * 100).toFixed(2)}% p.a.
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}

              </div>

              {/* Action Buttons - Docked in Footer */}
              <div 
                className="p-4 border-t border-[#bec9c2] bg-white shrink-0 flex gap-3 overscroll-none"
                onWheel={(e) => { e.preventDefault(); e.stopPropagation(); }}
                onTouchMove={(e) => { e.preventDefault(); e.stopPropagation(); }}
              >
                {editingItem && (
                  <button
                    type="button"
                    onClick={() => setDeletingId(editingItem.id)}
                    className="flex-1 py-3 px-4 bg-red-600 text-white rounded-lg font-bold text-xs hover:bg-red-700 active:scale-95 transition-all border-none cursor-pointer"
                  >
                    Delete
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-3 px-4 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-[#404944] hover:bg-[#f1f4f0] active:scale-95 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="flex-1 py-3 px-4 bg-[#002d1f] text-white rounded-lg font-bold text-xs hover:bg-[#002116] active:scale-95 transition-all border-none cursor-pointer shadow-sm"
                >
                  Save Property
                </button>
              </div>

            </div>
          </div>
        );
        return typeof document !== 'undefined' && document.body ? createPortal(modalContent, document.body) : modalContent;
      })()}

      {/* Delete Confirmation Modal */}
      {deletingId && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl border border-[#bec9c2] text-center space-y-4">
            <span className="material-symbols-outlined text-4xl text-[#ba1a1a]">warning</span>
            <h3 className="text-base font-extrabold text-[#191c1a] m-0">Confirm Deletion</h3>
            <p className="text-xs text-[#404944] leading-relaxed">
              Are you sure you want to delete this property record? This action cannot be undone.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <button
                onClick={() => setDeletingId(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-xs border-none cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deletingId)}
                className="px-4 py-2 bg-[#ba1a1a] hover:bg-red-800 text-white rounded-xl font-bold text-xs border-none cursor-pointer shadow-md"
              >
                Delete Property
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
              <h3 className="text-lg font-extrabold text-[#191c1a]">Delete All Real Estate Properties</h3>
            </div>
            <p className="text-xs text-[#404944]">
              Are you sure you want to permanently delete all <strong>{properties.length}</strong> real estate properties? This will reset all real estate records and update your total net worth. This action cannot be undone.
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

      {/* Import Confirmation & Allocation Modal */}
      <ImportConfirmModal
        isOpen={!!pendingImport}
        onClose={() => setPendingImport(null)}
        onConfirm={handleConfirmImportAllocation}
        pageName="Real Estate Property"
        assetLabel="Real Estate & Property"
        assetType="property"
        fileName={pendingImport?.fileName}
        existingCount={pendingImport?.existingCount || 0}
        importedItems={pendingImport?.importedItems || []}
        owners={owners}
      />

    </div>
  );
}
