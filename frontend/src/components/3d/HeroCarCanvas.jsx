import React, { useState, Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, ContactShadows, Float } from '@react-three/drei';
import * as THREE from 'three';
import CarModel from './CarModel';
import LightingSystem from './LightingSystem';
import WebGLErrorBoundary from './WebGLFallback';
import PerformanceManager from './PerformanceManager';
import { use3DPerformance } from '../../hooks/use3DPerformance';
import { ShieldCheck, RotateCw, Palette, Lightbulb, Sun, Moon } from 'lucide-react';

/**
 * Camera & Scene Parallax Controller
 */
function InteractiveCameraRig({ isInteracting }) {
  useFrame((state) => {
    if (isInteracting) return;
    // Gentle mouse parallax tilt
    const targetX = state.pointer.x * 0.9;
    const targetY = 2.0 + state.pointer.y * 0.35;
    state.camera.position.x = THREE.MathUtils.lerp(state.camera.position.x, 3.6 + targetX, 0.04);
    state.camera.position.y = THREE.MathUtils.lerp(state.camera.position.y, targetY, 0.04);
    state.camera.lookAt(0, 0.35, 0);
  });
  return null;
}

/**
 * HeroCarCanvas Component
 * Interactive 3D vehicle experience featured in the Hero section.
 * Includes realistic PBR lighting, ground contact shadows, color customizer,
 * headlights toggle, time-of-day ambience, and 360 rotation.
 */
