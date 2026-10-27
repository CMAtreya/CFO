/**
 * MyCFO V10.0 Sovereign Vault Door Entrance
 * Cinematic double sliding vault blast door that unlocks and parts sideways.
 * Features rotating gear cipher dial, symmetrical retracting precision latches,
 * radiant pneumatic seam flare, and two heavy titanium/pearl blast doors.
 * 
 * Symmetrical, ultra-modern, aesthetic & minimalist design.
 * All unnecessary visual clutter, corner labels, and asymmetric boxes removed.
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import gsap from 'gsap';
import { useAppStore } from '../state/store';
import {
  playBoltClick,
  playPneumaticHiss,
  playVaultUnlockChime,
  playVaultHum,
} from '../lib/audio';

const DIAL_SIZE = 300; // 300px diameter
const DIAL_RADIUS = DIAL_SIZE / 2; // 150px

// Symmetrical latch positions above and below the 300px dial (radius 150px)
const LATCH_OFFSETS = [-210, -165, 165, 210];

export const VaultDoorEntrance: React.FC = () => {
  const [isDone, setIsDone] = useState(false);
  const [loadPercent, setLoadPercent] = useState(0);
  const [cipherText, setCipherText] = useState('INITIALIZING SECURE ENCLAVE...');
  const [statusState, setStatusState] = useState<'locked' | 'verifying' | 'unlocked'>('locked');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('mycfo_vault_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return 'light'; // Default to light theme
  });

  const isLight = theme === 'light';
  const soundEnabled = useAppStore((state) => state.soundEnabled);

  const containerRef = useRef<HTMLDivElement>(null);
  const leftDoorRef = useRef<HTMLDivElement>(null);
  const rightDoorRef = useRef<HTMLDivElement>(null);
  const rotaryLeftRef = useRef<SVGGElement>(null);
  const rotaryRightRef = useRef<SVGGElement>(null);
  const seamLightRef = useRef<HTMLDivElement>(null);
  const statusHudRef = useRef<HTMLDivElement>(null);
  const leftBoltsRef = useRef<HTMLDivElement[]>([]);
  const rightBoltsRef = useRef<HTMLDivElement[]>([]);
  const hasStartedRef = useRef(false);
  const tlRef = useRef<gsap.core.Timeline | null>(null);

  // Dynamic theme colors
  const colors = {
    pageBg: isLight ? '#F8FAF9' : '#010A06',
    doorBgLeft: isLight
      ? 'linear-gradient(135deg, #FFFFFF 0%, #F8FAF9 45%, #EDF4F0 80%, #E2EDE7 100%)'
      : 'linear-gradient(135deg, #02120C 0%, #061F17 50%, #03140E 100%)',
    doorBgRight: isLight
      ? 'linear-gradient(225deg, #FFFFFF 0%, #F8FAF9 45%, #EDF4F0 80%, #E2EDE7 100%)'
      : 'linear-gradient(225deg, #02120C 0%, #061F17 50%, #03140E 100%)',
    doorShadowLeft: isLight
      ? 'inset -4px 0 20px rgba(0, 69, 50, 0.06), inset -1px 0 0 rgba(0, 69, 50, 0.12)'
      : 'inset -8px 0 24px rgba(0, 0, 0, 0.85), inset -1px 0 0 rgba(16, 185, 129, 0.2)',
    doorShadowRight: isLight
      ? 'inset 4px 0 20px rgba(0, 69, 50, 0.06), inset 1px 0 0 rgba(0, 69, 50, 0.12)'
      : 'inset 8px 0 24px rgba(0, 0, 0, 0.85), inset 1px 0 0 rgba(16, 185, 129, 0.2)',
    
    headerText: isLight ? '#004532' : '#34D399',

    // Symmetrical precision latches
    latchBg: isLight
      ? 'linear-gradient(180deg, #FFFFFF 0%, #F1F5F9 50%, #CBD5E1 100%)'
      : 'linear-gradient(180deg, #334155 0%, #1E293B 50%, #0F172A 100%)',
    latchBorder: isLight ? '1px solid rgba(0, 69, 50, 0.2)' : '1px solid rgba(16, 185, 129, 0.35)',
    latchShadow: isLight
      ? '0 2px 8px rgba(0, 69, 50, 0.08), inset 0 1px 1px #FFFFFF'
      : '0 2px 10px rgba(0, 0, 0, 0.7), inset 0 1px 1px #94A3B8',
    latchLed: statusState === 'unlocked' ? '#10B981' : (isLight ? '#00674E' : '#34D399'),

    // Dial SVG elements
    rimStroke: '#004532',
    rimOpacity: isLight ? 0.35 : 0.6,
    grooveStroke: isLight ? 'rgba(0, 69, 50, 0.15)' : '#003526',
    teethStroke: statusState === 'unlocked' ? (isLight ? '#059669' : '#34D399') : (isLight ? '#00674E' : '#00674E'),
    ringStroke: statusState === 'unlocked' ? '#10B981' : (isLight ? '#004532' : 'rgba(16, 185, 129, 0.45)'),
    notchMajor: isLight ? '#004532' : '#34D399',
    notchMinor: isLight ? '#00674E' : '#10B981',
    notchMajorOpacity: isLight ? 0.85 : 0.95,
    notchMinorOpacity: isLight ? 0.4 : 0.4,
    bearingStroke: isLight ? 'rgba(0, 69, 50, 0.2)' : '#004532',
    bearingInnerStroke: isLight ? 'rgba(0, 69, 50, 0.1)' : 'rgba(16, 185, 129, 0.25)',

    // Hub elements
    hubStop0: isLight ? '#FFFFFF' : '#0B291F',
    hubStop65: isLight ? '#F0F6F3' : '#03140E',
    hubStop100: isLight ? '#DCEBE3' : '#010A06',
    hubBorder: isLight
      ? (statusState === 'unlocked' ? '#10B981' : '#004532')
      : (statusState === 'unlocked' ? '#10B981' : '#004532'),
    hubInnerGlow: isLight ? 'rgba(0, 69, 50, 0.12)' : 'rgba(16, 185, 129, 0.25)',
    hubTextVault: isLight
      ? (statusState === 'unlocked' ? '#059669' : '#004532')
      : (statusState === 'unlocked' ? '#34D399' : '#F59E0B'),
    hubTextCipher: isLight ? '#00674E' : '#A7F3D0',
    padlockBodyFill: isLight ? '#FFFFFF' : '#03140E',
    padlockStroke: isLight
      ? (statusState === 'unlocked' ? '#059669' : '#004532')
      : (statusState === 'unlocked' ? '#34D399' : '#F59E0B'),

    // Modern Centered HUD
    hudBg: isLight ? 'rgba(255, 255, 255, 0.95)' : 'rgba(2, 18, 12, 0.92)',
    hudBorder: isLight ? '1px solid rgba(0, 69, 50, 0.15)' : '1px solid rgba(16, 185, 129, 0.3)',
    hudShadow: isLight ? '0 10px 30px rgba(0, 69, 50, 0.08)' : '0 10px 30px rgba(0, 0, 0, 0.6)',
    hudTitle: isLight ? '#004532' : (statusState === 'unlocked' ? '#34D399' : '#A7F3D0'),
    hudPercent: isLight ? '#059669' : '#34D399',
    progressTrack: isLight ? 'rgba(0, 69, 50, 0.1)' : 'rgba(16, 185, 129, 0.2)',
    progressBar: isLight
      ? 'linear-gradient(90deg, #00674E, #10B981)'
      : 'linear-gradient(90deg, #00674E, #34D399)',

    // Controls
    btnBg: isLight ? 'rgba(255, 255, 255, 0.9)' : 'rgba(0, 69, 50, 0.45)',
    btnBorder: isLight ? '1px solid rgba(0, 69, 50, 0.15)' : '1px solid rgba(16, 185, 129, 0.35)',
    btnColor: isLight ? '#004532' : '#A7F3D0',
  };

  const startUnlockSequence = useCallback(() => {
    if (hasStartedRef.current || isDone) return;
    hasStartedRef.current = true;

    const rotaries = [rotaryLeftRef.current, rotaryRightRef.current].filter(Boolean);

    const tl = gsap.timeline({
      onComplete: () => {
        setIsDone(true);
        if (typeof document !== 'undefined') {
          document.body.style.overflow = '';
        }
      },
    });

    tlRef.current = tl;

    // 1. Initial State
    tl.set(seamLightRef.current, { opacity: 0, scaleY: 0.1 });
    tl.set(leftBoltsRef.current, { x: 0 });
    tl.set(rightBoltsRef.current, { x: 0 });

    // 2. Modern, Uniform Continuous Combination Dial Spin
    tl.to(rotaries, {
      rotation: 180,
      duration: 0.5,
      ease: 'power2.in',
      onStart: () => {
        playBoltClick(soundEnabled);
        setStatusState('verifying');
        setCipherText('AIR-GAP SILICON ROOTS VERIFIED');
      },
    })
      .to(rotaries, {
        rotation: 360,
        duration: 0.55,
        ease: 'power2.out',
        onStart: () => {
          playBoltClick(soundEnabled);
          setStatusState('unlocked');
          setCipherText('ACCESS GRANTED • UNLOCKING DOORS');
          playVaultUnlockChime(soundEnabled);
        },
      });

    // 3. Symmetrical Latches Smooth Retraction & Seam Glow
    tl.addLabel('latchRelease', '-=0.08')
      .to(
        leftBoltsRef.current,
        {
          x: -44,
          duration: 0.42,
          ease: 'power3.inOut',
          stagger: 0.02,
          onStart: () => {
            playPneumaticHiss(soundEnabled);
          },
        },
        'latchRelease'
      )
      .to(
        rightBoltsRef.current,
        {
          x: 44,
          duration: 0.42,
          ease: 'power3.inOut',
          stagger: 0.02,
        },
        'latchRelease'
      )
      .to(
        seamLightRef.current,
        {
          opacity: 1,
          scaleY: 1,
          duration: 0.35,
          ease: 'power2.out',
        },
        'latchRelease+=0.1'
      )
      .to(
        statusHudRef.current,
        {
          opacity: 0,
          y: 12,
          duration: 0.3,
          ease: 'power2.out',
        },
        'latchRelease+=0.15'
      );

    // 4. Double blast doors parting sideways with majestic, damped inertia
    tl.to(
      leftDoorRef.current,
      {
        xPercent: -100,
        duration: 1.35,
        ease: 'power4.inOut',
        onStart: () => {
          playVaultHum(soundEnabled);
        },
      },
      '+=0.05'
    )
      .to(
        rightDoorRef.current,
        {
          xPercent: 100,
          duration: 1.35,
          ease: 'power4.inOut',
        },
        '<'
      )
      .to(
        seamLightRef.current,
        {
          opacity: 0,
          duration: 0.35,
          ease: 'power2.out',
        },
        '<+=0.1'
      );
  }, [isDone, soundEnabled]);

  const handleSkip = useCallback(() => {
    if (tlRef.current) {
      tlRef.current.kill();
    }
    setIsDone(true);
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    }
  }, []);

  // Keyboard shortcut listener (never permanently lock body overflow)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSkip();
      } else if (e.key === ' ' || e.key === 'Enter') {
        startUnlockSequence();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (typeof document !== 'undefined') {
        document.body.style.overflow = '';
        document.documentElement.style.overflow = '';
      }
    };
  }, [handleSkip, startUnlockSequence]);

  // Progressive Loading Phase (0% -> 100%) before trigger
  useEffect(() => {
    if (isDone) return;

    const startTime = performance.now();
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const loadDuration = isMobile ? 600 : 1200; // Ultra-snappy loading on mobile devices

    let rafId: number;
    const updateProgress = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / loadDuration);
      const eased = 1 - Math.pow(1 - progress, 2);
      const pct = Math.floor(eased * 100);
      setLoadPercent(pct);

      if (progress < 0.3) {
        setCipherText('INITIALIZING SECURE ENCLAVE...');
      } else if (progress < 0.65) {
        setCipherText('CALIBRATING ACTUARIAL MODELS...');
      } else if (progress < 1) {
        setCipherText('LOCAL SQLITE PARTITIONS MOUNTED');
      }

      if (progress < 1) {
        rafId = requestAnimationFrame(updateProgress);
      } else {
        startUnlockSequence();
      }
    };

    rafId = requestAnimationFrame(updateProgress);

    return () => {
      cancelAnimationFrame(rafId);
      if (typeof document !== 'undefined') {
        document.body.style.overflow = '';
      }
    };
  }, [isDone, startUnlockSequence]);

  if (isDone) return null;

  /**
   * Unified Vault Dial SVG
   * Center is at (150, 150) in 300x300 viewBox.
   * Both doors share the exact same mathematical alignment down to the sub-pixel.
   */
  const renderDialSvg = (rotaryRef: React.RefObject<SVGGElement | null>) => (
    <svg
      viewBox={`0 0 ${DIAL_SIZE} ${DIAL_SIZE}`}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: DIAL_SIZE,
        height: DIAL_SIZE,
      }}
    >
      <defs>
        <radialGradient id="hubGradient" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={colors.hubStop0} />
          <stop offset="65%" stopColor={colors.hubStop65} />
          <stop offset="100%" stopColor={colors.hubStop100} />
        </radialGradient>
      </defs>

      {/* ROTARY DIAL GROUP */}
      <g
        ref={rotaryRef}
        style={{
          transformOrigin: `${DIAL_RADIUS}px ${DIAL_RADIUS}px`,
        }}
      >
        {/* Outer Rim */}
        <circle
          cx={DIAL_RADIUS}
          cy={DIAL_RADIUS}
          r="145"
          fill="none"
          stroke={colors.rimStroke}
          strokeWidth="2"
          opacity={colors.rimOpacity}
        />

        {/* Concentric Groove Ring */}
        <circle
          cx={DIAL_RADIUS}
          cy={DIAL_RADIUS}
          r="137"
          fill="none"
          stroke={colors.grooveStroke}
          strokeWidth="1.5"
        />

        {/* 16 Machined Steel Gear Teeth (Offset 11.25°: 8 left, 8 right) */}
        {Array.from({ length: 16 }).map((_, i) => {
          const angle = ((i * 22.5 + 11.25) * Math.PI) / 180;
          const x1 = DIAL_RADIUS + Math.cos(angle) * 123;
          const y1 = DIAL_RADIUS + Math.sin(angle) * 123;
          const x2 = DIAL_RADIUS + Math.cos(angle) * 144;
          const y2 = DIAL_RADIUS + Math.sin(angle) * 144;
          return (
            <line
              key={`gear-${i}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={colors.teethStroke}
              strokeWidth="4"
              strokeLinecap="round"
            />
          );
        })}

        {/* Calibrated Degree Ring */}
        <circle
          cx={DIAL_RADIUS}
          cy={DIAL_RADIUS}
          r="112"
          fill="none"
          stroke={colors.ringStroke}
          strokeWidth="2"
        />

        {/* 72 Degree Notches (Offset 2.5°: 36 left, 36 right) */}
        {Array.from({ length: 72 }).map((_, i) => {
          const angle = ((i * 5 + 2.5) * Math.PI) / 180;
          const isMajor = i % 6 === 0;
          const innerR = isMajor ? 102 : 106;
          const x1 = DIAL_RADIUS + Math.cos(angle) * innerR;
          const y1 = DIAL_RADIUS + Math.sin(angle) * innerR;
          const x2 = DIAL_RADIUS + Math.cos(angle) * 112;
          const y2 = DIAL_RADIUS + Math.sin(angle) * 112;
          return (
            <line
              key={`notch-${i}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={isMajor ? colors.notchMajor : colors.notchMinor}
              strokeWidth={isMajor ? '2' : '1'}
              opacity={isMajor ? colors.notchMajorOpacity : colors.notchMinorOpacity}
            />
          );
        })}

        {/* Inner Bearing Rings */}
        <circle
          cx={DIAL_RADIUS}
          cy={DIAL_RADIUS}
          r="95"
          fill="none"
          stroke={colors.bearingStroke}
          strokeWidth="2"
        />
        <circle
          cx={DIAL_RADIUS}
          cy={DIAL_RADIUS}
          r="90"
          fill="none"
          stroke={colors.bearingInnerStroke}
          strokeWidth="1"
        />
      </g>

      {/* STATIONARY CENTRAL HUB */}
      <circle
        cx={DIAL_RADIUS}
        cy={DIAL_RADIUS}
        r="80"
        fill="url(#hubGradient)"
        stroke={colors.hubBorder}
        strokeWidth="2.5"
      />
      <circle
        cx={DIAL_RADIUS}
        cy={DIAL_RADIUS}
        r="77"
        fill="none"
        stroke={colors.hubInnerGlow}
        strokeWidth="1"
      />

      {/* Top Labels flanking seam */}
      <text
        x={DIAL_RADIUS - 7}
        y="108"
        textAnchor="end"
        fill={colors.hubTextVault}
        fontSize="9"
        fontFamily="var(--font-family-mono, monospace)"
        fontWeight="700"
        letterSpacing="0.08em"
      >
        {statusState === 'unlocked' ? 'ACCESS' : 'VAULT'}
      </text>
      <text
        x={DIAL_RADIUS + 7}
        y="108"
        textAnchor="start"
        fill={colors.hubTextVault}
        fontSize="9"
        fontFamily="var(--font-family-mono, monospace)"
        fontWeight="700"
        letterSpacing="0.08em"
      >
        {statusState === 'unlocked' ? 'GRANTED' : 'SECURED'}
      </text>

      {/* Symmetrical Padlock Centered at x=150 */}
      <g>
        {statusState === 'unlocked' ? (
          <path
            d="M 143 133 V 125 A 7 7 0 0 1 157 125 V 129"
            fill="none"
            stroke={colors.padlockStroke}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M 143 135 V 127 A 7 7 0 0 1 157 127 V 135"
            fill="none"
            stroke={colors.padlockStroke}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        )}

        <rect
          x="138"
          y="134"
          width="24"
          height="18"
          rx="3"
          fill={colors.padlockBodyFill}
          stroke={colors.padlockStroke}
          strokeWidth="2.2"
        />

        <circle
          cx="150"
          cy="141"
          r="1.8"
          fill={colors.padlockStroke}
        />
        <path
          d="M 149.2 142 H 150.8 L 151.3 146 H 148.7 Z"
          fill={colors.padlockStroke}
        />
      </g>

      {/* Bottom Sub-Labels flanking seam */}
      <text
        x={DIAL_RADIUS - 7}
        y="172"
        textAnchor="end"
        fill={colors.hubTextCipher}
        fontSize="9"
        fontFamily="var(--font-family-mono, monospace)"
        fontWeight="700"
        letterSpacing="0.08em"
      >
        CIPHER
      </text>
      <text
        x={DIAL_RADIUS + 7}
        y="172"
        textAnchor="start"
        fill={colors.hubTextCipher}
        fontSize="9"
        fontFamily="var(--font-family-mono, monospace)"
        fontWeight="700"
        letterSpacing="0.08em"
      >
        V10.2
      </text>
    </svg>
  );

  return (
    <div
      ref={containerRef}
      onClick={startUnlockSequence}
      onTouchStart={startUnlockSequence}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        overflow: 'hidden',
        pointerEvents: 'auto',
        touchAction: 'none',
        cursor: 'pointer',
        background: colors.pageBg,
        transition: 'background 0.3s ease',
      }}
      aria-label="Vault Door Unlocking Entrance"
      role="dialog"
      aria-modal="true"
    >
      {/* =========================================================================
          LEFT SLIDING DOOR (0 to 50% of container)
          ========================================================================= */}
      <div
        ref={leftDoorRef}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '50%',
          height: '100vh',
          background: colors.doorBgLeft,
          border: 'none',
          boxShadow: colors.doorShadowLeft,
          overflow: 'visible',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 'clamp(1rem, 3.5vw, 2.5rem)',
          boxSizing: 'border-box',
          willChange: 'transform',
        }}
      >
        {/* Minimal Subtle Header Left */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: statusState === 'unlocked' ? '#10B981' : (isLight ? '#00674E' : '#34D399'),
              boxShadow: statusState === 'unlocked' ? '0 0 10px #10B981' : '0 0 8px rgba(0, 103, 78, 0.4)',
              transition: 'all 0.3s ease',
            }}
          />
          <span
            style={{
              fontFamily: 'var(--font-family-mono)',
              fontSize: '0.7rem',
              color: colors.headerText,
              letterSpacing: '0.14em',
              fontWeight: 700,
            }}
          >
            MYCFO V10.2 // SOVEREIGN ENCLAVE
          </span>
        </div>

        {/* 4 Symmetrical Precision Locking Latches (Left Door) */}
        {LATCH_OFFSETS.map((offset, idx) => (
          <div
            key={`left-bolt-${idx}`}
            ref={(el) => {
              if (el) leftBoltsRef.current[idx] = el;
            }}
            style={{
              position: 'absolute',
              right: 0,
              top: `calc(50% + ${offset}px)`,
              transform: 'translateY(-50%)',
              width: 42,
              height: 14,
              borderRadius: '4px 0 0 4px',
              background: colors.latchBg,
              border: colors.latchBorder,
              boxShadow: colors.latchShadow,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-start',
              paddingLeft: '7px',
              zIndex: 20,
              willChange: 'transform',
            }}
          >
            <div
              style={{
                width: 5,
                height: 5,
                borderRadius: '50%',
                background: colors.latchLed,
                boxShadow: `0 0 6px ${colors.latchLed}`,
                transition: 'background 0.3s ease',
              }}
            />
          </div>
        ))}

        {/* Left Half of the Vault Dial */}
        <div
          style={{
            position: 'absolute',
            right: -DIAL_RADIUS,
            top: '50%',
            transform: 'translateY(-50%)',
            width: DIAL_SIZE,
            height: DIAL_SIZE,
            pointerEvents: 'none',
            clipPath: `inset(0 ${DIAL_RADIUS}px 0 0)`,
            WebkitClipPath: `inset(0 ${DIAL_RADIUS}px 0 0)`,
          }}
        >
          {renderDialSvg(rotaryLeftRef)}
        </div>

        {/* Empty placeholder for clean symmetrical layout */}
        <div style={{ height: '1.5rem' }} />
      </div>

      {/* =========================================================================
          RIGHT SLIDING DOOR (50% to 100% of container)
          ========================================================================= */}
      <div
        ref={rightDoorRef}
        style={{
          position: 'absolute',
          top: 0,
          left: '50%',
          width: '50%',
          height: '100vh',
          background: colors.doorBgRight,
          border: 'none',
          boxShadow: colors.doorShadowRight,
          overflow: 'visible',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          padding: 'clamp(1rem, 3.5vw, 2.5rem)',
          boxSizing: 'border-box',
          willChange: 'transform',
        }}
      >
        {/* Minimal Controls Header Right */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {/* Theme Switcher Toggle */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              const next = theme === 'light' ? 'dark' : 'light';
              setTheme(next);
              if (typeof window !== 'undefined') {
                localStorage.setItem('mycfo_vault_theme', next);
              }
            }}
            title="Toggle Vault Door Theme"
            aria-label="Toggle Vault Door Theme"
            style={{
              background: colors.btnBg,
              border: colors.btnBorder,
              borderRadius: 'var(--radius-full)',
              color: colors.btnColor,
              fontFamily: 'var(--font-family-mono)',
              fontSize: '0.68rem',
              fontWeight: 600,
              padding: '0.35rem 0.75rem',
              minHeight: '38px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              backdropFilter: 'blur(8px)',
              transition: 'all 0.2s ease',
              touchAction: 'manipulation',
            }}
          >
            <span>{isLight ? '☀️ Light' : '🌙 Dark'}</span>
          </button>

          {/* Skip Button */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleSkip();
            }}
            onTouchEnd={(e) => {
              e.stopPropagation();
              handleSkip();
            }}
            style={{
              background: colors.btnBg,
              border: colors.btnBorder,
              borderRadius: 'var(--radius-full)',
              color: colors.btnColor,
              fontFamily: 'var(--font-family-mono)',
              fontSize: '0.72rem',
              fontWeight: 700,
              padding: '0.4rem 0.95rem',
              minHeight: '38px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              backdropFilter: 'blur(8px)',
              transition: 'all 0.2s ease',
              touchAction: 'manipulation',
            }}
          >
            <span>Skip [Esc]</span>
            <span>→</span>
          </button>
        </div>

        {/* 4 Symmetrical Precision Locking Latches (Right Door) */}
        {LATCH_OFFSETS.map((offset, idx) => (
          <div
            key={`right-bolt-${idx}`}
            ref={(el) => {
              if (el) rightBoltsRef.current[idx] = el;
            }}
            style={{
              position: 'absolute',
              left: 0,
              top: `calc(50% + ${offset}px)`,
              transform: 'translateY(-50%)',
              width: 42,
              height: 14,
              borderRadius: '0 4px 4px 0',
              background: colors.latchBg,
              border: colors.latchBorder,
              boxShadow: colors.latchShadow,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              paddingRight: '7px',
              zIndex: 20,
              willChange: 'transform',
            }}
          >
            <div
              style={{
                width: 5,
                height: 5,
                borderRadius: '50%',
                background: colors.latchLed,
                boxShadow: `0 0 6px ${colors.latchLed}`,
                transition: 'background 0.3s ease',
              }}
            />
          </div>
        ))}

        {/* Right Half of the Vault Dial */}
        <div
          style={{
            position: 'absolute',
            left: -DIAL_RADIUS,
            top: '50%',
            transform: 'translateY(-50%)',
            width: DIAL_SIZE,
            height: DIAL_SIZE,
            pointerEvents: 'none',
            clipPath: `inset(0 0 0 ${DIAL_RADIUS}px)`,
            WebkitClipPath: `inset(0 0 0 ${DIAL_RADIUS}px)`,
          }}
        >
          {renderDialSvg(rotaryRightRef)}
        </div>

        {/* Empty placeholder for clean symmetrical layout */}
        <div style={{ height: '1.5rem' }} />
      </div>

      {/* =========================================================================
          CENTER UNIFIED MINIMAL TELEMETRY HUD (Centered directly at bottom)
          ========================================================================= */}
      <div
        ref={statusHudRef}
        style={{
          position: 'absolute',
          left: '50%',
          bottom: '2.4rem',
          transform: 'translateX(-50%)',
          zIndex: 30,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.55rem',
          padding: '0.65rem 1.4rem',
          borderRadius: 'var(--radius-full)',
          background: colors.hudBg,
          border: colors.hudBorder,
          boxShadow: colors.hudShadow,
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          pointerEvents: 'none',
          willChange: 'transform, opacity',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <span
            style={{
              fontFamily: 'var(--font-family-mono)',
              fontSize: '0.72rem',
              fontWeight: 700,
              color: colors.hudTitle,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
            }}
          >
            {cipherText}
          </span>
          <span
            style={{
              fontFamily: 'var(--font-family-mono)',
              fontSize: '0.72rem',
              fontWeight: 800,
              color: colors.hudPercent,
            }}
          >
            {loadPercent}%
          </span>
        </div>

        {/* Hairline Progress Bar */}
        <div
          style={{
            width: '240px',
            height: '2px',
            background: colors.progressTrack,
            borderRadius: '2px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${loadPercent}%`,
              height: '100%',
              background: colors.progressBar,
              transition: 'width 0.1s linear',
            }}
          />
        </div>
      </div>

      {/* =========================================================================
          CENTER VERTICAL SEAM LIGHT LEAK (Burst when latches release)
          ========================================================================= */}
      <div
        ref={seamLightRef}
        style={{
          position: 'absolute',
          left: '50%',
          top: 0,
          bottom: 0,
          width: 4,
          transform: 'translateX(-50%)',
          background: 'linear-gradient(180deg, #34D399 0%, #FFFFFF 50%, #10B981 100%)',
          boxShadow: '0 0 35px 15px rgba(52, 211, 153, 0.75), 0 0 90px 25px rgba(16, 185, 129, 0.6)',
          opacity: 0,
          pointerEvents: 'none',
          zIndex: 15,
        }}
      />
    </div>
  );
};

export default VaultDoorEntrance;
