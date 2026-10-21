import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import ReactDOMServer from 'react-dom/server';
import { DB } from '../../utils/db';
import FinancialHealthScore from '../FinancialHealthScore';
import RetirementFreedomGraph from '../RetirementFreedomGraph';
import {
  calculateTargetRequiredCorpus,
  projectPortfolioYearByYear,
  calculateSafeWithdrawalIncome
} from '../../utils/retirementEngine';

describe('RetirementFreedomGraph & FinScore Retirement Integration', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
    // Seed standard test dataset
    DB.set('owners', [
      { id: 'o1', name: 'Primary Owner', is_primary: true, dob: '1990-01-01' }
    ]);
    DB.set('savings', [{ id: 's1', balance: 500000, bankName: 'HDFC' }]);
    DB.set('fd', [{ id: 'fd1', principal: 1000000, bankName: 'SBI', interestRate: 7.2 }]);
    DB.set('stocks', [{ id: 'st1', symbol: 'TCS', qty: 100, cmp: 3800 }]);
    DB.set('mf', [{ id: 'mf1', schemeName: 'HDFC Flexi Cap Fund', marketValue: 2500000, category: 'Flexi Cap' }]);
    DB.set('retirals', [{ id: 'r1', type: 'EPF', currentAmount: 1500000 }]);
    DB.set('property', [{ id: 'p1', name: 'Apartment', marketValue: 7500000 }]);
    DB.set('loans', []);
    DB.setObj('income_sources', [{ id: 'inc1', name: 'Salary', amount: 200000, frequency: 'monthly' }]);
    DB.setObj('expense_categories', [{ id: 'exp1', name: 'Living', amount: 80000, frequency: 'monthly' }]);
    DB.setObj('retirement_assumptions', {
      currentAge: 35,
      retirementAge: 58,
      targetAge: 95,
      preRetirementRate: 0.11,
      postRetirementRate: 0.07,
      inflationRate: 0.06,
      healthcareInflationRate: 0.08,
      safeWithdrawalRate: 0.04
    });
  });

  const mockAggregates = {
    grossAssets: 13380000,
    totalLiabilities: 0,
    netWorth: 13380000,
    liquidAssets: 1500000,
    investableAssets: 5880000,
    annualIncome: 2400000,
    annualExpenses: 960000,
    runwayMonths: 18.75,
    freedomMultiple: 6.125
  };

  const mockRawDataset = {
    savings: DB.get('savings'),
    fd: DB.get('fd'),
    stocks: DB.get('stocks'),
    mf: DB.get('mf'),
    retirals: DB.get('retirals'),
    bonds: [],
    property: DB.get('property'),
    loans: [],
    commodities: [],
    pms: [],
    insurance: [],
    incomeSources: DB.getObj('income_sources'),
    expenseCategories: DB.getObj('expense_categories'),
    retirementAssumptions: DB.getObj('retirement_assumptions'),
    owners: DB.get('owners')
  };

  it('renders RetirementFreedomGraph in full cockpit variant without errors', () => {
    const html = ReactDOMServer.renderToString(
      <RetirementFreedomGraph
        rawDataset={mockRawDataset}
        aggregates={mockAggregates}
        variant="cockpit"
      />
    );
    expect(html).toBeTruthy();
    expect(html).toContain('Retirement &amp; FIRE Freedom Trajectory');
    expect(html).toContain('Investable Now');
    expect(html).toContain('Peak at Age');
    expect(html).toContain('Target Required');
    expect(html).toContain('4% SWR Income');
    expect(html).toContain('Monte Carlo Prob');
    expect(html).toContain('Actuarial Levers');
  });

  it('renders RetirementFreedomGraph in overview variant with key horizon badges', () => {
    const html = ReactDOMServer.renderToString(
      <RetirementFreedomGraph
        rawDataset={mockRawDataset}
        aggregates={mockAggregates}
        variant="overview"
      />
    );
    expect(html).toBeTruthy();
    expect(html).toContain('Retirement &amp; FIRE Freedom Trajectory');
    expect(html).toContain('Target Required');
    expect(html).toContain('4% SWR Income');
    expect(html).toContain('Age');
  });

  it('renders RetirementFreedomGraph in modal variant for Pillar 4 audit', () => {
    const html = ReactDOMServer.renderToString(
      <RetirementFreedomGraph
        rawDataset={mockRawDataset}
        aggregates={mockAggregates}
        variant="modal"
      />
    );
    expect(html).toBeTruthy();
    expect(html).toContain('Retirement &amp; FIRE Freedom Trajectory');
    expect(html).toContain('Projected Wealth Curve');
  });

  it('accurately calculates actuarial growing annuity target required corpus according to standard values', () => {
    const res = calculateTargetRequiredCorpus({
      annualExpenseAtRetirement: 3000000,
      postRetirementRate: 0.07,
      healthcareInflationRate: 0.08,
      retirementAge: 58,
      targetAge: 95,
      safeWithdrawalRate: 0.04
    });

    expect(res.status).toBe('ok');
    expect(res.n).toBe(37); // 95 - 58 = 37 years in retirement
    expect(res.growingAnnuityFactor).toBeGreaterThan(30);
    expect(res.targetRequiredCorpus).toBeGreaterThan(90000000);
  });

  it('accurately calculates 4% SWR safe annual passive income', () => {
    const swrResult = calculateSafeWithdrawalIncome(50000000, 0.04);
    expect(swrResult.annualIncome).toBe(2000000);
    expect(swrResult.monthlyIncome).toBe(Math.round(2000000 / 12));
  });

  it('renders FinancialHealthScore with Retirement navigation button and overview trajectory toggle', () => {
    const html = ReactDOMServer.renderToString(
      <FinancialHealthScore owners={DB.get('owners')} compact={false} />
    );
    expect(html).toBeTruthy();
    expect(html).toContain('Financial Health Intelligence');
    expect(html).toContain('Retirement &amp; FIRE Freedom');
    expect(html).toContain('Retirement Trajectory');
  });

  it('renders life event markers and special toggles (Nominal, Real, Both, Stacked Buckets)', () => {
    const datasetWithEvents = {
      ...mockRawDataset,
      lifeEvents: [
        { id: 'le1', name: "Child's Higher Education", amount: 2500000, age: 45 }
      ]
    };

    const html = ReactDOMServer.renderToString(
      <RetirementFreedomGraph
        rawDataset={datasetWithEvents}
        aggregates={mockAggregates}
        variant="cockpit"
      />
    );
    expect(html).toContain('Real Value (Purchasing Power)');
    expect(html).toContain('Stacked Buckets');
    expect(html).toContain('Trajectory');
    expect(html).toContain('Age 45');
  });

  it('accurately discounts nominal wealth to real purchasing power based on standard inflation', () => {
    const trajectory = projectPortfolioYearByYear({
      buckets: { equity: 5000000, debt: 5000000 },
      annualContributionToday: 500000,
      annualExpenseToday: 1000000,
      inflationRate: 0.06,
      healthcareInflationRate: 0.08,
      currentAge: 35,
      retirementAge: 58,
      targetAge: 95,
      preRetirementRate: 0.11,
      postRetirementRate: 0.07
    });

    expect(trajectory.length).toBe(95 - 35 + 1);
    const startPoint = trajectory[0];
    const retPoint = trajectory.find(p => p.age === 58);
    expect(startPoint.corpus).toBe(10000000);
    expect(retPoint.corpus).toBeGreaterThan(startPoint.corpus);

    // Verify inflation deflator at retirement (23 years at 6% inflation)
    const years = 58 - 35;
    const deflator = Math.pow(1 + 0.06, years);
    expect(deflator).toBeGreaterThan(3.5); // (1.06)^23 ≈ 3.819
    const realCorpus = Math.round(retPoint.corpus / deflator);
    expect(realCorpus).toBeLessThan(retPoint.corpus);
    expect(realCorpus).toBeGreaterThan(0);
  });
});
