// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Consolidated Account Statement (CAS) PDF Parser Engine
// Supports CAMS, KFintech/KFinKart, CDSL, NSDL, MFCentral, and Broker CAS statements
// ═══════════════════════════════════════════════════════════════════════════════

const { PDFDocument } = require('pdf-lib');
const pdfParse = require('pdf-parse');

/**
 * Infer category and fund type from scheme name
 */
function inferCategoryFromName(schemeName = '') {
  const name = String(schemeName || '').toLowerCase();

  let fundType = 'Equity';
  let fundSubType = 'Flexi Cap';

  if (name.includes('debt') || name.includes('bond') || name.includes('gilt') || name.includes('liquid') || 
      name.includes('overnight') || name.includes('money market') || name.includes('credit risk') || 
      name.includes('corporate bond') || name.includes('short duration') || name.includes('banking & psu') || 
      name.includes('banking and psu') || name.includes('floater') || name.includes('floating rate') || 
      name.includes('treasury') || name.includes('dynamic bond') || name.includes('ultra short') || 
      name.includes('low duration') || name.includes('medium duration') || name.includes('long duration') ||
      name.includes('fixed maturity') || name.includes('fmp') || name.includes('income fund') ||
      name.includes('accrual fund') || name.includes('g-sec')) {
    fundType = 'Debt';
    if (name.includes('liquid') || name.includes('cash fund')) fundSubType = 'Liquid';
    else if (name.includes('overnight')) fundSubType = 'Overnight';
    else if (name.includes('gilt') || name.includes('g-sec') || name.includes('treasury')) fundSubType = 'Gilt';
    else if (name.includes('corporate bond')) fundSubType = 'Corporate Bond';
    else if (name.includes('short duration')) fundSubType = 'Short Duration';
    else if (name.includes('ultra short')) fundSubType = 'Ultra Short Duration';
    else if (name.includes('low duration')) fundSubType = 'Low Duration';
    else if (name.includes('money market')) fundSubType = 'Money Market';
    else if (name.includes('credit risk')) fundSubType = 'Credit Risk';
    else if (name.includes('dynamic bond')) fundSubType = 'Dynamic Bond';
    else if (name.includes('banking & psu') || name.includes('banking and psu')) fundSubType = 'Banking & PSU';
    else if (name.includes('floater') || name.includes('floating rate')) fundSubType = 'Floating Rate';
    else fundSubType = 'Debt General';
  } else if (name.includes('hybrid') || name.includes('balanced') || name.includes('arbitrage') || 
             name.includes('multi asset') || name.includes('multi-asset') || name.includes('equity savings') || 
             name.includes('dynamic asset') || name.includes('dynamic asset allocation') || 
             name.includes('balanced advantage') || name.includes('baf')) {
    fundType = 'Hybrid';
    if (name.includes('arbitrage')) fundSubType = 'Arbitrage';
    else if (name.includes('balanced advantage') || name.includes('dynamic asset') || name.includes('baf')) fundSubType = 'Balanced Advantage';
    else if (name.includes('multi asset') || name.includes('multi-asset')) fundSubType = 'Multi Asset';
    else if (name.includes('equity savings')) fundSubType = 'Equity Savings';
    else if (name.includes('conservative')) fundSubType = 'Conservative Hybrid';
    else fundSubType = 'Aggressive Hybrid';
  } else if (name.includes('gold') || name.includes('silver') || name.includes('commodity') || name.includes('commodities')) {
    fundType = 'Commodity';
    fundSubType = name.includes('silver') ? 'Silver ETF / Fund' : 'Gold ETF / Fund';
  } else if (name.includes('global') || name.includes('international') || name.includes('nasdaq') || 
             name.includes('us equity') || name.includes('world') || name.includes('greater china') || 
             name.includes('asian') || name.includes('europe') || name.includes('fund of fund') ||
             name.includes('fof') || name.includes('offshore') || name.includes('overseas')) {
    fundType = 'International';
    fundSubType = 'International / Global Feeder';
  } else {
    // Equity sub-categories
    fundType = 'Equity';
    if (name.includes('small cap') || name.includes('smallcap') || name.includes('small-cap') || name.includes('emerging bluechip')) fundSubType = 'Small Cap';
    else if (name.includes('large & mid') || name.includes('large and mid') || name.includes('large & midcap')) fundSubType = 'Large & Mid Cap';
    else if (name.includes('mid cap') || name.includes('midcap') || name.includes('mid-cap') || name.includes('emerging equities') || name.includes('mid-cap')) fundSubType = 'Mid Cap';
    else if (name.includes('large cap') || name.includes('largecap') || name.includes('large-cap') || name.includes('bluechip') || name.includes('top 100') || name.includes('frontline') || name.includes('top 200')) fundSubType = 'Large Cap';
    else if (name.includes('elss') || name.includes('tax saver') || name.includes('tax advantage') || name.includes('tax relief') || name.includes('long term equity')) fundSubType = 'ELSS (Tax Saver)';
    else if (name.includes('index') || name.includes('nifty') || name.includes('sensex') || name.includes('etf')) fundSubType = 'Index / ETF';
    else if (name.includes('focused') || name.includes('focus 25') || name.includes('focus 30') || name.includes('focused equity')) fundSubType = 'Focused';
    else if (name.includes('value') || name.includes('contra') || name.includes('special situations')) fundSubType = 'Value / Contra';
    else if (name.includes('multicap') || name.includes('multi cap') || name.includes('multi-cap')) fundSubType = 'Multi Cap';
    else if (name.includes('dividend yield') || name.includes('dividend opportunity')) fundSubType = 'Dividend Yield';
    else if (name.includes('pharma') || name.includes('healthcare') || name.includes('tech') || name.includes('technology') || 
             name.includes('infra') || name.includes('infrastructure') || name.includes('banking') || name.includes('financial') || 
             name.includes('energy') || name.includes('consumption') || name.includes('consumer') || name.includes('manufacturing') || 
             name.includes('services') || name.includes('auto') || name.includes('realty') || name.includes('defence') || 
             name.includes('defense') || name.includes('business cycle') || name.includes('transportation') || name.includes('digital')) {
      fundSubType = 'Sectoral / Thematic';
    } else {
      fundSubType = 'Flexi Cap';
    }
  }

  return { fundType, fundSubType };
}

