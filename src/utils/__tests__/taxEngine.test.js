import { describe, it, expect } from 'vitest';
import { TAX_RULES } from '../taxRules';
import {
  getFinancialYearBounds,
  calculateCapitalGainsForStocks,
  calculateCapitalGainsForMutualFunds,
  calculateCapitalGainsForProperty,
  calculateCapitalGainsForGold,
  calculateInterestIncome,
  calculateRentalIncome,
  calculateEligibleDeductions,
  calculateSlabTax,
  computeNetCapitalGains,
  estimateOverallTaxLiability,
  aggregateAllTaxData
} from '../taxComputationEngine';
import { generateTaxReportPDF } from '../taxReportPdfGenerator';

describe('Professional Tax Computation Engine (FY 2025-26 / SEBI Compliant)', () => {
  const [fyStart, fyEnd] = getFinancialYearBounds('2025-26');

  it('1. Correctly identifies Equity STCG (<365d @ 20%) and LTCG (>=365d @ 12.5%)', () => {
    const mockStocks = [
      {
        companyName: 'Reliance Industries',
        symbol: 'RELIANCE',
        purchaseDate: '2025-05-01',
        saleDate: '2025-09-01', // ~123 days -> STCG
        quantity: 10,
        avgPurchasePrice: 2500,
        salePrice: 3000 // Gain: 500 * 10 = 5000
      },
      {
        companyName: 'Tata Consultancy Services',
        symbol: 'TCS',
        purchaseDate: '2024-01-01',
        saleDate: '2025-07-01', // ~546 days -> LTCG
        quantity: 50,
        avgPurchasePrice: 3000,
        salePrice: 4000 // Gain: 1000 * 50 = 50000
      }
    ];

    const gains = calculateCapitalGainsForStocks(mockStocks, fyStart, fyEnd);
    expect(gains).toHaveLength(2);

    const stcg = gains.find(g => g.ticker === 'RELIANCE');
    expect(stcg.gainType).toBe('STCG');
    expect(stcg.gainAmount).toBe(5000);
    expect(stcg.applicableRate).toBe(0.20);

    const ltcg = gains.find(g => g.ticker === 'TCS');
    expect(ltcg.gainType).toBe('LTCG');
    expect(ltcg.gainAmount).toBe(50000);
    expect(ltcg.applicableRate).toBe(0.125);
  });

  it('2. Debt mutual funds are ALWAYS taxed at slab rate regardless of holding tenure (Section 50AA)', () => {
    const mockMFs = [
      {
        fundName: 'HDFC Short Term Debt Fund',
        category: 'Debt',
        purchaseDate: '2021-01-01', // Held > 3 years
        redemptionDate: '2025-06-15',
        unitsRedeemed: 1000,
        avgPurchaseNav: 20,
        redemptionNav: 25 // Gain: 5000
      },
      {
        fundName: 'Parag Parikh Flexi Cap Fund',
        category: 'Equity',
        purchaseDate: '2023-01-01',
        redemptionDate: '2025-06-15',
        unitsRedeemed: 500,
        avgPurchaseNav: 40,
        redemptionNav: 60 // Gain: 10000 -> LTCG
      }
    ];

    const gains = calculateCapitalGainsForMutualFunds(mockMFs, fyStart, fyEnd);
    expect(gains).toHaveLength(2);

    const debt = gains.find(g => g.category === 'Debt');
    expect(debt.gainType).toBe('Slab Rate (Debt Fund)');
    expect(debt.applicableRateLabel).toBe('Slab Rate');
    expect(debt.gainAmount).toBe(5000);

    const equity = gains.find(g => g.category === 'Equity');
    expect(equity.gainType).toBe('LTCG');
    expect(equity.applicableRate).toBe(0.125);
  });

  it('3. Applies 30% Standard Deduction on House Property Rental Income (Section 24a)', () => {
    const mockProperties = [
      {
        propertyName: 'Greenwood Villa',
        rental_income: 50000 // Monthly rent: ₹50k -> ₹6,00,000 p.a.
      }
    ];

    const rental = calculateRentalIncome(mockProperties);
    expect(rental.grossAnnualRental).toBe(600000);
    expect(rental.standardDeduction).toBe(180000); // 30% of 6L
    expect(rental.netTaxableRental).toBe(420000); // 6L - 1.8L
  });

  it('4. Correctly caps Section 80C deductions at ₹1,50,000 and Section 24b at ₹2,00,000', () => {
    const mockData = {
      mf: [{ category: 'ELSS', investment_amount: 100000 }],
      retirals: [{ planName: 'PPF Account', currentAmount: 80000 }],
      insurance: [
        { policyType: 'Term Life', premium_amount: 30000 },
        { policyType: 'Health Insurance', premium_amount: 35000 }
      ],
      loans: [
        { loanType: 'Home Loan', emi: 80000 } // Annual EMI: 9.6L -> Principal ~3.36L, Interest ~6.24L
      ]
    };

    const ded = calculateEligibleDeductions(mockData);
    // 80C total should be capped strictly at 1,50,000
    expect(ded.section80C.total).toBe(150000);
    // 80D self/family capped at 25,000
    expect(ded.section80D.total).toBe(25000);
    // 24b interest capped at 2,00,000
    expect(ded.section24b.total).toBe(200000);
  });

  it('5. Applies ₹1.25L Equity LTCG exemption BEFORE 12.5% tax rate and computes 4% cess', () => {
    const computation = {
      slabIncome: 1000000, // 10L
      ltcgEquity: 325000, // 3.25L -> Exemption 1.25L -> Taxable 2L @ 12.5% = 25,000
      stcgEquity: 100000, // 1L @ 20% = 20,000
      otherCapitalGains: [],
      deductions: { totalDeductions: 200000 } // Net Slab Income = 8L
    };

    const liability = estimateOverallTaxLiability(computation);

    // Slab tax on 8L:
    // 0-4L: 0
    // 4-8L: 4L * 5% = 20,000
    expect(liability.slabTax).toBe(20000);
    expect(liability.ltcgTaxableAmount).toBe(200000);
    expect(liability.ltcgTax).toBe(25000);
    expect(liability.stcgTax).toBe(20000);

    const totalBeforeCess = 20000 + 25000 + 20000; // 65,000
    expect(liability.totalTaxBeforeCess).toBe(65000);

    const cess = Math.round(65000 * 0.04); // 2,600
    expect(liability.cess).toBe(2600);
    expect(liability.totalTaxLiability).toBe(67600);
  });

  it('6. Unsold active holdings produce ₹0 statutory realized tax for current FY', async () => {
    const mockGetter = (table) => {
      if (table === 'stocks') {
        // Bought stock, still held (unrealized gain ₹5,00,000)
        return [{
          companyName: 'Infosys Ltd',
          symbol: 'INFY',
          purchaseDate: '2024-05-01',
          saleDate: null, // NOT sold in FY
          quantity: 1000,
          avgPurchasePrice: 1400,
          currentPrice: 1900 // Gain: ₹5,00,000 (Unrealized)
        }];
      }
      if (table === 'fd') {
        return [{ principal: 1000000, interestRate: 7.0 }]; // ₹70,000 interest
      }
      return [];
    };

    const aggregated = await aggregateAllTaxData(mockGetter, '2025-26');
    
    // Realized equity gains must be ₹0 because no shares were sold
    expect(aggregated.realizedSummary.stcgGross).toBe(0);
    expect(aggregated.realizedSummary.ltcgGross).toBe(0);
    expect(aggregated.realizedSummary.ltcgTax).toBe(0);
    expect(aggregated.realizedSummary.stcgTax).toBe(0);

    // Unrealized portfolio gain must reflect the ₹5,00,000
    expect(aggregated.unrealizedSummary.totalUnrealizedGains).toBe(500000);

    // Statutory realized liability must only tax the ₹70,000 FD interest (which is below basic slab exemption, so ₹0 tax)
    expect(aggregated.realizedTaxLiability.totalTaxLiability).toBe(0);
  });

  it('7. FD and Savings Principal is NEVER taxed — tax applies strictly to Interest Income', () => {
    const mockData = {
      fd: [
        { bankName: 'SBI', principal: 5000000, interestRate: 7.2 }, // 50L Principal -> 3.6L Interest
        { bankName: 'HDFC', principal: 2500000, interestRate: 7.0 }  // 25L Principal -> 1.75L Interest
      ],
      savings: [
        { bankName: 'ICICI', balance: 1000000, interestRate: 3.5 }  // 10L Balance -> 35k Interest
      ],
      bonds: []
    };

    const interest = calculateInterestIncome(mockData);
    
    // Principal should be accurately aggregated on balance sheet
    expect(interest.totalFdPrincipal).toBe(7500000);
    expect(interest.totalSavingsBalance).toBe(1000000);

    // Only interest enters taxable income under Schedule OS
    expect(interest.fdInterest).toBe(535000); // 3.6L + 1.75L
    expect(interest.savingsInterest).toBe(35000);
    expect(interest.total).toBe(570000); // 5.35L + 35k (NO 75L or 10L principal added!)
    expect(interest.section80TTAEligible).toBe(10000); // 10k deduction u/s 80TTA
  });

  it('8. Section 70/71 Intra-Head Loss Set-Off correctly sets off STCL against STCG and LTCG', () => {
    const trades = [
      { gainType: 'STCG', gainAmount: 50000 },  // STCG +50k
      { gainType: 'STCG', gainAmount: -80000 }, // STCL -80k -> Net STCL -30k
      { gainType: 'LTCG', gainAmount: 200000 }  // LTCG +200k
    ];

    const result = computeNetCapitalGains(trades);

    // STCG step: 50k gain - 80k loss = 0 Net STCG, 30k remaining STCL
    expect(result.netStcg).toBe(0);
    expect(result.stcgTax).toBe(0);

    // Remaining 30k STCL sets off against 200k LTCG -> 170k remaining LTCG
    expect(result.netLtcgBeforeExemption).toBe(170000);

    // Section 112A ₹1.25L Exemption applied to 170k -> 45k Taxable LTCG
    expect(result.ltcgExemptionApplied).toBe(125000);
    expect(result.taxableLtcg).toBe(45000);

    // LTCG Tax @ 12.5% on 45k = 5,625
    expect(result.ltcgTax).toBe(5625);
  });

  it('9. Section 70/71: LTCL can ONLY be set off against LTCG and NOT against STCG', () => {
    const trades = [
      { gainType: 'STCG', gainAmount: 100000 }, // STCG +100k
      { gainType: 'LTCG', gainAmount: -50000 }  // LTCL -50k (Cannot set off against STCG)
    ];

    const result = computeNetCapitalGains(trades);

    // STCG remains 100k, taxed @ 20% = 20,000
    expect(result.netStcg).toBe(100000);
    expect(result.stcgTax).toBe(20000);

    // LTCL cannot set off against STCG; unabsorbed LTCL is carried forward
    expect(result.netLtcgBeforeExemption).toBe(0);
    expect(result.taxableLtcg).toBe(0);
    expect(result.ltcgTax).toBe(0);
    expect(result.unabsorbedLtcl).toBe(50000);
  });

  it('10. Generates valid multi-page PDF bytes with pdf-lib without runtime errors', async () => {
    const mockGetter = (table) => {
      if (table === 'stocks') {
        return [{ companyName: 'HDFC Bank', symbol: 'HDFCBANK', purchaseDate: '2024-05-01', saleDate: '2025-06-01', quantity: 20, avgPurchasePrice: 1400, salePrice: 1700 }];
      }
      if (table === 'fd') {
        return [{ principal: 500000, interestRate: 7.5 }];
      }
      if (table === 'property') {
        return [{ propertyName: 'Skyline Residency', rental_income: 30000 }];
      }
      return [];
    };

    const aggregated = await aggregateAllTaxData(mockGetter, '2025-26');
    expect(aggregated.equityCapitalGains).toHaveLength(1);
    expect(aggregated.interestIncome.fdInterest).toBeGreaterThan(0);

    const pdfBytes = await generateTaxReportPDF(aggregated, '2025-26', 'Chinmaya & Family');
    expect(pdfBytes).toBeInstanceOf(Uint8Array);
    expect(pdfBytes.length).toBeGreaterThan(5000); // Verify non-empty valid PDF binary
  });
});
