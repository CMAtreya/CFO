/**
 * MyCFO V10.0 Sovereign Preloader
 * Wireframe vault assembly from emerald lines + JetBrains Mono counter (000 to 100)
 * with a cinematic clip-path wipe reveal.
 */

import React, { useEffect, useState } from 'react';
import { useAppStore } from '../state/store';

export const Preloader: React.FC = () => {
  const isLoaded = useAppStore((state) => state.isLoaded);
  const setIsLoaded = useAppStore((state) => state.setIsLoaded);
  const [count, setCount] = useState(0);
  const [isWiping, setIsWiping] = useState(false);

  useEffect(() => {
    // 0 to 100 fast progressive assembly counter
    const start = performance.now();
    const duration = 1400; // 1.4s

    const frame = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCount(Math.floor(eased * 100));

      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        setIsWiping(true);
        setTimeout(() => {
          setIsLoaded(true);
        }, 500);
      }
    };

    const handle = requestAnimationFrame(frame);

    // Fail-safe dismissal after 2.0s maximum under any condition
    const fallbackTimer = setTimeout(() => {
      setIsWiping(true);
      setIsLoaded(true);
    }, 2000);

    return () => {
      cancelAnimationFrame(handle);
      clearTimeout(fallbackTimer);
    };
  }, [setIsLoaded]);

  if (isLoaded) return null;

  const paddedCount = String(count).padStart(3, '0');

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        background: '#F8FAFC',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        clipPath: isWiping ? 'polygon(0 0, 100% 0, 100% 0, 0 0)' : 'polygon(0 0, 100% 0, 100% 100%, 0 100%)',
        transition: 'clip-path 0.5s cubic-bezier(0.77, 0, 0.175, 1)',
        pointerEvents: isWiping ? 'none' : 'auto',
      }}
      aria-label="Application loading"
    >
      {/* Wireframe Vault Assembly SVG */}
      <div style={{ position: 'relative', width: 140, height: 140, marginBottom: '2rem' }}>
        <svg
          viewBox="0 0 100 100"
          style={{
            width: '100%',
            height: '100%',
            transform: 'rotate(45deg)',
          }}
        >
          {/* Outer Vault Square */}
          <rect
            x="15"
            y="15"
            width="70"
            height="70"
            rx="12"
            fill="none"
            stroke="#004532"
            strokeWidth="2.5"
            strokeDasharray="280"
            strokeDashoffset={280 - (count / 100) * 280}
            style={{ transition: 'stroke-dashoffset 0.05s linear' }}
          />

          {/* Inner Vault Ring */}
          <circle
            cx="50"
            cy="50"
            r="20"
            fill="none"
            stroke="#10B981"
            strokeWidth="2"
            strokeDasharray="126"
            strokeDashoffset={126 - (count / 100) * 126}
            style={{ transition: 'stroke-dashoffset 0.05s linear' }}
          />

          {/* Center Cryptographic Core */}
          <circle
            cx="50"
            cy="50"
            r="6"
            fill={count >= 90 ? '#34D399' : '#00674E'}
            style={{
              transition: 'fill 0.3s ease, transform 0.3s ease',
              transformOrigin: 'center',
              transform: count >= 90 ? 'scale(1.2)' : 'scale(1)',
            }}
          />
        </svg>
      </div>

      {/* JetBrains Mono Counter */}
      <div
        style={{
          fontFamily: 'var(--font-family-mono)',
          fontSize: '2rem',
          fontWeight: 700,
          color: '#004532',
          letterSpacing: '0.15em',
        }}
      >
        {paddedCount}
      </div>

      <div
        style={{
          fontFamily: 'var(--font-family-mono)',
          fontSize: '0.75rem',
          color: '#5C736B',
          letterSpacing: '0.12em',
          marginTop: '0.5rem',
          textTransform: 'uppercase',
        }}
      >
        ASSEMBLING SOVEREIGN ENCLAVE
      </div>
    </div>
  );
};
