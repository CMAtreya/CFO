/**
 * MyCFO V10.0 Flagship Application
 * Orchestrates Golden Ratio spatial layout, 3D WebGL Master Canvas,
 * Chapter Rail, Lenis smooth scrolling, and sovereign financial cards.
 */

import React, { useEffect } from 'react';
import { useAppStore } from './state/store';
import { initSmoothScroll } from './lib/scroll';
import { initPointerTracker } from './lib/pointer';

import { ChapterRail } from './components/ChapterRail';
import { SectionOverlay } from './components/SectionOverlay';
import { VaultDoorEntrance } from './components/VaultDoorEntrance';
import { IosPwaInstallPrompt } from './components/IosPwaInstallPrompt';

const LandingPage: React.FC = () => {
  const setScrollProgress = useAppStore((state) => state.setScrollProgress);
  const setScrollVelocity = useAppStore((state) => state.setScrollVelocity);
  const setPointerPos = useAppStore((state) => state.setPointerPos);
  const setReducedMotion = useAppStore((state) => state.setReducedMotion);
  const setIsMobile = useAppStore((state) => state.setIsMobile);
  const setIsIdleLocked = useAppStore((state) => state.setIsIdleLocked);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // If launched as a standalone PWA on iOS or mobile, immediately redirect to the MyCFO application
    const isStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches;
    if (isStandalone && !window.location.pathname.startsWith('/app')) {
      window.location.replace('/app/');
      return;
    }

    // Check accessibility & device
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(motionQuery.matches);

    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile, { passive: true });

    // 10s Inactivity Easter Egg Timer
    let idleTimer: number;
    const resetIdleTimer = () => {
      setIsIdleLocked(false);
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        setIsIdleLocked(true);
      }, 10000);
    };

    resetIdleTimer();
    window.addEventListener('pointermove', resetIdleTimer, { passive: true });
    window.addEventListener('touchstart', resetIdleTimer, { passive: true });
    window.addEventListener('touchmove', resetIdleTimer, { passive: true });
    window.addEventListener('scroll', resetIdleTimer, { passive: true });
    window.addEventListener('keydown', resetIdleTimer, { passive: true });

    // Ensure document and body overflow are clean and never locked
    document.body.style.overflow = '';
    document.documentElement.style.overflow = '';

    // Synchronize scroll progress
    const cleanupScroll = initSmoothScroll((progress, velocity) => {
      setScrollProgress(progress);
      setScrollVelocity(velocity);
    });

    // Track Normalized Pointer Coordinates
    const cleanupPointer = initPointerTracker((coords) => {
      setPointerPos(coords.x, coords.y, coords.ndcX, coords.ndcY);
    });

    return () => {
      cleanupScroll();
      cleanupPointer();
      window.clearTimeout(idleTimer);
      window.removeEventListener('resize', checkMobile);
      window.removeEventListener('pointermove', resetIdleTimer);
      window.removeEventListener('touchstart', resetIdleTimer);
      window.removeEventListener('touchmove', resetIdleTimer);
      window.removeEventListener('scroll', resetIdleTimer);
      window.removeEventListener('keydown', resetIdleTimer);
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    };
  }, [setScrollProgress, setScrollVelocity, setPointerPos, setReducedMotion, setIsMobile, setIsIdleLocked]);

  const [vaultKey, setVaultKey] = React.useState(0);

  React.useEffect(() => {
    const handleReplay = () => {
      setVaultKey((k) => k + 1);
    };
    window.addEventListener('mycfo:replay-vault', handleReplay);
    return () => window.removeEventListener('mycfo:replay-vault', handleReplay);
  }, []);

  return (
    <div style={{ position: 'relative', width: '100%', minHeight: '100vh', overflowX: 'hidden' }}>
      {/* Cinematic Double Sliding Vault Door Unlocking Entrance */}
      <VaultDoorEntrance key={vaultKey} />

      {/* Top Bar Navigation & Chapter Rail I to IX */}
      <ChapterRail />

      {/* 9 Chapters Semantic Content with Golden Ratio Layout */}
      <SectionOverlay />

      {/* Instant Safari PWA Install Popup for iOS Mobile Users */}
      <IosPwaInstallPrompt />
    </div>
  );
};

export const App: React.FC = () => {
  useEffect(() => {
    // If arriving with #/explore or #explore, clean hash to root
    if (typeof window !== 'undefined' && window.location.hash.includes('explore')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  return <LandingPage />;
};

export default App;
