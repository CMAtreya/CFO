import React, { useEffect, useState } from 'react';

export function isIosMobileDevice() {
  if (typeof window === 'undefined' || !window.navigator) return false;
  const ua = window.navigator.userAgent || '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isIpadOS = /Macintosh/i.test(ua) && window.navigator.maxTouchPoints > 1;
  return isIos || isIpadOS;
}

export function isRunningStandalone() {
  if (typeof window === 'undefined') return false;
  const isStandalone = window.navigator.standalone === true;
  const isDisplayModeStandalone = window.matchMedia('(display-mode: standalone)').matches;
  return isStandalone || isDisplayModeStandalone;
}

export default function IosPwaInstallPrompt() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isIos = isIosMobileDevice();
    const alreadyStandalone = isRunningStandalone();
    const isDismissed = sessionStorage.getItem('mycfo_app_ios_pwa_dismissed') === 'true';

    // Auto-prompt ONLY for iOS mobile users who are not in standalone mode and haven't dismissed yet
    if (isIos && !alreadyStandalone && !isDismissed) {
      const timer = setTimeout(() => {
        setIsOpen(true);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, []);

  // Listen for manual trigger
  useEffect(() => {
    const handleOpen = () => setIsOpen(true);
    window.addEventListener('mycfo:open-ios-pwa-prompt', handleOpen);
    return () => window.removeEventListener('mycfo:open-ios-pwa-prompt', handleOpen);
  }, []);

  const handleDismiss = () => {
    setIsOpen(false);
    try {
      sessionStorage.setItem('mycfo_app_ios_pwa_dismissed', 'true');
    } catch {
      // Ignore private mode quota error
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Install MyCFO on iOS"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'rgba(0, 31, 21, 0.72)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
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
            src="/mycfo-logo.png"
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
              <span style={{ fontWeight: 800, fontSize: '1.1rem', color: '#004532' }}>MyCFO V10.2</span>
              <span
                style={{
                  fontSize: '0.62rem',
                  fontFamily: 'Inter, system-ui, sans-serif',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#00674E',
                  padding: '0.15rem 0.45rem',
                  borderRadius: '4px',
                  fontWeight: 700,
                }}
              >
                SAFARI PWA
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
          Install MyCFO on your iPhone / iPad
        </h3>

        <p style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.45, margin: '0 0 1rem' }}>
          Apple iOS allows running MyCFO as a full-screen, native-feeling mobile app with local encrypted database storage, offline capability, and zero App Store telemetry:
        </p>

        {/* Step-by-Step Safari Instructions */}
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
          {/* Step 1 */}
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
              <strong>1. Tap the Share button</strong> in Safari's bottom toolbar (the square icon with an arrow pointing up).
            </div>
          </div>

          {/* Step 2 */}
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

        {/* Action Buttons: Close / Dismiss */}
        <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
          <button
            onClick={handleDismiss}
            style={{
              flex: 1,
              padding: '0.75rem',
              borderRadius: '9999px',
              background: '#004532',
              color: '#FFFFFF',
              border: 'none',
              fontSize: '0.88rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(0, 69, 50, 0.3)',
            }}
          >
            I Understand / Added ✓
          </button>

          <button
            onClick={handleDismiss}
            style={{
              padding: '0.75rem 1.25rem',
              borderRadius: '9999px',
              background: 'transparent',
              color: '#475569',
              border: '1px solid rgba(0, 69, 50, 0.15)',
              fontSize: '0.84rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Maybe Later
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
}
