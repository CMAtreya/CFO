// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — CAS PDF Parser
// Parse CAMS/Karvy/KFintech Consolidated Account Statement
// ═══════════════════════════════════════════════════════════════════════════════

import { today } from './formatters';


/**
 * Parse CAMS text format and extract MF records
 * Based on actual CAMS CAS format: all data in one line per fund
 * @param {string} text - Extracted text from CAS PDF
 * @returns {Array} Array of mutual fund records
 */
const parseCAMSText = (text) => {
  const records = [];
  
  // Find all ISIN codes (they're unique identifiers for each fund)
  // Pattern: INF followed by 9 alphanumeric characters
  const isinPattern = /\b(INF[A-Z0-9]{9})\b/g;
  const isinMatches = [...text.matchAll(isinPattern)];
  
  for (let i = 0; i < isinMatches.length; i++) {
    const match = isinMatches[i];
    const isin = match[1];
    const isinPos = match.index;
    
    // Get text section for this fund (from 300 chars before ISIN to next ISIN or end)
    const startPos = Math.max(0, isinPos - 300);
    const endPos = i < isinMatches.length - 1 ? isinMatches[i + 1].index - 300 : text.length;
    const section = text.substring(startPos, endPos);
    
    // Extract folio number (appears before ISIN, format: numbers/numbers or just numbers)
    // Pattern: 27014785/18 or 19416995
    const folioMatch = section.match(/\b(\d+\/\d+|\d{7,})\b(?=[\s\S]*?INF)/);
    let folioNo = folioMatch ? folioMatch[1] : '';
    
    // Extract scheme name
    let schemeName = '';
    const schemeLabelMatch = section.match(/Scheme:\s*([^\n\r]+)/i);
    if (schemeLabelMatch) {
      schemeName = schemeLabelMatch[1].trim();
      schemeName = schemeName.replace(/(?:ISIN|Folio|Registrar|Closing|Registrar)[\s\S]*/i, '').trim();
    }
    
    // Check for tabular format
    let tabularUnits = 0;
    let tabularCostValue = 0;
    let tabularNav = 0;
    let tabularMarketValue = 0;
    let isTabular = false;

    if (folioNo) {
      const escapedFolio = folioNo.replace(/\//g, '\\/');
      const tabularPattern = new RegExp(`(?:^|\\n|\\s)\\s*([A-Za-z][A-Za-z0-9\\s,\\-\\(\\)\&]+?)\\s+\\b${escapedFolio}\\b\\s+(\\d{1,3}(?:,\\d{2,3})*\\.?\\d*)\\s+(\\d{1,3}(?:,\\d{2,3})*\\.?\\d*)\\s+(\\d{1,3}(?:,\\d{2,3})*\\.?\\d*)\\s+(\\d{1,3}(?:,\\d{2,3})*\\.?\\d*)\\s+(\\d{1,3}(?:,\\d{2,3})*\\.?\\d*)`, 'i');
      const tabularMatch = section.match(tabularPattern);
      if (tabularMatch) {
        isTabular = true;
        schemeName = schemeName || tabularMatch[1].trim();
        tabularUnits = parseFloat(tabularMatch[2].replace(/,/g, ''));
        tabularCostValue = parseFloat(tabularMatch[4].replace(/,/g, ''));
        tabularNav = parseFloat(tabularMatch[5].replace(/,/g, ''));
        tabularMarketValue = parseFloat(tabularMatch[6].replace(/,/g, ''));
      }
    }

    // NSDL e-CAS Tabular Row Match (where folio number comes AFTER ISIN)
    // Format: 51065018052 3.541 239.4917 848.04 246.9814 874.56 26.52
    let isNsdlTabular = false;
    const nsdlRowPattern = /\b(\d{7,15})\s+([\d,]+\.?\d*)\s+([\d,]+\.?\d*)\s+([\d,]+\.?\d*)\s+([\d,]+\.?\d*)\s+([\d,]+\.?\d*)\s+(-?[\d,]+\.?\d*)\b/;
    const nsdlMatch = section.match(nsdlRowPattern);
    
    if (nsdlMatch && (!folioNo || nsdlMatch.index > section.indexOf(isin))) {
      isNsdlTabular = true;
      folioNo = folioNo || nsdlMatch[1];
      tabularUnits = parseFloat(nsdlMatch[2].replace(/,/g, ''));
      tabularCostValue = parseFloat(nsdlMatch[4].replace(/,/g, ''));
      tabularNav = parseFloat(nsdlMatch[5].replace(/,/g, ''));
      tabularMarketValue = parseFloat(nsdlMatch[6].replace(/,/g, ''));
      
      // If we don't have a scheme name yet, extract it between the ISIN and folio number
      if (!schemeName) {
        const isinIdx = section.indexOf(isin);
        const folioIdx = section.indexOf(folioNo);
        if (isinIdx >= 0 && folioIdx > isinIdx) {
          let middleText = section.substring(isinIdx + isin.length, folioIdx).trim();
          // Filter out UCC / single leading numeric words
          middleText = middleText.replace(/^\b\d+\b/g, '').trim();
          middleText = middleText.replace(/(?:Sub Total|Total|UCC)[\s\S]*/i, '').trim();
          // Clean up newlines or extra spaces
          middleText = middleText.replace(/\s+/g, ' ');
          if (middleText) {
            schemeName = middleText;
          }
        }
      }
    }

    if (!schemeName) {
      const generalTabularMatch = section.match(/([A-Za-z][A-Za-z0-9\s,\-\(\)\&]+?)\s+\b(\d+\/\d+|\d{7,})\b/);
      if (generalTabularMatch) {
        schemeName = generalTabularMatch[1].trim();
        folioNo = folioNo || generalTabularMatch[2];
      }
    }

    if (schemeName) {
      schemeName = schemeName.replace(/Folio[\s\S]*/i, '').trim();
    }
    
    const afterISIN = section.substring(section.indexOf(isin) + isin.length);
    
    let costValue = 0;
    let units = 0;
    let nav = 0;
    let marketValue = 0;

    if (isTabular || isNsdlTabular) {
      units = tabularUnits;
      nav = tabularNav;
      marketValue = tabularMarketValue;
      costValue = tabularCostValue;
    } else {
      // Units from summary line
      const unitsMatch = section.match(/Closing\s+(?:Balance\s+)?Units?\s*(?:Balance)?\s*:?\s*\b(\d{1,3}(?:,\d{2,3})*\\.?\d*|\d{1,3}(?:,\d{2,3})*\.?\d*)\b/i);
      if (unitsMatch) {
        units = parseFloat(unitsMatch[1].replace(/,/g, ''));
      }

      // NAV from summary line
      const navMatch = section.match(/NAV\s*(?:\([^\)]+\))?\s*:?\s*\b(\d{1,3}(?:,\d{2,3})*\\.?\d*|\d{1,3}(?:,\d{2,3})*\.?\d*)\b/i);
      if (navMatch) {
        nav = parseFloat(navMatch[1].replace(/,/g, ''));
      }

      // Market Value from summary line
      const mvMatch = section.match(/(?:Current|(?<!Cost\s+))Value\s*:?\s*\b(\d{1,3}(?:,\d{2,3})*\\.?\d*|\d{1,3}(?:,\d{2,3})*\.?\d*)\b/i);
      if (mvMatch) {
        marketValue = parseFloat(mvMatch[1].replace(/,/g, ''));
      }

      // Cost Value from summary line
      const cvMatch = section.match(/Cost\s+Value\s*:?\s*\b(\d{1,3}(?:,\d{2,3})*\\.?\d*|\d{1,3}(?:,\d{2,3})*\.?\d*)\b/i);
      if (cvMatch) {
        costValue = parseFloat(cvMatch[1].replace(/,/g, ''));
      } else {
        // Fallback: Sum transaction purchase amounts
        const txMatches = [...section.matchAll(/(?:Purchase|SIP Purchase|Subscription|Switch-In|Switch In)\s+(\d{1,3}(?:,\d{2,3})*(?:\.\d+)?)/gi)];
        if (txMatches.length > 0) {
          costValue = txMatches.reduce((sum, m) => sum + parseFloat(m[1].replace(/,/g, '')), 0);
        }
      }
    }
    
    // Extract NAV Date (format: 19-Mar-2026)
    const navDateMatch = afterISIN.match(/(\d{1,2}-[A-Za-z]{3}-\d{4})/);
    const navDate = navDateMatch ? navDateMatch[1] : '';
    
    // Extract Registrar (CAMS, KARVY, KFintech)
    const registrarMatch = afterISIN.match(/\b(CAMS|KARVY|KFintech|Kfintech)\b/i);
    const registrar = registrarMatch ? registrarMatch[1] : '';
    
    // Extract fund house from scheme name (usually first word or code before -)
    let fundHouse = '';
    const fundHouseMatch = schemeName.match(/^([A-Z0-9]+)\s*-/);
    if (fundHouseMatch) {
      fundHouse = fundHouseMatch[1];
    }
    
    // Fallback to "CAS-Imported" if folio number is not found
    if (!folioNo && schemeName && units > 0) {
      folioNo = 'CAS-Imported';
    }
    
    // Validate and add record
    if (folioNo && schemeName && units > 0) {
      records.push({
        folioNo,
        isin,
        fundHouse,
        schemeName,
        units,
        nav,
        marketValue: marketValue || (units * nav),
        investedAmount: costValue,
        navDate,
        registrar,
      });
    }
  }
  
  return records;
};

