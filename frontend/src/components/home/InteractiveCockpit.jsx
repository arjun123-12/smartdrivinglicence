import React, { useState, useRef, useEffect } from 'react';
import SectionHeading from '../typography/SectionHeading';
import MagneticButton from '../effects/MagneticButton';
import TiltCard from '../effects/TiltCard';
import {
  Compass,
  ShieldCheck,
  Gauge,
  ArrowRight,
  Eye,
  AlertTriangle,
  Radio,
  Sliders,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import '../../styles/home-sections.css';

/**
 * InteractiveCockpit Component
 * Right-Hand-Drive (RHD) cockpit simulator highlighting South Australian dual-controlled
 * vehicle features and VORT safety criteria.
 */
export default function InteractiveCockpit() {
  const [speed, setSpeed] = useState(50);
  const [gear, setGear] = useState('D');
  const [leftIndicator, setLeftIndicator] = useState(false);
  const [rightIndicator, setRightIndicator] = useState(false);
  const [isDualBraking, setIsDualBraking] = useState(false);
  const [activeHotspot, setActiveHotspot] = useState('dualbrake');
  const [wheelAngle, setWheelAngle] = useState(0);

  // Dual Brake Demonstration: Instant safe override to 0 km/h
  const triggerDualBrake = () => {
    setIsDualBraking(true);
    let current = speed;
    const interval = setInterval(() => {
      current = Math.max(0, current - 8);
      setSpeed(current);
      if (current <= 0) {
        clearInterval(interval);
        setTimeout(() => setIsDualBraking(false), 1600);
      }
    }, 40);
  };

  const handleIndicator = (side) => {
    if (side === 'left') {
      setLeftIndicator((prev) => !prev);
      setRightIndicator(false);
    } else {
      setRightIndicator((prev) => !prev);
      setLeftIndicator(false);
    }
  };

  const hotspots = [
    {
      id: 'dualbrake',
      title: 'Instructor Dual-Control Brake',
      icon: ShieldCheck,
      short: 'Passenger Footwell Safety',
      desc: 'Accredited dual mechanical brake installed on the examiner/instructor side. Provides immediate intervention if an unexpected road hazard emerges, giving you 100% confidence.',
    },
    {
      id: 'speedcontrol',
      title: 'South Australia Speed Law Compliance',
      icon: Gauge,
      short: 'VORT Marking Item 3',
      desc: 'The official VORT exam requires strict adherence to posted limits: 25 km/h past emergency vehicles & active school zones, 50 km/h in urban streets, and smooth progressive acceleration.',
    },
    {
      id: 'blindspots',
      title: 'Dual Panoramic Auxiliary Mirrors',
      icon: Eye,
      short: 'Observation & Hazard Scan',
      desc: 'Mounted on both sides so your instructor maintains continuous 360-degree situational awareness. We train you in instinctive mirror-signal-manoeuvre routines.',
    },
    {
      id: 'steering',
      title: 'Hand-over-Hand Smooth Steering',
      icon: Compass,
      short: 'System of Vehicle Control',
      desc: 'Modern dual-control power steering calibrated for effortless 3-point turns, reverse parallel parking, and steady positioning on multi-lane Adelaide roundabouts.',
    },
  ];

  const activeInfo = hotspots.find((h) => h.id === activeHotspot) || hotspots[0];

  return (
    <section id="cockpit-section" className="section" style={{ background: '#07172b', position: 'relative', overflow: 'hidden' }}>
      {/* Background Ambient Radial Glow */}
      <div
        style={{
          position: 'absolute',
          top: '-10%',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '800px',
          height: '400px',
          background: 'radial-gradient(circle, rgba(27, 108, 49, 0.28) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      <div className="container">
        {/* Section Header */}
        <SectionHeading
          eyebrow="Inside the Training Car"
          eyebrowIcon={Compass}
          liveDot={true}
          title="Interactive Right-Hand-Drive Cockpit Experience"
          highlightWord="Cockpit Experience"
          subtitle="Explore the exact South Australian dual-controlled vehicle environment you'll train and test in. Inspect the safety controls, speedometer monitoring, and dual-brake override."
          theme="dark"
          size="lg"
        />

        {/* Cockpit Experience Console Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: '2rem',
            alignItems: 'center',
            marginTop: '2rem',
          }}
        >
          {/* Left: Interactive RHD Instrument Cluster & Steering Display */}
          <TiltCard maxTilt={6} scale={1.01}>
            <div
              style={{
                background: 'linear-gradient(145deg, #0d2645 0%, #061528 100%)',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                borderRadius: '24px',
                padding: '2rem 1.75rem',
                boxShadow: '0 25px 60px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.15)',
                position: 'relative',
              }}
            >
              {/* Header Status Bar */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                  paddingBottom: '1rem',
                  marginBottom: '1.5rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span className="sd-eyebrow-live-dot" />
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#86efac', letterSpacing: '0.05em' }}>
                    ADELAIDE TEST VEHICLE · DUAL CONTROL ACTIVE
                  </span>
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>RHD AUTOMATIC</div>
              </div>

              {/* Digital Speedometer Gauge Display */}
              <div
                style={{
                  background: 'radial-gradient(circle at 50% 50%, rgba(27, 108, 49, 0.25) 0%, rgba(2, 6, 23, 0.95) 75%)',
                  border: '1px solid rgba(34, 197, 94, 0.3)',
                  borderRadius: '20px',
                  padding: '1.75rem 1rem',
                  textAlign: 'center',
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                {/* Blinker Indicator Arrows */}
                <div
                  style={{
                    position: 'absolute',
                    top: '1rem',
                    left: '1.5rem',
                    color: leftIndicator ? '#22c55e' : 'rgba(255, 255, 255, 0.15)',
                    fontSize: '1.4rem',
                    fontWeight: 900,
                    animation: leftIndicator ? 'sd-dot-pulse 0.7s infinite' : 'none',
                  }}
                >
                  ◀
                </div>
                <div
                  style={{
                    position: 'absolute',
                    top: '1rem',
                    right: '1.5rem',
                    color: rightIndicator ? '#22c55e' : 'rgba(255, 255, 255, 0.15)',
                    fontSize: '1.4rem',
                    fontWeight: 900,
                    animation: rightIndicator ? 'sd-dot-pulse 0.7s infinite' : 'none',
                  }}
                >
                  ▶
                </div>

                {/* Big Speed Digital Readout */}
                <div style={{ fontSize: 'clamp(3rem, 5vw, 4.25rem)', fontWeight: 900, color: '#ffffff', lineHeight: 1 }}>
                  {speed}
                  <span style={{ fontSize: '1rem', color: '#22c55e', marginLeft: '0.35rem', fontWeight: 700 }}>
                    KM/H
                  </span>
                </div>

                {/* Speed Alert Badge */}
                <div style={{ marginTop: '0.5rem' }}>
                  {speed <= 25 ? (
                    <span style={{ fontSize: '0.75rem', color: '#facc15', background: 'rgba(234, 179, 8, 0.15)', padding: '0.2rem 0.6rem', borderRadius: '6px' }}>
                      ⚡ School / Emergency Zone Compliant (25 km/h)
                    </span>
                  ) : speed <= 50 ? (
                    <span style={{ fontSize: '0.75rem', color: '#86efac', background: 'rgba(34, 197, 94, 0.15)', padding: '0.2rem 0.6rem', borderRadius: '6px' }}>
                      ✓ Standard Adelaide Urban Limit (50 km/h)
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.75rem', color: '#93c5fd', background: 'rgba(59, 130, 246, 0.15)', padding: '0.2rem 0.6rem', borderRadius: '6px' }}>
                      Arterial / Expressway Corridor
                    </span>
                  )}
                </div>

                {/* Dual Brake Alert Banner */}
                {isDualBraking && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'rgba(220, 38, 38, 0.92)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff',
                      animation: 'fadeIn 0.2s ease',
                      zIndex: 10,
                    }}
                  >
                    <AlertTriangle size={32} />
                    <strong style={{ fontSize: '1.1rem', marginTop: '0.25rem' }}>INSTRUCTOR DUAL BRAKE ENGAGED</strong>
                    <span style={{ fontSize: '0.8rem', opacity: 0.9 }}>Vehicle safely brought to a complete stop</span>
                  </div>
                )}
              </div>

              {/* Cockpit Interactive Controls */}
              <div style={{ marginTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Speed Limit Presets */}
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.4rem', fontWeight: 600 }}>
                    TEST SA SPEED LIMITS:
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {[25, 40, 50, 60, 80].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSpeed(s)}
                        style={{
                          flex: 1,
                          minWidth: '55px',
                          padding: '0.45rem 0.25rem',
                          background: speed === s ? 'rgba(34, 197, 94, 0.25)' : 'rgba(255, 255, 255, 0.05)',
                          border: speed === s ? '1px solid #22c55e' : '1px solid rgba(255, 255, 255, 0.12)',
                          color: speed === s ? '#86efac' : '#e2e8f0',
                          borderRadius: '8px',
                          fontSize: '0.82rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                        }}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Stalk & Dual Brake Action Row */}
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <button
                    type="button"
                    onClick={() => handleIndicator('left')}
                    style={{
                      flex: 1,
                      padding: '0.6rem 0.5rem',
                      background: leftIndicator ? 'rgba(34, 197, 94, 0.3)' : 'rgba(255, 255, 255, 0.06)',
                      border: leftIndicator ? '1px solid #22c55e' : '1px solid rgba(255, 255, 255, 0.12)',
                      color: '#ffffff',
                      borderRadius: '10px',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    ◀ Left Signal
                  </button>

                  <button
                    type="button"
                    onClick={() => handleIndicator('right')}
                    style={{
                      flex: 1,
                      padding: '0.6rem 0.5rem',
                      background: rightIndicator ? 'rgba(34, 197, 94, 0.3)' : 'rgba(255, 255, 255, 0.06)',
                      border: rightIndicator ? '1px solid #22c55e' : '1px solid rgba(255, 255, 255, 0.12)',
                      color: '#ffffff',
                      borderRadius: '10px',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Right Signal ▶
                  </button>
                </div>

                {/* Dual Brake Demonstration Button */}
                <button
                  type="button"
                  onClick={triggerDualBrake}
                  style={{
                    width: '100%',
                    padding: '0.85rem 1rem',
                    background: 'linear-gradient(135deg, #dc2626 0%, #991b1b 100%)',
                    border: '1px solid rgba(255, 255, 255, 0.25)',
                    color: '#ffffff',
                    borderRadius: '12px',
                    fontSize: '0.92rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: '0 8px 24px rgba(220, 38, 38, 0.4)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    transition: 'transform 0.15s ease',
                  }}
                  onMouseDown={(e) => (e.currentTarget.style.transform = 'scale(0.98)')}
                  onMouseUp={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                >
                  <ShieldCheck size={18} />
                  <span>Test Instructor Dual-Brake Override</span>
                </button>
              </div>
            </div>
          </TiltCard>

          {/* Right: South Australia VORT Hotspot Detail Cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <h3 style={{ color: '#ffffff', fontSize: '1.45rem', fontWeight: 800, margin: '0 0 0.5rem' }}>
              Why Dual Controls Guarantee First-Time Confidence
            </h3>
            <p style={{ color: '#94a3b8', fontSize: '0.95rem', lineHeight: 1.6, margin: 0 }}>
              Under South Australian law, every driving instructor car on A1 Smart Driving must undergo strict annual Department for Infrastructure and Transport (DIT) inspections. Click below to inspect key vehicle features:
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem', marginTop: '0.5rem' }}>
              {hotspots.map((h) => {
                const IconComponent = h.icon;
                const isSelected = activeHotspot === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setActiveHotspot(h.id)}
                    style={{
                      textAlign: 'left',
                      padding: '1rem',
                      borderRadius: '14px',
                      background: isSelected ? 'rgba(27, 108, 49, 0.35)' : 'rgba(13, 38, 69, 0.6)',
                      border: isSelected ? '1.5px solid #22c55e' : '1px solid rgba(255, 255, 255, 0.1)',
                      boxShadow: isSelected ? '0 0 16px rgba(34, 197, 94, 0.25)' : 'none',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <div style={{ color: isSelected ? '#86efac' : '#94a3b8', marginBottom: '0.35rem' }}>
                      <IconComponent size={20} />
                    </div>
                    <strong style={{ color: '#ffffff', fontSize: '0.88rem', display: 'block' }}>
                      {h.title}
                    </strong>
                    <span style={{ color: '#94a3b8', fontSize: '0.72rem' }}>{h.short}</span>
                  </button>
                );
              })}
            </div>

            {/* Selected Hotspot Detailed Description Box */}
            <div
              style={{
                marginTop: '0.5rem',
                padding: '1.25rem 1.5rem',
                borderRadius: '16px',
                background: 'rgba(7, 23, 43, 0.95)',
                border: '1px solid rgba(34, 197, 94, 0.3)',
                boxShadow: '0 10px 25px rgba(0, 0, 0, 0.5)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#22c55e', fontWeight: 800, marginBottom: '0.35rem' }}>
                <CheckCircle2 size={16} />
                <span>{activeInfo.title}</span>
              </div>
              <p style={{ color: '#cbd5e1', fontSize: '0.88rem', lineHeight: 1.6, margin: 0 }}>
                {activeInfo.desc}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