/**
 * Infer AMC / Fund House from scheme name or text
 */
function inferAMCOrFundHouse(text = '') {
  const amcPatterns = [
    { regex: /hdfc/i, name: 'HDFC Mutual Fund' },
    { regex: /icici\s*pru|icici\s*prudential|icici/i, name: 'ICICI Prudential Mutual Fund' },
    { regex: /\bsbi\b|state\s*bank\s*of\s*india/i, name: 'SBI Mutual Fund' },
    { regex: /nippon|reliance\s*mutual|reliance/i, name: 'Nippon India Mutual Fund' },
    { regex: /kotak/i, name: 'Kotak Mahindra Mutual Fund' },
    { regex: /axis/i, name: 'Axis Mutual Fund' },
    { regex: /parag\s*parikh|ppfas/i, name: 'PPFAS Mutual Fund' },
    { regex: /mirae/i, name: 'Mirae Asset Mutual Fund' },
    { regex: /\bquant\b/i, name: 'Quant Mutual Fund' },
    { regex: /\buti\b/i, name: 'UTI Mutual Fund' },
    { regex: /\bdsp\b/i, name: 'DSP Mutual Fund' },
    { regex: /aditya\s*birla|absl|birla\s*sun\s*life|birla/i, name: 'Aditya Birla Sun Life Mutual Fund' },
    { regex: /tata/i, name: 'Tata Mutual Fund' },
    { regex: /franklin\s*templeton|franklin/i, name: 'Franklin Templeton Mutual Fund' },
    { regex: /invesco/i, name: 'Invesco Mutual Fund' },
    { regex: /motilal\s*oswal|motilal/i, name: 'Motilal Oswal Mutual Fund' },
    { regex: /canara\s*robeco|canara/i, name: 'Canara Robeco Mutual Fund' },
    { regex: /bandhan|idfc/i, name: 'Bandhan Mutual Fund' },
    { regex: /sundaram/i, name: 'Sundaram Mutual Fund' },
    { regex: /pgim/i, name: 'PGIM India Mutual Fund' },
    { regex: /whiteoak|white\s*oak/i, name: 'WhiteOak Capital Mutual Fund' },
    { regex: /mahindra\s*manulife|manulife/i, name: 'Mahindra Manulife Mutual Fund' },
    { regex: /edelweiss/i, name: 'Edelweiss Mutual Fund' },
    { regex: /groww/i, name: 'Groww Mutual Fund' },
    { regex: /zerodha/i, name: 'Zerodha Fund House' },
    { regex: /navi/i, name: 'Navi Mutual Fund' },
    { regex: /hsbc/i, name: 'HSBC Mutual Fund' },
    { regex: /baroda\s*bnp|bnp\s*paribas|baroda/i, name: 'Baroda BNP Paribas Mutual Fund' },
    { regex: /union/i, name: 'Union Mutual Fund' },
    { regex: /samco/i, name: 'Samco Mutual Fund' },
    { regex: /helios/i, name: 'Helios Mutual Fund' },
    { regex: /trust\s*mutual|trust\s*amc|trust/i, name: 'Trust Mutual Fund' },
    { regex: /360\s*one|iifl/i, name: '360 ONE Mutual Fund' },
    { regex: /quantum\s*mutual|quantum\s*amc|quantum/i, name: 'Quantum Mutual Fund' },
    { regex: /lic\s*mutual|lic\s*mf|lic/i, name: 'LIC Mutual Fund' },
    { regex: /iti\s*mutual|iti\s*amc|iti/i, name: 'ITI Mutual Fund' },
    { regex: /taurus/i, name: 'Taurus Mutual Fund' },
    { regex: /jm\s*financial|jm/i, name: 'JM Financial Mutual Fund' },
    { regex: /shriram/i, name: 'Shriram Mutual Fund' },
    { regex: /bank\s*of\s*india|boi\s*axa|boi\s*mf|boi/i, name: 'Bank of India Mutual Fund' },
    { regex: /bajaj\s*finserv|bajaj/i, name: 'Bajaj Finserv Mutual Fund' },
    { regex: /old\s*bridge/i, name: 'Old Bridge Mutual Fund' },
    { regex: /capitalmind/i, name: 'Capitalmind Mutual Fund' },
    { regex: /unifi/i, name: 'Unifi Mutual Fund' }
  ];

  for (const item of amcPatterns) {
    if (item.regex.test(text)) return item.name;
  }

  const match = String(text || '').match(/^([A-Za-z0-9&]+)\s+/);
  if (match && match[1].length > 2 && !/mutual|fund|scheme|folio|statement|cams|kfin/i.test(match[1])) {
    return `${match[1]} Mutual Fund`;
  }
  return 'Mutual Fund Trust';
}

