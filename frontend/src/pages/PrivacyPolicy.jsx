import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Database,
  Share2,
  Calendar,
  CreditCard,
  Globe,
  Cpu,
  Users,
  Lock,
  Mail,
  ArrowLeft,
} from 'lucide-react';

export default function PrivacyPolicy() {
  return (
    <div className="public-pattern-surface legal-page">
      {/* Header Hero */}
      <section className="page-header premium-page-hero premium-page-hero--compact premium-page-hero--road">
        <div className="container legal-hero-container">
          <div className="legal-hero-badge">
            <ShieldCheck size={16} className="legal-hero-badge-icon" />
            <span>Privacy &amp; Google Calendar Data Protection</span>
          </div>
          <h1 className="legal-hero-title">A1 Smart Driving Privacy Policy</h1>
          <p className="legal-hero-subtitle">
            <strong>Effective date:</strong> 16 December 2026 &middot; MB &amp; HB GROUP PTY LTD (ABN 92 662 509 720) trading as A1 Smart Driving &middot; Adelaide, South Australia (Australia/Adelaide)
          </p>
        </div>
      </section>

      <div className="container legal-content-container">
        {/* Intro Banner */}
        <div className="card legal-intro-card">
          <p className="legal-intro-text">
            <strong>A1 Smart Driving</strong> is operated by <strong>MB &amp; HB GROUP PTY LTD</strong> (ABN 92 662 509 720), trading as A1 Smart Driving at{' '}
            <a href="https://www.a1smartdriving.com.au" className="legal-link">https://www.a1smartdriving.com.au</a>.
            This Privacy Policy explains how we collect, hold, use, disclose and protect personal information across our website, booking platform, customer dashboard, and driving instructor / VORT examiner portals in South Australia. We manage personal information in accordance with the <strong>Privacy Act 1988 (Cth)</strong> and the <strong>Australian Privacy Principles (APPs)</strong> where they apply to us, and in compliance with the Google API Services User Data Policy for our Google Calendar integration.
          </p>
        </div>

        {/* Section 1: What we collect */}
        <section className="card legal-section-card">
          <div className="legal-section-header">
            <div className="legal-section-icon">
              <Database size={20} />
            </div>
            <h2 className="legal-section-title">1. Personal Information We Collect and How We Collect It</h2>
          </div>

          <p className="legal-text">We collect only the personal information reasonably necessary to operate our driving school, coordinate lessons and Vehicle On Road Tests (VORT), verify accredited instructors and examiners, and meet legal obligations:</p>

          <h3 className="legal-subheading legal-subheading--first">Learners, Customers &amp; Parents / Guardians</h3>
          <ul className="legal-list">
            <li>
              <strong>Contact &amp; account details:</strong>
              {' '}Full name (first and last name), email address,
              mobile phone number, residential or pickup suburb
              and address, securely hashed passwords (where
              applicable), single-use password setup tokens
              and email OTP verification records.
            </li>
          </ul>

          <h3 className="legal-subheading">Driving Instructors &amp; VORT Examiners</h3>
          <ul className="legal-list">
            <li><strong>Application &amp; portal profile:</strong> Name, email, mobile phone number (including SMS OTP and email OTP verification records), professional bio, teaching experience, spoken languages, service suburbs, dual-control vehicle make/model/year/transmission/registration, examiner accreditation number (for VORT examiners), public portrait/vehicle photos, and payout ledger records.</li>
            <li><strong>Identity &amp; accreditation documents:</strong> Working With Children Check (WWCC), driver licence (front and back), and Motor Driving Instructor permit or VORT examiner authorisation uploaded during onboarding or resubmission.</li>
            <li><strong>Google Calendar integration metadata (optional):</strong> When an instructor or examiner connects Google Calendar, the specific OAuth tokens, calendar identifiers, and Free/Busy intervals detailed in Section 3 below.</li>
          </ul>

          <h3 className="legal-subheading">Technical &amp; Security Audit Data</h3>
          <p className="legal-text legal-text--last">
            When accounts, bookings, payments, document reviews, or calendar synchronisations occur, our backend records server-side security audit logs (<code>audit_logs</code> containing action name, user ID, entity reference, IP address, and browser user agent) and transactional email delivery logs (recipient address, template key, subject, delivery status, and error messages if any).
          </p>
        </section>

        {/* Section 2: How we use and share */}
        <section className="card legal-section-card">
          <div className="legal-section-header">
            <div className="legal-section-icon">
              <Share2 size={20} />
            </div>
            <h2 className="legal-section-title">2. How We Use and Share Information</h2>
          </div>
          <p className="legal-text">We use personal information to answer enquiries, schedule and deliver driving lessons and VORT tests, display live instructor/examiner availability, send booking and OTP verification emails or SMS messages, issue single-use password setup links, manage package credit balances, process payments and refunds via Stripe, review instructor compliance documents, detect calendar conflicts or prevent double bookings, and satisfy Australian accounting, safety, insurance, and legal obligations.</p>
          <p className="legal-text legal-text--last">
            We share booking-relevant details strictly on a need-to-know basis: for example, providing your name, contact details, pickup address, and lesson type to your assigned instructor or examiner, sharing payment checkout details with Stripe to process payment, or supplying information to insurers, legal advisers, or South Australian government / regulatory authorities where required or authorised by law. We never sell or rent personal information.
          </p>
        </section>

        {/* Section 3: Google Calendar Integration & Google API User Data Policy */}
        <section className="card legal-section-card legal-section-card--accent" id="google-calendar-privacy">
          <div className="legal-section-header">
            <div className="legal-section-icon legal-section-icon--accent">
              <Calendar size={20} />
            </div>
            <h2 className="legal-section-title">3. Google Calendar Integration &amp; Google API User Data Disclosure</h2>
          </div>

          <p className="legal-text">
            Approved driving instructors and VORT examiners may optionally connect their Google Calendar account inside the Provider Portal to prevent double bookings and automate schedule synchronisation in <code>Australia/Adelaide</code> time. Customers booking on the website never log in with Google Calendar for this feature and never see private calendar details.
          </p>

          <h3 className="legal-subheading legal-subheading--first">Actual Google OAuth 2.0 Scopes Requested</h3>
          <p className="legal-text">We request only the minimum Google Calendar OAuth 2.0 scopes required for two-way schedule safety:</p>
          <ul className="legal-list">
            <li><code>https://www.googleapis.com/auth/calendar.freebusy</code> &mdash; Reads only Free/Busy occupied time intervals from the calendars selected by the instructor or examiner.</li>
            <li><code>https://www.googleapis.com/auth/calendar.calendarlist.readonly</code> &mdash; Retrieves the provider&rsquo;s list of calendars (calendar IDs, titles, access roles, timezone, and primary calendar flag) so the provider can choose which calendars block booking slots, and retrieves the connected Google account email when present on the primary calendar entry.</li>
            <li><code>https://www.googleapis.com/auth/calendar.app.created</code> &mdash; Creates and manages calendars created specifically by A1 Smart Driving (<em>A1 Smart Driving - Driving Lessons</em>, <em>A1 Smart Driving - VORT Tests</em>, and optionally <em>A1 Smart Driving - Availability</em>) along with the website booking events inside those app-created calendars.</li>
          </ul>

          <h3 className="legal-subheading">Google User Data Accessed and Written</h3>
          <ul className="legal-list">
            <li><strong>What we read:</strong> Calendar list metadata (to populate calendar selection checkboxes), connected Google account email address, and RFC3339 <code>start</code>/<code>end</code> Free/Busy intervals over a rolling 14-day window (public holiday group calendars <code>#holiday@group.v.calendar.google.com</code> are automatically excluded from blocking). If a provider opts into Google-managed working hours using the dedicated app calendar <em>A1 Smart Driving - Availability</em>, we read only event start/end time windows in that specific calendar. We <strong>do not</strong> read, import, log, or display private personal event titles, descriptions, attendee lists, attachments, or locations from personal Google Calendars.</li>
            <li><strong>Dedicated booking calendars &amp; booking events:</strong> A1 Smart Driving creates or reuses a dedicated calendar named <em>A1 Smart Driving - Driving Lessons</em> (instructors) or <em>A1 Smart Driving - VORT Tests</em> (examiners) and writes confirmed website bookings only into that calendar. Event content is privacy-minimised: booking reference, service type, suburb or test hub name, date, time (ACST/ACDT), and duration. Payment details, Stripe IDs, customer phone/email credentials, and licence documents are never stored in Google Calendar events.</li>
            <li><strong>Updates &amp; cancellations:</strong> Rescheduling a confirmed booking updates its dedicated Google Calendar event; cancelling a booking deletes that app-created event. External manual edits or deletions made inside Google Calendar on a confirmed booking raise an internal conflict alert for review rather than silently altering paid bookings.</li>
          </ul>

          <h3 className="legal-subheading">Stored Identifiers, Encryption, Sync &amp; Revocation / Deletion</h3>
          <ul className="legal-list">
            <li><strong>Encrypted OAuth token storage:</strong> OAuth 2.0 access tokens and refresh tokens are encrypted at rest in our MySQL database using Laravel&rsquo;s application-key-based <code>encrypted</code> model casting, paired with single-use expiring (10-minute) hashed OAuth <code>state</code> tokens during connection. Tokens are hidden from API responses (<code>$hidden</code>), never sent to customers or admins, and excluded from browser storage.</li>
            <li><strong>Stored calendar metadata:</strong> For connected providers, we store the connected Google account email, token expiry time, connection/sync status, selected calendar IDs, cached calendar list metadata, 14-day rolling Free/Busy interval pairs (<code>start</code>/<code>end</code> timestamps), optional Google availability windows, last sync timestamp, sync errors/conflict notices, and per-booking sync identifiers (<code>google_calendar_id</code>, <code>google_event_id</code>, sync status/timestamp). While database columns exist for optional webhook push channels, active background synchronisation runs via our scheduled server command (<code>google-calendar:sync</code>) and live Free/Busy validation before checkout.</li>
            <li><strong>Disconnecting &amp; deleting Google data:</strong> Providers can click <strong>Disconnect</strong> at any time in Calendar &amp; Availability. Disconnecting sends a token revocation request to Google (<code>https://oauth2.googleapis.com/revoke</code>), clears OAuth access and refresh tokens from our database and cache, and deletes the stored Google account email, cached calendar list, selected calendar IDs, dedicated calendar IDs/names, Free/Busy interval caches, availability caches, channel metadata, last sync timestamp, and sync error records. Existing booking ledger records retain only non-credential booking history (such as historical booking event references) until no longer required for business recordkeeping. Providers can also revoke access anytime in their Google Account Security settings.</li>
            <li><strong>No unrelated sharing or advertising use:</strong> Google Calendar data is never shared with customers (customers see only whether a time slot is open or unavailable), admins never see personal event contents or OAuth tokens, and Google data is never sold or disclosed to third parties, data brokers, or advertising networks.</li>
          </ul>

          <p className="legal-text legal-text--spaced-top">
            Disconnecting Google Calendar stops future synchronisation. Existing booking calendars and events previously created in your Google account may remain until you manually remove them.
          </p>

          <div className="legal-contact-box" style={{ marginTop: '1rem', marginBottom: 0 }}>
            <div className="legal-contact-title">Google API Services User Data Policy (Limited Use Disclosure)</div>
            <p className="legal-text legal-text--last">
              A1 Smart Driving&rsquo;s use and transfer to any other app of information received from Google APIs strictly adheres to the{' '}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="legal-link"
              >
                Google API Services User Data Policy
              </a>
              , including the <strong>Limited Use</strong> requirements. Google Calendar data is used solely to display and synchronise availability and booking events for the connecting instructor or examiner, is never used for targeted advertising, and is never transferred to third parties or used to train generalised AI/ML models.
            </p>
          </div>
        </section>

        {/* Section 4: Payments, Storage, OTP & Hosting */}
        <section className="card legal-section-card">
          <div className="legal-section-header">
            <div className="legal-section-icon">
              <CreditCard size={20} />
            </div>
            <h2 className="legal-section-title">4. Payments, Authentication, Document Storage and Hosting</h2>
          </div>

          <ul className="legal-list">
            <li><strong>Stripe Payment Processing:</strong> Online payments for single lessons, packages, and VORT tests use Stripe Checkout Sessions and server-verified Stripe webhooks. Payment card details are submitted directly to Stripe and are never processed or stored on A1 Smart Driving servers. We store payment references, Stripe Checkout Session / Payment Intent identifiers, currency (AUD), amounts, payment status, and refund transaction records.</li>
            <li><strong>Email &amp; SMS OTP Verification:</strong> Customer identity checks and instructor/examiner email logins send single-use 6-digit OTP verification codes (10-minute validity, maximum 5 attempts, 60-second resend cooldown) and expiring signed password-setup links via configured Laravel SMTP email transport. Instructor/examiner mobile number verification sends a 6-digit OTP (10-minute validity, max 5 attempts) via Twilio SMS when <code>SMS_DRIVER=twilio</code> is enabled (or server logs in non-production environments).</li>
            <li><strong>Accreditation Document &amp; Image Storage:</strong> Private instructor and examiner compliance files (WWCC, driver licence front/back, instructor/examiner permits) are uploaded to restricted private server storage (<code>storage/app/private</code>) and accessed solely by authorised administrators and the owning applicant through authenticated backend routes. Public instructor profile portraits, vehicle/gallery images, and consented Passed Wall photos are stored in public web storage (<code>storage/app/public</code>). Our backend also includes S3-compatible disk configuration (supporting services such as Cloudflare R2 if enabled via deployment storage configuration).</li>
            <li><strong>Hosting &amp; Database Infrastructure:</strong> Our website frontend, Laravel REST API, database queue/scheduled cron synchronisation, and MySQL database are hosted on Hostinger hosting infrastructure.</li>
          </ul>
        </section>

        {/* Section 5: Cookies, Browser Storage, Maps & Analytics */}
        <section className="card legal-section-card">
          <div className="legal-section-header">
            <div className="legal-section-icon">
              <Globe size={20} />
            </div>
            <h2 className="legal-section-title">5. Website Cookies, Browser Storage, Maps and Third-Party Services</h2>
          </div>

          <h3 className="legal-subheading legal-subheading--first">Cookies, Local Storage and Session Storage</h3>
          <ul className="legal-list">
            <li><strong>Essential Session &amp; CSRF Cookies:</strong> Our Laravel backend uses strictly necessary database-backed session cookies (120-minute configured lifetime) and CSRF tokens to maintain secure API communication and portal protection.</li>
            <li><strong>Browser <code>localStorage</code>:</strong> When you sign in as a customer, instructor/examiner, or administrator, we store your Laravel Sanctum authentication token (<code>smartdriving_token</code>) and basic user session object (<code>smartdriving_user</code>) in browser <code>localStorage</code> so your portal stays authenticated until logout or token invalidation (plus an offline fallback cache key if an admin tests custom locations offline).</li>
            <li><strong>Browser <code>sessionStorage</code>:</strong> During multi-step booking, non-sensitive booking selections (current step, selected address/suburb, instructor ID, chosen date/time slot, and chosen lesson/package ID) are temporarily kept in <code>sessionStorage</code> so selections persist if you navigate back or refresh. Sensitive credentials and tokens are never saved in booking draft storage, and the draft clears automatically upon booking confirmation.</li>
          </ul>

          <h3 className="legal-subheading">External Address, Mapping &amp; Font Services</h3>
          <p className="legal-text">
            When searching your pickup suburb or street address in Step 1 of the booking wizard, your address search text (or browser geolocation coordinates only if you explicitly click <em>Use My Current Location</em> and approve your browser&rsquo;s permission prompt) may be queried against Google Maps Places Autocomplete (when Google Maps API keys are active), Esri ArcGIS World Geocoding Service (<code>geocode.arcgis.com</code>), and OpenStreetMap Nominatim (<code>nominatim.openstreetmap.org</code>). Public pages also load Google Fonts (<code>Inter</code> and <code>Plus Jakarta Sans</code>) from Google font servers.
          </p>

          <h3 className="legal-subheading">Analytics and Advertising Pixels</h3>
          <p className="legal-text">
            A1 Smart Driving does <strong>not</strong> run third-party analytics tracking scripts (such as Google Analytics) or social/advertising retargeting pixels (such as Meta Pixel) on this website.
          </p>

          <h3 className="legal-subheading">Overseas Disclosures</h3>
          <p className="legal-text legal-text--last">
            When delivering our services, personal information may be transmitted to or processed on servers located outside Australia operated by our integrated infrastructure and service providers &mdash; including <strong>Google LLC</strong> (Google Calendar APIs, Google Maps, Google Fonts), <strong>Stripe</strong> (payment processing and fraud screening), <strong>Twilio</strong> (SMS OTP delivery when configured), our configured SMTP email relay provider, <strong>Hostinger</strong> hosting/database infrastructure (where hosted outside Australia), and S3-compatible / Cloudflare R2 object storage if configured. Those overseas providers generally handle data across international regions such as the United States and other countries listed in their respective privacy policies. Before relying on third-party integrations, we use providers appropriate for delivering the service you requested.
          </p>
        </section>

        {/* Section 6: Automated Decision Transparency (Dec 2026 Australian Privacy Act Reforms) */}
        <section className="card legal-section-card">
          <div className="legal-section-header">
            <div className="legal-section-icon">
              <Cpu size={20} />
            </div>
            <h2 className="legal-section-title">6. Automated Scheduling and Account Processes</h2>
          </div>
          <p className="legal-text">
            In accordance with Australian Privacy Principle 1 transparency requirements (including automated decision-making disclosures effective from 10 December 2026), we inform you where computer programs materially assist operational decisions using personal information:
          </p>
          <ul className="legal-list">
            <li><strong>Real-time booking eligibility &amp; slot matching:</strong> Our booking engine automatically evaluates your selected pickup suburb, chosen service duration, instructor service areas and transmission/examiner accreditation, active working shifts, existing bookings, temporary checkout holds, minimum notice hours, travel buffers, and synced Google Calendar Free/Busy intervals to determine which appointment slots can be booked.</li>
            <li><strong>Checkout hold &amp; package credit ledger rules:</strong> Server-side rules automatically hold uncompleted checkout slots for 30 minutes before releasing them, reserve package minutes upon booking confirmation, deduct minutes on lesson completion, and trigger OTP attempt locks after 5 incorrect verification tries within 10 minutes.</li>
            <li><strong>Human review right:</strong> Accreditation approval for instructors/examiners, refund requests, and conflict resolution always involve human review. If you believe an automated slot check, OTP lock, or credit calculation affected you unfairly, please contact us for prompt manual assistance.</li>
          </ul>
        </section>

        {/* Section 7: Young Learners, Marketing & Security */}
        <section className="card legal-section-card">
          <div className="legal-section-header">
            <div className="legal-section-icon">
              <Users size={20} />
            </div>
            <h2 className="legal-section-title">7. Young Learners, Promotional Media and Marketing</h2>
          </div>
          <p className="legal-text">
            Where a learner is under 18 and cannot give informed consent, we seek consent from a parent or legal guardian. We ask for separate permission before publishing an identifiable learner&rsquo;s name, photo, testimonial, or VORT pass result on our website (such as our Passed Wall) or social channels. Giving promotional permission is optional, does not affect lesson availability, and may be withdrawn at any time.
          </p>
          <p className="legal-text legal-text--last">
            We send transactional emails and SMS messages needed to verify your account, confirm bookings, issue password setup links, or provide schedule updates. If we send marketing communications, we will obtain consent, clearly identify A1 Smart Driving as the sender, and include a working opt-out/unsubscribe option actioned within five working days.
          </p>
        </section>

        {/* Section 8: Storage, Security & Retention */}
        <section className="card legal-section-card">
          <div className="legal-section-header">
            <div className="legal-section-icon">
              <Lock size={20} />
            </div>
            <h2 className="legal-section-title">8. Security Measures and Data Retention</h2>
          </div>
          <p className="legal-text">
            We apply reasonable technical and organisational safeguards matched to the data our system holds: HTTPS transport, Sanctum token authentication, role-based access control separating customers, instructors/examiners, and administrators, bcrypt password hashing, encrypted database storage for Google OAuth tokens, webhook cryptographic signature verification for Stripe, single-use expiring tokens for password setup and OAuth state validation, and private file storage restrictions for accreditation documents. No internet transmission is guaranteed 100% immune from risk, and if an eligible data breach occurs we assess it and notify affected individuals and the OAIC where required by law.
          </p>
          <p className="legal-text legal-text--last">
            We retain personal information for as long as needed to deliver active bookings or unused package credits, maintain verified instructor/examiner compliance status, resolve disputes or refunds, and comply with Australian tax, accounting, and legal obligations. Admin archive actions preserve financial and booking audit trails while hiding records from active lists; Google Calendar OAuth tokens and cached calendar lists/busy intervals are cleared upon disconnection as described in Section 3. When information is no longer needed and not required to be kept by law, we take reasonable steps to delete or de-identify it.
          </p>
        </section>

        {/* Section 9: Access, Correction, Complaints & Contact */}
        <section className="card legal-section-card legal-section-card--last">
          <div className="legal-section-header">
            <div className="legal-section-icon">
              <Mail size={20} />
            </div>
            <h2 className="legal-section-title">9. Access, Correction, Privacy Complaints and Contact Details</h2>
          </div>
          <p className="legal-text">
            You may request access to, correction of, or deletion/de-identification of personal information we hold about you (or ask any question about this Privacy Policy or our Google Calendar integration) by contacting us directly:
          </p>

          <div className="legal-contact-box">
            <div className="legal-contact-title">A1 Smart Driving &mdash; Privacy Contact</div>
            <div className="legal-contact-details">
              <div><strong>Legal Entity:</strong> MB &amp; HB GROUP PTY LTD (ABN 92 662 509 720)</div>
              <div><strong>Trading Name:</strong> A1 Smart Driving</div>
              <div><strong>Email:</strong> <a href="mailto:enquiries@a1smartdriving.com.au" className="legal-link">enquiries@a1smartdriving.com.au</a></div>
              <div><strong>Phone:</strong> <a href="tel:0430580111" className="legal-link">0430 580 111</a></div>
              <div><strong>Website:</strong> <a href="https://www.a1smartdriving.com.au" className="legal-link">https://www.a1smartdriving.com.au</a> (<Link to="/contact" className="legal-link">Contact Form</Link>)</div>
              <div><strong>Location &amp; Hours:</strong> Adelaide, South Australia (Australia/Adelaide) &middot; Mon&ndash;Sun: 7:00 AM &ndash; 7:00 PM</div>
            </div>
          </div>

          <p className="legal-text legal-text--last">
            We may need to verify your identity (or authority to act for another person) before releasing or updating personal records. We will respond in writing within a reasonable timeframe. If your privacy complaint remains unresolved and the Privacy Act applies, you may contact the{' '}
            <a
              href="https://www.oaic.gov.au/privacy/privacy-complaints"
              target="_blank"
              rel="noopener noreferrer"
              className="legal-link"
            >
              Office of the Australian Information Commissioner (OAIC)
            </a>
            . We publish any updates to this Privacy Policy at <code>/privacy</code> with an updated effective date.
          </p>
        </section>

        <div className="legal-back-wrap">
          <Link to="/" className="button button-primary legal-back-button">
            <ArrowLeft size={16} /> Back to Home Page
          </Link>
        </div>
      </div>
    </div>
  );
}
