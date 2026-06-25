import { useState, useEffect, useMemo, useContext } from 'react';
import { theme } from '../utils/constants';
import { DB } from '../utils/db';
import { today, genId, parseCSVLine } from '../utils/formatters';
import { ConfirmDialog, ownerName, SectionNavigationContext } from './SharedComponents';

// Format currency using Indian number system (e.g. ₹28,45,000 or ₹3,450.00)
const formatIndianCurrency = (value, showSymbol = true, decimals = 0) => {
  const num = Number(value) || 0;
  const formatted = num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return showSymbol ? `\u20B9${formatted}` : formatted;
};

// Compact Indian format (e.g. ₹1.50L or ₹2.40Cr)
const formatIndianCurrencyCompact = (value) => {
  const num = Number(value) || 0;
  if (Math.abs(num) >= 1e7) {
    return `\u20B9${(num / 1e7).toFixed(2)}Cr`;
  }
  if (Math.abs(num) >= 1e5) {
    return `\u20B9${(num / 1e5).toFixed(2)}L`;
  }
  return `\u20B9${num.toLocaleString('en-IN')}`;
};

const getOwnerAvatar = (ownerNameStr) => {
  const name = (ownerNameStr || "").toLowerCase();
  if (name.includes("father") || name.includes("dad") || name.includes("papa") || name.includes("hari") || name.includes("sharma")) {
    return "https://lh3.googleusercontent.com/aida-public/AB6AXuD83rQxVvuyTDT1GdfA8FWPVO2-ivIByWZRp3glN0R8tisQDQYSi8iTS8ymplT2SU6nHJaEEIkjTX9F-LBfnKSqys3mbggquevdbnaFsqZIn9uph0MgkOX2lWbcRtzr-52Jjq5Kam0lGLHWWA2YGm3-mV3SJJdzt_Y6_gZcZXV80ilC1XDjX8qm-zB3c-863_rTF9JwpNp5laK5VCD_m4KWpc3tXIcVpUlvIyQeKSszTm7lPoNim-9OWz4ViZlfvTwX3wq6QUr_iD6A";
  }
  if (name.includes("mother") || name.includes("mom") || name.includes("mum") || name.includes("anita") || name.includes("devi")) {
    return "https://lh3.googleusercontent.com/aida-public/AB6AXuBUJbD8qiXYFDCdcW5nOAo93BY8Sa2lQ94I-8xRPtK9xh7QJKhc7xepsAkanl4tUvOgf_Bd3hKqqZzHmjAO_4iWdW2dZ9gQF-xwimpn5iHx30ABV-wdZ9hekYvbtNys5twN7eVfizMbcKb3gQjYl9vporkCriNo6_dYMMdujabId2fEJnU5XHRRTeG3Wbu0DS_H0PijlgH7atGvkHqhwU9TR33ZoBxx7Bto2PAlhNzASQk51NeJXwObLnFTBQVFWWLsLZ9Q69_thZVR";
  }
  return "https://lh3.googleusercontent.com/aida-public/AB6AXuCDGhE1Tn2RykUWcxXElYXkx4bhao-IV7pudIeepbG51xDUfsYqjApFj4rFg0gUcTiZxNyiR4m36knHAfeeS4-QWSYWx6_6B_-i99i4kSItyM97NieepL0Q7qerMKzGoAM-FBLJ_k6JxOPgaJj1o44UW0k7gOnmS7Mhr_QdG9OBCg-MmPGK8cPhQ5zpdNYQnGOkYw5hn1kosvs4KKUT5RDYtEw0jzjzYO-sh-aW66H_cGvlj5pxywUQflUUfJdm_wnOlbUTAxsGR_vC";
};

const getOwnerBadgeStyle = (ownerNameStr) => {
  const name = (ownerNameStr || "").toLowerCase();
  if (name.includes("father") || name.includes("dad") || name.includes("papa")) {
    return "bg-[#b3efd4] text-[#002116]";
  }
  if (name.includes("mother") || name.includes("mom") || name.includes("mum")) {
    return "bg-[#ffdad5] text-[#370d09]";
  }
  return "bg-[#ffe080] text-[#231b00]"; // default Self / Spouse
};

