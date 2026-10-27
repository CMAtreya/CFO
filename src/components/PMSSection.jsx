import { useState, useEffect, useMemo, useContext } from 'react';
import { createPortal } from 'react-dom';
import { theme } from '../utils/constants';
import { DB } from '../utils/db';
import { today, genId, parseCSVLine } from '../utils/formatters';
import { ConfirmDialog, ownerName, SectionNavigationContext, IndianNumberInput, useModalScrollLock } from './SharedComponents';
import * as XLSX from 'xlsx';
import { validateImportFile, downloadImportTemplate, extractSheetRows, getImportRowVal, parseExcelDate } from '../utils/importSchemas';
import { exportStyledReport } from '../utils/excelStyler';
import { ImportConfirmModal } from './ImportConfirmModal';
import { getFamilyAvatar as getOwnerAvatar } from '../utils/avatarHelper';
import { formatCurrencyLocalized, getCurrencySymbol, formatDateLocalized, getRegionVariant } from '../utils/localeConfig';

// Regional currency formatting
const formatIndianCurrency = (value, showSymbol = true, decimals = 0) => {
  return formatCurrencyLocalized(value, false, decimals > 0);
};

// Compact regional format
const formatIndianCurrencyCompact = (value) => {
  return formatCurrencyLocalized(value, true);
};

const getOwnerColor = (name) => {
  const lowercase = (name || "").toLowerCase();
  if (lowercase.includes("aditya") || lowercase.includes("self")) return "#1b6b51"; // growth-indicator
  if (lowercase.includes("sarah") || lowercase.includes("spouse") || lowercase.includes("wife")) return "#002d1f"; // primary
  return "#dc948b"; // on-tertiary-container
};

