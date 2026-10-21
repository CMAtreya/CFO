/**
 * MyCFO V10.0 Scene 2: Silicon Die & Cloud Particle Deflection
 * Procedural silicon micro-die with circuit traces and boundary repulsion field.
 */

import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useAppStore } from '../state/store';

export const SiliconScene: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);
  const scrollProgress = useAppStore((state) => state.scrollProgress);
  const repelledSwarmRef = useRef<THREE.Points>(null);

  // Position this act in world coordinates along the camera path
  const sceneCenter = useMemo(() => new THREE.Vector3(0, 0.2, 0), []);

  // Procedural silicon die wafer matrix (12x12 micro-blocks)
  const dieGrid = useMemo(() => {
    const blocks: { x: number; y: number; h: number; color: string }[] = [];
    for (let i = -6; i <= 6; i++) {
      for (let j = -6; j <= 6; j++) {
        const distFromCenter = Math.sqrt(i * i + j * j);
        const h = 0.05 + Math.sin(distFromCenter * 0.8) * 0.035;
        const isCore = Math.abs(i) <= 2 && Math.abs(j) <= 2;
        blocks.push({
          x: i * 0.22,
          y: j * 0.22,
          h,
          color: isCore ? '#00674E' : '#0B1F1A',
        });
      }
    }
    return blocks;
  }, []);

  // Cloud swarm particles attempting to penetrate boundary
  const cloudCount = 180;
  const [cloudGeo, cloudOriginal] = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(cloudCount * 3);
    const orig = new Float32Array(cloudCount * 3);

    for (let i = 0; i < cloudCount; i++) {
      // Spawn particles outside a spherical perimeter (radius 2.5 to 3.8)
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const r = 2.4 + Math.random() * 1.5;

      const x = r * Math.sin(phi) * Math.cos(theta);
      const y = r * Math.sin(phi) * Math.sin(theta);
      const z = r * Math.cos(phi);

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      orig[i * 3] = x;
      orig[i * 3 + 1] = y;
      orig[i * 3 + 2] = z;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return [geo, orig];
  }, []);

  useFrame((state) => {
    if (!groupRef.current) return;

    // Visibility window around act 2 (scroll 0.08 to 0.32)
    const active = scrollProgress >= 0.06 && scrollProgress <= 0.36;
    groupRef.current.visible = active;
    if (!active) return;

    const time = state.clock.getElapsedTime();

    // Deflection field animation: particles push inward but bounce off radius 1.8
    if (repelledSwarmRef.current) {
      const posAttr = repelledSwarmRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const array = posAttr.array as Float32Array;

      for (let i = 0; i < cloudCount; i++) {
        const ox = cloudOriginal[i * 3];
        const oy = cloudOriginal[i * 3 + 1];
        const oz = cloudOriginal[i * 3 + 2];

        // Inward encroachment motion
        const pulse = Math.sin(time * 1.8 + i) * 0.4;
        let x = ox * (0.85 + pulse * 0.15);
        let y = oy * (0.85 + pulse * 0.15);
        let z = oz * (0.85 + pulse * 0.15);

        // Spherical boundary deflection: cannot enter r < 1.7
        const currentR = Math.sqrt(x * x + y * y + z * z);
        const shieldR = 1.75;
        if (currentR < shieldR) {
          const repel = shieldR / currentR;
          x *= repel;
          y *= repel;
          z *= repel;
        }

        array[i * 3] = x;
        array[i * 3 + 1] = y;
        array[i * 3 + 2] = z;
      }
      posAttr.needsUpdate = true;
    }
  });

  return (
    <group ref={groupRef} position={sceneCenter}>
      {/* Silicon Die Grid Plane */}
      <group rotation={[-Math.PI / 2.8, 0, 0]}>
        {dieGrid.map((b, idx) => (
          <mesh key={idx} position={[b.x, b.y, b.h / 2]}>
            <boxGeometry args={[0.2, 0.2, b.h]} />
            <meshStandardMaterial
              color={b.color}
              roughness={0.2}
              metalness={0.8}
            />
          </mesh>
        ))}

        {/* Glowing Circuit Bus Traces */}
        <mesh position={[0, 0, 0.06]}>
          <ringGeometry args={[0.7, 0.74, 32]} />
          <meshStandardMaterial
            color="#10B981"
            emissive="#34D399"
            emissiveIntensity={2.0}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, 0, 0.06]}>
          <ringGeometry args={[1.3, 1.34, 32]} />
          <meshStandardMaterial
            color="#00674E"
            emissive="#10B981"
            emissiveIntensity={1.2}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Spherical Boundary Deflection Forcefield */}
      <mesh>
        <sphereGeometry args={[1.75, 32, 32]} />
        <meshPhysicalMaterial
          color="#34D399"
          roughness={0.1}
          transmission={0.92}
          thickness={0.4}
          transparent
          opacity={0.22}
          wireframe
        />
      </mesh>

      {/* Cloud-like approaching particles repelled by boundary */}
      <points ref={repelledSwarmRef} geometry={cloudGeo}>
        <pointsMaterial
          size={0.08}
          color="#94A3B8"
          transparent
          opacity={0.65}
        />
      </points>

      {/* Micro-labeling */}
      <group position={[0, -1.9, 0]}>
        <Html transform center distanceFactor={6} style={{ pointerEvents: 'none', userSelect: 'none' }}>
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.92)',
              backdropFilter: 'blur(8px)',
              padding: '4px 10px',
              borderRadius: '20px',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              color: '#004532',
              fontSize: '10px',
              fontWeight: 700,
              fontFamily: 'var(--font-family-mono)',
              letterSpacing: '0.08em',
              whiteSpace: 'nowrap',
            }}
          >
            HARDWARE AIR-GAP • ENCLAVE MEMORY
          </div>
        </Html>
      </group>
    </group>
  );
};
