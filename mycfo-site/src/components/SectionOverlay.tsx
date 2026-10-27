/**
 * MyCFO V10.0 Storyboard DOM Section Overlay (9 Chapters: I to IX)
 * Formatted with Golden Ratio (Φ ≈ 1.618) Spatial Proportions,
 * Integrated 3D Visual Cards, Real Application Previews, and Motion Graphics.
 */

import React from 'react';
import { getVerifiedClaims } from '../content/claims';
import { SplitHeading } from './SplitHeading';
import { GlassPill } from './Pills';
import { ChipsConfigurator } from './ChipsConfigurator';
import { StatementIngestionGraphic } from './motion/StatementIngestionGraphic';
import { FinScoreRadarGraphic } from './motion/FinScoreRadarGraphic';
import { DualInflationSimGraphic } from './motion/DualInflationSimGraphic';
import { MonteCarloSimGraphic } from './motion/MonteCarloSimGraphic';
import { FamilyTreeGraphic } from './motion/FamilyTreeGraphic';
import { AirGapFirewallGraphic } from './motion/AirGapFirewallGraphic';
import {
  type PlatformType,
  PLATFORM_DOWNLOADS,
  detectUserPlatform,
} from '../lib/release';

export const SectionOverlay: React.FC = () => {
  const verifiedClaims = getVerifiedClaims();
  const [selectedPlatform, setSelectedPlatform] = React.useState<PlatformType>(() => detectUserPlatform());
  const [showIosModal, setShowIosModal] = React.useState(false);
  const activePlatformInfo = PLATFORM_DOWNLOADS[selectedPlatform];

  return (
    <main className="story-scroll-container">
      {/* =========================================================================
          CHAPTER I: THE SOVEREIGN LEDGER (Golden Ratio 61.8% / 38.2%)
          ========================================================================= */}
      <section id="chap-1" className="story-section">
        <div className="golden-grid" style={{ width: '100%', marginTop: '1.5rem' }}>
          {/* Major (61.8%) Narrative Block */}
          <div>
            <div style={{ marginBottom: '1.25rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <GlassPill label="CHAPTER I" metric="SOVEREIGN OS" variant="emerald" />
              <GlassPill label="STATUS" metric="ZERO TELEMETRY" />
            </div>

            <SplitHeading
              text={verifiedClaims[0]?.text || 'Local-first. Private by default.'}
              className="display-hero text-gradient-emerald"
              delay={0.15}
            />

            <p
              className="text-secondary"
              style={{
                fontSize: 'var(--font-size-body-lg)',
                marginTop: '1.25rem',
                maxWidth: '640px',
                lineHeight: 1.6,
              }}
            >
              {verifiedClaims[1]?.text || 'Your balance sheet lives on your machine, not on our servers.'} Built specifically for Indian HNIs, business owners, and private family offices.
            </p>

            {/* Platform Quick-Selector */}
            <div style={{ marginTop: '1.35rem' }}>
              <div style={{ fontSize: '0.72rem', fontFamily: 'var(--font-family-mono)', color: 'var(--color-ink-muted)', marginBottom: '0.45rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Select Your Device Platform:
              </div>
              <div className="platform-selector-group" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {(['windows', 'macos', 'android', 'ios'] as PlatformType[]).map((p) => {
                  const isSelected = selectedPlatform === p;
                  return (
                    <button
                      key={p}
                      onClick={() => setSelectedPlatform(p)}
                      style={{
                        background: isSelected ? 'var(--color-brand-deep)' : 'rgba(255, 255, 255, 0.85)',
                        color: isSelected ? '#FFFFFF' : 'var(--color-ink-secondary)',
                        border: isSelected ? '1.5px solid var(--color-brand-deep)' : '1px solid rgba(0, 69, 50, 0.15)',
                        padding: '0.38rem 0.85rem',
                        borderRadius: 'var(--radius-full)',
                        fontFamily: 'var(--font-family-mono)',
                        fontSize: '0.75rem',
                        fontWeight: isSelected ? 700 : 500,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        transition: 'all 0.2s ease',
                        boxShadow: isSelected ? '0 4px 12px rgba(0, 69, 50, 0.2)' : 'none',
                      }}
                    >
                      <span>
                        {p === 'windows' ? '🪟 Windows' : p === 'macos' ? '🍏 macOS' : p === 'android' ? '🤖 Android' : '📱 iOS'}
                      </span>
                      {isSelected && (
                        <span style={{ fontSize: '0.65rem', background: 'rgba(52, 211, 153, 0.25)', color: '#34D399', padding: '0.1rem 0.35rem', borderRadius: '4px' }}>
                          ACTIVE
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Direct Action Buttons for Active Platform */}
            <div className="hero-cta-group" style={{ display: 'flex', gap: '1rem', marginTop: '1.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
              {selectedPlatform === 'ios' ? (
                <div style={{ display: 'inline-flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                  <a
                    href="/app/"
                    className="cta-gradient-button"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.55rem',
                      padding: '0.85rem 1.75rem',
                      fontSize: '0.95rem',
                      fontWeight: 700,
                      borderRadius: 'var(--radius-full)',
                      boxShadow: '0 8px 24px -6px rgba(16, 185, 129, 0.4)',
                      textDecoration: 'none',
                      color: '#FFFFFF',
                    }}
                  >
                    <span>Launch MyCFO Web App (iOS)</span>
                    <span style={{ fontSize: '1.1rem' }}>↗</span>
                  </a>
                  <button
                    onClick={() => window.dispatchEvent(new CustomEvent('mycfo:open-ios-pwa-prompt'))}
                    className="cta-secondary-button"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.55rem',
                      padding: '0.85rem 1.4rem',
                      fontSize: '0.92rem',
                      fontWeight: 700,
                      borderRadius: 'var(--radius-full)',
                      cursor: 'pointer',
                    }}
                  >
                    <span>Install Safari App (PWA)</span>
                    <span style={{ fontSize: '1.1rem' }}>📱</span>
                  </button>
                </div>
              ) : (
                <a
                  href={activePlatformInfo.url}
                  download={activePlatformInfo.directDownload ? activePlatformInfo.filename : undefined}
                  target={activePlatformInfo.directDownload ? undefined : '_blank'}
                  rel="noopener noreferrer"
                  className="cta-gradient-button"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.55rem',
                    padding: '0.85rem 1.75rem',
                    fontSize: '0.95rem',
                    textDecoration: 'none',
                    fontWeight: 700,
                    borderRadius: 'var(--radius-full)',
                    boxShadow: '0 8px 24px -6px rgba(16, 185, 129, 0.4)',
                  }}
                >
                  <span>
                    {selectedPlatform === 'windows' && 'Download for Windows (.exe)'}
                    {selectedPlatform === 'macos' && 'Download for macOS (.dmg)'}
                    {selectedPlatform === 'android' && 'Download for Android (.apk)'}
                  </span>
                  <span style={{ fontSize: '1.1rem' }}>
                    {activePlatformInfo.directDownload ? '↓' : '↗'}
                  </span>
                </a>
              )}

              <a
                href="/MyCFO_Comprehensive_Application_Manual.pdf"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.85rem 1.5rem',
                  fontSize: '0.9rem',
                  textDecoration: 'none',
                  fontWeight: 600,
                  color: 'var(--color-brand-deep)',
                  background: 'rgba(255, 255, 255, 0.9)',
                  border: '1.5px solid rgba(0, 69, 50, 0.15)',
                  borderRadius: 'var(--radius-full)',
                  boxShadow: '0 4px 15px -3px rgba(0, 69, 50, 0.05)',
                  transition: 'all 0.2s ease',
                }}
              >
                <span>Read Application Manual (PDF)</span>
                <span style={{ fontSize: '0.85rem' }}>↗</span>
              </a>
            </div>

            {/* Version & OS Requirements info */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginTop: '1rem', flexWrap: 'wrap' }}>
              <span className="text-mono-xs" style={{ color: 'var(--color-ink-muted)' }}>
                v10.0.0 • {activePlatformInfo.size} • {activePlatformInfo.minOS}
              </span>
              <span className="text-mono-xs" style={{ color: '#10B981', fontWeight: 600 }}>
                ✓ {activePlatformInfo.verifyCommand ? 'Verified Checksum Available' : 'Attested by Hardware Enclave'}
              </span>
            </div>

            {/* Verified Key Metrics Strip */}
            <div
              className="glass-panel"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '1.25rem',
                padding: '1rem 1.5rem',
                marginTop: '1.5rem',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(255, 255, 255, 0.85)',
                border: '1px solid rgba(0, 69, 50, 0.08)',
              }}
            >
              <div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-brand-obsidian)' }}>
                  0 Bytes
                </div>
                <div className="text-mono-xs" style={{ color: 'var(--color-ink-muted)', marginTop: '0.1rem' }}>
                  Cloud Telemetry
                </div>
              </div>
              <div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-brand-obsidian)' }}>
                  12 Modules
                </div>
                <div className="text-mono-xs" style={{ color: 'var(--color-ink-muted)', marginTop: '0.1rem' }}>
                  Wealth Taxonomy
                </div>
              </div>
              <div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-brand-obsidian)' }}>
                  1,000 Runs
                </div>
                <div className="text-mono-xs" style={{ color: 'var(--color-ink-muted)', marginTop: '0.1rem' }}>
                  Monte Carlo Runs
                </div>
              </div>
              <div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--color-brand-obsidian)' }}>
                  30-Year
                </div>
                <div className="text-mono-xs" style={{ color: 'var(--color-ink-muted)', marginTop: '0.1rem' }}>
                  Dual-Inflation
                </div>
              </div>
              <div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#10B981' }}>
                  100% Offline
                </div>
                <div className="text-mono-xs" style={{ color: 'var(--color-ink-muted)', marginTop: '0.1rem' }}>
                  Private SQLite
                </div>
              </div>
            </div>

            <div style={{ marginTop: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <span className="text-mono-xs" style={{ color: 'var(--color-brand-mint)', fontWeight: 600 }}>
                ↓ SCROLL TO DISCOVER ARCHITECTURE & MODULES
              </span>
            </div>
          </div>

          {/* Minor (38.2%) Golden Ratio Sovereign Ledger Showcase Card */}
          <div className="interactive-content">
            <div
              className="glass-panel iridescent-border golden-card"
              style={{
                boxShadow: 'var(--shadow-elevated)',
                overflow: 'hidden',
                background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.95), rgba(240, 253, 244, 0.88))',
                padding: 'var(--space-md)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10B981', display: 'inline-block', boxShadow: '0 0 10px #10B981' }} />
                  <span className="text-mono-xs" style={{ fontWeight: 700, color: '#004532' }}>
                    SOVEREIGN FINANCIAL OS LEDGER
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
                  V10.1 ACTIVE
                </span>
              </div>

              {/* Graphic Asset Container */}
              <div
                style={{
                  position: 'relative',
                  margin: 'auto 0',
                  borderRadius: 'var(--radius-sm)',
                  overflow: 'hidden',
                  border: '1px solid rgba(0, 69, 50, 0.1)',
                  boxShadow: '0 8px 24px -6px rgba(0, 69, 50, 0.15)',
                }}
              >
                <img
                  src="/assets/sovereign_card_hero.png"
                  alt="MyCFO Sovereign Hardware Ledger"
                  style={{ width: '100%', height: 'auto', display: 'block' }}
                />
              </div>

              {/* Footer */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderTop: '1px solid rgba(0, 69, 50, 0.1)',
                  paddingTop: '0.5rem',
                }}
              >
                <span className="text-mono-xs" style={{ color: '#004532', fontWeight: 600 }}>
                  LOCAL CPU ENCLAVE
                </span>
                <span className="text-mono-xs" style={{ color: '#10B981', fontWeight: 700 }}>
                  ZERO CLOUD TELEMETRY
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          CHAPTER II: TWO STEPS & LIFECYCLE STRIP (Golden Ratio 38.2% / 61.8%)
          ========================================================================= */}
      <section id="chap-2" className="story-section">
        <div className="golden-grid-reverse" style={{ width: '100%' }}>
          {/* Minor (38.2%) Motion Graphic: Statement Ingestion Engine */}
          <div className="interactive-content">
            <StatementIngestionGraphic />
          </div>

          {/* Major (61.8%) Narrative Block */}
          <div>
            <div style={{ marginBottom: '1rem' }}>
              <GlassPill label="CHAPTER II" metric="TWO STEPS NARRATIVE" variant="emerald" />
            </div>

            <h2 className="display-section text-gradient-emerald">
              Two Steps. Absolute Mastery.
            </h2>

            <p className="text-secondary" style={{ fontSize: 'var(--font-size-body-lg)', marginTop: '1rem', lineHeight: 1.6 }}>
              Drop your raw statements. MyCFO executes non-hallucinating deterministic parsers directly on your CPU.
            </p>

            {/* Lifecycle Strip */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 'var(--space-md)',
                marginTop: '1.75rem',
              }}
            >
              <div className="glass-panel" style={{ padding: 'var(--space-md)' }}>
                <span className="text-mono-xs" style={{ color: 'var(--color-brand-mint)', fontWeight: 700 }}>
                  STEP 01
                </span>
                <h3 style={{ fontSize: 'var(--font-size-body-lg)', color: 'var(--color-brand-obsidian)', marginTop: '0.25rem' }}>
                  Local Statement Import
                </h3>
                <p className="text-secondary" style={{ fontSize: 'var(--font-size-body-sm)', marginTop: '0.5rem' }}>
                  Drop password-protected CAMS, KFintech, CDSL, or NSDL CAS statements. Extracted on your CPU with zero network calls.
                </p>
              </div>

              <div className="glass-panel" style={{ padding: 'var(--space-md)' }}>
                <span className="text-mono-xs" style={{ color: 'var(--color-brand-mint)', fontWeight: 700 }}>
                  STEP 02
                </span>
                <h3 style={{ fontSize: 'var(--font-size-body-lg)', color: 'var(--color-brand-obsidian)', marginTop: '0.25rem' }}>
                  Understand & Stress-Test
                </h3>
                <p className="text-secondary" style={{ fontSize: 'var(--font-size-body-sm)', marginTop: '0.5rem' }}>
                  Instant consolidated family balance sheets, DICGC deposit insurance limit audits, and Indian tax computations.
                </p>
              </div>
            </div>

            {/* Supported Financial Formats Strip */}
            <div
              className="glass-panel"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.65rem',
                padding: '0.85rem 1.25rem',
                marginTop: '1.5rem',
                alignItems: 'center',
                background: 'rgba(255, 255, 255, 0.85)',
                border: '1px solid rgba(0, 69, 50, 0.08)',
                borderRadius: 'var(--radius-md)',
              }}
            >
              <span className="text-mono-xs" style={{ color: '#004532', fontWeight: 700, marginRight: '0.5rem' }}>
                SUPPORTED STATEMENTS:
              </span>
              <span className="text-mono-xs" style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px', color: '#00674E', fontWeight: 600 }}>
                CAMS CAS PDF
              </span>
              <span className="text-mono-xs" style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px', color: '#00674E', fontWeight: 600 }}>
                KFintech Consolidated
              </span>
              <span className="text-mono-xs" style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px', color: '#00674E', fontWeight: 600 }}>
                CDSL Demat Holding
              </span>
              <span className="text-mono-xs" style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px', color: '#00674E', fontWeight: 600 }}>
                NSDL e-CAS
              </span>
              <span className="text-mono-xs" style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px', color: '#00674E', fontWeight: 600 }}>
                DICGC ₹5L Audits
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          CHAPTER III: UNIFIED INDIAN WEALTH TAXONOMY (Golden Ratio 61.8% / 38.2%)
          ========================================================================= */}
      <section id="chap-3" className="story-section">
        <div className="golden-grid" style={{ width: '100%' }}>
          {/* Major (61.8%) 12-Module Configurator */}
          <div>
            <div style={{ marginBottom: '1rem' }}>
              <GlassPill label="CHAPTER III" metric="ASSET TAXONOMY" variant="emerald" />
            </div>

            <h2 className="display-section text-gradient-emerald">
              12 Comprehensive Asset Modules.
            </h2>

            <p className="text-secondary" style={{ fontSize: 'var(--font-size-body-lg)', marginTop: '1rem', lineHeight: 1.6, maxWidth: '640px' }}>
              From RBI D-SIB banking safety audits under DICGC ₹5 Lakh rules to mutual funds, equities, and custom illiquid holdings.
            </p>

            <div style={{ marginTop: '1.5rem' }}>
              <ChipsConfigurator />
            </div>
          </div>

          {/* Minor (38.2%) Balance Sheet Manual Preview */}
          <div className="interactive-content">
            <div
              className="glass-panel iridescent-border golden-card"
              style={{
                boxShadow: 'var(--shadow-elevated)',
                overflow: 'hidden',
                background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.95), rgba(240, 253, 244, 0.9))',
                padding: 'var(--space-md)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="text-mono-xs" style={{ fontWeight: 700, color: '#004532' }}>
                  CONSOLIDATED BALANCE SHEET
                </span>
                <span className="text-mono-xs" style={{ color: '#10B981', fontWeight: 700 }}>
                  12/12 COVERED
                </span>
              </div>

              <div style={{ position: 'relative', margin: 'auto 0', borderRadius: 'var(--radius-sm)', overflow: 'hidden', border: '1px solid rgba(0, 69, 50, 0.1)' }}>
                <img
                  src="/assets/preview_page2.png"
                  alt="Asset Coverage Manual Blueprint"
                  style={{ width: '100%', height: 'auto', display: 'block' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(0, 69, 50, 0.1)', paddingTop: '0.45rem' }}>
                <span className="text-mono-xs" style={{ color: '#004532' }}>
                  STATUTORY COMPLIANT
                </span>
                <span className="text-mono-xs" style={{ color: '#10B981' }}>
                  OFFLINE RECONCILIATION
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          CHAPTER IV: EXPLODED ARCHITECTURAL SLABS (Golden Ratio 38.2% / 61.8%)
          ========================================================================= */}
      <section id="chap-4" className="story-section">
        <div className="golden-grid-reverse" style={{ width: '100%' }}>
          {/* Minor (38.2%) Motion Graphic: FinScore Radar Diagnostic */}
          <div className="interactive-content">
            <FinScoreRadarGraphic />
          </div>

          {/* Major (61.8%) Narrative */}
          <div>
            <div style={{ marginBottom: '1rem' }}>
              <GlassPill label="CHAPTER IV" metric="MODULAR LAYER EXPLOSION" variant="emerald" />
            </div>

            <h2 className="display-section text-gradient-emerald">
              Deterministic Engine & 100-Point FinScore.
            </h2>

            <p className="text-secondary" style={{ fontSize: 'var(--font-size-body-lg)', marginTop: '1rem', lineHeight: 1.6 }}>
              The local architecture operates across specialized analytical tiers: Family Office isolations, statutory Indian tax reports, 100-point FinScore diagnostic engine, and local statement extraction.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-sm)', marginTop: '1.75rem' }}>
              <GlassPill label="FAMILY OFFICE" metric="ISOLATED DBS" />
              <GlassPill label="ACTUARIAL CORE" metric="7 BUCKETS" />
              <GlassPill label="TAX ENGINE" metric="PDF REPORTS" />
              <GlassPill label="DIAGNOSTIC" metric="100-PT FINSCORE" />
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          CHAPTER V: DUAL-INFLATION DECOUPLING (Golden Ratio 61.8% / 38.2%)
          ========================================================================= */}
      <section id="chap-5" className="story-section">
        <div className="golden-grid" style={{ width: '100%' }}>
          {/* Major (61.8%) Motion Graphic: Dual Inflation Simulator */}
          <div className="interactive-content">
            <DualInflationSimGraphic />
          </div>

          {/* Minor (38.2%) Narrative */}
          <div>
            <div style={{ marginBottom: '1rem' }}>
              <GlassPill label="CHAPTER V" metric="DECOUPLING" variant="emerald" />
            </div>

            <h2 className="display-section text-gradient-emerald">
              Dual-Inflation Decoupling.
            </h2>

            <p className="text-secondary" style={{ fontSize: 'var(--font-size-body-lg)', marginTop: '1rem', lineHeight: 1.6 }}>
              Conventional calculators apply a static flat compound rate. MyCFO cleanly decouples lifestyle inflation from healthcare inflation across actuarial buckets.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1.5rem' }}>
              <div className="glass-panel" style={{ padding: '0.85rem 1rem' }}>
                <span className="text-mono-xs" style={{ color: '#00674E', fontWeight: 700 }}>
                  CORE LIFESTYLE INFLATION (10-12%)
                </span>
                <p className="text-secondary" style={{ fontSize: '0.82rem', marginTop: '0.2rem' }}>
                  Covers education, high-end travel, real estate upkeep, and domestic expenses.
                </p>
              </div>

              <div className="glass-panel" style={{ padding: '0.85rem 1rem' }}>
                <span className="text-mono-xs" style={{ color: '#10B981', fontWeight: 700 }}>
                  MEDICAL & HEALTHCARE INFLATION (14-16%)
                </span>
                <p className="text-secondary" style={{ fontSize: '0.82rem', marginTop: '0.2rem' }}>
                  Compounded separately using actuarial medical indices to prevent catastrophic end-of-life corpus ruin.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          CHAPTER VI: ACTUARIAL MONTE CARLO ENGINE (Golden Ratio 38.2% / 61.8%)
          ========================================================================= */}
      <section id="chap-6" className="story-section">
        <div className="golden-grid-reverse" style={{ width: '100%' }}>
          {/* Minor (38.2%) Motion Graphic: Monte Carlo Fan Visualizer */}
          <div className="interactive-content">
            <MonteCarloSimGraphic />
          </div>

          {/* Major (61.8%) Narrative */}
          <div>
            <div style={{ marginBottom: '1rem' }}>
              <GlassPill label="CHAPTER VI" metric="ACTUARIAL MATHEMATICS" variant="emerald" />
            </div>

            <h2 className="display-section text-gradient-emerald">
              1,000-Scenario Actuarial Engine.
            </h2>

            <p className="text-secondary" style={{ fontSize: 'var(--font-size-body-lg)', marginTop: '1rem', lineHeight: 1.6 }}>
              Fat-tailed distributions and sequence of returns risk modeling. 1,000 parallel market shock scenarios compute your precise actuarial ruin probability.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-sm)', marginTop: '1.5rem' }}>
              <GlassPill label="MONTE CARLO" metric="1,000 SCENARIOS" />
              <GlassPill label="CONFIDENCE" metric="P10 / P50 / P90" />
              <GlassPill label="LONGEVITY" metric="40-YEAR RUN" />
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          CHAPTER VII: MULTI-GENERATIONAL VAULTS (Golden Ratio 61.8% / 38.2%)
          ========================================================================= */}
      <section id="chap-7" className="story-section">
        <div className="golden-grid" style={{ width: '100%' }}>
          {/* Major (61.8%) Motion Graphic: Family Tree Enclaves */}
          <div className="interactive-content">
            <FamilyTreeGraphic />
          </div>

          {/* Minor (38.2%) Narrative */}
          <div>
            <div style={{ marginBottom: '1rem' }}>
              <GlassPill label="CHAPTER VII" metric="MULTI-GENERATIONAL" variant="emerald" />
            </div>

            <h2 className="display-section text-gradient-emerald">
              Multi-Generational Family Vaults.
            </h2>

            <p className="text-secondary" style={{ fontSize: 'var(--font-size-body-lg)', marginTop: '1rem', lineHeight: 1.6 }}>
              Manage patriarchal consolidated views alongside completely isolated user enclaves for adult children and minor trusts.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1.5rem' }}>
              <div className="glass-panel" style={{ padding: '0.85rem 1rem' }}>
                <span className="text-mono-xs" style={{ color: '#004532', fontWeight: 700 }}>
                  PHYSICAL SQLITE DIRECTORY PARTITIONING
                </span>
                <p className="text-secondary" style={{ fontSize: '0.82rem', marginTop: '0.2rem' }}>
                  Each family member has their own independent password-protected database file.
                </p>
              </div>

              <div className="glass-panel" style={{ padding: '0.85rem 1rem' }}>
                <span className="text-mono-xs" style={{ color: '#10B981', fontWeight: 700 }}>
                  CONSOLIDATED ESTATE GOVERNANCE
                </span>
                <p className="text-secondary" style={{ fontSize: '0.82rem', marginTop: '0.2rem' }}>
                  View total household net worth without exposing individual transaction details.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          CHAPTER VIII: AIR-GAP DEFENSE (Golden Ratio 38.2% / 61.8%)
          ========================================================================= */}
      <section id="chap-8" className="story-section">
        <div className="golden-grid-reverse" style={{ width: '100%' }}>
          {/* Minor (38.2%) Motion Graphic: Air-Gap Firewall */}
          <div className="interactive-content">
            <AirGapFirewallGraphic />
          </div>

          {/* Major (61.8%) Narrative */}
          <div>
            <div style={{ marginBottom: '1rem' }}>
              <GlassPill label="CHAPTER VIII" metric="AIR-GAP DEFENSE" variant="emerald" />
            </div>

            <h2 className="display-section text-gradient-emerald">
              Severed From The Cloud. By Design.
            </h2>

            <p className="text-secondary" style={{ fontSize: 'var(--font-size-body-lg)', marginTop: '1rem', lineHeight: 1.6 }}>
              No telemetry. No background beacons. Zero API calls sending financial records to remote servers. All computation happens on your hardware silicon.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-sm)', marginTop: '1.5rem' }}>
              <GlassPill label="EGRESS TELEMETRY" metric="0 BYTES" />
              <GlassPill label="HOST BOUND" metric="127.0.0.1 ONLY" />
              <GlassPill label="NETWORK CALLS" metric="ZERO" />
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          CHAPTER IX: THE SOVEREIGN KEY - COMPREHENSIVE DOWNLOAD & VERIFICATION
          ========================================================================= */}
      <section id="chap-9" className="story-section" style={{ textAlign: 'center' }}>
        <div style={{ maxWidth: '960px', margin: '0 auto' }}>
          <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'center' }}>
            <GlassPill label="CHAPTER IX" metric="DOWNLOAD & VERIFICATION" variant="emerald" />
          </div>

          <h2 className="display-hero text-gradient-emerald">
            Reclaim Your Sovereignty.
          </h2>

          <p className="text-secondary" style={{ fontSize: 'var(--font-size-body-lg)', marginTop: '1rem', lineHeight: 1.6, maxWidth: '680px', margin: '1rem auto 0' }}>
            Available across all your devices: Windows, macOS, Android, and iOS. 100% offline, local SQLite database, zero cloud telemetry.
          </p>

          {/* 4-Platform Download Grid + Manual */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: 'var(--space-md)',
              marginTop: '2.5rem',
              textAlign: 'left',
            }}
          >
            {/* Card 1: Windows */}
            <div className="glass-panel" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', border: selectedPlatform === 'windows' ? '2px solid var(--color-brand-mint)' : undefined }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="text-mono-xs" style={{ color: 'var(--color-brand-mint)', fontWeight: 700 }}>
                    WINDOWS
                  </span>
                  <span className="text-mono-xs" style={{ color: 'var(--color-ink-muted)' }}>
                    115.2 MB
                  </span>
                </div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--color-brand-obsidian)', marginTop: '0.4rem' }}>
                  🪟 Windows (.exe)
                </h3>
                <p className="text-secondary" style={{ fontSize: '0.82rem', marginTop: '0.45rem', lineHeight: 1.5 }}>
                  Native installer for Windows 10 & 11 (x64) with SQLite engine, taskbar tray, and local storage safety.
                </p>
              </div>

              <div style={{ marginTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <a
                  href={PLATFORM_DOWNLOADS.windows.url}
                  download="MyCFO-Setup.exe"
                  className="cta-gradient-button"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    padding: '0.7rem 1.15rem',
                    fontSize: '0.85rem',
                    textDecoration: 'none',
                    fontWeight: 700,
                    borderRadius: 'var(--radius-full)',
                    width: '100%',
                    boxSizing: 'border-box',
                  }}
                >
                  <span>Download Installer (120 MB)</span>
                  <span>↓</span>
                </a>
                <a
                  href={PLATFORM_DOWNLOADS.windows.secondaryUrl}
                  download="MyCFO-Portable.exe"
                  style={{
                    textAlign: 'center',
                    fontSize: '0.75rem',
                    color: 'var(--color-brand-deep)',
                    textDecoration: 'none',
                    fontWeight: 600,
                    padding: '0.25rem 0',
                  }}
                >
                  Download Portable USB (120 MB .exe) ↓
                </a>
              </div>
            </div>

            {/* Card 2: macOS */}
            <div className="glass-panel" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', border: selectedPlatform === 'macos' ? '2px solid var(--color-brand-mint)' : undefined }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="text-mono-xs" style={{ color: '#00674E', fontWeight: 700 }}>
                    MACOS
                  </span>
                  <span className="text-mono-xs" style={{ color: 'var(--color-ink-muted)' }}>
                    Universal Binary
                  </span>
                </div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--color-brand-obsidian)', marginTop: '0.4rem' }}>
                  🍏 macOS (.dmg)
                </h3>
                <p className="text-secondary" style={{ fontSize: '0.82rem', marginTop: '0.45rem', lineHeight: 1.5 }}>
                  Optimized for Apple Silicon (M1/M2/M3/M4) and Intel Macs running macOS Monterey+.
                </p>
              </div>

              <div style={{ marginTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <a
                  href={PLATFORM_DOWNLOADS.macos.url}
                  download="MyCFO-Universal.dmg"
                  className="cta-gradient-button"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    padding: '0.7rem 1.15rem',
                    fontSize: '0.85rem',
                    textDecoration: 'none',
                    fontWeight: 700,
                    borderRadius: 'var(--radius-full)',
                    width: '100%',
                    boxSizing: 'border-box',
                  }}
                >
                  <span>Download for macOS</span>
                  <span>↓</span>
                </a>
                <span style={{ textAlign: 'center', fontSize: '0.72rem', color: 'var(--color-ink-muted)' }}>
                  Run <code>npm run build:mac</code> on Mac for universal signed DMG
                </span>
              </div>
            </div>

            {/* Card 3: Android */}
            <div className="glass-panel" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', border: selectedPlatform === 'android' ? '2px solid var(--color-brand-mint)' : undefined }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="text-mono-xs" style={{ color: '#10B981', fontWeight: 700 }}>
                    ANDROID
                  </span>
                  <span className="text-mono-xs" style={{ color: 'var(--color-ink-muted)' }}>
                    Gradle / Android Studio
                  </span>
                </div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--color-brand-obsidian)', marginTop: '0.4rem' }}>
                  🤖 Android (.apk)
                </h3>
                <p className="text-secondary" style={{ fontSize: '0.82rem', marginTop: '0.45rem', lineHeight: 1.5 }}>
                  Standalone APK with local-first encrypted SQLite database and native biometric fingerprint login.
                </p>
              </div>

              <div style={{ marginTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <a
                  href={PLATFORM_DOWNLOADS.android.url}
                  download="MyCFO-v10.apk"
                  className="cta-gradient-button"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    padding: '0.7rem 1.15rem',
                    fontSize: '0.85rem',
                    textDecoration: 'none',
                    fontWeight: 700,
                    borderRadius: 'var(--radius-full)',
                    width: '100%',
                    boxSizing: 'border-box',
                  }}
                >
                  <span>Download APK</span>
                  <span>↓</span>
                </a>
                <a
                  href={PLATFORM_DOWNLOADS.android.secondaryUrl}
                  download="MyCFO-Android-Project.zip"
                  style={{
                    textAlign: 'center',
                    fontSize: '0.75rem',
                    color: 'var(--color-brand-deep)',
                    textDecoration: 'none',
                    fontWeight: 600,
                    padding: '0.25rem 0',
                  }}
                >
                  Download Android Studio Project (.zip) ↓
                </a>
              </div>
            </div>

            {/* Card 4: iOS */}
            <div className="glass-panel" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', border: selectedPlatform === 'ios' ? '2px solid var(--color-brand-mint)' : undefined }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="text-mono-xs" style={{ color: '#004532', fontWeight: 700 }}>
                    IOS / IPADOS
                  </span>
                  <span className="text-mono-xs" style={{ color: 'var(--color-ink-muted)' }}>
                    PWApp & Xcode Native
                  </span>
                </div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--color-brand-obsidian)', marginTop: '0.4rem' }}>
                  📱 iOS (iPhone & iPad)
                </h3>
                <p className="text-secondary" style={{ fontSize: '0.82rem', marginTop: '0.45rem', lineHeight: 1.5 }}>
                  Tailored mobile family office interface for iPhone & iPad with Face ID Hardware Enclave security.
                </p>
              </div>

              <div style={{ marginTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <a
                  href="/app/"
                  className="cta-gradient-button"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    padding: '0.7rem 1.15rem',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    borderRadius: 'var(--radius-full)',
                    width: '100%',
                    boxSizing: 'border-box',
                    textDecoration: 'none',
                    color: '#FFFFFF',
                  }}
                >
                  <span>Launch MyCFO Web App</span>
                  <span>↗</span>
                </a>
                <button
                  onClick={() => window.dispatchEvent(new CustomEvent('mycfo:open-ios-pwa-prompt'))}
                  className="cta-secondary-button"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    padding: '0.65rem 1.15rem',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    borderRadius: 'var(--radius-full)',
                    width: '100%',
                    boxSizing: 'border-box',
                    cursor: 'pointer',
                  }}
                >
                  <span>Install Safari App (PWA)</span>
                  <span>📱</span>
                </button>
                <a
                  href="/downloads/MyCFO-iOS-Xcode.zip"
                  download="MyCFO-iOS-Xcode.zip"
                  style={{
                    textAlign: 'center',
                    fontSize: '0.75rem',
                    color: 'var(--color-brand-deep)',
                    textDecoration: 'none',
                    fontWeight: 600,
                    padding: '0.25rem 0',
                  }}
                >
                  Download Xcode iOS Project (.zip) ↓
                </a>
              </div>
            </div>
          </div>

          {/* Card 5: Comprehensive Application Manual */}
          <div
            className="glass-panel"
            style={{
              marginTop: '1.5rem',
              padding: '1.5rem 2rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem',
              textAlign: 'left',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="text-mono-xs" style={{ color: '#10B981', fontWeight: 700 }}>
                  DOCUMENTATION BLUEPRINT
                </span>
                <span className="text-mono-xs" style={{ color: 'var(--color-ink-muted)' }}>
                  65 PAGES • 2.4 MB PDF
                </span>
              </div>
              <div style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--color-brand-obsidian)', marginTop: '0.25rem' }}>
                Comprehensive Application Manual & Financial Actuarial Specifications
              </div>
              <div className="text-secondary" style={{ fontSize: '0.82rem', marginTop: '0.2rem' }}>
                Full documentation covering CAS PDF ingestion, 7-bucket dual inflation math, and SQLite schema architecture.
              </div>
            </div>

            <a
              href="/MyCFO_Comprehensive_Application_Manual.pdf"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.75rem 1.35rem',
                fontSize: '0.85rem',
                textDecoration: 'none',
                fontWeight: 700,
                color: '#004532',
                background: 'rgba(255, 255, 255, 0.95)',
                border: '1.5px solid rgba(0, 69, 50, 0.2)',
                borderRadius: 'var(--radius-full)',
                boxShadow: '0 4px 12px rgba(0, 69, 50, 0.06)',
                whiteSpace: 'nowrap',
              }}
            >
              <span>Open Manual (PDF)</span>
              <span>↗</span>
            </a>
          </div>



          {/* System Requirements Across Platforms */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              gap: '1.5rem',
              marginTop: '1.75rem',
              flexWrap: 'wrap',
            }}
          >
            <span className="text-mono-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Windows: 10/11 x64
            </span>
            <span className="text-mono-xs" style={{ color: 'var(--color-ink-muted)' }}>
              macOS: Monterey 12+
            </span>
            <span className="text-mono-xs" style={{ color: 'var(--color-ink-muted)' }}>
              Android: 10.0+
            </span>
            <span className="text-mono-xs" style={{ color: 'var(--color-ink-muted)' }}>
              iOS: 16.0+
            </span>
            <span className="text-mono-xs" style={{ color: 'var(--color-brand-mint)', fontWeight: 600 }}>
              Network: 100% Offline Capable
            </span>
          </div>

          {/* Simple Clean Footer */}
          <footer
            style={{
              marginTop: '4rem',
              paddingTop: '2rem',
              borderTop: '1px solid rgba(0, 69, 50, 0.1)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem',
            }}
          >
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--color-brand-obsidian)' }}>
                MyCFO V10.1
              </div>
              <div className="text-mono-xs" style={{ color: 'var(--color-ink-muted)', marginTop: '0.2rem' }}>
                Private Sovereign Family-Office Financial Intelligence OS. Zero Cloud Telemetry.
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1.25rem', alignItems: 'center' }}>
              <a
                href="/MyCFO_Comprehensive_Application_Manual.pdf"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: '0.82rem', color: '#00674E', textDecoration: 'none', fontWeight: 600 }}
              >
                Manual (PDF)
              </a>
              <a
                href={PLATFORM_DOWNLOADS.windows.url}
                download
                style={{ fontSize: '0.82rem', color: '#00674E', textDecoration: 'none', fontWeight: 600 }}
              >
                Download (.exe)
              </a>
              <a
                href="#chap-1"
                style={{ fontSize: '0.82rem', color: 'var(--color-ink-muted)', textDecoration: 'none' }}
              >
                Back to Top ↑
              </a>
            </div>
          </footer>
        </div>
      </section>

      {/* iOS Installation & Setup Guide Modal */}
      {showIosModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            backgroundColor: 'rgba(5, 20, 15, 0.72)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.25rem',
          }}
          onClick={() => setShowIosModal(false)}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              color: '#0B1F1A',
              borderRadius: '24px',
              maxWidth: '680px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '2.25rem',
              boxShadow: '0 25px 60px -15px rgba(0, 69, 50, 0.45)',
              border: '1.5px solid rgba(0, 69, 50, 0.2)',
              position: 'relative',
              textAlign: 'left',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close Button */}
            <button
              onClick={() => setShowIosModal(false)}
              aria-label="Close iOS guide"
              style={{
                position: 'absolute',
                top: '1.25rem',
                right: '1.25rem',
                background: 'rgba(0, 69, 50, 0.08)',
                border: 'none',
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.1rem',
                color: '#004532',
                fontWeight: 700,
                transition: 'all 0.2s ease',
              }}
            >
              ✕
            </button>

            {/* Header Badge & Title */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <span
                style={{
                  fontFamily: 'var(--font-family-mono)',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                  background: 'rgba(0, 69, 50, 0.1)',
                  color: '#004532',
                  padding: '0.2rem 0.55rem',
                  borderRadius: '6px',
                  textTransform: 'uppercase',
                }}
              >
                iOS & iPadOS Guide
              </span>
              <span
                style={{
                  fontFamily: 'var(--font-family-mono)',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  color: '#10B981',
                }}
              >
                ● 100% PRIVATE & OFFLINE
              </span>
            </div>

            <h2
              style={{
                fontSize: '1.55rem',
                fontWeight: 800,
                color: '#004532',
                margin: '0 0 0.5rem',
                lineHeight: 1.25,
              }}
            >
              Running MyCFO on iPhone & iPad
            </h2>

            <p style={{ fontSize: '0.86rem', color: '#475569', lineHeight: 1.55, margin: '0 0 1.5rem' }}>
              Due to Apple's sandbox architecture, iOS does not allow direct downloading and running of raw executable (.exe / .ipa) files from web browsers. MyCFO provides <strong>two official sovereign paths</strong> to run on iOS:
            </p>

            {/* Option 1: PWA Add to Home Screen (Recommended) */}
            <div
              style={{
                background: 'rgba(0, 69, 50, 0.03)',
                border: '1.5px solid rgba(0, 103, 78, 0.2)',
                borderRadius: '16px',
                padding: '1.25rem',
                marginBottom: '1.25rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800, color: '#004532', fontSize: '0.98rem' }}>
                  <span>🚀</span>
                  <span>Option 1: Instant Safari App (Recommended)</span>
                </div>
                <span style={{ fontSize: '0.68rem', fontFamily: 'var(--font-family-mono)', background: '#10B981', color: '#FFFFFF', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: 700 }}>
                  NO APP STORE NEEDED
                </span>
              </div>
              <p style={{ fontSize: '0.82rem', color: '#475569', margin: '0 0 0.75rem', lineHeight: 1.5 }}>
                Run the responsive mobile interface directly on your iPhone or iPad as an encrypted Progressive Web App with zero third-party telemetry:
              </p>
              <ol style={{ fontSize: '0.82rem', color: '#1E293B', paddingLeft: '1.25rem', margin: 0, lineHeight: 1.65 }}>
                <li>Open <strong>Safari</strong> on your iPhone or iPad.</li>
                <li>Navigate to your MyCFO web application link.</li>
                <li>Tap the <strong>Share</strong> button (the square with an arrow pointing up <strong>⎋ / 📤</strong>).</li>
                <li>Scroll down and tap <strong>"Add to Home Screen"</strong> (<strong>➕</strong>).</li>
                <li>Tap <strong>"Add"</strong> in the top right corner.</li>
              </ol>
              <div style={{ marginTop: '0.75rem', fontSize: '0.76rem', color: '#004532', fontWeight: 600, background: 'rgba(0, 69, 50, 0.06)', padding: '0.45rem 0.75rem', borderRadius: '8px' }}>
                ✓ Launches full-screen without browser URL bars • Stores encrypted balance sheets offline locally
              </div>
            </div>

            {/* Option 2: Full Native Xcode Project Download */}
            <div
              style={{
                background: 'rgba(255, 255, 255, 0.95)',
                border: '1.5px solid rgba(0, 69, 50, 0.12)',
                borderRadius: '16px',
                padding: '1.25rem',
                marginBottom: '1.25rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800, color: '#004532', fontSize: '0.98rem' }}>
                  <span>🛠️</span>
                  <span>Option 2: Native Xcode iOS Project (.zip)</span>
                </div>
                <span style={{ fontSize: '0.68rem', fontFamily: 'var(--font-family-mono)', background: 'rgba(0, 69, 50, 0.1)', color: '#004532', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: 700 }}>
                  XCODE & CAPACITOR
                </span>
              </div>
              <p style={{ fontSize: '0.82rem', color: '#475569', margin: '0 0 0.85rem', lineHeight: 1.5 }}>
                If you have a Mac or developer workstation, download the complete native iOS project (includes <code>App.xcworkspace</code>, Swift bridges, and mobile asset bundles) to compile and install via USB using a free Apple ID:
              </p>
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <a
                  href="/downloads/MyCFO-iOS-Xcode.zip"
                  download="MyCFO-iOS-Xcode.zip"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    background: '#004532',
                    color: '#FFFFFF',
                    padding: '0.6rem 1.15rem',
                    borderRadius: 'var(--radius-full)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    textDecoration: 'none',
                    boxShadow: '0 4px 12px rgba(0, 69, 50, 0.25)',
                  }}
                >
                  <span>Download Xcode Project (.zip • 5.5 MB)</span>
                  <span>↓</span>
                </a>
                <span style={{ fontSize: '0.74rem', color: '#64748B', fontFamily: 'var(--font-family-mono)' }}>
                  Opens in Xcode 15+ / macOS
                </span>
              </div>
            </div>

            {/* Option 3: TestFlight / Enterprise Info */}
            <div
              style={{
                background: 'rgba(241, 245, 249, 0.6)',
                border: '1px solid rgba(203, 213, 225, 0.8)',
                borderRadius: '12px',
                padding: '0.9rem 1.15rem',
                marginBottom: '1.5rem',
                fontSize: '0.78rem',
                color: '#475569',
                lineHeight: 1.5,
              }}
            >
              <strong style={{ color: '#1E293B' }}>Family Office Enterprise / TestFlight:</strong> Organizations wishing to deploy MyCFO to multiple family members wirelessly without USB cables can sign the project using their Apple Developer Team Account ($99/yr) and push to internal TestFlight testers.
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                onClick={() => setShowIosModal(false)}
                style={{
                  padding: '0.65rem 1.4rem',
                  borderRadius: 'var(--radius-full)',
                  border: '1px solid rgba(0, 69, 50, 0.2)',
                  background: '#FFFFFF',
                  color: '#004532',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Close Guide
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
