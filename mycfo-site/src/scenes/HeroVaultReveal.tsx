/**
 * MyCFO V10.0 Sovereign Vault Reveal & The Ledger of Light
 * 
 * Choreography:
 * 1. 3 Depth planes of translucent glass leaves/shards that part on scroll (0-15%)
 * 2. Monolithic pearl-and-emerald vault door with concentric rings, bolts, and central dial
 * 3. Soft contact shadow on the floor plane
 * 4. Staggered vault ring rotation, bolt retraction, and sliding door reveal
 * 5. The Ledger of Light: floating abstract glass dashboard with ticking INR figure,
 *    ring chart, wave line, and real damped 3D tilt.
 */

import React, { useRef, useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox, Html } from '@react-three/drei';
import { damp3, dampE } from 'maath/easing';
import { useAppStore, INITIAL_SHARDS, type ShardInfo } from '../state/store';
import { playBoltClick, playVaultHum } from '../lib/audio';

interface FoliageLeafProps {
  planeIndex: 0 | 1 | 2; // 0 = near, 1 = mid, 2 = far
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
}

const FoliageLeaf: React.FC<FoliageLeafProps> = ({ planeIndex, position, rotation, scale }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const scrollProgress = useAppStore((state) => state.scrollProgress);

  // Parallax drift direction based on x coordinate
  const driftDir = position[0] > 0 ? 1 : -1;
  const speedMult = planeIndex === 0 ? 3.4 : planeIndex === 1 ? 2.1 : 1.2;

  useFrame(() => {
    if (!meshRef.current) return;
    // Parting progress (0 to 0.18)
    const partProgress = Math.min(1, Math.max(0, scrollProgress / 0.16));
    const driftX = position[0] + driftDir * partProgress * speedMult * 2.2;
    const driftY = position[1] + (position[1] > 0 ? 1 : -1) * partProgress * speedMult * 0.9;
    const driftZ = position[2] + (planeIndex === 0 ? partProgress * 1.2 : -partProgress * 0.5);

    meshRef.current.position.set(driftX, driftY, driftZ);
    meshRef.current.rotation.z = rotation[2] + partProgress * driftDir * 0.6;
  });

  return (
    <mesh ref={meshRef} position={position} rotation={rotation} scale={scale}>
      <octahedronGeometry args={[0.5, 0]} />
      <meshPhysicalMaterial
        color={planeIndex === 0 ? '#34D399' : '#00674E'}
        roughness={planeIndex === 0 ? 0.05 : 0.2}
        transmission={0.88}
        thickness={0.6}
        ior={1.42}
        transparent
        opacity={planeIndex === 0 ? 0.75 : 0.55}
      />
    </mesh>
  );
};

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
  const phase = useMemo(() => Math.random() * Math.PI * 2, []);

  useFrame((state, delta) => {
    if (!meshRef.current) return;
    const time = state.clock.getElapsedTime() * info.orbitSpeed + phase;

    const orbitX = info.initialPos[0] + Math.sin(time * 0.7) * 0.45;
    const orbitY = info.initialPos[1] + Math.cos(time * 0.9) * 0.35;
    const orbitZ = info.initialPos[2] + Math.sin(time * 0.5) * 0.3;

    let targetX = orbitX;
    let targetY = orbitY;
    let targetZ = orbitZ;

    if (isHovered) {
      targetX = pointerPos.ndcX * 2.2;
      targetY = pointerPos.ndcY * 1.6;
      targetZ = orbitZ + 0.6;
    }

    const targetVec = new THREE.Vector3(targetX, targetY, targetZ);
    damp3(currentPos.current, targetVec, isHovered ? 0.15 : 0.45, delta);
    meshRef.current.position.copy(currentPos.current);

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
      <mesh castShadow receiveShadow>
        <octahedronGeometry args={[0.34, 0]} />
        <meshPhysicalMaterial
          roughness={0.08}
          metalness={0.1}
          transmission={0.88}
          thickness={0.6}
          ior={1.42}
          color="#E8F9F3"
          transparent
          opacity={0.88}
        />
      </mesh>

      <group position={[0, -0.38, 0]}>
        <Html transform center distanceFactor={7} style={{ pointerEvents: 'none', userSelect: 'none' }}>
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.94)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              borderRadius: '20px',
              padding: '2px 8px',
              boxShadow: '0 4px 12px rgba(0, 69, 50, 0.12)',
              textAlign: 'center',
              whiteSpace: 'nowrap',
            }}
          >
            <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: '9px', fontWeight: 700, color: '#004532', letterSpacing: '0.05em' }}>
              {info.label}
            </div>
            <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: '8px', fontWeight: 600, color: '#10B981' }}>
              {info.metric}
            </div>
          </div>
        </Html>
      </group>
    </group>
  );
};

