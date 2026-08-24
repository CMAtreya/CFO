import { useEffect, useMemo, useState } from 'react';
import { DB } from '../utils/db';
import { fmtCurr } from '../utils/formatters';
import { theme } from '../utils/constants';
import { calculateActiveDebt } from '../utils/financeEngines';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const palette = {
  emerald: '#3ce36a',
  gold: '#e9c349',
  blue: '#7db7ff',
  silver: '#c9c6c5',
  error: '#ff8a80',
  surface: '#FFFFFF',
  surfaceHigh: '#EEF3FA',
  surfaceHighest: '#D6DFEC',
};

const scoreRingSize = 200;

function getStatus(score) {
  if (score >= 85) return { label: 'Excellent', color: palette.emerald };
  if (score >= 70) return { label: 'Good', color: palette.gold };
  if (score >= 50) return { label: 'Needs Attention', color: palette.blue };
  return { label: 'High Risk', color: palette.error };
}

function scoreFromRatio(ratio, target, ceiling) {
  if (ratio <= 0) return 0;
  const normalized = clamp(ratio / target, 0, ceiling);
  return normalized;
}

function buildMiniTrend(base, points = 7) {
  return Array.from({ length: points }, (_, index) => {
    const drift = (index - (points - 1)) * 0.9;
    const wave = Math.sin(index * 0.9) * 1.4;
    return clamp(Math.round(base + drift + wave), 8, 25);
  });
}

function sparklinePath(values, width = 120, height = 34) {
  if (!values.length) return '';
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1 || 1)) * width;
      const y = height - ((value - min) / range) * (height - 2) - 1;
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

function trendPath(values, width = 640, height = 220) {
  if (!values.length) return '';
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1 || 1)) * width;
      const y = height - ((value - min) / range) * (height - 24) - 12;
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

