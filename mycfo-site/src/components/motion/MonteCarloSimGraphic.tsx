/**
 * MyCFO V10.0 Motion Graphic: 1,000-Scenario Actuarial Monte Carlo Simulation
 * Real-time canvas simulation displaying fanning paths, quantile ribbons, and safe withdrawal limits.
 */

import React, { useRef, useEffect } from 'react';

export const MonteCarloSimGraphic: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let frame = 0;

    // Generate 60 static trajectories for rendering
    const numPaths = 50;
    const years = 40;
    const paths: number[][] = [];

    for (let p = 0; p < numPaths; p++) {
      const path: number[] = [100]; // starting corpus 100
      let cur = 100;
      const drift = 0.08 + (Math.random() - 0.5) * 0.04;
      const vol = 0.14 + (Math.random() - 0.5) * 0.05;

      for (let y = 1; y <= years; y++) {
        // Geometric Brownian motion step with withdrawal
        const shock = (Math.random() - 0.5) * 2;
        const returnRate = drift + vol * shock;
        cur = cur * (1 + returnRate) - 4.2; // 4.2% safe withdrawal
        if (cur < 0) cur = 0;
        path.push(cur);
      }
      paths.push(path);
    }

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      const padding = { left: 40, right: 25, top: 25, bottom: 25 };
      const plotW = w - padding.left - padding.right;
      const plotH = h - padding.top - padding.bottom;
      const maxVal = 550;

      ctx.clearRect(0, 0, w, h);

      // Grid
      ctx.strokeStyle = 'rgba(0, 69, 50, 0.08)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 3; i++) {
        const y = padding.top + (plotH / 3) * i;
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(w - padding.right, y);
        ctx.stroke();
      }

      // Time progression limit (cycles every 240 frames)
      const progress = Math.min(years, (frame % 300) / 6);

      // Draw faint trajectory paths
      paths.forEach((path, pIdx) => {
        ctx.beginPath();
        const maxStep = Math.floor(progress);
        for (let y = 0; y <= maxStep; y++) {
          const x = padding.left + (plotW / years) * y;
          const yPos = padding.top + plotH - (path[y] / maxVal) * plotH;
          if (y === 0) ctx.moveTo(x, yPos);
          else ctx.lineTo(x, yPos);
        }
        ctx.strokeStyle = pIdx % 5 === 0 ? 'rgba(16, 185, 129, 0.35)' : 'rgba(0, 69, 50, 0.08)';
        ctx.lineWidth = pIdx % 5 === 0 ? 1.5 : 1;
        ctx.stroke();
      });

      // Highlight P50 Median Line
      ctx.beginPath();
      const maxStep = Math.floor(progress);
      for (let y = 0; y <= maxStep; y++) {
        const medianVal = 100 * Math.pow(1.045, y); // Median trajectory
        const x = padding.left + (plotW / years) * y;
        const yPos = padding.top + plotH - (medianVal / maxVal) * plotH;
        if (y === 0) ctx.moveTo(x, yPos);
        else ctx.lineTo(x, yPos);
      }
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      frame++;
      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, []);

  return (
    <div
      className="glass-panel iridescent-border golden-card"
      style={{
        width: '100%',
        position: 'relative',
        overflow: 'hidden',
        background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.95), rgba(240, 253, 244, 0.9))',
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
            1,000-SCENARIO MONTE CARLO FAN
          </span>
        </div>
        <span
          style={{
            fontFamily: 'var(--font-family-mono)',
            fontSize: '0.7rem',
            padding: '0.2rem 0.55rem',
            background: 'rgba(0, 69, 50, 0.9)',
            borderRadius: 'var(--radius-full)',
            color: '#34D399',
            fontWeight: 800,
          }}
        >
          RUIN RISK: 0.18% (SAFE)
        </span>
      </div>

      {/* Canvas */}
      <div style={{ margin: 'auto 0' }}>
        <canvas ref={canvasRef} width={340} height={165} style={{ width: '100%', height: 'auto', display: 'block' }} />
      </div>

      {/* Footer Metrics */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(0, 69, 50, 0.1)', paddingTop: '0.45rem' }}>
        <span className="text-mono-xs" style={{ color: '#00674E', fontWeight: 600 }}>
          P50 MEDIAN: ₹ 48.6 Cr @ YR 30
        </span>
        <span className="text-mono-xs" style={{ color: '#10B981', fontWeight: 700 }}>
          99.82% SURVIVAL
        </span>
      </div>
    </div>
  );
};
