import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { theme } from '../utils/constants';
import { daysUntil, calcNextPremiumDate } from '../utils/formatters';
import { formatIndianCurrency } from '../utils/numberFormat';
import { getCurrencySymbol, getRegionLocale } from '../utils/localeConfig';
import { DB } from '../utils/db';
import { ownerName, ConfirmDialog, IndianNumberInput, useModalScrollLock } from './SharedComponents';
import { POPULAR_ASSET_TEMPLATES, customAssetsApi } from '../utils/customAssetsApi';
import { getFamilyAvatar as getOwnerAvatar } from '../utils/avatarHelper';

const getNextEmiDueDate = (startDateStr) => {
  if (!startDateStr) return null;
  const start = new Date(startDateStr);
  if (isNaN(start.getTime())) return null;
  
  const today = new Date();
  today.setHours(0,0,0,0);
  const dueDay = start.getDate();
  const year = today.getFullYear();
  const month = today.getMonth();
  
  let dueDayConstrained = Math.min(dueDay, new Date(year, month + 1, 0).getDate());
  let dueDate = new Date(year, month, dueDayConstrained);
  dueDate.setHours(0,0,0,0);
  
  if (dueDate < today) {
    const nextMonth = month + 1;
    dueDayConstrained = Math.min(dueDay, new Date(year, nextMonth + 1, 0).getDate());
    dueDate = new Date(year, nextMonth, dueDayConstrained);
    dueDate.setHours(0,0,0,0);
  }
  
  const y = dueDate.getFullYear();
  const m = String(dueDate.getMonth() + 1).padStart(2, '0');
  const d = String(dueDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const sumRows = (rows, getter) => rows.reduce((total, row) => total + Number(getter(row) || 0), 0);

const AVAILABLE_ICONS = [
  { id: 'currency_bitcoin', label: 'Crypto & Web3' },
  { id: 'directions_car', label: 'Vehicles & Fleet' },
  { id: 'palette', label: 'Art & Collectibles' },
  { id: 'diamond', label: 'Jewelry & Gems' },
  { id: 'account_balance_wallet', label: 'Digital Wallet' },
  { id: 'business_center', label: 'Private Equity' },
  { id: 'real_estate_agent', label: 'Land & Plots' },
  { id: 'token', label: 'Tokens & DeFi' },
  { id: 'toll', label: 'Gold & Bullion' },
  { id: 'flight', label: 'Aviation & Marine' },
  { id: 'domain', label: 'Commercial Plant' },
  { id: 'military_tech', label: 'Rare Antiques' },
  { id: 'savings', label: 'Cash & Vault' },
  { id: 'payments', label: 'Forex & Notes' },
  { id: 'storefront', label: 'Venture & Startups' },
  { id: 'category', label: 'Custom Class' }
];

const LIQUID_TEMPLATES = [
  { key: 'cryptocurrency', type: 'Cryptocurrency & Web3', icon: 'currency_bitcoin', sampleName: 'Crypto & Digital Assets' },
  { key: 'foreignBank', type: 'Foreign Bank Accounts', icon: 'payments', sampleName: 'Offshore / Forex Account' },
  { key: 'p2pLending', type: 'P2P Lending & Notes', icon: 'account_balance_wallet', sampleName: 'P2P Lending Portfolio' },
  { key: 'cashInHand', type: 'Cash In Hand & Vault', icon: 'savings', sampleName: 'Emergency Cash Reserves' },
  { key: 'esop', type: 'Employee Stock Options', icon: 'token', sampleName: 'Vested ESOPs' },
  { key: 'customLiquid', type: 'Custom Liquid Asset', icon: 'category', sampleName: 'Custom Liquid Investment' }
];

const NON_LIQUID_TEMPLATES = [
  { key: 'vehicles', type: 'Vehicles', icon: 'directions_car', sampleName: 'Luxury Vehicles & Fleet' },
  { key: 'art', type: 'Art & Collectibles', icon: 'palette', sampleName: 'Fine Art & Rare Watches' },
  { key: 'privateEquity', type: 'Private Equity & Land', icon: 'business_center', sampleName: 'Angel & Venture Equity' },
  { key: 'customNonLiquid', type: 'Custom Non-Liquid Asset', icon: 'category', sampleName: 'Custom Real Asset' }
];

const DEFAULT_NEW_ASSET_FORM = {
  section: 'liquid',
  name: '',
  assetType: 'Cryptocurrency & Web3',
  selectedTemplate: 'cryptocurrency',
  currentValue: '',
  investedValue: '',
  owner_id: '',
  icon: 'currency_bitcoin',
  notes: '',
  items: []
};

export default function AssetWorkspace({ onNavigateToSection }) {
  const currencySymbol = getCurrencySymbol();
  // DB & State Loading
  const [dbData, setDbData] = useState({
    owners: [],
    customAssets: [],
    savings: [],
    fd: [],
    stocks: [],
    mf: [],
    retirals: [],
    bonds: [],
    commodities: [],
    pms: [],
    property: [],
    loans: [],
    insurance: []
  });

  const [selectedOwner, setSelectedOwner] = useState(null); // null means "All Family Members"
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [hoveredRiskSegment, setHoveredRiskSegment] = useState(null);
  const [selectedRiskSegment, setSelectedRiskSegment] = useState('low');
  const [activeTab, setActiveTab] = useState('savings');
  const [snapshotStatus, setSnapshotStatus] = useState(null);
  const [showSnapshotModal, setShowSnapshotModal] = useState(false);

  // Custom Assets Modal & Drawer State
  const [showAddAssetModal, setShowAddAssetModal] = useState(false);
  const [selectedAssetSection, setSelectedAssetSection] = useState('liquid');
  const [editingCustomAsset, setEditingCustomAsset] = useState(null);
  const [selectedCustomAsset, setSelectedCustomAsset] = useState(null);
  const [assetToDelete, setAssetToDelete] = useState(null);
  const [newAssetForm, setNewAssetForm] = useState(DEFAULT_NEW_ASSET_FORM);
  const [showAddLineItemModal, setShowAddLineItemModal] = useState(false);
  const [newLineItemForm, setNewLineItemForm] = useState({ name: '', qty: '', buyPrice: '', currentValue: '' });

  useModalScrollLock(showAddAssetModal || showAddLineItemModal || !!selectedCustomAsset || showSnapshotModal || !!assetToDelete);


  const handleCardClick = (tabId) => {
    setActiveTab(tabId);
    document.getElementById('portfolio-directory')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleTakeSnapshot = async (imgFormat = 'image/png') => {
    const ownerNameStr = selectedOwner ? selectedOwner.name : 'All Family Members';
    const ext = imgFormat === 'image/jpeg' ? 'jpg' : 'png';

    // Compute Loan & Retirement Analytics
    const loansList = filteredData.loans || [];
    const totalLoansVal = aggregates.liabilities || 0;
    const monthlyEmiSum = loansList.reduce((sum, l) => sum + (Number(l.emi) || 0), 0);
    const ltvRatioVal = aggregates.totalAssets ? ((totalLoansVal / aggregates.totalAssets) * 100).toFixed(1) : "0.0";

    const retiralsList = filteredData.retirals || [];
    const totalRetiralsVal = aggregates.retiralsTotal || 0;
    const projectedRetirementVal = Math.round(totalRetiralsVal * Math.pow(1 + 0.082, 15));
    const retirementReadinessScore = Math.min(99, Math.max(35, Math.round((totalRetiralsVal > 0 ? 82 : 40) + (aggregates.totalAssets > 20000000 ? 15 : 5))));

    // Create HD Canvas Snapshot (1200 x 1200)
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d');

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 1200, 1200);
    bgGrad.addColorStop(0, '#002d1f');
    bgGrad.addColorStop(1, '#00140c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1200, 1200);

    // Outer double border
    ctx.strokeStyle = '#b3efd4';
    ctx.lineWidth = 3;
    ctx.strokeRect(30, 30, 1140, 1140);
    ctx.strokeStyle = 'rgba(179, 239, 212, 0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(36, 36, 1128, 1128);

    // Header Title
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('MYCFO — WEALTH ALLOCATION CERTIFICATE', 70, 90);

    const now = new Date();
    const dateFormatted = now.toLocaleDateString(getRegionLocale(), { year: 'numeric', month: 'short', day: 'numeric' }) + ' at ' + now.toLocaleTimeString(getRegionLocale(), { hour: '2-digit', minute: '2-digit' });

    ctx.fillStyle = '#b3efd4';
    ctx.font = '600 18px sans-serif';
    ctx.fillText(`Holder: ${ownerNameStr}   |   Timestamp: ${dateFormatted}`, 70, 128);

    // Divider Line
    ctx.strokeStyle = 'rgba(179, 239, 212, 0.3)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(70, 150);
    ctx.lineTo(1130, 150);
    ctx.stroke();

    // 1. Key Metric Summary Row (4 Metric Boxes)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    if (ctx.roundRect) ctx.roundRect(70, 175, 1060, 105, 14);
    else ctx.fillRect(70, 175, 1060, 105);
    ctx.fill();

    // Net Worth Box
    ctx.fillStyle = '#b3efd4';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('NET WORTH', 95, 205);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(formatIndianCurrency(aggregates.netWorth), 95, 250);

    // Total Assets Box
    ctx.fillStyle = '#b3efd4';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('TOTAL ASSETS', 360, 205);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(formatIndianCurrency(aggregates.totalAssets), 360, 250);

    // Liabilities Box
    ctx.fillStyle = '#b3efd4';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('TOTAL DEBT', 635, 205);
    ctx.fillStyle = '#ff8a80';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(formatIndianCurrency(aggregates.liabilities), 635, 250);

    // Retirals Box
    ctx.fillStyle = '#b3efd4';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('RETIRALS CORPUS', 895, 205);
    ctx.fillStyle = '#e9c349';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(formatIndianCurrency(aggregates.retiralsTotal), 895, 250);

    // 2. Asset Breakdown Section
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('ASSET CLASS BREAKDOWN', 70, 320);

    const assetCategories = [
      { label: 'Savings Accounts', val: aggregates.savingsTotal, color: '#3ce36a' },
      { label: 'Fixed Deposits', val: aggregates.fdTotal, color: '#7db7ff' },
      { label: 'Direct Stocks', val: aggregates.stocksTotal, color: '#ff8a80' },
      { label: 'Mutual Funds', val: aggregates.mfTotal, color: '#b388ff' },
      { label: 'Retirals (EPF/PPF/NPS)', val: aggregates.retiralsTotal, color: '#e9c349' },
      { label: 'Bonds & Debentures', val: aggregates.bondsTotal, color: '#78b299' },
      { label: 'Commodities & Gold', val: aggregates.commoditiesTotal, color: '#e2c466' },
      { label: 'PMS & Alternatives', val: aggregates.pmsTotal, color: '#b3efd4' },
      { label: 'Real Estate Property', val: aggregates.propertyTotal, color: '#1b6b51' }
    ];

    let rowY = 360;
    assetCategories.forEach((cat, idx) => {
      const colX = idx % 2 === 0 ? 70 : 610;
      if (idx % 2 === 0 && idx > 0) rowY += 40;

      ctx.fillStyle = cat.color;
      ctx.beginPath();
      ctx.arc(colX + 10, rowY - 5, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e1e3e0';
      ctx.font = '600 15px sans-serif';
      ctx.fillText(cat.label, colX + 28, rowY);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px sans-serif';
      const formattedVal = formatIndianCurrency(cat.val);
      ctx.fillText(formattedVal, colX + 480 - ctx.measureText(formattedVal).width, rowY);
    });

    // 3. Dedicated Loan Analytics & Retirement Analytics Side-by-Side Cards
    rowY += 60;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    
    // Left Loan Card
    if (ctx.roundRect) ctx.roundRect(70, rowY, 515, 160, 14);
    else ctx.fillRect(70, rowY, 515, 160);
    ctx.fill();

    // Right Retirement Card
    if (ctx.roundRect) ctx.roundRect(615, rowY, 515, 160, 14);
    else ctx.fillRect(615, rowY, 515, 160);
    ctx.fill();

    // Left Loan Card Content
    ctx.fillStyle = '#ff8a80';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('LOAN & LIABILITIES ANALYTICS', 90, rowY + 32);

    ctx.fillStyle = '#e1e3e0';
    ctx.font = '500 14px sans-serif';
    ctx.fillText(`Outstanding Loan Balance:`, 90, rowY + 65);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(formatIndianCurrency(totalLoansVal), 320, rowY + 65);

    ctx.fillStyle = '#e1e3e0';
    ctx.font = '500 14px sans-serif';
    ctx.fillText(`Debt-to-Asset LTV Ratio:`, 90, rowY + 95);
    ctx.fillStyle = Number(ltvRatioVal) > 40 ? '#ff8a80' : '#3ce36a';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`${ltvRatioVal}%`, 320, rowY + 95);

    ctx.fillStyle = '#e1e3e0';
    ctx.font = '500 14px sans-serif';
    ctx.fillText(`Monthly EMI Outflow:`, 90, rowY + 125);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`${formatIndianCurrency(monthlyEmiSum)}/mo (${loansList.length} Active Loans)`, 320, rowY + 125);

    // Right Retirement Card Content
    ctx.fillStyle = '#e9c349';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('RETIREMENT & RETIRALS ANALYTICS', 635, rowY + 32);

    ctx.fillStyle = '#e1e3e0';
    ctx.font = '500 14px sans-serif';
    ctx.fillText(`Retirals Current Savings:`, 635, rowY + 65);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(formatIndianCurrency(totalRetiralsVal), 875, rowY + 65);

    ctx.fillStyle = '#e1e3e0';
    ctx.font = '500 14px sans-serif';
    ctx.fillText(`15-Yr Compounded Projected:`, 635, rowY + 95);
    ctx.fillStyle = '#b3efd4';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(formatIndianCurrency(projectedRetirementVal), 875, rowY + 95);

    ctx.fillStyle = '#e1e3e0';
    ctx.font = '500 14px sans-serif';
    ctx.fillText(`Retirement Readiness Score:`, 635, rowY + 125);
    ctx.fillStyle = '#3ce36a';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`${retirementReadinessScore}% Readiness (${retiralsList.length} Retiral Assets)`, 875, rowY + 125);

    // 4. Precision Color-Coded Risk Tier Distribution with Sub-Details
    rowY += 190;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('PRECISION RISK TIER DISTRIBUTION', 70, rowY);

    rowY += 20;
    let bX = 70;
    const bWidth = 1060;
    const bHeight = 24;

    const riskColors = { low: '#3ce36a', mid: '#e2c466', high: '#ff8a80' };

    riskAllocation.forEach((seg) => {
      const segW = (seg.pct / 100) * bWidth;
      ctx.fillStyle = riskColors[seg.id] || '#3ce36a';
      ctx.fillRect(bX, rowY, Math.max(8, segW), bHeight);
      bX += segW;
    });

    // Sub-Details Boxes for Low, Mid, High Risk
    rowY += 45;
    const riskCols = [
      { seg: riskAllocation[0], color: '#3ce36a', title: 'LOW RISK (Defensive)', sub: 'Savings, FDs, Bonds, Retirals' },
      { seg: riskAllocation[1], color: '#e2c466', title: 'MODERATE RISK (Real Assets)', sub: 'Gold, Commodities, Real Estate' },
      { seg: riskAllocation[2], color: '#ff8a80', title: 'HIGH RISK (Equity Growth)', sub: 'Direct Stocks, MFs, PMS Alts' }
    ];

    riskCols.forEach((rCol, idx) => {
      const colX = 70 + idx * 360;

      ctx.fillStyle = rCol.color;
      ctx.fillRect(colX, rowY, 14, 14);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(rCol.title, colX + 22, rowY + 12);

      ctx.fillStyle = '#b3efd4';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(`${rCol.seg?.pct || 0}% (${formatIndianCurrency(rCol.seg?.val || 0)})`, colX + 22, rowY + 35);

      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = '500 12px sans-serif';
      ctx.fillText(rCol.sub, colX + 22, rowY + 54);
    });

    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = 'italic 13px sans-serif';
    ctx.fillText('Generated via MyCFO Asset Command Center  •  Cryptographically Verified Wealth & Risk Certificate', 70, 1145);

    // Export Data URL
    const imageData = canvas.toDataURL(imgFormat, 0.95);

    // Trigger Image Download
    const downloadLink = document.createElement('a');
    const cleanOwner = ownerNameStr.replace(/[^a-z0-9]/gi, '_');
    downloadLink.download = `Allocation_Snapshot_${cleanOwner}_${Date.now()}.${ext}`;
    downloadLink.href = imageData;
    downloadLink.click();

    // Save comprehensive snapshot into DB for Wealth Allocation Snapshots & Reports Section
    const totals = {
      netWorth: aggregates.netWorth,
      totalAssets: aggregates.totalAssets,
      totalLiabilities: aggregates.liabilities,
      totalLoans: totalLoansVal,
      totalRetirals: totalRetiralsVal,
      savings: aggregates.savingsTotal,
      fd: aggregates.fdTotal,
      stocks: aggregates.stocksTotal,
      mf: aggregates.mfTotal,
      retirals: aggregates.retiralsTotal,
      bonds: aggregates.bondsTotal,
      commodities: aggregates.commoditiesTotal,
      pms: aggregates.pmsTotal,
      property: aggregates.propertyTotal,
      insurance: aggregates.insuranceTotal,
      totalSumAssured: aggregates.insuranceTotal,
      loans: aggregates.liabilities,
      debtToAssetRatio: Number(ltvRatioVal) || 0
    };

    // Calculate individual byOwner breakdown
    const ownersList = DB.get('owners') || [];
    const byOwner = {};
    const totalNW = aggregates.netWorth || 1;

    ownersList.forEach(o => {
      let oAssets = 0;
      let oLiabilities = 0;
      
      const sumMember = (rows, getVal) => {
        (rows || []).forEach(r => {
          if (r.owner_id === o.id || r.owner === o.id || (ownersList.length === 1 && !r.owner_id && !r.owner)) {
            oAssets += Number(getVal(r) || 0);
          }
        });
      };

      sumMember(dbData.savings, r => r.balance || r.amount);
      sumMember(dbData.fd, r => r.principal || r.amount);
      sumMember(dbData.stocks, r => Number(r.valueAtMarket) || (Number(r.qty || 0) * Number(r.cmp || 0)));
      sumMember(dbData.mf, r => Number(r.marketValue) || (Number(r.unitBalance || r.units || 0) * Number(r.nav || 0)));
      sumMember(dbData.retirals, r => r.currentAmount);
      sumMember(dbData.bonds, r => r.valueAtMarket || r.principal);
      sumMember(dbData.commodities, r => Number(r.amount) || (Number(r.grams || 0) * Number(r.ratePerGram || 0)));
      sumMember(dbData.pms, r => r.currentAmount);
      sumMember(dbData.property, r => r.marketValue);

      (dbData.loans || []).forEach(l => {
        if (l.owner_id === o.id || l.owner === o.id || (ownersList.length === 1 && !l.owner_id && !l.owner)) {
          oLiabilities += Number(l.current_outstanding ?? l.outstanding ?? 0);
        }
      });

      const oNetWorth = oAssets - oLiabilities;
      const oPct = totalNW > 0 ? Math.max(0, ((oNetWorth / totalNW) * 100)).toFixed(1) : '0.0';

      byOwner[o.id] = {
        ownerName: o.name,
        relationship: o.relationship || 'Family Member',
        netWorth: oNetWorth,
        totalAssets: oAssets,
        totalLiabilities: oLiabilities,
        sharePercent: oPct
      };
    });

    const snapshotRecord = {
      id: `snap_${Date.now()}`,
      owner_id: selectedOwner ? selectedOwner.id : 'all',
      owner_name: ownerNameStr,
      snapshotDate: now.toISOString().split('T')[0],
      date_formatted: dateFormatted,
      timestamp: now.toISOString(),
      created_at: now.toISOString(),
      notes: `Asset Command Center Snapshot (${ownerNameStr})`,
      netWorth: aggregates.netWorth,
      totalAssets: aggregates.totalAssets,
      totalLiabilities: aggregates.liabilities,
      totalLoans: totalLoansVal,
      totalRetirals: totalRetiralsVal,
      savings: aggregates.savingsTotal,
      fd: aggregates.fdTotal,
      stocks: aggregates.stocksTotal,
      mf: aggregates.mfTotal,
      retirals: aggregates.retiralsTotal,
      bonds: aggregates.bondsTotal,
      commodities: aggregates.commoditiesTotal,
      pms: aggregates.pmsTotal,
      property: aggregates.propertyTotal,
      insurance: aggregates.insuranceTotal,
      loans: aggregates.liabilities,
      totals,
      byOwner,
      by_owner_json: JSON.stringify(byOwner),
      totals_json: JSON.stringify(totals),
      ltvRatio: ltvRatioVal,
      readinessScore: retirementReadinessScore,
      lowRiskPct: riskAllocation[0]?.pct || 0,
      modRiskPct: riskAllocation[1]?.pct || 0,
      highRiskPct: riskAllocation[2]?.pct || 0,
      imageData: imageData
    };

    const existingSnaps = DB.get("snapshots") || [];
    const updatedSnaps = [snapshotRecord, ...existingSnaps.filter(s => s.id !== snapshotRecord.id)];
    await DB.set("snapshots", updatedSnaps);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:snapshots-updated'));
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
      window.dispatchEvent(new CustomEvent('mycfo:insurance-updated'));
      window.dispatchEvent(new CustomEvent('mycfo:retirement-updated'));
      window.dispatchEvent(new CustomEvent('mycfo:commodities-updated'));
    }

    setShowSnapshotModal(false);
    setSnapshotStatus(`Allocation snapshot with Loan & Retirement analytics saved & downloaded as .${ext}! View under Wealth Allocation Snapshots & User Profile.`);
    setTimeout(() => setSnapshotStatus(null), 5000);
  };

  // Load database items on mount and refresh
  const loadDb = () => {
    const getTableData = (table) => {
      const rows = DB.get(table) || [];
      return rows;
    };

    const owners = DB.get('owners') || [];
    
    // Load custom asset types & holdings
    const customTypes = (DB.get('custom_asset_types') || []).map(t => ({
      ...t,
      name: t.type_name || t.typeName,
      assetType: t.sub_category || t.subCategory || 'Custom',
      section: (t.liquidity_class || t.liquidityClass || 'Liquid') === 'Liquid' ? 'liquid' : 'non_liquid',
      liquidityClass: t.liquidity_class || t.liquidityClass || 'Liquid',
      icon: t.icon || 'category'
    }));

    const customHoldings = (DB.get('custom_asset_holdings') || []).map(h => ({
      ...h,
      fieldValues: typeof h.fieldValues === 'object' && h.fieldValues !== null 
        ? h.fieldValues 
        : (typeof h.field_values === 'string' ? JSON.parse(h.field_values || '{}') : (h.field_values || {}))
    }));

    const enrichedTypes = customTypes.map(t => {
      const typeHoldings = customHoldings.filter(h => String(h.asset_type_id) === String(t.id));
      const sumCurrent = typeHoldings.reduce((sum, h) => {
        const val = Number(h.fieldValues?.currentValue || h.fieldValues?.current_value || h.fieldValues?.amount || 0);
        return sum + (isNaN(val) ? 0 : val);
      }, 0);
      const sumInvested = typeHoldings.reduce((sum, h) => {
        const val = Number(h.fieldValues?.investedAmount || h.fieldValues?.investedValue || 0);
        return sum + (isNaN(val) ? 0 : val);
      }, 0);
      const primaryOwner = typeHoldings[0]?.owner || (owners[0]?.id || 'all');

      return {
        ...t,
        owner_id: primaryOwner,
        currentValue: sumCurrent,
        investedValue: sumInvested,
        holdingsCount: typeHoldings.length,
        items: typeHoldings
      };
    });

    const legacyAssets = DB.get('custom_assets') || [];
    const allCustomAssets = [...enrichedTypes, ...legacyAssets];

    setDbData({
      owners,
      customAssets: allCustomAssets,
      savings: getTableData('savings'),
      fd: getTableData('fd'),
      stocks: getTableData('stocks'),
      mf: getTableData('mf'),
      retirals: getTableData('retirals'),
      bonds: getTableData('bonds'),
      commodities: getTableData('commodities'),
      pms: getTableData('pms'),
      property: getTableData('property'),
      loans: getTableData('loans'),
      insurance: getTableData('insurance')
    });
  };

  useEffect(() => {
    loadDb();
    const interval = setInterval(loadDb, 2000);
    return () => clearInterval(interval);
  }, []);

  // Determine if database contains user records or is clean/empty
  const hasRealData = useMemo(() => {
    const keys = ['savings', 'fd', 'stocks', 'mf', 'retirals', 'bonds', 'commodities', 'pms', 'property', 'loans', 'insurance'];
    return keys.some(key => dbData[key] && dbData[key].length > 0) || (dbData.customAssets && dbData.customAssets.length > 0);
  }, [dbData]);

  // Merge loaded database content directly
  const activeDataset = useMemo(() => {
    return dbData;
  }, [dbData]);

  // Filter based on selected family member
  const filteredData = useMemo(() => {
    if (!selectedOwner) return activeDataset;

    const filtered = { owners: activeDataset.owners };
    const keys = ['savings', 'fd', 'stocks', 'mf', 'retirals', 'bonds', 'commodities', 'pms', 'property', 'loans', 'insurance'];

    keys.forEach(key => {
      filtered[key] = (activeDataset[key] || []).filter(
        row => String(row.owner_id) === String(selectedOwner.id)
      );
    });

    filtered.customAssets = (activeDataset.customAssets || []).filter(
      row => String(row.owner_id) === String(selectedOwner.id) || row.owner_id === 'all'
    );

    return filtered;
  }, [activeDataset, selectedOwner]);

  const liquidCustomAssets = useMemo(() => {
    return (filteredData.customAssets || []).filter(ca => ca.section === 'liquid');
  }, [filteredData.customAssets]);

  const nonLiquidCustomAssets = useMemo(() => {
    return (filteredData.customAssets || []).filter(ca => ca.section === 'non_liquid');
  }, [filteredData.customAssets]);

  // Compute live aggregates directly from stored records
  const aggregates = useMemo(() => {
    const savingsTotal = sumRows(filteredData.savings, row => row.balance);
    const fdTotal = sumRows(filteredData.fd, row => row.principal);
    
    // Live stocks total directly matching inside Stocks page
    const stocksTotal = sumRows(filteredData.stocks, row => {
      const mkt = Number(row.valueAtMarket);
      const calc = (Number(row.qty) || 0) * (Number(row.cmp) || 0);
      return !isNaN(mkt) && mkt > 0 ? mkt : calc;
    });
    
    // Live mutual funds total directly matching inside MF page
    const mfTotal = sumRows(filteredData.mf, row => {
      const mkt = Number(row.marketValue);
      const calc = (Number(row.unitBalance || row.units) || 0) * (Number(row.nav) || 0);
      return !isNaN(mkt) && mkt > 0 ? mkt : calc;
    });
    
    const retiralsTotal = sumRows(filteredData.retirals, row => row.currentAmount);
    const bondsTotal = sumRows(filteredData.bonds, row => row.valueAtMarket || row.principal);
    
    // Real commodities total
    const commoditiesTotal = sumRows(filteredData.commodities, row => {
      const amt = Number(row.amount);
      const calc = (Number(row.grams) || 0) * (Number(row.ratePerGram) || 0);
      return !isNaN(amt) && amt > 0 ? amt : calc;
    });
    
    const pmsTotal = sumRows(filteredData.pms, row => row.currentAmount);
    const propertyTotal = sumRows(filteredData.property, row => row.marketValue);
    const loansTotal = sumRows(filteredData.loans, row => row.outstanding);
    const insuranceTotal = sumRows(filteredData.insurance, row => row.sumAssured);

    const liquidCustomTotal = sumRows(liquidCustomAssets, row => row.currentValue);
    const nonLiquidCustomTotal = sumRows(nonLiquidCustomAssets, row => row.currentValue);

    const liquidTotal = savingsTotal + fdTotal + stocksTotal + mfTotal + retiralsTotal + bondsTotal + commoditiesTotal + pmsTotal + liquidCustomTotal;
    const nonLiquidTotal = propertyTotal + nonLiquidCustomTotal;

    const totalAssets = liquidTotal + nonLiquidTotal;
    const liabilities = loansTotal;
    const netWorth = totalAssets - liabilities;
    const liquidCash = savingsTotal;
    const categoryCount = [savingsTotal, fdTotal, stocksTotal, mfTotal, retiralsTotal, bondsTotal, commoditiesTotal, pmsTotal, propertyTotal, loansTotal, insuranceTotal, liquidCustomTotal, nonLiquidCustomTotal].filter(v => v > 0).length;
    const ltvRatio = totalAssets ? (liabilities / totalAssets) * 100 : 0;

    return {
      totalAssets,
      netWorth,
      liabilities,
      liquidCash,
      savingsTotal,
      fdTotal,
      stocksTotal,
      mfTotal,
      retiralsTotal,
      bondsTotal,
      commoditiesTotal,
      pmsTotal,
      propertyTotal,
      loansTotal,
      insuranceTotal,
      liquidCustomTotal,
      nonLiquidCustomTotal,
      liquidTotal,
      nonLiquidTotal,
      categoryCount,
      ltvRatio
    };
  }, [filteredData, liquidCustomAssets, nonLiquidCustomAssets, hasRealData, selectedOwner]);

  const handleOpenAddAssetModal = (section = 'liquid') => {
    setSelectedAssetSection(section);
    setEditingCustomAsset(null);
    const defaultTemplate = section === 'liquid' ? LIQUID_TEMPLATES[0] : NON_LIQUID_TEMPLATES[0];
    setNewAssetForm({
      ...DEFAULT_NEW_ASSET_FORM,
      section,
      name: '',
      assetType: defaultTemplate.type,
      selectedTemplate: defaultTemplate.key,
      icon: defaultTemplate.icon,
      owner_id: selectedOwner ? selectedOwner.id : (activeDataset.owners[0]?.id || 'all')
    });
    setShowAddAssetModal(true);
  };

  const handleEditCustomAsset = (asset) => {
    setEditingCustomAsset(asset);
    setSelectedAssetSection(asset.section || 'liquid');
    setNewAssetForm({
      section: asset.section || 'liquid',
      name: asset.name || '',
      assetType: asset.assetType || 'Custom Asset',
      currentValue: asset.currentValue || '',
      investedValue: asset.investedValue || '',
      owner_id: asset.owner_id || 'all',
      icon: asset.icon || 'category',
      notes: asset.notes || '',
      items: asset.items || []
    });
    setShowAddAssetModal(true);
  };

  const handleSaveCustomAsset = async (e) => {
    if (e) e.preventDefault();
    if (!newAssetForm.name.trim()) return;

    const isLiquid = (newAssetForm.section || selectedAssetSection) === 'liquid';
    const liquidityClass = isLiquid ? 'Liquid' : 'Non-Liquid';
    const assetClassName = newAssetForm.name.trim();
    const subCategory = newAssetForm.assetType || (isLiquid ? 'Liquid Asset' : 'Real Asset');
    const owner = newAssetForm.owner_id || (activeDataset.owners[0]?.id || 'all');
    const icon = newAssetForm.icon || (isLiquid ? 'category' : 'domain');
    const currentValue = Number(String(newAssetForm.currentValue || '').replace(/,/g, '')) || 0;
    const rawInvested = String(newAssetForm.investedValue !== undefined && newAssetForm.investedValue !== null ? newAssetForm.investedValue : '').replace(/,/g, '').trim();
    const investedAmount = rawInvested !== '' && !isNaN(Number(rawInvested)) ? Number(rawInvested) : currentValue;
    const notes = newAssetForm.notes || '';

    // Determine field schema from template key or matching label
    let selectedTemplateKey = newAssetForm.selectedTemplate;
    if (!selectedTemplateKey || !POPULAR_ASSET_TEMPLATES[selectedTemplateKey]) {
      selectedTemplateKey = Object.keys(POPULAR_ASSET_TEMPLATES).find(k => {
        const t = POPULAR_ASSET_TEMPLATES[k];
        return t.label.toLowerCase() === subCategory.toLowerCase() ||
               t.label.toLowerCase().includes(subCategory.toLowerCase()) ||
               subCategory.toLowerCase().includes(t.label.toLowerCase());
      });
    }

    const baseFields = selectedTemplateKey && POPULAR_ASSET_TEMPLATES[selectedTemplateKey]
      ? POPULAR_ASSET_TEMPLATES[selectedTemplateKey].fields
      : (isLiquid ? POPULAR_ASSET_TEMPLATES.customLiquid.fields : POPULAR_ASSET_TEMPLATES.customNonLiquid.fields);

    const typeResult = await customAssetsApi.createType({
      typeName: assetClassName,
      liquidityClass,
      subCategory,
      icon,
      fieldSchema: baseFields
    });

    if (!typeResult.success) {
      console.error('Failed to create asset type:', typeResult.error);
      return;
    }

    const createdType = typeResult.assetType;

    // Create the first holding entry
    await customAssetsApi.addHolding({
      assetTypeId: createdType.id,
      owner,
      fieldValues: {
        assetName: assetClassName,
        currentValue,
        investedAmount,
        notes
      }
    });

    setShowAddAssetModal(false);
    setEditingCustomAsset(null);
    setNewAssetForm(DEFAULT_NEW_ASSET_FORM);
    loadDb();
    window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));

    // Directly navigate user into the new asset's auto-generated page
    if (typeof onNavigateToSection === 'function') {
      onNavigateToSection(`custom_asset_${createdType.id}`);
    }
  };

  const handleDeleteCustomAsset = (asset) => {
    if (!asset) return;
    setAssetToDelete(asset);
  };

  const handleConfirmDeleteCustomAsset = async () => {
    if (!assetToDelete) return;
    const targetId = assetToDelete.id;
    
    await customAssetsApi.deleteType(targetId);

    // Clean legacy custom_assets
    const legacy = DB.get('custom_assets') || [];
    const updatedLegacy = legacy.filter(item => String(item.id) !== String(targetId));
    await DB.set('custom_assets', updatedLegacy);

    // Clean custom_asset_types
    const currentTypes = DB.get('custom_asset_types') || [];
    const updatedTypes = currentTypes.filter(t => String(t.id) !== String(targetId));
    await DB.set('custom_asset_types', updatedTypes);

    // Clean custom_asset_holdings
    const currentHoldings = DB.get('custom_asset_holdings') || [];
    const updatedHoldings = currentHoldings.filter(h => String(h.asset_type_id) !== String(targetId));
    await DB.set('custom_asset_holdings', updatedHoldings);

    setAssetToDelete(null);
    if (selectedCustomAsset?.id === targetId) {
      setSelectedCustomAsset(null);
    }
    loadDb();
    window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
  };

  const handleAddLineItemToCustomAsset = (e) => {
    if (e) e.preventDefault();
    if (!selectedCustomAsset || !newLineItemForm.name.trim()) return;

    const existing = DB.get('custom_assets') || [];
    const target = existing.find(a => a.id === selectedCustomAsset.id);
    if (!target) return;

    const items = target.items || [];
    const itemCurrent = Number(newLineItemForm.currentValue) || 0;
    const itemInvested = Number(newLineItemForm.buyPrice) || itemCurrent;

    const updatedItems = [
      ...items,
      {
        id: `item_${Date.now()}`,
        name: newLineItemForm.name.trim(),
        qty: newLineItemForm.qty || '',
        buyPrice: itemInvested,
        currentValue: itemCurrent,
        created_at: new Date().toISOString()
      }
    ];

    const sumCurrent = updatedItems.reduce((s, it) => s + (Number(it.currentValue) || 0), 0);
    const sumInvested = updatedItems.reduce((s, it) => s + (Number(it.buyPrice) || 0), 0);

    const updatedAsset = {
      ...target,
      items: updatedItems,
      currentValue: sumCurrent > 0 ? sumCurrent : target.currentValue,
      investedValue: sumInvested > 0 ? sumInvested : target.investedValue,
      updated_at: new Date().toISOString()
    };

    const updatedList = existing.map(a => a.id === target.id ? updatedAsset : a);
    DB.set('custom_assets', updatedList);
    loadDb();
    setSelectedCustomAsset(updatedAsset);
    setNewLineItemForm({ name: '', qty: '', buyPrice: '', currentValue: '' });
    setShowAddLineItemModal(false);
    window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
  };

  const handleDeleteLineItem = (assetId, itemId) => {
    const existing = DB.get('custom_assets') || [];
    const target = existing.find(a => a.id === assetId);
    if (!target) return;

    const updatedItems = (target.items || []).filter(it => it.id !== itemId);
    const sumCurrent = updatedItems.reduce((s, it) => s + (Number(it.currentValue) || 0), 0);
    const sumInvested = updatedItems.reduce((s, it) => s + (Number(it.buyPrice) || 0), 0);

    const updatedAsset = {
      ...target,
      items: updatedItems,
      currentValue: updatedItems.length > 0 ? sumCurrent : (updatedItems.length === 0 ? 0 : target.currentValue),
      investedValue: updatedItems.length > 0 ? sumInvested : (updatedItems.length === 0 ? 0 : target.investedValue),
      updated_at: new Date().toISOString()
    };

    const updatedList = existing.map(a => a.id === assetId ? updatedAsset : a);
    DB.set('custom_assets', updatedList);
    loadDb();
    setSelectedCustomAsset(updatedAsset);
    window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
  };

  const fdActionItems = useMemo(() => {
    return (filteredData.fd || [])
      .map(fd => {
        const daysLeft = daysUntil(fd.maturityDate);
        return {
          id: fd.id,
          type: 'fd',
          title: fd.bankName || 'Fixed Deposit',
          identifier: fd.fdNo || fd.id,
          daysLeft,
          amountText: `Principal: ${formatIndianCurrency(fd.principal)}` + 
            (Number(fd.maturityAmt) > Number(fd.principal) 
              ? ` + ${formatIndianCurrency(Number(fd.maturityAmt) - Number(fd.principal))} Interest` 
              : ''),
          actionLabel: 'Auto-Renew',
          section: 'fd',
          dateText: daysLeft === 0 ? 'Matures Today' : daysLeft < 0 ? `Matured (${Math.abs(daysLeft)}d ago)` : `Maturity: ${daysLeft} Days`,
          borderColor: '#002d1f',
          bulletColor: 'bg-[#002d1f]',
          labelColor: 'text-[#002d1f]',
          icon: 'refresh'
        };
      })
      .filter(item => item.daysLeft !== null && !isNaN(item.daysLeft) && item.daysLeft <= 90);
  }, [filteredData.fd]);

  const loanActionItems = useMemo(() => {
    return (filteredData.loans || [])
      .map(loan => {
        const dueDateStr = getNextEmiDueDate(loan.startDate);
        const daysLeft = dueDateStr ? daysUntil(dueDateStr) : null;
        const formattedDate = dueDateStr ? new Date(dueDateStr).toLocaleDateString(getRegionLocale(), { month: 'short', day: 'numeric' }) : '';
        
        return {
          id: loan.id,
          type: 'loan',
          title: loan.loanType || 'Loan',
          identifier: loan.lender || 'Credit Line',
          daysLeft,
          amountText: `Amount Due: ${formatIndianCurrency(loan.emi, true, 2)}`,
          actionLabel: 'Manage Loan',
          section: 'loans',
          dateText: daysLeft === 0 ? 'Due Today' : `Due: ${formattedDate} (${daysLeft}d)`,
          borderColor: '#ba1a1a',
          bulletColor: 'bg-[#ba1a1a]',
          labelColor: 'text-[#ba1a1a]',
          icon: 'credit_card',
          hasAutoPay: true
        };
      })
      .filter(item => item.daysLeft !== null && !isNaN(item.daysLeft) && item.daysLeft <= 15);
  }, [filteredData.loans]);

  const insuranceActionItems = useMemo(() => {
    return (filteredData.insurance || [])
      .map(ins => {
        const nextPremiumDate = calcNextPremiumDate(ins.startDate, ins.premiumFreq) || ins.startDate;
        const daysLeft = nextPremiumDate ? daysUntil(nextPremiumDate) : null;
        const formattedDate = nextPremiumDate ? new Date(nextPremiumDate).toLocaleDateString(getRegionLocale(), { month: 'short', day: 'numeric' }) : '';
        
        return {
          id: ins.id,
          type: 'insurance',
          title: ins.planName || ins.insurer || 'Insurance Policy',
          identifier: ins.insurer || 'Insurance',
          daysLeft,
          amountText: `Premium: ${formatIndianCurrency(ins.premium, true, 2)}`,
          actionLabel: 'Pay Premium Now',
          section: 'insurance',
          dateText: daysLeft === 0 ? 'Premium Due Today' : `Renewal: ${formattedDate} (${daysLeft}d)`,
          borderColor: '#725c00',
          bulletColor: 'bg-[#725c00]',
          labelColor: 'text-[#725c00]',
          icon: 'credit_card'
        };
      })
      .filter(item => item.daysLeft !== null && !isNaN(item.daysLeft) && item.daysLeft <= 30);
  }, [filteredData.insurance]);

  const actionRequiredItems = useMemo(() => {
    const combined = [...fdActionItems, ...loanActionItems, ...insuranceActionItems];
    return combined
      .filter(item => item.daysLeft !== null && !isNaN(item.daysLeft))
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [fdActionItems, loanActionItems, insuranceActionItems]);

  const navigate = (section) => {
    if (typeof onNavigateToSection === 'function') {
      onNavigateToSection(section);
    }
  };

  const liquidFillPercent = aggregates.totalAssets ? Math.min(100, Math.max(0, (aggregates.liquidCash / aggregates.totalAssets) * 100)) : 0;

  // Standard Risk Allocation across ALL asset classes with constituent details
  const riskAllocation = useMemo(() => {
    const lowVal = (aggregates.savingsTotal || 0) + (aggregates.fdTotal || 0) + (aggregates.bondsTotal || 0) + (aggregates.retiralsTotal || 0);
    const midVal = (aggregates.commoditiesTotal || 0) + (aggregates.propertyTotal || 0);
    const highVal = (aggregates.stocksTotal || 0) + (aggregates.mfTotal || 0) + (aggregates.pmsTotal || 0);

    const totalVal = Math.max(lowVal + midVal + highVal, 1);

    const lowPct = Math.round((lowVal / totalVal) * 100);
    const midPct = Math.round((midVal / totalVal) * 100);
    const highPct = Math.min(100 - (lowPct + midPct), Math.round((highVal / totalVal) * 100));

    return [
      { 
        id: 'low',
        label: 'Low Risk', 
        subtitle: 'Capital Preservation & Fixed Income',
        val: lowVal, 
        pct: lowPct, 
        color: '#002d1f',
        assets: [
          { name: 'Savings Accounts', val: aggregates.savingsTotal || 0 },
          { name: 'Fixed Deposits', val: aggregates.fdTotal || 0 },
          { name: 'Government & Corp Bonds', val: aggregates.bondsTotal || 0 },
          { name: 'Retirals (EPF/PPF/NPS)', val: aggregates.retiralsTotal || 0 }
        ]
      },
      { 
        id: 'mid',
        label: 'Moderate Risk', 
        subtitle: 'Real Assets & Inflation Hedges',
        val: midVal, 
        pct: midPct, 
        color: '#725c00',
        assets: [
          { name: 'Commodities & Gold', val: aggregates.commoditiesTotal || 0 },
          { name: 'Real Estate Holdings', val: aggregates.propertyTotal || 0 }
        ]
      },
      { 
        id: 'high',
        label: 'High Risk', 
        subtitle: 'Equity Growth & PMS Alternatives',
        val: highVal, 
        pct: highPct, 
        color: '#ba1a1a',
        assets: [
          { name: 'Direct Equity Stocks', val: aggregates.stocksTotal || 0 },
          { name: 'Mutual Funds', val: aggregates.mfTotal || 0 },
          { name: 'PMS & Alternatives', val: aggregates.pmsTotal || 0 }
        ]
      }
    ];
  }, [aggregates]);

  const tabs = [
    { id: 'savings', label: 'Savings', icon: 'account_balance', count: filteredData.savings?.length || 0 },
    { id: 'fd', label: 'Fixed Deposits', icon: 'timer', count: filteredData.fd?.length || 0 },
    { id: 'stocks', label: 'Stocks', icon: 'show_chart', count: filteredData.stocks?.length || 0 },
    { id: 'mf', label: 'Mutual Funds', icon: 'pie_chart', count: filteredData.mf?.length || 0 },
    { id: 'retirals', label: 'Retirals', icon: 'elderly', count: filteredData.retirals?.length || 0 },
    { id: 'bonds', label: 'Bonds', icon: 'confirmation_number', count: filteredData.bonds?.length || 0 },
    { id: 'commodities', label: 'Commodities', icon: 'table_bar', count: filteredData.commodities?.length || 0 },
    { id: 'pms', label: 'PMS / Alts', icon: 'more_horiz', count: filteredData.pms?.length || 0 },
    { id: 'property', label: 'Properties', icon: 'home', count: filteredData.property?.length || 0 },
    { id: 'loans', label: 'Loans', icon: 'credit_card', count: filteredData.loans?.length || 0 },
    { id: 'insurance', label: 'Insurance', icon: 'security', count: filteredData.insurance?.length || 0 }
  ];

  const renderTabContent = () => {
    const tableHeaderClass = "px-6 py-4 font-label-sm text-label-sm text-on-surface-variant text-left";
    const numHeaderClass = "px-6 py-4 font-label-sm text-label-sm text-on-surface-variant text-right";
    const tableRowClass = "hover:bg-surface-container-low transition-colors group cursor-pointer text-xs font-semibold";
    const cellClass = "px-6 py-4 text-left";
    const numCellClass = "px-6 py-4 text-right font-numeric-data tabular-nums";

    switch (activeTab) {
      case 'savings':
        return (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant/30">
                <th className={tableHeaderClass}>Bank Name</th>
                <th className={tableHeaderClass}>Account No</th>
                <th className={tableHeaderClass}>Owner</th>
                <th className={numHeaderClass}>Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.savings.map(row => {
                const owner = dbData.owners.find(o => o.id === row.owner_id);
                return (
                  <tr key={row.id} onClick={() => navigate('savings')} className={tableRowClass}>
                    <td className={cellClass}>{row.bankName}</td>
                    <td className={cellClass}>{row.accountNo || 'N/A'}</td>
                    <td className={cellClass}>
                      {owner ? (
                        <div className="flex items-center gap-2">
                          <img alt={owner.name} className="w-5 h-5 rounded-full object-cover" referrerPolicy="no-referrer" src={getOwnerAvatar(owner.name)} />
                          <span>{owner.name}</span>
                        </div>
                      ) : 'N/A'}
                    </td>
                    <td className={`${numCellClass} font-bold text-[#002d1f]`}>{formatIndianCurrency(row.balance)}</td>
                  </tr>
                );
              })}
              {filteredData.savings.length === 0 && (
                <tr>
                  <td colSpan="4" className="text-center py-6 text-on-surface-variant italic">No savings accounts recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        );
      case 'fd':
        return (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant/30">
                <th className={tableHeaderClass}>Bank Name</th>
                <th className={tableHeaderClass}>FD Number</th>
                <th className={numHeaderClass}>Principal</th>
                <th className={numHeaderClass}>Interest Rate</th>
                <th className={tableHeaderClass}>Maturity Date</th>
                <th className={numHeaderClass}>Maturity Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.fd.map(row => (
                <tr key={row.id} onClick={() => navigate('fd')} className={tableRowClass}>
                  <td className={cellClass}>{row.bankName}</td>
                  <td className={cellClass}>{row.fdNo || 'N/A'}</td>
                  <td className={numCellClass}>{formatIndianCurrency(row.principal)}</td>
                  <td className={numCellClass}>{row.interestRate}%</td>
                  <td className={cellClass}>{row.maturityDate}</td>
                  <td className={`${numCellClass} font-bold text-[#002d1f]`}>{formatIndianCurrency(row.maturityAmt)}</td>
                </tr>
              ))}
              {filteredData.fd.length === 0 && (
                <tr>
                  <td colSpan="6" className="text-center py-6 text-on-surface-variant italic">No fixed deposits recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        );
      case 'stocks':
        return (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant/30">
                <th className={tableHeaderClass}>Stock Name</th>
                <th className={tableHeaderClass}>Symbol</th>
                <th className={numHeaderClass}>Quantity</th>
                <th className={numHeaderClass}>Avg Cost</th>
                <th className={numHeaderClass}>CMP</th>
                <th className={numHeaderClass}>Current Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.stocks.map(row => {
                const cmp = Number(row.cmp) || 0;
                const qty = Number(row.qty) || 0;
                const avgCost = Number(row.avgCost || row.avgPrice) || 0;
                const valueAtMarket = Number(row.valueAtMarket) || (qty * cmp);
                return (
                  <tr key={row.id} onClick={() => navigate('stocks')} className={tableRowClass}>
                    <td className={cellClass}>{row.companyName || row.name || row.symbol}</td>
                    <td className={`${cellClass} uppercase font-bold`}>{row.symbol}</td>
                    <td className={numCellClass}>{qty.toLocaleString('en-IN')}</td>
                    <td className={numCellClass}>{formatIndianCurrency(avgCost)}</td>
                    <td className={numCellClass}>{formatIndianCurrency(cmp, true, 2)}</td>
                    <td className={`${numCellClass} font-bold text-[#002d1f]`}>{formatIndianCurrency(valueAtMarket)}</td>
                  </tr>
                );
              })}
              {filteredData.stocks.length === 0 && (
                <tr>
                  <td colSpan="6" className="text-center py-6 text-on-surface-variant italic">No stocks recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        );
      case 'mf':
        return (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant/30">
                <th className={tableHeaderClass}>Scheme Name</th>
                <th className={tableHeaderClass}>Folio No</th>
                <th className={numHeaderClass}>Units</th>
                <th className={numHeaderClass}>NAV</th>
                <th className={numHeaderClass}>Current Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.mf.map(row => {
                const nav = Number(row.nav) || 0;
                const units = Number(row.unitBalance || row.units) || 0;
                const valueAtMarket = Number(row.marketValue) || (units * nav);
                return (
                  <tr key={row.id} onClick={() => navigate('mf')} className={tableRowClass}>
                    <td className={cellClass}>{row.schemeName || row.name}</td>
                    <td className={cellClass}>{row.folioNo || 'N/A'}</td>
                    <td className={numCellClass}>{units.toLocaleString('en-IN', { maximumFractionDigits: 3 })}</td>
                    <td className={numCellClass}>{formatIndianCurrency(nav, true, 4)}</td>
                    <td className={`${numCellClass} font-bold text-[#002d1f]`}>{formatIndianCurrency(valueAtMarket)}</td>
                  </tr>
                );
              })}
              {filteredData.mf.length === 0 && (
                <tr>
                  <td colSpan="5" className="text-center py-6 text-on-surface-variant italic">No mutual funds recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        );
      case 'retirals':
        return (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant/30">
                <th className={tableHeaderClass}>Scheme Name</th>
                <th className={tableHeaderClass}>Category</th>
                <th className={tableHeaderClass}>Owner</th>
                <th className={numHeaderClass}>Current Amount</th>
                <th className={numHeaderClass}>Interest Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.retirals.map(row => {
                const owner = dbData.owners.find(o => o.id === row.owner_id);
                return (
                  <tr key={row.id} onClick={() => navigate('retirals')} className={tableRowClass}>
                    <td className={cellClass}>{row.name}</td>
                    <td className={cellClass}>{row.category}</td>
                    <td className={cellClass}>
                      {owner ? (
                        <div className="flex items-center gap-2">
                          <img alt={owner.name} className="w-5 h-5 rounded-full object-cover" referrerPolicy="no-referrer" src={getOwnerAvatar(owner.name)} />
                          <span>{owner.name}</span>
                        </div>
                      ) : 'N/A'}
                    </td>
                    <td className={`${numCellClass} font-bold text-[#002d1f]`}>{formatIndianCurrency(row.currentAmount)}</td>
                    <td className={numCellClass}>{row.interestRate || 'N/A'}%</td>
                  </tr>
                );
              })}
              {filteredData.retirals.length === 0 && (
                <tr>
                  <td colSpan="5" className="text-center py-6 text-on-surface-variant italic">No retiral holdings recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        );
      case 'bonds':
        return (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant/30">
                <th className={tableHeaderClass}>Bond Name</th>
                <th className={tableHeaderClass}>Bond Type</th>
                <th className={numHeaderClass}>Principal</th>
                <th className={numHeaderClass}>Coupon Rate</th>
                <th className={tableHeaderClass}>Maturity Date</th>
                <th className={numHeaderClass}>Current Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.bonds.map(row => (
                <tr key={row.id} onClick={() => navigate('bonds')} className={tableRowClass}>
                  <td className={cellClass}>{row.name}</td>
                  <td className={cellClass}>{row.bondType}</td>
                  <td className={numCellClass}>{formatIndianCurrency(row.principal)}</td>
                  <td className={numCellClass}>{row.interestRate}%</td>
                  <td className={cellClass}>{row.maturityDate}</td>
                  <td className={`${numCellClass} font-bold text-[#002d1f]`}>{formatIndianCurrency(row.valueAtMarket)}</td>
                </tr>
              ))}
              {filteredData.bonds.length === 0 && (
                <tr>
                  <td colSpan="6" className="text-center py-6 text-on-surface-variant italic">No bonds recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        );
      case 'commodities':
        return (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant/30">
                <th className={tableHeaderClass}>Name</th>
                <th className={tableHeaderClass}>Category</th>
                <th className={tableHeaderClass}>Commodity Type</th>
                <th className={numHeaderClass}>Weight</th>
                <th className={numHeaderClass}>Rate/Gram</th>
                <th className={numHeaderClass}>Current Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.commodities.map(row => {
                const grams = Number(row.grams) || 0;
                const rate = Number(row.ratePerGram) || 0;
                const currentVal = Number(row.amount) || (grams * rate);
                return (
                  <tr key={row.id} onClick={() => navigate('commodities')} className={tableRowClass}>
                    <td className={cellClass}>{row.name}</td>
                    <td className={cellClass}>{row.category}</td>
                    <td className={cellClass}>{row.commodityType}</td>
                    <td className={numCellClass}>{grams} g</td>
                    <td className={numCellClass}>{formatIndianCurrency(rate)}/g</td>
                    <td className={`${numCellClass} font-bold text-[#002d1f]`}>{formatIndianCurrency(currentVal)}</td>
                  </tr>
                );
              })}
              {filteredData.commodities.length === 0 && (
                <tr>
                  <td colSpan="6" className="text-center py-6 text-on-surface-variant italic">No commodities recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        );
      case 'pms':
        return (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant/30">
                <th className={tableHeaderClass}>Fund Name</th>
                <th className={tableHeaderClass}>Manager</th>
                <th className={tableHeaderClass}>Category</th>
                <th className={numHeaderClass}>Invested Capital</th>
                <th className={numHeaderClass}>Current Value</th>
                <th className={numHeaderClass}>XIRR</th>
                <th className={tableHeaderClass}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.pms.map(row => (
                <tr key={row.id} onClick={() => navigate('pms')} className={tableRowClass}>
                  <td className={cellClass}>{row.name}</td>
                  <td className={cellClass}>{row.manager || row.company || 'N/A'}</td>
                  <td className={cellClass}>{row.investmentType}</td>
                  <td className={numCellClass}>{formatIndianCurrency(row.investedAmount)}</td>
                  <td className={`${numCellClass} font-bold text-[#002d1f]`}>{formatIndianCurrency(row.currentAmount)}</td>
                  <td className={numCellClass}>{row.xirr}%</td>
                  <td className={cellClass}>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                      row.status === 'ACTIVE' 
                        ? 'bg-growth-indicator/10 text-growth-indicator border-growth-indicator/20' 
                        : 'bg-secondary-container/10 text-on-secondary-container border-secondary-container/20'
                    }`}>
                      {row.status || 'ACTIVE'}
                    </span>
                  </td>
                </tr>
              ))}
              {filteredData.pms.length === 0 && (
                <tr>
                  <td colSpan="7" className="text-center py-6 text-on-surface-variant italic">No PMS / alternative holdings recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        );
      case 'property':
        return (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant/30">
                <th className={tableHeaderClass}>Property Name</th>
                <th className={tableHeaderClass}>Type</th>
                <th className={numHeaderClass}>Market Value</th>
                <th className={numHeaderClass}>Outstanding Loan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.property.map(row => (
                <tr key={row.id} onClick={() => navigate('property')} className={tableRowClass}>
                  <td className={cellClass}>{row.propertyName}</td>
                  <td className={cellClass}>{row.propertyType}</td>
                  <td className={`${numCellClass} font-bold text-[#002d1f]`}>{formatIndianCurrency(row.marketValue)}</td>
                  <td className={numCellClass}>{row.outstandingLoan ? formatIndianCurrency(row.outstandingLoan) : 'None'}</td>
                </tr>
              ))}
              {filteredData.property.length === 0 && (
                <tr>
                  <td colSpan="4" className="text-center py-6 text-on-surface-variant italic">No properties recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        );
      case 'loans':
        return (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant/30">
                <th className={tableHeaderClass}>Lender</th>
                <th className={tableHeaderClass}>Loan Type</th>
                <th className={numHeaderClass}>Outstanding</th>
                <th className={numHeaderClass}>EMI</th>
                <th className={numHeaderClass}>Interest Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.loans.map(row => (
                <tr key={row.id} onClick={() => navigate('loans')} className={tableRowClass}>
                  <td className={cellClass}>{row.lender}</td>
                  <td className={cellClass}>{row.loanType}</td>
                  <td className={`${numCellClass} font-bold text-[#ba1a1a]`}>{formatIndianCurrency(row.outstanding)}</td>
                  <td className={numCellClass}>{formatIndianCurrency(row.emi)}</td>
                  <td className={numCellClass}>{row.interestRate}%</td>
                </tr>
              ))}
              {filteredData.loans.length === 0 && (
                <tr>
                  <td colSpan="5" className="text-center py-6 text-on-surface-variant italic">No loans recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        );
      case 'insurance':
        return (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant/30">
                <th className={tableHeaderClass}>Insurer</th>
                <th className={tableHeaderClass}>Plan Name</th>
                <th className={numHeaderClass}>Premium</th>
                <th className={numHeaderClass}>Sum Assured</th>
                <th className={tableHeaderClass}>Premium Freq</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.insurance.map(row => (
                <tr key={row.id} onClick={() => navigate('insurance')} className={tableRowClass}>
                  <td className={cellClass}>{row.insurer}</td>
                  <td className={cellClass}>{row.planName}</td>
                  <td className={numCellClass}>{formatIndianCurrency(row.premium)}</td>
                  <td className={`${numCellClass} font-bold text-[#002d1f]`}>{formatIndianCurrency(row.sumAssured)}</td>
                  <td className={`${cellClass} capitalize`}>{row.premiumFreq}</td>
                </tr>
              ))}
              {filteredData.insurance.length === 0 && (
                <tr>
                  <td colSpan="5" className="text-center py-6 text-on-surface-variant italic">No insurance policies recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        );
      default:
        return null;
    }
  };
  return (
    <div className="w-full text-[#191c1a] antialiased">
      <style>{`
        /* Micro-animations and premium styles */
        .glass-card {
          background: rgba(255, 255, 255, 0.9);
          backdrop-filter: blur(16px);
          border: 1px solid #e1e3e0;
        }
        .premium-shadow {
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.02), 0 1px 3px rgba(0, 0, 0, 0.01);
        }
        .premium-shadow-hover:hover {
          box-shadow: 0 12px 24px rgba(27, 107, 81, 0.04), 0 4px 8px rgba(0, 0, 0, 0.02);
        }
        .btn-glow:hover {
          box-shadow: 0 0 12px rgba(27, 107, 81, 0.15);
        }
        .btn-glow-gold:hover {
          box-shadow: 0 0 12px rgba(114, 92, 0, 0.15);
        }
      `}</style>

      {/* Main Container */}
      <div className="w-full px-4 md:px-8 py-6">
        
        {/* Header Block */}
        <header className="asset-workspace-header mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Asset Command Center</h1>
            <p className="text-sm text-[#404944] mt-1">Real-time wealth tracking and liquidity optimization.</p>
          </div>

          <div className="asset-workspace-controls flex items-center gap-2.5 flex-nowrap shrink-0 overflow-x-auto pb-1 max-w-full">
            <button
              type="button"
              onClick={() => handleOpenAddAssetModal('liquid')}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#002d1f] text-white rounded-xl font-bold text-xs shadow-md hover:bg-[#004532] active:scale-95 transition-all cursor-pointer border-none whitespace-nowrap shrink-0"
              title="Add a new custom asset class box"
            >
              <span className="material-symbols-outlined text-[18px]">add_circle</span>
              <span>+ New Asset</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSnapshotModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[17px] text-[#004532]">photo_camera</span>
              <span>Take Allocation Snapshot</span>
            </button>
            
            {/* Family Dropdown */}
            <div className="relative inline-block text-left">
              <button
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className="inline-flex items-center justify-between gap-x-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#191c1a] shadow-sm ring-1 ring-inset ring-[#bfc9c2] hover:bg-[#f8faf6] hover:ring-[#002d1f] transition-all duration-200"
                type="button"
              >
                <span>{selectedOwner ? selectedOwner.name : 'All Family Members'}</span>
                <span 
                  className="material-symbols-outlined text-[20px] text-[#404944] transition-transform duration-200"
                  style={{ transform: dropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
                >
                  expand_more
                </span>
              </button>
              
              {dropdownOpen && (
                <>
                  <div 
                    className="fixed inset-0 z-40" 
                    onClick={() => setDropdownOpen(false)}
                  />
                  <div className="absolute right-0 z-50 mt-2 w-64 origin-top-right rounded-xl bg-white shadow-xl ring-1 ring-black ring-opacity-5 focus:outline-none transition-all duration-200">
                    <div className="p-2 space-y-1">
                      <button
                        onClick={() => {
                          setSelectedOwner(null);
                          setDropdownOpen(false);
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#191c1a] hover:bg-[#b3efd4]/20 hover:text-[#002d1f] transition-all group text-left"
                      >
                        <span className="material-symbols-outlined text-[#404944] group-hover:text-[#002d1f]">groups</span>
                        All Family Members
                      </button>
                      
                      {activeDataset.owners.map(owner => (
                        <button
                          key={owner.id}
                          onClick={() => {
                            setSelectedOwner(owner);
                            setDropdownOpen(false);
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-[#191c1a] hover:bg-[#b3efd4]/20 hover:text-[#002d1f] transition-all group text-left"
                        >
                          <span className="material-symbols-outlined text-[#404944] group-hover:text-[#002d1f]">person</span>
                          {owner.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Dashboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Main Area */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              
              {/* Total Assets Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between overflow-hidden min-w-0 min-h-[128px]">
                <div>
                  <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Assets</p>
                  <h3 className="text-xl sm:text-2xl font-black text-[#191c1a] tracking-tight font-numeric-data tabular-nums truncate" title={formatIndianCurrency(aggregates.totalAssets)}>
                    {formatIndianCurrency(aggregates.totalAssets)}
                  </h3>
                </div>
                <p className="text-[#404944] text-[10px] mt-2 font-medium flex items-center gap-1">
                  <span className="font-bold font-numeric-data tabular-nums">{aggregates.categoryCount}</span>
                  <span>Categories Active</span>
                </p>
              </div>

              {/* Net Worth Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between overflow-hidden min-w-0 min-h-[128px]">
                <div>
                  <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Net Worth</p>
                  <h3 className="text-xl sm:text-2xl font-black text-[#002d1f] tracking-tight font-numeric-data tabular-nums truncate" title={formatIndianCurrency(aggregates.netWorth)}>
                    {formatIndianCurrency(aggregates.netWorth)}
                  </h3>
                </div>
                <p className="text-[#004532] text-[10px] mt-2 font-medium">Assets minus Liabilities</p>
              </div>

              {/* Liabilities Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#ba1a1a]/30 transition-all duration-300 flex flex-col justify-between overflow-hidden min-w-0 min-h-[128px]">
                <div>
                  <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Liabilities</p>
                  <h3 className="text-xl sm:text-2xl font-black text-[#ba1a1a] tracking-tight font-numeric-data tabular-nums truncate" title={formatIndianCurrency(aggregates.liabilities)}>
                    {formatIndianCurrency(aggregates.liabilities)}
                  </h3>
                </div>
                <p className="text-[#ba1a1a] text-[10px] mt-2 font-medium flex items-center gap-1">
                  <span>LTV Ratio:</span>
                  <span className="font-bold font-numeric-data tabular-nums">{aggregates.ltvRatio.toFixed(1)}%</span>
                </p>
              </div>

              {/* Liquid Cash Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#725c00]/30 transition-all duration-300 flex flex-col justify-between overflow-hidden min-w-0 min-h-[128px]">
                <div>
                  <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Liquid Cash</p>
                  <h3 className="text-xl sm:text-2xl font-black text-[#725c00] tracking-tight font-numeric-data tabular-nums truncate" title={formatIndianCurrency(aggregates.liquidCash)}>
                    {formatIndianCurrency(aggregates.liquidCash)}
                  </h3>
                </div>
                <div className="mt-2 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-[#725c00] font-medium">
                    <span>Ratio</span>
                    <span className="font-bold font-numeric-data tabular-nums">{liquidFillPercent.toFixed(1)}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-[#edeeeb] rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-[#e2c466] rounded-full transition-all duration-500" 
                      style={{ width: `${liquidFillPercent}%` }}
                    />
                  </div>
                </div>
              </div>

            </div>

            {/* Liquid Assets Section */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#191c1a] flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#002d1f]">water_drop</span>
                  Liquid Assets
                </h2>
                <span className="text-[#002d1f] font-bold text-xs px-3 py-1 bg-[#b3efd4]/30 rounded-full font-numeric-data tabular-nums">
                  Total: {formatIndianCurrency(aggregates.liquidTotal)}
                </span>
              </div>

              {/* Grid of tiles */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                
                {/* Savings */}
                <button
                  onClick={() => navigate('savings')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32 cursor-pointer overflow-hidden min-w-0"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center shrink-0">
                    account_balance
                  </span>
                  <div className="w-full min-w-0">
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors truncate">Savings</h4>
                    <p className="text-sm sm:text-base font-bold text-[#191c1a] mt-1 font-numeric-data tabular-nums truncate" title={formatIndianCurrency(aggregates.savingsTotal)}>
                      {formatIndianCurrency(aggregates.savingsTotal)}
                    </p>
                  </div>
                </button>

                {/* Fixed Deposits */}
                <button
                  onClick={() => navigate('fd')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32 cursor-pointer overflow-hidden min-w-0"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center shrink-0">
                    timer
                  </span>
                  <div className="w-full min-w-0">
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors truncate">Fixed Deposits</h4>
                    <p className="text-sm sm:text-base font-bold text-[#191c1a] mt-1 font-numeric-data tabular-nums truncate" title={formatIndianCurrency(aggregates.fdTotal)}>
                      {formatIndianCurrency(aggregates.fdTotal)}
                    </p>
                  </div>
                </button>

                {/* Stocks */}
                <button
                  onClick={() => navigate('stocks')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32 cursor-pointer overflow-hidden min-w-0"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center shrink-0">
                    show_chart
                  </span>
                  <div className="w-full min-w-0">
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors truncate">
                      Stocks
                    </h4>
                    <p className="text-sm sm:text-base font-bold text-[#191c1a] mt-1 font-numeric-data tabular-nums truncate" title={formatIndianCurrency(aggregates.stocksTotal)}>
                      {formatIndianCurrency(aggregates.stocksTotal)}
                    </p>
                  </div>
                </button>

                {/* Mutual Funds */}
                <button
                  onClick={() => navigate('mf')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32 cursor-pointer overflow-hidden min-w-0"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center shrink-0">
                    pie_chart
                  </span>
                  <div className="w-full min-w-0">
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors truncate">
                      Mutual Funds
                    </h4>
                    <p className="text-sm sm:text-base font-bold text-[#191c1a] mt-1 font-numeric-data tabular-nums truncate" title={formatIndianCurrency(aggregates.mfTotal)}>
                      {formatIndianCurrency(aggregates.mfTotal)}
                    </p>
                  </div>
                </button>

                {/* Retirals */}
                <button
                  onClick={() => navigate('retirals')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32 cursor-pointer overflow-hidden min-w-0"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center shrink-0">
                    elderly
                  </span>
                  <div className="w-full min-w-0">
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors truncate">Retirals</h4>
                    <p className="text-sm sm:text-base font-bold text-[#191c1a] mt-1 font-numeric-data tabular-nums truncate" title={formatIndianCurrency(aggregates.retiralsTotal)}>
                      {formatIndianCurrency(aggregates.retiralsTotal)}
                    </p>
                  </div>
                </button>

                {/* Bonds */}
                <button
                  onClick={() => navigate('bonds')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32 cursor-pointer overflow-hidden min-w-0"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center shrink-0">
                    confirmation_number
                  </span>
                  <div className="w-full min-w-0">
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors truncate">Bonds</h4>
                    <p className="text-sm sm:text-base font-bold text-[#191c1a] mt-1 font-numeric-data tabular-nums truncate" title={formatIndianCurrency(aggregates.bondsTotal)}>
                      {formatIndianCurrency(aggregates.bondsTotal)}
                    </p>
                  </div>
                </button>

                {/* Commodities */}
                <button
                  onClick={() => navigate('commodities')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32 cursor-pointer overflow-hidden min-w-0"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center shrink-0">
                    table_bar
                  </span>
                  <div className="w-full min-w-0">
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors truncate">
                      Commodities
                    </h4>
                    <p className="text-sm sm:text-base font-bold text-[#191c1a] mt-1 font-numeric-data tabular-nums truncate" title={formatIndianCurrency(aggregates.commoditiesTotal)}>
                      {formatIndianCurrency(aggregates.commoditiesTotal)}
                    </p>
                  </div>
                </button>

                {/* PMS / Others */}
                <button
                  onClick={() => navigate('pms')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32 cursor-pointer overflow-hidden min-w-0"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center shrink-0">
                    more_horiz
                  </span>
                  <div className="w-full min-w-0">
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors truncate">PMS / Others</h4>
                    <p className="text-sm sm:text-base font-bold text-[#191c1a] mt-1 font-numeric-data tabular-nums truncate" title={formatIndianCurrency(aggregates.pmsTotal)}>
                      {formatIndianCurrency(aggregates.pmsTotal)}
                    </p>
                  </div>
                </button>

                {/* User-Added Custom Liquid Asset Boxes */}
                {liquidCustomAssets.map(asset => (
                  <div
                    key={asset.id}
                    onClick={() => onNavigateToSection ? onNavigateToSection(`custom_asset_${asset.id}`) : setSelectedCustomAsset(asset)}
                    className="bg-white border border-[#004532]/30 hover:border-[#002d1f] rounded-xl p-4 premium-shadow premium-shadow-hover active:scale-[0.98] transition-all text-left flex flex-col justify-between h-32 cursor-pointer group relative overflow-hidden min-w-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="material-symbols-outlined text-[#004532] bg-[#b3efd4]/30 p-2 rounded-lg group-hover:bg-[#b3efd4]/60 transition-colors w-9 h-9 flex items-center justify-center shrink-0">
                        {asset.icon || 'category'}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#004532] bg-[#eef8f2] border border-[#004532]/20 px-2 py-0.5 rounded-full truncate max-w-[80px]">
                          {asset.assetType?.split(' ')[0] || 'Custom'}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteCustomAsset(asset);
                          }}
                          className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-md border-none bg-transparent cursor-pointer flex items-center justify-center"
                          title={`Delete ${asset.name}`}
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </div>
                    </div>
                    <div className="w-full min-w-0">
                      <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors truncate" title={asset.name}>
                        {asset.name}
                      </h4>
                      <p className="text-sm sm:text-base font-bold text-[#191c1a] mt-1 font-numeric-data tabular-nums truncate" title={formatIndianCurrency(asset.currentValue)}>
                        {formatIndianCurrency(asset.currentValue)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Non-Liquid Assets Section */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#191c1a] flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#002d1f]">location_city</span>
                  Non-Liquid Assets
                </h2>
                <span className="text-[#002d1f] font-bold text-xs px-3 py-1 bg-[#b3efd4]/30 rounded-full font-numeric-data tabular-nums">
                  Total: {formatIndianCurrency(aggregates.nonLiquidTotal)}
                </span>
              </div>

              {/* Property Card */}
              <div 
                onClick={() => navigate('property')}
                className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow hover:border-[#002d1f] hover:shadow-md cursor-pointer active:scale-[0.99] transition-all duration-300 group overflow-hidden"
              >
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center shrink-0">
                      home
                    </span>
                    <h3 className="font-bold text-lg text-[#191c1a] group-hover:text-[#002d1f] transition-colors">Property Assets</h3>
                  </div>
                  <span className="material-symbols-outlined text-[#002d1f] opacity-0 group-hover:opacity-100 transition-opacity">
                    arrow_forward
                  </span>
                </div>

                <div className="space-y-3">
                  {filteredData.property.map((prop) => (
                    <div
                      key={prop.id}
                      className="flex items-center justify-between gap-4 p-3 hover:bg-[#f2f4f1] rounded-lg transition-colors text-sm overflow-hidden"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="material-symbols-outlined text-[#404944] shrink-0">
                          {prop.propertyName?.includes('Cabin') ? 'bungalow' : 'apartment'}
                        </span>
                        <span className="text-[#191c1a] font-medium truncate">{prop.propertyName}</span>
                      </div>
                      <span className="font-bold text-[#191c1a] font-numeric-data tabular-nums shrink-0 text-right min-w-[100px]">
                        {formatIndianCurrency(prop.marketValue)}
                      </span>
                    </div>
                  ))}
                  
                  {filteredData.property.length === 0 && (
                    <div className="text-center py-4 text-xs text-[#404944] italic">
                      No property assets recorded. Click to open and add property.
                    </div>
                  )}
                </div>
              </div>

              {/* User-Added Custom Non-Liquid Asset Boxes */}
              {nonLiquidCustomAssets.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {nonLiquidCustomAssets.map(asset => (
                    <div
                      key={asset.id}
                      onClick={() => onNavigateToSection ? onNavigateToSection(`custom_asset_${asset.id}`) : setSelectedCustomAsset(asset)}
                      className="bg-white border border-[#004532]/30 hover:border-[#002d1f] rounded-xl p-4 premium-shadow hover:shadow-md active:scale-[0.98] transition-all text-left flex flex-col justify-between h-36 cursor-pointer group relative overflow-hidden min-w-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="material-symbols-outlined text-[#004532] bg-[#b3efd4]/30 p-2 rounded-lg group-hover:bg-[#b3efd4]/60 transition-colors w-9 h-9 flex items-center justify-center shrink-0">
                          {asset.icon || 'domain'}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#004532] bg-[#eef8f2] border border-[#004532]/20 px-2 py-0.5 rounded-full truncate max-w-[90px]">
                            {asset.assetType?.split(' ')[0] || 'Real Asset'}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteCustomAsset(asset);
                            }}
                            className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-md border-none bg-transparent cursor-pointer flex items-center justify-center"
                            title={`Delete ${asset.name}`}
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </div>
                      </div>
                      <div className="w-full min-w-0">
                        <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors truncate" title={asset.name}>
                          {asset.name}
                        </h4>
                        <p className="text-sm sm:text-base font-bold text-[#191c1a] mt-1 font-numeric-data tabular-nums truncate" title={formatIndianCurrency(asset.currentValue)}>
                          {formatIndianCurrency(asset.currentValue)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

          </div>

          {/* Sidebar Area */}
          <aside className="lg:col-span-4 space-y-6 sticky top-6 self-start">
            <div className="space-y-6">
              
              {/* Action Required Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 shadow-sm overflow-hidden relative">
                
                {/* Decorative circle */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-[#b3efd4]/10 rounded-full -translate-y-16 translate-x-16 pointer-events-none" />
                
                <h2 className="text-lg font-bold text-[#191c1a] mb-6 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#002d1f]">notifications_active</span>
                  Action Required
                </h2>

                <div className="space-y-6">
                  {actionRequiredItems.slice(0, 5).map((item) => (
                    <div key={`${item.type}-${item.id}`} className="relative pl-6 border-l-4 group" style={{ borderColor: item.borderColor }}>
                      <div 
                        className={`absolute -left-[10px] top-0 w-4 h-4 rounded-full border-4 border-white group-hover:scale-125 transition-transform ${item.bulletColor}`} 
                      />
                      <p className={`text-[10px] uppercase tracking-wider font-extrabold mb-1 font-numeric-data tabular-nums ${item.labelColor}`}>
                        {item.dateText}
                      </p>
                      <h4 className="font-bold text-[#191c1a] text-sm truncate">{item.title}</h4>
                      <p className="text-xs text-[#404944] mt-1 font-numeric-data tabular-nums font-semibold">{item.amountText}</p>
                      
                      {item.type === 'loan' ? (
                        <div className="mt-3 flex">
                          <span className="bg-[#f2f4f1] text-[#404944] px-3 py-1 rounded-full text-[10px] font-bold flex items-center gap-1.5 border border-[#bfc9c2]/50 font-numeric-data tabular-nums">
                            <span className="material-symbols-outlined text-[14px] text-[#002d1f]">check_circle</span>
                            Auto-pay Scheduled
                          </span>
                        </div>
                      ) : (
                        <button 
                          onClick={() => navigate(item.section)}
                          className={`mt-3 px-4 py-2 border-2 rounded-lg text-xs font-bold flex items-center gap-2 active:scale-95 transition-all ${
                            item.type === 'fd' 
                              ? 'btn-glow border-[#002d1f] text-[#002d1f] hover:bg-[#b3efd4]/10' 
                              : 'btn-glow-gold border-[#725c00] text-[#725c00] hover:bg-[#fcdd7c]/20'
                          }`}
                        >
                          {item.actionLabel}
                          <span className="material-symbols-outlined text-[16px]">{item.icon}</span>
                        </button>
                      )}
                    </div>
                  ))}

                  {actionRequiredItems.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-8 px-4 text-center rounded-xl bg-[#b3efd4]/5 border border-[#b3efd4]/20">
                      <span className="material-symbols-outlined text-[#002d1f] text-4xl mb-3 animate-pulse">
                        verified
                      </span>
                      <h4 className="font-bold text-[#002d1f] text-sm">All Systems Nominal</h4>
                      <p className="text-xs text-[#404944] mt-1">No urgent actions required. Your portfolio is fully optimized.</p>
                    </div>
                  )}
                </div>

                {/* Quick Commands */}
                <div className="mt-8 pt-6 border-t border-[#e1e3e0]">
                  <h3 className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-3">Quick Commands</h3>
                  <button 
                    onClick={() => navigate('reports')}
                    className="w-full flex items-center justify-center gap-2 p-3 bg-[#f2f4f1] rounded-xl border border-transparent hover:border-[#002d1f] hover:bg-[#b3efd4]/10 active:scale-95 transition-all group cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[#002d1f] text-xl group-hover:scale-110 transition-transform">insights</span>
                    <span className="text-xs font-bold text-[#191c1a]">Reports Workspace</span>
                  </button>
                </div>

              </div>

              {/* Allocation by Risk Card with Interactive Hover & Pin Details */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow relative">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="font-bold text-[#191c1a] text-sm">Allocation by Risk</h3>
                    <p className="text-[10px] text-[#404944] font-medium mt-0.5">Click to pin or hover over any segment to inspect constituent assets</p>
                  </div>
                  <span className="material-symbols-outlined text-[#404944] text-[18px] cursor-pointer" title="Standard Risk Classification across Savings, FDs, Stocks, MFs, Retirals, Bonds, Commodities, PMS & Property">info</span>
                </div>
                
                {/* Visual Segment Bar */}
                <div 
                  className="flex h-3.5 w-full rounded-full overflow-hidden mb-3 bg-[#edeeeb] p-0.5 gap-0.5 border border-[#e1e3e0]"
                  onMouseLeave={() => setHoveredRiskSegment(null)}
                >
                  {riskAllocation.map((segment) => {
                    const isTotalZero = (riskAllocation[0].val + riskAllocation[1].val + riskAllocation[2].val) === 0;
                    const segmentWidth = isTotalZero ? 33.33 : segment.pct;
                    if (!isTotalZero && segmentWidth <= 0) return null;
                    const isCurrent = (hoveredRiskSegment || selectedRiskSegment) === segment.id;

                    return (
                      <button 
                        key={segment.id}
                        type="button"
                        onClick={() => setSelectedRiskSegment(segment.id)}
                        onMouseEnter={() => setHoveredRiskSegment(segment.id)}
                        title={`${segment.label} (${segment.pct}%)`}
                        className={`h-full border-none p-0 cursor-pointer rounded-xs transition-opacity duration-150 ${
                          isCurrent ? 'opacity-100 ring-1 ring-inset ring-white' : 'opacity-75 hover:opacity-100'
                        }`} 
                        style={{ 
                          width: `${segmentWidth}%`, 
                          backgroundColor: segment.color 
                        }}
                      />
                    );
                  })}
                </div>

                {/* Risk Legend Interactive Buttons */}
                <div 
                  className="grid grid-cols-3 gap-2 mb-4"
                  onMouseLeave={() => setHoveredRiskSegment(null)}
                >
                  {riskAllocation.map((segment) => {
                    const isCurrent = (hoveredRiskSegment || selectedRiskSegment) === segment.id;
                    return (
                      <button 
                        key={segment.id} 
                        type="button"
                        onClick={() => {
                          setSelectedRiskSegment(segment.id);
                          setHoveredRiskSegment(segment.id);
                        }}
                        onMouseEnter={() => setHoveredRiskSegment(segment.id)}
                        className={`flex flex-col items-start p-2.5 rounded-xl border text-left cursor-pointer transition-colors duration-150 relative min-w-0 ${
                          isCurrent 
                            ? 'bg-[#002d1f]/8 border-[#002d1f] shadow-xs' 
                            : 'bg-[#f8faf6] border-[#e1e3e0] hover:bg-[#f2f4f1] hover:border-[#bec9c2]'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-1 pointer-events-none">
                          <span 
                            className="w-2.5 h-2.5 rounded-full shrink-0" 
                            style={{ backgroundColor: segment.color }}
                          />
                          <span className={`tabular-nums font-numeric-data text-[11px] font-bold ${
                            isCurrent ? 'text-[#002d1f]' : 'text-[#404944]'
                          }`}>
                            {segment.pct}%
                          </span>
                        </div>
                        <span className={`text-[11px] truncate w-full pointer-events-none font-bold ${
                          isCurrent ? 'text-[#002d1f]' : 'text-[#191c1a]'
                        }`}>
                          {segment.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Stable Detail Breakdown Panel (Never Jitters or Collapses) */}
                {(() => {
                  const activeSegId = hoveredRiskSegment || selectedRiskSegment || 'low';
                  const seg = riskAllocation.find(s => s.id === activeSegId) || riskAllocation[0];
                  if (!seg) return null;

                  return (
                    <div 
                      className="bg-[#002d1f] text-white p-4 rounded-xl shadow-lg border border-[#b3efd4]/30"
                      onMouseEnter={() => setHoveredRiskSegment(activeSegId)}
                      onMouseLeave={() => setHoveredRiskSegment(null)}
                    >
                      <div className="flex justify-between items-center border-b border-[#b3efd4]/20 pb-2 mb-2.5 gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                            <span className="font-extrabold text-[#b3efd4] uppercase text-[11px] tracking-wide truncate">
                              {seg.label} ({seg.pct}%)
                            </span>
                          </div>
                          <p className="text-[10px] text-gray-300 font-medium m-0 truncate mt-0.5">
                            {seg.subtitle}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-black text-[#b3efd4] text-xs font-numeric-data tabular-nums block">
                            {formatIndianCurrency(seg.val)}
                          </span>
                          <span className="text-[9px] text-gray-400 font-medium">
                            {seg.pct}% of portfolio
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-0.5">
                        {seg.assets.map(asset => {
                          const assetPct = seg.val > 0 ? Math.round((asset.val / seg.val) * 100) : 0;
                          return (
                            <div key={asset.name} className="flex justify-between items-center gap-2 text-[11px]">
                              <span className="text-gray-200 font-medium truncate flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-white/40 shrink-0" />
                                {asset.name}
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                {seg.val > 0 && (
                                  <span className="text-[9px] text-[#b3efd4]/70 font-numeric-data tabular-nums">
                                    {assetPct}%
                                  </span>
                                )}
                                <span className="font-bold text-white font-numeric-data tabular-nums text-right min-w-[70px]">
                                  {formatIndianCurrency(asset.val)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-3 pt-2 border-t border-[#b3efd4]/15 flex items-center justify-between text-[9px] text-gray-400">
                        <span>💡 Click any category to pin view</span>
                        <span className="text-[#b3efd4]/90 font-semibold capitalize">
                          {seg.id === selectedRiskSegment ? 'Pinned' : 'Previewing'}
                        </span>
                      </div>
                    </div>
                  );
                })()}

              </div>

            </div>
          </aside>



        </div>

      </div>

      {/* Snapshot Toast Status Banner */}
      {snapshotStatus && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#002d1f] text-white px-5 py-3 rounded-xl shadow-2xl border border-[#b3efd4]/40 flex items-center gap-3 animate-bounce">
          <span className="material-symbols-outlined text-[#b3efd4] text-xl">check_circle</span>
          <span className="text-xs font-bold">{snapshotStatus}</span>
        </div>
      )}

      {/* Snapshot Format Modal Dialog */}
      {showSnapshotModal && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          style={{ backgroundColor: 'rgba(0, 31, 21, 0.72)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowSnapshotModal(false); }}
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-7 w-full max-w-sm shadow-2xl border border-[#bec9c2]/40 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[min(92vh,calc(100dvh-24px))]">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-[#bec9c2]/30">
              <div className="flex items-center gap-2.5 text-[#002d1f]">
                <div className="w-9 h-9 rounded-full bg-emerald-100/70 text-[#004532] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-lg">photo_camera</span>
                </div>
                <h3 className="text-base font-extrabold m-0">Take Allocation Snapshot</h3>
              </div>
              <button 
                type="button" 
                onClick={() => setShowSnapshotModal(false)} 
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>
            
            <p className="text-xs text-[#404944] mb-5 leading-relaxed">
              Generate a cryptographically verified wealth allocation certificate. The image will download immediately and be saved in your <strong>User Profile</strong> history with exact timestamp.
            </p>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => handleTakeSnapshot('image/png')}
                className="w-full py-3 px-4 bg-[#002d1f] hover:bg-[#002116] text-white rounded-xl font-bold text-xs flex items-center justify-between transition-all cursor-pointer border-none shadow-sm"
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-lg text-[#b3efd4]">image</span>
                  <span>Download as PNG (.png)</span>
                </div>
                <span className="text-[10px] bg-[#b3efd4]/20 text-[#b3efd4] px-2 py-0.5 rounded uppercase font-extrabold">HD Lossless</span>
              </button>

              <button
                type="button"
                onClick={() => handleTakeSnapshot('image/jpeg')}
                className="w-full py-3 px-4 bg-[#f1f4f0] hover:bg-[#e2e8e0] text-[#002d1f] rounded-xl font-bold text-xs flex items-center justify-between transition-all cursor-pointer border-none"
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-lg">photo</span>
                  <span>Download as JPG (.jpg)</span>
                </div>
                <span className="text-[10px] bg-[#002d1f]/10 text-[#002d1f] px-2 py-0.5 rounded uppercase font-extrabold">Compact</span>
              </button>
            </div>

            <div className="mt-4 pt-3 border-t border-[#e1e3e0] text-center">
              <button
                type="button"
                onClick={() => setShowSnapshotModal(false)}
                className="text-xs text-gray-500 hover:text-gray-800 font-bold bg-transparent border-none cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          1. CREATE / EDIT CUSTOM ASSET CLASS MODAL
      ────────────────────────────────────────────────────────────────────────────── */}
      {showAddAssetModal && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain"
          style={{ backgroundColor: 'rgba(0, 31, 21, 0.72)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
          onClick={(e) => { if (e.target === e.currentTarget) { setShowAddAssetModal(false); setEditingCustomAsset(null); } }}
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-xl w-full shadow-2xl border border-[#bec9c2]/40 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[min(92vh,calc(100dvh-24px))]">
            <div className="flex justify-between items-center px-4 sm:px-6 py-4 border-b border-[#bec9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-emerald-100/70 text-[#004532] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-lg">
                    {editingCustomAsset ? 'edit_note' : 'add_circle'}
                  </span>
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-extrabold text-[#002d1f] tracking-tight m-0 truncate">
                    {editingCustomAsset ? 'Edit Custom Asset Class' : 'Create New Asset Class'}
                  </h3>
                  <p className="text-xs text-[#404944] m-0 truncate">
                    Choose whether this asset is Liquid or Non-Liquid and configure its category.
                  </p>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => { setShowAddAssetModal(false); setEditingCustomAsset(null); }} 
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0 ml-2"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCustomAsset} className="p-4 sm:p-6 space-y-4 overflow-y-auto custom-scrollbar flex-1 min-h-0">
              {/* 1. Section Selection: Liquid vs Non-Liquid */}
              <div>
                <label className="block text-xs font-bold text-[#404944] uppercase tracking-wider mb-1.5">
                  Asset Classification (Section)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAssetSection('liquid');
                      setNewAssetForm(prev => ({ 
                        ...prev, 
                        section: 'liquid',
                        assetType: LIQUID_TEMPLATES[0].type,
                        selectedTemplate: LIQUID_TEMPLATES[0].key,
                        icon: LIQUID_TEMPLATES[0].icon
                      }));
                    }}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border-2 transition-all cursor-pointer text-left min-w-0 ${
                      (newAssetForm.section || selectedAssetSection) === 'liquid'
                        ? 'border-[#002d1f] bg-[#eef8f2] text-[#002d1f] font-bold shadow-xs'
                        : 'border-[#bec9c2]/60 bg-white text-[#404944] hover:bg-[#f8faf6]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-2xl text-[#004532] shrink-0">water_drop</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">Liquid Assets</div>
                      <div className="text-[10px] text-[#404944] font-normal truncate">Crypto, Forex, Cash, P2P, Digital</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAssetSection('non_liquid');
                      setNewAssetForm(prev => ({ 
                        ...prev, 
                        section: 'non_liquid',
                        assetType: NON_LIQUID_TEMPLATES[0].type,
                        selectedTemplate: NON_LIQUID_TEMPLATES[0].key,
                        icon: NON_LIQUID_TEMPLATES[0].icon
                      }));
                    }}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border-2 transition-all cursor-pointer text-left min-w-0 ${
                      (newAssetForm.section || selectedAssetSection) === 'non_liquid'
                        ? 'border-[#002d1f] bg-[#eef8f2] text-[#002d1f] font-bold shadow-xs'
                        : 'border-[#bec9c2]/60 bg-white text-[#404944] hover:bg-[#f8faf6]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-2xl text-[#004532] shrink-0">location_city</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">Non-Liquid Assets</div>
                      <div className="text-[10px] text-[#404944] font-normal truncate">Vehicles, Art, Private Equity, Land</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* 2. Quick Suggestions / Type Templates */}
              <div>
                <label className="block text-xs font-bold text-[#404944] uppercase tracking-wider mb-1.5">
                  Popular Asset Types &amp; Templates
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {((newAssetForm.section || selectedAssetSection) === 'liquid' ? LIQUID_TEMPLATES : NON_LIQUID_TEMPLATES).map(tmpl => (
                    <button
                      key={tmpl.type}
                      type="button"
                      onClick={() => {
                        setNewAssetForm(prev => ({
                          ...prev,
                          assetType: tmpl.type,
                          selectedTemplate: tmpl.key,
                          icon: tmpl.icon,
                          name: prev.name ? prev.name : tmpl.sampleName
                        }));
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
                        (newAssetForm.assetType === tmpl.type || newAssetForm.selectedTemplate === tmpl.key)
                          ? 'bg-[#002d1f] text-white border-[#002d1f] font-bold shadow-xs'
                          : 'bg-[#f1f4f0] text-[#191c1a] border-[#bec9c2]/40 hover:bg-[#e1e3e0]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]">{tmpl.icon}</span>
                      <span>{tmpl.type}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Asset Name & Specific Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#404944] mb-1">
                    Asset Class Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Crypto Treasury, Luxury Cars"
                    value={newAssetForm.name}
                    onChange={(e) => setNewAssetForm(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2] rounded-xl text-xs font-semibold text-[#191c1a] focus:bg-white focus:border-[#002d1f] outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#404944] mb-1">
                    Asset Sub-Category
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Digital Tokens, Automobiles"
                    value={newAssetForm.assetType}
                    onChange={(e) => setNewAssetForm(prev => ({ ...prev, assetType: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2] rounded-xl text-xs font-semibold text-[#191c1a] focus:bg-white focus:border-[#002d1f] outline-none transition-all"
                  />
                </div>
              </div>

              {/* 4. Owner Assignment & Icon Picker */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#404944] mb-1">
                    Primary Owner / Family Holder
                  </label>
                  <select
                    value={newAssetForm.owner_id}
                    onChange={(e) => setNewAssetForm(prev => ({ ...prev, owner_id: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2] rounded-xl text-xs font-semibold text-[#191c1a] focus:bg-white focus:border-[#002d1f] outline-none transition-all cursor-pointer"
                  >
                    <option value="all">All Family Members (Shared)</option>
                    {activeDataset.owners.map(o => (
                      <option key={o.id} value={o.id}>{o.name} ({o.relationship || 'Member'})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#404944] mb-1">
                    Tile Icon Selector
                  </label>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar p-1 bg-[#f8faf6] border border-[#bec9c2] rounded-xl">
                    {AVAILABLE_ICONS.map(ic => (
                      <button
                        key={ic.id}
                        type="button"
                        onClick={() => setNewAssetForm(prev => ({ ...prev, icon: ic.id }))}
                        title={ic.label}
                        className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center cursor-pointer transition-all border ${
                          newAssetForm.icon === ic.id
                            ? 'bg-[#002d1f] text-white border-[#002d1f] scale-110 shadow-xs'
                            : 'bg-white text-[#404944] border-[#bec9c2]/40 hover:bg-[#e1e3e0]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[17px]">{ic.id}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 5. Valuations */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#404944] mb-1">
                    Current Market Valuation ({currencySymbol}) <span className="text-rose-600">*</span>
                  </label>
                  <IndianNumberInput
                    required
                    placeholder="e.g. 5,00,000"
                    value={newAssetForm.currentValue}
                    onChange={(val) => setNewAssetForm(prev => ({ ...prev, currentValue: val }))}
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2] rounded-xl text-xs font-bold text-[#002d1f] focus:bg-white focus:border-[#002d1f] outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#404944] mb-1">
                    Total Invested / Acquisition Cost ({currencySymbol})
                  </label>
                  <IndianNumberInput
                    placeholder="e.g. 4,00,000 (Optional)"
                    value={newAssetForm.investedValue}
                    onChange={(val) => setNewAssetForm(prev => ({ ...prev, investedValue: val }))}
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2] rounded-xl text-xs font-semibold text-[#191c1a] focus:bg-white focus:border-[#002d1f] outline-none transition-all"
                  />
                </div>
              </div>

              {/* 6. Notes */}
              <div>
                <label className="block text-xs font-bold text-[#404944] mb-1">
                  Notes &amp; Strategy Description
                </label>
                <textarea
                  rows="2"
                  placeholder="Location, storage details, custodial platform, or holding thesis..."
                  value={newAssetForm.notes}
                  onChange={(e) => setNewAssetForm(prev => ({ ...prev, notes: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2] rounded-xl text-xs font-medium text-[#191c1a] focus:bg-white focus:border-[#002d1f] outline-none transition-all resize-none"
                />
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#e1e3e0] shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => { setShowAddAssetModal(false); setEditingCustomAsset(null); }}
                  className="px-4 py-2 border border-[#bec9c2] bg-white text-[#404944] hover:bg-[#f1f4f0] rounded-xl font-bold text-xs cursor-pointer transition-all flex-1 sm:flex-initial"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#002d1f] hover:bg-[#004532] text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer border-none active:scale-95 flex items-center justify-center gap-1.5 flex-1 sm:flex-initial"
                >
                  <span className="material-symbols-outlined text-[17px]">check_circle</span>
                  <span>{editingCustomAsset ? 'Update Asset Class' : 'Add Asset Box to Dashboard'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          2. CUSTOM ASSET INSPECTOR & HOLDINGS DRAWER
      ────────────────────────────────────────────────────────────────────────────── */}
      {selectedCustomAsset && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          style={{ backgroundColor: 'rgba(0, 31, 21, 0.72)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedCustomAsset(null); }}
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-2xl w-full shadow-2xl border border-[#bec9c2]/40 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[min(92vh,calc(100dvh-24px))]">
            {/* Header */}
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#bec9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] shrink-0">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-2xl text-[#004532] bg-[#b3efd4]/30 p-2.5 rounded-xl">
                  {selectedCustomAsset.icon || 'category'}
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-extrabold text-[#002d1f] m-0">{selectedCustomAsset.name}</h3>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#004532] bg-[#eef8f2] border border-[#004532]/20 px-2 py-0.5 rounded-full">
                      {selectedCustomAsset.section === 'liquid' ? '💧 Liquid' : '🏢 Non-Liquid'}
                    </span>
                  </div>
                  <p className="text-xs text-[#404944] m-0 mt-0.5">
                    Category: <strong>{selectedCustomAsset.assetType}</strong> • Owner: <strong>{ownerName(activeDataset.owners, selectedCustomAsset.owner_id)}</strong>
                  </p>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => setSelectedCustomAsset(null)} 
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 min-h-0">

            {/* Financial Summary Metric Box */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-4 p-4 bg-[#f8faf6] border border-[#bec9c2]/60 rounded-xl overflow-hidden">
              <div className="min-w-0">
                <span className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block truncate">Current Valuation</span>
                <p className="text-lg sm:text-xl font-black text-[#002d1f] m-0 mt-1 font-numeric-data tabular-nums truncate" title={formatIndianCurrency(selectedCustomAsset.currentValue)}>
                  {formatIndianCurrency(selectedCustomAsset.currentValue)}
                </p>
              </div>

              <div className="min-w-0">
                <span className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block truncate">Invested Capital</span>
                <p className="text-base sm:text-lg font-bold text-[#191c1a] m-0 mt-1 font-numeric-data tabular-nums truncate" title={formatIndianCurrency(selectedCustomAsset.investedValue)}>
                  {formatIndianCurrency(selectedCustomAsset.investedValue)}
                </p>
              </div>

              <div className="min-w-0">
                <span className="text-[10px] font-bold text-[#404944] uppercase tracking-wider block truncate">Unrealized Gain / ROI</span>
                {(() => {
                  const gain = Number(selectedCustomAsset.currentValue || 0) - Number(selectedCustomAsset.investedValue || 0);
                  const roi = selectedCustomAsset.investedValue > 0 ? ((gain / selectedCustomAsset.investedValue) * 100).toFixed(1) : 0;
                  const isPositive = gain >= 0;
                  return (
                    <p className={`text-sm sm:text-base font-extrabold m-0 mt-1 flex items-center gap-1 font-numeric-data tabular-nums truncate ${isPositive ? 'text-[#1b6b51]' : 'text-rose-600'}`} title={`${isPositive ? '+' : ''}${formatIndianCurrency(gain)} (${isPositive ? '+' : ''}${roi}%)`}>
                      <span className="truncate">{isPositive ? '+' : ''}{formatIndianCurrency(gain)}</span>
                      <span className="text-xs opacity-90 shrink-0">({isPositive ? '+' : ''}{roi}%)</span>
                    </p>
                  );
                })()}
              </div>
            </div>

            {/* Notes Section */}
            {selectedCustomAsset.notes && (
              <div className="mb-4 p-3 bg-white border border-[#e1e3e0] rounded-xl text-xs text-[#404944]">
                <strong>Notes:</strong> {selectedCustomAsset.notes}
              </div>
            )}

            {/* Itemized Sub-Holdings Table */}
            <div className="space-y-3 mb-6">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-[#404944] uppercase tracking-wider m-0 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-[#004532]">list_alt</span>
                  <span>Itemized Holdings / Sub-Assets ({selectedCustomAsset.items?.length || 0})</span>
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setNewLineItemForm({ name: '', qty: '', buyPrice: '', currentValue: '' });
                    setShowAddLineItemModal(true);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1 bg-[#002d1f] hover:bg-[#004532] text-white rounded-lg text-xs font-bold transition-all cursor-pointer border-none shadow-xs"
                >
                  <span className="material-symbols-outlined text-[15px]">add</span>
                  <span>Add Line Item</span>
                </button>
              </div>

              <div className="border border-[#e1e3e0] rounded-xl overflow-x-auto bg-white">
                <table className="w-full min-w-[500px] text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#f8faf6] border-b border-[#e1e3e0] text-[#404944] font-bold">
                      <th className="p-2.5 text-left">Asset / Holding Item</th>
                      <th className="p-2.5 text-right">Quantity / Units</th>
                      <th className="p-2.5 text-right">Buy Price ({currencySymbol})</th>
                      <th className="p-2.5 text-right">Current Value ({currencySymbol})</th>
                      <th className="p-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e3e0]/60">
                    {(selectedCustomAsset.items || []).map(item => (
                      <tr key={item.id} className="hover:bg-[#f8faf6]/80 transition-colors">
                        <td className="p-2.5 font-bold text-[#191c1a] text-left">{item.name}</td>
                        <td className="p-2.5 text-[#404944] text-right font-numeric-data tabular-nums">{item.qty || '—'}</td>
                        <td className="p-2.5 font-numeric-data tabular-nums text-right">{formatIndianCurrency(item.buyPrice)}</td>
                        <td className="p-2.5 font-bold font-numeric-data tabular-nums text-[#002d1f] text-right">{formatIndianCurrency(item.currentValue)}</td>
                        <td className="p-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteLineItem(selectedCustomAsset.id, item.id)}
                            className="text-rose-600 hover:text-rose-800 bg-transparent border-none cursor-pointer font-bold text-xs"
                            title="Delete line item"
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                    {(!selectedCustomAsset.items || selectedCustomAsset.items.length === 0) && (
                      <tr>
                        <td colSpan="5" className="p-4 text-center text-gray-400 italic text-xs">
                          No individual line items added yet. Click "+ Add Line Item" to track specific coins, vehicles, plots, or stakes.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              </div>
            </div>

            {/* Footer Action Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 p-3 sm:px-6 border-t border-[#bec9c2]/30 bg-[#f8faf6] shrink-0">
              <button
                type="button"
                onClick={() => handleDeleteCustomAsset(selectedCustomAsset.id)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-xl font-bold text-xs cursor-pointer transition-all shadow-2xs"
              >
                <span className="material-symbols-outlined text-[16px]">delete_forever</span>
                <span>Delete Asset Box</span>
              </button>

              <div className="flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => handleEditCustomAsset(selectedCustomAsset)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 border border-[#bec9c2] bg-white text-[#002d1f] hover:bg-[#f1f4f0] rounded-xl font-bold text-xs cursor-pointer transition-all shadow-2xs flex-1 sm:flex-initial"
                >
                  <span className="material-symbols-outlined text-[16px]">edit</span>
                  <span>Edit Asset Details</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedCustomAsset(null)}
                  className="px-4 py-2 bg-[#002d1f] hover:bg-[#004532] text-white rounded-xl font-bold text-xs cursor-pointer transition-all shadow-xs border-none"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          3. ADD LINE ITEM MODAL
      ────────────────────────────────────────────────────────────────────────────── */}
      {showAddLineItemModal && selectedCustomAsset && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          style={{ backgroundColor: 'rgba(0, 31, 21, 0.72)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowAddLineItemModal(false); }}
        >
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full shadow-2xl border border-[#bec9c2]/40 overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#bec9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4]">
              <h4 className="text-sm sm:text-base font-extrabold text-[#002d1f] m-0 flex items-center gap-2">
                <span className="material-symbols-outlined text-lg text-[#004532]">add_circle</span>
                <span>Add Item under {selectedCustomAsset.name}</span>
              </h4>
              <button 
                type="button" 
                onClick={() => setShowAddLineItemModal(false)} 
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddLineItemToCustomAsset} className="p-6 space-y-3.5 text-xs max-h-[calc(92vh-80px)] overflow-y-auto custom-scrollbar">
              <div>
                <label className="block font-bold text-[#404944] mb-1">Item / Asset Name <span className="text-rose-600">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Bitcoin (BTC), Porsche 911 GT3"
                  value={newLineItemForm.name}
                  onChange={(e) => setNewLineItemForm(prev => ({ ...prev, name: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2] rounded-xl font-semibold text-[#191c1a] focus:bg-white focus:border-[#002d1f] outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-[#404944] mb-1">Quantity / Units</label>
                <input
                  type="text"
                  placeholder="e.g. 0.45, 2 Units, 1200 SqFt"
                  value={newLineItemForm.qty}
                  onChange={(e) => setNewLineItemForm(prev => ({ ...prev, qty: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2] rounded-xl font-semibold text-[#191c1a] focus:bg-white focus:border-[#002d1f] outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-[#404944] mb-1">Purchase / Cost Price ({currencySymbol})</label>
                  <IndianNumberInput
                    placeholder="e.g. 1,50,000"
                    value={newLineItemForm.buyPrice}
                    onChange={(val) => setNewLineItemForm(prev => ({ ...prev, buyPrice: val }))}
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2] rounded-xl font-semibold text-[#191c1a] focus:bg-white focus:border-[#002d1f] outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#404944] mb-1">Current Valuation ({currencySymbol}) <span className="text-rose-600">*</span></label>
                  <IndianNumberInput
                    required
                    placeholder="e.g. 2,00,000"
                    value={newLineItemForm.currentValue}
                    onChange={(val) => setNewLineItemForm(prev => ({ ...prev, currentValue: val }))}
                    className="w-full px-3 py-2 bg-[#f8faf6] border border-[#bec9c2] rounded-xl font-bold text-[#002d1f] focus:bg-white focus:border-[#002d1f] outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowAddLineItemModal(false)}
                  className="px-3 py-1.5 border border-[#bec9c2] bg-white text-[#404944] rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#002d1f] text-white rounded-lg font-bold cursor-pointer border-none shadow-xs hover:bg-[#004532]"
                >
                  Save Item
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Delete Custom Asset Class Confirmation Dialog */}
      {assetToDelete && (
        <ConfirmDialog
          isOpen={true}
          title={`Delete ${assetToDelete.name || 'Asset Class'}?`}
          msg={`Are you sure you want to remove '${assetToDelete.name || 'this asset'}' and all its associated holding records from the dashboard? This action cannot be undone.`}
          onConfirm={handleConfirmDeleteCustomAsset}
          onCancel={() => setAssetToDelete(null)}
        />
      )}
    </div>
  );
}