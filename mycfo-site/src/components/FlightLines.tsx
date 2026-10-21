/**
 * MyCFO V10.0 Scroll-Linked SVG Flight Lines
 * Traces glowing mint trajectory paths linking sections across the viewport.
 */

import React, { useRef, useEffect } from 'react';
import { useAppStore } from '../state/store';

export const FlightLines: React.FC = () => {
  const path1Ref = useRef<SVGPathElement>(null);
  const path2Ref = useRef<SVGPathElement>(null);
  const scrollProgress = useAppStore((state) => state.scrollProgress);

  useEffect(() => {
    const p1 = path1Ref.current;
    const p2 = path2Ref.current;
    if (!p1 || !p2) return;

    const len1 = p1.getTotalLength();
    const len2 = p2.getTotalLength();

    p1.style.strokeDasharray = `${len1}`;
    p2.style.strokeDasharray = `${len2}`;

    // Draw on scroll scrub
    p1.style.strokeDashoffset = `${len1 * (1 - Math.min(1, scrollProgress * 1.5))}`;
    p2.style.strokeDashoffset = `${len2 * (1 - Math.max(0, (scrollProgress - 0.25) * 1.4))}`;
  }, [scrollProgress]);

  return (
    <div className="flight-lines-layer" aria-hidden="true">
      <svg
        style={{ width: '100%', height: '100%' }}
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="mintFlightGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.1" />
            <stop offset="50%" stopColor="#34D399" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#004532" stopOpacity="0.2" />
          </linearGradient>
          <filter id="flightGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Primary Flight Path */}
        <path
          ref={path1Ref}
          d="M 120 180 C 450 80, 850 420, 1320 280 C 1450 350, 1100 750, 320 680"
          stroke="url(#mintFlightGrad)"
          strokeWidth="1.8"
          strokeLinecap="round"
          filter="url(#flightGlow)"
        />

        {/* Secondary Cross Trajectory */}
        <path
          ref={path2Ref}
          d="M 1350 150 C 920 320, 380 480, 150 780"
          stroke="url(#mintFlightGrad)"
          strokeWidth="1.2"
          strokeDasharray="6 6"
          strokeLinecap="round"
          opacity="0.6"
        />
      </svg>
    </div>
  );
};
