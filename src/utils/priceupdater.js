// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Price Update Utilities
// Fetch current market prices for stocks and mutual funds
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Fetch stock price from Yahoo Finance
 * Uses CORS proxy to avoid browser restrictions
 * @param {string} symbol - Stock symbol (e.g., "RELIANCE.NS", "TCS.BO")
 * @returns {Object} { success, data: { symbol, name, price, currency } }
 */
export const fetchStockPrice = async (symbol) => {
  try {
    // Clean symbol - ensure it has exchange suffix
    let cleanSymbol = symbol.trim().toUpperCase();
    
    // Auto-add .NS (NSE) if no suffix
    if (!cleanSymbol.includes('.')) {
      cleanSymbol = `${cleanSymbol}.NS`;
    }
    
    // Yahoo Finance API URL
    const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${cleanSymbol}`;
    
    // Use CORS proxy - choose one that works:
    // Option 1: allorigins.win (free, reliable)
    //const corsProxy = 'https://api.allorigins.win/raw?url=';
    const corsProxy = 'https://corsproxy.io/?';
    const url = corsProxy + encodeURIComponent(yahooUrl);
    
    // Option 2: If above doesn't work, try corsproxy.io
    // const corsProxy = 'https://corsproxy.io/?';
    // const url = corsProxy + encodeURIComponent(yahooUrl);
    
    const response = await fetch(url);
    if (!response.ok) throw new Error('Failed to fetch');
    
    const json = await response.json();
    
    if (!json.chart?.result?.[0]) {
      throw new Error('No data found');
    }
    
    const result = json.chart.result[0];
    const meta = result.meta;
    
    // Get price - try regularMarketPrice first, then fallback to close prices
    let latestPrice = meta.regularMarketPrice;
    
    if (!latestPrice || latestPrice === 0) {
      // Fallback to latest close price
      const quote = result.indicators?.quote?.[0];
      if (quote?.close) {
        const prices = quote.close.filter(p => p !== null);
        latestPrice = prices[prices.length - 1];
      }
    }
    
    if (!latestPrice || latestPrice === 0) {
      throw new Error('No price data available');
    }
    
    return {
      success: true,
      data: {
        symbol: meta.symbol,
        name: meta.longName || meta.shortName || symbol,
        price: latestPrice,
        currency: meta.currency || 'INR',
        exchange: meta.exchangeName || 'NSE'
      }
    };
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Fetch mutual fund NAV from MF API India
 * @param {string} schemeCode - Mutual fund scheme code
 * @returns {Object} { success, data: { schemeCode, schemeName, nav } }
 */
export const fetchMutualFundNAV = async (schemeCode) => {
  try {
    const url = `https://api.mfapi.in/mf/${schemeCode}`;
    
    const response = await fetch(url);
    if (!response.ok) throw new Error('Failed to fetch');
    
    const json = await response.json();
    
    if (!json.meta || !json.data || json.data.length === 0) {
      throw new Error('No data found');
    }
    
    const latestNav = json.data[0].nav;
    const schemeName = json.meta.scheme_name;
    
    return {
      success: true,
      data: {
        schemeCode: json.meta.scheme_code,
        schemeName: schemeName,
        nav: parseFloat(latestNav)
      }
    };
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Search for mutual fund scheme code by name
 * @param {string} schemeName - Partial or full scheme name
 * @returns {Array} List of matching schemes
 */
export const searchMutualFund = async (schemeName) => {
  try {
    const url = 'https://api.mfapi.in/mf/search?q=' + encodeURIComponent(schemeName);
    
    const response = await fetch(url);
    if (!response.ok) throw new Error('Failed to fetch');
    
    const json = await response.json();
    
    return json.map(item => ({
      schemeCode: item.schemeCode,
      schemeName: item.schemeName
    }));
  } catch (error) {
    console.error('MF search error:', error);
    return [];
  }
};

/**
 * Delay utility for rate limiting
 */
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Batch update stock prices with rate limiting
 * @param {Array} stocks - Array of stock records
 * @param {Function} onProgress - Progress callback (current, total, result)
 * @returns {Object} { updated: [], failed: [] }
 */
export const batchUpdateStockPrices = async (stocks, onProgress) => {
  const updated = [];
  const failed = [];
  
  for (let i = 0; i < stocks.length; i++) {
    const stock = stocks[i];
    
    // Fetch price
    const result = await fetchStockPrice(stock.symbol || stock.isin);
    
    if (result.success) {
      // Update record
      const updatedStock = {
        ...stock,
        symbol: result.data.symbol.replace('.NS', '').replace('.BO', ''), // Clean symbol
        companyName: result.data.name,
        cmp: result.data.price,
      };
      updated.push(updatedStock);
      
      if (onProgress) {
        onProgress(i + 1, stocks.length, {
          symbol: stock.symbol,
          status: 'success',
          price: result.data.price
        });
      }
    } else {
      failed.push({
        ...stock,
        error: result.error
      });
      
      if (onProgress) {
        onProgress(i + 1, stocks.length, {
          symbol: stock.symbol,
          status: 'failed',
          error: result.error
        });
      }
    }
    
    // Rate limiting - wait 500ms between requests
    if (i < stocks.length - 1) {
      await delay(500);
    }
  }
  
  return { updated, failed };
};

/**
 * Batch update mutual fund NAVs with rate limiting
 * @param {Array} funds - Array of MF records
 * @param {Function} onProgress - Progress callback
 * @returns {Object} { updated: [], failed: [] }
 */
export const batchUpdateMutualFundNAVs = async (funds, onProgress) => {
  const updated = [];
  const failed = [];
  
  for (let i = 0; i < funds.length; i++) {
    const fund = funds[i];
    
    // Fetch NAV using scheme code
    const result = await fetchMutualFundNAV(fund.schemeCode);
    
    if (result.success) {
      // Calculate new market value
      const units = Number(fund.units) || 0;
      const newNav = result.data.nav;
      const newMarketValue = units * newNav;
      
      const updatedFund = {
        ...fund,
        schemeName: result.data.schemeName,
        nav: newNav,
        marketValue: newMarketValue,
      };
      updated.push(updatedFund);
      
      if (onProgress) {
        onProgress(i + 1, funds.length, {
          scheme: fund.schemeName,
          status: 'success',
          nav: newNav
        });
      }
    } else {
      failed.push({
        ...fund,
        error: result.error
      });
      
      if (onProgress) {
        onProgress(i + 1, funds.length, {
          scheme: fund.schemeName,
          status: 'failed',
          error: result.error
        });
      }
    }
    
    // Rate limiting
    if (i < funds.length - 1) {
      await delay(500);
    }
  }
  
  return { updated, failed };
};

export const searchYahooFinanceMutualFunds = async (query) => {
  try {
    if (!query || query.trim().length < 2) return [];
    const yahooUrl = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=10&newsCount=0`;
    const corsProxy = "https://corsproxy.io/?";
    const url = corsProxy + encodeURIComponent(yahooUrl);
    const response = await fetch(url);
    if (!response.ok) throw new Error("Search failed");
    const json = await response.json();
    return json.quotes
      ? json.quotes
          .filter(
            (q) =>
              q.quoteType === "MUTUALFUND" ||
              q.quoteType === "ETF" ||
              (q.industry && q.industry.includes("Mutual Fund")) ||
              q.symbol.includes(".BO") ||
              q.symbol.includes(".NS")
          )
          .map((q) => ({
            symbol: q.symbol,
            name: q.longname || q.shortname || q.symbol,
            exchange: q.exchange,
            typeDisp: q.typeDisp || "Mutual Fund",
          }))
      : [];
  } catch (error) {
    console.error("Yahoo Finance search error:", error);
    return [];
  }
};

export const searchYahooFinanceStocks = async (query) => {
  try {
    if (!query || query.trim().length < 2) return [];
    const yahooUrl = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=10&newsCount=0`;
    const corsProxy = "https://corsproxy.io/?";
    const url = corsProxy + encodeURIComponent(yahooUrl);
    const response = await fetch(url);
    if (!response.ok) throw new Error("Search failed");
    const json = await response.json();
    return json.quotes
      ? json.quotes
          .filter(
            (q) =>
              q.quoteType === "EQUITY" ||
              q.typeDisp === "Equity" ||
              q.symbol.includes(".NS") ||
              q.symbol.includes(".BO")
          )
          .map((q) => ({
            symbol: q.symbol,
            name: q.longname || q.shortname || q.symbol,
            exchange: q.exchange,
            typeDisp: q.typeDisp || "Equity",
          }))
      : [];
  } catch (error) {
    console.error("Yahoo Finance stock search error:", error);
    return [];
  }
};

export const fetchStockHistory = async (symbol, exchange = "", range = "1y", interval = "1mo") => {
  try {
    let cleanSymbol = symbol.trim().toUpperCase();
    if (!cleanSymbol.includes(".") && !cleanSymbol.startsWith("^")) {
      const ex = (exchange || "").toUpperCase();
      if (ex === "NSE" || ex === "NSI" || (!exchange && !["NASDAQ", "NYSE", "LSE"].includes(ex))) {
        cleanSymbol = `${cleanSymbol}.NS`;
      } else if (ex === "BSE") {
        cleanSymbol = `${cleanSymbol}.BO`;
      } else if (ex === "LSE") {
        cleanSymbol = `${cleanSymbol}.L`;
      }
    }
    const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${cleanSymbol}?range=${range}&interval=${interval}`;
    const corsProxy = "https://corsproxy.io/?";
    const url = corsProxy + encodeURIComponent(yahooUrl);
    const response = await fetch(url);
    if (!response.ok) throw new Error("Failed to fetch history");
    const json = await response.json();
    const result = json.chart?.result?.[0];
    if (!result) throw new Error("No history data found");
    const timestamps = result.timestamp || [];
    const closes = result.indicators?.quote?.[0]?.close || [];
    return {
      success: true,
      data: timestamps
        .map((ts, idx) => ({
          date: new Date(ts * 1000).toISOString().split("T")[0],
          price: closes[idx] || null,
        }))
        .filter((item) => item.price !== null),
    };
  } catch (error) {
    console.error("History fetch error:", symbol, error);
    return {
      success: false,
      error: error.message,
    };
  }
};

export const fetchLiveHomeLoanRates = async () => {
  const fallback = {
    hdfcbank: { bankName: "HDFC Bank", rate: 7.2 },
    statebankofindia: { bankName: "State Bank of India", rate: 7.25 },
    icicibank: { bankName: "ICICI Bank", rate: 7.5 },
    axisbank: { bankName: "Axis Bank", rate: 8.0 },
    lichousingfinance: { bankName: "LIC Housing Finance", rate: 7.15 },
    hsbc: { bankName: "HSBC India", rate: 7.45 },
    federalbank: { bankName: "Federal Bank", rate: 7.3 },
    pnbhousingfinance: { bankName: "PNB Housing Finance", rate: 7.5 },
    bankofindia: { bankName: "Bank of India", rate: 7.1 },
    canarabank: { bankName: "Canara Bank", rate: 7.15 },
    tatacapitalhousingfinance: { bankName: "Tata Capital", rate: 7.75 },
    bajajhousingfinance: { bankName: "Bajaj Housing Finance", rate: 7.25 }
  };
  try {
    let rates = null;
    if (typeof window !== "undefined" && window.electronAPI && typeof window.electronAPI.fetchLiveRates === "function") {
      try {
        const res = await window.electronAPI.fetchLiveRates();
        if (res && res.success && res.rates && Object.keys(res.rates).length > 0) {
          rates = res.rates;
        }
      } catch (err) {
        console.error("Failed to invoke fetchLiveRates via Electron IPC:", err);
      }
    }
    if (!rates) {
      const paisaBazaarUrl = "https://www.paisabazaar.com/home-loan/interest-rates/";
      const corsProxy = "https://corsproxy.io/?";
      const url = corsProxy + encodeURIComponent(paisaBazaarUrl);
      const response = await fetch(url);
      if (!response.ok) throw new Error("Failed to fetch home loan rates via proxy");
      const html = await response.text();
      rates = {};
      const regex = /<tr[^>]*>\s*<td[^>]*>(?:<a href="[^"]*">)?([^<]+?)(?:<\/a>)?<\/td>\s*<td[^>]*>(?:<span[^>]*>)?([\d.]+)\s*%/gi;
      let match;
      while ((match = regex.exec(html)) !== null) {
        const bankName = match[1].trim();
        const rate = parseFloat(match[2]);
        if (bankName && !isNaN(rate)) {
          const key = bankName.toLowerCase().replace(/[^a-z0-9]/g, "");
          rates[key] = { bankName, rate };
        }
      }
    }
    Object.keys(fallback).forEach((key) => {
      if (!rates[key]) rates[key] = fallback[key];
    });
    return {
      success: true,
      rates,
    };
  } catch (error) {
    console.error("Error fetching live rates (using fallback defaults):", error);
    return {
      success: false,
      error: error.message,
      rates: { ...fallback },
    };
  }
};

