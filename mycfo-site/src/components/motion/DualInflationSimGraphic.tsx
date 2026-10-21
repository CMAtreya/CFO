/**
 * MyCFO V10.0 Motion Graphic: Dual-Inflation Decoupling Simulator
 * Interactive HTML5 Canvas simulator comparing Headline CPI (6%), Lifestyle CPI (10%),
 * and Medical CPI (14%) across a 30-year retirement horizon.
 */

import React, { useState, useRef, useEffect } from 'react';

export const DualInflationSimGraphic: React.FC = () => {
  const [lifestyleRate, setLifestyleRate] = useState(10);
  const [medicalRate, setMedicalRate] = useState(14);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const padding = { left: 40, right: 20, top: 25, bottom: 30 };
    const plotW = w - padding.left - padding.right;
    const plotH = h - padding.top - padding.bottom;

    ctx.clearRect(0, 0, w, h);

    // Compute 30-year compounding curves
    const years = 30;
    const cpiVals: number[] = [];
    const lifeVals: number[] = [];
    const medVals: number[] = [];

    for (let yr = 0; yr <= years; yr++) {
      cpiVals.push(Math.pow(1 + 0.06, yr));
      lifeVals.push(Math.pow(1 + lifestyleRate / 100, yr));
      medVals.push(Math.pow(1 + medicalRate / 100, yr));
    }

    const maxVal = Math.max(...medVals) * 1.05;

    // Grid lines
    ctx.strokeStyle = 'rgba(0, 69, 50, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padding.top + (plotH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(w - padding.right, y);
      ctx.stroke();

      const val = (maxVal * (1 - i / 4)).toFixed(0);
      ctx.font = '500 9px JetBrains Mono, monospace';
      ctx.fillStyle = '#64748B';
      ctx.textAlign = 'right';
      ctx.fillText(`${val}x`, padding.left - 6, y + 3);
    }

    // X Axis labels
    ctx.textAlign = 'center';
    for (let yr = 0; yr <= years; yr += 10) {
      const x = padding.left + (plotW / years) * yr;
      ctx.fillText(`Yr ${yr}`, x, h - 10);
    }

    // Helper to draw a curve
    const drawCurve = (vals: number[], color: string, lineWidth: number, isDashed = false) => {
      ctx.beginPath();
      if (isDashed) ctx.setLineDash([4, 4]);
      else ctx.setLineDash([]);

      vals.forEach((v, idx) => {
        const x = padding.left + (plotW / years) * idx;
        const y = padding.top + plotH - (v / maxVal) * plotH;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
      ctx.setLineDash([]);
    };

    // Draw curves
    drawCurve(cpiVals, '#94A3B8', 1.8, true);      // Headline CPI 6%
    drawCurve(lifeVals, '#00674E', 2.5);          // Lifestyle CPI
    drawCurve(medVals, '#10B981', 3.0);           // Medical CPI

    // Draw endpoint markers
    const drawEndTag = (vals: number[], color: string, label: string) => {
      const lastX = padding.left + plotW;
      const lastY = padding.top + plotH - (vals[vals.length - 1] / maxVal) * plotH;
      ctx.beginPath();
      ctx.arc(lastX, lastY, 4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.font = '9px JetBrains Mono, monospace';
      ctx.fillText(label, lastX - 26, lastY - 5);
    };

    drawEndTag(cpiVals, '#94A3B8', 'CPI');
    drawEndTag(lifeVals, '#00674E', 'Life');
    drawEndTag(medVals, '#10B981', 'Med');

  }, [lifestyleRate, medicalRate]);

  const medicalMultiplier = Math.pow(1 + medicalRate / 100, 30).toFixed(1);
  const lifestyleMultiplier = Math.pow(1 + lifestyleRate / 100, 30).toFixed(1);

  return (
    <div
      className="glass-panel iridescent-border golden-card"
      style={{
        width: '100%',
        position: 'relative',
        overflow: 'hidden',
        background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.96), rgba(240, 253, 244, 0.9))',
        boxShadow: 'var(--shadow-elevated)',
        padding: 'var(--space-md)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981', display: 'inline-block' }} />
          <span className="text-mono-xs" style={{ fontWeight: 700, color: '#004532' }}>
            ACTUARIAL DUAL-INFLATION ENGINE
          </span>
        </div>
        <div style={{ display: 'flex', gap: '0.65rem' }}>
          <span style={{ fontSize: '0.68rem', fontFamily: 'var(--font-family-mono)', color: '#10B981', fontWeight: 700 }}>
            MED: {medicalMultiplier}x
          </span>
          <span style={{ fontSize: '0.68rem', fontFamily: 'var(--font-family-mono)', color: '#00674E', fontWeight: 700 }}>
            LIFE: {lifestyleMultiplier}x
          </span>
        </div>
      </div>

      {/* Chart Canvas */}
      <div style={{ margin: 'auto 0' }}>
        <canvas ref={canvasRef} width={340} height={165} style={{ width: '100%', height: 'auto', display: 'block' }} />
      </div>

      {/* Interactive Controls & Legend */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', borderTop: '1px solid rgba(0, 69, 50, 0.1)', paddingTop: '0.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
          <label style={{ fontSize: '0.72rem', fontFamily: 'var(--font-family-mono)', color: '#00674E', fontWeight: 600 }}>
            Lifestyle: {lifestyleRate}%
            <input
              type="range"
              min="8"
              max="15"
              value={lifestyleRate}
              onChange={(e) => setLifestyleRate(Number(e.target.value))}
              style={{ width: '80px', marginLeft: '6px', verticalAlign: 'middle', accentColor: '#00674E' }}
            />
          </label>
          <label style={{ fontSize: '0.72rem', fontFamily: 'var(--font-family-mono)', color: '#10B981', fontWeight: 600 }}>
            Healthcare: {medicalRate}%
            <input
              type="range"
              min="10"
              max="20"
              value={medicalRate}
              onChange={(e) => setMedicalRate(Number(e.target.value))}
              style={{ width: '80px', marginLeft: '6px', verticalAlign: 'middle', accentColor: '#10B981' }}
            />
          </label>
        </div>
      </div>
    </div>
  );
};
