/**
 * MyCFO V10.0 Hero Scene: Sovereign Vault & Floating Magnetic Shards
 * Includes damped mouse parallax, emissive mint core, and magnetic crystal shards.
 */

import React, { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox, Text, MeshTransmissionMaterial } from '@react-three/drei';
import { damp3, dampE } from 'maath/easing';
import { useAppStore, INITIAL_SHARDS, type ShardInfo } from '../state/store';

interface ShardItemProps {
  info: ShardInfo;
  isHovered: boolean;
  onPointerOver: () => void;
  onPointerOut: () => void;
}

const ShardItem: React.FC<ShardItemProps> = ({
  info,
  isHovered,
  onPointerOver,
  onPointerOut,
}) => {
  const meshRef = useRef<THREE.Group>(null);
  const currentPos = useRef(new THREE.Vector3(...info.initialPos));
  const pointerPos = useAppStore((state) => state.pointerPos);

  // Random phase offset for natural orbiting
  const phase = useMemo(() => Math.random() * Math.PI * 2, []);

  useFrame((state, delta) => {
    if (!meshRef.current) return;
    const time = state.clock.getElapsedTime() * info.orbitSpeed + phase;

    // Base orbit path (multi-axis harmonic oscillation)
    const orbitX = info.initialPos[0] + Math.sin(time * 0.7) * 0.45;
    const orbitY = info.initialPos[1] + Math.cos(time * 0.9) * 0.35;
    const orbitZ = info.initialPos[2] + Math.sin(time * 0.5) * 0.3;

    let targetX = orbitX;
    let targetY = orbitY;
    let targetZ = orbitZ;

    // Magnetic pull toward pointer when hovered
    if (isHovered) {
      targetX = pointerPos.ndcX * 2.2;
      targetY = pointerPos.ndcY * 1.6;
      targetZ = orbitZ + 0.6; // Pulls forward toward camera
    }

    const targetVec = new THREE.Vector3(targetX, targetY, targetZ);
    damp3(currentPos.current, targetVec, isHovered ? 0.15 : 0.45, delta);
    meshRef.current.position.copy(currentPos.current);

    // Subtle gentle spinning
    meshRef.current.rotation.y += delta * 0.4;
    meshRef.current.rotation.x = Math.sin(time * 0.5) * 0.2;
  });

  return (
    <group
      ref={meshRef}
      onPointerOver={(e) => {
        e.stopPropagation();
        onPointerOver();
      }}
      onPointerOut={onPointerOut}
    >
      {/* Crystalline Shard Mesh */}
      <mesh castShadow receiveShadow>
        <octahedronGeometry args={[0.38, 0]} />
        <MeshTransmissionMaterial
          backside
          samples={4}
          resolution={256}
          transmission={0.92}
          roughness={0.08}
          thickness={0.5}
          ior={1.42}
          chromaticAberration={0.03}
          anisotropy={0.1}
          distortion={0.05}
          distortionScale={0.1}
          temporalDistortion={0.05}
          color="#E8F9F3"
          attenuationColor="#00674E"
          attenuationDistance={0.8}
        />
      </mesh>

      {/* Tiny Monospace Label attached to Shard */}
      <group position={[0, -0.45, 0]}>
        <Text
          fontSize={0.095}
          font="/fonts/JetBrainsMono-Bold.ttf"
          color="#004532"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.05}
        >
          {info.label}
        </Text>
        <Text
          position={[0, -0.12, 0]}
          fontSize={0.075}
          font="/fonts/JetBrainsMono-Regular.ttf"
          color="#10B981"
          anchorX="center"
          anchorY="middle"
        >
          {info.metric}
        </Text>
      </group>
    </group>
  );
};

