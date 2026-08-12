import { useState, useEffect, useMemo, useContext } from 'react';
import { theme } from '../utils/constants';
import { DB } from '../utils/db';
import { today, genId, parseCSVLine } from '../utils/formatters';
import { ConfirmDialog, ownerName, SectionNavigationContext } from './SharedComponents';
import { fetchStockPrice } from '../utils/priceupdater';
import * as XLSX from 'xlsx';
import { validateImportFile, downloadImportTemplate, extractSheetRows, getImportRowVal, parseExcelDate } from '../utils/importSchemas';
import { ImportConfirmModal } from './ImportConfirmModal';

// Format currency using Indian number system (e.g. ₹10,21,250 or ₹23.14)
const formatIndianCurrency = (value, showSymbol = true, decimals = 0) => {
  const num = Number(value) || 0;
  const formatted = num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return showSymbol ? `₹${formatted}` : formatted;
};

// Compact Indian format (e.g. ₹1.50L or ₹2.40Cr)
const formatIndianCurrencyCompact = (value) => {
  const num = Number(value) || 0;
  if (Math.abs(num) >= 1e7) {
    return `₹${(num / 1e7).toFixed(2)}Cr`;
  }
  if (Math.abs(num) >= 1e5) {
    return `₹${(num / 1e5).toFixed(2)}L`;
  }
  return `₹${num.toLocaleString('en-IN')}`;
};

const getOwnerAvatar = (ownerNameStr) => {
  const name = (ownerNameStr || "").toLowerCase();
  if (name.includes("father") || name.includes("dad") || name.includes("papa") || name.includes("vikram")) {
    return "https://lh3.googleusercontent.com/aida-public/AB6AXuD83rQxVvuyTDT1GdfA8FWPVO2-ivIByWZRp3glN0R8tisQDQYSi8iTS8ymplT2SU6nHJaEEIkjTX9F-LBfnKSqys3mbggquevdbnaFsqZIn9uph0MgkOX2lWbcRtzr-52Jjq5Kam0lGLHWWA2YGm3-mV3SJJdzt_Y6_gZcZXV80ilC1XDjX8qm-zB3c-863_rTF9JwpNp5laK5VCD_m4KWpc3tXIcVpUlvIyQeKSszTm7lPoNim-9OWz4ViZlfvTwX3wq6QUr_iD6A";
  }
  if (name.includes("mother") || name.includes("mom") || name.includes("mum") || name.includes("anita")) {
    return "https://lh3.googleusercontent.com/aida-public/AB6AXuBUJbD8qiXYFDCdcW5nOAo93BY8Sa2lQ94I-8xRPtK9xh7QJKhc7xepsAkanl4tUvOgf_Bd3hKqqZzHmjAO_4iWdW2dZ9gQF-xwimpn5iHx30ABV-wdZ9hekYvbtNys5twN7eVfizMbcKb3gQjYl9vporkCriNo6_dYMMdujabId2fEJnU5XHRRTeG3Wbu0DS_H0PijlgH7atGvkHqhwU9TR33ZoBxx7Bto2PAlhNzASQk51NeJXwObLnFTBQVFWWLsLZ9Q69_thZVR";
  }
  if (name.includes("spouse") || name.includes("wife") || name.includes("sarah")) {
    return "https://lh3.googleusercontent.com/aida-public/AB6AXuCDGhE1Tn2RykUWcxXElYXkx4bhao-IV7pudIeepbG51xDUfsYqjApFj4rFg0gUcTiZxNyiR4m36knHAfeeS4-QWSYWx6_6B_-i99i4kSItyM97NieepL0Q7qerMKzGoAM-FBLJ_k6JxOPgaJj1o44UW0k7gOnmS7Mhr_QdG9OBCg-MmPGK8cPhQ5zpdNYQnGOkYw5hn1kosvs4KKUT5RDYtEw0jzjzYO-sh-aW66H_cGvlj5pxywUQflUUfJdm_wnOlbUTAxsGR_vC";
  }
  // Default/Aditya avatar
  return "https://lh3.googleusercontent.com/aida-public/AB6AXuA-K50Ak3YEIfjdwjVCwp1_FVojQc7me30qlnTNLvD4-0WNiKpGOyoK_kLdLtd4z5q7WqvyLpLjhKBt_WfTXxlvTa_yPFbeZifC0HinZ3gzz0ooxPGJHuLHeS-4fMXAuA8mJ5KAulJeqiQECYGqIoC_OIwrv-3C8yN8oYAOaX7atv1hWisRPnuMYS7kb3ZxDimMRoiUdrinRBhlAIyBt_QRIi-uCRbwJymBw8602FIDGL5S03Yu1-Dw8Pp1YnZBmmR6uK0YJeYiMaf8";
};

// Spot Price Configuration (in INR: precious metals per gram, crude per barrel)
const SPOT_PRICES = {
  "Gold": 5483.47,
  "Silver": 62.11,
  "Platinum": 2449.19,
  "WTI Crude": 6531.37,
  "Palladium": 2748.73,
  "Brent": 6922.15
};

