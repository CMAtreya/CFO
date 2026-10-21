/**
 * MyCFO V10.0 GPU-Instanced Curl Noise Particle System
 * Embers rise with 3D curl drift and deflect away from the pointer in world space.
 */

import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useAppStore } from '../state/store';
import vertexShader from '../shaders/particles.vert.glsl';
import fragmentShader from '../shaders/particles.frag.glsl';

export const ParticlesSystem: React.FC = () => {
  const { camera } = useThree();
  const pointsRef = useRef<THREE.Points>(null);
  const isMobile = useAppStore((state) => state.isMobile);
  const pointerPos = useAppStore((state) => state.pointerPos);

  const count = isMobile ? 1600 : 6500;

  // Generate GPU buffer attributes
  const [geo, uniforms] = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const randoms = new Float32Array(count * 3);
    const scales = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Bounding box: X [-7, 7], Y [-8, 8], Z [-5, 5]
      positions[i * 3] = (Math.random() - 0.5) * 14.0;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 16.0;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 9.0;

      randoms[i * 3] = Math.random();
      randoms[i * 3 + 1] = Math.random();
      randoms[i * 3 + 2] = Math.random();

      scales[i] = 0.5 + Math.random() * 0.9;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 3));
    geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));

    const shaderUniforms = {
      uTime: { value: 0 },
      uPointerWorld: { value: new THREE.Vector3(0, 0, 0) },
      uDeflectionRadius: { value: 2.2 },
      uDeflectionStrength: { value: 1.8 },
    };

    return [geometry, shaderUniforms];
  }, [count]);

  const pointerWorld = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    if (!pointsRef.current) return;
    const time = state.clock.getElapsedTime();
    uniforms.uTime.value = time;

    // Unproject pointer NDC into world plane at depth z = 0
    pointerWorld.set(pointerPos.ndcX, pointerPos.ndcY, 0.5);
    pointerWorld.unproject(camera);
    const dir = pointerWorld.sub(camera.position).normalize();
    const distance = -camera.position.z / dir.z;
    const targetWorld = camera.position.clone().add(dir.multiplyScalar(distance));

    uniforms.uPointerWorld.value.copy(targetWorld);
  });

  return (
    <points ref={pointsRef} geometry={geo}>
      <shaderMaterial
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
};
