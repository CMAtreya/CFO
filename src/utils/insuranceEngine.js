// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Standardized Canonical Insurance Engine & Calculation Suite
// ═══════════════════════════════════════════════════════════════════════════════

import { genId, today } from './formatters.js';
import { parseExcelDate } from './importSchemas.js';

/**
 * Fixed Canonical Policy Categories (Section 15)
 */
export const ALL_INSURANCE_CATEGORIES = [
  'Term Life',
  'Health/Mediclaim',
  'Endowment',
  'ULIP',
  'Vehicle Insurance',
  'Critical Illness',
  'Property Insurance',
  'Business Insurance',
  'Others'
];

export const POLICY_TYPES = ALL_INSURANCE_CATEGORIES;

/**
 * Policy Type Normalization Mapping (Section 5)
 */
export const POLICY_TYPE_MAP = {
  'term': 'Term Life',
  'term life': 'Term Life',
  'life': 'Term Life',
  'pure term': 'Term Life',
  'term plan': 'Term Life',

  'health': 'Health/Mediclaim',
  'mediclaim': 'Health/Mediclaim',
  'health insurance': 'Health/Mediclaim',
  'health/mediclaim': 'Health/Mediclaim',
  'family floater': 'Health/Mediclaim',
  'floater': 'Health/Mediclaim',
  'medical': 'Health/Mediclaim',

  'endowment': 'Endowment',
  'money back': 'Endowment',
  'guaranteed return': 'Endowment',
  'savings': 'Endowment',
  'traditional': 'Endowment',

  'ulip': 'ULIP',
  'unit linked': 'ULIP',

  'critical illness': 'Critical Illness',
  'critical illness rider': 'Critical Illness',
  'critical': 'Critical Illness',
  'ci': 'Critical Illness',

  'vehicle': 'Vehicle Insurance',
  'car': 'Vehicle Insurance',
  'motor': 'Vehicle Insurance',
  'motor insurance': 'Vehicle Insurance',
  'auto': 'Vehicle Insurance',
  'two wheeler': 'Vehicle Insurance',

  'property': 'Property Insurance',
  'home insurance': 'Property Insurance',
  'home': 'Property Insurance',
  'fire': 'Property Insurance',

  'business': 'Business Insurance',
  'commercial': 'Business Insurance'
};

/**
 * Pure Protection vs Investment Classifications (Section 18)
 */
export const PURE_PROTECTION_TYPES = [
  'Term Life',
  'Health/Mediclaim',
  'Critical Illness',
  'Vehicle Insurance',
  'Property Insurance',
  'Business Insurance'
];

export const INVESTMENT_LINKED_TYPES = [
  'Endowment',
  'ULIP'
];

/**
 * SECTION 4: Money Normalization (parseMoney)
 * Converts any numeric, formatted string, or shorthand ('1 Cr', '₹25.00 L', '1,50,000') into integer INR rupees.
 */
export function parseMoney(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const str = String(val).trim().replace(/₹/g, '').replace(/,/g, '');
  if (!str) return 0;

  const lower = str.toLowerCase();
  // Crore shorthand
  if (lower.includes('cr') || lower.includes('crore')) {
    const numPart = parseFloat(lower.replace(/[^0-9.]/g, ''));
    return isNaN(numPart) ? 0 : Math.round(numPart * 10000000);
  }
  // Lakh shorthand (ensure not matching 'lapsed')
  if ((lower.includes('l') || lower.includes('lakh') || lower.includes('lac')) && !lower.includes('lapsed')) {
    const numPart = parseFloat(lower.replace(/[^0-9.]/g, ''));
    return isNaN(numPart) ? 0 : Math.round(numPart * 100000);
  }
  // Thousand shorthand
  if (lower.includes('k')) {
    const numPart = parseFloat(lower.replace(/[^0-9.]/g, ''));
    return isNaN(numPart) ? 0 : Math.round(numPart * 1000);
  }

  const cleanNum = parseFloat(str.replace(/[^0-9.-]/g, ''));
  return isNaN(cleanNum) ? 0 : cleanNum;
}

