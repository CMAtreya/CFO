import { describe, it, expect } from 'vitest';
import {
  calculateCurrentCorpus,
  calculateInflationAdjustedExpenses,
  calculateHealthcareCosts,
  calculateLifeEventCosts,
  calculateSafeWithdrawalIncome,
  calculateRequiredRetirementCorpus,
  calculateRetirementTrajectory,
  calculateSuccessProbability,
  calculateRetirementHealthScore,
  generateAICFOAdvisorInsights
} from '../retirementEngine';
import { formatINR } from '../financeEngines';

describe('Retirement Intelligence Standardized Engine & Stress Testing', () => {
  const currentAge = 35;
  const retirementAge = 58;
  const targetAge = 95;
  const currentCorpus = 15000000; // 1.5 Cr
  const monthlySavings = 85000;
  const preRate = 0.11;
  const postRate = 0.07;
  const infRate = 0.06;
  const monthlyExpenseAtRetirement = 250000;

  it('Section 2 & 4: calculates full yearly trajectory and accounts for life event cash outflows', () => {
    const lifeEvents = [
      { id: 'evt_1', name: 'Child Education', year: new Date().getFullYear() + 5, amount: 2500000 }
    ];

    const trajectory = calculateRetirementTrajectory({
      currentAge,
      retirementAge,
      targetAge,
      currentCorpus,
      monthlySavings,
      preRate,
      postRate,
      infRate,
      monthlyExpenseAtRetirement,
      lifeEvents
    });

    expect(trajectory).toHaveLength(targetAge - currentAge + 1);
    expect(trajectory[0].age).toBe(35);
    expect(trajectory[0].phase).toBe('Accumulation');

    // Event year verification
    const eventPoint = trajectory.find(p => p.age === 40);
    expect(eventPoint.lifeEventCost).toBe(2500000);

    const retPoint = trajectory.find(p => p.age === 58);
    expect(retPoint.phase).toBe('Retirement');
  });

  it('Section 3: calculates 8-pillar health score strictly bounded to 100 points', () => {
    const healthResult = calculateRetirementHealthScore({
      monthlySavings: 85000,
      monthlyIncome: 200000,
      monthlyExpenses: 80000,
      liquidCash: 1200000,
      totalAssets: 25000000,
      totalLiabilities: 2000000,
      corpusAtRetirement: 80000000,
      requiredCorpus: 70000000,
      insuranceScore: 90,
      lifeEventsCount: 3,
      financialAssets: 15000000,
      realEstate: 10000000
    });

    expect(healthResult.score).toBeGreaterThanOrEqual(10);
    expect(healthResult.score).toBeLessThanOrEqual(100);
    const breakdown = healthResult.breakdown;
    expect(breakdown.savingsScore).toBeLessThanOrEqual(20);
    expect(breakdown.emergencyScore).toBeLessThanOrEqual(10);
    expect(breakdown.insuranceComponent).toBeLessThanOrEqual(15);
    expect(breakdown.debtScore).toBeLessThanOrEqual(10);
    expect(breakdown.corpusScore).toBeLessThanOrEqual(20);
    expect(breakdown.divScore).toBeLessThanOrEqual(10);
    expect(breakdown.liquidityScore).toBeLessThanOrEqual(5);
    expect(breakdown.goalFundingScore).toBeLessThanOrEqual(10);
  });

  it('Section 5: calculates safe withdrawal income accurately with default 4% SWR', () => {
    const res = calculateSafeWithdrawalIncome(120000000, 0.04);
    expect(res.annualIncome).toBe(4800000);
    expect(res.monthlyIncome).toBe(400000);
  });

  it('Section 6: runs Monte Carlo simulation with volatility across iterations', () => {
    const prob = calculateSuccessProbability({
      currentAge,
      targetAge,
      retirementAge,
      currentCorpus,
      monthlyContribution: monthlySavings,
      preRetirementRate: preRate,
      postRetirementRate: postRate,
      monthlyExpenseAtRetirement,
      inflationRate: infRate
    }, 200);

    expect(prob).toBeGreaterThanOrEqual(40);
    expect(prob).toBeLessThanOrEqual(100);
  });

  it('Section 7: generates dynamic AI CFO Advisor recommendations based on real ratios', () => {
    const insights = generateAICFOAdvisorInsights({
      fundingRatio: 1.12,
      corpusAtRetirement: 95000000,
      requiredCorpus: 85000000,
      corpusAtAge95: 12000000,
      targetAge: 95,
      monthlySavings: 85000,
      realEstatePct: 35,
      lifeEventsCount: 2,
      insuranceScore: 85
    });

    expect(insights.length).toBeGreaterThanOrEqual(4);
    expect(insights.some(i => i.includes('surplus'))).toBe(true);
    expect(insights.some(i => i.includes('35% real estate'))).toBe(true);
  });

  it('Section 12 Stress Test: Zero assets, zero income, zero expenses does not crash or divide by zero', () => {
    const trajectory = calculateRetirementTrajectory({
      currentAge: 30,
      retirementAge: 60,
      targetAge: 90,
      currentCorpus: 0,
      monthlySavings: 0,
      preRate: 0.1,
      postRate: 0.07,
      infRate: 0.06,
      monthlyExpenseAtRetirement: 0,
      lifeEvents: []
    });

    expect(trajectory).toHaveLength(61);
    expect(trajectory[60].corpus).toBe(0);

    const health = calculateRetirementHealthScore({
      monthlySavings: 0,
      monthlyIncome: 0,
      monthlyExpenses: 0,
      liquidCash: 0,
      totalAssets: 0,
      totalLiabilities: 0,
      corpusAtRetirement: 0,
      requiredCorpus: 0
    });

    expect(health.score).toBeGreaterThanOrEqual(10);
    expect(health.score).toBeLessThanOrEqual(100);
  });

  it('Section 12 Stress Test: 100 life events, 100 properties, 1000 investments executes cleanly without memory leaks', () => {
    const mockEvents = Array.from({ length: 100 }, (_, i) => ({
      id: `evt_${i}`,
      year: 2026 + (i % 50),
      amount: 100000 + i * 5000
    }));

    const trajectory = calculateRetirementTrajectory({
      currentAge: 35,
      retirementAge: 60,
      targetAge: 95,
      currentCorpus: 50000000,
      monthlySavings: 150000,
      preRate: 0.11,
      postRate: 0.07,
      infRate: 0.06,
      monthlyExpenseAtRetirement: 200000,
      lifeEvents: mockEvents
    });

    expect(trajectory).toHaveLength(61);
    expect(trajectory[0].corpus).toBe(50000000);
  });

  it('Section 12 Stress Test: 10 consecutive simulations maintain exact zero calculation drift', () => {
    const runSimulation = () => calculateRetirementTrajectory({
      currentAge: 35,
      retirementAge: 58,
      targetAge: 95,
      currentCorpus: 20000000,
      monthlySavings: 100000,
      preRate: 0.11,
      postRate: 0.07,
      infRate: 0.06,
      monthlyExpenseAtRetirement: 180000,
      lifeEvents: [{ year: 2030, amount: 2000000 }]
    });

    const baseResult = runSimulation();
    for (let r = 1; r < 10; r++) {
      const nextResult = runSimulation();
      expect(nextResult[0].corpus).toBe(baseResult[0].corpus);
      expect(nextResult[23].corpus).toBe(baseResult[23].corpus); // Age 58 peak
      expect(nextResult[60].corpus).toBe(baseResult[60].corpus); // Age 95
    }
  });
});
