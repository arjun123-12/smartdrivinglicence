import React from 'react';
import BookingWizard from './BookingWizard';

export default function BookingOnlyView({ isTest = false }) {
  return (
    <section className="section" aria-labelledby="direct-booking-title">
      <div className="container" style={{ maxWidth: '1160px' }}>
        <h1 id="direct-booking-title">
          {isTest ? 'Book a VORT Test' : 'Book a Driving Lesson'}
        </h1>
        <BookingWizard
          defaultServiceSlug={isTest ? 'vort-test' : 'driving-lesson-60'}
          forcedIsTest={isTest}
        />
      </div>
    </section>
  );
}
