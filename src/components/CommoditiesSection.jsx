import { useState, useEffect, useMemo, useContext } from 'react';
import { createPortal } from 'react-dom';
import { theme } from '../utils/constants';
import { DB } from '../utils/db';
import { today, genId, parseCSVLine } from '../utils/formatters';
import { ConfirmDialog, SectionNavigationContext, IndianNumberInput, useModalScrollLock } from './SharedComponents';
import { 
  fetchLiveCommodityPrices, 
  fetchGoodReturnsCityRates,
  calculateLocalizedCommodityPrices, 
  COMMODITY_TICKERS, 
  TROY_OZ_TO_GRAMS 
} from '../utils/priceUpdater';
import { 
  BULLION_HUBS, 
  DEFAULT_LOCATION, 
  detectUserLocation, 
  saveUserLocation 
} from '../utils/locationService';
import { calculateYearsHeld } from '../utils/cagrCalculator';
import { calculateActiveDebt } from '../utils/financeEngines';
import * as XLSX from 'xlsx';
import { validateImportFile, downloadImportTemplate, extractSheetRows, getImportRowVal, parseExcelDate } from '../utils/importSchemas';
import { exportStyledReport } from '../utils/excelStyler';
import { ImportConfirmModal } from './ImportConfirmModal';
import { getRegionVariant, REGIONS, formatDateLocalized } from '../utils/localeConfig';

