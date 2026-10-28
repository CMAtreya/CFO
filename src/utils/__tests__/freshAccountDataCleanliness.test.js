import { describe, it, expect, beforeEach } from 'vitest';
import { DB } from '../db';
import { calculatePortfolioCAGR, calculatePortfolioXIRR } from '../cagrCalculator';

// Node environment localStorage & sessionStorage polyfills for vitest
if (typeof globalThis.localStorage === 'undefined') {
  let store = {};
  globalThis.localStorage = {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { store = {}; }
  };
}

if (typeof globalThis.sessionStorage === 'undefined') {
  let sessionStore = {};
  globalThis.sessionStorage = {
    getItem: (k) => sessionStore[k] ?? null,
    setItem: (k, v) => { sessionStore[k] = String(v); },
    removeItem: (k) => { delete sessionStore[k]; },
    clear: () => { sessionStore = {}; }
  };
}

describe('Fresh Account & Stocks Clean Data Integrity Audit', () => {
  beforeEach(() => {
    globalThis.localStorage.clear();
    globalThis.sessionStorage.clear();
    DB.clearMemoryCache();
  });

  it('1. Initializes brand new user with 100% clean asset tables and 0 holdings', async () => {
    const newUser = 'vikram_sharma';
    DB.setCurrentUser(newUser);
    await DB.loadAll(newUser);

    // All portfolio asset tables must be empty
    expect(DB.get('stocks')).toEqual([]);
    expect(DB.get('savings')).toEqual([]);
    expect(DB.get('fd')).toEqual([]);
    expect(DB.get('mf')).toEqual([]);
    expect(DB.get('loans')).toEqual([]);
    expect(DB.get('property')).toEqual([]);
    expect(DB.get('bonds')).toEqual([]);
    expect(DB.get('commodities')).toEqual([]);
    expect(DB.get('pms')).toEqual([]);
    expect(DB.get('insurance')).toEqual([]);
    expect(DB.get('snapshots')).toEqual([]);
  });

  it('2. Brand new user has strictly 1 primary owner matching registered username (NOT 5 sample members)', async () => {
    const newUser = 'vikram_sharma';
    DB.setCurrentUser(newUser);
    await DB.loadAll(newUser);

    const owners = DB.get('owners');
    expect(Array.isArray(owners)).toBe(true);
    expect(owners.length).toBe(1);
    expect(owners[0].name).toBe('vikram_sharma');
    expect(owners[0].relationship).toBe('Self');
    expect(owners[0].is_primary).toBe(1);

    // Verify sample family members are not present
    const ownerNames = owners.map(o => o.name.toLowerCase());
    expect(ownerNames).not.toContain('chinmaya atreya');
    expect(ownerNames).not.toContain('sunita atreya');
    expect(ownerNames).not.toContain('aarav atreya');
    expect(ownerNames).not.toContain('anita atreya');
    expect(ownerNames).not.toContain('atreya family huf');
  });

  it('3. Family office profile dynamically derives from new username instead of static template', async () => {
    const newUser = 'rohit_patel';
    DB.setCurrentUser(newUser);
    await DB.loadAll(newUser);

    const profile = DB.get('family_office_profile');
    expect(Array.isArray(profile)).toBe(true);
    expect(profile.length).toBe(1);
    expect(profile[0].officeName).toBe('rohit_patel Family Office');
  });

  it('4. Stocks calculations with 0 holdings correctly evaluate to 0 with no NaN or static bias', () => {
    const emptyStocks = [];
    const invested = emptyStocks.reduce((sum, item) => sum + Number(item.qty || 0) * Number(item.avgCost || 0), 0);
    const current = emptyStocks.reduce((sum, item) => sum + Number(item.qty || 0) * Number(item.cmp || item.avgCost || 0), 0);
    const pnl = current - invested;
    const pnlPct = invested > 0 ? (pnl / invested) * 100 : 0;

    expect(invested).toBe(0);
    expect(current).toBe(0);
    expect(pnl).toBe(0);
    expect(pnlPct).toBe(0);

    const cagrResult = calculatePortfolioCAGR(emptyStocks);
    expect(cagrResult.portfolioCagr).toBeNull();
    expect(cagrResult.totalHoldings).toBe(0);

    const xirrResult = calculatePortfolioXIRR(emptyStocks);
    expect(xirrResult).toBeNull();
  });

  it('5. Adding stock positions updates holdings dynamically and isolates per user', async () => {
    const userA = 'investor_alpha';
    DB.setCurrentUser(userA);
    await DB.loadAll(userA);

    const stockA = [
      {
        id: 'stk_1',
        symbol: 'RELIANCE',
        companyName: 'Reliance Industries Ltd',
        qty: 10,
        avgCost: 2400,
        cmp: 2600,
        purchaseDate: '2024-01-15'
      }
    ];

    await DB.set('stocks', stockA);
    expect(DB.get('stocks').length).toBe(1);
    expect(DB.get('stocks')[0].symbol).toBe('RELIANCE');

    // Switch to another fresh user
    const userB = 'investor_beta';
    DB.setCurrentUser(userB);
    await DB.loadAll(userB);

    // userB must have clean empty stocks
    expect(DB.get('stocks')).toEqual([]);
    expect(DB.get('owners').length).toBe(1);
    expect(DB.get('owners')[0].name).toBe('investor_beta');
  });

  it('6. Brand new user FinScore data is 100% clean with zero static/hardcoded income or expense fallbacks', async () => {
    const freshUser = 'priya_nair';
    DB.setCurrentUser(freshUser);
    await DB.loadAll(freshUser);

    const { calculateComprehensiveFinScore } = await import('../finscoreEngine.js');

    const dataset = {
      savings: DB.get('savings') || [],
      fd: DB.get('fd') || [],
      stocks: DB.get('stocks') || [],
      mf: DB.get('mf') || [],
      retirals: DB.get('retirals') || [],
      bonds: DB.get('bonds') || [],
      property: DB.get('property') || [],
      loans: DB.get('loans') || [],
      commodities: DB.get('commodities') || [],
      pms: DB.get('pms') || [],
      insurance: DB.get('insurance') || [],
      incomeSources: DB.getObj('income_sources', []) || DB.get('income_sources') || [],
      expenseCategories: DB.getObj('expense_categories', []) || DB.get('expense_categories') || [],
      retirementAssumptions: DB.getObj('retirement_assumptions', null) || {},
      owners: DB.get('owners') || []
    };

    const finScore = calculateComprehensiveFinScore(dataset);

    // Composite score must be 0
    expect(finScore.totalScore).toBe(0);

    // Aggregates must NOT contain fake ₹18.5L income or ₹16.9L burn
    expect(finScore.aggregates.grossAssets).toBe(0);
    expect(finScore.aggregates.totalLiabilities).toBe(0);
    expect(finScore.aggregates.netWorth).toBe(0);
    expect(finScore.aggregates.annualIncome).toBe(0);
    expect(finScore.aggregates.annualExpenses).toBe(0);
    expect(finScore.aggregates.monthlyExpenses).toBe(0);
    expect(finScore.aggregates.runwayMonths).toBe(0);
    expect(finScore.aggregates.freedomMultiple).toBe(0);

    // Recommendations should guide user to add assets, not show fake SIP of ₹25k
    const recDetails = finScore.recommendations.map(r => r.detail).join(' ');
    expect(recDetails).not.toContain('25,000/month');
    expect(recDetails).not.toContain('3.2 years');
    expect(finScore.recommendations.some(r => r.id === 'rec_add_liquid')).toBe(true);
  });
});
