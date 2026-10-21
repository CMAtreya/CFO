/**
 * MyCFO V10.0 Chapter IV: Exploded View & Annotated Leader Callouts
 * Borrowing structure from Second Ride (annotated part callouts, floor shadow, fluid layer displacement).
 */

import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox, Html } from '@react-three/drei';
import { useAppStore } from '../state/store';

interface ExplodedLayerProps {
  label: string;
  caption: string;
  zOffsetBase: number;
  explodeMultiplier: number;
  color: string;
}

const LAYERS: ExplodedLayerProps[] = [
  { label: 'FAMILY OFFICE', caption: 'Consolidated vs isolated vaults', zOffsetBase: 0.5, explodeMultiplier: 1.8, color: '#004532' },
  { label: 'RETIREMENT ENGINE', caption: '7 buckets & Monte Carlo', zOffsetBase: 0.25, explodeMultiplier: 1.2, color: '#00674E' },
  { label: 'STATUTORY TAX ENGINE', caption: 'Capital gains PDF reports', zOffsetBase: 0.0, explodeMultiplier: 0.6, color: '#10B981' },
  { label: '100-POINT FINSCORE', caption: '5 institutional health pillars', zOffsetBase: -0.25, explodeMultiplier: -0.6, color: '#00674E' },
  { label: 'STATEMENT IMPORT', caption: 'CAMS / KFin / CDSL / NSDL', zOffsetBase: -0.5, explodeMultiplier: -1.4, color: '#004532' },
  { label: 'SILICON PROTECTION', caption: 'Inactivity auto-lockdown', zOffsetBase: -0.75, explodeMultiplier: -2.0, color: '#0B1F1A' },
];

export const ExplodedScene: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);
  const scrollProgress = useAppStore((state) => state.scrollProgress);
  const explodeProgress = useAppStore((state) => state.explodeProgress);

  const scenePos = useMemo(() => new THREE.Vector3(0, 0.2, 0), []);

  useFrame(() => {
    if (!groupRef.current) return;
    // Visible in Chapter IV (scroll 0.30 to 0.46)
    const active = scrollProgress >= 0.28 && scrollProgress <= 0.48;
    groupRef.current.visible = active;
  });

  // Normalized scroll explode factor
  const scrollExplode = Math.min(1, Math.max(0, (scrollProgress - 0.30) / 0.12));
  const effectiveExplode = Math.max(scrollExplode, explodeProgress);

  return (
    <group ref={groupRef} position={scenePos}>
      {/* Floor Shadow Plane */}
      <mesh position={[0, -2.2, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[10, 10]} />
        <shadowMaterial opacity={0.16} />
      </mesh>

      {/* Exploded Architectural Slabs */}
      <group rotation={[-Math.PI / 6, Math.PI / 5, 0]}>
        {LAYERS.map((layer, idx) => {
          const zPos = layer.zOffsetBase + effectiveExplode * layer.explodeMultiplier * 0.9;
          return (
            <group key={idx} position={[0, 0, zPos]}>
              <RoundedBox args={[2.8, 1.8, 0.06]} radius={0.08} smoothness={4} castShadow>
                <meshPhysicalMaterial
                  color={layer.color}
                  roughness={0.2}
                  metalness={0.7}
                  clearcoat={0.8}
                  transparent
                  opacity={0.85}
                />
              </RoundedBox>

              {/* Leader Line Callout pointing from layer to label */}
              {effectiveExplode > 0.15 && (
                <group position={[1.5, 0.4, 0]}>
                  {/* Leader line */}
                  <line>
                    <bufferGeometry>
                      <bufferAttribute
                        attach="attributes-position"
                        args={[new Float32Array([0, 0, 0, 0.8, 0.3, 0]), 3]}
                      />
                    </bufferGeometry>
                    <lineBasicMaterial color="#10B981" />
                  </line>

                  {/* Leader Callout Caption */}
                  <group position={[0.9, 0.35, 0]}>
                    <Html transform center distanceFactor={6} style={{ pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap' }}>
                      <div
                        style={{
                          background: 'rgba(255, 255, 255, 0.94)',
                          backdropFilter: 'blur(8px)',
                          padding: '4px 8px',
                          borderRadius: '6px',
                          border: '1px solid rgba(16, 185, 129, 0.3)',
                          boxShadow: '0 2px 8px rgba(0, 69, 50, 0.08)',
                        }}
                      >
                        <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: '9px', fontWeight: 700, color: '#004532' }}>
                          {layer.label}
                        </div>
                        <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: '8px', color: '#5C736B' }}>
                          {layer.caption}
                        </div>
                      </div>
                    </Html>
                  </group>
                </group>
              )}
            </group>
          );
        })}
      </group>
    </group>
  );
};
