/**
 * MyCFO V10.0 Continuous Flight Camera Rig
 * Interpolates camera position along a CatmullRomCurve3 driven by scroll progress.
 */

import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { damp3 } from 'maath/easing';
import { useAppStore } from '../state/store';

export const CameraRig: React.FC = () => {
  const { camera } = useThree();
  const scrollProgress = useAppStore((state) => state.scrollProgress);
  const pointerPos = useAppStore((state) => state.pointerPos);
  const reducedMotion = useAppStore((state) => state.reducedMotion);

  // 3D Flight Path along the 7 experience acts
  const flightCurve = useMemo(() => {
    const points = [
      new THREE.Vector3(0, 0, 7.8),       // 0. Hero Overview
      new THREE.Vector3(0, 0.2, 3.2),      // 1. Silicon Macro Dive
      new THREE.Vector3(2.6, 0.6, 5.8),    // 2. Dual-Inflation Decoupling
      new THREE.Vector3(-2.8, 1.0, 5.6),   // 3. Actuarial Ribbon Surface
      new THREE.Vector3(0, 3.4, 6.2),      // 4. Multi-Gen Concentric Rings
      new THREE.Vector3(2.0, -0.4, 5.2),   // 5. Air-Gap Severed Boundary
      new THREE.Vector3(0, -0.3, 4.8),     // 6. Finale Vault Light Beam
    ];
    return new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.4);
  }, []);

  // Look-at target path to smoothly frame each scene
  const targetCurve = useMemo(() => {
    const targets = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0.3),
      new THREE.Vector3(0.3, 0.2, 0),
      new THREE.Vector3(-0.2, 0.3, 0),
      new THREE.Vector3(0, -0.2, 0),
      new THREE.Vector3(0.1, 0, 0),
      new THREE.Vector3(0, 0.2, 0),
    ];
    return new THREE.CatmullRomCurve3(targets, false, 'catmullrom', 0.4);
  }, []);

  const currentLookAt = useRef(new THREE.Vector3(0, 0, 0));
  const targetPos = useRef(new THREE.Vector3(0, 0, 7.8));

  useFrame((_, delta) => {
    if (reducedMotion) {
      camera.position.set(0, 0, 7.8);
      camera.lookAt(0, 0, 0);
      return;
    }

    // Clamp progress safely to [0, 1]
    const clampedP = Math.max(0, Math.min(1, scrollProgress));

    // Sample ideal position from curve
    flightCurve.getPointAt(clampedP, targetPos.current);

    // Apply gentle mouse parallax offset
    const parallaxX = pointerPos.ndcX * 0.4;
    const parallaxY = pointerPos.ndcY * 0.3;
    targetPos.current.x += parallaxX;
    targetPos.current.y += parallaxY;

    // Smoothly damp camera position
    damp3(camera.position, targetPos.current, 0.35, delta);

    // Sample ideal look-at target
    const idealTarget = targetCurve.getPointAt(clampedP);
    damp3(currentLookAt.current, idealTarget, 0.35, delta);
    camera.lookAt(currentLookAt.current);
  });

  return null;
};
