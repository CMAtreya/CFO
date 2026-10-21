/**
 * MyCFO V10.0 Motion Graphic: 100-Point FinScore Radar Diagnostic
 * Canvas-based rotating radar beam and polygonal risk footprint across 5 actuarial pillars.
 */

import React, { useRef, useEffect } from 'react';

export const FinScoreRadarGraphic: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let angle = 0;

    const scores = [0.94, 0.98, 0.88, 0.92, 0.95]; // 5 pillars
    const labels = ['Liquidity', 'Solvency', 'Tax Drag', 'Longevity', 'Succession'];
    const numPoints = scores.length;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.min(cx, cy) - 28;

      ctx.clearRect(0, 0, w, h);

      // Draw concentric pentagon grids
      const rings = 4;
      for (let r = 1; r <= rings; r++) {
        const radius = (maxR / rings) * r;
        ctx.beginPath();
        for (let i = 0; i < numPoints; i++) {
          const a = (i / numPoints) * Math.PI * 2 - Math.PI / 2;
          const x = cx + Math.cos(a) * radius;
          const y = cy + Math.sin(a) * radius;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = 'rgba(0, 69, 50, 0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Draw radial axis spokes
      for (let i = 0; i < numPoints; i++) {
        const a = (i / numPoints) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
        ctx.strokeStyle = 'rgba(0, 69, 50, 0.1)';
        ctx.stroke();
      }

      // Draw animated radar sweep cone
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, maxR, angle, angle + 0.45);
      ctx.closePath();
      const sweepGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR);
      sweepGrad.addColorStop(0, 'rgba(52, 211, 153, 0.25)');
      sweepGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = sweepGrad;
      ctx.fill();
      ctx.restore();

      // Draw FinScore filled footprint polygon
      ctx.beginPath();
      for (let i = 0; i < numPoints; i++) {
        const a = (i / numPoints) * Math.PI * 2 - Math.PI / 2;
        const radius = maxR * scores[i];
        const x = cx + Math.cos(a) * radius;
        const y = cy + Math.sin(a) * radius;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.fill();
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Draw score vertices
      for (let i = 0; i < numPoints; i++) {
        const a = (i / numPoints) * Math.PI * 2 - Math.PI / 2;
        const radius = maxR * scores[i];
        const x = cx + Math.cos(a) * radius;
        const y = cy + Math.sin(a) * radius;
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#004532';
        ctx.fill();
        ctx.strokeStyle = '#34D399';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Label text
        const labelR = maxR + 15;
        const lx = cx + Math.cos(a) * labelR;
        const ly = cy + Math.sin(a) * labelR;
        ctx.font = '600 10px JetBrains Mono, monospace';
        ctx.fillStyle = '#004532';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labels[i], lx, ly);
      }

      angle += 0.025;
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
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 'var(--space-md)',
      }}
    >
      {/* Header Badge */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 2 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981', display: 'inline-block' }} />
          <span className="text-mono-xs" style={{ fontWeight: 700, color: '#004532' }}>
            100-POINT FINSCORE™ DIAGNOSTIC
          </span>
        </div>
        <span
          style={{
            fontFamily: 'var(--font-family-mono)',
            fontSize: '0.75rem',
            padding: '0.2rem 0.6rem',
            background: 'rgba(0, 69, 50, 0.9)',
            borderRadius: 'var(--radius-full)',
            color: '#34D399',
            fontWeight: 800,
          }}
        >
          93.4 / 100
        </span>
      </div>

      {/* Radar Canvas */}
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', margin: 'auto 0' }}>
        <canvas ref={canvasRef} width={280} height={210} style={{ maxWidth: '100%', height: 'auto' }} />
      </div>

      {/* Footer Audit Pill */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderTop: '1px solid rgba(0, 69, 50, 0.1)',
          paddingTop: '0.45rem',
          zIndex: 2,
        }}
      >
        <span className="text-mono-xs" style={{ color: '#00674E', fontWeight: 600 }}>
          STATUS: SOVEREIGN GRADE
        </span>
        <span className="text-mono-xs" style={{ color: '#10B981', fontWeight: 700 }}>
          0 AUDIT EXCEPTIONS
        </span>
      </div>
    </div>
  );
};