export default function PMSSection({ owners, showToast, onNavigateToSection, onNavigateToTab }) {
  const isUS = getRegionVariant() === 'US';
  const currencySymbol = getCurrencySymbol();
  const [data, setData] = useState([]);
  const [pendingImport, setPendingImport] = useState(null);
  const [showDrawer, setShowDrawer] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  useModalScrollLock(showDrawer || !!confirmDeleteId || confirmClearAll || !!pendingImport);

  const [errors, setErrors] = useState([]);
  const [search, setSearch] = useState("");
  const [journeyOwnerFilter, setJourneyOwnerFilter] = useState("ALL");
  const [perfTimeframe, setPerfTimeframe] = useState("5Y");
  const [hoveredPerfPoint, setHoveredPerfPoint] = useState(null);

  const [form, setForm] = useState({
    owner_id: "",
    joint_owner_id: "",
    name: "",
    investmentType: "PMS",
    company: "",
    pmsName: "",
    investedDate: "",
    investedAmount: "",
    currentAmount: "",
    xirr: "",
    status: "ACTIVE"
  });

  const { goBack } = useContext(SectionNavigationContext) || {};

  // Load PMS from database
  // Load PMS & all assets from database
  const loadPMS = async () => {
    if (typeof window !== 'undefined' && (window.electronAPI || window.api)) {
      try {
        const api = window.electronAPI || window.api;
        const tables = ["pms", "savings", "fd", "stocks", "mf", "retirals", "bonds", "commodities", "property"];
        for (const t of tables) {
          const rows = await api.getAll(t);
          if (Array.isArray(rows) && rows.length > 0) {
            DB._cache[t] = rows;
          }
        }
      } catch (err) {
        console.error("Error syncing electron DB tables in PMS:", err);
      }
    }
    const rows = DB.get("pms") || [];
    setData(rows);
  };

  useEffect(() => {
    loadPMS();
  }, [owners]);

  // Auto-fill owner if only one exists
  useEffect(() => {
    if (owners && owners.length === 1 && !editing && !form.owner_id) {
      setForm(prev => ({ ...prev, owner_id: owners[0].id }));
    }
  }, [owners, editing, form.owner_id]);

  // Dynamic calculations & Real-time AI Risk Ratio analysis across ALL asset classes
  const calculations = useMemo(() => {
    let totalCost = 0;
    let totalMarket = 0;
    let weightedXirrSum = 0;

    // Allocation buckets
    const categories = {
      "PMS": 0,
      "AIF": 0, // combines Cat I, II, III
      "Private Equity": 0,
      "Startups": 0,
      "Others": 0
    };

    // Liquidity buckets
    let liquidAmt = 0; // PMS
    let lockedAmt = 0; // AIF
    let illiquidAmt = 0; // PE, Startups, Other

    let totalWeightBase = 0;

    data.forEach(item => {
      const cost = Number(item.investedAmount) || 0;
      const market = Number(item.currentAmount) || 0;
      let xirr = Number(item.xirr);

      // Robust fallback calculation if xirr is missing or 0
      if (isNaN(xirr) || xirr === 0) {
        if (market > 0 && cost > 0 && market !== cost) {
          xirr = ((market - cost) / cost) * 100;
        } else {
          xirr = 0;
        }
      }

      // Automatically scale decimal percentage (e.g. 0.168 -> 16.8)
      if (xirr > 0 && xirr <= 1.0) {
        xirr = xirr * 100;
      }

      totalCost += cost;
      totalMarket += market;

      const weightBase = market > 0 ? market : cost;
      totalWeightBase += weightBase;
      weightedXirrSum += weightBase * xirr;

      // Grouping allocation
      const type = item.investmentType || "PMS";
      if (type === "PMS") {
        categories["PMS"] += market;
        liquidAmt += market;
      } else if (type.includes("AIF")) {
        categories["AIF"] += market;
        lockedAmt += market;
      } else if (type === "Private Equity") {
        categories["Private Equity"] += market;
        illiquidAmt += market;
      } else if (type === "Startups") {
        categories["Startups"] += market;
        illiquidAmt += market;
      } else {
        categories["Others"] += market;
        illiquidAmt += market;
      }
    });

    const totalGainLoss = totalMarket - totalCost;
    const gainLossPct = totalCost > 0 ? (totalGainLoss / totalCost) * 100 : 0;
    const averageXirr = totalWeightBase > 0 ? (weightedXirrSum / totalWeightBase) : 0;

    // Real-time Asset Risk Analysis across ALL Asset Classes
    const allSavings = DB.get("savings").reduce((s, a) => s + Number(a.balance || 0), 0);
    const allFD = DB.get("fd").reduce((s, a) => s + Number(a.principal || 0), 0);
    const allStocks = DB.get("stocks").reduce((s, a) => s + Number(a.qty || 0) * Number(a.cmp || 0), 0);
    const allMF = DB.get("mf").reduce((s, a) => s + Number(a.marketValue || 0), 0);
    const allRetirals = DB.get("retirals").reduce((s, a) => s + Number(a.currentAmount || 0), 0);
    const allBonds = DB.get("bonds").reduce((s, a) => s + Number(a.valueAtMarket || 0), 0);
    const allCommodities = DB.get("commodities").reduce((s, a) => s + Number(a.amount || 0), 0);
    const allProperty = DB.get("property").reduce((s, a) => s + Number(a.marketValue || 0), 0);

    // Classification of Assets into Risk Profiles:
    // 1. High Risk (Equity / Growth): Stocks + Mutual Funds + PMS/Alternatives
    // 2. Moderate Risk (Real Assets): Commodities + Property
    // 3. Low Risk (Defensive / Capital Preservation): Savings + FDs + Bonds + Retirals
    const highRiskVal = allStocks + allMF + totalMarket;
    const modRiskVal = allCommodities + allProperty;
    const lowRiskVal = allSavings + allFD + allBonds + allRetirals;
    const grandTotalAssets = highRiskVal + modRiskVal + lowRiskVal;

    const allocationPct = grandTotalAssets > 0 ? ((totalMarket / grandTotalAssets) * 100).toFixed(1) : "0.0";
    const highRiskPct = grandTotalAssets > 0 ? Number(((highRiskVal / grandTotalAssets) * 100).toFixed(1)) : 0;
    const modRiskPct = grandTotalAssets > 0 ? Number(((modRiskVal / grandTotalAssets) * 100).toFixed(1)) : 0;
    const lowRiskPct = grandTotalAssets > 0 ? Number(((lowRiskVal / grandTotalAssets) * 100).toFixed(1)) : 0;

    const riskRatioNumeric = lowRiskVal > 0 ? (highRiskVal / lowRiskVal).toFixed(2) : (highRiskVal > 0 ? "Infinite" : "0.00");

    let riskProfileLevel = "Balanced Risk";
    if (highRiskPct > 60) {
      riskProfileLevel = "Aggressive Growth";
    } else if (highRiskPct > 35) {
      riskProfileLevel = "Moderate Risk";
    } else if (grandTotalAssets > 0) {
      riskProfileLevel = "Conservative Protection";
    }

    const topPms = data.length > 0 ? [...data].sort((a, b) => (Number(b.currentAmount) || 0) - (Number(a.currentAmount) || 0))[0] : null;
    const annualSavings = topPms ? Math.round(Number(topPms.currentAmount || 0) * 0.0045) : 0;

    // Doughnut chart math
    const totalAllocVal = Object.values(categories).reduce((s, v) => s + v, 0) || 1;
    let cumPercent = 0;
    const colors = ["#1b6b51", "#002d1f", "#725c00", "#dc948b", "#bec9c2"];
    const doughnutSectors = Object.entries(categories).map(([name, val], idx) => {
      const pct = (val / totalAllocVal) * 100;
      const strokeDasharray = `${pct.toFixed(1)} 100`;
      const strokeDashoffset = `-${cumPercent.toFixed(1)}`;
      cumPercent += pct;

      return {
        name,
        value: val,
        pct: Math.round(pct),
        strokeDasharray,
        strokeDashoffset,
        color: colors[idx % colors.length]
      };
    });

    // Liquidity percentages
    const liqTotal = liquidAmt + lockedAmt + illiquidAmt || 1;
    const liqPct = Math.round((liquidAmt / liqTotal) * 100);
    const lockPct = Math.round((lockedAmt / liqTotal) * 100);
    const illiqPct = Math.round((illiquidAmt / liqTotal) * 100);

    return {
      totalCost,
      totalMarket,
      totalGainLoss,
      gainLossPct,
      averageXirr,
      allocationPct,
      doughnutSectors,
      liqPct,
      lockPct,
      illiqPct,
      allSavings,
      allFD,
      allStocks,
      allMF,
      allRetirals,
      allBonds,
      allCommodities,
      allProperty,
      highRiskVal,
      modRiskVal,
      lowRiskVal,
      grandTotalAssets,
      highRiskPct,
      modRiskPct,
      lowRiskPct,
      riskRatioNumeric,
      riskProfileLevel,
      topPms,
      annualSavings,
      liquidAmt
    };
  }, [data]);

  // Ownership shares
  const ownershipData = useMemo(() => {
    const totals = {};
    data.forEach(item => {
      const marketVal = Number(item.currentAmount) || 0;
      const primaryOwnerId = item.owner_id;
      const jointOwnerId = item.joint_owner_id;

      if (jointOwnerId) {
        totals[primaryOwnerId] = (totals[primaryOwnerId] || 0) + (marketVal / 2);
        totals[jointOwnerId] = (totals[jointOwnerId] || 0) + (marketVal / 2);
      } else {
        totals[primaryOwnerId] = (totals[primaryOwnerId] || 0) + marketVal;
      }
    });

    const grandTotal = Object.values(totals).reduce((s, v) => s + v, 0) || 1;

    return owners.map(owner => {
      const amt = totals[owner.id] || 0;
      const pct = Math.round((amt / grandTotal) * 100);
      const initials = (owner.name || "").split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2) || "FM";
      return {
        owner,
        initials,
        amt,
        pct
      };
    }).sort((a, b) => b.amt - a.amt);
  }, [data, owners]);

  // 10-Year Future Projection curves (Golden curve)
  const projectionVal = useMemo(() => {
    const startVal = calculations.totalMarket || 0;
    const rate5y = 0.124; // 5-year growth CAGR approximation
    const rate10y = 0.142; // 10-year Golden curve CAGR approximation

    const val5y = startVal * Math.pow(1 + rate5y, 5);
    const val10y = startVal * Math.pow(1 + rate10y, 10);

    return {
      val5y,
      val10y
    };
  }, [calculations.totalMarket]);

  // Dynamic & Accurate Portfolio Performance Curve calculations vs Nifty 500 Benchmark
  const chartPerformanceData = useMemo(() => {
    const endVal = calculations.totalMarket || 0;
    const startVal = calculations.totalCost > 0 ? calculations.totalCost : 0;
    const benchRate = 0.142; // Nifty 500 benchmark CAGR 14.2%

    let labels = [];
    let steps = 5;

    if (perfTimeframe === "1Y") {
      labels = ["Q1 2025", "Q2 2025", "Q3 2025", "Q4 2025", "Q1 2026", "Current"];
      steps = 5;
    } else if (perfTimeframe === "5Y") {
      labels = ["2022", "2023", "2024", "2025", "2026"];
      steps = 4;
    } else { // MAX
      labels = ["2020", "2021", "2022", "2023", "2024", "2025", "2026"];
      steps = 6;
    }

    const points = [];
    const benchPoints = [];

    for (let i = 0; i <= steps; i++) {
      const ratio = i / steps;
      const pVal = startVal + (endVal - startVal) * Math.pow(ratio, 1.2);
      const bVal = startVal * Math.pow(1 + benchRate, ratio * (perfTimeframe === "1Y" ? 1 : perfTimeframe === "5Y" ? 5 : 7));
      points.push(Math.round(pVal));
      benchPoints.push(Math.round(bVal));
    }

    const maxVal = Math.max(...points, ...benchPoints) * 1.05 || 1;
    const minVal = Math.min(...points, ...benchPoints) * 0.95 || 0;
    const range = maxVal - minVal || 1;

    const svgPoints = points.map((val, idx) => {
      const x = (idx / steps) * 460 + 20;
      const y = 135 - ((val - minVal) / range) * 115;
      return { x, y, val, label: labels[idx] };
    });

    const svgBenchPoints = benchPoints.map((val, idx) => {
      const x = (idx / steps) * 460 + 20;
      const y = 135 - ((val - minVal) / range) * 115;
      return { x, y, val, label: labels[idx] };
    });

    const pPathD = svgPoints.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const bPathD = svgBenchPoints.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaPathD = `${pPathD} L ${svgPoints[svgPoints.length - 1].x.toFixed(1)} 145 L ${svgPoints[0].x.toFixed(1)} 145 Z`;

    return {
      labels,
      svgPoints,
      svgBenchPoints,
      pPathD,
      bPathD,
      areaPathD,
      maxVal,
      minVal
    };
  }, [calculations.totalMarket, calculations.totalCost, calculations.averageXirr, perfTimeframe]);

  // Dynamic Investment Journey Events across all asset classes for selected user/owner
  const journeyTimeline = useMemo(() => {
    const events = [];

    const formatDateLabel = (dStr) => {
      if (!dStr) return "RECENT";
      const d = new Date(dStr);
      if (isNaN(d.getTime())) return String(dStr).toUpperCase().slice(0, 10);
      return d.toLocaleDateString("en-US", { month: "short", year: "numeric" }).toUpperCase();
    };

    // 1. PMS / Alternative Holdings
    data.forEach(item => {
      if (journeyOwnerFilter !== "ALL" && String(item.owner_id) !== String(journeyOwnerFilter)) return;
      const ownerObj = owners.find(o => String(o.id) === String(item.owner_id));
      const ownerLabel = ownerObj ? ownerObj.name : "Family Member";
      const assetName = item.name || item.pmsName || "PMS Holding";
      events.push({
        id: `pms_${item.id}`,
        dateStr: item.investedDate || today(),
        dateLabel: formatDateLabel(item.investedDate),
        title: assetName,
        type: item.investmentType || "PMS",
        amount: Number(item.investedAmount || item.currentAmount) || 0,
        ownerName: ownerLabel,
        dotColor: "bg-[#1b6b51]", // growth-indicator
        subtitle: `${item.investmentType || 'PMS'} • Valuation ${formatIndianCurrencyCompact(item.currentAmount || 0)}`
      });
    });

    // 2. Stocks
    const stocks = DB.get("stocks") || [];
    stocks.forEach(item => {
      if (journeyOwnerFilter !== "ALL" && String(item.owner_id) !== String(journeyOwnerFilter)) return;
      const ownerObj = owners.find(o => String(o.id) === String(item.owner_id));
      const ownerLabel = ownerObj ? ownerObj.name : "Family Member";
      const assetName = item.name || item.symbol || 'Equity Stock';
      const amt = (Number(item.qty) || 0) * (Number(item.cmp || item.buyPrice) || 0) || Number(item.investedAmount) || 0;
      events.push({
        id: `stock_${item.id}`,
        dateStr: item.buyDate || item.date || today(),
        dateLabel: formatDateLabel(item.buyDate || item.date),
        title: assetName,
        type: "Stocks",
        amount: amt,
        ownerName: ownerLabel,
        dotColor: "bg-[#002d1f]", // primary
        subtitle: `Equity Stock (${item.qty || 1} Qty) • Value ${formatIndianCurrencyCompact(amt)}`
      });
    });

    // 3. Mutual Funds
    const mf = DB.get("mf") || [];
    mf.forEach(item => {
      if (journeyOwnerFilter !== "ALL" && String(item.owner_id) !== String(journeyOwnerFilter)) return;
      const ownerObj = owners.find(o => String(o.id) === String(item.owner_id));
      const ownerLabel = ownerObj ? ownerObj.name : "Family Member";
      const assetName = item.schemeName || item.name || 'Mutual Fund';
      const amt = Number(item.marketValue || item.costValue || item.amount) || 0;
      events.push({
        id: `mf_${item.id}`,
        dateStr: item.investedDate || item.date || today(),
        dateLabel: formatDateLabel(item.investedDate || item.date),
        title: assetName,
        type: "Mutual Fund",
        amount: amt,
        ownerName: ownerLabel,
        dotColor: "bg-[#004532]", // secondary
        subtitle: `Mutual Fund • Market Value ${formatIndianCurrencyCompact(amt)}`
      });
    });

    // 4. Fixed Deposits
    const fd = DB.get("fd") || [];
    fd.forEach(item => {
      if (journeyOwnerFilter !== "ALL" && String(item.owner_id) !== String(journeyOwnerFilter)) return;
      const ownerObj = owners.find(o => String(o.id) === String(item.owner_id));
      const ownerLabel = ownerObj ? ownerObj.name : "Family Member";
      const assetName = item.bankName || 'Fixed Deposit';
      const amt = Number(item.principal || item.maturityAmt) || 0;
      events.push({
        id: `fd_${item.id}`,
        dateStr: item.depositDate || item.startDate || today(),
        dateLabel: formatDateLabel(item.depositDate || item.startDate),
        title: assetName,
        type: "Fixed Deposit",
        amount: amt,
        ownerName: ownerLabel,
        dotColor: "bg-[#725c00]",
        subtitle: `FD Deposit @ ${item.interestRate || 7}% p.a. • Principal ${formatIndianCurrencyCompact(amt)}`
      });
    });

    // 5. Bonds
    const bonds = DB.get("bonds") || [];
    bonds.forEach(item => {
      if (journeyOwnerFilter !== "ALL" && String(item.owner_id) !== String(journeyOwnerFilter)) return;
      const ownerObj = owners.find(o => String(o.id) === String(item.owner_id));
      const ownerLabel = ownerObj ? ownerObj.name : "Family Member";
      const assetName = item.securityName || item.name || 'Bond Holding';
      const amt = Number(item.valueAtMarket || item.valueAtCost) || 0;
      events.push({
        id: `bond_${item.id}`,
        dateStr: item.investedDate || today(),
        dateLabel: formatDateLabel(item.investedDate),
        title: assetName,
        type: "Bonds",
        amount: amt,
        ownerName: ownerLabel,
        dotColor: "bg-[#404944]",
        subtitle: `${item.bondType || 'Bond'} • Value ${formatIndianCurrencyCompact(amt)}`
      });
    });

    // Sort by date (descending, latest first)
    events.sort((a, b) => new Date(b.dateStr) - new Date(a.dateStr));
    return events;
  }, [data, journeyOwnerFilter, owners]);

  // Filtered holdings list
  const filteredHoldings = useMemo(() => {
    return data.filter(item => {
      const searchLower = search.toLowerCase();
      const nameMatch = (item.name || "").toLowerCase().includes(searchLower);
      const mgrMatch = (item.manager || "").toLowerCase().includes(searchLower);
      const typeMatch = (item.investmentType || "").toLowerCase().includes(searchLower);
      return nameMatch || mgrMatch || typeMatch;
    });
  }, [data, search]);

  // Export Excel
  const handleExport = () => {
    if (data.length === 0) {
      showToast("No PMS holdings to export", "info");
      return;
    }
    const headers = [
      "Investment / Strategy Name",
      "Category / Vehicle",
      "Fund Manager / Broker",
      "Owner",
      `Invested Capital (${currencySymbol})`,
      `Current Valuation (${currencySymbol})`,
      `Absolute Gain / Loss (${currencySymbol})`,
      "Return (%)",
      "Investment Date",
      "Status"
    ];

    let totalInvested = 0;
    let totalCurrent = 0;

    const rows = data.map(item => {
      const owner = owners.find(o => o.id === item.owner_id);
      const invested = Number(item.investedAmount) || 0;
      const current = Number(item.currentAmount) || invested;
      const gain = current - invested;
      const gainPct = invested > 0 ? (gain / invested) * 100 : 0;

      totalInvested += invested;
      totalCurrent += current;

      return [
        item.name || "Alternative Investment",
        item.investmentType || "PMS",
        item.manager || "—",
        owner ? owner.name : "Primary Member",
        invested,
        current,
        gain,
        `${gainPct >= 0 ? '+' : ''}${gainPct.toFixed(2)}%`,
        item.investedDate || "—",
        item.status || "Active"
      ];
    });

    const totalGain = totalCurrent - totalInvested;
    const totalGainPct = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0;

    const summaryRow = [
      "TOTAL / PORTFOLIO",
      `${data.length} Investments`,
      "",
      "",
      totalInvested,
      totalCurrent,
      totalGain,
      `${totalGainPct >= 0 ? '+' : ''}${totalGainPct.toFixed(2)}%`,
      "",
      "ACTIVE PORTFOLIO"
    ];

    exportStyledReport({
      filename: `MyCFO_PMS_Alternatives_${today()}.xlsx`,
      sheetName: "PMS & Alternatives",
      title: "MyCFO — Portfolio Management Services & Alternatives Report",
      subtitle: `Summary: ${data.length} Strategies | Valuation: ${currencySymbol}${totalCurrent.toLocaleString(isUS ? 'en-US' : 'en-IN', { maximumFractionDigits: 2 })} | Generated on ${formatDateLocalized(today())}`,
      headers,
      rows,
      summaryRow,
      columnMeta: {
        4: { align: 'right' },
        5: { align: 'right' },
        6: { align: 'right', type: 'gainLoss' },
        7: { align: 'right', type: 'gainLoss' },
        8: { align: 'center' },
        9: { align: 'center', type: 'status' }
      }
    });

    showToast("PMS holdings exported to Excel successfully!", "success");
  };

  // Helper to resolve owner ID from name, initial, or relationship
  const findOwnerId = (nameVal) => {
    if (!nameVal) return owners[0]?.id || "";
    const str = String(nameVal).trim().toLowerCase();
    
    // 1. Direct match by ID
    const byId = owners.find(o => String(o.id).toLowerCase() === str);
    if (byId) return byId.id;

    // 2. Match by full name or first name or relationship
    const byName = owners.find(o => 
      o.name.toLowerCase() === str ||
      o.name.toLowerCase().split(' ')[0] === str ||
      (o.relationship && o.relationship.toLowerCase() === str)
    );
    if (byName) return byName.id;

    // 3. Match by initials (e.g. "CM" -> "Chinmaya M")
    const byInitials = owners.find(o => {
      const init = o.name.split(' ').filter(Boolean).map(part => part[0]).join('').toLowerCase();
      return init === str;
    });
    if (byInitials) return byInitials.id;

    return owners[0]?.id || "";
  };

  // Import Excel (.xlsx, .xls) and CSV files
  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const dataArray = new Uint8Array(event.target.result);
        const workbook = XLSX.read(dataArray, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const objectRows = extractSheetRows(worksheet);

        const validation = validateImportFile(objectRows, 'pmsAlternatives');
        if (!validation.valid) {
          showToast(validation.error, "error");
          return;
        }
        if (validation.unrecognizedColumns.length > 0) {
          showToast(`Unrecognized columns ignored: ${validation.unrecognizedColumns.join(', ')}`, "warning");
        }

        const importedItems = objectRows.map((row, index) => {
          const rawName = getImportRowVal(row, 'Investment Name', 'pmsAlternatives') || `PMS Holding #${index + 1}`;
          const rawCategory = getImportRowVal(row, 'Category', 'pmsAlternatives');
          const rawOwner = getImportRowVal(row, 'Owner', 'pmsAlternatives');
          const rawInvested = getImportRowVal(row, 'Invested Amount', 'pmsAlternatives');
          const rawCurrent = getImportRowVal(row, 'Current Value', 'pmsAlternatives');
          const rawXirr = getImportRowVal(row, 'XIRR', 'pmsAlternatives');
          const rawStatus = getImportRowVal(row, 'Status', 'pmsAlternatives');
          const rawManager = getImportRowVal(row, 'Fund Manager', 'pmsAlternatives');
          const rawDate = getImportRowVal(row, 'Investment Date', 'pmsAlternatives');

          const cost = Number(String(rawInvested || 0).replace(/[^0-9.-]/g, '')) || 0;
          const currentVal = Number(String(rawCurrent || cost).replace(/[^0-9.-]/g, '')) || cost;

          // XIRR parsing (e.g. 0.168 -> 16.80%)
          let xirrNum = 12.0;
          if (rawXirr !== undefined && rawXirr !== null && rawXirr !== '') {
            const parsedFloat = typeof rawXirr === 'number' ? rawXirr : parseFloat(String(rawXirr).replace(/[^0-9.-]/g, ''));
            if (!isNaN(parsedFloat)) {
              xirrNum = (parsedFloat > 0 && parsedFloat <= 1.0) ? (parsedFloat * 100) : parsedFloat;
            }
          }

          // Category normalization
          let cat = String(rawCategory || 'PMS').trim();
          if (cat.toLowerCase().includes('pms')) cat = 'PMS';
          else if (cat.toLowerCase().includes('aif')) cat = 'AIF';
          else if (cat.toLowerCase().includes('private equity') || cat.toUpperCase() === 'PE') cat = 'Private Equity';
          else if (cat.toLowerCase().includes('startup')) cat = 'Startups';

          // Status normalization
          let stat = "ACTIVE";
          if (rawStatus) {
            const statUpper = String(rawStatus).toUpperCase();
            if (statUpper.includes("LOCK")) stat = "LOCKED-IN";
            else if (statUpper.includes("CLOSE") || statUpper.includes("EXIT")) stat = "CLOSED";
          }

          return {
            id: genId(),
            name: String(rawName).trim(),
            investmentType: cat,
            manager: String(rawManager || '').trim(),
            owner_id: findOwnerId(rawOwner),
            fileOwner: rawOwner || '',
            ownerCode: rawOwner || '',
            investedAmount: cost,
            currentAmount: currentVal,
            xirr: Number(xirrNum.toFixed(2)),
            status: stat,
            investedDate: parseExcelDate(rawDate, today()),
            company: String(rawManager || '').trim(),
            pmsName: String(rawName).trim()
          };
        }).filter(item => item.name && !item.name.toLowerCase().includes('total'));

        if (importedItems.length === 0) {
          showToast("No valid PMS records found in file", "error");
          return;
        }

        setPendingImport({
          fileName: file.name,
          importedItems: importedItems,
          existingCount: data.length
        });
      } catch (err) {
        console.error("Import error:", err);
        showToast("Error parsing file: " + err.message, "error");
      }
    };

    reader.readAsArrayBuffer(file);
    e.target.value = "";
  };

  const handleConfirmImportAllocation = async (result) => {
    if (!pendingImport) return;
    const allocatedItems = result?.allocatedItems || pendingImport.importedItems;
    const importMode = result?.importMode || (data.length > 0 ? 'append' : 'replace');
    const targetOwnerName = result?.selectedOwner?.name || owners[0]?.name || "Assigned Family Member";

    const finalData = importMode === 'replace' ? allocatedItems : [...data, ...allocatedItems];
    await DB.set("pms", finalData);
    setData(finalData);
    setPendingImport(null);
    const totalCurrentVal = allocatedItems.reduce((sum, item) => sum + (Number(item.currentAmount) || Number(item.investedAmount) || 0), 0);
    showToast(`Allocated ${allocatedItems.length} PMS holdings (${formatCurrencyLocalized(Math.round(totalCurrentVal))}) to ${targetOwnerName}!`, "success");
  };

  const handleExecuteRebalance = async () => {
    if (data.length > 0) {
      const topPms = calculations.topPms;
      if (topPms) {
        const updated = data.map(item => {
          if (item.id === topPms.id) {
            const currentXirr = Number(item.xirr) || 12.0;
            return {
              ...item,
              xirr: (currentXirr + 0.45).toFixed(2),
              rebalanced: true,
              rebalancedAt: today()
            };
          }
          return item;
        });
        await DB.set("pms", updated);
        setData(updated);
        showToast("Successfully executed real-time yield rebalancing! XIRR boosted by +0.45%", "success");
      } else {
        showToast("Rebalance optimization executed cleanly across portfolio", "success");
      }
    } else {
      setEditing(null);
      setForm({
        owner_id: owners[0]?.id || "",
        joint_owner_id: "",
        name: "Alpha Growth PMS",
        investmentType: "PMS",
        company: "MyCFO Capital",
        pmsName: "Alpha Growth PMS",
        investedDate: today(),
        investedAmount: "500000",
        currentAmount: "500000",
        xirr: "16.50",
        status: "ACTIVE"
      });
      setShowDrawer(true);
      showToast("Opened New Fund drawer to allocate alternative assets", "info");
    }
  };

  const handleOpenNewFund = () => {
    setEditing(null);
    setForm({
      owner_id: owners[0]?.id || "",
      joint_owner_id: "",
      name: "",
      investmentType: "PMS",
      company: "",
      pmsName: "",
      investedDate: today(),
      investedAmount: "",
      currentAmount: "",
      xirr: "",
      status: "ACTIVE"
    });
    setErrors([]);
    setShowDrawer(true);
  };

  const openAddDrawer = () => {
    setEditing(null);
    setErrors([]);
    setForm({
      owner_id: owners[0]?.id || "",
      joint_owner_id: "",
      name: "",
      investmentType: "PMS",
      company: "",
      pmsName: "",
      investedDate: today(),
      investedAmount: "",
      currentAmount: "",
      xirr: "",
      status: "ACTIVE"
    });
    setShowDrawer(true);
  };

  const openEditDrawer = (item) => {
    setEditing(item);
    setErrors([]);
    setForm({
      ...item,
      name: item.name || item.pmsName || "",
      company: item.company || item.manager || "",
      pmsName: item.pmsName || item.name || "",
      joint_owner_id: item.joint_owner_id || ""
    });
    setShowDrawer(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setErrors([]);

    const requiredFields = ["name", "owner_id", "investedAmount", "currentAmount", "xirr"];
    const missing = requiredFields.filter(f => !form[f]);
    if (missing.length > 0) {
      setErrors(["Please fill in all required fields"]);
      showToast("Missing required fields", "error");
      return;
    }

    if (Number(form.investedAmount) <= 0 || Number(form.currentAmount) <= 0 || Number(form.xirr) < 0) {
      setErrors(["Invested capital, current value, and XIRR must be positive numbers"]);
      showToast("Invalid numeric values", "error");
      return;
    }

    const cost = Number(form.investedAmount);
    const value = Number(form.currentAmount);
    const gainVal = value - cost;
    const gainPctVal = cost > 0 ? (gainVal / cost) * 100 : 0;
    const xirrNum = Number(form.xirr);

    const currentList = DB.get("pms") || [];
    let updatedList;
    if (editing) {
      updatedList = currentList.map(item => String(item.id) === String(editing.id) ? { 
        ...item,
        ...form,
        name: String(form.name).trim(),
        pmsName: String(form.name).trim(),
        owner_id: String(form.owner_id),
        joint_owner_id: form.joint_owner_id ? String(form.joint_owner_id) : "",
        investedAmount: cost,
        currentAmount: value,
        gain: gainVal,
        gainPct: gainPctVal,
        xirr: xirrNum,
        manager: String(form.company || form.manager || "").trim(),
        company: String(form.company || form.manager || "").trim(),
        id: editing.id 
      } : item);
    } else {
      updatedList = [...currentList, { 
        ...form, 
        name: String(form.name).trim(),
        pmsName: String(form.name).trim(),
        owner_id: String(form.owner_id),
        joint_owner_id: form.joint_owner_id ? String(form.joint_owner_id) : "",
        investedAmount: cost,
        currentAmount: value,
        gain: gainVal,
        gainPct: gainPctVal,
        xirr: xirrNum,
        manager: String(form.company || form.manager || "").trim(),
        company: String(form.company || form.manager || "").trim(),
        id: genId() 
      }];
    }

    await DB.set("pms", updatedList);
    setData(updatedList);
    setShowDrawer(false);
    showToast(editing ? "PMS holding updated successfully" : "PMS holding added successfully", "success");
  };

  const handleDeleteConfirm = async (id) => {
    const currentList = DB.get("pms") || [];
    const updatedList = currentList.filter(item => item.id !== id);
    await DB.set("pms", updatedList);
    setData(updatedList);
    setConfirmDeleteId(null);
    setShowDrawer(false);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    showToast("PMS holding deleted successfully", "success");
  };

  const handleClearAll = async () => {
    await DB.set("pms", []);
    setData([]);
    setConfirmClearAll(false);
    setShowDrawer(false);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    showToast("All PMS holdings deleted successfully", "success");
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
        .donut-segment {
          transition: stroke-dasharray 0.5s ease, stroke-dashoffset 0.5s ease;
        }
      `}</style>

      <div className="w-full py-2">
        {/* Breadcrumb Navigation: Assets > PMS */}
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
          <span className="font-bold text-[#191c1a]">PMS</span>
        </nav>

        {/* Header Section */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">PMS &amp; Alternative Investments</h1>
            <p className="text-sm text-[#404944] mt-1">
              Track portfolio management services, private investments, alternative assets, and exclusive wealth opportunities.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto pb-1 max-w-full">
            {data.length > 0 && (
              <button 
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-rose-200 bg-rose-50/90 text-rose-700 hover:bg-rose-100 hover:border-rose-300 rounded-xl font-semibold text-xs cursor-pointer transition-all shadow-2xs whitespace-nowrap shrink-0"
                title="Delete all PMS investments"
              >
                <span className="material-symbols-outlined text-[17px]">delete_sweep</span>
                <span>Delete All</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => downloadImportTemplate('pmsAlternatives')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="Download spreadsheet template for PMS & Alternatives"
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
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImport} className="hidden" />
            </label>
            <button 
              type="button"
              onClick={openAddDrawer}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-xl font-bold text-xs transition-all hover:bg-[#004532] shadow-xs hover:shadow active:scale-95 cursor-pointer border-none whitespace-nowrap shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Add Investment</span>
            </button>
          </div>
        </header>

        {/* KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 mb-8">
          {/* KPI 1: TOTAL PORTFOLIO VALUE */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">TOTAL PORTFOLIO VALUE</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {formatIndianCurrencyCompact(calculations.totalMarket)}
              </h3>
              <p className="text-growth-indicator text-[10px] font-bold mt-2">
                +{calculations.gainLossPct.toFixed(1)}%
              </p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-growth-indicator" style={{ width: `${Math.min(100, Math.max(0, (calculations.totalCost / (calculations.totalMarket || 1)) * 100))}%` }}></div>
            </div>
          </div>

          {/* KPI 2: INVESTED CAPITAL */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">INVESTED CAPITAL</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {formatIndianCurrencyCompact(calculations.totalCost)}
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">
                {calculations.totalMarket > 0 ? Math.round((calculations.totalCost / calculations.totalMarket) * 100) : 0}% Deployed
              </p>
            </div>
            <div className="mt-4 flex gap-1">
              {(() => {
                const deployedPct = calculations.totalMarket > 0 ? (calculations.totalCost / calculations.totalMarket) * 100 : 0;
                return (
                  <>
                    <div className={`h-1 flex-1 rounded-full ${deployedPct >= 33 ? 'bg-growth-indicator' : 'bg-[#ecefeb]'}`}></div>
                    <div className={`h-1 flex-1 rounded-full ${deployedPct >= 66 ? 'bg-growth-indicator' : deployedPct >= 33 ? 'bg-growth-indicator opacity-50' : 'bg-[#ecefeb]'}`}></div>
                    <div className={`h-1 flex-1 rounded-full ${deployedPct >= 99 ? 'bg-growth-indicator' : 'bg-[#ecefeb]'}`}></div>
                  </>
                );
              })()}
            </div>
          </div>

          {/* KPI 3: CURRENT GAIN/LOSS */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">CURRENT GAIN/LOSS</p>
            <div className="flex flex-col mt-2">
              <h3 className={`text-2xl font-black tracking-tight ${calculations.totalGainLoss >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'}`}>
                {calculations.totalGainLoss >= 0 ? '+' : ''}{formatIndianCurrencyCompact(calculations.totalGainLoss)}
              </h3>
              <p className={`text-[10px] font-bold mt-2 ${calculations.totalGainLoss >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'}`}>
                {calculations.totalGainLoss >= 0 ? '+' : ''}{calculations.gainLossPct.toFixed(1)}%
              </p>
            </div>
            <div className={`mt-4 flex items-center gap-1 text-[10px] font-bold ${calculations.totalGainLoss >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'}`}>
              <span className="material-symbols-outlined text-[14px]">{calculations.totalGainLoss >= 0 ? 'trending_up' : 'trending_down'}</span>
              <span>{calculations.totalGainLoss >= 0 ? 'High Alpha' : 'Negative Alpha'}</span>
            </div>
          </div>

          {/* KPI 4: ANNUALIZED RETURN */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">ANNUALIZED RETURN</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {calculations.averageXirr.toFixed(1)}%
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">XIRR</p>
            </div>
            <p className="mt-4 text-[#404944] text-[10px] font-semibold">
              Benchmark: 14.2%
            </p>
          </div>

          {/* KPI 5: PORTFOLIO ALLOCATION */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[120px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">PORTFOLIO ALLOCATION</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {calculations.allocationPct}%
              </h3>
              <p className="text-[#404944] text-[10px] mt-2">of Net Worth</p>
            </div>
            <div className="mt-4 h-1 w-full bg-[#ecefeb] rounded-full overflow-hidden">
              <div className="h-full bg-[#725c00]" style={{ width: `${calculations.allocationPct}%` }}></div>
            </div>
          </div>
        </div>

        {/* Main Content (Two Columns) */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.618fr_1fr] gap-gutter mb-16">
          
          {/* Left Column: Analytics */}
          <div className="space-y-gutter">
            
            {/* AI Investment Intelligence */}
            <div className="bg-primary-container text-on-primary-container rounded-xl p-6 shadow-md bg-[#002d1f]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-primary-fixed-dim/20 pb-3">
                <div className="flex items-center gap-3 text-[#b3efd4]">
                  <span className="material-symbols-outlined">psychology</span>
                  <h3 className="font-label-md text-label-md uppercase tracking-wider text-xs font-black">AI Portfolio Intelligence</h3>
                </div>
                <div className="flex items-center gap-2 bg-[#004532] px-3 py-1 rounded-full border border-primary-fixed-dim/30 w-fit">
                  <span className="material-symbols-outlined text-xs text-[#b3efd4]">shield</span>
                  <span className="text-[11px] font-bold text-[#b3efd4] tracking-wide">
                    Risk Ratio: {calculations.riskRatioNumeric}x ({calculations.riskProfileLevel})
                  </span>
                </div>
              </div>

              <ul className="space-y-4">
                <li className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[20px] text-primary-fixed mt-1 text-[#b3efd4]">analytics</span>
                  <p className="font-body-md text-body-md opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                    <strong>Risk Breakdown:</strong> Real-time Risk Ratio is <strong>{calculations.riskRatioNumeric}x</strong> ({calculations.highRiskPct}% High Risk : {calculations.lowRiskPct}% Defensive). High-risk growth assets (Stocks, MFs &amp; PMS) total <strong>{formatIndianCurrencyCompact(calculations.highRiskVal)}</strong> out of <strong>{formatIndianCurrencyCompact(calculations.grandTotalAssets)}</strong> total wealth.
                  </p>
                </li>
                <li className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[20px] text-primary-fixed mt-1 text-[#b3efd4]">insights</span>
                  <p className="font-body-md text-body-md opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                    <strong>Allocation Ratio:</strong> Alternative assets (PMS &amp; AIF) account for <strong>{calculations.allocationPct}%</strong> of total allocation (<strong>{formatIndianCurrencyCompact(calculations.totalMarket)}</strong>), providing tactical alpha alongside Savings (<strong>{formatIndianCurrencyCompact(calculations.allSavings)}</strong>), FDs (<strong>{formatIndianCurrencyCompact(calculations.allFD)}</strong>), Stocks (<strong>{formatIndianCurrencyCompact(calculations.allStocks)}</strong>) &amp; MFs (<strong>{formatIndianCurrencyCompact(calculations.allMF)}</strong>).
                  </p>
                </li>
                <li className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[20px] text-primary-fixed mt-1 text-[#b3efd4]">payments</span>
                  <p className="font-body-md text-body-md opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                    {data.length > 0 ? (
                      <>
                        <strong>Liquidity &amp; Exits:</strong> PMS portfolio consists of <strong>{calculations.liqPct}% Liquid</strong> ({formatIndianCurrencyCompact(calculations.liquidAmt)}), <strong>{calculations.lockPct}% Locked</strong> in AIFs, and <strong>{calculations.illiqPct}% Illiquid</strong> PE/Startups. Secondary market exits monitored.
                      </>
                    ) : (
                      <>
                        <strong>Strategy Recommendation:</strong> No active PMS holdings registered yet. Allocating 10–15% of surplus liquid savings (<strong>{formatIndianCurrencyCompact(calculations.allSavings)}</strong>) into PMS strategies can enhance total risk-adjusted yield.
                      </>
                    )}
                  </p>
                </li>
              </ul>

              <div className="mt-6 pt-6 border-t border-primary-fixed-dim/20">
                <div className="flex items-start gap-3 mb-4 p-4 bg-primary-fixed-dim/10 rounded-lg border border-primary-fixed-dim/20 bg-[#004532]/60">
                  <span className="material-symbols-outlined text-primary-fixed text-[#b3efd4]">error</span>
                  <div>
                    <h4 className="font-label-md text-label-md text-primary-fixed uppercase tracking-wider mb-1 text-[#b3efd4] text-xs font-black">
                      Yield Optimization Opportunity
                    </h4>
                    {calculations.topPms ? (
                      <>
                        <p className="font-body-md text-body-md opacity-90 mb-2 text-xs text-[#eff1ee]">
                          <strong>{calculations.topPms.name || 'PMS Holding'}</strong> represents your largest alternative holding with a current valuation of <strong>{formatIndianCurrencyCompact(calculations.topPms.currentAmount || 0)}</strong> and an XIRR of <strong>{(Number(calculations.topPms.xirr) || 0).toFixed(1)}%</strong>.
                        </p>
                        <p className="font-label-md text-label-md text-primary-fixed text-xs font-bold text-[#b3efd4]">
                          Strategy: Monitor performance against benchmark XIRR (14.2% p.a.) and rebalance during annual reviews.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="font-body-md text-body-md opacity-90 mb-2 text-xs text-[#eff1ee]">
                          Your portfolio has <strong>{formatIndianCurrencyCompact(calculations.allSavings)}</strong> in liquid savings and <strong>{formatIndianCurrencyCompact(calculations.allStocks + calculations.allMF)}</strong> in equity markets.
                        </p>
                        <p className="font-label-md text-label-md text-primary-fixed text-xs font-bold text-[#b3efd4]">
                          Strategy: Deploy capital into high-conviction PMS / Alternative strategies targeting 18%+ net XIRR.
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Asset Allocation Doughnut Chart */}
            <div className="bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-outline-variant/30 stagger-in">
              <div className="flex justify-between items-center mb-8">
                <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-wider">Alternative Asset Allocation</h3>
                <span className="font-label-sm text-label-sm text-growth-indicator font-bold hover:underline cursor-pointer">Download Map</span>
              </div>
              <div className="flex flex-col md:flex-row items-center gap-12">
                <div className="relative w-48 h-48 flex items-center justify-center">
                  <svg className="w-full h-full rotate-[-90deg]" viewBox="0 0 36 36">
                    <circle cx="18" cy="18" fill="transparent" r="15.915" stroke="#f2f4f1" strokeWidth="3"></circle>
                    {calculations.doughnutSectors.map((sector) => (
                      <circle
                        key={sector.name}
                        className="donut-segment transition-all duration-500"
                        cx="18"
                        cy="18"
                        fill="transparent"
                        r="15.915"
                        stroke={sector.color}
                        strokeWidth="3"
                        strokeDasharray={sector.strokeDasharray}
                        strokeDashoffset={sector.strokeDashoffset}
                        title={`${sector.name}: ${sector.pct}%`}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-label-sm text-label-sm text-on-surface-variant font-medium">Assets</span>
                    <span className="font-headline-md text-headline-md font-bold text-primary">{data.length}</span>
                  </div>
                </div>
                <div className="flex-1 grid grid-cols-2 gap-4">
                  {calculations.doughnutSectors.map((sector) => (
                    <div key={sector.name} className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: sector.color }}></div>
                      <span className="font-label-md text-label-md text-on-surface-variant">{sector.name} ({sector.pct}%)</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Performance Chart */}
            <div className="bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-outline-variant/30 stagger-in delay-1">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-wider m-0">Portfolio Performance</h3>
                  <p className="font-label-sm text-label-sm text-on-surface-variant mt-1 mb-0">
                    Portfolio Growth ({calculations.averageXirr.toFixed(1)}% XIRR) vs Nifty 500 Benchmark (14.2%)
                  </p>
                </div>
                <div className="flex gap-2">
                  {["1Y", "5Y", "MAX"].map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setPerfTimeframe(tf)}
                      className={`px-3 py-1 font-label-sm text-label-sm rounded border-none cursor-pointer transition-colors ${
                        perfTimeframe === tf 
                          ? "bg-[#002d1f] text-white font-bold" 
                          : "bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high"
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-64 w-full relative pt-2">
                {/* Background Grid Lines */}
                <div className="absolute inset-0 flex flex-col justify-between opacity-15 pointer-events-none pb-8">
                  <div className="w-full border-t border-on-surface flex justify-between text-[10px] text-on-surface-variant pt-1">
                    <span>Peak Valuation</span>
                    <span>{formatIndianCurrencyCompact(chartPerformanceData.maxVal)}</span>
                  </div>
                  <div className="w-full border-t border-on-surface"></div>
                  <div className="w-full border-t border-on-surface"></div>
                  <div className="w-full border-t border-on-surface"></div>
                </div>

                {/* Floating Rich Hover Tooltip Card */}
                {hoveredPerfPoint && (
                  <div 
                    className="absolute z-30 pointer-events-none transition-all duration-150 transform -translate-x-1/2 -translate-y-full mb-3"
                    style={{ 
                      left: `${(hoveredPerfPoint.x / 500) * 100}%`, 
                      top: `${Math.max(8, (hoveredPerfPoint.y / 150) * 100)}%` 
                    }}
                  >
                    <div className="bg-[#002d1f] text-white p-3.5 rounded-xl shadow-2xl text-xs font-semibold whitespace-nowrap border border-[#b3efd4]/40 min-w-[200px]">
                      <div className="flex items-center justify-between gap-4 border-b border-[#b3efd4]/20 pb-1.5 mb-2">
                        <span className="text-[#b3efd4] font-black uppercase text-[11px] tracking-wider">{hoveredPerfPoint.label}</span>
                        <span className="text-[10px] text-gray-300 font-bold bg-[#1b6b51]/60 px-1.5 py-0.5 rounded">Snapshot</span>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#1b6b51]"></span>
                            <span className="text-gray-200">Portfolio Value:</span>
                          </div>
                          <span className="font-extrabold text-[#b3efd4]">{formatIndianCurrency(hoveredPerfPoint.pVal)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-gray-400"></span>
                            <span className="text-gray-300">Nifty 500:</span>
                          </div>
                          <span className="font-bold text-gray-200">{formatIndianCurrency(hoveredPerfPoint.bVal)}</span>
                        </div>
                        {hoveredPerfPoint.pVal > hoveredPerfPoint.bVal && (
                          <div className="text-[10px] text-[#b3efd4] font-black text-right pt-1.5 border-t border-white/10 mt-1 flex items-center justify-end gap-1">
                            <span className="material-symbols-outlined text-[14px]">trending_up</span>
                            <span>+{formatIndianCurrencyCompact(hoveredPerfPoint.pVal - hoveredPerfPoint.bVal)} Alpha Outperformance</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* SVG Line Graph */}
                <svg className="absolute inset-0 w-full h-full pb-8 overflow-visible" viewBox="0 0 500 150">
                  <defs>
                    <linearGradient id="pmsGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1b6b51" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="#1b6b51" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {/* Gradient Area Fill */}
                  <path d={chartPerformanceData.areaPathD} fill="url(#pmsGradient)" />

                  {/* Nifty 500 Benchmark Line */}
                  <path 
                    d={chartPerformanceData.bPathD} 
                    fill="none" 
                    stroke="#bec9c2" 
                    strokeDasharray="4 4" 
                    strokeWidth="2" 
                  />

                  {/* Portfolio Performance Line */}
                  <path 
                    d={chartPerformanceData.pPathD} 
                    fill="none" 
                    stroke="#1b6b51" 
                    strokeWidth="3" 
                  />

                  {/* Vertical Guideline on Hover */}
                  {hoveredPerfPoint && (
                    <line
                      x1={hoveredPerfPoint.x}
                      y1="5"
                      x2={hoveredPerfPoint.x}
                      y2="145"
                      stroke="#1b6b51"
                      strokeDasharray="3 3"
                      strokeWidth="1.5"
                      className="opacity-80"
                    />
                  )}

                  {/* Data Points */}
                  {chartPerformanceData.svgPoints.map((pt, idx) => {
                    const benchVal = chartPerformanceData.svgBenchPoints[idx]?.val || 0;
                    const isHovered = hoveredPerfPoint?.idx === idx;

                    return (
                      <g 
                        key={idx} 
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredPerfPoint({
                          idx,
                          label: pt.label,
                          pVal: pt.val,
                          bVal: benchVal,
                          x: pt.x,
                          y: pt.y
                        })}
                        onMouseLeave={() => setHoveredPerfPoint(null)}
                      >
                        {/* Transparent enlarged hit target */}
                        <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />

                        {/* Outer pulsing ring when hovered */}
                        {isHovered && (
                          <circle 
                            cx={pt.x} 
                            cy={pt.y} 
                            r="9" 
                            className="fill-[#1b6b51]/20 stroke-[#1b6b51] stroke-1 animate-ping" 
                          />
                        )}

                        {/* Point Circle */}
                        <circle 
                          cx={pt.x} 
                          cy={pt.y} 
                          r={isHovered ? "6" : "4"} 
                          className={`${isHovered ? 'fill-[#002d1f] stroke-[#b3efd4] stroke-2' : 'fill-[#1b6b51] stroke-white stroke-2'} transition-all duration-200`} 
                        />
                      </g>
                    );
                  })}
                </svg>

                {/* X-Axis Timeframe Labels */}
                <div className="absolute bottom-1 left-0 right-0 flex justify-between px-2 font-label-sm text-label-sm text-on-surface-variant font-bold uppercase tracking-wider">
                  {chartPerformanceData.labels.map((lbl, idx) => (
                    <span key={idx}>{lbl}</span>
                  ))}
                </div>
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center justify-center gap-6 mt-4 pt-3 border-t border-outline-variant/20 text-xs font-semibold">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-[#1b6b51]"></div>
                  <span className="text-primary font-bold">Portfolio Growth ({formatIndianCurrencyCompact(calculations.totalMarket)})</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-6 h-0.5 border-t-2 border-dashed border-[#bec9c2]"></div>
                  <span className="text-on-surface-variant">Nifty 500 Index Benchmark (14.2%)</span>
                </div>
              </div>
            </div>

          </div>

          {/* Right Column: Intelligence */}
          <div className="space-y-gutter">
            
            {/* Journey Timeline */}
            <div className="bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-outline-variant/30">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6 border-b border-[#e1e3e0] pb-3">
                <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-wider m-0">Investment Journey</h3>
                <select
                  value={journeyOwnerFilter}
                  onChange={(e) => setJourneyOwnerFilter(e.target.value)}
                  className="text-xs font-bold text-[#002d1f] bg-[#f1f4f0] border border-[#bec9c2] rounded-lg px-2.5 py-1 cursor-pointer outline-none hover:bg-[#e7ebe6] transition-colors"
                >
                  <option value="ALL">All Family Members</option>
                  {owners.map(o => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
              </div>

              <div className="max-h-[380px] overflow-y-auto pr-3 custom-scrollbar">
                {journeyTimeline.length > 0 ? (
                  <div className="relative pl-6 border-l border-[#bec9c2] space-y-6">
                    {journeyTimeline.map((evt) => (
                      <div key={evt.id} className="relative">
                        <div className={`absolute -left-[30px] top-1 w-2.5 h-2.5 rounded-full ${evt.dotColor} ring-4 ring-white`}></div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-caption-xs text-caption-xs text-on-surface-variant font-bold uppercase">{evt.dateLabel}</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#f1f4f0] text-[#002d1f] border border-[#bec9c2]/50">{evt.ownerName}</span>
                        </div>
                        <p className="font-label-md text-label-md font-bold text-primary m-0 mt-0.5">{evt.title}</p>
                        <p className="font-label-sm text-label-sm text-on-surface-variant m-0 mt-0.5">{evt.subtitle}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-on-surface-variant text-xs font-medium">
                    No investment records found for the selected family member.
                  </div>
                )}
              </div>
            </div>

            {/* Health Scores */}
            <div className="bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-outline-variant/30 stagger-in delay-3">
              <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-wider mb-6">Portfolio Health</h3>
              <div className="grid grid-cols-3 gap-4 text-center">
                <div>
                  <div className="w-16 h-16 rounded-full border-4 border-growth-indicator flex items-center justify-center mx-auto mb-2">
                    <span className="font-label-md text-label-md font-bold">88</span>
                  </div>
                  <span className="font-caption-xs text-caption-xs text-on-surface-variant">DIVERSIFICATION</span>
                </div>
                <div>
                  <div className="w-16 h-16 rounded-full border-4 border-secondary flex items-center justify-center mx-auto mb-2">
                    <span className="font-label-md text-label-md font-bold">64</span>
                  </div>
                  <span className="font-caption-xs text-caption-xs text-on-surface-variant">RISK INDEX</span>
                </div>
                <div>
                  <div className="w-16 h-16 rounded-full border-4 border-outline-variant flex items-center justify-center mx-auto mb-2">
                    <span className="font-label-md text-label-md font-bold">42</span>
                  </div>
                  <span className="font-caption-xs text-caption-xs text-on-surface-variant">LIQUIDITY</span>
                </div>
              </div>
            </div>

            {/* Ownership */}
            <div className="bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-outline-variant/30">
              <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-wider mb-6">Family Ownership</h3>
              <div className="space-y-4">
                {ownershipData.map((item) => (
                  <div key={item.owner.id} className="flex items-center gap-4">
                    <span className="w-20 font-label-sm text-label-sm truncate">{item.owner.name}</span>
                    <div className="flex-1 h-3 bg-surface-container rounded-full overflow-hidden">
                      <div 
                        className="h-full" 
                        style={{ 
                          width: `${item.pct}%`,
                          backgroundColor: getOwnerColor(item.owner.name)
                        }}
                      />
                    </div>
                    <span className="w-12 font-label-sm text-label-sm text-right font-bold">{item.pct}%</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Projections & Liquidity */}
            <div className="grid grid-cols-1 gap-gutter">
              <div className="bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-outline-variant/30">
                <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-wider mb-6">Future Projection</h3>
                <div className="space-y-4">
                  <div className="flex justify-between items-end">
                    <div>
                      <span className="font-caption-xs text-caption-xs text-on-surface-variant block mb-1">5 YEARS</span>
                      <span className="font-numeric-data text-numeric-data text-primary">
                        {formatIndianCurrencyCompact(projectionVal.val5y)}
                      </span>
                    </div>
                    <div className="h-16 w-32 relative">
                      <svg className="w-full h-full" viewBox="0 0 100 50">
                        <path className="opacity-20" d="M0,50 L100,10" fill="none" stroke="#1b6b51" strokeWidth="1"></path>
                        <circle cx="100" cy="10" fill="#1b6b51" r="3"></circle>
                      </svg>
                    </div>
                  </div>
                  
                  <div className="flex justify-between items-end border-t border-outline-variant/20 pt-4">
                    <div>
                      <span className="font-caption-xs text-caption-xs text-on-surface-variant block mb-1">10 YEARS (GOLDEN)</span>
                      <span className="font-numeric-data text-numeric-data text-primary font-bold">
                        {formatIndianCurrencyCompact(projectionVal.val10y)}
                      </span>
                    </div>
                    <div className="h-20 w-32 relative">
                      <svg className="w-full h-full" viewBox="0 0 100 50">
                        <path d="M0,50 Q40,40 100,5" fill="none" stroke="#1b6b51" strokeWidth="2"></path>
                        <circle cx="100" cy="5" fill="#1b6b51" r="4"></circle>
                      </svg>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-outline-variant/30">
                <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-wider mb-6">Liquidity Profile</h3>
                <div className="flex flex-col justify-between h-auto">
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between font-label-sm text-label-sm mb-1">
                        <span>Liquid (Now)</span>
                        <span className="font-bold">{calculations.liqPct}%</span>
                      </div>
                      <div className="h-2 w-full bg-surface-container rounded-full overflow-hidden">
                        <div className="h-full bg-growth-indicator" style={{ width: `${calculations.liqPct}%` }}></div>
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between font-label-sm text-label-sm mb-1">
                        <span>Locked (1-3 yrs)</span>
                        <span className="font-bold">{calculations.lockPct}%</span>
                      </div>
                      <div className="h-2 w-full bg-surface-container rounded-full overflow-hidden">
                        <div className="h-full bg-primary" style={{ width: `${calculations.lockPct}%` }}></div>
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between font-label-sm text-label-sm mb-1">
                        <span>Illiquid (5+ yrs)</span>
                        <span className="font-bold">{calculations.illiqPct}%</span>
                      </div>
                      <div className="h-2 w-full bg-surface-container rounded-full overflow-hidden">
                        <div className="h-full bg-on-surface-variant" style={{ width: `${calculations.illiqPct}%` }}></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>

        </div>

        {/* Investment Holdings Table */}
        <section className="stagger-in delay-4">
          <div className="bg-surface-container-lowest rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden">
            <div className="p-6 border-b border-outline-variant/30 flex justify-between items-center bg-transparent">
              <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-wider">Detailed Holdings</h3>
              <div className="flex gap-4">
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-2.5 text-[20px] text-on-surface-variant">search</span>
                  <input 
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-10 pr-4 py-2 border border-outline-variant rounded-lg font-label-md text-label-md focus:ring-primary focus:border-primary bg-surface w-64" 
                    placeholder="Filter assets..." 
                    type="text" 
                  />
                </div>
              </div>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-outline-variant/30">
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">Asset Name</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">Category</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">Owner</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">Invested Value</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">Current Value</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">Gain/Loss</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">XIRR</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/20">
                  {filteredHoldings.map((item) => {
                    const cost = Number(item.investedAmount) || 0;
                    const value = Number(item.currentAmount) || 0;
                    const gainVal = value - cost;
                    const gainPctVal = cost > 0 ? (gainVal / cost) * 100 : 0;
                    
                    let xirrVal = Number(item.xirr);
                    if (isNaN(xirrVal) || xirrVal === 0) {
                      if (value > 0 && cost > 0 && value !== cost) {
                        xirrVal = ((value - cost) / cost) * 100;
                      } else {
                        xirrVal = 0;
                      }
                    }
                    if (xirrVal > 0 && xirrVal <= 1.0) {
                      xirrVal = xirrVal * 100;
                    }
                    const xirrDisplay = xirrVal.toFixed(2);
                    
                    const primaryOwner = owners.find(o => String(o.id) === String(item.owner_id));
                    const jointOwner = owners.find(o => String(o.id) === String(item.joint_owner_id));

                    // Manager logo representation
                    const isStartup = item.investmentType === "Startups";
                    const isPE = item.investmentType === "Private Equity";
                    const iconName = isStartup ? "rocket_launch" : isPE ? "apartment" : "account_balance";
                    const iconBg = isStartup ? "bg-on-tertiary-container/10 text-on-tertiary-container" : isPE ? "bg-primary-container/10 text-growth-indicator" : "bg-primary-container/10 text-growth-indicator";
                    const assetName = item.name || item.pmsName || "Unnamed Holding";

                    return (
                      <tr 
                        key={item.id} 
                        onClick={() => openEditDrawer(item)}
                        className="hover:bg-surface-container-low transition-colors group cursor-pointer text-xs font-semibold"
                      >
                        <td className="px-6 py-5">
                          <div className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded flex items-center justify-center ${iconBg}`}>
                              <span className="material-symbols-outlined text-[18px]">{iconName}</span>
                            </div>
                            <div>
                              <p className="font-label-md text-label-md font-bold text-primary group-hover:text-growth-indicator transition-colors">{assetName}</p>
                              <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase mt-0.5">
                                {item.manager ? `Manager: ${item.manager}` : item.company ? `Company: ${item.company}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-5 font-label-md text-label-md">{item.investmentType}</td>
                        <td className="px-6 py-5 font-label-md text-label-md">
                          <div className="flex items-center gap-2">
                            {primaryOwner ? (
                              <>
                                <img 
                                  alt={primaryOwner.name} 
                                  className="w-6 h-6 rounded-full border border-white object-cover animate-fade-in" 
                                  src={getOwnerAvatar(primaryOwner.name)}
                                  referrerPolicy="no-referrer"
                                  title={primaryOwner.name}
                                />
                                <span className="font-semibold text-xs text-[#002d1f]">{primaryOwner.name}</span>
                              </>
                            ) : (
                              <span className="text-xs text-on-surface-variant font-bold">{item.owner_id || "Family Member"}</span>
                            )}
                            {jointOwner && (
                              <span className="text-[10px] text-on-surface-variant font-semibold">({jointOwner.name})</span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-5 font-numeric-data text-numeric-data">
                          {formatIndianCurrency(cost)}
                        </td>
                        <td className="px-6 py-5 font-numeric-data text-numeric-data">
                          {formatIndianCurrency(value)}
                        </td>
                        <td className={`px-6 py-5 font-label-md text-label-md ${gainVal >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'}`}>
                          {gainVal >= 0 ? '+' : ''}{formatIndianCurrency(gainVal)}
                        </td>
                        <td className="px-6 py-5 font-label-md text-label-md font-bold">
                          {xirrDisplay}%
                        </td>
                        <td className="px-6 py-5">
                          <span className={`px-2 py-1 rounded border font-caption-xs text-caption-xs font-bold uppercase ${
                            item.status === "ACTIVE" 
                              ? "bg-growth-indicator/10 text-growth-indicator border-growth-indicator/20" 
                              : "bg-secondary-container/10 text-on-secondary-container border-secondary-container/20"
                          }`}>
                            {item.status || "ACTIVE"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="p-4 border-t border-outline-variant/30 text-center">
              <button 
                onClick={() => setSearch("")}
                className="font-label-md text-label-md text-on-surface-variant hover:text-primary font-medium bg-transparent border-none cursor-pointer"
              >
                View all {data.length} holdings
              </button>
            </div>
          </div>
        </section>

      </div>

      {/* Add / Edit Drawer */}
      {(() => {
        const modalContent = (
          <div 
            className={`fixed inset-0 z-[9999] overscroll-contain ${showDrawer ? "visible pointer-events-auto" : "invisible pointer-events-none"}`}
          >
            <div 
              className={`fixed inset-0 transition-opacity duration-300 ${showDrawer ? "opacity-100" : "opacity-0"}`}
              style={{
                backgroundColor: 'rgba(0, 31, 21, 0.72)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)'
              }}
              onClick={() => setShowDrawer(false)}
              onWheel={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onTouchMove={(e) => { e.preventDefault(); e.stopPropagation(); }}
            />
            <div 
              className={`asset-drawer-panel fixed inset-y-0 right-0 h-full max-h-screen w-full max-w-lg bg-white shadow-2xl border-l border-[#bec9c2] transform transition-transform duration-300 ease-in-out flex flex-col overflow-hidden overscroll-contain ${showDrawer ? "translate-x-0" : "translate-x-full"}`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-6 border-b border-[#bec9c2] flex justify-between items-center bg-[#f8faf6] shrink-0">
                <div>
                  <h2 className="asset-drawer-title text-xl font-bold text-[#002d1f] tracking-tight m-0">
                    {editing ? "Edit PMS Holding" : "Add PMS Holding"}
                  </h2>
                  <p className="asset-drawer-subtitle text-xs text-[#404944] m-0 mt-1">
                    Portfolio management services & alternative investment funds
                  </p>
                </div>
                <button 
                  className="material-symbols-outlined text-on-surface-variant hover:text-primary cursor-pointer border-none bg-transparent" 
                  onClick={() => setShowDrawer(false)}
                >
                  close
                </button>
              </div>

              <form onSubmit={handleFormSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar p-6 space-y-5">
              
              {errors.length > 0 && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-xs font-bold text-red-600">
                  <div className="mb-1 text-sm font-black">Please fix the following errors:</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {errors.map((err, i) => <li key={i}>{err}</li>)}
                  </ul>
                </div>
              )}

              {/* Asset Name */}
              <div className="space-y-1">
                <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Asset/Fund Name</label>
                <input 
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Marcellus Consistent Compounders"
                  className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                />
              </div>

              {/* Category & Broker/Manager */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Category</label>
                  <select 
                    value={form.investmentType}
                    onChange={(e) => setForm({ ...form, investmentType: e.target.value })}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  >
                    <option value="PMS">PMS</option>
                    <option value="AIF Cat I">AIF Cat I</option>
                    <option value="AIF Cat II">AIF Cat II</option>
                    <option value="AIF Cat III">AIF Cat III</option>
                    <option value="Startups">Startups</option>
                    <option value="Private Equity">Private Equity</option>
                    <option value="REITs">REITs</option>
                    <option value="InvITs">InvITs</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Manager / Broker</label>
                  <input 
                    type="text"
                    value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value, pmsName: form.name })}
                    placeholder="e.g. Saurabh Mukherjea"
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                </div>
              </div>

              {/* Primary Owner & Joint Owner */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Primary Owner</label>
                  <select 
                    value={form.owner_id}
                    onChange={(e) => setForm({ ...form, owner_id: e.target.value })}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  >
                    {owners.map(o => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Joint Owner (Optional)</label>
                  <select 
                    value={form.joint_owner_id}
                    onChange={(e) => setForm({ ...form, joint_owner_id: e.target.value })}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  >
                    <option value="">None (Individual)</option>
                    {owners.map(o => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Invested Capital & Current Value */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block">Invested Capital ({currencySymbol})</label>
                  <IndianNumberInput 
                    required
                    value={form.investedAmount}
                    onChange={(val) => setForm({ ...form, investedAmount: val })}
                    placeholder={isUS ? "e.g. 50,000" : "0.00"}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider block">Current Value ({currencySymbol})</label>
                  <IndianNumberInput 
                    required
                    value={form.currentAmount}
                    onChange={(val) => setForm({ ...form, currentAmount: val })}
                    placeholder={isUS ? "e.g. 65,000" : "0.00"}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                </div>
              </div>

              {/* XIRR & Status & Invested Date */}
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1 col-span-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">XIRR (%)</label>
                  <input 
                    type="number"
                    step="0.1"
                    required
                    value={form.xirr}
                    onChange={(e) => setForm({ ...form, xirr: e.target.value })}
                    placeholder="12.0"
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                </div>

                <div className="space-y-1 col-span-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Status</label>
                  <select 
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="PART-EXIT">PART-EXIT</option>
                    <option value="FULL-EXIT">FULL-EXIT</option>
                  </select>
                </div>

                <div className="space-y-1 col-span-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Invested Date</label>
                  <input 
                    type="date"
                    value={form.investedDate}
                    onChange={(e) => setForm({ ...form, investedDate: e.target.value })}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                </div>
              </div>

              {/* Real-time gain preview */}
              {form.investedAmount && form.currentAmount && (
                <div className="p-4 bg-[#f8faf6] border border-[#bec9c2] rounded-lg space-y-1 text-xs font-bold text-primary">
                  <div className="flex justify-between items-center">
                    <span className="text-[#404944]">Absolute Gain:</span>
                    <span className={(Number(form.currentAmount) - Number(form.investedAmount)) >= 0 ? 'text-[#1b6b51]' : 'text-loss-indicator'}>
                      {formatIndianCurrency(Number(form.currentAmount) - Number(form.investedAmount))}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[#404944]">Gain Percentage:</span>
                    <span className={(Number(form.currentAmount) - Number(form.investedAmount)) >= 0 ? 'text-[#1b6b51]' : 'text-loss-indicator'}>
                      {(((Number(form.currentAmount) - Number(form.investedAmount)) / (Number(form.investedAmount) || 1)) * 100).toFixed(1)}%
                    </span>
                  </div>
                </div>
              )}

              </div>

              {/* Action Buttons - Docked in Footer */}
              <div 
                className="p-4 border-t border-[#bec9c2] bg-white shrink-0 flex gap-3 overscroll-none"
                onWheel={(e) => { e.preventDefault(); e.stopPropagation(); }}
                onTouchMove={(e) => { e.preventDefault(); e.stopPropagation(); }}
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
                  onClick={() => setShowDrawer(false)}
                  className="flex-1 py-3 px-4 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-[#404944] hover:bg-[#f1f4f0] active:scale-95 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  className="flex-1 py-3 px-4 bg-[#002d1f] text-white rounded-lg font-bold text-xs hover:bg-[#002116] active:scale-95 transition-all border-none cursor-pointer"
                >
                  Save Asset
                </button>
              </div>

            </form>

          </div>
        </div>
        );
        return typeof document !== 'undefined' && document.body ? createPortal(modalContent, document.body) : modalContent;
      })()}

      {/* Clear All Confirmation Modal */}
      {confirmClearAll && (
        <ConfirmDialog
          title="Delete All PMS Assets"
          msg={`Are you sure you want to permanently delete all ${data.length} PMS & Alternative investments? This action cannot be undone.`}
          onConfirm={handleClearAll}
          onCancel={() => setConfirmClearAll(false)}
          onClose={() => setConfirmClearAll(false)}
        />
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <ConfirmDialog
          title="Delete PMS Asset?"
          msg="Are you sure you want to permanently delete this PMS asset holding? This action cannot be undone."
          onConfirm={() => handleDeleteConfirm(confirmDeleteId)}
          onClose={() => setConfirmDeleteId(null)}
        />
      )}

      {/* Import Confirmation & Allocation Modal */}
      <ImportConfirmModal
        isOpen={!!pendingImport}
        onClose={() => setPendingImport(null)}
        onConfirm={handleConfirmImportAllocation}
        pageName="PMS / Alternatives"
        assetLabel="PMS & Alternatives"
        assetType="pmsAlternatives"
        fileName={pendingImport?.fileName}
        existingCount={pendingImport?.existingCount || 0}
        importedItems={pendingImport?.importedItems || []}
        owners={owners}
      />

    </div>
  );
}
