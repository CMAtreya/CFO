// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Permanent CAGR, XIRR & Sector Classification Engine
// Rules:
// 1. Single Source of Truth for "Today": getCalculationReferenceDate() (midnight UTC)
// 2. Precise Years-Held: 365.25 days/year, UTC midnight normalization
// 3. Universal CAGR: calculateStockCAGR returns type: 'error' | 'simpleReturn' | 'cagr'
// 4. Display layer branches on result.type
// 5. Portfolio-Weighted CAGR auto-excludes ineligible holdings (<30 days or invalid)
// 6. Sector Classification never falls back to market-cap labels
// 7. Intelligence Hub text derives directly from buildSectorAllocation
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * RULE 1 — Single Source of Truth for "Today"
 * Returns the reference date normalized to midnight UTC to eliminate timezone-driven day-shift errors.
 * @returns {Date} Normalized reference date
 */
export function getCalculationReferenceDate() {
  const now = new Date();
  // Normalize to midnight UTC to eliminate timezone-driven day-shift errors
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

/**
 * Normalizes any date input to UTC midnight
 * @param {string|Date|number} dateInput
 * @returns {Date}
 */
export function normalizeDateOnly(dateInput) {
  if (!dateInput) return getCalculationReferenceDate();
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return getCalculationReferenceDate();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

/**
 * RULE 2 — Precise Years-Held (365.25, Never 365)
 * @param {string|Date} purchaseDateStr
 * @param {Date} [asOfDate=getCalculationReferenceDate()]
 * @returns {number} Fractional years held
 */
export function calculateYearsHeld(purchaseDateStr, asOfDate = getCalculationReferenceDate()) {
  if (!purchaseDateStr) return 0;
  const purchaseDate = normalizeDateOnly(purchaseDateStr);
  const asOf = normalizeDateOnly(asOfDate);
  const msPerDay = 1000 * 60 * 60 * 24;
  const daysDiff = (asOf.getTime() - purchaseDate.getTime()) / msPerDay;
  if (daysDiff <= 0) return 0;
  return daysDiff / 365.25;
}

/**
 * RULE 3 — Universal CAGR Function (Every Stock, Every Time)
 * This is the only function anywhere in the app permitted to calculate a stock's CAGR.
 * @param {number} purchasePrice
 * @param {number} currentPrice
 * @param {string|Date} purchaseDateStr
 * @param {Date} [asOfDate=getCalculationReferenceDate()]
 * @returns {{ type: 'error'|'simpleReturn'|'cagr', value?: number, cagr?: number|null, yearsHeld?: number, daysHeld?: number, isNegative?: boolean, isShortTerm?: boolean, simpleReturnPercent?: number, note?: string, message?: string }}
 */
export function calculateStockCAGR(purchasePrice, currentPrice, purchaseDateStr, asOfDate = getCalculationReferenceDate()) {
  const pPrice = Number(purchasePrice);
  const cPrice = Number(currentPrice);

  if (!purchasePrice || pPrice <= 0 || isNaN(pPrice)) {
    return { type: 'error', message: 'Invalid purchase price', cagr: null };
  }
  if (currentPrice == null || cPrice < 0 || isNaN(cPrice)) {
    return { type: 'error', message: 'Invalid current price', cagr: null };
  }

  const purchaseDate = normalizeDateOnly(purchaseDateStr);
  const asOf = normalizeDateOnly(asOfDate);
  const msPerDay = 1000 * 60 * 60 * 24;
  const daysDiff = (asOf.getTime() - purchaseDate.getTime()) / msPerDay;

  if (daysDiff < 0) {
    return { type: 'error', message: 'Purchase date is in the future', cagr: null };
  }

  const yearsHeld = daysDiff / 365.25;

  // Total Loss (0 CMP)
  if (cPrice === 0) {
    return {
      type: 'cagr',
      value: -100.00,
      cagr: -100.00,
      yearsHeld: Math.round(yearsHeld * 100) / 100,
      isShortTerm: false,
      isNegative: true
    };
  }

  const MIN_DAYS_FOR_CAGR = 30;
  const daysHeld = Math.round(yearsHeld * 365.25);

  if (daysHeld < MIN_DAYS_FOR_CAGR) {
    const simpleReturnPercent = ((cPrice - pPrice) / pPrice) * 100;
    const roundedSimple = Math.round(simpleReturnPercent * 100) / 100;
    return {
      type: 'simpleReturn',
      value: roundedSimple,
      simpleReturnPercent: roundedSimple,
      cagr: null,
      daysHeld,
      isShortTerm: true,
      isNegative: roundedSimple < 0,
      note: `Held ${daysHeld} day${daysHeld === 1 ? '' : 's'} — too short for annualized CAGR`
    };
  }

  const ratio = cPrice / pPrice;
  const cagrDecimal = Math.pow(ratio, 1 / yearsHeld) - 1;

  if (isNaN(cagrDecimal) || !isFinite(cagrDecimal)) {
    const simpleReturnPercent = ((cPrice - pPrice) / pPrice) * 100;
    const roundedSimple = Math.round(simpleReturnPercent * 100) / 100;
    return {
      type: 'simpleReturn',
      value: roundedSimple,
      simpleReturnPercent: roundedSimple,
      cagr: null,
      daysHeld,
      isShortTerm: true,
      isNegative: roundedSimple < 0,
      note: 'Calculation overflow'
    };
  }

  const cagrValue = Math.round(cagrDecimal * 10000) / 100;

  return {
    type: 'cagr',
    value: cagrValue,
    cagr: cagrValue,
    yearsHeld: Math.round(yearsHeld * 100) / 100,
    isShortTerm: false,
    isNegative: cagrDecimal < 0
  };
}

/**
 * RULE 5 — Portfolio-Weighted CAGR (Auto-Excludes Ineligible Holdings)
 * @param {Array<any>} holdings
 * @param {Date} [asOfDate=getCalculationReferenceDate()]
 * @returns {{ portfolioCagr: number|null, excluded: Array<{ symbol: string, reason: string }>, excludedHoldings: Array<{ symbol: string, reason: string }>, basedOn: number, includedCount: number, totalHoldings: number, totalCount: number }}
 */
export function calculatePortfolioCAGR(holdings = [], asOfDate = getCalculationReferenceDate()) {
  let weightedSum = 0;
  let eligibleInvested = 0;
  const excluded = [];

  holdings.forEach(stock => {
    const qty = Number(stock.qty ?? stock.quantity) || 0;
    const avgCost = Number(stock.avgCost ?? stock.avgPurchasePrice) || 0;
    const rawCmp = stock.cmp !== undefined && stock.cmp !== null && stock.cmp !== ''
      ? stock.cmp
      : (stock.currentMarketPrice !== undefined && stock.currentMarketPrice !== null ? stock.currentMarketPrice : avgCost);
    const cmp = Number(rawCmp) || 0;
    const purchaseDate = stock.purchaseDate ?? stock.dateOfPurchase;
    const ticker = stock.symbol ?? stock.tickerSymbol ?? 'STOCK';

    const invested = qty * avgCost;
    const result = calculateStockCAGR(avgCost, cmp, purchaseDate, asOfDate);

    if (result.type !== 'cagr') {
      excluded.push({ symbol: ticker, reason: result.note || result.message || 'Excluded from CAGR' });
      return;
    }

    weightedSum += result.value * invested;
    eligibleInvested += invested;
  });

  if (eligibleInvested === 0) {
    return {
      portfolioCagr: null,
      excluded,
      excludedHoldings: excluded,
      basedOn: 0,
      includedCount: 0,
      totalHoldings: holdings.length,
      totalCount: holdings.length
    };
  }

  return {
    portfolioCagr: Math.round((weightedSum / eligibleInvested) * 100) / 100,
    excluded,
    excludedHoldings: excluded,
    basedOn: holdings.length - excluded.length,
    includedCount: holdings.length - excluded.length,
    totalHoldings: holdings.length,
    totalCount: holdings.length
  };
}

/**
 * RULE 6 — Sector Classification Must Never Fall Back to Market-Cap Category
 */
export const VALID_SECTORS = [
  'Information Technology', 'Financial Services', 'FMCG', 'Energy & Petrochemicals',
  'Consumer Discretionary', 'Consumer Services', 'Healthcare', 'Industrials',
  'Metals & Mining', 'Telecom', 'Automobile', 'Real Estate', 'Utilities', 'Others'
];

export const MARKET_CAP_LABELS = ['Large Cap', 'Mid Cap', 'Small Cap', 'Micro Cap', 'Multi Cap'];

export const SECTOR_MAP = {
  RELIANCE: 'Energy & Petrochemicals', ONGC: 'Energy & Petrochemicals', NTPC: 'Utilities', POWERGRID: 'Utilities',
  INFY: 'Information Technology', TCS: 'Information Technology', WIPRO: 'Information Technology',
  HCLTECH: 'Information Technology', TECHM: 'Information Technology', LTIM: 'Information Technology',
  HDFCBANK: 'Financial Services', ICICIBANK: 'Financial Services', BAJFINANCE: 'Financial Services',
  KOTAKBANK: 'Financial Services', AXISBANK: 'Financial Services', SBIN: 'Financial Services',
  BAJAJFINSV: 'Financial Services',
  ITC: 'FMCG', HINDUNILVR: 'FMCG', NESTLEIND: 'FMCG', BRITANNIA: 'FMCG', DABUR: 'FMCG',
  ASIANPAINT: 'Consumer Discretionary', MARUTI: 'Consumer Discretionary', TITAN: 'Consumer Discretionary',
  DMART: 'Consumer Discretionary', TATAMOTORS: 'Automobile', BAJAJ_AUTO: 'Automobile', 'BAJAJ-AUTO': 'Automobile', HEROMOTOCO: 'Automobile',
  ZOMATO: 'Consumer Services', ETERNAL: 'Consumer Services', NYKAA: 'Consumer Services', SWIGGY: 'Consumer Services',
  SUNPHARMA: 'Healthcare', DRREDDY: 'Healthcare', CIPLA: 'Healthcare', DIVISLAB: 'Healthcare',
  LT: 'Industrials', ADANIPORTS: 'Industrials', SIEMENS: 'Industrials',
  TATASTEEL: 'Metals & Mining', HINDALCO: 'Metals & Mining', JSWSTEEL: 'Metals & Mining',
  BHARTIARTL: 'Telecom'
};

/**
 * Get the verified sector for a ticker symbol.
 * Structurally impossible to return market cap categories.
 * @param {string|Object} tickerSymbol
 * @returns {string} Valid sector name
 */
export function getSector(tickerSymbol) {
  const rawSymbol = typeof tickerSymbol === 'object' && tickerSymbol !== null
    ? (tickerSymbol.symbol || tickerSymbol.tickerSymbol || '')
    : (tickerSymbol || '');
  const cleanSymbol = String(rawSymbol).split('.')[0].replace(/[^A-Z0-9_-]/gi, '').toUpperCase().trim();

  if (SECTOR_MAP[cleanSymbol]) {
    return SECTOR_MAP[cleanSymbol];
  }

  return 'Others'; // unmapped ticker always falls back here, never to a category field
}

/**
 * Validates that a sector string is a real sector and not a market-cap label
 * @param {string} value
 * @returns {boolean}
 */
export function isValidSector(value) {
  return VALID_SECTORS.includes(value) && !MARKET_CAP_LABELS.includes(value);
}

/**
 * Builds total sector allocation values from holdings
 * @param {Array<any>} holdings
 * @returns {Record<string, number>} Sector to market value mapping
 */
export function buildSectorAllocation(holdings = []) {
  const totals = {};

  holdings.forEach(stock => {
    const symbol = stock.symbol ?? stock.tickerSymbol ?? '';
    const sector = getSector(symbol);

    if (!isValidSector(sector)) {
      console.error(`Invalid sector value blocked from chart: "${sector}" for ${symbol}`);
      return; // never let an invalid value reach the chart
    }

    const qty = Number(stock.qty ?? stock.quantity) || 0;
    const avgCost = Number(stock.avgCost ?? stock.avgPurchasePrice) || 0;
    const rawCmp = stock.cmp !== undefined && stock.cmp !== null && stock.cmp !== ''
      ? stock.cmp
      : (stock.currentMarketPrice !== undefined && stock.currentMarketPrice !== null ? stock.currentMarketPrice : avgCost);
    const cmp = Number(rawCmp) || 0;

    const value = qty * cmp;
    totals[sector] = (totals[sector] || 0) + value;
  });

  return totals;
}

/**
 * RULE 7 — Intelligence Hub Text Always Derives From the Same Function
 * Generates concentration alert text directly from buildSectorAllocation.
 * @param {Array<any>} holdings
 * @returns {string}
 */
export function generateConcentrationAlert(holdings = []) {
  const sectorTotals = buildSectorAllocation(holdings);
  const totalValue = Object.values(sectorTotals).reduce((a, b) => a + b, 0);

  if (totalValue <= 0) {
    return 'Sector allocation is well diversified across your portfolio.';
  }

  const sorted = Object.entries(sectorTotals)
    .map(([sector, value]) => ({ sector, percent: (value / totalValue) * 100 }))
    .sort((a, b) => b.percent - a.percent);

  const top = sorted[0];
  if (top && top.percent > 30) {
    const second = sorted[1];
    return `${top.sector} sector accounts for ${top.percent.toFixed(2)}% of portfolio.${second ? ` ${second.sector} at ${second.percent.toFixed(2)}%.` : ''} Consider diversifying into other sectors.`;
  }
  return 'Sector allocation is well diversified across your portfolio.';
}

/**
 * Calculate Money-Weighted XIRR for irregular cash flows (Standard ACT/365.25 Excel formula)
 * Solves: sum( C_i / (1 + r)^((d_i - d_0)/365.25) ) = 0
 * Uses Newton-Raphson with Analytical Derivative and robust Bisection fallback.
 * @param {Array<{ amount: number, date: Date|string }>} cashflows
 * @param {number} [guess=0.1]
 * @returns {number|null} XIRR as percentage (e.g. 15.42)
 */
export function calculateXIRR(cashflows, guess = 0.1) {
  if (!cashflows || !Array.isArray(cashflows) || cashflows.length < 2) return null;

  const validFlows = cashflows
    .map(cf => ({
      amount: Number(cf.amount),
      date: normalizeDateOnly(cf.date)
    }))
    .filter(cf => !isNaN(cf.amount) && !isNaN(cf.date.getTime()))
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  if (validFlows.length < 2) return null;

  const hasPositive = validFlows.some(cf => cf.amount > 0);
  const hasNegative = validFlows.some(cf => cf.amount < 0);
  if (!hasPositive || !hasNegative) return null;

  const t0 = validFlows[0].date.getTime();
  const msPerYear = 1000 * 60 * 60 * 24 * 365.25;

  const totalDurationDays = (validFlows[validFlows.length - 1].date.getTime() - t0) / (1000 * 60 * 60 * 24);
  if (totalDurationDays < 1) {
    return null;
  }

  function npv(rate) {
    if (rate <= -0.99999) return NaN;
    let sum = 0;
    for (let i = 0; i < validFlows.length; i++) {
      const { amount, date } = validFlows[i];
      const years = (date.getTime() - t0) / msPerYear;
      sum += amount / Math.pow(1.0 + rate, years);
    }
    return sum;
  }

  function npvDerivative(rate) {
    if (rate <= -0.99999) return NaN;
    let sum = 0;
    for (let i = 0; i < validFlows.length; i++) {
      const { amount, date } = validFlows[i];
      const years = (date.getTime() - t0) / msPerYear;
      if (years === 0) continue;
      sum -= (years * amount) / Math.pow(1.0 + rate, years + 1.0);
    }
    return sum;
  }

  const initialGuesses = [guess, 0.1, 0.0, 0.25, -0.1, 0.5];
  const maxIterations = 100;
  const tolerance = 1e-7;

  for (const startRate of initialGuesses) {
    let rate = startRate;
    let converged = false;

    for (let i = 0; i < maxIterations; i++) {
      const val = npv(rate);
      const deriv = npvDerivative(rate);

      if (isNaN(val) || isNaN(deriv) || Math.abs(deriv) < 1e-12) break;

      const newRate = rate - val / deriv;
      if (Math.abs(newRate - rate) < tolerance) {
        rate = newRate;
        converged = true;
        break;
      }
      rate = newRate;
      if (rate <= -0.999 || rate > 100) break;
    }

    if (converged && rate > -0.999 && rate < 100 && !isNaN(rate)) {
      return Math.round(rate * 10000) / 100;
    }
  }

  let low = -0.999;
  let high = 20.0;
  let npvLow = npv(low);
  let npvHigh = npv(high);

  if (isNaN(npvLow) || isNaN(npvHigh)) {
    low = -0.95;
    npvLow = npv(low);
  }

  if (!isNaN(npvLow) && !isNaN(npvHigh) && npvLow * npvHigh <= 0) {
    for (let i = 0; i < 120; i++) {
      const mid = (low + high) / 2;
      const npvMid = npv(mid);
      if (Math.abs(npvMid) < tolerance || (high - low) / 2 < tolerance) {
        return Math.round(mid * 10000) / 100;
      }
      if (npvLow * npvMid < 0) {
        high = mid;
        npvHigh = npvMid;
      } else {
        low = mid;
        npvLow = npvMid;
      }
    }
  }

  return null;
}

/**
 * Calculate Portfolio-wide XIRR from an array of stock holdings
 * @param {Array<any>} holdings
 * @param {Date} [asOfDate=getCalculationReferenceDate()]
 * @returns {number|null} Portfolio XIRR percentage
 */
export function calculatePortfolioXIRR(holdings = [], asOfDate = getCalculationReferenceDate()) {
  if (!holdings || holdings.length === 0) return null;

  const asOf = normalizeDateOnly(asOfDate);
  const cashflows = [];
  let totalCurrentVal = 0;
  let totalCost = 0;

  holdings.forEach(stock => {
    const qty = Number(stock.qty ?? stock.quantity) || 0;
    const avgCost = Number(stock.avgCost ?? stock.avgPurchasePrice) || 0;
    const rawCmp = stock.cmp !== undefined && stock.cmp !== null && stock.cmp !== '' 
      ? stock.cmp 
      : (stock.currentMarketPrice !== undefined && stock.currentMarketPrice !== null ? stock.currentMarketPrice : avgCost);
    const cmp = Number(rawCmp) || 0;
    const purchaseDate = stock.purchaseDate ?? stock.dateOfPurchase;

    if (qty > 0 && avgCost > 0) {
      const cost = qty * avgCost;
      const pDate = purchaseDate ? normalizeDateOnly(purchaseDate) : asOf;
      totalCost += cost;
      cashflows.push({
        amount: -cost,
        date: pDate
      });
    }

    if (qty > 0 && cmp >= 0) {
      totalCurrentVal += qty * cmp;
    }
  });

  if (cashflows.length === 0 || totalCost <= 0) return null;

  if (totalCurrentVal === 0 && totalCost > 0) {
    return -100.00;
  }

  cashflows.push({
    amount: totalCurrentVal,
    date: asOf
  });

  return calculateXIRR(cashflows);
}

/**
 * Calculate individual stock XIRR
 * @param {Object} stock
 * @param {Date} [asOfDate=getCalculationReferenceDate()]
 * @returns {number|null} Stock XIRR percentage
 */
export function calculateStockXIRR(stock, asOfDate = getCalculationReferenceDate()) {
  if (!stock) return null;
  const qty = Number(stock.qty ?? stock.quantity) || 0;
  const avgCost = Number(stock.avgCost ?? stock.avgPurchasePrice) || 0;
  const rawCmp = stock.cmp !== undefined && stock.cmp !== null && stock.cmp !== '' 
    ? stock.cmp 
    : (stock.currentMarketPrice !== undefined && stock.currentMarketPrice !== null ? stock.currentMarketPrice : avgCost);
  const cmp = Number(rawCmp) || 0;
  const purchaseDate = stock.purchaseDate ?? stock.dateOfPurchase;

  if (qty <= 0 || avgCost <= 0 || !purchaseDate) return null;

  const pDate = normalizeDateOnly(purchaseDate);
  const asOf = normalizeDateOnly(asOfDate);

  if (cmp === 0) {
    return -100.00;
  }

  const cashflows = [
    { amount: -(qty * avgCost), date: pDate },
    { amount: qty * cmp, date: asOf }
  ];

  return calculateXIRR(cashflows);
}

/**
 * Formats a CAGR value or calculation result into a clean Indian numeric string
 * @param {number|Object|null} cagrValOrResult
 * @param {boolean} [includeSign=false]
 * @param {string} [fallback='—']
 * @returns {string}
 */
export function formatCAGRDisplay(cagrValOrResult, includeSign = false, fallback = '—') {
  if (cagrValOrResult === null || cagrValOrResult === undefined) {
    return fallback;
  }

  let num;
  if (typeof cagrValOrResult === 'object') {
    if (cagrValOrResult.type === 'error') return fallback;
    if (cagrValOrResult.value !== undefined) {
      num = Number(cagrValOrResult.value);
    } else if (cagrValOrResult.cagr !== undefined && cagrValOrResult.cagr !== null) {
      num = Number(cagrValOrResult.cagr);
    } else {
      return fallback;
    }
  } else {
    num = Number(cagrValOrResult);
  }

  if (isNaN(num)) return fallback;
  if (num === 0) return '0.00%';
  if (num < 0) {
    return `−${Math.abs(num).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
  }
  const sign = includeSign ? '+' : '';
  return `${sign}${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

/**
 * Formats an XIRR value into a clean Indian numeric string
 * @param {number|null} xirrVal
 * @param {boolean} [includeSign=false]
 * @param {string} [fallback='—']
 * @returns {string}
 */
export function formatXIRRDisplay(xirrVal, includeSign = false, fallback = '—') {
  return formatCAGRDisplay(xirrVal, includeSign, fallback);
}

/**
 * Calculate multi-lot CAGR for a stock purchased across multiple tranches
 * @param {Array<{ quantity: number, purchasePrice: number, purchaseDate: string|Date }>} lots
 * @param {number} currentPrice
 * @param {Date} [asOfDate=getCalculationReferenceDate()]
 * @returns {number|null}
 */
export function calculateMultiLotCAGR(lots, currentPrice, asOfDate = getCalculationReferenceDate()) {
  if (!lots || lots.length === 0) return null;
  const cPrice = Number(currentPrice);
  if (isNaN(cPrice) || cPrice < 0) return null;

  const asOf = normalizeDateOnly(asOfDate);
  const cashflows = lots.map(lot => ({
    amount: -(Number(lot.quantity) * Number(lot.purchasePrice)),
    date: normalizeDateOnly(lot.purchaseDate)
  }));

  const totalQuantity = lots.reduce((sum, lot) => sum + Number(lot.quantity || 0), 0);
  if (totalQuantity <= 0) return null;

  cashflows.push({
    amount: totalQuantity * cPrice,
    date: asOf
  });

  return calculateXIRR(cashflows);
}

/**
 * Calculate Realized CAGR for closed positions
 * @param {number} purchasePrice
 * @param {number} sellPrice
 * @param {string|Date} purchaseDate
 * @param {string|Date} sellDate
 * @returns {number|null}
 */
export function calculateRealizedCAGR(purchasePrice, sellPrice, purchaseDate, sellDate) {
  const pPrice = Number(purchasePrice);
  const sPrice = Number(sellPrice);
  if (pPrice <= 0 || isNaN(sPrice) || sPrice < 0) return null;

  const pDate = normalizeDateOnly(purchaseDate);
  const sDate = normalizeDateOnly(sellDate);

  const msPerDay = 1000 * 60 * 60 * 24;
  const daysDiff = (sDate.getTime() - pDate.getTime()) / msPerDay;
  const yearsHeld = daysDiff / 365.25;

  if (yearsHeld <= 0) return null;
  if (sPrice === 0) return -100.00;

  const cagr = Math.pow(sPrice / pPrice, 1.0 / yearsHeld) - 1.0;
  return Math.round(cagr * 10000) / 100;
}

/**
 * RULE 1 — Define "Low Performing" Precisely, Not Just "Loss-Making"
 * Classifies a stock position by performance tier relative to a benchmark CAGR.
 * @param {Object} stock - Stock position
 * @param {Object} cagrResult - Result from calculateStockCAGR
 * @param {number} [benchmarkCAGR=12] - Long-term benchmark CAGR percentage (default: 12)
 * @returns {{ performanceTier: 'loss'|'underperforming'|'belowBenchmark'|'healthy', absoluteGainLoss: number, isLoss: boolean, invested: number, currentValue: number }}
 */
export function classifyStockPerformance(stock, cagrResult, benchmarkCAGR = 12) {
  const qty = Number(stock.qty ?? stock.quantity) || 0;
  const avgCost = Number(stock.avgCost ?? stock.avgPurchasePrice) || 0;
  const rawCmp = stock.cmp !== undefined && stock.cmp !== null && stock.cmp !== '' 
    ? stock.cmp 
    : (stock.currentMarketPrice !== undefined && stock.currentMarketPrice !== null ? stock.currentMarketPrice : avgCost);
  const cmp = Number(rawCmp) || 0;

  const invested = qty * avgCost;
  const currentValue = qty * cmp;
  const absoluteGainLoss = currentValue - invested;
  const isLoss = absoluteGainLoss < 0;

  let performanceTier = 'healthy';

  if (isLoss) {
    performanceTier = 'loss';
  } else if (cagrResult && cagrResult.type === 'cagr' && cagrResult.value < benchmarkCAGR * 0.5) {
    performanceTier = 'underperforming'; // profitable but CAGR is less than half the benchmark
  } else if (cagrResult && cagrResult.type === 'cagr' && cagrResult.value < benchmarkCAGR) {
    performanceTier = 'belowBenchmark';
  } else {
    performanceTier = 'healthy';
  }

  return {
    performanceTier,
    absoluteGainLoss,
    isLoss,
    invested,
    currentValue
  };
}

/**
 * RULE 2 — Loss Holdings Summary (Top of Section)
 * Dynamically computes aggregate loss metrics from live holdings.
 * @param {Array<Object>} holdings
 * @param {Date} [asOfDate=getCalculationReferenceDate()]
 * @param {number} [benchmarkCAGR=12]
 * @returns {{ lossHoldingsCount: number, totalLossDrag: number, capitalInLoss: number, capitalInLossPercent: number, avgDrawdownPercent: number, lossHoldings: Array<Object>, classified: Array<Object> }}
 */
export function calculateLossHoldingsSummary(holdings = [], asOfDate = getCalculationReferenceDate(), benchmarkCAGR = 12) {
  const classified = holdings.map(stock => {
    const qty = Number(stock.qty ?? stock.quantity) || 0;
    const avgCost = Number(stock.avgCost ?? stock.avgPurchasePrice) || 0;
    const rawCmp = stock.cmp !== undefined && stock.cmp !== null && stock.cmp !== '' 
      ? stock.cmp 
      : (stock.currentMarketPrice !== undefined && stock.currentMarketPrice !== null ? stock.currentMarketPrice : avgCost);
    const cmp = Number(rawCmp) || 0;
    const purchaseDate = stock.purchaseDate ?? stock.dateOfPurchase;

    const cagrResult = calculateStockCAGR(avgCost, cmp, purchaseDate, asOfDate);
    const classification = classifyStockPerformance(stock, cagrResult, benchmarkCAGR);
    return { stock, cagrResult, ...classification };
  });

  const lossHoldings = classified
    .filter(c => c.isLoss)
    .sort((a, b) => (a.absoluteGainLoss ?? 0) - (b.absoluteGainLoss ?? 0));
  const totalInvested = classified.reduce((sum, c) => sum + c.invested, 0);
  const capitalInLoss = lossHoldings.reduce((sum, c) => sum + c.invested, 0);
  const totalLossDrag = lossHoldings.reduce((sum, c) => sum + c.absoluteGainLoss, 0); // negative or 0

  const avgDrawdown = lossHoldings.length > 0
    ? lossHoldings.reduce((sum, c) => sum + (c.invested > 0 ? (c.absoluteGainLoss / c.invested) * 100 : 0), 0) / lossHoldings.length
    : 0;

  return {
    lossHoldingsCount: lossHoldings.length,
    totalLossDrag: Math.round(totalLossDrag),
    capitalInLoss: Math.round(capitalInLoss),
    capitalInLossPercent: totalInvested > 0 ? Math.round((capitalInLoss / totalInvested) * 10000) / 100 : 0,
    avgDrawdownPercent: Math.round(avgDrawdown * 100) / 100,
    lossHoldings,
    classified
  };
}

/**
 * Builds a single standardized watchlist entry for display.
 * @param {Object} classifiedItem
 * @param {'loss'|'lowCagr'} mode
 * @param {Date} [asOfDate=getCalculationReferenceDate()]
 * @returns {Object}
 */
export function buildWatchlistEntry(classifiedItem, mode, asOfDate = getCalculationReferenceDate()) {
  const { stock, cagrResult } = classifiedItem;
  const purchaseDate = stock.purchaseDate ?? stock.dateOfPurchase;
  const yearsHeld = calculateYearsHeld(purchaseDate, asOfDate);
  const symbol = stock.symbol ?? stock.tickerSymbol ?? 'STOCK';
  const companyName = stock.companyName ?? stock.name ?? symbol;

  if (mode === 'loss') {
    const lossPercent = classifiedItem.invested > 0 
      ? (classifiedItem.absoluteGainLoss / classifiedItem.invested) * 100 
      : 0;
    return {
      id: stock.id || symbol,
      symbol,
      companyName,
      yearsHeld,
      yearsHeldLabel: `${yearsHeld.toFixed(2)} yrs held`,
      metricLabel: `${lossPercent.toFixed(2)}% loss`,
      metricValue: lossPercent,
      absoluteGainLoss: classifiedItem.absoluteGainLoss,
      invested: classifiedItem.invested,
      currentValue: classifiedItem.currentValue,
      avgCost: Number(stock.avgCost ?? stock.avgPurchasePrice) || 0,
      cmp: Number(stock.cmp ?? stock.currentMarketPrice ?? stock.avgCost) || 0,
      isNegative: true,
      mode: 'loss'
    };
  }

  // mode === 'lowCagr'
  return {
    id: stock.id || symbol,
    symbol,
    companyName,
    yearsHeld,
    yearsHeldLabel: `${yearsHeld.toFixed(2)} yrs held`,
    metricLabel: `+${cagrResult.value.toFixed(2)}% CAGR`,
    metricValue: cagrResult.value,
    absoluteGainLoss: classifiedItem.absoluteGainLoss,
    invested: classifiedItem.invested,
    currentValue: classifiedItem.currentValue,
    avgCost: Number(stock.avgCost ?? stock.avgPurchasePrice) || 0,
    cmp: Number(stock.cmp ?? stock.currentMarketPrice ?? stock.avgCost) || 0,
    isNegative: cagrResult.isNegative || cagrResult.value < 0,
    mode: 'lowCagr'
  };
}

/**
 * RULE 5 & 6 — Watchlist Must Correctly Adapt to Whatever State the Portfolio Is In
 * Automatically switches between loss-making holdings (worst-first) and lowest-CAGR eligible holdings.
 * @param {Array<Object>} classified
 * @param {Object} summary
 * @param {Date} [asOfDate=getCalculationReferenceDate()]
 * @returns {Array<Object>|{ empty: boolean, reason: string }}
 */
export function buildWatchlist(classified = [], summary, asOfDate = getCalculationReferenceDate()) {
  const lossCount = summary ? summary.lossHoldingsCount : classified.filter(c => c.isLoss).length;

  if (lossCount > 0) {
    // Primary mode: show actual loss-making holdings, worst first
    return classified
      .filter(c => c.isLoss)
      .sort((a, b) => a.absoluteGainLoss - b.absoluteGainLoss) // most negative first
      .slice(0, 5)
      .map(c => buildWatchlistEntry(c, 'loss', asOfDate));
  }

  // Fallback mode: no losses exist, show lowest-CAGR eligible holdings for monitoring
  const eligibleForCAGR = classified.filter(c => {
    return c.cagrResult && c.cagrResult.type === 'cagr';
  });

  if (eligibleForCAGR.length === 0) {
    return { empty: true, reason: 'No holdings have a long enough history to calculate CAGR yet.' };
  }

  return eligibleForCAGR
    .sort((a, b) => a.cagrResult.value - b.cagrResult.value) // lowest CAGR first
    .slice(0, 5)
    .map(c => buildWatchlistEntry(c, 'lowCagr', asOfDate));
}

export default {
  getCalculationReferenceDate,
  normalizeDateOnly,
  calculateYearsHeld,
  calculateStockCAGR,
  calculatePortfolioCAGR,
  calculateXIRR,
  calculatePortfolioXIRR,
  calculateStockXIRR,
  calculateMultiLotCAGR,
  calculateRealizedCAGR,
  classifyStockPerformance,
  calculateLossHoldingsSummary,
  buildWatchlistEntry,
  buildWatchlist,
  formatCAGRDisplay,
  formatXIRRDisplay,
  getSector,
  isValidSector,
  buildSectorAllocation,
  generateConcentrationAlert,
  VALID_SECTORS,
  MARKET_CAP_LABELS,
  SECTOR_MAP
};
