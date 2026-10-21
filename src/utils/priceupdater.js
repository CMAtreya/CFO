// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Price Update Utilities
// Real-time and Daily Market Price Synchronizer for NSE/BSE Stocks & Mutual Funds
// ═══════════════════════════════════════════════════════════════════════════════

import { ICICI_TO_NSE_MAP, ISIN_TO_STOCK_MAP, guessStockFromRow, searchNSEEquityOnline } from './stockTickerResolver';

/**
 * Checks if the Indian Stock Market (NSE/BSE) is currently live.
 * Regular trading hours: Monday - Friday, 09:15 AM to 03:30 PM IST (UTC+5:30)
 * Pre-market: 09:00 AM - 09:15 AM IST
 * Post-market / Closed: After 03:30 PM IST, Weekends & Market Holidays
 */
export const isNSEMarketLive = () => {
  const now = new Date();
  // Compute exact IST time (UTC + 5:30)
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const ist = new Date(utc + (3600000 * 5.5));

  const day = ist.getDay(); // 0 = Sunday, 6 = Saturday
  const hours = ist.getHours();
  const minutes = ist.getMinutes();
  const totalMinutes = hours * 60 + minutes;

  const istTimeString = ist.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  const istDateString = ist.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  if (day === 0 || day === 6) {
    return {
      isLive: false,
      status: 'CLOSED',
      label: 'Market Closed (Weekend)',
      subtext: 'Showing latest official NSE closing prices',
      istTime: istTimeString,
      istDate: istDateString
    };
  }

  const preMarketStart = 9 * 60; // 09:00
  const marketOpen = 9 * 60 + 15; // 09:15
  const marketClose = 15 * 60 + 30; // 15:30

  if (totalMinutes >= marketOpen && totalMinutes <= marketClose) {
    return {
      isLive: true,
      status: 'LIVE',
      label: 'NSE LIVE',
      subtext: 'Real-time prices streaming (09:15 AM – 03:30 PM IST)',
      istTime: istTimeString,
      istDate: istDateString
    };
  } else if (totalMinutes >= preMarketStart && totalMinutes < marketOpen) {
    return {
      isLive: false,
      status: 'PRE_MARKET',
      label: 'Pre-Market Session',
      subtext: 'Pre-market discovery (09:00 AM – 09:15 AM IST)',
      istTime: istTimeString,
      istDate: istDateString
    };
  } else if (totalMinutes > marketClose) {
    return {
      isLive: false,
      status: 'POST_MARKET',
      label: 'Market Closed (Post-Market)',
      subtext: 'Showing official NSE closing prices for today',
      istTime: istTimeString,
      istDate: istDateString
    };
  } else {
    return {
      isLive: false,
      status: 'PRE_OPEN',
      label: 'Market Closed',
      subtext: 'Market opens at 09:15 AM IST',
      istTime: istTimeString,
      istDate: istDateString
    };
  }
};

/**
 * Check if the browser or runtime has active internet connectivity
 */
export const isDeviceOnline = () => {
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
    return navigator.onLine;
  }
  return true;
};

/**
 * Subscribe to online/offline network changes
 */
export const subscribeToNetworkChanges = (onOnline, onOffline) => {
  if (typeof window === 'undefined') return () => {};
  
  const handleOnline = () => onOnline && onOnline();
  const handleOffline = () => onOffline && onOffline();

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
};

/**
 * Internal fetch wrapper with AbortController timeout
 */
const fetchWithTimeout = async (url, options = {}, timeoutMs = 7000) => {
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' && !navigator.onLine) {
    throw new Error('Device is offline');
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const fetchOptions = controller ? { ...options, signal: controller.signal } : options;
    const res = await fetch(url, fetchOptions);
    if (timeoutId) clearTimeout(timeoutId);
    return res;
  } catch (err) {
    if (timeoutId) clearTimeout(timeoutId);
    throw err;
  }
};

/**
 * Robust network fetch supporting Electron IPC and CORS proxies with fallbacks
 */