/**
 * Clean and format scheme name
 */
function cleanSchemeName(rawName = '') {
  let name = String(rawName || '')
    .replace(/^scheme\s*(?:name|description)?\s*[:\-]?\s*/i, '')
    .replace(/\(isin\s*[:\-]?\s*[A-Za-z0-9]+\)/gi, '')
    .replace(/isin\s*[:\-]?\s*[A-Za-z0-9]+/gi, '')
    .replace(/registrar\s*[:\-]?\s*(cams|kfintech|karvy|franklin|ft|mfs)/gi, '')
    .replace(/advisor\s*[:\-]?\s*[A-Za-z0-9\s()/\-]+/gi, '')
    .replace(/arn\s*[:\-]?\s*[A-Za-z0-9\-]+/gi, '')
    .replace(/ucc\s*[:\-]?\s*[A-Za-z0-9\-]+/gi, '')
    .replace(/sub\s*total[\s\S]*/i, '')
    .replace(/closing\s*balance[\s\S]*/i, '')
    .replace(/folio\s*no[\s\S]*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  name = name.replace(/^[-–—:,.\s]+|[-–—:,.\s]+$/g, '').trim();
  return name;
}

/**
 * Clean Folio number
 */
function cleanFolioNumber(rawFolio = '') {
  if (!rawFolio) return 'N/A';
  let folio = String(rawFolio)
    .replace(/^folio\s*(?:no|number|#)?\s*[:\-.]?\s*/i, '')
    .replace(/^account\s*(?:no|number|#)?\s*[:\-.]?\s*/i, '')
    .replace(/[\s\t]+/g, '')
    .trim();
  folio = folio.replace(/^[/\-]+|[/\-]+$/g, '');
  return folio || 'N/A';
}

/**
 * Extract transactions from a block of lines
 */
function extractTransactions(blockLines) {
  const fullText = Array.isArray(blockLines) ? blockLines.join('\n') : blockLines;
  const transactions = [];

  const txnRegex = /(\d{1,2}[-/][A-Za-z]{3}[-/]\d{2,4}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\s+([A-Za-z0-9\s.,&/\-_()]+?)\s+\(?([0-9,]+\.?\d*)\)?\s+\(?([0-9,]+\.?\d*)\)?\s+\(?([0-9,]+\.?\d*)\)?\s+\(?([0-9,]+\.?\d*)\)?/g;

  let match;
  while ((match = txnRegex.exec(fullText)) !== null) {
    const [fullMatch, dateStr, desc, amountStr, unitsStr, navStr, balUnitsStr] = match;
    const isRedemption = /redeem|redemption|switch\s*out|sell|payout|repurchase|reversal/i.test(desc) || fullMatch.includes('(');
    
    const amount = parseFloat(amountStr.replace(/,/g, '')) || 0;
    let units = parseFloat(unitsStr.replace(/,/g, '')) || 0;
    if (isRedemption && units > 0) units = -units;
    const nav = parseFloat(navStr.replace(/,/g, '')) || 0;
    const balanceUnits = parseFloat(balUnitsStr.replace(/,/g, '')) || 0;

    transactions.push({
      date: dateStr,
      description: desc.trim(),
      amount: Math.abs(amount),
      units,
      nav,
      balanceUnits
    });
  }

  return transactions;
}

/**
 * Aggregate transactions to calculate current units, total cost, and weighted average NAV
 */
function aggregateTransactionsToHolding(transactions, closingUnitsFallback = 0, costValueFallback = 0) {
  let totalUnits = 0;
  let totalInvested = 0;
  let firstPurchaseDate = null;
  let sipAmounts = [];

  if (transactions && transactions.length > 0) {
    transactions.forEach(txn => {
      if (txn.units > 0) {
        totalUnits += txn.units;
        const purchaseCost = txn.amount > 0 ? txn.amount : (txn.units * txn.nav);
        totalInvested += purchaseCost;
        if (txn.amount > 0) sipAmounts.push(txn.amount);
        if (!firstPurchaseDate) firstPurchaseDate = txn.date;
      } else if (txn.units < 0) {
        const redeemedUnits = Math.abs(txn.units);
        const avgNavSoFar = totalUnits > 0 ? (totalInvested / totalUnits) : txn.nav;
        totalUnits -= redeemedUnits;
        totalInvested -= (redeemedUnits * avgNavSoFar);
        if (totalUnits < 0) totalUnits = 0;
        if (totalInvested < 0) totalInvested = 0;
      }
    });

    const lastTxn = transactions[transactions.length - 1];
    if (lastTxn && lastTxn.balanceUnits > 0) {
      totalUnits = lastTxn.balanceUnits;
    }
  }

  if (totalUnits <= 0 && closingUnitsFallback > 0) {
    totalUnits = closingUnitsFallback;
  }
  if (totalInvested <= 0 && costValueFallback > 0) {
    totalInvested = costValueFallback;
  }

  const avgNav = totalUnits > 0 && totalInvested > 0 ? (totalInvested / totalUnits) : 0;
  const inferredSip = sipAmounts.length > 1 ? sipAmounts[sipAmounts.length - 1] : 0;

  return {
    currentUnits: Math.round(totalUnits * 1000) / 1000,
    avgPurchaseNav: Math.round(avgNav * 10000) / 10000,
    totalInvested: Math.round(totalInvested * 100) / 100,
    firstPurchaseDate,
    inferredSip
  };
}

/**
 * Parse NSDL / CDSL / Summary Table Format
 */
function parseTabularCAS(lines) {
  const schemes = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const isinMatch = line.match(/\b(INF[A-Za-z0-9]{9})\b/i);
    if (!isinMatch) continue;

    const isin = isinMatch[1].toUpperCase();
    
    let combinedLine = line;
    if (i + 1 < lines.length && !lines[i + 1].match(/\bINF[A-Za-z0-9]{9}\b/i)) {
      combinedLine += ' ' + lines[i + 1];
      if (i + 2 < lines.length && !lines[i + 2].match(/\bINF[A-Za-z0-9]{9}\b/i) && !lines[i + 2].match(/Total|Sub\s*Total/i)) {
        combinedLine += ' ' + lines[i + 2];
      }
    }

    const isinIdx = combinedLine.toUpperCase().indexOf(isin);
    const afterIsin = combinedLine.substring(isinIdx + isin.length).trim();

    const numberMatches = afterIsin.match(/([0-9,]+\.\d{2,4}|[0-9,]{3,}\.\d+)/g) || afterIsin.match(/([0-9,]+\.\d{2,4}|[0-9,]{4,})/g);
    if (!numberMatches || numberMatches.length < 2) continue;

    const nums = numberMatches.map(n => parseFloat(n.replace(/,/g, ''))).filter(n => !isNaN(n) && n > 0);
    if (nums.length < 2) continue;

    let units = 0;
    let nav = 0;
    let marketValue = 0;
    let costValue = 0;

    if (nums.length >= 4) {
      units = nums[0];
      nav = nums[nums.length - 2] > 0 && nums[nums.length - 2] < nums[nums.length - 1] ? nums[nums.length - 2] : nums[1];
      marketValue = nums[nums.length - 1] > nums[0] ? nums[nums.length - 1] : nums[nums.length - 2];
      costValue = nums[2] > 0 && nums[2] !== nav ? nums[2] : (nums[nums.length - 1] || marketValue);
      if (marketValue < 100 && nums[nums.length - 1] > 100) marketValue = nums[nums.length - 1];
    } else if (nums.length === 3) {
      units = nums[0];
      nav = nums[1];
      marketValue = nums[2];
      costValue = marketValue;
    } else if (nums.length === 2) {
      units = nums[0];
      nav = nums[1];
      marketValue = Math.round(units * nav * 100) / 100;
      costValue = marketValue;
    }

    if (units <= 0) continue;

    const firstNumStr = numberMatches[0];
    const numStartIndex = afterIsin.indexOf(firstNumStr);
    let textPart = numStartIndex !== -1 ? afterIsin.substring(0, numStartIndex).trim() : afterIsin;

    let folioNo = 'N/A';
    let schemeName = textPart;

    const folioMatch = textPart.match(/([0-9_/\-]{5,30})$/) || combinedLine.match(/folio\s*(?:no|number|#)?\s*[:\-.]?\s*([A-Za-z0-9_/\-]+)/i);
    if (folioMatch) {
      folioNo = folioMatch[1].trim();
      if (textPart.endsWith(folioMatch[0])) {
        schemeName = textPart.substring(0, textPart.length - folioMatch[0].length).trim();
      }
    }

    schemeName = cleanSchemeName(schemeName);
    if (!schemeName || schemeName.length < 3) {
      schemeName = `Mutual Fund (${isin})`;
    }

    const amc = inferAMCOrFundHouse(schemeName);
    const { fundType, fundSubType } = inferCategoryFromName(schemeName);
    const avgNav = costValue > 0 && units > 0 ? (costValue / units) : nav;
    const gain = marketValue - costValue;
    const gainPct = costValue > 0 ? (gain / costValue) * 100 : 0;

    schemes.push({
      id: `cas_mf_tab_${Date.now()}_${schemes.length}`,
      fundName: schemeName,
      schemeName: schemeName,
      fundHouse: amc,
      folioNo: cleanFolioNumber(folioNo),
      isin: isin,
      fundType,
      fundSubType,
      unitBalance: Math.round(units * 1000) / 1000,
      avgPurchaseNav: Math.round(avgNav * 10000) / 10000,
      costValue: Math.round(costValue * 100) / 100,
      nav: Math.round(nav * 10000) / 10000,
      marketValue: Math.round(marketValue * 100) / 100,
      gain: Math.round(gain * 100) / 100,
      gainPct: Math.round(gainPct * 100) / 100,
      investmentType: 'Lumpsum',
      sipAmount: 0,
      firstPurchaseDate: '',
      transactionCount: 1
    });
  }

  return schemes;
}

/**
 * Main parser logic for CAS raw text
 */
function extractCASData(rawText = '') {
  if (!rawText || typeof rawText !== 'string') {
    return { isValidCAS: false, error: 'Empty statement text' };
  }

  const normalizedText = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/[\f\v]/g, '\n');

  const lines = normalizedText.split('\n').map(l => l.trim()).filter(Boolean);

  const isLikelyCAS = /consolidated\s*account\s*statement|folio|cams|kfin|karvy|cdsl|nsdl|mfcentral|mutual\s*fund|closing\s*balance|unit\s*balance|nav|valuation|\bINF[A-Za-z0-9]{9}\b/i.test(normalizedText);
  if (!isLikelyCAS) {
    return { isValidCAS: false, error: 'The uploaded file does not appear to be a recognized Mutual Fund CAS statement.' };
  }

  let investorName = '';
  let statementPeriod = '';
  let pan = '';

  for (let i = 0; i < Math.min(lines.length, 100); i++) {
    const line = lines[i];
    if (!investorName) {
      const nameMatch = line.match(/(?:investor\s*name|holder\s*name|client\s*name|name\s*of\s*(?:the\s*)?investor|name\s*of\s*(?:the\s*)?holder|investor|holder|name)\s*[:\-]\s*([A-Za-z\s.]{3,40})/i) || 
                         line.match(/^(?:mr\.|mrs\.|ms\.|dr\.)\s+([A-Za-z\s.]{3,40})$/i);
      if (nameMatch && !/statement|consolidated|cams|kfintech|nsdl|cdsl|mfcentral|portfolio|summary/i.test(nameMatch[1])) {
        investorName = nameMatch[1].trim();
      }
    }
    if (!pan) {
      const panMatch = line.match(/\b([A-Z]{5}[0-9]{4}[A-Z])\b/);
      if (panMatch) pan = panMatch[1];
    }
    if (!statementPeriod) {
      const periodMatch = line.match(/(?:period|statement\s*period|as\s*on|for\s*the\s*period|valuation\s*as\s*on)\s*[:\-]?\s*([0-9A-Za-z\s\-_/]+to[0-9A-Za-z\s\-_/]+|[0-9A-Za-z\s\-_/]{6,30})/i);
      if (periodMatch) statementPeriod = periodMatch[1].trim();
    }
  }

  // ─── STRATEGY 1: Block-Based Section Extraction (MFCentral, CAMS, KFintech) ─
  const schemeBlocks = [];
  let currentBlock = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    
    const isFolioStart = /(?:folio|account)\s*(?:no|number|#)?\s*[:\-.]?\s*[A-Za-z0-9_/\-]+/i.test(line);
    const isSchemeHeading = /^scheme\s*(?:name|description)?\s*[:\-]/i.test(line);
    const isAmcHeading = /^[A-Za-z0-9&\s]+\s+Mutual\s+Fund\s*$/i.test(line) && line.length < 50;

    if ((isFolioStart || isSchemeHeading || isAmcHeading) && currentBlock.length > 2) {
      schemeBlocks.push(currentBlock);
      currentBlock = [line];
    } else {
      currentBlock.push(line);
    }
  }
  if (currentBlock.length > 0) {
    schemeBlocks.push(currentBlock);
  }

  const blockSchemes = [];

  schemeBlocks.forEach((block, bIdx) => {
    const blockText = block.join('\n');

    let folioNumber = '';
    const folioMatch = blockText.match(/(?:folio|account)\s*(?:no|number|#)?\s*[:\-.]?\s*([0-9A-Za-z_/\-]+(?:\s*[/\-]\s*[0-9A-Za-z_/\-]+)*)/i);
    if (folioMatch) {
      folioNumber = folioMatch[1].trim().replace(/\s+/g, '');
    }

    let isin = '';
    const isinMatch = blockText.match(/\b(INF[A-Za-z0-9]{9})\b/i);
    if (isinMatch) isin = isinMatch[1].toUpperCase();

    let schemeName = '';

    const explicitSchemeMatch = blockText.match(/(?:scheme\s*name|scheme\s*description|fund\s*name|scheme)\s*[:\-]\s*([^\n\r]+)/i);
    if (explicitSchemeMatch) {
      const cand = explicitSchemeMatch[1].trim();
      if (!/folio|registrar|isin|closing|balance/i.test(cand) && cand.length > 5) {
        schemeName = cleanSchemeName(cand);
      }
    }

    if (!schemeName) {
      const prevBlock = bIdx > 0 ? schemeBlocks[bIdx - 1] : [];
      const prevTail = prevBlock.slice(-3);
      const candidateLines = [...prevTail, ...block.slice(0, 10)];

      for (const l of candidateLines) {
        if (/^[A-Za-z0-9&\s]+\s+Mutual\s+Fund\s*$/i.test(l)) continue;
        
        if (/fund|scheme|growth|idcw|direct|regular|bluechip|cap|index|tax|liquid|hybrid|arbitrage|equity|bond|gilt|etf/i.test(l) &&
            !/folio|registrar|cams|kfintech|transaction|date|amount|closing|balance|valuation|cost|total|advisor|pan|isin|ucc|statement|period/i.test(l) &&
            l.length > 6) {
          schemeName = cleanSchemeName(l);
          break;
        }
      }
    }

    if (!schemeName) {
      for (const line of block) {
        if (/^[A-Za-z0-9&\s]+\s+Mutual\s+Fund\s*$/i.test(line)) continue;
        if (/fund/i.test(line) && !/folio|registrar|cams|kfintech|transaction|consolidated|statement|period|closing/i.test(line) && line.length > 6) {
          schemeName = cleanSchemeName(line);
          break;
        }
      }
    }

    if (!schemeName && isin) {
      schemeName = `Mutual Fund (${isin})`;
    }

    if (!schemeName) return;

    const amc = inferAMCOrFundHouse(schemeName + ' ' + blockText);
    const { fundType, fundSubType } = inferCategoryFromName(schemeName);

    let closingUnits = 0;
    let costValue = 0;
    let valuationNav = 0;
    let marketValuation = 0;
    let navDate = '';

    const unitsMatch = blockText.match(/(?:closing\s*(?:unit)?\s*balance|current\s*units|total\s*units|balance\s*units|unit\s*balance|units|balance)\s*(?:\([^)]+\))?\s*[:\-]?\s*([0-9,]+\.?\d*)/i);
    if (unitsMatch && unitsMatch[1]) {
      closingUnits = parseFloat(unitsMatch[1].replace(/,/g, '')) || 0;
    }

    const costMatch = blockText.match(/(?:total\s*cost\s*value|total\s*cost|cost\s*value|cost\s*of\s*investment|cost\s*amount|invested\s*amount|total\s*invested|purchase\s*value|invested\s*value|investment\s*cost|cost)\s*(?:\([^)]+\))?\s*[:\-]?\s*(?:inr|rs\.?)?\s*([0-9,]+\.?\d*)/i);
    if (costMatch && costMatch[1]) {
      costValue = parseFloat(costMatch[1].replace(/,/g, '')) || 0;
    }

    const valuationMatch = blockText.match(/(?:market\s*value|total\s*valuation|valuation|current\s*value|market\s*valuation|total\s*market\s*value|holding\s*value)\s*(?:\([^)]+\)|as\s*on\s*[^:\n]+|on\s*[^:\n]+)?\s*[:\-]?\s*(?:inr|rs\.?)?\s*([0-9,]+\.?\d*)/i) ||
                           blockText.match(/(?<!cost\s+|invested\s+|purchase\s+)\bvalue\s*(?:\([^)]+\)|as\s*on\s*[^:\n]+|on\s*[^:\n]+)?\s*[:\-]?\s*(?:inr|rs\.?)?\s*([0-9,]+\.?\d*)/i);
    if (valuationMatch && valuationMatch[1]) {
      marketValuation = parseFloat(valuationMatch[1].replace(/,/g, '')) || 0;
    }

    const navMatch = blockText.match(/nav\s*(?:\([^)]+\)|as\s*on\s*[^:\n]+|on\s*[^:\n]+)?\s*[:\-]?\s*(?:inr|rs\.?)?\s*([0-9,]+\.?\d*)/i);
    if (navMatch && navMatch[1]) {
      valuationNav = parseFloat(navMatch[1].replace(/,/g, '')) || 0;
    }

    const dateMatch = blockText.match(/(?:as\s*on|on|dated)\s*[:\-]?\s*(\d{1,2}[-/][A-Za-z]{3}[-/]\d{2,4}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})/i);
    if (dateMatch) {
      navDate = dateMatch[1];
    }

    const transactions = extractTransactions(block);
    const aggregated = aggregateTransactionsToHolding(transactions, closingUnits, costValue);

    const finalUnits = aggregated.currentUnits > 0 ? aggregated.currentUnits : closingUnits;
    if (finalUnits <= 0) return;

    const finalAvgNav = aggregated.avgPurchaseNav > 0 
      ? aggregated.avgPurchaseNav 
      : (costValue > 0 && finalUnits > 0 ? (costValue / finalUnits) : valuationNav);

    const finalCostValue = costValue > 0 
      ? costValue 
      : (aggregated.totalInvested > 0 ? aggregated.totalInvested : (finalUnits * finalAvgNav));

    const finalNav = valuationNav > 0 ? valuationNav : (marketValuation > 0 && finalUnits > 0 ? marketValuation / finalUnits : finalAvgNav);
    const finalMarketValue = marketValuation > 0 
      ? marketValuation 
      : (finalNav > 0 ? Math.round(finalUnits * finalNav * 100) / 100 : finalCostValue);

    const gain = finalMarketValue - finalCostValue;
    const gainPct = finalCostValue > 0 ? (gain / finalCostValue) * 100 : 0;
    const investmentType = (transactions.length > 1 || aggregated.inferredSip > 0) ? 'SIP' : 'Lumpsum';

    blockSchemes.push({
      id: `cas_mf_blk_${Date.now()}_${bIdx}`,
      fundName: schemeName,
      schemeName: schemeName,
      fundHouse: amc,
      folioNo: cleanFolioNumber(folioNumber),
      isin: isin || '',
      fundType,
      fundSubType,
      unitBalance: Math.round(finalUnits * 1000) / 1000,
      avgPurchaseNav: Math.round(finalAvgNav * 10000) / 10000,
      costValue: Math.round(finalCostValue * 100) / 100,
      nav: Math.round(finalNav * 10000) / 10000,
      marketValue: Math.round(finalMarketValue * 100) / 100,
      gain: Math.round(gain * 100) / 100,
      gainPct: Math.round(gainPct * 100) / 100,
      investmentType,
      sipAmount: aggregated.inferredSip || 0,
      firstPurchaseDate: aggregated.firstPurchaseDate || (navDate || ''),
      transactionCount: transactions.length
    });
  });

  // ─── STRATEGY 2: Tabular Extraction (NSDL / CDSL / Summary Grids) ───────────
  const tabularSchemes = parseTabularCAS(lines);

  // ─── STRATEGY 3: Merge & Intelligent Deduplication ─────────────────────────
  const mergedSchemes = [...blockSchemes];

  for (const tabScheme of tabularSchemes) {
    const isAlreadyPresent = mergedSchemes.some(s => 
      (tabScheme.isin && s.isin && tabScheme.isin === s.isin) ||
      (tabScheme.schemeName.toLowerCase() === s.schemeName.toLowerCase() && tabScheme.folioNo === s.folioNo)
    );
    if (!isAlreadyPresent) {
      mergedSchemes.push(tabScheme);
    }
  }

  // Final deduplication by unique key
  const uniqueSchemes = [];
  const seenKey = new Set();
  for (const s of mergedSchemes) {
    const key = `${s.isin || s.fundName}_${s.folioNo}`.toLowerCase();
    if (!seenKey.has(key)) {
      seenKey.add(key);
      uniqueSchemes.push(s);
    }
  }

  return {
    isValidCAS: uniqueSchemes.length > 0,
    investorName: investorName || 'Account Holder',
    pan,
    statementPeriod,
    totalSchemes: uniqueSchemes.length,
    schemes: uniqueSchemes
  };
}

const PDFJS = require('pdf-parse/lib/pdf.js/v1.10.100/build/pdf.js');
PDFJS.disableWorker = true;

/**
 * Helper to get password candidates (trimmed, uppercase PAN, lowercase, etc.)
 */
function getPasswordCandidates(rawPassword = '') {
  if (!rawPassword) return [''];
  const trimmed = rawPassword.trim();
  const candidates = [trimmed];
  
  const upper = trimmed.toUpperCase();
  if (upper !== trimmed) candidates.push(upper);
  
  const lower = trimmed.toLowerCase();
  if (lower !== trimmed && lower !== upper) candidates.push(lower);
  
  const noDelim = trimmed.replace(/[-/.]/g, '');
  if (noDelim !== trimmed && noDelim.length >= 8) candidates.push(noDelim);

  return candidates;
}

/**
 * Extract raw text from PDF using PDFJS with optional password and fallback to pdf-lib
 */
async function extractTextFromPdf(buffer, password = '') {
  let lastErrorMsg = '';
  const passwordList = getPasswordCandidates(password);

  for (const pwd of passwordList) {
    try {
      const loadingTask = PDFJS.getDocument({
        data: new Uint8Array(buffer),
        password: pwd || undefined,
        nativeImageDecoderSupport: 'none',
        disableFontFace: true
      });

      const doc = await (loadingTask.promise || loadingTask);
      let fullText = '';

      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const textContent = await page.getTextContent({
          normalizeWhitespace: false,
          disableCombineTextItems: false
        });

        let lastY, pageText = '';
        for (const item of textContent.items) {
          if (lastY === undefined || Math.abs(lastY - item.transform[5]) < 2) {
            pageText += (pageText.length > 0 && !pageText.endsWith(' ') ? ' ' : '') + item.str;
          } else {
            pageText += '\n' + item.str;
          }
          lastY = item.transform[5];
        }

        fullText += pageText + '\n\n';
      }

      if (typeof doc.destroy === 'function') doc.destroy();
      if (fullText.trim().length > 0) {
        return { success: true, text: fullText };
      }
    } catch (err) {
      const name = err.name || '';
      const msg = (err.message || '').toLowerCase();
      const code = err.code;
      lastErrorMsg = err.message || '';

      if (name === 'PasswordException' || code === 1 || code === 2 || msg.includes('password') || msg.includes('encrypted')) {
        if (!password) {
          return { isEncrypted: true, needPassword: true, success: false, error: 'This PDF is password-protected. Please enter your CAS password.' };
        }
      }
    }

    try {
      const pdfDoc = await PDFDocument.load(buffer, {
        password: pwd || undefined,
        ignoreEncryption: false
      });
      const decryptedBytes = await pdfDoc.save();
      const loadingTask2 = PDFJS.getDocument({
        data: new Uint8Array(decryptedBytes),
        nativeImageDecoderSupport: 'none',
        disableFontFace: true
      });
      const doc2 = await (loadingTask2.promise || loadingTask2);
      let fullText2 = '';
      for (let i = 1; i <= doc2.numPages; i++) {
        const page = await doc2.getPage(i);
        const textContent = await page.getTextContent();
        let lastY, pageText = '';
        for (const item of textContent.items) {
          if (lastY === undefined || Math.abs(lastY - item.transform[5]) < 2) {
            pageText += (pageText.length > 0 && !pageText.endsWith(' ') ? ' ' : '') + item.str;
          } else {
            pageText += '\n' + item.str;
          }
          lastY = item.transform[5];
        }
        fullText2 += pageText + '\n\n';
      }
      if (typeof doc2.destroy === 'function') doc2.destroy();
      if (fullText2.trim().length > 0) {
        return { success: true, text: fullText2 };
      }
    } catch (err2) {
      const msg2 = (err2.message || '').toLowerCase();
      if (msg2.includes('password') || msg2.includes('encrypt') || msg2.includes('auth')) {
        if (!password) {
          return { isEncrypted: true, needPassword: true, success: false, error: 'This PDF is password-protected. Please enter your CAS password.' };
        }
      }
    }
  }

  if (password) {
    return {
      isEncrypted: true,
      incorrectPassword: true,
      success: false,
      error: 'Incorrect password. Please verify your CAS password (often your PAN in UPPERCASE or DOB in ddmmyyyy) and try again.'
    };
  }

  return { success: false, error: 'Failed to extract text from this PDF: ' + lastErrorMsg };
}

/**
 * Check if a PDF file/buffer is password-protected
 */
async function checkPdfEncrypted(buffer) {
  try {
    const loadingTask = PDFJS.getDocument({
      data: new Uint8Array(buffer),
      nativeImageDecoderSupport: 'none',
      disableFontFace: true
    });
    const doc = await (loadingTask.promise || loadingTask);
    if (typeof doc.destroy === 'function') doc.destroy();
    return false;
  } catch (err) {
    const name = err.name || '';
    const msg = (err.message || '').toLowerCase();
    const code = err.code;
    if (name === 'PasswordException' || code === 1 || code === 2 || msg.includes('password') || msg.includes('encrypted')) {
      return true;
    }
    try {
      await PDFDocument.load(buffer);
      return false;
    } catch (err2) {
      const msg2 = (err2.message || '').toLowerCase();
      if (msg2.includes('password') || msg2.includes('encrypt') || msg2.includes('auth')) {
        return true;
      }
    }
    return false;
  }
}

/**
 * Decrypt and parse PDF with optional password
 */
async function parseCASBuffer(buffer, password = '') {
  const textResult = await extractTextFromPdf(buffer, password);
  if (!textResult.success) {
    return textResult;
  }

  const extractedData = extractCASData(textResult.text);

  if (!extractedData.isValidCAS || extractedData.schemes.length === 0) {
    return {
      success: false,
      error: extractedData.error || 'Could not recognize mutual fund holdings in this CAS document. Please verify that this is a valid CAMS, KFintech, or NSDL/CDSL statement.'
    };
  }

  return {
    success: true,
    data: extractedData
  };
}

module.exports = {
  checkPdfEncrypted,
  parseCASBuffer,
  extractCASData,
  extractTextFromPdf,
  inferCategoryFromName,
  inferAMCOrFundHouse,
  cleanFolioNumber
};
