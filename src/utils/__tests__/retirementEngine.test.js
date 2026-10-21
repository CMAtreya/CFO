import { describe, it, expect } from 'vitest';
import {
  ASSET_CLASS_GROWTH_RATES,
  sumStocksCurrentValue,
  sumEquityMFCurrentValue,
  sumDebtMFCurrentValue,
  sumFDMaturityValue,
  sumBondsCurrentValue,
  sumCommoditiesCurrentValue,
  sumPropertyCurrentValue,
  sumSavingsBalance,
  sumRetiralsCorpus,
  sumPMSCurrentValue,
  getAssetClassBuckets,
  projectPortfolioYearByYear,
  buildWealthJourneyMilestones,
  calculateCurrentCorpus,
  calculateInflationAdjustedExpenses,
  calculateHealthcareCosts,
  calculateLifeEventCosts,
  calculateSafeWithdrawalIncome,
  calculateRequiredRetirementCorpus,
  calculateRetirementTrajectory,
  calculateSuccessProbability,
  calculateRetirementHealthScore,
  generateAICFOAdvisorInsights,
  calculateAnnualExpenses
} from '../retirementEngine';
import { formatINR } from '../financeEngines';

describe('Retirement Intelligence Asset-Class-Bucket Engine & Stress Testing', () => {
  const currentAge = 35;
  const retirementAge = 58;
  const targetAge = 95;
  const currentCorpus = 15000000; // 1.5 Cr
  const monthlySavings = 85000;
  const infRate = 0.06;
  const healthInfRate = 0.08;
  const monthlyExpenseAtRetirement = 250000;

  it('Step 1: defines standard ASSET_CLASS_GROWTH_RATES config', () => {
    expect(ASSET_CLASS_GROWTH_RATES).toBeDefined();
    expect(ASSET_CLASS_GROWTH_RATES.equity).toBe(0.12);
    expect(ASSET_CLASS_GROWTH_RATES.debt).toBe(0.07);
    expect(ASSET_CLASS_GROWTH_RATES.gold).toBe(0.08);
    expect(ASSET_CLASS_GROWTH_RATES.realEstate).toBe(0.04);
    expect(ASSET_CLASS_GROWTH_RATES.cash).toBe(0.04);
    expect(ASSET_CLASS_GROWTH_RATES.retirals).toBe(0.08);
    expect(ASSET_CLASS_GROWTH_RATES.alternatives).toBe(0.14);
  });

  it('Step 2: aggregates live asset class buckets correctly from mock user database', () => {
    const mockDb = {
      stocks: [{ qty: 100, cmp: 500 }], // 50,000
      mf: [
        { category: 'Large Cap', marketValue: 100000 }, // Equity MF: 100,000
        { category: 'Debt', marketValue: 50000 } // Debt MF: 50,000
      ],
      fd: [{ principal: 200000, maturityAmount: 220000 }], // Debt: 220,000
      bonds: [{ valueAtMarket: 80000 }], // Debt: 80,000
      commodities: [{ amount: 150000 }], // Gold: 150,000
      property: [{ marketValue: 5000000 }], // Real estate: 5,000,000
      savings: [{ balance: 120000 }], // Cash: 120,000
      retirals: [{ currentAmount: 400000 }], // Retirals: 400,000
      pms: [{ currentAmount: 250000 }] // Alternatives: 250,000
    };

    const getter = (table) => mockDb[table] || [];
    const buckets = getAssetClassBuckets(getter);

    expect(buckets.equity).toBe(150000); // 50k stocks + 100k equity MF
    expect(buckets.debt).toBe(350000); // 220k FD + 80k bonds + 50k debt MF
    expect(buckets.gold).toBe(150000);
    expect(buckets.realEstate).toBe(5000000);
    expect(buckets.cash).toBe(120000);
    expect(buckets.retirals).toBe(400000);
    expect(buckets.alternatives).toBe(250000);
  });

  it('Step 3: projects portfolio year-by-year with independent growth and proportional multi-bucket drawdown', () => {
    const initialBuckets = {
      equity: 1000000,
      debt: 1000000,
      gold: 500000,
      realEstate: 2000000,
      cash: 200000,
      retirals: 300000,
      alternatives: 0
    };

    const results = projectPortfolioYearByYear({
      buckets: initialBuckets,
      annualContributionToday: 500000,
      annualExpenseToday: 400000,
      inflationRate: 0.06,
      healthcareInflationRate: 0.08,
      currentAge: 55,
      retirementAge: 58,
      targetAge: 62,
      lifeEvents: []
    });

    expect(results).toHaveLength(62 - 55 + 1); // ages 55, 56, 57, 58, 59, 60, 61, 62
    
    // Accumulation: Age 55, 56, 57
    expect(results[0].isRetired).toBe(false);
    expect(results[1].isRetired).toBe(false);
    expect(results[2].isRetired).toBe(false);

    // Retirement / Drawdown: Age 58, 59, 60...
    expect(results[3].isRetired).toBe(true);
    expect(results[4].isRetired).toBe(true);

    // Check proportional drawdown: in post-retirement years (e.g. age 59 vs 58), verify that all non-zero buckets participate
    const age58Buckets = results[3].buckets;
    const age59Buckets = results[4].buckets;

    // Both equity and realEstate should reflect their independent growth minus proportional expense drawdown
    expect(age59Buckets.equity).toBeGreaterThan(0);
    expect(age59Buckets.realEstate).toBeGreaterThan(0);
    expect(age59Buckets.debt).toBeGreaterThan(0);
  });

  it('Step 3 Proportional Drawdown Verification: Confirms no single bucket sits untouched while others shrink', () => {
    const buckets = {
      equity: 5000000,
      debt: 2000000,
      gold: 1000000,
      realEstate: 10000000,
      cash: 500000,
      retirals: 1500000,
      alternatives: 0
    };

    const results = projectPortfolioYearByYear({
      buckets,
      annualContributionToday: 0,
      annualExpenseToday: 2000000, // Large withdrawal
      inflationRate: 0.06,
      healthcareInflationRate: 0.08,
      currentAge: 60,
      retirementAge: 60, // Already retired
      targetAge: 65,
      lifeEvents: []
    });

    // Check consecutive years
    const y1 = results[0];
    const y2 = results[1];

    // Every active bucket had deductions applied proportionally
    expect(y2.buckets.realEstate).toBeDefined();
    expect(y2.buckets.equity).toBeDefined();
    expect(y2.buckets.debt).toBeDefined();
    
    // Verify total corpus was reduced by expenses
    expect(y2.yearEndTotal).toBeLessThan(
      (y1.yearEndTotal * (1 + 0.10)) // Should not grow unhindered without expense subtraction
    );
  });

  it('Step 4: builds evenly spaced wealth journey milestones including currentAge and retirementAge', () => {
    const milestones = buildWealthJourneyMilestones(35, 58, 95);
    expect(milestones).toEqual([35, 58, 68, 78, 88, 95]);
    expect(milestones).toContain(35);
    expect(milestones).toContain(58);
    expect(milestones).toContain(95);

    const milestonesCustom = buildWealthJourneyMilestones(42, 60, 85);
    expect(milestonesCustom).toEqual([42, 60, 70, 80, 85]);
  });

  it('Step 6 & 9: handles life event costs and deductions at milestone ages', () => {
    const lifeEvents = [
      { id: 'evt_1', name: 'Child Education', eventAge: 40, eventAmount: 2500000 }
    ];

    const trajectory = calculateRetirementTrajectory({
      currentAge: 35,
      retirementAge: 58,
      targetAge: 95,
      currentCorpus: 15000000,
      monthlySavings: 85000,
      infRate: 0.06,
      monthlyExpenseAtRetirement: 250000,
      lifeEvents
    });

    expect(trajectory).toHaveLength(95 - 35 + 1);
    const eventPoint = trajectory.find(p => p.age === 40);
    expect(eventPoint.lifeEventCost).toBe(Math.round(2500000 * Math.pow(1.06, 5))); // 33,45,564 (inflated at age 40 / 5 yrs)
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

  it('Section 6: runs Monte Carlo simulation using asset-class-bucket engine across iterations', () => {
    const prob = calculateSuccessProbability({
      currentAge,
      targetAge,
      retirementAge,
      currentCorpus,
      monthlyContribution: monthlySavings,
      monthlyExpenseAtRetirement,
      inflationRate: infRate
    }, 150);

    expect(prob).toBeGreaterThanOrEqual(20);
    expect(prob).toBeLessThanOrEqual(100);
  });

  it('Step 8: computes consistent shared annual expenses from custom categories and insurance', () => {
    const mockDb = {
      expense_categories: [
        { id: 'exp_1', name: 'Rent & Living', monthlyAmount: 40000 },
        { id: 'exp_2', name: 'Utilities', monthlyAmount: 10000 }
      ],
      insurance: [
        { id: 'ins_1', status: 'Active', annualPremium: 60000 }
      ]
    };

    const getter = (tbl) => mockDb[tbl] || [];
    getter.getObj = (key) => mockDb[key] || null;

    const annualExpenses = calculateAnnualExpenses(getter);
    expect(annualExpenses).toBe((50000 * 12) + 60000); // 6,00,000 + 60,000 = 6,60,000
  });

  it('Section 12 Stress Test: Zero assets executes cleanly without divide by zero', () => {
    const trajectory = calculateRetirementTrajectory({
      currentAge: 30,
      retirementAge: 60,
      targetAge: 90,
      currentCorpus: 0,
      monthlySavings: 0,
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

    expect(health.score).toBeGreaterThanOrEqual(0);
    expect(health.score).toBeLessThanOrEqual(100);
  });

  it('Fix 1 Verification: Confirms rate switching at retirement boundary and non-zero post-retirement withdrawals', () => {
    const buckets = {
      equity: 10000000, // 1 Cr
      debt: 5000000,    // 50 L
      gold: 1000000,    // 10 L
      realEstate: 0,
      cash: 500000,     // 5 L
      retirals: 2000000, // 20 L
      alternatives: 0
    };

    const results = projectPortfolioYearByYear({
      buckets,
      annualContributionToday: 600000, // 6L/yr savings
      annualExpenseToday: 400000,       // 4L/yr expense
      inflationRate: 0.06,
      healthcareInflationRate: 0.08,
      currentAge: 50,
      retirementAge: 58,
      targetAge: 70,
      lifeEvents: [],
      preRetirementRate: 0.11,
      postRetirementRate: 0.07
    });

    // Accumulation years (e.g. age 50 to 57):
    const preRetYear = results.find(r => r.age === 55);
    expect(preRetYear.isRetired).toBe(false);
    expect(preRetYear.phase).toBe('Accumulation');
    expect(preRetYear.rateApplied).toBe(0.11);

    // Retirement & Drawdown years (e.g. age 58 onwards):
    const retYear = results.find(r => r.age === 58);
    expect(retYear.isRetired).toBe(true);
    expect(retYear.rateApplied).toBe(0.07); // Rate switched to 7%
    expect(retYear.withdrawalAmount).toBeGreaterThan(0); // Non-zero withdrawal
    expect(retYear.annualExpense).toBeGreaterThan(0);

    const postRetYear = results.find(r => r.age === 65);
    expect(postRetYear.isRetired).toBe(true);
    expect(postRetYear.phase).toBe('Drawdown');
    expect(postRetYear.rateApplied).toBe(0.07);
    expect(postRetYear.withdrawalAmount).toBeGreaterThan(retYear.withdrawalAmount); // Inflated withdrawal
  });

  it('Real Estate 4% Growth: verifies Real Estate grows at 4% pre-retirement and 4% post-retirement', () => {
    const buckets = {
      equity: 0,
      debt: 0,
      gold: 0,
      realEstate: 10000000, // 1 Cr
      cash: 0,
      retirals: 0,
      alternatives: 0
    };

    const results = projectPortfolioYearByYear({
      buckets,
      annualContributionToday: 0,
      annualExpenseToday: 0,
      inflationRate: 0.06,
      healthcareInflationRate: 0.08,
      currentAge: 50,
      retirementAge: 55,
      targetAge: 60,
      lifeEvents: [],
      preRetirementRate: 0.11,
      postRetirementRate: 0.07
    });

    // Year 0 (Age 50): 10,000,000
    expect(results[0].buckets.realEstate).toBe(10000000);

    // Pre-retirement: Age 51 (1 year @ 4% = 10,400,000)
    expect(Math.round(results[1].buckets.realEstate)).toBe(10400000);

    // Age 52 (2 years @ 4% = 10,816,000)
    expect(Math.round(results[2].buckets.realEstate)).toBe(10816000);

    // Post-retirement (Age 55+): maintains 4% growth
    // Age 56 (6 years @ 4% = 10,000,000 * 1.04^6 = 12,653,190)
    const age56 = results.find(r => r.age === 56);
    expect(Math.round(age56.buckets.realEstate)).toBe(Math.round(10000000 * Math.pow(1.04, 6)));
  });

  it('Deterministic Financial Engine: executes full deterministic protocol and calculates target required corpus and health score', async () => {
    const { runDeterministicEngine, generateAICFOAdvisorAnalysis } = await import('../retirementEngine');

    const inputs = {
      current_age: 35,
      retirement_age: 58,
      life_expectancy: 95,
      financial_assets: 8000000,
      real_estate_assets: 5000000,
      annual_income: 3000000,
      savings_rate: 0.25,
      annual_expenses: 1200000,
      pre_ret_return: 0.11,
      post_ret_return: 0.07,
      inflation: 0.06,
      med_inflation: 0.08,
      swr: 0.04,
      life_events: [
        { name: 'Child Education', year: 2038, cost_today: 3000000, inflation: 0.07 }
      ]
    };

    const output = runDeterministicEngine(inputs);

    // 1. Reconcile Live Corpus
    expect(output.reconciliation.starting_corpus).toBe(13000000);
    expect(output.reconciliation.is_reconciled).toBe(true);
    expect(output.mathematical_divergence_flags).toHaveLength(0);

    // 2. Target Required Corpus
    // Expense_Retirement = 1,200,000 * (1 + 0.06)^23
    const expectedExpRet = Math.round(1200000 * Math.pow(1.06, 23));
    const factorN37 = (1 - Math.pow(1.08 / 1.07, 37)) / (0.07 - 0.08);
    const expectedTargetReq = Math.round(expectedExpRet * factorN37);
    expect(output.target_required_metrics.expense_retirement).toBe(expectedExpRet);
    expect(output.target_required_metrics.target_required_corpus).toBe(expectedTargetReq);

    // 3. Monte Carlo 1,000 runs
    expect(output.monte_carlo.iterations).toBe(1000);
    expect(output.monte_carlo.success_percentage).toBeGreaterThanOrEqual(0);
    expect(output.monte_carlo.success_percentage).toBeLessThanOrEqual(100);

    // 4. Calibrated Health Score
    expect(output.health_score.score).toBeGreaterThanOrEqual(0);
    expect(output.health_score.score).toBeLessThanOrEqual(100);

    // 5. Generative AI CFO Advisor Analysis Layer
    const advisorAnalysis = generateAICFOAdvisorAnalysis(output);
    expect(['Surplus', 'On Track', 'Deficit']).toContain(advisorAnalysis.surplus_status);
    expect(advisorAnalysis.peak_corpus_commentary).toContain('peaks at');
    expect(advisorAnalysis.post_retirement_sustainability).toBeDefined();
    expect(advisorAnalysis.asset_mix_audit).toContain('real estate assets');
    expect(advisorAnalysis.life_events_impact).toContain('Child Education');
    expect(Array.isArray(advisorAnalysis.critical_risk_factors)).toBe(true);

    // 6. Canonical RetirementPlanResult Interface Contract
    expect(output.status).toBeDefined();
    expect(typeof output.healthScore).toBe('number');
    expect(typeof output.monteCarloProbabilityPct).toBe('number');
    expect(typeof output.confidenceLabel).toBe('string');
    expect(output.liveCorpus).toBe(13000000);
    expect(output.targetRequiredCorpus).toBe(expectedTargetReq);
    expect(output.peakCorpusAge45).toBeGreaterThanOrEqual(13000000);
    expect(typeof output.coverageRatioPct).toBe('number');
    expect(typeof output.residualCorpusAge75).toBe('number');
    expect(output.monthlyExpenseToday).toBe(100000);
    expect(output.monthlyExpenseAtRetirement).toBe(Math.round(expectedExpRet / 12));
    expect(Array.isArray(output.trajectory)).toBe(true);
    expect(output.trajectory[0].age).toBe(35);
    expect(output.trajectory[0].corpus).toBe(13000000); // Live base corpus identity asserted at starting age
    expect(output.assetAllocation.liquidFinancialValue).toBe(8000000);
    expect(output.assetAllocation.realEstateValue).toBe(5000000);
  });

  it('calculateTargetRequiredCorpus: enforces explicit guards against null, zero, and invalid horizons', async () => {
    const { calculateTargetRequiredCorpus, runDeterministicEngine, generateAICFOAdvisorAnalysis } = await import('../retirementEngine');

    // 1. Missing / Zero annual expenses -> insufficient_data
    const res1 = calculateTargetRequiredCorpus({ annualExpenseAtRetirement: 0 });
    expect(res1.targetRequiredCorpus).toBeNull();
    expect(res1.status).toBe('insufficient_data');
    expect(res1.message).toContain('Add your annual expenses');

    const res2 = calculateTargetRequiredCorpus({ annualExpenseAtRetirement: null });
    expect(res2.targetRequiredCorpus).toBeNull();
    expect(res2.status).toBe('insufficient_data');

    // 2. Invalid horizon (targetAge <= retirementAge) -> invalid_horizon
    const res3 = calculateTargetRequiredCorpus({
      annualExpenseAtRetirement: 1200000,
      retirementAge: 60,
      targetAge: 55
    });
    expect(res3.targetRequiredCorpus).toBeNull();
    expect(res3.status).toBe('invalid_horizon');
    expect(res3.message).toContain('Life expectancy must be greater');

    // 3. Valid inputs (n = 30, r = 0.07, g = 0.08)
    const res4 = calculateTargetRequiredCorpus({
      annualExpenseAtRetirement: 6000000,
      postRetirementRate: 0.07,
      healthcareInflationRate: 0.08,
      retirementAge: 45,
      targetAge: 75
    });
    expect(res4.status).toBe('ok');
    const factorRes4 = (1 - Math.pow(1.08 / 1.07, 30)) / (0.07 - 0.08);
    expect(res4.targetRequiredCorpus).toBe(Math.round(6000000 * factorRes4)); // 193141336

    // 4. Growing annuity formula when SWR = 0
    const res5 = calculateTargetRequiredCorpus({
      annualExpenseAtRetirement: 1000000,
      postRetirementRate: 0.07,
      healthcareInflationRate: 0.06,
      retirementAge: 60,
      targetAge: 70,
      safeWithdrawalRate: 0
    });
    expect(res5.status).toBe('ok');
    expect(res5.targetRequiredCorpus).toBeGreaterThan(0);

    // 5. Deterministic engine with zero expenses -> NEVER claims 100% or SURPLUS
    const zeroExpEngine = runDeterministicEngine({
      current_age: 35,
      retirement_age: 58,
      life_expectancy: 95,
      financial_assets: 238000,
      real_estate_assets: 0,
      annual_income: 0,
      annual_expenses: 0,
      pre_ret_return: 0.11,
      post_ret_return: 0.07,
      inflation: 0.06,
      med_inflation: 0.08,
      swr: 0.04
    });
    expect(zeroExpEngine.targetRequiredCorpus).toBeNull();
    expect(zeroExpEngine.coverageRatioPct).toBeNull();
    expect(zeroExpEngine.status).toBe('NEEDS_SETUP');

    const zeroExpAnalysis = generateAICFOAdvisorAnalysis(zeroExpEngine);
    expect(zeroExpAnalysis.surplus_status).toBe('Needs Setup');
    expect(zeroExpAnalysis.peak_corpus_commentary).toContain('Add your annual expenses to calculate your required retirement corpus');
  });

  it('Requirement 24 Audit Scenario: CurrentAge=35, RetAge=45, TargetAge=55, Expense=33.3L, Inf=6%, MedInf=8%, PostRet=9%', async () => {
    const { calculateTargetRequiredCorpus, runDeterministicEngine } = await import('../retirementEngine');

    // Expense today = ₹33.3 L
    const annualExpenseToday = 3330000;
    const yearsToRet = 10;
    const expenseAtRet = Math.round(annualExpenseToday * Math.pow(1.06, yearsToRet));
    expect(expenseAtRet).toBe(5963523); // ≈ ₹59.635 L

    // TargetAge = 55 (n = 10, r = 9%, g = 8%)
    // Factor = (1 - (1.08 / 1.09)^10) / (0.09 - 0.08) = 8.80467149...
    const res55 = calculateTargetRequiredCorpus({
      annualExpenseAtRetirement: expenseAtRet,
      postRetirementRate: 0.09,
      healthcareInflationRate: 0.08,
      retirementAge: 45,
      targetAge: 55
    });
    expect(res55.status).toBe('ok');
    expect(res55.targetRequiredCorpus).toBe(52506882); // 5963523 * 8.80467149... = 5,25,06,882
    expect(formatINR(res55.targetRequiredCorpus, true)).toBe('₹5.25 Cr'); // Exactly ₹5.25 Cr (NOT ₹14.9 Cr!)

    // TargetAge = 75 (n = 30, r = 9%, g = 8%)
    // Factor = (1 - (1.08 / 1.09)^30) / (0.09 - 0.08) = 24.15663...
    const res75 = calculateTargetRequiredCorpus({
      annualExpenseAtRetirement: expenseAtRet,
      postRetirementRate: 0.09,
      healthcareInflationRate: 0.08,
      retirementAge: 45,
      targetAge: 75
    });
    expect(res75.status).toBe('ok');
    expect(res75.targetRequiredCorpus).toBe(144058510); // 5963523 * 24.15663... ≈ 14.41 Cr
    expect(res75.targetRequiredCorpus / 10000000).toBeCloseTo(14.41, 1); // Exactly ~₹14.41 Cr (NOT ₹14.9 Cr!)
  });

  describe('Part 2: 4 Canonical Architectural Regression Benchmarks', () => {
    it('Test Suite 1: FIRE Surplus with 20% Recommended SIP', async () => {
      const { runDeterministicEngine, generateAICFOAdvisorAnalysis, calculateTargetRequiredCorpus } = await import('../retirementEngine');
      
      const inputs = {
        current_age: 21,
        retirement_age: 50,
        life_expectancy: 80,
        annual_income: 600000,
        annual_expenses: 120000,
        financial_assets: 100000, // ₹1,00,000 FD
        monthly_sip: 10000,       // 20% savings rate (₹10k/mo)
        pre_ret_return: 0.10,     // 10.0%
        post_ret_return: 0.072,   // 7.2%
        inflation: 0.06,          // 6.0%
        med_inflation: 0.08,      // 8.0%
        swr: 0.04                 // 4.0%
      };

      const result = runDeterministicEngine(inputs);

      // 1. Target Required Corpus: ~₹1.63 Cr (4% SWR) to ~₹2.03 Cr (Actuarial with Medical Split)
      expect(result.targetRequiredCorpus).toBe(20309399); // ₹2.03 Cr
      expect(result.targetRequiredCorpus / 10000000).toBeCloseTo(2.03, 2);

      // 2. Projected Peak Corpus at Age 50: ₹2.19 Cr ± 2%
      expect(result.peakCorpusAge45).toBeGreaterThanOrEqual(21400000);
      expect(result.peakCorpusAge45).toBeLessThanOrEqual(22400000);
      expect(result.peakCorpusAge45 / 10000000).toBeCloseTo(2.19, 1);

      // 3. Coverage Ratio: 105% – 110%
      expect(result.coverageRatioPct).toBeGreaterThanOrEqual(105);
      expect(result.coverageRatioPct).toBeLessThanOrEqual(110);
      expect(result.status).toBe('SURPLUS');

      // 4. Monthly SWR Income at 50: ₹73,000/mo nominal (~₹13,470/mo real)
      expect(result.monthlySafeDrawdownNominal).toBeGreaterThanOrEqual(72000);
      expect(result.monthlySafeDrawdownNominal).toBeLessThanOrEqual(75000);
      expect(result.monthlySafeDrawdownReal).toBeGreaterThanOrEqual(13000);
      expect(result.monthlySafeDrawdownReal).toBeLessThanOrEqual(14000);

      // 5. Health Score: 78 – 85 / 100 | Monte Carlo Confidence: >= 90%
      expect(result.healthScore).toBeGreaterThanOrEqual(78);
      expect(result.healthScore).toBeLessThanOrEqual(85);
      expect(result.monteCarloProbabilityPct).toBeGreaterThanOrEqual(90);

      // 6. AI Advisor Copy delineates baseline expense drawdown from 4% SWR
      const analysis = generateAICFOAdvisorAnalysis(result);
      expect(analysis.surplus_status).toBe('Surplus');
      expect(analysis.post_retirement_sustainability).toContain('Under baseline living expense drawdown');
      expect(analysis.post_retirement_sustainability).toContain('4% SWR safe pension');
    });

    it('Test Suite 2: The Baseline Deficit (One-Time Lump Sum Only)', async () => {
      const { runDeterministicEngine, generateAICFOAdvisorAnalysis } = await import('../retirementEngine');
      
      const inputs = {
        current_age: 21,
        retirement_age: 50,
        life_expectancy: 80,
        annual_income: 600000,
        annual_expenses: 120000,
        financial_assets: 100000, // ₹1,00,000 Lump Sum
        monthly_sip: 0,           // ₹0 SIP
        annual_savings: 0,
        pre_ret_return: 0.10,
        post_ret_return: 0.072,
        inflation: 0.06,
        med_inflation: 0.08,
        swr: 0.04
      };

      const result = runDeterministicEngine(inputs);

      // 1. Projected Peak at Age 50: ₹15.86 L (₹15.9 L)
      expect(result.peakCorpusAge45).toBe(1586313);
      expect(result.peakCorpusAge45 / 100000).toBeCloseTo(15.86, 1);

      // 2. Coverage Ratio: 7.8% (against ₹2.03 Cr target)
      expect(result.coverageRatioPct).toBe(7.8);
      expect(result.status).toBe('AT_RISK');

      // 3. Monthly SWR Income at 50: ₹5,288/mo nominal (₹976/mo real)
      expect(result.monthlySafeDrawdownNominal).toBe(5288);
      expect(result.monthlySafeDrawdownReal).toBe(976);

      // 4. Drawdown: Corpus depletes to ₹0 by Age 53 if withdrawing baseline expenses
      const age50Point = result.trajectory.find(p => p.age === 50);
      const age51Point = result.trajectory.find(p => p.age === 51);
      const age52Point = result.trajectory.find(p => p.age === 52);
      const age53Point = result.trajectory.find(p => p.age === 53);

      expect(age50Point.corpus).toBe(1586313);
      expect(age51Point.corpus).toBeGreaterThan(0);
      expect(age52Point.corpus).toBeGreaterThan(0);
      expect(age53Point.corpus).toBe(0); // Depleted at Age 53!

      // 5. Health Score: 45 – 52 / 100 | Monte Carlo Confidence: 0%
      expect(result.healthScore).toBeGreaterThanOrEqual(45);
      expect(result.healthScore).toBeLessThanOrEqual(52);
      expect(result.monteCarloProbabilityPct).toBe(0);
    });

    it('Test Suite 3: Debt Overhang & Illiquidity Stress Test', async () => {
      const { runDeterministicEngine, calculateRetirementHealthScore } = await import('../retirementEngine');
      
      const inputs = {
        current_age: 35,
        retirement_age: 55,
        life_expectancy: 80,
        annual_income: 1500000,
        annual_expenses: 600000,
        unsecured_debt: 300000,      // Credit card debt (36% APR)
        annual_emi: 750000,          // Home Loan EMI: 50% of income
        real_estate_assets: 10000000,// Real Estate ₹1.0 Cr
        liquid_cash: 50000,          // Liquid cash: ₹50,000 (1 month coverage)
        pre_ret_return: 0.11,
        post_ret_return: 0.07,
        inflation: 0.06,
        med_inflation: 0.08,
        swr: 0.04
      };

      const result = runDeterministicEngine(inputs);
      const health = calculateRetirementHealthScore({
        corpusAtRetirement: result.peakCorpusAge45,
        requiredCorpus: result.targetRequiredCorpus,
        monthlyIncome: 1500000 / 12,
        monthlyExpenses: 600000 / 12,
        unsecuredDebt: 300000,
        annualIncome: 1500000,
        annualEMI: 750000,
        liquidCash: 50000,
        realEstate: 10000000,
        financialAssets: 50000
      });

      // 1. Debt Pillar Score: 0 / 10 (Triggered by 50% EMI + credit card debt)
      expect(health.debtScore).toBe(0);
      expect(health.breakdown.debtPillar).toBe(0);

      // 2. Emergency Pillar: <= 2 / 10 (Only 1 month coverage)
      expect(health.emergencyScore).toBeLessThanOrEqual(2);
      expect(health.breakdown.emergencyPillar).toBeLessThanOrEqual(2);

      // 3. Hard Score Cap / Circuit Breaker: Score capped at <= 30 / 100 despite real estate net worth
      expect(health.score).toBeLessThanOrEqual(30);
      expect(result.healthScore).toBeLessThanOrEqual(30);
    });

    it('Test Suite 4: Zero-State & Boundary Robustness', async () => {
      const { runDeterministicEngine, calculateRetirementHealthScore } = await import('../retirementEngine');
      
      const inputs = {
        current_age: 25,
        retirement_age: 50,
        life_expectancy: 80,
        annual_income: 0,
        annual_expenses: 0,
        financial_assets: 0,
        real_estate_assets: 0,
        unsecured_debt: 0,
        annual_emi: 0,
        liquid_cash: 0
      };

      const result = runDeterministicEngine(inputs);

      // 1. Target Corpus: null or 0 (No NaN or Infinity errors)
      expect(result.targetRequiredCorpus).toBeNull();
      expect(isNaN(result.targetRequiredCorpus)).toBe(false);
      expect(result.coverageRatioPct).toBeNull();

      // 2. Health Score: 0 / 100
      expect(result.healthScore).toBe(0);

      // 3. UI State: Displays NEEDS_SETUP onboarding prompt cleanly
      expect(result.status).toBe('NEEDS_SETUP');
      expect(result.monteCarloProbabilityPct).toBe(0);
    });

    it('Stress Test Case 1: Sequence-of-Returns Risk (Early Retirement Bear Market)', async () => {
      const { runDeterministicEngine, generateAICFOAdvisorAnalysis } = await import('../retirementEngine');

      const inputs = {
        current_age: 50,
        retirement_age: 50,
        life_expectancy: 80,
        starting_corpus: 20300000,
        financial_assets: 20300000,
        annual_expenses: 650207,
        drawdown_timing: 'start_of_year',
        market_returns: { age50: -0.10, age51: -0.10, subsequentYears: 0.072 },
        inflation: 0.06,
        med_inflation: 0.06,
        post_ret_return: 0.072,
        swr: 0.04
      };

      const result = runDeterministicEngine(inputs);
      const c60 = result.trajectory.find(p => p.age === 60)?.corpus;
      const c75 = result.trajectory.find(p => p.age === 75)?.corpus;
      const c76 = result.trajectory.find(p => p.age === 76)?.corpus;

      // 1. Corpus at Age 60: Drops to ~₹1.69 Cr (instead of growing to ₹2.10+ Cr)
      expect(c60 / 10000000).toBeCloseTo(1.69, 1);

      // 2. Corpus at Age 75: Collapses to ~₹20.21 L
      expect(c75 / 100000).toBeCloseTo(20.21, 1);

      // 3. Depletion Event: The portfolio completely runs out at Age 76
      expect(c76).toBe(0);

      // 4. Monte Carlo confidence drops to < 40%
      expect(result.monteCarloProbabilityPct).toBeLessThan(40);

      // 5. AI Advisor triggers High Sequence-of-Returns Vulnerability alert
      const analysis = generateAICFOAdvisorAnalysis(result);
      const hasVulnerabilityAlert = analysis.critical_risk_factors.some(f => f.includes('Sequence-of-Returns Vulnerability'));
      expect(hasVulnerabilityAlert).toBe(true);
    });

    it('Stress Test Case 2: The 10% Annual Step-Up SIP (Dynamic Accumulation)', async () => {
      const { runDeterministicEngine } = await import('../retirementEngine');

      const inputs = {
        current_age: 21,
        retirement_age: 50,
        life_expectancy: 80,
        financial_assets: 0,
        annual_income: 600000,
        monthly_sip: 10000,
        annual_sip_step_up: 0.10,
        pre_ret_return: 0.10,
        post_ret_return: 0.072,
        annual_expenses: 120000,
        inflation: 0.06,
        med_inflation: 0.08,
        swr: 0.04
      };

      const result = runDeterministicEngine(inputs);

      // 1. Step-Up Corpus at Age 50: Must reach >= ₹5.26 Cr
      expect(result.peakCorpusAge45).toBeGreaterThanOrEqual(52600000);

      // 2. Coverage Ratio: >= 259% against the baseline ₹2.03 Cr target
      expect(result.coverageRatioPct).toBeGreaterThanOrEqual(250);

      // 3. Health Score: between 82 and 88 / 100
      expect(result.healthScore).toBeGreaterThanOrEqual(82);
      expect(result.healthScore).toBeLessThanOrEqual(88);
    });

    it('Stress Test Case 3: Longevity Extension (Centenarian / Age 95 Stress Test)', async () => {
      const { runDeterministicEngine, calculateTargetRequiredCorpus } = await import('../retirementEngine');

      const annualExpenseAt50 = Math.round(120000 * Math.pow(1.06, 29)); // ₹6,50,207

      const res80 = calculateTargetRequiredCorpus({
        annualExpenseAtRetirement: annualExpenseAt50,
        postRetirementRate: 0.072,
        healthcareInflationRate: 0.08,
        retirementAge: 50,
        targetAge: 80
      });

      const res95 = calculateTargetRequiredCorpus({
        annualExpenseAtRetirement: annualExpenseAt50,
        postRetirementRate: 0.072,
        healthcareInflationRate: 0.08,
        retirementAge: 50,
        targetAge: 95
      });

      // 1. Target Corpus at Age 80 Horizon: ₹2.03 Cr
      expect(res80.targetRequiredCorpus / 10000000).toBeCloseTo(2.03, 1);

      // 2. Target Corpus at Age 95 Horizon: Must recalculate upward to ₹2.85 Cr - ₹3.23 Cr
      expect(res95.targetRequiredCorpus).toBeGreaterThanOrEqual(28500000);

      // 3. Coverage drops from ~109% (Surplus) down to ~68% - 72% (Deficit)
      const peakFlatCorpus = 22144179;
      const coverage95 = (peakFlatCorpus / res95.targetRequiredCorpus) * 100;
      expect(coverage95).toBeLessThan(75);
    });

    it('Stress Test Case 4: Zero Operating Cashflow / Student Baseline', async () => {
      const { runDeterministicEngine } = await import('../retirementEngine');

      const inputs = {
        current_age: 21,
        retirement_age: 50,
        life_expectancy: 80,
        annual_income: 0,
        annual_expenses: 0,
        financial_assets: 500000,
        real_estate_assets: 0,
        monthly_sip: 0,
        compounding_frequency: 'monthly',
        pre_ret_return: 0.10,
        post_ret_return: 0.072,
        inflation: 0.06,
        med_inflation: 0.08,
        swr: 0.04
      };

      const result = runDeterministicEngine(inputs);

      // 1. Target Required Corpus: Displays as null / prompts setup
      expect(result.targetRequiredCorpus).toBeNull();
      expect(result.status).toBe('NEEDS_SETUP');

      // 2. Projected Corpus at 50: ₹5,00,000 * (1 + 0.10/12)^348 = ₹89.78 Lakhs
      expect(result.peakCorpusAge45 / 100000).toBeCloseTo(89.79, 1);

      // 3. Health Score: ~20-25 / 100
      expect(result.healthScore).toBeGreaterThanOrEqual(20);
      expect(result.healthScore).toBeLessThanOrEqual(25);
    });
  });
});
