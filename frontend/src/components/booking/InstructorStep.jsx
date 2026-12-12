import React, { useState } from 'react';
import {
  User,
  ShieldCheck,
  Car,
  Languages,
  CheckCircle2,
  Award,
  Eye,
  X,
  MapPin,
  Briefcase,
} from 'lucide-react';
import { displayProviderName } from '../../utils/providerDisplay';

export default function InstructorStep({
  providers = [],
  loading = false,
  isTestMode = false,
  selectedLocation = null,
  selectedInstructorId = '',
  onSelectInstructor,
}) {
  const [profileModalProvider, setProfileModalProvider] = useState(null);
  const roleLabel = isTestMode ? 'VORT Examiner' : 'Driving Instructor';
  const rolePlural = isTestMode ? 'VORT Examiners' : 'Driving Instructors';

  if (loading) {
    return (
      <div className="bw-instructor-grid">
        {[1, 2, 3].map((idx) => (
          <div key={idx} className="bw-card skeleton-shimmer" style={{ height: '210px', borderRadius: '14px' }} />
        ))}
      </div>
    );
  }

  if (!providers || providers.length === 0) {
    return (
      <div className="bw-empty-slots">
        <User size={28} />
        <strong>No active {rolePlural.toLowerCase()} currently cover {selectedLocation?.name || 'this suburb'}</strong>
        <p>Please go back to Step 1 and select a nearby South Australian suburb or test hub.</p>
      </div>
    );
  }

  return (
    <div className="bw-step2-wrap">
      <div className="bw-step-intro-pill">
        <MapPin size={14} />
        <span>
          Showing {providers.length} approved {providers.length === 1 ? roleLabel.toLowerCase() : rolePlural.toLowerCase()} serving{' '}
          <strong>{selectedLocation?.name}</strong>
          {selectedLocation?.postcode ? ` (SA ${selectedLocation.postcode})` : ''}
        </span>
      </div>

      <div className="bw-instructor-cards-grid">
        {providers.map((provider) => {
          const isSelected = String(selectedInstructorId) === String(provider.id);
          const langs = Array.isArray(provider.languages) && provider.languages.length > 0
            ? provider.languages.join(', ')
            : typeof provider.languages === 'string' && provider.languages.trim()
              ? provider.languages
              : 'English';
          const completedCount = isTestMode
            ? Number(provider.completed_tests_count || 0)
            : Number(provider.completed_lessons_count || 0);

          return (
            <article
              key={provider.id}
              className={`bw-provider-card ${isSelected ? 'is-selected' : ''}`}
            >
              <div className="bw-provider-card__head">
                {provider.profile_image ? (
                  <img src={provider.profile_image} alt={provider.name || 'Instructor'} className="bw-provider-card__avatar" />
                ) : (
                  <div className="bw-provider-card__avatar bw-provider-card__avatar--fallback">
                    {String(provider.name || 'A').trim().charAt(0).toUpperCase() || 'A'}
                  </div>
                )}
                <div className="bw-provider-card__identity">
                  <div className="bw-provider-card__title-row">
                    <h3>{displayProviderName(provider)}</h3>
                    {isSelected && (
                      <span className="bw-selected-chip">
                        <CheckCircle2 size={13} /> Selected
                      </span>
                    )}
                  </div>
                  <div className="bw-provider-card__badges">
                    <span className="bw-provider-badge">
                      <ShieldCheck size={12} /> {provider.is_examiner ? 'Accredited VORT Examiner' : 'Accredited ADI'}
                    </span>
                    {Boolean(provider.wwcc_verified) && (
                      <span className="bw-provider-badge is-verified">WWCC Verified</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="bw-provider-card__meta-grid">
                {provider.experience_years != null && (
                  <div className="bw-meta-item">
                    <Briefcase size={14} />
                    <span>{provider.experience_years}+ yrs experience</span>
                  </div>
                )}
                <div className="bw-meta-item">
                  <Car size={14} />
                  <span>
                    {provider.car_model || 'Modern Dual-Control Car'}
                    {provider.car_transmission ? ` (${String(provider.car_transmission).toUpperCase()})` : ''}
                  </span>
                </div>
                <div className="bw-meta-item">
                  <Languages size={14} />
                  <span>{langs}</span>
                </div>
                {completedCount > 0 && (
                  <div className="bw-meta-item">
                    <Award size={14} />
                    <span>{completedCount}+ {isTestMode ? 'VORT tests' : 'lessons completed'}</span>
                  </div>
                )}
              </div>

              {provider.bio && (
                <p className="bw-provider-card__bio">{provider.bio}</p>
              )}

              <div className="bw-provider-card__actions">
                <button
                  type="button"
                  className="button button-outline button-sm"
                  onClick={() => setProfileModalProvider(provider)}
                >
                  <Eye size={14} /> View Profile
                </button>
                <button
                  type="button"
                  className={`button button-sm ${isSelected ? 'button-primary' : 'button-secondary'} flash-sweep`}
                  onClick={() => onSelectInstructor(provider)}
                >
                  {isSelected ? (
                    <>
                      <CheckCircle2 size={14} /> Selected {roleLabel}
                    </>
                  ) : (
                    `Select ${roleLabel}`
                  )}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Complete Instructor Profile Modal */}
      {profileModalProvider && (
        <div
          className="bw-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${profileModalProvider.name} profile`}
          onClick={() => setProfileModalProvider(null)}
        >
          <div className="bw-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="bw-modal-head">
              <div className="bw-provider-row">
                {profileModalProvider.profile_image ? (
                  <img src={profileModalProvider.profile_image} alt="" className="bw-provider-avatar" />
                ) : (
                  <div className="bw-provider-avatar">{(profileModalProvider.name || 'A')[0]}</div>
                )}
                <div>
                  <span className="bw-provider-kicker">
                    {profileModalProvider.is_examiner ? 'Authorised VORT Examiner' : 'Approved Driving Instructor'}
                  </span>
                  <h3 style={{ margin: 0 }}>{displayProviderName(profileModalProvider)}</h3>
                </div>
              </div>
              <button
                type="button"
                className="bw-modal-close"
                aria-label="Close profile"
                onClick={() => setProfileModalProvider(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="bw-modal-body">
              <div className="bw-provider-chips" style={{ marginBottom: '0.85rem' }}>
                {profileModalProvider.experience_years != null && (
                  <li><Briefcase size={13} /> {profileModalProvider.experience_years}+ Years Experience</li>
                )}
                {Boolean(profileModalProvider.wwcc_verified) && (
                  <li className="bw-provider-verified"><ShieldCheck size={13} /> WWCC Verified</li>
                )}
                {profileModalProvider.examiner_accreditation_no && (
                  <li><Award size={13} /> Accreditation #{profileModalProvider.examiner_accreditation_no}</li>
                )}
              </div>

              {profileModalProvider.bio && (
                <div className="bw-modal-section">
                  <h4>About</h4>
                  <p>{profileModalProvider.bio}</p>
                </div>
              )}

              <div className="bw-modal-section">
                <h4>Vehicle &amp; Service Details</h4>
                <p>
                  <strong>Vehicle:</strong> {profileModalProvider.car_model || 'Dual-Control Training Vehicle'}
                  {profileModalProvider.car_year ? ` (${profileModalProvider.car_year})` : ''}{' '}
                  &bull; <strong>Transmission:</strong> {String(profileModalProvider.car_transmission || 'Auto').toUpperCase()}
                </p>
                {profileModalProvider.car_dual_controls !== false && (
                  <p style={{ marginTop: '0.35rem', color: 'var(--color-primary, #1b6c31)', fontWeight: 600 }}>
                    Fitted with certified dual controls &amp; commercial training insurance
                  </p>
                )}
                {profileModalProvider.vehicle_photo_url && (
                  <img
                    src={profileModalProvider.vehicle_photo_url}
                    alt={`${profileModalProvider.name} vehicle`}
                    style={{ marginTop: '0.65rem', width: '100%', maxHeight: '200px', objectFit: 'cover', borderRadius: '10px' }}
                  />
                )}
              </div>

              <div className="bw-modal-section">
                <h4>Languages &amp; Qualifications</h4>
                <p>
                  <strong>Languages:</strong>{' '}
                  {Array.isArray(profileModalProvider.languages) && profileModalProvider.languages.length > 0
                    ? profileModalProvider.languages.join(', ')
                    : typeof profileModalProvider.languages === 'string' && profileModalProvider.languages.trim()
                      ? profileModalProvider.languages
                      : 'English'}
                </p>
                {profileModalProvider.qualifications && (
                  <p style={{ marginTop: '0.35rem' }}>
                    <strong>Qualifications:</strong> {profileModalProvider.qualifications}
                  </p>
                )}
              </div>

              {Array.isArray(profileModalProvider.locations) && profileModalProvider.locations.length > 0 && (
                <div className="bw-modal-section">
                  <h4>Active Service Areas</h4>
                  <div className="bw-map-hubs-row">
                    {profileModalProvider.locations.map((loc) => (
                      <span key={loc.id} className="bw-map-hub-chip">
                        {loc.name} {loc.postcode ? `SA ${loc.postcode}` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="bw-modal-foot">
              <button type="button" className="button button-outline" onClick={() => setProfileModalProvider(null)}>
                Close
              </button>
              <button
                type="button"
                className="button button-primary flash-sweep"
                onClick={() => {
                  onSelectInstructor(profileModalProvider);
                  setProfileModalProvider(null);
                }}
              >
                <CheckCircle2 size={15} /> Choose {displayProviderName(profileModalProvider)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
