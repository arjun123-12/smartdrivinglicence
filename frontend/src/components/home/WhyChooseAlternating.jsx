import React from 'react';
import { ShieldCheck } from 'lucide-react';
import ScrollReveal from '../effects/ScrollReveal';
import '../../styles/team-inspired-sections.css';

const LEFT_PILLARS = [
  {
    num: '01',
    variant: 'green',
    title: 'DIT Accredited Instructors & Examiners',
    description:
      'Every coach holds current SA Motor Driving Instructor certification and active Working With Children clearance.',
  },
  {
    num: '03',
    variant: 'navy',
    title: 'Live Adelaide Map & Instant Slots',
    description:
      'Pick your suburb or DIT test hub directly on the map and lock in an available slot with instant Stripe confirmation.',
  },
  {
    num: '05',
    variant: 'green',
    title: 'Pre-VORT Route Familiarisation',
    description:
      'Calibrate steering feel, blind-spot checks, and multi-lane roundabouts around official SA exam routes before your test.',
  },
];

const RIGHT_PILLARS = [
  {
    num: '02',
    variant: 'navy',
    title: '5-Star ANCAP Dual-Control Vehicles',
    description:
      'Train in modern automatic vehicles fitted with dual pedals so learners feel calm and protected on every road.',
  },
  {
    num: '04',
    variant: 'green',
    title: 'Upfront Pricing, Zero Surprises',
    description:
      'Clear hourly lesson bundles and official VORT packages in AUD with GST included and digital booking receipts.',
  },
  {
    num: '06',
    variant: 'navy',
    title: 'Choose Instructor & Language Match',
    description:
      'Compare instructor profiles, spoken languages, car models, and verified pass history before confirming your booking.',
  },
];

function PillarCard({ item }) {
  return (
    <div className={`sd-tr-why-card sd-tr-why-card--${item.variant}`}>
      <div className="sd-tr-why-badge" aria-hidden="true">
        <span>{item.num}</span>
      </div>
      <div className="sd-tr-why-card-body">
        <h3>{item.title}</h3>
        <p>{item.description}</p>
      </div>
    </div>
  );
}

export default function WhyChooseAlternating() {
  return (
    <section className="sd-tr-why" aria-label="Why choose A1 Smart Driving">
      <div className="sd-tr-why-curves" aria-hidden="true">
        <svg viewBox="0 0 1440 600" fill="none" preserveAspectRatio="none">
          <path
            d="M-100 320C220 470 460 150 760 300C1060 450 1260 180 1560 330"
            stroke="rgba(13,38,69,0.05)"
            strokeWidth="58"
            strokeLinecap="round"
          />
          <path
            d="M-60 200C260 350 520 40 820 190C1120 340 1320 70 1600 220"
            stroke="rgba(27,108,49,0.05)"
            strokeWidth="76"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <div className="container sd-tr-why-inner">
        <div className="sd-tr-why-header">
          <div className="sd-tr-eyebrow">
            <span className="sd-tr-eyebrow-line" aria-hidden="true" />
            <span className="sd-tr-eyebrow-text">Why Choose Our School</span>
            <span className="sd-tr-eyebrow-line" aria-hidden="true" />
          </div>
          <h2 className="sd-tr-why-title">
            Why Choose <span>A1 Smart Driving</span> For Your Licence?
          </h2>
          <p className="sd-tr-why-subtitle">
            More than driving lessons — a calm, transparent pathway built around South Australian test standards.
          </p>
        </div>

        <div className="sd-tr-why-grid">
          <ScrollReveal direction="left" distance={24}>
            <div className="sd-tr-why-col">
              {LEFT_PILLARS.map((item) => (
                <PillarCard key={item.num} item={item} />
              ))}
            </div>
          </ScrollReveal>

          <ScrollReveal direction="scale" distance={20}>
            <div className="sd-tr-why-center">
              <div className="sd-tr-why-center-frame">
                <img
                  src="/images/hero-driving.jpg"
                  alt="Adelaide learner driver practising road skills with A1 Smart Driving"
                  loading="lazy"
                />
              </div>
              <div className="sd-tr-why-center-pill">
                <ShieldCheck size={16} />
                <span>Accredited SA VORT &amp; CBT Training</span>
              </div>
            </div>
          </ScrollReveal>

          <ScrollReveal direction="right" distance={24}>
            <div className="sd-tr-why-col">
              {RIGHT_PILLARS.map((item) => (
                <PillarCard key={item.num} item={item} />
              ))}
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
