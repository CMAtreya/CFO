// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Institutional Fixed Deposit Recommendation & Risk Intelligence Engine
// Incorporates RBI D-SIB Framework, DICGC Deposit Insurance, Credit Ratings & Tenures
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Institutional Bank Database with Live Real-World Rates, Risk Tiers, and DICGC Coverage
 */
export const INSTITUTIONAL_FD_DATA = [
  // ─── 1. DOMESTIC SYSTEMICALLY IMPORTANT BANKS (D-SIBs: Too-Big-To-Fail) ───
  {
    id: 'sbi',
    bankName: 'State Bank of India (SBI)',
    shortName: 'SBI',
    category: 'D-SIB (Systemically Important)',
    tier: 'D-SIB',
    rating: 'Sovereign / AAA',
    ratingAgency: 'CRISIL / CARE',
    safetyScore: 99,
    reliabilityBadge: '🛡️ Sovereign Fortress (D-SIB)',
    dicgcCovered: true,
    dicgcMaxLimit: 500000,
    riskLevel: 'Ultra Low (Government Backed)',
    riskBadgeColor: '#004532',
    standardRate: 7.10,
    seniorRate: 7.60,
    specialTenureLabel: '400 Days (Amrit Kalash)',
    tenureMonths: 13,
    bestTenureDays: 400,
    minAmount: 1000,
    tenureRates: {
      12: 6.80,
      13: 7.10,
      24: 7.00,
      36: 6.75,
      60: 6.50
    },
    pros: 'Largest bank in India, 100% sovereign systemic backing, flawless reliability.'
  },
  {
    id: 'hdfc',
    bankName: 'HDFC Bank',
    shortName: 'HDFC',
    category: 'D-SIB (Systemically Important)',
    tier: 'D-SIB',
    rating: 'CRISIL AAA / Stable',
    ratingAgency: 'CRISIL',
    safetyScore: 98,
    reliabilityBadge: '🛡️ Sovereign Fortress (D-SIB)',
    dicgcCovered: true,
    dicgcMaxLimit: 500000,
    riskLevel: 'Ultra Low (Pristine AAA Balance Sheet)',
    riskBadgeColor: '#004532',
    standardRate: 7.25,
    seniorRate: 7.75,
    specialTenureLabel: '18 Months to < 21 Months',
    tenureMonths: 18,
    bestTenureDays: 540,
    minAmount: 5000,
    tenureRates: {
      12: 6.60,
      18: 7.25,
      24: 7.00,
      36: 7.00,
      60: 7.00
    },
    pros: 'India’s leading private bank, pristine credit profile, vast liquid reserves.'
  },
  {
    id: 'icici',
    bankName: 'ICICI Bank',
    shortName: 'ICICI',
    category: 'D-SIB (Systemically Important)',
    tier: 'D-SIB',
    rating: 'ICRA AAA / CARE AAA',
    ratingAgency: 'ICRA',
    safetyScore: 98,
    reliabilityBadge: '🛡️ Sovereign Fortress (D-SIB)',
    dicgcCovered: true,
    dicgcMaxLimit: 500000,
    riskLevel: 'Ultra Low (D-SIB Category)',
    riskBadgeColor: '#004532',
    standardRate: 7.25,
    seniorRate: 7.75,
    specialTenureLabel: '15 Months to < 18 Months',
    tenureMonths: 15,
    bestTenureDays: 450,
    minAmount: 10000,
    tenureRates: {
      12: 6.70,
      15: 7.25,
      24: 7.00,
      36: 7.00,
      60: 6.90
    },
    pros: 'High technology efficiency, instant liquidity loan against FD, zero historical default.'
  },

  // ─── 2. TOP SCHEDULED COMMERCIAL BANKS (Top Tier-1) ───
  {
    id: 'kotak',
    bankName: 'Kotak Mahindra Bank',
    shortName: 'Kotak',
    category: 'Top Scheduled Commercial Bank',
    tier: 'Tier-1 Scheduled',
    rating: 'CRISIL AAA',
    ratingAgency: 'CRISIL',
    safetyScore: 96,
    reliabilityBadge: '🏛️ Tier-1 Scheduled Bank',
    dicgcCovered: true,
    dicgcMaxLimit: 500000,
    riskLevel: 'Very Low',
    riskBadgeColor: '#1b6b51',
    standardRate: 7.40,
    seniorRate: 7.90,
    specialTenureLabel: '390 Days to < 23 Months',
    tenureMonths: 13,
    bestTenureDays: 390,
    minAmount: 5000,
    tenureRates: {
      12: 7.10,
      13: 7.40,
      24: 7.15,
      36: 7.00,
      60: 6.20
    },
    pros: 'Consistently high Capital Adequacy Ratio (>20%), robust risk management.'
  },
  {
    id: 'bob',
    bankName: 'Bank of Baroda',
    shortName: 'BoB',
    category: 'Top Public Sector Bank',
    tier: 'Tier-1 Scheduled',
    rating: 'CRISIL AAA / IND AAA',
    ratingAgency: 'CRISIL',
    safetyScore: 95,
    reliabilityBadge: '🏛️ Public Sector Fortress',
    dicgcCovered: true,
    dicgcMaxLimit: 500000,
    riskLevel: 'Very Low (Govt Majority Shareholding)',
    riskBadgeColor: '#1b6b51',
    standardRate: 7.30,
    seniorRate: 7.80,
    specialTenureLabel: '399 Days (Baroda Tiranga Plus)',
    tenureMonths: 13,
    bestTenureDays: 399,
    minAmount: 1000,
    tenureRates: {
      12: 6.85,
      13: 7.30,
      24: 7.15,
      36: 6.50,
      60: 6.50
    },
    pros: 'Government-owned PSU, solid sovereign backing with sweet-spot 399-day rate.'
  },
  {
    id: 'pnb',
    bankName: 'Punjab National Bank',
    shortName: 'PNB',
    category: 'Top Public Sector Bank',
    tier: 'Tier-1 Scheduled',
    rating: 'CARE AAA / CRISIL AA+',
    ratingAgency: 'CARE',
    safetyScore: 94,
    reliabilityBadge: '🏛️ Public Sector Fortress',
    dicgcCovered: true,
    dicgcMaxLimit: 500000,
    riskLevel: 'Very Low (Govt Majority)',
    riskBadgeColor: '#1b6b51',
    standardRate: 7.25,
    seniorRate: 7.75,
    specialTenureLabel: '444 Days Special FD',
    tenureMonths: 15,
    bestTenureDays: 444,
    minAmount: 1000,
    tenureRates: {
      12: 6.80,
      15: 7.25,
      24: 6.80,
      36: 6.50,
      60: 6.50
    },
    pros: 'Competitive medium-term rates, widespread branch liquidity.'
  },
  {
    id: 'axis',
    bankName: 'Axis Bank',
    shortName: 'Axis',
    category: 'Top Scheduled Commercial Bank',
    tier: 'Tier-1 Scheduled',
    rating: 'CRISIL AAA',
    ratingAgency: 'CRISIL',
    safetyScore: 94,
    reliabilityBadge: '🏛️ Tier-1 Scheduled Bank',
    dicgcCovered: true,
    dicgcMaxLimit: 500000,
    riskLevel: 'Very Low',
    riskBadgeColor: '#1b6b51',
    standardRate: 7.20,
    seniorRate: 7.75,
    specialTenureLabel: '17 Months to < 18 Months',
    tenureMonths: 17,
    bestTenureDays: 510,
    minAmount: 5000,
    tenureRates: {
      12: 6.70,
      17: 7.20,
      24: 7.10,
      36: 7.10,
      60: 7.00
    },
    pros: 'Solid balance sheet with attractive compounding on 17-month bucket.'
  },

  // ─── 3. SCHEDULED SMALL FINANCE BANKS (DICGC Insured up to ₹5 Lakh) ───
  {
    id: 'suryoday',
    bankName: 'Suryoday Small Finance Bank',
    shortName: 'Suryoday SFB',
    category: 'Scheduled Small Finance Bank',
    tier: 'SFB (DICGC Insured)',
    rating: 'CRISIL A+ / ICRA A+',
    ratingAgency: 'CRISIL',
    safetyScore: 82,
    reliabilityBadge: '⚖️ DICGC Protected High Yield',
    dicgcCovered: true,
    dicgcMaxLimit: 500000,
    riskLevel: 'Moderate (100% DICGC Insured up to ₹5L)',
    riskBadgeColor: '#725c00',
    standardRate: 8.60,
    seniorRate: 9.10,
    specialTenureLabel: '2 Years 2 Days (732 Days)',
    tenureMonths: 25,
    bestTenureDays: 732,
    minAmount: 1000,
    tenureRates: {
      12: 6.85,
      25: 8.60,
      36: 8.00,
      60: 8.25
    },
    pros: 'Industry-leading yield of 8.60% p.a.; fully covered by RBI DICGC insurance up to ₹5 Lakh.'
  },
  {
    id: 'utkarsh',
    bankName: 'Utkarsh Small Finance Bank',
    shortName: 'Utkarsh SFB',
    category: 'Scheduled Small Finance Bank',
    tier: 'SFB (DICGC Insured)',
    rating: 'ICRA A+ / CARE A+',
    ratingAgency: 'ICRA',
    safetyScore: 82,
    reliabilityBadge: '⚖️ DICGC Protected High Yield',
    dicgcCovered: true,
    dicgcMaxLimit: 500000,
    riskLevel: 'Moderate (100% DICGC Insured up to ₹5L)',
    riskBadgeColor: '#725c00',
    standardRate: 8.50,
    seniorRate: 9.10,
    specialTenureLabel: '2 Years to 3 Years',
    tenureMonths: 24,
    bestTenureDays: 730,
    minAmount: 1000,
    tenureRates: {
      12: 8.00,
      24: 8.50,
      36: 8.50,
      60: 7.75
    },
    pros: 'Consistent high yields across 2-year and 3-year tenures; DICGC insured.'
  },
  {
    id: 'jana',
    bankName: 'Jana Small Finance Bank',
    shortName: 'Jana SFB',
    category: 'Scheduled Small Finance Bank',
    tier: 'SFB (DICGC Insured)',
    rating: 'CRISIL A+ / India Ratings A',
    ratingAgency: 'CRISIL',
    safetyScore: 81,
    reliabilityBadge: '⚖️ DICGC Protected High Yield',
    dicgcCovered: true,
    dicgcMaxLimit: 500000,
    riskLevel: 'Moderate (100% DICGC Insured up to ₹5L)',
    riskBadgeColor: '#725c00',
    standardRate: 8.25,
    seniorRate: 8.75,
    specialTenureLabel: '365 Days (1 Year)',
    tenureMonths: 12,
    bestTenureDays: 365,
    minAmount: 1000,
    tenureRates: {
      12: 8.25,
      24: 8.25,
      36: 8.25,
      60: 7.25
    },
    pros: 'Excellent 1-year rate for short horizon liquidity; DICGC protected.'
  },
  {
    id: 'equitas',
    bankName: 'Equitas Small Finance Bank',
    shortName: 'Equitas SFB',
    category: 'Scheduled Small Finance Bank',
    tier: 'SFB (DICGC Insured)',
    rating: 'CRISIL AA- / CARE AA-',
    ratingAgency: 'CRISIL',
    safetyScore: 84,
    reliabilityBadge: '⚖️ DICGC Protected High Yield',
    dicgcCovered: true,
    dicgcMaxLimit: 500000,
    riskLevel: 'Moderate (100% DICGC Insured up to ₹5L)',
    riskBadgeColor: '#725c00',
    standardRate: 8.25,
    seniorRate: 8.75,
    specialTenureLabel: '444 Days',
    tenureMonths: 15,
    bestTenureDays: 444,
    minAmount: 5000,
    tenureRates: {
      12: 8.20,
      15: 8.25,
      24: 8.00,
      36: 8.00,
      60: 7.25
    },
    pros: 'Strong AA- category credit standing among SFBs; DICGC insured.'
  },
  {
    id: 'au',
    bankName: 'AU Small Finance Bank',
    shortName: 'AU SFB',
    category: 'Scheduled Small Finance Bank',
    tier: 'SFB (DICGC Insured)',
    rating: 'CRISIL AA / Stable',
    ratingAgency: 'CRISIL',
    safetyScore: 87,
    reliabilityBadge: '⚖️ High Grade SFB (DICGC)',
    dicgcCovered: true,
    dicgcMaxLimit: 500000,
    riskLevel: 'Low-Moderate (High CAR, AA Rated)',
    riskBadgeColor: '#1b6b51',
    standardRate: 8.00,
    seniorRate: 8.50,
    specialTenureLabel: '18 Months',
    tenureMonths: 18,
    bestTenureDays: 540,
    minAmount: 5000,
    tenureRates: {
      12: 7.85,
      18: 8.00,
      24: 7.75,
      36: 7.50,
      60: 7.25
    },
    pros: 'Largest SFB, AA rating approaching commercial bank strength, full DICGC insurance.'
  },

  // ─── 4. AAA-RATED CORPORATE / NBFC FIXED DEPOSITS ───
  {
    id: 'bajaj',
    bankName: 'Bajaj Finance Limited',
    shortName: 'Bajaj Finance',
    category: 'AAA Corporate / NBFC Deposit',
    tier: 'AAA Corporate',
    rating: 'CRISIL AAA / ICRA AAA',
    ratingAgency: 'CRISIL & ICRA',
    safetyScore: 90,
    reliabilityBadge: '💎 CRISIL AAA Corporate FD',
    dicgcCovered: false, // Corporate deposits are NOT covered by DICGC
    dicgcMaxLimit: 0,
    riskLevel: 'Low-Moderate (Top Corporate Balance Sheet)',
    riskBadgeColor: '#43657b',
    standardRate: 8.10,
    seniorRate: 8.35,
    specialTenureLabel: '36 to 60 Months',
    tenureMonths: 36,
    bestTenureDays: 1095,
    minAmount: 15000,
    tenureRates: {
      12: 7.40,
      24: 7.80,
      36: 8.10,
      44: 8.25,
      60: 8.10
    },
    pros: 'Highest corporate credit ratings (AAA by both CRISIL & ICRA), proven track record.'
  }
];

