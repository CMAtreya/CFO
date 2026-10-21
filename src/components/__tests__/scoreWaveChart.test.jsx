import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import ReactDOMServer from 'react-dom/server';
import ScoreWaveChart from '../ScoreWaveChart';
import FinancialHealthScore from '../FinancialHealthScore';
import { calculateComprehensiveFinScore, FIN_SCORE_TIERS } from '../../utils/finscoreEngine';
import { DB } from '../../utils/db';

describe('ScoreWaveChart Component & FinScore Timeline Integration', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.clear();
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
  });

  const sampleMonthlyTimeline = [
    {
      monthIndex: 0,
      monthsAgo: 11,
      monthKey: '2025-11',
      monthLabel: 'Nov 2025',
      shortMonth: 'Nov',
      year: 2025,
      score: 74,
      tier: FIN_SCORE_TIERS.STABLE,
      netWorth: 12000000,
      runwayMonths: 16.5,
      isCurrent: false,
      hasRealSnapshot: true,
      pillarScores: { liquidity: 16, solvency: 20, savings: 15, growth: 12, protection: 11 }
    },
    {
      monthIndex: 1,
      monthsAgo: 10,
      monthKey: '2025-12',
      monthLabel: 'Dec 2025',
      shortMonth: 'Dec',
      year: 2025,
      score: 75,
      tier: FIN_SCORE_TIERS.PRIME,
      netWorth: 12150000,
      runwayMonths: 16.8,
      isCurrent: false,
      hasRealSnapshot: true,
      pillarScores: { liquidity: 16, solvency: 20, savings: 15, growth: 13, protection: 11 }
    },
    {
      monthIndex: 2,
      monthsAgo: 9,
      monthKey: '2026-01',
      monthLabel: 'Jan 2026',
      shortMonth: 'Jan',
      year: 2026,
      score: 76,
      tier: FIN_SCORE_TIERS.PRIME,
      netWorth: 12300000,
      runwayMonths: 17.0,
      isCurrent: false,
      hasRealSnapshot: true,
      pillarScores: { liquidity: 17, solvency: 20, savings: 15, growth: 13, protection: 11 }
    },
    {
      monthIndex: 3,
      monthsAgo: 8,
      monthKey: '2026-02',
      monthLabel: 'Feb 2026',
      shortMonth: 'Feb',
      year: 2026,
      score: 76,
      tier: FIN_SCORE_TIERS.PRIME,
      netWorth: 12450000,
      runwayMonths: 17.2,
      isCurrent: false,
      hasRealSnapshot: true,
      pillarScores: { liquidity: 17, solvency: 20, savings: 15, growth: 13, protection: 11 }
    },
    {
      monthIndex: 4,
      monthsAgo: 7,
      monthKey: '2026-03',
      monthLabel: 'Mar 2026',
      shortMonth: 'Mar',
      year: 2026,
      score: 78,
      tier: FIN_SCORE_TIERS.PRIME,
      netWorth: 12620000,
      runwayMonths: 17.5,
      isCurrent: false,
      hasRealSnapshot: true,
      pillarScores: { liquidity: 18, solvency: 20, savings: 15, growth: 14, protection: 11 }
    },
    {
      monthIndex: 5,
      monthsAgo: 6,
      monthKey: '2026-04',
      monthLabel: 'Apr 2026',
      shortMonth: 'Apr',
      year: 2026,
      score: 79,
      tier: FIN_SCORE_TIERS.PRIME,
      netWorth: 12800000,
      runwayMonths: 17.8,
      isCurrent: false,
      hasRealSnapshot: true,
      pillarScores: { liquidity: 18, solvency: 20, savings: 16, growth: 14, protection: 11 }
    },
    {
      monthIndex: 6,
      monthsAgo: 5,
      monthKey: '2026-05',
      monthLabel: 'May 2026',
      shortMonth: 'May',
      year: 2026,
      score: 80,
      tier: FIN_SCORE_TIERS.PRIME,
      netWorth: 12950000,
      runwayMonths: 18.0,
      isCurrent: false,
      hasRealSnapshot: true,
      pillarScores: { liquidity: 18, solvency: 20, savings: 16, growth: 15, protection: 11 }
    },
    {
      monthIndex: 7,
      monthsAgo: 4,
      monthKey: '2026-06',
      monthLabel: 'Jun 2026',
      shortMonth: 'Jun',
      year: 2026,
      score: 81,
      tier: FIN_SCORE_TIERS.PRIME,
      netWorth: 13100000,
      runwayMonths: 18.2,
      isCurrent: false,
      hasRealSnapshot: true,
      pillarScores: { liquidity: 19, solvency: 20, savings: 16, growth: 15, protection: 11 }
    },
    {
      monthIndex: 8,
      monthsAgo: 3,
      monthKey: '2026-07',
      monthLabel: 'Jul 2026',
      shortMonth: 'Jul',
      year: 2026,
      score: 82,
      tier: FIN_SCORE_TIERS.PRIME,
      netWorth: 13200000,
      runwayMonths: 18.3,
      isCurrent: false,
      hasRealSnapshot: true,
      pillarScores: { liquidity: 19, solvency: 20, savings: 16, growth: 16, protection: 11 }
    },
    {
      monthIndex: 9,
      monthsAgo: 2,
      monthKey: '2026-08',
      monthLabel: 'Aug 2026',
      shortMonth: 'Aug',
      year: 2026,
      score: 83,
      tier: FIN_SCORE_TIERS.PRIME,
      netWorth: 13280000,
      runwayMonths: 18.5,
      isCurrent: false,
      hasRealSnapshot: true,
      pillarScores: { liquidity: 19, solvency: 20, savings: 16, growth: 16, protection: 12 }
    },
    {
      monthIndex: 10,
      monthsAgo: 1,
      monthKey: '2026-09',
      monthLabel: 'Sep 2026',
      shortMonth: 'Sep',
      year: 2026,
      score: 84,
      tier: FIN_SCORE_TIERS.PRIME,
      netWorth: 13340000,
      runwayMonths: 18.6,
      isCurrent: false,
      hasRealSnapshot: true,
      pillarScores: { liquidity: 19, solvency: 20, savings: 17, growth: 16, protection: 12 }
    },
    {
      monthIndex: 11,
      monthsAgo: 0,
      monthKey: '2026-10',
      monthLabel: 'Oct 2026',
      shortMonth: 'Oct',
      year: 2026,
      score: 85,
      tier: FIN_SCORE_TIERS.PRIME,
      netWorth: 13380000,
      runwayMonths: 18.75,
      isCurrent: true,
      hasRealSnapshot: true,
      pillarScores: { liquidity: 20, solvency: 20, savings: 17, growth: 16, protection: 12 }
    }
  ];

  it('renders ScoreWaveChart with accurate wave curve and 12 monthly data nodes', () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      <ScoreWaveChart
        monthlyTimeline={sampleMonthlyTimeline}
        monthlyTrend={sampleMonthlyTimeline.map(m => m.score)}
        totalScore={85}
        yearlyGrowth={11}
        tier={FIN_SCORE_TIERS.PRIME}
        aggregates={{ netWorth: 13380000, runwayMonths: 18.75 }}
        currencySymbol="₹"
      />
    );

    // Verify SVG wave rendered
    expect(html).toContain('<svg');
    expect(html).toContain('url(#scoreWaveAreaGrad)');
    // 12 month nodes
    expect(html).toContain('Nov');
    expect(html).toContain('Oct');
    // Tier benchmarks visible
    expect(html).toContain('Fortress (90+)');
    expect(html).toContain('Prime (75+)');
    // Stats cards
    expect(html).toContain('12M Progress');
    expect(html).toContain('+11 pts');
    expect(html).toContain('12M High');
    expect(html).toContain('85');
    expect(html).toContain('12M Low');
    expect(html).toContain('74');
  });

  it('displays accurate snapshot sync status when real snapshots exist', () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      <ScoreWaveChart
        monthlyTimeline={sampleMonthlyTimeline}
        monthlyTrend={sampleMonthlyTimeline.map(m => m.score)}
        totalScore={85}
        yearlyGrowth={11}
        tier={FIN_SCORE_TIERS.PRIME}
        aggregates={{ netWorth: 13380000, runwayMonths: 18.75 }}
        currencySymbol="₹"
      />
    );

    expect(html).toContain('Synced with Historical Snapshots');
  });

  it('falls back gracefully to actuarial compounding when timeline is empty', () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      <ScoreWaveChart
        monthlyTimeline={[]}
        monthlyTrend={[70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 82]}
        totalScore={82}
        yearlyGrowth={12}
        tier={FIN_SCORE_TIERS.PRIME}
        aggregates={{ netWorth: 10000000, runwayMonths: 15 }}
        currencySymbol="₹"
      />
    );

    expect(html).toContain('<svg');
    expect(html).toContain('Actuarial Balance Sheet Compounding');
    expect(html).toContain('82 pts');
  });

  it('renders correctly inside FinancialHealthScore main view', () => {
    const result = calculateComprehensiveFinScore({
      savings: DB.get('savings'),
      fd: DB.get('fd'),
      stocks: DB.get('stocks'),
      mf: DB.get('mf'),
      retirals: DB.get('retirals'),
      bonds: [],
      property: DB.get('property'),
      gold: [],
      crypto: [],
      vehicles: [],
      loans: [],
      incomeSources: DB.get('income_sources'),
      expenseCategories: DB.get('expense_categories'),
      insurancePolicies: [],
      emergencyFundTargetMonths: 6,
      retirementAssumptions: {},
      lifeEvents: [],
      snapshots: []
    });

    expect(result.monthlyTimeline).toHaveLength(12);
    expect(result.monthlyTimeline[11].score).toBe(result.totalScore);

    const html = ReactDOMServer.renderToStaticMarkup(
      <FinancialHealthScore />
    );

    // Verify Financial Health Score page renders
    expect(html).toContain('Financial Health Intelligence');
    expect(html).toContain('FinScore');
  });
});
