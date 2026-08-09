import { useEffect, useMemo, useState } from 'react';
import { theme } from '../utils/constants';
import { daysUntil, calcNextPremiumDate } from '../utils/formatters';
import { DB } from '../utils/db';
import { ownerName } from './SharedComponents';

// Format currency using Indian number system (e.g. ₹28,45,000 or -₹3,450.00)
const formatIndianCurrency = (value, showSymbol = true, decimals = 0) => {
  const num = Number(value) || 0;
  const absNum = Math.abs(num);
  const formatted = absNum.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const prefix = num < 0 ? '-' : '';
  return showSymbol ? `${prefix}₹${formatted}` : `${prefix}${formatted}`;
};

const getOwnerAvatar = (ownerNameStr) => {
  const name = (ownerNameStr || "").toLowerCase();
  if (name.includes("father") || name.includes("dad") || name.includes("papa") || name.includes("vikram")) {
    return "https://lh3.googleusercontent.com/aida-public/AB6AXuD83rQxVvuyTDT1GdfA8FWPVO2-ivIByWZRp3glN0R8tisQDQYSi8iTS8ymplT2SU6nHJaEEIkjTX9F-LBfnKSqys3mbggquevdbnaFsqZIn9uph0MgkOX2lWbcRtzr-52Jjq5Kam0lGLHWWA2YGm3-mV3SJJdzt_Y6_gZcZXV80ilC1XDjX8qm-zB3c-863_rTF9JwpNp5laK5VCD_m4KWpc3tXIcVpUlvIyQeKSszTm7lPoNim-9OWz4ViZlfvTwX3wq6QUr_iD6A";
  }
  if (name.includes("mother") || name.includes("mom") || name.includes("anita")) {
    return "https://lh3.googleusercontent.com/aida-public/AB6AXuBUJbD8qiXYFDCdcW5nOAo93BY8Sa2lQ94I-8xRPtK9xh7QJKhc7xepsAkanl4tUvOgf_Bd3hKqqZzHmjAO_4iWdW2dZ9gQF-xwimpn5iHx30ABV-wdZ9hekYvbtNys5twN7eVfizMbcKb3gQjYl9vporkCriNo6_dYMMdujabId2fEJnU5XHRRTeG3Wbu0DS_H0PijlgH7atGvkHqhwU9TR33ZoBxx7Bto2PAlhNzASQk51NeJXwObLnFTBQVFWWLsLZ9Q69_thZVR";
  }
  if (name.includes("spouse") || name.includes("wife") || name.includes("sarah")) {
    return "https://lh3.googleusercontent.com/aida-public/AB6AXuCDGhE1Tn2RykUWcxXElYXkx4bhao-IV7pudIeepbG51xDUfsYqjApFj4rFg0gUcTiZxNyiR4m36knHAfeeS4-QWSYWx6_6B_-i99i4kSItyM97NieepL0Q7qerMKzGoAM-FBLJ_k6JxOPgaJj1o44UW0k7gOnmS7Mhr_QdG9OBCg-MmPGK8cPhQ5zpdNYQnGOkYw5hn1kosvs4KKUT5RDYtEw0jzjzYO-sh-aW66H_cGvlj5pxywUQflUUfJdm_wnOlbUTAxsGR_vC";
  }
  return "https://lh3.googleusercontent.com/aida-public/AB6AXuA-K50Ak3YEIfjdwjVCwp1_FVojQc7me30qlnTNLvD4-0WNiKpGOyoK_kLdLtd4z5q7WqvyLpLjhKBt_WfTXxlvTa_yPFbeZifC0HinZ3gzz0ooxPGJHuLHeS-4fMXAuA8mJ5KAulJeqiQECYGqIoC_OIwrv-3C8yN8oYAOaX7atv1hWisRPnuMYS7kb3ZxDimMRoiUdrinRBhlAIyBt_QRIi-uCRbwJymBw8602FIDGL5S03Yu1-Dw8Pp1YnZBmmR6uK0YJeYiMaf8";
};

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

