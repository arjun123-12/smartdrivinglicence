import React, { useRef, useState, Suspense, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useTexture, Float, Text } from '@react-three/drei';
import * as THREE from 'three';
import LightingSystem from './LightingSystem';
import PerformanceManager from './PerformanceManager';
import WebGLErrorBoundary from './WebGLFallback';
import { use3DPerformance } from '../../hooks/use3DPerformance';
import { ChevronLeft, ChevronRight, Award, MapPin, CheckCircle } from 'lucide-react';

/**
 * Single Curved Gallery Card
 */
function GalleryCard({ item, index, total, activeIndex, onSelect }) {
  const meshRef = useRef();
  const isActive = index === activeIndex;

  // Calculate cylindrical position
  const angleStep = 0.52; // radians between cards
  const angle = (index - activeIndex) * angleStep;
  const radius = 3.8;

  const targetX = Math.sin(angle) * radius;
  const targetZ = Math.cos(angle) * radius - radius + (isActive ? 0.35 : -0.2);
  const targetRotY = angle;

  useFrame(() => {
    if (!meshRef.current) return;
    meshRef.current.position.x = THREE.MathUtils.lerp(meshRef.current.position.x, targetX, 0.1);
    meshRef.current.position.z = THREE.MathUtils.lerp(meshRef.current.position.z, targetZ, 0.1);
    meshRef.current.position.y = THREE.MathUtils.lerp(meshRef.current.position.y, isActive ? 0.1 : 0, 0.1);
    meshRef.current.rotation.y = THREE.MathUtils.lerp(meshRef.current.rotation.y, targetRotY, 0.1);
  });

  return (
    <group
      ref={meshRef}
      position={[targetX, 0, targetZ]}
      rotation={[0, targetRotY, 0]}
      onClick={() => onSelect(index)}
    >
      {/* 3D Card Frame */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[1.5, 2.1, 0.08]} />
        <meshPhysicalMaterial
          color={isActive ? '#1B6C31' : '#07172b'}
          metalness={0.7}
          roughness={0.2}
          clearcoat={isActive ? 1.0 : 0.4}
        />
      </mesh>

      {/* Front Face Photo Backing */}
      <mesh position={[0, 0.15, 0.045]}>
        <planeGeometry args={[1.38, 1.4]} />
        <meshStandardMaterial color="#0f172a" roughness={0.5} />
      </mesh>

      {/* Accent P-Plate Badge on Card */}
      <mesh position={[0, -0.75, 0.05]}>
        <planeGeometry args={[1.3, 0.35]} />
        <meshStandardMaterial color="#0D2645" />
      </mesh>

      {/* P-Plate Red Mini Tag */}
      <mesh position={[-0.45, -0.75, 0.06]}>
        <boxGeometry args={[0.2, 0.22, 0.02]} />
        <meshStandardMaterial color="#dc2626" />
      </mesh>
    </group>
  );
}

/**
 * Curved Cylinder Scene
 */
function CurvedScene({ items, activeIndex, onSelect }) {
  return (
    <group position={[0, 0, -0.2]}>
      {items.map((item, idx) => (
        <GalleryCard
          key={item.id || idx}
          item={item}
          index={idx}
          total={items.length}
          activeIndex={activeIndex}
          onSelect={onSelect}
        />
      ))}
    </group>
  );
}

/**
 * CurvedGallery3D Component
 */
export default function CurvedGallery3D({ items = [], className = '' }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const { isSupported, dpr, isMobile } = use3DPerformance();

  const handlePrev = () => {
    setActiveIndex((prev) => (prev > 0 ? prev - 1 : items.length - 1));
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev < items.length - 1 ? prev + 1 : 0));
  };

  const activeLearner = items[activeIndex] || items[0] || {};

  return (
    <div
      className={`curved-gallery-3d-container ${className}`}
      style={{
        position: 'relative',
        width: '100%',
        minHeight: isMobile ? '460px' : '520px',
        borderRadius: '24px',
        background: 'linear-gradient(180deg, #07172b 0%, #0a223f 50%, #07172b 100%)',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        boxShadow: '0 25px 60px rgba(0, 0, 0, 0.7)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* 3D WebGL Canvas Area */}
      <div style={{ flex: 1, minHeight: '320px', position: 'relative' }}>
        <WebGLErrorBoundary>
          <PerformanceManager>
            <Canvas
              shadows
              camera={{ position: [0, 0.3, 3.4], fov: 50 }}
              dpr={dpr}
              gl={{ antialias: true, alpha: true }}
              style={{ width: '100%', height: '100%' }}
            >
              <Suspense fallback={null}>
                <LightingSystem intensity={1.3} />
                <CurvedScene items={items} activeIndex={activeIndex} onSelect={setActiveIndex} />
              </Suspense>
            </Canvas>
          </PerformanceManager>
        </WebGLErrorBoundary>

        {/* Navigation Arrows */}
        <button
          type="button"
          onClick={handlePrev}
          aria-label="Previous learner"
          style={{
            position: 'absolute',
            left: '1.25rem',
            top: '50%',
            transform: 'translateY(-50%)',
            width: '42px',
            height: '42px',
            borderRadius: '50%',
            background: 'rgba(13, 38, 69, 0.85)',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            backdropFilter: 'blur(10px)',
            transition: 'all 0.2s ease',
            zIndex: 10,
          }}
        >
          <ChevronLeft size={22} />
        </button>

        <button
          type="button"
          onClick={handleNext}
          aria-label="Next learner"
          style={{
            position: 'absolute',
            right: '1.25rem',
            top: '50%',
            transform: 'translateY(-50%)',
            width: '42px',
            height: '42px',
            borderRadius: '50%',
            background: 'rgba(13, 38, 69, 0.85)',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            backdropFilter: 'blur(10px)',
            transition: 'all 0.2s ease',
            zIndex: 10,
          }}
        >
          <ChevronRight size={22} />
        </button>
      </div>

      {/* Selected Learner Details Card at Bottom */}
      {activeLearner && (
        <div
          style={{
            background: 'rgba(7, 23, 43, 0.95)',
            borderTop: '1px solid rgba(255, 255, 255, 0.1)',
            padding: '1.25rem 1.75rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            {activeLearner.image && (
              <img
                src={activeLearner.image}
                alt={activeLearner.name}
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  objectFit: 'cover',
                  border: '2px solid #22c55e',
                  boxShadow: '0 0 12px rgba(34, 197, 94, 0.4)',
                }}
              />
            )}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <strong style={{ color: '#ffffff', fontSize: '1.15rem' }}>{activeLearner.name}</strong>
                <span className="badge-3d" style={{ fontSize: '0.72rem', padding: '0.15rem 0.5rem' }}>
                  <CheckCircle size={12} /> Passed 1st Attempt
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#94a3b8', fontSize: '0.8rem', marginTop: '0.2rem' }}>
                <MapPin size={12} color="#22c55e" />
                <span>{activeLearner.suburb || 'Greater Adelaide'}</span>
              </div>
            </div>
          </div>

          <p
            style={{
              color: '#cbd5e1',
              fontSize: '0.85rem',
              maxWidth: '480px',
              margin: 0,
              fontStyle: 'italic',
              lineHeight: 1.5,
            }}
          >
            &ldquo;{activeLearner.feedback}&rdquo;
          </p>
        </div>
      )}
    </div>
  );
}