export default function CommoditiesSection({ owners, showToast }) {
  const [data, setData] = useState([]);
  const [pendingImport, setPendingImport] = useState(null);
  const [showDrawer, setShowDrawer] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [errors, setErrors] = useState([]);
  const [search, setSearch] = useState("");

  const [form, setForm] = useState({
    owner_id: "",
    name: "",
    category: "Precious Metal Bar",
    commodityType: "Gold",
    grams: "",
    ratePerGram: "",
    purchaseDate: "",
    storageLocation: ""
  });

  const [liveSpotPrices, setLiveSpotPrices] = useState(SPOT_PRICES);
  const [spotHistory, setSpotHistory] = useState({
    "Gold": [5470, 5475, 5480, 5478, 5483.47],
    "Silver": [62.90, 62.60, 62.20, 62.10, 62.11],
    "Platinum": [2430, 2435, 2440, 2445, 2449.19],
    "WTI Crude": [6470, 6500, 6520, 6510, 6531.37],
    "Palladium": [2730, 2735, 2740, 2745, 2748.73],
    "Brent": [6850, 6890, 6900, 6910, 6922.15]
  });
  const [priceDirections, setPriceDirections] = useState({});

  // Fetch daily commodity prices and convert to INR on mount
  useEffect(() => {
    const fetchDailyPrices = async () => {
      const tickers = {
        "Gold": "GC=F",
        "Silver": "SI=F",
        "Platinum": "PL=F",
        "WTI Crude": "CL=F",
        "Palladium": "PA=F",
        "Brent": "BZ=F"
      };

      // Fetch exchange rate first
      let exchangeRate = 83.5;
      try {
        const rateRes = await fetchStockPrice("USDINR=X");
        if (rateRes.success && rateRes.data && rateRes.data.price) {
          exchangeRate = Number(rateRes.data.price);
        }
      } catch (err) {
        console.error("Failed to fetch USD/INR rate, using fallback 83.5", err);
      }

      const promises = Object.entries(tickers).map(async ([name, symbol]) => {
        try {
          const res = await fetchStockPrice(symbol);
          return { name, res };
        } catch (err) {
          return { name, error: err.message };
        }
      });

      const results = await Promise.all(promises);

      setLiveSpotPrices(prev => {
        const next = { ...prev };
        const directions = {};
        
        results.forEach(({ name, res, error }) => {
          if (!error && res && res.success && res.data && res.data.price) {
            const usdPrice = Number(res.data.price);
            let inrPrice;
            if (["Gold", "Silver", "Platinum", "Palladium"].includes(name)) {
              // Convert USD per troy ounce to INR per gram (1 troy oz = 31.1034768 grams)
              inrPrice = (usdPrice / 31.1034768) * exchangeRate;
            } else {
              // Convert USD per barrel to INR per barrel
              inrPrice = usdPrice * exchangeRate;
            }

            const priceVal = Number(inrPrice.toFixed(2));
            next[name] = priceVal;
            
            const basePrice = SPOT_PRICES[name] || priceVal;
            directions[name] = priceVal >= basePrice ? 'up' : 'down';
          }
        });
        
        setPriceDirections(directions);

        // Update history
        setSpotHistory(prevHist => {
          const nextHist = { ...prevHist };
          results.forEach(({ name, res, error }) => {
            if (!error && res && res.success && res.data && res.data.price) {
              const usdPrice = Number(res.data.price);
              let inrPrice;
              if (["Gold", "Silver", "Platinum", "Palladium"].includes(name)) {
                inrPrice = (usdPrice / 31.1034768) * exchangeRate;
              } else {
                inrPrice = usdPrice * exchangeRate;
              }
              const priceVal = Number(inrPrice.toFixed(2));
              if (nextHist[name]) {
                const arr = [...nextHist[name]];
                arr.push(priceVal);
                if (arr.length > 5) {
                  arr.shift();
                }
                nextHist[name] = arr;
              }
            }
          });
          return nextHist;
        });

        return next;
      });
    };

    fetchDailyPrices();
  }, []);


  const { goBack } = useContext(SectionNavigationContext) || {};

  // Resolve Spot Price for an item
  const getSpotPrice = (type) => {
    return liveSpotPrices[type] || liveSpotPrices.Gold;
  };

  // Load commodities from database
  const loadCommodities = () => {
    const rows = DB.get("commodities") || [];
    setData(rows);
  };

  useEffect(() => {
    loadCommodities();
    const interval = setInterval(loadCommodities, 2000);
    return () => clearInterval(interval);
  }, [owners]);

  // Auto-fill owner if only one exists
  useEffect(() => {
    if (owners && owners.length === 1 && !editing && !form.owner_id) {
      setForm(prev => ({ ...prev, owner_id: owners[0].id }));
    }
  }, [owners, editing, form.owner_id]);

  // Live Dynamic Calculations
  const calculations = useMemo(() => {
    let totalCost = 0;
    let totalMarket = 0;
    let goldWeight = 0;
    let goldCost = 0;
    let goldMarketVal = 0;
    let silverWeight = 0;
    let silverCost = 0;
    let silverMarketVal = 0;

    let goldBarWeight = 0;
    let goldBarMarketVal = 0;
    let goldJwlWeight = 0;
    let goldJwlMarketVal = 0;

    let silverBarWeight = 0;
    let silverBarMarketVal = 0;
    let silverJwlWeight = 0;
    let silverJwlMarketVal = 0;

    data.forEach(item => {
      const weight = Number(item.grams) || 0;
      const rate = Number(item.ratePerGram) || 0;
      const cost = weight * rate;
      const spot = getSpotPrice(item.commodityType);
      const market = weight * spot;

      totalCost += cost;
      totalMarket += market;

      if (item.commodityType === "Gold") {
        goldWeight += weight;
        goldCost += cost;
        goldMarketVal += market;
        if (item.category === "Jewellery") {
          goldJwlWeight += weight;
          goldJwlMarketVal += market;
        } else {
          goldBarWeight += weight;
          goldBarMarketVal += market;
        }
      } else if (item.commodityType === "Silver") {
        silverWeight += weight;
        silverCost += cost;
        silverMarketVal += market;
        if (item.category === "Jewellery") {
          silverJwlWeight += weight;
          silverJwlMarketVal += market;
        } else {
          silverBarWeight += weight;
          silverBarMarketVal += market;
        }
      }
    });

    const totalGainLoss = totalMarket - totalCost;
    const gainLossPct = totalCost > 0 ? (totalGainLoss / totalCost) * 100 : 0;

    // Portfolio Allocation Ratio
    const allSavings = DB.get("savings").reduce((s, a) => s + Number(a.balance || 0), 0);
    const allFD = DB.get("fd").reduce((s, a) => s + Number(a.principal || 0), 0);
    const allStocks = DB.get("stocks").reduce((s, a) => s + Number(a.qty || 0) * Number(a.cmp || 0), 0);
    const allMF = DB.get("mf").reduce((s, a) => s + Number(a.marketValue || 0), 0);
    const allRetirals = DB.get("retirals").reduce((s, a) => s + Number(a.currentAmount || 0), 0);
    const allBonds = DB.get("bonds").reduce((s, a) => s + Number(a.valueAtMarket || 0), 0);
    const allPMS = DB.get("pms").reduce((s, a) => s + Number(a.currentAmount || 0), 0);
    const allProperty = DB.get("property").reduce((s, a) => s + Number(a.marketValue || 0), 0);
    const totalAssets = allSavings + allFD + allStocks + allMF + allRetirals + allBonds + totalMarket + allPMS + allProperty;

    const allocationPct = totalAssets > 0 ? ((totalMarket / totalAssets) * 100).toFixed(1) : "0.0";

    // Hedge Score based on proportion of Gold & Silver (perfect hedges)
    const hedgeScore = totalMarket > 0 ? Math.min(100, Math.max(40, Math.round(((goldMarketVal + silverMarketVal) / totalMarket) * 100))) : 92;

    return {
      totalCost,
      totalMarket,
      totalGainLoss,
      gainLossPct,
      goldWeight,
      goldCost,
      goldMarketVal,
      silverWeight,
      silverCost,
      silverMarketVal,
      goldBarWeight,
      goldBarMarketVal,
      goldJwlWeight,
      goldJwlMarketVal,
      silverBarWeight,
      silverBarMarketVal,
      silverJwlWeight,
      silverJwlMarketVal,
      allocationPct,
      hedgeScore
    };
  }, [data]);

  // Ownership shares
  const ownershipData = useMemo(() => {
    const totals = {};
    data.forEach(item => {
      const weight = Number(item.grams) || 0;
      const spot = getSpotPrice(item.commodityType);
      const marketVal = weight * spot;
      
      const primaryOwnerId = item.owner_id;
      const jointOwnerId = item.joint_owner_id;

      if (jointOwnerId) {
        // split 50/50 for joint ownership representation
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

  // Projections: 15-year SVG Growth Projection
  const projectionPoints = useMemo(() => {
    const startVal = calculations.totalMarket || 842500;
    const cagr = 0.072; // 7.2% historical CAGR
    
    const val5y = startVal * Math.pow(1 + cagr, 5);
    const val10y = startVal * Math.pow(1 + cagr, 10);
    const val15y = startVal * Math.pow(1 + cagr, 15);

    // map points to fits 500x150 SVG viewBox
    // x ranges from 20 to 480
    // y ranges from 130 (lower value) to 20 (higher value)
    const points = [
      { x: 20, val: startVal },
      { x: 170, val: val5y },
      { x: 320, val: val10y },
      { x: 480, val: val15y }
    ];

    const minVal = startVal;
    const maxVal = val15y * 1.05;
    const valRange = maxVal - minVal || 1;

    const svgPoints = points.map(p => ({
      x: p.x,
      y: 130 - ((p.val - minVal) / valRange) * 110,
      val: p.val
    }));

    const pathD = `M ${svgPoints[0].x} ${svgPoints[0].y} ` +
      `C ${(svgPoints[0].x + svgPoints[1].x)/2} ${(svgPoints[0].y + svgPoints[1].y)/2}, ` +
      `${(svgPoints[1].x + svgPoints[2].x)/2} ${(svgPoints[1].y + svgPoints[2].y)/2}, ` +
      `${svgPoints[2].x} ${svgPoints[2].y} ` +
      `S ${(svgPoints[2].x + svgPoints[3].x)/2} ${(svgPoints[2].y + svgPoints[3].y)/2}, ` +
      `${svgPoints[3].x} ${svgPoints[3].y}`;

    return {
      svgPoints,
      pathD,
      val5y,
      val10y,
      val15y
    };
  }, [calculations.totalMarket]);

  // Search filter list
  const filteredHoldings = useMemo(() => {
    return data.filter(item => {
      const searchLower = search.toLowerCase();
      const nameMatch = (item.name || "").toLowerCase().includes(searchLower);
      const catMatch = (item.category || "").toLowerCase().includes(searchLower);
      const typeMatch = (item.commodityType || "").toLowerCase().includes(searchLower);
      return nameMatch || catMatch || typeMatch;
    });
  }, [data, search]);

  // Export CSV
  const handleExport = () => {
    if (data.length === 0) {
      showToast("No commodities to export", "info");
      return;
    }
    const headers = ["Asset Name", "Category", "Commodity Type", "Owner ID", "Grams", "Purchase Rate per Gram", "Purchase Date", "Storage Location"];
    const csvContent = "data:text/csv;charset=utf-8," 
      + headers.join(",") + "\n"
      + data.map(item => [
          `"${item.name}"`,
          `"${item.category}"`,
          `"${item.commodityType}"`,
          `"${item.owner_id}"`,
          item.grams,
          item.ratePerGram,
          item.purchaseDate || "",
          `"${item.storageLocation || ""}"`
        ].join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "MyCFO_Commodities.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Commodities exported successfully!", "success");
  };

  // Import CSV / XLSX
  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');
    const reader = new FileReader();

    reader.onload = async (event) => {
      try {
        const dataArray = new Uint8Array(event.target.result);
        const wb = XLSX.read(dataArray, { type: 'array', cellDates: true });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const rows = extractSheetRows(ws);

        const validation = validateImportFile(rows, 'commodities');
        if (!validation.valid) {
          showToast(validation.error, "error");
          return;
        }
        if (validation.unrecognizedColumns.length > 0) {
          showToast(`Unrecognized columns ignored: ${validation.unrecognizedColumns.join(', ')}`, "warning");
        }

        const findOwnerId = (ownerStr) => {
          if (!ownerStr) return owners[0]?.id || "";
          const lowerStr = String(ownerStr).trim().toLowerCase();
          const found = owners.find(o => {
            const nameLower = o.name.toLowerCase();
            if (nameLower === lowerStr) return true;
            const initials = o.name.split(' ').map(w => w[0]).join('').toLowerCase();
            if (initials === lowerStr) return true;
            if (nameLower.includes(lowerStr)) return true;
            return false;
          });
          return found ? found.id : (owners[0]?.id || "");
        };

        const importedItems = rows.map((r, index) => {
          const name = getImportRowVal(r, 'Asset Name', 'commodities') || `Commodity #${index + 1}`;
          const category = getImportRowVal(r, 'Category', 'commodities') || 'Precious Metal Bar';
          const commodityType = getImportRowVal(r, 'Commodity Type', 'commodities') || 'Gold';
          const ownerRaw = getImportRowVal(r, 'Primary Owner', 'commodities');
          const grams = Number(String(getImportRowVal(r, 'Weight (Grams)', 'commodities') || 0).replace(/[^0-9.]/g, '')) || 0;
          const ratePerGram = Number(String(getImportRowVal(r, 'Purchase Rate/Gram', 'commodities') || 0).replace(/[^0-9.]/g, '')) || 0;
          const rawDate = getImportRowVal(r, 'Purchase Date', 'commodities');
          const purchaseDate = parseExcelDate(rawDate, today());
          const storageLocation = getImportRowVal(r, 'Storage Location', 'commodities') || 'Safe Vault';

          return {
            id: genId(),
            name,
            category,
            commodityType,
            owner_id: findOwnerId(ownerRaw),
            grams,
            ratePerGram,
            purchaseDate,
            storageLocation,
            amount: grams * ratePerGram
          };
        });

        if (importedItems.length === 0) {
          showToast("No valid records found in file", "error");
          return;
        }

        setPendingImport({
          fileName: file.name,
          importedItems: importedItems,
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
    const targetOwnerId = result?.selectedOwnerId || owners[0]?.id || "";
    const importMode = result?.importMode || (data.length > 0 ? 'append' : 'replace');
    const targetOwnerName = result?.selectedOwner?.name || owners[0]?.name || "Family Member";

    const allocatedItems = pendingImport.importedItems.map(item => ({
      ...item,
      owner_id: targetOwnerId
    }));

    const finalData = importMode === 'replace' ? allocatedItems : [...data, ...allocatedItems];
    await DB.set("commodities", finalData);
    setData(finalData);
    setPendingImport(null);
    const totalVal = allocatedItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    showToast(`Allocated ${allocatedItems.length} Commodities (₹${Math.round(totalVal).toLocaleString('en-IN')}) to ${targetOwnerName}!`, "success");
  };

  const openAddDrawer = () => {
    setEditing(null);
    setErrors([]);
    setForm({
      owner_id: owners[0]?.id || "",
      joint_owner_id: "",
      name: "",
      category: "Precious Metal Bar",
      commodityType: "Gold",
      grams: "",
      ratePerGram: "",
      purchaseDate: today(),
      storageLocation: ""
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

    const requiredFields = ["name", "owner_id", "grams", "ratePerGram"];
    const missing = requiredFields.filter(f => !form[f]);
    if (missing.length > 0) {
      setErrors(["Please fill in all required fields"]);
      showToast("Missing required fields", "error");
      return;
    }

    if (Number(form.grams) <= 0 || Number(form.ratePerGram) <= 0) {
      const isOil = ["WTI Crude", "Brent"].includes(form.commodityType);
      setErrors([`${isOil ? "Quantity" : "Weight"} and Purchase Rate must be positive numbers greater than 0`]);
      showToast("Invalid numeric values", "error");
      return;
    }

    const weight = Number(form.grams);
    const rate = Number(form.ratePerGram);
    const amountVal = weight * rate;

    const currentList = DB.get("commodities") || [];
    let updatedList;
    if (editing) {
      updatedList = currentList.map(item => item.id === editing.id ? { 
        ...form, 
        grams: weight,
        ratePerGram: rate,
        amount: amountVal,
        id: editing.id 
      } : item);
    } else {
      updatedList = [...currentList, { 
        ...form, 
        grams: weight,
        ratePerGram: rate,
        amount: amountVal,
        id: genId() 
      }];
    }

    await DB.set("commodities", updatedList);
    setData(updatedList);
    setShowDrawer(false);
    showToast(editing ? "Commodity updated successfully" : "Commodity added successfully", "success");
  };

  const handleDeleteConfirm = async (id) => {
    const currentList = DB.get("commodities") || [];
    const updatedList = currentList.filter(item => item.id !== id);
    await DB.set("commodities", updatedList);
    setData(updatedList);
    setConfirmDeleteId(null);
    setShowDrawer(false);
    showToast("Commodity deleted successfully", "success");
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
        .progress-ring__circle {
          transition: stroke-dashoffset 0.35s;
          transform: rotate(-90deg);
          transform-origin: 50% 50%;
        }
        .flash-ticker-up {
          animation: tickerFlashUp 0.8s ease-out;
        }
        .flash-ticker-down {
          animation: tickerFlashDown 0.8s ease-out;
        }
        @keyframes tickerFlashUp {
          0% { color: #1b6b51; font-weight: 800; }
          100% { color: inherit; }
        }
        @keyframes tickerFlashDown {
          0% { color: #ba1a1a; font-weight: 800; }
          100% { color: inherit; }
        }
      `}</style>

      <div className="w-full py-2">
        {/* Header Section */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Commodities</h1>
            <p className="text-sm text-[#404944] mt-1">
              Monitor precious metals, inflation hedges, and long-term wealth preservation assets.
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
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImport} className="hidden" />
            </label>
            
            <button 
              type="button"
              onClick={openAddDrawer}
              className="flex items-center gap-2 px-4 py-2 bg-[#002d1f] text-white rounded-lg font-bold text-xs transition-all hover:bg-[#002116] shadow-sm cursor-pointer border-none"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              Add Commodity
            </button>
          </div>
        </header>

        {/* KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 mb-8">
          
          {/* Total Value */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[140px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Commodity Value</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {formatIndianCurrency(calculations.totalMarket)}
              </h3>
              <p className={`${calculations.totalGainLoss >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'} text-[10px] flex items-center mt-2 font-bold`}>
                <span className="material-symbols-outlined text-[14px] mr-1">
                  {calculations.totalGainLoss >= 0 ? 'trending_up' : 'trending_down'}
                </span>
                {calculations.totalGainLoss >= 0 ? '+' : ''}{calculations.gainLossPct.toFixed(2)}%
              </p>
            </div>
          </div>

          {/* Gold Holdings */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[160px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Gold Holdings</p>
            <div className="w-full space-y-2 mt-2">
              <div className="flex justify-between items-center border-b border-[#e1e3e0]/30 pb-2">
                <div className="text-left">
                  <div className="text-xs font-semibold text-[#002d1f]">Gold Biscuits</div>
                  <div className="text-[10px] text-[#404944]">{calculations.goldBarWeight.toFixed(0)}g</div>
                </div>
                <div className="text-right text-xs text-[#002d1f] font-bold">
                  {formatIndianCurrency(calculations.goldBarMarketVal)}
                </div>
              </div>
              <div className="flex justify-between items-center pt-1">
                <div className="text-left">
                  <div className="text-xs font-semibold text-[#002d1f]">Jewellery</div>
                  <div className="text-[10px] text-[#404944]">{calculations.goldJwlWeight.toFixed(0)}g</div>
                </div>
                <div className="text-right text-xs text-[#002d1f] font-bold">
                  {formatIndianCurrency(calculations.goldJwlMarketVal)}
                </div>
              </div>
            </div>
            <div className="mt-3 pt-2 border-t border-[#002d1f]/10 w-full flex justify-between items-baseline">
              <span className="font-bold text-[#002d1f] text-xs">{calculations.goldWeight.toFixed(0)}g Total</span>
              <span className="text-[10px] text-[#404944]">
                {formatIndianCurrency(calculations.goldMarketVal)}
              </span>
            </div>
          </div>

          {/* Silver Holdings */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[160px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Silver Holdings</p>
            <div className="w-full space-y-2 mt-2">
              <div className="flex justify-between items-center border-b border-[#e1e3e0]/30 pb-2">
                <div className="text-left">
                  <div className="text-xs font-semibold text-[#002d1f]">Silver Bars</div>
                  <div className="text-[10px] text-[#404944]">{(calculations.silverBarWeight / 1000).toFixed(1)}kg</div>
                </div>
                <div className="text-right text-xs text-[#002d1f] font-bold">
                  {formatIndianCurrency(calculations.silverBarMarketVal)}
                </div>
              </div>
              <div className="flex justify-between items-center pt-1">
                <div className="text-left">
                  <div className="text-xs font-semibold text-[#002d1f]">Silver Items</div>
                  <div className="text-[10px] text-[#404944]">{(calculations.silverJwlWeight / 1000).toFixed(1)}kg</div>
                </div>
                <div className="text-right text-xs text-[#002d1f] font-bold">
                  {formatIndianCurrency(calculations.silverJwlMarketVal)}
                </div>
              </div>
            </div>
            <div className="mt-3 pt-2 border-t border-[#002d1f]/10 w-full flex justify-between items-baseline">
              <span className="font-bold text-[#002d1f] text-xs">{(calculations.silverWeight / 1000).toFixed(1)}kg Total</span>
              <span className="text-[10px] text-[#404944]">
                {formatIndianCurrency(calculations.silverMarketVal)}
              </span>
            </div>
          </div>

          {/* Portfolio Allocation */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[140px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Portfolio Allocation</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {calculations.allocationPct}%
              </h3>
              <div className="w-full bg-[#ecefeb] h-1.5 rounded-full mt-3 overflow-hidden">
                <div 
                  className="bg-[#004532] h-full rounded-full transition-all duration-500" 
                  style={{ width: `${Math.min(100, Number(calculations.allocationPct) * 4)}%` }} 
                />
              </div>
            </div>
          </div>

          {/* Hedge Score */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[140px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Hedge Score</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {calculations.hedgeScore}/100
              </h3>
              <p className="text-growth-indicator text-[10px] uppercase font-bold mt-2">
                {calculations.hedgeScore >= 85 ? 'Excellent Protection' : calculations.hedgeScore >= 60 ? 'Good Protection' : 'Moderate Protection'}
              </p>
            </div>
          </div>

        </div>

        {/* Spot Prices Sparklines */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mb-8">
          {Object.entries(liveSpotPrices).map(([name, price]) => {
            const basePrice = SPOT_PRICES[name] || price;
            const changePct = ((price - basePrice) / basePrice) * 100;
            const isUp = changePct >= 0;
            const isDown = changePct < 0;
            const changeText = `${isUp ? '+' : ''}${changePct.toFixed(2)}%`;
            const direction = priceDirections[name] || '';

            // Calculate heights for sparkline
            const hist = spotHistory[name] || [price];
            const min = Math.min(...hist);
            const max = Math.max(...hist);
            const range = max - min || 1;
            const heights = hist.map(v => 20 + ((v - min) / range) * 80);

            return (
              <div key={name} className="bg-white p-4 rounded-xl border border-[#e1e3e0] flex flex-col justify-between premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 min-h-[110px]">
                <div className="flex justify-between items-center text-[10px] font-bold text-[#404944] uppercase tracking-wider">
                  <span>{name}</span>
                  <span className={`${isUp ? 'text-growth-indicator' : 'text-loss-indicator'} font-bold`}>
                    {changeText}
                  </span>
                </div>
                <h3 
                  key={`${name}-${price}`}
                  className={`font-black text-lg text-[#191c1a] tracking-tight mt-2 block ${
                    direction === 'up' ? 'flash-ticker-up' : direction === 'down' ? 'flash-ticker-down' : ''
                  }`}
                >
                  {formatIndianCurrency(price, true, 2)}
                </h3>
                
                {/* Visual sparkline bars */}
                <div className="h-6 flex items-end gap-1 mt-3">
                  {heights.map((h, idx) => (
                    <div 
                      key={idx} 
                      className={`flex-1 rounded-t-sm transition-all duration-500 ${
                        isDown ? 'bg-loss-indicator/30' : 'bg-growth-indicator/30'
                      }`}
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* AI Optimization & Health Meters */}
        <section className="grid grid-cols-1 md:grid-cols-[1fr_1.618fr] gap-6 mb-10">
          
          {/* Optimization Alert card */}
          <div className="bg-[#002d1f] text-white rounded-xl p-6 shadow-md relative overflow-hidden flex flex-col justify-between min-h-[220px]">
            <div className="relative z-10">
              <div className="flex items-center gap-2 mb-3 text-[#b3efd4]">
                <span className="material-symbols-outlined text-[20px]">auto_awesome</span>
                <span className="font-label-sm text-[10px] uppercase font-black tracking-widest">Optimization Alert</span>
              </div>
              <h4 className="font-headline-md text-lg font-bold leading-tight mb-2">
                {calculations.goldMarketVal > calculations.totalMarket * 0.7 
                  ? "Gold allocation exceeds recommended threshold of 70%."
                  : "Commodities allocation is well within safe diversification limits."}
              </h4>
              <p className="text-white/70 text-xs leading-normal">
                {calculations.goldMarketVal > calculations.totalMarket * 0.7
                  ? "Consider rebalancing a portion of your Gold holdings into Silver or Platinum to reduce asset concentration risk."
                  : "Maintain steady monthly investment plans to build a consistent inflation hedge over a 15-year wealth preservation window."}
              </p>
            </div>
            
            {/* background icon */}
            <div className="absolute right-[-20px] top-[-20px] opacity-10 pointer-events-none">
              <span className="material-symbols-outlined text-[140px]">trending_up</span>
            </div>
          </div>

          {/* Portfolio Health Progress Circles */}
          <div className="bg-white rounded-xl shadow-sm border border-outline-variant p-6 flex flex-col justify-between min-h-[220px]">
            <h3 className="font-label-md text-label-md text-[#404944] uppercase tracking-wider mb-4 font-bold text-xs">Portfolio Health</h3>
            
            <div className="grid grid-cols-3 gap-4 items-center">
              
              {/* Allocation Circle */}
              <div className="flex flex-col items-center">
                <div className="relative w-20 h-20 flex items-center justify-center mb-2">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="38" stroke="#ecefeb" strokeWidth="7" fill="transparent" />
                    <circle cx="50" cy="50" r="38" stroke="#1b6b51" strokeWidth="7.5" fill="transparent"
                      strokeDasharray={2 * Math.PI * 38}
                      strokeDashoffset={(2 * Math.PI * 38) * (1 - 0.85)}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute font-numeric-data text-lg font-black text-primary">85</span>
                </div>
                <span className="font-caption-xs text-[9px] text-[#404944] uppercase font-bold tracking-wider">Allocation</span>
              </div>

              {/* Diversification Circle */}
              <div className="flex flex-col items-center">
                <div className="relative w-20 h-20 flex items-center justify-center mb-2">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="38" stroke="#ecefeb" strokeWidth="7" fill="transparent" />
                    <circle cx="50" cy="50" r="38" stroke="#ffe080" strokeWidth="7.5" fill="transparent"
                      strokeDasharray={2 * Math.PI * 38}
                      strokeDashoffset={(2 * Math.PI * 38) * (1 - 0.75)}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute font-numeric-data text-lg font-black text-primary">75</span>
                </div>
                <span className="font-caption-xs text-[9px] text-[#404944] uppercase font-bold tracking-wider">Diversification</span>
              </div>

              {/* Inflation Hedge Circle */}
              <div className="flex flex-col items-center">
                <div className="relative w-20 h-20 flex items-center justify-center mb-2">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="38" stroke="#ecefeb" strokeWidth="7" fill="transparent" />
                    <circle cx="50" cy="50" r="38" stroke="#bec9c2" strokeWidth="7.5" fill="transparent"
                      strokeDasharray={2 * Math.PI * 38}
                      strokeDashoffset={(2 * Math.PI * 38) * (1 - 0.94)}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute font-numeric-data text-lg font-black text-primary">94</span>
                </div>
                <span className="font-caption-xs text-[9px] text-[#404944] uppercase font-bold tracking-wider">Inflation Hedge</span>
              </div>

            </div>
          </div>

        </section>

        {/* Bento Grid Analytics */}
        <section className="bento-grid mb-10">
          
          {/* Growth Projection Line Chart */}
          <div className="bg-white rounded-xl shadow-sm border border-outline-variant p-6 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-start mb-2">
                <h3 className="font-headline-md text-headline-md text-primary text-xl font-bold tracking-tight">Commodity Growth Projection</h3>
                <div className="flex gap-1 bg-[#ecefeb] p-0.5 rounded-lg text-[9px] font-bold uppercase tracking-wider">
                  <button className="px-2.5 py-1 bg-[#002d1f] text-white border-none rounded shadow-sm">Historic</button>
                  <button className="px-2.5 py-1 text-[#404944] bg-transparent border-none">Projected</button>
                </div>
              </div>
              <p className="text-on-surface-variant font-label-sm text-xs mb-8">
                Projected valuation based on 10-year historical CAGR (7.2%)
              </p>
            </div>

            {/* SVG line chart */}
            <div className="relative h-44 w-full bg-gradient-to-t from-[#1b6b51]/5 to-transparent rounded-lg border-b border-l border-[#bec9c2] flex items-end">
              <svg className="absolute inset-0 w-full h-full" viewBox="0 0 500 150" preserveAspectRatio="none">
                {/* Curved Path */}
                <path 
                  d={projectionPoints.pathD} 
                  fill="none" 
                  stroke="#1b6b51" 
                  strokeLinecap="round" 
                  strokeWidth="3.5" 
                />
                
                {/* Knobs */}
                {projectionPoints.svgPoints.map((pt, i) => (
                  <circle 
                    key={i} 
                    cx={pt.x} 
                    cy={pt.y} 
                    fill="#1b6b51" 
                    r="4.5" 
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                ))}
              </svg>

              {/* X-Axis labels */}
              <div className="absolute -bottom-6 w-full flex justify-between px-2 font-label-sm text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">
                <span>2024</span>
                <span>2029 (5Y)</span>
                <span>2034 (10Y)</span>
                <span>2039 (15Y)</span>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-6 pt-4 border-t border-outline-variant/30 text-center font-bold text-xs text-[#191c1a]">
              <div>
                <div className="text-[10px] text-on-surface-variant uppercase tracking-wider font-semibold mb-1">5-Year Value</div>
                <span>{formatIndianCurrencyCompact(projectionPoints.val5y)}</span>
              </div>
              <div>
                <div className="text-[10px] text-on-surface-variant uppercase tracking-wider font-semibold mb-1">10-Year Value</div>
                <span>{formatIndianCurrencyCompact(projectionPoints.val10y)}</span>
              </div>
              <div>
                <div className="text-[10px] text-on-surface-variant uppercase tracking-wider font-semibold mb-1">15-Year Value</div>
                <span>{formatIndianCurrencyCompact(projectionPoints.val15y)}</span>
              </div>
            </div>
          </div>

          {/* Family Ownership progress bars */}
          <div className="bg-white rounded-xl shadow-sm border border-outline-variant p-6 flex flex-col justify-between">
            <h3 className="font-headline-md text-headline-md text-primary text-xl font-bold tracking-tight mb-6">Family Ownership</h3>
            
            <div className="space-y-5 flex-grow justify-center flex flex-col">
              {ownershipData.map((item, idx) => (
                <div key={item.owner.id} className="space-y-1.5 font-bold text-xs text-[#191c1a]">
                  <div className="flex justify-between items-center font-semibold">
                    <div className="flex items-center gap-2">
                      <img 
                        alt={`${item.owner.name} profile`} 
                        className="w-7 h-7 rounded-full border border-outline-variant object-cover" 
                        src={getOwnerAvatar(item.owner.name)}
                        onError={(e) => {
                          e.target.style.display = 'none';
                          e.target.nextSibling.style.display = 'flex';
                        }}
                      />
                      <div className="w-7 h-7 rounded-full bg-[#004532]/10 text-[#004532] flex items-center justify-center font-extrabold text-[10px]" style={{ display: 'none' }}>
                        {item.initials}
                      </div>
                      <span>{item.owner.name} ({item.owner.relationship})</span>
                    </div>
                    <span>{item.pct}%</span>
                  </div>
                  <div className="w-full h-2 bg-[#ecefeb] rounded-full overflow-hidden">
                    <div 
                      className="h-full transition-all duration-500 bg-[#002d1f]" 
                      style={{ 
                        width: `${item.pct}%`,
                        opacity: 1 - idx * 0.18
                      }} 
                    />
                  </div>
                </div>
              ))}

              {ownershipData.length === 0 && (
                <div className="text-center py-6 text-xs text-[#404944] italic">
                  No assets or owner profiles registered.
                </div>
              )}
            </div>
          </div>

        </section>

        {/* Commodity Holdings List/Table */}
        <section className="mb-10">
          <div className="bg-white rounded-xl shadow-sm border border-outline-variant overflow-hidden">
            
            <div className="p-6 border-b border-outline-variant flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white">
              <h3 className="font-headline-md text-headline-md text-primary text-xl font-bold tracking-tight">Commodity Holdings</h3>
              
              <div className="flex gap-3 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]">search</span>
                  <input 
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-10 pr-4 py-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-semibold focus:ring-2 focus:ring-[#002d1f]/20 outline-none w-full font-label-md" 
                    placeholder="Search holdings..." 
                    type="text"
                  />
                </div>
                
                <button className="flex items-center gap-2 px-4 py-2 border border-[#bec9c2] bg-white rounded-lg font-bold text-xs text-primary hover:bg-[#f1f4f0] cursor-pointer">
                  <span className="material-symbols-outlined text-[18px]">filter_list</span>
                  Filters
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-surface-container-low border-b border-outline-variant/30">
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">Commodity</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">Category</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant">Owner</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant text-right">Quantity</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant text-right">Purchase Rate</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant text-right">Current Value</th>
                    <th className="px-6 py-4 font-label-sm text-label-sm text-on-surface-variant text-right">Gain/Loss</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/20">
                  {filteredHoldings.map((item) => {
                    const spotPrice = getSpotPrice(item.commodityType);
                    const weight = Number(item.grams) || 0;
                    const purchaseRate = Number(item.ratePerGram) || 0;
                    const costAmount = weight * purchaseRate;
                    const currentMarketAmount = weight * spotPrice;
                    const gainAmount = currentMarketAmount - costAmount;
                    const gainPct = costAmount > 0 ? (gainAmount / costAmount) * 100 : 0;

                    // format quantity unit
                    let quantityDisplay = `${weight.toFixed(2)}g`;
                    if (["WTI Crude", "Brent"].includes(item.commodityType)) {
                      quantityDisplay = `${weight.toFixed(2)} bbl`;
                    } else if (weight >= 1000) {
                      quantityDisplay = `${(weight / 1000).toFixed(2)}kg`;
                    }

                    const primaryOwner = owners.find(o => o.id === item.owner_id);
                    const jointOwner = owners.find(o => o.id === item.joint_owner_id);

                    return (
                      <tr 
                        key={item.id} 
                        onClick={() => openEditDrawer(item)}
                        className="hover:bg-surface-container-low transition-colors group cursor-pointer text-xs font-semibold"
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="p-2 bg-secondary-container/20 rounded-lg text-[#725c00]">
                              <span className="material-symbols-outlined text-[20px]">diamond</span>
                            </div>
                            <div>
                              <div className="text-sm font-black text-primary">{item.name}</div>
                              <div className="text-[10px] text-[#404944] font-medium uppercase mt-0.5">
                                {item.purchaseDate ? `Bought ${new Date(item.purchaseDate).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}` : '—'}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-6 py-4">
                          <span className="px-2 py-0.5 bg-[#ecefeb] rounded text-[10px] font-black uppercase text-[#404944]">
                            {item.category.replace(/([A-Z])/g, ' $1').trim()}
                          </span>
                        </td>

                        <td className="px-6 py-4">
                          <div className="flex -space-x-1.5">
                            {primaryOwner && (
                              <img 
                                alt={primaryOwner.name} 
                                className="w-6 h-6 rounded-full border border-white object-cover" 
                                src={getOwnerAvatar(primaryOwner.name)}
                                title={primaryOwner.name}
                              />
                            )}
                            {jointOwner && (
                              <img 
                                alt={jointOwner.name} 
                                className="w-6 h-6 rounded-full border border-white object-cover" 
                                src={getOwnerAvatar(jointOwner.name)}
                                title={jointOwner.name}
                              />
                            )}
                            {/* Special representational bubbles matching the mockup (A & S) */}
                            {item.id === "gold-bullion" && !jointOwner && (
                              <div className="flex -space-x-1.5">
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#ffe080] text-[#231b00] border border-white font-extrabold text-[9px]">A</span>
                                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#ffdad5] text-[#370d09] border border-white font-extrabold text-[9px]">S</span>
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="px-6 py-4 text-right font-numeric-data">
                          {quantityDisplay}
                        </td>

                        <td className="px-6 py-4 text-right font-numeric-data">
                          {formatIndianCurrency(purchaseRate, true, 2)}
                        </td>

                        <td className="px-6 py-4 text-right">
                          <div className="font-numeric-data text-primary text-sm font-black">
                            {formatIndianCurrency(currentMarketAmount)}
                          </div>
                          <div className="text-[10px] text-on-surface-variant font-medium uppercase mt-0.5">
                            +{formatIndianCurrency(spotPrice, true, 2)}
                            {["WTI Crude", "Brent"].includes(item.commodityType) ? "/bbl" : "/g"}
                          </div>
                        </td>

                        <td className="px-6 py-4 text-right">
                          <div className={`font-semibold ${gainAmount >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'}`}>
                            {gainAmount >= 0 ? '+' : ''}{formatIndianCurrency(gainAmount)}
                          </div>
                          <div className={`text-[10px] font-bold ${gainAmount >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'} uppercase mt-0.5`}>
                            {gainAmount >= 0 ? '+' : ''}{gainPct.toFixed(1)}%
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredHoldings.length === 0 && (
                    <tr>
                      <td colSpan="7" className="text-center py-10 text-[#404944] italic">
                        No commodities found matching your search.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-[#f8faf6] border-t border-outline-variant flex justify-center">
              <button 
                onClick={() => setSearch("")}
                className="text-primary font-bold text-xs hover:underline cursor-pointer border-none bg-transparent"
              >
                View All {data.length} Holdings
              </button>
            </div>
          </div>
        </section>

      </div>

      {/* Add / Edit Drawer */}
      <div 
        className={`fixed inset-0 z-50 transition-opacity duration-300 ${showDrawer ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
      >
        {/* Backdrop overlay */}
        <div 
          className="absolute inset-0 bg-black/45 backdrop-blur-xs cursor-pointer" 
          onClick={() => setShowDrawer(false)}
        />
        
        {/* Slide-over Drawer panel */}
        <div 
          className={`absolute right-0 top-0 bottom-0 w-full max-w-md bg-white shadow-2xl flex flex-col transition-transform duration-300 ease-out ${showDrawer ? 'translate-x-0' : 'translate-x-full'}`}
        >
          
          <div className="p-6 border-b border-outline-variant flex justify-between items-center bg-[#f8faf6]">
            <h2 className="font-headline-md text-headline-md text-primary text-xl font-bold tracking-tight">
              {editing ? "Edit Commodity" : "Add New Commodity"}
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
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Asset Name</label>
                <input 
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Gold 24K Bullion"
                  className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                />
              </div>

              {/* Category & Owner */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Category</label>
                  <select 
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  >
                    <option value="Precious Metal Bar">Precious Metal Bar</option>
                    <option value="Jewellery">Jewellery</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Commodity Type</label>
                  <select 
                    value={form.commodityType}
                    onChange={(e) => setForm({ ...form, commodityType: e.target.value })}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  >
                    {Object.keys(SPOT_PRICES).map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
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

              {/* Weight in Grams & Purchase Rate */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">
                    {["WTI Crude", "Brent"].includes(form.commodityType) ? "Quantity (Barrels)" : "Weight (Grams)"}
                  </label>
                  <input 
                    type="number"
                    step="0.01"
                    required
                    value={form.grams}
                    onChange={(e) => setForm({ ...form, grams: e.target.value })}
                    placeholder="0.00"
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                  <span className="text-[9px] text-[#404944] font-medium block mt-0.5">
                    {["WTI Crude", "Brent"].includes(form.commodityType) ? "Note: Standard barrel (bbl) measurement" : "Note: 1 kg = 1000g"}
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">
                    {["WTI Crude", "Brent"].includes(form.commodityType) ? "Purchase Rate / Barrel (₹)" : "Purchase Rate / Gram (₹)"}
                  </label>
                  <input 
                    type="number"
                    step="0.01"
                    required
                    value={form.ratePerGram}
                    onChange={(e) => setForm({ ...form, ratePerGram: e.target.value })}
                    placeholder="0.00"
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                </div>
              </div>

              {/* Purchase Date & Storage Location */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Purchase Date</label>
                  <input 
                    type="date"
                    value={form.purchaseDate}
                    onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Storage Location</label>
                  <input 
                    type="text"
                    value={form.storageLocation}
                    onChange={(e) => setForm({ ...form, storageLocation: e.target.value })}
                    placeholder="e.g. Safe Vault 12"
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                </div>
              </div>

              {/* Real-time preview */}
              {form.grams && form.ratePerGram && (
                <div className="p-4 bg-[#f8faf6] border border-[#bec9c2] rounded-lg space-y-1.5 text-xs font-bold text-primary">
                  <div className="flex justify-between items-center">
                    <span className="text-[#404944]">Purchase Cost:</span>
                    <span>{formatIndianCurrency(Number(form.grams) * Number(form.ratePerGram))}</span>
                  </div>
                  <div className="flex justify-between items-center pt-1 border-t border-outline-variant/30">
                    <span className="text-[#404944]">Spot Price ({form.commodityType}):</span>
                    <span>{formatIndianCurrency(getSpotPrice(form.commodityType), true, 2)}/{["WTI Crude", "Brent"].includes(form.commodityType) ? "bbl" : "g"}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[#404944]">Current Market Value:</span>
                    <span>{formatIndianCurrency(Number(form.grams) * getSpotPrice(form.commodityType))}</span>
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
          title="Delete Commodity Asset?"
          msg="Are you sure you want to permanently delete this commodity holding? This action cannot be undone."
          onConfirm={() => handleDeleteConfirm(confirmDeleteId)}
          onClose={() => setConfirmDeleteId(null)}
        />
      )}

      {/* Import Confirmation & Allocation Modal */}
      <ImportConfirmModal
        isOpen={!!pendingImport}
        onClose={() => setPendingImport(null)}
        onConfirm={handleConfirmImportAllocation}
        pageName="Gold / Commodities"
        assetLabel="Gold & Commodities"
        assetType="commodities"
        fileName={pendingImport?.fileName}
        existingCount={pendingImport?.existingCount || 0}
        importedItems={pendingImport?.importedItems || []}
        owners={owners}
      />

    </div>
  );
}
