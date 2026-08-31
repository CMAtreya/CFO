import { describe, it, expect } from 'vitest';
import {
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
  validateInsuranceData,
  ALL_INSURANCE_CATEGORIES,
  POLICY_TYPES
} from '../insuranceEngine';

describe('Insurance Engine Complete QA Test Suite', () => {
  const sampleOwners = [
    { id: 'owner_cm', name: 'Chinmaya', is_primary: true },
    { id: 'owner_anita', name: 'Anita', is_primary: false }
  ];

  const sampleRawPolicies = [
    {
      id: 'ins_1',
      name: 'Pure Term Plan — 1 Cr',
      insurer: 'LIC of India',
      type: 'Term Life',
      owner_id: 'CM',
      sumAssured: '₹1.00 Cr',
      premium: '₹18,000',
      premiumFreq: 'Annual',
      startDate: '2015-01-01',
      endDate: '2040-01-01',
      maturityValue: '0',
      nominee: 'Sarah M',
      status: 'Active'
    },
    {
      id: 'ins_2',
      name: 'Family Health Floater',
      insurer: 'Star Health Insurance',
      type: 'Health/Mediclaim',
      owner_id: 'CM',
      sumAssured: '₹20 L',
      premium: '₹28,000',
      premiumFreq: 'Annual',
      startDate: '2020-04-01',
      endDate: 'Renewable',
      maturityValue: '0',
      nominee: 'Sarah M',
      status: 'Active'
    },
    {
      id: 'ins_3',
      name: 'Jeevan Anand — Endowment',
      insurer: 'LIC of India',
      type: 'Endowment',
      owner_id: 'CM',
      sumAssured: '₹25 L',
      premium: '₹85,000',
      premiumFreq: 'Annual',
      startDate: '2010-06-01',
      endDate: '2030-06-01',
      maturityValue: '₹32 L',
      nominee: 'Anita M',
      status: 'Active'
    },
    {
      id: 'ins_4',
      name: 'HDFC Click 2 Invest ULIP',
      insurer: 'HDFC Life Insurance',
      type: 'ULIP',
      owner_id: 'CM',
      sumAssured: '₹50 L',
      premium: '₹1,50,000',
      premiumFreq: 'Annual',
      startDate: '2018-03-01',
      endDate: '2033-03-01',
      maturityValue: '₹45 L',
      nominee: 'Chinmaya M',
      status: 'Active'
    },
    {
      id: 'ins_5',
      name: 'Critical Illness Rider',
      insurer: 'ICICI Prudential Life',
      type: 'Critical Illness',
      owner_id: 'CM',
      sumAssured: '₹25 L',
      premium: '₹12,000',
      premiumFreq: 'Annual',
      startDate: '2022-07-01',
      endDate: '2042-07-01',
      maturityValue: '0',
      nominee: 'Vikram M',
      status: 'Active'
    },
    {
      id: 'ins_6',
      name: 'Vehicle Insurance — Honda City',
      insurer: 'Bajaj Allianz',
      type: 'Vehicle Insurance',
      owner_id: 'CM',
      sumAssured: '₹8 L',
      premium: '₹14,500',
      premiumFreq: 'Annual',
      startDate: '2025-10-01',
      endDate: '2026-10-01',
      maturityValue: '0',
      nominee: 'Chinmaya M',
      status: 'Active'
    }
  ];

  // Test 1: Current Sample Dataset Calculations
  it('Test 1 — Current sample produces exact expected financial totals', () => {
    const summary = calculateInsuranceSummary(sampleRawPolicies, {
      annualFamilyIncome: 3000000,
      owners: sampleOwners,
      todayDateObj: new Date('2026-08-24')
    });

    expect(summary.totalCount).toBe(6);
    expect(summary.activeCount).toBe(6);
    expect(summary.totalSumAssured).toBe(22800000); // ₹2.28 Cr
    expect(summary.annualPremium).toBe(307500); // ₹3.075 L / ₹3.08 L
    expect(summary.monthlyPremium).toBe(25625); // ₹25,625
    expect(summary.totalMaturityValue).toBe(7700000); // ₹77.00 L
    expect(summary.currentTermCover).toBe(10000000); // ₹1.00 Cr
    expect(summary.recommendedTermCover).toBe(30000000); // ₹3.00 Cr
    expect(summary.coverageAdequacy).toBe(33); // 33.33% -> 33%
    expect(summary.protectionGap).toBe(20000000); // ₹2.00 Cr gap
    expect(summary.pureProtectionTotal).toBe(15300000); // ₹1.53 Cr (Term 1Cr + Health 20L + Critical 25L + Vehicle 8L)
    expect(summary.pureProtectionPercentage).toBe(67.1); // 67.1%
    expect(summary.premiumToIncomeRatio).toBe(10.3); // 10.25% -> 10.3%
    expect(summary.expiringSoonCount).toBe(1); // Bajaj Allianz vehicle expiring 2026-10-01 is within 90 days of 2026-08-24
  });

  // Test 2: Owner Mapping (CM -> Chinmaya)
  it('Test 2 — Owner mapping maps CM to Chinmaya and populates Family Coverage Map', () => {
    const familyMap = calculateCoverageByOwner(sampleRawPolicies, sampleOwners);
    expect(familyMap).toHaveLength(2);

    const chinmaya = familyMap.find(m => m.owner.name === 'Chinmaya');
    expect(chinmaya).toBeDefined();
    expect(chinmaya.policyCount).toBe(6);
    expect(chinmaya.totalCoverage).toBe(22800000); // ₹2.28 Cr
    expect(chinmaya.termCover).toBe(10000000); // ₹1.00 Cr
    expect(chinmaya.healthCover).toBe(2000000); // ₹20 L
    expect(chinmaya.criticalCover).toBe(2500000); // ₹25 L
    expect(chinmaya.otherCover).toBe(8300000); // Endowment 25L + ULIP 50L + Vehicle 8L = 83L

    const anita = familyMap.find(m => m.owner.name === 'Anita');
    expect(anita).toBeDefined();
    expect(anita.policyCount).toBe(0);
    expect(anita.totalCoverage).toBe(0);
    expect(anita.protectionStatus).toBe('Uninsured');
  });

  // Test 3: Different Owner Split
  it('Test 3 — Splitting one policy to Anita splits count and coverage correctly', () => {
    const modifiedPolicies = sampleRawPolicies.map((p, idx) => {
      if (idx === 1) return { ...p, owner_id: 'owner_anita', ownerName: 'Anita' };
      return p;
    });

    const familyMap = calculateCoverageByOwner(modifiedPolicies, sampleOwners);
    const chinmaya = familyMap.find(m => m.owner.name === 'Chinmaya');
    const anita = familyMap.find(m => m.owner.name === 'Anita');

    expect(chinmaya.policyCount).toBe(5);
    expect(anita.policyCount).toBe(1);
    expect(anita.totalCoverage).toBe(2000000); // ₹20 L health floater
    expect(anita.healthCover).toBe(2000000);
    expect(chinmaya.totalCoverage).toBe(20800000); // ₹2.28 Cr - 20L = 2.08 Cr
  });

  // Test 4: Edit Policy
  it('Test 4 — Editing ₹50 L ULIP to ₹60 L updates total coverage and allocation immediately', () => {
    const editedPolicies = sampleRawPolicies.map(p => {
      if (p.name.includes('ULIP')) {
        return { ...p, sumAssured: 6000000, maturityValue: 5500000 };
      }
      return p;
    });

    const summary = calculateInsuranceSummary(editedPolicies, {
      annualFamilyIncome: 3000000,
      owners: sampleOwners
    });

    expect(summary.totalSumAssured).toBe(23800000); // 2.28 Cr + 10L = 2.38 Cr
    expect(summary.totalMaturityValue).toBe(8700000); // 77L + 10L = 87L
  });

  // Test 5: Delete Policy
  it('Test 5 — Deleting one policy updates summary and active count', () => {
    const remainingPolicies = sampleRawPolicies.filter(p => !p.name.includes('Vehicle'));
    const summary = calculateInsuranceSummary(remainingPolicies, {
      annualFamilyIncome: 3000000,
      owners: sampleOwners
    });

    expect(summary.activeCount).toBe(5);
    expect(summary.totalSumAssured).toBe(22000000); // 2.28 Cr - 8L = 2.20 Cr
  });

  // Test 6: Monthly Premium Frequency
  it('Test 6 — Monthly premium is annualized correctly (₹5,000 monthly -> ₹60,000/yr)', () => {
    expect(annualizePremium(5000, 'Monthly')).toBe(60000);
    expect(annualizePremium('5000', 'monthly')).toBe(60000);
  });

  // Test 7: Quarterly Premium Frequency
  it('Test 7 — Quarterly premium is annualized correctly (₹15,000 quarterly -> ₹60,000/yr)', () => {
    expect(annualizePremium(15000, 'Quarterly')).toBe(60000);
    expect(annualizePremium('15000', 'quarterly')).toBe(60000);
  });

  // Test 8: Empty Portfolio
  it('Test 8 — Empty portfolio handles gracefully with zero values and safe charts', () => {
    const summary = calculateInsuranceSummary([], {
      annualFamilyIncome: 3000000,
      owners: sampleOwners
    });

    expect(summary.totalCount).toBe(0);
    expect(summary.activeCount).toBe(0);
    expect(summary.totalSumAssured).toBe(0);
    expect(summary.annualPremium).toBe(0);
    expect(summary.monthlyPremium).toBe(0);
    expect(summary.coverageAdequacy).toBe(0);
    expect(summary.pureProtectionPercentage).toBe(0);

    const allocation = buildInsuranceAllocation([]);
    expect(allocation['Term Life']).toBe(0);

    const calendar = calculatePremiumCalendar([]);
    expect(calendar.calendar).toHaveLength(12);
    expect(calendar.totalAnnualCalendarPremium).toBe(0);
  });

  // Test 9: Unknown Policy Category
  it('Test 9 — Unknown category resolves to Others without breaking category list', () => {
    expect(normalizePolicyType('Cyber Shield Ultra')).toBe('Others');
    expect(normalizePolicyType('Unknown Policy Type')).toBe('Others');

    const raw = {
      name: 'Cyber Shield',
      insurer: 'HDFC ERGO',
      type: 'Unknown Insurance',
      sumAssured: 1000000,
      premium: 5000
    };
    const normalized = normalizeInsuranceRecord(raw);
    expect(normalized.policyType).toBe('Others');

    const allocation = buildInsuranceAllocation([raw]);
    expect(allocation['Others']).toBe(1000000);
  });

  // Test 10: Missing Maturity Value for Term Policy
  it('Test 10 — Term policy with missing or blank maturity value defaults to 0 and isPureProtection', () => {
    const termRaw = {
      name: 'Pure Term',
      insurer: 'LIC',
      type: 'Term Life',
      sumAssured: '₹1 Cr',
      premium: '15000',
      maturityValue: ''
    };
    const norm = normalizeInsuranceRecord(termRaw);
    expect(norm.maturityValue).toBe(0);
    expect(norm.isPureProtection).toBe(true);
    expect(norm.isInvestmentLinked).toBe(false);
  });

  // Test 11: Renewable Policy Date Handling
  it('Test 11 — Renewable policy with endDate=Renewable calculates status and does not crash date logic', () => {
    const healthRaw = {
      name: 'Health Floater',
      insurer: 'Star Health',
      type: 'Health/Mediclaim',
      sumAssured: 2000000,
      premium: 25000,
      startDate: '2020-01-01',
      endDate: 'Renewable'
    };

    const norm = normalizeInsuranceRecord(healthRaw);
    expect(norm.maturityDate).toBe('Renewable');
    expect(norm.status).toBe('RENEWABLE');
    expect(norm.isActive).toBe(true);
    expect(parsePolicyDate(norm.maturityDate)).toBeNull();
  });

  // Test 12: Multiple Frequencies in 12-Month Calendar
  it('Test 12 — Generates recurring payments across 12 months for various frequencies', () => {
    const multiFreqPolicies = [
      { id: '1', name: 'Annual Policy', premiumAmount: 12000, premiumFrequency: 'Annual', startDate: '2025-01-01', nextDueDate: '2027-01-01', type: 'Term Life', status: 'Active' },
      { id: '2', name: 'Monthly Policy', premiumAmount: 1000, premiumFrequency: 'Monthly', startDate: '2025-01-01', nextDueDate: '2027-01-01', type: 'Health/Mediclaim', status: 'Active' },
      { id: '3', name: 'Quarterly Policy', premiumAmount: 3000, premiumFrequency: 'Quarterly', startDate: '2025-01-01', nextDueDate: '2027-01-01', type: 'Endowment', status: 'Active' },
      { id: '4', name: 'Half-Yearly Policy', premiumAmount: 6000, premiumFrequency: 'Half-Yearly', startDate: '2025-01-01', nextDueDate: '2027-01-01', type: 'ULIP', status: 'Active' }
    ];

    const { calendar, totalAnnualCalendarPremium } = calculatePremiumCalendar(multiFreqPolicies);
    expect(calendar).toHaveLength(12);

    // Annual (12000 in Jan) + Monthly (1000 * 12 = 12000) + Quarterly (3000 * 4 = 12000) + Half-Yearly (6000 * 2 = 12000)
    // Total = 12000 + 12000 + 12000 + 12000 = 48000
    expect(totalAnnualCalendarPremium).toBe(48000);

    // Check Jan (month 0): 12000 (Annual) + 1000 (Monthly) + 3000 (Quarterly) + 6000 (Half-Yearly) = 22000
    expect(calendar[0].totalAmount).toBe(22000);
    // Check Feb (month 1): 1000 (Monthly only) = 1000
    expect(calendar[1].totalAmount).toBe(1000);
  });

  // Test Money Parsing Edge Cases
  it('Parses various money formats accurately without loss of precision', () => {
    expect(parseMoney('₹1.00 Cr')).toBe(10000000);
    expect(parseMoney('1 Cr')).toBe(10000000);
    expect(parseMoney('1.5 Cr')).toBe(15000000);
    expect(parseMoney('₹2.28 Cr')).toBe(22800000);
    expect(parseMoney('₹25.00 L')).toBe(2500000);
    expect(parseMoney('25 L')).toBe(2500000);
    expect(parseMoney('1,50,000')).toBe(150000);
    expect(parseMoney('₹ 1,00,000')).toBe(100000);
    expect(parseMoney('18000')).toBe(18000);
    expect(parseMoney('50k')).toBe(50000);
  });

  // Test Maturity Projections
  it('Calculates discrete 5-year, 10-year, and 15-year maturity value projections', () => {
    const today = new Date('2026-08-24');
    const projections = calculateMaturityValueProjections(sampleRawPolicies, today);

    // 5-Year (by Aug 2031): Jeevan Anand (2030-06-01) = 32L
    expect(projections.val5).toBe(3200000);
    // 10-Year (by Aug 2036): Jeevan Anand (32L) + HDFC ULIP (2033-03-01: 45L) = 77L
    expect(projections.val10).toBe(7700000);
    // 15-Year (by Aug 2041): 77L
    expect(projections.val15).toBe(7700000);
    expect(projections.totalInvestmentMaturity).toBe(7700000);
  });

  // Test Health Scoring Model
  it('Calculates transparent weighted insurance health score', () => {
    const health = calculateInsuranceHealthScore({
      currentTermCover: 10000000,
      recommendedTermCover: 30000000,
      healthCover: 2000000,
      criticalCover: 2500000
    });

    // termScore = 1/3 (~0.3333 * 0.5 = 0.1667), healthScore = 1 * 0.3 = 0.3, critical = 1 * 0.2 = 0.2
    // total = (0.1667 + 0.3 + 0.2) * 100 = 66.67% -> 67%
    expect(health.score).toBe(67);
    expect(health.status).toBe('Moderate Protection');
    expect(health.methodology).toContain('Weighted: 50% Term Adequacy + 30% Health Cover + 20% Critical Illness');
  });
});