/**
 * Parse CAS PDF and extract mutual fund data
 * @param {File} pdfFile - PDF file object
 * @param {string} password - PDF password (if encrypted)
 * @returns {Promise<Array>} Array of mutual fund records
 */
export const parseCASPDF = async (pdfFile, password = '') => {
  try {
    // Check if pdf.js is loaded
    const pdfjsLib = window['pdfjs-dist/build/pdf'];
    if (!pdfjsLib) {
      throw new Error('PDF.js library not loaded. Please ensure pdf.js is included in your HTML.');
    }

    // Set worker path
    pdfjsLib.GlobalWorkerOptions.workerSrc = 
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    
    // Read file as array buffer
    const arrayBuffer = await pdfFile.arrayBuffer();
    
    // Load PDF
    const loadingTask = pdfjsLib.getDocument({
      data: arrayBuffer,
      password: password || undefined
    });
    
    const pdf = await loadingTask.promise;
    
    // Extract text from all pages
    let fullText = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map(item => item.str).join(' ');
      fullText += pageText + '\n';
    }
    
    // DEBUG: Log extracted text (remove in production)
    console.log('Extracted text length:', fullText.length);
    console.log('Sample:', fullText.substring(0, 500));
    
    // Parse the extracted text
    const records = parseCAMSText(fullText);
    
    if (records.length === 0) {
      throw new Error('No mutual fund records found in the CAS statement');
    }
    
    return records;
    
  } catch (error) {
    if (error.name === 'PasswordException') {
      throw new Error('Invalid password or password-protected PDF');
    }
    throw error;
  }
};

