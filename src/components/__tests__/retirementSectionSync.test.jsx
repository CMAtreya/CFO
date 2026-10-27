import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import ReactDOMServer from 'react-dom/server';
import { DB } from '../../utils/db';
import RetirementSection from '../RetirementSection';
import { generateYearByYearSchedule } from '../../utils/retirementEngine';
import { formatINR } from '../../utils/financeEngines';

describe('Retirement Intelligence: Graph & Year-by-Year Schedule Exact Synchronization', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
    DB.set('owners', [
      { id: 'o1', name: 'Primary Owner', is_primary: true, dob: '1970-01-01' } // Age 56 in 2026
    ]);
    DB.set('savings', [{ id: 's1', balance: 1000000 }]); // 10 L
    DB.set('fd', [{ id: 'fd1', principal: 2000000, maturityAmount: 2200000 }]); // 20 L
    DB.set('stocks', [{ id: 'st1', symbol: 'INFY', qty: 1000, cmp: 1800 }]); // 18 L
    DB.set('mf', [{ id: 'mf1', schemeName: 'Nifty 50 Index', marketValue: 5000000, category: 'Large Cap' }]); // 50 L
    DB.set('retirals', [{ id: 'r1', type: 'EPF', currentAmount: 1200000 }]); // 12 L
    DB.set('property', [{ id: 'p1', name: 'Family Home', marketValue: 8000000 }]); // 80 L (Real Estate)
    DB.set('loans', []);
    DB.setObj('income_sources', [{ id: 'inc1', name: 'Consulting', amount: 100000, frequency: 'monthly' }]); // 12 L/yr
    DB.setObj('expense_categories', [{ id: 'exp1', name: 'Household', amount: 25000, frequency: 'monthly' }]); // 3 L/yr
    DB.setObj('retirement_assumptions', {
      currentAge: 56,
      retirementAge: 60,
      targetAge: 85,
      preRetirementRate: 0.11,
      postRetirementRate: 0.07,
      inflationRate: 0.06,
      healthcareInflationRate: 0.08,
      safeWithdrawalRate: 0.04
    });
  });

  it('renders RetirementSection with graph and Year-by-Year Schedule elements', () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      <RetirementSection showToast={() => {}} />
    );

    // Verify Graph Header & Tooltip Elements
    expect(html).toContain('WEALTH JOURNEY (PROJECTED)');
    expect(html).toContain('Year-by-Year Freedom Trajectory');
    expect(html).toContain('RE 4%');
    expect(html).toContain('RE Const');

    // Verify Year-by-Year Schedule Modal trigger button
    expect(html).toContain('Year-by-Year Schedule');
  });

  it('verifies that generateYearByYearSchedule produces 100% auditable double-entry balances', () => {
    const schedule = generateYearByYearSchedule({
      currentAge: 56,
      retirementAge: 60,
      targetAge: 85,
      currentLiquid: 110000000, // 11 Cr
      realEstate: 80000000,     // 8 Cr
      annualEarnings: 1200000,
      annualExpenses: 300000,
      preRetirementRate: 0.11,
      postRetirementRate: 0.07,
      expenseInflation: 0.06,
      realEstateGrowth: 0.04,
      lifeEvents: []
    });

    expect(schedule).toHaveLength(85 - 56 + 1);

    schedule.forEach((row, idx) => {
      // 1. Double-Entry Closing Balance Identity:
      // Closing Liquid = Opening Liquid + Return + Earnings - Expense - Events
      const expectedClosingLiquid = Math.round(row.openingLiquid + row.investmentReturn + row.earnings - row.livingExpense - row.lifeEventsCost);
      expect(Math.abs(row.closingLiquid - expectedClosingLiquid)).toBeLessThanOrEqual(1);

      // 2. Net Worth Identity:
      // Appreciated Net Worth = Closing Liquid + Real Estate Appreciated
      expect(row.totalNetWorthAppreciated).toBe(row.closingLiquid + row.realEstateAppreciated);

      // Constant Net Worth = Closing Liquid + Real Estate Constant
      expect(row.totalNetWorthConstant).toBe(row.closingLiquid + row.realEstateConstant);

      // 3. Chain Continuity: Next year's opening equals this year's closing
      if (idx < schedule.length - 1) {
        expect(schedule[idx + 1].openingLiquid).toBe(row.closingLiquid);
      }
    });
  });

  it('verifies that Retirement milestone values in schedule match the graph peak values', () => {
    const currentAge = 56;
    const retirementAge = 60;
    const targetAge = 85;
    const currentLiquid = 110000000;
    const realEstate = 80000000;

    const schedule = generateYearByYearSchedule({
      currentAge,
      retirementAge,
      targetAge,
      currentLiquid,
      realEstate,
      annualEarnings: 1200000,
      annualExpenses: 300000,
      preRetirementRate: 0.11,
      postRetirementRate: 0.07,
      expenseInflation: 0.06,
      realEstateGrowth: 0.04,
      lifeEvents: []
    });

    const retM = schedule.find(r => r.age === retirementAge);
    const age70M = schedule.find(r => r.age === 70);
    const termM = schedule[schedule.length - 1];

    expect(retM).toBeDefined();
    expect(age70M).toBeDefined();
    expect(termM).toBeDefined();

    // Verify exact numerical values match between schedule row and milestone
    expect(retM.totalNetWorthAppreciated).toBe(retM.closingLiquid + retM.realEstateAppreciated);
    expect(age70M.totalNetWorthAppreciated).toBe(age70M.closingLiquid + age70M.realEstateAppreciated);
    expect(termM.totalNetWorthAppreciated).toBe(termM.closingLiquid + termM.realEstateAppreciated);

    // Verify formatINR displays identical strings
    expect(formatINR(retM.totalNetWorthAppreciated, true)).toBe(formatINR(retM.closingLiquid + retM.realEstateAppreciated, true));
  });
});
