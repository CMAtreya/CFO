/**
 * MyCFO V10.0 Kinetic Split Heading
 * Letter-staggered reveal with mask clipping, 3D rotateX and vertical ease.
 */

import React, { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { useAppStore } from '../state/store';

interface SplitHeadingProps {
  text: string;
  className?: string;
  delay?: number;
  as?: 'h1' | 'h2' | 'h3';
}

export const SplitHeading: React.FC<SplitHeadingProps> = ({
  text,
  className = '',
  delay = 0.2,
  as: Component = 'h1',
}) => {
  const containerRef = useRef<HTMLHeadingElement>(null);
  const isLoaded = useAppStore((state) => state.isLoaded);
  const reducedMotion = useAppStore((state) => state.reducedMotion);

  useEffect(() => {
    if (!containerRef.current || !isLoaded || reducedMotion) return;

    const chars = containerRef.current.querySelectorAll('.split-char');
    gsap.fromTo(
      chars,
      {
        y: '115%',
        rotateX: -75,
        opacity: 0,
      },
      {
        y: '0%',
        rotateX: 0,
        opacity: 1,
        duration: 0.95,
        ease: 'power4.out',
        stagger: 0.022,
        delay,
      }
    );
  }, [isLoaded, delay, reducedMotion]);

  // Split into words and characters preserving spaces
  const words = text.split(' ');

  return (
    <Component
      ref={containerRef}
      className={className}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '0.28em',
        perspective: '1000px',
      }}
      aria-label={text}
    >
      {words.map((word, wIdx) => (
        <span
          key={wIdx}
          style={{
            display: 'inline-flex',
            overflow: 'hidden',
            paddingBottom: '0.08em',
          }}
          aria-hidden="true"
        >
          {word.split('').map((char, cIdx) => (
            <span
              key={cIdx}
              className="split-char"
              style={{
                display: 'inline-block',
                transformOrigin: '50% 100%',
                willChange: 'transform, opacity',
              }}
            >
              {char}
            </span>
          ))}
        </span>
      ))}
    </Component>
  );
};