/**
 * Export parseCAMSText as parseCAMSTextDirect for direct text parsing
 * (when PDF text is already extracted by other means)
 */
export const parseCAMSTextDirect = parseCAMSText;

// Helper to automatically categorize mutual funds based on scheme name patterns
export const categorizeScheme = (name) => {
  const clean = String(name || '').toLowerCase();
  
  let fundType = 'Equity';
  let fundSubType = 'Other';

  if (clean.includes('liquid') || clean.includes('cash')) {
    fundType = 'Debt';
    fundSubType = 'Liquid';
  } else if (clean.includes('ultra short')) {
    fundType = 'Debt';
    fundSubType = 'Ultra Short';
  } else if (clean.includes('short duration') || clean.includes('short term')) {
    fundType = 'Debt';
    fundSubType = 'Short Duration';
  } else if (clean.includes('medium duration') || clean.includes('medium term')) {
    fundType = 'Debt';
    fundSubType = 'Medium Duration';
  } else if (clean.includes('long duration') || clean.includes('long term')) {
    fundType = 'Debt';
    fundSubType = 'Long Duration';
  } else if (clean.includes('dynamic bond') || clean.includes('dynamic debt')) {
    fundType = 'Debt';
    fundSubType = 'Dynamic Bond';
  } else if (clean.includes('credit risk')) {
    fundType = 'Debt';
    fundSubType = 'Credit Risk';
  } else if (clean.includes('gilt') || clean.includes('government bond')) {
    fundType = 'Debt';
    fundSubType = 'Gilt';
  } else if (clean.includes('debt') || clean.includes('bond') || clean.includes('gsec') || clean.includes('treasury') || clean.includes('corporate bond') || clean.includes('money market')) {
    fundType = 'Debt';
    fundSubType = 'Other';
  } else if (clean.includes('aggressive')) {
    fundType = 'Hybrid';
    fundSubType = 'Aggressive';
  } else if (clean.includes('conservative')) {
    fundType = 'Hybrid';
    fundSubType = 'Conservative';
  } else if (clean.includes('balanced') || clean.includes('hybrid')) {
    fundType = 'Hybrid';
    fundSubType = 'Balanced';
  } else if (clean.includes('multi asset')) {
    fundType = 'Hybrid';
    fundSubType = 'Multi Asset';
  } else if (clean.includes('arbitrage')) {
    fundType = 'Hybrid';
    fundSubType = 'Arbitrage';
  } else if (clean.includes('gold') || clean.includes('silver') || clean.includes('commodity')) {
    fundType = 'Other';
    fundSubType = 'Gold';
  } else if (clean.includes('international') || clean.includes('us ') || clean.includes('global') || clean.includes('overseas') || clean.includes('world')) {
    fundType = 'Other';
    fundSubType = 'International';
  } else if (clean.includes('fof') || clean.includes('fund of fund')) {
    fundType = 'Other';
    fundSubType = 'FoF';
  } else {
    fundType = 'Equity';
    if (clean.includes('large cap') || clean.includes('bluechip') || clean.includes('top 100')) {
      fundSubType = 'Large Cap';
    } else if (clean.includes('mid cap') || clean.includes('midcap')) {
      fundSubType = 'Mid Cap';
    } else if (clean.includes('small cap') || clean.includes('smallcap')) {
      fundSubType = 'Small Cap';
    } else if (clean.includes('multi cap') || clean.includes('multicap')) {
      fundSubType = 'Multi Cap';
    } else if (clean.includes('flexi cap') || clean.includes('flexicap') || clean.includes('focused')) {
      fundSubType = 'Flexi Cap';
    } else if (clean.includes('elss') || clean.includes('tax saver') || clean.includes('tax saving')) {
      fundSubType = 'ELSS';
    } else if (clean.includes('index') || clean.includes('nifty') || clean.includes('sensex')) {
      fundSubType = 'Index';
    } else if (clean.includes('sectoral') || clean.includes('banking') || clean.includes('pharma') || clean.includes('infrastructure') || clean.includes('technology') || clean.includes('it fund') || clean.includes('healthcare')) {
      fundSubType = 'Sectoral';
    } else if (clean.includes('thematic') || clean.includes('dividend yield') || clean.includes('momentum') || clean.includes('value fund') || clean.includes('contra')) {
      fundSubType = 'Thematic';
    } else {
      fundSubType = 'Other';
    }
  }

  return { fundType, fundSubType };
};

