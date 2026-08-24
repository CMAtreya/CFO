import { describe, test, expect } from 'vitest';
import { 
  fvCompoundPeriodic, 
  fvCompoundMonthly, 
  sipFutureValue, 
  cagr,
  calculateTotalAssets,
  calculateTotalLiabilities,
  calculateTotalNetWorth,
  getFamilyIncome
} from '../financeEngines';

describe('financeEngines', () => {
  test('fvCompoundPeriodic annual', () => {
    const fv = fvCompoundPeriodic(1000, 10, 1, 1);
    expect(Math.round(fv)).toBe(1100);
  });

  test('fvCompoundMonthly with contributions', () => {
    const fv = fvCompoundMonthly(0, 12, 1, 100);
    // monthly contribution of 100 at 12% should grow to >1200
    expect(fv).toBeGreaterThan(1200);
  });

  test('sipFutureValue step-up increases value', () => {
    const base = sipFutureValue(1000, 8, 5, 0);
    const stepped = sipFutureValue(1000, 8, 5, 5);
    expect(stepped).toBeGreaterThan(base);
  });

  test('calculateTotalNetWorth and calculateTotalAssets produce consistent aggregates', () => {
    const mockDb = {
      savings: [{ balance: 100000 }],
      fd: [{ principal: 200000 }],
      stocks: [{ qty: 10, cmp: 5000 }],
      mf: [{ marketValue: 150000 }],
      retirals: [{ currentAmount: 300000 }],
      bonds: [{ valueAtMarket: 50000 }],
      commodities: [{ amount: 100000 }],
      pms: [{ currentAmount: 200000 }],
      property: [{ marketValue: 5000000 }],
      loans: [{ outstanding: 1500000 }]
    };
    const dbGetter = (table) => mockDb[table] || [];

    const totalAssets = calculateTotalAssets(dbGetter);
    const totalLiabilities = calculateTotalLiabilities(dbGetter);
    const netWorth = calculateTotalNetWorth(dbGetter);

    expect(totalAssets).toBe(6150000);
    expect(totalLiabilities).toBe(1500000);
    expect(netWorth).toBe(4650000);
  });

  test('getFamilyIncome returns calculated sum from income_sources or fallback', () => {
    const mockDbWithIncome = {
      income_sources: [
        { amount: 100000, frequency: 'Monthly' },
        { amount: 240000, frequency: 'Annual' } // 20k/mo
      ]
    };
    expect(getFamilyIncome((t) => mockDbWithIncome[t] || [])).toBe(120000);

    const mockDbEmpty = {};
    expect(getFamilyIncome((t) => mockDbEmpty[t] || [])).toBe(150000);
  });
});