// Localized Currency Formatter
const formatCurrency = (value, currencySymbol = '₹', showSymbol = true, decimals = 0) => {
  const num = Number(value) || 0;
  const isINR = currencySymbol.trim() === '₹';
  const formatted = num.toLocaleString(isINR ? 'en-IN' : 'en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return showSymbol ? `${currencySymbol}${formatted}` : formatted;
};

// Compact format (e.g. ₹1.50 L or ₹75,000)
const formatCurrencyCompact = (value, currencySymbol = '₹') => {
  const num = Number(value) || 0;
  const isINR = currencySymbol.trim() === '₹';
  if (isINR) {
    if (Math.abs(num) >= 1e7) return `${currencySymbol}${(num / 1e7).toFixed(2)} Cr`;
    if (Math.abs(num) >= 1e5) return `${currencySymbol}${(num / 1e5).toFixed(2)} L`;
  } else {
    if (Math.abs(num) >= 1e6) return `${currencySymbol}${(num / 1e6).toFixed(2)}M`;
    if (Math.abs(num) >= 1e3) return `${currencySymbol}${(num / 1e3).toFixed(1)}k`;
  }
  return `${currencySymbol}${num.toLocaleString(isINR ? 'en-IN' : 'en-US')}`;
};

import { getFamilyAvatar as getOwnerAvatar } from '../utils/avatarHelper';

// Fallback Baseline Spot Price Configuration (in INR: precious metals per gram, crude per barrel)
const BASELINE_SPOT_PRICES = {
  "Gold": 8450.00,
  "Silver": 96.50,
  "Platinum": 2720.00,
  "Palladium": 2840.00,
  "Copper": 0.85,
  "WTI Crude": 6250.00,
  "Brent": 6620.00,
  "Natural Gas": 240.00
};

export default function CommoditiesSection({ owners = [], showToast, onNavigateToSection, onNavigateToTab }) {
  const [data, setData] = useState(() => DB.get("commodities") || []);
  const [pendingImport, setPendingImport] = useState(null);
  const [showDrawer, setShowDrawer] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [errors, setErrors] = useState([]);
  const [search, setSearch] = useState("");

  useModalScrollLock(showDrawer || !!confirmDeleteId || confirmClearAll || !!pendingImport);

  // Location & Currency State (Dynamic for India & US)
  const [userLocation, setUserLocation] = useState(() => {
    try {
      const activeReg = getRegionVariant();
      if (activeReg === 'US') {
        return { id: 'us_nyc', city: 'New York', country: 'United States', countryCode: 'US', currency: 'USD', currencySymbol: '$', spreadFactor: 1.0 };
      }
      const stored = localStorage.getItem('mycfo_user_location');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && parsed.currency && parsed.city) {
          return parsed;
        }
      }
    } catch {}
    return DEFAULT_LOCATION;
  });
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [selectedSpotTab, setSelectedSpotTab] = useState('precious'); // 'precious' | 'energy_metals'

  // Live prices state from Yahoo Finance & GoodReturns
  const [livePrices, setLivePrices] = useState(null);
  const [goodReturnsRates, setGoodReturnsRates] = useState(null);
  const [isLoadingPrices, setIsLoadingPrices] = useState(true);
  const [priceWarning, setPriceWarning] = useState(null);
  const [lastFetchedTime, setLastFetchedTime] = useState(null);

  // Growth Projection Interactive State
  const [projectionMode, setProjectionMode] = useState('historic'); // 'historic' | 'moderate' (10%) | 'bullish' (12.5%)
  const [hoveredPointIndex, setHoveredPointIndex] = useState(null);

  const [form, setForm] = useState({
    owner_id: "",
    joint_owner_id: "",
    name: "",
    category: "Gold Biscuits",
    commodityType: "Gold",
    grams: "",
    ratePerGram: "",
    purchaseDate: today(),
    storageLocation: "Safe Vault"
  });

  const { goBack } = useContext(SectionNavigationContext) || {};

  // Auto-sync Location when region variant changes
  useEffect(() => {
    const handleRegionSync = (e) => {
      const region = e.detail?.region || getRegionVariant();
      if (region === 'US') {
        const usLoc = { id: 'us_nyc', city: 'New York', country: 'United States', countryCode: 'US', currency: 'USD', currencySymbol: '$', spreadFactor: 1.0 };
        setUserLocation(usLoc);
      } else {
        setUserLocation(DEFAULT_LOCATION);
      }
    };
    window.addEventListener('mycfo:region-changed', handleRegionSync);
    return () => window.removeEventListener('mycfo:region-changed', handleRegionSync);
  }, []);

  // ─── STEP 2 & 3: Live Price Fetch & Polling (Yahoo Finance + GoodReturns) ──
  const loadCommodityPrices = async () => {
    try {
      const [yahooRes, grRes] = await Promise.allSettled([
        fetchLiveCommodityPrices(userLocation),
        (userLocation.countryCode === 'IN' || userLocation.currency === 'INR')
          ? fetchGoodReturnsCityRates(userLocation.city)
          : Promise.resolve(null)
      ]);

      if (grRes.status === 'fulfilled' && grRes.value && grRes.value.success) {
        setGoodReturnsRates(grRes.value.data);
      }

      if (yahooRes.status === 'fulfilled' && yahooRes.value && yahooRes.value.success && yahooRes.value.data) {
        setLivePrices(yahooRes.value);
        setLastFetchedTime(new Date());
        if (yahooRes.value.stale) {
          setPriceWarning('Showing cached market prices — live feed unavailable');
        } else {
          setPriceWarning(null);
        }
      } else {
        if (!livePrices) {
          const fallbackData = {};
          Object.entries(BASELINE_SPOT_PRICES).forEach(([name, price]) => {
            fallbackData[name] = {
              currentPriceINR: price,
              changePercent: 0,
              unit: ["WTI Crude", "Brent"].includes(name) ? "per barrel" : "per gram",
              unitType: ["WTI Crude", "Brent"].includes(name) ? "USD_PER_BARREL" : "USD_PER_TROY_OZ",
              fetchedAt: new Date().toISOString(),
              isFallback: true
            };
          });
          setLivePrices({ data: fallbackData, fxRates: { INR: 86.5, USD: 1.0 } });
        }
        setPriceWarning(yahooRes.value?.error || 'Unable to load live commodity prices. Showing estimated rates.');
      }
    } catch (err) {
      console.error('Error fetching commodity prices:', err);
      setPriceWarning('Unable to load live commodity prices. Values shown use cached/purchase rate.');
    } finally {
      setIsLoadingPrices(false);
    }
  };

  useEffect(() => {
    loadCommodityPrices();
    const interval = setInterval(loadCommodityPrices, 5 * 60 * 1000); // 5 min polling
    return () => clearInterval(interval);
  }, [userLocation]);

  // ─── DB Sync ───────────────────────────────────────────────────────────────
  const loadCommodities = () => {
    const rows = DB.get("commodities") || [];
    setData(rows);
  };

  useEffect(() => {
    loadCommodities();
    const handleUpdate = () => loadCommodities();
    window.addEventListener('mycfo:commodities-updated', handleUpdate);
    return () => window.removeEventListener('mycfo:commodities-updated', handleUpdate);
  }, [owners]);

  // Auto-fill owner if only one exists
  useEffect(() => {
    if (owners && owners.length === 1 && !editing && !form.owner_id) {
      setForm(prev => ({ ...prev, owner_id: owners[0].id }));
    }
  }, [owners, editing, form.owner_id]);

  // ─── Localized Commodities Memo (Yahoo Finance + GoodReturns) ─────────────
  const localizedCommodities = useMemo(() => {
    const rawData = livePrices?.data || livePrices;
    const fxRates = livePrices?.fxRates;
    return calculateLocalizedCommodityPrices(rawData, fxRates, userLocation, goodReturnsRates);
  }, [livePrices, userLocation, goodReturnsRates]);

  // Helper to resolve live price per gram/barrel for an item in user's currency
  const getLivePriceData = (commodityType, category = '', name = '') => {
    let targetType = commodityType || "Gold";
    const combinedStr = `${name} ${category} ${commodityType}`.toLowerCase();

    if (combinedStr.includes('silver')) {
      targetType = 'Silver';
    } else if (combinedStr.includes('platinum')) {
      targetType = 'Platinum';
    } else if (combinedStr.includes('palladium')) {
      targetType = 'Palladium';
    } else if (combinedStr.includes('copper')) {
      targetType = 'Copper';
    } else if (combinedStr.includes('brent')) {
      targetType = 'Brent';
    } else if (combinedStr.includes('crude') || combinedStr.includes('wti') || combinedStr.includes('oil')) {
      targetType = 'WTI Crude';
    } else if (combinedStr.includes('gas')) {
      targetType = 'Natural Gas';
    } else if (combinedStr.includes('sgb') || combinedStr.includes('etf') || combinedStr.includes('gold') || combinedStr.includes('jewel') || combinedStr.includes('biscuit') || combinedStr.includes('coin')) {
      targetType = 'Gold';
    }

    const item = localizedCommodities[targetType];
    if (item) {
      if (targetType === 'Gold' && (combinedStr.includes('22k') || combinedStr.includes('jewel') || combinedStr.includes('necklace') || combinedStr.includes('ring') || combinedStr.includes('bangle'))) {
        const rate22k = localizedCommodities.GoldBreakdown?.purity22K?.per1g || Math.round((item.localPrice * (22 / 24)) * 100) / 100;
        return {
          ...item,
          currentPrice: rate22k,
          currentPriceINR: rate22k,
          purity: '22K (916)'
        };
      }
      return {
        ...item,
        currentPrice: item.localPrice,
        currentPriceINR: item.localPrice,
        purity: targetType === 'Gold' ? '24K (999)' : undefined
      };
    }

    const baseline = BASELINE_SPOT_PRICES[targetType] || BASELINE_SPOT_PRICES.Gold;
    return {
      currentPrice: baseline,
      currentPriceINR: baseline,
      changePercent: 0,
      unit: ["WTI Crude", "Brent"].includes(targetType) ? "per barrel" : (targetType === "Natural Gas" ? "per MMBtu" : "per gram"),
      currencySymbol: userLocation?.currencySymbol || '₹'
    };
  };

  // ─── STEP 4: Map Each Holding to Its Live Local Price ──────────────────────
  const calculateHoldingCurrentValue = (holding) => {
    const priceData = getLivePriceData(holding.commodityType, holding.category, holding.name);
    const weight = Number(holding.grams ?? holding.weightGrams ?? holding.qty) || 0;
    const purchaseRate = Number(holding.ratePerGram ?? holding.purchaseRatePerGram ?? holding.rate) || 0;

    const currentPricePerGram = priceData?.currentPrice || priceData?.currentPriceINR || purchaseRate || 0;
    const currentValue = weight * currentPricePerGram;
    const purchaseValue = weight * purchaseRate;
    const gain = currentValue - purchaseValue;
    const gainPercent = purchaseValue > 0 ? (gain / purchaseValue) * 100 : 0;

    return {
      currentValue: Math.round(currentValue),
      purchaseValue: Math.round(purchaseValue),
      gain: Math.round(gain),
      gainPercent: Math.round(gainPercent * 100) / 100,
      currentPricePerGram,
      weight,
      purchaseRate,
      purity: priceData?.purity,
      commodityType: holding.commodityType || 'Gold'
    };
  };

  // ─── STEP 5: Live Aggregations & KPI Metrics ───────────────────────────────
  const calculations = useMemo(() => {
    let totalPurchaseValue = 0;
    let totalCommodityValue = 0;

    // Gold tracking
    let goldWeight = 0;
    let goldCost = 0;
    let goldMarketVal = 0;
    const goldCategoryMap = {};

    // Silver tracking
    let silverWeight = 0;
    let silverCost = 0;
    let silverMarketVal = 0;
    const silverCategoryMap = {};

    data.forEach(item => {
      const calc = calculateHoldingCurrentValue(item);
      totalPurchaseValue += calc.purchaseValue;
      totalCommodityValue += calc.currentValue;

      const normType = (item.commodityType || 'Gold').toLowerCase();
      const cat = item.category || (normType.includes('silver') ? 'Silver Bars' : 'Gold Biscuits');

      if (normType.includes('gold') || (!normType.includes('silver') && !normType.includes('platinum') && !normType.includes('crude') && !normType.includes('palladium') && !normType.includes('brent'))) {
        goldWeight += calc.weight;
        goldCost += calc.purchaseValue;
        goldMarketVal += calc.currentValue;

        if (!goldCategoryMap[cat]) {
          goldCategoryMap[cat] = { category: cat, weight: 0, marketVal: 0 };
        }
        goldCategoryMap[cat].weight += calc.weight;
        goldCategoryMap[cat].marketVal += calc.currentValue;
      } else if (normType.includes('silver')) {
        silverWeight += calc.weight;
        silverCost += calc.purchaseValue;
        silverMarketVal += calc.currentValue;

        if (!silverCategoryMap[cat]) {
          silverCategoryMap[cat] = { category: cat, weight: 0, marketVal: 0 };
        }
        silverCategoryMap[cat].weight += calc.weight;
        silverCategoryMap[cat].marketVal += calc.currentValue;
      }
    });

    const totalGain = totalCommodityValue - totalPurchaseValue;
    const overallGainPercent = totalPurchaseValue > 0 ? (totalGain / totalPurchaseValue) * 100 : 0;

    // Live denominator: Net worth across all asset tables
    const allSavings = (DB.get("savings") || []).reduce((s, a) => s + Number(a.balance || 0), 0);
    const allFD = (DB.get("fd") || []).reduce((s, a) => s + Number(a.principal || 0), 0);
    const allStocks = (DB.get("stocks") || []).reduce((s, a) => s + (Number(a.valueAtMarket || 0) || (Number(a.qty || 0) * Number(a.cmp || 0))), 0);
    const allMF = (DB.get("mf") || []).reduce((s, a) => s + Number(a.marketValue || 0), 0);
    const allRetirals = (DB.get("retirals") || []).reduce((s, a) => s + Number(a.currentAmount || 0), 0);
    const allBonds = (DB.get("bonds") || []).reduce((s, a) => s + Number(a.valueAtMarket || a.valueAtCost || 0), 0);
    const allPMS = (DB.get("pms") || []).reduce((s, a) => s + Number(a.currentAmount || 0), 0);
    const allProperty = (DB.get("property") || []).reduce((s, a) => s + Number(a.marketValue || 0), 0);
    const allLoans = calculateActiveDebt(DB.get("loans") || []);

    const totalAssets = allSavings + allFD + allStocks + allMF + allRetirals + allBonds + totalCommodityValue + allPMS + allProperty;
    const netWorth = totalAssets - allLoans;

    const portfolioAllocationPercent = netWorth > 0 ? ((totalCommodityValue / netWorth) * 100) : 0;

    // STEP 5: Hedge Score Calculation
    const goldWeightPercent = totalCommodityValue > 0 ? (goldMarketVal / totalCommodityValue) * 100 : 0;
    const silverWeightPercent = totalCommodityValue > 0 ? (silverMarketVal / totalCommodityValue) * 100 : 0;
    const diversificationPenalty = goldWeightPercent > 85 ? (goldWeightPercent - 85) * 1.5 : 0;
    const baseScore = totalCommodityValue > 0 ? (100 - diversificationPenalty) : 90;
    const hedgeScore = Math.max(0, Math.min(100, Math.round(baseScore)));

    let hedgeRatingLabel = "Good Protection";
    if (hedgeScore >= 90) hedgeRatingLabel = "Excellent Protection";
    else if (hedgeScore < 70) hedgeRatingLabel = "Needs Diversification";

    const goldItems = data.filter(item => {
      const t = (item.commodityType || 'Gold').toLowerCase();
      return t.includes('gold') || (!t.includes('silver') && !t.includes('platinum') && !t.includes('crude') && !t.includes('palladium') && !t.includes('brent'));
    });
    const silverItems = data.filter(item => (item.commodityType || '').toLowerCase().includes('silver'));

    return {
      totalPurchaseValue,
      totalCommodityValue,
      totalMarketVal: totalCommodityValue,
      totalGain,
      totalGainLoss: totalGain,
      overallGainPercent,
      totalGainLossPercent: overallGainPercent,
      goldWeight,
      goldCost,
      goldMarketVal,
      goldCategories: Object.values(goldCategoryMap),
      goldItems,
      silverWeight,
      silverCost,
      silverMarketVal,
      silverCategories: Object.values(silverCategoryMap),
      silverItems,
      portfolioAllocationPercent,
      hedgeScore,
      hedgeRatingLabel,
      goldWeightPercent,
      silverWeightPercent
    };
  }, [data, livePrices]);

  // ─── STEP 7: Optimization Alert (Intelligence) ────────────────────────────
  const optimizationAlert = useMemo(() => {
    if (data.length === 0) {
      return {
        title: 'Portfolio allocation is ready for initial assets.',
        message: 'Add Gold, Silver, or precious metals to establish a robust inflation hedge.'
      };
    }
    const goldPct = calculations.goldWeightPercent;
    const silverPct = calculations.silverWeightPercent;

    if (goldPct > 70) {
      return {
        title: 'Gold allocation exceeds recommended threshold of 70%.',
        message: `Consider rebalancing a portion of your Gold holdings into Silver or Platinum to reduce asset concentration risk. Current Gold allocation: ${goldPct.toFixed(1)}%.`
      };
    }
    if (silverPct < 10) {
      return {
        title: 'Silver is underweight in your commodity portfolio.',
        message: `Silver is only ${silverPct.toFixed(1)}% of holdings. Consider increasing exposure for better diversification.`
      };
    }
    return {
      title: 'Portfolio allocation is well balanced.',
      message: 'Your commodity mix is within healthy diversification ranges.'
    };
  }, [calculations, data.length]);

  // ─── STEP 8: Portfolio Health Scores ──────────────────────────────────────
  const healthScores = useMemo(() => {
    // Allocation Score
    const allocPct = calculations.portfolioAllocationPercent;
    let allocationScore = 90;
    if (allocPct >= 5 && allocPct <= 15) {
      allocationScore = 90;
    } else if (allocPct < 5) {
      allocationScore = Math.round(60 + (allocPct / 5) * 30);
    } else {
      allocationScore = Math.max(40, Math.round(90 - (allocPct - 15) * 2));
    }

    // Diversification Score
    const categories = [...new Set(data.map(h => h.category || 'Gold'))];
    const categoryCount = categories.length;
    const diversificationScore = Math.min(100, Math.round((categoryCount / 6) * 100)) || 75;

    // Inflation Hedge Score
    const goldSilverPercent = calculations.goldWeightPercent + calculations.silverWeightPercent;
    const inflationHedgeScore = Math.min(100, Math.round((goldSilverPercent > 0 ? goldSilverPercent : 85) * 1.1));

    return {
      allocationScore: Math.min(100, Math.max(20, allocationScore)),
      diversificationScore: Math.min(100, Math.max(20, diversificationScore)),
      inflationHedgeScore: Math.min(100, Math.max(20, inflationHedgeScore))
    };
  }, [calculations, data]);

  // ─── STEP 9: Commodity Growth Projection (Historical & Model CAGR Engine) ──────────
  const growthProjection = useMemo(() => {
    let weightedSum = 0;
    let totalInvested = 0;

    data.forEach(h => {
      const calc = calculateHoldingCurrentValue(h);
      if (!calc.currentValue || !calc.purchaseValue) return;
      const years = calculateYearsHeld(h.purchaseDate || '2023-01-01');
      if (years <= 0.05) return;
      
      const holdingCAGR = (Math.pow(calc.currentValue / calc.purchaseValue, 1 / years) - 1) * 100;
      if (!isNaN(holdingCAGR) && isFinite(holdingCAGR)) {
        weightedSum += holdingCAGR * calc.purchaseValue;
        totalInvested += calc.purchaseValue;
      }
    });

    const historicalCAGR = totalInvested > 0 ? (weightedSum / totalInvested) : 9.5;
    const clampedHistoricCAGR = Math.max(1, Math.min(50, historicalCAGR));

    let effectiveCAGR = clampedHistoricCAGR;
    if (projectionMode === 'moderate') {
      effectiveCAGR = 10.0;
    } else if (projectionMode === 'bullish') {
      effectiveCAGR = 12.5;
    }

    const currentYear = new Date().getFullYear();
    const startVal = calculations.totalCommodityValue || 100000;
    const val5y = Math.round(startVal * Math.pow(1 + effectiveCAGR / 100, 5));
    const val10y = Math.round(startVal * Math.pow(1 + effectiveCAGR / 100, 10));
    const val15y = Math.round(startVal * Math.pow(1 + effectiveCAGR / 100, 15));

    const minVal = startVal * 0.88;
    const maxVal = val15y * 1.08;
    const valRange = maxVal - minVal || 1;

    // Rich Milestone Points Definition
    const milestones = [
      {
        index: 0,
        x: 25,
        year: currentYear,
        horizon: "Current Baseline",
        val: startVal,
        gain: 0,
        gainPct: 0,
        badge: "Today"
      },
      {
        index: 1,
        x: 175,
        year: currentYear + 5,
        horizon: "5-Year Horizon",
        val: val5y,
        gain: val5y - startVal,
        gainPct: ((val5y - startVal) / startVal) * 100,
        badge: "+5 Years"
      },
      {
        index: 2,
        x: 325,
        year: currentYear + 10,
        horizon: "10-Year Horizon",
        val: val10y,
        gain: val10y - startVal,
        gainPct: ((val10y - startVal) / startVal) * 100,
        badge: "+10 Years"
      },
      {
        index: 3,
        x: 475,
        year: currentYear + 15,
        horizon: "15-Year Horizon",
        val: val15y,
        gain: val15y - startVal,
        gainPct: ((val15y - startVal) / startVal) * 100,
        badge: "+15 Years"
      }
    ];

    const svgPoints = milestones.map(p => ({
      ...p,
      y: 130 - ((p.val - minVal) / valRange) * 105
    }));

    const pathD = `M ${svgPoints[0].x} ${svgPoints[0].y} ` +
      `C ${(svgPoints[0].x + svgPoints[1].x)/2} ${(svgPoints[0].y + svgPoints[1].y)/2}, ` +
      `${(svgPoints[1].x + svgPoints[2].x)/2} ${(svgPoints[1].y + svgPoints[2].y)/2}, ` +
      `${svgPoints[2].x} ${svgPoints[2].y} ` +
      `S ${(svgPoints[2].x + svgPoints[3].x)/2} ${(svgPoints[2].y + svgPoints[3].y)/2}, ` +
      `${svgPoints[3].x} ${svgPoints[3].y}`;

    const areaD = `${pathD} L ${svgPoints[3].x} 145 L ${svgPoints[0].x} 145 Z`;

    return {
      cagr: effectiveCAGR,
      historicalCAGR: clampedHistoricCAGR,
      val5y,
      val10y,
      val15y,
      svgPoints,
      pathD,
      areaD
    };
  }, [data, calculations.totalCommodityValue, livePrices, projectionMode]);

  // ─── STEP 10: Family Ownership ─────────────────────────────────────────────
  const ownershipData = useMemo(() => {
    const totals = {};
    data.forEach(item => {
      const calc = calculateHoldingCurrentValue(item);
      const primaryOwnerId = item.owner_id || owners[0]?.id || 'owner_1';
      const jointOwnerId = item.joint_owner_id;

      if (jointOwnerId) {
        totals[primaryOwnerId] = (totals[primaryOwnerId] || 0) + (calc.currentValue / 2);
        totals[jointOwnerId] = (totals[jointOwnerId] || 0) + (calc.currentValue / 2);
      } else {
        totals[primaryOwnerId] = (totals[primaryOwnerId] || 0) + calc.currentValue;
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
  }, [data, owners, livePrices]);

  // ─── STEP 11: Filtered Holdings Table ───────────────────────────────────────
  const filteredHoldings = useMemo(() => {
    return data.filter(item => {
      const searchLower = search.toLowerCase();
      const nameMatch = (item.name || "").toLowerCase().includes(searchLower);
      const catMatch = (item.category || "").toLowerCase().includes(searchLower);
      const typeMatch = (item.commodityType || "").toLowerCase().includes(searchLower);
      const locMatch = (item.storageLocation || "").toLowerCase().includes(searchLower);
      return nameMatch || catMatch || typeMatch || locMatch;
    });
  }, [data, search]);

  // ─── Export / Import Handlers ──────────────────────────────────────────────
  const handleExport = () => {
    if (data.length === 0) {
      if (showToast) showToast("No commodities to export", "info");
      return;
    }
    const headers = [
      "Asset / Item Name",
      "Metal / Commodity Type",
      "Form / Category",
      "Owner",
      "Weight (Grams)",
      `Purchase Rate/Gram (${userLocation?.currencySymbol || '$'})`,
      `Live Rate/Gram (${userLocation?.currencySymbol || '$'})`,
      `Invested Cost (${userLocation?.currencySymbol || '$'})`,
      `Current Value (${userLocation?.currencySymbol || '$'})`,
      `Unrealized Gain / Loss (${userLocation?.currencySymbol || '$'})`,
      "Return (%)",
      "Purchase Date",
      "Storage Location"
    ];

    let totalGrams = 0;
    let totalInvested = 0;
    let totalCurrent = 0;

    const rows = data.map(item => {
      const ownerObj = owners.find(o => o.id === item.owner_id);
      const grams = Number(item.grams ?? item.weightGrams ?? 0);
      const buyRate = Number(item.ratePerGram ?? item.purchaseRatePerGram ?? 0);
      const metal = String(item.commodityType || 'Gold').toLowerCase();
      
      const liveRate = metal.includes('silver') 
        ? (livePrices?.silverINRPerGram || 85)
        : (metal.includes('22k') ? (livePrices?.gold22kINRPerGram || 6800) : (livePrices?.gold24kINRPerGram || 7400));
      
      const cost = Number(item.purchaseValue) || (grams * buyRate);
      const current = Number(item.currentValue) || (grams * liveRate);
      const gain = current - cost;
      const gainPct = cost > 0 ? (gain / cost) * 100 : 0;

      totalGrams += grams;
      totalInvested += cost;
      totalCurrent += current;

      return [
        item.name || "Physical Precious Metal",
        item.commodityType || "Gold 24K",
        item.category || "Physical Bullion",
        ownerObj ? ownerObj.name : "Primary Member",
        grams,
        buyRate,
        Number(liveRate).toFixed(2),
        cost,
        current,
        gain,
        `${gainPct >= 0 ? '+' : ''}${gainPct.toFixed(2)}%`,
        item.purchaseDate ? formatDateLocalized(item.purchaseDate) : "—",
        item.storageLocation || "Locker"
      ];
    });

    const totalGain = totalCurrent - totalInvested;
    const totalGainPct = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0;

    const summaryRow = [
      "TOTAL / PORTFOLIO",
      `${data.length} Assets`,
      "",
      "",
      totalGrams,
      "",
      "",
      totalInvested,
      totalCurrent,
      totalGain,
      `${totalGainPct >= 0 ? '+' : ''}${totalGainPct.toFixed(2)}%`,
      "",
      ""
    ];

    exportStyledReport({
      filename: `MyCFO_Precious_Metals_${today()}.xlsx`,
      sheetName: "Commodities & Bullion",
      title: "MyCFO — Gold, Silver & Precious Metals Report",
      subtitle: `Summary: ${data.length} Assets | Total Weight: ${totalGrams.toFixed(2)}g | Current Valuation: ${userLocation?.currencySymbol || '$'}${totalCurrent.toLocaleString(userLocation?.currency === 'INR' ? 'en-IN' : 'en-US', { maximumFractionDigits: 2 })} | Generated on ${formatDateLocalized(today())}`,
      headers,
      rows,
      summaryRow,
      columnMeta: {
        4: { align: 'right' },
        5: { align: 'right' },
        6: { align: 'right' },
        7: { align: 'right' },
        8: { align: 'right' },
        9: { align: 'right', type: 'gainLoss' },
        10: { align: 'right', type: 'gainLoss' },
        11: { align: 'center' },
        12: { align: 'left' }
      }
    });

    if (showToast) showToast("Commodities holdings exported to Excel successfully!", "success");
  };

  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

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
          if (showToast) showToast(validation.error, "error");
          return;
        }

        const findOwnerId = (ownerStr) => {
          if (!ownerStr) return owners[0]?.id || "";
          const lowerStr = String(ownerStr).trim().toLowerCase();
          const found = owners.find(o => {
            const nameLower = o.name.toLowerCase();
            return nameLower === lowerStr || nameLower.includes(lowerStr);
          });
          return found ? found.id : (owners[0]?.id || "");
        };

        const importedItems = rows.map((r, index) => {
          const name = getImportRowVal(r, 'Asset Name', 'commodities') || `Commodity #${index + 1}`;
          const category = getImportRowVal(r, 'Category', 'commodities') || 'Gold Biscuits';
          const commodityType = getImportRowVal(r, 'Commodity Type', 'commodities') || 'Gold';
          const ownerRaw = getImportRowVal(r, 'Primary Owner', 'commodities') || getImportRowVal(r, 'Owner', 'commodities');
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
            fileOwner: ownerRaw || '',
            ownerCode: ownerRaw || '',
            grams,
            ratePerGram,
            purchaseDate,
            storageLocation,
            amount: grams * ratePerGram
          };
        });

        if (importedItems.length === 0) {
          if (showToast) showToast("No valid records found in file", "error");
          return;
        }

        setPendingImport({
          fileName: file.name,
          importedItems,
          existingCount: data.length
        });
      } catch (err) {
        if (showToast) showToast("Error parsing file: " + err.message, "error");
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
    await DB.set("commodities", finalData);
    setData(finalData);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:commodities-updated', { detail: finalData }));
    }
    setPendingImport(null);
    const totalVal = allocatedItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    if (showToast) showToast(`Allocated ${allocatedItems.length} Commodities (${formatCurrency(totalVal, userLocation?.currencySymbol || '₹')}) to ${targetOwnerName}!`, "success");
  };

  // ─── CRUD Handlers ─────────────────────────────────────────────────────────
  const openAddDrawer = () => {
    setEditing(null);
    setErrors([]);
    setForm({
      owner_id: owners[0]?.id || "",
      joint_owner_id: "",
      name: "",
      category: "Gold Biscuits",
      commodityType: "Gold",
      grams: "",
      ratePerGram: "",
      purchaseDate: today(),
      storageLocation: "Safe Vault"
    });
    setShowDrawer(true);
  };

  const openEditDrawer = (item) => {
    setEditing(item);
    setErrors([]);
    setForm({
      ...item,
      grams: item.grams ?? item.weightGrams ?? "",
      ratePerGram: item.ratePerGram ?? item.purchaseRatePerGram ?? "",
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
      if (showToast) showToast("Missing required fields", "error");
      return;
    }

    if (Number(form.grams) <= 0 || Number(form.ratePerGram) <= 0) {
      const isOil = ["WTI Crude", "Brent"].includes(form.commodityType);
      setErrors([`${isOil ? "Quantity" : "Weight"} and Purchase Rate must be positive numbers`]);
      if (showToast) showToast("Invalid numeric values", "error");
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
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:commodities-updated', { detail: updatedList }));
    }
    setShowDrawer(false);
    if (showToast) showToast(editing ? "Commodity updated successfully" : "Commodity added successfully", "success");
  };

  const handleDeleteConfirm = async (id) => {
    const currentList = DB.get("commodities") || [];
    const updatedList = currentList.filter(item => item.id !== id);
    await DB.set("commodities", updatedList);
    setData(updatedList);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:commodities-updated', { detail: updatedList }));
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    }
    setConfirmDeleteId(null);
    setShowDrawer(false);
    if (showToast) showToast("Commodity deleted successfully", "success");
  };

  const handleClearAll = async () => {
    await DB.set("commodities", []);
    setData([]);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mycfo:commodities-updated', { detail: [] }));
      window.dispatchEvent(new CustomEvent('mycfo:assets-updated'));
    }
    setConfirmClearAll(false);
    setShowDrawer(false);
    if (showToast) showToast("All Commodities holdings deleted successfully", "success");
  };

  // 6 Mini Strip Price Cards data
  const miniPriceCards = useMemo(() => {
    const order = ['Gold', 'Silver', 'Platinum', 'WTI Crude', 'Palladium', 'Brent'];
    return order.map(name => {
      const pData = getLivePriceData(name);
      return {
        name,
        price: pData?.currentPriceINR || BASELINE_SPOT_PRICES[name],
        changePercent: pData?.changePercent || 0,
        unit: pData?.unit || (["WTI Crude", "Brent"].includes(name) ? "per barrel" : "per gram")
      };
    });
  }, [livePrices]);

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
        {/* Warning / Stale Banner */}
        {priceWarning && (
          <div className="mb-4 px-4 py-2.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs font-semibold flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-amber-700">wifi_off</span>
              <span>{priceWarning}</span>
            </div>
            <button 
              onClick={loadCommodityPrices}
              className="px-2.5 py-1 bg-amber-200/70 hover:bg-amber-300 rounded text-[11px] font-bold cursor-pointer border-none"
            >
              Retry Live Sync
            </button>
          </div>
        )}

        {/* Breadcrumb Navigation: Assets > Commodities */}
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
          <span className="font-bold text-[#191c1a]">Commodities</span>
        </nav>

        {/* Header Section */}
        <header className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-extrabold text-[#002d1f] tracking-tight">Commodities</h1>
              <span className="px-2 py-0.5 bg-[#1b6b51]/10 text-[#1b6b51] rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1b6b51] animate-pulse"></span>
                {goodReturnsRates ? 'GoodReturns + Yahoo Finance' : 'Yahoo Finance Live'}
              </span>
              {goodReturnsRates && (
                <span className="px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300/60 rounded-full text-[10px] font-extrabold tracking-tight flex items-center gap-1">
                  <span className="material-symbols-outlined text-[12px] text-amber-700">verified</span>
                  GoodReturns Verified: {userLocation.city}
                </span>
              )}
            </div>
            
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              <p className="text-sm text-[#404944]">
                Live bullion retail rates & spot commodity prices localized to your market.
              </p>
              
              {/* Location Pill Badge */}
              <button 
                type="button" 
                onClick={() => setShowLocationModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-full text-xs font-bold text-[#002d1f] transition-all cursor-pointer shadow-2xs"
                title="Click to switch city or currency"
              >
                <span className="material-symbols-outlined text-[15px] text-emerald-700">location_on</span>
                <span>{userLocation.city}, {userLocation.country}</span>
                <span className="bg-emerald-800/15 text-[#002d1f] px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider">
                  {userLocation.currency} ({userLocation.currencySymbol.trim()})
                </span>
                <span className="material-symbols-outlined text-[13px] text-emerald-800/70">tune</span>
              </button>

              {lastFetchedTime && (
                <span className="text-[11px] text-[#727974]">
                  (Synced at {lastFetchedTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                </span>
              )}
            </div>
          </div>
          
          <div className="flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto pb-1 max-w-full">
            {data.length > 0 && (
              <button 
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-rose-200 bg-rose-50/90 text-rose-700 hover:bg-rose-100 hover:border-rose-300 rounded-xl font-semibold text-xs cursor-pointer transition-all shadow-2xs whitespace-nowrap shrink-0"
                title="Delete all commodity holdings"
              >
                <span className="material-symbols-outlined text-[17px]">delete_sweep</span>
                <span>Delete All</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => downloadImportTemplate('commodities')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#bec9c2] bg-white text-[#002d1f] rounded-xl font-semibold text-xs hover:bg-[#f1f4f0] hover:border-[#002d1f]/40 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="Download spreadsheet template for Gold & Commodities"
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
              <span>Add Commodity</span>
            </button>
          </div>
        </header>

        {/* STEP 5: KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 mb-8">
          
          {/* Total Value */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[140px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Total Commodity Value</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {formatCurrency(calculations.totalMarketVal, userLocation.currencySymbol)}
              </h3>
              <div className="flex items-center gap-2 mt-2">
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${calculations.totalGainLoss >= 0 ? 'bg-growth-subtle text-growth-indicator' : 'bg-loss-subtle text-loss-indicator'}`}>
                  {calculations.totalGainLoss >= 0 ? '+' : ''}{formatCurrency(calculations.totalGainLoss, userLocation.currencySymbol)}
                </span>
                <span className="text-[10px] text-[#727974]">
                  ({calculations.totalGainLossPercent.toFixed(1)}%)
                </span>
              </div>
            </div>
          </div>

          {/* Gold Holdings Card */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[140px]">
            <div className="flex justify-between items-start">
              <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Gold Holdings</p>
              <span className="text-[10px] text-amber-700 bg-amber-50 font-extrabold px-1.5 py-0.5 rounded">
                24K: {formatCurrency(localizedCommodities.GoldBreakdown?.purity24K?.per1g || localizedCommodities.Gold?.localPrice || BASELINE_SPOT_PRICES.Gold, userLocation.currencySymbol, true, 0)}/g
              </span>
            </div>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {calculations.goldWeight.toFixed(1)}g
              </h3>
              <p className="text-[10px] text-[#727974] mt-0.5">
                {(calculations.goldWeight / 8).toFixed(1)} Sovereigns • {(calculations.goldWeight / 11.6638).toFixed(1)} Tolas
              </p>
              <div className="flex justify-between items-center mt-2 pt-2 border-t border-[#ecefeb]">
                <span className="text-[10px] text-[#404944] font-bold">
                  {formatCurrency(calculations.goldMarketVal, userLocation.currencySymbol)}
                </span>
                <span className="text-[10px] text-[#727974]">
                  {calculations.totalMarketVal > 0 ? `${((calculations.goldMarketVal / calculations.totalMarketVal) * 100).toFixed(0)}%` : '0%'}
                </span>
              </div>
            </div>
          </div>

          {/* Silver Holdings Card */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[140px]">
            <div className="flex justify-between items-start">
              <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Silver Holdings</p>
              <span className="text-[10px] text-slate-700 bg-slate-100 font-extrabold px-1.5 py-0.5 rounded">
                {formatCurrency(localizedCommodities.Silver?.localPrice || BASELINE_SPOT_PRICES.Silver, userLocation.currencySymbol, true, 1)}/g
              </span>
            </div>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {calculations.silverWeight >= 1000 ? `${(calculations.silverWeight / 1000).toFixed(2)} kg` : `${calculations.silverWeight.toFixed(1)} g`}
              </h3>
              <p className="text-[10px] text-[#727974] mt-0.5">
                {calculations.silverItems.length} Holding{calculations.silverItems.length === 1 ? '' : 's'}
              </p>
              <div className="flex justify-between items-center mt-2 pt-2 border-t border-[#ecefeb]">
                <span className="text-[10px] text-[#404944] font-bold">
                  {formatCurrency(calculations.silverMarketVal, userLocation.currencySymbol)}
                </span>
                <span className="text-[10px] text-[#727974]">
                  {calculations.totalMarketVal > 0 ? `${((calculations.silverMarketVal / calculations.totalMarketVal) * 100).toFixed(0)}%` : '0%'}
                </span>
              </div>
            </div>
          </div>

          {/* Portfolio Allocation */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[140px]">
            <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Portfolio Allocation</p>
            <div className="flex flex-col mt-2">
              <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">
                {calculations.portfolioAllocationPercent.toFixed(1)}%
              </h3>
              <p className="text-[10px] text-[#727974] mt-0.5">Of total net worth</p>
              <div className="w-full bg-[#ecefeb] h-1.5 rounded-full mt-3 overflow-hidden">
                <div 
                  className="bg-[#004532] h-full rounded-full transition-all duration-500" 
                  style={{ width: `${Math.min(100, calculations.portfolioAllocationPercent * 5)}%` }} 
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
                {calculations.hedgeRatingLabel}
              </p>
            </div>
          </div>

        </div>

        {/* STEP 6: All Commodities Live Spot Rates & Bullion Board (Location-Aware) */}
        <div className="bg-white rounded-xl border border-[#e1e3e0] p-5 mb-8 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-[#e1e3e0]">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-lg text-[#002d1f] tracking-tight flex items-center gap-2">
                  <span>Live Spot Rates in {userLocation.city}</span>
                  <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-black">
                    {userLocation.currency}
                  </span>
                  {goodReturnsRates && (
                    <span className="text-[10px] bg-amber-100 text-amber-900 border border-amber-300/80 px-2 py-0.5 rounded font-black flex items-center gap-1">
                      <span className="material-symbols-outlined text-[12px] text-amber-700">stars</span>
                      GoodReturns City Retail Benchmark
                    </span>
                  )}
                </h3>
              </div>
              <p className="text-xs text-[#727974] mt-0.5">
                {goodReturnsRates 
                  ? `Live jewellery & retail bullion rates sourced from GoodReturns for ${userLocation.city}, alongside global commodities from Yahoo Finance.`
                  : 'Real-time bullion purity benchmarks, precious metals, and energy rates fetched from Yahoo Finance.'}
              </p>
            </div>

            {/* Tab Switcher for Spot Categories */}
            <div className="flex gap-1 bg-[#ecefeb] p-0.5 rounded-lg text-xs font-bold self-start sm:self-auto">
              <button 
                type="button"
                onClick={() => setSelectedSpotTab('precious')}
                className={`px-3 py-1.5 rounded transition-all cursor-pointer border-none ${
                  selectedSpotTab === 'precious' 
                    ? 'bg-[#002d1f] text-white shadow-xs' 
                    : 'text-[#404944] bg-transparent hover:text-primary'
                }`}
              >
                Precious Metals & Bullion
              </button>
              <button 
                type="button"
                onClick={() => setSelectedSpotTab('energy_metals')}
                className={`px-3 py-1.5 rounded transition-all cursor-pointer border-none ${
                  selectedSpotTab === 'energy_metals' 
                    ? 'bg-[#002d1f] text-white shadow-xs' 
                    : 'text-[#404944] bg-transparent hover:text-primary'
                }`}
              >
                Energy & Industrial
              </button>
            </div>
          </div>

          {/* Precious Metals Grid with Purity Matrix */}
          {selectedSpotTab === 'precious' ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              
              {/* Gold 24K & 22K Purity Card */}
              <div className="bg-gradient-to-br from-amber-50/70 via-white to-amber-50/30 rounded-xl border border-amber-200/80 p-4 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <span className="px-2 py-0.5 bg-amber-100 text-amber-900 rounded text-[10px] font-black uppercase tracking-wider">
                        {goodReturnsRates ? 'GoodReturns Gold' : 'Gold Bullion'}
                      </span>
                      <h4 className="font-extrabold text-base text-[#191c1a] mt-1">24K (999) & 22K (916)</h4>
                    </div>
                    <span className={`${(localizedCommodities.Gold?.changePercent || 0) >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'} font-bold text-xs flex items-center`}>
                      {(localizedCommodities.Gold?.changePercent || 0) >= 0 ? '+' : ''}
                      {(localizedCommodities.Gold?.changePercent || 0).toFixed(2)}%
                    </span>
                  </div>

                  <div className="space-y-1.5 my-3 text-xs">
                    <div className="flex justify-between items-center py-1 border-b border-amber-100">
                      <span className="text-[#404944] font-medium">24K Rate / 1 Gram:</span>
                      <span className="font-bold text-[#002d1f]">
                        {formatCurrency(localizedCommodities.GoldBreakdown?.purity24K?.per1g || localizedCommodities.Gold?.localPrice || BASELINE_SPOT_PRICES.Gold, userLocation.currencySymbol, true, 2)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-amber-100">
                      <span className="text-[#404944] font-medium">24K Rate / 10 Grams:</span>
                      <span className="font-bold text-[#002d1f]">
                        {formatCurrency(localizedCommodities.GoldBreakdown?.purity24K?.per10g || (localizedCommodities.Gold?.localPrice || BASELINE_SPOT_PRICES.Gold) * 10, userLocation.currencySymbol, true, 0)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-amber-100">
                      <span className="text-[#404944] font-medium">22K (916 Jewellery) / 1g:</span>
                      <span className="font-bold text-amber-900">
                        {formatCurrency(localizedCommodities.GoldBreakdown?.purity22K?.per1g || (localizedCommodities.Gold?.localPrice || BASELINE_SPOT_PRICES.Gold) * 0.916, userLocation.currencySymbol, true, 2)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-amber-100">
                      <span className="text-[#404944] font-medium">22K / 8g (1 Sovereign):</span>
                      <span className="font-bold text-amber-900">
                        {formatCurrency(localizedCommodities.GoldBreakdown?.purity22K?.per8g || (localizedCommodities.Gold?.localPrice || BASELINE_SPOT_PRICES.Gold) * 0.916 * 8, userLocation.currencySymbol, true, 0)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-amber-100">
                      <span className="text-[#404944] font-medium">18K Jewellery / 1g:</span>
                      <span className="font-bold text-amber-800">
                        {formatCurrency(localizedCommodities.GoldBreakdown?.purity18K?.per1g || (localizedCommodities.Gold?.localPrice || BASELINE_SPOT_PRICES.Gold) * 0.75, userLocation.currencySymbol, true, 2)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1">
                      <span className="text-[#404944] font-medium">1 Tola (11.66g):</span>
                      <span className="font-bold text-[#002d1f]">
                        {formatCurrency(localizedCommodities.GoldBreakdown?.purity24K?.perTola || (localizedCommodities.Gold?.localPrice || BASELINE_SPOT_PRICES.Gold) * 11.6638, userLocation.currencySymbol, true, 0)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="text-[10px] text-amber-800/80 font-semibold bg-amber-100/50 p-1.5 rounded text-center">
                  Live spot rate in {userLocation.city}
                </div>
              </div>

              {/* Silver 999 Purity Card */}
              <div className="bg-gradient-to-br from-slate-50 via-white to-slate-50 rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-800 rounded text-[10px] font-black uppercase tracking-wider">
                        Silver Bullion
                      </span>
                      <h4 className="font-extrabold text-base text-[#191c1a] mt-1">Silver (999 Fine)</h4>
                    </div>
                    <span className={`${(localizedCommodities.Silver?.changePercent || 0) >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'} font-bold text-xs flex items-center`}>
                      {(localizedCommodities.Silver?.changePercent || 0) >= 0 ? '+' : ''}
                      {(localizedCommodities.Silver?.changePercent || 0).toFixed(2)}%
                    </span>
                  </div>

                  <div className="space-y-1.5 my-3 text-xs">
                    <div className="flex justify-between items-center py-1 border-b border-slate-100">
                      <span className="text-[#404944] font-medium">Silver Rate / 1 Gram:</span>
                      <span className="font-bold text-[#002d1f]">
                        {formatCurrency(localizedCommodities.Silver?.localPrice || BASELINE_SPOT_PRICES.Silver, userLocation.currencySymbol, true, 2)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-100">
                      <span className="text-[#404944] font-medium">Silver Rate / 10 Grams:</span>
                      <span className="font-bold text-[#002d1f]">
                        {formatCurrency((localizedCommodities.Silver?.localPrice || BASELINE_SPOT_PRICES.Silver) * 10, userLocation.currencySymbol, true, 2)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-100">
                      <span className="text-[#404944] font-medium">Silver Rate / 100 Grams:</span>
                      <span className="font-bold text-[#002d1f]">
                        {formatCurrency((localizedCommodities.Silver?.localPrice || BASELINE_SPOT_PRICES.Silver) * 100, userLocation.currencySymbol, true, 0)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1">
                      <span className="text-[#404944] font-bold text-slate-900">Silver 1 Kilogram (1kg):</span>
                      <span className="font-black text-sm text-[#002d1f]">
                        {formatCurrency((localizedCommodities.Silver?.localPrice || BASELINE_SPOT_PRICES.Silver) * 1000, userLocation.currencySymbol, true, 0)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="text-[10px] text-slate-700 font-semibold bg-slate-100/70 p-1.5 rounded text-center">
                  Live benchmark per gram / kg
                </div>
              </div>

              {/* Platinum & Palladium Card */}
              <div className="bg-gradient-to-br from-cyan-50/50 via-white to-sky-50/30 rounded-xl border border-sky-200/80 p-4 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <span className="px-2 py-0.5 bg-sky-100 text-sky-900 rounded text-[10px] font-black uppercase tracking-wider">
                        Noble Metals
                      </span>
                      <h4 className="font-extrabold text-base text-[#191c1a] mt-1">Platinum & Palladium</h4>
                    </div>
                  </div>

                  <div className="space-y-3 my-3 text-xs">
                    <div className="bg-white/80 p-2.5 rounded-lg border border-sky-100">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-[#002d1f]">Platinum Spot</span>
                        <span className={`${(localizedCommodities.Platinum?.changePercent || 0) >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'} font-bold`}>
                          {(localizedCommodities.Platinum?.changePercent || 0) >= 0 ? '+' : ''}
                          {(localizedCommodities.Platinum?.changePercent || 0).toFixed(2)}%
                        </span>
                      </div>
                      <div className="text-base font-black text-[#191c1a] mt-1">
                        {formatCurrency(localizedCommodities.Platinum?.localPrice || BASELINE_SPOT_PRICES.Platinum, userLocation.currencySymbol, true, 2)} <span className="text-[10px] font-normal text-[#727974]">/ gram</span>
                      </div>
                    </div>

                    <div className="bg-white/80 p-2.5 rounded-lg border border-sky-100">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-[#002d1f]">Palladium Spot</span>
                        <span className={`${(localizedCommodities.Palladium?.changePercent || 0) >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'} font-bold`}>
                          {(localizedCommodities.Palladium?.changePercent || 0) >= 0 ? '+' : ''}
                          {(localizedCommodities.Palladium?.changePercent || 0).toFixed(2)}%
                        </span>
                      </div>
                      <div className="text-base font-black text-[#191c1a] mt-1">
                        {formatCurrency(localizedCommodities.Palladium?.localPrice || BASELINE_SPOT_PRICES.Palladium, userLocation.currencySymbol, true, 2)} <span className="text-[10px] font-normal text-[#727974]">/ gram</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="text-[10px] text-sky-800/80 font-semibold bg-sky-100/50 p-1.5 rounded text-center">
                  Catalytic & jewellery investment metals
                </div>
              </div>

            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              
              {/* Copper Card */}
              <div className="bg-white rounded-xl border border-[#e1e3e0] p-4 flex flex-col justify-between">
                <div className="flex justify-between items-center text-[10px] font-bold text-[#404944] uppercase tracking-wider">
                  <span>Copper</span>
                  <span className={`${(localizedCommodities.Copper?.changePercent || 0) >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'} font-bold`}>
                    {(localizedCommodities.Copper?.changePercent || 0) >= 0 ? '+' : ''}
                    {(localizedCommodities.Copper?.changePercent || 0).toFixed(2)}%
                  </span>
                </div>
                <div className="my-2">
                  <h3 className="font-black text-xl text-[#191c1a] tracking-tight">
                    {formatCurrency((localizedCommodities.Copper?.localPrice || BASELINE_SPOT_PRICES.Copper) * 1000, userLocation.currencySymbol, true, 2)}
                  </h3>
                  <p className="text-[10px] text-[#727974] mt-0.5">per Kilogram (1 kg)</p>
                </div>
                <div className="text-[10px] text-[#404944] border-t border-[#e1e3e0] pt-2 flex justify-between">
                  <span>Per Pound:</span>
                  <span className="font-bold text-[#002d1f]">
                    {formatCurrency(localizedCommodities.Copper?.usdPrice ? (localizedCommodities.Copper.usdPrice * (livePrices?.fxRates?.[userLocation.currency] || 86.5)) : 750, userLocation.currencySymbol, true, 2)}
                  </span>
                </div>
              </div>

              {/* WTI Crude */}
              <div className="bg-white rounded-xl border border-[#e1e3e0] p-4 flex flex-col justify-between">
                <div className="flex justify-between items-center text-[10px] font-bold text-[#404944] uppercase tracking-wider">
                  <span>WTI Crude Oil</span>
                  <span className={`${(localizedCommodities['WTI Crude']?.changePercent || 0) >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'} font-bold`}>
                    {(localizedCommodities['WTI Crude']?.changePercent || 0) >= 0 ? '+' : ''}
                    {(localizedCommodities['WTI Crude']?.changePercent || 0).toFixed(2)}%
                  </span>
                </div>
                <div className="my-2">
                  <h3 className="font-black text-xl text-[#191c1a] tracking-tight">
                    {formatCurrency(localizedCommodities['WTI Crude']?.localPrice || BASELINE_SPOT_PRICES['WTI Crude'], userLocation.currencySymbol, true, 0)}
                  </h3>
                  <p className="text-[10px] text-[#727974] mt-0.5">per Barrel (bbl)</p>
                </div>
                <div className="text-[10px] text-[#404944] border-t border-[#e1e3e0] pt-2 flex justify-between">
                  <span>{userLocation?.currency === 'USD' ? 'USD Quote:' : 'Standard Lot:'}</span>
                  <span className="font-bold text-[#002d1f]">
                    {userLocation?.currency === 'USD' ? `$${(localizedCommodities['WTI Crude']?.usdPrice || 72.5).toFixed(2)}` : '1 Barrel (159 Litres)'}
                  </span>
                </div>
              </div>

              {/* Brent Crude */}
              <div className="bg-white rounded-xl border border-[#e1e3e0] p-4 flex flex-col justify-between">
                <div className="flex justify-between items-center text-[10px] font-bold text-[#404944] uppercase tracking-wider">
                  <span>Brent Crude Oil</span>
                  <span className={`${(localizedCommodities.Brent?.changePercent || 0) >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'} font-bold`}>
                    {(localizedCommodities.Brent?.changePercent || 0) >= 0 ? '+' : ''}
                    {(localizedCommodities.Brent?.changePercent || 0).toFixed(2)}%
                  </span>
                </div>
                <div className="my-2">
                  <h3 className="font-black text-xl text-[#191c1a] tracking-tight">
                    {formatCurrency(localizedCommodities.Brent?.localPrice || BASELINE_SPOT_PRICES.Brent, userLocation.currencySymbol, true, 0)}
                  </h3>
                  <p className="text-[10px] text-[#727974] mt-0.5">per Barrel (bbl)</p>
                </div>
                <div className="text-[10px] text-[#404944] border-t border-[#e1e3e0] pt-2 flex justify-between">
                  <span>{userLocation?.currency === 'USD' ? 'USD Quote:' : 'Standard Lot:'}</span>
                  <span className="font-bold text-[#002d1f]">
                    {userLocation?.currency === 'USD' ? `$${(localizedCommodities.Brent?.usdPrice || 76.8).toFixed(2)}` : '1 Barrel (159 Litres)'}
                  </span>
                </div>
              </div>

              {/* Natural Gas */}
              <div className="bg-white rounded-xl border border-[#e1e3e0] p-4 flex flex-col justify-between">
                <div className="flex justify-between items-center text-[10px] font-bold text-[#404944] uppercase tracking-wider">
                  <span>Natural Gas</span>
                  <span className={`${(localizedCommodities['Natural Gas']?.changePercent || 0) >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'} font-bold`}>
                    {(localizedCommodities['Natural Gas']?.changePercent || 0) >= 0 ? '+' : ''}
                    {(localizedCommodities['Natural Gas']?.changePercent || 0).toFixed(2)}%
                  </span>
                </div>
                <div className="my-2">
                  <h3 className="font-black text-xl text-[#191c1a] tracking-tight">
                    {formatCurrency(localizedCommodities['Natural Gas']?.localPrice || BASELINE_SPOT_PRICES['Natural Gas'], userLocation.currencySymbol, true, 2)}
                  </h3>
                  <p className="text-[10px] text-[#727974] mt-0.5">per MMBtu</p>
                </div>
                <div className="text-[10px] text-[#404944] border-t border-[#e1e3e0] pt-2 flex justify-between">
                  <span>{userLocation?.currency === 'USD' ? 'USD Quote:' : 'Standard Lot:'}</span>
                  <span className="font-bold text-[#002d1f]">
                    {userLocation?.currency === 'USD' ? `$${(localizedCommodities['Natural Gas']?.usdPrice || 2.85).toFixed(2)}` : '1 MMBtu (~28.26 m³)'}
                  </span>
                </div>
              </div>

            </div>
          )}
        </div>

        {/* STEP 7 & 8: Intelligence Alert & Portfolio Health */}
        <section className="grid grid-cols-1 md:grid-cols-[1fr_1.618fr] gap-6 mb-10">
          
          {/* Dynamic Optimization Alert */}
          <div className="bg-[#002d1f] text-white rounded-xl p-6 shadow-md relative overflow-hidden flex flex-col justify-between min-h-[220px]">
            <div className="relative z-10">
              <div className="flex items-center gap-2 mb-3 text-[#b3efd4]">
                <span className="material-symbols-outlined text-[20px]">auto_awesome</span>
                <span className="font-label-sm text-[10px] uppercase font-black tracking-widest">Optimization Alert</span>
              </div>
              <h4 className="font-headline-md text-lg font-bold leading-tight mb-2">
                {optimizationAlert.title}
              </h4>
              <p className="text-white/75 text-xs leading-normal">
                {optimizationAlert.message}
              </p>
            </div>
            
            <div className="absolute right-[-20px] top-[-20px] opacity-10 pointer-events-none">
              <span className="material-symbols-outlined text-[140px]">shield</span>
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
                      strokeDashoffset={(2 * Math.PI * 38) * (1 - healthScores.allocationScore / 100)}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute font-numeric-data text-lg font-black text-primary">{healthScores.allocationScore}</span>
                </div>
                <span className="font-caption-xs text-[9px] text-[#404944] uppercase font-bold tracking-wider">Allocation</span>
              </div>

              {/* Diversification Circle */}
              <div className="flex flex-col items-center">
                <div className="relative w-20 h-20 flex items-center justify-center mb-2">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="38" stroke="#ecefeb" strokeWidth="7" fill="transparent" />
                    <circle cx="50" cy="50" r="38" stroke="#eab308" strokeWidth="7.5" fill="transparent"
                      strokeDasharray={2 * Math.PI * 38}
                      strokeDashoffset={(2 * Math.PI * 38) * (1 - healthScores.diversificationScore / 100)}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute font-numeric-data text-lg font-black text-primary">{healthScores.diversificationScore}</span>
                </div>
                <span className="font-caption-xs text-[9px] text-[#404944] uppercase font-bold tracking-wider">Diversification</span>
              </div>

              {/* Inflation Hedge Circle */}
              <div className="flex flex-col items-center">
                <div className="relative w-20 h-20 flex items-center justify-center mb-2">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="38" stroke="#ecefeb" strokeWidth="7" fill="transparent" />
                    <circle cx="50" cy="50" r="38" stroke="#0284c7" strokeWidth="7.5" fill="transparent"
                      strokeDasharray={2 * Math.PI * 38}
                      strokeDashoffset={(2 * Math.PI * 38) * (1 - healthScores.inflationHedgeScore / 100)}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute font-numeric-data text-lg font-black text-primary">{healthScores.inflationHedgeScore}</span>
                </div>
                <span className="font-caption-xs text-[9px] text-[#404944] uppercase font-bold tracking-wider">Inflation Hedge</span>
              </div>

            </div>
          </div>

        </section>

        {/* STEP 9 & 10: Bento Grid Growth Projections & Family Ownership */}
        <section className="bento-grid mb-10">
          
          {/* Growth Projection Line Chart */}
          <div className="bg-white rounded-xl shadow-sm border border-outline-variant p-6 flex flex-col justify-between relative overflow-hidden">
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                <div>
                  <h3 className="font-headline-md text-headline-md text-primary text-xl font-bold tracking-tight flex items-center gap-2">
                    <span>Commodity Growth Projection</span>
                    <span className="px-2 py-0.5 bg-[#1b6b51]/10 text-[#1b6b51] rounded text-[10px] font-black uppercase tracking-wider">
                      {growthProjection.cagr.toFixed(1)}% CAGR
                    </span>
                  </h3>
                  <p className="text-on-surface-variant font-label-sm text-xs mt-0.5">
                    {projectionMode === 'historic' 
                      ? `Compounded from real weighted purchase history (${growthProjection.historicalCAGR.toFixed(1)}% p.a.)` 
                      : `Compounded using ${growthProjection.cagr.toFixed(1)}% p.a. growth model`}
                  </p>
                </div>

                {/* Projection Mode Selector */}
                <div className="flex gap-1 bg-[#ecefeb] p-0.5 rounded-lg text-[9px] font-bold uppercase tracking-wider self-start sm:self-auto">
                  <button 
                    onClick={() => setProjectionMode('historic')}
                    className={`px-2.5 py-1 rounded transition-all cursor-pointer border-none ${
                      projectionMode === 'historic' 
                        ? 'bg-[#002d1f] text-white shadow-xs' 
                        : 'text-[#404944] bg-transparent hover:text-primary'
                    }`}
                  >
                    Historic ({growthProjection.historicalCAGR.toFixed(1)}%)
                  </button>
                  <button 
                    onClick={() => setProjectionMode('moderate')}
                    className={`px-2.5 py-1 rounded transition-all cursor-pointer border-none ${
                      projectionMode === 'moderate' 
                        ? 'bg-[#002d1f] text-white shadow-xs' 
                        : 'text-[#404944] bg-transparent hover:text-primary'
                    }`}
                  >
                    10.0%
                  </button>
                  <button 
                    onClick={() => setProjectionMode('bullish')}
                    className={`px-2.5 py-1 rounded transition-all cursor-pointer border-none ${
                      projectionMode === 'bullish' 
                        ? 'bg-[#002d1f] text-white shadow-xs' 
                        : 'text-[#404944] bg-transparent hover:text-primary'
                    }`}
                  >
                    12.5%
                  </button>
                </div>
              </div>
            </div>

            {/* Interactive SVG Line Chart */}
            <div 
              className="relative h-48 w-full bg-gradient-to-t from-[#1b6b51]/8 via-[#1b6b51]/2 to-transparent rounded-lg border-b border-l border-[#bec9c2] flex items-end mt-4 mb-2 select-none"
              onMouseLeave={() => setHoveredPointIndex(null)}
            >
              <svg 
                className="absolute inset-0 w-full h-full cursor-crosshair overflow-visible" 
                viewBox="0 0 500 150" 
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="commodityGrowthGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1b6b51" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#1b6b51" stopOpacity="0.0" />
                  </linearGradient>
                  <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                </defs>

                {/* Filled gradient area under curve */}
                <path 
                  d={growthProjection.areaD} 
                  fill="url(#commodityGrowthGrad)" 
                />

                {/* Curved line path */}
                <path 
                  d={growthProjection.pathD} 
                  fill="none" 
                  stroke="#1b6b51" 
                  strokeLinecap="round" 
                  strokeWidth="3.5" 
                />

                {/* Vertical guide line on hover */}
                {hoveredPointIndex !== null && (
                  <line 
                    x1={growthProjection.svgPoints[hoveredPointIndex]?.x || 0} 
                    y1="10" 
                    x2={growthProjection.svgPoints[hoveredPointIndex]?.x || 0} 
                    y2="145" 
                    stroke="#1b6b51" 
                    strokeWidth="1.5" 
                    strokeDasharray="3 3" 
                    opacity="0.8"
                  />
                )}

                {/* Interactive Points */}
                {growthProjection.svgPoints.map((pt, i) => {
                  const isHovered = hoveredPointIndex === i;
                  return (
                    <g 
                      key={i} 
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredPointIndex(i)}
                    >
                      {/* Invisible hover hitbox */}
                      <circle 
                        cx={pt.x} 
                        cy={pt.y} 
                        r="22" 
                        fill="transparent" 
                      />

                      {/* Outer animated halo ring when active */}
                      {isHovered && (
                        <circle 
                          cx={pt.x} 
                          cy={pt.y} 
                          r="12" 
                          fill="#1b6b51" 
                          opacity="0.25"
                          className="animate-ping"
                        />
                      )}

                      {/* Node point */}
                      <circle 
                        cx={pt.x} 
                        cy={pt.y} 
                        fill={isHovered ? "#002d1f" : "#1b6b51"} 
                        r={isHovered ? "6.5" : "4.5"} 
                        stroke="#ffffff"
                        strokeWidth={isHovered ? "2.5" : "1.5"}
                        filter={isHovered ? "url(#glow)" : undefined}
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Floating Hover Pop-up Tooltip Card */}
              {hoveredPointIndex !== null && growthProjection.svgPoints[hoveredPointIndex] && (
                (() => {
                  const active = growthProjection.svgPoints[hoveredPointIndex];
                  const isRightSide = active.index >= 2;
                  return (
                    <div 
                      className={`absolute z-30 pointer-events-none transition-all duration-200 ease-out`}
                      style={{
                        left: `${(active.x / 500) * 100}%`,
                        top: `${Math.max(10, (active.y / 150) * 100 - 65)}%`,
                        transform: isRightSide ? 'translate(-105%, -50%)' : 'translate(8%, -50%)'
                      }}
                    >
                      <div className="bg-[#002d1f]/95 text-white backdrop-blur-md px-3.5 py-2.5 rounded-xl shadow-2xl border border-emerald-500/30 text-xs min-w-[170px] animate-fadeIn">
                        <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-1 mb-1.5">
                          <span className="font-extrabold text-[11px] text-[#b3efd4]">{active.horizon}</span>
                          <span className="text-[9px] bg-white/15 px-1.5 py-0.5 rounded font-black text-white">{active.year}</span>
                        </div>
                        
                        <div className="flex justify-between items-baseline mb-1">
                          <span className="text-white/70 text-[10px]">Valuation:</span>
                          <span className="font-black text-sm text-white tracking-tight">{formatCurrency(active.val, userLocation.currencySymbol)}</span>
                        </div>

                        {active.gain > 0 ? (
                          <>
                            <div className="flex justify-between items-center text-[10px] text-emerald-300 font-bold mb-0.5">
                              <span>Added Value:</span>
                              <span>+{formatCurrency(active.gain, userLocation.currencySymbol)}</span>
                            </div>
                            <div className="flex justify-between items-center text-[10px] text-emerald-300 font-bold">
                              <span>Compounded Gain:</span>
                              <span>+{active.gainPct.toFixed(1)}%</span>
                            </div>
                          </>
                        ) : (
                          <div className="text-[10px] text-white/70 italic text-right">
                            Current portfolio value
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()
              )}

              {/* X-Axis Milestone Labels */}
              <div className="absolute -bottom-6 w-full flex justify-between px-2 font-label-sm text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">
                {growthProjection.svgPoints.map((pt, i) => (
                  <span 
                    key={i}
                    onMouseEnter={() => setHoveredPointIndex(i)}
                    className={`cursor-pointer transition-colors ${hoveredPointIndex === i ? 'text-[#002d1f] font-black underline' : ''}`}
                  >
                    {pt.year} ({pt.badge})
                  </span>
                ))}
              </div>
            </div>

            {/* Bottom 3 Milestone Summary Cards (Hoverable) */}
            <div className="mt-10 grid grid-cols-3 gap-4 pt-4 border-t border-outline-variant/30 text-center font-bold text-xs text-[#191c1a]">
              {[1, 2, 3].map(idx => {
                const pt = growthProjection.svgPoints[idx];
                const isHovered = hoveredPointIndex === idx;
                return (
                  <div 
                    key={idx}
                    onMouseEnter={() => setHoveredPointIndex(idx)}
                    onMouseLeave={() => setHoveredPointIndex(null)}
                    className={`p-2.5 rounded-xl transition-all cursor-pointer border ${
                      isHovered 
                        ? 'bg-[#002d1f]/5 border-[#002d1f] shadow-xs' 
                        : 'border-transparent hover:bg-gray-50'
                    }`}
                  >
                    <div className="text-[10px] text-on-surface-variant uppercase tracking-wider font-semibold mb-1 flex items-center justify-center gap-1">
                      <span>{pt.badge} Projected</span>
                      <span className="text-[9px] text-[#1b6b51] font-black">({pt.year})</span>
                    </div>
                    <span className="text-sm font-black text-[#002d1f] block">
                      {formatCurrencyCompact(pt.val, userLocation.currencySymbol)}
                    </span>
                    <span className="text-[10px] text-growth-indicator font-bold block mt-0.5">
                      +{pt.gainPct.toFixed(1)}% (+{formatCurrencyCompact(pt.gain, userLocation.currencySymbol)})
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Family Ownership Card */}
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
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.target.style.display = 'none';
                          e.target.nextSibling.style.display = 'flex';
                        }}
                      />
                      <div className="w-7 h-7 rounded-full bg-[#004532]/10 text-[#004532] flex items-center justify-center font-extrabold text-[10px]" style={{ display: 'none' }}>
                        {item.initials}
                      </div>
                      <span>{item.owner.name} ({item.owner.relationship || 'Self'})</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[#191c1a]">{item.pct}%</span>
                      <span className="text-[10px] text-[#727974] ml-1.5 font-normal">({formatCurrencyCompact(item.amt, userLocation.currencySymbol)})</span>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-[#ecefeb] rounded-full overflow-hidden">
                    <div 
                      className="h-full transition-all duration-500 bg-[#002d1f]" 
                      style={{ 
                        width: `${item.pct}%`,
                        opacity: Math.max(0.35, 1 - idx * 0.2)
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

        {/* STEP 11: Commodity Holdings Table */}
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
                    const calc = calculateHoldingCurrentValue(item);
                    const isOil = ["WTI Crude", "Brent"].includes(item.commodityType);

                    let quantityDisplay = `${calc.weight.toFixed(2)}g`;
                    if (isOil) {
                      quantityDisplay = `${calc.weight.toFixed(2)} bbl`;
                    } else if (calc.weight >= 1000) {
                      quantityDisplay = `${(calc.weight / 1000).toFixed(2)}kg`;
                    }

                    const primaryOwner = owners.find(o => o.id === item.owner_id) || { name: 'Self', relationship: 'Primary' };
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
                              <span className="material-symbols-outlined text-[20px]">
                                {isOil ? 'oil_barrel' : 'diamond'}
                              </span>
                            </div>
                            <div>
                              <div className="text-sm font-black text-primary">{item.name}</div>
                              <div className="text-[10px] text-[#404944] font-medium uppercase mt-0.5">
                                {item.purchaseDate ? `Bought ${new Date(item.purchaseDate).toLocaleDateString(userLocation.countryCode === 'IN' ? 'en-IN' : 'en-US', { month: 'short', year: 'numeric' })}` : '—'}
                                {item.storageLocation ? ` • ${item.storageLocation}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-6 py-4">
                          <span className="px-2 py-0.5 bg-[#ecefeb] rounded text-[10px] font-black uppercase text-[#404944]">
                            {item.category || item.commodityType || 'Gold'}
                          </span>
                        </td>

                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <img 
                              alt={primaryOwner.name} 
                              className="w-6 h-6 rounded-full border border-white object-cover shadow-xs" 
                              src={getOwnerAvatar(primaryOwner.name)}
                              referrerPolicy="no-referrer"
                              title={primaryOwner.name}
                            />
                            {jointOwner && (
                              <img 
                                alt={jointOwner.name} 
                                className="w-6 h-6 rounded-full border border-white object-cover shadow-xs -ml-2" 
                                src={getOwnerAvatar(jointOwner.name)}
                                referrerPolicy="no-referrer"
                                title={jointOwner.name}
                              />
                            )}
                            <span className="text-[11px] text-[#191c1a] font-bold">
                              {primaryOwner.name}
                            </span>
                          </div>
                        </td>

                        <td className="px-6 py-4 text-right font-numeric-data font-bold">
                          {quantityDisplay}
                        </td>

                        <td className="px-6 py-4 text-right font-numeric-data">
                          {formatCurrency(calc.purchaseRate, userLocation.currencySymbol, true, 2)}
                          <span className="text-[10px] text-[#727974] block font-normal">
                            {isOil ? '/bbl' : '/g'}
                          </span>
                        </td>

                        <td className="px-6 py-4 text-right">
                          <div className="font-numeric-data text-primary text-sm font-black">
                            {formatCurrency(calc.currentValue, userLocation.currencySymbol)}
                          </div>
                          <div className="text-[10px] text-[#1b6b51] font-bold uppercase mt-0.5">
                            {formatCurrency(calc.currentPricePerGram, userLocation.currencySymbol, true, 2)}
                            {isOil ? '/bbl' : '/g'}
                          </div>
                        </td>

                        <td className="px-6 py-4 text-right">
                          <div className={`font-semibold ${calc.gain >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'}`}>
                            {calc.gain >= 0 ? '+' : ''}{formatCurrency(calc.gain, userLocation.currencySymbol)}
                          </div>
                          <div className={`text-[10px] font-bold ${calc.gain >= 0 ? 'text-growth-indicator' : 'text-loss-indicator'} uppercase mt-0.5`}>
                            {calc.gain >= 0 ? '+' : ''}{calc.gainPercent.toFixed(1)}%
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredHoldings.length === 0 && (
                    <tr>
                      <td colSpan="7" className="text-center py-10 text-[#404944] italic">
                        {data.length === 0 ? "No commodities registered yet. Click 'Add Commodity' to start tracking." : "No commodities found matching your search."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {data.length > 0 && (
              <div className="p-4 bg-[#f8faf6] border-t border-outline-variant flex justify-between items-center text-xs font-bold text-[#404944]">
                <span>Total {data.length} commodity positions</span>
                {search && (
                  <button 
                    onClick={() => setSearch("")}
                    className="text-primary font-bold hover:underline cursor-pointer border-none bg-transparent"
                  >
                    Clear Filter
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

      </div>

      {/* Add / Edit Drawer */}
      {(() => {
        const modalContent = (
          <div 
            className={`fixed inset-0 z-50 overscroll-contain transition-opacity duration-300 ${showDrawer ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
          >
            <div 
              className="absolute inset-0 bg-black/40" 
              onClick={() => setShowDrawer(false)}
              onWheel={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onTouchMove={(e) => { e.preventDefault(); e.stopPropagation(); }}
            />
            
            <div 
              className={`asset-drawer-panel fixed inset-y-0 right-0 w-full max-w-lg max-h-screen h-full bg-white shadow-2xl flex flex-col overflow-hidden overscroll-contain transform transition-transform duration-300 ease-in-out ${showDrawer ? 'translate-x-0' : 'translate-x-full'}`}
            >
              <div className="p-6 border-b border-[#bec9c2] flex justify-between items-center bg-[#f8faf6] shrink-0">
                <div>
                  <h2 className="asset-drawer-title text-xl font-bold text-[#002d1f] tracking-tight m-0">
                    {editing ? "Edit Commodity" : "Add New Commodity"}
                  </h2>
                  <p className="asset-drawer-subtitle text-xs text-[#404944] m-0 mt-1">
                    Manage precious metals, bullion & physical commodity holdings
                  </p>
                </div>
                <button 
                  className="material-symbols-outlined text-on-surface-variant hover:text-primary cursor-pointer border-none bg-transparent" 
                  onClick={() => setShowDrawer(false)}
                >
                  close
                </button>
              </div>

              <form onSubmit={handleFormSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden overscroll-contain">
                <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5 overscroll-contain">
              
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
                <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Asset Name</label>
                <input 
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Gold 24K Bullion Bar"
                  className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                />
              </div>

              {/* Category & Commodity Type */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Category</label>
                  <select 
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  >
                    <option value="Gold Biscuits">Gold Biscuits / Bars</option>
                    <option value="Jewellery">Jewellery</option>
                    <option value="Silver Bars">Silver Bars</option>
                    <option value="Silver Items">Silver Items</option>
                    <option value="SGB">Sovereign Gold Bond (SGB)</option>
                    <option value="Gold ETF">Gold ETF</option>
                    <option value="Digital Gold">Digital Gold</option>
                    <option value="Commodity Future">Commodity Future</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Commodity Type</label>
                  <select 
                    value={form.commodityType}
                    onChange={(e) => setForm({ ...form, commodityType: e.target.value })}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  >
                    {Object.keys(COMMODITY_TICKERS).map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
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

              {/* Weight in Grams & Purchase Rate */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">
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
                    {["WTI Crude", "Brent"].includes(form.commodityType) ? "Note: Standard barrel (bbl) unit" : "Note: 1 kg = 1000g"}
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">
                    {["WTI Crude", "Brent"].includes(form.commodityType) ? `Purchase Rate / Barrel (${userLocation.currencySymbol})` : `Purchase Rate / Gram (${userLocation.currencySymbol})`}
                  </label>
                  <IndianNumberInput 
                    required
                    value={form.ratePerGram}
                    onChange={(val) => setForm({ ...form, ratePerGram: val })}
                    placeholder="0.00"
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                </div>
              </div>

              {/* Purchase Date & Storage Location */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Purchase Date</label>
                  <input 
                    type="date"
                    value={form.purchaseDate}
                    onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="asset-drawer-label text-xs font-bold text-[#404944] uppercase tracking-wider block">Storage Location</label>
                  <input 
                    type="text"
                    value={form.storageLocation}
                    onChange={(e) => setForm({ ...form, storageLocation: e.target.value })}
                    placeholder="e.g. Safe Vault / Locker 12"
                    className="w-full p-2.5 bg-[#f8faf6] border border-[#bec9c2] rounded-lg text-xs font-bold focus:ring-2 focus:ring-primary/20 outline-none"
                  />
                </div>
              </div>

              {/* Real-time valuation preview */}
              {form.grams && form.ratePerGram && (
                <div className="p-4 bg-[#f8faf6] border border-[#bec9c2] rounded-lg space-y-1.5 text-xs font-bold text-primary">
                  <div className="flex justify-between items-center">
                    <span className="text-[#404944]">Purchase Cost:</span>
                    <span>{formatCurrency(Number(form.grams) * Number(form.ratePerGram), userLocation.currencySymbol)}</span>
                  </div>
                  <div className="flex justify-between items-center pt-1 border-t border-outline-variant/30">
                    <span className="text-[#404944]">Live Spot Rate ({form.commodityType}):</span>
                    <span>
                      {formatCurrency(getLivePriceData(form.commodityType, form.category, form.name)?.currentPrice, userLocation.currencySymbol, true, 2)}
                      {["WTI Crude", "Brent"].includes(form.commodityType) ? "/bbl" : "/g"}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[#404944]">Current Market Value:</span>
                    <span>
                      {formatCurrency(Number(form.grams) * (getLivePriceData(form.commodityType, form.category, form.name)?.currentPrice || 0), userLocation.currencySymbol)}
                    </span>
                  </div>
                </div>
              )}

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

      {/* Location & Bullion Hub Selector Modal */}
      {showLocationModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-[#bec9c2] animate-in fade-in zoom-in-95 duration-200">
            <div className="flex justify-between items-start pb-4 border-b border-[#e1e3e0]">
              <div>
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-emerald-700 text-[24px]">location_on</span>
                  <h3 className="text-lg font-black text-[#002d1f]">Location & Bullion Market</h3>
                </div>
                <p className="text-xs text-[#404944] mt-1">
                  Customize the bullion benchmark hub and currency for real-time commodity valuation.
                </p>
              </div>
              <button 
                type="button" 
                onClick={() => setShowLocationModal(false)}
                className="text-[#727974] hover:text-[#191c1a] bg-transparent border-none cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto">
              
              {/* Auto Detect Button */}
              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-3.5 flex items-center justify-between">
                <div>
                  <div className="font-bold text-xs text-[#002d1f]">Auto-Detect Location</div>
                  <div className="text-[11px] text-[#404944]">Detect country and currency automatically via IP & system locale</div>
                </div>
                <button
                  type="button"
                  disabled={isDetectingLocation}
                  onClick={async () => {
                    setIsDetectingLocation(true);
                    try {
                      const detected = await detectUserLocation();
                      if (detected) {
                        setUserLocation(detected);
                        saveUserLocation(detected);
                        if (showToast) showToast(`Location set to ${detected.city}, ${detected.country}`, "success");
                        setShowLocationModal(false);
                      }
                    } catch (e) {
                      if (showToast) showToast("Unable to detect location", "error");
                    } finally {
                      setIsDetectingLocation(false);
                    }
                  }}
                  className="px-3 py-1.5 bg-[#002d1f] text-white rounded-lg text-xs font-bold hover:bg-[#002116] transition-all cursor-pointer border-none flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isDetectingLocation ? (
                    <>
                      <span className="material-symbols-outlined text-[14px] animate-spin">progress_activity</span>
                      Detecting...
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[14px]">my_location</span>
                      Auto Detect
                    </>
                  )}
                </button>
              </div>

              {/* Major Indian Bullion Hubs */}
              <div>
                <div className="text-[11px] font-black text-[#404944] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <span>{userLocation?.countryCode === 'IN' ? 'Major Indian Bullion Hubs (INR ₹)' : 'Domestic Bullion Hubs (US / Local)'}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {BULLION_HUBS.filter(h => h.countryCode === 'IN').map(hub => {
                    const isSelected = userLocation.city === hub.city;
                    return (
                      <button
                        key={hub.id}
                        type="button"
                        onClick={() => {
                          setUserLocation(hub);
                          saveUserLocation(hub);
                          if (showToast) showToast(`Pricing localized for ${hub.city} (${hub.currency})`, "success");
                          setShowLocationModal(false);
                        }}
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                          isSelected 
                            ? 'bg-[#002d1f] text-white border-[#002d1f] shadow-xs' 
                            : 'bg-[#f8faf6] hover:bg-emerald-50/50 border-[#bec9c2]/60 text-[#191c1a]'
                        }`}
                      >
                        <div className="font-extrabold text-xs">{hub.city}</div>
                        <div className={`text-[10px] ${isSelected ? 'text-emerald-200' : 'text-[#727974]'}`}>
                          {hub.region} • {hub.currency}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* International Trading Centers */}
              <div>
                <div className="text-[11px] font-black text-[#404944] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <span>Global Financial & Bullion Centers</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {BULLION_HUBS.filter(h => h.countryCode !== 'IN').map(hub => {
                    const isSelected = userLocation.city === hub.city;
                    return (
                      <button
                        key={hub.id}
                        type="button"
                        onClick={() => {
                          setUserLocation(hub);
                          saveUserLocation(hub);
                          if (showToast) showToast(`Pricing localized for ${hub.city} (${hub.currency})`, "success");
                          setShowLocationModal(false);
                        }}
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                          isSelected 
                            ? 'bg-[#002d1f] text-white border-[#002d1f] shadow-xs' 
                            : 'bg-[#f8faf6] hover:bg-emerald-50/50 border-[#bec9c2]/60 text-[#191c1a]'
                        }`}
                      >
                        <div className="font-extrabold text-xs">{hub.city}</div>
                        <div className={`text-[10px] ${isSelected ? 'text-emerald-200' : 'text-[#727974]'}`}>
                          {hub.country} • {hub.currency}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

            </div>

            <div className="pt-4 border-t border-[#e1e3e0] flex justify-between items-center text-xs">
              <div className="text-[#727974]">
                Active: <span className="font-bold text-[#002d1f]">{userLocation.city}, {userLocation.country} ({userLocation.currency})</span>
              </div>
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                className="px-4 py-2 bg-[#002d1f] text-white rounded-lg font-bold hover:bg-[#002116] border-none cursor-pointer"
              >
                Close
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
              <h3 className="text-lg font-extrabold text-[#191c1a]">Delete All Commodities</h3>
            </div>
            <p className="text-xs text-[#404944]">
              Are you sure you want to permanently delete all <strong>{data.length}</strong> commodity holdings? This will reset all precious metals / commodity records and update your total net worth. This action cannot be undone.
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

    </div>
  );
}
