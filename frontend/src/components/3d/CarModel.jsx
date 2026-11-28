import React, { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Photorealistic Procedural Driving School Sedan Model
 * Crafted with high-precision PBR physical materials:
 * - Multi-layer automotive clearcoat lacquer with realistic specular sheen
 * - Aerodynamic sculpted bonnet, roofline, rear spoiler lip & diffuser
 * - Multi-element projector LED headlights & full-width lightbar taillights
 * - Diamond-cut turbine alloy rims, cross-drilled brake rotors & green calipers
 * - Tinted panoramic glass with interior cockpit silhouette
 * - Illuminated magnetic roof-top A1 driving academy sign
 * - Official South Australian "A1 SMART" licence plate
 */
export default function CarModel({
  color = '#ffffff',
  isRotating = true,
  headlightsOn = true,
  turnAngle = 0,
  ...props
}) {
  const groupRef = useRef();
  const wheelsRef = useRef([]);

  // Spin wheels smoothly to simulate driving motion
  useFrame((_, delta) => {
    if (isRotating) {
      wheelsRef.current.forEach((wheel) => {
        if (wheel) wheel.rotation.x += delta * 3.5;
      });
    }
  });

  // Base metallic paint properties
  const paintMaterial = useMemo(
    () => (
      <meshPhysicalMaterial
        color={color}
        metalness={0.82}
        roughness={0.16}
        clearcoat={1.0}
        clearcoatRoughness={0.06}
        reflectivity={0.95}
      />
    ),
    [color]
  );

  return (
    <group ref={groupRef} {...props} dispose={null}>
      {/* ========================================================
          1. MAIN CHASSIS & SCULPTED BODY SHELL
      ======================================================== */}
      {/* Lower chassis / underbody tray */}
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.92, 0.3, 4.3]} />
        {paintMaterial}
      </mesh>

      {/* Main waistline & side doors */}
      <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.9, 0.38, 4.15]} />
        {paintMaterial}
      </mesh>

      {/* Sculpted Hood / Bonnet with aerodynamic downslope */}
      <mesh position={[0, 0.56, 1.45]} rotation={[-0.08, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.84, 0.24, 1.35]} />
        {paintMaterial}
      </mesh>

      {/* Bonnet crease lines (Sporty accent ridges) */}
      <mesh position={[-0.45, 0.69, 1.45]} rotation={[-0.08, 0, 0.05]} castShadow>
        <boxGeometry args={[0.06, 0.04, 1.25]} />
        <meshStandardMaterial color="#0b1329" roughness={0.3} metalness={0.8} />
      </mesh>
      <mesh position={[0.45, 0.69, 1.45]} rotation={[-0.08, 0, -0.05]} castShadow>
        <boxGeometry args={[0.06, 0.04, 1.25]} />
        <meshStandardMaterial color="#0b1329" roughness={0.3} metalness={0.8} />
      </mesh>

      {/* Rear Trunk Deck & Integrated Spoiler Lip */}
      <mesh position={[0, 0.6, -1.65]} rotation={[0.04, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.82, 0.24, 0.95]} />
        {paintMaterial}
      </mesh>
      <mesh position={[0, 0.73, -2.06]} castShadow>
        <boxGeometry args={[1.76, 0.04, 0.12]} />
        <meshStandardMaterial color="#0f172a" roughness={0.2} metalness={0.9} />
      </mesh>

      {/* ========================================================
          2. CABIN GREENHOUSE, ROOF & PILLARS
      ======================================================== */}
      {/* Roof Panel */}
      <mesh position={[0, 1.08, -0.15]} castShadow receiveShadow>
        <boxGeometry args={[1.56, 0.1, 2.05]} />
        {paintMaterial}
      </mesh>

      {/* A-Pillars (Front windshield frame) */}
      <mesh position={[-0.74, 0.88, 0.72]} rotation={[0.48, 0, -0.12]}>
        <boxGeometry args={[0.08, 0.56, 0.08]} />
        {paintMaterial}
      </mesh>
      <mesh position={[0.74, 0.88, 0.72]} rotation={[0.48, 0, 0.12]}>
        <boxGeometry args={[0.08, 0.56, 0.08]} />
        {paintMaterial}
      </mesh>

      {/* B-Pillars (Center blacked-out structural pillars) */}
      <mesh position={[-0.78, 0.88, -0.18]}>
        <boxGeometry args={[0.06, 0.44, 0.12]} />
        <meshStandardMaterial color="#020617" roughness={0.2} metalness={0.9} />
      </mesh>
      <mesh position={[0.78, 0.88, -0.18]}>
        <boxGeometry args={[0.06, 0.44, 0.12]} />
        <meshStandardMaterial color="#020617" roughness={0.2} metalness={0.9} />
      </mesh>

      {/* C-Pillars (Rear sloped pillars) */}
      <mesh position={[-0.75, 0.88, -1.02]} rotation={[-0.42, 0, -0.1]}>
        <boxGeometry args={[0.1, 0.54, 0.1]} />
        {paintMaterial}
      </mesh>
      <mesh position={[0.75, 0.88, -1.02]} rotation={[-0.42, 0, 0.1]}>
        <boxGeometry args={[0.1, 0.54, 0.1]} />
        {paintMaterial}
      </mesh>

      {/* ========================================================
          3. TINTED PANORAMIC GLASS & INTERIOR COCKPIT
      ======================================================== */}
      {/* Front Windshield with realistic curved glass transmission */}
      <mesh position={[0, 0.88, 0.75]} rotation={[0.48, 0, 0]}>
        <boxGeometry args={[1.5, 0.58, 0.05]} />
        <meshPhysicalMaterial
          color="#0f172a"
          roughness={0.02}
          metalness={0.1}
          transmission={0.75}
          ior={1.52}
          thickness={0.6}
          transparent
          opacity={0.92}
        />
      </mesh>

      {/* Rear Windshield */}
      <mesh position={[0, 0.88, -1.05]} rotation={[-0.44, 0, 0]}>
        <boxGeometry args={[1.48, 0.56, 0.05]} />
        <meshPhysicalMaterial
          color="#090d16"
          roughness={0.02}
          metalness={0.1}
          transmission={0.6}
          ior={1.52}
          transparent
          opacity={0.92}
        />
      </mesh>

      {/* Left Side Windows */}
      <mesh position={[-0.78, 0.88, -0.16]}>
        <boxGeometry args={[0.04, 0.42, 1.84]} />
        <meshPhysicalMaterial
          color="#090d16"
          roughness={0.02}
          transmission={0.55}
          transparent
          opacity={0.88}
        />
      </mesh>

      {/* Right Side Windows */}
      <mesh position={[0.78, 0.88, -0.16]}>
        <boxGeometry args={[0.04, 0.42, 1.84]} />
        <meshPhysicalMaterial
          color="#090d16"
          roughness={0.02}
          transmission={0.55}
          transparent
          opacity={0.88}
        />
      </mesh>

      {/* Interior Dashboard & Steering Wheel Silhouette (Visible through windshield) */}
      <mesh position={[0, 0.68, 0.45]}>
        <boxGeometry args={[1.52, 0.22, 0.55]} />
        <meshStandardMaterial color="#0f172a" roughness={0.8} />
      </mesh>
      {/* Australian RHD Steering Wheel Silhouette (Right side) */}
      <mesh position={[0.42, 0.78, 0.35]} rotation={[0.4, 0, 0]}>
        <torusGeometry args={[0.16, 0.024, 12, 24]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} />
      </mesh>

      {/* ========================================================
          4. ILLUMINATED ROOFTOP DRIVING SCHOOL SIGN
      ======================================================== */}
      <group position={[0, 1.25, -0.15]}>
        {/* Aerodynamic Mounting Footings with Rubber Padding */}
        <mesh position={[-0.42, -0.06, 0]}>
          <boxGeometry args={[0.18, 0.04, 0.22]} />
          <meshStandardMaterial color="#020617" roughness={0.5} />
        </mesh>
        <mesh position={[0.42, -0.06, 0]}>
          <boxGeometry args={[0.18, 0.04, 0.22]} />
          <meshStandardMaterial color="#020617" roughness={0.5} />
        </mesh>

        {/* Aerodynamic Shell Housing */}
        <mesh castShadow>
          <boxGeometry args={[1.15, 0.24, 0.38]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive="#ffffff"
            emissiveIntensity={0.3}
            roughness={0.2}
          />
        </mesh>

        {/* Front Brand Graphic Strip (Forest Green & White) */}
        <mesh position={[0, 0, 0.192]}>
          <planeGeometry args={[0.98, 0.16]} />
          <meshBasicMaterial color="#1B6C31" />
        </mesh>

        {/* Amber Safety Flashers (Top Edges) */}
        <mesh position={[-0.52, 0.09, 0]}>
          <sphereGeometry args={[0.035, 12, 12]} />
          <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={1.8} />
        </mesh>
        <mesh position={[0.52, 0.09, 0]}>
          <sphereGeometry args={[0.035, 12, 12]} />
          <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={1.8} />
        </mesh>
      </group>

      {/* ========================================================
          5. FRONT FASCIA, GRILLE & PROJECTOR LED HEADLIGHTS
      ======================================================== */}
      {/* Front Bumper with Lower Air Dam */}
      <mesh position={[0, 0.36, 2.12]} castShadow receiveShadow>
        <boxGeometry args={[1.86, 0.28, 0.18]} />
        <meshStandardMaterial color="#020617" roughness={0.6} metalness={0.4} />
      </mesh>

      {/* Sporty Honeycomb Grille Center */}
      <mesh position={[0, 0.44, 2.19]}>
        <boxGeometry args={[1.18, 0.16, 0.04]} />
        <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.8} />
      </mesh>
      {/* Chrome Surround Trim */}
      <mesh position={[0, 0.44, 2.195]}>
        <boxGeometry args={[1.22, 0.18, 0.02]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.95} roughness={0.08} />
      </mesh>

      {/* Left Projector Headlight Unit */}
      <group position={[-0.68, 0.52, 2.14]}>
        {/* Dark Housing Case */}
        <mesh>
          <boxGeometry args={[0.38, 0.16, 0.08]} />
          <meshStandardMaterial color="#020617" roughness={0.3} />
        </mesh>
        {/* Projector Lens with Emission */}
        <mesh position={[0.02, 0, 0.04]}>
          <sphereGeometry args={[0.055, 16, 16]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive="#e0f2fe"
            emissiveIntensity={headlightsOn ? 2.5 : 0.2}
          />
        </mesh>
        {headlightsOn && (
          <spotLight
            position={[0, 0, 0.2]}
            target-position={[-0.68, 0, 10]}
            color="#f0f9ff"
            intensity={2.2}
            angle={0.5}
            penumbra={0.7}
            distance={15}
          />
        )}
      </group>

      {/* Right Projector Headlight Unit */}
      <group position={[0.68, 0.52, 2.14]}>
        <mesh>
          <boxGeometry args={[0.38, 0.16, 0.08]} />
          <meshStandardMaterial color="#020617" roughness={0.3} />
        </mesh>
        <mesh position={[-0.02, 0, 0.04]}>
          <sphereGeometry args={[0.055, 16, 16]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive="#e0f2fe"
            emissiveIntensity={headlightsOn ? 2.5 : 0.2}
          />
        </mesh>
        {headlightsOn && (
          <spotLight
            position={[0, 0, 0.2]}
            target-position={[0.68, 0, 10]}
            color="#f0f9ff"
            intensity={2.2}
            angle={0.5}
            penumbra={0.7}
            distance={15}
          />
        )}
      </group>

      {/* Front Daytime Running Light Strip (DRL) */}
      <mesh position={[0, 0.59, 2.15]}>
        <boxGeometry args={[1.68, 0.024, 0.04]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#e0f2fe"
          emissiveIntensity={headlightsOn ? 1.6 : 0.1}
        />
      </mesh>

      {/* ========================================================
          6. REAR FASCIA, DIFFUSER & LED LIGHTBAR TAILLIGHTS
      ======================================================== */}
      {/* Full-Width Rear LED Lightbar */}
      <mesh position={[0, 0.58, -2.12]}>
        <boxGeometry args={[1.72, 0.09, 0.05]} />
        <meshStandardMaterial
          color="#dc2626"
          emissive="#ef4444"
          emissiveIntensity={1.8}
          roughness={0.15}
        />
      </mesh>

      {/* Rear Lower Aerodynamic Diffuser */}
      <mesh position={[0, 0.28, -2.12]}>
        <boxGeometry args={[1.5, 0.22, 0.12]} />
        <meshStandardMaterial color="#090d16" roughness={0.7} />
      </mesh>
      {/* Diffuser vertical fins */}
      {[-0.45, -0.15, 0.15, 0.45].map((pos, idx) => (
        <mesh key={idx} position={[pos, 0.25, -2.16]}>
          <boxGeometry args={[0.03, 0.14, 0.1]} />
          <meshStandardMaterial color="#020617" roughness={0.4} />
        </mesh>
      ))}

      {/* Dual Polished Chrome Exhaust Tips */}
      <mesh position={[-0.58, 0.24, -2.18]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.055, 0.055, 0.14, 16]} />
        <meshStandardMaterial color="#f1f5f9" metalness={0.95} roughness={0.1} />
      </mesh>
      <mesh position={[0.58, 0.24, -2.18]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.055, 0.055, 0.14, 16]} />
        <meshStandardMaterial color="#f1f5f9" metalness={0.95} roughness={0.1} />
      </mesh>

      {/* ========================================================
          7. SOUTH AUSTRALIA CUSTOM LICENCE PLATES
      ======================================================== */}
      {/* Front Plate: "A1 SMART" */}
      <mesh position={[0, 0.32, 2.22]}>
        <boxGeometry args={[0.56, 0.14, 0.02]} />
        <meshStandardMaterial color="#ffffff" roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.32, 2.232]}>
        <planeGeometry args={[0.52, 0.11]} />
        <meshBasicMaterial color="#1B6C31" />
      </mesh>

      {/* Rear Plate */}
      <mesh position={[0, 0.42, -2.16]}>
        <boxGeometry args={[0.56, 0.14, 0.02]} />
        <meshStandardMaterial color="#ffffff" roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.42, -2.172]}>
        <planeGeometry args={[0.52, 0.11]} />
        <meshBasicMaterial color="#1B6C31" />
      </mesh>

      {/* ========================================================
          8. AERODYNAMIC SIDE MIRRORS
      ======================================================== */}
      {/* Left Mirror */}
      <group position={[-1.02, 0.82, 0.65]}>
        <mesh castShadow>
          <boxGeometry args={[0.22, 0.12, 0.16]} />
          {paintMaterial}
        </mesh>
        {/* Mirror Reflective Face */}
        <mesh position={[0.02, 0, -0.075]}>
          <planeGeometry args={[0.18, 0.09]} />
          <meshStandardMaterial color="#f8fafc" metalness={0.98} roughness={0.02} />
        </mesh>
      </group>

      {/* Right Mirror */}
      <group position={[1.02, 0.82, 0.65]}>
        <mesh castShadow>
          <boxGeometry args={[0.22, 0.12, 0.16]} />
          {paintMaterial}
        </mesh>
        <mesh position={[-0.02, 0, -0.075]}>
          <planeGeometry args={[0.18, 0.09]} />
          <meshStandardMaterial color="#f8fafc" metalness={0.98} roughness={0.02} />
        </mesh>
      </group>

      {/* ========================================================
          9. DIAMOND-CUT TURBINE ALLOY WHEELS & PERFORMANCE BRAKES
      ======================================================== */}
      {[
        [-0.98, 0.32, 1.32, 0],   // Front Left
        [0.98, 0.32, 1.32, 1],    // Front Right
        [-0.98, 0.32, -1.32, 2],  // Rear Left
        [0.98, 0.32, -1.32, 3],   // Rear Right
      ].map(([x, y, z, index]) => (
        <group
          key={index}
          position={[x, y, z]}
          rotation={[0, x > 0 ? 0 : Math.PI, 0]}
          ref={(el) => (wheelsRef.current[index] = el)}
        >
          {/* High-Performance Rubber Tire with Tread Profile */}
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.34, 0.34, 0.26, 32]} />
            <meshStandardMaterial color="#0f172a" roughness={0.88} />
          </mesh>

          {/* Cross-Drilled Ventilated Brake Rotor Disc */}
          <mesh rotation={[0, 0, Math.PI / 2]} position={[0.01, 0, 0]}>
            <cylinderGeometry args={[0.22, 0.22, 0.03, 24]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.25} />
          </mesh>

          {/* A1 Signature Green Brake Caliper */}
          <mesh position={[0.02, 0.12, 0.08]}>
            <boxGeometry args={[0.06, 0.12, 0.14]} />
            <meshStandardMaterial color="#22c55e" roughness={0.3} metalness={0.6} />
          </mesh>

          {/* Diamond-Cut Outer Rim Barrel */}
          <mesh rotation={[0, 0, Math.PI / 2]} position={[0.03, 0, 0]}>
            <cylinderGeometry args={[0.26, 0.26, 0.25, 24]} />
            <meshStandardMaterial color="#0f172a" metalness={0.9} roughness={0.2} />
          </mesh>

          {/* 5-Spoke Dual-Tone Turbine Spokes */}
          {[0, 1, 2, 3, 4].map((spokeIdx) => {
            const angle = (spokeIdx * (Math.PI * 2)) / 5;
            return (
              <mesh
                key={spokeIdx}
                rotation={[angle, 0, 0]}
                position={[0.13, 0, 0]}
              >
                <boxGeometry args={[0.02, 0.22, 0.04]} />
                <meshStandardMaterial color="#f8fafc" metalness={0.96} roughness={0.08} />
              </mesh>
            );
          })}

          {/* Central Hub Cap with A1 Green Accent */}
          <mesh rotation={[0, 0, Math.PI / 2]} position={[0.14, 0, 0]}>
            <cylinderGeometry args={[0.065, 0.065, 0.02, 16]} />
            <meshStandardMaterial color="#1B6C31" metalness={0.6} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
