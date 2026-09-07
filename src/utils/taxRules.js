/**
 * MyCFO — Tax Rules Engine Configuration
 * Applicable for Financial Year 2025-26 (Assessment Year 2026-27)
 * Version: 2025.1 (Post-July 2024 Budget Amendments)
 *
 * Designed as a central, versioned configuration object to allow seamless
 * updates across Union Budgets without altering computation logic.
 */

export const TAX_RULES = {
  version: 'FY2025-26',
  ay: 'AY2026-27',
  
  equity: {
    stcgHoldingThresholdDays: 365, // Under 12 months = STCG
    stcgRate: 0.20, // 20% flat (post July 2024 budget)
    ltcgRate: 0.125, // 12.5% (post July 2024 budget, no indexation)
    ltcgExemptionLimit: 125000 // ₹1.25L aggregate exemption per FY on equity LTCG
  },

  debtMutualFunds: {
    // Since April 2023 (Finance Act 2023 / Section 50AA), specified mutual funds have NO LTCG benefit
    taxedAtSlabRateRegardlessOfHolding: true,
    note: 'Taxed as per applicable income slab rate; no indexation or LTCG benefit'
  },

  property: {
    ltcgHoldingThresholdDays: 730, // 24 months
    stcgTaxedAtSlabRate: true,
    ltcgRateWithoutIndexation: 0.125, // 12.5% for property acquired on/after 23 July 2024
    ltcgRateWithIndexation: 0.20, // 20% taxpayer choice if acquired before 23 July 2024
    indexationAvailableForPropertyBefore: '2024-07-23'
  },

  gold: {
    physicalGoldLtcgHoldingThresholdDays: 730, // 24 months (amended post July 2024 budget)
    ltcgRateWithIndexation: 0.20,
    ltcgRateWithoutIndexation: 0.125,
    sgbSpecialRule: 'SGB capital gains are 100% tax exempt if redeemed at maturity (8 years) directly from RBI u/s 47(viic). Taxable if sold early on stock exchange.'
  },

  fdAndSavingsInterest: {
    taxedAtSlabRate: true,
    tdsThreshold: 40000, // TDS threshold under Section 194A for non-senior citizens
    tdsThresholdSeniorCitizen: 50000, // TDS threshold for senior citizens
    section80TTA: 10000, // Savings account interest deduction (non-senior)
    section80TTB: 50000 // Senior citizen interest income deduction across all deposits
  },

  bonds: {
    taxFreeBondsInterestExempt: true,
    corporateBondInterestTaxedAtSlabRate: true,
    sgbInterestTaxedAtSlabRate: true // 2.5% p.a. SGB coupon interest is taxable
  },

  rental: {
    section24aStandardDeductionRate: 0.30 // 30% flat deduction for repair & maintenance
  },

  deductions: {
    section80C: {
      limit: 150000,
      includes: ['ELSS Mutual Funds', 'PPF', 'EPF/VPF', 'Life Insurance Premium', 'Home Loan Principal (Repaid)']
    },
    section80D: {
      limitSelfFamily: 25000,
      limitSeniorCitizenParents: 50000,
      maxPossibleLimit: 100000
    },
    section80E: {
      limit: null,
      description: 'Full education loan interest deductible with no upper limit for up to 8 consecutive years'
    },
    section24b: {
      limit: 200000,
      description: 'Home loan interest deduction for self-occupied house property'
    },
    section80TTA_TTB: {
      limit: 10000,
      seniorCitizenLimit: 50000
    }
  },

  // New Tax Regime Slabs (Default Regime under Section 115BAC for FY 2025-26)
  slabRatesNewRegime2025_26: [
    { upTo: 400000, rate: 0 },
    { upTo: 800000, rate: 0.05 },
    { upTo: 1200000, rate: 0.10 },
    { upTo: 1600000, rate: 0.15 },
    { upTo: 2000000, rate: 0.20 },
    { upTo: 2400000, rate: 0.25 },
    { above: 2400000, rate: 0.30 }
  ],

  // Health and Education Cess
  cessRate: 0.04
};
