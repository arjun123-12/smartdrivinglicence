import '../../styles/booking-wizard.css';
import React, { useState, useEffect, useRef, useMemo, useId, lazy, Suspense } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import bookingService from '../../services/bookingService';

const LocationPickerMap = lazy(() => import('./LocationPickerMap'));
import packageService from '../../services/packageService';
import { packageNeedsConfirmation } from '../../utils/packageDisplay';
import instructorService from '../../services/instructorService';
import paymentService from '../../services/paymentService';
import { useAuth } from '../../context/AuthContext';
import { extractArray, safeArray } from '../../utils/apiHelpers';
import { resolveAddressSuggestion, searchAustralianAddresses } from '../../utils/addressSearch';
import { matchBookingLocation, matchesBookingLocationQuery } from '../../utils/matchBookingLocation';
import { mockInstructors } from '../../services/mockData';
import {
  Calendar,
  Clock,
  MapPin,
  Car,
  User,
  ShieldCheck,
  CreditCard,
  CheckCircle,
  Check,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Sunrise,
  Star,
  Tag,
  X,
} from 'lucide-react';

const demoBookingProvider = {
  name: 'Alex Morgan',
  bio: 'Sample profile showing how driving experience, teaching style and vehicle details appear during booking.',
  vehicle_photo_url: '/images/hero-car.jpg',
  car_model: 'Toyota Corolla Hybrid',
  car_transmission: 'auto',
  car_dual_controls: true,
  languages: ['English', 'Hindi'],
  wwcc_verified: true,
  completed_lessons_count: 24,
  booking_gallery: ['/images/hero-car.jpg', '/images/hero-driving.jpg'],
};

