import { useState, useEffect, useMemo, useContext } from 'react';
import { theme } from '../utils/constants';
import { DB } from '../utils/db';
import { today, genId, parseCSVLine } from '../utils/formatters';
import { ConfirmDialog, ownerName, SectionNavigationContext } from './SharedComponents';

// Format currency using Indian number system (e.g. ₹10,21,250 or -₹5,00,000)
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

// Compact Indian format (e.g. ₹4.28Cr or -₹42.80L)
const formatIndianCurrencyCompact = (value) => {
  const num = Number(value) || 0;
  const absNum = Math.abs(num);
  const prefix = num < 0 ? '-' : '';
  if (absNum >= 1e7) {
    return `${prefix}₹${(absNum / 1e7).toFixed(2)}Cr`;
  }
  if (absNum >= 1e5) {
    return `${prefix}₹${(absNum / 1e5).toFixed(2)}L`;
  }
  return `${prefix}₹${absNum.toLocaleString('en-IN')}`;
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

const getOwnerColor = (name) => {
  const lowercase = (name || "").toLowerCase();
  if (lowercase.includes("aditya") || lowercase.includes("self")) return "#1b6b51"; // growth-indicator
  if (lowercase.includes("sarah") || lowercase.includes("spouse") || lowercase.includes("wife")) return "#002d1f"; // primary
  return "#dc948b"; // on-tertiary-container
};

export default function PMSSection({ owners, showToast }) {
  const [data, setData] = useState([]);
  const [showDrawer, setShowDrawer] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [errors, setErrors] = useState([]);
  const [search, setSearch] = useState("");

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
  const loadPMS = () => {
    const rows = DB.get("pms") || [];
    setData(rows);
  };

  useEffect(() => {
    loadPMS();
    const interval = setInterval(loadPMS, 2000);
    return () => clearInterval(interval);
  }, [owners]);

  // Auto-fill owner if only one exists
  useEffect(() => {
    if (owners && owners.length === 1 && !editing && !form.owner_id) {
      setForm(prev => ({ ...prev, owner_id: owners[0].id }));
    }
  }, [owners, editing, form.owner_id]);

  // Dynamic calculations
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

    data.forEach(item => {
      const cost = Number(item.investedAmount) || 0;
      const market = Number(item.currentAmount) || 0;
      const xirr = Number(item.xirr) || 12.0;

      totalCost += cost;
      totalMarket += market;
      weightedXirrSum += market * xirr;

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
    const averageXirr = totalMarket > 0 ? (weightedXirrSum / totalMarket) : 18.4;

    // Portfolio Allocation Ratio
    const allSavings = DB.get("savings").reduce((s, a) => s + Number(a.balance || 0), 0);
    const allFD = DB.get("fd").reduce((s, a) => s + Number(a.principal || 0), 0);
    const allStocks = DB.get("stocks").reduce((s, a) => s + Number(a.qty || 0) * Number(a.cmp || 0), 0);
    const allMF = DB.get("mf").reduce((s, a) => s + Number(a.marketValue || 0), 0);
    const allRetirals = DB.get("retirals").reduce((s, a) => s + Number(a.currentAmount || 0), 0);
    const allBonds = DB.get("bonds").reduce((s, a) => s + Number(a.valueAtMarket || 0), 0);
    const allCommodities = DB.get("commodities").reduce((s, a) => s + Number(a.amount || 0), 0);
    const allProperty = DB.get("property").reduce((s, a) => s + Number(a.marketValue || 0), 0);
    const totalAssets = allSavings + allFD + allStocks + allMF + allRetirals + allBonds + allCommodities + totalMarket + allProperty;

    const allocationPct = totalAssets > 0 ? ((totalMarket / totalAssets) * 100).toFixed(1) : "14";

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
      illiqPct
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
    const startVal = calculations.totalMarket || 4280000;
    const rate5y = 0.124; // 5-year growth CAGR approximation
    const rate10y = 0.142; // 10-year Golden curve CAGR approximation

    const val5y = startVal * Math.pow(1 + rate5y, 5);
    const val10y = startVal * Math.pow(1 + rate10y, 10);

    return {
      val5y,
      val10y
    };
  }, [calculations.totalMarket]);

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

  // Export CSV
  const handleExport = () => {
    if (data.length === 0) {
      showToast("No PMS holdings to export", "info");
      return;
    }
    const headers = ["Asset Name", "Category", "Broker/Manager", "Owner ID", "Invested Capital", "Current Valuation", "XIRR (%)", "Status", "Invested Date"];
    const csvContent = "data:text/csv;charset=utf-8," 
      + headers.join(",") + "\n"
      + data.map(item => [
          `"${item.name}"`,
          `"${item.investmentType}"`,
          `"${item.manager || ""}"`,
          `"${item.owner_id}"`,
          item.investedAmount,
          item.currentAmount,
          item.xirr,
          `"${item.status}"`,
          item.investedDate || ""
        ].join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "MyCFO_PMS.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("PMS holdings exported successfully!", "success");
  };

  // Import CSV
  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target.result;
        const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").map(l => l.trim()).filter(Boolean);
        if (lines.length <= 1) {
          showToast("CSV file is empty", "error");
          return;
        }

        const importedItems = [];
        for (let i = 1; i < lines.length; i++) {
          const parts = parseCSVLine(lines[i]);
          if (parts.length < 6) continue;
          
          const [name, investmentType, manager, owner_id, investedAmount, currentAmount, xirr, status, investedDate] = parts;
          const cost = Number(investedAmount) || 0;
          const val = Number(currentAmount) || 0;
          importedItems.push({
            id: genId(),
            name: name || "Unnamed PMS Holding",
            investmentType: investmentType || "PMS",
            manager: manager || "",
            owner_id: owner_id || (owners[0]?.id || ""),
            investedAmount: cost,
            currentAmount: val,
            xirr: Number(xirr) || 12.0,
            status: status || "ACTIVE",
            investedDate: investedDate || "",
            company: manager || "",
            pmsName: name || ""
          });
        }

        if (importedItems.length === 0) {
          showToast("No valid records found in CSV", "error");
          return;
        }

        const updated = [...data, ...importedItems];
        DB.set("pms", updated);
        setData(updated);
        showToast(`Successfully imported ${importedItems.length} PMS holdings!`, "success");
      } catch (err) {
        showToast("Error parsing CSV: " + err.message, "error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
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

    const currentList = DB.get("pms") || [];
    let updatedList;
    if (editing) {
      updatedList = currentList.map(item => item.id === editing.id ? { 
        ...form,
        investedAmount: cost,
        currentAmount: value,
        gain: gainVal,
        gainPct: gainPctVal,
        xirr: Number(form.xirr),
        manager: form.company, // align manager with company name
        id: editing.id 
      } : item);
    } else {
      updatedList = [...currentList, { 
        ...form, 
        investedAmount: cost,
        currentAmount: value,
        gain: gainVal,
        gainPct: gainPctVal,
        xirr: Number(form.xirr),
        manager: form.company,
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
    showToast("PMS holding deleted successfully", "success");
  };

  return (
    <div className="bg-[#f8faf6] min-h-screen text-[#191c1a] antialiased -mt-10">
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

      <div className="w-full px-4 md:px-8 py-6">
        <nav className="flex items-center gap-2 mb-4 text-on-surface-variant font-label-sm text-label-sm">
          <button 
            type="button" 
            onClick={() => goBack ? goBack() : null}
            className="hover:text-primary bg-transparent border-none p-0 cursor-pointer font-bold text-on-surface-variant"
          >
            Assets
          </button>
          <span className="material-symbols-outlined text-[14px]">chevron_right</span>
          <span className="text-primary font-bold">PMS &amp; Alternatives</span>
        </nav>
        
        {/* Header Section */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">PMS &amp; Alternative Investments</h1>
            <p className="text-sm text-[#404944] mt-1">
              Track portfolio management services, private investments, alternative assets, and exclusive wealth opportunities.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button 
              type="button"
              onClick={handleExport}
              className="flex items-center gap-2 px-4 py-2 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-primary hover:bg-[#f1f4f0] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">download</span>
              Export
            </button>
            <label className="flex items-center gap-2 px-4 py-2 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-primary hover:bg-[#f1f4f0] cursor-pointer">
              <span className="material-symbols-outlined text-[18px]">upload_file</span>
              Import
              <input type="file" accept=".csv" onChange={handleImport} className="hidden" />
            </label>
            <button 
              type="button"
              onClick={openAddDrawer}
              className="flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-lg font-bold text-xs transition-all hover:bg-[#002116] shadow-sm cursor-pointer border-none"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              Add Investment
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
                {calculations.totalMarket > 0 ? Math.round((calculations.totalCost / calculations.totalMarket) * 100) : 74}% Deployed
              </p>
            </div>
            <div className="mt-4 flex gap-1">
              {(() => {
                const deployedPct = calculations.totalMarket > 0 ? (calculations.totalCost / calculations.totalMarket) * 100 : 74;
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
              <div className="flex items-center gap-3 mb-4 text-[#b3efd4]">
                <span className="material-symbols-outlined">psychology</span>
                <h3 className="font-label-md text-label-md uppercase tracking-wider text-xs font-black">AI Portfolio Intelligence</h3>
              </div>
              <ul className="space-y-4">
                <li className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[20px] text-primary-fixed mt-1 text-[#b3efd4]">insights</span>
                  <p className="font-body-md text-body-md opacity-90 text-[#eff1ee]">
                    Alternative assets currently account for {calculations.allocationPct}% of total allocation, providing significant alpha potential.
                  </p>
                </li>
                <li className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[20px] text-primary-fixed mt-1 text-[#b3efd4]">payments</span>
                  <p className="font-body-md text-body-md opacity-90 text-[#eff1ee]">
                    Projected exit for Fund X expected in Q3 2025 based on current secondary market liquidity.
                  </p>
                </li>
              </ul>
              <div className="mt-6 pt-6 border-t border-primary-fixed-dim/20">
                <div className="flex items-start gap-3 mb-4 p-4 bg-primary-fixed-dim/10 rounded-lg border border-primary-fixed-dim/20 bg-[#004532]/60">
                  <span className="material-symbols-outlined text-primary-fixed text-[#b3efd4]">error</span>
                  <div>
                    <h4 className="font-label-md text-label-md text-primary-fixed uppercase tracking-wider mb-1 text-[#b3efd4] text-xs font-black">Yield Optimization Opportunity</h4>
                    <p className="font-body-md text-body-md opacity-90 mb-3 text-xs text-[#eff1ee]">
                      Fund X (ID: PMS-2024-551) is currently carrying a 2.1% p.a. expense ratio, which is 0.45% above the peer benchmark.
                    </p>
                    <p className="font-label-md text-label-md text-primary-fixed text-xs font-bold text-[#b3efd4]">
                      Strategy: Rebalance to 'Alpha Growth PMS' at 1.65% p.a. to gain an additional $4,200 in annual net yield.
                    </p>
                  </div>
                </div>
                <div className="flex flex-row gap-3">
                  <button className="flex-grow py-2.5 bg-growth-indicator text-on-primary rounded-lg font-label-md text-label-md shadow-sm active:scale-95 transition-transform border-none cursor-pointer">Execute Rebalance</button>
                  <button className="flex-grow py-2.5 border border-primary-fixed-dim/30 text-[#b3efd4] font-label-md text-label-md rounded-lg hover:bg-primary-fixed-dim/10 transition-colors bg-transparent cursor-pointer">Open New Fund</button>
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
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-wider">Portfolio Performance</h3>
                  <p className="font-label-sm text-label-sm text-on-surface-variant mt-1">Relative to Nifty 500 Index</p>
                </div>
                <div className="flex gap-2">
                  <button className="px-3 py-1 font-label-sm text-label-sm bg-surface-container-low rounded border-none hover:bg-surface-container-high transition-colors">1Y</button>
                  <button className="px-3 py-1 font-label-sm text-label-sm bg-primary text-on-primary rounded border-none hover:opacity-90">5Y</button>
                  <button className="px-3 py-1 font-label-sm text-label-sm bg-surface-container-low rounded border-none hover:bg-surface-container-high transition-colors">MAX</button>
                </div>
              </div>
              <div className="h-64 w-full relative">
                {/* Simplified Visualization Grid */}
                <div className="absolute inset-0 flex flex-col justify-between opacity-10 pointer-events-none">
                  <div className="w-full border-t border-on-surface"></div>
                  <div className="w-full border-t border-on-surface"></div>
                  <div className="w-full border-t border-on-surface"></div>
                  <div className="w-full border-t border-on-surface"></div>
                </div>
                <svg className="absolute inset-0 w-full h-full" preserveAspectRatio="none" viewBox="0 0 400 100">
                  <path d="M0,80 Q50,75 100,60 T200,45 T300,20 T400,10" fill="none" stroke="#1b6b51" strokeWidth="2" vectorEffect="non-scaling-stroke"></path>
                  <path d="M0,85 Q50,82 100,75 T200,65 T300,55 T400,50" fill="none" stroke="#bec9c2" strokeDasharray="4" strokeWidth="1" vectorEffect="non-scaling-stroke"></path>
                </svg>
                <div className="absolute bottom-4 left-0 right-0 flex justify-between px-2 font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
                  <span>2020</span>
                  <span>2021</span>
                  <span>2022</span>
                  <span>2023</span>
                  <span>2024</span>
                </div>
              </div>
            </div>

          </div>

          {/* Right Column: Intelligence */}
          <div className="space-y-gutter">
            
            {/* Journey Timeline */}
            <div className="bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-outline-variant/30">
              <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-wider mb-6">Investment Journey</h3>
              <div className="relative pl-6 border-l border-outline-variant space-y-8">
                <div className="relative">
                  <div className="absolute -left-[31px] top-1 w-2.5 h-2.5 rounded-full bg-growth-indicator ring-4 ring-surface"></div>
                  <span className="font-caption-xs text-caption-xs text-on-surface-variant font-bold uppercase">SEP 2024</span>
                  <p className="font-label-md text-label-md font-bold text-primary">Capital Call: Fund X</p>
                  <p className="font-label-sm text-label-sm text-on-surface-variant">Allocated {formatIndianCurrency(200000)} to VC Round</p>
                </div>
                <div className="relative">
                  <div className="absolute -left-[31px] top-1 w-2.5 h-2.5 rounded-full bg-secondary ring-4 ring-surface"></div>
                  <span className="font-caption-xs text-caption-xs text-on-surface-variant font-bold uppercase">JUN 2024</span>
                  <p className="font-label-md text-label-md font-bold text-primary">Exit: Genesis Alpha</p>
                  <p className="font-label-sm text-label-sm text-on-surface-variant">Realized 3.2x Multiple on {formatIndianCurrency(100000)}</p>
                </div>
                <div className="relative">
                  <div className="absolute -left-[31px] top-1 w-2.5 h-2.5 rounded-full bg-outline-muted ring-4 ring-surface"></div>
                  <span className="font-caption-xs text-caption-xs text-on-surface-variant font-bold uppercase">JAN 2024</span>
                  <p className="font-label-md text-label-md font-bold text-primary">New Position: Tech PMS</p>
                  <p className="font-label-sm text-label-sm text-on-surface-variant">Initial Deployment {formatIndianCurrency(500000)}</p>
                </div>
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
                    const xirrVal = Number(item.xirr) || 0;
                    
                    const primaryOwner = owners.find(o => o.id === item.owner_id);
                    const jointOwner = owners.find(o => o.id === item.joint_owner_id);

                    // Manager logo representation
                    const isStartup = item.investmentType === "Startups";
                    const isPE = item.investmentType === "Private Equity";
                    const iconName = isStartup ? "rocket_launch" : isPE ? "apartment" : "account_balance";
                    const iconBg = isStartup ? "bg-on-tertiary-container/10 text-on-tertiary-container" : isPE ? "bg-primary-container/10 text-growth-indicator" : "bg-primary-container/10 text-growth-indicator";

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
                              <p className="font-label-md text-label-md font-bold text-primary group-hover:text-growth-indicator transition-colors">{item.name}</p>
                              <p className="font-caption-xs text-caption-xs text-on-surface-variant uppercase mt-0.5">
                                {item.manager ? `Manager: ${item.manager}` : item.company ? `Company: ${item.company}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-5 font-label-md text-label-md">{item.investmentType}</td>
                        <td className="px-6 py-5 font-label-md text-label-md">
                          <div className="flex -space-x-1.5">
                            {primaryOwner && (
                              <img 
                                alt={primaryOwner.name} 
                                className="w-6 h-6 rounded-full border border-white object-cover animate-fade-in" 
                                src={getOwnerAvatar(primaryOwner.name)}
                                title={primaryOwner.name}
                              />
                            )}
                            {jointOwner && (
                              <img 
                                alt={jointOwner.name} 
                                className="w-6 h-6 rounded-full border border-white object-cover animate-fade-in" 
                                src={getOwnerAvatar(jointOwner.name)}
                                title={jointOwner.name}
                              />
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
                          {xirrVal.toFixed(1)}%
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
      <div 
        className={`fixed inset-0 z-50 transition-opacity duration-300 ${showDrawer ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
      >
        <div 
          className="absolute inset-0 bg-black/45 backdrop-blur-xs cursor-pointer" 
          onClick={() => setShowDrawer(false)}
        />
        
        <div 
          className={`absolute right-0 top-0 bottom-0 w-full max-w-md bg-white shadow-2xl flex flex-col transition-transform duration-300 ease-out ${showDrawer ? 'translate-x-0' : 'translate-x-full'}`}
        >
          
          <div className="p-6 border-b border-outline-variant flex justify-between items-center bg-[#f8faf6]">
            <h2 className="font-headline-md text-headline-md text-primary text-xl font-bold tracking-tight">
              {editing ? "Edit PMS Holding" : "Add PMS Holding"}
            </h2>
            <button 
              className="material-symbols-outlined text-on-surface-variant hover:text-primary cursor-pointer border-none bg-transparent" 
              onClick={() => setShowDrawer(false)}
            >
              close
            </button>
          </div>

          <form onSubmit={handleFormSubmit} className="flex-grow flex flex-col justify-between overflow-hidden">
            <div className="flex-grow overflow-y-auto p-6 space-y-5">
              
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
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Asset/Fund Name</label>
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
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Category</label>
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
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Manager / Broker</label>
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
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Primary Owner</label>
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
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Joint Owner (Optional)</label>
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
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Invested Capital (₹)</label>
                  <input 
                    type="number"
                    required
                    value={form.investedAmount}
                    onChange={(e) => setForm({ ...form, investedAmount: e.target.value })}
                    placeholder="0.00"
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Current Value (₹)</label>
                  <input 
                    type="number"
                    required
                    value={form.currentAmount}
                    onChange={(e) => setForm({ ...form, currentAmount: e.target.value })}
                    placeholder="0.00"
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                </div>
              </div>

              {/* XIRR & Status & Invested Date */}
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1 col-span-1">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">XIRR (%)</label>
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
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Status</label>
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
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Invested Date</label>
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

            <div className="p-6 border-t border-[#bec9c2] bg-[#f8faf6] flex gap-3">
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

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <ConfirmDialog
          title="Delete PMS Asset?"
          msg="Are you sure you want to permanently delete this PMS asset holding? This action cannot be undone."
          onConfirm={() => handleDeleteConfirm(confirmDeleteId)}
          onClose={() => setConfirmDeleteId(null)}
        />
      )}

    </div>
  );
}
