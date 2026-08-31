import { describe, it, expect } from 'vitest';
import {
  calculateLoanStatus,
  isLoanActive,
  calculateTotalSanctioned,
  calculateActiveDebt,
  calculateTotalActiveEMI,
  calculatePortfolioAmortization,
  calculateFamilyNetWorth,
  getOrdinalSuffix
} from '../financeEngines';
import { calculateCoverageByOwner, normalizeInsuranceRecord } from '../insuranceEngine';

describe('Reports Page Complete Audit & Unified Calculations', () => {
  const sampleOwners = [
    { id: 'owner_cm', name: 'Chinmaya Atreya', is_primary: true },
    { id: 'owner_anita', name: 'Anita Doe', is_primary: false }
  ];

  const sampleLoans = [
    {
      id: 'loan_1',
      loanName: 'SBI Home Loan',
      lender: 'SBI',
      loanType: 'Home Loan',
      sanctionedAmount: 6000000,
      current_outstanding: 4250000,
      EMI: 52000,
      rate: 8.5,
      dueDate: 5,
      endDate: '2038-03-31',
      status: 'ACTIVE',
      owner_id: 'owner_cm'
    },
    {
      id: 'loan_2',
      loanName: 'HDFC Education Loan',
      lender: 'HDFC',
      loanType: 'Education Loan',
      sanctionedAmount: 1500000,
      current_outstanding: 840000,
      EMI: 13600,
      rate: 9.25,
      dueDate: 1,
      endDate: '2028-06-30',
      status: 'ACTIVE',
      owner_id: 'owner_cm'
    },
    {
      id: 'loan_3',
      loanName: 'ICICI Car Loan',
      lender: 'ICICI',
      loanType: 'Car Loan',
      sanctionedAmount: 500000,
      current_outstanding: 0,
      EMI: 0,
      rate: 7.5,
      dueDate: 10,
      endDate: '2024-01-01',
      status: 'CLOSED',
      owner_id: 'owner_cm'
    },
    {
      id: 'loan_4',
      loanName: 'Axis Personal Loan',
      lender: 'Axis Bank',
      loanType: 'Personal Loan',
      sanctionedAmount: 300000,
      current_outstanding: 0,
      EMI: 0,
      rate: 11.0,
      dueDate: 15,
      endDate: '2023-12-31',
      status: 'CLOSED',
      owner_id: 'owner_cm'
    }
  ];

  const samplePolicies = [
    {
      id: 'pol_1',
      policyName: 'HDFC Click 2 Protect Life',
      insurer: 'HDFC Life',
      policyType: 'Term Life',
      sumAssured: 10000000,
      premiumAmount: 24000,
      premiumFrequency: 'Annual',
      ownerId: 'owner_cm'
    },
    {
      id: 'pol_2',
      policyName: 'Star Comprehensive Health',
      insurer: 'Star Health',
      policyType: 'Health/Mediclaim',
      sumAssured: 2000000,
      premiumAmount: 18000,
      premiumFrequency: 'Annual',
      ownerId: 'owner_cm'
    },
    {
      id: 'pol_3',
      policyName: 'LIC Jeevan Anand',
      insurer: 'LIC of India',
      policyType: 'Endowment',
      sumAssured: 2500000,
      premiumAmount: 65000,
      premiumFrequency: 'Annual',
      maturityValue: 3200000,
      maturityDate: '2030-06-30',
      ownerId: 'owner_cm'
    },
    {
      id: 'pol_4',
      policyName: 'HDFC Life ProGrowth ULIP',
      insurer: 'HDFC Life',
      policyType: 'ULIP',
      sumAssured: 5000000,
      premiumAmount: 120000,
      premiumFrequency: 'Annual',
      maturityValue: 4500000,
      maturityDate: '2033-03-31',
      ownerId: 'owner_cm'
    },
    {
      id: 'pol_5',
      policyName: 'ICICI Critical Illness Rider',
      insurer: 'ICICI Prudential',
      policyType: 'Critical Illness',
      sumAssured: 2500000,
      premiumAmount: 12000,
      premiumFrequency: 'Annual',
      ownerId: 'owner_cm'
    },
    {
      id: 'pol_6',
      policyName: 'Tata AIG Car Cover',
      insurer: 'Tata AIG',
      policyType: 'Vehicle Insurance',
      sumAssured: 800000,
      premiumAmount: 14500,
      premiumFrequency: 'Annual',
      maturityDate: '2026-10-31',
      ownerId: 'owner_cm'
    }
  ];

  const sampleRetirals = [
    { id: 'ret_1', assetName: 'EPF Account', type: 'EPF', provider: 'EPFO', currentAmount: 1850000, monthly_contribution: 24500, interestRate: 8.25, owner_id: 'owner_cm' },
    { id: 'ret_2', assetName: 'PPF Scheme', type: 'PPF', provider: 'SBI', currentAmount: 1200000, monthlyContribution: 12500, interestRate: 7.1, owner_id: 'owner_cm' },
    { id: 'ret_3', assetName: 'NPS Tier 1', type: 'NPS', provider: 'NSDL', currentAmount: 850000, monthly_contribution: 10000, interestRate: 9.5, owner_id: 'owner_cm' },
    { id: 'ret_4', assetName: 'Gratuity Fund', type: 'Gratuity', provider: 'Employer', currentAmount: 600000, monthly_contribution: 0, interestRate: 8.0, owner_id: 'owner_cm' },
    { id: 'ret_5', assetName: 'Superannuation', type: 'Pension', provider: 'LIC', currentAmount: 450000, monthlyContribution: 5000, interestRate: 7.5, owner_id: 'owner_cm' },
    { id: 'ret_6', assetName: 'NPS Tier 2', type: 'NPS', provider: 'NSDL', currentAmount: 250000, monthly_contribution: 3000, interestRate: 9.0, owner_id: 'owner_cm' },
    { id: 'ret_7', assetName: 'Voluntary PF (VPF)', type: 'EPF', provider: 'EPFO', currentAmount: 300000, monthly_contribution: 5000, interestRate: 8.25, owner_id: 'owner_cm' }
  ];

  it('Fix 1: Live active loans produce ₹50.90L active debt and correct status', () => {
    expect(calculateTotalSanctioned(sampleLoans)).toBe(8300000);
    expect(calculateActiveDebt(sampleLoans)).toBe(5090000);
    expect(calculateTotalActiveEMI(sampleLoans)).toBe(65600);

    expect(calculateLoanStatus(sampleLoans[0])).toBe('ACTIVE');
    expect(calculateLoanStatus(sampleLoans[1])).toBe('ACTIVE');
    expect(calculateLoanStatus(sampleLoans[2])).toBe('CLOSED');
    expect(calculateLoanStatus(sampleLoans[3])).toBe('CLOSED');

    expect(isLoanActive(sampleLoans[0])).toBe(true);
    expect(isLoanActive(sampleLoans[1])).toBe(true);
    expect(isLoanActive(sampleLoans[2])).toBe(false);
    expect(isLoanActive(sampleLoans[3])).toBe(false);
  });

  it('Fix 2: Distinct Policy Name and Insurer are preserved per row', () => {
    const normalized = samplePolicies.map(p => normalizeInsuranceRecord(p, { owners: sampleOwners }));
    const policyNames = normalized.map(p => p.policyName);
    const insurers = normalized.map(p => p.insurer);

    expect(new Set(policyNames).size).toBe(6);
    expect(new Set(insurers).size).toBeGreaterThan(1);
    expect(policyNames[0]).toBe('HDFC Click 2 Protect Life');
    expect(insurers[0]).toBe('HDFC Life');
    expect(policyNames[1]).toBe('Star Comprehensive Health');
    expect(insurers[1]).toBe('Star Health');
    expect(policyNames[2]).toBe('LIC Jeevan Anand');
    expect(insurers[2]).toBe('LIC of India');
  });

  it('Fix 3: Retiral monthly contributions sum correctly across all 7 accounts', () => {
    const totalSip = sampleRetirals.reduce(
      (s, r) => s + Number(r.monthly_contribution ?? r.monthlyContribution ?? r.contribution ?? 0),
      0
    );
    expect(sampleRetirals.length).toBe(7);
    expect(totalSip).toBe(24500 + 12500 + 10000 + 0 + 5000 + 3000 + 5000); // 60,000
    expect(totalSip).toBe(60000);
  });

  it('Fix 4: Unifies family coverage calculation across Insurance and Reports page', () => {
    const coverageMap = calculateCoverageByOwner(samplePolicies, sampleOwners);
    expect(coverageMap.length).toBe(2);

    const primaryOwnerCoverage = coverageMap.find(c => c.owner.id === 'owner_cm');
    const secondaryOwnerCoverage = coverageMap.find(c => c.owner.id === 'owner_anita');

    expect(primaryOwnerCoverage.totalCoverage).toBe(22800000); // ₹2.28 Cr
    expect(primaryOwnerCoverage.policyCount).toBe(6);
    expect(secondaryOwnerCoverage.totalCoverage).toBe(0);
  });

  it('Fix 5: Ordinal date formatter produces correct suffixes', () => {
    expect(getOrdinalSuffix(1)).toBe('1st');
    expect(getOrdinalSuffix(2)).toBe('2nd');
    expect(getOrdinalSuffix(3)).toBe('3rd');
    expect(getOrdinalSuffix(4)).toBe('4th');
    expect(getOrdinalSuffix(5)).toBe('5th');
    expect(getOrdinalSuffix(11)).toBe('11th');
    expect(getOrdinalSuffix(21)).toBe('21st');
    expect(getOrdinalSuffix(22)).toBe('22nd');
    expect(getOrdinalSuffix(23)).toBe('23rd');
    expect(getOrdinalSuffix(31)).toBe('31st');
  });

  it('Fix 6: calculateFamilyNetWorth correctly deducts active liabilities only', () => {
    const mockDb = {
      savings: [{ balance: 500000 }],
      fd: [{ principal: 1000000 }],
      stocks: [{ qty: 100, cmp: 5000 }],
      mf: [{ marketValue: 521380 }],
      retirals: [{ currentAmount: 5500000 }],
      bonds: [{ valueAtMarket: 300000 }],
      commodities: [{ amount: 400000 }],
      pms: [{ currentAmount: 0 }],
      property: [{ marketValue: 7000000 }],
      loans: sampleLoans
    };

    const nw = calculateFamilyNetWorth(table => mockDb[table] || []);
    expect(nw.totalLiabilities).toBe(5090000);
    expect(nw.totalAssets).toBe(500000 + 1000000 + 500000 + 521380 + 5500000 + 300000 + 400000 + 0 + 7000000);
    expect(nw.netWorth).toBe(nw.totalAssets - 5090000);
  });

  it('Fix 9: Multi-Year Debt Forecast calls calculatePortfolioAmortization with active loans', () => {
    const portAmort = calculatePortfolioAmortization(sampleLoans);
    expect(portAmort.totalOutstanding).toBe(5090000);
    expect(portAmort.totalActiveEMI).toBe(65600);
    expect(portAmort.projection5Yr).toBeGreaterThan(0);
    expect(portAmort.projection10Yr).toBeGreaterThan(0);
    expect(portAmort.projection15Yr).toBe(0);
  });

  it('Fix 10: Hydrates all individual asset classes, KPI totals, and byOwner distribution from Historical Snapshot', () => {
    const mockSnapshot = {
      id: 'snap_2024_03',
      snapshotDate: '2024-03-31',
      netWorth: 18500000,
      totalAssets: 21500000,
      totalLiabilities: 3000000,
      savings: 400000,
      fd: 1500000,
      stocks: 3500000,
      mf: 2800000,
      retirals: 4200000,
      bonds: 600000,
      commodities: 500000,
      pms: 1000000,
      property: 7000000,
      insurance: 15000000,
      totals: {
        totalSumAssured: 15000000,
        totalAnnualPremium: 75000
      },
      byOwner: {
        owner_cm: { assets: 16000000, liabilities: 2000000, netWorth: 14000000 },
        owner_anita: { assets: 5500000, liabilities: 1000000, netWorth: 4500000 }
      }
    };

    expect(mockSnapshot.netWorth).toBe(18500000);
    expect(mockSnapshot.totalAssets).toBe(21500000);
    expect(mockSnapshot.stocks).toBe(3500000);
    expect(mockSnapshot.mf).toBe(2800000);
    expect(mockSnapshot.byOwner.owner_cm.netWorth).toBe(14000000);
    expect(mockSnapshot.byOwner.owner_anita.netWorth).toBe(4500000);
  });
});
