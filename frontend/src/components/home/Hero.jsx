import React, { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { matchBookingLocation } from '../../utils/matchBookingLocation';

import {
  ShieldCheck,
  MapPin,
  CalendarDays,
  ArrowRight,
  ArrowUpRight,
  GraduationCap,
  CarFront,
  Layers3,
  UsersRound,
  Headphones,
  Rocket,
  Star,
} from 'lucide-react';

import '../../styles/hero.css';

const LocationPickerMap = lazy(() => import('../booking/LocationPickerMap'));

export default function Hero({
  locations = [],
  searchLocation = '',
  setSearchLocation = () => { },
  pinnedAddress = '',
  setPinnedAddress = () => { },
  heroConfig = {},
}) {
  const isEnabled = ![
    false,
    0,
    '0',
    'false',
  ].includes(heroConfig?.hero_search_enabled);

  const selectedLocationObj = (Array.isArray(locations) ? locations : []).find(
    (loc) => loc.id?.toString() === searchLocation?.toString()
  );

  const handleHeroMapSelect = (address, meta) => {
    const location = matchBookingLocation(locations, meta);
    setPinnedAddress(address || '');
    setSearchLocation(location ? String(location.id) : '');
  };

  const tabQueryParams = new URLSearchParams();
  if (selectedLocationObj) tabQueryParams.set('location_id', String(selectedLocationObj.id));
  const tabQueryStr = tabQueryParams.toString() ? `?${tabQueryParams.toString()}` : '';
  const selectedTestCentre = selectedLocationObj?.is_test_centre;
  const continuePath = selectedTestCentre ? '/book-test' : '/book-lesson';

  const benefits = [
    {
      icon: Rocket,
      title: 'Get Started Fast',
      description: 'Easy online booking',
    },
    {
      icon: UsersRound,
      title: 'Local Instructors',
      description: 'Friendly, patient and local',
    },
    {
      icon: ShieldCheck,
      title: 'Test Ready Support',
      description: 'Lessons and practical preparation',
    },
    {
      icon: Headphones,
      title: 'Local Adelaide Service',
      description: 'Across multiple locations',
    },
  ];

  return (
    <section className="sd-hero-v2">

      {/* =================================
          MAIN HERO BANNER
      ================================= */}

      <div className="sdh-banner">

        {/* Background Elements */}

        <div
          className="sdh-photo"
          aria-hidden="true"
        />

        <div
          className="sdh-overlay"
          aria-hidden="true"
        />

        <div
          className="sdh-road-shape"
          aria-hidden="true"
        />

        <div
          className="sdh-bottom-shape"
          aria-hidden="true"
        />

        <div className="sdh-container sdh-main-grid">

          {/* LEFT CONTENT */}

          <div className="sdh-content">

            <div className="sdh-eyebrow">
              <span className="sdh-eyebrow-line" />
              ADELAIDE DRIVING SCHOOL
            </div>

            <h1 className="sdh-title sdh-title-3d">
              <span className="sdh-heading-row sdh-row-1">Your Road to</span>
              <span className="sdh-heading-row sdh-row-2">Driving Confidence</span>
              <span className="sdh-heading-row sdh-row-3">
                <span>Starts Here.</span>
                <span className="sdh-title-underline" aria-hidden="true" />
              </span>
            </h1>

            <div
              className="sdh-title-line"
              aria-hidden="true"
            />

            <p className="sdh-description">
              Book driving lessons and VORT tests online.
              Discover local instructors, compare services,
              and find a convenient time to get on the road
              across Adelaide.
            </p>

            {/* Trust Features */}

            <div className="sdh-trust">

              <div className="sdh-trust-item">
                <span className="sdh-trust-icon">
                  <ShieldCheck size={23} />
                </span>

                <div>
                  <strong>Driving</strong>
                  <span>Instructors</span>
                </div>
              </div>

              <div className="sdh-trust-item">
                <span className="sdh-trust-icon">
                  <CalendarDays size={23} />
                </span>

                <div>
                  <strong>Flexible</strong>
                  <span>Scheduling</span>
                </div>
              </div>

              <div className="sdh-trust-item">
                <span className="sdh-trust-icon">
                  <MapPin size={23} />
                </span>

                <div>
                  <strong>Local</strong>
                  <span>Adelaide Support</span>
                </div>
              </div>

            </div>

            {/* CTA Buttons */}

            <div className="sdh-actions">

              {isEnabled ? (
                <a href="#home-booking-search" className="sdh-btn sdh-btn-primary flash-sweep">
                  <MapPin size={20} aria-hidden="true" />
                  <span>Find bookings near you</span>
                  <ArrowRight size={20} aria-hidden="true" />
                </a>
              ) : (
                <Link to="/book-test" className="sdh-btn sdh-btn-primary flash-sweep">
                  <CalendarDays size={20} aria-hidden="true" />
                  <span>Book a VORT Test</span>
                  <ArrowRight size={20} aria-hidden="true" />
                </Link>
              )}

              <Link
                to="/book-lesson"
                className="sdh-btn sdh-btn-outline"
              >
                <CarFront size={21} />

                <span>Explore Driving Lessons</span>
              </Link>

            </div>

            {/* Social Proof Trust Row */}
            <div className="sdh-proof-row" aria-label="Verified student rating 4.9 out of 5">
              <div className="sdh-avatar-stack" aria-hidden="true">
                <span className="sdh-avatar-circle">AK</span>
                <span className="sdh-avatar-circle">JL</span>
                <span className="sdh-avatar-circle">SM</span>
                <span className="sdh-avatar-circle">RB</span>
                <span className="sdh-avatar-circle">KT</span>
                <span className="sdh-avatar-plus">+</span>
              </div>
              <div className="sdh-proof-copy">
                <div className="sdh-proof-stars" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((idx) => (
                    <Star key={idx} size={14} fill="#f59e0b" color="#f59e0b" />
                  ))}
                  <span className="sdh-proof-score">4.9 / 5</span>
                </div>
                <div className="sdh-proof-label">Your Trust Means Everything · 1,200+ Adelaide Passes</div>
              </div>
            </div>

          </div>

          {/* RIGHT VISUAL AREA */}

          <div className="sdh-visual">

            <Link
              to="/how-it-works"
              className="sdh-glass-card"
            >

              <div className="sdh-glass-icon">
                <GraduationCap size={28} strokeWidth={1.8} />
              </div>

              <div className="sdh-glass-content">

                <span>YOUR DRIVING JOURNEY</span>

                <h2>Prepare. Practise. Drive.</h2>

                <p>
                  Find the right service and take the next
                  step towards becoming a confident driver.
                </p>

              </div>

              <div className="sdh-glass-arrow">
                <ArrowUpRight size={20} />
              </div>

            </Link>

            <div
              className="sdh-image-caption"
              aria-hidden="true"
            >
              <span />
              YOUR JOURNEY. YOUR PACE.
            </div>

          </div>

        </div>

      </div>

      {/* =================================
          FLOATING BOOKING PANEL
      ================================= */}

      <div
        className={`sdh-container sdh-booking-wrapper ${!isEnabled ? 'sdh-no-booking' : ''
          }`}
      >

        {isEnabled && (
          <div id="home-booking-search" className="sdh-booking" tabIndex={-1}>
            <h2 className="sdh-booking-title">Find bookings near you</h2>

            {/* Booking Navigation Tabs */}

            <div className="sdh-booking-tabs">

              <Link
                to={`/book-lesson${tabQueryStr}`}
                className="sdh-tab"
              >
                <CarFront size={21} />
                <span>Book a Driving Lesson</span>
              </Link>

              <Link
                to={`/book-test${tabQueryStr}`}
                className="sdh-tab"
              >
                <CalendarDays size={21} />
                <span>Book a VORT Test</span>
              </Link>

              <Link
                to="/lesson-packages"
                className="sdh-tab"
              >
                <Layers3 size={21} />
                <span>Explore Packages</span>
              </Link>

            </div>

            <div className="sdh-booking-form">
              <div className="sdh-booking-map-col">
                <Suspense
                  fallback={
                    <div
                      className="skeleton-shimmer"
                      style={{ height: '56px', borderRadius: '10px', border: '1px solid #d7e0dc' }}
                    />
                  }
                >
                  <LocationPickerMap
                    compact={true}
                    selectedLocation={selectedLocationObj}
                    bookingLocations={locations}
                    pickupAddress={selectedLocationObj ? pinnedAddress : ''}
                    onSelectAddress={handleHeroMapSelect}
                  />
                </Suspense>
                <div className="sdh-map-next">
                  <div role="status" aria-live="polite">
                    {selectedLocationObj ? (
                      <>
                        <strong>Selected location</strong>
                        <p>{pinnedAddress || selectedLocationObj.name}</p>
                      </>
                    ) : (
                      <p>{pinnedAddress
                        ? 'This address is outside our listed booking locations. Search for a nearby suburb or test centre.'
                        : 'Search and select a suburb or test centre to continue.'}</p>
                    )}
                  </div>
                  {selectedLocationObj && (
                    <Link
                      to={`${continuePath}${tabQueryStr}#booking-location`}
                      state={{ homepageAddress: { locationId: String(selectedLocationObj.id), address: pinnedAddress } }}
                      className="button button-primary sdh-map-next-button flash-sweep"
                    >
                      Continue to booking
                      <ArrowRight size={17} aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </div>
            </div>

          </div>
        )}

        {/* =================================
            BOTTOM BENEFITS
        ================================= */}

        <div className="sdh-benefits">

          {benefits.map((item) => {
            const Icon = item.icon;

            return (
              <div
                className="sdh-benefit"
                key={item.title}
              >

                <span className="sdh-benefit-icon">
                  <Icon size={27} strokeWidth={1.8} />
                </span>

                <div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </div>

              </div>
            );
          })}

        </div>

      </div>

    </section>
  );
}
