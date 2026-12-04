import React from 'react';
import { CarFront, CircleDot, Route, ShieldCheck } from 'lucide-react';
import SectionHeading from '../typography/SectionHeading';
import '../../styles/vort-practice.css';

const benefits = [
  { Icon: CarFront, label: 'Real Test Scenarios' },
  { Icon: Route, label: 'Step-by-Step Guidance' },
  { Icon: ShieldCheck, label: 'Build Confidence' },
];

export default function WhatIsVort() {
  return (
    <section className="vort-practice" aria-labelledby="vort-practice-heading">
      <div className="vort-practice__banner">
        <div className="vort-practice__images" aria-hidden="true">
          <img className="vort-practice__car" src="/images/hero-car.jpg" alt="" loading="lazy" />
          <img className="vort-practice__inset" src="/images/hero-driving.jpg" alt="" loading="lazy" />
        </div>

        <div className="vort-practice__content">
          <SectionHeading
            headingId="vort-practice-heading"
            eyebrow="VORT Practice"
            eyebrowIcon={CircleDot}
            liveDot
            title="Practice VORT Manoeuvres Like the Real Test"
            highlightWord="VORT"
            subtitle="Build confidence for your South Australian Provisional Licence test by practising the manoeuvres you will use on test day."
            align="left"
            size="md"
            className="vort-practice__heading"
          />

          <ul className="vort-practice__benefits">
            {benefits.map(({ Icon, label }) => (
              <li key={label}>
                <span><Icon aria-hidden="true" /></span>
                {label}
              </li>
            ))}
          </ul>

        </div>
      </div>
    </section>
  );
}
