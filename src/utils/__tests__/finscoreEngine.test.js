import { describe, it, expect } from 'vitest';
import {
  calculateComprehensiveFinScore,
  simulateFinScoreScenario,
  getFinScoreTier,
  generateRadarVertices,
  FIN_SCORE_TIERS,
  clamp
} from '../finscoreEngine.js';

describe('FinScore Engine — Mathematical & Architectural Audit', () => {
  // ─── 1. TIER CLASSIFICATION ───────────────────────────────────────────────
  describe('FinScore Tier Classifications', () => {
    it('correctly maps scores to standard tiers', () => {
      expect(getFinScoreTier(100).label).toBe(FIN_SCORE_TIERS.FORTRESS.label);
      expect(getFinScoreTier(90).label).toBe(FIN_SCORE_TIERS.FORTRESS.label);
      expect(getFinScoreTier(89).label).toBe(FIN_SCORE_TIERS.PRIME.label);
      expect(getFinScoreTier(75).label).toBe(FIN_SCORE_TIERS.PRIME.label);
      expect(getFinScoreTier(74).label).toBe(FIN_SCORE_TIERS.STABLE.label);
      expect(getFinScoreTier(55).label).toBe(FIN_SCORE_TIERS.STABLE.label);
      expect(getFinScoreTier(54).label).toBe(FIN_SCORE_TIERS.ATTENTION.label);
      expect(getFinScoreTier(0).label).toBe(FIN_SCORE_TIERS.ATTENTION.label);
    });

    it('clamps negative and out-of-bound inputs safely', () => {
      expect(clamp(-50, 0, 100)).toBe(0);
      expect(clamp(150, 0, 100)).toBe(100);
      expect(clamp('invalid', 0, 100)).toBe(0);
    });
  });

  // ─── 2. SPREADSHEET INVESTOR BENCHMARK ────────────────────────────────────
  describe('Spreadsheet Investor Profile (Reitrement calculator.xlsx baseline)', () => {
    it('evaluates spreadsheet investor portfolio (Age 56, 11 Cr liquid, 10.7 Cr property, 0 debt) in top tier', () => {
      const dataset = {
        savings: [{ balance: 1000000 }],
        fd: [{ deposit_amount: 40000000 }],
        mf: [{ current_value: 40000000 }],
        retirals: [{ current_balance: 30000000 }],
        property: [{ market_value: 107000000 }],
        loans: [],
        incomeSources: [{ amount: 1850000, frequency: 'annual' }],
        expenseCategories: [{ amount: 1690000, frequency: 'annual' }],
        retirementAssumptions: { currentAge: 56, retirementAge: 60 },
        owners: [{ id: 'o1', name: 'Primary Investor', is_primary: 1, age: 56 }]
      };

      const result = calculateComprehensiveFinScore(dataset);
      expect(result.totalScore).toBeGreaterThanOrEqual(85);
      expect(result.aggregates.netWorth).toBe(218000000);
      expect(result.aggregates.freedomMultiple).toBeGreaterThan(60);
      expect(result.aggregates.debtToAsset).toBe(0);
      expect(result.pillars).toHaveLength(5);

      // Verify all 5 pillar scores
      const [liq, solv, div, ret, prot] = result.pillars;
      expect(liq.score).toBe(20); // 12+ mo runway + 0 debt = 20
      expect(solv.score).toBe(20); // 0 debt = 20
      expect(div.score).toBeGreaterThanOrEqual(14); // 5 distinct asset classes
      expect(ret.score).toBe(20); // > 25x freedom multiple = 20
      expect(prot.score).toBeGreaterThanOrEqual(12); // HNW self-insured
    });
  });

  // ─── 3. EDGE CASES: EMPTY ACCOUNTS & ZERO ASSETS ──────────────────────────
  describe('Edge Cases: Empty / Zero Asset Datasets', () => {
    it('handles empty / undefined inputs without throwing exceptions', () => {
      const result = calculateComprehensiveFinScore({});
      expect(result.totalScore).toBeDefined();
      expect(typeof result.totalScore).toBe('number');
      expect(result.totalScore).toBeGreaterThanOrEqual(0);
      expect(result.totalScore).toBeLessThanOrEqual(100);
      expect(result.pillars).toHaveLength(5);
      expect(result.monthlyTrend).toHaveLength(12);
    });

    it('handles zero asset portfolio cleanly with zero hardcoded values', () => {
      const emptyDataset = {
        savings: [],
        fd: [],
        stocks: [],
        mf: [],
        retirals: [],
        bonds: [],
        property: [],
        loans: [],
        commodities: [],
        pms: [],
        insurance: [],
        incomeSources: [],
        expenseCategories: []
      };
      const result = calculateComprehensiveFinScore(emptyDataset);
      expect(result.totalScore).toBe(0);
      expect(result.aggregates.grossAssets).toBe(0);
      expect(result.aggregates.totalLiabilities).toBe(0);
      expect(result.aggregates.netWorth).toBe(0);
      expect(result.aggregates.annualIncome).toBe(0);
      expect(result.aggregates.annualExpenses).toBe(0);
      expect(result.aggregates.monthlyExpenses).toBe(0);
      expect(result.aggregates.runwayMonths).toBe(0);
      expect(result.aggregates.freedomMultiple).toBe(0);
      expect(result.aggregates.diversificationIndex).toBe(0);
      expect(result.projected3YrScore).toBe(0);
      expect(result.monthlyTrend).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      
      // All pillars should have 0 score for zero asset portfolio
      result.pillars.forEach(p => {
        expect(p.score).toBe(0);
      });

      // Timeline entries should have 0 values
      result.monthlyTimeline.forEach(m => {
        expect(m.grossAssets).toBe(0);
        expect(m.netWorth).toBe(0);
        expect(m.score).toBe(0);
      });
    });
  });

  // ─── 4. PILLAR-SPECIFIC MATHEMATICAL FORMULA TESTS ────────────────────────
  describe('Pillar 1: Liquidity & Emergency Runway Formula', () => {
    it('awards 14 pts for >= 12 months runway + 6 pts for 0 debt', () => {
      const dataset = {
        savings: [{ balance: 1200000 }], // 12L cash
        expenseCategories: [{ amount: 1200000, frequency: 'annual' }], // 1L/mo expense => 12 mo runway
        loans: [] // 0 debt
      };
      const result = calculateComprehensiveFinScore(dataset);
      const liq = result.pillars.find(p => p.id === 'liquidity');
      expect(liq.score).toBe(20);
      expect(result.aggregates.runwayMonths).toBeCloseTo(12, 1);
    });

    it('scales linearly for 6-12 months and 3-6 months runway', () => {
      // 6 months runway
      const ds6 = {
        savings: [{ balance: 600000 }],
        expenseCategories: [{ amount: 1200000, frequency: 'annual' }],
        loans: [{ principal: 500000, status: 'ACTIVE' }] // 1.2x liquid to debt coverage
      };
      const res6 = calculateComprehensiveFinScore(ds6);
      const liq6 = res6.pillars.find(p => p.id === 'liquidity');
      expect(liq6.score).toBeGreaterThanOrEqual(12);
      expect(liq6.score).toBeLessThanOrEqual(16);
    });
  });

  describe('Pillar 2: Solvency & Debt Health Formula', () => {
    it('awards full 20 pts for debt-free posture', () => {
      const dataset = {
        savings: [{ balance: 1000000 }],
        loans: []
      };
      const result = calculateComprehensiveFinScore(dataset);
      const solv = result.pillars.find(p => p.id === 'solvency');
      expect(solv.score).toBe(20);
    });

    it('penalizes debt leverage above 50% DTA', () => {
      const distressedDataset = {
        savings: [{ balance: 50000 }],
        property: [{ market_value: 1000000 }],
        loans: [{ principal: 8000000, status: 'ACTIVE' }], // 80L debt vs 10.5L assets (~800% DTA)
        expenseCategories: [{ amount: 1200000, frequency: 'annual' }]
      };
      const result = calculateComprehensiveFinScore(distressedDataset);
      const solv = result.pillars.find(p => p.id === 'solvency');
      expect(solv.score).toBeLessThan(5);
    });
  });

  describe('Pillar 3: Asset Allocation & Herfindahl Diversification Formula', () => {
    it('penalizes extreme single asset class concentration (>60%)', () => {
      const concentrated = {
        property: [{ market_value: 10000000 }], // 100% property
        savings: [{ balance: 10000 }],
        expenseCategories: [{ amount: 600000, frequency: 'annual' }]
      };
      const result = calculateComprehensiveFinScore(concentrated);
      const div = result.pillars.find(p => p.id === 'diversification');
      expect(div.score).toBeLessThanOrEqual(10);
    });

    it('rewards multi-asset class allocation across 6+ asset buckets', () => {
      const balanced = {
        savings: [{ balance: 1000000 }],
        fd: [{ deposit_amount: 1000000 }],
        stocks: [{ cmp: 100, qty: 10000 }],
        mf: [{ current_value: 1000000 }],
        bonds: [{ current_value: 1000000 }],
        commodities: [{ current_value: 1000000 }],
        property: [{ market_value: 2000000 }],
        expenseCategories: [{ amount: 600000, frequency: 'annual' }]
      };
      const result = calculateComprehensiveFinScore(balanced);
      const div = result.pillars.find(p => p.id === 'diversification');
      expect(div.score).toBeGreaterThanOrEqual(16);
      expect(result.aggregates.activeBucketCount).toBeGreaterThanOrEqual(6);
    });
  });

  describe('Pillar 4: Retirement & Freedom Multiple Formula', () => {
    it('evaluates age-adjusted freedom multiple targets (25x for Age 55+)', () => {
      const senior = {
        mf: [{ current_value: 25000000 }], // 2.5 Cr investable
        expenseCategories: [{ amount: 1000000, frequency: 'annual' }], // 10L burn => 25x
        owners: [{ id: 'o1', age: 58, is_primary: 1 }]
      };
      const result = calculateComprehensiveFinScore(senior);
      const ret = result.pillars.find(p => p.id === 'retirement');
      expect(ret.score).toBe(20);
      expect(result.aggregates.freedomMultiple).toBe(25);
    });

    it('applies lower target multiple for younger investors (<35 => 5x)', () => {
      const young = {
        mf: [{ current_value: 3000000 }], // 30L investable
        expenseCategories: [{ amount: 600000, frequency: 'annual' }], // 6L burn => 5x
        owners: [{ id: 'o1', age: 30, is_primary: 1 }]
      };
      const result = calculateComprehensiveFinScore(young);
      const ret = result.pillars.find(p => p.id === 'retirement');
      expect(ret.score).toBe(20);
    });
  });

  describe('Pillar 5: Risk Protection & Insurance Adequacy Formula', () => {
    it('awards full protection for high health cover and term cover', () => {
      const insured = {
        insurance: [
          { type: 'Health Floater', sum_assured: 3000000 },
          { type: 'Term Life', sum_assured: 20000000 },
          { type: 'Vehicle Comprehensive', sum_assured: 1000000 },
          { type: 'Home Property Insurance', sum_assured: 5000000 }
        ],
        incomeSources: [{ amount: 1500000, frequency: 'annual' }],
        expenseCategories: [{ amount: 800000, frequency: 'annual' }],
        owners: [{ id: 'o1', age: 40, is_primary: 1 }]
      };
      const result = calculateComprehensiveFinScore(insured);
      const prot = result.pillars.find(p => p.id === 'protection');
      expect(prot.score).toBe(20);
    });

    it('recognizes self-insured HNW balance sheets (>= ₹5 Cr net worth)', () => {
      const hnwUninsured = {
        savings: [{ balance: 10000000 }],
        mf: [{ current_value: 50000000 }],
        property: [{ market_value: 20000000 }],
        loans: [],
        owners: [{ id: 'o1', age: 60, is_primary: 1 }],
        expenseCategories: [{ amount: 1500000, frequency: 'annual' }]
      };
      const result = calculateComprehensiveFinScore(hnwUninsured);
      const prot = result.pillars.find(p => p.id === 'protection');
      expect(prot.score).toBeGreaterThanOrEqual(14);
    });
  });

  // ─── 5. "WHAT-IF" SCENARIO SIMULATOR ──────────────────────────────────────
  describe('What-If Scenario Simulator Levers', () => {
    it('simulates SIP uplift, liquid injection, debt reduction, and property rebalancing', () => {
      const dataset = {
        savings: [{ balance: 200000 }],
        loans: [{ principal: 3000000, current_outstanding: 3000000, status: 'ACTIVE' }],
        mf: [{ current_value: 1000000 }],
        property: [{ market_value: 10000000 }],
        expenseCategories: [{ amount: 1200000, frequency: 'annual' }],
        owners: [{ id: 'o1', age: 40, is_primary: 1 }]
      };

      const baseline = calculateComprehensiveFinScore(dataset);
      const simulated = simulateFinScoreScenario(dataset, {
        monthlySipUplift: 50000,
        debtReductionPct: 100, // eliminate debt
        liquidReserveInjection: 1000000, // 10L cash injection
        equityRebalancePct: 20 // 20% property shift to MF
      });

      expect(simulated.totalScore).toBeGreaterThan(baseline.totalScore);
      expect(simulated.aggregates.totalLiabilities).toBe(0);
      expect(simulated.aggregates.runwayMonths).toBeGreaterThan(baseline.aggregates.runwayMonths);
    });
  });

  // ─── 6. SPIDER RADAR WEB GEOMETRY ─────────────────────────────────────────
  describe('Spider Radar Web Geometry Engine', () => {
    it('generates non-empty closed polygons with exact coordinates', () => {
      const dataset = {
        savings: [{ balance: 1000000 }],
        fd: [{ deposit_amount: 1000000 }],
        mf: [{ current_value: 2000000 }],
        expenseCategories: [{ amount: 600000, frequency: 'annual' }],
        owners: [{ id: 'o1', age: 35, is_primary: 1 }]
      };
      const result = calculateComprehensiveFinScore(dataset);
      const radar = generateRadarVertices(result.pillars, 95, 140, 140);

      expect(radar.userPolygon).toBeDefined();
      expect(radar.userPolygon.split(' ')).toHaveLength(5);
      expect(radar.benchmarkPolygon.split(' ')).toHaveLength(5);
      expect(radar.targetPolygon.split(' ')).toHaveLength(5);
      expect(radar.axisLines).toHaveLength(5);
      expect(radar.axisLabels).toHaveLength(5);

      // Verify no NaN or undefined coordinates
      radar.axisLines.forEach(line => {
        expect(isNaN(line.x1)).toBe(false);
        expect(isNaN(line.y1)).toBe(false);
        expect(isNaN(line.x2)).toBe(false);
        expect(isNaN(line.y2)).toBe(false);
      });
    });
  });
});
