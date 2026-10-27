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

// Compact format
const formatIndianCurrencyCompact = (value) => {
  return formatCurrencyLocalized(value, true);
};

const daysUntil = (dStr) => {
  if (!dStr) return null;
  const target = new Date(dStr);
  const now = new Date();
  target.setHours(0,0,0,0);
  now.setHours(0,0,0,0);
  const diffTime = target - now;
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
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

export default function BondsSection({ owners, showToast, onNavigateToSection, onNavigateToTab }) {
  const isUS = getRegionVariant() === 'US';
  const currencySymbol = getCurrencySymbol();
  const [data, setData] = useState([]);
  const [pendingImport, setPendingImport] = useState(null);
  const [showDrawer, setShowDrawer] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [errors, setErrors] = useState([]);

  useModalScrollLock(showDrawer || !!confirmDeleteId || confirmClearAll || !!pendingImport);
  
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

  // Standard Financial Coupon & Weighted Yield Calculations
  const annualCoupon = useMemo(() => {
    return data.reduce((sum, b) => {
      const faceVal = Number(b.valueAtCost) || Number(b.valueAtMarket) || 0;
      const cpRate = Number(b.coupon) !== undefined && Number(b.coupon) !== 0 
        ? Number(b.coupon) 
        : (Number(b.yield) || 0);
      return sum + (faceVal * cpRate) / 100;
    }, 0);
  }, [data]);

  const monthlyAverageCoupon = annualCoupon / 12;

  // Standardized Weighted Average Portfolio Yield (YTM) % (Cost Basis Weighting)
  const averageYield = useMemo(() => {
    if (!data.length) return 0;
    const baseValuation = totalCost > 0 ? totalCost : totalMarket;
    if (baseValuation <= 0) return 0;

    const weightedYieldSum = data.reduce((sum, b) => {
      const faceVal = Number(b.valueAtCost) || Number(b.valueAtMarket) || 0;
      const rate = Number(b.yield) !== undefined && Number(b.yield) !== 0 
        ? Number(b.yield) 
        : (Number(b.coupon) || 0);
      return sum + (faceVal * rate);
    }, 0);

    return weightedYieldSum / baseValuation;
  }, [data, totalCost, totalMarket]);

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

  const nextBondMaturity = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    const withDates = data.filter(b => b.maturityDate);
    const upcomingList = withDates
      .filter(b => b.maturityDate >= todayStr)
      .sort((a, b) => new Date(a.maturityDate) - new Date(b.maturityDate));

    const nextBond = upcomingList.length > 0 ? upcomingList[0] : withDates.sort((a, b) => new Date(a.maturityDate) - new Date(b.maturityDate))[0];
    const daysLeft = nextBond ? daysUntil(nextBond.maturityDate) : null;
    return { nextBond, daysLeft };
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

  // AI Bond Concentration intelligence
  const concentrationAlert = useMemo(() => {
    if (data.length === 0) return null;
    const sorted = [...allocation].sort((a, b) => b.value - a.value);
    const top = sorted[0];
    const topPct = top ? Math.round((top.value / (totalMarket || 1)) * 100) : 0;
    const topName = top ? top.name : "";
    return { topName, topPct, sorted };
  }, [allocation, totalMarket]);

  // Helper for bond type icons
  const getBondTypeIcon = (type) => {
    const t = (type || "").toLowerCase();
    if (t.includes("gov") || t.includes("sovereign") || t.includes("rbi") || t.includes("g-sec") || t.includes("treasury")) return "account_balance";
    if (t.includes("corp") || t.includes("debt") || t.includes("ncd") || t.includes("debenture")) return "corporate_fare";
    if (t.includes("tax")) return "receipt_long";
    if (t.includes("infra")) return "domain";
    if (t.includes("psu") || t.includes("state")) return "apartment";
    return "payments";
  };

  // Owner vs Bond Type Matrix Data Preparation
  const matrixData = useMemo(() => {
    const defaultTypes = ["Government Bond", "Corporate Debt", "Tax-Free Bond", "RBI Sovereign"];
    const foundTypes = Array.from(new Set(data.map(b => (b.bondType || "Other").trim()).filter(Boolean)));
    const types = foundTypes.length > 0 ? foundTypes : defaultTypes;

    const rows = owners.map(owner => {
      const ownerBonds = data.filter(b => String(b.owner_id) === String(owner.id));
      const typeContributions = types.map(type => {
        const sum = ownerBonds
          .filter(b => (b.bondType || "Other").trim() === type)
          .reduce((s, b) => s + (Number(b.valueAtMarket) || 0), 0);
        return { type, sum };
      });
      const total = ownerBonds.reduce((s, b) => s + (Number(b.valueAtMarket) || 0), 0);
      const ownerBondCount = ownerBonds.length;
      const initials = (owner.name || "").split(' ').filter(Boolean).map(n => n[0]).join('').toUpperCase().slice(0, 2) || "FM";
      return { owner, initials, typeContributions, total, ownerBondCount };
    }).filter(row => row.total > 0 || (owners.length === 1 && data.length > 0));

    const typeTotals = types.map(type => {
      const sum = data
        .filter(b => (b.bondType || "Other").trim() === type)
        .reduce((s, b) => s + (Number(b.valueAtMarket) || 0), 0);
      return { type, sum };
    });

    const grandTotal = data.reduce((s, b) => s + (Number(b.valueAtMarket) || 0), 0);

    return { types, rows, typeTotals, grandTotal };
  }, [data, owners]);

  // Folder type ledger view
  const typeFolders = useMemo(() => {
    const types = ["Government Bond", "Corporate Debt", "Tax-Free Bond", "RBI Sovereign", "Other"];
    const colors = [
      { bg: "bg-[#a6f2d1] text-[#00513b]", icon: "corporate_fare" },
      { bg: "bg-[#ffe081] text-[#564500]", icon: "payments" },
      { bg: "bg-[#ffdad6] text-[#73332f]", icon: "account_balance_wallet" },
      { bg: "bg-[#e6e9e5] text-[#181c1a]", icon: "apartment" },
      { bg: "bg-[#f1f4f0] text-[#404944]", icon: "folder" }
    ];

    return types.map((type, idx) => {
      const typeBonds = data.filter(b => (b.bondType || "Other") === type || (type === "Other" && !types.includes(b.bondType)));
      if (typeBonds.length === 0) return null;
      return {
        typeName: type,
        style: colors[idx % colors.length],
        bonds: typeBonds,
        activeEntries: typeBonds.length
      };
    }).filter(Boolean);
  }, [data]);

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
    const headers = [
      "Bond / Instrument Name",
      "Issuer Entity",
      "Category",
      "Owner",
      "Quantity",
      `Face Value (${currencySymbol})`,
      `Purchase / Invested Cost (${currencySymbol})`,
      "Coupon Rate (%)",
      "Maturity Date",
      "Credit Rating",
      "Payment Frequency"
    ];

    let totalCost = 0;
    let totalFace = 0;

    const rows = data.map(b => {
      const owner = owners.find(o => o.id === b.owner_id);
      const qty = Number(b.qty) || 1;
      const faceVal = Number(b.faceValue) || 0;
      const cost = Number(b.valueAtCost || b.purchaseValue) || (qty * faceVal);
      const coupon = Number(b.coupon || b.rate) || 0;

      totalCost += cost;
      totalFace += (qty * faceVal);

      return [
        b.securityName || b.bondName || "—",
        b.issuer || "—",
        b.bondType || b.category || "Corporate Bond",
        owner ? owner.name : "Primary Member",
        qty,
        faceVal,
        cost,
        `${coupon.toFixed(2)}%`,
        b.maturityDate || "—",
        b.rating || "AAA",
        b.frequency || "Annual"
      ];
    });

    const summaryRow = [
      "TOTAL / PORTFOLIO",
      `${data.length} Bonds`,
      "",
      "",
      "",
      totalFace,
      totalCost,
      "",
      "",
      "",
      ""
    ];

    exportStyledReport({
      filename: `MyCFO_Bonds_Debentures_${today()}.xlsx`,
      sheetName: "Bonds & Debentures",
      title: "MyCFO — Fixed Income Bonds & Debentures Report",
      subtitle: `Summary: ${data.length} Bonds | Invested Cost: ${currencySymbol}${totalCost.toLocaleString(isUS ? 'en-US' : 'en-IN', { maximumFractionDigits: 2 })} | Generated on ${formatDateLocalized(today())}`,
      headers,
      rows,
      summaryRow,
      columnMeta: {
        4: { align: 'right' },
        5: { align: 'right' },
        6: { align: 'right' },
        7: { align: 'right' },
        8: { align: 'center' },
        9: { align: 'center' },
        10: { align: 'center' }
      }
    });

    showToast("Bonds portfolio exported to Excel successfully!", "success");
  };

  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const dataArray = new Uint8Array(event.target.result);
        const workbook = XLSX.read(dataArray, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const objectRows = extractSheetRows(worksheet);

        const validation = validateImportFile(objectRows, 'bonds');
        if (!validation.valid) {
          showToast(validation.error, "error");
          return;
        }
        if (validation.unrecognizedColumns.length > 0) {
          showToast(`Unrecognized columns ignored: ${validation.unrecognizedColumns.join(', ')}`, "warning");
        }

        const findOwnerId = (nameVal) => {
          if (!nameVal) return owners[0]?.id || "";
          const nameStr = String(nameVal).trim().toLowerCase();
          
          const found = owners.find(o => 
            o.name.toLowerCase() === nameStr ||
            o.name.toLowerCase().split(' ')[0] === nameStr ||
            (o.relationship && o.relationship.toLowerCase() === nameStr)
          );
          if (found) return found.id;

          const foundInitials = owners.find(o => {
            const initials = o.name.split(' ').filter(Boolean).map(n => n[0]).join('').toLowerCase();
            return initials === nameStr;
          });
          if (foundInitials) return foundInitials.id;

          return owners[0]?.id || "";
        };

        const mapBondType = (categoryRaw) => {
          if (!categoryRaw) return "Government Bond";
          const cat = String(categoryRaw).trim().toLowerCase();
          if (cat.includes("gov")) return "Government Bond";
          if (cat.includes("corporate") || cat.includes("ncd") || cat.includes("municipal")) return "Corporate Debt";
          if (cat.includes("tax")) return "Tax-Free Bond";
          if (cat.includes("sovereign") || cat.includes("rbi") || cat.includes("sgb")) return "RBI Sovereign";
          return "Government Bond";
        };

        const parseRate = (val) => {
          if (val === undefined || val === null || val === '') return 0;
          let cleaned = String(val).replace(/[^0-9.]/g, '');
          let num = Number(cleaned) || 0;
          if (num > 0 && num < 1) {
            num = num * 100;
          }
          return parseFloat(num.toFixed(4));
        };

        const importedBonds = objectRows.map((row, index) => {
          const rawSecurityName = getImportRowVal(row, 'Bond Name', 'bonds') || `Bond #${index + 1}`;
          const rawCategory = getImportRowVal(row, 'Category', 'bonds');
          const rawIssuer = getImportRowVal(row, 'Issuer', 'bonds');
          const rawOwner = getImportRowVal(row, 'Owner', 'bonds');
          const rawCost = getImportRowVal(row, 'Purchase Value', 'bonds');
          const rawMarket = getImportRowVal(row, 'Current Value', 'bonds');
          const rawCoupon = getImportRowVal(row, 'Coupon Rate', 'bonds');
          const rawYield = getImportRowVal(row, 'Yield', 'bonds');
          const rawMaturity = getImportRowVal(row, 'Maturity Date', 'bonds');

          const costVal = Number(String(rawCost).replace(/[^0-9.]/g, '')) || 0;
          const marketVal = Number(String(rawMarket).replace(/[^0-9.]/g, '')) || costVal;

          return {
            id: genId(),
            securityName: String(rawSecurityName).trim(),
            bondType: mapBondType(rawCategory),
            issuer: String(rawIssuer).trim() || 'Govt / Corporate',
            owner_id: findOwnerId(rawOwner),
            fileOwner: rawOwner || '',
            ownerCode: rawOwner || '',
            valueAtCost: costVal,
            valueAtMarket: marketVal,
            coupon: parseRate(rawCoupon),
            yield: parseRate(rawYield),
            maturityDate: parseExcelDate(rawMaturity, "")
          };
        });

        if (importedBonds.length === 0) {
          showToast("No valid records found in file", "error");
          return;
        }

        setPendingImport({
          fileName: file.name,
          importedItems: importedBonds,
          existingCount: data.length
        });
      } catch (err) {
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
    await DB.set("bonds", finalData);
    setData(finalData);
    setPendingImport(null);
    const totalMkt = allocatedItems.reduce((sum, item) => sum + (Number(item.valueAtMarket) || Number(item.valueAtCost) || 0), 0);
    showToast(`Allocated ${allocatedItems.length} Bonds (${formatCurrencyLocalized(Math.round(totalMkt))}) to ${targetOwnerName}!`, "success");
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
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    showToast("Bond asset deleted successfully", "success");
  };

  const handleClearAll = async () => {
    await DB.set("bonds", []);
    setData([]);
    setConfirmClearAll(false);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    showToast("All Bond holdings deleted successfully", "success");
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
      <div className="w-full py-2">
        {/* Breadcrumb Navigation: Assets > Bonds */}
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
          <span className="font-bold text-[#191c1a]">Bonds</span>
        </nav>

        {/* Hero Header */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Bonds</h1>
            <p className="text-sm text-[#404944] mt-1">
              Track fixed-income investments, coupon income, maturity schedules, and debt portfolio allocation.
            </p>
          </div>
          
          <div className="flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto pb-1 max-w-full">
            {data.length > 0 && (
              <button 
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-rose-200 bg-rose-50/90 text-rose-700 hover:bg-rose-100 hover:border-rose-300 rounded-xl font-semibold text-xs cursor-pointer transition-all shadow-2xs whitespace-nowrap shrink-0"
                title="Delete all bond holdings"
              >
                <span className="material-symbols-outlined text-[17px]">delete_sweep</span>
                <span>Delete All</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => downloadImportTemplate('bonds')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="Download spreadsheet template for Bonds"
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
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-xl font-bold text-xs transition-all hover:bg-[#004532] shadow-xs hover:shadow active:scale-95 cursor-pointer border-none whitespace-nowrap shrink-0"
              onClick={openAddDrawer}
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Add Bond</span>
            </button>
          </div>
        </header>

        {/* Summary Metric Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
          
          {/* Card 1: Invested */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Invested Value</p>
            <h3 className="text-2xl font-black text-[#002d1f] tracking-tight transition-all duration-300">
              {formatIndianCurrency(totalCost, true, 2)}
            </h3>
            <p className="text-[#404944] text-[10px] mt-2 font-semibold">Cost basis</p>
          </div>

          {/* Card 2: Market Value */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Current Market Value</p>
            <h3 className="text-2xl font-black text-[#002d1f] tracking-tight transition-all duration-300">
              {formatIndianCurrency(totalMarket, true, 2)}
            </h3>
            <p className="text-[#404944] text-[10px] mt-2 font-semibold">Current portfolio value</p>
          </div>

          {/* Card 3: Total Gain */}
          <div className={`bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow transition-all duration-300 ${totalGainLoss >= 0 ? 'hover:border-[#004532]/30' : 'hover:border-[#ba1a1a]/30'}`}>
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Gain / Loss</p>
            <h3 className={`text-2xl font-black tracking-tight transition-all duration-300 ${totalGainLoss >= 0 ? 'text-[#004532]' : 'text-[#ba1a1a]'}`}>
              {formatIndianCurrency(totalGainLoss, true, 2)}
            </h3>
            <div className={`flex items-center gap-1 mt-2 font-bold text-[10px] ${totalGainLoss >= 0 ? 'text-[#004532]' : 'text-[#ba1a1a]'}`}>
              <span className="material-symbols-outlined text-[14px]">
                {totalGainLoss >= 0 ? 'trending_up' : 'trending_down'}
              </span>
              <span>{totalGainLoss >= 0 ? '+' : ''}{gainLossPct.toFixed(2)}%</span>
            </div>
          </div>

          {/* Card 4: Avg Yield */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Avg. Yield</p>
            <h3 className="text-2xl font-black text-[#725c00] tracking-tight">
              {averageYield.toFixed(2)}%
            </h3>
            <p className="text-[#404944] text-[10px] mt-2 font-semibold">Weighted average</p>
          </div>

          {/* Card 5: Next Maturity */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#ba1a1a]/30 transition-all duration-300">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Next Maturity</p>
            {nextBondMaturity.nextBond ? (
              <>
                <h3 className="text-2xl font-black text-[#ba1a1a] tracking-tight">
                  {nextBondMaturity.daysLeft !== null ? (nextBondMaturity.daysLeft < 0 ? 'Matured' : `${nextBondMaturity.daysLeft} Days`) : '—'}
                </h3>
                <p className="text-[#404944] text-[10px] mt-2 font-semibold truncate">
                  {nextBondMaturity.nextBond.securityName} • {formatIndianCurrency(nextBondMaturity.nextBond.valueAtMarket || nextBondMaturity.nextBond.valueAtCost)}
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

        {/* PMS-Style Dark Emerald AI Bonds & Fixed Income Intelligence Hub */}
        <div className="bg-[#002d1f] text-white rounded-xl p-6 shadow-md mb-6 border border-[#004532]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-[#b3efd4]/20 pb-3">
            <div className="flex items-center gap-3 text-[#b3efd4]">
              <span className="material-symbols-outlined">psychology</span>
              <h3 className="text-xs font-black uppercase tracking-wider">AI Bonds &amp; Fixed Income Intelligence</h3>
            </div>
            <div className="flex items-center gap-2 bg-[#004532] px-3 py-1 rounded-full border border-[#b3efd4]/30 w-fit">
              <span className="material-symbols-outlined text-xs text-[#b3efd4]">shield</span>
              <span className="text-[11px] font-bold text-[#b3efd4] tracking-wide">
                Avg Yield: {averageYield.toFixed(2)}% p.a. • Capital Preservation
              </span>
            </div>
          </div>

          <ul className="space-y-4">
            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">analytics</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Capital Allocation &amp; Portfolio Valuation:</strong> Total Bond holdings cost basis is <strong>{formatIndianCurrency(totalCost, true)}</strong> across {data.length} active bonds with a current market valuation of <strong>{formatIndianCurrency(totalMarket, true)}</strong> (Unrealized P&amp;L: <strong>{totalGainLoss >= 0 ? '+' : ''}{formatIndianCurrency(totalGainLoss, true)}</strong> [{gainLossPct.toFixed(2)}%]).
              </p>
            </li>

            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">payments</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Annual Coupon Cashflow &amp; Real Yield:</strong> Weighted average coupon yield is <strong>{averageYield.toFixed(2)}% p.a.</strong> Generating an estimated annual interest payout of <strong>{formatIndianCurrency(Math.round(annualCoupon))} / yr</strong> ({formatIndianCurrency(Math.round(monthlyAverageCoupon))} / month). Real net inflation return (after 6.0% CPI inflation) is {
                  (averageYield - 6.0) >= 0 ? (
                    <strong className="text-[#b3efd4]">+{ (averageYield - 6.0).toFixed(2) }% p.a. (Real Yield Gain)</strong>
                  ) : (
                    <strong className="text-[#ffb4ab]">{ (averageYield - 6.0).toFixed(2) }% p.a. (Inflation Drag)</strong>
                  )
                }.
              </p>
            </li>

            <li className="flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] text-[#b3efd4] mt-0.5">shield</span>
              <p className="opacity-90 text-[#eff1ee] text-xs sm:text-sm">
                <strong>Credit Rating &amp; Type Allocation:</strong> Sovereign/Govt Bonds account for <strong>{govtPct}%</strong>, Corporate Debt accounts for <strong>{corporatePct}%</strong>, and Tax-Free/Other Bonds account for <strong>{Math.max(0, 100 - govtPct - corporatePct)}%</strong> of total fixed-income wealth.
              </p>
            </li>
          </ul>

          {/* Sub-Card Strategy Section */}
          <div className="mt-6 pt-6 border-t border-[#b3efd4]/20">
            <div className="flex items-start gap-3 p-4 bg-[#004532]/60 rounded-lg border border-[#b3efd4]/20">
              <span className="material-symbols-outlined text-[#b3efd4]">lightbulb</span>
              <div>
                <h4 className="uppercase tracking-wider mb-1 text-[#b3efd4] text-xs font-black">
                  Yield-to-Maturity &amp; Bond Laddering Strategy
                </h4>
                {averageYield < 7.5 ? (
                  <p className="opacity-90 text-xs text-[#eff1ee] m-0">
                    <strong>Yield Optimization:</strong> Your average bond yield ({averageYield.toFixed(2)}%) is below current PSU Corporate / AAA NBFC bond yields (7.80% - 8.25%). Consider reallocating maturing principal into AAA/AA+ rated corporate bonds or tax-free bonds for higher net post-tax returns.
                  </p>
                ) : (
                  <p className="opacity-90 text-xs text-[#eff1ee] m-0">
                    <strong>Bond Laddering Strategy:</strong> Your debt portfolio is yielding a strong weighted average of <strong>{averageYield.toFixed(2)}% p.a.</strong> Continue staggering maturity dates across 1-year to 5-year brackets to maintain steady liquidity cashflows.
                  </p>
                )}
              </div>
            </div>
          </div>

        </div>

        {/* Owner vs Bond Type Contributions Matrix Section */}
        <section className="mb-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#004532]/10 flex items-center justify-center text-[#004532]">
                <span className="material-symbols-outlined text-xl">grid_view</span>
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#181c1a] m-0 font-syne tracking-tight">Owner vs Bond Type Contributions Matrix</h2>
                <p className="text-xs text-[#404944] mt-0.5">Cross-allocation of bond investments across family members and debt categories</p>
              </div>
            </div>
            {matrixData.types.length > 0 && data.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#e8f5e9] text-[#004532] border border-[#004532]/15 shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-[#00a86b] animate-pulse"></span>
                  {matrixData.types.length} Bond Categor{matrixData.types.length !== 1 ? 'ies' : 'y'} • {data.length} Active Holding{data.length !== 1 ? 's' : ''}
                </span>
              </div>
            )}
          </div>

          {data.length === 0 || matrixData.rows.length === 0 ? (
            <div className="bg-white border border-[#e1e3e0] rounded-2xl p-10 text-center shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-[#f4f6f4] text-[#6f7973] flex items-center justify-center mx-auto mb-3">
                <span className="material-symbols-outlined text-2xl">account_balance_wallet</span>
              </div>
              <h3 className="text-base font-bold text-[#181c1a] mb-1">No Active Bond Holdings</h3>
              <p className="text-xs text-[#6f7973] max-w-md mx-auto mb-4">
                Add your bond investments or import data via spreadsheet to view your real-time owner vs bond type matrix.
              </p>
              <button
                type="button"
                onClick={() => { setEditing(null); setShowDrawer(true); }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#004532] text-white hover:bg-[#003828] transition-colors shadow-sm cursor-pointer border-none"
              >
                <span className="material-symbols-outlined text-sm">add</span>
                Add Bond Asset
              </button>
            </div>
          ) : (
            <div className="bg-white border border-[#e1e3e0] rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
              <div className="overflow-x-auto no-scrollbar">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-[#f7faf8] border-b border-[#e1e3e0]">
                      <th className="py-3.5 px-5 font-bold text-xs uppercase tracking-wider text-[#404944] min-w-[220px]">
                        Family Member
                      </th>
                      {matrixData.types.map((type) => (
                        <th 
                          key={type} 
                          className="py-3.5 px-4 font-bold text-xs uppercase tracking-wider text-[#404944] text-right min-w-[160px]"
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="material-symbols-outlined text-[15px] text-[#004532]">
                              {getBondTypeIcon(type)}
                            </span>
                            <span>{type}</span>
                          </div>
                        </th>
                      ))}
                      <th className="py-3.5 px-5 font-extrabold text-xs uppercase tracking-wider text-[#004532] text-right min-w-[170px] bg-[#f0f8f4]/80">
                        Total Bond Assets
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef1ee]">
                    {matrixData.rows.map((row, rIdx) => {
                      const memberShare = matrixData.grandTotal > 0 
                        ? ((row.total / matrixData.grandTotal) * 100).toFixed(1) 
                        : '0.0';

                      return (
                        <tr 
                          key={row.owner.id || rIdx} 
                          className="hover:bg-[#fbfdfb] transition-colors group"
                        >
                          {/* Family Member Info */}
                          <td className="py-4 px-5">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-[#004532]/10 text-[#004532] flex items-center justify-center font-black text-xs shrink-0 border border-[#004532]/15 shadow-2xs">
                                {row.initials}
                              </div>
                              <div>
                                <span className="font-bold text-sm text-[#181c1a] group-hover:text-[#004532] transition-colors block">
                                  {row.owner.name}
                                </span>
                                <span className="text-[11px] text-[#6f7973]">
                                  {row.owner.relationship || 'Self'} • {row.ownerBondCount} holding{row.ownerBondCount !== 1 ? 's' : ''}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Bond Type Matrix Cells */}
                          {row.typeContributions.map((contrib, cIdx) => (
                            <td key={`${row.owner.id}-${contrib.type}-${cIdx}`} className="py-4 px-4 text-right">
                              {contrib.sum > 0 ? (
                                <div>
                                  <span className="font-bold text-sm text-[#181c1a] font-numeric-data block">
                                    {formatIndianCurrency(contrib.sum)}
                                  </span>
                                  {row.total > 0 && (
                                    <span className="text-[10px] text-[#004532] font-semibold">
                                      {((contrib.sum / row.total) * 100).toFixed(0)}% of member
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[#a0aaa3] text-sm font-medium select-none">—</span>
                              )}
                            </td>
                          ))}

                          {/* Member Total Column */}
                          <td className="py-4 px-5 text-right bg-[#f0f8f4]/40">
                            <div>
                              <span className="font-black text-base text-[#004532] font-numeric-data block">
                                {formatIndianCurrency(row.total)}
                              </span>
                              <span className="text-[10px] text-[#6f7973] font-semibold">
                                {memberShare}% of total
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  {/* Summary Footer */}
                  <tfoot>
                    <tr className="bg-[#f3f7f4] border-t-2 border-[#004532]/20 font-bold">
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black uppercase text-[#004532] tracking-wider">
                            Total by Type
                          </span>
                        </div>
                        <span className="text-[11px] text-[#6f7973]">
                          Across all {owners.length} family member{owners.length !== 1 ? 's' : ''}
                        </span>
                      </td>

                      {/* Bond Type Column Totals */}
                      {matrixData.typeTotals.map((tot, tIdx) => {
                        const typeShare = matrixData.grandTotal > 0 
                          ? ((tot.sum / matrixData.grandTotal) * 100).toFixed(1) 
                          : '0.0';

                        return (
                          <td key={`tot-${tot.type}-${tIdx}`} className="py-4 px-4 text-right">
                            <span className="font-black text-sm text-[#181c1a] font-numeric-data block">
                              {formatIndianCurrency(tot.sum)}
                            </span>
                            <span className="text-[10px] text-[#004532] font-bold">
                              {typeShare}% share
                            </span>
                          </td>
                        );
                      })}

                      {/* Grand Total */}
                      <td className="py-4 px-5 text-right bg-[#004532] text-white">
                        <span className="text-[10px] uppercase font-bold tracking-wider opacity-80 block mb-0.5">
                          Portfolio Total
                        </span>
                        <span className="font-black text-lg text-white font-numeric-data tracking-tight block">
                          {formatIndianCurrency(matrixData.grandTotal)}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* Yield Map Section */}
        <section className="mb-10">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-bold text-[#191c1a] m-0">Yield Map</h2>
            <span className="text-xs text-[#404944] uppercase font-bold tracking-wider">Projected Annual Coupon Income</span>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-[#bec9c2] relative shadow-sm max-h-[500px] overflow-y-auto">
            <div className="space-y-8 pr-2">
              {owners
                .filter(owner => data.some(b => String(b.owner_id) === String(owner.id)))
                .map((owner) => {
                  const memberBonds = data.filter(b => String(b.owner_id) === String(owner.id));
                  const types = ["Government Bond", "Corporate Debt", "Tax-Free Bond", "RBI Sovereign"];
                  const interestByType = types.reduce((acc, type) => {
                    acc[type] = 0;
                    return acc;
                  }, {});
                  memberBonds.forEach(b => {
                    const cost = Number(b.valueAtCost) || 0;
                    const rate = Number(b.coupon) || Number(b.yield) || 0;
                    const interest = (cost * rate) / 100;
                    if (types.includes(b.bondType)) {
                      interestByType[b.bondType] = (interestByType[b.bondType] || 0) + interest;
                    }
                  });
                  const totalInterest = Object.values(interestByType).reduce((sum, val) => sum + val, 0);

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
                      <div className="flex-grow grid grid-cols-1 sm:grid-cols-5 gap-4 w-full">
                        {types.map((type) => {
                          const interest = interestByType[type] || 0;
                          return interest > 0 ? (
                            <div key={type} className="bg-[#f1f4f0] p-5 rounded-xl border border-[#bec9c2]/30 relative overflow-hidden group shadow-sm">
                              <div className="absolute top-0 left-0 w-1 h-full bg-[#725c00]"></div>
                              <span className="text-[10px] text-[#3f4944] uppercase font-bold mb-1 block truncate">{type}</span>
                              <span className="text-2xl font-bold text-[#725c00]">{formatIndianCurrency(interest, true, 2)}</span>
                            </div>
                          ) : (
                            <div key={type} className="min-w-[150px] p-5 bg-transparent border border-transparent"></div>
                          );
                        })}

                        {/* Total Interest for Member */}
                        <div className="bg-[#004532]/5 p-5 rounded-xl border border-[#004532]/20 relative overflow-hidden group shadow-sm">
                          <div className="absolute top-0 left-0 w-1.5 h-full bg-[#004532]"></div>
                          <span className="text-[10px] text-[#004532] uppercase font-bold mb-1 block">Total Coupon</span>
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
                  <p className="text-xl font-bold text-[#181c1a] leading-tight">Total Family Coupon</p>
                </div>
                <div className="flex-grow w-full">
                  <div className="bg-[#004532]/5 p-6 rounded-xl border border-[#004532]/20 relative overflow-hidden shadow-sm flex items-center justify-between">
                    <div className="absolute top-0 left-0 w-1.5 h-full bg-[#004532]"></div>
                    <span className="text-xs font-bold text-[#004532] uppercase tracking-wider">Combined Annual Coupon</span>
                    <span className="text-3xl font-black text-[#004532]">{formatIndianCurrency(
                      data.reduce((sum, b) => sum + (Number(b.valueAtCost) || 0) * (Number(b.coupon) || 0) / 100, 0),
                      true, 2
                    )}</span>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </section>

        {/* Bond Portfolio Folders Ledger Section */}
        <section className="mb-10 pt-4">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-bold text-[#191c1a] m-0">Bond Portfolio Folders</h2>
            <span className="text-xs text-[#404944] uppercase font-bold tracking-wider">Modular Ledger View</span>
          </div>

          <div className="space-y-6">
            {typeFolders.map((folder) => (
              <div key={folder.typeName} className="group-bank">
                {/* Folder Header */}
                <div className="flex items-center gap-3 mb-3 px-2">
                  <div className={`w-9 h-9 ${folder.style.bg} rounded-lg flex items-center justify-center font-bold`}>
                    <span className="material-symbols-outlined text-base">{folder.style.icon}</span>
                  </div>
                  <h3 className="text-lg font-bold text-[#181c1a]">{folder.typeName}</h3>
                  <span className="text-[10px] font-bold bg-[#e6e9e5] px-2 py-0.5 rounded text-[#3f4944]">
                    {folder.activeEntries} Active {folder.activeEntries === 1 ? 'Entry' : 'Entries'}
                  </span>
                </div>

                {/* Ledger entries */}
                <div className="bg-white border border-[#bec9c2] rounded-xl overflow-hidden divide-y divide-[#bec9c2]/20 shadow-sm">
                  {folder.bonds.map((bond) => {
                    const ownerNameText = ownerName(bond.owner_id, owners);
                    const ownerInit = ownerNameText !== '—' ? ownerNameText.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase() : 'UA';

                    return (
                      <div key={bond.id} className="grid grid-cols-2 md:grid-cols-7 gap-4 p-4 items-center ledger-row text-xs">
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Issuer</span>
                          <span className="font-semibold text-[#004532]">{bond.issuer || '—'}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Security Name</span>
                          <span className="font-mono">{bond.securityName}</span>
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
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Cost Value</span>
                          <span className="font-bold">{formatIndianCurrency(bond.valueAtCost, true, 2)}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Coupon</span>
                          <span className="font-medium">{Number(bond.coupon).toFixed(2)}%</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Maturity Date</span>
                          <span>{bond.maturityDate ? formatDateLocalized(bond.maturityDate, 'short') : 'Perpetual'}</span>
                        </div>
                        <div className="flex flex-col text-right">
                          <span className="text-[9px] text-[#3f4944] uppercase font-bold mb-1">Market Value</span>
                          <span className="font-black text-[#004532]">
                            {formatIndianCurrency(bond.valueAtMarket, true, 2)}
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
                          {bond.maturityDate ? formatDateLocalized(bond.maturityDate, 'short') : 'Perpetual'}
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

        {/* Dynamic Portfolio list & Sidebar panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4">
          
          {/* Active Portfolio Cards list */}
          <div className="lg:col-span-8 space-y-6">
            <div className="flex items-center justify-between px-2">
              <h2 className="text-lg font-bold text-[#191c1a]">Active Portfolio Cards</h2>
            </div>

            <div className="space-y-4 max-h-[670px] overflow-y-auto pr-2 custom-scrollbar">
              {data.map((bond) => {
                const ownerNameText = ownerName(bond.owner_id, owners);
                const todayStr = new Date().toISOString().split('T')[0];
                const daysLeft = daysUntil(bond.maturityDate);

                let isMatured = false;
                let isMaturingSoon = false;

                if (bond.maturityDate && bond.maturityDate < todayStr) {
                  isMatured = true;
                } else if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 30) {
                  isMaturingSoon = true;
                }

                return (
                  <div 
                    key={bond.id} 
                    onClick={() => openEditDrawer(bond)}
                    className={`bg-white border rounded-2xl p-5 hover:-translate-y-1 hover:shadow-lg transition-all duration-300 cursor-pointer relative ${
                      isMatured ? 'border-red-300' : isMaturingSoon ? 'border-amber-300' : 'border-[#bec9c2]/50'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[9px] bg-[#004532]/10 text-[#004532] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                            {bond.bondType}
                          </span>
                          {isMatured ? (
                            <span className="px-2 py-0.5 font-black text-[9px] rounded uppercase bg-red-100 text-red-800 border border-red-300">
                              Matured
                            </span>
                          ) : isMaturingSoon ? (
                            <span className="px-2 py-0.5 font-black text-[9px] rounded uppercase bg-amber-100 text-amber-800 border border-amber-300">
                              Maturing in {daysLeft}d
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 font-bold text-[9px] rounded uppercase bg-[#b3efd4]/30 text-[#00513b]">
                              Active ({daysLeft !== null ? `${daysLeft}d` : 'Perpetual'})
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-extrabold text-[#002d1f] mt-1.5">{bond.securityName}</h3>
                        <p className="text-xs text-[#404944] mt-0.5">{bond.issuer || 'Government / Corporate Issuer'}</p>
                      </div>

                      <div className="text-right">
                        <p className="text-[10px] text-[#404944] uppercase font-bold tracking-wider">Market Value</p>
                        <p className="text-xl font-black text-[#004532] tracking-tight">{formatIndianCurrency(bond.valueAtMarket)}</p>
                      </div>
                    </div>

                    {/* Notification Alert Banners */}
                    {isMatured && (
                      <div className="bg-red-50 border border-red-200 rounded-lg p-2.5 mb-3 flex items-start gap-2 text-xs text-red-800 font-bold">
                        <span className="material-symbols-outlined text-red-600 text-base mt-0.5">report_problem</span>
                        <div>
                          <span>Bond Matured: Matured on {formatDateLocalized(bond.maturityDate)}. Collect principal or execute reinvestment.</span>
                        </div>
                      </div>
                    )}

                    {isMaturingSoon && (
                      <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 mb-3 flex items-start gap-2 text-xs text-amber-800 font-bold">
                        <span className="material-symbols-outlined text-amber-600 text-base mt-0.5">alarm</span>
                        <div>
                          <span>Maturing Soon: Reaches maturity in {daysLeft} days on {formatDateLocalized(bond.maturityDate)}.</span>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-4 gap-3 pt-3 border-t border-[#bec9c2]/20 text-xs font-semibold text-[#191c1a]">
                      <div>
                        <p className="text-[9px] text-[#404944] uppercase font-bold mb-0.5">Owner</p>
                        <p className="truncate">{ownerNameText}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-[#404944] uppercase font-bold mb-0.5">Coupon Rate</p>
                        <p className="text-[#725c00] font-extrabold">{Number(bond.coupon).toFixed(2)}%</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-[#404944] uppercase font-bold mb-0.5">Face Value</p>
                        <p>{formatIndianCurrency(bond.valueAtCost, true)}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-[#404944] uppercase font-bold mb-0.5">Maturity Date</p>
                        <p>{bond.maturityDate ? formatDateLocalized(bond.maturityDate, 'short') : 'Perpetual'}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Maturity Timeline timeline + Issuer Allocation Donut chart */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* Maturity Timeline timeline */}
            <div className="bg-white rounded-xl p-6 shadow-sm border border-[#e1e3e0]">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-label-md text-label-md text-on-surface-variant uppercase font-bold text-xs m-0">Maturity Timeline</h3>
                <span className="text-[10px] text-[#404944] font-bold uppercase tracking-wider">{data.filter(b => b.maturityDate).length} Dated Bonds</span>
              </div>
              
              <div className="space-y-4 max-h-[320px] overflow-y-auto pr-2 custom-scrollbar">
                {data.filter(b => b.maturityDate).sort((a,b) => new Date(a.maturityDate) - new Date(b.maturityDate)).map(bond => (
                  <div key={bond.id} className="flex gap-3 border-l-2 border-[#004532] pl-3 py-1">
                    <div>
                      <p className="text-xs font-bold text-[#191c1a]">{bond.securityName}</p>
                      <p className="text-[10px] text-[#404944]">{formatDateLocalized(bond.maturityDate, 'short')}</p>
                    </div>
                    <div className="ml-auto text-right font-semibold text-xs text-[#004532]">
                      {formatIndianCurrencyCompact(bond.valueAtMarket || bond.valueAtCost)}
                    </div>
                  </div>
                ))}
                {data.filter(b => b.maturityDate).length === 0 && (
                  <p className="text-xs text-on-surface-variant italic">No dated maturities scheduled.</p>
                )}
              </div>
            </div>

            {/* Issuer Allocation Donut chart */}
            <div className="bg-white rounded-xl p-6 shadow-sm border border-[#e1e3e0]">
              <h3 className="font-label-md text-label-md text-on-surface-variant uppercase mb-6 font-bold text-xs">Issuer Allocation</h3>
              <div className="flex flex-col items-center gap-6">
                <div className="relative w-36 h-36 flex items-center justify-center">
                  <svg width="144" height="144" viewBox="0 0 36 36" className="transform -rotate-90">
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
                      />
                    ))}
                  </svg>
                  <div className="absolute flex flex-col items-center text-center">
                    <span className="font-numeric-data text-base font-bold text-primary">{formatIndianCurrencyCompact(totalMarket)}</span>
                    <span className="font-caption-xs text-[9px] text-[#404944] uppercase font-semibold">Total</span>
                  </div>
                </div>
                
                <div className="w-full space-y-2 text-xs font-semibold">
                  {doughnutSectors.map((sector) => (
                    <div key={sector.name} className="flex justify-between items-center text-[#191c1a]">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: sector.color }} />
                        <span>{sector.name}</span>
                      </div>
                      <span>{sector.pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

          </div>
        </div>

      </div>

      {/* Drawer Form Modal */}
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
              {/* Header */}
                <div className="p-6 border-b border-[#bec9c2] flex items-center justify-between bg-[#f8faf6] shrink-0">
                  <div>
                    <h2 className="asset-drawer-title text-xl font-bold text-[#002d1f] tracking-tight m-0">
                      {editing ? "Edit Bond Asset" : "Add New Bond Asset"}
                    </h2>
                    <p className="asset-drawer-subtitle text-xs text-[#404944] m-0 mt-1">
                      Record fixed income bonds, sovereign debt & coupon schedules
                    </p>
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
                <form onSubmit={handleFormSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden overscroll-contain">
                  <div className="p-6 flex-1 min-h-0 overflow-y-auto flex flex-col gap-6 text-xs font-semibold overscroll-contain">
                    {errors.length > 0 && (
                      <div className="mb-2 p-4 bg-[#ffdad6] border border-[#ba1a1a]/20 rounded-lg text-xs font-semibold text-[#ba1a1a] space-y-1">
                        {errors.map((err, idx) => (
                          <div key={idx}>• {err}</div>
                        ))}
                      </div>
                    )}
                
                {/* Bond Name & Issuer */}
                <div className="flex flex-col gap-1.5">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Bond Name *</label>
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
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Issuer *</label>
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
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Face Value ({currencySymbol}) *</label>
                    <IndianNumberInput
                      value={form.valueAtCost}
                      onChange={val => setForm({ ...form, valueAtCost: val, valueAtMarket: form.valueAtMarket || val })}
                      placeholder="0.00"
                      className="w-full p-3 bg-[#f8faf6] border border-[#e1e3e0] rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                      required
                    />
                  </div>

                  <div className="flex flex-col gap-1.5 col-span-1">
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Coupon (%)</label>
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
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Yield (%) *</label>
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
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Current Market Value ({currencySymbol})</label>
                    <IndianNumberInput
                      value={form.valueAtMarket}
                      onChange={val => setForm({ ...form, valueAtMarket: val })}
                      placeholder="Same as face value if blank"
                      className="w-full p-3 bg-[#f8faf6] border border-[#e1e3e0] rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Maturity Date</label>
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
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Owner *</label>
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
                    <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Category</label>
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

                  </div>

                  {/* Actions - Docked in Footer */}
                  <div 
                    className="p-4 border-t border-[#e1e3e0] bg-white shrink-0 flex items-center gap-3 overscroll-none"
                    onWheel={(e) => e.stopPropagation()}
                    onTouchMove={(e) => e.stopPropagation()}
                  >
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
                      className="px-5 py-2 bg-white border border-[#bec9c2] text-[#191c1a] hover:bg-[#f1f4f0] font-bold rounded-lg transition-all text-xs cursor-pointer border-solid ml-auto"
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
        );
        return typeof document !== 'undefined' && document.body ? createPortal(modalContent, document.body) : modalContent;
      })()}

      {/* Clear All Confirmation Modal */}
      {confirmClearAll && (
        <ConfirmDialog
          title="Delete All Bonds"
          msg={`Are you sure you want to permanently delete all ${data.length} Bond holdings? This action cannot be undone.`}
          onConfirm={handleClearAll}
          onCancel={() => setConfirmClearAll(false)}
        />
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <ConfirmDialog
          msg="Are you sure you want to delete this Bond asset? This action cannot be undone."
          onConfirm={() => handleDeleteConfirm(confirmDeleteId)}
          onCancel={() => setConfirmDeleteId(null)}
        />
      )}

      {/* Import Confirmation & Allocation Modal */}
      <ImportConfirmModal
        isOpen={!!pendingImport}
        onClose={() => setPendingImport(null)}
        onConfirm={handleConfirmImportAllocation}
        pageName="Bonds"
        assetLabel="Bonds"
        assetType="bonds"
        fileName={pendingImport?.fileName}
        existingCount={pendingImport?.existingCount || 0}
        importedItems={pendingImport?.importedItems || []}
        owners={owners}
      />

    </div>
  );
}
