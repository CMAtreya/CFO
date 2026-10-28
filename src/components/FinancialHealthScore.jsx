// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Premium Financial Health Score (FinScore) Intelligence Cockpit
// Benchmarked against Global Private Wealth, FHN & CFPB Standard Frameworks
// ═══════════════════════════════════════════════════════════════════════════════

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { DB } from '../utils/db';
import { fmtCurr } from '../utils/formatters';
import { theme } from '../utils/constants';
import {
  calculateComprehensiveFinScore,
  simulateFinScoreScenario,
  generateRadarVertices,
  getFinScoreTier
} from '../utils/finscoreEngine';
import { getCurrencySymbol, getRegionVariant, formatCurrencyLocalized, getRegionLocale } from '../utils/localeConfig';
import RetirementFreedomGraph from './RetirementFreedomGraph';
import ScoreWaveChart from './ScoreWaveChart';

// Sparkline SVG generator
function generateSparkline(values = [], width = 120, height = 32) {
  if (!values.length) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  return values
    .map((val, i) => {
      const x = (i / (values.length - 1 || 1)) * width;
      const y = range === 0 ? height / 2 : height - ((val - min) / range) * (height - 6) - 3;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

export default function FinancialHealthScore({
  owners = [],
  compact = false,
  onNavigateToSection,
  onNavigateToTab,
  showToast
}) {
  const isUS = getRegionVariant() === 'US';
  const currencySymbol = getCurrencySymbol();
  const [animatedScore, setAnimatedScore] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'retirement' | 'radar' | 'simulator' | 'playbook'
  const [selectedPillar, setSelectedPillar] = useState(null);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [overviewChartTab, setOverviewChartTab] = useState('retirement'); // 'retirement' | 'finscore'

  // Scenario Simulator State
  const [simParams, setSimParams] = useState({
    monthlySipUplift: 0,
    liquidReserveInjection: 0,
    debtReductionPct: 0,
    equityRebalancePct: 0
  });

  // Pull fresh dataset from DB
  const rawDataset = useMemo(() => {
    return {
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
      retirementAssumptions: DB.getObj('retirement_assumptions', null) || (DB.get('retirement_assumptions')?.length ? DB.get('retirement_assumptions')[0] : {}) || {},
      lifeEvents: DB.getObj('life_events', []) || DB.get('life_events') || [],
      snapshots: DB.get('snapshots') || [],
      owners: owners.length ? owners : (DB.get('owners') || [])
    };
  }, [owners, refreshTick]);

  // Compute Base Live FinScore
  const finScoreResult = useMemo(() => {
    return calculateComprehensiveFinScore(rawDataset);
  }, [rawDataset]);

  // Compute Simulated FinScore
  const simulatedResult = useMemo(() => {
    return simulateFinScoreScenario(rawDataset, simParams);
  }, [rawDataset, simParams]);

  const scoreDelta = simulatedResult.totalScore - finScoreResult.totalScore;

  // Smooth ease-out counter animation
  useEffect(() => {
    let frame = 0;
    const target = finScoreResult.totalScore;
    const duration = 28;
    const animate = () => {
      frame += 1;
      const progress = Math.min(1, frame / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedScore(Math.round(target * eased));
      if (progress < 1) requestAnimationFrame(animate);
    };
    setAnimatedScore(0);
    requestAnimationFrame(animate);
  }, [finScoreResult.totalScore]);

  // Listen for global data updates
  useEffect(() => {
    const handleUpdate = () => setRefreshTick(t => t + 1);
    window.addEventListener('mycfo:assets-updated', handleUpdate);
    window.addEventListener('mycfo:owners-updated', handleUpdate);
    window.addEventListener('mycfo:insurance-updated', handleUpdate);
    window.addEventListener('mycfo:retirement-updated', handleUpdate);
    window.addEventListener('mycfo:retirement-assumptions-updated', handleUpdate);
    window.addEventListener('mycfo:commodities-updated', handleUpdate);
    window.addEventListener('mycfo:snapshots-updated', handleUpdate);
    return () => {
      window.removeEventListener('mycfo:assets-updated', handleUpdate);
      window.removeEventListener('mycfo:owners-updated', handleUpdate);
      window.removeEventListener('mycfo:insurance-updated', handleUpdate);
      window.removeEventListener('mycfo:retirement-updated', handleUpdate);
      window.removeEventListener('mycfo:retirement-assumptions-updated', handleUpdate);
      window.removeEventListener('mycfo:commodities-updated', handleUpdate);
      window.removeEventListener('mycfo:snapshots-updated', handleUpdate);
    };
  }, []);

  const tier = finScoreResult.tier;
  const aggregates = finScoreResult.aggregates;
  const radarGeometry = useMemo(() => {
    return generateRadarVertices(finScoreResult.pillars, 95, 140, 140);
  }, [finScoreResult.pillars]);

  // Arc Gauge Geometry
  const gaugeRadius = 78;
  const gaugeCircumference = Math.PI * gaugeRadius; // Semi-circle gauge
  const gaugeOffset = gaugeCircumference * (1 - animatedScore / 100);

  return (
    <div className="w-full min-h-screen bg-[#f7faf6] text-[#181c1a] px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-8">
      
      {/* ─── 1. HERO COCKPIT HEADER ─── */}
      <section 
        className="relative overflow-hidden rounded-2xl p-6 sm:p-8 lg:p-10 shadow-xl border border-[#004532]/20"
        style={{
          background: 'linear-gradient(135deg, #002d1f 0%, #004532 55%, #032b1f 100%)',
          color: '#ffffff'
        }}
      >
        {/* Decorative background glow rings */}
        <div className="absolute top-0 right-1/4 w-96 h-96 rounded-full bg-[#10b981]/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 right-0 w-80 h-80 rounded-full bg-[#725c00]/15 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-6">
          <div className="flex flex-col lg:flex-row items-center justify-between gap-8">
            
            {/* Left Column: Intelligence Title & KPI Summary */}
            <div className="flex-1 flex flex-col items-start text-left">
            <div className="flex items-center gap-2 flex-wrap mb-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-[#b3efd4] text-[10px] font-black uppercase tracking-widest">
                <span className="w-2 h-2 rounded-full bg-[#10b981] animate-pulse" />
                FinHealth Network & CFPB Standard Engine
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#e9c349]/20 border border-[#e9c349]/40 text-[#fef08a] text-[10px] font-bold">
                {aggregates.grossAssets === 0 ? 'New Account · Initial Setup' : `${tier.percentile} Private Portfolios`}
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight mb-2">
              Financial Health Intelligence <span className="text-[#a7f3d0]">(FinScore)</span>
            </h1>

            <p className="text-white/80 text-sm sm:text-base leading-relaxed max-w-2xl mb-6 font-normal">
              A standardized 100-point private wealth fitness index evaluating liquidity runway, debt solvency, Herfindahl portfolio diversification, 4% SWR freedom multiples, and family risk shielding.
            </p>

            {/* Quick KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full max-w-3xl">
              <div className="bg-white/10 backdrop-blur-md rounded-xl p-3 border border-white/10 flex flex-col">
                <span className="text-[10px] font-bold text-white/60 uppercase tracking-wider">Net Worth</span>
                <span className="text-base sm:text-lg font-black text-white">{fmtCurr(aggregates.netWorth, true)}</span>
              </div>
              <div className="bg-white/10 backdrop-blur-md rounded-xl p-3 border border-white/10 flex flex-col">
                <span className="text-[10px] font-bold text-white/60 uppercase tracking-wider">Living Runway</span>
                <span className="text-base sm:text-lg font-black text-[#a7f3d0]">{aggregates.runwayMonths.toFixed(1)} Months</span>
              </div>
              <div className="bg-white/10 backdrop-blur-md rounded-xl p-3 border border-white/10 flex flex-col">
                <span className="text-[10px] font-bold text-white/60 uppercase tracking-wider">Freedom Multiple</span>
                <span className="text-base sm:text-lg font-black text-[#fef08a]">{aggregates.freedomMultiple.toFixed(1)}x Spend</span>
              </div>
              <div className="bg-white/10 backdrop-blur-md rounded-xl p-3 border border-white/10 flex flex-col">
                <span className="text-[10px] font-bold text-white/60 uppercase tracking-wider">Solvency / Debt</span>
                <span className="text-base sm:text-lg font-black text-white">
                  {aggregates.grossAssets === 0 ? '0.0% (No Debt)' : (aggregates.totalLiabilities === 0 ? '0.0% (Pristine)' : `${(aggregates.debtToAsset * 100).toFixed(1)}% DTA`)}
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Speedometer / Radial Gauge with Glowing Ring */}
          <div className="flex flex-col items-center justify-center p-6 bg-black/20 backdrop-blur-md rounded-2xl border border-white/10 min-w-[280px]">
            <div className="relative w-56 h-56 flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 200 200">
                {/* Background Ring */}
                <circle
                  cx="100"
                  cy="100"
                  r={gaugeRadius}
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="14"
                  fill="transparent"
                />
                {/* Segment Markers */}
                <circle
                  cx="100"
                  cy="100"
                  r={gaugeRadius}
                  stroke="rgba(255,255,255,0.15)"
                  strokeWidth="14"
                  strokeDasharray="2 12"
                  fill="transparent"
                />
                {/* Dynamic Glowing Progress Arc */}
                <circle
                  cx="100"
                  cy="100"
                  r={gaugeRadius}
                  stroke={tier.color}
                  strokeWidth="14"
                  fill="transparent"
                  strokeDasharray={2 * Math.PI * gaugeRadius}
                  strokeDashoffset={(2 * Math.PI * gaugeRadius) * (1 - animatedScore / 100)}
                  strokeLinecap="round"
                  style={{
                    transition: 'stroke-dashoffset 900ms cubic-bezier(0.16, 1, 0.3, 1), stroke 500ms ease',
                    filter: `drop-shadow(0 0 12px ${tier.color}80)`
                  }}
                />
              </svg>

              {/* Center Numerical Readout */}
              <div className="absolute flex flex-col items-center justify-center text-center">
                <span className="text-white/60 text-[10px] uppercase font-black tracking-widest mb-0.5">
                  Composite Score
                </span>
                <div className="flex items-baseline justify-center gap-1">
                  <span className="text-5xl font-black text-white tracking-tight leading-none">
                    {animatedScore}
                  </span>
                  <span className="text-white/40 text-sm font-bold">/ 100</span>
                </div>
                <div 
                  className="mt-2 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider"
                  style={{ backgroundColor: `${tier.color}25`, color: '#ffffff', border: `1px solid ${tier.color}60` }}
                >
                  {tier.label}
                </div>
              </div>
            </div>

            {/* Gauge Bottom Stats */}
            <div className="flex items-center justify-between w-full mt-3 pt-3 border-t border-white/10 text-xs">
              <span className="text-white/70 text-[11px]">12M Progress</span>
              <span className="font-bold text-[#a7f3d0]">
                {finScoreResult.yearlyGrowth >= 0 ? `+${finScoreResult.yearlyGrowth}` : finScoreResult.yearlyGrowth} pts
              </span>
            </div>
            <div className="flex items-center justify-between w-full mt-1 text-xs">
              <span className="text-white/70 text-[11px]">3-Yr Predictive Target</span>
              <span className="font-bold text-[#fef08a]">{aggregates.grossAssets === 0 ? '0 / 100' : `${finScoreResult.projected3YrScore} / 100`}</span>
            </div>
          </div>

        </div>

        {/* Quick Action Navigation Toolbar - Single Line & Equal Width */}
        <div className="w-full pt-4 border-t border-white/15">
          <div className="w-full overflow-x-auto no-scrollbar pb-0.5">
            <div className="grid grid-cols-6 gap-2.5 min-w-[1020px] xl:min-w-0 w-full">
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className={`w-full h-11 px-3 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap active:scale-[0.98] ${
                  activeTab === 'overview'
                    ? 'bg-white text-[#004532] shadow-lg shadow-black/20 font-black'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <span className="shrink-0">📊</span>
                <span>5-Pillar Score</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('retirement')}
                className={`w-full h-11 px-3 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap active:scale-[0.98] ${
                  activeTab === 'retirement'
                    ? 'bg-white text-[#004532] shadow-lg shadow-black/20 font-black'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <span className="shrink-0">⏳</span>
                <span>Retirement &amp; FIRE Freedom</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('simulator')}
                className={`w-full h-11 px-3 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap active:scale-[0.98] ${
                  activeTab === 'simulator'
                    ? 'bg-white text-[#004532] shadow-lg shadow-black/20 font-black'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <span className="shrink-0">🎯</span>
                <span>"What-If" Simulator</span>
                {scoreDelta > 0 && (
                  <span className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-black shrink-0 ${
                    activeTab === 'simulator' ? 'bg-[#004532]/15 text-[#004532]' : 'bg-white/30 text-white'
                  }`}>
                    +{scoreDelta}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('radar')}
                className={`w-full h-11 px-3 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap active:scale-[0.98] ${
                  activeTab === 'radar'
                    ? 'bg-white text-[#004532] shadow-lg shadow-black/20 font-black'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <span className="shrink-0">🕸️</span>
                <span>Spider Radar Web</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('playbook')}
                className={`w-full h-11 px-3 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap active:scale-[0.98] ${
                  activeTab === 'playbook'
                    ? 'bg-white text-[#004532] shadow-lg shadow-black/20 font-black'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <span className="shrink-0">⚡</span>
                <span>AI Action Playbook ({finScoreResult.recommendations.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPrintModal(true)}
                className="w-full h-11 px-3 flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold bg-white/10 text-white/90 hover:bg-white/20 border border-white/15 transition-all cursor-pointer whitespace-nowrap active:scale-[0.98] shadow-xs"
                title="Print Executive Briefing"
              >
                <span className="shrink-0">🖨️</span>
                <span>Export / Print</span>
              </button>
            </div>
          </div>
        </div>

      </div>
    </section>

      {/* ─── FRESH ACCOUNT ONBOARDING BANNER ─── */}
      {aggregates.grossAssets === 0 && (
        <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border border-emerald-200/80 rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start sm:items-center gap-3.5">
            <span className="text-3xl p-3 rounded-2xl bg-white shadow-xs border border-emerald-100">🌱</span>
            <div>
              <h3 className="text-base font-extrabold text-[#004532]">Fresh Account Setup — FinScore Ready to Activate</h3>
              <p className="text-xs sm:text-sm text-[#3f4944] mt-0.5 max-w-2xl leading-relaxed">
                Welcome to MyCFO! Your portfolio has no recorded assets, income, or insurance policies yet. Add your bank balances, stocks, or properties to calculate your real-time 100-point wealth fitness score.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => onNavigateToSection ? onNavigateToSection('savings') : (onNavigateToTab && onNavigateToTab('portfolio'))}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#004532] hover:bg-[#003426] text-white text-xs font-bold transition-all cursor-pointer shadow-xs text-center"
            >
              + Add Bank / Savings
            </button>
            <button
              type="button"
              onClick={() => onNavigateToSection ? onNavigateToSection('mf') : (onNavigateToTab && onNavigateToTab('portfolio'))}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white hover:bg-emerald-50 text-[#004532] border border-[#004532]/30 text-xs font-bold transition-all cursor-pointer shadow-2xs text-center"
            >
              + Add Investments
            </button>
          </div>
        </div>
      )}

      {/* ─── 2. MAIN CONTENT TABS ─── */}

      {/* ── TAB 1: 5-PILLAR OVERVIEW & DEEP-DIVE CARDS ── */}
      {activeTab === 'overview' && (
        <div className="flex flex-col gap-8">
          
          {/* Section Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-3 border-b border-[#bec9c2]/40 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-black text-[#004532]">The 5 Financial Fitness Pillars</span>
                <span className="px-2 py-0.5 rounded bg-[#004532]/10 text-[#004532] text-[10px] font-black uppercase">
                  20 Pts Each = 100 Pts
                </span>
              </div>
              <p className="text-xs text-[#5F6B7A] mt-1">
                Click any pillar to inspect mathematical formulas, database inputs, and optimization levers.
              </p>
            </div>
            <span className="text-[11px] font-bold text-[#5F6B7A] bg-[#f1f4f0] px-3 py-1.5 rounded-lg border border-[#bec9c2]/30">
              ⚡ Automatically synced with your private wealth tables
            </span>
          </div>

          {/* 5 Pillar Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5">
            {finScoreResult.pillars.map((pillar) => {
              const pct = pillar.pct;
              const isPristine = pillar.score >= 18;
              const isHealthy = pillar.score >= 14;

              return (
                <article
                  key={pillar.id}
                  onClick={() => setSelectedPillar(pillar)}
                  className="bg-white rounded-2xl p-5 border border-[#bec9c2]/50 shadow-sm hover:shadow-xl hover:border-[#004532]/40 transition-all duration-300 flex flex-col justify-between cursor-pointer group hover:-translate-y-1"
                >
                  <div>
                    {/* Header: Icon & Points */}
                    <div className="flex justify-between items-start gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl p-2 rounded-xl bg-[#f1f4f0] group-hover:scale-110 transition-transform">
                          {pillar.icon}
                        </span>
                        <div>
                          <h3 className="text-sm font-bold text-[#181c1a] group-hover:text-[#004532] transition-colors leading-tight">
                            {pillar.name}
                          </h3>
                          <span className="text-[10px] font-bold text-[#5F6B7A] uppercase tracking-wider">
                            {pillar.status}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-black text-[#181c1a]">
                          {pillar.score} <span className="text-xs text-[#5F6B7A] font-normal">/ {pillar.max}</span>
                        </div>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full h-2 rounded-full bg-[#e1e3e0] overflow-hidden mb-3">
                      <div
                        className="h-full rounded-full transition-all duration-700"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: pillar.color
                        }}
                      />
                    </div>

                    {/* Primary KPI Badge */}
                    <div className="bg-[#f8faf6] rounded-xl p-2.5 border border-[#bec9c2]/30 mb-3 flex flex-col">
                      <span className="text-[9px] font-bold text-[#5F6B7A] uppercase tracking-wider">
                        {pillar.kpiLabel}
                      </span>
                      <span className="text-sm font-black text-[#004532] mt-0.5">
                        {pillar.primaryKpi}
                      </span>
                    </div>

                    {/* Sparkline & Insight Preview */}
                    <p className="text-xs text-[#3f4944] leading-relaxed line-clamp-3 mb-2 font-normal">
                      {pillar.insight}
                    </p>
                  </div>

                  {/* Card Footer CTA */}
                  <div className="pt-3 border-t border-[#e1e3e0]/60 flex items-center justify-between text-[11px] text-[#004532] font-bold group-hover:translate-x-0.5 transition-transform">
                    <span>Audit Formula</span>
                    <span>→</span>
                  </div>
                </article>
              );
            })}
          </div>

          {/* ─── BOTTOM ROW: 12-MONTH HISTORICAL TRAJECTORY & EXECUTIVE SNAPSHOT ─── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Historical Score Progression Chart & Retirement Trajectory */}
            <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-[#bec9c2]/50 shadow-sm flex flex-col justify-between">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
                <div>
                  <h3 className="text-base font-bold text-[#004532]">
                    {overviewChartTab === 'retirement' ? 'Retirement & FIRE Freedom Trajectory' : '12-Month Financial Health Trajectory'}
                  </h3>
                  <p className="text-xs text-[#5F6B7A] mt-0.5">
                    {overviewChartTab === 'retirement' 
                      ? 'Actuarial multi-bucket compounding & safe withdrawal journey to Age 95.'
                      : 'Historical balance sheet resilience and compound progress over time.'}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="bg-[#f1f4f0] p-1 rounded-xl flex items-center border border-[#bec9c2]/40 text-xs">
                    <button
                      type="button"
                      onClick={() => setOverviewChartTab('retirement')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        overviewChartTab === 'retirement' ? 'bg-[#004532] text-white shadow-xs' : 'text-[#5F6B7A] hover:text-[#181c1a]'
                      }`}
                    >
                      ⏳ Retirement Trajectory
                    </button>
                    <button
                      type="button"
                      onClick={() => setOverviewChartTab('finscore')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        overviewChartTab === 'finscore' ? 'bg-[#004532] text-white shadow-xs' : 'text-[#5F6B7A] hover:text-[#181c1a]'
                      }`}
                    >
                      📈 12M Score Wave
                    </button>
                  </div>
                  {overviewChartTab === 'retirement' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('retirement')}
                      className="text-xs font-bold text-[#004532] hover:underline cursor-pointer hidden sm:inline"
                    >
                      Cockpit View →
                    </button>
                  )}
                  {overviewChartTab === 'finscore' && (
                    <span className="px-2.5 py-1 rounded-lg bg-[#10b981]/15 text-[#065f46] text-xs font-bold">
                      12M Gain: {finScoreResult.yearlyGrowth >= 0 ? `+${finScoreResult.yearlyGrowth}` : finScoreResult.yearlyGrowth} pts
                    </span>
                  )}
                </div>
              </div>

              {overviewChartTab === 'retirement' ? (
                <RetirementFreedomGraph
                  rawDataset={rawDataset}
                  aggregates={aggregates}
                  variant="overview"
                  onNavigateToTab={setActiveTab}
                  onNavigateToSection={onNavigateToSection}
                  showToast={showToast}
                />
              ) : (
                <ScoreWaveChart
                  monthlyTimeline={finScoreResult.monthlyTimeline}
                  monthlyTrend={finScoreResult.monthlyTrend}
                  totalScore={finScoreResult.totalScore}
                  yearlyGrowth={finScoreResult.yearlyGrowth}
                  tier={tier}
                  aggregates={aggregates}
                  currencySymbol={currencySymbol}
                />
              )}
            </div>

            {/* Balance Sheet Coverage Summary Card */}
            <div className="bg-white rounded-2xl p-6 border border-[#bec9c2]/50 shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="text-base font-bold text-[#004532] mb-1">Balance Sheet Coverage</h3>
                <p className="text-xs text-[#5F6B7A] mb-4">Capital foundation monitored by FinScore.</p>

                <div className="flex flex-col gap-3">
                  <div className="flex justify-between items-center pb-2 border-b border-[#e1e3e0] text-xs">
                    <span className="text-[#5F6B7A]">Gross Family Assets</span>
                    <span className="font-bold text-[#181c1a]">{fmtCurr(aggregates.grossAssets, true)}</span>
                  </div>
                  <div className="flex justify-between items-center pb-2 border-b border-[#e1e3e0] text-xs">
                    <span className="text-[#5F6B7A]">Total Liabilities (Debt)</span>
                    <span className="font-bold text-[#181c1a]">
                      {aggregates.totalLiabilities === 0 ? `${currencySymbol}0 (Debt Free)` : fmtCurr(aggregates.totalLiabilities, true)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pb-2 border-b border-[#e1e3e0] text-xs">
                    <span className="text-[#5F6B7A]">Liquid Operating Reserves</span>
                    <span className="font-bold text-[#181c1a]">{fmtCurr(aggregates.liquidAssets, true)}</span>
                  </div>
                  <div className="flex justify-between items-center pb-2 border-b border-[#e1e3e0] text-xs">
                    <span className="text-[#5F6B7A]">Annual Living Burn</span>
                    <span className="font-bold text-[#181c1a]">{fmtCurr(aggregates.annualExpenses, true)}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs pt-1">
                    <span className="text-[#004532] font-bold">4% SWR Safe Income</span>
                    <span className="font-black text-[#004532]">{fmtCurr(aggregates.investableAssets * 0.04, true)} / yr</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('simulator')}
                className="mt-4 w-full py-2.5 rounded-xl bg-[#004532] text-white font-bold text-xs hover:bg-[#003426] transition-all cursor-pointer text-center"
              >
                Run "What-If" Optimizer →
              </button>
            </div>

          </div>

        </div>
      )}

      {/* ── TAB: DEDICATED RETIREMENT & FIRE FREEDOM ── */}
      {activeTab === 'retirement' && (
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-[#bec9c2]/50 shadow-sm flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#bec9c2]/40 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-2xl p-2 rounded-xl bg-[#f1f4f0]">⏳</span>
                <div>
                  <h2 className="text-2xl font-black text-[#004532] tracking-tight">
                    Retirement & FIRE Freedom Cockpit
                  </h2>
                  <p className="text-xs sm:text-sm text-[#5F6B7A] mt-0.5">
                    Actuarial multi-bucket compounding, 4% SWR passive cash flows, and Growing Annuity required corpus benchmarks to Age 95.
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1.5 rounded-xl bg-[#ecfdf5] border border-[#10b981]/40 text-[#065f46] text-xs font-black">
                Pillar 4: {finScoreResult.pillars.find(p => p.id === 'retirement')?.score || 20} / 20 Pts
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className="px-3 py-1.5 rounded-xl bg-[#f1f4f0] hover:bg-[#e1e3e0] text-[#181c1a] text-xs font-bold cursor-pointer transition-colors"
              >
                ← Back to 5 Pillars
              </button>
            </div>
          </div>

          <RetirementFreedomGraph
            rawDataset={rawDataset}
            aggregates={aggregates}
            variant="cockpit"
            onNavigateToTab={setActiveTab}
            onNavigateToSection={onNavigateToSection}
            showToast={showToast}
          />
        </div>
      )}

      {/* ── TAB 2: INTERACTIVE SPIDER / RADAR CHART ── */}
      {activeTab === 'radar' && (
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-[#bec9c2]/50 shadow-sm flex flex-col gap-8">
          
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#bec9c2]/40 pb-4">
            <div>
              <h2 className="text-2xl font-black text-[#004532] tracking-tight">
                Spider Radar Diagnostic Web
              </h2>
              <p className="text-xs sm:text-sm text-[#5F6B7A] mt-1">
                Visualizing multi-dimensional balance across all 5 financial health vectors compared to Top 10% Family Office benchmarks.
              </p>
            </div>
            <div className="flex items-center gap-3 flex-wrap text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#181c1a]">
                <span className="w-3 h-3 rounded-full bg-[#10b981]" /> Your Profile
              </span>
              <span className="inline-flex items-center gap-1.5 font-bold text-[#5F6B7A]">
                <span className="w-3 h-3 rounded-full bg-[#3b82f6]" /> Top 10% Peer Benchmark
              </span>
              <span className="inline-flex items-center gap-1.5 font-bold text-[#a8a29e]">
                <span className="w-3 h-3 rounded-full bg-[#d6d3d1]" /> Ideal Target (100%)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            
            {/* SVG Radar Polygon Visual */}
            <div className="lg:col-span-7 flex items-center justify-center p-4">
              <svg className="w-full max-w-[380px] h-[340px]" viewBox="0 0 280 280">
                {/* Concentric Grid Rings */}
                {[0.25, 0.5, 0.75, 1.0].map((level) => {
                  const ringRadius = 95 * level;
                  const ringGeo = generateRadarVertices(finScoreResult.pillars, ringRadius, 140, 140);
                  return (
                    <polygon
                      key={level}
                      points={ringGeo.targetPolygon}
                      fill={level === 1.0 ? 'rgba(0,69,50,0.02)' : 'none'}
                      stroke="rgba(190, 201, 194, 0.5)"
                      strokeWidth="1"
                      strokeDasharray={level < 1.0 ? '2 3' : undefined}
                    />
                  );
                })}

                {/* Axis Radial Lines */}
                {radarGeometry.axisLines.map((axis, i) => (
                  <line
                    key={i}
                    x1={axis.x1}
                    y1={axis.y1}
                    x2={axis.x2}
                    y2={axis.y2}
                    stroke="rgba(190, 201, 194, 0.6)"
                    strokeWidth="1.2"
                  />
                ))}

                {/* Benchmark Top 10% Polygon */}
                <polygon
                  points={radarGeometry.benchmarkPolygon}
                  fill="rgba(59, 130, 246, 0.12)"
                  stroke="#3b82f6"
                  strokeWidth="1.8"
                  strokeDasharray="4 3"
                />

                {/* User Live Polygon */}
                <polygon
                  points={radarGeometry.userPolygon}
                  fill="rgba(16, 185, 129, 0.28)"
                  stroke="#004532"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />

                {/* Dimension Text Labels */}
                {radarGeometry.axisLabels.map((lbl, i) => (
                  <g key={i}>
                    <text
                      x={lbl.x}
                      y={lbl.y - 4}
                      textAnchor={lbl.align}
                      fontSize="10"
                      fontWeight="800"
                      fill="#004532"
                    >
                      {lbl.label}
                    </text>
                    <text
                      x={lbl.x}
                      y={lbl.y + 8}
                      textAnchor={lbl.align}
                      fontSize="9"
                      fontWeight="600"
                      fill="#5F6B7A"
                    >
                      {lbl.score}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            {/* Radar Dimension Explanations */}
            <div className="lg:col-span-5 flex flex-col gap-3">
              <h3 className="text-sm font-black text-[#004532] uppercase tracking-wider mb-1">
                Dimension Balance Matrix
              </h3>
              {finScoreResult.pillars.map((pillar) => (
                <div
                  key={pillar.id}
                  onClick={() => setSelectedPillar(pillar)}
                  className="p-3.5 rounded-xl border border-[#bec9c2]/40 bg-[#f8faf6] hover:bg-[#f1f4f0] transition-colors cursor-pointer flex justify-between items-center"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">{pillar.icon}</span>
                    <div>
                      <div className="text-xs font-bold text-[#181c1a]">{pillar.name}</div>
                      <div className="text-[10px] text-[#5F6B7A]">{pillar.kpiLabel}: {pillar.primaryKpi}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-black text-[#004532]">{pillar.score} / 20</div>
                    <span className="text-[9px] font-bold text-[#10b981]">{pillar.status}</span>
                  </div>
                </div>
              ))}
            </div>

          </div>

        </div>
      )}

      {/* ── TAB 3: "WHAT-IF" SCENARIO SIMULATOR (GROUNDBREAKING INNOVATION) ── */}
      {activeTab === 'simulator' && (
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-[#bec9c2]/50 shadow-sm flex flex-col gap-8">
          
          {/* Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#bec9c2]/40 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#10b981]/15 text-[#065f46] text-[10px] font-black uppercase">
                  Interactive Optimization Engine
                </span>
                <span className="text-xs font-bold text-[#5F6B7A]">Real-Time Sensitivity Model</span>
              </div>
              <h2 className="text-2xl font-black text-[#004532] tracking-tight mt-1">
                "What-If" Financial Health Simulator
              </h2>
              <p className="text-xs text-[#5F6B7A] mt-1">
                Test how proactive family office decisions (increasing SIPs, cash reserve injections, or debt pre-payments) directly improve your FinScore.
              </p>
            </div>

            {/* Score Comparison Display */}
            <div className="flex items-center gap-4 bg-[#002d1f] text-white p-4 rounded-xl border border-[#004532]">
              <div className="text-left">
                <div className="text-[10px] uppercase font-bold text-white/60">Current</div>
                <div className="text-2xl font-black text-white/80">{finScoreResult.totalScore}</div>
              </div>
              <span className="text-2xl font-thin text-white/40">→</span>
              <div className="text-left">
                <div className="text-[10px] uppercase font-bold text-[#a7f3d0]">Simulated</div>
                <div className="text-3xl font-black text-[#10b981] flex items-baseline gap-1">
                  {simulatedResult.totalScore}
                  {scoreDelta > 0 && (
                    <span className="text-xs font-black text-[#fef08a] bg-white/20 px-1.5 py-0.5 rounded">
                      +{scoreDelta} pts
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Simulator Controls & Live Output Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            
            {/* Left Column: Interactive Sliders */}
            <div className="flex flex-col gap-6 bg-[#f8faf6] p-6 rounded-2xl border border-[#bec9c2]/40">
              <h3 className="text-sm font-black text-[#004532] uppercase tracking-wider">
                Adjust Strategic Levers
              </h3>

              {/* Slider 1: Monthly SIP / Equity Uplift */}
              <div className="flex flex-col gap-2">
                <div className="flex justify-between items-center text-xs">
                  <label className="font-bold text-[#181c1a] flex items-center gap-1.5">
                    <span>📈</span> Monthly Systematic Investment (SIP) Uplift
                  </label>
                  <span className="font-black text-[#004532] bg-white px-2 py-0.5 rounded border border-[#bec9c2]/30">
                    +{currencySymbol}{simParams.monthlySipUplift.toLocaleString(isUS ? 'en-US' : 'en-IN')}/mo
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="200000"
                  step="5000"
                  value={simParams.monthlySipUplift}
                  onChange={(e) => setSimParams({ ...simParams, monthlySipUplift: Number(e.target.value) })}
                  className="w-full accent-[#004532] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-[#5F6B7A]">
                  <span>{currencySymbol}0</span>
                  <span>{isUS ? `${currencySymbol}100,000` : '₹1,00,000'}</span>
                  <span>{isUS ? `${currencySymbol}200,000 / mo` : '₹2,00,000 / mo'}</span>
                </div>
              </div>

              {/* Slider 2: Emergency Cash Reserve Injection */}
              <div className="flex flex-col gap-2">
                <div className="flex justify-between items-center text-xs">
                  <label className="font-bold text-[#181c1a] flex items-center gap-1.5">
                    <span>💧</span> Liquid Emergency Buffer Top-Up
                  </label>
                  <span className="font-black text-[#004532] bg-white px-2 py-0.5 rounded border border-[#bec9c2]/30">
                    +{isUS ? `${currencySymbol}${(simParams.liquidReserveInjection / 1000).toFixed(0)}K` : `₹${(simParams.liquidReserveInjection / 100000).toFixed(1)} Lakh`}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="5000000"
                  step="100000"
                  value={simParams.liquidReserveInjection}
                  onChange={(e) => setSimParams({ ...simParams, liquidReserveInjection: Number(e.target.value) })}
                  className="w-full accent-[#004532] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-[#5F6B7A]">
                  <span>{currencySymbol}0</span>
                  <span>{isUS ? `${currencySymbol}250K` : '₹25 Lakh'}</span>
                  <span>{isUS ? `${currencySymbol}500K` : '₹50 Lakh'}</span>
                </div>
              </div>

              {/* Slider 3: Debt Prepayment Reduction */}
              <div className="flex flex-col gap-2">
                <div className="flex justify-between items-center text-xs">
                  <label className="font-bold text-[#181c1a] flex items-center gap-1.5">
                    <span>💳</span> Debt Prepayment & Elimination
                  </label>
                  <span className="font-black text-[#004532] bg-white px-2 py-0.5 rounded border border-[#bec9c2]/30">
                    {simParams.debtReductionPct}% of Debt
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="10"
                  value={simParams.debtReductionPct}
                  onChange={(e) => setSimParams({ ...simParams, debtReductionPct: Number(e.target.value) })}
                  className="w-full accent-[#004532] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-[#5F6B7A]">
                  <span>0%</span>
                  <span>50%</span>
                  <span>100% (Debt Free)</span>
                </div>
              </div>

              {/* Slider 4: Physical to Liquid Equity Rebalance */}
              <div className="flex flex-col gap-2">
                <div className="flex justify-between items-center text-xs">
                  <label className="font-bold text-[#181c1a] flex items-center gap-1.5">
                    <span>⚖️</span> Rebalance Illiquid Assets into Diversified Equity
                  </label>
                  <span className="font-black text-[#004532] bg-white px-2 py-0.5 rounded border border-[#bec9c2]/30">
                    {simParams.equityRebalancePct}% Shift
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="30"
                  step="5"
                  value={simParams.equityRebalancePct}
                  onChange={(e) => setSimParams({ ...simParams, equityRebalancePct: Number(e.target.value) })}
                  className="w-full accent-[#004532] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-[#5F6B7A]">
                  <span>0%</span>
                  <span>15%</span>
                  <span>30% Rebalanced</span>
                </div>
              </div>

              {/* Reset Controls */}
              <button
                type="button"
                onClick={() => setSimParams({ monthlySipUplift: 0, liquidReserveInjection: 0, debtReductionPct: 0, equityRebalancePct: 0 })}
                className="w-full py-2 rounded-xl bg-white border border-[#bec9c2] text-[#5F6B7A] hover:text-[#181c1a] text-xs font-bold transition-all cursor-pointer"
              >
                ↺ Reset All Levers to Zero
              </button>
            </div>

            {/* Right Column: Pillar-by-Pillar Sensitivity Comparison */}
            <div className="flex flex-col gap-4">
              <h3 className="text-sm font-black text-[#004532] uppercase tracking-wider">
                Simulated Impact Breakdown
              </h3>

              <div className="flex flex-col gap-3">
                {simulatedResult.pillars.map((simPillar) => {
                  const basePillar = finScoreResult.pillars.find(p => p.id === simPillar.id) || simPillar;
                  const delta = simPillar.score - basePillar.score;

                  return (
                    <div key={simPillar.id} className="p-4 rounded-xl bg-[#f8faf6] border border-[#bec9c2]/40 flex flex-col gap-2">
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                          <span className="text-lg">{simPillar.icon}</span>
                          <span className="text-xs font-bold text-[#181c1a]">{simPillar.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-[#5F6B7A]">{basePillar.score}/20</span>
                          <span className="text-xs font-black text-[#004532]">→ {simPillar.score}/20</span>
                          {delta > 0 && (
                            <span className="px-2 py-0.5 rounded bg-[#10b981]/20 text-[#065f46] text-[10px] font-black">
                              +{delta} pts
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="w-full h-2 rounded-full bg-[#e1e3e0] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${(simPillar.score / 20) * 100}%`,
                            backgroundColor: simPillar.color
                          }}
                        />
                      </div>

                      <div className="text-[10px] text-[#5F6B7A] flex justify-between">
                        <span>Simulated KPI: {simPillar.primaryKpi}</span>
                        <span className="font-bold text-[#004532]">{simPillar.status}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-4 rounded-xl bg-[#004532]/10 border border-[#004532]/20 text-xs text-[#004532] font-semibold">
                💡 <strong>Advisor Note:</strong> This sensitivity model applies compounding returns at 8% p.a. on SIP adjustments and accounts for debt service elimination.
              </div>
            </div>

          </div>

        </div>
      )}

      {/* ── TAB 4: AI STRATEGY PLAYBOOK (RANKED ACTION ITEMS) ── */}
      {activeTab === 'playbook' && (
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-[#bec9c2]/50 shadow-sm flex flex-col gap-6">
          
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-[#bec9c2]/40 pb-4">
            <div>
              <h2 className="text-2xl font-black text-[#004532] tracking-tight">
                AI Wealth Optimization Playbook
              </h2>
              <p className="text-xs sm:text-sm text-[#5F6B7A] mt-1">
                Ranked recommendations and high-impact interventions to systematically advance your FinScore.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#10b981]/15 text-[#065f46] text-xs font-black">
              {finScoreResult.recommendations.length} Actionable Levers
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {finScoreResult.recommendations.map((rec) => (
              <div
                key={rec.id}
                className="bg-[#f8faf6] rounded-2xl p-5 border border-[#bec9c2]/50 hover:border-[#004532]/40 transition-all flex flex-col justify-between shadow-xs"
              >
                <div>
                  <div className="flex justify-between items-start gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl p-2 rounded-xl bg-white shadow-xs">{rec.icon}</span>
                      <div>
                        <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                          rec.priority === 'HIGH' ? 'bg-[#ba1a1a]/15 text-[#ba1a1a]' : 'bg-[#725c00]/15 text-[#725c00]'
                        }`}>
                          Priority: {rec.priority}
                        </span>
                        <h4 className="text-sm font-bold text-[#181c1a] mt-1">{rec.title}</h4>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-xl bg-[#004532] text-white text-xs font-black whitespace-nowrap">
                      +{rec.points} pts
                    </span>
                  </div>

                  <p className="text-xs text-[#3f4944] leading-relaxed mb-4">
                    {rec.detail}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#bec9c2]/30 flex justify-between items-center">
                  <span className="text-[10px] font-bold text-[#5F6B7A] uppercase">{rec.impact}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (onNavigateToSection && rec.targetSection) {
                        onNavigateToSection(rec.targetSection);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#004532] text-white text-xs font-bold hover:bg-[#003426] transition-colors cursor-pointer"
                  >
                    {rec.cta} →
                  </button>
                </div>
              </div>
            ))}
          </div>

        </div>
      )}

      {/* ─── 3. MATHEMATICAL AUDIT & BENCHMARK MODAL ─── */}
      {selectedPillar && (typeof document !== 'undefined' && document.body ? createPortal(
        <div 
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 md:p-6 overflow-y-auto overscroll-contain"
      style={{
        zIndex: 9999,
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 31, 21, 0.72)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
      onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedPillar(null);
          }}
    >

          <div
            className={`relative bg-white rounded-2xl sm:rounded-3xl ${selectedPillar.id === 'retirement' ? 'max-w-4xl' : 'max-w-2xl'} w-full shadow-2xl border border-[#bec9c2]/40 flex flex-col max-h-[92vh] overflow-hidden z-10 my-auto animate-fadeIn`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 sm:p-6 border-b border-[#bec9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <span className="text-3xl p-2 rounded-2xl bg-[#004532]/10 border border-[#004532]/20">{selectedPillar.icon}</span>
                <div>
                  <h3 className="text-xl sm:text-2xl font-black text-[#002d1f] tracking-tight m-0">{selectedPillar.name} Audit</h3>
                  <p className="text-xs text-[#5F6B7A] mt-0.5">Mathematical methodology & database input transparency</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPillar(null)}
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-xl">close</span>
              </button>
            </div>

            <div className="p-6 sm:p-8 overflow-y-auto flex-1 custom-scrollbar overscroll-contain flex flex-col gap-6">
              {/* Score & Formula Box */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center bg-[#f8faf6] p-4 rounded-2xl border border-[#bec9c2]/40">
                <div className="flex flex-col items-center justify-center text-center p-2 border-r border-[#bec9c2]/40 last:border-none">
                  <span className="text-3xl font-black text-[#004532]">
                    {selectedPillar.score} <span className="text-sm font-normal text-[#5F6B7A]">/ {selectedPillar.max}</span>
                  </span>
                  <span className="text-[10px] uppercase font-bold text-[#5F6B7A] mt-1">Pillar Points</span>
                </div>
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <span className="text-[10px] uppercase font-bold text-[#5F6B7A] tracking-wider">Formula Rule</span>
                  <p className="text-xs font-mono font-bold text-[#181c1a] bg-white p-2 rounded-xl border border-[#bec9c2]/30">
                    {selectedPillar.formulaText}
                  </p>
                </div>
              </div>

              {/* If Pillar is Retirement, render Interactive Retirement & FIRE Graph */}
              {selectedPillar.id === 'retirement' && (
                <div className="flex flex-col gap-3">
                  <div className="flex justify-between items-center">
                    <h4 className="text-xs font-black text-[#004532] uppercase tracking-wider">
                      Actuarial Retirement & FIRE Freedom Trajectory
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPillar(null);
                        setActiveTab('retirement');
                      }}
                      className="text-xs font-bold text-[#004532] hover:underline cursor-pointer"
                    >
                      Open Full Cockpit View →
                    </button>
                  </div>
                  <div className="border border-[#bec9c2]/40 rounded-2xl p-4 bg-[#f8faf6]">
                    <RetirementFreedomGraph
                      rawDataset={rawDataset}
                      aggregates={aggregates}
                      variant="modal"
                      onNavigateToTab={(tab) => {
                        setSelectedPillar(null);
                        setActiveTab(tab);
                      }}
                      onNavigateToSection={onNavigateToSection}
                      showToast={showToast}
                    />
                  </div>
                </div>
              )}

              {/* Inputs from DB Table */}
              <div>
                <h4 className="text-xs font-black text-[#004532] uppercase tracking-wider mb-2">Live Database Metrics</h4>
                <div className="grid grid-cols-2 gap-3">
                  {selectedPillar.metrics.map((m, idx) => (
                    <div key={idx} className="bg-[#f8faf6] p-3 rounded-xl border border-[#bec9c2]/40 flex justify-between items-center text-xs">
                      <span className="text-[#5F6B7A]">{m.label}</span>
                      <span className="font-black text-[#181c1a]">
                        {typeof m.value === 'number' ? fmtCurr(m.value, true) : m.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Advisory Strategy & Recommendation */}
              <div className="bg-[#004532]/5 p-4 rounded-2xl border border-[#004532]/20 flex flex-col gap-1.5">
                <span className="text-[10px] uppercase font-black text-[#004532] tracking-wider">Advisor Action Plan</span>
                <p className="text-xs text-[#181c1a] leading-relaxed m-0">
                  {selectedPillar.recommendation}
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 sm:px-6 bg-[#f8faf6] border-t border-[#bec9c2]/30 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setSelectedPillar(null)}
                className="px-6 py-2.5 rounded-xl bg-[#004532] hover:bg-[#002d1f] text-white font-bold text-xs transition-colors cursor-pointer border-none shadow-sm"
              >
                Dismiss Audit
              </button>
            </div>
          </div>
        </div>,
        document.body
      ) : null)}

      {/* ─── 4. EXECUTIVE PRINT / PDF BRIEFING MODAL ─── */}
      {showPrintModal && (typeof document !== 'undefined' && document.body ? createPortal(
        <div 
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 md:p-6 overflow-y-auto overscroll-contain"
      style={{
        zIndex: 9999,
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 31, 21, 0.72)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
      onClick={(e) => {
            if (e.target === e.currentTarget) setShowPrintModal(false);
          }}
    >

          <div
            className="relative bg-white rounded-2xl sm:rounded-3xl max-w-3xl w-full shadow-2xl border border-[#bec9c2]/40 flex flex-col max-h-[92vh] overflow-hidden z-10 my-auto animate-fadeIn"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 sm:p-6 border-b border-[#bec9c2]/30 bg-gradient-to-r from-[#f8faf6] via-white to-[#f0fdf4] flex justify-between items-center shrink-0">
              <div>
                <div className="text-[10px] font-black uppercase text-[#004532] tracking-widest">MyCFO Private Office</div>
                <h2 className="text-xl sm:text-2xl font-black text-[#002d1f] m-0 tracking-tight">Executive Financial Health Briefing</h2>
                <p className="text-xs text-[#5F6B7A] mt-0.5">Generated on {new Date().toLocaleDateString(getRegionLocale(), { dateStyle: 'full' })}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition-colors border-none cursor-pointer shrink-0"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-xl">close</span>
              </button>
            </div>

            <div className="p-6 sm:p-8 overflow-y-auto flex-1 custom-scrollbar overscroll-contain flex flex-col gap-6">
              {/* Printable Snapshot Summary */}
              <div className="grid grid-cols-3 gap-4 bg-[#f8faf6] p-4 rounded-2xl border border-[#bec9c2]/40 text-center">
                <div>
                  <div className="text-[10px] uppercase font-bold text-[#5F6B7A]">FinScore Index</div>
                  <div className="text-3xl font-black text-[#004532] mt-1">{finScoreResult.totalScore}/100</div>
                  <div className="text-[10px] font-bold text-[#10b981]">{tier.label}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase font-bold text-[#5F6B7A]">Total Net Worth</div>
                  <div className="text-2xl font-black text-[#181c1a] mt-1">{fmtCurr(aggregates.netWorth, true)}</div>
                  <div className="text-[10px] text-[#5F6B7A]">Liquid: {fmtCurr(aggregates.liquidAssets, true)}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase font-bold text-[#5F6B7A]">Freedom Multiple</div>
                  <div className="text-2xl font-black text-[#004532] mt-1">{aggregates.freedomMultiple.toFixed(1)}x</div>
                  <div className="text-[10px] text-[#5F6B7A]">4% SWR Safe</div>
                </div>
              </div>

              {/* Pillar Breakdown Table */}
              <div>
                <h4 className="text-xs font-black text-[#004532] uppercase tracking-wider mb-2">5-Pillar Score Breakdown</h4>
                <div className="overflow-x-auto border border-[#bec9c2]/30 rounded-2xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#bec9c2]/30 bg-[#f8faf6] text-[#5F6B7A]">
                        <th className="py-2.5 px-3">Pillar</th>
                        <th className="py-2.5 px-3">Score</th>
                        <th className="py-2.5 px-3">Primary Metric</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {finScoreResult.pillars.map((p) => (
                        <tr key={p.id} className="border-b border-[#e1e3e0] last:border-none">
                          <td className="py-2.5 px-3 font-bold text-[#181c1a] flex items-center gap-1.5">
                            <span>{p.icon}</span> {p.name}
                          </td>
                          <td className="py-2.5 px-3 font-black text-[#004532]">{p.score} / 20</td>
                          <td className="py-2.5 px-3 text-[#3f4944]">{p.primaryKpi}</td>
                          <td className="py-2.5 px-3 font-bold text-[#10b981]">{p.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="p-4 sm:px-6 bg-[#f8faf6] border-t border-[#bec9c2]/30 flex justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2.5 rounded-xl bg-[#004532] hover:bg-[#002d1f] text-white font-bold text-xs transition-colors cursor-pointer border-none shadow-sm flex items-center gap-2"
              >
                <span>🖨️</span> Print / Save to PDF
              </button>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="px-5 py-2.5 rounded-xl bg-gray-200 hover:bg-gray-300 text-[#181c1a] font-bold text-xs transition-colors cursor-pointer border-none"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      ) : null)}

    </div>
  );
}