// Convert CAS Date formats (e.g. 19-Mar-2026) to standard ISO YYYY-MM-DD
export const convertCasDateToISO = (dateStr) => {
  if (!dateStr) return today();
  
  const parts = dateStr.trim().split('-');
  if (parts.length === 3) {
    const dd = parseInt(parts[0], 10);
    const mon = parts[1].toLowerCase();
    const yyyy = parseInt(parts[2], 10);
    
    const months = {
      jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
      jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11
    };
    
    const monthIndex = months[mon.substring(0, 3)];
    if (monthIndex !== undefined && !isNaN(dd) && !isNaN(yyyy)) {
      const d = new Date(yyyy, monthIndex, dd);
      const pad = (num) => String(num).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }
  }
  
  try {
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      const pad = (num) => String(num).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }
  } catch {}
  
  return today();
};

// Generate standard candidate password combinations using PAN and DOB
export const generateCandidatePasswords = (pan, dob) => {
  if (!pan) return [];
  const cleanPan = pan.trim();
  const uppercasePan = cleanPan.toUpperCase();
  const lowercasePan = cleanPan.toLowerCase();
  
  const candidates = [uppercasePan, lowercasePan];
  
  if (dob) {
    const parts = dob.split('-');
    if (parts.length === 3) {
      const yyyy = parts[0];
      const mm = parts[1];
      const dd = parts[2];
      
      const ddmmyyyy = `${dd}${mm}${yyyy}`;
      const ddmmyy = `${dd}${mm}${yyyy.slice(2)}`;
      const yyyymmdd = `${yyyy}${mm}${dd}`;
      
      candidates.push(ddmmyyyy);
      candidates.push(ddmmyy);
      candidates.push(yyyymmdd);
      candidates.push(uppercasePan + yyyy);
      candidates.push(uppercasePan + dd + mm);
      candidates.push(uppercasePan + ddmmyyyy);
      candidates.push(lowercasePan + ddmmyyyy);
      candidates.push(uppercasePan + `${dd}-${mm}-${yyyy}`);
      candidates.push(uppercasePan + `${dd}/${mm}/${yyyy}`);
      candidates.push(uppercasePan + yyyymmdd);
    } else {
      const cleanDob = dob.replace(/[^0-9]/g, '');
      if (cleanDob.length === 8) {
        candidates.push(cleanDob);
        candidates.push(uppercasePan + cleanDob);
        candidates.push(lowercasePan + cleanDob);
      }
    }
  }
  
  return Array.from(new Set(candidates)).filter(Boolean);
};

