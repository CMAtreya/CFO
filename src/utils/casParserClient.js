// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Frontend CAS Parser Client Adapter
// Seamlessly handles PDF (Electron Main IPC or in-browser PDF.js) and Excel/CSV CAS files
// ═══════════════════════════════════════════════════════════════════════════════

import * as XLSX from 'xlsx';
import { extractCASData, inferCategoryFromName, inferAMCOrFundHouse, cleanSchemeName, cleanFolioNumber, convertCasDateToISO } from './casparser';

/**
 * Helper to ensure pdfjsLib is available in browser
 */
async function getPdfJsLib() {
  if (window['pdfjs-dist/build/pdf']) return window['pdfjs-dist/build/pdf'];
  if (window.pdfjsLib) return window.pdfjsLib;

  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src*="pdf.min.js"]');
    if (existing) {
      existing.addEventListener('load', () => {
        resolve(window['pdfjs-dist/build/pdf'] || window.pdfjsLib);
      });
      existing.addEventListener('error', () => reject(new Error('Failed to load PDF.js engine.')));
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    script.onload = () => {
      const lib = window['pdfjs-dist/build/pdf'] || window.pdfjsLib;
      if (lib && lib.GlobalWorkerOptions) {
        lib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }
      resolve(lib);
    };
    script.onerror = () => reject(new Error('Failed to load PDF.js library.'));
    document.head.appendChild(script);
  });
}

/**
 * Check if a selected File / path is password-protected
 * @param {File} file
 * @returns {Promise<boolean>}
 */
export async function checkPdfEncrypted(file) {
  try {
    const fileName = (file.name || '').toLowerCase();
    if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls') || fileName.endsWith('.csv')) {
      return false; // Spreadsheets don't require standard PDF lock prompt unless encrypted
    }

    if (window.api && typeof window.api.checkPdfEncrypted === 'function') {
      if (file.path) {
        return await window.api.checkPdfEncrypted({ filePath: file.path });
      }
      const arrayBuffer = await file.arrayBuffer();
      return await window.api.checkPdfEncrypted({ buffer: Array.from(new Uint8Array(arrayBuffer)) });
    }
    
    // In web browser fallback mode
    const pdfjsLib = await getPdfJsLib();
    if (!pdfjsLib) return true;

    if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }

    const arrayBuffer = await file.arrayBuffer();
    try {
      const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
      const doc = await (loadingTask.promise || loadingTask);
      if (typeof doc.destroy === 'function') doc.destroy();
      return false; // Loaded cleanly without password!
    } catch (pdfErr) {
      const msg = (pdfErr.message || '').toLowerCase();
      if (pdfErr.name === 'PasswordException' || msg.includes('password') || msg.includes('encrypted')) {
        return true;
      }
      return false;
    }
  } catch (err) {
    console.warn('checkPdfEncrypted client warning:', err);
    return false;
  }
}

/**
 * Parse Excel or CSV CAS statement
 * @param {File} file
 */
