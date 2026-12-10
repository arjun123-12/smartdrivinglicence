import React from 'react';

export default function PrivacyPolicy() {
  return (
    <div className="public-pattern-surface legal-page">
      <section className="page-header premium-page-hero premium-page-hero--compact">
        <div className="container legal-hero-container">
          <h1 className="legal-hero-title">A1 Smart Driving Privacy Policy</h1>
          <p className="legal-hero-subtitle"><strong>Effective date</strong> [Insert publication date]</p>
        </div>
      </section>

      <div className="container legal-content-container">
        <div className="card legal-intro-card">
          <p className="legal-intro-text">A1 Smart Driving is operated by [legal entity name], trading as A1 Smart Driving. This policy explains how we handle personal information when you visit our website, contact us, book or attend a driving lesson, or deal with us on behalf of a learner in Adelaide. We comply with applicable Australian privacy laws, including the Privacy Act 1988 (Cth) and the Australian Privacy Principles where they apply to us.</p>
        </div>

        <section className="card legal-section-card">
          <h2 className="legal-section-title">What we collect and how we collect it</h2>
          <p className="legal-text">We collect the information we need to respond to your enquiry or provide your requested service. This may include:</p>
          <ul className="legal-text" style={{ paddingInlineStart: '1.5rem', listStyleType: 'disc' }}>
            <li>Your name, phone number or email, suburb, preferred pickup location and lesson availability.</li>
            <li>Your booking details, communications with us, driving experience, lesson progress and instructor feedback.</li>
            <li>Your learner’s permit or licence status and, when needed, details from the document to verify that you can legally drive during a lesson. Please bring the relevant document to your lesson and keep licence numbers, document images and health information out of public enquiry forms.</li>
            <li>Your parent’s or guardian’s contact details if they contact us or arrange a lesson for you.</li>
            <li>Payment and refund records, such as the amount, date and transaction reference.</li>
            <li>Accessibility or health information that is reasonably necessary to make safe lesson arrangements, collected with your consent unless the law permits or requires otherwise.</li>
          </ul>
          <p className="legal-text">We generally collect this information when you contact us online, by phone, by email or in person, or when you book or attend a lesson. We may also receive relevant details from someone arranging a lesson for you or from a booking platform you choose to use. If information is needed to confirm your booking or check your eligibility to drive, we may be unable to confirm the booking or proceed with the lesson without it.</p>
        </section>

        <section className="card legal-section-card">
          <h2 className="legal-section-title">How we use and share information</h2>
          <p className="legal-text">We use personal information to answer enquiries, arrange and deliver lessons, keep lesson records, send booking reminders, manage payments and refunds, respond to safety incidents and complaints, and meet legal and recordkeeping obligations.</p>
          <p className="legal-text">We may share relevant information with your instructor and with providers that help us operate our website, communicate with customers, manage bookings, process payments or maintain business records. We may also share relevant information with advisers or insurers to handle a complaint or incident, and with government agencies or other parties when the law requires or authorises it. When you book or pay through another platform, its own privacy policy also explains how it handles the information you provide to it.</p>
        </section>

        <section className="card legal-section-card">
          <h2 className="legal-section-title">Google Calendar integration (Instructors and Examiners)</h2>
          <p className="legal-text">
            [Subject to business approval] Where driving instructors or examiners choose to connect their Google Calendar account, A1 Smart Driving uses Google OAuth 2.0 with the minimum required permissions:
          </p>
          <ul className="legal-text" style={{ paddingInlineStart: '1.5rem', listStyleType: 'disc' }}>
            <li><strong>Availability checking:</strong> We read Free/Busy time intervals only for selected calendars to prevent double bookings and calculate real-time lesson or VORT availability in <code>Australia/Adelaide</code> time. We do not access, read, or store personal calendar event titles, descriptions, attendees, or private notes.</li>
            <li><strong>Booking synchronisation:</strong> A1 Smart Driving creates a dedicated booking calendar (<em>A1 Smart Driving - Driving Lessons</em> or <em>A1 Smart Driving - VORT Tests</em>) and writes only essential booking event details (booking reference, service type, suburb/hub, date, time, and duration). Payment amounts, licence records, and customer contact credentials are never stored inside Google Calendar events.</li>
            <li><strong>Token security &amp; revocation:</strong> OAuth access and refresh tokens are encrypted at rest and never exposed in customer API responses or browser storage. Instructors and examiners may disconnect at any time to revoke tokens and stop synchronisation.</li>
          </ul>
        </section>

        <section className="card legal-section-card">
          <h2 className="legal-section-title">Website data and overseas disclosure</h2>
          <p className="legal-text">[Replace with verified website details. State which cookies or similar tools run, what they collect and why, which providers receive the information, and how visitors can manage optional tracking. Include analytics, advertising pixels or embedded services only if used.]</p>
          <p className="legal-text">[State whether personal information is likely to be disclosed to overseas recipients. If so, identify the types of recipients and list the likely countries where practicable. Verify this against the website, form, email, booking, payment and analytics setup.]</p>
        </section>

        <section className="card legal-section-card">
          <h2 className="legal-section-title">Young learners and promotional photos</h2>
          <p className="legal-text">When a young learner’s consent is needed, we consider whether they understand what they are being asked to agree to. If they cannot give informed consent, we seek consent from a parent or legal guardian who can act for them.</p>
          <p className="legal-text">We ask for separate permission before using an identifiable learner’s name, photo, video, testimonial or test result in our website or social media promotions. Giving permission is optional and does not affect your lessons. You can contact us to withdraw permission for future use and ask us to remove material we control.</p>
        </section>

        <section className="card legal-section-card">
          <h2 className="legal-section-title">Marketing messages</h2>
          <p className="legal-text">If we send promotional emails or texts, we obtain consent, identify A1 Smart Driving as the sender and provide a way to unsubscribe. We action unsubscribe requests within five working days. We may still send messages needed to manage a lesson you have booked.</p>
        </section>

        <section className="card legal-section-card">
          <h2 className="legal-section-title">Storage and security</h2>
          <p className="legal-text">We take reasonable steps to protect personal information against misuse, interference, loss and unauthorised access, modification or disclosure. We retain information for as long as needed to provide our services, resolve disputes or meet legal recordkeeping requirements. When we no longer need it and the law does not require us to keep it, we take reasonable steps to destroy or de-identify it. If a data breach occurs, we assess it and notify affected individuals and regulators where required by law.</p>
        </section>

        <section className="card legal-section-card">
          <h2 className="legal-section-title">Access, correction and privacy complaints</h2>
          <p className="legal-text">To ask for access to your personal information, request a correction or make a privacy complaint, email [privacy contact email] or contact us through our website’s Contact page. We may ask for enough information to verify your identity or authority to act for someone else.</p>
          <p className="legal-text">We’ll review your request or complaint and let you know the outcome. If we refuse access or a correction, we’ll provide written reasons and explain available complaint options where required by law. If your complaint remains unresolved and the Privacy Act applies, you can contact the <a href="https://www.oaic.gov.au/privacy/privacy-complaints">Office of the Australian Information Commissioner</a>.</p>
          <p className="legal-text">We’ll publish updates to this policy on our website. You can request a copy in another format by contacting us.</p>
        </section>
      </div>
    </div>
  );
}
