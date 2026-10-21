/**
 * MyCFO V10.0 Custom Magnetic Follower Cursor
 * Driven by gsap.quickTo for instant latency-free tracking with hover morphing.
 */

import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useAppStore } from '../state/store';

export const Cursor: React.FC = () => {
  const cursorRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const [isHoveringInteractive, setIsHoveringInteractive] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const isMobile = useAppStore((state) => state.isMobile);

  useEffect(() => {
    // Disable on touch devices
    if (isMobile || ('ontouchstart' in window) || navigator.maxTouchPoints > 0) {
      return;
    }

    const cursor = cursorRef.current;
    const dot = dotRef.current;
    if (!cursor || !dot) return;

    // High performance gsap.quickTo interpolation
    const xToCursor = gsap.quickTo(cursor, 'x', { duration: 0.35, ease: 'power3.out' });
    const yToCursor = gsap.quickTo(cursor, 'y', { duration: 0.35, ease: 'power3.out' });

    const xToDot = gsap.quickTo(dot, 'x', { duration: 0.08, ease: 'power2.out' });
    const yToDot = gsap.quickTo(dot, 'y', { duration: 0.08, ease: 'power2.out' });

    const handlePointerMove = (e: PointerEvent) => {
      if (!isVisible) setIsVisible(true);
      xToCursor(e.clientX);
      yToCursor(e.clientY);
      xToDot(e.clientX);
      yToDot(e.clientY);
    };

    const handlePointerOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('button') ||
        target?.closest('a') ||
        target?.closest('.interactive-target') ||
        target?.closest('[role="button"]')
      ) {
        setIsHoveringInteractive(true);
      } else {
        setIsHoveringInteractive(false);
      }
    };

    const handlePointerLeave = () => {
      setIsVisible(false);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('mouseover', handlePointerOver, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('mouseover', handlePointerOver);
      document.removeEventListener('mouseleave', handlePointerLeave);
    };
  }, [isMobile, isVisible]);

  if (isMobile) return null;

  return (
    <>
      {/* Outer Magnetic Ring */}
      <div
        ref={cursorRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: isHoveringInteractive ? 54 : 32,
          height: isHoveringInteractive ? 54 : 32,
          borderRadius: '50%',
          border: '1.5px solid rgba(16, 185, 129, 0.65)',
          backgroundColor: isHoveringInteractive ? 'rgba(16, 185, 129, 0.08)' : 'transparent',
          transform: 'translate(-50%, -50%)',
          pointerEvents: 'none',
          zIndex: 90,
          opacity: isVisible ? 1 : 0,
          transition: 'width 0.25s cubic-bezier(0.16, 1, 0.3, 1), height 0.25s cubic-bezier(0.16, 1, 0.3, 1), background-color 0.25s ease, opacity 0.2s ease',
        }}
      />

      {/* Center Precise Dot */}
      <div
        ref={dotRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: 5,
          height: 5,
          borderRadius: '50%',
          backgroundColor: '#004532',
          transform: 'translate(-50%, -50%)',
          pointerEvents: 'none',
          zIndex: 91,
          opacity: isVisible ? 1 : 0,
          transition: 'opacity 0.2s ease',
        }}
      />
    </>
  );
};