const fetchText = async (url, options = {}) => {
  if (!isDeviceOnline()) {
    throw new Error('Device is offline. Please check your internet connection.');
  }

  // 1. Electron IPC Check
  if (typeof window !== 'undefined') {
    const api = window.api || window.electronAPI;
    if (api && typeof api.fetchUrl === 'function') {
      try {
        const res = await api.fetchUrl(url, options);
        if (res && res.success && res.text) {
          return res.text;
        }
      } catch (err) {
        console.warn('IPC fetchUrl fallback to browser fetch:', err);
      }
    }
  }

  const defaultHeaders = {
    'Accept': 'application/json, text/plain, */*'
  };
  const mergedOptions = {
    ...options,
    headers: {
      ...defaultHeaders,
      ...(options.headers || {})
    }
  };

  // 2. Try direct fetch first (works directly for MFAPI and native desktop/node)
  try {
    const directResponse = await fetchWithTimeout(url, mergedOptions, 5000);
    if (directResponse.ok) {
      return await directResponse.text();
    }
  } catch (e) {
    // Direct fetch failed or blocked by CORS in browser, proceed to multi-proxy redundancy
  }

  // 3. Browser Fallback with multi-proxy redundancy
  const proxies = [
    (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
    (u) => `https://corsproxy.io/?${encodeURIComponent(u)}`
  ];

  for (const proxyFn of proxies) {
    try {
      const proxiedUrl = proxyFn(url);
      const response = await fetchWithTimeout(proxiedUrl, options, 6000);
      if (response.ok) {
        return await response.text();
      }
    } catch (err) {
      // Continue to next proxy
    }
  }

  throw new Error(`Unable to fetch market data from ${url}`);
};

const fetchJson = async (url, options = {}) => {
  const text = await fetchText(url, options);
  return JSON.parse(text);
};

/**
 * Fetch stock price and day change from Yahoo Finance / NSE
 * @param {string} symbol - Stock symbol (e.g., "RELIANCE", "TCS", "AAPL")
 * @param {string} exchange - Exchange name (e.g., "NSE", "BSE", "NASDAQ", "NYSE")
 * @returns {Object} { success, data: { symbol, name, price, previousClose, dayChange, dayChangePercent, ... } }
 */
export const fetchStockPrice = async (symbol, exchange = "NSE") => {
  if (!symbol || !String(symbol).trim()) {
    return { success: false, error: 'Symbol is required' };
  }

  // Pre-translate known ICICI Direct broker codes or ISINs
  let rawClean = String(symbol).trim().toUpperCase();
  if (ICICI_TO_NSE_MAP[rawClean]) {
    symbol = ICICI_TO_NSE_MAP[rawClean];
  } else if (ISIN_TO_STOCK_MAP[rawClean]) {
    symbol = ISIN_TO_STOCK_MAP[rawClean].symbol;
  }

  // 1. Electron IPC Handler (Bypasses CORS & proxy restrictions in Desktop .exe)
  if (typeof window !== 'undefined') {
    const api = window.api || window.electronAPI;
    if (api && api.stocks && typeof api.stocks.fetchPrice === 'function') {
      try {
        const res = await api.stocks.fetchPrice({ symbol, exchange });
        if (res && res.success) {
          return res;
        }
      } catch (ipcErr) {
        console.warn('Electron stocks:fetchPrice IPC fallback:', ipcErr);
      }
    }
  }

  // 2. Browser Fallback
  try {
    let cleanSymbol = String(symbol).trim().toUpperCase();
    const ex = String(exchange || 'NSE').trim().toUpperCase();

    // Auto-resolve exchange suffix if not already present
    if (!cleanSymbol.includes('.') && !cleanSymbol.includes('=') && !cleanSymbol.startsWith('^')) {
      if (ex === 'BSE' || ex === 'BOM') {
        cleanSymbol = `${cleanSymbol}.BO`;
      } else if (ex === 'NASDAQ' || ex === 'NYSE' || ex === 'NYQ' || ex === 'NMS') {
        cleanSymbol = cleanSymbol;
      } else if (ex === 'LSE' || ex === 'LON') {
        cleanSymbol = `${cleanSymbol}.L`;
      } else {
        // Default to NSE (.NS) for Indian equities
        cleanSymbol = `${cleanSymbol}.NS`;
      }
    }

    // Yahoo Finance Chart API endpoint (provides real-time CMP, previous close, highs, lows)
    let json = null;
    const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cleanSymbol)}?interval=1d&range=1d`;
    try {
      json = await fetchJson(yahooUrl);
    } catch (chartErr) {
      // If direct query failed, try online resolution fallback
      const resolved = await searchNSEEquityOnline(cleanSymbol.replace('.NS', '').replace('.BO', ''));
      if (resolved && resolved.symbol) {
        const retrySuffix = resolved.exchange === 'BSE' ? '.BO' : '.NS';
        cleanSymbol = `${resolved.symbol}${retrySuffix}`;
        const retryUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cleanSymbol)}?interval=1d&range=1d`;
        json = await fetchJson(retryUrl);
      } else {
        throw chartErr;
      }
    }

    if (!json?.chart?.result?.[0]) {
      throw new Error(`No quote data found for ${cleanSymbol}`);
    }

    const result = json.chart.result[0];
    const meta = result.meta || {};

    // Get price - try regularMarketPrice first, then fallback to close prices
    let latestPrice = meta.regularMarketPrice;
    if (!latestPrice || latestPrice === 0) {
      const quote = result.indicators?.quote?.[0];
      if (quote?.close) {
        const validPrices = quote.close.filter(p => p !== null && p !== undefined);
        if (validPrices.length > 0) {
          latestPrice = validPrices[validPrices.length - 1];
        }
      }
    }

    if (!latestPrice || latestPrice === 0) {
      latestPrice = meta.chartPreviousClose || meta.previousClose;
    }

    if (!latestPrice || latestPrice === 0) {
      throw new Error(`No price data available for ${cleanSymbol}`);
    }

    const prevClose = Number(meta.chartPreviousClose ?? meta.previousClose ?? latestPrice);
    const dayChange = Math.round((latestPrice - prevClose) * 100) / 100;
    const dayChangePercent = prevClose > 0 ? Math.round(((latestPrice - prevClose) / prevClose) * 10000) / 100 : 0;

    return {
      success: true,
      data: {
        symbol: meta.symbol || cleanSymbol,
        cleanSymbol: (meta.symbol || cleanSymbol).replace('.NS', '').replace('.BO', ''),
        name: meta.longName || meta.shortName || symbol,
        price: Number(latestPrice),
        previousClose: prevClose,
        dayChange,
        dayChangePercent,
        dayHigh: Number(meta.regularMarketDayHigh || meta.dayHigh || latestPrice),
        dayLow: Number(meta.regularMarketDayLow || meta.dayLow || latestPrice),
        currency: meta.currency || (cleanSymbol.endsWith('.NS') || cleanSymbol.endsWith('.BO') ? 'INR' : 'USD'),
        exchange: meta.exchangeName || ex || 'NSE',
        marketState: meta.marketState || 'REGULAR',
        lastUpdated: new Date(meta.regularMarketTime ? meta.regularMarketTime * 1000 : Date.now()).toISOString()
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
 * Fetch Live Major Market Indices (Nifty 50, Sensex, Nifty Bank, Nifty IT)
 */
export const fetchNSEIndices = async () => {
  if (typeof window !== 'undefined') {
    const api = window.api || window.electronAPI;
    if (api && api.stocks && typeof api.stocks.fetchIndices === 'function') {
      try {
        const res = await api.stocks.fetchIndices();
        if (Array.isArray(res) && res.length > 0) {
          return res;
        }
      } catch (err) {
        console.warn('Electron stocks:fetchIndices IPC fallback:', err);
      }
    }
  }

  const indexConfigs = [
    { name: "Nifty 50", ticker: "^NSEI", defaultPrice: 24800 },
    { name: "Sensex", ticker: "^BSESN", defaultPrice: 81500 },
    { name: "Nifty Bank", ticker: "^NSEBANK", defaultPrice: 51200 },
    { name: "Nifty IT", ticker: "^CNXIT", defaultPrice: 41800 }
  ];

  const results = await Promise.all(
    indexConfigs.map(async (idx) => {
      try {
        const res = await fetchStockPrice(idx.ticker);
        if (res.success && res.data && res.data.price > 0) {
          return {
            name: idx.name,
            ticker: idx.ticker,
            price: res.data.price,
            change: res.data.dayChangePercent || 0,
            dayChange: res.data.dayChange || 0,
            previousClose: res.data.previousClose || res.data.price
          };
        }
      } catch (err) {
        // Fallback
      }
      return {
        name: idx.name,
        ticker: idx.ticker,
        price: idx.defaultPrice,
        change: 0,
        dayChange: 0,
        previousClose: idx.defaultPrice
      };
    })
  );

  return results;
};

/**
 * Search for mutual fund scheme code by name
 * @param {string} schemeName - Partial or full scheme name
 * @returns {Array} List of matching schemes
 */
export const searchMutualFund = async (schemeName) => {
  if (!schemeName || schemeName.trim().length < 2) return [];

  if (typeof window !== 'undefined') {
    const api = window.api || window.electronAPI;
    if (api && api.mf && typeof api.mf.search === 'function') {
      try {
        const res = await api.mf.search({ query: schemeName });
        if (Array.isArray(res) && res.length > 0) {
          return res;
        }
      } catch (err) {
        console.warn('Electron mf:search IPC fallback:', err);
      }
    }
  }

  try {
    const url = 'https://api.mfapi.in/mf/search?q=' + encodeURIComponent(schemeName);
    const json = await fetchJson(url);
    return Array.isArray(json) ? json.map(item => ({
      schemeCode: item.schemeCode,
      schemeName: item.schemeName
    })) : [];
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
 * Batch update stock prices with concurrency & rate limiting
 * @param {Array} stocks - Array of stock records
 * @param {Function} onProgress - Progress callback (current, total, result)
 * @returns {Object} { updated: [], failed: [], stats: { total, successCount, failedCount } }
 */
export const batchUpdateStockPrices = async (stocks, onProgress) => {
  const updated = [];
  const failed = [];
  
  if (!Array.isArray(stocks) || stocks.length === 0) {
    return { updated: [], failed: [], stats: { total: 0, successCount: 0, failedCount: 0 } };
  }

  for (let i = 0; i < stocks.length; i++) {
    const stock = stocks[i];
    const sym = stock.symbol || stock.isin || '';
    const ex = stock.exchange || 'NSE';
    
    // Fetch real-time price from NSE / exchange
    const result = await fetchStockPrice(sym, ex);
    
    if (result.success && result.data && result.data.price > 0) {
      // Update record with live market price and today's day change
      const resolvedSymbol = result.data.cleanSymbol || stock.symbol;
      const updatedStock = {
        ...stock,
        symbol: resolvedSymbol,
        companyName: stock.companyName && !stock.companyName.startsWith('STOCK_') ? stock.companyName : (result.data.name || resolvedSymbol),
        cmp: Number(result.data.price),
        previousClose: result.data.previousClose ? Number(result.data.previousClose) : stock.previousClose,
        dayChange: result.data.dayChange !== undefined ? Number(result.data.dayChange) : stock.dayChange,
        dayChangePercent: result.data.dayChangePercent !== undefined ? Number(result.data.dayChangePercent) : stock.dayChangePercent,
        dayHigh: result.data.dayHigh ? Number(result.data.dayHigh) : stock.dayHigh,
        dayLow: result.data.dayLow ? Number(result.data.dayLow) : stock.dayLow,
        lastPriceUpdated: new Date().toISOString()
      };
      updated.push(updatedStock);
      
      if (onProgress) {
        onProgress(i + 1, stocks.length, {
          symbol: updatedStock.symbol,
          status: 'success',
          price: result.data.price,
          dayChangePercent: result.data.dayChangePercent
        });
      }
    } else {
      // Auto-recovery: If failed, attempt to guess the stock using other record fields
      const guessed = guessStockFromRow(stock);
      let recovered = null;

      if (guessed && guessed.symbol && guessed.symbol !== sym) {
        try {
          const retryResult = await fetchStockPrice(guessed.symbol, guessed.exchange || ex);
          if (retryResult.success && retryResult.data && retryResult.data.price > 0) {
            recovered = {
              ...stock,
              symbol: retryResult.data.cleanSymbol || guessed.symbol,
              companyName: stock.companyName || retryResult.data.name || guessed.companyName,
              exchange: guessed.exchange || ex,
              cmp: Number(retryResult.data.price),
              previousClose: retryResult.data.previousClose ? Number(retryResult.data.previousClose) : stock.previousClose,
              dayChange: retryResult.data.dayChange !== undefined ? Number(retryResult.data.dayChange) : stock.dayChange,
              dayChangePercent: retryResult.data.dayChangePercent !== undefined ? Number(retryResult.data.dayChangePercent) : stock.dayChangePercent,
              dayHigh: retryResult.data.dayHigh ? Number(retryResult.data.dayHigh) : stock.dayHigh,
              dayLow: retryResult.data.dayLow ? Number(retryResult.data.dayLow) : stock.dayLow,
              lastPriceUpdated: new Date().toISOString()
            };
            updated.push(recovered);
            if (onProgress) {
              onProgress(i + 1, stocks.length, {
                symbol: recovered.symbol,
                status: 'success',
                price: retryResult.data.price,
                dayChangePercent: retryResult.data.dayChangePercent
              });
            }
          }
        } catch {}
      }

      if (!recovered) {
        // Keep existing stock record if update failed
        failed.push({
          ...stock,
          error: result.error || 'Failed to fetch live price'
        });
        
        if (onProgress) {
          onProgress(i + 1, stocks.length, {
            symbol: stock.symbol,
            status: 'failed',
            error: result.error
          });
        }
      }
    }
    
    // Smooth delay between API calls
    if (i < stocks.length - 1) {
      await delay(100);
    }
  }
  
  return { 
    updated, 
    failed, 
    stats: {
      total: stocks.length,
      successCount: updated.length,
      failedCount: failed.length
    }
  };
};

/**
 * Fetch mutual fund NAV from MF API India or Yahoo Finance
 * @param {string} schemeIdentifier - Mutual fund scheme code, ISIN, Yahoo Symbol, or scheme name
 * @returns {Object} { success, data: { schemeCode, schemeName, nav, date } }
 */
export const fetchMutualFundNAV = async (schemeIdentifier) => {
  if (!schemeIdentifier) return { success: false, error: 'Scheme identifier is required' };

  // 1. Electron IPC Handler (Uses AMFI Master Daily NAV + MFAPI)
  if (typeof window !== 'undefined') {
    const api = window.api || window.electronAPI;
    if (api && api.mf && typeof api.mf.fetchNav === 'function') {
      try {
        const res = await api.mf.fetchNav({ identifier: schemeIdentifier });
        if (res && res.success) {
          return res;
        }
      } catch (ipcErr) {
        console.warn('Electron mf:fetchNav IPC fallback:', ipcErr);
      }
    }
  }

  // 2. Browser Fallback
  try {
    const cleanId = String(schemeIdentifier).trim();
    
    // If numeric code provided, fetch directly from mfapi
    if (/^\d+$/.test(cleanId)) {
      const url = `https://api.mfapi.in/mf/${encodeURIComponent(cleanId)}`;
      const json = await fetchJson(url);
      
      if (!json.meta || !json.data || json.data.length === 0) {
        throw new Error('No data found for scheme code');
      }
      
      const latestNav = Number(json.data[0].nav);
      const schemeName = json.meta.scheme_name;
      const navDate = json.data[0].date;
      
      return {
        success: true,
        data: {
          schemeCode: json.meta.scheme_code,
          schemeName: schemeName,
          nav: latestNav,
          date: navDate
        }
      };
    }

    // If identifier contains symbol or text
    if (cleanId.includes('.BO') || cleanId.startsWith('0P') || cleanId.startsWith('^')) {
      const stockRes = await fetchStockPrice(cleanId);
      if (stockRes.success && stockRes.data && stockRes.data.price > 0) {
        return {
          success: true,
          data: {
            schemeCode: cleanId,
            schemeName: stockRes.data.name,
            nav: Number(stockRes.data.price),
            date: new Date().toISOString().split('T')[0]
          }
        };
      }
    }

    // Try searching mfapi by scheme name or text
    const searchRes = await searchMutualFund(cleanId);
    if (searchRes && searchRes.length > 0 && searchRes[0].schemeCode) {
      const topCode = searchRes[0].schemeCode;
      const detailUrl = `https://api.mfapi.in/mf/${topCode}`;
      const json = await fetchJson(detailUrl);
      if (json.meta && json.data && json.data.length > 0) {
        return {
          success: true,
          data: {
            schemeCode: json.meta.scheme_code,
            schemeName: json.meta.scheme_name,
            nav: Number(json.data[0].nav),
            date: json.data[0].date
          }
        };
      }
    }

    throw new Error(`Unable to fetch NAV for ${schemeIdentifier}`);
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Batch update mutual fund NAVs with rate limiting & multi-identifier support
 * @param {Array} funds - Array of MF records
 * @param {Function} onProgress - Progress callback (current, total, result)
 * @returns {Object} { updated: [], failed: [], stats: { total, successCount, failedCount } }
 */
export const batchUpdateMutualFundNAVs = async (funds, onProgress) => {
  const updated = [];
  const failed = [];
  
  if (!Array.isArray(funds) || funds.length === 0) {
    return { updated: [], failed: [], stats: { total: 0, successCount: 0, failedCount: 0 } };
  }

  for (let i = 0; i < funds.length; i++) {
    const fund = funds[i];
    const identifier = fund.schemeCode || fund.yahooSymbol || fund.isin || fund.schemeName;
    
    let result = { success: false };
    if (fund.yahooSymbol) {
      const yRes = await fetchStockPrice(fund.yahooSymbol);
      if (yRes.success && yRes.data && yRes.data.price > 0) {
        result = {
          success: true,
          data: {
            nav: Number(yRes.data.price),
            schemeName: fund.schemeName || yRes.data.name,
            date: new Date().toISOString().split('T')[0]
          }
        };
      }
    }

    if (!result.success && identifier) {
      result = await fetchMutualFundNAV(identifier);
    }
    
    if (result.success && result.data && result.data.nav > 0) {
      const units = Number(fund.unitBalance ?? fund.units ?? fund.qty ?? 0);
      const cost = Number(fund.costValue ?? fund.investedAmount ?? 0);
      const newNav = Number(result.data.nav);
      const newMarketValue = units > 0 ? units * newNav : (Number(fund.marketValue) || 0);
      const newGain = cost > 0 ? newMarketValue - cost : 0;
      const newGainPct = cost > 0 ? (newGain / cost) * 100 : 0;
      
      const updatedFund = {
        ...fund,
        nav: newNav,
        marketValue: newMarketValue,
        gain: newGain,
        gainPct: newGainPct,
        navDate: result.data.date || new Date().toISOString().split('T')[0],
        lastNavUpdated: new Date().toISOString()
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
        error: result.error || 'Failed to fetch live NAV'
      });
      
      if (onProgress) {
        onProgress(i + 1, funds.length, {
          scheme: fund.schemeName,
          status: 'failed',
          error: result.error
        });
      }
    }
    
    // Smooth delay between calls
    if (i < funds.length - 1) {
      await delay(100);
    }
  }
  
  return { 
    updated, 
    failed, 
    stats: {
      total: funds.length,
      successCount: updated.length,
      failedCount: failed.length
    }
  };
};

export const searchYahooFinanceMutualFunds = async (query) => {
  if (!query || query.trim().length < 2) return [];

  if (typeof window !== 'undefined') {
    const api = window.api || window.electronAPI;
    if (api && api.mf && typeof api.mf.search === 'function') {
      try {
        const res = await api.mf.search({ query });
        if (Array.isArray(res) && res.length > 0) {
          return res.map(m => ({
            symbol: m.schemeCode,
            name: m.schemeName,
            exchange: 'AMFI',
            typeDisp: 'Mutual Fund'
          }));
        }
      } catch (err) {
        console.warn('Electron mf:search IPC fallback:', err);
      }
    }
  }

  try {
    const yahooUrl = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=10&newsCount=0`;
    const json = await fetchJson(yahooUrl);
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
  if (!query || query.trim().length < 2) return [];

  if (typeof window !== 'undefined') {
    const api = window.api || window.electronAPI;
    if (api && api.stocks && typeof api.stocks.search === 'function') {
      try {
        const res = await api.stocks.search({ query });
        if (Array.isArray(res) && res.length > 0) {
          return res;
        }
      } catch (err) {
        console.warn('Electron stocks:search IPC fallback:', err);
      }
    }
  }

  try {
    const yahooUrl = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=10&newsCount=0`;
    const json = await fetchJson(yahooUrl);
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
    const json = await fetchJson(yahooUrl);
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
      const html = await fetchText(paisaBazaarUrl);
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

// ─── Live Commodity Pricing & Location-Aware Conversions ─────────────────────
export const COMMODITY_TICKERS = {
  Gold: { yahooSymbol: 'GC=F', unit: 'USD_PER_TROY_OZ', category: 'Precious Metals' },
  Silver: { yahooSymbol: 'SI=F', unit: 'USD_PER_TROY_OZ', category: 'Precious Metals' },
  Platinum: { yahooSymbol: 'PL=F', unit: 'USD_PER_TROY_OZ', category: 'Precious Metals' },
  Palladium: { yahooSymbol: 'PA=F', unit: 'USD_PER_TROY_OZ', category: 'Precious Metals' },
  Copper: { yahooSymbol: 'HG=F', unit: 'USD_PER_LB', category: 'Industrial Metals' },
  'WTI Crude': { yahooSymbol: 'CL=F', unit: 'USD_PER_BARREL', category: 'Energy' },
  Brent: { yahooSymbol: 'BZ=F', unit: 'USD_PER_BARREL', category: 'Energy' },
  'Natural Gas': { yahooSymbol: 'NG=F', unit: 'USD_PER_MMBTU', category: 'Energy' }
};

export const USD_INR_TICKER = 'USDINR=X';
export const TROY_OZ_TO_GRAMS = 31.1035;
export const LB_TO_KG = 0.45359237;

/**
 * Fetch live commodity prices from Yahoo Finance (via Electron IPC or browser fallback)
 * @param {Object} location - user's location { currency, spreadFactor, city, country }
 */
export const fetchLiveCommodityPrices = async (location = null) => {
  const api = (typeof window !== 'undefined') && (window.api || window.electronAPI);
  if (api && api.commodities && typeof api.commodities.fetchLivePrices === 'function') {
    try {
      const res = await api.commodities.fetchLivePrices({ currency: location?.currency || 'INR' });
      if (res && res.success) {
        return res;
      }
    } catch (err) {
      console.warn('Electron commodities:fetchLivePrices IPC failed:', err);
    }
  }

  // Browser Fallback
  try {
    let usdInrRate = 86.5;
    const usdQuote = await fetchStockPrice(USD_INR_TICKER);
    if (usdQuote.success && usdQuote.data && usdQuote.data.price) {
      usdInrRate = Number(usdQuote.data.price);
    }

    const fxRates = {
      USD: 1.0,
      INR: usdInrRate,
      AED: 3.6725,
      EUR: 0.92,
      GBP: 0.79,
      SGD: 1.34,
      CAD: 1.37,
      AUD: 1.52
    };

    const results = {};
    for (const [name, config] of Object.entries(COMMODITY_TICKERS)) {
      try {
        const quote = await fetchStockPrice(config.yahooSymbol);
        if (quote.success && quote.data && quote.data.price) {
          const usdPrice = Number(quote.data.price);
          let pricePerGramINR;
          let unitLabel = 'per gram';

          if (config.unit === 'USD_PER_TROY_OZ') {
            pricePerGramINR = (usdPrice * usdInrRate) / TROY_OZ_TO_GRAMS;
            unitLabel = 'per gram';
          } else if (config.unit === 'USD_PER_LB') {
            pricePerGramINR = (usdPrice * usdInrRate) / (LB_TO_KG * 1000);
            unitLabel = 'per gram';
          } else if (config.unit === 'USD_PER_BARREL') {
            pricePerGramINR = usdPrice * usdInrRate;
            unitLabel = 'per barrel';
          } else if (config.unit === 'USD_PER_MMBTU') {
            pricePerGramINR = usdPrice * usdInrRate;
            unitLabel = 'per MMBtu';
          } else {
            pricePerGramINR = usdPrice * usdInrRate;
          }

          results[name] = {
            currentPriceINR: Math.round(pricePerGramINR * 100) / 100,
            changePercent: 0,
            unit: unitLabel,
            usdPrice,
            unitType: config.unit,
            fetchedAt: new Date().toISOString()
          };
        }
      } catch (e) {
        console.warn(`Browser fetch failed for ${name}:`, e);
      }
    }

    if (Object.keys(results).length > 0) {
      return { success: true, data: results, fxRates, cached: false };
    }
    return { success: false, error: 'Unable to fetch commodity prices' };
  } catch (err) {
    return { success: false, error: err.message };
  }
};

/**
 * Fetch live city rates from GoodReturns (via Electron IPC or browser fallback)
 * @param {string} city - city name (e.g. 'Bengaluru', 'Mumbai', 'Chennai', 'Delhi')
 */
export const fetchGoodReturnsCityRates = async (city = 'Bengaluru') => {
  const api = (typeof window !== 'undefined') && (window.api || window.electronAPI);
  if (api && api.commodities && typeof api.commodities.fetchGoodReturnsRates === 'function') {
    try {
      const res = await api.commodities.fetchGoodReturnsRates({ city });
      if (res && res.success) {
        return res;
      }
    } catch (err) {
      console.warn('Electron commodities:fetchGoodReturnsRates IPC failed:', err);
    }
  }

  // Browser Fallback via proxy
  try {
    const slugMap = {
      'bengaluru': 'bangalore',
      'bangalore': 'bangalore',
      'mumbai': 'mumbai',
      'delhi': 'delhi',
      'delhi / ncr': 'delhi',
      'chennai': 'chennai',
      'hyderabad': 'hyderabad',
      'kolkata': 'kolkata',
      'ahmedabad': 'ahmedabad',
      'kochi': 'kerala',
      'kerala': 'kerala',
      'pune': 'pune',
      'jaipur': 'jaipur',
      'coimbatore': 'coimbatore',
      'surat': 'surat',
      'lucknow': 'lucknow'
    };
    const citySlug = slugMap[city.toLowerCase().trim()] || 'bangalore';
    const goldUrl = `https://www.goodreturns.in/gold-rates/${citySlug}.html`;
    const silverUrl = `https://www.goodreturns.in/silver-rates/${citySlug}.html`;

    const [goldHtml, silverHtml] = await Promise.all([
      fetchText(goldUrl),
      fetchText(silverUrl)
    ]);

    const results = {
      city,
      citySlug,
      source: 'GoodReturns',
      gold: {
        purity24K: { per1g: 0, per8g: 0, per10g: 0, per100g: 0, perTola: 0 },
        purity22K: { per1g: 0, per8g: 0, per10g: 0, per100g: 0, perTola: 0 },
        purity18K: { per1g: 0, per8g: 0, per10g: 0, per100g: 0 },
        change24K: 0,
        change22K: 0
      },
      silver: {
        per1g: 0,
        per10g: 0,
        per100g: 0,
        per1kg: 0,
        change: 0
      },
      fetchedAt: new Date().toISOString()
    };

    const goldTable = (goldHtml.match(/<table[\s\S]*?<\/table>/gi) || [])[0];
    if (goldTable) {
      const rows = goldTable.match(/<tr[\s\S]*?<\/tr>/gi) || [];
      for (const row of rows) {
        const cells = (row.match(/<td[\s\S]*?<\/td>/gi) || []).map(td => td.replace(/<[^>]+>/g, '').replace(/&#x20b9;|\u20B9|₹|,|\s/g, '').trim());
        if (cells.length >= 4) {
          const grams = cells[0];
          const p24k = parseFloat(cells[1]);
          const p22k = parseFloat(cells[2]);
          const p18k = parseFloat(cells[3]);

          if (grams === '1') {
            results.gold.purity24K.per1g = p24k;
            results.gold.purity22K.per1g = p22k;
            results.gold.purity18K.per1g = p18k;
            results.gold.purity24K.perTola = Math.round(p24k * 11.6638);
            results.gold.purity22K.perTola = Math.round(p22k * 11.6638);
          } else if (grams === '8') {
            results.gold.purity24K.per8g = p24k;
            results.gold.purity22K.per8g = p22k;
            results.gold.purity18K.per8g = p18k;
          } else if (grams === '10') {
            results.gold.purity24K.per10g = p24k;
            results.gold.purity22K.per10g = p22k;
            results.gold.purity18K.per10g = p18k;
          } else if (grams === '100') {
            results.gold.purity24K.per100g = p24k;
            results.gold.purity22K.per100g = p22k;
            results.gold.purity18K.per100g = p18k;
          }
        }
      }
    }

    const silverTable = (silverHtml.match(/<table[\s\S]*?<\/table>/gi) || [])[0];
    if (silverTable) {
      const rows = silverTable.match(/<tr[\s\S]*?<\/tr>/gi) || [];
      for (const row of rows) {
        const cells = (row.match(/<td[\s\S]*?<\/td>/gi) || []).map(td => td.replace(/<[^>]+>/g, '').replace(/&#x20b9;|\u20B9|₹|,|\s/g, '').trim());
        if (cells.length >= 2) {
          const grams = cells[0];
          const todayPrice = parseFloat(cells[1]);
          if (grams === '1') results.silver.per1g = todayPrice;
          else if (grams === '10') results.silver.per10g = todayPrice;
          else if (grams === '100') results.silver.per100g = todayPrice;
          else if (grams === '1000') results.silver.per1kg = todayPrice;
        }
      }
    }

    if (results.gold.purity24K.per1g > 0) {
      return { success: true, data: results, cached: false };
    }
    return { success: false, error: 'Could not parse GoodReturns data' };
  } catch (err) {
    return { success: false, error: err.message };
  }
};

/**
 * Calculates localized prices in user's currency and city spread
 * Merges GoodReturns retail rates for Indian cities when available
 */
export function calculateLocalizedCommodityPrices(commodityData, fxRates, location, goodReturnsData = null) {
  if (!commodityData) return {};
  
  const targetCurrency = location?.currency || 'INR';
  const fxRate = fxRates?.[targetCurrency] || (targetCurrency === 'INR' ? 86.5 : (targetCurrency === 'USD' ? 1.0 : (targetCurrency === 'AED' ? 3.6725 : 1.0)));
  const spreadFactor = Number(location?.spreadFactor || 1.0);

  const localized = {};

  for (const [name, item] of Object.entries(commodityData)) {
    const usdPrice = item.usdPrice || (item.currentPriceINR / (fxRates?.INR || 86.5) * (item.unitType === 'USD_PER_TROY_OZ' ? TROY_OZ_TO_GRAMS : 1));
    let baseLocalPrice;

    if (item.unitType === 'USD_PER_TROY_OZ') {
      // Per gram in target currency
      baseLocalPrice = ((usdPrice * fxRate) / TROY_OZ_TO_GRAMS) * spreadFactor;
    } else if (item.unitType === 'USD_PER_LB') {
      // Per gram in target currency
      baseLocalPrice = ((usdPrice * fxRate) / (LB_TO_KG * 1000)) * spreadFactor;
    } else {
      // Per barrel / unit
      baseLocalPrice = (usdPrice * fxRate) * spreadFactor;
    }

    localized[name] = {
      ...item,
      localPrice: Math.round(baseLocalPrice * 100) / 100,
      currency: targetCurrency,
      currencySymbol: location?.currencySymbol || (targetCurrency === 'INR' ? '₹' : (targetCurrency === 'USD' ? '$' : targetCurrency)),
      changePercent: item.changePercent || 0,
      usdPrice
    };
  }

  // Calculate specialized bullion purity breakdown for Gold
  // If GoodReturns data is available for India (INR), use the exact city retail rates
  if (goodReturnsData && goodReturnsData.gold && goodReturnsData.gold.purity24K?.per1g > 0 && targetCurrency === 'INR') {
    const gr = goodReturnsData;
    localized.Gold = {
      ...localized.Gold,
      localPrice: gr.gold.purity24K.per1g,
      goodReturnsRate: gr.gold.purity24K.per1g,
      source: 'GoodReturns'
    };

    localized.GoldBreakdown = {
      purity24K: {
        per1g: gr.gold.purity24K.per1g,
        per8g: gr.gold.purity24K.per8g || Math.round(gr.gold.purity24K.per1g * 8),
        per10g: gr.gold.purity24K.per10g || Math.round(gr.gold.purity24K.per1g * 10),
        perTola: gr.gold.purity24K.perTola || Math.round(gr.gold.purity24K.per1g * 11.6638),
        per100g: gr.gold.purity24K.per100g || Math.round(gr.gold.purity24K.per1g * 100),
        perTroyOz: Math.round(gr.gold.purity24K.per1g * TROY_OZ_TO_GRAMS)
      },
      purity22K: {
        per1g: gr.gold.purity22K.per1g,
        per8g: gr.gold.purity22K.per8g || Math.round(gr.gold.purity22K.per1g * 8),
        per10g: gr.gold.purity22K.per10g || Math.round(gr.gold.purity22K.per1g * 10),
        perTola: gr.gold.purity22K.perTola || Math.round(gr.gold.purity22K.per1g * 11.6638),
        per100g: gr.gold.purity22K.per100g || Math.round(gr.gold.purity22K.per1g * 100)
      },
      purity18K: {
        per1g: gr.gold.purity18K.per1g,
        per8g: gr.gold.purity18K.per8g || Math.round(gr.gold.purity18K.per1g * 8),
        per10g: gr.gold.purity18K.per10g || Math.round(gr.gold.purity18K.per1g * 10),
        per100g: gr.gold.purity18K.per100g || Math.round(gr.gold.purity18K.per1g * 100)
      }
    };
  } else if (localized.Gold) {
    const gold24kPerGram = localized.Gold.localPrice;
    const gold22kPerGram = Math.round((gold24kPerGram * (22 / 24)) * 100) / 100;
    const gold18kPerGram = Math.round((gold24kPerGram * (18 / 24)) * 100) / 100;

    localized.GoldBreakdown = {
      purity24K: {
        per1g: gold24kPerGram,
        per8g: Math.round(gold24kPerGram * 8),
        per10g: Math.round(gold24kPerGram * 10),
        perTola: Math.round(gold24kPerGram * 11.6638),
        perTroyOz: Math.round(gold24kPerGram * TROY_OZ_TO_GRAMS)
      },
      purity22K: {
        per1g: gold22kPerGram,
        per8g: Math.round(gold22kPerGram * 8),
        per10g: Math.round(gold22kPerGram * 10),
        perTola: Math.round(gold22kPerGram * 11.6638)
      },
      purity18K: {
        per1g: gold18kPerGram,
        per10g: Math.round(gold18kPerGram * 10)
      }
    };
  }

  // Calculate Silver breakdown
  if (goodReturnsData && goodReturnsData.silver && goodReturnsData.silver.per1g > 0 && targetCurrency === 'INR') {
    const gr = goodReturnsData;
    localized.Silver = {
      ...localized.Silver,
      localPrice: gr.silver.per1g,
      goodReturnsRate: gr.silver.per1g,
      source: 'GoodReturns'
    };

    localized.SilverBreakdown = {
      per1g: gr.silver.per1g,
      per10g: gr.silver.per10g || Math.round(gr.silver.per1g * 10),
      per100g: gr.silver.per100g || Math.round(gr.silver.per1g * 100),
      per1kg: gr.silver.per1kg || Math.round(gr.silver.per1g * 1000)
    };
  } else if (localized.Silver) {
    const silverPerGram = localized.Silver.localPrice;
    localized.SilverBreakdown = {
      per1g: silverPerGram,
      per10g: Math.round(silverPerGram * 10 * 100) / 100,
      per100g: Math.round(silverPerGram * 100),
      per1kg: Math.round(silverPerGram * 1000)
    };
  }

  // Calculate Copper breakdown
  if (localized.Copper) {
    const copperPerGram = localized.Copper.localPrice;
    localized.CopperBreakdown = {
      per1g: copperPerGram,
      per1kg: Math.round(copperPerGram * 1000 * 100) / 100,
      per1lb: Math.round(copperPerGram * 1000 * LB_TO_KG * 100) / 100
    };
  }

  return localized;
}

