import React, { lazy, Suspense, useEffect, useState } from 'react';
import { MapPin, CheckCircle, Award } from 'lucide-react';
import DepthCarousel from '../effects/DepthCarousel';
import TiltCard from '../effects/TiltCard';
import ScrollReveal from '../effects/ScrollReveal';
import SectionHeading from '../typography/SectionHeading';
import api from '../../services/api';
import defaults from '../../services/passedWallDefaults';
import '../../styles/passwall.css';

const TrophyPass3D = lazy(() => import('../3d/TrophyPass3D'));

export default function PassedWall() {
  const [section, setSection] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    api.get('/passed-wall', { signal: controller.signal, skipDemoAuth: true })
      .then(({ data }) => setSection(data.data ?? defaults))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  if (!section?.enabled) return null;
  return (
    <section className="passwall-section scene-perspective-container" aria-labelledby="passwall-heading">
      <div className="passwall-container">
        {/* Left Column: Heading & 3D Trophy Shield */}
        <ScrollReveal direction="left" distance={40}>
          <div className="passwall-content">
            <SectionHeading
              eyebrow={section.eyebrow}
              eyebrowIcon={Award}
              liveDot={true}
              title={section.title}
              highlightWord={section.highlightWord}
              subtitle={section.subtitle}
              headingId="passwall-heading"
              align="left"
              theme="light"
              size="lg"
              underline={true}
              style={{ marginBottom: '1.5rem', width: '100%' }}
            />

            {/* 3D SA P-Plate Trophy Emblem */}
            <Suspense fallback={<div style={{ minHeight: '180px' }} />}>
              <TrophyPass3D />
            </Suspense>

          </div>
        </ScrollReveal>

        {/* Right Column: 3D Depth Carousel of Successful Learners */}
        <ScrollReveal direction="right" distance={40}>
          <DepthCarousel
            items={section.learners}
            renderItem={(learner, idx, isActive) => (
              <TiltCard maxTilt={10} scale={isActive ? 1.05 : 0.95}>
                <div
                  style={{
                    position: 'relative',
                    height: '420px',
                    borderRadius: '20px',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    background: '#07172b',
                  }}
                >
                  <img
                    src={learner.image}
                    alt={`${learner.name} passed driving test`}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      filter: isActive ? 'brightness(0.95)' : 'brightness(0.7)',
                      transition: 'filter 0.4s ease',
                    }}
                  />

                  {/* Gradient Scrim */}
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'linear-gradient(to top, rgba(7, 23, 43, 0.95) 0%, rgba(7, 23, 43, 0.4) 50%, transparent 100%)',
                    }}
                  />

                  {/* P-Plate Badge Overlay */}
                  <div style={{ position: 'absolute', top: '1rem', right: '1rem' }}>
                    <span
                      style={{
                        background: '#dc2626',
                        color: '#ffffff',
                        fontWeight: 900,
                        fontSize: '1.1rem',
                        width: '36px',
                        height: '42px',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 4px 15px rgba(220, 38, 38, 0.5)',
                        border: '2px solid #ffffff',
                      }}
                    >
                      P
                    </span>
                  </div>

                  {/* Learner Info */}
                  <div style={{ position: 'relative', zIndex: 2, padding: '1.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#86efac', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                      {learner.badge && <><CheckCircle size={15} /> {learner.badge}</>}
                    </div>
                    <h3 style={{ margin: 0, fontSize: '1.4rem', color: '#ffffff', fontWeight: 800 }}>
                      {learner.name}
                    </h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#94a3b8', fontSize: '0.85rem', marginTop: '0.2rem', marginBottom: '0.65rem' }}>
                      {learner.suburb && <><MapPin size={13} /> {learner.suburb}</>}
                    </div>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#cbd5e1', lineHeight: 1.45, fontStyle: 'italic' }}>
                      {learner.feedback && <>“{learner.feedback}”</>}
                    </p>
                  </div>
                </div>
              </TiltCard>
            )}
          />
        </ScrollReveal>
      </div>
    </section>
  );
}
