import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { displayProviderName } from '../utils/providerDisplay';
import bookingService from '../services/bookingService';
import { extractArray, safeArray } from '../utils/apiHelpers';
import PageHeading from '../components/typography/PageHeading';
import { ShieldCheck, Award, ArrowRight, Calendar, UserRound } from 'lucide-react';
import '../styles/provider-directory.css';

export default function Instructors() {
  const [instructors, setInstructors] = useState([]);
  const [locations, setLocations] = useState([]);
  const [filterLocationId, setFilterLocationId] = useState('');
  const [filterLanguage, setFilterLanguage] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const results = await Promise.allSettled([
          api.get('/instructors', { skipDemoAuth: true }),
          bookingService.getLocations({}, { allowMock: false }),
        ]);
        const insts = results[0].status === 'fulfilled' ? extractArray(results[0].value) : [];
        const locs = results[1].status === 'fulfilled' ? extractArray(results[1].value) : [];
        setInstructors(insts);
        setLocations(locs);
      } catch (err) {
        console.warn('The instructor directory could not be loaded:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const languages = new Map(instructors.flatMap((provider) => providerLanguages(provider)
    .map((language) => [language.toLowerCase(), language])));
  const filtered = safeArray(instructors).filter((inst) => {
    if (!inst) return false;
    if (filterLanguage && !providerLanguages(inst).some((language) => language.toLowerCase() === filterLanguage)) return false;
    if (filterLocationId) {
      const match = safeArray(inst.locations).some((l) => l?.id?.toString() === filterLocationId);
      if (!match) return false;
    }
    return true;
  });
  const sections = [
    { id: 'driving-instructors', title: 'Driving Instructors', examiner: false },
    { id: 'vort-examiners', title: 'VORT Examiners', examiner: true },
  ];

  if (loading) {
    return (
      <div className="flex-center" style={{ minHeight: '60vh' }}>
        <div className="loading-spinner" />
      </div>
    );
  }

  return (
    <div>
      <PageHeading
        badge="Verified & Police Checked"
        badgeIcon={ShieldCheck}
        liveDot={true}
        title="Accredited Instructors & VORT Examiners"
        highlightWord="VORT Examiners"
        subtitle="Connect with highly rated South Australian driving professionals. Experienced in guiding anxious beginners, refining logbook skills, and conducting official VORT testing."
      />

      <div className="container section">
        {/* Filters */}
        <div className="card" style={{ padding: '1.25rem', marginBottom: '2.5rem', backgroundColor: 'var(--color-surface-subtle)' }}>
          <div className="grid grid-2" style={{ alignItems: 'end', gap: '1rem' }}>
            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label" htmlFor="directory-language">Spoken language</label>
              <select
                id="directory-language"
                className="form-select"
                value={filterLanguage}
                onChange={(event) => setFilterLanguage(event.target.value)}
              >
                <option value="">All languages</option>
                {[...languages].sort(([left], [right]) => left.localeCompare(right)).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label className="form-label">Filter by Area / Hub</label>
              <select
                className="form-select"
                value={filterLocationId}
                onChange={(e) => setFilterLocationId(e.target.value)}
              >
                <option value="">All Adelaide Locations</option>
                {safeArray(locations).map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} {loc.is_test_centre ? '(VORT Hub)' : ''}
                  </option>
                ))}
              </select>
            </div>

          </div>
        </div>

        {sections.map(({ id, title, examiner }) => {
          const providers = filtered.filter((inst) => Boolean(inst.is_examiner) === examiner);
          return (
            <section key={id} aria-labelledby={id} className="provider-directory-section">
              <h2 id={id}>{title}</h2>
              {providers.length === 0 ? (
                <p className="card">No {title.toLowerCase()} match these filters.</p>
              ) : (
                <div className="provider-directory-grid">
                  {providers.map((provider) => (
                    <ProviderCard key={provider.id} provider={provider} examiner={examiner} filterLocationId={filterLocationId} />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}


function providerLanguages(provider) {
  const values = Array.isArray(provider?.languages) ? provider.languages : (provider?.languages || '').split(',');
  return values.filter((value) => typeof value === 'string').map((value) => value.trim()).filter(Boolean);
}

function ProviderCard({ provider, examiner, filterLocationId }) {
  const [panel, setPanel] = useState('');
  const todayAdelaide = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Australia/Adelaide' }).format(new Date());
  const [date, setDate] = useState(() => todayAdelaide);
  const [result, setResult] = useState(null);
  const locations = safeArray(provider.locations);
  const location = locations.find((item) => String(item.id) === filterLocationId)
    || locations.find((item) => Boolean(item.is_test_centre) === examiner)
    || locations[0];
  const params = new URLSearchParams({ instructor_id: String(provider.id) });
  if (location) params.set('location_id', String(location.id));
  const bookingUrl = `${examiner ? '/book-test' : '/book-lesson'}?${params}`;
  const completed = Number(examiner ? provider.completed_tests_count : provider.completed_lessons_count);
  const languages = providerLanguages(provider).join(', ');
  const availability = result?.date === date && result?.locationId === location?.id ? result : null;

  async function checkTimes() {
    if (!location || !date) return;
    const query = { date, locationId: location.id };
    setResult({ ...query, loading: true });
    try {
      const services = safeArray(await bookingService.getServices({ allowMock: false })).filter((service) =>
        [true, 1, '1', 'true'].includes(service.is_test) === examiner
      );
      const service = services.find((item) => item.slug === (examiner ? 'vort-test' : 'first-lesson-assessment')) || services[0];
      if (!service) throw new Error('Missing service');
      const response = await bookingService.searchAvailability({
        service_type_id: service.id, location_id: location.id, transmission: 'auto', date,
      }, { allowMock: false });
      const slots = safeArray(response.slots).filter((slot) => String(slot.instructor_id) === String(provider.id));
      setResult((current) => current?.date === date && current.locationId === location.id
        ? { ...query, slots, warning: response.calendarWarning || '' }
        : current);
    } catch {
      setResult((current) => current?.date === date && current.locationId === location.id ? { ...query, error: true } : current);
    }
  }

  return (
    <article className="provider-directory-card">
      <div className="provider-directory-header">
        {provider.profile_image
          ? <img className="provider-directory-photo" src={provider.profile_image} alt="" loading="lazy" />
          : <span className="provider-directory-photo" aria-hidden="true"><UserRound size={30} /></span>}
        <div>
          <div className="provider-directory-role">
            {examiner ? <Award size={15} /> : <ShieldCheck size={15} />}
            {examiner ? 'Authorised VORT Examiner' : 'Accredited Driving Instructor'}
          </div>
          <h3>{displayProviderName(provider.name)}</h3>
          {completed > 0 && <p>{completed} completed {examiner ? 'tests' : 'lessons'}</p>}
          {provider.experience_years > 0 && <p>{provider.experience_years}+ years of experience</p>}
        </div>
      </div>
      <Link to={bookingUrl} className="button button-primary provider-directory-book flash-sweep">
        {examiner ? 'Book VORT Test' : 'Book Driving Lesson'} <ArrowRight size={17} />
      </Link>
      <div className="provider-directory-actions">
        <button type="button" className="button button-outline" aria-expanded={panel === 'profile'}
          onClick={() => setPanel(panel === 'profile' ? '' : 'profile')}>View Profile</button>
        <button type="button" className="button button-outline" aria-expanded={panel === 'availability'}
          onClick={() => setPanel(panel === 'availability' ? '' : 'availability')}>
          <Calendar size={16} /> Availability
        </button>
      </div>
      {panel === 'profile' && (
        <div className="provider-directory-details">
          {provider.bio && <p>{provider.bio}</p>}
          {provider.car_model && <p><strong>Vehicle</strong> {provider.car_model}</p>}
          {provider.qualifications && <p><strong>Qualifications</strong> {provider.qualifications}</p>}
          {provider.examiner_accreditation_no && <p><strong>Accreditation</strong> {provider.examiner_accreditation_no}</p>}
          {languages && <p><strong>Languages</strong> {languages}</p>}
          {provider.wwcc_verified && <p>WWCC verified</p>}
          {locations.length > 0 && <p><strong>Service areas</strong> {[...new Set(locations.map((item) => item.name))].join(', ')}</p>}
        </div>
      )}
      {panel === 'availability' && (
        <div className="provider-directory-details">
          {location ? (
            <>
              <p>{location.name}</p>
              <label>Choose a date
                <input type="date" className="form-control" min={todayAdelaide} value={date} onChange={(event) => {
                  setDate(event.target.value);
                  setResult(null);
                }} />
              </label>
              <button type="button" className="button button-primary button-sm" onClick={checkTimes}
                disabled={!date || availability?.loading}>
                {availability?.loading ? 'Checking…' : 'Check times'}
              </button>
              <div role="status">
                {availability?.error && <p>Availability could not be loaded. Please try again.</p>}
                {availability?.warning && <p style={{ color: '#92400e', fontSize: '0.84rem' }}>{availability.warning}</p>}
                {availability?.slots?.length === 0 && !availability?.warning && <p>No times available on this date.</p>}
                {availability?.slots?.length > 0 && (
                  <ul className="provider-directory-times">
                    {availability.slots.map((slot) => (
                      <li key={slot.start_time}>{slot.display_time || slot.start_time.slice(11, 16)}</li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : <p>This provider has no booking location listed.</p>}
        </div>
      )}
    </article>
  );
}