export default function BondsSection({ owners, showToast }) {
  const [data, setData] = useState([]);
  const [showDrawer, setShowDrawer] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [errors, setErrors] = useState([]);
  
  const [form, setForm] = useState({
    owner_id: "",
    bondType: "Government Bond",
    securityName: "",
    issuer: "",
    valueAtCost: "",
    valueAtMarket: "",
    coupon: "",
    yield: "",
    maturityDate: ""
  });

  const [search, setSearch] = useState("");
  const [projectionTab, setProjectionTab] = useState("growth"); // growth or capital

  const { goBack } = useContext(SectionNavigationContext) || {};

  // Load database items
  const loadBonds = () => {
    const rows = DB.get("bonds") || [];
    setData(rows);
  };

  useEffect(() => {
    loadBonds();
    const interval = setInterval(loadBonds, 2000);
    return () => clearInterval(interval);
  }, []);

  // Auto-fill owner if only one exists
  useEffect(() => {
    if (owners && owners.length === 1 && !editing && !form.owner_id) {
      setForm(prev => ({ ...prev, owner_id: owners[0].id }));
    }
  }, [owners, editing, form.owner_id]);

  // Aggregate Calculations
  const totalCost = useMemo(() => data.reduce((sum, b) => sum + (Number(b.valueAtCost) || 0), 0), [data]);
  const totalMarket = useMemo(() => data.reduce((sum, b) => sum + (Number(b.valueAtMarket) || 0), 0), [data]);
  const totalGainLoss = totalMarket - totalCost;
  const gainLossPct = totalCost > 0 ? (totalGainLoss / totalCost) * 100 : 0;

  const annualCoupon = useMemo(() => {
    return data.reduce((sum, b) => {
      const cost = Number(b.valueAtCost) || 0;
      const cp = Number(b.coupon) || Number(b.yield) || 0;
      return sum + (cost * cp) / 100;
    }, 0);
  }, [data]);

  const monthlyAverageCoupon = annualCoupon / 12;

  const averageYield = useMemo(() => {
    if (totalMarket === 0) return 0;
    const weightedYieldSum = data.reduce((sum, b) => sum + (Number(b.valueAtMarket) || 0) * (Number(b.yield) || 0), 0);
    return weightedYieldSum / totalMarket;
  }, [data, totalMarket]);

  const upcomingMaturitiesCount = useMemo(() => {
    const now = new Date();
    const oneYearFromNow = new Date();
    oneYearFromNow.setMonth(now.getMonth() + 12);
    return data.filter(b => {
      if (!b.maturityDate) return false;
      const matDate = new Date(b.maturityDate);
      return matDate >= now && matDate <= oneYearFromNow;
    }).length;
  }, [data]);

  const upcomingMaturitiesValue = useMemo(() => {
    const now = new Date();
    const oneYearFromNow = new Date();
    oneYearFromNow.setMonth(now.getMonth() + 12);
    return data.reduce((sum, b) => {
      if (!b.maturityDate) return sum;
      const matDate = new Date(b.maturityDate);
      if (matDate >= now && matDate <= oneYearFromNow) {
        return sum + (Number(b.valueAtMarket) || 0);
      }
      return sum;
    }, 0);
  }, [data]);

  // AI Bond Intelligence logic
  const govtPct = useMemo(() => {
    if (data.length === 0) return 0;
    const govtValue = data.filter(b => b.bondType === "Government Bond" || b.bondType === "RBI Sovereign").reduce((sum, b) => sum + (Number(b.valueAtMarket) || 0), 0);
    return Math.round((govtValue / (totalMarket || 1)) * 100);
  }, [data, totalMarket]);

  const corporatePct = useMemo(() => {
    if (data.length === 0) return 0;
    const corpValue = data.filter(b => b.bondType === "Corporate Debt").reduce((sum, b) => sum + (Number(b.valueAtMarket) || 0), 0);
    return Math.round((corpValue / (totalMarket || 1)) * 100);
  }, [data, totalMarket]);

  // Allocation groupings for chart
  const allocation = useMemo(() => {
    const categories = {
      "Government Bond": 0,
      "Corporate Debt": 0,
      "Tax-Free Bond": 0,
      "RBI Sovereign": 0
    };
    data.forEach(b => {
      const cat = b.bondType || "Government Bond";
      if (categories[cat] !== undefined) {
        categories[cat] += Number(b.valueAtMarket) || 0;
      } else {
        categories["Corporate Debt"] += Number(b.valueAtMarket) || 0;
      }
    });

    const total = Object.values(categories).reduce((s, v) => s + v, 0) || 1;
    return Object.entries(categories).map(([name, val]) => ({
      name,
      value: val,
      pct: Math.round((val / total) * 100)
    }));
  }, [data]);

  const doughnutSectors = useMemo(() => {
    const total = allocation.reduce((s, a) => s + a.value, 0) || 1;
    let cumPercent = 0;
    const colors = ["#004532", "#2f6953", "#97d3b9", "#fcdd7c"];

    return allocation.map((sec, idx) => {
      const pct = (sec.value / total) * 100;
      const strokeDasharray = `${pct.toFixed(1)} 100`;
      const strokeDashoffset = `-${cumPercent.toFixed(1)}`;
      cumPercent += pct;

      return {
        ...sec,
        pct: Math.round(pct),
        strokeDasharray,
        strokeDashoffset,
        color: colors[idx % colors.length]
      };
    });
  }, [allocation]);

  // progress bar widths (Bonds Analysis)
  const interestCoverageWidth = useMemo(() => {
    if (data.length === 0) return 0;
    return Math.min(100, Math.max(10, Math.round(averageYield * 10)));
  }, [data, averageYield]);

  const defaultRiskWidth = useMemo(() => {
    if (data.length === 0) return 0;
    const corpValue = data.filter(b => b.bondType === "Corporate Debt").reduce((sum, b) => sum + (Number(b.valueAtMarket) || 0), 0);
    const taxFreeValue = data.filter(b => b.bondType === "Tax-Free Bond").reduce((sum, b) => sum + (Number(b.valueAtMarket) || 0), 0);
    const total = totalMarket || 1;
    return Math.min(100, Math.max(5, Math.round(((corpValue * 0.3) + (taxFreeValue * 0.05)) / total * 100)));
  }, [data, totalMarket]);

  const avgYearsMaturity = useMemo(() => {
    if (data.length === 0) return 0;
    const now = new Date();
    let count = 0;
    let sum = 0;
    data.forEach(b => {
      if (b.maturityDate) {
        const diff = new Date(b.maturityDate) - now;
        const years = diff / (1000 * 3600 * 24 * 365);
        if (years > 0) {
          sum += years;
          count++;
        }
      } else {
        // Perpetual bonds have long duration, typically modeled as 10 years
        sum += 10;
        count++;
      }
    });
    return count > 0 ? sum / count : 5;
  }, [data]);

  const durationWidth = useMemo(() => {
    if (data.length === 0) return 0;
    return Math.min(100, Math.max(10, Math.round(avgYearsMaturity * 8)));
  }, [data, avgYearsMaturity]);

  // Ownership shares
  const ownershipData = useMemo(() => {
    const totals = {};
    data.forEach(b => {
      const ownerId = b.owner_id;
      totals[ownerId] = (totals[ownerId] || 0) + (Number(b.valueAtMarket) || 0);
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

  // Projection values
  const growthProjections = useMemo(() => {
    const yieldRate = averageYield / 100 || 0.06;
    const principal = totalCost || 0;

    const calculateFV = (years) => {
      const fv = principal * Math.pow(1 + yieldRate, years);
      const interest = fv - principal;
      return {
        years: `${years} Years`,
        principal,
        interest,
        total: fv
      };
    };

    return [
      calculateFV(5),
      calculateFV(10),
      calculateFV(15)
    ];
  }, [totalCost, averageYield]);

  // Search Filter
  const filteredBonds = useMemo(() => {
    return data.filter(b => {
      const nameMatch = (b.securityName || "").toLowerCase().includes(search.toLowerCase());
      const issuerMatch = (b.issuer || "").toLowerCase().includes(search.toLowerCase());
      const typeMatch = (b.bondType || "").toLowerCase().includes(search.toLowerCase());
      return nameMatch || issuerMatch || typeMatch;
    });
  }, [data, search]);

  // Import / Export
  const handleExport = () => {
    if (data.length === 0) {
      showToast("No bond assets to export", "info");
      return;
    }
    const headers = ["Bond Name", "Category", "Issuer", "Owner ID", "Face Value", "Yield (%)", "Coupon (%)", "Maturity Date"];
    const csvContent = "data:text/csv;charset=utf-8," 
      + headers.join(",") + "\n"
      + data.map(b => [
          `"${b.securityName}"`,
          `"${b.bondType}"`,
          `"${b.issuer || ''}"`,
          `"${b.owner_id}"`,
          b.valueAtCost,
          b.yield,
          b.coupon,
          b.maturityDate || ''
        ].join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "MyCFO_Bonds.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Bonds exported successfully!", "success");
  };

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

        const importedBonds = [];
        for (let i = 1; i < lines.length; i++) {
          const parts = parseCSVLine(lines[i]);
          if (parts.length < 5) continue;
          
          const [securityName, bondType, issuer, owner_id, valueAtCost, yieldVal, couponVal, maturityDate] = parts;
          importedBonds.push({
            id: genId(),
            securityName: securityName || "Unnamed Bond",
            bondType: bondType || "Government Bond",
            issuer: issuer || "",
            owner_id: owner_id || (owners[0]?.id || ""),
            valueAtCost: Number(valueAtCost) || 100000,
            valueAtMarket: Number(valueAtCost) || 100000,
            yield: Number(yieldVal) || 7.0,
            coupon: Number(couponVal) || Number(yieldVal) || 7.0,
            maturityDate: maturityDate || ""
          });
        }

        if (importedBonds.length === 0) {
          showToast("No valid records found in CSV", "error");
          return;
        }

        const updated = [...data, ...importedBonds];
        DB.set("bonds", updated);
        setData(updated);
        showToast(`Successfully imported ${importedBonds.length} bonds!`, "success");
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
      bondType: "Government Bond",
      securityName: "",
      issuer: "",
      valueAtCost: "",
      valueAtMarket: "",
      coupon: "",
      yield: "",
      maturityDate: ""
    });
    setShowDrawer(true);
  };

  const openEditDrawer = (bond) => {
    setEditing(bond);
    setErrors([]);
    setForm({
      ...bond
    });
    setShowDrawer(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setErrors([]);

    const requiredFields = ["securityName", "issuer", "owner_id", "valueAtCost", "yield"];
    const missing = requiredFields.filter(f => !form[f]);
    if (missing.length > 0) {
      setErrors(["Please fill in all required fields"]);
      showToast("Missing required fields", "error");
      return;
    }

    if (Number(form.valueAtCost) <= 0 || Number(form.yield) <= 0) {
      setErrors(["Face Value and Yield must be positive numbers greater than 0"]);
      showToast("Invalid numeric values", "error");
      return;
    }

    // Default coupon to yield if not specified
    const couponVal = form.coupon === "" ? form.yield : form.coupon;
    // Default current market value to valueAtCost if not specified
    const marketVal = form.valueAtMarket === "" ? form.valueAtCost : form.valueAtMarket;

    const currentList = DB.get("bonds") || [];
    let updatedList;
    if (editing) {
      updatedList = currentList.map(item => item.id === editing.id ? { 
        ...form, 
        coupon: couponVal,
        valueAtMarket: marketVal,
        id: editing.id 
      } : item);
    } else {
      updatedList = [...currentList, { 
        ...form, 
        coupon: couponVal,
        valueAtMarket: marketVal,
        id: genId() 
      }];
    }

    await DB.set("bonds", updatedList);
    setData(updatedList);
    setShowDrawer(false);
    showToast(editing ? "Bond asset updated successfully" : "Bond asset added successfully", "success");
  };

  const handleDeleteConfirm = async (id) => {
    const currentList = DB.get("bonds") || [];
    const updatedList = currentList.filter(item => item.id !== id);
    await DB.set("bonds", updatedList);
    setData(updatedList);
    setConfirmDeleteId(null);
    setShowDrawer(false);
    showToast("Bond asset deleted successfully", "success");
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
        .btn-outline {
          border: 1px solid #707974;
          color: #002d1f;
          background: #ffffff;
        }
        .btn-outline:hover {
          background-color: #f1f4f0;
        }
        .badge-govt {
          background-color: #b3efd4;
          color: #002116;
        }
        .badge-corp {
          background-color: #ffdad5;
          color: #370d09;
        }
        .badge-taxfree {
          background-color: #ffe080;
          color: #231b00;
        }
      `}</style>

      <div className="w-full px-4 md:px-8 py-6">
        
        {/* Hero Header */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Bonds</h1>
            <p className="text-sm text-[#404944] mt-1">
              Track fixed-income investments, coupon income, maturity schedules, and debt portfolio allocation.
            </p>
          </div>
          
          <div className="flex items-center gap-3">
            <button 
              onClick={handleExport}
              className="flex items-center gap-2.5 px-5 py-2.5 rounded-lg border border-[#bec9c2] text-[#002d1f] hover:bg-[#f1f4f0] transition-all bg-white font-bold text-xs shadow-sm cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg">download</span>
              Export
            </button>
            
            <label className="flex items-center gap-2.5 px-5 py-2.5 rounded-lg border border-[#bec9c2] text-[#002d1f] hover:bg-[#f1f4f0] transition-all bg-white font-bold text-xs shadow-sm cursor-pointer">
              <span className="material-symbols-outlined text-lg">upload_file</span>
              Import
              <input type="file" accept=".csv" onChange={handleImport} className="hidden" />
            </label>
            
            <button 
              onClick={openAddDrawer}
              className="flex items-center gap-2.5 px-5 py-2 bg-[#002d1f] text-white rounded-lg font-bold text-xs transition-transform active:scale-95 hover:bg-[#002116] shadow-md border-none cursor-pointer"
            >
              <span className="material-symbols-outlined text-xl">add</span>
              <div className="text-left leading-tight">
                <div>Add</div>
                <div>Bond</div>
              </div>
            </button>
          </div>
        </header>

        {/* KPI Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-8">
          
          {/* Portfolio Value */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between h-28">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Portfolio Value</p>
            <div className="flex flex-col">
              <span className="text-2xl font-black text-[#002d1f] tracking-tight">
                {formatIndianCurrency(totalMarket)}
              </span>
              <span className={`${totalGainLoss >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'} text-[10px] flex items-center mt-1 font-bold`}>
                <span className="material-symbols-outlined text-[12px] mr-1">
                  {totalGainLoss >= 0 ? 'trending_up' : 'trending_down'}
                </span>
                {totalGainLoss >= 0 ? '+' : ''}{gainLossPct.toFixed(2)}%
              </span>
            </div>
          </div>

          {/* Annual Coupon */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between h-28">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Annual Coupon</p>
            <div className="flex flex-col">
              <span className="text-2xl font-black text-[#191c1a] tracking-tight">
                {formatIndianCurrency(annualCoupon)}
              </span>
              <span className="text-[#404944] text-[10px] mt-1 font-medium">
                {formatIndianCurrency(monthlyAverageCoupon)}/mo avg
              </span>
            </div>
          </div>

          {/* Average Yield */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between h-28">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Average Yield</p>
            <div className="flex flex-col">
              <span className="text-2xl font-black text-[#725c00] tracking-tight">
                {averageYield.toFixed(2)}%
              </span>
              <span className="text-growth-indicator text-[10px] mt-1 font-bold">
                BM: 5.80%
              </span>
            </div>
          </div>

          {/* Upcoming Maturities */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#ba1a1a]/30 transition-all duration-300 flex flex-col justify-between h-28">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Upcoming Maturities</p>
            <div className="flex flex-col">
              <span className="text-2xl font-black text-[#ba1a1a] tracking-tight">
                {upcomingMaturitiesCount} {upcomingMaturitiesCount === 1 ? 'Bond' : 'Bonds'}
              </span>
              <span className="text-[#404944] text-[10px] mt-1 font-medium">
                {formatIndianCurrencyCompact(upcomingMaturitiesValue)} within 12m
              </span>
            </div>
          </div>

        </section>

        {/* Bento Grid */}
        <section className="bento-grid mb-10">
          
          {/* Left Column */}
          <div className="flex flex-col gap-6">
            
            {/* AI intelligence */}
            <div className="bg-primary-container text-on-primary-container rounded-xl p-6 shadow-md bg-[#002d1f]">
              <div className="flex items-center gap-3 mb-4 text-[#b3efd4]">
                <span className="material-symbols-outlined text-[20px]">psychology</span>
                <h3 className="font-label-md text-label-md uppercase tracking-wider font-extrabold text-xs">AI Bond Intelligence</h3>
              </div>
              <ul className="space-y-4">
                <li className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[20px] text-primary-fixed mt-1 text-[#b3efd4]">auto_awesome</span>
                  <p className="font-body-md text-body-md opacity-90 text-sm text-[#eff1ee]">
                    {data.length > 0 
                      ? `${govtPct}% of your debt allocation is placed in safe government and sovereign securities.` 
                      : "Government securities account for 62% of standard debt allocation, providing high safety."}
                  </p>
                </li>
                <li className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[20px] text-primary-fixed mt-1 text-[#b3efd4]">payments</span>
                  <p className="font-body-md text-body-md opacity-90 text-sm text-[#eff1ee]">
                    {data.length > 0
                      ? `Your annual coupon income is projected to deliver a steady average of ${formatIndianCurrency(monthlyAverageCoupon)} per month.`
                      : "Coupon income expected to increase by 14% next year based on reinvestment logic."}
                  </p>
                </li>
              </ul>
            </div>

            {/* Bond Allocation doughnut */}
            <div className="bg-white rounded-xl p-6 shadow-sm border border-[#e1e3e0]">
              <h3 className="font-label-md text-label-md text-on-surface-variant uppercase mb-6 flex items-center justify-between font-bold text-xs">
                Bond Allocation
                <span className="material-symbols-outlined text-primary cursor-pointer">info</span>
              </h3>
              <div className="flex flex-col md:flex-row items-center gap-10">
                <div className="relative w-40 h-40 flex items-center justify-center">
                  <svg width="160" height="160" viewBox="0 0 36 36" className="transform -rotate-90">
                    <circle cx="18" cy="18" r="16" fill="transparent" stroke="#f1f4f0" strokeWidth="4" />
                    {doughnutSectors.map((sector) => (
                      <circle
                        key={sector.name}
                        cx="18"
                        cy="18"
                        r="16"
                        fill="transparent"
                        stroke={sector.color}
                        strokeWidth="4.5"
                        strokeDasharray={sector.strokeDasharray}
                        strokeDashoffset={sector.strokeDashoffset}
                        className="transition-all duration-500"
                        title={`${sector.name}: ${sector.pct}%`}
                      />
                    ))}
                  </svg>
                  <div className="absolute flex flex-col items-center text-center">
                    <span className="font-numeric-data text-xl font-bold text-primary">{formatIndianCurrencyCompact(totalMarket)}</span>
                    <span className="font-caption-xs text-[10px] text-on-surface-variant uppercase font-semibold">Total</span>
                  </div>
                </div>
                
                <div className="flex-1 grid grid-cols-2 gap-4 text-xs font-semibold">
                  {doughnutSectors.map((sector) => (
                    <div key={sector.name} className="flex items-center gap-2.5 text-[#191c1a]">
                      <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: sector.color }} />
                      <span>{sector.name} ({sector.pct}%)</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

          </div>

          {/* Right Column */}
          <div className="flex flex-col gap-6">
            
            {/* Bonds Analysis */}
            <div className="bg-white rounded-xl p-6 shadow-sm border border-[#e1e3e0]">
              <div className="flex justify-between items-center mb-6">
                <h3 className="font-label-md text-label-md text-on-surface-variant uppercase font-bold text-xs">Bonds Analysis</h3>
                <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-[#b3efd4] font-caption-xs uppercase text-[10px] font-bold bg-[#002d1f]">
                  {data.length > 0 ? (averageYield >= 7.0 ? 'Robust' : 'Conservative') : 'Robust'}
                </span>
              </div>
              
              <div className="space-y-6 text-xs font-bold">
                
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-label-md text-[#404944]">Interest Coverage</span>
                    <span className="text-growth-indicator">{interestCoverageWidth >= 75 ? 'High' : interestCoverageWidth >= 45 ? 'Moderate' : 'Low'}</span>
                  </div>
                  <div className="h-2 bg-surface-container rounded-full overflow-hidden bg-[#f1f4f0]">
                    <div 
                      className="h-full transition-all duration-500 bg-[#004532]" 
                      style={{ width: `${data.length > 0 ? interestCoverageWidth : 85}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-label-md text-[#404944]">Default Risk</span>
                    <span className="text-on-surface-variant">{defaultRiskWidth <= 30 ? 'Low' : defaultRiskWidth <= 60 ? 'Moderate' : 'High'}</span>
                  </div>
                  <div className="h-2 bg-surface-container rounded-full overflow-hidden bg-[#f1f4f0]">
                    <div 
                      className="h-full transition-all duration-500 bg-[#97d3b9]" 
                      style={{ width: `${data.length > 0 ? defaultRiskWidth : 15}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-label-md text-[#404944]">Duration</span>
                    <span className="text-on-surface-variant">{durationWidth <= 30 ? 'Short' : durationWidth <= 60 ? 'Moderate' : 'Long'}</span>
                  </div>
                  <div className="h-2 bg-surface-container rounded-full overflow-hidden bg-[#f1f4f0]">
                    <div 
                      className="h-full transition-all duration-500 bg-[#2f6953]" 
                      style={{ width: `${data.length > 0 ? durationWidth : 45}%` }}
                    />
                  </div>
                </div>

              </div>
              <p className="mt-6 font-caption-xs text-caption-xs text-on-surface-variant uppercase text-[9px] font-bold tracking-wider">
                Portfolio Consensus: {data.length > 0 ? (averageYield >= 7.0 ? 'Robust' : 'Conservative') : 'Robust'}
              </p>
            </div>

            {/* Ownership Distribution */}
            <div className="bg-white rounded-xl p-6 shadow-sm border border-[#e1e3e0]">
              <h3 className="font-label-md text-label-md text-on-surface-variant uppercase mb-6 font-bold text-xs">Ownership Distribution</h3>
              <div className="space-y-6">
                
                {ownershipData.map((item) => (
                  <div key={item.owner.id} className="flex items-center gap-4 text-xs font-semibold">
                    <img 
                      alt={`${item.owner.name} profile`} 
                      className="w-10 h-10 rounded-full border border-outline-variant object-cover" 
                      src={getOwnerAvatar(item.owner.name)}
                      onError={(e) => {
                        e.target.style.display = 'none';
                        e.target.nextSibling.style.display = 'flex';
                      }}
                    />
                    <div className="w-10 h-10 rounded-full bg-[#004532]/10 text-[#004532] flex items-center justify-center font-extrabold text-xs" style={{ display: 'none' }}>
                      {item.initials}
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between mb-1">
                        <span className="font-label-md text-[#191c1a]">{item.owner.name}</span>
                        <span className="font-numeric-data text-[#191c1a]">{formatIndianCurrencyCompact(item.amt)}</span>
                      </div>
                      <div className="h-2 bg-surface-container rounded-full overflow-hidden bg-[#f1f4f0]">
                        <div 
                          className="h-full transition-all duration-500" 
                          style={{ 
                            width: `${item.pct}%`,
                            backgroundColor: item.owner.name.toLowerCase().includes("father") ? "#004532" :
                                            item.owner.name.toLowerCase().includes("mother") ? "#2f6953" : "#97d3b9"
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}

                {owners.length === 0 && (
                  <div className="text-center py-4 text-xs text-on-surface-variant italic">
                    No family members recorded.
                  </div>
                )}

              </div>
            </div>

          </div>

        </section>

        {/* Bond Holdings Table */}
        <section className="mb-10">
          <div className="bg-white rounded-xl shadow-sm border border-[#e1e3e0] overflow-hidden">
            
            <div className="p-6 border-b border-[#e1e3e0] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <h3 className="font-headline-md text-headline-md text-primary text-xl font-bold tracking-tight">Bond Holdings</h3>
              <div className="relative w-full sm:w-64">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]">search</span>
                <input 
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-10 pr-4 py-2 bg-[#f8faf6] border border-[#e1e3e0] rounded-full text-xs font-semibold focus:ring-primary focus:border-primary w-full outline-none" 
                  placeholder="Search issuers..." 
                  type="text"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                
                <thead>
                  <tr className="bg-surface-container-low border-b border-outline-variant/30">
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">Bond Name</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">Issuer</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">Owner</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">Coupon</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant text-right">Face Value</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant text-right">Yield</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant text-right">Maturity</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant text-right">Gain/Loss</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-outline-variant/20">
                  {filteredBonds.map((bond) => {
                    const ownerNameText = ownerName(bond.owner_id, owners);
                    const gainVal = Number(bond.valueAtMarket || 0) - Number(bond.valueAtCost || 0);
                    
                    return (
                      <tr 
                        key={bond.id} 
                        onClick={() => openEditDrawer(bond)}
                        className="hover:bg-surface-container-low transition-colors group cursor-pointer text-xs font-semibold"
                      >
                        <td className="px-6 py-4 text-left">
                          <div className="flex flex-col">
                            <span className="font-bold text-[#191c1a] text-sm">{bond.securityName}</span>
                            <span className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider mt-0.5">{bond.bondType}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-left font-semibold text-[#191c1a]">{bond.issuer || '—'}</td>
                        <td className="px-6 py-4 text-left">
                          <span className={`px-2.5 py-0.5 rounded-full font-bold text-[9px] uppercase tracking-wider ${getOwnerBadgeStyle(ownerNameText)}`}>
                            {ownerNameText.toUpperCase()}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-left font-mono font-semibold text-[#191c1a]">{Number(bond.coupon).toFixed(2)}%</td>
                        <td className="px-6 py-4 text-right font-mono font-bold text-[#191c1a]">{formatIndianCurrency(bond.valueAtCost)}</td>
                        <td className="px-6 py-4 text-right font-mono font-semibold text-[#191c1a]">{Number(bond.yield).toFixed(2)}%</td>
                        <td className="px-6 py-4 text-right font-mono font-semibold text-[#191c1a]">
                          {bond.maturityDate ? new Date(bond.maturityDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Perpetual'}
                        </td>
                        <td className="px-6 py-4 text-right font-mono font-bold">
                          <span className={gainVal >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'}>
                            {gainVal >= 0 ? '+' : ''}{formatIndianCurrency(gainVal)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredBonds.length === 0 && (
                    <tr>
                      <td colSpan="8" className="px-6 py-8 text-center text-xs text-on-surface-variant italic">
                        No bonds found matching your search. Click "Add Bond" to record a new asset.
                      </td>
                    </tr>
                  )}

                </tbody>

              </table>
            </div>

          </div>
        </section>

        {/* Projection Section */}
        <section className="mb-10">
          <div className="bg-white rounded-xl p-6 shadow-sm border border-[#e1e3e0]">
            
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-label-md text-label-md text-on-surface-variant uppercase font-bold text-xs">Fixed Income Growth Projection</h3>
              <div className="flex gap-2">
                <button 
                  onClick={() => setProjectionTab("growth")}
                  className={`px-3 py-1 font-bold text-[10px] rounded-full uppercase tracking-wider transition-all border-none cursor-pointer ${
                    projectionTab === 'growth' ? 'bg-[#002d1f] text-white' : 'bg-[#f1f4f0] text-[#191c1a]'
                  }`}
                >
                  Growth
                </button>
                <button 
                  onClick={() => setProjectionTab("capital")}
                  className={`px-3 py-1 font-bold text-[10px] rounded-full uppercase tracking-wider transition-all border-none cursor-pointer ${
                    projectionTab === 'capital' ? 'bg-[#002d1f] text-white' : 'bg-[#f1f4f0] text-[#191c1a]'
                  }`}
                >
                  Capital
                </button>
              </div>
            </div>

            {/* Projection Chart */}
            <div className="h-64 flex items-end justify-between gap-6 px-4 pt-6 border-b border-[#e1e3e0]/40">
              {growthProjections.map((proj) => {
                const totalProjVal = proj.total;
                const maxVal = growthProjections[2].total || 100000;
                
                // Stack percentages
                const prPct = totalProjVal > 0 ? (proj.principal / maxVal) * 100 : 0;
                const intPct = totalProjVal > 0 ? (proj.interest / maxVal) * 100 : 0;

                return (
                  <div key={proj.years} className="flex-1 flex flex-col items-center gap-2 group cursor-pointer">
                    
                    {/* Stacked bar */}
                    <div className="w-full bg-[#f1f4f0] rounded-t-lg relative flex flex-col justify-end h-48 hover:shadow-lg transition-all duration-300" style={{ transform: 'translateY(0px)' }}>
                      {projectionTab === 'growth' ? (
                        <>
                          <div 
                            className="w-full bg-[#004532] opacity-30 transition-all duration-500" 
                            style={{ height: `${intPct}%` }}
                            title={`Interest: ${formatIndianCurrency(proj.interest)}`}
                          />
                          <div 
                            className="w-full bg-[#004532] rounded-t-lg transition-all duration-500" 
                            style={{ height: `${prPct}%` }}
                            title={`Principal: ${formatIndianCurrency(proj.principal)}`}
                          />
                        </>
                      ) : (
                        <div 
                          className="w-full bg-[#004532] rounded-t-lg transition-all duration-500" 
                          style={{ height: `${(totalProjVal / maxVal) * 100}%` }}
                          title={`Total Capital: ${formatIndianCurrency(proj.total)}`}
                        />
                      )}
                    </div>
                    
                    <span className="font-label-sm text-label-sm font-bold text-[#191c1a]">{proj.years}</span>
                    <span className="font-numeric-data text-label-sm text-[#404944]">{formatIndianCurrencyCompact(totalProjVal)}</span>
                  </div>
                );
              })}
            </div>

            {/* Legend */}
            <div className="mt-6 flex gap-6 text-on-surface-variant font-caption-xs text-caption-xs items-center uppercase text-[10px] font-bold tracking-wider text-[#404944]">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-[#004532] rounded-sm"></div> 
                Principal Invested
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-[#004532] opacity-30 rounded-sm"></div> 
                Compounded Interest
              </div>
            </div>

          </div>
        </section>

      </div>

      {/* Drawer Form Modal */}
      <div className={`fixed inset-0 z-[100] flex justify-end transition-opacity duration-300 ${showDrawer ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        {/* Overlay */}
        <div 
          className="absolute inset-0 bg-black/40 backdrop-blur-sm"
          onClick={() => setShowDrawer(false)}
        />
        
        {/* Drawer content */}
        <div className={`relative w-full max-w-md bg-white shadow-2xl h-full flex flex-col transition-transform duration-300 ease-in-out overflow-y-auto z-10 border-l border-[#bec9c2] ${showDrawer ? 'translate-x-0' : 'translate-x-full'}`}>
            
            {/* Header */}
            <div className="p-6 border-b border-[#e1e3e0] flex items-center justify-between bg-[#f1f4f0] sticky top-0 z-10">
              <div>
                <h2 className="text-xl font-bold text-[#002d1f] m-0">
                  {editing ? "Edit Bond Asset" : "Add New Bond Asset"}
                </h2>
              </div>
              <button
                type="button"
                className="p-2 hover:bg-[#e6e9e5] rounded-full transition-all active:scale-95 border-none bg-transparent cursor-pointer flex items-center text-[#404944]"
                onClick={() => setShowDrawer(false)}
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {/* Form */}
            <div className="p-6 flex-grow">
              {errors.length > 0 && (
                <div className="mb-6 p-4 bg-[#ffdad6] border border-[#ba1a1a]/20 rounded-lg text-xs font-semibold text-[#ba1a1a] space-y-1">
                  {errors.map((err, idx) => (
                    <div key={idx}>• {err}</div>
                  ))}
                </div>
              )}

              <form onSubmit={handleFormSubmit} className="flex flex-col gap-6 text-xs font-semibold">
                
                {/* Bond Name & Issuer */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider">Bond Name *</label>
                  <input
                    type="text"
                    value={form.securityName}
                    onChange={e => setForm({ ...form, securityName: e.target.value })}
                    placeholder="e.g. 8.20% NHAI Series II"
                    className="w-full p-3 bg-[#f8faf6] border border-[#e1e3e0] rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                    required
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider">Issuer *</label>
                  <input
                    type="text"
                    value={form.issuer}
                    onChange={e => setForm({ ...form, issuer: e.target.value })}
                    placeholder="e.g. NHAI"
                    className="w-full p-3 bg-[#f8faf6] border border-[#e1e3e0] rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                    required
                  />
                </div>

                {/* Face Value & Coupon & Yield */}
                <div className="grid grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1.5 col-span-1">
                    <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider">Face Value *</label>
                    <input
                      type="number"
                      value={form.valueAtCost}
                      onChange={e => setForm({ ...form, valueAtCost: e.target.value, valueAtMarket: form.valueAtMarket || e.target.value })}
                      placeholder="0.00"
                      className="w-full p-3 bg-[#f8faf6] border border-[#e1e3e0] rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                      required
                    />
                  </div>

                  <div className="flex flex-col gap-1.5 col-span-1">
                    <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider">Coupon (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={form.coupon}
                      onChange={e => setForm({ ...form, coupon: e.target.value })}
                      placeholder="0.00"
                      className="w-full p-3 bg-[#f8faf6] border border-[#e1e3e0] rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5 col-span-1">
                    <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider">Yield (%) *</label>
                    <input
                      type="number"
                      step="0.01"
                      value={form.yield}
                      onChange={e => setForm({ ...form, yield: e.target.value })}
                      placeholder="0.00"
                      className="w-full p-3 bg-[#f8faf6] border border-[#e1e3e0] rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                      required
                    />
                  </div>
                </div>

                {/* Market Value & Maturity Date */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider">Current Market Value</label>
                    <input
                      type="number"
                      value={form.valueAtMarket}
                      onChange={e => setForm({ ...form, valueAtMarket: e.target.value })}
                      placeholder="Same as face value if blank"
                      className="w-full p-3 bg-[#f8faf6] border border-[#e1e3e0] rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider">Maturity Date</label>
                    <input
                      type="date"
                      value={form.maturityDate}
                      onChange={e => setForm({ ...form, maturityDate: e.target.value })}
                      className="w-full p-3 bg-[#f8faf6] border border-[#e1e3e0] rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                  </div>
                </div>

                {/* Owner & Category */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider">Owner *</label>
                    <select
                      value={form.owner_id}
                      onChange={e => setForm({ ...form, owner_id: e.target.value })}
                      className="w-full p-3 bg-[#f8faf6] border border-[#e1e3e0] rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                      required
                    >
                      <option value="">Select Owner</option>
                      {owners.map(o => (
                        <option key={o.id} value={o.id}>{o.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#404944] uppercase tracking-wider">Category</label>
                    <select
                      value={form.bondType}
                      onChange={e => setForm({ ...form, bondType: e.target.value })}
                      className="w-full p-3 bg-[#f8faf6] border border-[#e1e3e0] rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                    >
                      <option value="Government Bond">Government Bond</option>
                      <option value="Corporate Debt">Corporate Debt</option>
                      <option value="Tax-Free Bond">Tax-Free Bond</option>
                      <option value="RBI Sovereign">RBI Sovereign</option>
                    </select>
                  </div>
                </div>

                <div className="text-[10px] text-[#3f4944] italic mt-2">
                  * Denotes a required field for correct portfolio metrics. Leave maturity date empty for Perpetual bonds.
                </div>

                {/* Actions */}
                <div className="flex items-center gap-3 pt-6 border-t border-[#e1e3e0] mt-4">
                  {editing && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(editing.id)}
                      className="px-4 py-2 bg-white border border-[#ba1a1a] text-[#ba1a1a] hover:bg-[#ba1a1a]/5 font-bold rounded-lg transition-all text-xs cursor-pointer mr-auto border-solid"
                    >
                      Delete Bond
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowDrawer(false)}
                    className="px-5 py-2 bg-white border border-[#bec9c2] text-[#191c1a] hover:bg-[#f1f4f0] font-bold rounded-lg transition-all text-xs cursor-pointer border-solid"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2 bg-[#004532] text-white hover:bg-[#065f46] font-bold rounded-lg transition-all text-xs cursor-pointer border-none shadow bg-primary hover:bg-[#003627]"
                  >
                    {editing ? "Save Changes" : "Save Asset"}
                  </button>
                </div>

              </form>
            </div>

        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <ConfirmDialog
          msg="Are you sure you want to delete this Bond asset? This action cannot be undone."
          onConfirm={() => handleDeleteConfirm(confirmDeleteId)}
          onCancel={() => setConfirmDeleteId(null)}
        />
      )}

    </div>
  );
}