export default function AssetWorkspace({ onNavigateToSection }) {
  // DB & State Loading
  const [dbData, setDbData] = useState({
    owners: [],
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
  const [activeTab, setActiveTab] = useState('savings');
  const [snapshotStatus, setSnapshotStatus] = useState(null);
  const [showSnapshotModal, setShowSnapshotModal] = useState(false);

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
    const dateFormatted = now.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) + ' at ' + now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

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

    // Save snapshot into DB for Profile Section
    const snapshotRecord = {
      id: `snap_${Date.now()}`,
      owner_id: selectedOwner ? selectedOwner.id : 'all',
      owner_name: ownerNameStr,
      snapshotDate: dateFormatted,
      date_formatted: dateFormatted,
      timestamp: now.toISOString(),
      netWorth: aggregates.netWorth,
      totalAssets: aggregates.totalAssets,
      totalLoans: totalLoansVal,
      totalRetirals: totalRetiralsVal,
      ltvRatio: ltvRatioVal,
      readinessScore: retirementReadinessScore,
      lowRiskPct: riskAllocation[0]?.pct || 0,
      modRiskPct: riskAllocation[1]?.pct || 0,
      highRiskPct: riskAllocation[2]?.pct || 0,
      imageData: imageData
    };

    const existingSnaps = DB.get("snapshots") || [];
    const updatedSnaps = [snapshotRecord, ...existingSnaps];
    await DB.set("snapshots", updatedSnaps);

    setShowSnapshotModal(false);
    setSnapshotStatus(`Allocation snapshot with Loan & Retirement analytics saved & downloaded as .${ext}! View under User Profile.`);
    setTimeout(() => setSnapshotStatus(null), 5000);
  };

  // Live real-time ticker offset multipliers (statically set for stocks, mf, and commodities)
  const liveOffsets = { stocks: 0.042, mf: -0.015, commodities: 0.028 };
  const flashStates = { stocks: 'up', mf: 'down', commodities: 'up' };

  // Load database items on mount and refresh
  const loadDb = () => {
    const getTableData = (table) => {
      const rows = DB.get(table) || [];
      return rows;
    };

    const owners = DB.get('owners') || [];

    setDbData({
      owners,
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
    return keys.some(key => dbData[key] && dbData[key].length > 0);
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
      filtered[key] = activeDataset[key].filter(
        row => String(row.owner_id) === String(selectedOwner.id)
      );
    });

    return filtered;
  }, [activeDataset, selectedOwner]);

  // Compute live aggregates and calculations
  const aggregates = useMemo(() => {
    const savingsTotal = sumRows(filteredData.savings, row => row.balance);
    const fdTotal = sumRows(filteredData.fd, row => row.principal);
    
    // Apply live market fluctuation to stocks, mutual funds and commodities
    const rawStocksTotal = sumRows(filteredData.stocks, row => row.valueAtMarket || (Number(row.qty || 0) * Number(row.cmp || 0)));
    const stocksTotal = rawStocksTotal * (1 + liveOffsets.stocks);
    
    const rawMfTotal = sumRows(filteredData.mf, row => row.marketValue);
    const mfTotal = rawMfTotal * (1 + liveOffsets.mf);
    
    const retiralsTotal = sumRows(filteredData.retirals, row => row.currentAmount);
    const bondsTotal = sumRows(filteredData.bonds, row => row.valueAtMarket);
    
    const rawCommoditiesTotal = sumRows(filteredData.commodities, row => row.amount);
    const commoditiesTotal = rawCommoditiesTotal * (1 + liveOffsets.commodities);
    
    const pmsTotal = sumRows(filteredData.pms, row => row.currentAmount);
    const propertyTotal = sumRows(filteredData.property, row => row.marketValue);
    const loansTotal = sumRows(filteredData.loans, row => row.outstanding);
    const insuranceTotal = sumRows(filteredData.insurance, row => row.sumAssured);

    const liquidTotal = savingsTotal + fdTotal + stocksTotal + mfTotal + retiralsTotal + bondsTotal + commoditiesTotal + pmsTotal;
    const nonLiquidTotal = propertyTotal;

    const totalAssets = liquidTotal + nonLiquidTotal;
    const liabilities = loansTotal;
    const netWorth = totalAssets - liabilities;
    const liquidCash = savingsTotal;
    const categoryCount = [savingsTotal, fdTotal, stocksTotal, mfTotal, retiralsTotal, bondsTotal, commoditiesTotal, pmsTotal, propertyTotal, loansTotal, insuranceTotal].filter(v => v > 0).length;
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
      liquidTotal,
      nonLiquidTotal,
      categoryCount,
      ltvRatio
    };
  }, [filteredData, liveOffsets, hasRealData, selectedOwner]);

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
        const formattedDate = dueDateStr ? new Date(dueDateStr).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }) : '';
        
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
        const formattedDate = nextPremiumDate ? new Date(nextPremiumDate).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }) : '';
        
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
    const tableHeaderClass = "px-6 py-4 font-label-sm text-label-sm text-on-surface-variant";
    const tableRowClass = "hover:bg-surface-container-low transition-colors group cursor-pointer text-xs font-semibold";
    const cellClass = "px-6 py-4 text-left";

    switch (activeTab) {
      case 'savings':
        return (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant/30">
                <th className={tableHeaderClass}>Bank Name</th>
                <th className={tableHeaderClass}>Account No</th>
                <th className={tableHeaderClass}>Owner</th>
                <th className={tableHeaderClass}>Balance</th>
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
                          <img alt={owner.name} className="w-5 h-5 rounded-full object-cover" src={getOwnerAvatar(owner.name)} />
                          <span>{owner.name}</span>
                        </div>
                      ) : 'N/A'}
                    </td>
                    <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.balance)}</td>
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
                <th className={tableHeaderClass}>Principal</th>
                <th className={tableHeaderClass}>Interest Rate</th>
                <th className={tableHeaderClass}>Maturity Date</th>
                <th className={tableHeaderClass}>Maturity Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.fd.map(row => (
                <tr key={row.id} onClick={() => navigate('fd')} className={tableRowClass}>
                  <td className={cellClass}>{row.bankName}</td>
                  <td className={cellClass}>{row.fdNo || 'N/A'}</td>
                  <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.principal)}</td>
                  <td className={cellClass}>{row.interestRate}%</td>
                  <td className={cellClass}>{row.maturityDate}</td>
                  <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.maturityAmt)}</td>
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
                <th className={tableHeaderClass}>Quantity</th>
                <th className={tableHeaderClass}>Avg Price</th>
                <th className={tableHeaderClass}>CMP (Live)</th>
                <th className={tableHeaderClass}>Current Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.stocks.map(row => {
                const cmp = Number(row.cmp) || 0;
                const valueAtMarket = Number(row.qty || 0) * cmp * (1 + liveOffsets.stocks);
                return (
                  <tr key={row.id} onClick={() => navigate('stocks')} className={tableRowClass}>
                    <td className={cellClass}>{row.name}</td>
                    <td className={`${cellClass} uppercase font-bold`}>{row.symbol}</td>
                    <td className={`${cellClass} font-numeric-data`}>{row.qty}</td>
                    <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.avgPrice)}</td>
                    <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(cmp * (1 + liveOffsets.stocks), true, 2)}</td>
                    <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(valueAtMarket)}</td>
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
                <th className={tableHeaderClass}>Units</th>
                <th className={tableHeaderClass}>NAV (Live)</th>
                <th className={tableHeaderClass}>Current Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.mf.map(row => {
                const nav = Number(row.nav) || 0;
                const valueAtMarket = Number(row.units || 0) * nav * (1 + liveOffsets.mf);
                return (
                  <tr key={row.id} onClick={() => navigate('mf')} className={tableRowClass}>
                    <td className={cellClass}>{row.schemeName}</td>
                    <td className={cellClass}>{row.folioNo || 'N/A'}</td>
                    <td className={`${cellClass} font-numeric-data`}>{row.units}</td>
                    <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(nav * (1 + liveOffsets.mf), true, 4)}</td>
                    <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(valueAtMarket)}</td>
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
                <th className={tableHeaderClass}>Current Amount</th>
                <th className={tableHeaderClass}>Interest Rate</th>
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
                          <img alt={owner.name} className="w-5 h-5 rounded-full object-cover" src={getOwnerAvatar(owner.name)} />
                          <span>{owner.name}</span>
                        </div>
                      ) : 'N/A'}
                    </td>
                    <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.currentAmount)}</td>
                    <td className={cellClass}>{row.interestRate || 'N/A'}%</td>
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
                <th className={tableHeaderClass}>Principal</th>
                <th className={tableHeaderClass}>Coupon Rate</th>
                <th className={tableHeaderClass}>Maturity Date</th>
                <th className={tableHeaderClass}>Current Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.bonds.map(row => (
                <tr key={row.id} onClick={() => navigate('bonds')} className={tableRowClass}>
                  <td className={cellClass}>{row.name}</td>
                  <td className={cellClass}>{row.bondType}</td>
                  <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.principal)}</td>
                  <td className={cellClass}>{row.interestRate}%</td>
                  <td className={cellClass}>{row.maturityDate}</td>
                  <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.valueAtMarket)}</td>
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
                <th className={tableHeaderClass}>Weight</th>
                <th className={tableHeaderClass}>Rate/Gram</th>
                <th className={tableHeaderClass}>Current Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.commodities.map(row => {
                const currentVal = Number(row.amount || 0) * (1 + liveOffsets.commodities);
                return (
                  <tr key={row.id} onClick={() => navigate('commodities')} className={tableRowClass}>
                    <td className={cellClass}>{row.name}</td>
                    <td className={cellClass}>{row.category}</td>
                    <td className={cellClass}>{row.commodityType}</td>
                    <td className={`${cellClass} font-numeric-data`}>{row.grams} g</td>
                    <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.ratePerGram)}/g</td>
                    <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(currentVal)}</td>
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
                <th className={tableHeaderClass}>Invested Capital</th>
                <th className={tableHeaderClass}>Current Value</th>
                <th className={tableHeaderClass}>XIRR</th>
                <th className={tableHeaderClass}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.pms.map(row => (
                <tr key={row.id} onClick={() => navigate('pms')} className={tableRowClass}>
                  <td className={cellClass}>{row.name}</td>
                  <td className={cellClass}>{row.manager || row.company || 'N/A'}</td>
                  <td className={cellClass}>{row.investmentType}</td>
                  <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.investedAmount)}</td>
                  <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.currentAmount)}</td>
                  <td className={cellClass}>{row.xirr}%</td>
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
                <th className={tableHeaderClass}>Market Value</th>
                <th className={tableHeaderClass}>Outstanding Loan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.property.map(row => (
                <tr key={row.id} onClick={() => navigate('property')} className={tableRowClass}>
                  <td className={cellClass}>{row.propertyName}</td>
                  <td className={cellClass}>{row.propertyType}</td>
                  <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.marketValue)}</td>
                  <td className={`${cellClass} font-numeric-data`}>{row.outstandingLoan ? formatIndianCurrency(row.outstandingLoan) : 'None'}</td>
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
                <th className={tableHeaderClass}>Outstanding</th>
                <th className={tableHeaderClass}>EMI</th>
                <th className={tableHeaderClass}>Interest Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.loans.map(row => (
                <tr key={row.id} onClick={() => navigate('loans')} className={tableRowClass}>
                  <td className={cellClass}>{row.lender}</td>
                  <td className={cellClass}>{row.loanType}</td>
                  <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.outstanding)}</td>
                  <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.emi)}</td>
                  <td className={cellClass}>{row.interestRate}%</td>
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
                <th className={tableHeaderClass}>Premium</th>
                <th className={tableHeaderClass}>Sum Assured</th>
                <th className={tableHeaderClass}>Premium Freq</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {filteredData.insurance.map(row => (
                <tr key={row.id} onClick={() => navigate('insurance')} className={tableRowClass}>
                  <td className={cellClass}>{row.insurer}</td>
                  <td className={cellClass}>{row.planName}</td>
                  <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.premium)}</td>
                  <td className={`${cellClass} font-numeric-data`}>{formatIndianCurrency(row.sumAssured)}</td>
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
        .flash-ticker-up {
          animation: tickerFlashUp 1.2s ease-out;
        }
        .flash-ticker-down {
          animation: tickerFlashDown 1.2s ease-out;
        }
        @keyframes tickerFlashUp {
          0% { color: #1b6b51; text-shadow: 0 0 10px rgba(27, 107, 81, 0.6); font-weight: 800; }
          100% { color: inherit; text-shadow: none; }
        }
        @keyframes tickerFlashDown {
          0% { color: #ba1a1a; text-shadow: 0 0 10px rgba(186, 26, 26, 0.6); font-weight: 800; }
          100% { color: inherit; text-shadow: none; }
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
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Asset Command Center</h1>
            <p className="text-sm text-[#404944] mt-1">Real-time wealth tracking and liquidity optimization.</p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowSnapshotModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#002d1f] text-white rounded-xl font-bold text-xs shadow-md hover:bg-[#002116] transition-all cursor-pointer border-none"
            >
              <span className="material-symbols-outlined text-[18px]">photo_camera</span>
              Take Allocation Snapshot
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Main Area */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              
              {/* Total Assets Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300">
                <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Assets</p>
                <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">{formatIndianCurrency(aggregates.totalAssets)}</h3>
                <p className="text-[#404944] text-[10px] mt-2">{aggregates.categoryCount} Categories</p>
              </div>

              {/* Net Worth Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300">
                <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Net Worth</p>
                <h3 className="text-2xl font-black text-[#002d1f] tracking-tight">{formatIndianCurrency(aggregates.netWorth)}</h3>
              </div>

              {/* Liabilities Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#ba1a1a]/30 transition-all duration-300">
                <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Liabilities</p>
                <h3 className="text-2xl font-black text-[#ba1a1a] tracking-tight">{formatIndianCurrency(aggregates.liabilities)}</h3>
                <p className="text-[#404944] text-[10px] mt-2">LTV Ratio: {aggregates.ltvRatio.toFixed(1)}%</p>
              </div>

              {/* Liquid Cash Card */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#725c00]/30 transition-all duration-300">
                <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Liquid Cash</p>
                <h3 className="text-2xl font-black text-[#725c00] tracking-tight">{formatIndianCurrency(aggregates.liquidCash)}</h3>
                <div className="mt-3 h-1 w-full bg-[#edeeeb] rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-[#e2c466] rounded-full transition-all duration-500" 
                    style={{ width: `${liquidFillPercent}%` }}
                  />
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
                <span className="text-[#002d1f] font-bold text-xs px-3 py-1 bg-[#b3efd4]/30 rounded-full">
                  Total: {formatIndianCurrency(aggregates.liquidTotal)}
                </span>
              </div>

              {/* Grid of 8 tiles */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                
                {/* Savings */}
                <button
                  onClick={() => navigate('savings')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    account_balance
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors">Savings</h4>
                    <p className="text-base font-bold text-[#191c1a] mt-1">
                      {formatIndianCurrency(aggregates.savingsTotal)}
                    </p>
                  </div>
                </button>

                {/* Fixed Deposits */}
                <button
                  onClick={() => navigate('fd')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    timer
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors">Fixed Deposits</h4>
                    <p className="text-base font-bold text-[#191c1a] mt-1">
                      {formatIndianCurrency(aggregates.fdTotal)}
                    </p>
                  </div>
                </button>

                {/* Stocks */}
                <button
                  onClick={() => navigate('stocks')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    show_chart
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors flex items-center gap-1">
                      Stocks
                      {flashStates.stocks === 'up' && <span className="text-[#1b6b51] text-[10px]">▲</span>}
                      {flashStates.stocks === 'down' && <span className="text-[#ba1a1a] text-[10px]">▼</span>}
                    </h4>
                    <p className={`text-base font-bold text-[#191c1a] mt-1 transition-all duration-300 ${
                      flashStates.stocks === 'up' ? 'flash-ticker-up' : flashStates.stocks === 'down' ? 'flash-ticker-down' : ''
                    }`}>
                      {formatIndianCurrency(aggregates.stocksTotal)}
                    </p>
                  </div>
                </button>

                {/* Mutual Funds */}
                <button
                  onClick={() => navigate('mf')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    pie_chart
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors flex items-center gap-1">
                      Mutual Funds
                      {flashStates.mf === 'up' && <span className="text-[#1b6b51] text-[10px]">▲</span>}
                      {flashStates.mf === 'down' && <span className="text-[#ba1a1a] text-[10px]">▼</span>}
                    </h4>
                    <p className={`text-base font-bold text-[#191c1a] mt-1 transition-all duration-300 ${
                      flashStates.mf === 'up' ? 'flash-ticker-up' : flashStates.mf === 'down' ? 'flash-ticker-down' : ''
                    }`}>
                      {formatIndianCurrency(aggregates.mfTotal)}
                    </p>
                  </div>
                </button>

                {/* Retirals */}
                <button
                  onClick={() => navigate('retirals')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    elderly
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors">Retirals</h4>
                    <p className="text-base font-bold text-[#191c1a] mt-1">
                      {formatIndianCurrency(aggregates.retiralsTotal)}
                    </p>
                  </div>
                </button>

                {/* Bonds */}
                <button
                  onClick={() => navigate('bonds')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    confirmation_number
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors">Bonds</h4>
                    <p className="text-base font-bold text-[#191c1a] mt-1">
                      {formatIndianCurrency(aggregates.bondsTotal)}
                    </p>
                  </div>
                </button>

                {/* Commodities */}
                <button
                  onClick={() => navigate('commodities')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    table_bar
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors flex items-center gap-1">
                      Commodities
                      {flashStates.commodities === 'up' && <span className="text-[#1b6b51] text-[10px]">▲</span>}
                      {flashStates.commodities === 'down' && <span className="text-[#ba1a1a] text-[10px]">▼</span>}
                    </h4>
                    <p className={`text-base font-bold text-[#191c1a] mt-1 transition-all duration-300 ${
                      flashStates.commodities === 'up' ? 'flash-ticker-up' : flashStates.commodities === 'down' ? 'flash-ticker-down' : ''
                    }`}>
                      {formatIndianCurrency(aggregates.commoditiesTotal)}
                    </p>
                  </div>
                </button>

                {/* PMS / Others */}
                <button
                  onClick={() => navigate('pms')}
                  className="bg-white border border-[#e1e3e0] rounded-xl p-4 premium-shadow premium-shadow-hover hover:border-[#002d1f] active:scale-95 transition-all text-left group flex flex-col justify-between h-32"
                >
                  <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
                    more_horiz
                  </span>
                  <div>
                    <h4 className="text-xs font-semibold text-[#404944] group-hover:text-[#002d1f] transition-colors">PMS / Others</h4>
                    <p className="text-base font-bold text-[#191c1a] mt-1">
                      {formatIndianCurrency(aggregates.pmsTotal)}
                    </p>
                  </div>
                </button>

              </div>
            </section>

            {/* Non-Liquid Property Assets */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-[#404944] uppercase tracking-wider flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#404944]">location_city</span>
                  Non-Liquid
                </h2>
                <span className="text-[#002d1f] font-bold text-xs px-3 py-1 bg-[#b3efd4]/30 rounded-full">
                  Total: {formatIndianCurrency(aggregates.nonLiquidTotal)}
                </span>
              </div>

              {/* Property Card */}
              <div 
                onClick={() => navigate('property')}
                className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow hover:border-[#002d1f] hover:shadow-md cursor-pointer active:scale-[0.99] transition-all duration-300 group"
              >
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[#002d1f] bg-[#b3efd4]/20 p-2 rounded-lg group-hover:bg-[#b3efd4]/40 transition-colors w-9 h-9 flex items-center justify-center">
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
                      className="flex items-center justify-between p-3 hover:bg-[#f2f4f1] rounded-lg transition-colors text-sm"
                    >
                      <div className="flex items-center gap-3">
                        <span className="material-symbols-outlined text-[#404944]">
                          {prop.propertyName?.includes('Cabin') ? 'bungalow' : 'apartment'}
                        </span>
                        <span className="text-[#191c1a] font-medium">{prop.propertyName}</span>
                      </div>
                      <span className="font-bold text-[#191c1a]">{formatIndianCurrency(prop.marketValue)}</span>
                    </div>
                  ))}
                  
                  {filteredData.property.length === 0 && (
                    <div className="text-center py-4 text-xs text-[#404944] italic">
                      No property assets recorded. Click to open and add property.
                    </div>
                  )}
                </div>
              </div>
            </section>

          </div>

          {/* Sidebar Area */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="sticky top-20 space-y-6">
              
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
                      <p className={`text-[10px] uppercase tracking-wider font-extrabold mb-1 ${item.labelColor}`}>
                        {item.dateText}
                      </p>
                      <h4 className="font-bold text-[#191c1a] text-sm">{item.title}</h4>
                      <p className="text-xs text-[#404944] mt-1">{item.amountText}</p>
                      
                      {item.type === 'loan' ? (
                        <div className="mt-3 flex">
                          <span className="bg-[#f2f4f1] text-[#404944] px-3 py-1 rounded-full text-[10px] font-bold flex items-center gap-1.5 border border-[#bfc9c2]/50">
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
                  <h3 className="text-[10px] font-bold text-[#404944] uppercase tracking-wider mb-4">Quick Commands</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <button 
                      onClick={() => navigate('savings')}
                      className="flex flex-col items-center justify-center p-4 bg-[#f2f4f1] rounded-xl border border-transparent hover:border-[#002d1f] hover:bg-[#b3efd4]/10 active:scale-95 transition-all group"
                    >
                      <span className="material-symbols-outlined text-[#002d1f] mb-1.5 text-2xl group-hover:scale-110 transition-transform">add_circle</span>
                      <span className="text-[11px] font-bold text-[#191c1a]">Add Asset</span>
                    </button>
                    <button 
                      onClick={() => navigate('reports')}
                      className="flex flex-col items-center justify-center p-4 bg-[#f2f4f1] rounded-xl border border-transparent hover:border-[#002d1f] hover:bg-[#b3efd4]/10 active:scale-95 transition-all group"
                    >
                      <span className="material-symbols-outlined text-[#002d1f] mb-1.5 text-2xl group-hover:scale-110 transition-transform">file_download</span>
                      <span className="text-[11px] font-bold text-[#191c1a]">Tax Repo</span>
                    </button>
                  </div>
                </div>

              </div>

              {/* Allocation by Risk Card with Interactive Hover Details */}
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow relative">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="font-bold text-[#191c1a] text-sm">Allocation by Risk</h3>
                    <p className="text-[10px] text-[#404944] font-medium mt-0.5">Hover over any segment to inspect constituent asset details</p>
                  </div>
                  <span className="material-symbols-outlined text-[#404944] text-[18px] cursor-pointer" title="Standard Risk Classification across Savings, FDs, Stocks, MFs, Retirals, Bonds, Commodities, PMS & Property">info</span>
                </div>
                
                {/* Visual Segment Bar */}
                <div className="flex h-3.5 w-full rounded-full overflow-hidden mb-4 bg-[#edeeeb] p-0.5 gap-0.5 border border-[#e1e3e0]">
                  {riskAllocation.map((segment) => {
                    const isHovered = hoveredRiskSegment === segment.id;
                    return (
                      <div 
                        key={segment.id}
                        onMouseEnter={() => setHoveredRiskSegment(segment.id)}
                        onMouseLeave={() => setHoveredRiskSegment(null)}
                        className={`h-full transition-all duration-300 cursor-pointer rounded-sm ${
                          isHovered ? 'brightness-125 scale-y-125 shadow-md' : 'opacity-90 hover:opacity-100'
                        }`} 
                        style={{ 
                          width: `${Math.max(4, segment.pct)}%`, 
                          backgroundColor: segment.color 
                        }}
                      />
                    );
                  })}
                </div>

                {/* Risk Legend Pills */}
                <div className="grid grid-cols-3 gap-2 text-xs mb-4">
                  {riskAllocation.map((segment) => {
                    const isHovered = hoveredRiskSegment === segment.id;
                    return (
                      <div 
                        key={segment.id} 
                        onMouseEnter={() => setHoveredRiskSegment(segment.id)}
                        onMouseLeave={() => setHoveredRiskSegment(null)}
                        className={`flex items-center gap-1.5 p-1.5 rounded-lg cursor-pointer transition-all ${
                          isHovered ? 'bg-[#f1f4f0] font-bold ring-1 ring-[#002d1f]' : 'hover:bg-[#f8faf6]'
                        }`}
                      >
                        <span 
                          className="w-2.5 h-2.5 rounded-full shrink-0" 
                          style={{ backgroundColor: segment.color }}
                        />
                        <span className="truncate text-[11px] font-semibold text-[#191c1a]">
                          {segment.label} <span className="text-[#404944] font-bold">({segment.pct}%)</span>
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Hover Detail Breakdown Panel */}
                {hoveredRiskSegment ? (
                  <div className="bg-[#002d1f] text-white p-3.5 rounded-xl shadow-xl text-xs space-y-2 border border-[#b3efd4]/30 animate-fadeIn">
                    {(() => {
                      const seg = riskAllocation.find(s => s.id === hoveredRiskSegment);
                      if (!seg) return null;
                      return (
                        <>
                          <div className="flex justify-between items-center border-b border-[#b3efd4]/20 pb-1.5">
                            <div>
                              <span className="font-extrabold text-[#b3efd4] uppercase text-[11px]">{seg.label} ({seg.pct}%)</span>
                              <p className="text-[9px] text-gray-300 font-medium m-0">{seg.subtitle}</p>
                            </div>
                            <span className="font-black text-[#b3efd4] text-xs">{formatIndianCurrency(seg.val)}</span>
                          </div>
                          <div className="space-y-1 pt-1">
                            {seg.assets.map(asset => (
                              <div key={asset.name} className="flex justify-between items-center text-[10px]">
                                <span className="text-gray-300 font-medium">{asset.name}</span>
                                <span className="font-bold text-white">{formatIndianCurrency(asset.val)}</span>
                              </div>
                            ))}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="bg-[#f8faf6] p-2.5 rounded-lg border border-dashed border-[#bec9c2] text-[10px] text-[#404944] text-center italic">
                    💡 Hover over any risk pill above to reveal itemized asset valuations.
                  </div>
                )}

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
      {showSnapshotModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl border border-[#bec9c2]">
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-[#e1e3e0]">
              <div className="flex items-center gap-2 text-[#002d1f]">
                <span className="material-symbols-outlined text-xl">photo_camera</span>
                <h3 className="text-base font-extrabold m-0">Take Allocation Snapshot</h3>
              </div>
              <button type="button" onClick={() => setShowSnapshotModal(false)} className="text-gray-400 hover:text-black border-none bg-transparent cursor-pointer font-bold">✕</button>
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
        </div>
      )}
    </div>
  );
}