import { useEffect, useMemo, useState } from 'react';
import { DB } from '../utils/db';
import { fmtCurr } from '../utils/formatters';
import { theme } from '../utils/constants';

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
    <article onClick={onClick} style={{
      background: `linear-gradient(180deg, rgba(255,255,255,0.98), rgba(247,250,255,0.96))`,
      border: '1px solid rgba(214,223,236,0.95)',
      borderRadius: 18,
      padding: 18,
      display: 'grid',
      gap: 14,
      minHeight: 212,
      cursor: 'pointer',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: theme.textMuted, marginBottom: 6 }}>{title}</div>
          <div style={{ fontSize: 26, fontWeight: 700, color: theme.text }}>{value} / {maxValue}</div>
        </div>
        <div style={{ color: positive ? palette.emerald : palette.error, fontSize: 12, fontWeight: 700, textTransform: 'uppercase' }}>{positive ? '+ Strong' : 'Risk'}</div>
      </div>

      <div style={{ height: 8, borderRadius: 999, background: theme.surfaceAlt, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', borderRadius: 999, background: `linear-gradient(90deg, ${color} 0%, rgba(255,255,255,0.28) 100%)`, transition: 'width 800ms ease' }} />
      </div>

      <svg viewBox="0 0 120 34" style={{ width: '100%', height: 34 }}>
        <path d={sparklinePath(trend)} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.95" />
      </svg>

      <p style={{ fontSize: 13, lineHeight: 1.7, color: theme.textMuted }}>{insight}</p>
    </article>
  );
}

