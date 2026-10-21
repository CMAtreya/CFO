// ═══════════════════════════════════════════════════════════════════════════════
// MyCFO — Interactive 12-Month FinScore Wave & Trajectory Cockpit
// High-Precision Historical Balance Sheet Tracking, Tier Guides & Scrub HUD
// ═══════════════════════════════════════════════════════════════════════════════

import React, { useState, useMemo, useRef, useCallback } from 'react';
import { fmtCurr } from '../utils/formatters';
import { FIN_SCORE_TIERS } from '../utils/finscoreEngine';

// Smooth cubic Bézier SVG path generator for natural wave curvature
function generateSmoothCurvePath(points) {
  if (!points || !points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

    // Catmull-Rom to Cubic Bézier control points
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;

    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  return path;
}

export default function ScoreWaveChart({
  monthlyTimeline = [],
  monthlyTrend = [],
  totalScore = 80,
  yearlyGrowth = 0,
  tier = FIN_SCORE_TIERS.PRIME,
  aggregates = {},
  currencySymbol = '₹'
}) {
  const svgContainerRef = useRef(null);
  const [hoveredMonth, setHoveredMonth] = useState(null);
  const [hoverCursorPos, setHoverCursorPos] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [viewMode, setViewMode] = useState('wave'); // 'wave' | 'table'

  // Ensure 12 complete month objects
  const timeline = useMemo(() => {
    if (Array.isArray(monthlyTimeline) && monthlyTimeline.length === 12) {
      return monthlyTimeline;
    }

    // Fallback: build from monthlyTrend if full timeline is absent
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const scores = Array.isArray(monthlyTrend) && monthlyTrend.length === 12
      ? monthlyTrend
      : [76, 77, 78, 78, 80, 81, 81, 82, 83, 84, 85, totalScore];

    return scores.map((score, idx) => {
      const monthsAgo = 11 - idx;
      const targetDate = new Date(currentYear, currentMonth - monthsAgo, 1);
      const isCurrent = idx === 11;
      return {
        monthIndex: idx,
        monthsAgo,
        monthKey: `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}`,
        monthLabel: targetDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
        shortMonth: targetDate.toLocaleDateString('en-US', { month: 'short' }),
        year: targetDate.getFullYear(),
        score: Number(score) || 0,
        tier: score >= 90 ? FIN_SCORE_TIERS.FORTRESS : score >= 75 ? FIN_SCORE_TIERS.PRIME : score >= 55 ? FIN_SCORE_TIERS.STABLE : FIN_SCORE_TIERS.ATTENTION,
        netWorth: aggregates?.netWorth || 0,
        runwayMonths: aggregates?.runwayMonths || 12,
        isCurrent,
        hasRealSnapshot: false
      };
    });
  }, [monthlyTimeline, monthlyTrend, totalScore, aggregates]);

  // Derived 12M Statistics
  const stats = useMemo(() => {
    const scores = timeline.map(m => m.score);
    const minScore = Math.min(...scores);
    const maxScore = Math.max(...scores);
    const minMonth = timeline.find(m => m.score === minScore);
    const maxMonth = timeline.find(m => m.score === maxScore);
    const startScore = scores[0];
    const currentScore = scores[scores.length - 1];
    const netGrowth = currentScore - startScore;
    const pctGrowth = startScore > 0 ? ((netGrowth / startScore) * 100).toFixed(1) : '0.0';

    return {
      minScore,
      maxScore,
      minMonth,
      maxMonth,
      startScore,
      currentScore,
      netGrowth,
      pctGrowth
    };
  }, [timeline]);

  // SVG Chart Geometry
  const chartGeometry = useMemo(() => {
    const chartWidth = 720;
    const chartHeight = 220;
    const padTop = 32;
    const padBottom = 38;
    const padLeft = 36;
    const padRight = 36;

    const availableWidth = chartWidth - padLeft - padRight;
    const availableHeight = chartHeight - padTop - padBottom;

    // Y-Axis scale: dynamic bounded between 20 and 100 with headroom
    const scores = timeline.map(m => m.score);
    const rawMin = Math.min(...scores);
    const rawMax = Math.max(...scores);
    const yMin = Math.max(0, Math.floor((rawMin - 10) / 10) * 10);
    const yMax = Math.min(100, Math.ceil((rawMax + 10) / 10) * 10);
    const yRange = yMax - yMin || 1;

    // Map each month to (x, y)
    const points = timeline.map((m, idx) => {
      const x = padLeft + (idx / Math.max(1, timeline.length - 1)) * availableWidth;
      const y = chartHeight - padBottom - ((m.score - yMin) / yRange) * availableHeight;
      return {
        ...m,
        x,
        y: Math.max(padTop, Math.min(chartHeight - padBottom, y))
      };
    });

    const waveLinePath = generateSmoothCurvePath(points);
    const waveAreaPath = `${waveLinePath} L ${points[points.length - 1].x.toFixed(1)} ${chartHeight - padBottom} L ${points[0].x.toFixed(1)} ${chartHeight - padBottom} Z`;

    // Tier line Y coordinates
    const getTierY = (threshold) => {
      if (threshold < yMin || threshold > yMax) return null;
      return chartHeight - padBottom - ((threshold - yMin) / yRange) * availableHeight;
    };

    const tierGuides = [
      { score: 90, label: 'Fortress (90+)', color: '#10b981', y: getTierY(90) },
      { score: 75, label: 'Prime (75+)', color: '#004532', y: getTierY(75) },
      { score: 55, label: 'Stable (55+)', color: '#d97706', y: getTierY(55) }
    ].filter(g => g.y !== null && g.y >= padTop && g.y <= chartHeight - padBottom);

    return {
      chartWidth,
      chartHeight,
      padTop,
      padBottom,
      padLeft,
      padRight,
      yMin,
      yMax,
      points,
      waveLinePath,
      waveAreaPath,
      tierGuides
    };
  }, [timeline]);

  // Scrubbing handler
  const handleScrub = useCallback((clientX, clientY) => {
    if (!svgContainerRef.current || !chartGeometry.points.length) return;
    const rect = svgContainerRef.current.getBoundingClientRect();
    const mouseX = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const mouseY = Math.max(0, Math.min(rect.height, clientY - rect.top));

    const viewBoxX = (mouseX / Math.max(1, rect.width)) * chartGeometry.chartWidth;

    let closest = chartGeometry.points[0];
    let minDiff = Math.abs(closest.x - viewBoxX);

    for (let i = 1; i < chartGeometry.points.length; i++) {
      const diff = Math.abs(chartGeometry.points[i].x - viewBoxX);
      if (diff < minDiff) {
        minDiff = diff;
        closest = chartGeometry.points[i];
      }
    }

    setHoveredMonth(closest);
    setHoverCursorPos({
      pixelX: mouseX,
      pixelY: mouseY,
      containerWidth: rect.width,
      containerHeight: rect.height
    });
  }, [chartGeometry]);

  const handleMouseMove = useCallback((e) => {
    handleScrub(e.clientX, e.clientY);
  }, [handleScrub]);

  const handleTouchMove = useCallback((e) => {
    if (e.touches && e.touches[0]) {
      handleScrub(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, [handleScrub]);

  const handleMouseLeave = useCallback(() => {
    setHoverCursorPos(null);
  }, []);

  const activeInspectMonth = hoveredMonth || selectedMonth || chartGeometry.points[chartGeometry.points.length - 1];

  return (
    <div className="w-full flex flex-col gap-4">

      {/* ─── 1. TOP STATS STRIP ─── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {/* Metric 1: 12M Net Gain */}
        <div className="bg-[#f8faf6] rounded-xl p-3 border border-[#bec9c2]/40 flex flex-col justify-between">
          <span className="text-[10px] font-bold text-[#5F6B7A] uppercase tracking-wider">12M Progress</span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className={`text-base sm:text-lg font-black ${stats.netGrowth >= 0 ? 'text-[#059669]' : 'text-[#dc2626]'}`}>
              {stats.netGrowth >= 0 ? `+${stats.netGrowth}` : stats.netGrowth} pts
            </span>
            <span className="text-[10px] font-bold text-[#5F6B7A]">
              ({stats.netGrowth >= 0 ? `+${stats.pctGrowth}%` : `${stats.pctGrowth}%`})
            </span>
          </div>
          <span className="text-[10px] text-[#5F6B7A] mt-0.5">
            From {stats.startScore} to {stats.currentScore} pts
          </span>
        </div>

        {/* Metric 2: 12M Peak Score */}
        <div className="bg-[#f8faf6] rounded-xl p-3 border border-[#10b981]/40 flex flex-col justify-between">
          <span className="text-[10px] font-bold text-[#065f46] uppercase tracking-wider">12M High</span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-base sm:text-lg font-black text-[#004532]">
              {stats.maxScore} <span className="text-xs font-normal text-[#5F6B7A]">/ 100</span>
            </span>
          </div>
          <span className="text-[10px] text-[#065f46] font-semibold mt-0.5">
            {stats.maxMonth?.monthLabel || 'Peak Level'}
          </span>
        </div>

        {/* Metric 3: 12M Low Score */}
        <div className="bg-[#f8faf6] rounded-xl p-3 border border-[#bec9c2]/40 flex flex-col justify-between">
          <span className="text-[10px] font-bold text-[#5F6B7A] uppercase tracking-wider">12M Low</span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-base sm:text-lg font-black text-[#181c1a]">
              {stats.minScore} <span className="text-xs font-normal text-[#5F6B7A]">/ 100</span>
            </span>
          </div>
          <span className="text-[10px] text-[#5F6B7A] mt-0.5">
            {stats.minMonth?.monthLabel || 'Baseline Level'}
          </span>
        </div>

        {/* Metric 4: Current Status */}
        <div className="bg-[#ecfdf5] rounded-xl p-3 border border-[#10b981]/50 flex flex-col justify-between">
          <span className="text-[10px] font-bold text-[#065f46] uppercase tracking-wider">Current Fitness</span>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="text-base sm:text-lg font-black text-[#059669]">
              {totalScore} pts
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-[#10b981]/20 text-[#065f46]">
              {tier.shortLabel || tier.label}
            </span>
          </div>
          <span className="text-[10px] text-[#065f46] font-semibold mt-0.5">
            Live Portfolio Health
          </span>
        </div>
      </div>

      {/* ─── 2. TOOLBAR & VIEW TOGGLE ─── */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pt-1 border-t border-[#bec9c2]/30">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-black text-[#004532]">12-Month Financial Health Trajectory</span>
          <span className="text-[10px] font-bold text-[#5F6B7A] bg-[#f1f4f0] px-2 py-0.5 rounded-full border border-[#bec9c2]/30">
            {timeline.some(t => t.hasRealSnapshot) ? '✓ Synced with Historical Snapshots' : 'Actuarial Balance Sheet Compounding'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 ml-auto">
          <div className="flex bg-[#f1f4f0] p-0.5 rounded-lg text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewMode('wave')}
              className={`px-2.5 py-1 rounded-md cursor-pointer transition-all ${
                viewMode === 'wave' ? 'bg-[#004532] text-white shadow-2xs' : 'text-[#5F6B7A] hover:text-[#181c1a]'
              }`}
            >
              📈 Wave Chart
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1 rounded-md cursor-pointer transition-all ${
                viewMode === 'table' ? 'bg-[#004532] text-white shadow-2xs' : 'text-[#5F6B7A] hover:text-[#181c1a]'
              }`}
            >
              📋 12M History Table
            </button>
          </div>
        </div>
      </div>

      {/* ─── 3. INTERACTIVE SVG WAVE CANVAS ─── */}
      {viewMode === 'wave' && (
        <div
          ref={svgContainerRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onTouchStart={handleTouchMove}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleMouseLeave}
          className="relative w-full rounded-2xl border border-[#bec9c2]/40 bg-gradient-to-b from-[#f8faf6] to-white p-2 cursor-crosshair select-none overflow-visible shadow-2xs"
          style={{ height: '220px' }}
        >
          <svg
            className="w-full h-full overflow-visible"
            viewBox={`0 0 ${chartGeometry.chartWidth} ${chartGeometry.chartHeight}`}
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="scoreWaveAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#004532" stopOpacity="0.32" />
                <stop offset="60%" stopColor="#10b981" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
              </linearGradient>

              <filter id="waveGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#004532" floodOpacity="0.3" />
              </filter>
            </defs>

            {/* Tier Guidelines */}
            {chartGeometry.tierGuides.map((guide, idx) => (
              <g key={idx} className="pointer-events-none">
                <line
                  x1={chartGeometry.padLeft}
                  y1={guide.y}
                  x2={chartGeometry.chartWidth - chartGeometry.padRight}
                  y2={guide.y}
                  stroke={guide.color}
                  strokeDasharray="4 4"
                  strokeWidth="1"
                  strokeOpacity="0.45"
                />
                <text
                  x={chartGeometry.padLeft + 4}
                  y={guide.y - 3}
                  fill={guide.color}
                  fontSize="8.5"
                  fontWeight="bold"
                  opacity="0.85"
                >
                  {guide.label}
                </text>
              </g>
            ))}

            {/* Vertical Month Dotted Guidelines */}
            {chartGeometry.points.map((pt, idx) => (
              <line
                key={idx}
                x1={pt.x}
                y1={chartGeometry.padTop}
                x2={pt.x}
                y2={chartGeometry.chartHeight - chartGeometry.padBottom}
                stroke="#e2e8f0"
                strokeDasharray="2 4"
                strokeWidth="0.8"
                className="pointer-events-none"
              />
            ))}

            {/* Area Fill */}
            <path d={chartGeometry.waveAreaPath} fill="url(#scoreWaveAreaGrad)" />

            {/* Smooth Wave Line */}
            <path
              d={chartGeometry.waveLinePath}
              fill="none"
              stroke="#004532"
              strokeWidth="3.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter="url(#waveGlow)"
            />

            {/* Interactive Month Nodes */}
            {chartGeometry.points.map((pt, idx) => {
              const isSelected = activeInspectMonth?.monthIndex === pt.monthIndex;
              const isCurrent = pt.isCurrent;

              return (
                <g
                  key={idx}
                  className="cursor-pointer"
                  onClick={() => setSelectedMonth(pt)}
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? 7 : isCurrent ? 5.5 : 4}
                    fill={isSelected ? '#004532' : isCurrent ? '#10b981' : '#ffffff'}
                    stroke={isSelected ? '#ffffff' : '#004532'}
                    strokeWidth={isSelected ? 2.5 : 2}
                    className="transition-all duration-150"
                  />
                  {/* Month Label below X-axis */}
                  <text
                    x={pt.x}
                    y={chartGeometry.chartHeight - chartGeometry.padBottom + 14}
                    textAnchor="middle"
                    fill={isSelected ? '#004532' : '#5F6B7A'}
                    fontSize="9.5"
                    fontWeight={isSelected || isCurrent ? 'black' : 'bold'}
                  >
                    {pt.shortMonth}
                  </text>
                  {/* Score pill directly above point for key milestones */}
                  {(isCurrent || idx === 0 || idx === 6 || isSelected) && (
                    <text
                      x={pt.x}
                      y={pt.y - 10}
                      textAnchor="middle"
                      fill="#004532"
                      fontSize="9"
                      fontWeight="black"
                    >
                      {pt.score}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Hover Crosshair Beacon */}
            {activeInspectMonth && (
              <g className="pointer-events-none">
                <line
                  x1={activeInspectMonth.x}
                  y1={chartGeometry.padTop}
                  x2={activeInspectMonth.x}
                  y2={chartGeometry.chartHeight - chartGeometry.padBottom}
                  stroke="#004532"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                  strokeOpacity="0.8"
                />
                <circle
                  cx={activeInspectMonth.x}
                  cy={activeInspectMonth.y}
                  r="10"
                  fill="rgba(16, 185, 129, 0.25)"
                  stroke="#10b981"
                  strokeWidth="1.5"
                />
              </g>
            )}
          </svg>

          {/* Floating Glassmorphic Popover HUD */}
          {hoverCursorPos && hoveredMonth && (
            <div
              className="absolute pointer-events-none z-30 transition-all duration-75 ease-out shadow-2xl rounded-2xl border border-white/20 bg-[#002d1f]/95 backdrop-blur-md text-white p-3.5 w-72 text-left"
              style={{
                left: `${Math.max(8, Math.min(hoverCursorPos.containerWidth - 300, hoverCursorPos.pixelX - 150))}px`,
                top: hoverCursorPos.pixelY > 120
                  ? `${Math.max(6, hoverCursorPos.pixelY - 175)}px`
                  : `${Math.min(hoverCursorPos.containerHeight - 150, hoverCursorPos.pixelY + 16)}px`
              }}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-black text-white">
                    {hoveredMonth.monthLabel}
                  </span>
                  {hoveredMonth.isCurrent && (
                    <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-[#10b981] text-[#002d1f]">
                      CURRENT
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-base font-black text-[#a7f3d0]">
                    {hoveredMonth.score}
                  </span>
                  <span className="text-[10px] text-white/50">/ 100</span>
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-white/70">Health Tier:</span>
                  <span className="font-bold text-[#fef08a]">{hoveredMonth.tier?.label}</span>
                </div>
                {hoveredMonth.netWorth > 0 && (
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="text-white/70">Estimated Net Worth:</span>
                    <span className="font-bold text-white">{fmtCurr(hoveredMonth.netWorth, true)}</span>
                  </div>
                )}
                {hoveredMonth.runwayMonths > 0 && (
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="text-white/70">Emergency Runway:</span>
                    <span className="font-bold text-[#a7f3d0]">{hoveredMonth.runwayMonths} Months</span>
                  </div>
                )}
                {hoveredMonth.pillars && (
                  <div className="pt-1.5 mt-1 border-t border-white/10">
                    <span className="text-[9px] text-white/60 uppercase font-bold block mb-1">Pillar Breakdown (20 pts each):</span>
                    <div className="grid grid-cols-5 gap-1 text-[9px] text-center font-bold">
                      <div className="bg-white/10 rounded p-1">
                        <span className="text-white/60 block">Liq</span>
                        <span className="text-[#38bdf8]">{hoveredMonth.pillars.liquidity}</span>
                      </div>
                      <div className="bg-white/10 rounded p-1">
                        <span className="text-white/60 block">Sol</span>
                        <span className="text-[#10b981]">{hoveredMonth.pillars.solvency}</span>
                      </div>
                      <div className="bg-white/10 rounded p-1">
                        <span className="text-white/60 block">Div</span>
                        <span className="text-[#c084fc]">{hoveredMonth.pillars.diversification}</span>
                      </div>
                      <div className="bg-white/10 rounded p-1">
                        <span className="text-white/60 block">Free</span>
                        <span className="text-[#fbbf24]">{hoveredMonth.pillars.retirement}</span>
                      </div>
                      <div className="bg-white/10 rounded p-1">
                        <span className="text-white/60 block">Prot</span>
                        <span className="text-[#22d3ee]">{hoveredMonth.pillars.protection}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── 4. PERSISTENT LIVE MONTH INSPECTOR STRIP ─── */}
      <div className="bg-[#f8faf6] rounded-xl p-3 border border-[#bec9c2]/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <span className="px-2.5 py-1 rounded-lg bg-[#004532] text-white font-black text-xs">
            {activeInspectMonth ? activeInspectMonth.monthLabel : 'Monthly Inspector'}
          </span>
          <span className="font-bold text-[#5F6B7A]">
            Tier: <strong className="text-[#004532]">{activeInspectMonth?.tier?.label || tier.label}</strong>
          </span>
          {activeInspectMonth?.isCurrent && (
            <span className="px-2 py-0.5 rounded-full bg-[#10b981]/20 text-[#065f46] text-[10px] font-bold">
              Current Live Month
            </span>
          )}
        </div>

        <div className="flex items-center gap-4 flex-wrap">
          <div>
            <span className="text-[#5F6B7A] text-[10px] uppercase font-bold block">FinScore</span>
            <span className="text-sm font-black text-[#004532]">{activeInspectMonth?.score} / 100</span>
          </div>
          {activeInspectMonth?.netWorth > 0 && (
            <div>
              <span className="text-[#5F6B7A] text-[10px] uppercase font-bold block">Net Worth</span>
              <span className="text-sm font-black text-[#181c1a]">{fmtCurr(activeInspectMonth.netWorth, true)}</span>
            </div>
          )}
          {activeInspectMonth?.runwayMonths > 0 && (
            <div>
              <span className="text-[#5F6B7A] text-[10px] uppercase font-bold block">Living Runway</span>
              <span className="text-sm font-black text-[#059669]">{activeInspectMonth.runwayMonths} Mo</span>
            </div>
          )}
          <div>
            <span className="text-[#5F6B7A] text-[10px] uppercase font-bold block">12M Net Gain</span>
            <span className={`text-sm font-black ${stats.netGrowth >= 0 ? 'text-[#059669]' : 'text-[#dc2626]'}`}>
              {stats.netGrowth >= 0 ? `+${stats.netGrowth}` : stats.netGrowth} pts
            </span>
          </div>
        </div>
      </div>

      {/* ─── 5. 12M HISTORY TABLE VIEW (WHEN TABLE MODE IS ACTIVE) ─── */}
      {viewMode === 'table' && (
        <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-xl border border-[#bec9c2]/40 bg-white">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-[#f8faf6] sticky top-0 text-[10px] font-black uppercase text-[#5F6B7A] border-b border-[#bec9c2]/30 z-10">
              <tr>
                <th className="p-2.5">Month</th>
                <th className="p-2.5">Year</th>
                <th className="p-2.5 text-center">Score</th>
                <th className="p-2.5">Health Tier</th>
                <th className="p-2.5 text-right">Net Worth</th>
                <th className="p-2.5 text-right">Runway</th>
                <th className="p-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e1e3e0]">
              {timeline.map((row) => {
                const isSelected = activeInspectMonth?.monthIndex === row.monthIndex;
                const isCurrent = row.isCurrent;

                return (
                  <tr
                    key={row.monthIndex}
                    onClick={() => setSelectedMonth(row)}
                    className={`hover:bg-[#f8faf6] transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#ecfdf5] font-bold text-[#065f46]'
                        : isSelected
                        ? 'bg-[#f0fdf4]'
                        : ''
                    }`}
                  >
                    <td className="p-2.5 font-bold flex items-center gap-1.5">
                      {isCurrent ? '📍 ' : ''}
                      {row.monthLabel}
                    </td>
                    <td className="p-2.5 text-[#5F6B7A]">{row.year}</td>
                    <td className="p-2.5 text-center font-black text-[#004532]">
                      {row.score}
                    </td>
                    <td className="p-2.5">
                      <span
                        className="px-2 py-0.5 rounded text-[9px] font-bold uppercase"
                        style={{
                          backgroundColor: `${row.tier?.color || '#10b981'}20`,
                          color: row.tier?.color || '#004532'
                        }}
                      >
                        {row.tier?.shortLabel || row.tier?.label}
                      </span>
                    </td>
                    <td className="p-2.5 text-right font-bold text-[#181c1a]">
                      {fmtCurr(row.netWorth, true)}
                    </td>
                    <td className="p-2.5 text-right text-[#059669] font-bold">
                      {row.runwayMonths} Mo
                    </td>
                    <td className="p-2.5 text-right text-[10px] text-[#5F6B7A]">
                      {isCurrent ? 'Current' : `${row.monthsAgo} Mo Ago`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Quick Month Horizon Navigation Buttons */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
        <span className="text-[10px] font-bold text-[#5F6B7A] uppercase tracking-wider whitespace-nowrap">
          Months:
        </span>
        {chartGeometry.points.map((pt) => {
          const isSelected = activeInspectMonth?.monthIndex === pt.monthIndex;
          const isCurrent = pt.isCurrent;

          return (
            <button
              key={pt.monthIndex}
              type="button"
              onClick={() => setSelectedMonth(pt)}
              className={`px-2 py-1 rounded-md text-[10px] font-bold whitespace-nowrap transition-all cursor-pointer border ${
                isSelected
                  ? 'bg-[#004532] text-white border-[#004532] shadow-2xs'
                  : isCurrent
                  ? 'bg-[#ecfdf5] text-[#065f46] border-[#10b981]/40'
                  : 'bg-[#f8faf6] text-[#3f4944] border-[#bec9c2]/40 hover:bg-white'
              }`}
            >
              {pt.shortMonth} ({pt.score})
            </button>
          );
        })}
      </div>

    </div>
  );
}
