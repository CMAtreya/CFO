import { useState, useEffect, useMemo, useContext } from 'react';
import { theme } from '../utils/constants';
import { DB } from '../utils/db';
import { today, genId, daysUntil, fmtDaysUntil, parseCSVLine } from '../utils/formatters';
import { ConfirmDialog, ownerName, SectionNavigationContext } from './SharedComponents';

// Format currency using Indian number system (e.g., ₹21,25,400 or ₹1,29,547.00)
const formatIndianCurrency = (value, showSymbol = true, decimals = 0) => {
  const num = Number(value) || 0;
  const formatted = num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return showSymbol ? `₹${formatted}` : formatted;
};




// Helper to calculate linear accrued value down to the millisecond
const getLiveAccruedValue = (fd) => {
  const principal = Number(fd.principal) || 0;
  const rate = Number(fd.rate) || 0;
  const start = new Date(fd.investedDate).getTime();
  const end = new Date(fd.maturityDate).getTime();
  const now = Date.now();

  if (now <= start) return principal;

  const maturityAmt = Number(fd.maturityAmt) || (principal + (principal * (rate / 100) * ((end - start) / (365 * 24 * 3600 * 1000))));

  if (now >= end) return maturityAmt;

  const total = end - start;
  const elapsed = now - start;

  return principal + (maturityAmt - principal) * (elapsed / total);
};

const getBankStyle = (bankName, index) => {
  const name = bankName.toLowerCase();
  if (name.includes("icici")) {
    return { icon: "account_balance", bg: "bg-[#a6f2d1] text-[#00513b]", iconBg: "bg-[#065f46]/20" };
  } else if (name.includes("dbs")) {
    return { icon: "payments", bg: "bg-[#ffe081] text-[#564500]", iconBg: "bg-[#725c00]/20" };
  } else if (name.includes("yes")) {
    return { icon: "account_balance_wallet", bg: "bg-[#ffdad6] text-[#73332f]", iconBg: "bg-[#823f3a]/20" };
  } else if (name.includes("shriram")) {
    return { icon: "apartment", bg: "bg-[#e6e9e5] text-[#181c1a]", iconBg: "bg-[#3f4944]/20" };
  } else {
    const iconList = ["account_balance", "payments", "account_balance_wallet", "apartment"];
    const bgList = ["bg-[#a6f2d1] text-[#00513b]", "bg-[#ffe081] text-[#564500]", "bg-[#ffdad6] text-[#73332f]", "bg-[#e6e9e5] text-[#181c1a]"];
    const iconBgList = ["bg-[#065f46]/20", "bg-[#725c00]/20", "bg-[#823f3a]/20", "bg-[#3f4944]/20"];
    const idx = index % 4;
    return {
      icon: iconList[idx],
      bg: bgList[idx],
      iconBg: iconBgList[idx]
    };
  }
};

const INITIAL_FORM = {
  bankName: "",
  category: "Bank FD",
  fdNo: "",
  owner_id: "",
  nominee: "",
  principal: "",
  maturityAmt: "",
  rate: "",
  cumulative: 1,
  investedDate: today(),
  maturityDate: ""
};

