import React from 'react';
import { Link } from 'react-router-dom';
import { Award, ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import ScrollReveal from '../effects/ScrollReveal';
import '../../styles/team-inspired-sections.css';

const HIGHLIGHTS = [
  'Government Accredited Instructors',
  '5-Star ANCAP Dual-Control Cars',
  'All Adelaide DIT VORT Test Hubs',
  'Fixed Pricing & Instant Receipt',
];

export default function TrustedAboutSection() {
  return (
    <section className="sd-tr-about" aria-label="About A1 Smart Driving across South Australia">
      <div className="container">
        <div className="sd-tr-about-grid">
          <ScrollReveal direction="left" distance={26}>
            <div className="sd-tr-about-visual">
              <div className="sd-tr-about-accent-frame" aria-hidden="true" />

              <div className="sd-tr-about-img-wrap">
                <img
                  src="/images/hero-car.jpg"
                  alt="A1 Smart Driving dual-controlled training vehicle on Adelaide roads"
                  className="sd-tr-about-img"
                  loading="lazy"
                />
              </div>

              <svg
                className="sd-tr-about-dots"
                width="90"
                height="40"
                viewBox="0 0 90 40"
                fill="#1B6C31"
                aria-hidden="true"
              >
                {[5, 20, 35].map((cy) =>
                  [5, 20, 35, 50, 65, 80].map((cx) => (
                    <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.2" opacity="0.35" />
                  ))
                )}
              </svg>

              <div className="sd-tr-about-badge-exp">
                <div className="sd-tr-about-exp-icon" aria-hidden="true">
                  <Award size={24} />
                </div>
                <div>
                  <div className="sd-tr-about-exp-num">10+</div>
                  <div className="sd-tr-about-exp-label">Years Coaching SA Learners</div>
                  <div className="sd-tr-about-exp-bar" aria-hidden="true" />
                </div>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal direction="right" distance={26}>
            <div>
              <div className="sd-tr-eyebrow">
                <span className="sd-tr-eyebrow-line" aria-hidden="true" />
                <span className="sd-tr-eyebrow-text">About A1 Smart Driving</span>
              </div>

              <h2 className="sd-tr-about-title">
                Trusted Driving Instructors <span>Across South Australia</span>
              </h2>

              <p className="sd-tr-about-desc">
                Whether you are starting from your very first learner lesson, building logbook hours,
                or preparing for an official South Australian Vehicle On Road Test (VORT), our calm,
                structured coaching gives you real road confidence from day one.
              </p>

              <ul className="sd-tr-about-checks">
                {HIGHLIGHTS.map((item) => (
                  <li key={item}>
                    <CheckCircle2 size={18} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="sd-tr-about-actions">
                <Link to="/book-lesson" className="button button-primary flash-sweep">
                  Book Your First Lesson <ArrowRight size={16} />
                </Link>
                <Link to="/instructors" className="button button-outline">
                  <ShieldCheck size={16} /> Meet Our Instructors
                </Link>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