/**
 * SECTION 5: Policy Type Normalizer
 */
export function normalizePolicyType(rawType) {
  if (!rawType) return 'Others';
  const clean = String(rawType).trim().toLowerCase();
  if (POLICY_TYPE_MAP[clean]) return POLICY_TYPE_MAP[clean];
  for (const [k, v] of Object.entries(POLICY_TYPE_MAP)) {
    if (clean.includes(k)) return v;
  }
  return 'Others';
}

/**
 * SECTION 9: Premium Frequency Normalizer
 */
export function normalizeFrequency(freq) {
  const str = String(freq || '').trim().toLowerCase();
  if (str.includes('month')) return 'Monthly';
  if (str.includes('quart')) return 'Quarterly';
  if (str.includes('half') || str.includes('semi')) return 'Half-Yearly';
  if (str.includes('single') || str.includes('one')) return 'Single';
  return 'Annual';
}

/**
 * SECTION 9: Annualize Premium Calculation
 */
export function annualizePremium(amount, frequency) {
  const num = Number(amount) || 0;
  const freq = normalizeFrequency(frequency);
  switch (freq) {
    case 'Monthly': return num * 12;
    case 'Quarterly': return num * 4;
    case 'Half-Yearly': return num * 2;
    case 'Annual': return num;
    case 'Single': return 0;
    default: return num;
  }
}

/**
 * Parse Date string or Excel serial number into JS Date object
 */
export function parsePolicyDate(dateStr) {
  if (!dateStr || dateStr === 'Renewable') return null;
  if (dateStr instanceof Date) return isNaN(dateStr.getTime()) ? null : dateStr;

  const str = String(dateStr).trim();
  if (str.includes('-')) {
    const parts = str.split('-');
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        // YYYY-MM-DD
        return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      } else {
        // DD-MM-YYYY or DD-MMM-YY
        const day = parseInt(parts[0], 10) || 1;
        const mStr = parts[1].toLowerCase();
        const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
        const mIdx = months.indexOf(mStr);
        let yr = parseInt(parts[2], 10) || 2030;
        if (yr < 100) yr = yr > 50 ? 1900 + yr : 2000 + yr;
        const month = mIdx !== -1 ? mIdx : (parseInt(parts[1], 10) - 1 || 0);
        return new Date(yr, month, day);
      }
    }
  }
  const d = new Date(str);
  return !isNaN(d.getTime()) ? d : null;
}

/**
 * Central Forward-Looking Next Due Date Calculation
 */
