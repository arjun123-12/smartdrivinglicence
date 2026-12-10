import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MapPin } from 'lucide-react';
import { safeArray } from '../../utils/apiHelpers';
import '../../styles/team-inspired-sections.css';

export default function AreasWeServeGrid({ locations = [] }) {
  const displayAreas = safeArray(locations).slice(0, 2);
  if (!displayAreas.length) return null;

  return (
    <section className="sd-tr-areas" aria-label="Adelaide areas and DIT test hubs we serve">
      <svg
        className="sd-tr-areas-dots"
        width="100"
        height="64"
        viewBox="0 0 100 64"
        fill="#1B6C31"
        aria-hidden="true"
      >
        {[8, 24, 40, 56].map((cy) =>
          [8, 24, 40, 56, 72, 88].map((cx) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.2" />
          ))
        )}
      </svg>

      <div className="container">
        <div className="sd-tr-areas-header">
          <div className="sd-tr-eyebrow">
            <span className="sd-tr-eyebrow-line" aria-hidden="true" />
            <span className="sd-tr-eyebrow-text">Areas We Serve</span>
            <span className="sd-tr-eyebrow-line" aria-hidden="true" />
          </div>
          <h2 className="sd-tr-areas-title">
            Find Instructors &amp; VORT Hubs <span>Across Adelaide</span>
          </h2>
          <p className="sd-tr-areas-sub">
            Select your suburb or South Australian DIT test hub to view live instructor availability right away.
          </p>
        </div>

        <div
          className="sd-tr-areas-grid"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', maxWidth: '640px', marginInline: 'auto' }}
        >
          {displayAreas.map((loc) => {
            const targetPath = loc.is_test_centre ? '/book-test' : '/book-lesson';
            return (
              <Link
                key={loc.id || loc.name}
                to={`${targetPath}?location_id=${loc.id}`}
                className="sd-tr-area-card"
              >
                <div className="sd-tr-area-left">
                  <span className="sd-tr-area-pin" aria-hidden="true">
                    <MapPin size={17} />
                  </span>
                  <div>
                    <span className="sd-tr-area-name">{loc.name}</span>
                    <span className="sd-tr-area-meta">
                      {loc.state || 'SA'} {loc.postcode || ''}
                    </span>
                  </div>
                </div>
                {Boolean(loc.is_test_centre) ? (
                  <span className="sd-tr-area-hub">DIT Hub</span>
                ) : (
                  <ArrowRight size={15} className="sd-tr-area-arrow" aria-hidden="true" />
                )}
              </Link>
            );
          })}
        </div>

        <div className="sd-tr-areas-cta">
          <Link to="/locations" className="button button-outline">
            Explore All South Australia Locations <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </section>
  );
}
