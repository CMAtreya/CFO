import { describe, it, expect } from 'vitest';
import {
  formatINR,
  calculateLoanStatus,
  isLoanActive,
  calculateTotalSanctioned,
  calculateActiveDebt,
  calculateTotalActiveEMI,
  calculateDebtToAssetRatio,
  calculateDebtToIncomeRatio,
  calculateLoanAmortization,
  calculatePortfolioAmortization,
  calculatePrepaymentImpact,
  calculateRefinancingBenefit,
  calculateRepaymentEfficiencyScore,
  calculateInterestBurden,
  validateLoanData,
  calculateFamilyNetWorth,
  calculateTotalAssets,
  calculateTotalLiabilities,
  getFamilyIncome
} from '../financeEngines';
import { COLUMN_ALIASES, IMPORT_SCHEMAS } from '../importSchemas';

describe('MyCFO Loans & Liabilities Audit Test Suite (Sections 1 - 35)', () => {
  // Test Portfolio from Prompt
  const testPortfolio = [
    {
      id: 'loan_1',
      name: 'Home Loan — Bengaluru Residence',
      lender: 'HDFC Bank',
      loanType: 'Home Loan',
      owner_id: 'owner_john',
      sanctionedAmount: 6000000,
      principal: 6000000,
      outstanding: 4250000,
      rate: 8.5,
      emi: 52400,
      dueDate: 5,
      startDate: '2020-05-31',
      endDate: '2035-05-31',
      status: 'Active',
      collateral: 'Residential Property Flat 4B',
      notes: 'Section 24(b) Tax Deduction Active'
    },
    {
      id: 'loan_2',
      name: 'Car Loan — Honda City',
      lender: 'ICICI Bank',
      loanType: 'Car Loan',
      owner_id: 'owner_john',
      sanctionedAmount: 800000,
      principal: 800000,
      outstanding: 0,
      rate: 9.2,
      emi: 0,
      dueDate: 10,
      startDate: '2021-02-28',
      endDate: '2026-02-28',
      status: 'Closed',
      collateral: 'Hypothecated Honda City',
      notes: 'Closed — Paid off'
    },
    {
      id: 'loan_3',
      name: 'Education Loan',
      lender: 'SBI',
      loanType: 'Education Loan',
      owner_id: 'owner_john',
      sanctionedAmount: 1200000,
      principal: 1200000,
      outstanding: 840000,
      rate: 8.15,
      emi: 13200,
      dueDate: 15,
      startDate: '2021-07-31',
      endDate: '2028-07-31',
      status: 'Active',
      collateral: 'Personal Guarantee',
      notes: 'Section 80E Full Interest Deduction'
    },
    {
      id: 'loan_4',
      name: 'Personal Loan',
      lender: 'Bajaj Finance',
      loanType: 'Personal Loan',
      owner_id: 'owner_john',
      sanctionedAmount: 300000,
      principal: 300000,
      outstanding: 0,
      rate: 14.0,
      emi: 0,
      dueDate: 1,
      startDate: '2022-11-30',
      endDate: '2025-11-30',
      status: 'Closed',
      collateral: 'Unsecured',
      notes: 'Closed'
    }
  ];

  // Section 1 & 2: Sanctioned vs Outstanding Distinction
  it('Section 1 & 2: Distinct Sanctioned vs Outstanding amounts and Principal Repaid', () => {
    const totalSanctioned = calculateTotalSanctioned(testPortfolio);
    const totalActiveDebt = calculateActiveDebt(testPortfolio);
    const principalRepaid = totalSanctioned - totalActiveDebt;
    const principalRepaidPct = (principalRepaid / totalSanctioned) * 100;

    expect(totalSanctioned).toBe(8300000); // ₹83.00 L
    expect(totalActiveDebt).toBe(5090000); // ₹50.90 L
    expect(principalRepaid).toBe(3210000); // ₹32.10 L
    expect(Number(principalRepaidPct.toFixed(1))).toBe(38.7); // 38.7%
  });

  // Section 4 & 5: Loan Status & Active Filtering
  it('Section 4 & 5: Loan Status detection and active filtering', () => {
    expect(calculateLoanStatus(testPortfolio[0])).toBe('ACTIVE');
    expect(calculateLoanStatus(testPortfolio[1])).toBe('CLOSED');
    expect(calculateLoanStatus(testPortfolio[2])).toBe('ACTIVE');
    expect(calculateLoanStatus(testPortfolio[3])).toBe('CLOSED');

    const activeLoans = testPortfolio.filter(isLoanActive);
    expect(activeLoans.length).toBe(2);
    expect(activeLoans.map(l => l.name)).toEqual([
      'Home Loan — Bengaluru Residence',
      'Education Loan'
    ]);
  });

  // Section 7 & 8: Total Active EMI & Debt Count
  it('Section 7 & 8: Total Active Monthly EMI and Active Count', () => {
    const totalEMI = calculateTotalActiveEMI(testPortfolio);
    expect(totalEMI).toBe(65600); // ₹52,400 + ₹13,200 = ₹65,600
  });

  // Section 9: Debt-to-Asset Ratio Formula
  it('Section 9: Debt-to-Asset Ratio = (Total Outstanding Debt / Total Gross Assets) * 100', () => {
    const totalGrossAssets = 80000000; // ₹8.00 Cr
    const totalActiveDebt = calculateActiveDebt(testPortfolio); // ₹50.90 L
    const dta = calculateDebtToAssetRatio(totalActiveDebt, totalGrossAssets);

    expect(Number(dta.toFixed(1))).toBe(6.4); // 6.4%
  });

  // Section 10: Debt-to-Income Ratio Formula
  it('Section 10: Debt-to-Income Ratio = (Monthly Active EMI / Monthly Gross Income) * 100', () => {
    const monthlyIncome = 250000; // ₹2.50 L / mo
    const totalActiveEMI = calculateTotalActiveEMI(testPortfolio); // ₹65,600
    const dti = calculateDebtToIncomeRatio(totalActiveEMI, monthlyIncome);

    expect(Number(dti.toFixed(1))).toBe(26.2); // 26.2%
  });

  // Section 11 & 12: Month-by-Month Reducing Balance Amortization Engine
  it('Section 11 & 12: Reducing-Balance Amortization Engine produces mathematically exact monthly schedule', () => {
    const homeLoan = testPortfolio[0];
    const amort = calculateLoanAmortization(homeLoan);

    expect(amort.schedule.length).toBeGreaterThan(0);
    expect(amort.totalRemainingInterest).toBeGreaterThan(0);
    expect(amort.payoffDate).toBeTruthy();

    // Verify first month reducing balance formula: Interest = PrevBalance * Rate / 12
    const firstMonth = amort.schedule[0];
    const expectedFirstMonthInterest = Math.round(homeLoan.outstanding * (homeLoan.rate / 100 / 12));
    expect(firstMonth.interest).toBe(expectedFirstMonthInterest);
    expect(firstMonth.principal).toBe(homeLoan.emi - expectedFirstMonthInterest);
    expect(firstMonth.closingBalance).toBe(homeLoan.outstanding - firstMonth.principal);
  });

  // Section 14 & 15: Prepayment Simulation
  it('Section 14 & 15: Prepayment simulation calculates months and interest saved dynamically', () => {
    const prepay = calculatePrepaymentImpact(testPortfolio, 100000);

    expect(prepay.extraEMIMonthsSaved).toBeGreaterThan(0);
    expect(prepay.extraEMIInterestSaved).toBeGreaterThan(0);
    expect(prepay.lumpMonthsSaved).toBeGreaterThan(0);
    expect(prepay.lumpInterestSaved).toBeGreaterThan(0);
  });

  // Section 16: Loan Allocation Donut Percentages
  it('Section 16: Category allocation percentages sum to 100% based ONLY on active debt', () => {
    const totalActiveDebt = calculateActiveDebt(testPortfolio);
    const homeLoanDebt = testPortfolio[0].outstanding; // 42.50 L
    const eduLoanDebt = testPortfolio[2].outstanding; // 8.40 L

    const homePct = (homeLoanDebt / totalActiveDebt) * 100;
    const eduPct = (eduLoanDebt / totalActiveDebt) * 100;

    expect(Number(homePct.toFixed(1))).toBe(83.5);
    expect(Number(eduPct.toFixed(1))).toBe(16.5);
    expect(Number((homePct + eduPct).toFixed(1))).toBe(100.0);
  });

  // Section 18: Refinancing Benefit Calculation
  it('Section 18: Refinancing calculation computes EMI reduction and net savings accurately', () => {
    const homeLoan = testPortfolio[0];
    const benefit = calculateRefinancingBenefit(homeLoan, 7.25, '0.35%');

    expect(benefit.newEMI).toBeLessThan(homeLoan.emi);
    expect(benefit.monthlySaving).toBeGreaterThan(0);
    expect(benefit.totalInterestSaving).toBeGreaterThan(0);
    expect(benefit.netLifetimeSaving).toBeGreaterThan(0);
    expect(benefit.isEconomical).toBe(true);
  });

  // Section 19: Portfolio Amortization & Multi-Year Debt Projections
  it('Section 19: Portfolio amortization generates 5-yr, 10-yr, 15-yr debt projections', () => {
    const portAmort = calculatePortfolioAmortization(testPortfolio);

    expect(portAmort.projection5Yr).toBeLessThan(5090000);
    expect(portAmort.projection10Yr).toBeLessThan(portAmort.projection5Yr);
    expect(portAmort.projection15Yr).toBe(0); // Paid off within 15 years
    expect(portAmort.yearlyOutflows.length).toBe(4); // Years 1, 3, 5, 10
  });

  // Section 21 & 22: Health Score & Interest Burden
  it('Section 21 & 22: Interest Burden & Repayment Efficiency Score algorithms', () => {
    const portAmort = calculatePortfolioAmortization(testPortfolio);
    const burden = calculateInterestBurden(portAmort.totalRemainingInterest, 5090000);
    expect(burden.ratio).toBeGreaterThan(0);
    expect(burden.formatted).toContain('%');

    const score = calculateRepaymentEfficiencyScore({
      totalSanctioned: 8300000,
      totalOutstanding: 5090000,
      totalEMI: 65600,
      monthlyIncome: 250000,
      assetBackedConcentrationPct: 83.5,
      totalEstInterest: portAmort.totalRemainingInterest
    });

    expect(score).toBeGreaterThanOrEqual(70);
    expect(score).toBeLessThanOrEqual(100);
  });

  // Section 26: Data Validation Engine
  it('Section 26: validateLoanData catches invalid inputs and allows valid inputs', () => {
    const validResult = validateLoanData(testPortfolio[0]);
    expect(validResult.isValid).toBe(true);
    expect(validResult.issues.length).toBe(0);

    const invalidLoan = {
      sanctionedAmount: 500000,
      outstanding: 700000, // Outstanding exceeds sanctioned
      rate: -5, // Negative rate
      emi: -1000 // Negative EMI
    };
    const invalidResult = validateLoanData(invalidLoan);
    expect(invalidResult.isValid).toBe(false);
    expect(invalidResult.issues.length).toBeGreaterThan(0);
  });

  // Section 28 & 29: Import / Export Schemas
  it('Section 28 & 29: Import schemas support Sanctioned Amount, Outstanding, Due Date, and Status', () => {
    const loanAliases = COLUMN_ALIASES.loans;
    expect(loanAliases['Sanctioned Amount']).toBeDefined();
    expect(loanAliases['Outstanding Amount']).toBeDefined();
    expect(loanAliases['Interest Rate']).toBeDefined();
    expect(loanAliases['EMI Amount']).toBeDefined();
    expect(loanAliases['Status']).toBeDefined();

    expect(IMPORT_SCHEMAS.loans.requiredColumns).toContain('Principal Amount');
    expect(IMPORT_SCHEMAS.loans.requiredColumns).toContain('Outstanding Amount');
  });

  // Section 30: Cross-Page Reconciliation with Net Worth & Liabilities
  it('Section 30: calculateFamilyNetWorth correctly deducts active debt only', () => {
    const mockDb = {
      savings: [{ balance: 1000000 }],
      fd: [{ principal: 2000000 }],
      stocks: [{ qty: 100, cmp: 50000 }], // 50,00,000
      mf: [{ marketValue: 10000000 }], // 1,00,00,000
      property: [{ marketValue: 62000000 }], // 6.20 Cr (Total = 8.00 Cr)
      loans: testPortfolio
    };

    const netWorthData = calculateFamilyNetWorth((table) => mockDb[table] || []);
    expect(netWorthData.totalAssets).toBe(80000000); // ₹8.00 Cr
    expect(netWorthData.totalLiabilities).toBe(5090000); // ₹50.90 L (closed loans excluded)
    expect(netWorthData.netWorth).toBe(74910000); // ₹7.491 Cr
  });

  // Indian Numeric System & 1 Cr vs 100L Formatting
  it('Indian Numeric System: ₹1 Cr instead of ₹100 L and proper comma groupings', () => {
    // 1 Crore (100 Lakhs = 1,00,00,000)
    expect(formatINR(10000000, true)).toBe('₹1 Cr');
    expect(formatINR(15000000, true)).toBe('₹1.50 Cr');
    expect(formatINR(80000000, true)).toBe('₹8 Cr');

    // Lakhs
    expect(formatINR(8300000, true)).toBe('₹83 L');
    expect(formatINR(6000000, true)).toBe('₹60 L');
    expect(formatINR(5090000, true)).toBe('₹50.9 L');
    expect(formatINR(3210000, true)).toBe('₹32.1 L');
    expect(formatINR(800000, true)).toBe('₹8 L');
    expect(formatINR(300000, true)).toBe('₹3 L');

    // Exact Indian comma groupings (en-IN)
    expect(formatINR(10000000)).toBe('₹1,00,00,000');
    expect(formatINR(6000000)).toBe('₹60,00,000');
    expect(formatINR(4250000)).toBe('₹42,50,000');
    expect(formatINR(65600)).toBe('₹65,600');
    expect(formatINR(52400)).toBe('₹52,400');
    expect(formatINR(13200)).toBe('₹13,200');
  });
});
