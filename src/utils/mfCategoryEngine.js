/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * MyCFO — Mutual Funds Category Classification Engine
 * ═══════════════════════════════════════════════════════════════════════════════
 * Authoritative engine for normalizing, inferring, and resolving Mutual Fund
 * categories across spreadsheet imports, CAS statements, and manual entries.
 */

export const ALL_MF_CATEGORIES = [
  'Large Cap',
  'Mid Cap',
  'Small Cap',
  'Flexi Cap',
  'Multi Cap',
  'Value',
  'Contra',
  'Multi Asset',
  'ELSS',
  'Debt',
  'Index',
  'Hybrid',
  'Sectoral/Thematic',
  'International',
  'Gold/Commodity',
  'Others'
];

/**
 * STEP 1: Map common variations, typos, abbreviations, and broker labels to canonical categories
 */
export const CATEGORY_NORMALIZATION_MAP = {
  // Large Cap variants
  'large cap': 'Large Cap',
  'largecap': 'Large Cap',
  'large-cap': 'Large Cap',
  'large cap fund': 'Large Cap',
  'large-cap fund': 'Large Cap',
  'lc': 'Large Cap',
  'bluechip': 'Large Cap',
  'blue chip': 'Large Cap',
  'bluechip fund': 'Large Cap',
  'top 100': 'Large Cap',
  'nifty 50': 'Large Cap',

  // Mid Cap variants
  'mid cap': 'Mid Cap',
  'midcap': 'Mid Cap',
  'mid-cap': 'Mid Cap',
  'mid cap fund': 'Mid Cap',
  'mid-cap fund': 'Mid Cap',
  'mc': 'Mid Cap',
  'emerging equities': 'Mid Cap',

  // Small Cap variants
  'small cap': 'Small Cap',
  'smallcap': 'Small Cap',
  'small-cap': 'Small Cap',
  'small cap fund': 'Small Cap',
  'small-cap fund': 'Small Cap',
  'sc': 'Small Cap',

  // Flexi Cap / Multi Cap variants
  'flexi cap': 'Flexi Cap',
  'flexicap': 'Flexi Cap',
  'flexi-cap': 'Flexi Cap',
  'flexi cap fund': 'Flexi Cap',
  'flexi-cap fund': 'Flexi Cap',
  'multi cap': 'Multi Cap',
  'multicap': 'Multi Cap',
  'multi-cap': 'Multi Cap',
  'multi cap fund': 'Multi Cap',
  'multi-cap fund': 'Multi Cap',
  'focused': 'Flexi Cap',
  'focused fund': 'Flexi Cap',

  // Value variants
  'value': 'Value',
  'value fund': 'Value',
  'value funds': 'Value',
  'value discovery': 'Value',
  'value discovery fund': 'Value',
  'value equity': 'Value',
  'value opportunities': 'Value',
  'value opportunities fund': 'Value',
  'value oriented': 'Value',
  'value-oriented': 'Value',
  'value oriented fund': 'Value',
  'pure value': 'Value',
  'pure value fund': 'Value',
  'equity value': 'Value',
  'equity value fund': 'Value',
  'equity value oriented': 'Value',
  'equity value oriented fund': 'Value',
  'equity scheme value': 'Value',
  'equity scheme value fund': 'Value',
  'equity: value': 'Value',
  'equity - value': 'Value',
  'equity: value oriented': 'Value',
  'equity - value oriented': 'Value',
  'equity: value oriented fund': 'Value',
  'equity (value)': 'Value',
  'pe fund': 'Value',
  'equity pe': 'Value',
  'equity p/e': 'Value',
  'equity p e': 'Value',

  // Contra variants
  'contra': 'Contra',
  'contra fund': 'Contra',
  'contra funds': 'Contra',
  'contrarian': 'Contra',
  'contrarian fund': 'Contra',
  'contrarian funds': 'Contra',
  'contra equity': 'Contra',
  'equity contra': 'Contra',
  'equity contra fund': 'Contra',
  'equity contra funds': 'Contra',
  'equity scheme contra': 'Contra',
  'equity scheme contra fund': 'Contra',
  'contra oriented': 'Contra',
  'contra oriented fund': 'Contra',
  'equity: contra': 'Contra',
  'equity - contra': 'Contra',
  'equity (contra)': 'Contra',

  // Combined Value / Contra labels (disambiguated by fund name in resolveFundCategory)
  'value contra': 'Value',
  'value / contra': 'Value',
  'contra value': 'Contra',
  'contra / value': 'Contra',
  'equity value contra': 'Value',
  'equity contra value': 'Contra',
  'equity: value / contra': 'Value',
  'equity - value / contra': 'Value',

  // ELSS variants
  'elss': 'ELSS',
  'tax saver': 'ELSS',
  'tax saving': 'ELSS',
  'tax saving fund': 'ELSS',
  'elss fund': 'ELSS',
  'elss (tax saver)': 'ELSS',
  'tax advantage': 'ELSS',
  'long term equity': 'ELSS',

  // Debt variants
  'debt': 'Debt',
  'debt fund': 'Debt',
  'corporate bond': 'Debt',
  'corporate debt': 'Debt',
  'liquid': 'Debt',
  'liquid fund': 'Debt',
  'overnight': 'Debt',
  'overnight fund': 'Debt',
  'gilt': 'Debt',
  'gilt fund': 'Debt',
  'income fund': 'Debt',
  'ultra short': 'Debt',
  'ultra short duration': 'Debt',
  'ultra short term': 'Debt',
  'short duration': 'Debt',
  'short term': 'Debt',
  'low duration': 'Debt',
  'money market': 'Debt',
  'money market fund': 'Debt',
  'dynamic bond': 'Debt',
  'banking & psu': 'Debt',
  'banking and psu': 'Debt',
  'credit risk': 'Debt',
  'floater': 'Debt',
  'debt / hybrid': 'Debt',

  // Index / Passive variants
  'index': 'Index',
  'index fund': 'Index',
  'passive': 'Index',
  'etf': 'Index',
  'nifty index': 'Index',
  'sensex index': 'Index',
  'index / etf': 'Index',

  // Hybrid variants
  'hybrid': 'Hybrid',
  'hybrid fund': 'Hybrid',
  'balanced': 'Hybrid',
  'balanced fund': 'Hybrid',
  'balanced advantage': 'Hybrid',
  'balanced advantage fund': 'Hybrid',
  'baf': 'Hybrid',
  'aggressive hybrid': 'Hybrid',
  'conservative hybrid': 'Hybrid',
  'dynamic asset allocation': 'Hybrid',
  // Multi Asset variants
  'multi asset': 'Multi Asset',
  'multi-asset': 'Multi Asset',
  'multi asset allocation': 'Multi Asset',
  'multi-asset allocation': 'Multi Asset',
  'multi asset fund': 'Multi Asset',
  'multi-asset fund': 'Multi Asset',
  'multi asset allocation fund': 'Multi Asset',
  'multi-asset allocation fund': 'Multi Asset',
  'equity savings': 'Hybrid',
  'arbitrage': 'Hybrid',
  'arbitrage fund': 'Hybrid',

  // Sectoral / Thematic
  'sectoral': 'Sectoral/Thematic',
  'thematic': 'Sectoral/Thematic',
  'sector fund': 'Sectoral/Thematic',
  'sectoral / thematic': 'Sectoral/Thematic',
  'sectoral/thematic': 'Sectoral/Thematic',
  'pharma': 'Sectoral/Thematic',
  'healthcare': 'Sectoral/Thematic',
  'infra': 'Sectoral/Thematic',
  'infrastructure': 'Sectoral/Thematic',
  'technology': 'Sectoral/Thematic',
  'technology fund': 'Sectoral/Thematic',
  'tech': 'Sectoral/Thematic',
  'it fund': 'Sectoral/Thematic',
  'psu': 'Sectoral/Thematic',
  'psu equity': 'Sectoral/Thematic',
  'banking': 'Sectoral/Thematic',
  'banking fund': 'Sectoral/Thematic',
  'financial services': 'Sectoral/Thematic',
  'energy': 'Sectoral/Thematic',
  'energy fund': 'Sectoral/Thematic',
  'consumption': 'Sectoral/Thematic',
  'mfg': 'Sectoral/Thematic',
  'manufacturing': 'Sectoral/Thematic',
  'esg': 'Sectoral/Thematic',
  'dividend yield': 'Sectoral/Thematic',
  'special situations': 'Sectoral/Thematic',

  // International
  'international': 'International',
  'global': 'International',
  'us fund': 'International',
  'us equity': 'International',
  'overseas': 'International',
  'foreign': 'International',
  'nasdaq': 'International',
  's&p 500': 'International',
  'fof overseas': 'International',

  // Gold / Commodity
  'gold': 'Gold/Commodity',
  'gold fund': 'Gold/Commodity',
  'gold etf': 'Gold/Commodity',
  'silver': 'Gold/Commodity',
  'silver fund': 'Gold/Commodity',
  'silver etf': 'Gold/Commodity',
  'commodity': 'Gold/Commodity',
  'commodities': 'Gold/Commodity',

  // Others
  'others': 'Others',
  'other': 'Others'
};