export function getCalculatedNextDueDateStr(startDateStr, todayDateObj = new Date()) {
  if (!startDateStr || startDateStr === 'Renewable') return 'Renewable';

  let month = 1;
  let day = 1;

  if (typeof startDateStr === 'string' && startDateStr.includes('-')) {
    const parts = startDateStr.split('-');
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        month = parseInt(parts[1], 10) || 1;
        day = parseInt(parts[2], 10) || 1;
      } else {
        day = parseInt(parts[0], 10) || 1;
        const mStr = parts[1].toLowerCase();
        const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
        const mIdx = months.indexOf(mStr);
        if (mIdx !== -1) month = mIdx + 1;
        else month = parseInt(parts[1], 10) || 1;
      }
    }
  } else {
    const d = new Date(startDateStr);
    if (!isNaN(d.getTime())) {
      month = d.getMonth() + 1;
      day = d.getDate();
    }
  }

  const curYear = todayDateObj.getFullYear();
  let candidate = new Date(curYear, month - 1, day);

  if (candidate < todayDateObj) {
    candidate = new Date(curYear + 1, month - 1, day);
  }

  const yyyy = candidate.getFullYear();
  const mm = String(candidate.getMonth() + 1).padStart(2, '0');
  const dd = String(candidate.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * SECTION 7 & 25: Policy Status Calculator
 */
export function calculatePolicyStatus(policy, todayDateObj = new Date()) {
  if (!policy) return 'ACTIVE';

  const manualStatus = String(policy.status || '').toUpperCase().trim();
  if (manualStatus === 'CLOSED' || manualStatus === 'CANCELLED' || manualStatus === 'SURRENDERED') return 'CLOSED';
  if (manualStatus === 'LAPSED' || manualStatus === 'INACTIVE') return 'LAPSED';
  if (manualStatus === 'MATURED') return 'MATURED';

  const todayTime = todayDateObj.getTime();
  const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;

  const policyType = normalizePolicyType(policy.type || policy.policyType || policy.policy_type);
  const rawEnd = String(policy.endDate || policy.maturityDate || '').toLowerCase().trim();
  const isRenewable = rawEnd === 'renewable' || policyType === 'Health/Mediclaim' || policyType === 'Vehicle Insurance';

  if (!isRenewable && policy.maturityDate && policy.maturityDate !== 'Renewable') {
    const matDate = parsePolicyDate(policy.maturityDate || policy.endDate);
    if (matDate && !isNaN(matDate.getTime())) {
      if (matDate.getTime() < todayTime) {
        return 'MATURED';
      }
      const diff = matDate.getTime() - todayTime;
      if (diff > 0 && diff <= ninetyDaysMs) {
        return 'EXPIRING_SOON';
      }
    }
  }

  if (isRenewable) {
    const matDate = parsePolicyDate(policy.maturityDate || policy.endDate);
    if (matDate && !isNaN(matDate.getTime())) {
      const diff = matDate.getTime() - todayTime;
      if (diff > 0 && diff <= ninetyDaysMs) {
        return 'EXPIRING_SOON';
      }
    }
    return 'RENEWABLE';
  }

  return 'ACTIVE';
}

/**
 * Check if policy is active protection
 */
export function isPolicyActive(policy, todayDateObj = new Date()) {
  const status = calculatePolicyStatus(policy, todayDateObj);
  return status === 'ACTIVE' || status === 'RENEWABLE' || status === 'EXPIRING_SOON';
}

/**
 * SECTION 2: Canonical Insurance Record Normalizer
 */
export function normalizeInsuranceRecord(raw, options = {}) {
  const { owners = [], primaryOwnerId = 'owner_1' } = options;
  const id = raw.id || genId();
  const policyName = raw.policy_name || raw.policyName || raw.name || raw.policy || raw['Policy Name'] || raw['policy_name'] || raw['Policy'] || 'Insurance Policy';
  const insurer = raw.insurer || raw['Insurer'] || 'LIC of India';
  const policyType = normalizePolicyType(raw.policyType || raw.type || raw['Policy Type']);

  let ownerId = raw.ownerId || raw.owner_id || raw.owner || raw['Owner'];
  let ownerName = raw.ownerName || raw.owner_name;

  if (owners && owners.length > 0) {
    const rawOwnerStr = String(ownerId || ownerName || raw.fileOwner || raw.ownerCode || '').toLowerCase().trim();
    const matched = owners.find(o => {
      const oIdStr = String(o.id || '').toLowerCase().trim();
      const oNameStr = String(o.name || '').toLowerCase().trim();
      return (
        oIdStr === rawOwnerStr ||
        oNameStr === rawOwnerStr ||
        (rawOwnerStr && (oNameStr.includes(rawOwnerStr) || rawOwnerStr.includes(oNameStr))) ||
        (rawOwnerStr === 'cm' && (oNameStr.includes('chinmaya') || o.is_primary)) ||
        (rawOwnerStr === 'primary' && o.is_primary)
      );
    });
    if (matched) {
      ownerId = matched.id;
      ownerName = matched.name;
    } else if (!ownerId || !owners.some(o => o.id === ownerId)) {
      const primary = owners.find(o => o.is_primary) || owners[0];
      ownerId = primary.id;
      ownerName = primary.name;
    }
  }

  const sumAssured = parseMoney(raw.sumAssured ?? raw.sum_assured ?? raw['Sum Assured'] ?? 0);
  const premiumAmount = parseMoney(raw.premiumAmount ?? raw.premium ?? raw.premium_amount ?? raw['Premium Amount'] ?? 0);
  const premiumFrequency = normalizeFrequency(raw.premiumFrequency || raw.premiumFreq || raw.frequency || raw['Premium Frequency'] || 'Annual');

  const startDate = parseExcelDate(raw.startDate || raw.start_date || raw['Policy Start Date'], today());

  let rawEnd = raw.maturityDate || raw.endDate || raw.end_date || raw['Maturity Date'];
  let maturityDate = '';
  if (String(rawEnd).toLowerCase().trim() === 'renewable') {
    maturityDate = 'Renewable';
  } else if (rawEnd) {
    maturityDate = parseExcelDate(rawEnd, '');
  }

  let nextDueDate = raw.nextDueDate || raw.nextPremiumDate || raw['Next Due Date'];
  if (nextDueDate && String(nextDueDate).toLowerCase() !== 'renewable') {
    nextDueDate = parseExcelDate(nextDueDate, '');
  } else {
    nextDueDate = getCalculatedNextDueDateStr(startDate, new Date());
  }

  const isPure = PURE_PROTECTION_TYPES.includes(policyType);
  const isInvest = INVESTMENT_LINKED_TYPES.includes(policyType);

  const maturityValue = isInvest ? parseMoney(raw.maturityValue ?? raw.maturity_value ?? raw['Maturity Value'] ?? 0) : 0;
  const nominee = String(raw.nominee || raw['Nominee'] || 'Primary Dependent').trim();
  const notes = String(raw.notes || raw.remarks || raw['Notes'] || '').trim();

  const status = calculatePolicyStatus({ ...raw, policyType, maturityDate }, options.todayDateObj || new Date());
  const active = isPolicyActive({ ...raw, policyType, maturityDate, status }, options.todayDateObj || new Date());

  return {
    id,
    policyName,
    policy_name: policyName,
    insurer,
    type: policyType,
    policyType,
    owner_id: ownerId,
    ownerId,
    ownerName: ownerName || 'Primary Member',
    sumAssured,
    premium: premiumAmount,
    premiumAmount,
    premiumFreq: premiumFrequency,
    premiumFrequency,
    startDate,
    nextDueDate,
    nextPremiumDate: nextDueDate,
    endDate: maturityDate,
    maturityDate,
    maturityValue,
    nominee: raw.nominee || raw['Nominee'] || '',
    notes: raw.notes || raw['Notes'] || '',
    status,
    isActive: active,
    isPureProtection: isPure,
    isInvestmentLinked: isInvest
  };
}

/**
 * SECTION 3: Categorize policies by status
 */
export function categorizePoliciesByStatus(policies = [], todayDateObj = new Date()) {
  const categories = {
    active: [],
    inactive: [],
    matured: [],
    lapsed: [],
    renewable: [],
    expiringSoon: []
  };

  policies.forEach(raw => {
    const p = normalizeInsuranceRecord(raw);
    const st = calculatePolicyStatus(p, todayDateObj);
    if (st === 'ACTIVE') {
      categories.active.push(p);
    } else if (st === 'RENEWABLE') {
      categories.renewable.push(p);
      categories.active.push(p);
    } else if (st === 'EXPIRING_SOON') {
      categories.expiringSoon.push(p);
      categories.active.push(p);
    } else if (st === 'MATURED') {
      categories.matured.push(p);
      categories.inactive.push(p);
    } else if (st === 'LAPSED') {
      categories.lapsed.push(p);
      categories.inactive.push(p);
    } else {
      categories.inactive.push(p);
    }
  });

  return categories;
}

/**
 * SECTION 11: Term Life Coverage Adequacy Calculation
 */
export function calculateCoverageAdequacy(actualTermCover, annualFamilyIncome = 3000000) {
  const income = Math.max(1, Number(annualFamilyIncome) || 3000000);
  const recommendedTermCover = income * 10;
  const actualCover = Math.max(0, Number(actualTermCover) || 0);
  const adequacyScore = Math.min(100, Math.round((actualCover / recommendedTermCover) * 100));
  const protectionGap = Math.max(0, recommendedTermCover - actualCover);

  let healthStatus = 'Well Insured';
  let badgeClass = 'bg-[#1b6b51]/15 text-[#1b6b51]';

  if (adequacyScore < 50) {
    healthStatus = 'Underinsured';
    badgeClass = 'bg-red-100 text-[#ba1a1a]';
  } else if (adequacyScore < 80) {
    healthStatus = 'Moderately Insured';
    badgeClass = 'bg-amber-100 text-[#725c00]';
  }

  return {
    annualFamilyIncome: income,
    recommendedTermCover,
    actualTermCover: actualCover,
    adequacyScore,
    protectionGap,
    healthStatus,
    badgeClass
  };
}

/**
 * SECTION 19: Transparent Insurance Health Score Model
 * termScore (0.5 weight) + healthScore (0.3 weight) + criticalIllnessScore (0.2 weight)
 */
export function calculateInsuranceHealthScore({ currentTermCover = 0, recommendedTermCover = 30000000, healthCover = 0, criticalCover = 0 }) {
  const rec = Math.max(1, recommendedTermCover);
  const termScore = Math.min(1, Math.max(0, currentTermCover / rec));
  const healthScore = healthCover > 0 ? 1 : 0;
  const criticalScore = criticalCover > 0 ? 1 : 0;

  const score = Math.round((termScore * 0.5 + healthScore * 0.3 + criticalScore * 0.2) * 100);

  let status = 'Well Protected';
  let badgeClass = 'bg-[#1b6b51]/15 text-[#1b6b51]';
  if (score < 50) {
    status = 'High Risk Gap';
    badgeClass = 'bg-red-100 text-[#ba1a1a]';
  } else if (score < 80) {
    status = 'Moderate Protection';
    badgeClass = 'bg-amber-100 text-[#725c00]';
  }

  return {
    score,
    status,
    badgeClass,
    termScore: Math.round(termScore * 100),
    healthScore: healthScore * 100,
    criticalScore: criticalScore * 100,
    methodology: 'Weighted: 50% Term Adequacy + 30% Health Cover + 20% Critical Illness'
  };
}

/**
 * SECTION 15: Insurance Allocation Distribution
 */
export function buildInsuranceAllocation(policies = []) {
  const totals = {};
  ALL_INSURANCE_CATEGORIES.forEach(cat => { totals[cat] = 0; });

  policies.forEach(raw => {
    const p = normalizeInsuranceRecord(raw);
    if (!p.isActive) return;
    const cat = ALL_INSURANCE_CATEGORIES.includes(p.policyType) ? p.policyType : 'Others';
    totals[cat] = (totals[cat] || 0) + p.sumAssured;
  });

  return totals;
}

/**
 * SECTION 4, 8, 9, 10, 18, 20: Comprehensive Derived Insurance Summary
 */
export function calculateInsuranceSummary(policies = [], options = {}) {
  const { annualFamilyIncome = 3000000, todayDateObj = new Date(), owners = [] } = options;

  let totalSumAssured = 0;
  let annualPremium = 0;
  let totalMaturityValue = 0;
  let expiringSoonCount = 0;

  const allocation = {};
  ALL_INSURANCE_CATEGORIES.forEach(cat => { allocation[cat] = 0; });

  const activePolicies = [];
  const inactivePolicies = [];

  policies.forEach(raw => {
    const p = normalizeInsuranceRecord(raw, { owners });
    if (p.isActive) {
      activePolicies.push(p);
      totalSumAssured += p.sumAssured;
      annualPremium += annualizePremium(p.premiumAmount, p.premiumFrequency);
      totalMaturityValue += (p.maturityValue || 0);

      const cat = ALL_INSURANCE_CATEGORIES.includes(p.policyType) ? p.policyType : 'Others';
      allocation[cat] = (allocation[cat] || 0) + p.sumAssured;

      const st = calculatePolicyStatus(p, todayDateObj);
      if (st === 'EXPIRING_SOON') {
        expiringSoonCount += 1;
      }
    } else {
      inactivePolicies.push(p);
    }
  });

  const monthlyPremium = Math.round(annualPremium / 12);
  const currentTermCover = allocation['Term Life'] || 0;
  const adequacy = calculateCoverageAdequacy(currentTermCover, annualFamilyIncome);

  const pureProtectionTotal = (allocation['Term Life'] || 0) +
    (allocation['Health/Mediclaim'] || 0) +
    (allocation['Critical Illness'] || 0) +
    (allocation['Vehicle Insurance'] || 0) +
    (allocation['Property Insurance'] || 0) +
    (allocation['Business Insurance'] || 0);

  const pureProtectionPercentage = totalSumAssured > 0 ? Number(((pureProtectionTotal / totalSumAssured) * 100).toFixed(1)) : 0;
  const premiumToIncomeRatio = annualFamilyIncome > 0 ? Number(((annualPremium / annualFamilyIncome) * 100).toFixed(1)) : 0;

  const healthAnalysis = calculateInsuranceHealthScore({
    currentTermCover,
    recommendedTermCover: adequacy.recommendedTermCover,
    healthCover: allocation['Health/Mediclaim'] || 0,
    criticalCover: allocation['Critical Illness'] || 0
  });

  return {
    policies: policies.map(p => normalizeInsuranceRecord(p, { owners })),
    activePolicies,
    inactivePolicies,
    activeCount: activePolicies.length,
    totalCount: policies.length,
    totalSumAssured,
    annualPremium,
    monthlyPremium,
    totalMaturityValue,
    currentTermCover,
    recommendedTermCover: adequacy.recommendedTermCover,
    coverageAdequacy: adequacy.adequacyScore,
    protectionGap: adequacy.protectionGap,
    pureProtectionTotal,
    pureProtectionPercentage,
    premiumToIncomeRatio,
    expiringSoonCount,
    allocation,
    healthStatus: adequacy.healthStatus,
    badgeClass: adequacy.badgeClass,
    healthAnalysis,
    annualFamilyIncome
  };
}

/**
 * SECTION 21: Family Coverage Map Calculation
 */
export function calculateCoverageByOwner(policies = [], owners = []) {
  const ownerList = Array.isArray(owners) && owners.length > 0
    ? owners
    : [{ id: 'owner_1', name: 'Primary Member', is_primary: true }];

  return ownerList.map(owner => {
    const ownerIdLower = String(owner.id || '').toLowerCase().trim();
    const ownerNameLower = String(owner.name || '').toLowerCase().trim();

    const memberPolicies = (policies || [])
      .map(p => normalizeInsuranceRecord(p, { owners: ownerList }))
      .filter(p => {
        if (!p.isActive) return false;
        const pOwnerId = String(p.owner_id || p.ownerId || '').toLowerCase().trim();
        const pOwnerName = String(p.ownerName || '').toLowerCase().trim();
        const isMatched = pOwnerId === ownerIdLower ||
                          pOwnerName === ownerNameLower ||
                          (ownerNameLower && pOwnerName && (pOwnerName.includes(ownerNameLower) || ownerNameLower.includes(pOwnerName))) ||
                          ((owner.is_primary || owner === ownerList[0]) && (!pOwnerId || pOwnerId === 'owner_cm' || pOwnerId === 'cm' || pOwnerId === 'owner_1' || pOwnerId === 'primary' || !ownerList.some(o => String(o.id).toLowerCase().trim() === pOwnerId)));
        return isMatched;
      });

    let termCover = 0;
    let healthCover = 0;
    let criticalCover = 0;
    let otherCover = 0;
    let annualPremiumOutflow = 0;
    let maturityValue = 0;

    memberPolicies.forEach(p => {
      annualPremiumOutflow += annualizePremium(p.premiumAmount, p.premiumFrequency);
      maturityValue += (p.maturityValue || 0);

      if (p.policyType === 'Term Life') {
        termCover += p.sumAssured;
      } else if (p.policyType === 'Health/Mediclaim') {
        healthCover += p.sumAssured;
      } else if (p.policyType === 'Critical Illness') {
        criticalCover += p.sumAssured;
      } else {
        otherCover += p.sumAssured;
      }
    });

    const totalCoverage = termCover + healthCover + criticalCover + otherCover;

    let protectionStatus = 'Uninsured';
    let statusClass = 'text-gray-500 bg-gray-100';

    if (memberPolicies.length === 0 || totalCoverage === 0) {
      protectionStatus = 'Uninsured';
      statusClass = 'text-red-700 bg-red-100';
    } else if (termCover >= 10000000 && healthCover >= 1000000) {
      protectionStatus = 'Adequately Covered';
      statusClass = 'text-emerald-700 bg-emerald-100';
    } else if (totalCoverage >= 2500000) {
      protectionStatus = 'Needs Review';
      statusClass = 'text-amber-700 bg-amber-100';
    } else {
      protectionStatus = 'Underinsured';
      statusClass = 'text-rose-700 bg-rose-100';
    }

    return {
      member: owner,
      owner,
      policyCount: memberPolicies.length,
      totalCoverage,
      termCover,
      healthCover,
      criticalCover,
      otherCover,
      annualPremiumOutflow,
      monthlyPremiumOutflow: Math.round(annualPremiumOutflow / 12),
      maturityValue,
      protectionStatus,
      statusClass,
      policies: memberPolicies
    };
  });
}

/**
 * SECTION 17: Dynamic 12-Month Premium Payment Calendar Engine
 */
export function calculatePremiumCalendar(policies = [], todayDateObj = new Date()) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const calendar = months.map((monthName, mIdx) => ({
    monthIndex: mIdx,
    monthName,
    totalAmount: 0,
    policyCount: 0,
    policies: []
  }));

  let totalAnnualCalendarPremium = 0;

  policies.forEach(raw => {
    const p = normalizeInsuranceRecord(raw);
    if (!p.isActive || p.premiumAmount <= 0) return;

    let baseDueMonth = 0;
    const dateObj = parsePolicyDate(p.nextDueDate || p.startDate);
    if (dateObj) {
      baseDueMonth = dateObj.getMonth();
    }

    const freq = p.premiumFrequency;
    const paymentMonths = [];

    if (freq === 'Monthly') {
      for (let m = 0; m < 12; m++) paymentMonths.push(m);
    } else if (freq === 'Quarterly') {
      for (let i = 0; i < 4; i++) paymentMonths.push((baseDueMonth + i * 3) % 12);
    } else if (freq === 'Half-Yearly') {
      for (let i = 0; i < 2; i++) paymentMonths.push((baseDueMonth + i * 6) % 12);
    } else if (freq === 'Single') {
      // 0 recurring payments
    } else {
      // Annual
      paymentMonths.push(baseDueMonth);
    }

    paymentMonths.forEach(mIdx => {
      calendar[mIdx].totalAmount += p.premiumAmount;
      calendar[mIdx].policyCount += 1;
      calendar[mIdx].policies.push({
        id: p.id,
        name: p.policyName,
        insurer: p.insurer,
        type: p.policyType,
        amount: p.premiumAmount,
        frequency: p.premiumFrequency,
        ownerId: p.ownerId,
        ownerName: p.ownerName,
        dueDate: p.nextDueDate
      });
      totalAnnualCalendarPremium += p.premiumAmount;
    });
  });

  return {
    calendar,
    totalAnnualCalendarPremium
  };
}

