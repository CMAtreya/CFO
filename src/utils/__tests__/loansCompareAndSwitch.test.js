import { describe, it, expect } from 'vitest';
import { calculateRefinancingBenefit, calculateLoanAmortization, isLoanActive } from '../financeEngines';

describe('LoansSection: Compare & Switch Bank Feature Tests', () => {
  const sampleHomeLoan = {
    id: 'loan_hl_1',
    name: 'Primary Home Loan',
    lender: 'Private Bank Alpha',
    loanType: 'Home Loan',
    outstanding: 4500000,
    rate: 9.75,
    emi: 48500,
    startDate: '2020-01-01',
    endDate: '2035-01-01',
    status: 'Active'
  };

  it('calculates refinancing benefit accurately when moving to a lower interest rate benchmark', () => {
    // Current: 9.75% -> Target: 8.35% (SBI Home Loans)
    const benefit = calculateRefinancingBenefit(sampleHomeLoan, 8.35, '0.35%');

    expect(benefit).toBeDefined();
    expect(benefit.oldEMI).toBe(48500);
    expect(benefit.newEMI).toBeLessThan(benefit.oldEMI);
    expect(benefit.monthlySaving).toBeGreaterThan(0);
    expect(benefit.totalInterestSaving).toBeGreaterThan(0);
    expect(benefit.netLifetimeSaving).toBeGreaterThan(0);
    expect(benefit.breakEvenMonths).toBeGreaterThan(0);
    expect(benefit.isEconomical).toBe(true);
  });

  it('correctly calculates zero or null benefit when target rate is equal or higher than current rate', () => {
    const benefitEqual = calculateRefinancingBenefit(sampleHomeLoan, 9.75, '0.50%');
    expect(benefitEqual).toBeNull();

    const benefitHigher = calculateRefinancingBenefit(sampleHomeLoan, 11.0, '0.50%');
    expect(benefitHigher).toBeNull();
  });

  it('handles custom simulated rate slider calculations properly', () => {
    const amort = calculateLoanAmortization(sampleHomeLoan);
    const remMonths = amort.monthsRemaining || 120;
    const simRate = 7.5; // Custom 7.5% negotiation

    const newMonthlyRate = (simRate / 100) / 12;
    const calculatedNewEMI = Math.round(
      (sampleHomeLoan.outstanding * newMonthlyRate * Math.pow(1 + newMonthlyRate, remMonths)) /
      (Math.pow(1 + newMonthlyRate, remMonths) - 1)
    );

    expect(calculatedNewEMI).toBeLessThan(sampleHomeLoan.emi);
    const monthlySaving = sampleHomeLoan.emi - calculatedNewEMI;
    expect(monthlySaving).toBeGreaterThan(3000);
  });
});
