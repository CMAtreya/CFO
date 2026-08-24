// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO v2 — CAS PDF Parser Engine
// Parse CAMS/Karvy/KFintech/NSDL/CDSL Consolidated Account Statements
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
      name.includes('fixed maturity') || name.includes('fmp')) {
    fundType = 'Debt';
    if (name.includes('liquid')) fundSubType = 'Liquid';
    else if (name.includes('overnight')) fundSubType = 'Overnight';
    else if (name.includes('gilt')) fundSubType = 'Gilt';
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
             name.includes('multi asset') || name.includes('equity savings') || name.includes('dynamic asset') ||
             name.includes('dynamic asset allocation') || name.includes('balanced advantage')) {
    fundType = 'Hybrid';
    if (name.includes('arbitrage')) fundSubType = 'Arbitrage';
    else if (name.includes('balanced advantage') || name.includes('dynamic asset')) fundSubType = 'Balanced Advantage';
    else if (name.includes('multi asset') || name.includes('multi-asset')) fundSubType = 'Multi Asset';
    else if (name.includes('equity savings')) fundSubType = 'Equity Savings';
    else if (name.includes('conservative')) fundSubType = 'Conservative Hybrid';
    else fundSubType = 'Aggressive Hybrid';
  } else if (name.includes('gold') || name.includes('silver') || name.includes('commodity')) {
    fundType = 'Commodity';
    fundSubType = name.includes('silver') ? 'Silver ETF / Fund' : 'Gold ETF / Fund';
  } else if (name.includes('global') || name.includes('international') || name.includes('nasdaq') || 
             name.includes('us equity') || name.includes('world') || name.includes('greater china') || 
             name.includes('asian') || name.includes('europe') || name.includes('fund of fund')) {
    fundType = 'International';
    fundSubType = 'International / Global Feeder';
  } else {
    // Equity sub-categories
    fundType = 'Equity';
    if (name.includes('small cap') || name.includes('smallcap') || name.includes('small-cap')) fundSubType = 'Small Cap';
    else if (name.includes('large & mid') || name.includes('large and mid') || name.includes('large & midcap')) fundSubType = 'Large & Mid Cap';
    else if (name.includes('mid cap') || name.includes('midcap') || name.includes('mid-cap') || name.includes('emerging equities')) fundSubType = 'Mid Cap';
    else if (name.includes('large cap') || name.includes('largecap') || name.includes('large-cap') || name.includes('bluechip') || name.includes('top 100') || name.includes('frontline')) fundSubType = 'Large Cap';
    else if (name.includes('elss') || name.includes('tax saver') || name.includes('tax advantage') || name.includes('tax relief') || name.includes('long term equity')) fundSubType = 'ELSS (Tax Saver)';
    else if (name.includes('index') || name.includes('nifty') || name.includes('sensex') || name.includes('etf')) fundSubType = 'Index / ETF';
    else if (name.includes('focused') || name.includes('focus 25') || name.includes('focus 30')) fundSubType = 'Focused';
    else if (name.includes('value') || name.includes('contra') || name.includes('special situations')) fundSubType = 'Value / Contra';
    else if (name.includes('multicap') || name.includes('multi cap') || name.includes('multi-cap')) fundSubType = 'Multi Cap';
    else if (name.includes('dividend yield') || name.includes('dividend opportunity')) fundSubType = 'Dividend Yield';
    else if (name.includes('pharma') || name.includes('healthcare') || name.includes('tech') || name.includes('technology') || 
             name.includes('infra') || name.includes('infrastructure') || name.includes('banking') || name.includes('financial') || 
             name.includes('energy') || name.includes('consumption') || name.includes('consumer') || name.includes('manufacturing') || 
             name.includes('services') || name.includes('auto') || name.includes('realty') || name.includes('defence') || 
             name.includes('defense') || name.includes('business cycle') || name.includes('transportation')) {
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
    { regex: /icici\s*pru|icici\s*prudential/i, name: 'ICICI Prudential Mutual Fund' },
    { regex: /\bsbi\b|state\s*bank\s*of\s*india/i, name: 'SBI Mutual Fund' },
    { regex: /nippon|reliance\s*mutual/i, name: 'Nippon India Mutual Fund' },
    { regex: /kotak/i, name: 'Kotak Mahindra Mutual Fund' },
    { regex: /axis/i, name: 'Axis Mutual Fund' },
    { regex: /parag\s*parikh|ppfas/i, name: 'PPFAS Mutual Fund' },
    { regex: /mirae/i, name: 'Mirae Asset Mutual Fund' },
    { regex: /\bquant\b/i, name: 'Quant Mutual Fund' },
    { regex: /\buti\b/i, name: 'UTI Mutual Fund' },
    { regex: /\bdsp\b/i, name: 'DSP Mutual Fund' },
    { regex: /aditya\s*birla|absl|birla\s*sun\s*life/i, name: 'Aditya Birla Sun Life Mutual Fund' },
    { regex: /tata/i, name: 'Tata Mutual Fund' },
    { regex: /franklin\s*templeton|franklin/i, name: 'Franklin Templeton Mutual Fund' },
    { regex: /invesco/i, name: 'Invesco Mutual Fund' },
    { regex: /motilal\s*oswal|motilal/i, name: 'Motilal Oswal Mutual Fund' },
    { regex: /canara\s*robeco/i, name: 'Canara Robeco Mutual Fund' },
    { regex: /bandhan|idfc/i, name: 'Bandhan Mutual Fund' },
    { regex: /sundaram/i, name: 'Sundaram Mutual Fund' },
    { regex: /pgim/i, name: 'PGIM India Mutual Fund' },
    { regex: /whiteoak|white\s*oak/i, name: 'WhiteOak Capital Mutual Fund' },
    { regex: /mahindra\s*manulife/i, name: 'Mahindra Manulife Mutual Fund' },
    { regex: /edelweiss/i, name: 'Edelweiss Mutual Fund' },
    { regex: /groww/i, name: 'Groww Mutual Fund' },
    { regex: /zerodha/i, name: 'Zerodha Fund House' },
    { regex: /navi/i, name: 'Navi Mutual Fund' },
    { regex: /hsbc/i, name: 'HSBC Mutual Fund' },
    { regex: /baroda\s*bnp|bnp\s*paribas/i, name: 'Baroda BNP Paribas Mutual Fund' },
    { regex: /union/i, name: 'Union Mutual Fund' },
    { regex: /samco/i, name: 'Samco Mutual Fund' },
    { regex: /helios/i, name: 'Helios Mutual Fund' },
    { regex: /trust\s*mutual|trust\s*amc/i, name: 'Trust Mutual Fund' },
    { regex: /360\s*one|iifl/i, name: '360 ONE Mutual Fund' },
    { regex: /quantum\s*mutual|quantum\s*amc/i, name: 'Quantum Mutual Fund' },
    { regex: /lic\s*mutual|lic\s*mf/i, name: 'LIC Mutual Fund' },
    { regex: /iti\s*mutual|iti\s*amc/i, name: 'ITI Mutual Fund' },
    { regex: /taurus/i, name: 'Taurus Mutual Fund' },
    { regex: /jm\s*financial/i, name: 'JM Financial Mutual Fund' },
    { regex: /shriram/i, name: 'Shriram Mutual Fund' },
    { regex: /bank\s*of\s*india|boi\s*axa|boi\s*mf/i, name: 'Bank of India Mutual Fund' },
    { regex: /bajaj\s*finserv/i, name: 'Bajaj Finserv Mutual Fund' },
    { regex: /old\s*bridge/i, name: 'Old Bridge Mutual Fund' }
  ];

  for (const item of amcPatterns) {
    if (item.regex.test(text)) return item.name;
  }

  const match = String(text || '').match(/^([A-Za-z0-9&]+)\s+/);
  if (match && match[1].length > 2) {
    return `${match[1]} Mutual Fund`;
  }
  return 'Mutual Fund Trust';
}