export async function parseExcelOrCsvCAS(file) {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const dataBuffer = new Uint8Array(arrayBuffer);
    const wb = XLSX.read(dataBuffer, { type: 'array', cellDates: true });
    
    let allRows = [];
    let fullRawText = '';
    let investorName = '';
    let pan = '';
    let statementPeriod = '';

    for (const sheetName of wb.SheetNames) {
      const ws = wb.Sheets[sheetName];
      const jsonRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      
      jsonRows.forEach(row => {
        if (!Array.isArray(row)) return;
        const lineStr = row.map(c => String(c || '').trim()).filter(Boolean).join(' ');
        fullRawText += lineStr + '\n';
        if (lineStr.length > 0) {
          allRows.push(row);
        }
      });
    }

    // Extract PAN and Investor Name from header rows
    for (let i = 0; i < Math.min(allRows.length, 25); i++) {
      const rowText = allRows[i].join(' ');
      if (!pan) {
        const panMatch = rowText.match(/\b([A-Z]{5}[0-9]{4}[A-Z])\b/);
        if (panMatch) pan = panMatch[1];
      }
      if (!investorName) {
        const nameMatch = rowText.match(/(?:investor\s*name|holder\s*name|client\s*name|name)\s*[:\-]\s*([A-Za-z\s.]{3,40})/i);
        if (nameMatch && !/cams|kfin|statement|mfcentral|cas/i.test(nameMatch[1])) {
          investorName = nameMatch[1].trim();
        }
      }
      if (!statementPeriod) {
        const pMatch = rowText.match(/(?:period|as\s*on|valuation\s*as\s*on)\s*[:\-]?\s*([0-9A-Za-z\s\-_/]+)/i);
        if (pMatch) statementPeriod = pMatch[1].trim();
      }
    }

    // Attempt standard text parsing first if structured like text statement
    if (fullRawText.includes('INF') && (fullRawText.includes('Folio') || fullRawText.includes('Closing Unit Balance'))) {
      const textParsed = extractCASData(fullRawText);
      if (textParsed.isValidCAS && textParsed.schemes.length > 0) {
        return {
          success: true,
          data: textParsed
        };
      }
    }

    // Find table header row
    let headerRowIdx = -1;
    let colMap = {};

    for (let r = 0; r < Math.min(allRows.length, 30); r++) {
      const row = allRows[r];
      const lowerCells = row.map(c => String(c || '').toLowerCase().trim());
      
      const hasScheme = lowerCells.some(c => c.includes('scheme') || c.includes('fund') || c.includes('description'));
      const hasUnits = lowerCells.some(c => c.includes('unit') || c.includes('qty') || c.includes('balance') || c.includes('quantity'));
      const hasValue = lowerCells.some(c => c.includes('value') || c.includes('amount') || c.includes('cost') || c.includes('nav') || c.includes('valuation'));

      if (hasScheme && (hasUnits || hasValue)) {
        headerRowIdx = r;
        lowerCells.forEach((c, idx) => {
          if (c.includes('isin')) colMap.isin = idx;
          else if (c.includes('scheme') || c.includes('fund name') || c.includes('fund') || c.includes('description')) {
            if (colMap.schemeName === undefined) colMap.schemeName = idx;
          }
          else if (c.includes('folio') || c.includes('account')) colMap.folio = idx;
          else if (c.includes('closing unit') || c.includes('unit balance') || c.includes('balance unit') || c.includes('units') || c.includes('quantity')) {
            if (colMap.units === undefined) colMap.units = idx;
          }
          else if (c.includes('purchase nav') || c.includes('cost nav') || c.includes('avg nav') || c.includes('avg cost')) colMap.purNav = idx;
          else if (c.includes('current nav') || c.includes('latest nav') || c.includes('nav')) {
            if (colMap.nav === undefined) colMap.nav = idx;
          }
          else if (c.includes('invested') || c.includes('cost') || c.includes('purchase value')) {
            if (colMap.cost === undefined) colMap.cost = idx;
          }
          else if (c.includes('market value') || c.includes('current value') || c.includes('valuation')) {
            if (colMap.marketValue === undefined) colMap.marketValue = idx;
          }
          else if (c.includes('amc') || c.includes('fund house')) colMap.amc = idx;
          else if (c.includes('category') || c.includes('sub category')) colMap.category = idx;
          else if (c.includes('date') || c.includes('purchase date')) colMap.date = idx;
        });
        break;
      }
    }

    if (headerRowIdx === -1 || colMap.schemeName === undefined) {
      // Fallback: try extractCASData on raw text
      const extracted = extractCASData(fullRawText);
      if (extracted.isValidCAS && extracted.schemes.length > 0) {
        return { success: true, data: extracted };
      }
      return { success: false, error: 'Could not recognize mutual fund table headers in the uploaded spreadsheet.' };
    }

    const schemes = [];

    for (let r = headerRowIdx + 1; r < allRows.length; r++) {
      const row = allRows[r];
      const rawSchemeName = String(row[colMap.schemeName] || '').trim();
      if (!rawSchemeName || /total|sub\s*total|summary|disclaimer/i.test(rawSchemeName)) continue;

      const schemeName = cleanSchemeName(rawSchemeName);
      if (!schemeName || schemeName.length < 3) continue;

      const isin = colMap.isin !== undefined ? String(row[colMap.isin] || '').trim().toUpperCase() : '';
      const folioNo = colMap.folio !== undefined ? cleanFolioNumber(String(row[colMap.folio] || '')) : 'N/A';
      
      const cleanNum = (val) => {
        if (!val) return 0;
        const num = parseFloat(String(val).replace(/,/g, '').replace(/[^0-9.-]/g, ''));
        return isNaN(num) ? 0 : num;
      };

      const units = colMap.units !== undefined ? cleanNum(row[colMap.units]) : 0;
      const nav = colMap.nav !== undefined ? cleanNum(row[colMap.nav]) : 0;
      const purNav = colMap.purNav !== undefined ? cleanNum(row[colMap.purNav]) : 0;
      let costValue = colMap.cost !== undefined ? cleanNum(row[colMap.cost]) : 0;
      let marketValue = colMap.marketValue !== undefined ? cleanNum(row[colMap.marketValue]) : 0;

      if (units <= 0 && costValue <= 0 && marketValue <= 0) continue;

      if (costValue === 0 && units > 0 && purNav > 0) costValue = units * purNav;
      if (marketValue === 0 && units > 0 && nav > 0) marketValue = units * nav;
      if (marketValue === 0 && costValue > 0) marketValue = costValue;
      if (costValue === 0 && marketValue > 0) costValue = marketValue;

      const effectiveNav = nav > 0 ? nav : (units > 0 ? marketValue / units : purNav);
      const avgNav = units > 0 ? (costValue / units) : effectiveNav;
      const gain = marketValue - costValue;
      const gainPct = costValue > 0 ? (gain / costValue) * 100 : 0;

      const explicitAmc = colMap.amc !== undefined ? String(row[colMap.amc] || '').trim() : '';
      const fundHouse = explicitAmc || inferAMCOrFundHouse(schemeName);
      const { fundType, fundSubType } = inferCategoryFromName(schemeName);

      const rawDate = colMap.date !== undefined ? row[colMap.date] : '';
      const purchaseDate = rawDate ? convertCasDateToISO(String(rawDate)) : '';

      schemes.push({
        id: `cas_mf_xls_${Date.now()}_${schemes.length}`,
        fundName: schemeName,
        schemeName: schemeName,
        fundHouse,
        folioNo,
        isin,
        fundType,
        fundSubType,
        unitBalance: Math.round(units * 1000) / 1000,
        avgPurchaseNav: Math.round(avgNav * 10000) / 10000,
        costValue: Math.round(costValue * 100) / 100,
        nav: Math.round(effectiveNav * 10000) / 10000,
        marketValue: Math.round(marketValue * 100) / 100,
        gain: Math.round(gain * 100) / 100,
        gainPct: Math.round(gainPct * 100) / 100,
        investmentType: 'Lumpsum',
        sipAmount: 0,
        firstPurchaseDate: purchaseDate,
        transactionCount: 1
      });
    }

    if (schemes.length === 0) {
      return { success: false, error: 'No valid mutual fund holdings could be extracted from this spreadsheet.' };
    }

    return {
      success: true,
      data: {
        isValidCAS: true,
        investorName: investorName || 'Account Holder',
        pan,
        statementPeriod,
        totalSchemes: schemes.length,
        schemes
      }
    };
  } catch (err) {
    console.error('parseExcelOrCsvCAS error:', err);
    return { success: false, error: err.message || 'Failed to parse spreadsheet CAS.' };
  }
}