const toIsoDate = (dateObj) => {
  try {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Australia/Adelaide' }).format(dateObj);
  } catch {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
};

const parseIsoDate = (dateStr) => {
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length === 3 && !parts.some(isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return tomorrow;
};

const addMinutesToSqlDateTime = (sqlDateTime, minutes) => {
  if (!sqlDateTime) return sqlDateTime;
  const [datePart, timePart = '09:00:00'] = sqlDateTime.split(' ');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm, ss = 0] = timePart.split(':').map(Number);
  const dt = new Date(y, m - 1, d, hh, mm, ss);
  dt.setMinutes(dt.getMinutes() + Number(minutes || 60));
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`;
};

const formatPillTime = (slot) => {
  const raw = slot?.display_time || '';
  if (raw) {
    return raw.replace(/\s+/g, '').toLowerCase();
  }
  if (slot?.start_time) {
    const [, timePart = '09:00'] = slot.start_time.split(' ');
    const [hhStr, mmStr] = timePart.split(':');
    let hh = parseInt(hhStr, 10);
    const suffix = hh >= 12 ? 'pm' : 'am';
    if (hh === 0) hh = 12;
    else if (hh > 12) hh -= 12;
    return `${hh}:${mmStr}${suffix}`;
  }
  return '';
};

const getSlotHour = (slot) => {
  if (slot?.start_time) {
    const [, timePart = '09:00:00'] = slot.start_time.split(' ');
    const hour = parseInt(timePart.split(':')[0], 10);
    if (!isNaN(hour)) return hour;
  }
  return 12;
};

const formatAdelaideDate = (dateString) => {
  if (!dateString) return '';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return String(dateString);
    return new Intl.DateTimeFormat('en-AU', {
      timeZone: 'Australia/Adelaide',
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(d);
  } catch {
    return String(dateString);
  }
};

const formatCurrencyShort = (num) => {
  const n = Number(num || 0);
  if (isNaN(n)) return '0';
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
};

export default function BookingWizard({ defaultServiceSlug = null, forcedIsTest = null }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [step, setStep] = useState(1);
  const mapFirstBooking = forcedIsTest !== null;
  const providerStep = 2;
  const scheduleStep = 3;

  // Catalog data
  const [services, setServices] = useState([]);
  const [locations, setLocations] = useState([]);
  const [packages, setPackages] = useState([]);
  const [catalogInstructors, setCatalogInstructors] = useState([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const requestedPackageId = searchParams.get('package_id') ?? '';
  const hasPreselectedPackage = forcedIsTest === false && packages.some((pkg) => String(pkg.id) === requestedPackageId);
  const packageStep = mapFirstBooking ? (hasPreselectedPackage ? null : scheduleStep + 1) : 2;
  const detailsStep = mapFirstBooking ? (packageStep ?? scheduleStep) + 1 : 4;
  const [addOnCatalog, setAddOnCatalog] = useState({});
  const [selectedAddOnKeys, setSelectedAddOnKeys] = useState([]);
  const hasAddOnStep = forcedIsTest === false && Object.keys(addOnCatalog).length > 0;
  const addOnStep = hasAddOnStep ? detailsStep + 1 : null;
  const payStep = (addOnStep ?? detailsStep) + 1;
  const confirmedStep = payStep + 1;

  // Selections
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [selectedTransmission] = useState('auto');

  const todayStr = useMemo(() => toIsoDate(new Date()), []);
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toIsoDate(d);
  });
  const [stripStartDate, setStripStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toIsoDate(d);
  });

  // Location combobox state
  const [locationQuery, setLocationQuery] = useState('');
  const [locationDropdownOpen, setLocationDropdownOpen] = useState(false);
  const [remoteAddressSuggestions, setRemoteAddressSuggestions] = useState([]);
  const [loadingRemoteAddresses, setLoadingRemoteAddresses] = useState(false);
  const [showStep1Map, setShowStep1Map] = useState(true);
  const locationWrapRef = useRef(null);
  const addressAbortRef = useRef(null);
  const addressDebounceRef = useRef(null);

  // Slot lookup state
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [bookingInstructors, setBookingInstructors] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const linkedInstructorId = searchParams.get('instructor_id') || '';
  const [preferredInstructorId, setPreferredInstructorId] = useState(linkedInstructorId);
  const slotRequestId = useRef(0);
  const wizardTopRef = useRef(null);
  const datePickerRef = useRef(null);
  const instructorSelectId = useId();
  const suburbInputId = useId();

  // Customer form details
  const [customerDetails, setCustomerDetails] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    licence_number: user?.customer_profile?.licence_number || '',
    licence_type: user?.customer_profile?.licence_type || 'learner',
    notes: '',
  });

  // Payment & confirmation state
  const [processingPayment, setProcessingPayment] = useState(false);
  const [confirmedBooking] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [calendarWarning, setCalendarWarning] = useState('');

  // Sync user login details
  useEffect(() => {
    if (user) {
      setCustomerDetails((prev) => ({
        ...prev,
        name: prev.name || user.name || '',
        email: prev.email || user.email || '',
        phone: prev.phone || user.phone || '',
      }));
    }
  }, [user]);

  // Close location dropdown on outside click
  useEffect(() => {
    const handleOutside = (e) => {
      if (locationWrapRef.current && !locationWrapRef.current.contains(e.target)) {
        setLocationDropdownOpen(false);
        const currentLoc = locations.find((l) => l.id?.toString() === selectedLocationId);
        if (currentLoc) {
          setLocationQuery(currentLoc.name.toUpperCase());
        }
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [locations, selectedLocationId]);

  // Load initial services, locations & packages
  useEffect(() => {
    async function init() {
      try {
        const results = await Promise.allSettled([
          bookingService.getServices({ allowMock: false }),
          bookingService.getLocations({}, { allowMock: false }),
          packageService.getPackages(),
          instructorService.getInstructors(),
          bookingService.getPublicSettings(),
        ]);

        const servicesRes = results[0].status === 'fulfilled' ? extractArray(results[0].value) : [];
        const locationsRes = results[1].status === 'fulfilled' ? extractArray(results[1].value) : [];
        const packagesRes = results[2].status === 'fulfilled'
          ? extractArray(results[2].value).filter((pkg) => !packageNeedsConfirmation(pkg)) : [];
        const instructorsRes = results[3].status === 'fulfilled' ? extractArray(results[3].value, mockInstructors) : mockInstructors;

        let filteredServices = servicesRes;
        if (forcedIsTest !== null && forcedIsTest !== undefined) {
          const matched = safeArray(servicesRes).filter((s) => {
            const isTest = s.is_test === true || s.is_test === 1 || s.is_test === '1' || s.is_test === 'true';
            return isTest === Boolean(forcedIsTest);
          });
          filteredServices = matched;
        }

        setServices(filteredServices);
        setLocations(locationsRes);
        setPackages(packagesRes);
        setSelectedPackageId(!forcedIsTest && safeArray(packagesRes).some((pkg) => String(pkg.id) === requestedPackageId) ? requestedPackageId : '');
        setCatalogInstructors(instructorsRes);
        const catalog = results[4].status === 'fulfilled' ? results[4].value?.vort_add_ons : null;
        setAddOnCatalog(catalog && typeof catalog === 'object' ? catalog : {});

        let serviceToSelect = null;
        if (searchParams.get('service_id')) {
          serviceToSelect = safeArray(filteredServices).find((s) => s.id.toString() === searchParams.get('service_id'));
        }
        if (!serviceToSelect && defaultServiceSlug) {
          serviceToSelect = safeArray(filteredServices).find((s) => s.slug === defaultServiceSlug);
        }
        if (!serviceToSelect && defaultServiceSlug === 'first-lesson-assessment') {
          serviceToSelect = filteredServices.find((service) => /^first lesson\b.*\bassessment\b/i.test(service.name ?? ''));
        }
        if (!serviceToSelect && safeArray(filteredServices).length > 0) {
          serviceToSelect = filteredServices[0];
        }
        if (serviceToSelect) {
          setSelectedServiceId(serviceToSelect.id.toString());
        }

        const locParam = searchParams.get('location_id');
        const linkedProvider = safeArray(instructorsRes).find((inst) =>
          String(inst.id) === linkedInstructorId && Boolean(inst.is_examiner) === Boolean(forcedIsTest)
        );
        setPreferredInstructorId(linkedProvider ? linkedInstructorId : '');
        const initialLoc = locParam
          ? safeArray(locationsRes).find((l) => l.id?.toString() === locParam)
          : (linkedProvider || mapFirstBooking) ? undefined : locationsRes[0];

        setSelectedLocationId(initialLoc ? String(initialLoc.id) : '');
        setLocationQuery(initialLoc?.name?.toUpperCase() || '');
      } catch (err) {
        console.warn('Booking wizard init caught error, using fallbacks:', err);
        setServices([]);
        setSelectedServiceId('');
        setLocations([]);
        setSelectedLocationId('');
        setLocationQuery('');
        setPackages([]);
        setCatalogInstructors(mockInstructors);
      } finally {
        setLoadingInitial(false);
      }
    }
    init();
  }, [defaultServiceSlug, forcedIsTest, linkedInstructorId, mapFirstBooking, requestedPackageId, searchParams]);

  const showAvailability = !mapFirstBooking || step >= 2;
  useEffect(() => {
    if (showAvailability && selectedServiceId && selectedLocationId && selectedDate) {
      fetchSlots();
    }
    return () => {
      slotRequestId.current += 1;
    };
  }, [showAvailability, selectedServiceId, selectedLocationId, selectedDate, selectedTransmission]);

  const fetchSlots = async () => {
    const requestId = ++slotRequestId.current;
    setAvailableSlots([]);
    setBookingInstructors([]);
    setLoadingSlots(true);
    setErrorMessage('');
    setCalendarWarning('');
    setSelectedSlot(null);
    try {
      const res = await bookingService.searchAvailability(
        {
          service_type_id: selectedServiceId,
          location_id: selectedLocationId,
          date: selectedDate,
          transmission: selectedTransmission,
        },
        { allowMock: false }
      );
      if (requestId !== slotRequestId.current) return;
      const slots = extractArray(res.slots, []).filter((slot) => Boolean(slot.is_examiner) === isTestService);
      const instructors = extractArray(res.instructors, []).filter((instructor) => Boolean(instructor.is_examiner) === isTestService);
      setAvailableSlots(slots);
      setBookingInstructors(instructors);
      setCalendarWarning(res.calendarWarning || '');
      setPreferredInstructorId((id) =>
        mapFirstBooking || !id ||
        id === linkedInstructorId ||
        instructors.some((instructor) => String(instructor.id) === id) ||
        slots.some((slot) => String(slot.instructor_id) === id)
          ? id
          : ''
      );
    } catch (err) {
      if (requestId !== slotRequestId.current) return;
      setErrorMessage(
        err.response?.data?.message || 'Booking availability is temporarily unavailable. Please refresh to try again.'
      );
    } finally {
      if (requestId === slotRequestId.current) setLoadingSlots(false);
    }
  };

  // Build 7-day strip from stripStartDate
  const stripDays = useMemo(() => {
    const start = parseIsoDate(stripStartDate);
    const list = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      list.push({
        dateStr: toIsoDate(d),
        dayShort: d.toLocaleDateString('en-AU', { weekday: 'short' }).toUpperCase(),
        dayNum: d.getDate(),
        monthShort: d.toLocaleDateString('en-AU', { month: 'short' }),
      });
    }
    return list;
  }, [stripStartDate]);

  const canShiftPrevWeek = stripStartDate > todayStr;

  const shiftWeek = (delta) => {
    const start = parseIsoDate(stripStartDate);
    start.setDate(start.getDate() + delta);
    const todayObj = parseIsoDate(todayStr);
    const clamped = start < todayObj ? todayObj : start;
    const nextIso = toIsoDate(clamped);
    setStripStartDate(nextIso);
    if (selectedDate < nextIso || delta > 0) {
      setSelectedDate(nextIso);
    }
  };

  const handleNextDay = () => {
    const next = parseIsoDate(selectedDate);
    next.setDate(next.getDate() + 1);
    const nextIso = toIsoDate(next);
    setSelectedDate(nextIso);
    const inStrip = stripDays.some((d) => d.dateStr === nextIso);
    if (!inStrip) setStripStartDate(nextIso);
  };

  const handleCustomDatePick = (val) => {
    if (!val) return;
    setSelectedDate(val);
    setStripStartDate(val);
  };

  // Derived selections
  const selectedService = services.find((s) => s.id.toString() === selectedServiceId);
  const selectedPackage = packages.find((p) => p.id.toString() === selectedPackageId);
  const selectedLocation = locations.find((l) => l.id.toString() === selectedLocationId);
  const isTestService = [true, 1, '1', 'true'].includes(selectedService?.is_test);
  const providerLabel = isTestService ? 'Examiner' : 'Instructor';

  const handleStep1MapSelect = (_, meta) => {
    const location = matchBookingLocation(locations, meta, isTestService);
    const nextId = location ? String(location.id) : '';
    if (nextId !== selectedLocationId) {
      setSelectedSlot(null);
      setSelectedLocationId(nextId);
    }
    setLocationQuery(location?.name?.toUpperCase() || '');
    setErrorMessage(location ? '' : 'This suburb is not on our booking list. Please choose a supported location.');
  };

  // Fetch street / address prefix suggestions for Step 1 location combobox
  useEffect(() => {
    const q = locationQuery.trim();
    const currentLocName = selectedLocation?.name?.toLowerCase() || '';

    if (addressDebounceRef.current) clearTimeout(addressDebounceRef.current);
    if (addressAbortRef.current) addressAbortRef.current.abort();

    if (!locationDropdownOpen || q.length < 2 || q.toLowerCase() === currentLocName) {
      setRemoteAddressSuggestions([]);
      setLoadingRemoteAddresses(false);
      return;
    }

    addressDebounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      addressAbortRef.current = controller;
      setLoadingRemoteAddresses(true);
      try {
        const results = await searchAustralianAddresses(q, {
          limit: 6,
          biasSouthAustralia: true,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setRemoteAddressSuggestions(Array.isArray(results) ? results : []);
        }
      } catch {
        if (!controller.signal.aborted) {
          setRemoteAddressSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingRemoteAddresses(false);
        }
      }
    }, 180);

    return () => {
      if (addressDebounceRef.current) clearTimeout(addressDebounceRef.current);
      if (addressAbortRef.current) addressAbortRef.current.abort();
    };
  }, [locationQuery, locationDropdownOpen, selectedLocation]);

  const handleSelectRemoteLocation = async (item) => {
    setLocationDropdownOpen(false);
    setRemoteAddressSuggestions([]);
    try {
      const resolved = await resolveAddressSuggestion(item);
      const data = resolved || item;
      handleStep1MapSelect(data.formatted, {
        suburb: data.suburb,
        city: data.city,
        postcode: data.postcode,
        lat: data.lat,
        lng: data.lng,
      });
    } catch {
      handleStep1MapSelect(item.formatted, {
        suburb: item.suburb,
        city: item.city,
        postcode: item.postcode,
      });
    }
  };

  // Filtered locations for combobox
  const filteredLocations = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    const currentLocName = selectedLocation?.name?.toLowerCase() || '';
    if (!q || q === currentLocName) return locations;
    return locations.filter((loc) => matchesBookingLocationQuery(loc, q));
  }, [locations, locationQuery, selectedLocation]);

  // Providers & slots
  const availableProviders = useMemo(() => {
    const map = new Map(availableSlots.map((slot) => [String(slot.instructor_id), slot.instructor_name]));
    safeArray(bookingInstructors).forEach((inst) => map.set(String(inst.id), inst.name));
    return map;
  }, [availableSlots, bookingInstructors]);

  // Rich list for Examiner / Instructor dropdown (merges live location providers with catalog metadata)
  const selectableProviders = useMemo(() => {
    const catalogById = new Map(safeArray(catalogInstructors).map((inst) => [String(inst.id), inst]));
    const linkedProvider = preferredInstructorId === linkedInstructorId ? catalogById.get(linkedInstructorId) : null;
    const slotCarById = new Map();
    availableSlots.forEach((slot) => {
      const key = String(slot.instructor_id);
      if (!slotCarById.has(key) && slot.car_model) slotCarById.set(key, slot.car_model);
    });

    if (bookingInstructors.length > 0 || availableProviders.size > 0) {
      const merged = new Map();
      safeArray(bookingInstructors).forEach((inst) => {
        const key = String(inst.id);
        const cat = catalogById.get(key) || {};
        merged.set(key, {
          ...cat,
          ...inst,
          id: key,
          car_model: inst.car_model || slotCarById.get(key) || cat.car_model,
        });
      });
      availableProviders.forEach((name, key) => {
        if (!merged.has(key)) {
          const cat = catalogById.get(key) || {};
          merged.set(key, {
            ...cat,
            id: key,
            name,
            car_model: slotCarById.get(key) || cat.car_model,
          });
        }
      });
      if (linkedProvider && !merged.has(linkedInstructorId)) {
        merged.set(linkedInstructorId, { ...linkedProvider, id: linkedInstructorId });
      }
      return Array.from(merged.values());
    }

    if (selectedLocationId) return linkedProvider ? [{ ...linkedProvider, id: linkedInstructorId }] : [];

    // Before choosing a location, show the catalog for the selected service.
    return safeArray(catalogInstructors)
      .filter((inst) => Boolean(inst.is_examiner) === isTestService)
      .map((inst) => ({
        ...inst,
        id: String(inst.id),
      }));
  }, [availableSlots, bookingInstructors, availableProviders, catalogInstructors, isTestService, selectedLocationId, preferredInstructorId, linkedInstructorId]);

  const matchingSlots = useMemo(() => {
    const base = preferredInstructorId
      ? availableSlots.filter((slot) => String(slot.instructor_id) === preferredInstructorId)
      : availableSlots;
    // Deduplicate identical start_time slots when viewing "Any instructor" for crisp grid matching
    if (preferredInstructorId) return base;
    const seen = new Set();
    return base.filter((slot) => {
      const key = slot.start_time || slot.display_time;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [availableSlots, preferredInstructorId]);

  const groupedSlots = useMemo(() => {
    const morning = [];
    const afternoon = [];
    const evening = [];
    matchingSlots.forEach((slot) => {
      const hour = getSlotHour(slot);
      if (hour < 12) morning.push(slot);
      else if (hour < 17) afternoon.push(slot);
      else evening.push(slot);
    });
    return { morning, afternoon, evening };
  }, [matchingSlots]);

  const locationProviders = selectableProviders.filter((instructor) => availableProviders.has(instructor.id));

  const displayedInstructorId =
    preferredInstructorId || String(selectedSlot?.instructor_id ?? bookingInstructors[0]?.id ?? '');
  const realInstructor =
    selectableProviders.find((inst) => String(inst.id) === displayedInstructorId) ||
    safeArray(bookingInstructors).find((inst) => String(inst.id) === displayedInstructorId) ||
    safeArray(catalogInstructors).find((inst) => String(inst.id) === displayedInstructorId);
  const selectedPreferredProvider = preferredInstructorId
    ? selectableProviders.find((inst) => String(inst.id) === preferredInstructorId)
    : null;
  const showDemoProvider = import.meta.env.DEV && !selectedLocationId && !loadingSlots && availableProviders.size === 0;
  const displayedInstructor = mapFirstBooking && !preferredInstructorId ? null : showDemoProvider ? demoBookingProvider : realInstructor;
  const providerLanguages = safeArray(displayedInstructor?.languages);
  const providerCar = displayedInstructor?.car_model || selectedSlot?.car_model;
  const completedBookings = isTestService ? displayedInstructor?.completed_tests_count : displayedInstructor?.completed_lessons_count;
  const providerTransmission = displayedInstructor?.car_transmission || selectedSlot?.car_transmission;

  // Pricing calculations for Order Summary
  const durationMins = Number(
    selectedService?.default_duration_minutes || selectedService?.duration_minutes || (isTestService ? 90 : 60)
  );
  const activePrice = Number((selectedPackage ? selectedPackage.current_price : selectedService?.default_price) ?? 0);
  const selectedAddOns = hasAddOnStep
    ? selectedAddOnKeys.filter((key) => addOnCatalog[key]).map((key) => ({ key, ...addOnCatalog[key] }))
    : [];
  const totalPrice = (Math.round(activePrice * 100) + selectedAddOns.reduce((sum, item) => sum + item.price_cents, 0)) / 100;
  const regularPrice = Math.max(activePrice, Number(selectedPackage?.original_price ?? activePrice));

  const discountAmount = Math.max(0, regularPrice - activePrice);
  const summaryTitle = selectedPackage
    ? selectedPackage.name
    : selectedService?.name || (isTestService ? 'VORT Driving Test' : 'First Lesson & Assessment');

  const summaryChecklist = isTestService
    ? [
        { text: `${durationMins}-Minute Authorised VORT Assessment`, bold: false },
        { text: 'Dual-Control 5-Star ANCAP Vehicle Hire', bold: false },
        { text: 'Comprehensive Commercial Test Insurance', bold: false },
        { text: 'Electronic Service SA Certificate Submission', bold: false },
        { text: 'Instant Slot Confirmation Guarantee', bold: true },
      ]
    : [
        { text: `${durationMins}-Minute One-on-One Driving Lesson`, bold: false },
        { text: 'Personalised Lesson Plan', bold: false },
        { text: 'Driving Skills Progress Assessment, every lesson', bold: false },
        { text: 'Love-Your-Instructor Guarantee', bold: true },
      ];

  // Scroll helper when transitioning steps
  const goToStep = (nextStep) => {
    setErrorMessage('');
    setStep(nextStep);
    if (wizardTopRef.current) {
      wizardTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Switch service on Step 2 and keep selectedSlot synchronized
  const handleSelectService = (svc) => {
    setSelectedPackageId('');
    setSelectedServiceId(svc.id.toString());
    if (mapFirstBooking && svc.id.toString() !== selectedServiceId) {
      setSelectedSlot(null);
    } else if (!mapFirstBooking && selectedSlot) {
      const mins = Number(svc.default_duration_minutes || svc.duration_minutes || 60);
      setSelectedSlot((prev) =>
        prev
          ? {
              ...prev,
              service_type_id: svc.id,
              service_name: svc.name,
              duration_minutes: mins,
              end_time: addMinutesToSqlDateTime(prev.start_time, mins),
              price: svc.default_price,
            }
          : null
      );
    }
  };

  const handleSelectPackage = (pkg) => {
    if (selectedPackageId === pkg.id.toString()) {
      setSelectedPackageId('');
    } else {
      setSelectedPackageId(pkg.id.toString());
    }
  };

  // Unified Continue handler (driven by Order Summary CTA or mobile CTA)
  const handleContinue = () => {
    setErrorMessage('');
    if (step === 1) {
      if (!selectedServiceId) {
        setErrorMessage('Booking services could not be loaded. Please refresh and try again.');
        return;
      }
      if (!selectedLocationId) {
        setErrorMessage(mapFirstBooking ? 'Please select your booking location on the map.' : 'Please select your suburb or test centre first.');
        return;
      }
      if (!mapFirstBooking && !selectedSlot) {
        setErrorMessage('Please choose an available time slot to continue.');
        return;
      }
      goToStep(2);
      return;
    }

    if (mapFirstBooking && step === providerStep) {
      if (!preferredInstructorId || !locationProviders.some((instructor) => instructor.id === preferredInstructorId)) {
        setErrorMessage(isTestService ? 'Please choose an examiner to continue.' : 'Please choose an instructor to continue.');
        return;
      }
      goToStep(scheduleStep);
      return;
    }

    if (mapFirstBooking && step === scheduleStep) {
      if (!selectedSlot) {
        setErrorMessage('Please choose an available time slot to continue.');
        return;
      }
      goToStep(packageStep ?? detailsStep);
      return;
    }

    if (step === packageStep) {
      if (!selectedServiceId) {
        setErrorMessage('Please choose a driving service option.');
        return;
      }
      if (mapFirstBooking && !selectedSlot) {
        goToStep(scheduleStep);
        setErrorMessage('Please choose a time for the selected booking option.');
        return;
      }
      goToStep(mapFirstBooking ? detailsStep : 3);
      return;
    }

    if (!mapFirstBooking && step === 3) {
      goToStep(detailsStep);
      return;
    }

    if (step === detailsStep) {
      if (!customerDetails.name.trim() || !customerDetails.email.trim() || !customerDetails.phone.trim()) {
        setErrorMessage('Please enter your full name, email address, and mobile number.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerDetails.email.trim())) {
        setErrorMessage('Please enter a valid email address.');
        return;
      }
      goToStep(addOnStep ?? payStep);
      return;
    }

    if (step === addOnStep) {
      goToStep(payStep);
      return;
    }

    if (step === payStep) handlePayAndBookStripe();
  };

  const handlePayAndBookStripe = async () => {
    if (!selectedSlot) {
      goToStep(mapFirstBooking ? scheduleStep : 1);
      setErrorMessage('Please select a date and time slot before paying.');
      return;
    }

    setProcessingPayment(true);
    setErrorMessage('');

    try {
      const payload = {
        service_type_id: selectedServiceId || selectedSlot.service_type_id,
        instructor_id: selectedSlot.instructor_id,
        location_id: selectedLocationId || selectedSlot.location_id,
        package_id: selectedPackage?.id,
        vort_add_ons: selectedAddOns.map((item) => item.key),
        start_time: selectedSlot.start_time,
        end_time: selectedSlot.end_time,
        notes: customerDetails.notes,
        customer_name: customerDetails.name.trim(),
        customer_email: customerDetails.email.trim(),
        customer_phone: customerDetails.phone.trim(),
        licence_number: customerDetails.licence_number,
        licence_type: customerDetails.licence_type,
      };

      const res = await paymentService.createStripeCheckoutSession(payload);
      if (res && res.checkout_url) {
        window.location.href = res.checkout_url;
      } else {
        throw new Error('Unable to create Stripe checkout session. Please try again.');
      }
    } catch (err) {
      setErrorMessage(err.response?.data?.message || err.message || 'Payment initiation failed. Please try again.');
      setProcessingPayment(false);
    }
  };

  const stepLabels = mapFirstBooking
    ? forcedIsTest
      ? ['Location', 'Examiner', 'Date & Time', 'Test Option', 'Details', 'Pay']
      : ['Location', 'Instructor', 'Date & Time', ...(hasPreselectedPackage ? [] : ['Package']), 'Details', ...(hasAddOnStep ? ['Add-ons'] : []), 'Pay']
    : ['Time', 'Package', 'Notes', 'Details', 'Pay'];
  const stepsMeta = stepLabels.map((label, index) => ({ num: index + 1, label }));

  const mainHeadingStep1 = isTestService
    ? 'When works for your VORT test?'
    : defaultServiceSlug === 'first-lesson-assessment'
    ? 'When works for your first lesson?'
    : 'When works for your driving lesson?';

  const renderProviderProfile = (inline = false) => (
    <section className={inline ? "bw-provider-box bw-provider-box--inline" : "bw-provider-box"} aria-label="Selected provider profile">
      <div className="bw-provider-row">
        {displayedInstructor?.profile_image ? (
          <img src={displayedInstructor.profile_image} alt="" className="bw-provider-avatar" />
        ) : (
          <span className="bw-provider-avatar" aria-hidden="true"><User size={21} /></span>
        )}
        <div>
          <span className="bw-provider-kicker">{showDemoProvider ? 'Demo' : preferredInstructorId ? 'Selected' : 'Featured'} {providerLabel}</span>
          <strong>{displayedInstructor?.name || selectedSlot?.instructor_name}</strong>
        </div>
      </div>

      {providerCar && (
        <div className="bw-provider-row bw-provider-car">
          {displayedInstructor?.vehicle_photo_url ? (
            <img src={displayedInstructor.vehicle_photo_url} alt="" className="bw-provider-avatar" />
          ) : (
            <span className="bw-provider-avatar" aria-hidden="true"><Car size={21} /></span>
          )}
          <div>
            <span className="bw-provider-kicker">Your car</span>
            <strong>{providerCar}</strong>
            {providerTransmission && <div>{providerTransmission === 'auto' ? 'Automatic' : providerTransmission}</div>}
          </div>
          {displayedInstructor?.vehicle_photo_url && (
            <a className="bw-provider-view" href={displayedInstructor.vehicle_photo_url} target="_blank"
              rel="noreferrer" aria-label={'View photo of ' + providerCar}>
              View <ChevronRight size={15} aria-hidden="true" />
            </a>
          )}
        </div>
      )}

      <ul className="bw-provider-chips" aria-label="Provider credentials and experience">
        {displayedInstructor?.wwcc_verified && (
          <li className="bw-provider-verified"><ShieldCheck size={14} aria-hidden="true" /> WWCC verified</li>
        )}
        {Number.isInteger(completedBookings) && (
          <li><Check size={14} aria-hidden="true" /> {completedBookings} completed {isTestService ? 'tests' : 'lessons'}</li>
        )}
        {providerLanguages.length > 0 && (
          <li title={providerLanguages.join(', ')}>{providerLanguages.length} {providerLanguages.length === 1 ? 'language' : 'languages'}</li>
        )}
      </ul>

      {(displayedInstructor?.bio || providerLanguages.length > 0) && (
        <details open={inline || undefined} className="bw-provider-about" key={displayedInstructor?.id || displayedInstructor?.name}>
          <summary>About {displayedInstructor?.name}</summary>
          {displayedInstructor?.bio && <p>{displayedInstructor.bio}</p>}
          {providerLanguages.length > 0 && <p>Languages: {providerLanguages.join(', ')}</p>}
        </details>
      )}
      {inline && (
          <button type="button" className="button button-primary bw-profile-availability flash-sweep" onClick={handleContinue}>
            Continue to Date &amp; Time <ArrowRight size={16} aria-hidden="true" />
          </button>
        )}
        {showDemoProvider && <small>Sample details for local preview.</small>}
    </section>
  );

  const renderNotes = () => (
    <div className="bw-step-card-panel">
      <div className="form-group" style={{ marginBottom: 0 }}>
        <label className="bw-field-label">Special Notes / Focus Areas (Optional)</label>
        <textarea
          className="form-control"
          rows="3"
          value={customerDetails.notes}
          onChange={(e) => setCustomerDetails({ ...customerDetails, notes: e.target.value })}
          placeholder="Mention logbook hours, 3-point turns, parallel parking, or test day notes..."
        />
      </div>
    </div>
  );

  const renderSchedule = () => (
    <>
      {/* Choose a Date */}
      <div className="bw-section-head">
        <div className="bw-section-head-left">
          <Calendar size={18} />
          <span className="bw-section-head-title">Choose a date</span>
        </div>

        <div className="bw-cal-btn-wrap" title="Pick a custom date">
          <span className="bw-cal-btn" aria-hidden="true">
            <Calendar size={15} />
          </span>
          <input
            ref={datePickerRef}
            type="date"
            className="bw-hidden-date-input"
            aria-label="Pick custom date"
            min={todayStr}
            value={selectedDate}
                                onClick={() => {
              try {
                datePickerRef.current?.showPicker?.();
              } catch {}
            }}
            onChange={(e) => handleCustomDatePick(e.target.value)}
          />
        </div>
      </div>

      <div className="bw-date-strip">
        <button
          type="button"
          className="bw-strip-arrow"
          aria-label="Previous 7 days"
          disabled={!canShiftPrevWeek}
          onClick={() => shiftWeek(-7)}
        >
          <ChevronLeft size={16} />
        </button>

        <div className="bw-date-cards">
          {stripDays.map((d) => {
            const isSelected = selectedDate === d.dateStr;
            return (
              <button
                key={d.dateStr}
                type="button"
                onClick={() => setSelectedDate(d.dateStr)}
                className={`bw-date-card ${isSelected ? 'is-selected' : ''}`}
              >
                <span className="bw-date-day">{d.dayShort}</span>
                <span className="bw-date-num">{d.dayNum}</span>
                <span className="bw-date-month">{d.monthShort}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="bw-strip-arrow"
          aria-label="Next 7 days"
          onClick={() => shiftWeek(7)}
        >
          <ChevronRight size={16} />
        </button>
      </div>

      {/* Choose a Time */}
      <div className="bw-section-head">
        <div className="bw-section-head-left">
          <Clock size={18} />
          <span className="bw-section-head-title">Choose a time</span>
          <span className="bw-section-head-sub">
            ({durationMins} min {isTestService ? 'test' : 'lesson'})
          </span>
        </div>

        {!loadingSlots && !errorMessage && matchingSlots.length > 0 && (
          <span className="bw-slots-count-pill">
            {matchingSlots.length} {matchingSlots.length === 1 ? 'slot' : 'slots'} available
          </span>
        )}
      </div>

      {loadingSlots ? (
        <div>
          <div className="bw-time-period-label">
            <Sunrise size={14} />
            <span>Checking live availability...</span>
          </div>
          <div className="bw-time-grid">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="bw-slot-skeleton skeleton-shimmer" />
            ))}
          </div>
        </div>
      ) : errorMessage ? (
        <div className="bw-empty-slots">
          <AlertCircle size={28} aria-hidden="true" />
          <h4>Availability could not load</h4>
          <button type="button" onClick={fetchSlots} className="button button-primary button-sm">
            Retry availability
          </button>
        </div>
      ) : matchingSlots.length === 0 ? (
        <div className="bw-empty-slots">
          <Clock size={32} color="var(--color-text-muted)" />
          <h4>No available slots on {formatAdelaideDate(selectedDate)}</h4>
          <p>
            {mapFirstBooking
              ? 'Try another date or choose a different provider.'
              : preferredInstructorId
              ? `Try another date or select "Any available ${providerLabel.toLowerCase()}".`
              : 'Try selecting another day in the calendar strip above.'}
          </p>
          <button type="button" onClick={handleNextDay} className="button button-primary button-sm">
            Check Next Day <ArrowRight size={15} />
          </button>
        </div>
      ) : (
        <div>
          {groupedSlots.morning.length > 0 && (
            <div className="bw-time-group bw-time-group--morning">
              <div className="bw-time-period-label">
                <span className="bw-time-sticker" aria-hidden="true">🌅</span>
                <span>Morning</span>
              </div>
              <div className="bw-time-grid">
                {groupedSlots.morning.map((slot, idx) => {
                  const isSelected =
                    selectedSlot?.start_time === slot.start_time &&
                    selectedSlot?.instructor_id === slot.instructor_id;
                  return (
                    <button
                      key={`m-${idx}`}
                      type="button"
                      aria-pressed={isSelected}
                      className={`bw-slot-pill flash-sweep ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => {
                        setSelectedSlot(slot);
                        setErrorMessage('');
                      }}
                    >
                      {formatPillTime(slot)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {groupedSlots.afternoon.length > 0 && (
            <div className="bw-time-group bw-time-group--afternoon">
              <div className="bw-time-period-label">
                <span className="bw-time-sticker" aria-hidden="true">☀️</span>
                <span>Afternoon</span>
              </div>
              <div className="bw-time-grid">
                {groupedSlots.afternoon.map((slot, idx) => {
                  const isSelected =
                    selectedSlot?.start_time === slot.start_time &&
                    selectedSlot?.instructor_id === slot.instructor_id;
                  return (
                    <button
                      key={`a-${idx}`}
                      type="button"
                      aria-pressed={isSelected}
                      className={`bw-slot-pill flash-sweep ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => {
                        setSelectedSlot(slot);
                        setErrorMessage('');
                      }}
                    >
                      {formatPillTime(slot)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {groupedSlots.evening.length > 0 && (
            <div className="bw-time-group bw-time-group--evening">
              <div className="bw-time-period-label">
                <span className="bw-time-sticker" aria-hidden="true">🌙</span>
                <span>Evening</span>
              </div>
              <div className="bw-time-grid">
                {groupedSlots.evening.map((slot, idx) => {
                  const isSelected =
                    selectedSlot?.start_time === slot.start_time &&
                    selectedSlot?.instructor_id === slot.instructor_id;
                  return (
                    <button
                      key={`e-${idx}`}
                      type="button"
                      aria-pressed={isSelected}
                      className={`bw-slot-pill flash-sweep ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => {
                        setSelectedSlot(slot);
                        setErrorMessage('');
                      }}
                    >
                      {formatPillTime(slot)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );

  if (loadingInitial) {
    return (
      <div className="bw-shell">
        <div className="flex-center" style={{ minHeight: '360px' }}>
          <div className="loading-spinner" />
        </div>
      </div>
    );
  }

  return (
    <div className="bw-shell" ref={wizardTopRef}>
      {requestedPackageId && !hasPreselectedPackage && (
        <p role="status">This package is unavailable for online booking. <a href="/contact">Contact us to confirm the details.</a></p>
      )}
      {/* TOP HORIZONTAL 5-STEP BAR */}
      <nav className="bw-stepper-bar" aria-label="Booking progress">
        <div className="bw-stepper-track">
          {stepsMeta.map((item, idx) => {
            const isActive = step === item.num;
            const isCompleted = step > item.num;
            const isClickable = item.num < step && step <= payStep;
            return (
              <React.Fragment key={item.num}>
                <button
                  type="button"
                  disabled={!isClickable}
                  onClick={() => isClickable && goToStep(item.num)}
                  className={`bw-step-item ${isActive ? 'is-active' : ''} ${isCompleted ? 'is-completed' : ''} ${isClickable ? 'is-clickable' : ''}`}
                  aria-current={isActive ? 'step' : undefined}
                >
                  <span className="bw-step-circle">
                    {isCompleted ? <Check size={14} strokeWidth={3} /> : item.num}
                  </span>
                  <span className="bw-step-label">{item.label}</span>
                </button>
                {idx < stepsMeta.length - 1 && (
                  <div
                    className={`bw-step-connector ${step > item.num ? 'is-completed' : ''}`}
                    aria-hidden="true"
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </nav>

      {/* MAIN TWO-COLUMN BODY */}
      <div className={`bw-workspace ${step === confirmedStep ? 'is-confirmed' : ''}`}>
        {/* LEFT COLUMN: ACTIVE STEP FORM */}
        <div className="bw-main-col">
          {errorMessage && (
            <div className="bw-alert-banner" role="alert">
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <span>{errorMessage}</span>
            </div>
          )}
          {calendarWarning && !errorMessage && (
            <div className="alert alert-warning" role="status" style={{ marginBottom: '1rem' }}>
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{calendarWarning}</span>
            </div>
          )}

          {/* ===================== STEP 1: TIME & SUBURB ===================== */}
          {step === 1 && (
            <div>
              <h2 className="bw-main-title">{mapFirstBooking ? (isTestService ? 'Choose your VORT test location' : 'Where would you like your lesson?') : mainHeadingStep1}</h2>

              {!mapFirstBooking && (
                <>
              <div className="bw-top-fields-grid">
                {/* Suburb or Postcode Search Combobox */}
                <div className="bw-location-wrap" ref={locationWrapRef}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.45rem' }}>
                    <label className="bw-field-label" htmlFor={suburbInputId} style={{ marginBottom: 0 }}>
                      Your suburb or postcode
                    </label>
                    <button
                      type="button"
                      className="bw-map-toggle-btn"
                      onClick={() => setShowStep1Map((prev) => !prev)}
                    >
                      <MapPin size={13} />
                      <span>{showStep1Map ? 'Hide Map' : 'Choose on Map'}</span>
                    </button>
                  </div>
                  <div className="bw-input-icon-wrap">
                    <span className="bw-input-icon">
                      <MapPin size={17} />
                    </span>
                    <input
                      id={suburbInputId}
                      type="text"
                      className="bw-location-input"
                      value={locationQuery}
                      onFocus={() => setLocationDropdownOpen(true)}
                      onChange={(e) => {
                        setLocationQuery(e.target.value);
                        setLocationDropdownOpen(true);
                      }}
                      placeholder="Start typing suburb or postcode (e.g. Thebarton, 5031)"
                      autoComplete="off"
                    />
                    {locationQuery && (
                      <button
                        type="button"
                        className="bw-location-clear"
                        aria-label="Search another suburb"
                        onClick={() => {
                          setLocationQuery('');
                          setLocationDropdownOpen(true);
                        }}
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  {locationDropdownOpen && (
                    <div className="bw-location-dropdown" role="listbox" aria-label="Available suburbs and addresses">
                      {filteredLocations.map((loc) => {
                        const isSel = loc.id?.toString() === selectedLocationId;
                        return (
                          <button
                            key={loc.id}
                            type="button"
                            role="option"
                            aria-selected={isSel}
                            className={`bw-location-option ${isSel ? 'is-selected' : ''}`}
                            onClick={() => {
                              setSelectedLocationId(loc.id.toString());
                              setLocationQuery(loc.name.toUpperCase());
                              setLocationDropdownOpen(false);
                              setSelectedSlot(null);
                            }}
                          >
                            <span>
                              <strong>{loc.name}</strong> · SA {loc.postcode}
                            </span>
                            {Boolean(loc.is_test_centre) && (
                              <span className="bw-location-hub-tag">DIT Test Hub</span>
                            )}
                          </button>
                        );
                      })}

                      {remoteAddressSuggestions.map((addr, idx) => (
                        <button
                          key={addr.id || `remote-${idx}`}
                          type="button"
                          role="option"
                          aria-selected={false}
                          className="bw-location-option"
                          onClick={() => handleSelectRemoteLocation(addr)}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
                            <MapPin size={14} style={{ color: 'var(--color-primary, #1B6C31)', flexShrink: 0 }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              <strong>{addr.primaryText || addr.formatted}</strong>
                              {addr.secondaryText ? (
                                <span style={{ color: 'var(--color-text-muted)', marginLeft: '0.35rem', fontSize: '0.8rem' }}>
                                  {addr.secondaryText}
                                </span>
                              ) : null}
                            </span>
                          </span>
                        </button>
                      ))}

                      {filteredLocations.length === 0 && remoteAddressSuggestions.length === 0 && (
                        <div style={{ padding: '0.65rem 0.75rem', fontSize: '0.84rem', color: 'var(--color-text-muted)' }}>
                          {loadingRemoteAddresses
                            ? 'Searching Australian addresses...'
                            : 'No matching Adelaide suburbs or addresses found.'}
                        </div>
                      )}
                    </div>
                  )}

                  <p className="bw-field-hint">
                    Pick your suburb from the list or pin it on the map.
                  </p>
                </div>

                {/* Examiner / Instructor Dropdown */}
                <div className="bw-examiner-wrap">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.45rem' }}>
                    <label className="bw-field-label" htmlFor={instructorSelectId} style={{ marginBottom: 0 }}>
                      {isTestService ? 'Select Authorised VORT Examiner' : 'Choose Your Driving Instructor'}
                    </label>
                    {preferredInstructorId && (
                      <button
                        type="button"
                        className="bw-clear-provider-btn"
                        onClick={() => {
                          setPreferredInstructorId('');
                          setSelectedSlot(null);
                        }}
                      >
                        Show all
                      </button>
                    )}
                  </div>

                  <div className="bw-examiner-select-wrap">
                    <span className="bw-input-icon">
                      {isTestService ? <ShieldCheck size={17} /> : <User size={17} />}
                    </span>
                    <select
                      id={instructorSelectId}
                      className="bw-examiner-select"
                      disabled={loadingInitial}
                      value={
                        selectableProviders.some((p) => String(p.id) === preferredInstructorId)
                          ? preferredInstructorId
                          : ''
                      }
                      onChange={(e) => {
                        setPreferredInstructorId(e.target.value);
                        setSelectedSlot(null);
                      }}
                    >
                      <option value="">
                        {loadingSlots && selectableProviders.length === 0
                          ? `Loading ${providerLabel.toLowerCase()}s…`
                          : selectableProviders.length > 0
                            ? `Any available ${providerLabel.toLowerCase()} (${selectableProviders.length})`
                            : `Any available ${providerLabel.toLowerCase()}`}
                      </option>
                      {selectableProviders.map((prov) => {
                        const carText = prov.car_model ? ` · ${prov.car_model}` : '';
                        return (
                          <option key={prov.id} value={prov.id}>
                            {prov.name}{carText}
                          </option>
                        );
                      })}
                    </select>
                    <span className="bw-select-chevron" aria-hidden="true">
                      <ChevronDown size={17} />
                    </span>
                  </div>

                  <p className="bw-field-hint">
                    {selectedPreferredProvider
                      ? `Filtering available times for ${selectedPreferredProvider.name}.`
                      : `Choose a preferred ${providerLabel.toLowerCase()} or leave on Any available.`}
                  </p>
                </div>
              </div>

              {/* Selected Examiner / Instructor Compact Preview Card */}
              {selectedPreferredProvider && (
                <div className="bw-selected-provider-bar">
                  <div className="bw-selected-provider-info">
                    {selectedPreferredProvider.profile_image ? (
                      <img src={selectedPreferredProvider.profile_image} alt="" className="bw-selected-provider-avatar" />
                    ) : (
                      <span className="bw-selected-provider-avatar" aria-hidden="true">
                        <User size={18} />
                      </span>
                    )}
                    <div>
                      <div className="bw-selected-provider-name">
                        <strong>{selectedPreferredProvider.name}</strong>
                        <span className="bw-provider-badge">
                          <ShieldCheck size={12} /> {isTestService ? 'Authorised VORT Examiner' : 'Accredited Instructor'}
                        </span>
                      </div>
                      <div className="bw-selected-provider-meta">
                        <Car size={13} />
                        <span>
                          {selectedPreferredProvider.car_model || 'Dual-Control Automatic Vehicle'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="bw-clear-provider-btn"
                    onClick={() => {
                      setPreferredInstructorId('');
                      setSelectedSlot(null);
                    }}
                  >
                    <X size={13} /> Clear filter
                  </button>
                </div>
              )}

                </>
              )}

              {(mapFirstBooking || showStep1Map) && (
                <div className="bw-step1-map-panel">
                  <Suspense
                    fallback={
                      <div
                        className="skeleton-shimmer"
                        style={{ height: '240px', borderRadius: '12px', border: '1px solid var(--color-border)' }}
                      />
                    }
                  >
                    <LocationPickerMap
                      compact={true}
                      selectedLocation={selectedLocation}
                      bookingLocations={locations}
                      isTestService={isTestService}
                      onSelectAddress={handleStep1MapSelect}
                    />
                  </Suspense>
                </div>
              )}

              {!mapFirstBooking && renderSchedule()}

              <div className="bw-mobile-continue">
                <button type="button" onClick={handleContinue} className="bw-continue-btn flash-sweep">
                  Continue <ArrowRight size={17} />
                </button>
              </div>
            </div>
          )}

          {mapFirstBooking && step === providerStep && (
            <div>
              <h2 className="bw-main-title">{isTestService ? 'Choose your VORT examiner' : 'Choose your driving instructor'}</h2>
              {loadingSlots ? (
                <p role="status">Loading {providerLabel.toLowerCase()}s…</p>
              ) : locationProviders.length === 0 ? (
                <p>No {providerLabel.toLowerCase()}s are available for this location.</p>
              ) : (
                <div className="bw-instructor-grid" aria-label={isTestService ? 'VORT examiners' : 'Driving instructors'}>
                  {locationProviders.map((instructor) => (
                    <button
                      key={instructor.id}
                      type="button"
                      aria-pressed={preferredInstructorId === instructor.id}
                      className="bw-instructor-choice"
                      onClick={() => {
                        if (preferredInstructorId === instructor.id) return;
                        setPreferredInstructorId(instructor.id);
                        setSelectedSlot(null);
                        setErrorMessage('');
                      }}
                    >
                      {instructor.profile_image
                        ? <img className="bw-provider-avatar" src={instructor.profile_image} alt="" />
                        : <span className="bw-provider-avatar"><User size={22} aria-hidden="true" /></span>}
                      <strong>{instructor.name}</strong>
                    </button>
                  ))}
                </div>
              )}
              {preferredInstructorId && displayedInstructor && renderProviderProfile(true)}
              <button type="button" className="bw-back-link" onClick={() => goToStep(1)}>
                <ArrowLeft size={15} /> Back to Location
              </button>
              {!(preferredInstructorId && displayedInstructor) && (
                <div className="bw-mobile-continue">
                  <button type="button" onClick={handleContinue} className="bw-continue-btn flash-sweep">
                    Continue <ArrowRight size={17} />
                  </button>
                </div>
              )}
            </div>
          )}

          {mapFirstBooking && step === scheduleStep && (
            <div>
              <h2 className="bw-main-title">Choose Date and Timing</h2>
              <div className="bw-schedule-panel">{renderSchedule()}</div>
              <button type="button" className="bw-back-link" onClick={() => goToStep(providerStep)}>
                <ArrowLeft size={15} /> Back to {providerLabel}
              </button>
              <div className="bw-mobile-continue">
                <button type="button" onClick={handleContinue} className="bw-continue-btn flash-sweep">
                  Continue <ArrowRight size={17} />
                </button>
              </div>
            </div>
          )}

          {/* Package and service selection */}
          {step === packageStep && (
            <div>
              <h2 className="bw-main-title">
                {isTestService ? 'Choose your VORT test option' : 'Choose your lesson or package'}
              </h2>

              <div className="bw-step-card-panel">
                <div className="bw-field-label" style={{ marginBottom: '0.75rem' }}>
                  Available Services
                </div>
                <div className="bw-option-list">
                  {safeArray(services).map((svc) => {
                    const isSelected = selectedServiceId === svc.id.toString() && !selectedPackageId;
                    const dur = svc.default_duration_minutes || svc.duration_minutes || 60;
                    return (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => handleSelectService(svc)}
                        className={`bw-option-card flash-sweep ${isSelected ? 'is-selected' : 'flash-sweep--light'}`}
                      >
                        <div>
                          <div className="bw-option-title">
                            <span>{svc.name}</span>
                          </div>
                          <p className="bw-option-desc">
                            {dur} min · {svc.description}
                          </p>
                        </div>
                        <div className="bw-option-price-wrap">
                          <span className="bw-option-price">${formatCurrencyShort(svc.default_price)}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {!forcedIsTest && safeArray(packages).length > 0 && (
                <div className="bw-step-card-panel">
                  <div className="bw-field-label" style={{ marginBottom: '0.75rem' }}>
                    Available Lesson Packages
                  </div>
                  <div className="bw-option-list bw-package-grid">
                    {safeArray(packages).map((pkg) => {
                      const isSelected = selectedPackageId === pkg.id.toString();
                      return (
                        <button
                          key={pkg.id}
                          type="button"
                          onClick={() => handleSelectPackage(pkg)}
                          className={`bw-option-card flash-sweep ${isSelected ? 'is-selected' : 'flash-sweep--light'}`}
                        >
                          <div>
                            <div className="bw-option-title">
                              <span>{pkg.name}</span>
                              {Boolean(pkg.is_featured) && <span className="bw-option-badge">Most Popular</span>}
                            </div>
                            <p className="bw-option-desc">
                              {pkg.lesson_hours} hrs ({pkg.lesson_count} lessons) · {pkg.short_description}
                            </p>
                            {safeArray(pkg.features).length > 0 && (
                              <ul className="bw-package-features">
                                {pkg.features.map((feature) => (
                                  <li key={feature.id ?? feature.feature_text}>{feature.feature_text}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                          <div className="bw-option-price-wrap">
                            <span className="bw-option-price">${formatCurrencyShort(pkg.current_price)}</span>
                            {pkg.original_price && Number(pkg.original_price) > Number(pkg.current_price) && (
                              <span className="bw-option-orig">${formatCurrencyShort(pkg.original_price)}</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button type="button" onClick={() => goToStep(mapFirstBooking ? scheduleStep : 1)} className="bw-back-link">
                <ArrowLeft size={15} /> Back to Time
              </button>

              <div className="bw-mobile-continue">
                <button type="button" onClick={handleContinue} className="bw-continue-btn flash-sweep">
                  Continue <ArrowRight size={17} />
                </button>
              </div>
            </div>
          )}

          {/* ===================== STEP 3: BOOKING NOTES ===================== */}
          {!mapFirstBooking && step === 3 && (
            <div>
              <h2 className="bw-main-title">{isTestService ? 'Test day notes' : 'Lesson notes'}</h2>
              {renderNotes()}

              <button type="button" onClick={() => goToStep(2)} className="bw-back-link">
                <ArrowLeft size={15} /> Back to Package
              </button>

              <div className="bw-mobile-continue">
                <button type="button" onClick={handleContinue} className="bw-continue-btn flash-sweep">
                  Continue <ArrowRight size={17} />
                </button>
              </div>
            </div>
          )}

          {/* ===================== STEP 4: LEARNER DETAILS ===================== */}
          {step === detailsStep && (
            <div>
              <h2 className="bw-main-title">Enter your learner details</h2>

              <div className="bw-step-card-panel">
                <div className="bw-form-grid-2">
                  <div className="form-group">
                    <label className="bw-field-label">Full Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      required
                      value={customerDetails.name}
                      onChange={(e) => setCustomerDetails({ ...customerDetails, name: e.target.value })}
                      placeholder="e.g. Liam Smith"
                    />
                  </div>

                  <div className="form-group">
                    <label className="bw-field-label">Email Address *</label>
                    <input
                      type="email"
                      className="form-control"
                      required
                      value={customerDetails.email}
                      onChange={(e) => setCustomerDetails({ ...customerDetails, email: e.target.value })}
                      placeholder="name@example.com"
                    />
                  </div>

                  <div className="form-group">
                    <label className="bw-field-label">Mobile Phone Number *</label>
                    <input
                      type="tel"
                      className="form-control"
                      required
                      value={customerDetails.phone}
                      onChange={(e) => setCustomerDetails({ ...customerDetails, phone: e.target.value })}
                      placeholder="0412 345 678"
                    />
                  </div>

                  <div className="form-group">
                    <label className="bw-field-label">SA Licence / Client Number</label>
                    <input
                      type="text"
                      className="form-control"
                      value={customerDetails.licence_number}
                      onChange={(e) => setCustomerDetails({ ...customerDetails, licence_number: e.target.value })}
                      placeholder="Optional (e.g. P1234567)"
                    />
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="bw-field-label">Current Licence Type</label>
                  <select
                    className="form-select"
                    value={customerDetails.licence_type}
                    onChange={(e) => setCustomerDetails({ ...customerDetails, licence_type: e.target.value })}
                  >
                    <option value="learner">South Australian Learner&apos;s Permit</option>
                    <option value="international">Overseas Licence Conversion</option>
                    <option value="provisional_1">Provisional P1 Licence</option>
                    <option value="provisional_2">Provisional P2 Licence</option>
                    <option value="full">Full Licence (Refresher)</option>
                  </select>
                </div>
              </div>

              {mapFirstBooking && renderNotes()}

              <button type="button" onClick={() => goToStep(mapFirstBooking ? packageStep ?? scheduleStep : 3)} className="bw-back-link">
                <ArrowLeft size={15} /> {hasPreselectedPackage ? 'Back to Date & Time' : mapFirstBooking ? 'Back to Package' : 'Back to Test Day'}
              </button>

              <div className="bw-mobile-continue">
                <button type="button" onClick={handleContinue} className="bw-continue-btn flash-sweep">
                  Continue <ArrowRight size={17} />
                </button>
              </div>
            </div>
          )}

          {/* ===================== STEP 5: REVIEW & PAY ===================== */}
          {step === addOnStep && (
            <div>
              <h2 className="bw-main-title">VORT Test Add-ons</h2>
              <p className="bw-field-hint">Optional extras. Our team will confirm any test-day appointments separately.</p>
              <div className="bw-option-list">
                {Object.entries(addOnCatalog).map(([key, item]) => {
                  const selected = selectedAddOnKeys.includes(key);
                  return (
                    <label key={key} className={selected ? 'bw-option-card bw-add-on-option is-selected' : 'bw-option-card bw-add-on-option'}>
                      <input type="checkbox" checked={selected} onChange={() => setSelectedAddOnKeys((current) =>
                        current.includes(key) ? current.filter((value) => value !== key) : [...current, key]
                      )} />
                      <span>
                        <strong className="bw-option-title">{item.name}</strong>
                        <span className="bw-option-desc">{item.description}</span>
                      </span>
                      <span className="bw-option-price">${formatCurrencyShort(item.price_cents / 100)}</span>
                    </label>
                  );
                })}
              </div>
              <button type="button" className="bw-back-link" onClick={() => goToStep(detailsStep)}>
                <ArrowLeft size={15} /> Back to Details
              </button>
              <div className="bw-mobile-continue">
                <button type="button" className="bw-continue-btn flash-sweep" onClick={handleContinue}>
                  Continue to Payment <ArrowRight size={17} />
                </button>
              </div>
            </div>
          )}

          {step === payStep && selectedSlot && (
            <div>
              <h2 className="bw-main-title">Review &amp; complete booking</h2>

              <div className="bw-step-card-panel">
                <div className="bw-form-grid-2" style={{ fontSize: '0.88rem', color: 'var(--color-secondary)' }}>
                  <div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>Service / Package</div>
                    <strong>{summaryTitle}</strong>
                  </div>
                  <div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>Date &amp; Time</div>
                    <strong>
                      {formatAdelaideDate(selectedSlot.start_time)} at {formatPillTime(selectedSlot)}
                    </strong>
                  </div>
                  <div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>{providerLabel}</div>
                    <strong>{selectedSlot.instructor_name}</strong>
                  </div>
                  <div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>Suburb / Hub</div>
                    <strong>{selectedLocation?.name || selectedSlot.location_name}</strong>
                  </div>
                  <div>
                    <div style={{ color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>Learner</div>
                    <strong>
                      {customerDetails.name} ({customerDetails.phone})
                    </strong>
                  </div>
                </div>
              </div>

              <div
                style={{
                  backgroundColor: 'var(--color-primary-light)',
                  border: '1px solid var(--color-primary-subtle)',
                  borderRadius: '12px',
                  padding: '1rem 1.15rem',
                  marginBottom: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <ShieldCheck size={22} color="var(--color-primary)" style={{ flexShrink: 0 }} />
                <div style={{ fontSize: '0.82rem', color: 'var(--color-secondary)' }}>
                  <strong>256-Bit Stripe Checkout:</strong> Clicking Pay locks your appointment slot immediately and redirects to Stripe to pay in AUD via Card, Apple Pay, Google Pay, Afterpay, or Klarna.
                </div>
              </div>

              <button
                type="button"
                disabled={processingPayment}
                onClick={() => goToStep(addOnStep ?? detailsStep)}
                className="bw-back-link"
              >
                <ArrowLeft size={15} /> {hasAddOnStep ? 'Back to Add-ons' : 'Back to Details'}
              </button>

              <div className="bw-mobile-continue">
                <button
                  type="button"
                  disabled={processingPayment}
                  onClick={handlePayAndBookStripe}
                  className="bw-continue-btn"
                >
                  <CreditCard size={17} />
                  {processingPayment
                    ? 'Redirecting to Stripe...'
                    : `Pay $${formatCurrencyShort(totalPrice)} AUD`}
                </button>
              </div>
            </div>
          )}

          {/* ===================== STEP 6: CONFIRMED ===================== */}
          {step === confirmedStep && confirmedBooking && (
            <div className="bw-step-card-panel" style={{ textAlign: 'center', padding: '2.5rem 1.5rem' }}>
              <CheckCircle size={48} color="var(--color-primary)" style={{ margin: '0 auto 1rem' }} />
              <h2 className="bw-main-title">Booking Confirmed!</h2>
              <p style={{ color: 'var(--color-text-muted)', marginBottom: '1.5rem' }}>
                Reference: <strong>{confirmedBooking.booking_reference}</strong>
              </p>
              <button type="button" onClick={() => navigate('/dashboard/bookings')} className="bw-continue-btn" style={{ maxWidth: '280px' }}>
                View in My Dashboard
              </button>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: ORDER SUMMARY & TRUST STACK */}
        {step <= payStep && (
          <aside className="bw-sidebar" aria-label="Order summary and highlights">
            {/* 1. ORDER SUMMARY CARD */}
            <div className="bw-card">
              <div className="bw-summary-header">Order Summary</div>
              <div className="bw-summary-body">
                <div className="bw-summary-item-row">
                  <div>
                    <div className="bw-summary-item-name">{summaryTitle}</div>
                    <div className="bw-summary-item-sub">
                      {selectedPackage
                        ? `${selectedPackage.lesson_hours} hrs · ${selectedPackage.lesson_count} Lessons`
                        : `${durationMins} min · ${isTestService ? 'Official VORT Test' : 'Driving Lesson'}`}
                    </div>
                  </div>
                  <div className="bw-summary-item-price">${formatCurrencyShort(regularPrice)}</div>
                </div>

                {discountAmount > 0 && (
                  <div className="bw-summary-promo">
                    <span className="bw-summary-promo-left">
                      <Tag size={13} />
                      <span>Package bundle offer</span>
                    </span>
                    <span>-${formatCurrencyShort(discountAmount)}</span>
                  </div>
                )}

                <hr className="bw-divider" />

                {selectedAddOns.map((item) => (
                  <div className="bw-summary-item-row bw-summary-add-on" key={item.key}>
                    <span>{item.name}</span>
                    <strong>${formatCurrencyShort(item.price_cents / 100)}</strong>
                  </div>
                ))}

                <div className="bw-total-row">
                  <div>
                    <div className="bw-total-label">Total due</div>
                  </div>
                  <div className="bw-total-amount">${formatCurrencyShort(totalPrice)}</div>
                </div>

                <hr className="bw-divider" />

                {selectedSlot && (!mapFirstBooking || step > 1) && (
                  <div className="bw-selected-slot-chip">
                    <strong>
                      {formatAdelaideDate(selectedSlot.start_time)} · {formatPillTime(selectedSlot)}
                    </strong>
                    <span>
                      {selectedLocation?.name || selectedSlot.location_name} · {selectedSlot.instructor_name}
                    </span>
                  </div>
                )}

                <ul className="bw-summary-checklist">
                  {summaryChecklist.map((item, i) => (
                    <li key={i}>
                      <Check size={14} strokeWidth={2.8} />
                      {item.bold ? <strong>{item.text}</strong> : <span>{item.text}</span>}
                    </li>
                  ))}
                </ul>

                {!(mapFirstBooking && step === providerStep && preferredInstructorId && displayedInstructor) && <button
                  type="button"
                  disabled={processingPayment}
                  onClick={handleContinue}
                  className={`bw-continue-btn bw-summary-continue ${step === payStep ? '' : 'flash-sweep'}`}
                >
                  {step === payStep ? (
                    <>
                      <span>
                        {processingPayment
                          ? 'Redirecting to Stripe...'
                          : `Pay $${formatCurrencyShort(totalPrice)}`}
                      </span>
                      <ArrowRight size={16} />
                    </>
                  ) : (
                    <>
                      <span>{step === addOnStep ? 'Continue to Payment' : 'Continue'}</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>}
              </div>
            </div>

            {/* 3. WHY BOOK WITH A1 SMART DRIVING CARD */}
            <div className="bw-card">
              <div className="bw-side-card-body">
                <h3 className="bw-side-card-title">Why book with A1 Smart Driving?</h3>
                <div className="bw-why-list">
                  <div className="bw-why-item">
                    <span className="bw-why-icon">
                      <Star size={14} />
                    </span>
                    <div>
                      <div className="bw-why-title">98.4% pass first-go</div>
                      <div className="bw-why-desc">Across our verified Adelaide instructors.</div>
                    </div>
                  </div>
                  <div className="bw-why-item">
                    <span className="bw-why-icon">
                      <Check size={14} strokeWidth={2.8} />
                    </span>
                    <div>
                      <div className="bw-why-title">Personal P-Plate Plan</div>
                      <div className="bw-why-desc">
                        Your instructor builds your test-prep plan after lesson 1.
                      </div>
                    </div>
                  </div>
                  <div className="bw-why-item">
                    <span className="bw-why-icon">
                      <Clock size={14} />
                    </span>
                    <div>
                      <div className="bw-why-title">Flexible rebooking</div>
                      <div className="bw-why-desc">Reschedule online up to 24 hours before.</div>
                    </div>
                  </div>
                  <div className="bw-why-item">
                    <span className="bw-why-icon">
                      <CreditCard size={14} />
                    </span>
                    <div>
                      <div className="bw-why-title">Manage lessons online</div>
                      <div className="bw-why-desc">
                        Book, reschedule, view your roadmap — one dashboard.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 4. VERIFIED LEARNER REVIEW CARD */}
            <div className="bw-card">
              <div className="bw-side-card-body">
                <div className="bw-review-head">
                  <div className="bw-review-avatar" aria-hidden="true">
                    T
                  </div>
                  <div>
                    <div className="bw-review-name">Tanisha</div>
                    <div className="bw-review-verified">
                      <Check size={12} strokeWidth={3} />
                      <span>Verified learner</span>
                    </div>
                  </div>
                </div>
                <div className="bw-review-stars" aria-label="5 out of 5 stars">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} size={14} fill="currentColor" strokeWidth={0} />
                  ))}
                </div>
                <p className="bw-review-quote">
                  &ldquo;Booked my slot online in 2 minutes. Patient Adelaide instructor and dual-control car — passed first go!&rdquo;
                </p>
              </div>
            </div>
          </aside>
        )}

        {step <= payStep && (!mapFirstBooking || step > scheduleStep) && (displayedInstructor || selectedSlot) && renderProviderProfile()}
      </div>
    </div>
  );
}
