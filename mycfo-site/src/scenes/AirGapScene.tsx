/**
 * MyCFO V10.0 Scene 6: Air-Gapped Boundary & Severed Connection
 * Visibly severed glowing connection cable and protective cryptographic ring field.
 */

import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useAppStore } from '../state/store';

export const AirGapScene: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);
  const cableLeftRef = useRef<THREE.Mesh>(null);
  const cableRightRef = useRef<THREE.Mesh>(null);
  const ringFieldRef = useRef<THREE.Mesh>(null);
  const scrollProgress = useAppStore((state) => state.scrollProgress);

  const scenePos = useMemo(() => new THREE.Vector3(0, 0, 0), []);

  useFrame((state) => {
    if (!groupRef.current) return;
    const active = scrollProgress >= 0.72 && scrollProgress <= 0.92;
    groupRef.current.visible = active;
    if (!active) return;

    const time = state.clock.getElapsedTime();

    // Severance progress within this act
    const severProgress = Math.max(0, Math.min(1, (scrollProgress - 0.72) / 0.15));

    // Separation of severed connection endpoints
    if (cableLeftRef.current && cableRightRef.current) {
      cableLeftRef.current.position.x = -1.2 - severProgress * 1.4;
      cableRightRef.current.position.x = 1.2 + severProgress * 1.4;
    }

    // Protective boundary ring expanding and locking
    if (ringFieldRef.current) {
      const ringScale = 1.0 + severProgress * 0.45;
      ringFieldRef.current.scale.set(ringScale, ringScale, ringScale);
      ringFieldRef.current.rotation.z = time * 0.5;
    }
  });

  return (
    <group ref={groupRef} position={scenePos}>
      {/* Severed Connection Cable Left (External Cloud Segment) */}
      <mesh ref={cableLeftRef} position={[-1.2, 0, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 2.0, 16]} />
        <meshStandardMaterial
          color="#94A3B8"
          roughness={0.4}
          metalness={0.5}
        />
      </mesh>

      {/* Sparking/Severed Left Tip */}
      <mesh position={[-0.2, 0, 0]}>
        <sphereGeometry args={[0.08, 16, 16]} />
        <meshBasicMaterial color="#EF4444" />
      </mesh>

      {/* Severed Connection Cable Right (Local Silicon Segment) */}
      <mesh ref={cableRightRef} position={[1.2, 0, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 2.0, 16]} />
        <meshStandardMaterial
          color="#00674E"
          roughness={0.2}
          metalness={0.8}
        />
      </mesh>

      {/* Luminous Mint Local Enclave Tip */}
      <mesh position={[0.2, 0, 0]}>
        <sphereGeometry args={[0.08, 16, 16]} />
        <meshStandardMaterial
          color="#10B981"
          emissive="#34D399"
          emissiveIntensity={2.5}
          toneMapped={false}
        />
      </mesh>

      {/* Protective Perimeter Ring Shield */}
      <mesh ref={ringFieldRef} rotation={[Math.PI / 4, 0, 0]}>
        <torusGeometry args={[2.2, 0.04, 16, 64]} />
        <meshStandardMaterial
          color="#10B981"
          emissive="#34D399"
          emissiveIntensity={1.8}
        />
      </mesh>

      {/* Secondary Counter-Rotating Defensive Ring */}
      <mesh rotation={[-Math.PI / 4, 0, 0]}>
        <torusGeometry args={[2.5, 0.02, 16, 64]} />
        <meshStandardMaterial
          color="#004532"
          emissive="#00674E"
          emissiveIntensity={1.2}
        />
      </mesh>

      <group position={[0, -1.8, 0]}>
        <Html transform center distanceFactor={6} style={{ pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap' }}>
          <div style={{ background: 'rgba(255, 255, 255, 0.92)', backdropFilter: 'blur(8px)', padding: '4px 10px', borderRadius: '20px', border: '1px solid rgba(16, 185, 129, 0.4)', color: '#004532', fontSize: '9px', fontWeight: 700, fontFamily: 'var(--font-family-mono)', letterSpacing: '0.08em' }}>
            TELEMETRY SEVERED • ZERO INGRESS / ZERO EGRESS
          </div>
        </Html>
      </group>
    </group>
  );
};
