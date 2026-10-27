/**
 * MyCFO V10.0 Minimal Chapter Rail (I to IX) & Responsive Navigation
 * Fully responsive on mobile, tablet, and desktop viewports.
 */

import React, { useState } from 'react';
import { useAppStore } from '../state/store';

const CHAPTERS = [
  { roman: 'I', title: 'The Sovereign Vault' },
  { roman: 'II', title: 'Two Steps Lifecycle' },
  { roman: 'III', title: 'Configure Modules' },
  { roman: 'IV', title: 'Exploded View' },
  { roman: 'V', title: 'Decoupling' },
  { roman: 'VI', title: 'Actuarial Forecast' },
  { roman: 'VII', title: 'Generations' },
  { roman: 'VIII', title: 'Private Enclave' },
  { roman: 'IX', title: 'Key Card Finale' },
];

export const ChapterRail: React.FC = () => {
  const scrollProgress = useAppStore((state) => state.scrollProgress);
  const soundEnabled = useAppStore((state) => state.soundEnabled);
  const setSoundEnabled = useAppStore((state) => state.setSoundEnabled);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Active chapter index (0 to 8)
  const currentChapterIdx = Math.min(8, Math.floor(scrollProgress * 9));

  const handleChapterClick = (idx: number) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(`chap-${idx + 1}`);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <>
      {/* Top Header Bar: Brand, Responsive Navigation, Sound & Download */}
      <header
        className="app-top-header"
        style={{
          position: 'sticky',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 90,
          background: 'rgba(255, 255, 255, 0.94)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderBottom: '1px solid rgba(0, 69, 50, 0.08)',
          boxShadow: '0 4px 20px -4px rgba(0, 69, 50, 0.04)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '0.75rem 1.25rem',
            maxWidth: '1360px',
            margin: '0 auto',
            width: '100%',
            boxSizing: 'border-box',
          }}
        >
          {/* Brand */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <a
              href="#chap-1"
              onClick={() => setMobileMenuOpen(false)}
              style={{
                textDecoration: 'none',
                fontFamily: 'var(--font-family-display)',
                fontWeight: 800,
                fontSize: '1.2rem',
                letterSpacing: '-0.02em',
                color: 'var(--color-brand-obsidian)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                whiteSpace: 'nowrap',
              }}
            >
              MyCFO <span style={{ color: 'var(--color-brand-mint)', fontWeight: 600 }}>V10.1</span>
            </a>

            <span
              className="desktop-only-badge"
              style={{
                fontFamily: 'var(--font-family-mono)',
                fontSize: '0.65rem',
                padding: '0.2rem 0.55rem',
                borderRadius: 'var(--radius-full)',
                background: 'rgba(0, 69, 50, 0.07)',
                color: 'var(--color-brand-deep)',
                fontWeight: 700,
                letterSpacing: '0.04em',
                whiteSpace: 'nowrap',
              }}
            >
              FAMILY OFFICE OS
            </span>
          </div>

          {/* Desktop Navigation Links */}
          <nav
            className="desktop-nav"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '1.15rem',
            }}
          >
            <a href="#chap-2" style={navLinkStyle}>Ingestion</a>
            <a href="#chap-3" style={navLinkStyle}>12 Modules</a>
            <a href="#chap-4" style={navLinkStyle}>Architecture</a>
            <a href="#chap-5" style={navLinkStyle}>Dual-Inflation</a>
            <a href="#chap-6" style={navLinkStyle}>Actuarial</a>
            <a href="#chap-8" style={navLinkStyle}>Air-Gap Security</a>
            <a
              href="/MyCFO_Comprehensive_Application_Manual.pdf"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                ...navLinkStyle,
                fontWeight: 700,
                color: '#00674E',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
              }}
            >
              Manual (PDF) ↗
            </a>
            <a
              href="/app/"
              style={{
                ...navLinkStyle,
                fontWeight: 700,
                color: 'var(--color-brand-deep)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                background: 'rgba(0, 69, 50, 0.06)',
                padding: '0.25rem 0.65rem',
                borderRadius: 'var(--radius-full)',
              }}
            >
              Launch Web App ↗
            </a>
          </nav>

          {/* Action Controls: Sound, Vault Replay & Direct Download */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            {/* Replay Vault Door Entrance Button (Desktop) */}
            <button
              className="desktop-only-action"
              onClick={() => {
                window.dispatchEvent(new CustomEvent('mycfo:replay-vault'));
              }}
              aria-label="Replay Vault Door Entrance"
              title="Inspect & Replay Vault Door Entrance [R]"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.42rem 0.75rem',
                borderRadius: 'var(--radius-full)',
                background: 'rgba(255, 255, 255, 0.85)',
                border: '1px solid rgba(0, 69, 50, 0.12)',
                color: 'var(--color-brand-obsidian)',
                fontFamily: 'var(--font-family-mono)',
                fontSize: '0.7rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                minHeight: '38px',
              }}
            >
              <span>Vault ⟲</span>
            </button>

            {/* Sound Toggle (Desktop) */}
            <button
              className="desktop-only-action"
              onClick={() => setSoundEnabled(!soundEnabled)}
              aria-label="Toggle procedural Web Audio"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.42rem 0.75rem',
                borderRadius: 'var(--radius-full)',
                background: soundEnabled ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255, 255, 255, 0.85)',
                border: '1px solid rgba(0, 69, 50, 0.12)',
                color: soundEnabled ? 'var(--color-brand-obsidian)' : 'var(--color-ink-muted)',
                fontFamily: 'var(--font-family-mono)',
                fontSize: '0.7rem',
                fontWeight: 600,
                cursor: 'pointer',
                minHeight: '38px',
              }}
            >
              {soundEnabled ? '🔊 Sound' : '🔈 Mute'}
            </button>

            {/* Direct Download Button (Responsive Pill) */}
            <a
              href="#chap-9"
              onClick={() => setMobileMenuOpen(false)}
              className="cta-gradient-button header-download-btn"
              style={{
                padding: '0.42rem 1rem',
                fontSize: '0.78rem',
                fontWeight: 700,
                textDecoration: 'none',
                borderRadius: 'var(--radius-full)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                minHeight: '38px',
                whiteSpace: 'nowrap',
              }}
            >
              <span>Download</span>
              <span style={{ fontSize: '0.85rem' }}>↓</span>
            </a>

            {/* Mobile Hamburger Menu Toggle Button */}
            <button
              className="mobile-nav-toggle-btn"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
              style={{
                display: 'none', // Overridden in CSS for <= 900px
                alignItems: 'center',
                justifyContent: 'center',
                width: '40px',
                height: '40px',
                borderRadius: 'var(--radius-full)',
                background: mobileMenuOpen ? 'rgba(0, 69, 50, 0.15)' : 'rgba(0, 69, 50, 0.06)',
                border: '1px solid rgba(0, 69, 50, 0.18)',
                color: '#004532',
                fontSize: '1.2rem',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
            >
              {mobileMenuOpen ? '✕' : '☰'}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu Drawer */}
        {mobileMenuOpen && (
          <div
            className="mobile-nav-drawer"
            style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              right: 0,
              background: '#FFFFFF',
              borderBottom: '2px solid rgba(0, 69, 50, 0.18)',
              boxShadow: '0 24px 48px rgba(0, 30, 20, 0.25)',
              padding: '1.25rem 1.25rem 1.5rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
              maxHeight: '80vh',
              overflowY: 'auto',
              zIndex: 100,
            }}
          >
            <div style={{ fontSize: '0.72rem', fontFamily: 'var(--font-family-mono)', color: 'var(--color-ink-muted)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
              Story Navigation (Chapters I - IX)
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              {CHAPTERS.map((chap, idx) => (
                <button
                  key={chap.roman}
                  onClick={() => handleChapterClick(idx)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.65rem 0.85rem',
                    background: currentChapterIdx === idx ? 'rgba(0, 69, 50, 0.08)' : 'rgba(0, 69, 50, 0.02)',
                    border: currentChapterIdx === idx ? '1px solid var(--color-brand-mint)' : '1px solid rgba(0, 69, 50, 0.08)',
                    borderRadius: '8px',
                    color: currentChapterIdx === idx ? '#004532' : 'var(--color-ink-primary)',
                    fontWeight: currentChapterIdx === idx ? 700 : 500,
                    fontSize: '0.8rem',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ fontFamily: 'var(--font-family-mono)', fontWeight: 800, color: 'var(--color-brand-deep)', minWidth: '1.5rem' }}>
                    {chap.roman}
                  </span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {chap.title}
                  </span>
                </button>
              ))}
            </div>

            <div style={{ borderTop: '1px solid rgba(0, 69, 50, 0.08)', paddingTop: '0.85rem', marginTop: '0.25rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              <a
                href="/app/"
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  flex: '1 1 100%',
                  padding: '0.75rem',
                  textAlign: 'center',
                  background: 'linear-gradient(135deg, #004532 0%, #10B981 100%)',
                  borderRadius: '8px',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  textDecoration: 'none',
                  boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
                }}
              >
                Launch MyCFO Web App (Online) ↗
              </a>

              <a
                href="/MyCFO_Comprehensive_Application_Manual.pdf"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  flex: '1 1 100%',
                  padding: '0.65rem',
                  textAlign: 'center',
                  background: 'rgba(0, 103, 78, 0.06)',
                  border: '1px solid rgba(0, 103, 78, 0.2)',
                  borderRadius: '8px',
                  color: '#004532',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  textDecoration: 'none',
                }}
              >
                Comprehensive Manual (65-Page PDF) ↗
              </a>

              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  window.dispatchEvent(new CustomEvent('mycfo:replay-vault'));
                }}
                style={{
                  flex: '1 1 calc(50% - 0.25rem)',
                  padding: '0.65rem',
                  background: 'rgba(0, 69, 50, 0.04)',
                  border: '1px solid rgba(0, 69, 50, 0.1)',
                  borderRadius: '8px',
                  color: '#004532',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Vault Animation ⟲
              </button>

              <button
                onClick={() => setSoundEnabled(!soundEnabled)}
                style={{
                  flex: '1 1 calc(50% - 0.25rem)',
                  padding: '0.65rem',
                  background: soundEnabled ? 'rgba(16, 185, 129, 0.15)' : 'rgba(0, 69, 50, 0.04)',
                  border: '1px solid rgba(0, 69, 50, 0.1)',
                  borderRadius: '8px',
                  color: '#004532',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {soundEnabled ? '🔊 Sound: ON' : '🔈 Sound: OFF'}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Right Side Vertical Chapter Rail (I to IX) - Desktop Only */}
      <aside
        className="desktop-chapter-rail"
        aria-label="Chapter progression"
        style={{
          position: 'fixed',
          right: '1.5rem',
          top: '50%',
          transform: 'translateY(-50%)',
          zIndex: 40,
          display: 'flex',
          flexDirection: 'column',
          gap: '0.55rem',
          background: 'rgba(255, 255, 255, 0.75)',
          backdropFilter: 'blur(12px)',
          padding: '0.75rem 0.45rem',
          borderRadius: 'var(--radius-full)',
          border: '1px solid rgba(0, 69, 50, 0.08)',
          boxShadow: '0 8px 24px -6px rgba(0, 69, 50, 0.08)',
        }}
      >
        {CHAPTERS.map((chap, idx) => {
          const isActive = currentChapterIdx === idx;
          return (
            <button
              key={chap.roman}
              onClick={() => handleChapterClick(idx)}
              title={chap.title}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '0.45rem',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                padding: '0.15rem 0.25rem',
              }}
            >
              <span
                style={{
                  fontFamily: 'var(--font-family-mono)',
                  fontSize: '0.62rem',
                  color: isActive ? 'var(--color-brand-obsidian)' : 'var(--color-ink-muted)',
                  fontWeight: isActive ? 800 : 500,
                  opacity: isActive ? 1 : 0.45,
                  transition: 'opacity 0.2s ease, color 0.2s ease',
                  letterSpacing: '0.04em',
                }}
              >
                {chap.roman}
              </span>

              <div
                style={{
                  width: isActive ? 18 : 6,
                  height: 3,
                  borderRadius: 2,
                  background: isActive ? 'var(--color-brand-mint)' : 'rgba(0, 69, 50, 0.2)',
                  transition: 'width 0.25s ease, background-color 0.25s ease',
                }}
              />
            </button>
          );
        })}
      </aside>
    </>
  );
};

const navLinkStyle: React.CSSProperties = {
  fontSize: '0.82rem',
  fontWeight: 600,
  color: 'var(--color-ink-secondary)',
  textDecoration: 'none',
  transition: 'color 0.2s ease',
};

export default ChapterRail;
