import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import instructorService from '../services/instructorService';
import bookingService from '../services/bookingService';
import { extractArray, safeArray } from '../utils/apiHelpers';
import { mockInstructors, mockLocations } from '../services/mockData';
import TiltCard from '../components/effects/TiltCard';
import ScrollReveal from '../components/effects/ScrollReveal';
import PageHeading from '../components/typography/PageHeading';
import { Star, ShieldCheck, Car, Award, MapPin, ArrowRight } from 'lucide-react';

export default function Instructors() {
  const [instructors, setInstructors] = useState([]);
  const [locations, setLocations] = useState([]);
  const [filterTransmission, setFilterTransmission] = useState('all');
  const [filterExaminerOnly, setFilterExaminerOnly] = useState(false);
  const [filterLocationId, setFilterLocationId] = useState('');
  const [loading, setLoading] = useState(true);
  const [serviceAreas, setServiceAreas] = useState(null);
  const areasDialog = useRef(null);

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
    if (filterExaminerOnly && !inst.is_examiner) {
      return false;
    }
    if (filterLocationId) {
      const match = safeArray(inst.locations).some((l) => l?.id?.toString() === filterLocationId);
      if (!match) return false;
    }
    return true;
  });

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
          <div className="grid grid-3" style={{ alignItems: 'end', gap: '1rem' }}>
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

            <div className="form-group" style={{ margin: 0 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', height: '42px', fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>
                <input
                  type="checkbox"
                  checked={filterExaminerOnly}
                  onChange={(e) => setFilterExaminerOnly(e.target.checked)}
                />
                Authorised VORT Examiners Only
              </label>
            </div>
          </div>
        </div>

        {/* Instructor Cards */}
        {filtered.length === 0 ? (
          <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
            <p style={{ color: 'var(--color-text-muted)', margin: 0 }}>No instructors found matching your filter criteria. Try selecting &quot;All Adelaide Locations&quot;.</p>
          </div>
        ) : (
          <div className="grid grid-3">
            {filtered.map((inst, idx) => {
              const areas = [...new Set(safeArray(inst.locations).map((location) => location?.name).filter(Boolean))];
              return (
              <ScrollReveal key={inst.id} direction="up" distance={30} delay={idx * 0.08} style={{ height: '100%', minWidth: 0 }}>
                <TiltCard maxTilt={8} scale={1.02} style={{ height: '100%' }}>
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
                        {areas.length > 0 && (
                          <button type="button" className="badge badge-success" aria-haspopup="dialog"
                            aria-label={`View all service areas for ${inst.name}`}
                            style={{ marginLeft: 'auto', flexShrink: 0, cursor: 'pointer' }}
                            onClick={() => {
                              setServiceAreas({ name: inst.name, areas });
                              areasDialog.current.showModal();
                            }}>
                            {areas.length > 1 ? `+${areas.length - 1}` : 'View'}
                          </button>
                        )}
                      </div>
                      <div><strong>Hourly Rate:</strong> ${inst.base_hourly_rate || '85'} AUD {inst.vort_test_rate > 0 && `| VORT: $${inst.vort_test_rate} AUD`}</div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto' }}>
                      <Link
                        to={`/book-lesson?instructor_id=${inst.id}`}
                        className="button button-primary button-sm"
                        style={{ flex: 1, textAlign: 'center' }}
                      >
                        Book Lesson
                      </Link>
                      {inst.is_examiner && (
                        <Link
                          to={`/book-test?instructor_id=${inst.id}`}
                          className="button button-accent button-sm"
                          style={{ flex: 1, textAlign: 'center' }}
                        >
                          Book VORT Test
                        </Link>
                      )}
                    </div>
                  </div>
                </TiltCard>
              </ScrollReveal>
              );
            })}
          </div>
        )}
      </div>
      <dialog ref={areasDialog} className="card" aria-labelledby="service-areas-title"
        style={{ margin: 'auto', width: 'min(90vw, 440px)', maxHeight: '75vh', overflowY: 'auto', padding: '1.5rem' }}>
        <h3 id="service-areas-title">Service areas for {serviceAreas?.name}</h3>
        <ul style={{ paddingLeft: '1.25rem', margin: '1rem 0' }}>
          {serviceAreas?.areas.map((area) => <li key={area}>{area}</li>)}
        </ul>
        <form method="dialog">
          <button className="button button-sm button-outline">Close</button>
        </form>
      </dialog>
    </div>
  );
}

