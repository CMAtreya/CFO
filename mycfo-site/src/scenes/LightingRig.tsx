/**
 * MyCFO V10.0 Procedural Lighting Rig
 * 100% procedural lightformers, zero external HDRI downloads.
 */

import React from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import { useAppStore } from '../state/store';

export const LightingRig: React.FC = () => {
  const pointerPos = useAppStore((state) => state.pointerPos);

  return (
    <>
      {/* Soft Ambient Light for Light Theme Base */}
      <ambientLight intensity={0.75} color="#FFFFFF" />

      {/* Primary Key Light that subtly tracks mouse */}
      <directionalLight
        position={[pointerPos.ndcX * 3 + 5, -pointerPos.ndcY * 2 + 8, 8]}
        intensity={1.4}
        color="#FFFFFF"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0001}
      />

      {/* Mint Rim Light for Specular Edges */}
      <directionalLight
        position={[-6, 4, -4]}
        intensity={1.6}
        color="#10B981"
      />

      {/* Obsidian Emerald Fill Light */}
      <directionalLight
        position={[2, -6, -3]}
        intensity={0.6}
        color="#004532"
      />

      {/* Procedural High-Luminance Environment Map */}
      <Environment resolution={256}>
        <group rotation={[-Math.PI / 3, 0, 1]}>
          {/* Key Overhead Soft Strip */}
          <Lightformer
            form="rect"
            intensity={2.2}
            color="#FFFFFF"
            scale={[12, 4, 1]}
            position={[0, 7, 0]}
            target={[0, 0, 0]}
          />
          {/* Luminous Mint Accent Strip */}
          <Lightformer
            form="ring"
            intensity={3.5}
            color="#34D399"
            scale={4}
            position={[-5, 2, -2]}
            target={[0, 0, 0]}
          />
          {/* Obsidian Emerald Ground Contrast */}
          <Lightformer
            form="rect"
            intensity={1.2}
            color="#004532"
            scale={[10, 10, 1]}
            position={[0, -6, 0]}
            target={[0, 0, 0]}
          />
          {/* Specular Glint Spot */}
          <Lightformer
            form="circle"
            intensity={4.0}
            color="#FFFFFF"
            scale={2}
            position={[4, 5, 4]}
            target={[0, 0, 0]}
          />
        </group>
      </Environment>
    </>
  );
};