export const HeroScene: React.FC = () => {
  const vaultRef = useRef<THREE.Group>(null);
  const pointerPos = useAppStore((state) => state.pointerPos);
  const hoveredShardId = useAppStore((state) => state.hoveredShardId);
  const setHoveredShardId = useAppStore((state) => state.setHoveredShardId);
  const scrollProgress = useAppStore((state) => state.scrollProgress);

  // Vault mouse parallax and specular sweep
  useFrame((state, delta) => {
    if (!vaultRef.current) return;

    // Real 3D mouse parallax damped with maath
    const targetRotX = -pointerPos.ndcY * 0.22;
    const targetRotY = pointerPos.ndcX * 0.32;
    const targetRotZ = (pointerPos.ndcX * -0.05);

    dampE(vaultRef.current.rotation, [targetRotX, targetRotY, targetRotZ], 0.25, delta);

    // Floating idle oscillation
    const time = state.clock.getElapsedTime();
    vaultRef.current.position.y = Math.sin(time * 1.2) * 0.08;

    // Fade out / scale down as camera scrolls past act 1
    const exitFactor = Math.max(0, 1 - scrollProgress * 3.5);
    vaultRef.current.scale.setScalar(exitFactor);
  });

  return (
    <group position={[0, 0, 0]}>
      {/* Central Sovereign Vault Object */}
      <group ref={vaultRef}>
        {/* Obsidian Emerald Outer Chassis */}
        <RoundedBox
          args={[3.2, 2.2, 0.45]}
          radius={0.16}
          smoothness={6}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial
            color="#004532"
            roughness={0.25}
            metalness={0.75}
            clearcoat={0.8}
            clearcoatRoughness={0.1}
            reflectivity={0.9}
          />
        </RoundedBox>

        {/* Transmissive Crystal Face Plate */}
        <RoundedBox
          args={[3.0, 2.0, 0.08]}
          radius={0.12}
          smoothness={6}
          position={[0, 0, 0.24]}
        >
          <MeshTransmissionMaterial
            backside
            samples={6}
            resolution={512}
            transmission={0.95}
            roughness={0.04}
            thickness={0.8}
            ior={1.45}
            color="#FFFFFF"
            attenuationColor="#00674E"
            attenuationDistance={1.2}
          />
        </RoundedBox>

        {/* Emissive Mint Core Inside Vault */}
        <mesh position={[0, 0, 0.05]}>
          <boxGeometry args={[1.6, 0.9, 0.02]} />
          <meshStandardMaterial
            color="#10B981"
            emissive="#34D399"
            emissiveIntensity={2.5}
            toneMapped={false}
          />
        </mesh>

        {/* Engraved Sovereign Emblem & Typography */}
        <group position={[0, 0.45, 0.29]}>
          <Text
            fontSize={0.13}
            color="#FFFFFF"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.15}
          >
            MYCFO V10.0
          </Text>
          <Text
            position={[0, -0.16, 0]}
            fontSize={0.075}
            color="#34D399"
            anchorX="center"
            anchorY="middle"
            letterSpacing={0.08}
          >
            SOVEREIGN PRIVATE OFFICE OS
          </Text>
        </group>

        {/* Engraved Vault Matrix Metadata */}
        <group position={[0, -0.4, 0.29]}>
          <Text
            fontSize={0.07}
            color="rgba(255,255,255,0.7)"
            anchorX="center"
            anchorY="middle"
          >
            LOCAL-FIRST WAL • ZERO-CLOUD TELEMETRY
          </Text>
          <Text
            position={[0, -0.13, 0]}
            fontSize={0.065}
            color="#10B981"
            anchorX="center"
            anchorY="middle"
          >
            AES-256 ENCRYPTED SILICON BOUNDARY
          </Text>
        </group>
      </group>

      {/* Orbiting Magnetic Crystal Shards */}
      {INITIAL_SHARDS.map((shard) => (
        <ShardItem
          key={shard.id}
          info={shard}
          isHovered={hoveredShardId === shard.id}
          onPointerOver={() => setHoveredShardId(shard.id)}
          onPointerOut={() => setHoveredShardId(null)}
        />
      ))}
    </group>
  );
};
