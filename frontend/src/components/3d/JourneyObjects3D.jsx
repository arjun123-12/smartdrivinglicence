import React, { useRef, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, OrbitControls, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import LightingSystem from './LightingSystem';
import PerformanceManager from './PerformanceManager';
import WebGLErrorBoundary from './WebGLFallback';
import { use3DPerformance } from '../../hooks/use3DPerformance';

/**
 * 1. 3D Key Fob Model
 */
function SmartKeyModel() {
  const meshRef = useRef();
  useFrame((_, delta) => {
    if (meshRef.current) meshRef.current.rotation.y += delta * 0.45;
  });

  return (
    <group ref={meshRef}>
      {/* Main Fob Body */}
      <mesh castShadow>
        <boxGeometry args={[1.3, 2.1, 0.35]} />
        <meshPhysicalMaterial
          color="#0f172a"
          metalness={0.7}
          roughness={0.25}
          clearcoat={0.9}
        />
      </mesh>
      {/* Brushed Chrome Side Rails */}
      <mesh position={[-0.68, 0, 0]}>
        <boxGeometry args={[0.08, 2.0, 0.36]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.1} />
      </mesh>
      <mesh position={[0.68, 0, 0]}>
        <boxGeometry args={[0.08, 2.0, 0.36]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.1} />
      </mesh>
      {/* Central A1 Emblem Badge */}
      <mesh position={[0, 0.45, 0.185]}>
        <cylinderGeometry args={[0.26, 0.26, 0.04, 24]} rotation={[Math.PI / 2, 0, 0]} />
        <meshStandardMaterial color="#1B6C31" metalness={0.6} roughness={0.2} />
      </mesh>
      {/* Unlock & Dual-Control Buttons */}
      <mesh position={[0, -0.15, 0.185]}>
        <boxGeometry args={[0.55, 0.28, 0.03]} />
        <meshStandardMaterial color="#334155" roughness={0.4} />
      </mesh>
      <mesh position={[0, -0.55, 0.185]}>
        <boxGeometry args={[0.55, 0.28, 0.03]} />
        <meshStandardMaterial color="#334155" roughness={0.4} />
      </mesh>
      {/* Green Signal LED */}
      <mesh position={[0, 0.82, 0.185]}>
        <sphereGeometry args={[0.06, 16, 16]} />
        <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={2.0} />
      </mesh>
    </group>
  );
}

/**
 * 2. 3D Steering Wheel Model
 */
function SteeringWheelModel() {
  const wheelRef = useRef();
  useFrame((_, delta) => {
    if (wheelRef.current) wheelRef.current.rotation.z = Math.sin(Date.now() * 0.0015) * 0.35;
  });

  return (
    <group ref={wheelRef} rotation={[0.35, 0, 0]}>
      {/* Leather Wrapped Outer Rim */}
      <mesh castShadow>
        <torusGeometry args={[1.35, 0.14, 18, 48]} />
        <meshPhysicalMaterial
          color="#090d16"
          roughness={0.6}
          metalness={0.15}
          clearcoat={0.3}
        />
      </mesh>
      {/* Central Airbag Hub */}
      <mesh castShadow position={[0, 0, 0.05]}>
        <cylinderGeometry args={[0.48, 0.42, 0.18, 32]} rotation={[Math.PI / 2, 0, 0]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} />
      </mesh>
      {/* A1 Signature Green Center Cap */}
      <mesh position={[0, 0, 0.15]}>
        <cylinderGeometry args={[0.22, 0.22, 0.03, 24]} rotation={[Math.PI / 2, 0, 0]} />
        <meshStandardMaterial color="#1B6C31" metalness={0.7} roughness={0.2} />
      </mesh>
      {/* Left Spoke */}
      <mesh position={[-0.72, 0, 0.04]} rotation={[0, 0, 0]}>
        <boxGeometry args={[0.62, 0.14, 0.08]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
      </mesh>
      {/* Right Spoke */}
      <mesh position={[0.72, 0, 0.04]} rotation={[0, 0, 0]}>
        <boxGeometry args={[0.62, 0.14, 0.08]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
      </mesh>
      {/* Bottom Center Spoke */}
      <mesh position={[0, -0.74, 0.04]}>
        <boxGeometry args={[0.14, 0.62, 0.08]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
      </mesh>
    </group>
  );
}

/**
 * 3. 3D Regulatory Road Speed Sign & Hazard Beacon
 */
function SpeedSignModel() {
  const groupRef = useRef();
  useFrame((_, delta) => {
    if (groupRef.current) groupRef.current.rotation.y += delta * 0.4;
  });

  return (
    <group ref={groupRef}>
      {/* Galvanized Steel Pole */}
      <mesh position={[0, -0.6, 0]}>
        <cylinderGeometry args={[0.07, 0.07, 2.2, 16]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.3} />
      </mesh>
      {/* Circular Regulatory Sign Back Plate */}
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[1.1, 1.1, 0.04, 36]} rotation={[Math.PI / 2, 0, 0]} />
        <meshStandardMaterial color="#ffffff" roughness={0.25} />
      </mesh>
      {/* Red Circular Border Ring */}
      <mesh position={[0, 0.5, 0.024]}>
        <ringGeometry args={[0.88, 1.05, 36]} />
        <meshStandardMaterial color="#dc2626" roughness={0.3} />
      </mesh>
      {/* Amber Hazard Flasher on Top */}
      <mesh position={[0, 1.7, 0]}>
        <cylinderGeometry args={[0.16, 0.16, 0.22, 16]} />
        <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={1.8} />
      </mesh>
    </group>
  );
}

/**
 * 4. 3D Gold Pass Trophy & P-Plate Crest
 */
function PassTrophyModel() {
  const trophyRef = useRef();
  useFrame((_, delta) => {
    if (trophyRef.current) trophyRef.current.rotation.y += delta * 0.5;
  });

  return (
    <group ref={trophyRef}>
      {/* Outer Golden Laurel Shield */}
      <mesh castShadow>
        <boxGeometry args={[1.9, 2.3, 0.16]} />
        <meshPhysicalMaterial
          color="#ffffff"
          metalness={0.92}
          roughness={0.14}
          clearcoat={1.0}
        />
      </mesh>
      {/* Inner White Plate Body */}
      <mesh position={[0, 0, 0.09]}>
        <boxGeometry args={[1.65, 2.05, 0.04]} />
        <meshStandardMaterial color="#ffffff" roughness={0.3} />
      </mesh>
      {/* Official SA Red P-Plate Letter Symbol */}
      <mesh position={[-0.1, 0.22, 0.13]}>
        <boxGeometry args={[0.26, 1.05, 0.04]} />
        <meshStandardMaterial color="#dc2626" roughness={0.2} />
      </mesh>
      <mesh position={[0.18, 0.48, 0.13]}>
        <boxGeometry args={[0.55, 0.52, 0.04]} />
        <meshStandardMaterial color="#dc2626" roughness={0.2} />
      </mesh>
    </group>
  );
}

/**
 * JourneyObjects3D Main Container
 */
export default function JourneyObjects3D({ activeStep = 0, className = '' }) {
  const { isSupported, dpr, isMobile } = use3DPerformance();

  if (!isSupported) return null;

  return (
    <div
      className={`journey-3d-object-wrapper ${className}`}
      style={{
        position: 'relative',
        width: '100%',
        height: isMobile ? '240px' : '290px',
        borderRadius: '20px',
        background: 'radial-gradient(circle at 50% 40%, rgba(27, 108, 49, 0.2) 0%, rgba(7, 23, 43, 0.95) 80%)',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        overflow: 'hidden',
        boxShadow: '0 20px 40px rgba(0, 0, 0, 0.4)',
      }}
    >
      <WebGLErrorBoundary>
        <PerformanceManager>
          <Canvas
            shadows
            camera={{ position: [0, 0.4, 3.8], fov: 45 }}
            dpr={dpr}
            gl={{ antialias: true, alpha: true }}
            style={{ width: '100%', height: '100%', cursor: 'grab' }}
          >
            <Suspense fallback={null}>
              <LightingSystem intensity={1.2} />

              <Float speed={1.8} rotationIntensity={0.2} floatIntensity={0.35}>
                {activeStep === 0 && <SmartKeyModel />}
                {activeStep === 1 && <SteeringWheelModel />}
                {activeStep === 2 && <SpeedSignModel />}
                {activeStep === 3 && <PassTrophyModel />}
              </Float>

              <ContactShadows
                position={[0, -1.2, 0]}
                opacity={0.7}
                scale={6}
                blur={2.0}
                far={3.5}
                color="#020617"
              />

              <OrbitControls enableZoom={false} enablePan={false} maxPolarAngle={Math.PI / 1.9} />
            </Suspense>
          </Canvas>
        </PerformanceManager>
      </WebGLErrorBoundary>

      <div
        style={{
          position: 'absolute',
          bottom: '0.75rem',
          left: '50%',
          transform: 'translateX(-50%)',
          fontSize: '0.72rem',
          color: '#94a3b8',
          background: 'rgba(10, 25, 45, 0.8)',
          padding: '0.2rem 0.65rem',
          borderRadius: '999px',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
        }}
      >
        Interactive 3D Milestone Model · Drag to rotate
      </div>
    </div>
  );
}
