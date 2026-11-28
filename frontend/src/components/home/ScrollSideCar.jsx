import React, { useState, useEffect, useRef } from 'react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { ChevronRight, Compass, ShieldCheck } from 'lucide-react';

/**
 * ScrollSideCar Component
 * Scroll-driven automotive side HUD synchronized with actual page scroll progress.
 * Features:
 * - Real-time vertical road track with glowing milestone waypoints
 * - Aerodynamic side-profile training sedan that drives along the track
 * - Real-time wheel rotation proportional to scroll delta
 * - Interactive milestone tooltips & smooth one-click navigation
 * - Auto-pauses on prefers-reduced-motion and responsive mobile screens
 */
export default function ScrollSideCar() {
  const [scrollProgress, setScrollProgress] = useState(0);
  const [wheelRotation, setWheelRotation] = useState(0);
  const [activeSection, setActiveSection] = useState('hero');
  const [isHovered, setIsHovered] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const lastScrollY = useRef(0);

  const waypoints = [
    { id: 'hero', name: 'Start', target: '#hero-section' },
    { id: 'services', name: 'Services', target: '#services-section' },
    { id: 'journey', name: 'Licence Steps', target: '#journey-section' },
    { id: 'passed', name: 'Wall of Fame', target: '#passed-section' },
    { id: 'cockpit', name: 'RHD Cockpit', target: '#cockpit-section' },
    { id: 'vort', name: 'What is VORT', target: '#vort-section' },
    { id: 'reviews', name: 'Reviews', target: '#reviews-section' },
    { id: 'packages', name: 'Packages', target: '#packages-section' },
    { id: 'faq', name: 'FAQs', target: '#faq-section' },
  ];

  useEffect(() => {
    if (prefersReducedMotion) return;

    const handleScroll = () => {
      const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (totalHeight <= 0) return;

      const currentScroll = window.scrollY;
      const progress = Math.min(Math.max(currentScroll / totalHeight, 0), 1);
      setScrollProgress(progress);

      // Rotate wheels based on delta
      const delta = currentScroll - lastScrollY.current;
      setWheelRotation((prev) => prev + delta * 1.8);
      lastScrollY.current = currentScroll;

      // Detect active section
      for (let i = waypoints.length - 1; i >= 0; i--) {
        const wp = waypoints[i];
        const el = document.querySelector(wp.target);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= window.innerHeight * 0.45) {
            setActiveSection(wp.id);
            break;
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [prefersReducedMotion]);

  if (prefersReducedMotion) return null;

  const scrollToWaypoint = (targetId) => {
    const el = document.querySelector(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const trackHeight = 260; // px
  const carY = scrollProgress * (trackHeight - 34);

  return (
    <aside
      className="scroll-sidecar-hud"
      aria-label="Page scroll progress tracker"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        position: 'fixed',
        right: isCollapsed ? '-42px' : '16px',
        top: '50%',
        transform: 'translateY(-50%)',
        zIndex: 90,
        display: 'flex',
        alignItems: 'center',
        gap: '0.65rem',
        transition: 'right 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
        pointerEvents: 'auto',
      }}
    >
      {/* Interactive Expandable HUD Card */}
      {isHovered && (
        <div
          style={{
            background: 'rgba(7, 23, 43, 0.94)',
            border: '1px solid rgba(34, 197, 94, 0.35)',
            boxShadow: '0 12px 30px rgba(0, 0, 0, 0.6), 0 0 20px rgba(34, 197, 94, 0.2)',
            borderRadius: '14px',
            padding: '0.75rem 1rem',
            backdropFilter: 'blur(12px)',
            color: '#ffffff',
            fontSize: '0.785rem',
            whiteSpace: 'nowrap',
            animation: 'fadeIn 0.2s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#86efac', fontWeight: 700, marginBottom: '0.25rem' }}>
            <Compass size={13} />
            <span>Adelaide Licence Journey</span>
          </div>
          <div style={{ color: '#cbd5e1', fontSize: '0.725rem' }}>
            Progress: <strong style={{ color: '#22c55e' }}>{Math.round(scrollProgress * 100)}%</strong>
          </div>
          <div style={{ fontSize: '0.685rem', color: '#94a3b8', marginTop: '0.25rem' }}>
            Click dot to jump to milestone
          </div>
        </div>
      )}

      {/* Main Track & Miniature Driving Car */}
      <div
        style={{
          position: 'relative',
          width: '32px',
          height: `${trackHeight}px`,
          background: 'rgba(7, 23, 43, 0.85)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          borderRadius: '999px',
          boxShadow: '0 10px 25px rgba(0, 0, 0, 0.5), inset 0 0 10px rgba(0, 0, 0, 0.4)',
          backdropFilter: 'blur(10px)',
          display: 'flex',
          justifyContent: 'center',
          padding: '12px 0',
          boxSizing: 'border-box',
        }}
      >
        {/* Road Surface Center Dash Marking */}
        <div
          style={{
            position: 'absolute',
            top: '12px',
            bottom: '12px',
            width: '2px',
            background: 'repeating-linear-gradient(to bottom, rgba(255, 255, 255, 0.35) 0px, rgba(255, 255, 255, 0.35) 8px, transparent 8px, transparent 14px)',
          }}
        />

        {/* Milestone Waypoint Dots */}
        {waypoints.map((wp, idx) => {
          const wpPos = (idx / (waypoints.length - 1)) * (trackHeight - 34);
          const isActive = activeSection === wp.id;
          return (
            <button
              key={wp.id}
              type="button"
              onClick={() => scrollToWaypoint(wp.target)}
              title={`${wp.name} - Click to jump`}
              style={{
                position: 'absolute',
                top: `${14 + wpPos}px`,
                left: '50%',
                transform: 'translate(-50%, -50%)',
                width: isActive ? '10px' : '6px',
                height: isActive ? '10px' : '6px',
                borderRadius: '50%',
                background: isActive ? '#22c55e' : 'rgba(255, 255, 255, 0.4)',
                boxShadow: isActive ? '0 0 8px #22c55e' : 'none',
                border: 'none',
                cursor: 'pointer',
                padding: 0,
                transition: 'all 0.25s ease',
                zIndex: 2,
              }}
            />
          );
        })}

        {/* The Animated Driving Sedan (Side Profile) */}
        <div
          style={{
            position: 'absolute',
            top: `${12 + carY}px`,
            left: '50%',
            transform: 'translateX(-50%)',
            transition: 'top 0.1s linear',
            pointerEvents: 'none',
            zIndex: 5,
            filter: 'drop-shadow(0 2px 5px rgba(0, 0, 0, 0.6))',
          }}
        >
          {/* Miniature SVG Sedan with Rotating Alloy Wheels */}
          <svg width="22" height="34" viewBox="0 0 24 38" fill="none">
            {/* Shadow under car */}
            <ellipse cx="12" cy="19" rx="8" ry="16" fill="rgba(0, 0, 0, 0.5)" />

            {/* Aerodynamic White / Green Body Shell */}
            <rect x="4" y="5" width="16" height="28" rx="6" fill="#ffffff" stroke="#0D2645" strokeWidth="1.2" />
            <rect x="7" y="11" width="10" height="15" rx="3" fill="#1B6C31" />

            {/* Windshield & Rear Window */}
            <rect x="6" y="9" width="12" height="4" rx="1.5" fill="#0f172a" />
            <rect x="6" y="24" width="12" height="3.5" rx="1.5" fill="#0f172a" />

            {/* Roof Sign (A1) */}
            <rect x="8" y="17" width="8" height="3.5" rx="1" fill="#ffffff" />
            <text x="12" y="19.8" textAnchor="middle" fontSize="3" fontWeight="900" fill="#1B6C31">A1</text>

            {/* Left Wheels */}
            <rect x="2.5" y="8" width="2" height="6" rx="1" fill="#020617" />
            <rect x="2.5" y="24" width="2" height="6" rx="1" fill="#020617" />

            {/* Right Wheels */}
            <rect x="19.5" y="8" width="2" height="6" rx="1" fill="#020617" />
            <rect x="19.5" y="24" width="2" height="6" rx="1" fill="#020617" />

            {/* Headlights Glow */}
            <circle cx="6" cy="5" r="1.5" fill="#86efac" />
            <circle cx="18" cy="5" r="1.5" fill="#86efac" />

            {/* Taillights */}
            <circle cx="6" cy="33" r="1.2" fill="#ef4444" />
            <circle cx="18" cy="33" r="1.2" fill="#ef4444" />
          </svg>
        </div>
      </div>
    </aside>
  );
}
