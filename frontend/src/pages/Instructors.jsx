import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import instructorService from '../services/instructorService';
import bookingService from '../services/bookingService';
import { extractArray, safeArray } from '../utils/apiHelpers';
import { mockInstructors, mockLocations } from '../services/mockData';
import ScrollReveal from '../components/effects/ScrollReveal';
import PageHeading from '../components/typography/PageHeading';
import { ShieldCheck, Award, ArrowRight } from 'lucide-react';

export default function Instructors() {
  const [instructors, setInstructors] = useState([]);
  const [locations, setLocations] = useState([]);
  const [filterLocationId, setFilterLocationId] = useState('');
  const [loading, setLoading] = useState(true);
  const [expandedAreasId, setExpandedAreasId] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        const results = await Promise.allSettled([
          instructorService.getInstructors(),
          bookingService.getLocations(),
        ]);
        const insts = results[0].status === 'fulfilled' ? extractArray(results[0].value, mockInstructors) : mockInstructors;
        const locs = results[1].status === 'fulfilled' ? extractArray(results[1].value, mockLocations) : mockLocations;
        setInstructors(insts);
        setLocations(locs);
      } catch (err) {
        console.warn('Instructors load caught error, using fallbacks:', err);
        setInstructors(mockInstructors);
        setLocations(mockLocations);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const filtered = safeArray(instructors).filter((inst) => {
    if (!inst) return false;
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
              <label className="form-label">Transmission</label>
              <select
                className="form-select"
                value="auto"
                disabled
              >
                <option value="auto">100% Automatic Fleet</option>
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
          <section key={id} aria-labelledby={id} style={{ marginBottom: '3rem' }}>
            <h2 id={id} style={{ marginBottom: '1.25rem' }}>{title}</h2>
        {providers.length === 0 ? (
          <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
            <p style={{ color: 'var(--color-text-muted)', margin: 0 }}>No {title.toLowerCase()} found for this area.</p>
          </div>
        ) : (
          <div className="grid grid-3">
            {providers.map((inst, idx) => {
              const areas = [...new Set(safeArray(inst.locations).map((location) => location?.name).filter(Boolean))];
              const bookingParams = new URLSearchParams({ instructor_id: String(inst.id) });
              const locationId = filterLocationId || safeArray(inst.locations).find((location) =>
                location?.id && Boolean(location.is_test_centre) === examiner
              )?.id || inst.locations?.[0]?.id;
              if (locationId) bookingParams.set('location_id', String(locationId));
              return (
              <ScrollReveal key={inst.id} direction="up" distance={30} delay={Math.min(idx, 5) * 0.08} style={{ height: '100%', minWidth: 0 }}>
                  <div className="card" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', height: '100%', margin: 0 }}>
                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: '1rem' }}>
                      <img
                        src={inst.profile_image}
                        alt={inst.name}
                        style={{ width: '80px', height: '80px', borderRadius: '50%', objectFit: 'cover', border: '3px solid var(--color-surface-subtle)', flexShrink: 0 }}
                      />
                      <div>
                        <h3 style={{ fontSize: '1.25rem', marginBottom: '0.25rem' }}>{inst.name}</h3>
                        {inst.is_examiner ? (
                          <span className="badge badge-success" style={{ fontSize: '11px' }}>
                            <Award size={12} /> Authorised VORT Examiner
                          </span>
                        ) : (
                          <span className="badge badge-info" style={{ fontSize: '11px' }}>
                            <ShieldCheck size={12} /> Accredited Instructor
                          </span>
                        )}
                        {inst.examiner_accreditation_no && (
                          <div style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginTop: '0.25rem' }}>
                            Accreditation #{inst.examiner_accreditation_no}
                          </div>
                        )}
                        {inst.experience_years && (
                          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-primary, #1B6C31)', marginTop: '0.25rem' }}>
                            {inst.experience_years}+ Years Experience
                          </div>
                        )}
                      </div>
                    </div>

                    <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', lineHeight: 1.6, marginBottom: '0.75rem', flex: 1 }}>
                      {inst.bio}
                    </p>

                    {/* Spoken Languages */}
                    {inst.languages && (Array.isArray(inst.languages) ? inst.languages : [inst.languages]).length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.75rem' }}>
                        {(Array.isArray(inst.languages) ? inst.languages : [inst.languages]).map((lang) => (
                          <span
                            key={lang}
                            style={{
                              padding: '2px 8px',
                              borderRadius: '12px',
                              fontSize: '11px',
                              fontWeight: 600,
                              background: 'rgba(27, 108, 49, 0.08)',
                              color: 'var(--color-primary, #1B6C31)',
                            }}
                          >
                            {lang}
                          </span>
                        ))}
                      </div>
                    )}

                    <div style={{ padding: '0.75rem', backgroundColor: 'var(--color-surface-subtle)', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-xs)', marginBottom: '1.25rem' }}>
                      <div><strong>Vehicle:</strong> {inst.car_year ? `${inst.car_year} ` : ''}{inst.car_make || ''} {inst.car_model || 'Dual Control Car'} ({inst.car_transmission ? (inst.car_transmission.charAt(0).toUpperCase() + inst.car_transmission.slice(1)) : 'Automatic'})</div>
                      <div><strong>Qualifications:</strong> {inst.qualifications || 'Cert IV Transport & Logistics'}</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minHeight: '1.75rem' }}>
                        <strong style={{ flexShrink: 0 }}>Service areas</strong>
                        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {areas[0] || '—'}
                        </span>
                        {areas.length > 1 && (
                          <button type="button" className="badge badge-success"
                            aria-label={`${expandedAreasId === inst.id ? 'Hide' : 'Show'} service areas for ${inst.name}`}
                            aria-expanded={expandedAreasId === inst.id}
                            aria-controls={`instructor-areas-${inst.id}`}
                            style={{ marginLeft: 'auto', flexShrink: 0, cursor: 'pointer' }}
                            onClick={() => setExpandedAreasId((id) => id === inst.id ? null : inst.id)}>
                            {expandedAreasId === inst.id ? 'Hide' : `+${areas.length - 1}`}
                          </button>
                        )}
                      </div>
                      {areas.length > 1 && (
                        <ul id={`instructor-areas-${inst.id}`} hidden={expandedAreasId !== inst.id}
                          style={{ maxHeight: '8rem', overflowY: 'auto', paddingLeft: '1.2rem', margin: '0.35rem 0 0.5rem' }}>
                          {expandedAreasId === inst.id && areas.map((area) => <li key={area}>{area}</li>)}
                        </ul>
                      )}
                      {examiner ? (
                        inst.vort_test_rate > 0 && <div><strong>VORT Rate:</strong> ${inst.vort_test_rate} AUD</div>
                      ) : (
                        <div><strong>Hourly Rate:</strong> ${inst.base_hourly_rate || '85'} AUD</div>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto' }}>
                      <Link
                        to={`${examiner ? '/book-test' : '/book-lesson'}?${bookingParams}`}
                        className={`button button-sm ${examiner ? 'button-accent' : 'button-primary'}`}
                        style={{ flex: 1, textAlign: 'center' }}
                      >
                        {examiner ? 'Book VORT Test' : 'Book Lesson'} <ArrowRight size={14} />
                      </Link>
                    </div>
                  </div>
              </ScrollReveal>
              );
            })}
          </div>
        )}
          </section>
          );
        })}
      </div>
    </div>
  );
}