/**
 * SECTION 22: Dynamic Maturity Value Projections (5-Yr, 10-Yr, 15-Yr relative to today's date)
 */
export function calculateMaturityValueProjections(policies = [], todayDateObj = new Date()) {
  const curYear = todayDateObj.getFullYear();
  const curMonth = todayDateObj.getMonth();
  const curDay = todayDateObj.getDate();

  const d5 = new Date(curYear + 5, curMonth, curDay);
  const d10 = new Date(curYear + 10, curMonth, curDay);
  const d15 = new Date(curYear + 15, curMonth, curDay);

  let val5 = 0;
  let val10 = 0;
  let val15 = 0;
  let totalInvestmentMaturity = 0;

  policies.forEach(raw => {
    const p = normalizeInsuranceRecord(raw);
    if (!p.isActive || !p.isInvestmentLinked || p.maturityValue <= 0) return;

    totalInvestmentMaturity += p.maturityValue;

    let matDate = parsePolicyDate(p.maturityDate || p.endDate);
    if (!matDate) {
      if (p.policyType === 'Endowment') matDate = new Date(curYear + 4, 5, 1);
      else if (p.policyType === 'ULIP') matDate = new Date(curYear + 7, 2, 1);
      else matDate = new Date(curYear + 5, 0, 1);
    }

    if (matDate <= d5) val5 += p.maturityValue;
    if (matDate <= d10) val10 += p.maturityValue;
    if (matDate <= d15) val15 += p.maturityValue;
  });

  return {
    val5,
    val10,
    val15,
    totalInvestmentMaturity
  };
}

