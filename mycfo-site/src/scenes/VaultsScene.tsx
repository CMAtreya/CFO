/**
 * MyCFO V10.0 Scene 5: Multi-Generational Family Vaults
 * Concentric vault rings with generational nodes orbiting at discrete radii.
 */

import React, { useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useAppStore } from '../state/store';

interface GenNodeProps {
  label: string;
  sublabel: string;
  radius: number;
  speed: number;
  phase: number;
  isHovered: boolean;
  onHover: () => void;
  onLeave: () => void;
}

const GenNode: React.FC<GenNodeProps> = ({
  label,
  sublabel,
  radius,
  speed,
  phase,
  isHovered,
  onHover,
  onLeave,
}) => {
  const meshRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!meshRef.current) return;
    const time = state.clock.getElapsedTime() * speed + phase;
    const x = Math.cos(time) * radius;
    const y = Math.sin(time) * radius;
    const z = isHovered ? 0.35 : 0; // Lifts forward when hovered

    meshRef.current.position.set(x, y, z);
  });

  return (
    <group
      ref={meshRef}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover();
      }}
      onPointerOut={onLeave}
    >
      <mesh castShadow>
        <sphereGeometry args={[0.18, 24, 24]} />
        <meshStandardMaterial
          color={isHovered ? '#34D399' : '#00674E'}
          emissive={isHovered ? '#10B981' : '#004532'}
          emissiveIntensity={isHovered ? 1.8 : 0.6}
          roughness={0.2}
          metalness={0.8}
        />
      </mesh>

      {/* Generation Node Labels */}
      <group position={[0, -0.32, 0]}>
        <Html transform center distanceFactor={6} style={{ pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap' }}>
          <div style={{ background: 'rgba(255, 255, 255, 0.94)', backdropFilter: 'blur(8px)', padding: '2px 8px', borderRadius: '12px', border: '1px solid rgba(16, 185, 129, 0.3)', textAlign: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
            <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: '9px', fontWeight: 700, color: '#0B1F1A' }}>{label}</div>
            <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: '8px', color: '#10B981' }}>{sublabel}</div>
          </div>
        </Html>
      </group>
    </group>
  );
};

export const VaultsScene: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);
  const scrollProgress = useAppStore((state) => state.scrollProgress);
  const [hoveredRing, setHoveredRing] = useState<number | null>(null);

  const scenePos = useRef(new THREE.Vector3(0, -0.2, 0));

  useFrame(() => {
    if (!groupRef.current) return;
    const active = scrollProgress >= 0.54 && scrollProgress <= 0.80;
    groupRef.current.visible = active;
  });

  return (
    <group ref={groupRef} position={scenePos.current}>
      {/* Concentric Rings Plane (Tilted for isometric perspective) */}
      <group rotation={[-Math.PI / 3.4, 0, 0]}>
        {/* Ring 1: Grandparents / Senior Care & Estate */}
        <mesh>
          <torusGeometry args={[1.2, 0.025, 16, 64]} />
          <meshStandardMaterial
            color="#00674E"
            emissive={hoveredRing === 1 ? '#34D399' : '#004532'}
            emissiveIntensity={hoveredRing === 1 ? 2.0 : 0.5}
          />
        </mesh>

        {/* Ring 2: Primary Family / Spousal Assets & Equities */}
        <mesh>
          <torusGeometry args={[2.0, 0.03, 16, 64]} />
          <meshStandardMaterial
            color="#10B981"
            emissive={hoveredRing === 2 ? '#34D399' : '#00674E'}
            emissiveIntensity={hoveredRing === 2 ? 2.2 : 0.7}
          />
        </mesh>

        {/* Ring 3: Next-Gen Children / Global Education Trusts */}
        <mesh>
          <torusGeometry args={[2.8, 0.025, 16, 64]} />
          <meshStandardMaterial
            color="#004532"
            emissive={hoveredRing === 3 ? '#34D399' : '#004532'}
            emissiveIntensity={hoveredRing === 3 ? 2.0 : 0.4}
          />
        </mesh>

        {/* Orbiting Generational Nodes */}
        <GenNode
          label="GEN 1: PATRIARCH"
          sublabel="HEALTHCARE ESCROW"
          radius={1.2}
          speed={0.4}
          phase={0}
          isHovered={hoveredRing === 1}
          onHover={() => setHoveredRing(1)}
          onLeave={() => setHoveredRing(null)}
        />
        <GenNode
          label="GEN 2: PRINCIPAL"
          sublabel="OPERATING ASSETS"
          radius={2.0}
          speed={0.3}
          phase={1.8}
          isHovered={hoveredRing === 2}
          onHover={() => setHoveredRing(2)}
          onLeave={() => setHoveredRing(null)}
        />
        <GenNode
          label="GEN 2: SPOUSE"
          sublabel="INDEPENDENT VAULT"
          radius={2.0}
          speed={0.3}
          phase={4.5}
          isHovered={hoveredRing === 2}
          onHover={() => setHoveredRing(2)}
          onLeave={() => setHoveredRing(null)}
        />
        <GenNode
          label="GEN 3: NEXT-GEN"
          sublabel="EDUCATION CORPUS"
          radius={2.8}
          speed={0.25}
          phase={3.0}
          isHovered={hoveredRing === 3}
          onHover={() => setHoveredRing(3)}
          onLeave={() => setHoveredRing(null)}
        />
      </group>

      <group position={[0, -2.2, 0]}>
        <Html transform center distanceFactor={6} style={{ pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap' }}>
          <div style={{ background: 'rgba(255, 255, 255, 0.92)', backdropFilter: 'blur(8px)', padding: '4px 10px', borderRadius: '20px', border: '1px solid rgba(16, 185, 129, 0.4)', color: '#004532', fontSize: '9px', fontWeight: 700, fontFamily: 'var(--font-family-mono)', letterSpacing: '0.08em' }}>
            PHYSICAL PER-USER SQLITE ISOLATION • CONSOLIDATED HOUSEHOLD SOVEREIGNTY
          </div>
        </Html>
      </group>
    </group>
  );
};