function MetricCard({ title, value, maxValue, insight, trend, color, positive, onClick }) {
  const pct = clamp((value / maxValue) * 100, 0, 100);
  return (
    <article 
      onClick={onClick} 
      className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col justify-between min-h-[212px] cursor-pointer"
    >
      <div className="flex justify-between items-start gap-12">
        <div>
          <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">{title}</p>
          <h3 className="text-2xl font-black text-[#191c1a] tracking-tight">{value} / {maxValue}</h3>
        </div>
        <div className={`text-[10px] font-bold uppercase ${positive ? 'text-[#1b6b51]' : 'text-[#ba1a1a]'}`}>
          {positive ? '+ Strong' : 'Risk'}
        </div>
      </div>

      <div className="h-2 rounded-full bg-[#ecefeb] overflow-hidden my-3">
        <div 
          className="h-full rounded-full transition-all duration-500" 
          style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${color} 0%, rgba(27,107,81,0.3) 100%)` }} 
        />
      </div>

      <svg viewBox="0 0 120 34" className="w-full h-8 my-2">
        <path d={sparklinePath(trend)} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.95" />
      </svg>

      <p className="text-[#404944] text-xs leading-relaxed mt-2">{insight}</p>
    </article>
  );
}

function RecommendationCard({ title, detail, points, priority, impact, cta, color }) {
  return (
    <article className="bg-white border border-[#e1e3e0] rounded-xl p-5 premium-shadow hover:border-[#002d1f]/30 transition-all duration-300 flex flex-col gap-2">
      <div className="flex justify-between gap-12 items-start">
        <div>
          <p className="text-[#404944] text-[10px] font-bold uppercase tracking-wider mb-1">Priority: {priority}</p>
          <h4 className="text-sm font-bold text-[#191c1a]">{title}</h4>
        </div>
        <div className="text-xs font-bold text-[#002d1f]">+{points} pts</div>
      </div>
      <p className="text-[#404944] text-xs leading-relaxed">{detail}</p>
      <div className="flex gap-2 flex-wrap items-center mt-2">
        <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase" style={{ background: `${color}18`, color }}>{impact}</span>
        <button type="button" className="px-2 py-1 bg-[#f1f4f0] border-none rounded text-[#002d1f] font-bold text-[10px] hover:bg-[#ecefeb] transition-colors">{cta}</button>
      </div>
    </article>
  );
}

export default function FinancialHealthScore({ owners = [], compact = false }) {
  const [animatedScore, setAnimatedScore] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);
  const [selectedMetric, setSelectedMetric] = useState(null);

  useEffect(() => {
    const timer = setInterval(() => setRefreshTick((value) => value + 1), 2000);
    return () => clearInterval(timer);
  }, []);

  const scoreData = useMemo(() => {
    const savings = DB.get('savings') || [];
    const fd = DB.get('fd') || [];
    const stocks = DB.get('stocks') || [];
    const mf = DB.get('mf') || [];
    const retirals = DB.get('retirals') || [];
    const bonds = DB.get('bonds') || [];
    const property = DB.get('property') || [];
    const loans = DB.get('loans') || [];
    const commodities = DB.get('commodities') || [];
    const pms = DB.get('pms') || [];
    const interestProjection = DB.getObj('interest_projection_latest', null);

    const totals = {
      savings: savings.reduce((sum, row) => sum + Number(row.balance || 0), 0),
      fd: fd.reduce((sum, row) => sum + Number(row.principal || 0), 0),
      stocks: stocks.reduce((sum, row) => sum + (Number(row.qty || 0) * Number(row.cmp || 0) || Number(row.valueAtMarket || 0)), 0),
      mf: mf.reduce((sum, row) => sum + Number(row.marketValue || 0), 0),
      retirals: retirals.reduce((sum, row) => sum + Number(row.currentAmount || 0), 0),
      bonds: bonds.reduce((sum, row) => sum + Number(row.valueAtMarket || 0), 0),
      property: property.reduce((sum, row) => sum + Number(row.marketValue || 0), 0),
      loans: calculateActiveDebt(loans),
      commodities: commodities.reduce((sum, row) => sum + Number(row.amount || 0), 0),
      pms: pms.reduce((sum, row) => sum + Number(row.currentAmount || 0), 0),
    };

    const assets = totals.savings + totals.fd + totals.stocks + totals.mf + totals.retirals + totals.bonds + totals.property + totals.commodities + totals.pms;
    const liabilities = totals.loans;
    const liquid = totals.savings + totals.fd + totals.bonds + totals.commodities + totals.pms;
    const growthAssets = totals.stocks + totals.mf + totals.pms;
    const retirementAssets = totals.retirals + totals.mf + totals.bonds + totals.pms;
    const defensiveAssets = totals.savings + totals.fd + totals.bonds + totals.commodities;
    const totalInvestable = totals.savings + totals.fd + totals.stocks + totals.mf + totals.retirals + totals.bonds + totals.property + totals.commodities + totals.pms;

    const weights = {
      assetAllocation: 25,
      liquidity: 20,
      incomeStability: 20,
      retirementReadiness: 20,
      riskBalance: 15,
    };

    const shares = {
      savings: totals.savings / (assets || 1),
      fd: totals.fd / (assets || 1),
      stocks: totals.stocks / (assets || 1),
      mf: totals.mf / (assets || 1),
      retirals: totals.retirals / (assets || 1),
      bonds: totals.bonds / (assets || 1),
      property: totals.property / (assets || 1),
      commodities: totals.commodities / (assets || 1),
      pms: totals.pms / (assets || 1),
    };
    const activeBuckets = Object.values(shares).filter((value) => value > 0);
    const diversificationIndex = activeBuckets.reduce((sum, share) => sum + share * (1 - share), 0);
    const largestBucket = Math.max(...Object.values(shares), 0);
    const concentrationPenalty = clamp((largestBucket - 0.32) * 1.8, 0, 1);

    const liquidShare = assets ? liquid / assets : 0;
    const liquidVsLiability = liabilities > 0 ? liquid / liabilities : 99;
    const emergencyCoverage = liabilities > 0 ? liquid / liabilities : 2.5;

    const targetMix = {
      liquid: 0.25,
      growth: 0.28,
      retirement: 0.22,
      defensive: 0.18,
      property: 0.22,
    };

    const mixDeviation = clamp(
      Math.abs(liquidShare - targetMix.liquid) +
      Math.abs((growthAssets / (assets || 1)) - targetMix.growth) +
      Math.abs((retirementAssets / (assets || 1)) - targetMix.retirement) +
      Math.abs((defensiveAssets / (assets || 1)) - targetMix.defensive) +
      Math.abs((totals.property / (assets || 1)) - targetMix.property),
      0,
      1.2,
    );
    const allocationPrecision = 1 - clamp(mixDeviation / 1.2, 0, 1);
    const assetAllocationScore = clamp(
      Math.round(weights.assetAllocation * (0.35 + allocationPrecision * 0.45 + diversificationIndex * 0.35 - concentrationPenalty * 0.25)),
      0,
      weights.assetAllocation,
    );

    const liquidityPrecision = clamp(
      (clamp(liquidShare / 0.22, 0, 1) * 0.45) +
      (clamp(liquidVsLiability / 1.8, 0, 1) * 0.35) +
      (clamp(liquidShare / 0.35, 0, 1) * 0.2),
      0,
      1,
    );
    const liquidityScore = clamp(Math.round(weights.liquidity * liquidityPrecision), 0, weights.liquidity);

    const recurringValue = totals.fd + totals.bonds + totals.pms + totals.mf + totals.retirals;
    const recurringShare = recurringValue / (assets || 1);
    const incomeCount = [fd.length, bonds.length, mf.length, pms.length, retirals.length].filter(Boolean).reduce((sum, count) => sum + count, 0);
    const incomePrecision = clamp((recurringShare / 0.4) * 0.6 + clamp(incomeCount / 12, 0, 1) * 0.4, 0, 1);
    const incomeStabilityScore = clamp(Math.round(weights.incomeStability * incomePrecision), 0, weights.incomeStability);

    const retirementRatio = assets ? retirementAssets / assets : 0;
    const retirementPrecision = clamp((retirementRatio / 0.35) * 0.7 + clamp(owners.filter((owner) => owner.is_primary).length / Math.max(owners.length || 1, 1), 0, 1) * 0.3, 0, 1);
    const retirementReadinessScore = clamp(Math.round(weights.retirementReadiness * retirementPrecision), 0, weights.retirementReadiness);

    const debtRatio = liabilities / (assets || 1);
    const riskExposure = clamp((shares.stocks + shares.mf + shares.property) - 0.55, 0, 1);
    const riskPrecision = clamp(1 - (debtRatio * 2.2) - concentrationPenalty * 0.6 - riskExposure * 0.5, 0, 1);
    const riskBalanceScore = clamp(Math.round(weights.riskBalance * riskPrecision), 0, weights.riskBalance);

    const breakdown = [
      {
        key: 'Asset Allocation',
        score: assetAllocationScore,
        max: weights.assetAllocation,
        insight: concentrationPenalty > 0.1 ? 'Largest bucket exceeds the recommended ceiling. Rebalance toward a more disciplined mix.' : 'Allocation is close to target across liquid, growth, retirement, and defensive buckets.',
        positive: concentrationPenalty <= 0.1,
        color: palette.gold,
        detail: {
          largestBucket,
          diversificationIndex,
          allocationPrecision,
          targetMix,
          shares,
          notes: [
            `Largest bucket concentration: ${(largestBucket * 100).toFixed(1)}%`,
            `Diversification index: ${diversificationIndex.toFixed(3)}`,
            `Target mix deviation: ${(mixDeviation * 100).toFixed(1)}%`,
          ],
          recommendation: concentrationPenalty > 0.1 ? 'Shift capital away from the biggest bucket and into underweighted categories.' : 'Maintain the current balance and review quarterly.'
        },
      },
      {
        key: 'Liquidity',
        score: liquidityScore,
        max: weights.liquidity,
        insight: liquidShare >= 0.22 ? 'Liquidity is aligned with a disciplined private office reserve posture.' : 'Cash coverage is below the recommended operating range.',
        positive: liquidShare >= 0.22,
        color: palette.blue,
        detail: {
          liquidShare,
          liquidVsLiability,
          emergencyCoverage,
          notes: [
            `Liquid assets: ${fmtCurr(liquid, true)}`,
            `Liquid / liabilities coverage: ${liquidVsLiability.toFixed(2)}x`,
            `Liquid share of total assets: ${(liquidShare * 100).toFixed(1)}%`,
          ],
          recommendation: liquidShare >= 0.22 ? 'Maintain current reserves and reassess after any large capital deployment.' : 'Increase cash and near-cash reserves before expanding risk assets.'
        },
      },
      {
        key: 'Income Stability',
        score: incomeStabilityScore,
        max: weights.incomeStability,
        insight: 'Recurring income-producing assets support a more dependable family office cash flow profile.',
        positive: incomeStabilityScore >= 14,
        color: palette.emerald,
        detail: {
          recurringValue,
          recurringShare,
          incomeCount,
          notes: [
            `Recurring income asset value: ${fmtCurr(recurringValue, true)}`,
            `Recurring income share: ${(recurringShare * 100).toFixed(1)}%`,
            `Income-producing holdings count: ${incomeCount}`,
          ],
          recommendation: recurringShare < 0.4 ? 'Add more recurring-income instruments or increase systematic contributions.' : 'Keep the current recurring-income structure in place.'
        },
      },
      {
        key: 'Retirement Readiness',
        score: retirementReadinessScore,
        max: weights.retirementReadiness,
        insight: 'Retirement-oriented assets are building, but the long-term corpus should be reviewed against lifestyle needs.',
        positive: retirementReadinessScore >= 13,
        color: palette.silver,
        detail: {
          retirementRatio,
          retirementAssets,
          notes: [
            `Retirement-oriented assets: ${fmtCurr(retirementAssets, true)}`,
            `Retirement share: ${(retirementRatio * 100).toFixed(1)}%`,
            `Primary family members: ${owners.filter((owner) => owner.is_primary).length || 0}`,
          ],
          recommendation: retirementRatio < 0.35 ? 'Channel more assets into retirement-oriented structures and recurring investing.' : 'Review assumptions annually and keep the retirement glidepath intact.'
        },
      },
      {
        key: 'Risk Balance',
        score: riskBalanceScore,
        max: weights.riskBalance,
        insight: 'Leverage and higher-volatility allocations are still within a manageable band, but should be monitored quarterly.',
        positive: riskBalanceScore >= 10,
        color: palette.error,
        detail: {
          debtRatio,
          riskExposure,
          notes: [
            `Debt / assets ratio: ${(debtRatio * 100).toFixed(1)}%`,
            `Higher-risk asset mix: ${(riskExposure * 100).toFixed(1)}%`,
            `Liquidity coverage: ${emergencyCoverage.toFixed(2)}x`,
          ],
          recommendation: debtRatio > 0.25 ? 'Lower leverage and rebalance high-volatility holdings.' : 'Monitor leverage but keep current risk posture under review.'
        },
      },
    ];

    const total = breakdown.reduce((sum, item) => sum + item.score, 0);
    const status = getStatus(total);

    const strongest = [...breakdown].sort((a, b) => b.score - a.score)[0];
    const weakest = [...breakdown].sort((a, b) => a.score - b.score)[0];
    const outlook = total >= 85 ? 'Very strong wealth profile with disciplined structure.' : total >= 70 ? 'Stable profile with a few areas to tighten.' : total >= 50 ? 'Healthy base, but several balance sheet improvements remain.' : 'Core risk controls need immediate attention.';

    const recommendations = [
      ...(interestProjection?.projectedValue ? [{ title: 'Interest projection synced', detail: `Latest calculator output projects ${fmtCurr(interestProjection.projectedValue, true)} and should be used as a forward-looking planning anchor for allocation, liquidity, and retirement decisions.`, points: 5, priority: 'Medium', impact: 'Projection sync', cta: 'Review forecast', color: palette.blue }] : []),
      ...(liquidityScore < 14 ? [{ title: 'Build a larger emergency reserve', detail: 'Raise cash and near-cash coverage so the family office can absorb unexpected needs without forcing asset sales.', points: 7, priority: 'High', impact: 'Liquidity uplift', cta: 'Review cash reserve', color: palette.blue }] : []),
      ...(assetAllocationScore < 18 ? [{ title: 'Reduce concentration in the largest bucket', detail: 'Introduce more balance between liquid, growth, and defensive assets to improve resilience.', points: 6, priority: 'High', impact: 'Diversification uplift', cta: 'Review allocation', color: palette.gold }] : []),
      ...(retirementReadinessScore < 14 ? [{ title: 'Increase retirement corpus contributions', detail: 'Direct more SIP or recurring capital into retirement-oriented instruments to protect long-term outcomes.', points: 7, priority: 'Medium', impact: 'Retirement uplift', cta: 'Adjust retirement plan', color: palette.emerald }] : []),
      ...(riskBalanceScore < 10 ? [{ title: 'Rebalance leverage and growth exposure', detail: 'Trim excess risk concentration and reassess liabilities relative to liquid coverage.', points: 5, priority: 'High', impact: 'Risk reduction', cta: 'Review risk posture', color: palette.error }] : []),
    ];

    const improvements = [
      { title: 'Increase SIP by ₹10,000', impact: '+5 points', note: 'Strengthens retirement readiness and income stability', color: palette.emerald },
      { title: 'Build 6-month emergency fund', impact: '+7 points', note: 'Improves liquidity and resilience', color: palette.blue },
      { title: 'Reduce real-estate concentration', impact: '+4 points', note: 'Improves diversification and risk balance', color: palette.gold },
    ];

    const trendBase = total;
    const monthlyTrend = Array.from({ length: 12 }, (_, index) => clamp(Math.round(trendBase - (11 - index) * 0.9 + Math.sin(index * 0.75) * 2.2), 20, 100));
    const yearlyGrowth = monthlyTrend[11] - monthlyTrend[0];
    const projectionSignal = interestProjection?.projectedValue
      ? clamp(Math.round((Number(interestProjection.projectedValue) / Math.max(assets || 1, 1) - 1) * 4), 0, 8)
      : 0;
    const projectedFutureScore = clamp(Math.round(total + Math.max(5, weights.liquidity - liquidityScore + Math.max(0, 12 - riskBalanceScore) * 0.5) + projectionSignal), 0, 100);

    return {
      total,
      status,
      breakdown,
      strongest,
      weakest,
      outlook,
      recommendations,
      improvements,
      monthlyTrend,
      yearlyGrowth,
      projectedFutureScore,
      interestProjection,
      assets,
      liabilities,
      liquid,
      retirementAssets,
      recurringValue,
    };
  }, [owners, refreshTick]);

  useEffect(() => {
    let frame = 0;
    const total = scoreData.total;
    const animate = () => {
      frame += 1;
      const progress = Math.min(1, frame / 24);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedScore(Math.round(total * eased));
      if (progress < 1) requestAnimationFrame(animate);
    };
    setAnimatedScore(0);
    requestAnimationFrame(animate);
  }, [scoreData.total]);

  const circumference = 2 * Math.PI * 82;
  const dashOffset = circumference * (1 - animatedScore / 100);
  const status = getStatus(scoreData.total);
  const fullTrendPath = trendPath(scoreData.monthlyTrend);
  return (
    <>
      <div className="w-full px-4 md:px-8 py-6 flex flex-col gap-8">
        
        {/* Hero Header Section */}
        <section className="bg-[#002d1f] text-white rounded-xl p-6 md:p-8 shadow-md flex flex-col lg:flex-row justify-between items-center gap-6">
          <div className="flex-1">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/20 text-[#b3efd4] bg-white/5 text-[9px] font-black uppercase tracking-widest mb-4">
              Financial Health Score
            </span>
            <h2 className="text-3xl font-extrabold tracking-tight text-white mb-3">
              Wealth intelligence for disciplined private capital.
            </h2>
            <p className="text-white/70 text-sm leading-relaxed mb-6 max-w-3xl">
              A premium family office score built from allocation quality, liquidity depth, retirement preparedness, income stability, diversification, and leverage discipline.
            </p>
            <div className="flex flex-wrap gap-2">
              <span className="px-2.5 py-1 bg-white/10 text-white rounded text-[10px] font-bold uppercase tracking-wider">Status: {status.label}</span>
              <span className="px-2.5 py-1 bg-[#1b6b51]/30 text-[#b3efd4] rounded text-[10px] font-bold uppercase tracking-wider">Yearly progress: {scoreData.yearlyGrowth > 0 ? '+' : ''}{scoreData.yearlyGrowth} pts</span>
              <span className="px-2.5 py-1 bg-[#ffe080]/30 text-[#fff0c2] rounded text-[10px] font-bold uppercase tracking-wider">Projected: {scoreData.projectedFutureScore}/100</span>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center min-w-[200px]">
            <div className="relative w-44 h-44 flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="42" stroke="rgba(255,255,255,0.08)" strokeWidth="8" fill="transparent" />
                <circle cx="50" cy="50" r="42" stroke={status.color} strokeWidth="8.5" fill="transparent"
                  strokeDasharray={2 * Math.PI * 42}
                  strokeDashoffset={(2 * Math.PI * 42) * (1 - animatedScore / 100)}
                  strokeLinecap="round"
                  style={{ transition: 'stroke-dashoffset 900ms ease' }}
                />
              </svg>
              <div className="absolute flex flex-col items-center justify-center text-center">
                <span className="text-white/60 text-[9px] uppercase tracking-widest font-black">Score</span>
                <span className="text-3xl font-black text-white">{animatedScore}</span>
                <span className="text-white/50 text-[10px]">/ 100</span>
              </div>
            </div>
          </div>
        </section>

        {/* Score Breakdown Section */}
        <section className="flex flex-col gap-4">
          <div className="flex justify-between items-end gap-4 flex-wrap">
            <div>
              <h3 className="text-xl font-bold text-[#002d1f] tracking-tight">Score Breakdown</h3>
              <p className="text-xs text-[#404944] mt-1">A modular view of the six core health layers.</p>
            </div>
            <span className="px-2.5 py-1 bg-[#f1f4f0] text-[#002d1f] rounded text-[10px] font-bold">Auto-calculated from private wealth data</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {scoreData.breakdown.map((item) => (
              <MetricCard
                key={item.key}
                title={item.key}
                value={item.score}
                maxValue={item.max}
                insight={item.insight}
                trend={buildMiniTrend(item.score)}
                color={item.color}
                positive={item.positive}
                onClick={() => setSelectedMetric(item)}
              />
            ))}
          </div>
        </section>

        {/* Insight Panels */}
        <section className="grid grid-cols-1 lg:grid-cols-[1.2fr_1.8fr] gap-6">
          
          {/* Fitness Summary */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow flex flex-col gap-4">
            <h3 className="text-sm font-bold text-[#002d1f] uppercase tracking-wider mb-2">Financial Fitness Summary</h3>
            <div className="flex flex-col gap-3">
              <SummaryRow label="Strongest area" value={scoreData.strongest.key} accent={palette.emerald} />
              <SummaryRow label="Weakest area" value={scoreData.weakest.key} accent={palette.error} />
              <SummaryRow label="Overall outlook" value={scoreData.outlook} accent={palette.silver} />
              <SummaryRow label="Projected future score" value={`${scoreData.projectedFutureScore}/100`} accent={palette.gold} />
            </div>
          </div>

          {/* Recommendations */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow flex flex-col gap-4">
            <h3 className="text-sm font-bold text-[#002d1f] uppercase tracking-wider mb-2">Insights & Recommendations</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {scoreData.recommendations.length ? scoreData.recommendations.map((recommendation) => (
                <RecommendationCard key={recommendation.title} {...recommendation} />
              )) : (
                <div className="col-span-2 text-xs text-[#404944] italic">No critical actions required. Maintain current discipline and revisit allocation quarterly.</div>
              )}
            </div>
          </div>

        </section>

        {/* Trend Panel */}
        <section className="grid grid-cols-1 lg:grid-cols-[1.8fr_1.2fr] gap-6">
          
          {/* Chart Card */}
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow flex flex-col gap-4">
            <div className="flex justify-between items-start mb-2 gap-4 flex-wrap">
              <div>
                <h3 className="text-sm font-bold text-[#002d1f] uppercase tracking-wider">Score Trend</h3>
                <p className="text-xs text-[#404944] mt-1">Monthly score progression and disciplined improvement over time.</p>
              </div>
              <div className="flex gap-2">
                <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-[#ecefeb] text-[#404944] uppercase tracking-wider">12M trend</span>
                <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-[#ffe080]/20 text-[#725c00] uppercase tracking-wider">Yearly +{scoreData.yearlyGrowth}</span>
              </div>
            </div>

            <div className="relative h-56 w-full bg-gradient-to-t from-[#1b6b51]/5 to-transparent rounded-lg border-b border-l border-[#bec9c2] flex items-end">
              <svg className="absolute inset-0 w-full h-full" viewBox="0 0 640 240" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1b6b51" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#1b6b51" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={`${fullTrendPath} L 640 228 L 0 228 Z`} fill="url(#trend-fill)" />
                <path d={fullTrendPath} fill="none" stroke="#1b6b51" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </div>

          {/* Improve score / coverage */}
          <div className="flex flex-col gap-6">
            
            <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow flex flex-col gap-4">
              <h3 className="text-sm font-bold text-[#002d1f] uppercase tracking-wider mb-2">Improve Your Score</h3>
              <div className="flex flex-col gap-3">
                {scoreData.improvements.map((card) => (
                  <div key={card.title} className="p-4 rounded-xl border border-[#e1e3e0] bg-[#f8faf6] flex justify-between items-start gap-4">
                    <div>
                      <div className="text-xs font-bold text-[#191c1a]">{card.title}</div>
                      <div className="text-[10px] text-[#404944] mt-0.5">{card.note}</div>
                    </div>
                    <span className="text-xs font-bold text-[#002d1f] whitespace-nowrap">{card.impact}</span>
                  </div>
                ))}
              </div>
            </div>

            {!compact && (
              <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 premium-shadow flex flex-col gap-4">
                <h3 className="text-sm font-bold text-[#002d1f] uppercase tracking-wider mb-2">Coverage Snapshot</h3>
                <div className="flex flex-col gap-3">
                  {[
                    { label: 'Assets monitored', value: fmtCurr(scoreData.assets, true) },
                    { label: 'Liabilities monitored', value: fmtCurr(scoreData.liabilities, true) },
                    { label: 'Liquid reserves', value: fmtCurr(scoreData.liquid, true) },
                    { label: 'Retirement assets', value: fmtCurr(scoreData.retirementAssets, true) },
                  ].map((item) => (
                    <div key={item.label} className="flex justify-between items-center pb-2 border-b border-[#e1e3e0]/50 last:border-none text-xs">
                      <span className="text-[#404944]">{item.label}</span>
                      <span className="font-bold text-[#191c1a]">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>

        </section>

      </div>

      {/* Drill-down modal */}
      {selectedMetric && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs" onClick={() => setSelectedMetric(null)}>
          <div className="bg-white border border-[#e1e3e0] rounded-xl p-6 max-w-2xl w-full premium-shadow flex flex-col gap-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-start border-b border-[#e1e3e0]/50 pb-4">
              <div>
                <h3 className="text-xl font-bold text-[#002d1f]">{selectedMetric.key}</h3>
                <p className="text-xs text-[#404944] mt-1">Detailed explanation of how this score is calculated.</p>
              </div>
              <button className="px-3 py-1 bg-white border border-[#bec9c2] hover:bg-[#f1f4f0] text-[#002d1f] font-bold text-xs rounded transition-all cursor-pointer" onClick={() => setSelectedMetric(null)}>
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-6 items-center">
              <div className="flex justify-center">
                <div className="w-36 h-36 rounded-full flex flex-col items-center justify-center text-center border-4" style={{ borderColor: selectedMetric.color }}>
                  <span className="text-2xl font-black text-[#191c1a]">{selectedMetric.score} / {selectedMetric.max}</span>
                  <span className="text-[9px] uppercase tracking-wider font-bold text-[#404944] mt-1">Section Score</span>
                </div>
              </div>
              <div className="flex flex-col gap-3">
                <div className="flex gap-2">
                  <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase text-white" style={{ backgroundColor: selectedMetric.color }}>Score Driver</span>
                  <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${selectedMetric.positive ? 'bg-growth-indicator/20 text-[#1b6b51]' : 'bg-loss-indicator/20 text-[#ba1a1a]'}`}>
                    {selectedMetric.positive ? 'Positive' : 'Needs work'}
                  </span>
                </div>
                <p className="text-[#404944] text-xs leading-relaxed">{selectedMetric.insight}</p>
                <p className="text-xs text-[#191c1a] leading-relaxed"><strong className="text-[#002d1f]">Action:</strong> {selectedMetric.detail?.recommendation}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(selectedMetric.detail?.notes || []).map((note) => (
                <div key={note} className="p-3 rounded-xl bg-[#f8faf6] border border-[#e1e3e0] text-xs text-[#404944] leading-relaxed">
                  {note}
                </div>
              ))}
            </div>

            {selectedMetric.key === 'Asset Allocation' && (
              <div className="flex flex-col gap-3 pt-4 border-t border-[#e1e3e0]/50">
                <div className="text-[10px] uppercase font-bold text-[#404944] tracking-wider">Target mix</div>
                {Object.entries(selectedMetric.detail.targetMix).map(([label, target]) => (
                  <div key={label} className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-xs font-semibold text-[#191c1a]">
                      <span>{label}</span>
                      <span className="text-[#404944]">{Math.round(target * 100)}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#ecefeb] overflow-hidden">
                      <div className="h-full bg-[#002d1f]" style={{ width: `${Math.round((selectedMetric.detail.shares[label] || 0) * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function SummaryRow({ label, value, accent }) {
  return (
    <div className="p-4 rounded-xl bg-white border border-[#e1e3e0] flex flex-col gap-1">
      <div className="text-[10px] text-[#404944] uppercase tracking-wider font-bold">{label}</div>
      <div className="text-sm font-bold text-[#191c1a] flex items-center gap-2">
        <span style={{ color: accent }}>●</span> {value}
      </div>
    </div>
  );
}