/**
 * SECTION 5: Multi-Filter Engine
 */
export function filterInsurancePolicies(policies = [], options = {}) {
  const { search = '', filterType = 'ALL', filterOwner = 'ALL', filterStatus = 'ALL', owners = [] } = options;
  const sLower = search.toLowerCase().trim();

  return policies
    .map(p => normalizeInsuranceRecord(p, { owners }))
    .filter(p => {
      // Search Matching
      const matchSearch = !sLower ||
        p.policyName.toLowerCase().includes(sLower) ||
        p.insurer.toLowerCase().includes(sLower) ||
        p.policyType.toLowerCase().includes(sLower) ||
        p.nominee.toLowerCase().includes(sLower) ||
        p.notes.toLowerCase().includes(sLower) ||
        p.ownerName.toLowerCase().includes(sLower);

      // Type Filter Matching
      const matchType = filterType === 'ALL' || p.policyType === filterType;

      // Owner Filter Matching
      const matchOwner = filterOwner === 'ALL' || p.ownerId === filterOwner;

      // Status Filter Matching
      const matchStatus = filterStatus === 'ALL' ||
        p.status.toUpperCase() === filterStatus.toUpperCase() ||
        (filterStatus === 'Active' && p.isActive);

      return matchSearch && matchType && matchOwner && matchStatus;
    });
}