export default function HeroCarCanvas({ className = '', style = {} }) {
  const [carColor, setCarColor] = useState('#ffffff'); // Default Pure White
  const [autoRotate, setAutoRotate] = useState(true);
  const [headlightsOn, setHeadlightsOn] = useState(true);
  const [themeMode, setThemeMode] = useState('night'); // 'studio' | 'night'
  const [isInteracting, setIsInteracting] = useState(false);
  const { isSupported, dpr, isMobile } = use3DPerformance();

  const colorOptions = [
    { name: 'Pure White', hex: '#ffffff' },
    { name: 'A1 Forest Green', hex: '#1B6C31' },
    { name: 'Midnight Navy', hex: '#0D2645' },
    { name: 'Platinum Silver', hex: '#94a3b8' },
  ];

  if (!isSupported) {
    return (
      <div className={`hero-3d-car-container ${className}`} style={{ minHeight: '440px', ...style }}>
        <img
          src="/images/hero-car.jpg"
          alt="A1 Smart Driving Dual-Controlled Vehicle"
          style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '24px' }}
        />
      </div>
    );
  }

  const bgGradient =
    themeMode === 'studio'
      ? 'radial-gradient(circle at 50% 30%, rgba(30, 41, 59, 0.8) 0%, rgba(15, 23, 42, 0.98) 75%)'
      : 'radial-gradient(circle at 50% 30%, rgba(27, 108, 49, 0.22) 0%, rgba(7, 23, 43, 0.96) 80%)';

  return (
    <div
      className={`hero-3d-car-container ${className}`}
      style={{
        position: 'relative',
        width: '100%',
        minHeight: isMobile ? '380px' : '460px',
        borderRadius: '24px',
        background: bgGradient,
        border: '1px solid rgba(255, 255, 255, 0.14)',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7), 0 0 35px rgba(27, 108, 49, 0.25)',
        overflow: 'hidden',
        transition: 'background 0.5s ease',
        ...style,
      }}
    >
      <WebGLErrorBoundary>
        <PerformanceManager>
          <Canvas
            shadows
            camera={{ position: [3.6, 2.1, 4.6], fov: 42 }}
            dpr={dpr}
            gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
            style={{ width: '100%', height: '100%', cursor: isInteracting ? 'grabbing' : 'grab' }}
          >
            <Suspense fallback={null}>
              <LightingSystem intensity={themeMode === 'studio' ? 1.4 : 1.1} />

              <Float
                speed={autoRotate ? 1.1 : 0}
                rotationIntensity={autoRotate ? 0.08 : 0}
                floatIntensity={autoRotate ? 0.15 : 0}
                floatingRange={[-0.04, 0.04]}
              >
                <CarModel
                  color={carColor}
                  isRotating={autoRotate}
                  headlightsOn={headlightsOn}
                  position={[0, -0.12, 0]}
                />
              </Float>

              {/* Realistic Soft Contact Shadows on ground */}
              <ContactShadows
                position={[0, -0.42, 0]}
                opacity={0.82}
                scale={10}
                blur={2.0}
                far={4.5}
                color="#010613"
              />

              <InteractiveCameraRig isInteracting={isInteracting} />

              <OrbitControls
                enableZoom={false}
                enablePan={false}
                autoRotate={autoRotate}
                autoRotateSpeed={0.85}
                minPolarAngle={Math.PI / 4.2}
                maxPolarAngle={Math.PI / 2.05} // prevent going below asphalt ground
                onStart={() => {
                  setIsInteracting(true);
                  setAutoRotate(false);
                }}
                onEnd={() => setIsInteracting(false)}
              />
            </Suspense>
          </Canvas>
        </PerformanceManager>
      </WebGLErrorBoundary>

      {/* Floating Header Badges */}
      <div
        style={{
          position: 'absolute',
          top: '1.25rem',
          left: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
          pointerEvents: 'none',
          zIndex: 4,
        }}
      >
        <span className="badge-3d">
          <ShieldCheck size={14} /> 5-Star ANCAP Safety Vehicle
        </span>
        <span
          style={{
            fontSize: '0.75rem',
            color: '#cbd5e1',
            background: 'rgba(10, 25, 45, 0.85)',
            padding: '0.3rem 0.65rem',
            borderRadius: '6px',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            backdropFilter: 'blur(8px)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
          }}
        >
          <RotateCw size={12} /> Drag to inspect 360°
        </span>
      </div>

      {/* Studio / Night & Light Controls */}
      <div
        style={{
          position: 'absolute',
          top: '1.25rem',
          right: '1.25rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          zIndex: 4,
        }}
      >
        {/* Headlight Toggle Button */}
        <button
          type="button"
          onClick={() => setHeadlightsOn((prev) => !prev)}
          title={headlightsOn ? 'Turn Headlights Off' : 'Turn Headlights On'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.3rem',
            background: headlightsOn ? 'rgba(34, 197, 94, 0.25)' : 'rgba(15, 23, 42, 0.75)',
            border: headlightsOn ? '1px solid rgba(34, 197, 94, 0.5)' : '1px solid rgba(255, 255, 255, 0.15)',
            color: headlightsOn ? '#86efac' : '#94a3b8',
            padding: '0.35rem 0.65rem',
            borderRadius: '8px',
            fontSize: '0.75rem',
            fontWeight: 600,
            cursor: 'pointer',
            backdropFilter: 'blur(8px)',
            transition: 'all 0.2s ease',
          }}
        >
          <Lightbulb size={13} />
          <span>{headlightsOn ? 'LED On' : 'LED Off'}</span>
        </button>

        {/* Ambient Mode Toggle */}
        <button
          type="button"
          onClick={() => setThemeMode((prev) => (prev === 'night' ? 'studio' : 'night'))}
          title={themeMode === 'night' ? 'Switch to Studio Mode' : 'Switch to Night Mode'}
          style={{
            background: 'rgba(15, 23, 42, 0.75)',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            color: '#e2e8f0',
            padding: '0.35rem 0.5rem',
            borderRadius: '8px',
            cursor: 'pointer',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          {themeMode === 'night' ? <Sun size={14} /> : <Moon size={14} />}
        </button>
      </div>

      {/* Vehicle Paint Color Switcher Bar */}
      <div
        style={{
          position: 'absolute',
          bottom: '1.25rem',
          right: '1.25rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          background: 'rgba(10, 25, 45, 0.88)',
          padding: '0.4rem 0.75rem',
          borderRadius: '999px',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          backdropFilter: 'blur(10px)',
          boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
          zIndex: 4,
        }}
      >
        <Palette size={14} color="#94a3b8" />
        <span style={{ fontSize: '0.75rem', color: '#cbd5e1', marginRight: '0.2rem', fontWeight: 600 }}>
          Finish:
        </span>
        {colorOptions.map((opt) => (
          <button
            key={opt.hex}
            type="button"
            onClick={() => setCarColor(opt.hex)}
            title={opt.name}
            style={{
              width: '20px',
              height: '20px',
              borderRadius: '50%',
              background: opt.hex,
              border: carColor === opt.hex ? '2px solid #22c55e' : '1px solid rgba(255, 255, 255, 0.4)',
              boxShadow: carColor === opt.hex ? '0 0 8px #22c55e' : 'none',
              cursor: 'pointer',
              transform: carColor === opt.hex ? 'scale(1.25)' : 'scale(1)',
              transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
              padding: 0,
            }}
          />
        ))}
      </div>
    </div>
  );
}
