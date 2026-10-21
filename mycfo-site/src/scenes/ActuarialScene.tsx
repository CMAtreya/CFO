/**
 * MyCFO V10.0 Scene 4: Institutional Actuarial Mathematics
 * Shader-displaced flowing probability ribbons & Monte Carlo density fan.
 */

import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useAppStore } from '../state/store';

export const ActuarialScene: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const fanRef = useRef<THREE.LineSegments>(null);
  const scrollProgress = useAppStore((state) => state.scrollProgress);

  const scenePos = useMemo(() => new THREE.Vector3(-0.3, 0.4, 0), []);

  // Construct displaced ribbon surface
  const ribbonGeo = useMemo(() => {
    return new THREE.PlaneGeometry(5.2, 2.4, 48, 24);
  }, []);

  // Construct fan of probability quantile lines
  const fanGeo = useMemo(() => {
    const linesCount = 14;
    const pointsPerLine = 32;
    const positions = new Float32Array(linesCount * (pointsPerLine - 1) * 2 * 3);
    let ptr = 0;

    for (let l = 0; l < linesCount; l++) {
      const spread = (l / (linesCount - 1) - 0.5) * 1.8;
      for (let p = 0; p < pointsPerLine - 1; p++) {
        const t1 = p / (pointsPerLine - 1);
        const t2 = (p + 1) / (pointsPerLine - 1);

        const x1 = (t1 - 0.5) * 5.0;
        const y1 = Math.sin(t1 * Math.PI) * 0.4 + spread * t1 * 1.2;
        const z1 = Math.cos(t1 * 2.5) * 0.3;

        const x2 = (t2 - 0.5) * 5.0;
        const y2 = Math.sin(t2 * Math.PI) * 0.4 + spread * t2 * 1.2;
        const z2 = Math.cos(t2 * 2.5) * 0.3;

        positions[ptr++] = x1;
        positions[ptr++] = y1;
        positions[ptr++] = z1;

        positions[ptr++] = x2;
        positions[ptr++] = y2;
        positions[ptr++] = z2;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  useFrame((state) => {
    if (!groupRef.current) return;
    const active = scrollProgress >= 0.38 && scrollProgress <= 0.65;
    groupRef.current.visible = active;
    if (!active) return;

    const time = state.clock.getElapsedTime();

    // Displace ribbon surface dynamically
    if (meshRef.current) {
      const posAttr = ribbonGeo.attributes.position as THREE.BufferAttribute;
      const array = posAttr.array as Float32Array;
      const vertexCount = posAttr.count;

      for (let i = 0; i < vertexCount; i++) {
        const u = array[i * 3] / 2.6; // normalized x
        const v = array[i * 3 + 1] / 1.2; // normalized y
        // Wave equation
        const wave = Math.sin(u * 3.5 + time * 1.8) * Math.cos(v * 2.0 + time * 1.2) * 0.28;
        array[i * 3 + 2] = wave;
      }
      posAttr.needsUpdate = true;
      ribbonGeo.computeVertexNormals();
    }
  });

  return (
    <group ref={groupRef} position={scenePos}>
      {/* Dynamic displaced probability density ribbon */}
      <mesh ref={meshRef} geometry={ribbonGeo} rotation={[-Math.PI / 4, 0, 0]}>
        <meshPhysicalMaterial
          color="#004532"
          emissive="#00674E"
          emissiveIntensity={0.5}
          roughness={0.12}
          metalness={0.7}
          clearcoat={1.0}
          wireframe={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Probability quantile line fan */}
      <lineSegments ref={fanRef} geometry={fanGeo} position={[0, -0.2, 0.2]}>
        <lineBasicMaterial color="#34D399" transparent opacity={0.65} />
      </lineSegments>

      {/* Illustrative caption label */}
      <group position={[0, -1.5, 0]}>
        <Html transform center distanceFactor={6} style={{ pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap' }}>
          <div style={{ background: 'rgba(255, 255, 255, 0.92)', backdropFilter: 'blur(8px)', padding: '4px 10px', borderRadius: '20px', border: '1px solid rgba(16, 185, 129, 0.4)', color: '#004532', fontSize: '9px', fontWeight: 700, fontFamily: 'var(--font-family-mono)', letterSpacing: '0.08em' }}>
            MONTE CARLO ACTUARIAL DENSITY • 1,000 RUN SIMULATION (ILLUSTRATIVE)
          </div>
        </Html>
      </group>
    </group>
  );
};
