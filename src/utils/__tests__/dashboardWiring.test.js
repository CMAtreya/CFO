import { describe, it, expect } from 'vitest';
import {
  formatINR,
  calculateFamilyNetWorth,
  calculateNetWorthByMember,
  calculateLiabilitiesOverview,
  calculateInsuranceCoverage,
  calculateInsuranceScore,
  projectCorpusToAge,
  getRetirementSummaryForDashboard,
  calculateAssetAllocation,
  generateDashboardRecommendations
} from '../financeEngines';

describe('Dashboard Live Wiring & Formula Standardization', () => {
  const mockDb = {
    savings: [
      { id: 's1', owner_id: 'owner_1', balance: 500000 },
      { id: 's2', owner_id: 'owner_2', balance: 250000 }
    ],
    fd: [
      { id: 'fd1', owner_id: 'owner_1', principal: 1000000 }
    ],
    stocks: [
      { id: 'stk1', owner_id: 'owner_1', qty: 100, cmp: 2500, valueAtMarket: 250000 }
    ],
    mf: [
      { id: 'mf1', owner_id: 'owner_1', marketValue: 500000, category: 'Equity' },
      { id: 'mf2', owner_id: 'owner_2', marketValue: 200000, category: 'Debt' }
    ],
    retirals: [
      { id: 'ret1', owner_id: 'owner_1', currentAmount: 1500000 }
    ],
    bonds: [
      { id: 'bnd1', owner_id: 'owner_1', valueAtMarket: 300000 }
    ],
    commodities: [
      { id: 'cmd1', owner_id: 'owner_1', amount: 400000, weight_grams: 50, live_price_per_gram: 8000 }
    ],
    pms: [
      { id: 'pms1', owner_id: 'owner_1', currentAmount: 800000 }
    ],
    property: [
      { id: 'prop1', owner_id: 'owner_1', marketValue: 5000000 }
    ],
    loans: [
      { id: 'l1', owner_id: 'owner_1', loanType: 'Home Loan', outstanding: 1200000, status: 'Active' },
      { id: 'l2', owner_id: 'owner_1', loanType: 'Personal Loan', outstanding: 200000, status: 'Active' },
      { id: 'l3', owner_id: 'owner_1', loanType: 'Car Loan', outstanding: 0, status: 'Closed' } // Should be ignored
    ],
    insurance: [
      { id: 'ins1', owner_id: 'owner_1', type: 'Term Life', sumAssured: 10000000, premium: 18000, status: 'Active' },
      { id: 'ins2', owner_id: 'owner_1', type: 'Health/Mediclaim', sumAssured: 2000000, premium: 25000, status: 'Active' },
      { id: 'ins3', owner_id: 'owner_1', type: 'Critical Illness', sumAssured: 1500000, premium: 12000, status: 'Active' },
      { id: 'ins4', owner_id: 'owner_1', type: 'Personal Accident', sumAssured: 1000000, premium: 5000, status: 'Active' }
    ],
    owners: [
      { id: 'owner_1', name: 'Chinmaya M', relationship: 'Self', is_primary: 1, age: 35 },
      { id: 'owner_2', name: 'Sarah M', relationship: 'Spouse', is_primary: 0, age: 33 }
    ]
  };

  const mockDbGetter = (table) => mockDb[table] || [];

  it('Step 2: calculates exact family net worth across all asset & active liability tables', () => {
    const res = calculateFamilyNetWorth(mockDbGetter);
    // Assets: 500k + 250k + 1000k + 250k + 500k + 200k + 1500k + 300k + 400k + 800k + 5000k = 10,700,000
    expect(res.totalAssets).toBe(10700000);
    // Liabilities: 1200k + 200k = 1,400,000 (Closed loan ignored)
    expect(res.totalLiabilities).toBe(1400000);
    // Net worth = 10,700,000 - 1,400,000 = 9,300,000
    expect(res.netWorth).toBe(9300000);
  });

  it('Step 3: calculates net worth by family member accurately and handles 1-member default', () => {
    const members = calculateNetWorthByMember(mockDb.owners, mockDbGetter);
    expect(members).toHaveLength(2);
    expect(members[0].name).toBe('Chinmaya M');
    expect(members[0].assets).toBe(10250000);
    expect(members[0].liabilities).toBe(1400000);
    expect(members[0].netWorth).toBe(8850000);
    
    expect(members[1].name).toBe('Sarah M');
    expect(members[1].assets).toBe(450000);
    expect(members[1].netWorth).toBe(450000);

    // Test fallback for fresh accounts with 0 explicit family members
    const fallbackMembers = calculateNetWorthByMember([], () => []);
    expect(fallbackMembers).toHaveLength(1);
    expect(fallbackMembers[0].name).toBe('Primary Account');
  });

  it('Step 4: calculates liabilities overview grouped by active loan types', () => {
    const overview = calculateLiabilitiesOverview(mockDbGetter);
    expect(overview.total).toBe(1400000);
    expect(overview.activeCount).toBe(2);
    expect(overview.breakdown).toHaveLength(2);
    const homeLoan = overview.breakdown.find(b => b.type === 'Home Loan');
    expect(homeLoan.amount).toBe(1200000);
    expect(homeLoan.percent).toBe(86);
  });

  it('Step 5: sums insurance coverage case-insensitively and computes score', () => {
    const ins = calculateInsuranceCoverage(mockDbGetter);
    expect(ins.lifeCover).toBe(10000000);
    expect(ins.healthCover).toBe(2000000);
    expect(ins.criticalIllnessCover).toBe(1500000);
    expect(ins.personalAccidentCover).toBe(1000000);
    expect(ins.totalSumAssured).toBe(14500000);
    expect(ins.score).toBe(100);
    expect(ins.statusLabel).toBe('Optimal Cover');
  });

  it('Step 6: generates plausible retirement corpus and inflation-adjusted projections', () => {
    const ret = getRetirementSummaryForDashboard(mockDbGetter, {
      currentAge: 35,
      retirementAge: 58,
      targetAge: 95,
      preRetirementRate: 0.11,
      postRetirementRate: 0.07,
      inflationRate: 0.06
    });

    expect(ret.retirementAge).toBe(58);
    expect(ret.lifeExpectancy).toBe(95);
    expect(ret.corpusAtLifeExpectancy).toBeGreaterThanOrEqual(0);
    // Should be consistent with compound simulation (plausible realistic bound, not unrealistic 623 Cr from 1.5L income)
    expect(ret.corpusAtLifeExpectancy).toBeLessThan(3500000000);
    expect(ret.successProbability).toBeGreaterThanOrEqual(0);
    expect(ret.successProbability).toBeLessThanOrEqual(100);
    expect(ret.status).toBeDefined();
  });

  it('Step 7: guarantees Asset Allocation percentages sum to exactly 100%', () => {
    const alloc = calculateAssetAllocation(mockDbGetter, 35);
    const breakdown = alloc.breakdown;
    const totalPercent = breakdown.equity.percent + breakdown.debt.percent + breakdown.gold.percent + breakdown.realEstate.percent + breakdown.others.percent;
    expect(totalPercent).toBe(100);
    expect(alloc.recommended.equity).toBe(75); // 110 - 35
    expect(alloc.recommended.debt).toBe(25);
  });

  it('Step 8: formatINR rounds numbers before display and never shows fractional paise', () => {
    expect(formatINR(79232.665)).toBe('₹79,233');
    expect(formatINR(1500000, true)).toBe('₹15 L');
    expect(formatINR(12000000, true)).toBe('₹1.20 Cr');
    expect(formatINR(-500.4)).toBe('-₹500');
  });

  it('Step 9: generates dynamic recommendations with functional action routes', () => {
    const recs = generateDashboardRecommendations({
      assetAllocation: calculateAssetAllocation(mockDbGetter, 35),
      insurance: calculateInsuranceCoverage(mockDbGetter),
      liabilities: calculateLiabilitiesOverview(mockDbGetter),
      userAge: 35
    }, 35);

    expect(recs.length).toBeGreaterThanOrEqual(3);
    recs.forEach(r => {
      expect(r.title).toBeDefined();
      expect(r.actionRoute).toBeDefined();
      expect(typeof r.actionRoute).toBe('string');
      expect(r.metric).not.toMatch(/\.\d{3}/); // No fractional decimals in metrics
    });
  });
});
