/**
 * MyCFO V10.0 Lightweight Poster Hero (Immediate LCP Paint)
 * Provides instant first contentful paint and graceful fallback if WebGL is disabled or loading.
 */

import React from 'react';
import { useAppStore } from '../state/store';
import { CORE_CLAIMS } from '../content/claims';

export const PosterHero: React.FC = () => {
  const isLoaded = useAppStore((state) => state.isLoaded);

  return (
    <div
      aria-hidden={isLoaded}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
        opacity: isLoaded ? 0 : 1,
        transition: 'opacity 0.8s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {/* Abstract CSS/SVG 2D Vault Poster Graphic */}
      <div
        style={{
          width: 'clamp(280px, 45vw, 540px)',
          aspectRatio: '16/10',
          borderRadius: 'var(--radius-xl)',
          background: 'linear-gradient(135deg, rgba(255,255,255,0.9), rgba(240,253,244,0.7))',
          border: '1.5px solid rgba(16, 185, 129, 0.3)',
          boxShadow: '0 30px 60px -15px rgba(0, 69, 50, 0.1)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            width: 54,
            height: 54,
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #004532, #00674E)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#34D399',
            marginBottom: '1rem',
            boxShadow: '0 0 25px rgba(16, 185, 129, 0.3)',
          }}
        >
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </div>

        <span
          style={{
            fontFamily: 'var(--font-family-mono)',
            fontSize: '0.8rem',
            letterSpacing: '0.15em',
            color: 'var(--color-brand-mint)',
            fontWeight: 700,
            textTransform: 'uppercase',
            marginBottom: '0.4rem',
          }}
        >
          MYCFO V10.0
        </span>

        <h2
          style={{
            fontSize: 'clamp(1.4rem, 2.5vw, 2.2rem)',
            color: 'var(--color-brand-obsidian)',
            lineHeight: 1.2,
          }}
        >
          {CORE_CLAIMS.heroHeadline}
        </h2>
      </div>
    </div>
  );
};
