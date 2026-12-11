import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import bookingService from '../services/bookingService';
import packageService from '../services/packageService';
import { packageDuration, packageNeedsConfirmation } from '../utils/packageDisplay';
import { displayProviderName } from '../utils/providerDisplay';
import { answeredFaqs } from '../utils/faqAnswers';
import api from '../services/api';
import { extractArray, safeArray } from '../utils/apiHelpers';
import {

  mockTestimonials,

} from '../services/mockData';
import Hero from '../components/home/Hero';
import StatCounter from '../components/home/StatCounter';
import AreasWeServeGrid from '../components/home/AreasWeServeGrid';
import TrustedAboutSection from '../components/home/TrustedAboutSection';
import BentoServices from '../components/home/BentoServices';
import WhyChooseAlternating from '../components/home/WhyChooseAlternating';
import RoadJourney from '../components/home/RoadJourney';
import InfiniteMarquee from '../components/home/InfiniteMarquee';
import OldWayVsNewWay from '../components/home/OldWayVsNewWay';
import PassedWall from '../components/home/PassedWall';
import StudentStories from '../components/home/StudentStories';
import WhyPreVort from '../components/home/WhyPreVort';
import FaqSection from '../components/home/FaqSection';
import ImportantInfo from '../components/home/ImportantInfo';
import SectionHeading from '../components/typography/SectionHeading';
import TiltCard from '../components/effects/TiltCard';
import ScrollReveal from '../components/effects/ScrollReveal';
import MagneticButton from '../components/effects/MagneticButton';
import {
  Car,
  Calendar,
  CheckCircle,
  MapPin,
  ShieldCheck,
  Star,
  Users,
  ArrowRight,
  Sparkles,
  Phone,
  HelpCircle,
  Clock,
  Award,
} from 'lucide-react';

