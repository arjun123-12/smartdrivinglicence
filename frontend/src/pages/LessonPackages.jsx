import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { packageDuration, packageNeedsConfirmation } from '../utils/packageDisplay';
import packageService from '../services/packageService';
import { extractArray, safeArray } from '../utils/apiHelpers';
import ScrollReveal from '../components/effects/ScrollReveal';
import {
  CheckCircle,
  ArrowRight,
  ChevronDown,
} from 'lucide-react';
import '../styles/packages-page.css';

export default function LessonPackages() {
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('all');
  const [openFaq, setOpenFaq] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        const data = await packageService.getPackages();
        setPackages(extractArray(data));
      } catch (err) {
        console.warn('Lesson packages could not be loaded:', err);
        setPackages([]);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const toggleFaq = (idx) => {
    setOpenFaq((prev) => (prev === idx ? null : idx));
  };

  // Filtered packages
  const filteredPackages = safeArray(packages).filter((pkg) => {
    if (!pkg) return false;
    if (activeFilter === 'fast-track') return Number(pkg.lesson_hours) <= 5;
    if (activeFilter === 'popular') return Boolean(pkg.is_featured);
    if (activeFilter === 'comprehensive') return Number(pkg.lesson_hours) >= 10;
    return true;
  });

  const faqs = [
    {
      q: 'Can I switch instructors if I am not satisfied?',
      a: 'Yes, 100%! We prioritize your comfort and confidence. You can switch to any other accredited instructor across Adelaide at any time directly through your dashboard with zero transfer fees.',
    },
    {
      q: 'How long do I have to use my package lessons?',
      a: 'All lesson packages are valid for 12 months from the date of purchase. You can book and space out your lessons whenever fits your work, study, and life schedule.',
    },
  ];

  return (
    <div className="packages-page">
      {/* 1. HERO SECTION */}
      <section className="pkg-hero premium-page-hero premium-page-hero--road">
        <div className="pkg-hero-bg" aria-hidden="true" />
        <div className="pkg-hero-container">
          <h1 className="pkg-hero-title">
            Flexible Lesson Packages <span>Designed to Pass</span>
          </h1>

          <p className="pkg-hero-desc">
            Compare available lesson packages, including their prices, lesson counts and inclusions.
          </p>

        </div>
      </section>

      {/* 3. PACKAGES GRID WITH GOAL FILTERS */}
      <section style={{ padding: 'clamp(40px, 5vw, 64px) 0' }}>
        <div className="container">
          <div className="pkg-filter-bar">
            <button
              type="button"
              className={`pkg-filter-btn ${activeFilter === 'all' ? 'active' : ''}`}
              onClick={() => setActiveFilter('all')}
            >
              All Packages
            </button>
            <button
              type="button"
              className={`pkg-filter-btn ${activeFilter === 'popular' ? 'active' : ''}`}
              onClick={() => setActiveFilter('popular')}
            >
              Most Popular
            </button>
            <button
              type="button"
              className={`pkg-filter-btn ${activeFilter === 'fast-track' ? 'active' : ''}`}
              onClick={() => setActiveFilter('fast-track')}
            >
              Fast-Track (5 Hours)
            </button>
            <button
              type="button"
              className={`pkg-filter-btn ${activeFilter === 'comprehensive' ? 'active' : ''}`}
              onClick={() => setActiveFilter('comprehensive')}
            >
              Comprehensive (10-20 Hours)
            </button>
          </div>

          {loading ? (
            <div className="flex-center" style={{ minHeight: '300px' }}>
              <div className="loading-spinner" />
            </div>
          ) : (
            <div className="pkg-grid-main">
              {safeArray(filteredPackages).map((pkg, idx) => {
                const confirmDetails = packageNeedsConfirmation(pkg);
                const hourlyRate = Math.round(Number(pkg.current_price || 0) / Math.max(1, Number(pkg.lesson_hours || 1)));
                return (
                  <ScrollReveal key={pkg.id} direction="up" distance={30} delay={idx * 0.08} className="pkg-card-shell" style={{ height: '100%' }}>
                    {pkg.is_featured && (
                      <span className="pkg-badge-top">Top Recommendation</span>
                    )}
                    <div
                      className={`pkg-card-premium flash-sweep flash-sweep--light ${pkg.is_featured ? 'featured' : ''}`}
                      style={{ height: '100%', margin: 0, display: 'flex', flexDirection: 'column' }}
                    >
                      {pkg.is_featured && (
                        null
                      )}

                      <h3 className="pkg-card-title">{pkg.name}</h3>
                      <span className="pkg-card-hours">
                        {confirmDetails ? 'Confirm package details with us' : packageDuration(pkg)}
                      </span>

                      <div className="pkg-card-pricing">
                        <span className="pkg-price-now">{confirmDetails ? 'Ask us' : `$${pkg.current_price}`}</span>
                        {!confirmDetails && Number(pkg.original_price) > Number(pkg.current_price) && (
                          <span className="pkg-price-old">${pkg.original_price}</span>
                        )}
                      </div>
                      {!confirmDetails && <span className="pkg-hourly-rate">
                        ~${hourlyRate}/hour
                        {Number(pkg.original_price) > Number(pkg.current_price) && ` · Save $${Number(pkg.original_price) - Number(pkg.current_price)}`}
                      </span>}

                      <p className="pkg-card-desc">{pkg.short_description}</p>

                      <div className="pkg-inclusions-title">What&apos;s Included:</div>
                      <ul className="pkg-features-list" style={{ flex: 1, marginBottom: '1.5rem' }}>
                        {safeArray(pkg.features).map((f) => (
                          <li key={f.id || f.feature_text} className="pkg-feature-item">
                            <CheckCircle size={15} />
                            <span>{f.feature_text}</span>
                          </li>
                        ))}
                      </ul>

                      <Link
                        to={confirmDetails ? '/contact' : `/book-lesson?package_id=${pkg.id}`}
                        className={`pkg-book-btn flash-sweep ${pkg.is_featured ? 'accent' : 'primary'}`}
                        style={{ marginTop: 'auto' }}
                      >
                        {confirmDetails ? 'Ask About This Package' : 'Book This Package'}
                        <ArrowRight size={16} />
                      </Link>
                    </div>
                  </ScrollReveal>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 6. FAQS ACCORDION */}
      <section style={{ padding: 'clamp(52px, 6vw, 84px) 0', backgroundColor: '#f8fafc' }}>
        <div className="container" style={{ maxWidth: '820px' }}>
          <div style={{ textAlign: 'center', marginBottom: '36px' }}>
            <h2 style={{ fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 850, color: '#1B6C31', margin: '0 0 8px' }}>
              Package Questions Answered
            </h2>
            <p style={{ color: '#64748b', fontSize: '14px', margin: 0 }}>
              Everything you need to know about purchasing, booking, and managing your package hours.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {safeArray(faqs).map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '14px',
                    overflow: 'hidden',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleFaq(idx)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '18px 22px',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      textAlign: 'left',
                      font: 'inherit',
                      color: '#1e293b',
                      fontSize: '15px',
                      fontWeight: 750,
                    }}
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      size={18}
                      color="#64748b"
                      style={{
                        transform: isOpen ? 'rotate(180deg)' : 'none',
                        transition: 'transform 0.2s ease',
                        flexShrink: 0,
                      }}
                    />
                  </button>

                  {isOpen && (
                    <div style={{ padding: '0 22px 18px', color: '#475569', fontSize: '13.5px', lineHeight: 1.65 }}>
                      <p style={{ margin: 0 }}>{faq.a}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. BOTTOM CTA */}
      <section
        style={{
          background: 'linear-gradient(135deg, #09182d 0%, #0d2847 100%)',
          color: '#ffffff',
          padding: 'clamp(52px, 6vw, 76px) 24px',
          textAlign: 'center',
        }}
      >
        <div style={{ maxWidth: '720px', margin: '0 auto' }}>
          <h2 style={{ color: '#ffffff', fontSize: 'clamp(28px, 3.5vw, 40px)', fontWeight: 850, margin: '0 0 16px' }}>
            Ready to Save on Your Driving Lessons?
          </h2>
          <p style={{ color: 'rgba(255, 255, 255, 0.85)', fontSize: '15px', lineHeight: 1.65, margin: '0 0 28px' }}>
            Pick a package today, schedule your lessons online whenever convenient, and learn with Adelaide’s top-rated accredited instructors.
          </p>
          <Link
            to="/book-lesson"
            className="button button-accent button-lg"
            style={{ borderRadius: '9999px', padding: '14px 34px', fontSize: '15.5px', fontWeight: 800 }}
          >
            Explore Lesson Packages & Book <ArrowRight size={18} />
          </Link>
        </div>
      </section>
    </div>
  );
}
