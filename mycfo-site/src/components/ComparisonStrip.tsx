/**
 * MyCFO V10.0 Sovereign Comparison Matrix
 * Institutional side-by-side contrast between cloud wealth aggregators and MyCFO local office.
 */

import React from 'react';
import { COMPARISON_MATRIX, type ComparisonPoint } from '../content/claims';

export const ComparisonStrip: React.FC = () => {
  return (
    <div
      className="glass-panel iridescent-border interactive-content"
      style={{
        padding: 'var(--space-2xl) var(--space-xl)',
        marginTop: 'var(--space-2xl)',
        maxWidth: '1080px',
        marginInline: 'auto',
      }}
    >
      <div style={{ textAlign: 'center', marginBottom: 'var(--space-xl)' }}>
        <div
          className="text-mono-xs"
          style={{ textTransform: 'uppercase', color: 'var(--color-brand-mint)', fontWeight: 700 }}
        >
          ARCHITECTURAL DIVERGENCE
        </div>
        <h3
          style={{
            fontSize: 'var(--font-size-h3)',
            marginTop: '0.4rem',
            color: 'var(--color-brand-obsidian)',
          }}
        >
          Cloud Aggregators vs. Sovereign Silicon Enclave
        </h3>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: 'var(--space-lg)',
        }}
      >
        {COMPARISON_MATRIX.map((item: ComparisonPoint, idx: number) => (
          <div
            key={idx}
            style={{
              padding: 'var(--space-md)',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(255, 255, 255, 0.65)',
              border: '1px solid rgba(0, 69, 50, 0.08)',
            }}
          >
            <div
              className="text-mono-xs"
              style={{
                color: 'var(--color-ink-muted)',
                textTransform: 'uppercase',
                marginBottom: '0.6rem',
                fontWeight: 600,
              }}
            >
              {item.dimension}
            </div>

            <div style={{ marginBottom: '0.75rem', opacity: 0.75 }}>
              <span
                style={{
                  display: 'inline-block',
                  fontSize: '0.7rem',
                  fontFamily: 'var(--font-family-mono)',
                  color: '#991B1B',
                  background: '#FEE2E2',
                  padding: '0.15rem 0.45rem',
                  borderRadius: 4,
                  fontWeight: 700,
                  marginBottom: '0.35rem',
                }}
              >
                CLOUD WEALTH APPS
              </span>
              <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-ink-muted)' }}>
                {item.cloudTools}
              </p>
            </div>

            <div>
              <span
                style={{
                  display: 'inline-block',
                  fontSize: '0.7rem',
                  fontFamily: 'var(--font-family-mono)',
                  color: 'var(--color-brand-obsidian)',
                  background: 'rgba(16, 185, 129, 0.15)',
                  padding: '0.15rem 0.45rem',
                  borderRadius: 4,
                  fontWeight: 700,
                  marginBottom: '0.35rem',
                }}
              >
                MYCFO V10.0 SOVEREIGN OFFICE
              </span>
              <p
                style={{
                  fontSize: 'var(--font-size-sm)',
                  color: 'var(--color-ink-primary)',
                  fontWeight: 600,
                }}
              >
                {item.mycfo}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
