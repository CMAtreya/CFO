/**
 * MyCFO V10.0 Lenis & GSAP ScrollTrigger Synchronization Engine
 * Ensures 60fps frame-synced scroll driven by GSAP ticker.
 */

import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

let lenisInstance: Lenis | null = null;

export function initSmoothScroll(
  onScrollUpdate?: (progress: number, velocity: number) => void
): () => void {
  // If user prefers reduced motion, skip Lenis smooth scrolling
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const handleNativeScroll = () => {
      const scrollH = document.documentElement.scrollHeight - window.innerHeight;
      const progress = scrollH > 0 ? window.scrollY / scrollH : 0;
      onScrollUpdate?.(progress, 0);
    };
    window.addEventListener('scroll', handleNativeScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleNativeScroll);
  }

  // Initialize Lenis
  lenisInstance = new Lenis({
    duration: 1.2,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    orientation: 'vertical',
    gestureOrientation: 'vertical',
    smoothWheel: true,
    wheelMultiplier: 1.0,
    touchMultiplier: 1.5,
  });

  // Synchronize Lenis with GSAP ScrollTrigger
  lenisInstance.on('scroll', (e: { progress: number; velocity: number }) => {
    ScrollTrigger.update();
    onScrollUpdate?.(e.progress, e.velocity);
  });

  // Drive Lenis RAF with GSAP Ticker
  const tickerHandler = (time: number) => {
    lenisInstance?.raf(time * 1000);
  };

  gsap.ticker.add(tickerHandler);
  gsap.ticker.lagSmoothing(0);

  return () => {
    gsap.ticker.remove(tickerHandler);
    lenisInstance?.destroy();
    lenisInstance = null;
  };
}

export function getLenis(): Lenis | null {
  return lenisInstance;
}

export function scrollToSection(target: string | number, offset = 0): void {
  if (lenisInstance) {
    lenisInstance.scrollTo(target, { offset, duration: 1.4 });
  } else if (typeof window !== 'undefined') {
    if (typeof target === 'string') {
      const el = document.querySelector(target);
      el?.scrollIntoView({ behavior: 'smooth' });
    } else {
      window.scrollTo({ top: target, behavior: 'smooth' });
    }
  }
}
