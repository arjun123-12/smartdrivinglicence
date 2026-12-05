import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import BookingWizard from '../components/booking/BookingWizard';
import api from '../services/api';
import '../styles/variables.css';
import '../styles/global.css';
import '../styles/layout.css';
import '../styles/components.css';

const locations = [
  { id: 991, name: 'Pooraka', postcode: '5095', is_test_centre: false },
  { id: 992, name: 'Elizabeth', postcode: '5112', is_test_centre: true },
];

const providers = [false, true].map((examiner, index) => ({
  id: 981 + index,
  name: examiner ? 'Taylor Morgan (Demo Examiner)' : 'Alex Patel (Demo Instructor)',
  is_examiner: examiner,
  is_active: true,
  verification_status: 'approved',
  car_model: examiner ? 'Mazda 3' : 'Toyota Corolla Hybrid',
  car_transmission: 'auto',
  languages: ['English'],
  bio: 'Sample profile for checking the booking layout.',
  base_hourly_rate: 85,
  vort_test_rate: 240,
  wwcc_verified: true,
  [examiner ? 'completed_tests_count' : 'completed_lessons_count']: examiner ? 28 : 76,
  locations: [locations[index]],
}));

const services = [
  { id: 995, slug: 'first-lesson-assessment', name: 'First Lesson & Skill Assessment', is_test: false, default_price: 99, default_duration_minutes: 60 },
  { id: 996, slug: 'vort-test', name: 'VORT Driving Test', is_test: true, default_price: 240, default_duration_minutes: 60 },
];

function previewAvailability({ service_type_id, location_id, date } = {}) {
  const service = services.find((item) => item.id === Number(service_type_id));
  const provider = providers.find((item) => item.is_examiner === service?.is_test && item.locations[0].id === Number(location_id));
  if (!provider || !date) return { slots: [], instructors: [] };

  const slots = [[9, '00'], [10, '30'], [13, '00'], [14, '30'], [17, '00']].map(([hour, minute]) => ({
    instructor_id: provider.id,
    instructor_name: provider.name,
    is_examiner: provider.is_examiner,
    service_type_id: service.id,
    location_id: Number(location_id),
    duration_minutes: 60,
    start_time: `${date} ${String(hour).padStart(2, '0')}:${minute}:00`,
    end_time: `${date} ${String(hour + 1).padStart(2, '0')}:${minute}:00`,
  }));
  return { slots, instructors: [provider] };
}

if (import.meta.env.DEV) {
  api.defaults.adapter = async (config) => {
    if (config.method !== 'get') throw new Error('Demo preview. Booking and payment are disabled.');
    const fixtures = {
      '/site/status': { development_mode: false },
      '/services': { data: services },
      '/instructors': { data: providers },
      '/locations': { data: locations },
    };
    const data = config.url === '/availability/search'
      ? previewAvailability(config.params)
      : fixtures[config.url] ?? { data: [] };
    return { data, config, status: 200, statusText: 'OK', headers: {} };
  };

  const isTest = new URLSearchParams(window.location.search).get('flow') === 'examiner';
  createRoot(document.getElementById('root')).render(
    <BrowserRouter>
      <AuthProvider>
        <main className="container section">
          <h1>Booking layout preview</h1>
          <p>Demo profiles and sample times. Booking and payment are disabled.</p>
          <nav aria-label="Preview booking type" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBlock: '1rem' }}>
            <a className="button button-outline" href="?flow=instructor&location_id=991">Instructor preview</a>
            <a className="button button-outline" href="?flow=examiner&location_id=992">Examiner preview</a>
          </nav>
          <BookingWizard defaultServiceSlug={isTest ? 'vort-test' : 'first-lesson-assessment'} forcedIsTest={isTest} />
        </main>
      </AuthProvider>
    </BrowserRouter>
  );
}
