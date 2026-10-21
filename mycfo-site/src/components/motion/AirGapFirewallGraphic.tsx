/**
 * MyCFO V10.0 Motion Graphic: Complete Offline Air-Gap Defense Perimeter
 * Animated firewall visual showing severed outbound telemetry and local hardware isolation.
 */

import React, { useRef, useEffect } from 'react';

export const AirGapFirewallGraphic: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let t = 0;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const barrierX = w * 0.55;

      // Draw Air-Gap Severed Boundary Line (glow green vertical shield)
      ctx.beginPath();
      ctx.moveTo(barrierX, 10);
      ctx.lineTo(barrierX, h - 10);
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#34D399';
      ctx.shadowBlur = 15;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Draw local machine zone (left side)
      ctx.fillStyle = 'rgba(0, 69, 50, 0.04)';
      ctx.fillRect(10, 10, barrierX - 10, h - 20);

      ctx.font = '700 10px JetBrains Mono, monospace';
      ctx.fillStyle = '#004532';
      ctx.textAlign = 'center';
      ctx.fillText('LOCAL SILICON', barrierX * 0.5, 30);
      ctx.font = '500 8.5px JetBrains Mono, monospace';
      ctx.fillStyle = '#10B981';
      ctx.fillText('ENCRYPTED DB', barrierX * 0.5, 45);

      // Draw outside cloud zone (right side)
      ctx.fillStyle = 'rgba(239, 68, 68, 0.04)';
      ctx.fillRect(barrierX, 10, w - barrierX - 10, h - 20);

      ctx.font = '700 10px JetBrains Mono, monospace';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText('PUBLIC CLOUD', barrierX + (w - barrierX) * 0.5, 30);
      ctx.font = '500 8.5px JetBrains Mono, monospace';
      ctx.fillStyle = '#EF4444';
      ctx.fillText('SEVERED (0 B/s)', barrierX + (w - barrierX) * 0.5, 45);

      // Animated deflected packets attempting egress
      for (let i = 0; i < 4; i++) {
        const speed = 1.2 + i * 0.3;
        const progress = ((t * speed + i * 60) % 180) / 180;
        const px = barrierX * 0.2 + progress * (barrierX * 0.8);
        const py = 75 + i * 22;

        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#10B981';
        ctx.fill();

        // When packet hits shield, emit deflection sparks
        if (progress > 0.92) {
          ctx.beginPath();
          ctx.arc(barrierX, py, 6, 0, Math.PI * 2);
          ctx.strokeStyle = '#34D399';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // Draw big Red Lock on egress
      ctx.font = '800 11px JetBrains Mono, monospace';
      ctx.fillStyle = '#EF4444';
      ctx.textAlign = 'center';
      ctx.fillText('✕ EGRESS BLOCKED', barrierX + (w - barrierX) * 0.5, h * 0.68);

      t += 1;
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
            AIR-GAP DEFENSE PERIMETER
          </span>
        </div>
        <span
          style={{
            fontFamily: 'var(--font-family-mono)',
            fontSize: '0.68rem',
            padding: '0.2rem 0.55rem',
            background: 'rgba(0, 69, 50, 0.08)',
            borderRadius: 'var(--radius-full)',
            color: '#00674E',
            fontWeight: 700,
          }}
        >
          0 TELEMETRY PACKETS
        </span>
      </div>

      {/* Canvas */}
      <div style={{ margin: 'auto 0' }}>
        <canvas ref={canvasRef} width={340} height={165} style={{ width: '100%', height: 'auto', display: 'block' }} />
      </div>

      {/* Footer */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(0, 69, 50, 0.1)', paddingTop: '0.45rem' }}>
        <span className="text-mono-xs" style={{ color: '#00674E', fontWeight: 600 }}>
          BOUND: LOCALHOST ONLY
        </span>
        <span className="text-mono-xs" style={{ color: '#10B981', fontWeight: 700 }}>
          PHYSICALLY ISOLATED
        </span>
      </div>
    </div>
  );
};