export const HeroVaultReveal: React.FC = () => {
  const vaultGroupRef = useRef<THREE.Group>(null);
  const outerRingRef = useRef<THREE.Mesh>(null);
  const innerRingRef = useRef<THREE.Mesh>(null);
  const boltsRef = useRef<THREE.Group>(null);
  const doorPanelRef = useRef<THREE.Group>(null);
  const ledgerRef = useRef<THREE.Group>(null);

  const scrollProgress = useAppStore((state) => state.scrollProgress);
  const pointerPos = useAppStore((state) => state.pointerPos);
  const finishColor = useAppStore((state) => state.finishColor);
  const soundEnabled = useAppStore((state) => state.soundEnabled);
  const isIdleLocked = useAppStore((state) => state.isIdleLocked);
  const isMobile = useAppStore((state) => state.isMobile);
  const hoveredShardId = useAppStore((state) => state.hoveredShardId);
  const setHoveredShardId = useAppStore((state) => state.setHoveredShardId);

  // Sound triggering on stage crossing
  const hasClickedBolts = useRef(false);
  const hasHummedVault = useRef(false);

  useEffect(() => {
    if (scrollProgress > 0.05 && !hasClickedBolts.current) {
      playBoltClick(soundEnabled);
      hasClickedBolts.current = true;
    } else if (scrollProgress <= 0.04) {
      hasClickedBolts.current = false;
    }

    if (scrollProgress > 0.12 && !hasHummedVault.current) {
      playVaultHum(soundEnabled);
      hasHummedVault.current = true;
    } else if (scrollProgress <= 0.10) {
      hasHummedVault.current = false;
    }
  }, [scrollProgress, soundEnabled]);

  // Finish color swatches
  const finishHex = useMemo(() => {
    if (finishColor === 'pearl') return '#E2E8F0';
    if (finishColor === 'obsidian') return '#021812';
    return '#004532'; // Emerald default
  }, [finishColor]);

  // 12 Instanced Bolt positions around the rim
  const boltPositions = useMemo(() => {
    const pos: [number, number, number][] = [];
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      pos.push([Math.cos(angle) * 1.55, Math.sin(angle) * 1.55, 0.18]);
    }
    return pos;
  }, []);

  // Foliage leaf layout (3 depth planes)
  const foliageLeaves = useMemo(() => {
    const leaves: FoliageLeafProps[] = [
      // Near Plane (planeIndex: 0)
      { planeIndex: 0, position: [-2.2, -0.6, 1.4], rotation: [0.3, 0.4, 0.5], scale: 1.4 },
      { planeIndex: 0, position: [2.3, 0.8, 1.5], rotation: [-0.4, -0.3, -0.6], scale: 1.5 },
      // Mid Plane (planeIndex: 1)
      { planeIndex: 1, position: [-1.8, 1.4, 0.8], rotation: [0.2, -0.5, 0.4], scale: 1.1 },
      { planeIndex: 1, position: [1.9, -1.2, 0.7], rotation: [0.5, 0.2, -0.3], scale: 1.2 },
      { planeIndex: 1, position: [0.2, 2.0, 0.9], rotation: [-0.2, 0.1, 0.8], scale: 1.0 },
      // Far Plane (planeIndex: 2)
      { planeIndex: 2, position: [-2.8, 0.4, 0.2], rotation: [0.1, 0.6, -0.4], scale: 0.9 },
      { planeIndex: 2, position: [2.7, -0.3, 0.3], rotation: [-0.3, -0.4, 0.6], scale: 0.85 },
    ];
    return leaves;
  }, []);

  useFrame((state, delta) => {
    if (!vaultGroupRef.current) return;

    // Normal scroll progress or locked state
    const effectiveScroll = isIdleLocked ? 0 : scrollProgress;

    // 1. Vault mouse parallax tilt
    const targetRotX = -pointerPos.ndcY * 0.18;
    const targetRotY = pointerPos.ndcX * 0.24;
    dampE(vaultGroupRef.current.rotation, [targetRotX, targetRotY, 0], 0.25, delta);

    // 2. Concentric ring rotations (Scroll 0 to 0.15)
    const ringProgress = Math.min(1, Math.max(0, effectiveScroll / 0.15));
    if (outerRingRef.current) {
      outerRingRef.current.rotation.z = ringProgress * Math.PI * 0.8;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.z = -ringProgress * Math.PI * 1.2;
    }

    // 3. Bolt retraction (Scroll 0.04 to 0.12)
    const boltProgress = Math.min(1, Math.max(0, (effectiveScroll - 0.04) / 0.08));
    if (boltsRef.current) {
      boltsRef.current.scale.set(1 - boltProgress * 0.4, 1 - boltProgress * 0.4, 1 - boltProgress * 0.8);
    }

    // 4. Vault door slide aside (Scroll 0.08 to 0.20)
    const doorSlideProgress = Math.min(1, Math.max(0, (effectiveScroll - 0.08) / 0.12));
    if (doorPanelRef.current) {
      doorPanelRef.current.position.x = -doorSlideProgress * 2.8;
      doorPanelRef.current.position.z = 0.15 - doorSlideProgress * 0.4;
    }

    // 5. Ledger of Light rising and settling (Scroll 0.14 to 0.30)
    const ledgerProgress = Math.min(1, Math.max(0, (effectiveScroll - 0.14) / 0.16));
    if (ledgerRef.current) {
      const riseY = -0.4 + ledgerProgress * 0.55;
      const riseZ = 0.1 + ledgerProgress * 0.85;
      ledgerRef.current.position.set(0, riseY, riseZ);
      ledgerRef.current.scale.setScalar(0.7 + ledgerProgress * 0.35);

      // Micro-tilt on Ledger of Light
      const ledgerTiltX = -pointerPos.ndcY * 0.25;
      const ledgerTiltY = pointerPos.ndcX * 0.35;
      dampE(ledgerRef.current.rotation, [ledgerTiltX, ledgerTiltY, 0], 0.2, delta);
    }

    // Idle floating bobbing
    const time = state.clock.getElapsedTime();
    vaultGroupRef.current.position.y = Math.sin(time * 1.1) * 0.06;

    // Fade out / scale down as camera moves to Chapter 2+
    const exitFactor = Math.max(0, 1 - effectiveScroll * 3.2);
    vaultGroupRef.current.scale.setScalar(exitFactor);
  });

  const heroX = isMobile ? 0 : 1.35;

  return (
    <group position={[heroX, 0, 0]}>
      {/* 3 Depth Planes of Translucent Parting Foliage Leaves */}
      {foliageLeaves.map((leaf, idx) => (
        <FoliageLeaf key={idx} {...leaf} />
      ))}

      {/* Main Sovereign Vault Standing on Floor */}
      <group ref={vaultGroupRef}>
        {/* Soft-Shadow Ground Floor Plane */}
        <mesh position={[0, -2.1, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[12, 12]} />
          <shadowMaterial opacity={0.18} />
        </mesh>

        {/* Monolithic Outer Vault Wall Chassis */}
        <RoundedBox args={[3.8, 3.8, 0.45]} radius={0.22} smoothness={6} castShadow receiveShadow>
          <meshPhysicalMaterial
            color={finishHex}
            roughness={0.2}
            metalness={0.82}
            clearcoat={0.9}
            clearcoatRoughness={0.1}
          />
        </RoundedBox>

        {/* Outer Rotating Gear Ring with Seams */}
        <mesh ref={outerRingRef} position={[0, 0, 0.12]}>
          <ringGeometry args={[1.45, 1.62, 48]} />
          <meshStandardMaterial
            color="#00674E"
            roughness={0.3}
            metalness={0.7}
          />
        </mesh>

        {/* Inner Counter-Rotating Gear Ring */}
        <mesh ref={innerRingRef} position={[0, 0, 0.14]}>
          <ringGeometry args={[1.15, 1.32, 48]} />
          <meshStandardMaterial
            color="#10B981"
            emissive="#34D399"
            emissiveIntensity={0.6}
            roughness={0.2}
          />
        </mesh>

        {/* Retractable Bolts around the Circumference */}
        <group ref={boltsRef}>
          {boltPositions.map((pos, idx) => (
            <mesh key={idx} position={pos} castShadow>
              <cylinderGeometry args={[0.065, 0.065, 0.16, 16]} />
              <meshStandardMaterial color="#E2E8F0" roughness={0.1} metalness={0.9} />
            </mesh>
          ))}
        </group>

        {/* Sliding Vault Door Face Plate */}
        <group ref={doorPanelRef} position={[0, 0, 0.16]}>
          <RoundedBox args={[2.8, 2.8, 0.14]} radius={0.15} smoothness={4} castShadow>
            <meshPhysicalMaterial
              color={finishColor === 'obsidian' ? '#041B14' : '#004532'}
              roughness={0.15}
              metalness={0.85}
              clearcoat={1.0}
            />
          </RoundedBox>

          {/* Central Heavy Dial Hub */}
          <mesh position={[0, 0, 0.1]}>
            <cylinderGeometry args={[0.42, 0.48, 0.12, 32]} />
            <meshStandardMaterial color="#10B981" emissive="#34D399" emissiveIntensity={0.8} />
          </mesh>

          {/* Engraved Monospace Vault Typography */}
          {/* Engraved Monospace Vault Typography */}
          <group position={[0, 0.85, 0.12]}>
            <Html transform center distanceFactor={4.5} style={{ pointerEvents: 'none', userSelect: 'none' }}>
              <div style={{ textAlign: 'center', whiteSpace: 'nowrap', textShadow: '0 2px 10px rgba(0,0,0,0.5)' }}>
                <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: '13px', fontWeight: 800, color: '#FFFFFF', letterSpacing: '0.15em' }}>
                  MYCFO V10.0
                </div>
                <div style={{ fontFamily: 'var(--font-family-mono)', fontSize: '9px', fontWeight: 600, color: '#34D399', letterSpacing: '0.1em' }}>
                  LOCAL-FIRST PRIVATE VAULT
                </div>
              </div>
            </Html>
          </group>
        </group>

        {/* =====================================================================
            THE LEDGER OF LIGHT (Rises when vault opens)
            ===================================================================== */}
        <group ref={ledgerRef} position={[0, -0.4, 0.1]}>
          {/* Glass Dashboard Surface */}
          <RoundedBox args={[2.5, 1.6, 0.06]} radius={0.12} smoothness={4}>
            <meshPhysicalMaterial
              roughness={0.08}
              metalness={0.15}
              transmission={0.9}
              thickness={0.6}
              ior={1.45}
              color="#F0FDF4"
              transparent
              opacity={0.88}
              clearcoat={1.0}
            />
          </RoundedBox>

          {/* Emissive Mint Interior Core */}
          <mesh position={[0, 0, -0.01]}>
            <planeGeometry args={[2.3, 1.4]} />
            <meshBasicMaterial color="#004532" />
          </mesh>

          {/* Glowing Ledger Content via 3D Transformed HTML */}
          <group position={[0, 0, 0.05]}>
            <Html transform center distanceFactor={3.6} style={{ pointerEvents: 'none', userSelect: 'none', width: '260px' }}>
              <div
                style={{
                  background: 'linear-gradient(135deg, rgba(0, 69, 50, 0.95), rgba(4, 27, 20, 0.98))',
                  borderRadius: '14px',
                  padding: '14px 18px',
                  border: '1px solid rgba(52, 211, 153, 0.45)',
                  boxShadow: '0 15px 35px rgba(0, 0, 0, 0.4)',
                  color: '#FFFFFF',
                  fontFamily: 'var(--font-family-mono)',
                }}
              >
                <div style={{ fontSize: '9px', color: '#34D399', letterSpacing: '0.1em', fontWeight: 700 }}>
                  CONSOLIDATED FAMILY NET WORTH
                </div>
                <div style={{ fontSize: '22px', fontWeight: 800, color: '#FFFFFF', margin: '4px 0 6px 0', letterSpacing: '-0.02em' }}>
                  ₹ 18,42,80,000
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '9px',
                    color: '#E2E8F0',
                    borderTop: '1px solid rgba(255, 255, 255, 0.15)',
                    paddingTop: '8px',
                  }}
                >
                  <span>LIQUID: ₹ 5.85 Cr</span>
                  <span style={{ color: '#34D399', fontWeight: 700 }}>EQUITIES: ₹ 9.20 Cr</span>
                </div>
              </div>
            </Html>
          </group>
        </group>
      </group>

      {/* Orbiting Ambient Crystal Shards */}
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
