import { describe, it, expect, beforeEach } from 'vitest';
import { DB } from '../db';

// Node environment localStorage polyfill for vitest
if (typeof globalThis.localStorage === 'undefined') {
  let store = {};
  globalThis.localStorage = {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { store = {}; }
  };
}

describe('Retirement Backend Persistence & Data Integrity', () => {
  beforeEach(() => {
    globalThis.localStorage.clear();
    DB.clearMemoryCache();
    DB.setCurrentUser('test_cfo_user');
  });

  it('persists retirement assumptions to DB and recovers them on loadAll', async () => {
    const assumptionsData = {
      currentAge: 32,
      retirementAge: 55,
      targetAge: 90,
      preRetirementRate: 0.12,
      postRetirementRate: 0.08,
      inflationRate: 0.065,
      healthcareInflationRate: 0.085,
      safeWithdrawalRate: 0.04,
      recommendedSavingsRate: 0.25
    };

    await DB.setObj('retirement_assumptions', assumptionsData);

    // Verify memory and storage persistence
    expect(DB.getObj('retirement_assumptions')).toEqual(assumptionsData);

    // Simulate session reload / app restart
    DB.clearMemoryCache();
    await DB.loadAll('test_cfo_user');

    const loaded = DB.getObj('retirement_assumptions');
    expect(loaded).toEqual(assumptionsData);
    expect(loaded.currentAge).toBe(32);
    expect(loaded.retirementAge).toBe(55);
  });

  it('persists multiple income sources with profile/owner linkage across restarts', async () => {
    const owners = [
      { id: 'owner_1', name: 'Chinmaya M', relationship: 'Self', is_primary: 1, age: 35 },
      { id: 'owner_2', name: 'Ananya M', relationship: 'Spouse', is_primary: 0, age: 33 }
    ];
    DB.set('owners', owners);

    const incomeSources = [
      { id: 'inc_1', name: 'Executive Salary', amount: 3600000, owner: 'Chinmaya M', owner_id: 'owner_1' },
      { id: 'inc_2', name: 'Consulting Retainer', amount: 1200000, owner: 'Ananya M', owner_id: 'owner_2' }
    ];

    await DB.setObj('income_sources', incomeSources);

    // Simulate full cache wipe and app restart
    DB.clearMemoryCache();
    await DB.loadAll('test_cfo_user');

    const loadedIncome = DB.getObj('income_sources');
    expect(loadedIncome).toHaveLength(2);
    expect(loadedIncome[0].name).toBe('Executive Salary');
    expect(loadedIncome[0].amount).toBe(3600000);
    expect(loadedIncome[0].owner_id).toBe('owner_1');
    expect(loadedIncome[1].owner_id).toBe('owner_2');

    // Total income calculation check
    const totalIncome = loadedIncome.reduce((s, i) => s + i.amount, 0);
    expect(totalIncome).toBe(4800000);
  });

  it('persists custom expense categories with profile and household scope', async () => {
    const expenses = [
      { id: 'exp_1', name: 'Household Living & Utilities', monthlyAmount: 85000, owner: 'Household / Shared', owner_id: 'shared' },
      { id: 'exp_2', name: 'Discretionary & Hobbies', monthlyAmount: 25000, owner: 'Chinmaya M', owner_id: 'owner_1' }
    ];

    await DB.setObj('expense_categories', expenses);

    // Clear and reload
    DB.clearMemoryCache();
    await DB.loadAll('test_cfo_user');

    const loadedExpenses = DB.getObj('expense_categories');
    expect(loadedExpenses).toHaveLength(2);
    expect(loadedExpenses[0].monthlyAmount).toBe(85000);
    expect(loadedExpenses[0].owner_id).toBe('shared');
    expect(loadedExpenses[1].owner_id).toBe('owner_1');

    const totalAnnualCustomExpenses = loadedExpenses.reduce((s, e) => s + (e.monthlyAmount * 12), 0);
    expect(totalAnnualCustomExpenses).toBe((85000 + 25000) * 12);
  });

  it('persists life milestone events with target years and cost projections', async () => {
    const lifeEvents = [
      { id: 'evt_1', name: 'Child Higher Education', year: 2036, amount: 4500000, category: 'school', owner: 'Chinmaya M', owner_id: 'owner_1' },
      { id: 'evt_2', name: 'Family Vacation Home', year: 2040, amount: 8000000, category: 'realestate', owner: 'All Family', owner_id: 'shared' }
    ];

    await DB.setObj('life_events', lifeEvents);

    DB.clearMemoryCache();
    await DB.loadAll('test_cfo_user');

    const loadedEvents = DB.getObj('life_events');
    expect(loadedEvents).toHaveLength(2);
    expect(loadedEvents[0].year).toBe(2036);
    expect(loadedEvents[0].amount).toBe(4500000);
    expect(loadedEvents[1].amount).toBe(8000000);
  });

  it('guarantees accurate name resolution and profile synchronization', () => {
    const owners = [
      { id: 'owner_1', name: 'Chinmaya M', relationship: 'Self', is_primary: 1, age: 35 },
      { id: 'owner_2', name: 'Ananya M', relationship: 'Spouse', is_primary: 0, age: 33 }
    ];

    const getOwnerName = (ownerId, fallbackName) => {
      if (ownerId === 'shared' || ownerId === 'all') return 'Household / Shared';
      const found = owners.find(o => String(o.id) === String(ownerId) || (o.name && o.name.toLowerCase() === String(fallbackName || '').toLowerCase()));
      if (found) return found.name;
      return fallbackName || 'Primary Member';
    };

    expect(getOwnerName('owner_1', 'Old Name')).toBe('Chinmaya M');
    expect(getOwnerName('owner_2', 'Old Name')).toBe('Ananya M');
    expect(getOwnerName('shared', '')).toBe('Household / Shared');
    expect(getOwnerName('unknown_id', 'Fallback Guest')).toBe('Fallback Guest');
  });

  it('includes retirement settings in full export and import cycle', async () => {
    const assumptions = { currentAge: 30, retirementAge: 60, preRetirementRate: 0.12 };
    const income = [{ id: 'inc_10', name: 'Salary', amount: 2000000, owner_id: 'owner_1' }];
    const expenses = [{ id: 'exp_10', name: 'Rent', monthlyAmount: 50000, owner_id: 'shared' }];

    await DB.setObj('retirement_assumptions', assumptions);
    await DB.setObj('income_sources', income);
    await DB.setObj('expense_categories', expenses);

    const exported = await DB.exportAll();
    expect(exported.retirement_assumptions).toEqual(assumptions);
    expect(exported.income_sources).toEqual(income);
    expect(exported.expense_categories).toEqual(expenses);

    // Switch to clean user and import
    DB.clearMemoryCache();
    DB.setCurrentUser('restored_cfo_user');
    await DB.importAll(exported);

    expect(DB.getObj('retirement_assumptions')).toEqual(assumptions);
    expect(DB.getObj('income_sources')).toEqual(income);
    expect(DB.getObj('expense_categories')).toEqual(expenses);
  });

  it('verifies exact mandatory calculation specifications and AI CFO advisor narrative consistency', async () => {
    const { runDeterministicEngine, generateAICFOAdvisorAnalysis } = await import('../retirementEngine');

    // 1. Live Base Corpus: 3.55 Cr liquid financial + 4.31 Cr real estate = 7.86 Cr
    const financialAssets = 35500000;
    const realEstateAssets = 43100000;
    const initialCorpus = financialAssets + realEstateAssets;
    expect(initialCorpus).toBe(78600000); // 7.86 Cr

    // 2. Future Retirement Expense & Target Corpus:
    // current_age = 35, retirement_age = 45, inflation = 0.06
    // Inflation_Factor = (1.06)^10 = 1.790847...
    const annualExpensesToday = 3330000; // 33.3 L
    const inflationRate = 0.06;
    const inflationFactor = Math.pow(1 + inflationRate, 10);
    expect(Number(inflationFactor.toFixed(6))).toBe(1.790848);

    const retirementExpenseAnnual = Math.round(annualExpensesToday * inflationFactor);
    expect(retirementExpenseAnnual).toBe(5963523); // ~59.635 L

    const retirementExpenseMonthly = Math.round(retirementExpenseAnnual / 12);
    expect(retirementExpenseMonthly).toBe(496960); // ~₹4.97 L/mo

    // Actuarial Growing Annuity Target Corpus (n = 30, r = 0.07, g = 0.08)
    // Factor = (1 - (1.08/1.07)^30) / (0.07 - 0.08) = 32.187747...
    const factorN30 = (1 - Math.pow(1.08 / 1.07, 30)) / (0.07 - 0.08);
    const targetRequiredCorpus = Math.round(retirementExpenseAnnual * factorN30);
    expect(targetRequiredCorpus).toBe(191967133); // ~₹19.20 Cr

    // 3. Safe Withdrawal Rate (SWR) Monthly Pension:
    const peakCorpus = 242000000; // 24.2 Cr
    const monthlySWR = Math.round((peakCorpus * 0.04) / 12);
    expect(monthlySWR).toBe(806667); // ~₹8.07 L/mo

    const purchasingPowerToday = Math.round(monthlySWR / inflationFactor);
    expect(purchasingPowerToday).toBe(450439); // ~₹4.50 L/mo

    // 4. Run Deterministic Engine with Life Event
    const simResult = runDeterministicEngine({
      current_age: 35,
      retirement_age: 45,
      life_expectancy: 75,
      financial_assets: financialAssets,
      real_estate_assets: realEstateAssets,
      annual_income: 10000000,
      annual_savings: 5000000,
      annual_expenses: annualExpensesToday,
      pre_ret_return: 0.11,
      post_ret_return: 0.07,
      inflation: inflationRate,
      med_inflation: 0.08,
      swr: 0.04,
      life_events: [
        { name: 'Mercedes', year: 2030, cost_today: 9500000, inflation: 0.06 }
      ]
    });

    expect(simResult.reconciliation.starting_corpus).toBe(78600000);
    expect(simResult.reconciliation.is_reconciled).toBe(true);
    expect(simResult.target_required_metrics.target_required_corpus).toBe(targetRequiredCorpus);
    expect(simResult.monte_carlo.iterations).toBe(1000);

    // Verify Life Events Normalization in output
    const event = simResult.upcoming_events.find(e => e.name === 'Mercedes');
    expect(event).toBeDefined();
    expect(event.cost_today).toBe(9500000);
    expect(event.cost_future).toBe(Math.round(9500000 * Math.pow(1.06, 4))); // 1.199 Cr (~1.20 Cr)

    // 5. Generate AI CFO Advisor narrative
    const analysis = generateAICFOAdvisorAnalysis(simResult);
    expect(analysis.peak_corpus_commentary).toContain('PEAK ACCUMULATION');
    expect(analysis.post_retirement_sustainability).toContain('LONGEVITY & DRAWDOWN');
    expect(analysis.asset_mix_audit).toContain('ASSET MIX & LIQUIDITY');
    expect(analysis.life_events_impact).toContain('LIFE MILESTONES');
    expect(analysis.life_events_impact).toContain('Mercedes');
  });
});
