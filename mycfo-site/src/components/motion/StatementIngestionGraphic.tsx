/**
 * MyCFO V10.0 Motion Graphic: Statement Ingestion Engine
 * Visualizes local-first CPU statement parsing (CAMS / KFintech / CDSL / NSDL)
 * with animated laser scanning line, data extraction nodes, and zero network calls badge.
 */

import React, { useState, useEffect } from 'react';

export const StatementIngestionGraphic: React.FC = () => {
  const [activeStep, setActiveStep] = useState(0);
  const steps = [
    { name: 'CAMS CAS e-PDF', status: 'DECRYPTED ON CPU', hash: 'SHA-256 MATCH' },
    { name: 'KFintech Consolidated', status: 'PORTFOLIO EXTRACTED', hash: 'ZERO EGRESS' },
    { name: 'CDSL Demat Holding', status: 'EQUITIES RECONCILED', hash: 'LOCAL SQLITE' },
    { name: 'NSDL e-CAS Statement', status: 'BONDS & MUTUAL FUNDS', hash: 'VERIFIED' },
  ];

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveStep((prev) => (prev + 1) % steps.length);
    }, 2400);
    return () => clearInterval(timer);
  }, [steps.length]);

  return (
    <div
      className="glass-panel iridescent-border golden-card"
      style={{
        width: '100%',
        position: 'relative',
        overflow: 'hidden',
        background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.95), rgba(240, 253, 244, 0.85))',
        boxShadow: 'var(--shadow-elevated)',
      }}
    >
      {/* Background Architectural Blueprint Image */}
      <img
        src="/assets/preview_page1.png"
        alt="Technical Architecture Blueprint"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: 0.22,
          filter: 'contrast(120%) grayscale(40%)',
          position: 'absolute',
          inset: 0,
        }}
      />

      {/* Animated Vertical Scanning Laser Line */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          width: '3px',
          background: 'linear-gradient(180deg, transparent, #10B981 50%, #34D399 100%)',
          boxShadow: '0 0 15px #10B981, 0 0 30px #34D399',
          animation: 'scanLaser 3.5s ease-in-out infinite alternate',
          pointerEvents: 'none',
          zIndex: 3,
        }}
      />

      {/* Motion Graphic Overlay Content */}
      <div
        style={{
          position: 'relative',
          zIndex: 4,
          padding: 'var(--space-md)',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        {/* Header Terminal Pill */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: '#10B981',
                boxShadow: '0 0 10px #10B981',
                display: 'inline-block',
                animation: 'pulse 1.8s infinite',
              }}
            />
            <span className="text-mono-xs" style={{ fontWeight: 700, color: '#004532' }}>
              LOCAL INGESTION ENGINE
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
              fontWeight: 600,
            }}
          >
            AIR-GAPPED CPU
          </span>
        </div>

        {/* Dynamic Simulated Statement Parser Feed */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', margin: 'auto 0' }}>
          {steps.map((step, idx) => {
            const isActive = idx === activeStep;
            return (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.5rem 0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  background: isActive ? 'rgba(0, 69, 50, 0.92)' : 'rgba(255, 255, 255, 0.82)',
                  color: isActive ? '#FFFFFF' : 'var(--color-ink-primary)',
                  border: isActive ? '1px solid #10B981' : '1px solid rgba(0, 69, 50, 0.08)',
                  boxShadow: isActive ? '0 8px 20px -4px rgba(0, 69, 50, 0.25)' : 'none',
                  transform: isActive ? 'scale(1.02)' : 'scale(1)',
                  transition: 'all 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={isActive ? '#34D399' : '#00674E'} strokeWidth="2.5">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, fontFamily: 'var(--font-family-mono)' }}>
                    {step.name}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontFamily: 'var(--font-family-mono)',
                      color: isActive ? '#34D399' : '#00674E',
                      fontWeight: 600,
                    }}
                  >
                    {step.status}
                  </span>
                  <span
                    style={{
                      fontSize: '0.65rem',
                      fontFamily: 'var(--font-family-mono)',
                      padding: '0.15rem 0.4rem',
                      borderRadius: '4px',
                      background: isActive ? 'rgba(16, 185, 129, 0.25)' : 'rgba(0, 69, 50, 0.06)',
                      color: isActive ? '#FFFFFF' : 'var(--color-ink-muted)',
                    }}
                  >
                    {step.hash}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Metrics */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid rgba(0, 69, 50, 0.1)',
            paddingTop: '0.5rem',
          }}
        >
          <span className="text-mono-xs" style={{ color: '#00674E', fontWeight: 700 }}>
            ZERO CLOUD TELEMETRY
          </span>
          <span className="text-mono-xs" style={{ color: '#10B981', fontWeight: 700 }}>
            100% OFFLINE EXTRACTION
          </span>
        </div>
      </div>
    </div>
  );
};