/**
 * SECTION 26: Data Validation Engine
 */
export function validateInsuranceData(policy) {
  const issues = [];
  if (!policy.policyName && !policy.name) issues.push('Policy Name is required');
  if (!policy.insurer) issues.push('Insurer is required');
  if (!policy.policyType && !policy.type) issues.push('Policy Type is required');
  const sa = parseMoney(policy.sumAssured ?? policy.sum_assured);
  if (sa <= 0) issues.push('Sum Assured must be greater than zero');
  const prem = parseMoney(policy.premiumAmount ?? policy.premium);
  if (prem < 0) issues.push('Premium cannot be negative');

  return {
    isValid: issues.length === 0,
    issues
  };
}

export default {
  ALL_INSURANCE_CATEGORIES,
  POLICY_TYPES,
  POLICY_TYPE_MAP,
  PURE_PROTECTION_TYPES,
  INVESTMENT_LINKED_TYPES,
  parseMoney,
  normalizePolicyType,
  normalizeFrequency,
  annualizePremium,
  parsePolicyDate,
  getCalculatedNextDueDateStr,
  calculatePolicyStatus,
  isPolicyActive,
  normalizeInsuranceRecord,
  categorizePoliciesByStatus,
  calculateCoverageAdequacy,
  calculateInsuranceHealthScore,
  buildInsuranceAllocation,
  calculateInsuranceSummary,
  calculateCoverageByOwner,
  calculatePremiumCalendar,
  calculateMaturityValueProjections,
  filterInsurancePolicies,
  validateInsuranceData
};