/**
 * Normalize raw category string from file.
 * Returns canonical category string or null if unmapped.
 */
export function normalizeCategoryString(rawCategory) {
  if (!rawCategory || typeof rawCategory !== 'string') return null;
  const trimmed = rawCategory.trim();
  if (!trimmed) return null;

  if (CATEGORY_NORMALIZATION_MAP[trimmed]) return CATEGORY_NORMALIZATION_MAP[trimmed];
  const lower = trimmed.toLowerCase();
  if (CATEGORY_NORMALIZATION_MAP[lower]) return CATEGORY_NORMALIZATION_MAP[lower];

  // Strip punctuation like colons, hyphens, underscores, slashes, parentheses, brackets, commas
  const cleaned = lower.replace(/[:\-_/(),[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  if (CATEGORY_NORMALIZATION_MAP[cleaned]) return CATEGORY_NORMALIZATION_MAP[cleaned];

  return null;
}

/**
 * STEP 2: Regex rules for inferring category directly from the fund name
 */
export const FUND_NAME_KEYWORD_MAP = [
  { pattern: /gold\s*fund|gold\s*etf|gold|silver\s*etf|silver\s*fund|silver|commodity/i, category: 'Gold/Commodity' },
  { pattern: /large[\s-]*cap|bluechip|blue\s*chip|top\s*100|nifty\s*50\b|frontline/i, category: 'Large Cap' },
  { pattern: /mid[\s-]*cap|emerging\s*equit/i, category: 'Mid Cap' },
  { pattern: /small[\s-]*cap/i, category: 'Small Cap' },
  { pattern: /contra|contrarian/i, category: 'Contra' },
  { pattern: /value\s*discovery|value\s*fund|value\s*opportunities|value\s*equity|\bvalue\b|\bp[\/\s]?e\b|equity\s*p[\/\s]?e/i, category: 'Value' },
  { pattern: /flexi[\s-]*cap|focused|focus\s*25|focus\s*30|special\s*situations/i, category: 'Flexi Cap' },
  { pattern: /multi[\s-]*cap/i, category: 'Multi Cap' },
  { pattern: /elss|tax\s*saver|tax\s*sav|tax\s*relief|long\s*term\s*equity/i, category: 'ELSS' },
  { pattern: /liquid|overnight|ultra\s*short|corporate\s*bond|gilt|debt|income\s*fund|money\s*market|short\s*duration|low\s*duration|dynamic\s*bond|credit\s*risk|banking\s*&?\s*psu|floater/i, category: 'Debt' },
  { pattern: /index|nifty\s*(?!50\b)|sensex|passive|etf/i, category: 'Index' },
  { pattern: /multi[\s-]*asset/i, category: 'Multi Asset' },
  { pattern: /hybrid|balanced\s*advantage|aggressive\s*hybrid|conservative\s*hybrid|dynamic\s*asset|equity\s*savings|arbitrage/i, category: 'Hybrid' },
  { pattern: /pharma|healthcare|infra|technology|tech\s*fund|it\s*fund|digital|psu\s*equity|banking\s*(?!&)|financial\s*services|energy\s*fund|consumption|manufacturing|esg|dividend\s*yield/i, category: 'Sectoral/Thematic' },
  { pattern: /international|global|us\s*(fund|equity)|overseas|nasdaq|s&p\s*500|greater\s*china/i, category: 'International' }
];

/**
 * Infer category from the fund name using Indian AMC naming conventions.
 * Defaults safely to 'Others' so categories are never undefined or blank.
 */
export function inferCategoryFromFundName(fundName) {
  if (!fundName || typeof fundName !== 'string') return 'Others';

  for (const rule of FUND_NAME_KEYWORD_MAP) {
    if (rule.pattern.test(fundName)) {
      return rule.category;
    }
  }

  return 'Others';
}

/**
 * STEP 3: Combined Resolution Logic
 * Tier 1: Normalize file's Category column
 * Tier 2: Infer from fund name
 * Tier 3: Safe fallback to 'Others'
 */
export function resolveFundCategory(rawCategory, fundName) {
  const rawStr = String(rawCategory || '').trim().toLowerCase();

  // Disambiguate when category label mentions both Value and Contra (e.g. CAS/SEBI "Value / Contra" category)
  if (rawStr.includes('contra') && rawStr.includes('value')) {
    const inferredFromName = inferCategoryFromFundName(fundName);
    if (inferredFromName === 'Contra' || inferredFromName === 'Value') {
      return { category: inferredFromName, source: 'file' };
    }
    if (/contra|contrarian/i.test(fundName || '')) {
      return { category: 'Contra', source: 'file' };
    }
    return { category: 'Value', source: 'file' };
  }

  // Tier 1: Normalize file's Category column
  const normalizedFromFile = normalizeCategoryString(rawCategory);
  if (normalizedFromFile) {
    if (normalizedFromFile === 'Others') {
      const inferred = inferCategoryFromFundName(fundName);
      if (inferred !== 'Others') {
        return { category: inferred, source: 'inferred' };
      }
    }
    return { category: normalizedFromFile, source: 'file' };
  }

  // Tier 2: Infer from fund name
  const inferredFromName = inferCategoryFromFundName(fundName);
  return {
    category: inferredFromName,
    source: inferredFromName === 'Others' ? 'unresolved' : 'inferred'
  };
}

/**
 * Process a single imported row to attach resolved category and resolution source
 */
export function processMFImportRow(row) {
  const rawCat = row['Category'] || row.category || row.rawCategory || row.fundSubType || '';
  const name = row['Fund Name'] || row.schemeName || row.fundName || '';
  const resolution = resolveFundCategory(rawCat, name);

  return {
    ...row,
    resolvedCategory: resolution.category,
    categorySource: resolution.source
  };
}

/**
 * Build category report across all imported rows to detect if user review is needed
 */
export function buildImportCategoryReport(rows) {
  if (!rows || !Array.isArray(rows)) {
    return { processed: [], needsReviewCount: 0, needsReview: [] };
  }

  const processed = rows.map(processMFImportRow);
  const needsReview = processed.filter(r => r.categorySource !== 'file');

  return {
    processed,
    needsReviewCount: needsReview.length,
    needsReview
  };
}

/**
 * STEP 7: Defensive guard for category allocation calculation.
 * Ensures allocation totals aggregate perfectly into valid canonical categories matching the fund name.
 */
export function buildCategoryAllocation(holdings) {
  const totals = {};
  ALL_MF_CATEGORIES.forEach(cat => {
    totals[cat] = 0;
  });

  if (!holdings || !Array.isArray(holdings)) return totals;

  holdings.forEach(fund => {
    const rawCat = fund.category || fund.fundSubType || '';
    const name = fund.schemeName || fund.fundName || fund.name || '';

    let category = 'Others';
    // If fund.fundSubType is explicitly a canonical category other than 'Others' (user-selected in UI)
    if (fund.fundSubType && ALL_MF_CATEGORIES.includes(fund.fundSubType) && fund.fundSubType !== 'Others') {
      category = fund.fundSubType;
    } else if (fund.category && ALL_MF_CATEGORIES.includes(fund.category) && fund.category !== 'Others') {
      category = fund.category;
    } else if (rawCat && ALL_MF_CATEGORIES.includes(rawCat) && rawCat !== 'Others') {
      category = rawCat;
    } else {
      // Disambiguate or infer cleanly from fund name
      const res = resolveFundCategory(rawCat, name);
      category = res.category || 'Others';
    }

    const value = Number(fund.marketValue) || (Number(fund.unitBalance || fund.units || 0) * Number(fund.nav || fund.currentNav || 0)) || Number(fund.costValue || 0);
    totals[category] = (totals[category] || 0) + value;
  });

  return totals;
}
