export const SITE_ORIGIN = 'https://www.a1smartdriving.com.au';

export const DEFAULT_META = {
  title: 'A1 Smart Driving | Driving Lessons & VORT Test Booking SA',
  description:
    'Book accredited A1 Smart Driving instructors and authorized VORT examiners across Adelaide and South Australia. Compare packages, check instant availability, and book online.',
  canonical: `${SITE_ORIGIN}/`,
  robots: 'index, follow',
};

const PRIVACY_META = {
  title: 'Privacy Policy | A1 Smart Driving',
  description:
    'Read the A1 Smart Driving Privacy Policy (MB & HB GROUP PTY LTD, ABN 92 662 509 720), including Google Calendar OAuth scopes, Limited Use compliance, Stripe payments, and Australian Privacy Principles.',
  canonical: `${SITE_ORIGIN}/privacy`,
  robots: 'index, follow',
};

const TERMS_META = {
  title: 'Terms & Conditions | A1 Smart Driving',
  description:
    'Review booking terms, cancellation notice periods, package credit policies, and service conditions for A1 Smart Driving lessons and VORT tests in South Australia.',
  canonical: `${SITE_ORIGIN}/terms`,
  robots: 'index, follow',
};

const ROUTE_META = {
  '/': DEFAULT_META,
  '/privacy': PRIVACY_META,
  '/privacy-policy': PRIVACY_META,
  '/terms': TERMS_META,
  '/terms-and-conditions': TERMS_META,
  '/booking-terms': TERMS_META,
  '/instructor-terms': TERMS_META,
  '/book-lesson': {
    title: 'Book a Driving Lesson | A1 Smart Driving Adelaide',
    description:
      'Choose your Adelaide pickup suburb, compare local accredited driving instructors, pick a live Google Calendar time slot, and book single lessons or packages online.',
    canonical: `${SITE_ORIGIN}/book-lesson`,
    robots: 'index, follow',
  },
  '/book-test': {
    title: 'Book a VORT Driving Test | A1 Smart Driving SA',
    description:
      'Select your South Australian DIT test hub, choose an authorised VORT examiner, check live availability, and book your Vehicle On Road Test online.',
    canonical: `${SITE_ORIGIN}/book-test`,
    robots: 'index, follow',
  },
  '/mock-test': {
    title: 'VORT Mock Assessment Test | A1 Smart Driving',
    description:
      'Prepare for your South Australian Vehicle On Road Test with a realistic mock driving assessment from A1 Smart Driving.',
    canonical: `${SITE_ORIGIN}/mock-test`,
    robots: 'index, follow',
  },
  '/lesson-packages': {
    title: 'Driving Lesson Packages | A1 Smart Driving Adelaide',
    description:
      'Compare multi-hour driving lesson bundles and packages across Adelaide and South Australia with flexible lesson scheduling.',
    canonical: `${SITE_ORIGIN}/lesson-packages`,
    robots: 'index, follow',
  },
  '/how-it-works': {
    title: 'How It Works | A1 Smart Driving',
    description:
      'See how to book driving lessons or VORT tests online in Adelaide with live availability, accredited instructors, and credit tracking.',
    canonical: `${SITE_ORIGIN}/how-it-works`,
    robots: 'index, follow',
  },
  '/locations': {
    title: 'Adelaide Suburbs & VORT Hubs We Serve | A1 Smart Driving',
    description:
      'Browse South Australian suburbs and Service SA DIT VORT testing hubs covered by A1 Smart Driving instructors and examiners.',
    canonical: `${SITE_ORIGIN}/locations`,
    robots: 'index, follow',
  },
  '/instructors': {
    title: 'Driving Instructors & VORT Examiners | A1 Smart Driving',
    description:
      'Meet A1 Smart Driving accredited instructors and authorised VORT examiners across Adelaide and South Australia.',
    canonical: `${SITE_ORIGIN}/instructors`,
    robots: 'index, follow',
  },
  '/about': {
    title: 'About A1 Smart Driving | Adelaide Driving School SA',
    description:
      'Learn about A1 Smart Driving (MB & HB GROUP PTY LTD), our accredited South Australian driving instructors, and VORT training standards.',
    canonical: `${SITE_ORIGIN}/about`,
    robots: 'index, follow',
  },
  '/contact': {
    title: 'Contact A1 Smart Driving | Adelaide Support',
    description:
      'Get in touch with A1 Smart Driving in Adelaide, South Australia for lesson bookings, VORT test support, or privacy enquiries.',
    canonical: `${SITE_ORIGIN}/contact`,
    robots: 'index, follow',
  },
  '/faqs': {
    title: 'Frequently Asked Questions | A1 Smart Driving',
    description:
      'Answers to common questions about driving lessons, VORT tests, rescheduling, package credits, and online bookings in South Australia.',
    canonical: `${SITE_ORIGIN}/faqs`,
    robots: 'index, follow',
  },
  '/instructor/signup': {
    title: 'Instructor Application | A1 Smart Driving',
    description:
      'Apply to join A1 Smart Driving as an accredited driving instructor in Adelaide and South Australia.',
    canonical: `${SITE_ORIGIN}/instructor/signup`,
    robots: 'index, follow',
  },
  '/examiner/signup': {
    title: 'VORT Examiner Application | A1 Smart Driving',
    description:
      'Apply to join A1 Smart Driving as an authorised South Australian VORT examiner.',
    canonical: `${SITE_ORIGIN}/examiner/signup`,
    robots: 'index, follow',
  },
  '/instructor/login': {
    title: 'Instructor & Examiner Portal Login | A1 Smart Driving',
    description:
      'Sign in to the A1 Smart Driving Provider Portal to manage bookings, payouts, and Google Calendar availability.',
    canonical: `${SITE_ORIGIN}/instructor/login`,
    robots: 'noindex, nofollow',
  },
  '/examiner/login': {
    title: 'Examiner Portal Login | A1 Smart Driving',
    description:
      'Sign in to the A1 Smart Driving Provider Portal for VORT examiners.',
    canonical: `${SITE_ORIGIN}/examiner/login`,
    robots: 'noindex, nofollow',
  },
};

const NOINDEX_PREFIXES = [
  '/admin',
  '/dashboard',
  '/securelogin',
  '/booking/',
  '/instructor/status',
  '/instructor/verify-phone',
  '/login',
  '/register',
  '/forgot-password',
  '/setup-password',
  '/reset-password',
];

/**
 * Normalize a route path and return route-specific SEO metadata.
 * Falls back to DEFAULT_META so navigating back to "/" always restores homepage metadata.
 */
export function getRouteMetadata(pathname = '/') {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname || '/';

  if (ROUTE_META[normalized]) {
    return ROUTE_META[normalized];
  }

  if (NOINDEX_PREFIXES.some((prefix) => normalized === prefix || normalized.startsWith(prefix))) {
    return {
      ...DEFAULT_META,
      title: 'Account & Portal | A1 Smart Driving',
      canonical: `${SITE_ORIGIN}${normalized}`,
      robots: 'noindex, nofollow',
    };
  }

  return DEFAULT_META;
}
