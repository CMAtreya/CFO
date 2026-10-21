// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — Comprehensive CAS Parser Engine
// Supports CAMS, KFintech/KFinKart, MFCentral, CDSL, NSDL, and Broker CAS formats
// ═══════════════════════════════════════════════════════════════════════════════

import { today } from './formatters';

/**
 * Infer category and fund type from scheme name
 */
export function inferCategoryFromName(schemeName = '') {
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
    else if (name.includes('contra') || name.includes('contrarian')) fundSubType = 'Contra';
    else if (name.includes('value') || name.includes('p/e') || name.includes('pe fund') || name.includes('equity p/e')) fundSubType = 'Value';
    else if (name.includes('special situations')) fundSubType = 'Flexi Cap';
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
export function inferAMCOrFundHouse(text = '') {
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
export function cleanSchemeName(rawName = '') {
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
export function cleanFolioNumber(rawFolio = '') {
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
 * Parse CAMS text format and extract MF records (for legacy and direct tests)
 */
export const parseCAMSText = (text) => {
  const records = [];
  const isinPattern = /\b(INF[A-Z0-9]{9})\b/gi;
  const isinMatches = [...text.matchAll(isinPattern)];
  
  for (let i = 0; i < isinMatches.length; i++) {
    const match = isinMatches[i];
    const isin = match[1].toUpperCase();
    const isinPos = match.index;
    
    const startPos = Math.max(0, isinPos - 500);
    const endPos = Math.min(text.length, isinPos + 1400);
    const section = text.substring(startPos, endPos);
    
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
    
    let folioNo = '';
    const explicitFolioMatch = section.match(/(?:folio|account)\s*(?:no|number|#)?\s*[:\-.]?\s*([0-9A-Za-z_/\-]+(?:\s*[/\-]\s*[0-9A-Za-z_/\-]+)*)/i);
    if (explicitFolioMatch) {
      const cand = explicitFolioMatch[1].trim().replace(/\s+/g, '');
      if (cand && !/statement|consolidated|cams|kfin/i.test(cand) && !/^(no|na|none|nil|date|scheme|name|description|units?|nav|cost|value|amount|status)$/i.test(cand) && /\d/.test(cand)) {
        folioNo = cand;
      }
    }
    
    if (!folioNo) {
      const folioMatch = section.match(/\b(\d+\/\d+|\d{7,15})\b(?=[\s\S]*?INF)/);
      if (folioMatch) folioNo = folioMatch[1];
    }
    
    if (!folioNo) {
      const nsdlRowPattern = /\b(\d{7,15})\s+([\d,]+\.?\d*)\s+([\d,]+\.?\d*)/;
      const nsdlMatch = section.match(nsdlRowPattern);
      if (nsdlMatch) folioNo = nsdlMatch[1];
    }

    if (!folioNo) {
      const generalMatch = section.match(/\b\d+\/\d+\b|\b\d{7,15}\b/g);
      if (generalMatch) {
        const valid = generalMatch.filter(m => {
          if (m.match(/^\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4}$/)) return false;
          if (m.length < 5) return false;
          return true;
        });
        if (valid.length > 0) folioNo = valid[0];
      }
    }

    let schemeName = '';
    
    if (!schemeName && folioNo) {
      const isinIdx = section.indexOf(isin);
      const folioIdx = section.indexOf(folioNo);
      if (isinIdx >= 0 && folioIdx > isinIdx) {
        let middleText = section.substring(isinIdx + isin.length, folioIdx).trim();
        middleText = middleText.replace(/^[\s\d\-–:]+/g, '').trim();
        middleText = middleText.replace(/(?:Sub\s*Total|Total|\bUCC\b|\bFolio\s*No\b|\bFolio\b)[\s\S]*/i, '').trim();
        middleText = middleText.replace(/\s+/g, ' ');
        if (middleText && middleText.length > 5) {
          schemeName = middleText;
        }
      }
    }

    if (!schemeName) {
      const schemeLabelMatch = section.match(/(?:Scheme\s*Name|Fund\s*Name|Scheme\s*Description|Scheme\s*:)\s*([^\n\r]+)/i);
      if (schemeLabelMatch) {
        let cand = schemeLabelMatch[1].trim();
        cand = cand.replace(/(?:ISIN|Folio|Registrar|Closing|Current|Value)[\s\S]*/i, '').trim();
        if (cand.length > 3) schemeName = cand;
      }
    }
    
    if (!schemeName && folioNo) {
      const escapedFolio = folioNo.replace(/\//g, '\\/');
      const tabularNamePattern = new RegExp(`(?:^|\\n|\\s)\\s*([A-Za-z][A-Za-z0-9\\s,\\-\\(\\)\&]+?)\\s+\\b${escapedFolio}\\b`, 'i');
      const tabularNameMatch = section.match(tabularNamePattern);
      if (tabularNameMatch) {
        let cand = tabularNameMatch[1].trim();
        if (cand.includes(isin)) cand = cand.substring(cand.indexOf(isin) + isin.length).trim();
        cand = cand.replace(/^\b\d+\b/g, '').trim();
        if (cand.length > 3) schemeName = cand;
      }
    }

    if (!schemeName) {
      const lines = section.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
      const isinLineIdx = lines.findIndex(l => l.toUpperCase().includes(isin));
      if (isinLineIdx >= 0) {
        const candidates = [];
        if (isinLineIdx > 0) candidates.push(lines[isinLineIdx - 1]);
        candidates.push(lines[isinLineIdx]);
        if (isinLineIdx < lines.length - 1) candidates.push(lines[isinLineIdx + 1]);
        
        for (let cand of candidates) {
          cand = cand.replace(new RegExp(isin, 'i'), '').trim();
          cand = cand.replace(/(?:Folio|No\.|Registrar|Closing|Current|Value)[\s\S]*/i, '').trim();
          cand = cand.replace(/^(?:Scheme|Name|Description)\s*:?/i, '').trim();
          if (cand.match(/(?:Fund|Growth|Direct|Plan|Option|Dividend|Equity|Debt|Hybrid|Index|Bluechip|Cap)/i) && cand.length > 6) {
            schemeName = cand;
            break;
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
      schemeName = cleanSchemeName(schemeName);
    }
    
    const afterISIN = section.substring(section.toUpperCase().indexOf(isin) + isin.length);
    
    let costValue = 0;
    let units = 0;
    let nav = 0;
    let marketValue = 0;
    let foundValues = false;

    if (folioNo) {
      const escapedFolio = folioNo.replace(/\//g, '\\/');
      const tabPattern = new RegExp(`\\b${escapedFolio}\\b\\s+([\\d,]+\\.\\d+)\\s+([\\d,]+\\.\\d+)\\s+([\\d,]+\\.\\d+)(?:\\s+([\\d,]+\\.\\d+)\\s+([\\d,]+\\.\\d+))?`, 'i');
      const tabMatch = section.match(tabPattern);
      if (tabMatch) {
        units = parseFloat(tabMatch[1].replace(/,/g, ''));
        if (tabMatch[4] && tabMatch[5]) {
          costValue = parseFloat(tabMatch[3].replace(/,/g, ''));
          nav = parseFloat(tabMatch[4].replace(/,/g, ''));
          marketValue = parseFloat(tabMatch[5].replace(/,/g, ''));
        } else {
          nav = parseFloat(tabMatch[2].replace(/,/g, ''));
          marketValue = parseFloat(tabMatch[3].replace(/,/g, ''));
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

    if (!foundValues) {
      const unitsMatches = [
        cleanSection.match(/(?:Closing\s*(?:Unit)?\s*Balance|Current\s*Units|Total\s*Units|Balance\s*Units|Unit\s*Balance|Units|Qty|Quantity|Balance)\s*(?:\([^)]+\))?\s*:?\s*\b(\d{1,3}(?:,\d{2,3})*\.\d+|\d+\.\d{3,4})\b/i),
        cleanSection.match(/\b(\d{1,3}(?:,\d{2,3})*\.\d{3,4})\b/i)
      ];
      for (const m of unitsMatches) {
        if (m) {
          units = parseFloat(m[1].replace(/,/g, ''));
          break;
        }
      }

      const navMatches = [
        cleanSection.match(/NAV\s*(?:\([^)]+\)|as\s*on\s*[^:\n]+|on\s*[^:\n]+)?\s*[:\-]?\s*(?:INR|Rs\.?)?\s*\b(\d{1,3}(?:,\d{2,3})*\.\d+)\b/i),
        cleanSection.match(/\bNAV\b\s*(?:\([^)]+\))?\s*[:\-]?\s*(?:INR|Rs\.?)?\s*(\d+\.\d+)/i)
      ];
      for (const m of navMatches) {
        if (m) {
          nav = parseFloat(m[1].replace(/,/g, ''));
          break;
        }
      }

      const mvMatches = [
        cleanSection.match(/(?:Total\s*Valuation|Market\s*Value|Valuation|Current\s*Value|Total\s*Market\s*Value|Holding\s*Value)\s*(?:\([^)]+\)|as\s*on\s*[^:\n]+|on\s*[^:\n]+)?\s*[:\-]?\s*(?:INR|Rs\.?)?\s*\b(\d{1,3}(?:,\d{2,3})*\.\d{2})\b/i),
        cleanSection.match(/(?<!Cost\s+|Invested\s+|Purchase\s+)\bValue\s*(?:\([^)]+\)|as\s*on\s*[^:\n]+|on\s*[^:\n]+)?\s*[:\-]?\s*(?:INR|Rs\.?)?\s*\b(\d{1,3}(?:,\d{2,3})*\.\d{2})\b/i),
        cleanSection.match(/(?:Current\s+Value|Market\s+Value|Valuation)\s*(?:\([^)]+\))?\s*[:\-]?\s*(?:INR|Rs\.?)?\s*([\d,]+\.\d+)/i)
      ];
      for (const m of mvMatches) {
        if (m) {
          marketValue = parseFloat(m[1].replace(/,/g, ''));
          break;
        }
      }

      const cvMatches = [
        cleanSection.match(/(?:Cost\s+Value|Cost\s+of\s+Investment|Total\s+Cost|Invested\s+Value|Invested\s+Amount|Total\s+Invested|Purchase\s+Value|Cost)\s*(?:\([^)]+\))?\s*[:\-]?\s*(?:INR|Rs\.?)?\s*\b(\d{1,3}(?:,\d{2,3})*\.\d{2})\b/i),
        cleanSection.match(/(?:Cost\s+Value|Cost\s+of\s+Investment|Invested\s+Value|Amount\s+Invested)\s*(?:\([^)]+\))?\s*[:\-]?\s*(?:INR|Rs\.?)?\s*([\d,]+\.\d+)/i)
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
          const txMatches = [...section.matchAll(/(?:Purchase|SIP Purchase|Subscription|Switch-In|Switch In)\s+(\d{1,3}(?:,\d{2,3})*(?:\.\d+)?)/gi)];
          if (txMatches.length > 0) {
            costValue = txMatches.reduce((sum, m) => sum + parseFloat(m[1].replace(/,/g, '')), 0);
          } else {
            costValue = marketValue;
          }
        }
      }
    }

    if (!foundValues) {
      const lines = cleanSection.split(/\r?\n/);
      for (const line of lines) {
        if (line.match(/^\s*\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}/)) continue;
        const numMatches = line.match(/(?<!\d)(?:\d{1,3}(?:,\d{2,3})*|\d+)\.\d+/g);
        if (numMatches && numMatches.length >= 2) {
          const vals = numMatches.map(n => parseFloat(n.replace(/,/g, '')));
          const hasFolio = folioNo && line.includes(folioNo);
          
          if (hasFolio || line.match(/(?:Closing|Balance|NAV|Value|Units|Cost|Valuation)/i) || numMatches.length >= 3) {
            const cleanNums = vals.filter(n => {
              if (folioNo && n === parseFloat(folioNo.replace(/[^0-9]/g, ''))) return false;
              if (n >= 1990 && n <= 2100) return false;
              return true;
            });

            if (cleanNums.length >= 4) {
              let unitsIdx = numMatches.findIndex(m => m.match(/\.\d{3}$/));
              if (unitsIdx === -1) unitsIdx = 0;
              units = cleanNums[unitsIdx];
              
              const remainingVals = cleanNums.filter((_, idx) => idx !== unitsIdx);
              marketValue = Math.max(...remainingVals);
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
              const txMatches = [...section.matchAll(/(?:Purchase|SIP Purchase|Subscription|Switch-In|Switch In)\s+(\d{1,3}(?:,\d{2,3})*(?:\.\d+)?)/gi)];
              if (txMatches.length > 0) {
                costValue = txMatches.reduce((sum, m) => sum + parseFloat(m[1].replace(/,/g, '')), 0);
              } else {
                costValue = marketValue;
              }
              foundValues = true;
              break;
            } else if (cleanNums.length === 2 && units > 0) {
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
    
    const navDateMatch = afterISIN.match(/(\d{1,2}-[A-Za-z]{3}-\d{4}|\d{1,2}\/\d{1,2}\/\d{4})/);
    const navDate = navDateMatch ? navDateMatch[1] : '';
    
    const registrarMatch = afterISIN.match(/\b(CAMS|KARVY|KFintech|Kfintech|Franklin)\b/i);
    const registrar = registrarMatch ? registrarMatch[1] : '';
    
    let fundHouse = '';
    const fundHouseMatch = schemeName.match(/^([A-Z0-9]+)\s*-/);
    if (fundHouseMatch) {
      fundHouse = fundHouseMatch[1];
    }
    
    if (!folioNo && schemeName && units > 0) {
      folioNo = 'CAS-Imported';
    }
    
    if (folioNo && schemeName && units > 0) {
      records.push({
        folioNo,
        isin,
        fundHouse: fundHouse || inferAMCOrFundHouse(schemeName),
        schemeName,
        units,
        nav,
        marketValue: marketValue || (units * nav),
        investedAmount: costValue || marketValue,
        navDate,
        registrar,
      });
    }
  }
  
  return records;
};

export const parseCAMSTextDirect = parseCAMSText;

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
 * Extract complete CAS statement structure (metadata + all scheme holdings)
 */
export function extractCASData(rawText = '') {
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
      firstPurchaseDate: aggregated.firstPurchaseDate ? convertCasDateToISO(aggregated.firstPurchaseDate) : (navDate ? convertCasDateToISO(navDate) : ''),
      transactionCount: transactions.length
    });
  });

  // ─── STRATEGY 2: Tabular Extraction (NSDL / CDSL / Summary Grids) ───────────
  const tabularSchemes = parseTabularCAS(lines);

  // ─── STRATEGY 3: Legacy Parser (CAMS exact match fallback) ─────────────────
  const legacyRecords = parseCAMSText(normalizedText);
  const legacySchemes = legacyRecords.map((r, idx) => {
    const { fundType, fundSubType } = inferCategoryFromName(r.schemeName);
    const amc = inferAMCOrFundHouse(r.schemeName + ' ' + (r.fundHouse || ''));
    const units = Number(r.units) || 0;
    const nav = Number(r.nav) || 0;
    const cost = Number(r.investedAmount) || (units * nav);
    const market = Number(r.marketValue) || (units * nav);
    const avgNav = units > 0 ? cost / units : nav;
    const gain = market - cost;
    const gainPct = cost > 0 ? (gain / cost) * 100 : 0;

    return {
      id: `cas_mf_leg_${Date.now()}_${idx}`,
      fundName: r.schemeName,
      schemeName: r.schemeName,
      fundHouse: amc,
      folioNo: cleanFolioNumber(r.folioNo),
      isin: r.isin || '',
      fundType,
      fundSubType,
      unitBalance: Math.round(units * 1000) / 1000,
      avgPurchaseNav: Math.round(avgNav * 10000) / 10000,
      costValue: Math.round(cost * 100) / 100,
      nav: Math.round(nav * 10000) / 10000,
      marketValue: Math.round(market * 100) / 100,
      gain: Math.round(gain * 100) / 100,
      gainPct: Math.round(gainPct * 100) / 100,
      investmentType: 'Lumpsum',
      sipAmount: 0,
      firstPurchaseDate: r.navDate ? convertCasDateToISO(r.navDate) : '',
      transactionCount: 1
    };
  });

  // ─── STRATEGY 4: Merge & Intelligent Deduplication ─────────────────────────
  const mergedSchemes = [...blockSchemes];

  for (const s of [...tabularSchemes, ...legacySchemes]) {
    const isAlreadyPresent = mergedSchemes.some(existing => {
      const matchIsin = existing.isin && s.isin && existing.isin.toUpperCase() === s.isin.toUpperCase();
      const matchFolio = existing.folioNo && s.folioNo && existing.folioNo !== 'N/A' && s.folioNo !== 'N/A' && existing.folioNo.trim().toLowerCase() === s.folioNo.trim().toLowerCase();
      const matchName = existing.schemeName.trim().toLowerCase() === s.schemeName.trim().toLowerCase();
      return (matchIsin && matchFolio) || (matchFolio && matchName) || matchIsin;
    });

    if (!isAlreadyPresent && s.unitBalance > 0) {
      mergedSchemes.push(s);
    }
  }

  // Deduplicate by normalized key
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

export const categorizeScheme = inferCategoryFromName;

/**
 * Parse CAS PDF in browser using window.pdfjsLib
 */
export const parseCASPDF = async (pdfFile, password = '') => {
  try {
    const pdfjsLib = window['pdfjs-dist/build/pdf'] || window.pdfjsLib;
    if (!pdfjsLib) {
      throw new Error('PDF.js library is not available in the current environment.');
    }

    if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
    
    const arrayBuffer = await pdfFile.arrayBuffer();
    
    const loadingTask = pdfjsLib.getDocument({
      data: arrayBuffer,
      password: password || undefined
    });
    
    const pdf = await (loadingTask.promise || loadingTask);
    
    let fullText = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map(item => item.str).join(' ');
      fullText += pageText + '\n\n';
    }
    
    const casData = extractCASData(fullText);
    
    if (!casData.isValidCAS || casData.schemes.length === 0) {
      throw new Error('No mutual fund records found in the CAS statement');
    }
    
    return casData.schemes;
  } catch (error) {
    if (error.name === 'PasswordException' || (error.message || '').toLowerCase().includes('password')) {
      throw new Error('Invalid password or password-protected PDF');
    }
    throw error;
  }
};

// Convert CAS Date formats (e.g. 19-Mar-2026, 19/03/2026) to standard ISO YYYY-MM-DD
export const convertCasDateToISO = (dateStr) => {
  if (!dateStr) return today();
  
  const cleanStr = String(dateStr).trim();
  const parts = cleanStr.split(/[-/]/);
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
      const fullYear = yyyy < 100 ? (yyyy > 50 ? 1900 + yyyy : 2000 + yyyy) : yyyy;
      const d = new Date(fullYear, monthIndex, dd);
      const pad = (num) => String(num).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }

    const mm = parseInt(parts[1], 10);
    if (!isNaN(dd) && !isNaN(mm) && !isNaN(yyyy)) {
      const fullYear = yyyy < 100 ? (yyyy > 50 ? 1900 + yyyy : 2000 + yyyy) : yyyy;
      const d = new Date(fullYear, mm - 1, dd);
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
  const candidates = [];
  
  if (pan) {
    const cleanPan = pan.trim();
    const uppercasePan = cleanPan.toUpperCase();
    const lowercasePan = cleanPan.toLowerCase();
    candidates.push(uppercasePan, lowercasePan);

    if (dob) {
      const cleanDob = dob.replace(/[^0-9]/g, '');
      const parts = dob.split(/[-/]/);
      if (parts.length === 3) {
        const yyyy = parts[0].length === 4 ? parts[0] : parts[2];
        const mm = parts[1];
        const dd = parts[0].length === 4 ? parts[2] : parts[0];
        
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
      } else if (cleanDob.length === 8) {
        candidates.push(cleanDob);
        candidates.push(uppercasePan + cleanDob);
        candidates.push(lowercasePan + cleanDob);
      }
    }
  }
  
  return Array.from(new Set(candidates)).filter(Boolean);
};