/**
 * Clean and format scheme name
 */
export function cleanSchemeName(rawName = '') {
  let name = String(rawName || '')
    .replace(/^scheme\s*name\s*[:\-]?\s*/i, '')
    .replace(/\(isin\s*[:\-]?\s*[A-Za-z0-9]+\)/gi, '')
    .replace(/isin\s*[:\-]?\s*[A-Za-z0-9]+/gi, '')
    .replace(/registrar\s*[:\-]?\s*(cams|kfintech|karvy|franklin|ft|mfs)/gi, '')
    .replace(/advisor\s*[:\-]?\s*[A-Za-z0-9\s()/\-]+/gi, '')
    .replace(/arn\s*[:\-]?\s*[A-Za-z0-9\-]+/gi, '')
    .replace(/ucc\s*[:\-]?\s*[A-Za-z0-9\-]+/gi, '')
    .replace(/sub\s*total[\s\S]*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return name;
}

/**
 * Clean Folio number
 */
export function cleanFolioNumber(rawFolio = '') {
  if (!rawFolio) return 'N/A';
  let folio = String(rawFolio)
    .replace(/^folio\s*(?:no|number)?\s*[:\-.]?\s*/i, '')
    .replace(/[\s\t]+/g, '')
    .trim();
  folio = folio.replace(/^[/\-]+|[/\-]+$/g, '');
  return folio || 'N/A';
}

/**
 * Parse CAMS text format and extract MF records (for legacy and unit tests)
 * @param {string} text - Extracted text from CAS PDF
 * @returns {Array} Array of mutual fund records
 */
export const parseCAMSText = (text) => {
  const records = [];
  const isinPattern = /\b(INF[A-Z0-9]{9})\b/g;
  const isinMatches = [...text.matchAll(isinPattern)];
  
  for (let i = 0; i < isinMatches.length; i++) {
    const match = isinMatches[i];
    const isin = match[1];
    const isinPos = match.index;
    
    const startPos = Math.max(0, isinPos - 400);
    const endPos = Math.min(text.length, isinPos + 1200);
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
    const explicitFolioMatch = section.match(/(?:Folio|Folio\s*No\.?|Folio\s*Number|Account\s*No\.?)\s*:?\s*\b(\d+[\/\-]\d+|\d{7,15})\b/i);
    if (explicitFolioMatch) {
      folioNo = explicitFolioMatch[1];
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
    const schemeLabelMatch = section.match(/(?:Scheme|Scheme\s*Name|Fund\s*Name)\s*:?\s*([^\n\r]+)/i);
    if (schemeLabelMatch) {
      schemeName = schemeLabelMatch[1].trim();
      schemeName = schemeName.replace(/(?:ISIN|Folio|Registrar|Closing|Current|Value)[\s\S]*/i, '').trim();
    }
    
    if (!schemeName && folioNo) {
      const isinIdx = section.indexOf(isin);
      const folioIdx = section.indexOf(folioNo);
      if (isinIdx >= 0 && folioIdx > isinIdx) {
        let middleText = section.substring(isinIdx + isin.length, folioIdx).trim();
        middleText = middleText.replace(/^\b\d+\b/g, '').trim();
        middleText = middleText.replace(/(?:Sub Total|Total|UCC|Folio|No\.)[\s\S]*/i, '').trim();
        middleText = middleText.replace(/\s+/g, ' ');
        if (middleText && middleText.length > 5) {
          schemeName = middleText;
        }
      }
    }
    
    if (!schemeName && folioNo) {
      const escapedFolio = folioNo.replace(/\//g, '\\/');
      const tabularNamePattern = new RegExp(`(?:^|\\n|\\s)\\s*([A-Za-z][A-Za-z0-9\\s,\\-\\(\\)\&]+?)\\s+\\b${escapedFolio}\\b`, 'i');
      const tabularNameMatch = section.match(tabularNamePattern);
      if (tabularNameMatch) {
        schemeName = tabularNameMatch[1].trim();
      }
    }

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

    if (!schemeName) {
      const generalTabularMatch = section.match(/([A-Za-z][A-Za-z0-9\s,\-\(\)\&]+?)\s+\b(\d+\/\d+|\d{7,})\b/);
      if (generalTabularMatch) {
        schemeName = generalTabularMatch[1].trim();
        folioNo = folioNo || generalTabularMatch[2];
      }
    }

    if (schemeName) {
      schemeName = schemeName.replace(/(?:Folio|No\.|Registrar|Closing|ISIN|UCC)[\s\S]*/i, '').trim();
      schemeName = schemeName.replace(/[\*\#]+$/g, '').trim();
    }
    
    const afterISIN = section.substring(section.indexOf(isin) + isin.length);
    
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
        cleanSection.match(/(?:Closing|Balance|Units?|Qty|Quantity|Volume)\s*(?:Balance|Units?)?\s*:?\s*\b(\d{1,3}(?:,\d{2,3})*\.\d+|\d+\.\d{3,4})\b/i),
        cleanSection.match(/\b(\d{1,3}(?:,\d{2,3})*\.\d{3,4})\b/i)
      ];
      for (const m of unitsMatches) {
        if (m) {
          units = parseFloat(m[1].replace(/,/g, ''));
          break;
        }
      }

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
          
          if (hasFolio || line.match(/(?:Closing|Balance|NAV|Value|Units)/i) || numMatches.length >= 3) {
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
    
    const navDateMatch = afterISIN.match(/(\d{1,2}-[A-Za-z]{3}-\d{4})/);
    const navDate = navDateMatch ? navDateMatch[1] : '';
    
    const registrarMatch = afterISIN.match(/\b(CAMS|KARVY|KFintech|Kfintech)\b/i);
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
 * Export parseCAMSText as parseCAMSTextDirect for unit tests and direct callers
 */
export const parseCAMSTextDirect = parseCAMSText;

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

  const isLikelyCAS = /consolidated\s*account\s*statement|folio|cams|kfin|karvy|cdsl|nsdl|mutual\s*fund|closing\s*balance|unit\s*balance|nav|valuation|\bINF[A-Za-z0-9]{9}\b/i.test(normalizedText);
  if (!isLikelyCAS) {
    return { isValidCAS: false, error: 'The uploaded file does not appear to be a recognized Mutual Fund CAS statement.' };
  }

  let investorName = '';
  let statementPeriod = '';
  let pan = '';

  for (let i = 0; i < Math.min(lines.length, 80); i++) {
    const line = lines[i];
    if (!investorName) {
      const nameMatch = line.match(/(?:investor\s*name|holder\s*name|client\s*name|name\s*of\s*(?:the\s*)?investor|name\s*of\s*(?:the\s*)?holder|investor|holder|name)\s*[:\-]\s*([A-Za-z\s.]{3,40})/i) || 
                         line.match(/^(?:mr\.|mrs\.|ms\.|dr\.)\s+([A-Za-z\s.]{3,40})$/i);
      if (nameMatch && !/statement|consolidated|cams|kfintech|nsdl|cdsl|portfolio|summary/i.test(nameMatch[1])) {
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

  // Parse legacy records from text first
  const legacyRecords = parseCAMSText(normalizedText);

  // Convert to full rich scheme holdings
  const schemes = legacyRecords.map((r, idx) => {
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
      id: `cas_mf_${Date.now()}_${idx}`,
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

  return {
    isValidCAS: schemes.length > 0,
    investorName: investorName || 'Account Holder',
    pan,
    statementPeriod,
    totalSchemes: schemes.length,
    schemes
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
    
    const records = parseCAMSText(fullText);
    
    if (records.length === 0) {
      throw new Error('No mutual fund records found in the CAS statement');
    }
    
    return records;
  } catch (error) {
    if (error.name === 'PasswordException' || (error.message || '').toLowerCase().includes('password')) {
      throw new Error('Invalid password or password-protected PDF');
    }
    throw error;
  }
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