/**
 * Parse CAS statement (PDF, XLSX, XLS, CSV) with optional password
 * @param {File} file
 * @param {string} password
 * @returns {Promise<{ success: boolean, data?: any, error?: string, needPassword?: boolean, isEncrypted?: boolean }>}
 */
export async function parseCASPdf(file, password = '') {
  try {
    const fileName = (file.name || '').toLowerCase();

    // Check if file is spreadsheet (Excel/CSV)
    if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls') || fileName.endsWith('.csv')) {
      return await parseExcelOrCsvCAS(file);
    }

    // 1. Electron Main Process IPC (fastest, supports native binary decryptors)
    if (window.api && typeof window.api.parseCASFile === 'function') {
      if (file.path) {
        const res = await window.api.parseCASFile({ filePath: file.path, password });
        if (res) return res;
      }
      const arrayBuffer = await file.arrayBuffer();
      const res = await window.api.parseCASBuffer({
        buffer: Array.from(new Uint8Array(arrayBuffer)),
        password
      });
      if (res) return res;
    }

    // 2. In web browser fallback mode using PDF.js
    const pdfjsLib = await getPdfJsLib();
    if (!pdfjsLib) {
      return {
        success: false,
        error: 'PDF processing engine is not available. Please try in the MyCFO desktop application.'
      };
    }

    if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }

    const arrayBuffer = await file.arrayBuffer();
    
    // Normalize password variations
    const trimmed = (password || '').trim();
    const candidatePasswords = [trimmed];
    if (trimmed) {
      if (trimmed.toUpperCase() !== trimmed) candidatePasswords.push(trimmed.toUpperCase());
      if (trimmed.toLowerCase() !== trimmed) candidatePasswords.push(trimmed.toLowerCase());
      const cleanDelim = trimmed.replace(/[-/.]/g, '');
      if (cleanDelim !== trimmed) candidatePasswords.push(cleanDelim);
    } else {
      candidatePasswords.push(undefined);
    }

    let fullText = '';
    let lastError = null;

    for (const pwd of candidatePasswords) {
      try {
        const loadingTask = pdfjsLib.getDocument({
          data: arrayBuffer,
          password: pwd || undefined
        });

        const doc = await (loadingTask.promise || loadingTask);
        let extracted = '';
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          const textContent = await page.getTextContent();
          const pageText = textContent.items.map(item => item.str).join(' ');
          extracted += pageText + '\n\n';
        }
        if (typeof doc.destroy === 'function') doc.destroy();
        if (extracted.trim().length > 0) {
          fullText = extracted;
          break;
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (!fullText) {
      if (lastError && (lastError.name === 'PasswordException' || (lastError.message || '').toLowerCase().includes('password'))) {
        if (!password) {
          return { isEncrypted: true, needPassword: true, success: false, error: 'This PDF is password-protected. Please enter your CAS password.' };
        }
        return { isEncrypted: true, incorrectPassword: true, success: false, error: 'Incorrect password. Please verify your CAS password (often your PAN in UPPERCASE or DOB in ddmmyyyy) and try again.' };
      }
      return { success: false, error: lastError?.message || 'Failed to read PDF document.' };
    }

    const parsedData = extractCASData(fullText);
    if (!parsedData.isValidCAS || parsedData.schemes.length === 0) {
      return {
        success: false,
        error: parsedData.error || 'Could not recognize mutual fund holdings in this CAS document. Please verify that this is a valid CAMS, KFintech, MFCentral, or NSDL/CDSL statement.'
      };
    }

    return {
      success: true,
      data: parsedData
    };
  } catch (err) {
    console.error('parseCASPdf error:', err);
    return {
      success: false,
      error: err.message || 'Failed to parse CAS statement.'
    };
  }
}