export default function Home() {

  // Search widget states
  const [locations, setLocations] = useState([]);
  const [services, setServices] = useState([]);
  const [packages, setPackages] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [testimonials, setTestimonials] = useState([]);
  const [faqs, setFaqs] = useState([]);
  const [heroConfig, setHeroConfig] = useState({});

  const [searchLocation, setSearchLocation] = useState('');
  const [pinnedAddress, setPinnedAddress] = useState('');

  useEffect(() => {
    async function loadData() {
      try {
        const results = await Promise.allSettled([
          bookingService.getLocations({}, { allowMock: false }),
          bookingService.getServices({ allowMock: false }),
          packageService.getPackages(),
          api.get('/instructors', { skipDemoAuth: true }),
          api.get('/testimonials'),
          api.get('/faqs', { skipDemoAuth: true }),
          bookingService.getPublicSettings(),
        ]);

        const locs = results[0].status === 'fulfilled' ? extractArray(results[0].value) : [];
        const servs = results[1].status === 'fulfilled' ? extractArray(results[1].value) : [];
        const pkgs = results[2].status === 'fulfilled' ? extractArray(results[2].value) : [];
        const instrs = results[3].status === 'fulfilled' ? extractArray(results[3].value) : [];
        const tests = results[4].status === 'fulfilled' ? extractArray(results[4].value, mockTestimonials) : mockTestimonials;
        const fqs = results[5].status === 'fulfilled' ? extractArray(results[5].value) : [];
        const pubSettings = results[6].status === 'fulfilled' ? (results[6].value || {}) : {};

        setLocations(locs);
        if (locs.length > 0) {
          const defaultLoc =
            locs.find((l) => l.name?.toLowerCase().trim() === 'adelaide') ||
            locs.find((l) => !l.is_test_centre) ||
            locs[0];
          if (defaultLoc) {
            const defaultLabel = [
              defaultLoc.name,
              [defaultLoc.state || 'SA', defaultLoc.postcode].filter(Boolean).join(' '),
            ]
              .filter(Boolean)
              .join(', ');
            setSearchLocation((prev) => prev || String(defaultLoc.id));
            setPinnedAddress((prev) => prev || defaultLabel);
          }

          if (navigator.geolocation && navigator.permissions?.query) {
            navigator.permissions.query({ name: 'geolocation' }).then((perm) => {
              if (perm.state !== 'granted') return;
              navigator.geolocation.getCurrentPosition(
                async (pos) => {
                  const { latitude, longitude } = pos.coords;
                  if (latitude < -38.5 || latitude > -26.0 || longitude < 129.0 || longitude > 141.0) {
                    return;
                  }
                  try {
                    const geoRes = await fetch(
                      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}&addressdetails=1`,
                      { headers: { Accept: 'application/json' } }
                    );
                    if (!geoRes.ok) return;
                    const geoData = await geoRes.json();
                    const addr = geoData?.address || {};
                    const suburb = addr.suburb || addr.town || addr.city_district || addr.village || addr.city || '';
                    const postcode = addr.postcode || '';
                    const matched = locs.find(
                      (loc) => loc.name?.trim().toLowerCase() === suburb.trim().toLowerCase()
                        && (!postcode || String(loc.postcode || '') === String(postcode))
                    ) || locs.find((loc) => loc.name?.trim().toLowerCase() === suburb.trim().toLowerCase());
                    if (matched) {
                      const road = [addr.house_number, addr.road].filter(Boolean).join(' ');
                      const label = [road, `${suburb} ${addr.state_code || 'SA'} ${postcode}`.trim()].filter(Boolean).join(', ');
                      setSearchLocation(String(matched.id));
                      setPinnedAddress(label || matched.name);
                    }
                  } catch {
                    // Keep clean Adelaide default if reverse geocoding is unavailable
                  }
                },
                () => {},
                { maximumAge: 300000, timeout: 6000 }
              );
            }).catch(() => {});
          }
        }
        setServices(servs);
        setPackages(pkgs);
        setInstructors(instrs.slice(0, 4));
        setTestimonials(tests.slice(0, 3));
        setFaqs(answeredFaqs(fqs).slice(0, 6));
        setHeroConfig(pubSettings);

      } catch (err) {
        console.warn('Home page loadData caught error, using fallbacks:', err);
        setLocations([]);
        setServices([]);
        setPackages([]);
        setInstructors([]);
        setTestimonials(mockTestimonials.slice(0, 3));
        setFaqs([]);
        setHeroConfig({});
      }
    }
    loadData();
  }, []);

  return (
    <div className="home-page">
      {/* 1. HERO SECTION */}
      <Hero
        locations={locations}
        searchLocation={searchLocation}
        setSearchLocation={setSearchLocation}
        pinnedAddress={pinnedAddress}
        setPinnedAddress={setPinnedAddress}
        heroConfig={heroConfig}
      />

      {/* 2. ANIMATED STATISTICS & TRUST INDICATORS */}
      <StatCounter />

      {/* 3. AREAS WE SERVE ACROSS ADELAIDE & DIT TEST HUBS */}
      <AreasWeServeGrid locations={locations} />

      {/* 4. TRUSTED ABOUT INTRO WITH FLOATING EXPERIENCE BADGE */}
      <TrustedAboutSection />

      {/* 5. MODERN BENTO GRID DRIVING SERVICES */}
      <BentoServices services={services} />

      {/* 6. WHY CHOOSE A1 SMART DRIVING (ALTERNATING 01-06 PILLARS) */}
      <WhyChooseAlternating />

      {/* 7. OLD WAY VS A1 SMART DRIVING WAY COMPARISON */}
      <OldWayVsNewWay />

      {/* 5. SCROLL-DRIVEN 4-STEP ADELAIDE ROAD JOURNEY */}
      <RoadJourney />

      {/* 6. PASSED WITH A1 SMART DRIVING WALL & 3D TROPHY */}
      <PassedWall />

      {/* 7. INFINITE STUDENT PASS MARQUEE */}
      <InfiniteMarquee />

      {/* 4. WHAT IS A VORT? */}

      {/* 5. REAL SUCCESS STORIES FROM OUR STUDENTS */}
      <StudentStories />

      {/* 6. WHY CHOOSE PREVORT WARMUP + VORT? */}
      <WhyPreVort />

      {/* 4. POPULAR LESSON PACKAGES */}
      <section className="section">
        <div className="container">
          <SectionHeading
            eyebrow="Save with Package Bundles"
            eyebrowIcon={Award}
            liveDot={true}
            title="South Australia Lesson Packages"
            highlightWord="Lesson Packages"
            subtitle="Compare package hours, pre-test warmups, and VORT exam inclusions. Backed by our high pass rate guarantee."
            theme="light"
            size="lg"
          />

          <div className="grid grid-4 home-packages-grid">
            {safeArray(packages).map((pkg, idx) => (
              <ScrollReveal key={pkg.id} direction="up" distance={30} delay={idx * 0.08}>
                <TiltCard maxTilt={8} scale={1.02}>
                  <Link
                    to={packageNeedsConfirmation(pkg) ? '/contact' : `/book-lesson?package_id=${pkg.id}`}
                    className={`package-card card home-package-link flash-sweep flash-sweep--light ${pkg.is_featured ? 'featured' : ''}`}
                    aria-label={`Select ${pkg.name}`}
                  >
                    <div className="card-body home-package-body">
                      <div className="home-package-badge-slot">
                        {pkg.is_featured ? <span className="package-badge">Most Popular</span> : null}
                      </div>
                      <h3 className="home-package-title">{pkg.name}</h3>
                      <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                        {packageNeedsConfirmation(pkg) ? 'Confirm package details with us' : packageDuration(pkg)}
                      </div>

                      <div className="package-price">
                        {packageNeedsConfirmation(pkg) ? 'Ask us' : `$${pkg.current_price}`}
                        {!packageNeedsConfirmation(pkg) && Number(pkg.original_price) > Number(pkg.current_price) && (
                          <span className="package-price-original">${pkg.original_price}</span>
                        )}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Includes GST & Dual-Control Car</div>

                      <p style={{ fontSize: 'var(--font-size-xs)', margin: '1rem 0', color: 'var(--color-text)' }}>
                        {pkg.short_description}
                      </p>

                      <ul className="package-features" style={{ marginBottom: '1.5rem', flex: 1 }}>
                        {safeArray(pkg.features).map((f) => (
                          <li key={f.id || f.feature_text}>
                            <CheckCircle size={15} color={f.is_highlighted ? 'var(--color-secondary)' : 'var(--color-success)'} style={{ flexShrink: 0 }} />
                            <span>{f.feature_text}</span>
                          </li>
                        ))}
                      </ul>

                    </div>
                  </Link>
                </TiltCard>
              </ScrollReveal>
            ))}
          </div>

          <div style={{ textAlign: 'center', marginTop: '2.5rem' }}>
            <Link to="/first-lesson" className="button button-outline button-lg">
              Estimate your path to P-plates <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>

      {/* 4. VERIFIED INSTRUCTORS & EXAMINERS */}
      {instructors.length > 0 && <section className="section section-subtle">
        <div className="container">
          <SectionHeading
            eyebrow="Qualified Professionals"
            eyebrowIcon={ShieldCheck}
            liveDot={true}
            title="Meet Our Adelaide Instructors & Examiners"
            highlightWord="Instructors & Examiners"
            subtitle="All instructors hold current South Australian Motor Driving Instructor licenses, Working with Children clearances, and dual-controlled 5-star ANCAP vehicles."
            theme="light"
            size="lg"
          />

          <div className="grid grid-4">
            {safeArray(instructors).map((inst, idx) => (
              <ScrollReveal key={inst.id} direction="up" distance={30} delay={idx * 0.08}>
                <TiltCard maxTilt={8} scale={1.02} style={{ height: '100%' }}>
                  <div className="instructor-card card" style={{ height: '100%', margin: 0, display: 'flex', flexDirection: 'column' }}>
                    {inst.profile_image && <img
                      src={inst.profile_image}
                      alt=""
                      style={{ width: '96px', height: '96px', borderRadius: '50%', objectFit: 'cover', marginBottom: '1rem', border: '3px solid #ffffff', boxShadow: 'var(--shadow-sm)' }}
                    />}
                    <h4 style={{ marginBottom: '0.25rem' }}>{displayProviderName(inst.name)}</h4>
                    <div style={{ marginBottom: '0.75rem' }}>
                      {inst.is_examiner ? (
                        <span className="badge badge-success">Authorised VORT Examiner</span>
                      ) : (
                        <span className="badge badge-info">Accredited Instructor</span>
                      )}
                    </div>

                    <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', marginBottom: '1rem', flex: 1 }}>
                      {inst.bio}
                    </p>

                    <div style={{ width: '100%', fontSize: 'var(--font-size-xs)', borderTop: '1px solid var(--color-border)', paddingTop: '0.75rem', marginBottom: '1rem', textAlign: 'left' }}>
                      <div><strong>Vehicle:</strong> {inst.car_model || 'Dual Control Car'} (Automatic)</div>

                    </div>

                    <Link to={`${inst.is_examiner ? '/book-test' : '/book-lesson'}?instructor_id=${inst.id}`} className="button button-outline button-sm button-full" style={{ marginTop: 'auto' }}>
                      Book with {displayProviderName(inst.name).split(' ')[0] || 'Instructor'}
                    </Link>
                  </div>
                </TiltCard>
              </ScrollReveal>
            ))}
          </div>

          <div style={{ textAlign: 'center', marginTop: '2rem' }}>
            <Link to="/instructors" className="button button-outline">
              View All Instructors & Test Hubs <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>}

      {/* 8. FREQUENTLY ASKED QUESTIONS */}
      <FaqSection faqs={faqs} />

      {/* 9. IMPORTANT INFORMATION */}
      <ImportantInfo />

      {/* 7. BOTTOM CTA */}
      <section className="section" style={{ textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
        <div className="container" style={{ maxWidth: '820px' }}>
          <ScrollReveal direction="scale" distance={30}>
            <TiltCard maxTilt={6} scale={1.01}>
              <div
                style={{
                  background: 'linear-gradient(135deg, rgba(27, 108, 49, 0.95) 0%, rgba(13, 38, 69, 0.95) 100%)',
                  padding: '3.5rem 2rem',
                  borderRadius: '24px',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  boxShadow: 'var(--shadow-3d-floating)',
                }}
              >
                <SectionHeading
                  eyebrow="South Australia Official Test Pathway"
                  eyebrowIcon={Sparkles}
                  liveDot={true}
                  title="Ready to Get Your P-Plates?"
                  highlightWord="P-Plates?"
                  highlightVariant="emerald"
                  subtitle="Book your driving lesson or official South Australian VORT test online today. Instant real-time confirmation with accredited examiners."
                  theme="dark"
                  size="lg"
                  underline={true}
                  style={{ marginBottom: '2.5rem' }}
                />
                <div style={{ display: 'flex', gap: '1.25rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                  <MagneticButton as={Link} to="/contact" variant="outline" style={{ background: 'rgba(255, 255, 255, 0.1)', borderColor: 'rgba(255, 255, 255, 0.3)' }}>
                    <Phone size={18} />
                    <span>Contact Support</span>
                  </MagneticButton>
                </div>
              </div>
            </TiltCard>
          </ScrollReveal>
        </div>
      </section>
      <nav className="home-mobile-booking" aria-label="Book a driving service">
        <Link className="button button-primary flash-sweep" to="/book-lesson">Book a Lesson</Link>
        <Link className="button button-outline" to="/book-test">Book a VORT</Link>
      </nav>
    </div>
  );
}

