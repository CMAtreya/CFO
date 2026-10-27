/**
 * MyCFO V10.0 Instant Safari PWA Install Prompt for iOS Mobile Users
 * 
 * Automatically detects iPhone, iPad, and iPod mobile users running Safari.
 * Prompts them to "Add to Home Screen" as an encrypted standalone PWA.
 * Features a clean close button and session dismissal persistence.
 */

import React, { useEffect, useState } from 'react';

export function isIosMobileDevice(): boolean {
  if (typeof window === 'undefined' || !window.navigator) return false;
  const ua = window.navigator.userAgent || '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isIpadOS = /Macintosh/i.test(ua) && window.navigator.maxTouchPoints > 1;
  return isIos || isIpadOS;
}

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const isStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const isDisplayModeStandalone = window.matchMedia('(display-mode: standalone)').matches;
  return isStandalone || isDisplayModeStandalone;
}

export const IosPwaInstallPrompt: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isIos = isIosMobileDevice();

    // Auto-prompt ONLY for iOS mobile users who are not in standalone mode and haven't dismissed yet
    const alreadyStandalone = isRunningStandalone();
    const isDismissed = sessionStorage.getItem('mycfo_ios_pwa_dismissed') === 'true';

    if (isIos && !alreadyStandalone && !isDismissed) {
      const timer = setTimeout(() => {
        setIsOpen(true);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, []);

  // Listen for manual open trigger (e.g. from platform buttons)
  useEffect(() => {
    const handleOpen = async () => {
      // Check if browser fired native beforeinstallprompt (Android Chrome / Edge / Desktop Chrome)
      const deferredPrompt = (window as unknown as { deferredPwaPrompt?: { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } }).deferredPwaPrompt;
      if (deferredPrompt && typeof deferredPrompt.prompt === 'function') {
        try {
          await deferredPrompt.prompt();
          const choice = await deferredPrompt.userChoice;
          if (choice?.outcome === 'accepted') {
            (window as unknown as { deferredPwaPrompt?: unknown }).deferredPwaPrompt = null;
            return;
          }
        } catch {
          // If prompt fails or rejected, fallback to instructions modal
        }
      }
      setIsOpen(true);
    };

    window.addEventListener('mycfo:open-ios-pwa-prompt', handleOpen);
    return () => window.removeEventListener('mycfo:open-ios-pwa-prompt', handleOpen);
  }, []);

  const handleDismiss = () => {
    setIsOpen(false);
    try {
      sessionStorage.setItem('mycfo_ios_pwa_dismissed', 'true');
    } catch {
      // Ignore storage errors in private browsing
    }
  };

  if (!isOpen) return null;

  const isIos = isIosMobileDevice();
  const isAndroid = typeof window !== 'undefined' && /Android/i.test(navigator.userAgent || '');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Install MyCFO PWA"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'rgba(5, 20, 15, 0.65)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        padding: '0 0 max(1rem, env(safe-area-inset-bottom, 1rem)) 0',
        animation: 'pwaBackdropFadeIn 0.25s ease-out',
      }}
      onClick={handleDismiss}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '480px',
          background: '#FFFFFF',
          borderRadius: '24px 24px 18px 18px',
          padding: '1.5rem 1.4rem 1.3rem',
          boxShadow: '0 -10px 40px rgba(0, 45, 31, 0.28), 0 0 1px rgba(0, 0, 0, 0.1)',
          border: '1.5px solid rgba(0, 69, 50, 0.18)',
          position: 'relative',
          color: '#0B1F1A',
          boxSizing: 'border-box',
          margin: '0 0.85rem',
          animation: 'pwaSlideUp 0.32s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Top Pull Bar Indicator */}
        <div
          style={{
            width: '40px',
            height: '4px',
            borderRadius: '2px',
            background: 'rgba(0, 69, 50, 0.2)',
            margin: '0 auto 1.1rem',
          }}
        />

        {/* Close Button (✕) */}
        <button
          onClick={handleDismiss}
          aria-label="Close PWA install popup"
          style={{
            position: 'absolute',
            top: '1.1rem',
            right: '1.1rem',
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            background: 'rgba(0, 69, 50, 0.08)',
            border: 'none',
            color: '#004532',
            fontSize: '1.1rem',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background 0.2s ease',
          }}
        >
          ✕
        </button>

        {/* App Identity Row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '0.9rem' }}>
          <img
            src="/assets/logo.png"
            alt="MyCFO App Icon"
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              objectFit: 'cover',
              boxShadow: '0 4px 14px rgba(0, 69, 50, 0.2)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              background: '#001A12',
            }}
          />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <span style={{ fontWeight: 800, fontSize: '1.1rem', color: '#004532' }}>MyCFO V10.1</span>
              <span
                style={{
                  fontSize: '0.62rem',
                  fontFamily: 'var(--font-family-mono, monospace)',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#00674E',
                  padding: '0.15rem 0.45rem',
                  borderRadius: '4px',
                  fontWeight: 700,
                }}
              >
                {isIos ? 'SAFARI PWA' : 'INSTANT PWA'}
              </span>
            </div>
            <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '0.15rem' }}>
              Instant Offline Sovereign Wealth OS
            </div>
          </div>
        </div>

        {/* Headline */}
        <h3
          style={{
            fontSize: '1.15rem',
            fontWeight: 800,
            color: '#004532',
            margin: '0 0 0.4rem',
            letterSpacing: '-0.01em',
          }}
        >
          {isIos
            ? 'Install MyCFO on your iPhone / iPad'
            : isAndroid
            ? 'Install MyCFO App on Android'
            : 'Install MyCFO Progressive Web App'}
        </h3>

        <p style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.45, margin: '0 0 1rem' }}>
          {isIos
            ? 'Apple iOS enables you to run MyCFO as a full-screen, native-feeling mobile app with local encrypted database storage, offline capability, and zero App Store telemetry:'
            : 'Run MyCFO as a full-screen, offline-capable application directly on your device with local storage and zero cloud telemetry:'}
        </p>

        {/* Step-by-Step Instructions */}
        <div
          style={{
            background: 'rgba(0, 69, 50, 0.04)',
            border: '1px solid rgba(0, 69, 50, 0.12)',
            borderRadius: '14px',
            padding: '0.9rem 1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            marginBottom: '1.15rem',
          }}
        >
          {isIos ? (
            <>
              {/* iOS Step 1 */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: '#FFFFFF',
                    border: '1px solid rgba(0, 69, 50, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.1rem',
                    flexShrink: 0,
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.05)',
                  }}
                >
                  📤
                </div>
                <div style={{ fontSize: '0.82rem', color: '#1E293B', lineHeight: 1.35 }}>
                  <strong>1. Tap the Share button</strong> in Safari&apos;s bottom toolbar (square with arrow pointing up).
                </div>
              </div>

              {/* iOS Step 2 */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: '#FFFFFF',
                    border: '1px solid rgba(0, 69, 50, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.05rem',
                    flexShrink: 0,
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.05)',
                  }}
                >
                  ➕
                </div>
                <div style={{ fontSize: '0.82rem', color: '#1E293B', lineHeight: 1.35 }}>
                  <strong>2. Tap &quot;Add to Home Screen&quot;</strong> and tap <strong>Add</strong> in the top-right corner.
                </div>
              </div>
            </>
          ) : isAndroid ? (
            <>
              {/* Android Step 1 */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: '#FFFFFF',
                    border: '1px solid rgba(0, 69, 50, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.1rem',
                    flexShrink: 0,
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.05)',
                  }}
                >
                  ⋮
                </div>
                <div style={{ fontSize: '0.82rem', color: '#1E293B', lineHeight: 1.35 }}>
                  <strong>1. Tap the Chrome Menu</strong> (three dots in the top-right corner).
                </div>
              </div>

              {/* Android Step 2 */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: '#FFFFFF',
                    border: '1px solid rgba(0, 69, 50, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.05rem',
                    flexShrink: 0,
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.05)',
                  }}
                >
                  📲
                </div>
                <div style={{ fontSize: '0.82rem', color: '#1E293B', lineHeight: 1.35 }}>
                  <strong>2. Tap &quot;Install app&quot;</strong> or &quot;Add to Home screen&quot;.
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Desktop Step 1 */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: '#FFFFFF',
                    border: '1px solid rgba(0, 69, 50, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.1rem',
                    flexShrink: 0,
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.05)',
                  }}
                >
                  ⊕
                </div>
                <div style={{ fontSize: '0.82rem', color: '#1E293B', lineHeight: 1.35 }}>
                  <strong>1. Click the Install icon</strong> (⊕ or desktop monitor) in your browser address bar.
                </div>
              </div>

              {/* Desktop Step 2 */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    background: '#FFFFFF',
                    border: '1px solid rgba(0, 69, 50, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.05rem',
                    flexShrink: 0,
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.05)',
                  }}
                >
                  💻
                </div>
                <div style={{ fontSize: '0.82rem', color: '#1E293B', lineHeight: 1.35 }}>
                  <strong>2. Click &quot;Install&quot;</strong> to run MyCFO as a standalone desktop window.
                </div>
              </div>
            </>
          )}
        </div>

        {/* Feature Badges */}
        <div
          style={{
            display: 'flex',
            gap: '0.65rem',
            fontSize: '0.72rem',
            color: '#00674E',
            fontWeight: 600,
            marginBottom: '1.25rem',
            flexWrap: 'wrap',
          }}
        >
          <span>✓ Full-Screen App</span>
          <span>•</span>
          <span>✓ 100% Offline Capable</span>
          <span>•</span>
          <span>✓ Face ID Ready</span>
        </div>

        {/* Action Buttons: PWA Installation */}
        <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
          <button
            onClick={handleDismiss}
            style={{
              flex: 1,
              padding: '0.75rem',
              borderRadius: 'var(--radius-full, 9999px)',
              background: '#004532',
              color: '#FFFFFF',
              border: 'none',
              fontSize: '0.88rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(0, 69, 50, 0.3)',
            }}
          >
            Added to Home Screen ✓
          </button>

          <button
            onClick={handleDismiss}
            style={{
              padding: '0.75rem 1.25rem',
              borderRadius: 'var(--radius-full, 9999px)',
              background: 'transparent',
              color: '#475569',
              border: '1px solid rgba(0, 69, 50, 0.15)',
              fontSize: '0.84rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Close
          </button>
        </div>
      </div>

      <style>{`
        @keyframes pwaBackdropFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes pwaSlideUp {
          from { transform: translateY(100%); }
          to { transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};

export default IosPwaInstallPrompt;
