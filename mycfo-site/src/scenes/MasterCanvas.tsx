/**
 * MyCFO V10.0 Master 3D WebGL Canvas
 * Single persistent fixed canvas with adaptive performance, lighting, camera rig, and selective bloom.
 */

import React, { Suspense, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import { useAppStore } from '../state/store';
import { LightingRig } from './LightingRig';
import { CameraRig } from './CameraRig';
import { ParticlesSystem } from './ParticlesSystem';
import { HeroVaultReveal } from './HeroVaultReveal';
import { SiliconScene } from './SiliconScene';
import { ExplodedScene } from './ExplodedScene';
import { DecouplingScene } from './DecouplingScene';
import { ActuarialScene } from './ActuarialScene';
import { VaultsScene } from './VaultsScene';
import { AirGapScene } from './AirGapScene';
import { FinaleScene } from './FinaleScene';

export const MasterCanvas: React.FC = () => {
  const [dpr, setDpr] = useState(1.5);
  const isMobile = useAppStore((state) => state.isMobile);
  const reducedMotion = useAppStore((state) => state.reducedMotion);
  const scrollProgress = useAppStore((state) => state.scrollProgress);

  return (
    <div className="webgl-canvas-container" aria-hidden="true">
      <Canvas
        camera={{ position: [0, 0, 7.8], fov: 42, near: 0.1, far: 50 }}
        dpr={dpr}
        shadows
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.15,
        }}
      >
        <PerformanceMonitor
          onIncline={() => setDpr(isMobile ? 1.5 : 2.0)}
          onDecline={() => setDpr(isMobile ? 1.0 : 1.25)}
        >
          <Suspense fallback={null}>
            {/* Procedural Lighting Environment */}
            <LightingRig />

            {/* Continuous Camera Flight along CatmullRomCurve3 */}
            <CameraRig />

            {/* GPU Curl-Noise Embers */}
            {!reducedMotion && <ParticlesSystem />}

            {/* 7 Core Experience Storyboard Acts - Range-Gated to eliminate label collision */}
            {scrollProgress < 0.20 && <HeroVaultReveal />}
            {scrollProgress >= 0.12 && scrollProgress < 0.35 && <SiliconScene />}
            {scrollProgress >= 0.28 && scrollProgress < 0.50 && <ExplodedScene />}
            {scrollProgress >= 0.42 && scrollProgress < 0.65 && <DecouplingScene />}
            {scrollProgress >= 0.56 && scrollProgress < 0.76 && <ActuarialScene />}
            {scrollProgress >= 0.68 && scrollProgress < 0.88 && <VaultsScene />}
            {scrollProgress >= 0.80 && <AirGapScene />}
            {scrollProgress >= 0.86 && <FinaleScene />}
          </Suspense>
        </PerformanceMonitor>
      </Canvas>
    </div>
  );
};