export default function FDSection({ owners: dbOwners, showToast }) {
  const [fds, setFds] = useState([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedFD, setSelectedFD] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formErrors, setFormErrors] = useState([]);
  
  // Ticking state for live updates
  const [liveTime, setLiveTime] = useState(Date.now());
  const [activeMemberIndex, setActiveMemberIndex] = useState(0);
  const [expandedCards, setExpandedCards] = useState({});

  const { goBack } = useContext(SectionNavigationContext) || {};

  // Fetch FD rows
  const loadFds = () => {
    const data = DB.get("fd") || [];
    setFds(data);
  };

  useEffect(() => {
    loadFds();
    const interval = setInterval(loadFds, 2000);
    return () => clearInterval(interval);
  }, []);

  // Set up 1-second live ticker interval
  useEffect(() => {
    const timer = setInterval(() => {
      setLiveTime(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const owners = useMemo(() => {
    return dbOwners || [];
  }, [dbOwners]);

  // Unified list of active Fixed Deposits
  const activeFds = useMemo(() => {
    return fds || [];
  }, [fds]);

  // Compute live accrued values
  const fdsWithLiveAccruals = useMemo(() => {
    return activeFds.map(fd => ({
      ...fd,
      liveValue: getLiveAccruedValue(fd)
    }));
  }, [activeFds, liveTime]);

  // Summary Metrics calculations
  const summaryMetrics = useMemo(() => {
    const totalInvested = fdsWithLiveAccruals.reduce((sum, fd) => sum + (Number(fd.principal) || 0), 0);
    const liveTotalInvested = fdsWithLiveAccruals.reduce((sum, fd) => sum + fd.liveValue, 0);
    const weightedRateSum = fdsWithLiveAccruals.reduce((sum, fd) => sum + (Number(fd.principal) || 0) * (Number(fd.rate) || 0), 0);
    const avgRate = totalInvested > 0 ? (weightedRateSum / totalInvested) : 7.42;

    // Next Maturity
    const now = new Date();
    const upcoming = fdsWithLiveAccruals
      .filter(fd => fd.maturityDate && new Date(fd.maturityDate) >= now)
      .sort((a, b) => new Date(a.maturityDate) - new Date(b.maturityDate))[0];

    const daysLeft = upcoming ? daysUntil(upcoming.maturityDate) : null;

    return {
      totalInvested,
      liveTotalInvested,
      avgRate,
      nextMaturity: upcoming,
      nextMaturityDays: daysLeft
    };
  }, [fdsWithLiveAccruals]);

  // Liquidity Matrix Data Preparation
  const liquidityMatrix = useMemo(() => {
    const banks = [...new Set(activeFds.map(fd => fd.bankName).filter(Boolean))];
    if (banks.length === 0) banks.push("Chase Bank", "HDFC Bank", "SC Bank");

    const rows = owners.map(owner => {
      const ownerFds = activeFds.filter(fd => String(fd.owner_id) === String(owner.id));
      const bankContributions = banks.map(bank => {
        const sum = ownerFds
          .filter(fd => fd.bankName === bank)
          .reduce((s, fd) => s + (Number(fd.principal) || 0), 0);
        return { bank, sum };
      });
      const total = ownerFds.reduce((s, fd) => s + (Number(fd.principal) || 0), 0);
      
      // Initials for avatar
      const initials = (owner.name || "").split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2) || "FM";

      return {
        owner,
        initials,
        bankContributions,
        total
      };
    });

    const bankTotals = banks.map(bank => {
      const sum = activeFds
        .filter(fd => fd.bankName === bank)
        .reduce((s, fd) => s + (Number(fd.principal) || 0), 0);
      return { bank, sum };
    });

    const grandTotal = activeFds.reduce((s, fd) => s + (Number(fd.principal) || 0), 0);

    return {
      banks,
      rows,
      bankTotals,
      grandTotal
    };
  }, [activeFds, owners]);

  // Concentration alert logic
  const concentrationAlert = useMemo(() => {
    if (activeFds.length === 0) return null;
    const totals = activeFds.reduce((acc, fd) => {
      acc[fd.bankName] = (acc[fd.bankName] || 0) + (Number(fd.principal) || 0);
      return acc;
    }, {});

    const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    const topBank = sorted[0];
    const secondBank = sorted[1];
    
    const totalInvested = summaryMetrics.totalInvested || 1;
    const topPct = topBank ? (topBank[1] / totalInvested) * 100 : 0;
    const secondPct = secondBank ? (secondBank[1] / totalInvested) * 100 : 0;
    const remainingPct = 100 - topPct - secondPct;

    return {
      topBankName: topBank ? topBank[0] : "None",
      topPct: Math.round(topPct),
      secondBankName: secondBank ? secondBank[0] : null,
      secondPct: Math.round(secondPct),
      remainingPct: Math.round(remainingPct)
    };
  }, [activeFds, summaryMetrics.totalInvested]);

  // Yield map interest flow calculations
  const yieldMapData = useMemo(() => {
    const currentMember = owners[activeMemberIndex] || owners[0] || { id: 'default', name: 'Jonathan' };
    const memberFds = activeFds.filter(fd => String(fd.owner_id) === String(currentMember.id));

    const interestByBank = memberFds.reduce((acc, fd) => {
      const interest = (Number(fd.principal) || 0) * (Number(fd.rate) || 0) / 100;
      acc[fd.bankName] = (acc[fd.bankName] || 0) + interest;
      return acc;
    }, {});

    const totalInterest = Object.values(interestByBank).reduce((sum, val) => sum + val, 0);

    return {
      member: currentMember,
      interestByBank,
      totalInterest
    };
  }, [activeFds, owners, activeMemberIndex]);

  // Folder bank groupings
  const bankFolders = useMemo(() => {
    const grouped = activeFds.reduce((acc, fd) => {
      if (!acc[fd.bankName]) acc[fd.bankName] = [];
      acc[fd.bankName].push(fd);
      return acc;
    }, {});

    return Object.entries(grouped).map(([bankName, bankFds], index) => {
      const style = getBankStyle(bankName, index);
      return {
        bankName,
        fds: bankFds,
        activeEntries: bankFds.length,
        style
      };
    });
  }, [activeFds]);

  // Yield recommendation
  const yieldOptimizationRecommend = useMemo(() => {
    if (activeFds.length === 0) return null;
    const sorted = [...activeFds].sort((a, b) => Number(a.rate) - Number(b.rate));
    const lowest = sorted[0];
    const diff = 7.90 - Number(lowest.rate);
    const extraInterest = Number(lowest.principal) * (diff / 100);

    return {
      fd: lowest,
      diff,
      extraInterest
    };
  }, [activeFds]);

  // Maturity timeline list
  const timelineMaturities = useMemo(() => {
    const now = new Date();
    return [...fdsWithLiveAccruals]
      .filter(fd => fd.maturityDate && new Date(fd.maturityDate) >= now)
      .sort((a, b) => new Date(a.maturityDate) - new Date(b.maturityDate))
      .slice(0, 4);
  }, [fdsWithLiveAccruals]);

  // Donut chart calculations
  const donutChartData = useMemo(() => {
    const totalsByBank = activeFds.reduce((acc, fd) => {
      acc[fd.bankName] = (acc[fd.bankName] || 0) + (Number(fd.principal) || 0);
      return acc;
    }, {});

    const sorted = Object.entries(totalsByBank).sort((a, b) => b[1] - a[1]);
    const colors = ["#004532", "#725c00", "#652925", "#bec9c2"];

    let total = summaryMetrics.totalInvested || 1;
    let cumPercent = 0;

    const sectors = sorted.map(([bankName, value], idx) => {
      const pct = (value / total) * 100;
      const strokeDasharray = `${pct.toFixed(1)} 100`;
      const strokeDashoffset = `-${cumPercent.toFixed(1)}`;
      cumPercent += pct;

      return {
        bankName,
        value,
        pct: Math.round(pct),
        strokeDasharray,
        strokeDashoffset,
        color: colors[idx % colors.length]
      };
    });

    const topBank = sorted[0] ? sorted[0][0] : "—";

    return {
      sectors,
      topBank
    };
  }, [activeFds, summaryMetrics.totalInvested]);

  // Actions & CRUD handlers
  const openAddDrawer = () => {
    setSelectedFD(null);
    setForm(INITIAL_FORM);
    setFormErrors([]);
    setDrawerOpen(true);
  };

  const openEditDrawer = (fd) => {
    setSelectedFD(fd);
    setForm(fd);
    setFormErrors([]);
    setDrawerOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormErrors([]);

    const requiredFields = ["bankName", "fdNo", "owner_id", "principal", "maturityAmt", "rate", "investedDate", "maturityDate"];
    const missing = requiredFields.filter(f => !form[f]);
    if (missing.length > 0) {
      setFormErrors(["Please fill in all required fields"]);
      showToast("Missing required fields", "error");
      return;
    }

    if (Number(form.principal) <= 0 || Number(form.maturityAmt) <= 0 || Number(form.rate) <= 0) {
      setFormErrors(["Amounts and interest rates must be positive numbers"]);
      showToast("Invalid numeric values", "error");
      return;
    }

    if (new Date(form.maturityDate) <= new Date(form.investedDate)) {
      setFormErrors(["Maturity date must be after the investment date"]);
      showToast("Invalid date range", "error");
      return;
    }

    // Check duplicate receipt numbers
    const currentList = DB.get("fd") || [];
    const duplicate = currentList.some(item => item.fdNo === form.fdNo && item.id !== (selectedFD?.id || ""));
    if (duplicate) {
      setFormErrors(["A Fixed Deposit with this receipt number already exists"]);
      showToast("Duplicate FD Receipt", "error");
      return;
    }

    let updatedList;
    if (selectedFD) {
      updatedList = currentList.map(item => item.id === selectedFD.id ? { ...form, id: selectedFD.id } : item);
    } else {
      updatedList = [...currentList, { ...form, id: genId() }];
    }

    await DB.set("fd", updatedList);
    setFds(updatedList);
    setDrawerOpen(false);
    showToast(selectedFD ? "Fixed Deposit updated successfully" : "Fixed Deposit added successfully", "success");
  };

  const handleDeleteConfirm = async (id) => {
    const currentList = DB.get("fd") || [];
    const updatedList = currentList.filter(item => item.id !== id);
    await DB.set("fd", updatedList);
    setFds(updatedList);
    setDeleteId(null);
    setDrawerOpen(false);
    showToast("Fixed Deposit deleted successfully", "success");
  };

  const toggleDetails = (id) => {
    setExpandedCards(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const handleExport = () => {
    if (fds.length === 0) {
      showToast("No fixed deposits to export", "info");
      return;
    }
    const headers = ["Bank Name", "Category", "FD Number", "Owner ID", "Nominee", "Principal", "Maturity Amount", "Interest Rate", "Cumulative", "Invested Date", "Maturity Date"];
    const csvContent = "data:text/csv;charset=utf-8," 
      + headers.join(",") + "\n"
      + fds.map(item => [
          `"${item.bankName}"`,
          `"${item.category || "Bank FD"}"`,
          `"${item.fdNo}"`,
          `"${item.owner_id}"`,
          `"${item.nominee || ""}"`,
          item.principal,
          item.maturityAmt,
          item.rate,
          item.cumulative || 1,
          `"${item.investedDate || ""}"`,
          `"${item.maturityDate || ""}"`
        ].join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "MyCFO_FDs.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Fixed Deposits exported successfully!", "success");
  };

  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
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
          if (parts.length < 8) continue;
          
          const [bankName, category, fdNo, owner_id, nominee, principal, maturityAmt, rate, cumulative, investedDate, maturityDate] = parts;
          importedItems.push({
            id: genId(),
            bankName: bankName || "Unnamed Bank",
            category: category || "Bank FD",
            fdNo: fdNo || "",
            owner_id: owner_id || (owners[0]?.id || ""),
            nominee: nominee || "",
            principal: Number(principal) || 0,
            maturityAmt: Number(maturityAmt) || 0,
            rate: Number(rate) || 0,
            cumulative: Number(cumulative) || 1,
            investedDate: investedDate || today(),
            maturityDate: maturityDate || ""
          });
        }

        if (importedItems.length === 0) {
          showToast("No valid records found in CSV", "error");
          return;
        }

        const updated = [...fds, ...importedItems];
        await DB.set("fd", updated);
        setFds(updated);
        showToast(`Successfully imported ${importedItems.length} Fixed Deposits!`, "success");
      } catch (err) {
        showToast("Error parsing CSV: " + err.message, "error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <div className="bg-[#f7faf6] min-h-screen text-[#181c1a] antialiased -mt-10 font-sans">
      <style>{`
        .mini-pulse {
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          border-left: 3px solid transparent;
        }
        .mini-pulse:hover {
          transform: translateY(-4px);
          border-left-color: #004532;
          box-shadow: 0 12px 24px -8px rgba(0,0,0,0.08);
        }
        .yield-transition {
          transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .ledger-row {
          transition: all 0.2s ease;
        }
        .ledger-row:hover {
          background-color: #f1f4f0;
        }
        .details-content {
          max-height: 0;
          overflow: hidden;
          transition: max-height 0.3s ease-out;
        }
        .details-content.expanded {
          max-height: 500px;
        }
        .chevron-icon {
          transition: transform 0.3s ease-in-out;
        }
        .chevron-icon.rotated {
          transform: rotate(180deg);
        }
      `}</style>

      {/* Page wrapper */}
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
          <span className="text-primary font-bold">Fixed Deposits</span>
        </nav>

        {/* Hero Header */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Fixed Deposits</h1>
            <p className="text-sm text-[#404944] mt-1">Algorithmic management of fixed-term yields and maturity timelines.</p>
          </div>
          
          <div className="flex items-center gap-3">
            <button 
              type="button"
              onClick={handleExport}
              className="flex items-center gap-2 px-4 py-2 border border-solid border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-primary hover:bg-[#f1f4f0] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">download</span>
              Export Report
            </button>
            
            <label className="flex items-center gap-2 px-4 py-2 border border-solid border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-primary hover:bg-[#f1f4f0] cursor-pointer">
              <span className="material-symbols-outlined text-[18px]">upload_file</span>
              Import Holdings
              <input type="file" accept=".csv" onChange={handleImport} className="hidden" />
            </label>

            <button 
              type="button"
              className="flex items-center gap-2 px-6 py-2.5 bg-[#004532] text-white rounded-full font-bold hover:bg-[#065f46] hover:-translate-y-0.5 hover:shadow-lg active:scale-95 transition-all shadow-md cursor-pointer border-none group text-sm"
              onClick={openAddDrawer}
            >
              <span className="material-symbols-outlined text-[18px] transition-transform group-hover:rotate-90">add</span>
              <span>Add Fixed Deposit</span>
            </button>
          </div>
        </header>

        {/* Summary Metric Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          
          {/* Card 1 */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Invested Value</p>
            <h3 className="text-2xl font-black text-[#002d1f] tracking-tight transition-all duration-300">
              {formatIndianCurrency(summaryMetrics.liveTotalInvested, true, 2)}
            </h3>
            <div className="flex items-center gap-1 text-[#004532] mt-2 font-bold text-[10px]">
              <span className="material-symbols-outlined text-[14px]">trending_up</span>
              <span>+4.2% YoY</span>
            </div>
          </div>

          {/* Card 2 */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Avg. Interest Rate</p>
            <h3 className="text-2xl font-black text-[#725c00] tracking-tight">
              {summaryMetrics.avgRate.toFixed(2)}%
            </h3>
            <p className="text-[#404944] text-[10px] mt-2 font-semibold">Weighted average</p>
          </div>

          {/* Card 3 */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#ba1a1a]/30 transition-all duration-300">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Next Maturity</p>
            {summaryMetrics.nextMaturity ? (
              <>
                <h3 className="text-2xl font-black text-[#ba1a1a] tracking-tight">
                  {summaryMetrics.nextMaturityDays} Days
                </h3>
                <p className="text-[#404944] text-[10px] mt-2 font-semibold truncate">
                  {summaryMetrics.nextMaturity.bankName} • {formatIndianCurrency(summaryMetrics.nextMaturity.principal)}
                </p>
              </>
            ) : (
              <>
                <h3 className="text-2xl font-black text-[#ba1a1a] tracking-tight">—</h3>
                <p className="text-[#404944] text-[10px] mt-2 font-semibold">No active maturities</p>
              </>
            )}
          </div>

        </div>

        {/* Concentration Intelligence Alert Panel */}
        {concentrationAlert && (
          <div className="bg-white border border-[#bec9c2] p-6 rounded-2xl mb-10 shadow-sm transition-all hover:shadow-md">
            <div className="flex items-center gap-2 mb-4 text-[#004532]">
              <span className="material-symbols-outlined">psychology</span>
              <h2 className="font-bold text-lg">Concentration Intelligence</h2>
            </div>
            
            <div className="bg-[#004532]/5 border border-[#004532]/10 p-4 rounded-xl mb-6">
              <div className="flex items-start gap-3 text-sm">
                <span className="material-symbols-outlined text-[#004532]">warning</span>
                <p className="text-[#181c1a] font-medium">
                  <span className="text-[#004532] font-bold">
                    {concentrationAlert.topPct >= 35 ? "High Concentration Alert:" : "Balanced Concentration:"}
                  </span>{" "}
                  {concentrationAlert.topPct}% of total FD liquidity is currently concentrated in {concentrationAlert.topBankName}.
                </p>
              </div>
            </div>

            <ul className="space-y-3 pl-0 list-none m-0 text-sm">
              <li className="flex items-start gap-3">
                <span className="material-symbols-outlined text-[#004532] text-[20px] mt-0.5">check_circle</span>
                <p className="text-[#3f4944]">
                  {concentrationAlert.topPct >= 35 
                    ? "Portfolio diversification is currently sub-optimal with a heavy reliance on single-issuer instruments."
                    : "Portfolio diversification is currently within standard risk-mitigation limits."}
                </p>
              </li>
              {concentrationAlert.secondBankName && (
                <li className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[#004532] text-[20px] mt-0.5">check_circle</span>
                  <p className="text-[#3f4944]">
                    {concentrationAlert.secondBankName} holds {concentrationAlert.secondPct}% of total assets, providing a moderate secondary buffer.
                  </p>
                </li>
              )}
              {concentrationAlert.remainingPct > 0 && (
                <li className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[#004532] text-[20px] mt-0.5">check_circle</span>
                  <p className="text-[#3f4944]">
                    Other financial institutions account for the remaining {concentrationAlert.remainingPct}% of portfolio exposure.
                  </p>
                </li>
              )}
            </ul>
          </div>
        )}

        {/* Liquidity Matrix Section */}
        <section className="mb-10">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-[#181c1a] m-0">Liquidity Matrix</h2>
            <span className="text-xs text-[#3f4944] uppercase font-bold tracking-wider">Invested Amount by Family & Bank</span>
          </div>

          <div className="bg-white border border-[#bec9c2] rounded-2xl overflow-hidden p-6 shadow-sm">
            <div className="overflow-x-auto no-scrollbar">
              <table className="w-full min-w-[700px] border-collapse">
                <thead>
                  <tr className="border-b border-[#bec9c2]/30 text-left">
                    <th className="pb-4 w-[25%] font-bold text-xs uppercase text-[#3f4944] tracking-wider">Family Member</th>
                    <th className="pb-4 w-[50%] font-bold text-xs uppercase text-[#3f4944] tracking-wider text-center">Bank Contributions</th>
                    <th className="pb-4 w-[25%] font-bold text-xs uppercase text-[#004532] tracking-wider text-right">Total Assets</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#bec9c2]/20">
                  {liquidityMatrix.rows.map((row) => (
                    <tr key={row.owner.id} className="align-middle">
                      {/* Family Member name */}
                      <td className="py-6 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[#004532]/10 text-[#004532] flex items-center justify-center font-extrabold text-xs">
                          {row.initials}
                        </div>
                        <span className="font-semibold text-sm text-[#181c1a]">{row.owner.name}</span>
                      </td>
                      
                      {/* Bank Contributions */}
                      <td className="py-6">
                        <div className="flex gap-4 justify-center flex-wrap">
                          {row.bankContributions.map((contrib, cIdx) => (
                            contrib.sum > 0 ? (
                              <div key={`${contrib.bank}-${cIdx}`} className="bg-white p-3 rounded-xl border border-[#bec9c2]/30 relative overflow-hidden group min-w-[150px] shadow-sm">
                                <div className="absolute top-0 left-0 w-1 h-full bg-[#004532]"></div>
                                <span className="text-[10px] text-[#3f4944] uppercase font-bold block mb-1">{contrib.bank}</span>
                                <span className="text-base font-bold text-[#004532]">{formatIndianCurrency(contrib.sum)}</span>
                              </div>
                            ) : (
                              <div key={`${contrib.bank}-${cIdx}`} className="bg-[#f1f4f0] p-3 rounded-xl border border-dashed border-[#bec9c2]/50 flex flex-col justify-center min-w-[150px] text-center">
                                <span className="text-[10px] text-[#3f4944]/40 uppercase font-bold mb-1 block">{contrib.bank}</span>
                                <span className="text-[#3f4944]/40 font-bold text-sm">—</span>
                              </div>
                            )
                          ))}
                        </div>
                      </td>

                      {/* Total assets */}
                      <td className="py-6 text-right">
                        <div className="bg-[#004532]/5 p-3 rounded-xl border border-[#004532]/15 inline-block min-w-[160px] text-center">
                          <p className="text-[#004532] font-black text-lg tracking-tight">
                            {formatIndianCurrency(row.total)}
                          </p>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {/* Totals Row */}
                  <tr className="align-middle font-bold bg-[#f7faf6]/40">
                    <td className="py-6">
                      <span className="text-xs font-black uppercase text-[#3f4944] tracking-wider">Total by Bank</span>
                    </td>
                    <td className="py-6">
                      <div className="flex gap-4 justify-center flex-wrap">
                        {liquidityMatrix.bankTotals.map((tot, tIdx) => (
                          <div key={`${tot.bank}-${tIdx}`} className="bg-[#ecefeb] p-3 rounded-xl border border-[#bec9c2]/50 min-w-[150px]">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold block mb-1">{tot.bank} Total</span>
                            <span className="text-base font-black text-[#181c1a]">{formatIndianCurrency(tot.sum)}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="py-6 text-right">
                      <div className="bg-[#004532] p-3.5 rounded-xl text-center inline-block min-w-[160px] shadow-sm">
                        <p className="text-white font-black text-lg tracking-tight">
                          {formatIndianCurrency(liquidityMatrix.grandTotal)}
                        </p>
                      </div>
                    </td>
                  </tr>

                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Yield Map Section */}
        <section className="mb-10">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-bold text-[#191c1a] m-0">Yield Map</h2>
            <span className="text-xs text-[#404944] uppercase font-bold tracking-wider">Projected Annual Interest Income</span>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-[#bec9c2] relative shadow-sm max-h-[500px] overflow-y-auto">
            <div className="space-y-8 pr-2">
              {owners.map((owner, oIdx) => {
                const memberFds = activeFds.filter(fd => String(fd.owner_id) === String(owner.id));
                const interestByBank = memberFds.reduce((acc, fd) => {
                  const interest = (Number(fd.principal) || 0) * (Number(fd.rate) || 0) / 100;
                  acc[fd.bankName] = (acc[fd.bankName] || 0) + interest;
                  return acc;
                }, {});
                const totalInterest = Object.values(interestByBank).reduce((sum, val) => sum + val, 0);

                return (
                  <div key={owner.id} className="flex flex-col md:flex-row items-center gap-6 relative pb-6 border-b border-solid border-[#bec9c2]/20 last:border-none">
                    {/* Member Title */}
                    <div className="w-full md:w-48 flex-shrink-0">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-8 h-8 rounded bg-[#004532]/10 flex items-center justify-center">
                          <span className="material-symbols-outlined text-[#004532] text-sm">person</span>
                        </div>
                        <p className="text-xs text-[#3f4944] uppercase font-black tracking-wider">
                          {owner.name.split(' ')[0]}
                        </p>
                      </div>
                      <p className="text-xl font-bold text-[#181c1a] leading-tight">Interest Flow</p>
                    </div>

                    {/* Grid of Interests */}
                    <div className="flex-grow grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
                      {Object.entries(interestByBank).map(([bank, interest]) => (
                        <div key={bank} className="bg-[#f1f4f0] p-5 rounded-xl border border-[#bec9c2]/30 relative overflow-hidden group shadow-sm animate-fadeIn">
                          <div className="absolute top-0 left-0 w-1 h-full bg-[#725c00]"></div>
                          <span className="text-[10px] text-[#3f4944] uppercase font-bold mb-1 block truncate">{bank}</span>
                          <span className="text-2xl font-bold text-[#725c00]">{formatIndianCurrency(interest, true, 2)}</span>
                        </div>
                      ))}

                      {/* Total Interest for Member */}
                      <div className="bg-[#004532]/5 p-5 rounded-xl border border-[#004532]/20 relative overflow-hidden group shadow-sm">
                        <div className="absolute top-0 left-0 w-1.5 h-full bg-[#004532]"></div>
                        <span className="text-[10px] text-[#004532] uppercase font-bold mb-1 block">Total Interest</span>
                        <span className="text-2xl font-black text-[#004532]">{formatIndianCurrency(totalInterest, true, 2)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Total Family Interest Row */}
              <div className="flex flex-col md:flex-row items-center gap-6 pt-6 border-t border-solid border-[#bec9c2] mt-6">
                <div className="w-full md:w-48 flex-shrink-0">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-8 h-8 rounded bg-[#004532]/10 flex items-center justify-center">
                      <span className="material-symbols-outlined text-[#004532] text-sm">group</span>
                    </div>
                    <p className="text-xs text-[#004532] uppercase font-black tracking-wider">
                      Family Group
                    </p>
                  </div>
                  <p className="text-xl font-bold text-[#181c1a] leading-tight">Total Family Interest</p>
                </div>
                <div className="flex-grow w-full">
                  <div className="bg-[#004532]/5 p-6 rounded-xl border border-[#004532]/20 relative overflow-hidden shadow-sm flex items-center justify-between">
                    <div className="absolute top-0 left-0 w-1.5 h-full bg-[#004532]"></div>
                    <span className="text-xs font-bold text-[#004532] uppercase tracking-wider">Combined Income</span>
                    <span className="text-3xl font-black text-[#004532]">{formatIndianCurrency(
                      activeFds.reduce((sum, fd) => sum + (Number(fd.principal) || 0) * (Number(fd.rate) || 0) / 100, 0),
                      true, 2
                    )}</span>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </section>

        {/* Bank Portfolio Folders Ledger Section */}
        <section className="mb-10 pt-4">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-bold text-[#191c1a] m-0">Bank Portfolio Folders</h2>
            <span className="text-xs text-[#404944] uppercase font-bold tracking-wider">Modular Ledger View</span>
          </div>

          <div className="space-y-6">
            {bankFolders.map((folder) => (
              <div key={folder.bankName} className="group-bank">
                {/* Folder Header */}
                <div className="flex items-center gap-3 mb-3 px-2">
                  <div className={`w-9 h-9 ${folder.style.bg} rounded-lg flex items-center justify-center font-bold`}>
                    <span className="material-symbols-outlined text-base">{folder.style.icon}</span>
                  </div>
                  <h3 className="text-lg font-bold text-[#181c1a]">{folder.bankName}</h3>
                  <span className="text-[10px] font-bold bg-[#e6e9e5] px-2 py-0.5 rounded text-[#3f4944]">
                    {folder.activeEntries} Active {folder.activeEntries === 1 ? 'Entry' : 'Entries'}
                  </span>
                </div>

                {/* Ledger entries */}
                <div className="bg-white border border-[#bec9c2] rounded-xl overflow-hidden divide-y divide-[#bec9c2]/20 shadow-sm">
                  {folder.fds.map((fd) => {
                    const ownerNameText = ownerName(fd.owner_id, owners);
                    const ownerInit = ownerNameText !== '—' ? ownerNameText.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase() : 'UA';

                    return (
                      <div key={fd.id} className="grid grid-cols-2 md:grid-cols-7 gap-4 p-4 items-center ledger-row text-xs">
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Category</span>
                          <span className="font-semibold text-[#004532]">{fd.category || 'Bank FD'}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">FD Number</span>
                          <span className="font-mono">{fd.fdNo}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Owner</span>
                          <div className="flex items-center gap-1.5">
                            <div className="w-5 h-5 rounded-full bg-[#725c00]/15 text-[#725c00] flex items-center justify-center text-[9px] font-bold">
                              {ownerInit}
                            </div>
                            <span className="font-medium">{ownerNameText}</span>
                          </div>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Principal</span>
                          <span className="font-bold">{formatIndianCurrency(fd.principal, true, 2)}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Rate</span>
                          <span className="font-medium">{Number(fd.rate).toFixed(2)}%</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Maturity Date</span>
                          <span>{new Date(fd.maturityDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                        </div>
                        <div className="flex flex-col text-right">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Live Value</span>
                          <span className="font-black text-[#004532]">
                            {formatIndianCurrency(getLiveAccruedValue(fd), true, 2)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Dynamic Portfolio list & Sidebar panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4">
          
          {/* Active Portfolio Cards list */}
          <div className="lg:col-span-8 space-y-6">
            <div className="flex items-center justify-between px-2">
              <h2 className="text-lg font-bold text-[#191c1a]">Active Portfolio Cards</h2>
              <div className="flex gap-1">
                <button className="p-2 rounded-lg hover:bg-[#e6e9e5] text-[#3f4944] transition-colors bg-transparent border-none cursor-pointer">
                  <span className="material-symbols-outlined text-sm">filter_list</span>
                </button>
                <button className="p-2 rounded-lg hover:bg-[#e6e9e5] text-[#3f4944] transition-colors bg-transparent border-none cursor-pointer">
                  <span className="material-symbols-outlined text-sm">sort</span>
                </button>
              </div>
            </div>

            {/* Yield Optimization Recommendation Alert Card */}
            {yieldOptimizationRecommend && (
              <div className="bg-[#004532]/5 border border-[#004532]/25 rounded-xl p-6 relative overflow-hidden shadow-sm">
                <div className="absolute top-0 right-0 p-4 opacity-10 pointer-events-none">
                  <span className="material-symbols-outlined text-[64px] text-[#004532]">auto_awesome</span>
                </div>
                <div className="flex items-center gap-2 mb-4 text-[#004532]">
                  <span className="material-symbols-outlined text-[20px]">auto_awesome</span>
                  <h3 className="text-xs font-bold uppercase tracking-wider">Yield Optimization Intelligence</h3>
                </div>
                <div className="space-y-4 relative z-10 text-sm">
                  <div className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-[#004532] mt-0.5">info</span>
                    <div>
                      <p className="font-bold text-[#181c1a] mb-1">
                        Low Yield Detected: Your {yieldOptimizationRecommend.fd.bankName} Deposit (Receipt: {yieldOptimizationRecommend.fd.fdNo}) is currently earning {Number(yieldOptimizationRecommend.fd.rate).toFixed(2)}%, which is {yieldOptimizationRecommend.diff.toFixed(2)}% below the current market leader.
                      </p>
                      <p className="text-[#3f4944]">
                        <span className="font-bold text-[#004532]">Strategy:</span> We recommend preclosing this deposit and reinvesting in 'DBS Premier Yield' at 7.90% p.a. to gain an additional {formatIndianCurrency(yieldOptimizationRecommend.extraInterest)} in annual interest.
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-3 mt-4">
                    <button 
                      onClick={openAddDrawer}
                      className="px-4 py-2 bg-[#004532] text-white rounded-lg font-bold hover:bg-[#065f46] transition-all shadow-sm border-none text-xs cursor-pointer"
                    >
                      Open New FD
                    </button>
                    <button 
                      onClick={() => showToast("Preclosure request sent to your dedicated CFO desk.", "info")}
                      className="px-4 py-2 border border-[#004532] text-[#004532] bg-white rounded-lg font-bold hover:bg-[#004532]/5 transition-all text-xs cursor-pointer"
                    >
                      Execute Preclosure
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* List of active cards */}
            {fdsWithLiveAccruals.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-12 bg-white rounded-xl border border-dashed border-[#bec9c2] text-center w-full min-h-[300px] md:col-span-2">
                <span className="material-symbols-outlined text-[48px] text-[#8e9192] mb-3">account_balance_wallet</span>
                <h3 className="font-bold text-lg text-[#181c1a] mb-1">No Fixed Deposits</h3>
                <p className="text-sm text-[#3f4944] mb-4">You haven't added any fixed deposits to your workspace yet.</p>
                <button 
                  onClick={openAddDrawer} 
                  className="px-4 py-2 bg-[#004532] text-white rounded-lg font-bold hover:bg-[#065f46] transition-all shadow-sm border-none text-xs cursor-pointer"
                >
                  Add Fixed Deposit
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                {fdsWithLiveAccruals.map((fd) => {
                  const expanded = expandedCards[fd.id];
                  return (
                    <div key={fd.id} className="bg-white rounded-xl border border-[#bec9c2] shadow-sm overflow-hidden transition-all duration-200 hover:shadow-md flex flex-col">
                      <div className="p-5 flex flex-col gap-4">
                        
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-[#f7faf6] flex items-center justify-center rounded-full border border-[#bec9c2]/50">
                              <span className="material-symbols-outlined text-[#004532] text-[20px]">account_balance</span>
                            </div>
                            <div>
                              <h3 className="font-bold text-sm text-[#181c1a]">{fd.bankName}</h3>
                              <span className="text-[10px] font-bold text-[#3f4944]">ID: {fd.fdNo}</span>
                            </div>
                          </div>
                          <button 
                            className="p-1 rounded-full hover:bg-[#f1f4f0] transition-colors border-none bg-transparent cursor-pointer flex items-center"
                            onClick={() => toggleDetails(fd.id)}
                          >
                            <span className={`material-symbols-outlined text-[#3f4944] chevron-icon ${expanded ? 'rotated' : ''}`}>
                              expand_more
                            </span>
                          </button>
                        </div>

                        <div className="flex justify-between items-end">
                          <div>
                            <span className="text-xl font-black text-[#004532] block">
                              {formatIndianCurrency(fd.liveValue, true, 2)}
                            </span>
                            <span className={`px-2 py-0.5 font-bold text-[9px] rounded uppercase ${
                              daysUntil(fd.maturityDate) && daysUntil(fd.maturityDate) < 90
                                ? 'bg-[#ffe081] text-[#564500]'
                                : 'bg-[#b3efd4]/30 text-[#00513b]'
                            }`}>
                              {daysUntil(fd.maturityDate) && daysUntil(fd.maturityDate) < 90 ? 'Maturing Soon' : 'Executing'}
                            </span>
                          </div>
                          <button 
                            className="text-[#004532] font-bold text-xs bg-transparent border-none cursor-pointer hover:underline"
                            onClick={() => toggleDetails(fd.id)}
                          >
                            {expanded ? 'Hide Details' : 'View Details'}
                          </button>
                        </div>

                      </div>

                      {/* Collapsible details pane */}
                      <div className={`details-content ${expanded ? 'expanded' : ''}`}>
                        <div className="p-5 grid grid-cols-2 gap-y-4 gap-x-2 bg-[#f7faf6]/50 border-t border-[#bec9c2]/30 text-xs">
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Principal</span>
                            <span className="font-semibold text-sm">{formatIndianCurrency(fd.principal)}</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Maturity Date</span>
                            <span className="font-medium">{new Date(fd.maturityDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Interest Rate</span>
                            <span className="font-medium">{Number(fd.rate).toFixed(2)}% p.a.</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Holder Name</span>
                            <span className="font-medium">{ownerName(fd.owner_id, owners)}</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Nominee</span>
                            <span className="font-medium text-[#3f4944]">{fd.nominee || 'Not Specified'}</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Invested Date</span>
                            <span className="font-medium">{fd.investedDate ? new Date(fd.investedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</span>
                          </div>
                          
                          <div className="flex flex-col gap-1 col-span-2 border-t border-[#bec9c2]/20 pt-3">
                            <span className="text-[9px] text-[#3f4944] uppercase font-bold opacity-70">Reinvestment Instruction</span>
                            <div className="flex items-center gap-1 font-medium">
                              <span>{fd.cumulative ? 'Cumulative Reinvestment' : 'Payout Maturity Interest'}</span>
                              <span className="material-symbols-outlined text-sm text-[#3f4944]">refresh</span>
                            </div>
                          </div>

                          <div className="flex gap-2 col-span-2 mt-2">
                            <button 
                              onClick={() => openEditDrawer(fd)}
                              className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-white border border-[#bec9c2] text-[#004532] hover:bg-[#004532]/5 rounded transition-all text-xs font-bold cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[16px]">edit</span>Edit
                            </button>
                            <button 
                              onClick={() => showToast("FD certificate downloaded successfully.", "success")}
                              className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-white border border-[#bec9c2] text-[#004532] hover:bg-[#004532]/5 rounded transition-all text-xs font-bold cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[16px]">download</span>Certificate
                            </button>
                          </div>
                        </div>
                      </div>

                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right sidebar */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="sticky top-20 space-y-6">
              
              {/* Maturity Timeline Card */}
              <div className="bg-white border border-[#bec9c2] rounded-xl p-6 shadow-sm">
                <h3 className="font-bold text-sm text-[#181c1a] uppercase tracking-wider mb-6 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#004532]">calendar_month</span>
                  Maturity Timeline
                </h3>
                
                <div className="relative pl-4 border-l-2 border-[#bec9c2]/30 space-y-6">
                  {timelineMaturities.map((fd) => {
                    const parsedDate = new Date(fd.maturityDate);
                    const dateText = parsedDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
                    
                    return (
                      <div key={fd.id} className="relative group">
                        {/* Timeline marker */}
                        <div className="absolute -left-[21px] top-0.5 w-3 h-3 bg-white border-2 border-[#725c00] rounded-full group-hover:scale-125 transition-transform" />
                        <span className="text-[10px] text-[#725c00] font-black uppercase tracking-wider block mb-1">{dateText}</span>
                        <h4 className="font-bold text-xs text-[#181c1a]">{fd.bankName}</h4>
                        <p className="text-[11px] text-[#3f4944] mt-0.5">{formatIndianCurrency(fd.principal)}</p>
                      </div>
                    );
                  })}
                  
                  {timelineMaturities.length === 0 && (
                    <div className="text-xs text-[#3f4944] italic py-2">No upcoming maturities.</div>
                  )}
                </div>
              </div>

              {/* Issuer Allocation Donut Chart */}
              <div className="bg-white border border-[#bec9c2] rounded-xl p-6 shadow-sm">
                <h3 className="font-bold text-sm text-[#181c1a] uppercase tracking-wider mb-6">Issuer Allocation</h3>
                
                <div className="flex flex-col items-center gap-6">
                  {/* SVG Donut */}
                  <div className="relative w-40 h-40 flex items-center justify-center">
                    <svg width="160" height="160" viewBox="0 0 36 36" className="transform -rotate-90">
                      <circle cx="18" cy="18" r="16" fill="transparent" stroke="#f1f4f0" strokeWidth="3" />
                      {donutChartData.sectors.map((sector) => (
                        <circle
                          key={sector.bankName}
                          cx="18"
                          cy="18"
                          r="16"
                          fill="transparent"
                          stroke={sector.color}
                          strokeWidth="3.5"
                          strokeDasharray={sector.strokeDasharray}
                          strokeDashoffset={sector.strokeDashoffset}
                          className="transition-all duration-500"
                        />
                      ))}
                    </svg>
                    
                    <div className="absolute flex flex-col items-center text-center px-3 max-w-full">
                      <span className="text-[9px] text-[#3f4944] uppercase font-bold tracking-wider">Top Bank</span>
                      <span className="text-xs font-black text-[#004532] truncate w-24 block">{donutChartData.topBank}</span>
                    </div>
                  </div>

                  {/* Legends */}
                  <div className="w-full space-y-2.5 text-xs font-medium">
                    {donutChartData.sectors.map((sector) => (
                      <div key={sector.bankName} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: sector.color }} />
                          <span className="text-[#3f4944] truncate w-32 inline-block">{sector.bankName}</span>
                        </div>
                        <span className="font-bold text-[#181c1a]">{sector.pct}%</span>
                      </div>
                    ))}
                  </div>

                </div>
              </div>

            </div>
          </aside>

        </div>

      </div>

      {/* Drawer Form Modal */}
      {drawerOpen && (
        <div className="fixed inset-0 z-[100] flex justify-end">
          {/* Overlay */}
          <div 
            className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300"
            onClick={() => setDrawerOpen(false)}
          />
          
          {/* Drawer content */}
          <div className="relative w-full max-w-xl bg-white shadow-2xl h-full flex flex-col transform transition-transform duration-300 ease-in-out overflow-y-auto z-10 border-l border-[#bec9c2]">
            
            {/* Header */}
            <div className="p-6 border-b border-[#bec9c2] flex items-center justify-between bg-[#f1f4f0] sticky top-0 z-10">
              <div>
                <h2 className="text-xl font-bold text-[#004532] m-0">
                  {selectedFD ? "Edit Fixed Deposit" : "Add Fixed Deposit"}
                </h2>
                <p className="text-xs text-[#3f4944] m-0 mt-1">
                  {selectedFD ? "Update term deposit records" : "Record a new fixed-term certificate"}
                </p>
              </div>
              <button
                type="button"
                className="p-2 hover:bg-[#e6e9e5] rounded-full transition-all active:scale-95 border-none bg-transparent cursor-pointer flex items-center"
                onClick={() => setDrawerOpen(false)}
              >
                <span className="material-symbols-outlined text-[#3f4944]">close</span>
              </button>
            </div>

            {/* Form */}
            <div className="p-6 flex-grow">
              {formErrors.length > 0 && (
                <div className="mb-6 p-4 bg-[#ffdad6] border border-[#ba1a1a]/20 rounded-lg text-xs font-semibold text-[#ba1a1a] space-y-1">
                  {formErrors.map((err, idx) => (
                    <div key={idx}>• {err}</div>
                  ))}
                </div>
              )}

              <form onSubmit={handleFormSubmit} className="flex flex-col gap-6">
                
                {/* Bank Name */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-[#3f4944] uppercase tracking-wider">Bank Name *</label>
                  <input
                    type="text"
                    value={form.bankName}
                    onChange={e => setForm({ ...form, bankName: e.target.value })}
                    placeholder="e.g. ICICI Bank, Yes Bank"
                    required
                  />
                </div>

                {/* Category & Receipt Number */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#3f4944] uppercase tracking-wider">Category *</label>
                    <select
                      value={form.category}
                      onChange={e => setForm({ ...form, category: e.target.value })}
                    >
                      <option value="Bank FD">Bank FD</option>
                      <option value="NBFC FD">NBFC FD</option>
                      <option value="Corporate FD">Corporate FD</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#3f4944] uppercase tracking-wider">Receipt/FD Number *</label>
                    <input
                      type="text"
                      value={form.fdNo}
                      onChange={e => setForm({ ...form, fdNo: e.target.value })}
                      placeholder="e.g. FD-90123"
                      required
                    />
                  </div>
                </div>

                {/* Holder & Nominee */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#3f4944] uppercase tracking-wider">Holder / Owner *</label>
                    <select
                      value={form.owner_id}
                      onChange={e => setForm({ ...form, owner_id: e.target.value })}
                      required
                    >
                      <option value="">Select Owner</option>
                      {owners.map(o => (
                        <option key={o.id} value={o.id}>{o.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#3f4944] uppercase tracking-wider">Nominee Name</label>
                    <input
                      type="text"
                      value={form.nominee}
                      onChange={e => setForm({ ...form, nominee: e.target.value })}
                      placeholder="e.g. Sarah Adler"
                    />
                  </div>
                </div>

                {/* Principal & Maturity Value */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#3f4944] uppercase tracking-wider">Principal Amount (₹) *</label>
                    <input
                      type="number"
                      value={form.principal}
                      onChange={e => setForm({ ...form, principal: e.target.value })}
                      placeholder="0"
                      min="1"
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#3f4944] uppercase tracking-wider">Maturity Amount (₹) *</label>
                    <input
                      type="number"
                      value={form.maturityAmt}
                      onChange={e => setForm({ ...form, maturityAmt: e.target.value })}
                      placeholder="0"
                      min="1"
                      required
                    />
                  </div>
                </div>

                {/* Interest Rate & Reinvestment */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#3f4944] uppercase tracking-wider">Interest Rate (% p.a.) *</label>
                    <input
                      type="number"
                      step="0.01"
                      value={form.rate}
                      onChange={e => setForm({ ...form, rate: e.target.value })}
                      placeholder="e.g. 7.5"
                      min="0.01"
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#3f4944] uppercase tracking-wider">Maturity Instruction</label>
                    <select
                      value={form.cumulative}
                      onChange={e => setForm({ ...form, cumulative: Number(e.target.value) })}
                    >
                      <option value="1">Cumulative (Accrue Interest)</option>
                      <option value="0">Non-Cumulative (Payout Interest)</option>
                    </select>
                  </div>
                </div>

                {/* Dates */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#3f4944] uppercase tracking-wider">Invested Date *</label>
                    <input
                      type="date"
                      value={form.investedDate}
                      onChange={e => setForm({ ...form, investedDate: e.target.value })}
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-[#3f4944] uppercase tracking-wider">Maturity Date *</label>
                    <input
                      type="date"
                      value={form.maturityDate}
                      onChange={e => setForm({ ...form, maturityDate: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="text-[10px] text-[#3f4944] italic mt-2">
                  * Denotes a required field for correct portfolio metrics.
                </div>

                {/* Actions */}
                <div className="flex items-center gap-3 pt-6 border-t border-[#bec9c2] mt-4">
                  {selectedFD && (
                    <button
                      type="button"
                      onClick={() => setDeleteId(selectedFD.id)}
                      className="px-4 py-2 bg-white border border-[#ba1a1a] text-[#ba1a1a] hover:bg-[#ba1a1a]/5 font-bold rounded-lg transition-all text-xs cursor-pointer mr-auto"
                    >
                      Delete FD
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="px-5 py-2 bg-white border border-[#bec9c2] text-[#181c1a] hover:bg-[#f1f4f0] font-bold rounded-lg transition-all text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2 bg-[#004532] text-white hover:bg-[#065f46] font-bold rounded-lg transition-all text-xs cursor-pointer border-none shadow"
                  >
                    {selectedFD ? "Save Changes" : "Save Fixed Deposit"}
                  </button>
                </div>

              </form>
            </div>

          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteId && (
        <ConfirmDialog
          msg="Are you sure you want to delete this Fixed Deposit receipt? This action cannot be undone."
          onConfirm={() => handleDeleteConfirm(deleteId)}
          onCancel={() => setDeleteId(null)}
        />
      )}

    </div>
  );
}
