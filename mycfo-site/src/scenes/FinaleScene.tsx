/**
 * MyCFO V10.0 Scene 7: Download Finale
 * Vault opens with radiant volumetric light beam pouring toward the user.
 */

import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { useAppStore } from '../state/store';

export const FinaleScene: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);
  const doorLeftRef = useRef<THREE.Group>(null);
  const doorRightRef = useRef<THREE.Group>(null);
  const lightBeamRef = useRef<THREE.Mesh>(null);
  const scrollProgress = useAppStore((state) => state.scrollProgress);

  const scenePos = useMemo(() => new THREE.Vector3(0, 0.4, 0), []);

  useFrame((state) => {
    if (!groupRef.current) return;
    const active = scrollProgress >= 0.85;
    groupRef.current.visible = active;
    if (!active) return;

    const time = state.clock.getElapsedTime();

    // Finale opening progress (0.85 to 1.0)
    const openProgress = Math.max(0, Math.min(1, (scrollProgress - 0.85) / 0.14));

    // Doors slide/swing outward
    if (doorLeftRef.current && doorRightRef.current) {
      doorLeftRef.current.position.x = -0.9 - openProgress * 1.2;
      doorLeftRef.current.rotation.y = -openProgress * 0.4;

      doorRightRef.current.position.x = 0.9 + openProgress * 1.2;
      doorRightRef.current.rotation.y = openProgress * 0.4;
    }

    // Volumetric radiant light cone expands outward
    if (lightBeamRef.current) {
      const beamScale = openProgress;
      lightBeamRef.current.scale.set(beamScale, beamScale, beamScale * 1.5);
      const mat = lightBeamRef.current.material as THREE.MeshStandardMaterial;
      mat.opacity = 0.35 * openProgress * (0.85 + Math.sin(time * 3.0) * 0.15);
    }
  });

  return (
    <group ref={groupRef} position={scenePos}>
      {/* Vault Frame */}
      <mesh position={[0, 0, -0.2]}>
        <boxGeometry args={[4.2, 3.2, 0.3]} />
        <meshStandardMaterial
          color="#004532"
          roughness={0.2}
          metalness={0.8}
        />
      </mesh>

      {/* Radiant Mint Core Chamber */}
      <mesh position={[0, 0, -0.05]}>
        <planeGeometry args={[3.2, 2.2]} />
        <meshBasicMaterial color="#34D399" />
      </mesh>

      {/* Volumetric Light Beam Cone */}
      <mesh ref={lightBeamRef} position={[0, 0, 1.2]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[1.8, 3.8, 32, 1, true]} />
        <meshStandardMaterial
          color="#34D399"
          emissive="#10B981"
          emissiveIntensity={2.0}
          transparent
          opacity={0.3}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>

      {/* Left Heavy Vault Door */}
      <group ref={doorLeftRef} position={[-0.9, 0, 0.15]}>
        <RoundedBox args={[1.7, 2.8, 0.25]} radius={0.08} smoothness={4}>
          <meshPhysicalMaterial
            color="#00674E"
            roughness={0.15}
            metalness={0.85}
            clearcoat={0.9}
          />
        </RoundedBox>
      </group>

      {/* Right Heavy Vault Door */}
      <group ref={doorRightRef} position={[0.9, 0, 0.15]}>
        <RoundedBox args={[1.7, 2.8, 0.25]} radius={0.08} smoothness={4}>
          <meshPhysicalMaterial
            color="#00674E"
            roughness={0.15}
            metalness={0.85}
            clearcoat={0.9}
          />
        </RoundedBox>
      </group>
    </group>
  );
};
