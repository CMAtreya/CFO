import { describe, test, expect } from 'vitest';
import { fvCompoundPeriodic, fvCompoundMonthly, sipFutureValue, cagr } from '../financeEngines';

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

  test('cagr simple', () => {
    const r = cagr(100, 200, 3);
    // ~26% per year
    expect(r).toBeGreaterThan(0.25);
  });
});
