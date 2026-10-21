/**
 * MyCFO V10.0 Scene 3: Dual-Inflation Decoupling
 * Two intertwined helical tube ribbons that cleanly unwind and separate on scroll scrub.
 */

import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useAppStore } from '../state/store';

export const DecouplingScene: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);
  const meshA = useRef<THREE.Mesh>(null);
  const meshB = useRef<THREE.Mesh>(null);
  const scrollProgress = useAppStore((state) => state.scrollProgress);

  // Scene center in world space
  const scenePos = useMemo(() => new THREE.Vector3(0.5, 0.4, 0), []);

  // Compute ribbon paths based on unwinding factor (0 = intertwined, 1 = separated)
  const segments = 48;

  useFrame(() => {
    if (!groupRef.current) return;
    // Visible during Act 3 (scroll 0.22 to 0.48)
    const active = scrollProgress >= 0.20 && scrollProgress <= 0.50;
    groupRef.current.visible = active;
    if (!active) return;

    // Unwinding progress normalized to [0, 1] within this act
    const actProgress = Math.max(0, Math.min(1, (scrollProgress - 0.22) / 0.18));

    // Construct curve A points (Lifestyle CPI Vector)
    const pointsA: THREE.Vector3[] = [];
    const pointsB: THREE.Vector3[] = [];

    for (let i = 0; i < segments; i++) {
      const t = i / (segments - 1);
      const x = (t - 0.5) * 4.5;

      // Helical intertwine factor decreases as actProgress increases
      const twist = (1 - actProgress) * Math.PI * 4;
      const angle = t * twist;

      // Unwound separation: path A rises moderately, path B ascends steeper (healthcare inflation)
      const separationY = actProgress * 0.9;
      const yA = Math.sin(angle) * (1 - actProgress) * 0.45 - separationY * 0.4 + (t * 0.6);
      const zA = Math.cos(angle) * (1 - actProgress) * 0.45;

      const yB = Math.sin(angle + Math.PI) * (1 - actProgress) * 0.45 + separationY * 0.7 + (t * 1.4);
      const zB = Math.cos(angle + Math.PI) * (1 - actProgress) * 0.45;

      pointsA.push(new THREE.Vector3(x, yA, zA));
      pointsB.push(new THREE.Vector3(x, yB, zB));
    }

    const curveA = new THREE.CatmullRomCurve3(pointsA);
    const curveB = new THREE.CatmullRomCurve3(pointsB);

    if (meshA.current) {
      meshA.current.geometry.dispose();
      meshA.current.geometry = new THREE.TubeGeometry(curveA, 48, 0.055, 12, false);
    }
    if (meshB.current) {
      meshB.current.geometry.dispose();
      meshB.current.geometry = new THREE.TubeGeometry(curveB, 48, 0.055, 12, false);
    }
  });

  return (
    <group ref={groupRef} position={scenePos}>
      {/* Ribbon A: Lifestyle CPI Vector */}
      <mesh ref={meshA}>
        <tubeGeometry args={[new THREE.LineCurve3(new THREE.Vector3(-2, 0, 0), new THREE.Vector3(2, 0, 0)), 2, 0.05, 8, false]} />
        <meshPhysicalMaterial
          color="#00674E"
          emissive="#10B981"
          emissiveIntensity={0.8}
          roughness={0.15}
          metalness={0.3}
          clearcoat={0.9}
        />
      </mesh>

      {/* Ribbon B: Escalating Healthcare Vector */}
      <mesh ref={meshB}>
        <tubeGeometry args={[new THREE.LineCurve3(new THREE.Vector3(-2, 0, 0), new THREE.Vector3(2, 0, 0)), 2, 0.05, 8, false]} />
        <meshPhysicalMaterial
          color="#10B981"
          emissive="#34D399"
          emissiveIntensity={1.4}
          roughness={0.1}
          metalness={0.4}
          clearcoat={1.0}
        />
      </mesh>

      {/* Ribbon Trajectory Indicators */}
      <group position={[1.8, 1.2, 0]}>
        <Html transform center distanceFactor={6} style={{ pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap' }}>
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.92)',
              backdropFilter: 'blur(8px)',
              padding: '4px 8px',
              borderRadius: '6px',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              color: '#10B981',
              fontSize: '9px',
              fontWeight: 700,
              fontFamily: 'var(--font-family-mono)',
              letterSpacing: '0.08em',
            }}
          >
            MEDICAL CPI TRAJECTORY (14%)
          </div>
        </Html>
      </group>

      <group position={[1.8, -0.4, 0]}>
        <Html transform center distanceFactor={6} style={{ pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap' }}>
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.92)',
              backdropFilter: 'blur(8px)',
              padding: '4px 8px',
              borderRadius: '6px',
              border: '1px solid rgba(0, 69, 50, 0.3)',
              color: '#00674E',
              fontSize: '9px',
              fontWeight: 700,
              fontFamily: 'var(--font-family-mono)',
              letterSpacing: '0.08em',
            }}
          >
            CORE LIFESTYLE CPI (10%)
          </div>
        </Html>
      </group>
    </group>
  );
};