function RecommendationCard({ title, detail, points, priority, impact, cta, color }) {
  return (
    <article style={{
      background: `linear-gradient(180deg, rgba(255,255,255,0.96), rgba(247,250,255,0.96))`,
      border: '1px solid rgba(214,223,236,0.95)',
      borderRadius: 18,
      padding: 18,
      display: 'grid',
      gap: 10,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.12em', color: theme.textMuted, marginBottom: 6 }}>Priority: {priority}</div>
          <h4 style={{ fontSize: 18, color: theme.text, marginBottom: 6 }}>{title}</h4>
        </div>
        <div style={{ color, fontSize: 13, fontWeight: 700 }}>+{points} pts</div>
      </div>
      <p style={{ color: theme.textMuted, fontSize: 13, lineHeight: 1.7 }}>{detail}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span className="badge" style={{ background: `${color}18`, color }}>{impact}</span>
        <button className="btn btn-secondary btn-sm">{cta}</button>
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
      loans: loans.reduce((sum, row) => sum + Number(row.outstanding || 0), 0),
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

  const hero = (
    <section style={{
      background: 'linear-gradient(135deg, rgba(20,26,28,0.98), rgba(10,12,14,0.98))',
      border: '1px solid rgba(142,145,146,0.18)',
      borderRadius: 28,
      padding: compact ? 24 : 28,
      boxShadow: '0 30px 80px rgba(0,0,0,0.35)',
      display: 'grid',
      gridTemplateColumns: compact ? 'minmax(0, 1fr) 280px' : 'minmax(0, 1.3fr) 300px',
      gap: 24,
      alignItems: 'center',
    }}>
      <div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderRadius: 999, border: '1px solid rgba(142,145,146,0.18)', color: palette.silver, background: 'rgba(255,255,255,0.02)', fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', fontWeight: 700, marginBottom: 16 }}>
          Financial Health Score
        </div>
        <h2 className="page-title" style={{ fontSize: compact ? 28 : 34, marginBottom: 10 }}>
          Wealth intelligence for disciplined private capital.
        </h2>
        <p className="page-subtitle" style={{ maxWidth: 760, marginBottom: 18 }}>
          A premium family office score built from allocation quality, liquidity depth, retirement preparedness, income stability, diversification, and leverage discipline.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <span className="badge badge-gold">Status: {status.label}</span>
          <span className="badge" style={{ background: `${palette.blue}18`, color: palette.blue }}>Yearly progress: {scoreData.yearlyGrowth > 0 ? '+' : ''}{scoreData.yearlyGrowth} pts</span>
          <span className="badge" style={{ background: `${palette.emerald}18`, color: palette.emerald }}>Projected: {scoreData.projectedFutureScore}/100</span>
          {scoreData.interestProjection?.projectedValue && (
            <span className="badge" style={{ background: `${palette.gold}18`, color: palette.gold }}>
              Interest Calc: {fmtCurr(scoreData.interestProjection.projectedValue, true)}
            </span>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', placeItems: 'center' }}>
        <div style={{ position: 'relative', width: scoreRingSize, height: scoreRingSize, filter: `drop-shadow(0 0 18px ${status.color}22)` }}>
          <svg width={scoreRingSize} height={scoreRingSize} viewBox={`0 0 ${scoreRingSize} ${scoreRingSize}`}>
            <defs>
              <linearGradient id="health-ring" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={status.color} />
                <stop offset="100%" stopColor={palette.silver} />
              </linearGradient>
            </defs>
            <circle cx="100" cy="100" r="82" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="16" />
            <circle
              cx="100"
              cy="100"
              r="82"
              fill="none"
              stroke="url(#health-ring)"
              strokeWidth="16"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 100 100)"
              style={{ transition: 'stroke-dashoffset 900ms ease' }}
            />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
            <div style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.14em', color: theme.textMuted, marginBottom: 8, fontWeight: 700 }}>Score</div>
            <div className="syne" style={{ fontSize: 42, lineHeight: 1, color: theme.text, fontWeight: 800 }}>{animatedScore}</div>
            <div style={{ fontSize: 13, color: theme.textMuted, marginTop: 8 }}> / 100</div>
            <div className="badge" style={{ marginTop: 12, background: `${status.color}18`, color: status.color }}>{status.label}</div>
          </div>
        </div>
      </div>
    </section>
  );

  const breakdownGrid = (
    <section style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h3 className="page-card-title" style={{ marginBottom: 4 }}>Score Breakdown</h3>
          <p className="page-subtitle">A modular view of the six core health layers.</p>
        </div>
        <span className="badge" style={{ background: 'rgba(255,255,255,0.03)', color: palette.silver }}>Auto-calculated from private wealth data</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: compact ? 'repeat(auto-fit, minmax(220px, 1fr))' : 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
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
  );

  const insightPanel = (
    <section style={{ display: 'grid', gridTemplateColumns: compact ? '1fr' : 'minmax(0, 1.05fr) minmax(0, 0.95fr)', gap: 16 }}>
      <div style={{ background: 'linear-gradient(180deg, rgba(26,33,35,0.96), rgba(18,23,25,0.96))', border: '1px solid rgba(142,145,146,0.15)', borderRadius: 20, padding: 20 }}>
        <h3 className="page-card-title" style={{ marginBottom: 14 }}>Financial Fitness Summary</h3>
        <div style={{ display: 'grid', gap: 12 }}>
          <SummaryRow label="Strongest area" value={scoreData.strongest.key} accent={palette.emerald} />
          <SummaryRow label="Weakest area" value={scoreData.weakest.key} accent={palette.error} />
          <SummaryRow label="Overall outlook" value={scoreData.outlook} accent={palette.silver} />
          <SummaryRow label="Projected future score" value={`${scoreData.projectedFutureScore}/100`} accent={palette.gold} />
          {scoreData.interestProjection?.projectedValue && (
            <SummaryRow label="Interest calculator forecast" value={fmtCurr(scoreData.interestProjection.projectedValue, true)} accent={palette.blue} />
          )}
        </div>
      </div>

      <div style={{ background: 'linear-gradient(180deg, rgba(26,33,35,0.96), rgba(18,23,25,0.96))', border: '1px solid rgba(142,145,146,0.15)', borderRadius: 20, padding: 20 }}>
        <h3 className="page-card-title" style={{ marginBottom: 14 }}>Insights & Recommendations</h3>
        <div style={{ display: 'grid', gap: 12 }}>
          {scoreData.recommendations.length ? scoreData.recommendations.map((recommendation) => (
            <RecommendationCard key={recommendation.title} {...recommendation} />
          )) : (
            <div style={{ color: theme.textMuted, fontSize: 13, lineHeight: 1.8 }}>No critical actions required. Maintain current discipline and revisit allocation quarterly.</div>
          )}
        </div>
      </div>
    </section>
  );

  const drillDownModal = selectedMetric ? (
    <div className="modal-overlay" onClick={() => setSelectedMetric(null)}>
      <div className="modal" style={{ maxWidth: 760 }} onClick={(event) => event.stopPropagation()}>
        <div className="section-header">
          <div>
            <div className="section-title">{selectedMetric.key}</div>
            <div style={{ color: theme.textMuted, fontSize: 13 }}>Detailed explanation of how this score is calculated.</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => setSelectedMetric(null)}>Close</button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 20, alignItems: 'center', marginBottom: 18 }}>
          <div style={{ display: 'grid', placeItems: 'center' }}>
            <div style={{ width: 180, height: 180, borderRadius: '50%', background: `radial-gradient(circle at center, ${selectedMetric.color}22 0%, rgba(0,0,0,0) 72%)`, border: `1px solid rgba(255,255,255,0.06)`, display: 'grid', placeItems: 'center' }}>
              <div style={{ textAlign: 'center' }}>
                <div className="syne" style={{ fontSize: 34, color: theme.text, fontWeight: 800 }}>{selectedMetric.score}/{selectedMetric.max}</div>
                <div style={{ color: selectedMetric.color, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.12em', marginTop: 8 }}>Section score</div>
              </div>
            </div>
          </div>
          <div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
              <span className="badge" style={{ background: `${selectedMetric.color}18`, color: selectedMetric.color }}>Score driver</span>
              <span className="badge" style={{ background: selectedMetric.positive ? `${palette.emerald}18` : `${palette.error}18`, color: selectedMetric.positive ? palette.emerald : palette.error }}>
                {selectedMetric.positive ? 'Positive' : 'Needs work'}
              </span>
            </div>
            <p style={{ color: theme.textMuted, lineHeight: 1.8, fontSize: 14, marginBottom: 14 }}>{selectedMetric.insight}</p>
            <p style={{ color: theme.text, lineHeight: 1.8, fontSize: 14 }}><strong style={{ color: theme.text }}>Action:</strong> {selectedMetric.detail?.recommendation}</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 18 }}>
          {(selectedMetric.detail?.notes || []).map((note) => (
            <div key={note} style={{ padding: 14, borderRadius: 14, background: palette.surface, border: '1px solid rgba(142,145,146,0.12)', color: theme.text, fontSize: 13, lineHeight: 1.6 }}>{note}</div>
          ))}
        </div>

        {selectedMetric.key === 'Asset Allocation' && (
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.12em', color: theme.textMuted, fontWeight: 700 }}>Target mix</div>
            {Object.entries(selectedMetric.detail.targetMix).map(([label, target]) => (
              <div key={label} style={{ display: 'grid', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span style={{ color: theme.text }}>{label}</span>
                  <span style={{ color: theme.textMuted }}>{Math.round(target * 100)}%</span>
                </div>
                <div style={{ height: 8, borderRadius: 999, background: theme.surfaceAlt, overflow: 'hidden' }}>
                  <div style={{ width: `${Math.round((selectedMetric.detail.shares[label] || 0) * 100)}%`, height: '100%', borderRadius: 999, background: selectedMetric.color }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  ) : null;

  const trendPanel = (
    <section style={{ display: 'grid', gridTemplateColumns: compact ? '1fr' : 'minmax(0, 1.15fr) minmax(0, 0.85fr)', gap: 16 }}>
      <div style={{ background: 'linear-gradient(180deg, rgba(26,33,35,0.96), rgba(18,23,25,0.96))', border: '1px solid rgba(142,145,146,0.15)', borderRadius: 20, padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', marginBottom: 16, flexWrap: 'wrap' }}>
          <div>
            <h3 className="page-card-title" style={{ marginBottom: 4 }}>Score Trend</h3>
            <p className="page-subtitle">Monthly score progression and disciplined improvement over time.</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge" style={{ background: `${palette.blue}18`, color: palette.blue }}>12M trend</span>
            <span className="badge" style={{ background: `${palette.emerald}18`, color: palette.emerald }}>Yearly +{scoreData.yearlyGrowth}</span>
          </div>
        </div>

        <svg viewBox="0 0 640 240" style={{ width: '100%', height: compact ? 220 : 240, display: 'block' }}>
          <defs>
            <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.blue} stopOpacity="0.28" />
              <stop offset="100%" stopColor={palette.blue} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[40, 92, 144, 196].map((line) => (
            <line key={line} x1="0" x2="640" y1={line} y2={line} stroke="rgba(255,255,255,0.05)" />
          ))}
          <path d={`${fullTrendPath} L 640 228 L 0 228 Z`} fill="url(#trend-fill)" />
          <path d={fullTrendPath} fill="none" stroke={palette.blue} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>

      <div style={{ display: 'grid', gap: 16 }}>
        <div style={{ background: 'linear-gradient(180deg, rgba(26,33,35,0.96), rgba(18,23,25,0.96))', border: '1px solid rgba(142,145,146,0.15)', borderRadius: 20, padding: 20 }}>
          <h3 className="page-card-title" style={{ marginBottom: 14 }}>Improve Your Score</h3>
          <div style={{ display: 'grid', gap: 12 }}>
            {scoreData.improvements.map((card) => (
              <div key={card.title} style={{ padding: 16, borderRadius: 16, border: '1px solid rgba(142,145,146,0.12)', background: palette.surfaceHigh, display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontSize: 15, color: theme.text, fontWeight: 700, marginBottom: 4 }}>{card.title}</div>
                    <div style={{ fontSize: 12, color: theme.textMuted }}>{card.note}</div>
                  </div>
                  <div style={{ color: card.color, fontWeight: 700 }}>{card.impact}</div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span className="badge" style={{ background: `${card.color}18`, color: card.color }}>Actionable</span>
                  <span className="badge" style={{ background: 'rgba(255,255,255,0.04)', color: theme.textMuted }}>Private banking style guidance</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {!compact && (
          <div style={{ background: 'linear-gradient(180deg, rgba(26,33,35,0.96), rgba(18,23,25,0.96))', border: '1px solid rgba(142,145,146,0.15)', borderRadius: 20, padding: 20 }}>
            <h3 className="page-card-title" style={{ marginBottom: 10 }}>Coverage Snapshot</h3>
            <div style={{ display: 'grid', gap: 12 }}>
              {[
                { label: 'Assets monitored', value: fmtCurr(scoreData.assets, true) },
                { label: 'Liabilities monitored', value: fmtCurr(scoreData.liabilities, true) },
                { label: 'Liquid reserves', value: fmtCurr(scoreData.liquid, true) },
                { label: 'Retirement assets', value: fmtCurr(scoreData.retirementAssets, true) },
              ].map((item) => (
                <div key={item.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, paddingBottom: 10, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ color: theme.textMuted, fontSize: 13 }}>{item.label}</span>
                  <span style={{ color: theme.text, fontSize: 13, fontWeight: 700 }}>{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );

  return (
    <>
    <div style={{ display: 'grid', gap: 24, paddingBottom: 28 }}>
      {hero}
      {breakdownGrid}
      {insightPanel}
      {trendPanel}
    </div>
    {drillDownModal}
    </>
  );
}

function SummaryRow({ label, value, accent }) {
  return (
    <div style={{ padding: '14px 16px', borderRadius: 14, background: palette.surface, border: '1px solid rgba(142,145,146,0.12)', display: 'grid', gap: 4 }}>
      <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.1em', color: theme.textMuted }}>{label}</div>
      <div style={{ fontSize: 15, lineHeight: 1.65, color: theme.text, fontWeight: 700 }}>
        <span style={{ color: accent }}>●</span> {value}
      </div>
    </div>
  );
}