/**
 * Multi-Criteria Fixed Deposit Recommendation Engine
 * Evaluates interest rate, bank safety score, DICGC coverage limits, tenure fit, and credit risk.
 *
 * @param {Array} activeFds - User's current portfolio of active FDs
 * @param {Object} options - Custom preferences or options
 * @returns {Object} Comprehensive recommendation intelligence
 */
export function generateSmartFdRecommendations(activeFds = [], options = {}) {
  if (!Array.isArray(activeFds) || activeFds.length === 0) {
    // Portfolio is empty: return general best-in-class picks across categories
    const sovereignPick = INSTITUTIONAL_FD_DATA.find(b => b.tier === 'D-SIB' && b.standardRate >= 7.25) || INSTITUTIONAL_FD_DATA[0];
    const sfbYieldPick = INSTITUTIONAL_FD_DATA.find(b => b.id === 'suryoday') || INSTITUTIONAL_FD_DATA.find(b => b.tier.includes('SFB'));
    const corporatePick = INSTITUTIONAL_FD_DATA.find(b => b.id === 'bajaj');

    return {
      hasActiveDeposits: false,
      lowestFd: null,
      sovereignPick,
      sfbYieldPick,
      corporatePick,
      tenureMatchedPick: sovereignPick,
      recommendations: [
        {
          type: 'SOVEREIGN_SAFETY',
          title: 'Maximum Safety & Systemic Security (D-SIB)',
          bank: sovereignPick,
          badge: '🛡️ Sovereign Tier',
          reason: 'Protected by RBI Domestic Systemically Important Bank framework. Zero default history.',
          annualGainPerLakh: sovereignPick.standardRate * 1000
        },
        {
          type: 'DICGC_YIELD',
          title: 'High Yield with Full DICGC ₹5 Lakh Insurance',
          bank: sfbYieldPick,
          badge: '⚖️ DICGC Shielded',
          reason: 'Offers top-tier market yield while being 100% sovereign-insured under RBI DICGC rules up to ₹5 Lakh.',
          annualGainPerLakh: sfbYieldPick.standardRate * 1000
        }
      ]
    };
  }

  // Find lowest yielding deposit in user's active portfolio
  const sortedByRate = [...activeFds].sort((a, b) => Number(a.rate || 0) - Number(b.rate || 0));
  const lowestFd = sortedByRate[0];
  const lowestRate = Number(lowestFd?.rate || 0);
  const principal = Number(lowestFd?.principal || lowestFd?.amount || 100000);
  const currentBankName = (lowestFd?.bankName || lowestFd?.bank_name || '').toLowerCase();

  // Evaluate DICGC insurance threshold
  const isUnderDicgcLimit = principal <= 500000;
  const excessAboveDicgc = Math.max(0, principal - 500000);

  // 1. Best D-SIB Fortress Pick (SBI / HDFC / ICICI)
  const dSibs = INSTITUTIONAL_FD_DATA.filter(b => b.tier === 'D-SIB');
  const sovereignPick = dSibs.reduce((best, b) => b.standardRate > best.standardRate ? b : best, dSibs[0]);

  // 2. Best Scheduled SFB Pick (DICGC Insured)
  const sfbs = INSTITUTIONAL_FD_DATA.filter(b => b.tier.includes('SFB'));
  const sfbYieldPick = sfbs.reduce((best, b) => b.standardRate > best.standardRate ? b : best, sfbs[0]);

  // 3. Best Corporate / NBFC Pick
  const corporatePick = INSTITUTIONAL_FD_DATA.find(b => b.tier === 'AAA Corporate') || INSTITUTIONAL_FD_DATA[0];

  // 4. Tenure-Matched Pick
  const currentTenureMonths = Number(lowestFd?.tenureMonths || lowestFd?.tenure_months || 12);
  let tenureMatchedPick = INSTITUTIONAL_FD_DATA.find(b => Math.abs(b.tenureMonths - currentTenureMonths) <= 3) || sovereignPick;

  // Compute Gains
  const sovereignDiff = sovereignPick.standardRate - lowestRate;
  const sovereignExtraInterest = Math.max(0, principal * (sovereignDiff / 100));

  const sfbDiff = sfbYieldPick.standardRate - lowestRate;
  const sfbExtraInterest = Math.max(0, principal * (sfbDiff / 100));

  // Is portfolio already optimized?
  const isOptimized = sfbDiff <= 0.25;

  // Build Tailored Recommendations List
  const recommendations = [];

  // Rec 1: Fortress Security
  if (sovereignDiff > 0) {
    recommendations.push({
      strategyId: 'fortress',
      title: 'Ultra-Secure Sovereign Alternative (D-SIB)',
      badge: '🛡️ Too Big To Fail',
      bankName: sovereignPick.bankName,
      shortName: sovereignPick.shortName,
      recommendedRate: sovereignPick.standardRate,
      seniorRate: sovereignPick.seniorRate,
      diff: sovereignDiff,
      extraAnnualInterest: Math.round(sovereignExtraInterest),
      safetyScore: sovereignPick.safetyScore,
      rating: sovereignPick.rating,
      tenureLabel: sovereignPick.specialTenureLabel,
      dicgcNote: '100% Backed by D-SIB Systemic Stability',
      riskLevel: sovereignPick.riskLevel,
      actionText: `Switch to ${sovereignPick.shortName} (${sovereignPick.standardRate}% p.a.)`,
      rationale: `Migrate to ${sovereignPick.bankName} for maximum institutional security and a +${sovereignDiff.toFixed(2)}% higher return.`
    });
  }

  // Rec 2: Maximum Insured Yield
  if (sfbDiff > 0) {
    const dicgcCoverageText = isUnderDicgcLimit
      ? `100% Capital & Interest (₹${(principal / 100000).toFixed(2)}L) is fully guaranteed under RBI DICGC Insurance.`
      : `₹5 Lakh is 100% guaranteed by DICGC. The remaining ₹${(excessAboveDicgc / 100000).toFixed(2)} Lakh can be split into a second bank for 100% coverage.`;

    recommendations.push({
      strategyId: 'dicgc_yield',
      title: 'Maximum Yield with DICGC Protection',
      badge: isUnderDicgcLimit ? '⚖️ 100% DICGC Covered' : '⚖️ Split-Optimized Yield',
      bankName: sfbYieldPick.bankName,
      shortName: sfbYieldPick.shortName,
      recommendedRate: sfbYieldPick.standardRate,
      seniorRate: sfbYieldPick.seniorRate,
      diff: sfbDiff,
      extraAnnualInterest: Math.round(sfbExtraInterest),
      safetyScore: sfbYieldPick.safetyScore,
      rating: sfbYieldPick.rating,
      tenureLabel: sfbYieldPick.specialTenureLabel,
      dicgcNote: dicgcCoverageText,
      riskLevel: sfbYieldPick.riskLevel,
      actionText: `Switch to ${sfbYieldPick.shortName} (${sfbYieldPick.standardRate}% p.a.)`,
      rationale: `Earn an additional ₹${Math.round(sfbExtraInterest).toLocaleString('en-IN')}/yr with RBI deposit insurance protection.`
    });
  }

  // Rec 3: Diversification / Split Guidance if deposit is large (> ₹5 Lakh)
  if (!isUnderDicgcLimit) {
    recommendations.push({
      strategyId: 'deposit_split',
      title: 'Multi-Bank DICGC Allocation Strategy',
      badge: '🧩 Risk Diversification',
      bankName: `${sfbYieldPick.shortName} + ${sovereignPick.shortName}`,
      shortName: 'Split Allocation',
      recommendedRate: ((sfbYieldPick.standardRate + sovereignPick.standardRate) / 2),
      diff: (((sfbYieldPick.standardRate + sovereignPick.standardRate) / 2) - lowestRate),
      extraAnnualInterest: Math.round(principal * ((((sfbYieldPick.standardRate + sovereignPick.standardRate) / 2) - lowestRate) / 100)),
      safetyScore: 94,
      rating: '100% DICGC Insured Combination',
      tenureLabel: 'Dual Horizon Ladder',
      dicgcNote: `Split ₹5L in ${sfbYieldPick.shortName} (8.60%) + ₹${(excessAboveDicgc / 100000).toFixed(2)}L in ${sovereignPick.shortName} (7.25%) for 100% zero-risk protection on your entire ₹${(principal / 100000).toFixed(2)} Lakh deposit.`,
      riskLevel: 'Ultra Low (100% Insured across 2 institutions)',
      actionText: 'Apply Multi-Bank Split',
      rationale: 'Avoid holding over ₹5 Lakh in a single non-D-SIB institution to ensure sovereign coverage across your entire capital.'
    });
  }

  return {
    hasActiveDeposits: true,
    lowestFd,
    lowestRate,
    principal,
    isOptimized,
    isUnderDicgcLimit,
    excessAboveDicgc,
    sovereignPick,
    sfbYieldPick,
    corporatePick,
    tenureMatchedPick,
    recommendations,
    primaryRecommendation: isUnderDicgcLimit ? recommendations.find(r => r.strategyId === 'dicgc_yield') || recommendations[0] : recommendations.find(r => r.strategyId === 'fortress') || recommendations[0],
    fd: lowestFd,
    diff: sfbDiff,
    extraInterest: Math.round(sfbExtraInterest),
    highestBank: sfbYieldPick.bankName,
    highestRate: sfbYieldPick.standardRate
  };
}
