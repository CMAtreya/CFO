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
    
    // Get text section for this fund (using overlapping windows to avoid truncating data)
    // 400 characters before ISIN (for scheme name and folio) and 1000 characters after ISIN (for summary values)
    const startPos = Math.max(0, isinPos - 400);
    const endPos = Math.min(text.length, isinPos + 1200);
    const section = text.substring(startPos, endPos);
    
    // Create a cleaned version of the section text without transaction lines
    // to prevent transaction units/prices/values from matching summary labels
    const sectionLines = section.split(/\r?\n/);
    const summaryLines = sectionLines.filter(line => {
      const hasDate = line.match(/\b\d{1,2}[\/\-](?:\d{1,2}|[A-Za-z]{3})[\/\-]\d{2,4}\b/);
      if (hasDate) {
        if (line.match(/\bNAV\b/i)) return true;
        return false;
      }
      return true;
    });
    const cleanSection = summaryLines.join('\n');
    
    // Robust Folio Number Extraction
    let folioNo = '';
    
    // Strategy 1: Look for explicit "Folio" labels (most reliable)
    const explicitFolioMatch = section.match(/(?:Folio|Folio\s*No\.?|Folio\s*Number|Account\s*No\.?)\s*:?\s*\b(\d+[\/\-]\d+|\d{7,15})\b/i);
    if (explicitFolioMatch) {
      folioNo = explicitFolioMatch[1];
    }
    
    // Strategy 2: Original lookahead pattern
    if (!folioNo) {
      const folioMatch = section.match(/\b(\d+\/\d+|\d{7,15})\b(?=[\s\S]*?INF)/);
      if (folioMatch) {
        folioNo = folioMatch[1];
      }
    }
    
    // Strategy 3: Tabular row matches that contain folio numbers
    if (!folioNo) {
      const nsdlRowPattern = /\b(\d{7,15})\s+([\d,]+\.?\d*)\s+([\d,]+\.?\d*)/;
      const nsdlMatch = section.match(nsdlRowPattern);
      if (nsdlMatch) {
        folioNo = nsdlMatch[1];
      }
    }

    // Strategy 4: Find any folio-like number near the ISIN (digits with slash or 7-15 digits)
    if (!folioNo) {
      const generalMatch = section.match(/\b\d+\/\d+\b|\b\d{7,15}\b/g);
      if (generalMatch) {
        // Filter out dates (like 2026/03/19) and long decimals or PANs
        const valid = generalMatch.filter(m => {
          if (m.match(/^\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4}$/)) return false;
          if (m.length < 5) return false;
          return true;
        });
        if (valid.length > 0) {
          folioNo = valid[0];
        }
      }
    }

    // Robust Scheme Name Extraction
    let schemeName = '';
    
    // Strategy 1: Look for explicit "Scheme" labels
    const schemeLabelMatch = section.match(/(?:Scheme|Scheme\s*Name|Fund\s*Name)\s*:?\s*([^\n\r]+)/i);
    if (schemeLabelMatch) {
      schemeName = schemeLabelMatch[1].trim();
      schemeName = schemeName.replace(/(?:ISIN|Folio|Registrar|Closing|Current|Value)[\s\S]*/i, '').trim();
    }
    
    // Strategy 2: NSDL e-CAS Tabular scheme name extraction
    if (!schemeName && folioNo) {
      // Find the text between ISIN and Folio number
      const isinIdx = section.indexOf(isin);
      const folioIdx = section.indexOf(folioNo);
      if (isinIdx >= 0 && folioIdx > isinIdx) {
        let middleText = section.substring(isinIdx + isin.length, folioIdx).trim();
        middleText = middleText.replace(/^\b\d+\b/g, '').trim(); // Remove UCC
        middleText = middleText.replace(/(?:Sub Total|Total|UCC|Folio|No\.)[\s\S]*/i, '').trim();
        middleText = middleText.replace(/\s+/g, ' ');
        if (middleText && middleText.length > 5) {
          schemeName = middleText;
        }
      }
    }
    
    // Strategy 3: General tabular name match (Text preceding the folio number on the same line)
    if (!schemeName && folioNo) {
      const escapedFolio = folioNo.replace(/\//g, '\\/');
      const tabularNamePattern = new RegExp(`(?:^|\\n|\\s)\\s*([A-Za-z][A-Za-z0-9\\s,\\-\\(\\)\&]+?)\\s+\\b${escapedFolio}\\b`, 'i');
      const tabularNameMatch = section.match(tabularNamePattern);
      if (tabularNameMatch) {
        schemeName = tabularNameMatch[1].trim();
      }
    }

    // Strategy 4: Line search near ISIN
    if (!schemeName) {
      const lines = section.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
      const isinLineIdx = lines.findIndex(l => l.includes(isin));
      if (isinLineIdx >= 0) {
        const candidates = [];
        if (isinLineIdx > 0) candidates.push(lines[isinLineIdx - 1]);
        candidates.push(lines[isinLineIdx]);
        if (isinLineIdx < lines.length - 1) candidates.push(lines[isinLineIdx + 1]);
        
        for (let cand of candidates) {
          cand = cand.replace(isin, '').trim();
          cand = cand.replace(/(?:Folio|No\.|Registrar|Closing|Current|Value)[\s\S]*/i, '').trim();
          cand = cand.replace(/^(?:Scheme|Name|Description)\s*:?/i, '').trim();
          if (cand.match(/(?:Fund|Growth|Direct|Plan|Option|Dividend|Equity|Debt|Hybrid)/i) && cand.length > 8) {
            schemeName = cand;
            break;
          }
        }
      }
    }

    // Fallback: If still not found, search generally for uppercase words indicating a fund house name
    if (!schemeName) {
      const generalTabularMatch = section.match(/([A-Za-z][A-Za-z0-9\s,\-\(\)\&]+?)\s+\b(\d+\/\d+|\d{7,})\b/);
      if (generalTabularMatch) {
        schemeName = generalTabularMatch[1].trim();
        folioNo = folioNo || generalTabularMatch[2];
      }
    }

    if (schemeName) {
      // Clean up common leftovers
      schemeName = schemeName.replace(/(?:Folio|No\.|Registrar|Closing|ISIN|UCC)[\s\S]*/i, '').trim();
      schemeName = schemeName.replace(/[\*\#]+$/g, '').trim();
    }
    
    const afterISIN = section.substring(section.indexOf(isin) + isin.length);
    
    let costValue = 0;
    let units = 0;
    let nav = 0;
    let marketValue = 0;
    let foundValues = false;

    // Strategy 1: Tabular Row Match (6-7 columns format, e.g. CAMS or NSDL tabular rows)
    if (folioNo) {
      const escapedFolio = folioNo.replace(/\//g, '\\/');
      // Tabular regex matching folio followed by multiple numeric fields
      const tabPattern = new RegExp(`\\b${escapedFolio}\\b\\s+([\\d,]+\\.\\d+)\\s+([\\d,]+\\.\\d+)\\s+([\\d,]+\\.\\d+)(?:\\s+([\\d,]+\\.\\d+)\\s+([\\d,]+\\.\\d+))?`, 'i');
      const tabMatch = section.match(tabPattern);
      if (tabMatch) {
        units = parseFloat(tabMatch[1].replace(/,/g, ''));
        // If we have 5 matched groups, it means we have 5 columns of numbers
        if (tabMatch[4] && tabMatch[5]) {
          // Format: Folio Units Price Cost NAV Value
          costValue = parseFloat(tabMatch[3].replace(/,/g, ''));
          nav = parseFloat(tabMatch[4].replace(/,/g, ''));
          marketValue = parseFloat(tabMatch[5].replace(/,/g, ''));
        } else {
          // Format: Folio Units NAV Value
          nav = parseFloat(tabMatch[2].replace(/,/g, ''));
          marketValue = parseFloat(tabMatch[3].replace(/,/g, ''));
          
          // Try to sum transactions first for costValue
          const txMatches = [...section.matchAll(/(?:Purchase|SIP Purchase|Subscription|Switch-In|Switch In)\s+(\d{1,3}(?:,\d{2,3})*(?:\.\d+)?)/gi)];
          if (txMatches.length > 0) {
            costValue = txMatches.reduce((sum, m) => sum + parseFloat(m[1].replace(/,/g, '')), 0);
          } else {
            costValue = marketValue;
          }
        }
        foundValues = true;
      }
    }

    // Strategy 2: NSDL tabular specific parser fallback
    if (!foundValues) {
      const nsdlRowPattern = /\b(\d{7,15})\s+([\d,]+\.?\d*)\s+([\d,]+\.?\d*)\s+([\d,]+\.?\d*)\s+([\d,]+\.?\d*)\s+([\d,]+\.?\d*)\s+(-?[\d,]+\.?\d*)\b/;
      const nsdlMatch = section.match(nsdlRowPattern);
      if (nsdlMatch) {
        folioNo = folioNo || nsdlMatch[1];
        units = parseFloat(nsdlMatch[2].replace(/,/g, ''));
        costValue = parseFloat(nsdlMatch[4].replace(/,/g, ''));
        nav = parseFloat(nsdlMatch[5].replace(/,/g, ''));
        marketValue = parseFloat(nsdlMatch[6].replace(/,/g, ''));
        foundValues = true;
      }
    }

    // Strategy 3: Label-based regexes (summary lines) - highly reliable, run before general heuristics
    if (!foundValues) {
      // Units from summary line
      const unitsMatches = [
        cleanSection.match(/(?:Closing|Balance|Units?|Qty|Quantity|Volume)\s*(?:Balance|Units?)?\s*:?\s*\b(\d{1,3}(?:,\d{2,3})*\.\d+|\d+\.\d{3,4})\b/i),
        cleanSection.match(/\b(\d{1,3}(?:,\d{2,3})*\.\d{3,4})\b/i)
      ];
      for (const m of unitsMatches) {
        if (m) {
          units = parseFloat(m[1].replace(/,/g, ''));
          break;
        }
      }

      // NAV from summary line
      const navMatches = [
        cleanSection.match(/NAV\s*(?:\([^\)]+\))?\s*:?\s*\b(\d{1,3}(?:,\d{2,3})*\.\d+)\b/i),
        cleanSection.match(/\bNAV\b\s*:?\s*(\d+\.\d+)/i)
      ];
      for (const m of navMatches) {
        if (m) {
          nav = parseFloat(m[1].replace(/,/g, ''));
          break;
        }
      }

      // Market Value from summary line
      const mvMatches = [
        cleanSection.match(/(?:Current|Market|Valuation)?\s*Value\s*:?\s*\b(\d{1,3}(?:,\d{2,3})*\.\d{2})\b/i),
        cleanSection.match(/(?:Current\s+Value|Market\s+Value|Valuation)\s*:?\s*([\d,]+\.\d+)/i)
      ];
      for (const m of mvMatches) {
        if (m) {
          marketValue = parseFloat(m[1].replace(/,/g, ''));
          break;
        }
      }

      // Cost Value from summary line
      const cvMatches = [
        cleanSection.match(/Cost\s+Value\s*:?\s*\b(\d{1,3}(?:,\d{2,3})*\.\d{2})\b/i),
        cleanSection.match(/(?:Cost\s+Value|Invested\s+Value|Amount\s+Invested)\s*:?\s*([\d,]+\.\d+)/i)
      ];
      for (const m of cvMatches) {
        if (m) {
          costValue = parseFloat(m[1].replace(/,/g, ''));
          break;
        }
      }

      if (units > 0) {
        foundValues = true;
        if (!nav && marketValue) nav = marketValue / units;
        if (!marketValue && nav) marketValue = units * nav;
        if (!costValue) {
          // Fallback: Sum transaction purchase amounts
          const txMatches = [...section.matchAll(/(?:Purchase|SIP Purchase|Subscription|Switch-In|Switch In)\s+(\d{1,3}(?:,\d{2,3})*(?:\.\d+)?)/gi)];
          if (txMatches.length > 0) {
            costValue = txMatches.reduce((sum, m) => sum + parseFloat(m[1].replace(/,/g, '')), 0);
          } else {
            costValue = marketValue;
          }
        }
      }
    }

    // Strategy 4: Flexible line numbers extraction (for any standard CAMS/CDSL row format)
    if (!foundValues) {
      const lines = cleanSection.split(/\r?\n/);
      for (const line of lines) {
        // Skip transaction history rows (which usually start with a date like DD/MM/YYYY)
        if (line.match(/^\s*\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/)) continue;
        
        // Find all decimal numbers in the line supporting Indian/Western commas
        const numMatches = line.match(/(?<!\d)(?:\d{1,3}(?:,\d{2,3})*|\d+)\.\d+/g);
        if (numMatches && numMatches.length >= 2) {
          const vals = numMatches.map(n => parseFloat(n.replace(/,/g, '')));
          const hasFolio = folioNo && line.includes(folioNo);
          
          if (hasFolio || line.match(/(?:Closing|Balance|NAV|Value|Units)/i) || numMatches.length >= 3) {
            // Clean values from dates/folio
            const cleanNums = vals.filter(n => {
              if (folioNo && n === parseFloat(folioNo.replace(/[^0-9]/g, ''))) return false;
              if (n >= 1990 && n <= 2100) return false; // Date year filter
              return true;
            });

            if (cleanNums.length >= 4) {
              // units is typically first or has 3 decimals
              let unitsIdx = numMatches.findIndex(m => m.match(/\.\d{3}$/));
              if (unitsIdx === -1) unitsIdx = 0;
              units = cleanNums[unitsIdx];
              
              const remainingVals = cleanNums.filter((_, idx) => idx !== unitsIdx);
              marketValue = Math.max(...remainingVals);
              
              // Remove exactly one occurrence of marketValue
              const marketValueIdx = remainingVals.indexOf(marketValue);
              const otherVals = remainingVals.filter((_, idx) => idx !== marketValueIdx);
              
              if (otherVals.length > 0) {
                const secondMax = Math.max(...otherVals);
                if (secondMax > 100) {
                  costValue = secondMax;
                  const navVals = otherVals.filter(v => v !== secondMax);
                  nav = navVals.length > 0 ? navVals[0] : marketValue / units;
                } else {
                  nav = secondMax;
                  costValue = marketValue;
                }
              } else {
                costValue = marketValue;
                nav = marketValue / units;
              }
              foundValues = true;
              break;
            } else if (cleanNums.length === 3) {
              units = cleanNums[0];
              nav = cleanNums[1];
              marketValue = cleanNums[2];
              
              // Try to sum transactions first for costValue
              const txMatches = [...section.matchAll(/(?:Purchase|SIP Purchase|Subscription|Switch-In|Switch In)\s+(\d{1,3}(?:,\d{2,3})*(?:\.\d+)?)/gi)];
              if (txMatches.length > 0) {
                costValue = txMatches.reduce((sum, m) => sum + parseFloat(m[1].replace(/,/g, '')), 0);
              } else {
                costValue = marketValue;
              }
              foundValues = true;
              break;
            } else if (cleanNums.length === 2 && units > 0) {
              // If units is already matched from elsewhere, remaining two are NAV and Value
              marketValue = Math.max(...cleanNums);
              nav = Math.min(...cleanNums);
              costValue = marketValue;
              foundValues = true;
              break;
            }
          }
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
};;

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

