import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  AlertCircle,
  MapPin,
  User,
  Calendar,
  Package,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import AddressMapStep from './AddressMapStep';
import InstructorStep from './InstructorStep';
import DateTimeStep from './DateTimeStep';
import LessonPackageStep from './LessonPackageStep';
import CustomerDetailsStep from './CustomerDetailsStep';
import ReviewPaymentStep from './ReviewPaymentStep';
import { bookingService } from '../../services/bookingService';
import { instructorService } from '../../services/instructorService';
import { paymentService } from '../../services/paymentService';
import { authService } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
import { displayProviderName } from '../../utils/providerDisplay';
import '../../styles/booking-wizard.css';

function getAdelaideDateStr(offsetDays = 0) {
  const base = new Date(Date.now() + offsetDays * 86400000);
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Australia/Adelaide',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(base);
  } catch {
    return base.toISOString().split('T')[0];
  }
}

export default function BookingWizard({ defaultServiceSlug = null, forcedIsTest = null }) {
  const [searchParams] = useSearchParams();
  const { hash, state } = useLocation();
  const bookingLocationRef = useRef(null);
  const usedHomepageAddress = useRef(false);
  const opensAtLocation = hash === '#booking-location';
  const { user, isAuthenticated, isCustomer } = useAuth();

  const isTestMode = forcedIsTest === true || defaultServiceSlug === 'vort-test';
  const draftStorageKey = `a1sd_booking_draft_${isTestMode ? 'vort' : 'lesson'}`;

  const stepsMeta = useMemo(
    () => [
      { num: 1, label: 'Choose Address' },
      { num: 2, label: isTestMode ? 'Choose Examiner' : 'Choose Instructor' },
      { num: 3, label: isTestMode ? 'Test Service' : 'Lesson / Package' },
      { num: 4, label: 'Date & Time' },
      { num: 5, label: 'Your Details' },
      { num: 6, label: 'Review & Pay' },
      { num: 7, label: 'Confirmed' },
    ],
    [isTestMode]
  );

  // Restore non-sensitive booking selections on refresh / back navigation
  const savedDraft = useMemo(() => {
    try {
      const raw = sessionStorage.getItem(draftStorageKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, [draftStorageKey]);

  const queryLocationId = searchParams.get('location_id') || '';
  const hasHomepageAddress = Boolean(queryLocationId && state?.homepageAddress?.locationId === queryLocationId);
  const queryInstructorId = searchParams.get('instructor_id') || '';
  const queryPackageId = searchParams.get('package_id') || '';
  const queryServiceId = searchParams.get('service_id') || '';
  const queryUsePackageId = searchParams.get('use_package') || '';
  const choosingAnotherSlot = searchParams.get('retry') === 'slot';

  const [step, setStep] = useState(() => {
    if (opensAtLocation) return 1;
    const s = Number(savedDraft?.step || 1);
    if (s < 1 || s > 6 || !Number.isInteger(s)) return 1;
    if (!savedDraft?.planBeforeTime) return Math.min(s, 3);
    return Math.min(s, choosingAnotherSlot ? 4 : 5);
  });

  // Catalog & server settings
  const [locations, setLocations] = useState([]);
  const [services, setServices] = useState([]);
  const [packages, setPackages] = useState([]);
  const [customerPackages, setCustomerPackages] = useState([]);
  const [publicSettings, setPublicSettings] = useState({});
  const [loadingInitial, setLoadingInitial] = useState(true);

  useEffect(() => {
    if (!opensAtLocation || loadingInitial) return;
    const element = bookingLocationRef.current;
    if (!element) return;
    element.focus({ preventScroll: true });
    element.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [opensAtLocation, loadingInitial]);

  // Step 1 — Address State
  const [addressState, setAddressState] = useState(() => (!hasHomepageAddress && savedDraft?.addressState) || {
    formattedAddress: '',
    suburb: '',
    postcode: '',
    state: 'SA',
    lat: null,
    lng: null,
    locationId: queryLocationId || '',
    matchedLocation: null,
  });

  // Step 2 — Instructor State
  const [providers, setProviders] = useState([]);
  const [loadingProviders, setLoadingProviders] = useState(false);
  const [selectedInstructorId, setSelectedInstructorId] = useState(() => queryInstructorId || (!hasHomepageAddress && savedDraft?.selectedInstructorId) || '');

  // Step 3 — Date & Time State
  const adelaideToday = useMemo(() => getAdelaideDateStr(0), []);
  const dateRange = useMemo(() => Array.from({ length: 14 }, (_, i) => getAdelaideDateStr(i)), []);
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = savedDraft?.selectedDate;
    return d && d >= adelaideToday ? d : adelaideToday;
  });
  const [dateAvailabilityMap, setDateAvailabilityMap] = useState({});
  const [loadingDates, setLoadingDates] = useState(false);
  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [calendarWarning, setCalendarWarning] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState(() => (
    !opensAtLocation && !choosingAnotherSlot && savedDraft?.planBeforeTime ? savedDraft.selectedSlot || null : null
  ));
  const [packageSlots, setPackageSlots] = useState(() => (
    !opensAtLocation && !choosingAnotherSlot && Array.isArray(savedDraft?.packageSlots) ? savedDraft.packageSlots : []
  ));

  // Step 4 — Lesson or Package State
  const [selectedMode, setSelectedMode] = useState(() => {
    if (queryUsePackageId) return 'customer_package';
    if (queryPackageId) return 'package';
    return savedDraft?.selectedMode || 'service';
  });
  const [selectedServiceId, setSelectedServiceId] = useState(() => queryServiceId || savedDraft?.selectedServiceId || '');
  const [selectedPackageId, setSelectedPackageId] = useState(() => queryPackageId || savedDraft?.selectedPackageId || '');
  const [selectedCustomerPackageId, setSelectedCustomerPackageId] = useState(() => queryUsePackageId || savedDraft?.selectedCustomerPackageId || '');
  const [selectedDurationMinutes, setSelectedDurationMinutes] = useState(() => Number(savedDraft?.selectedDurationMinutes || 60));
  const [selectedAddOns, setSelectedAddOns] = useState(() => (Array.isArray(savedDraft?.selectedAddOns) ? savedDraft.selectedAddOns : []));
  const [hasChosenPlan, setHasChosenPlan] = useState(() => Boolean(savedDraft?.hasChosenPlan || queryPackageId || queryServiceId || queryUsePackageId));
  const [validatingDuration, setValidatingDuration] = useState(false);
  const slotRequest = useRef(0);

  // Step 5 — Customer Details (in memory + synced from AuthContext; no insecure password/token writes)
  const [customerDetails, setCustomerDetails] = useState(() => ({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    termsAccepted: false,
  }));
  const [emailConflict, setEmailConflict] = useState(null);

  // Step 6 — Price Quote & Payment
  const [priceQuote, setPriceQuote] = useState(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Step 7 — Confirmed (for instant package-credit bookings; Stripe redirects to /booking/confirmed)
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  // Persist non-sensitive booking selections safely
  useEffect(() => {
    if (step >= 7) {
      sessionStorage.removeItem(draftStorageKey);
      return;
    }
    try {
      sessionStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          step,
          planBeforeTime: true,
          addressState: {
            formattedAddress: addressState?.formattedAddress || '',
            suburb: addressState?.suburb || '',
            postcode: addressState?.postcode || '',
            state: addressState?.state || 'SA',
            lat: addressState?.lat ?? null,
            lng: addressState?.lng ?? null,
            locationId: addressState?.locationId || '',
            matchedLocation: addressState?.matchedLocation || null,
          },
          selectedInstructorId,
          selectedDate,
          selectedSlot,
          packageSlots,
          selectedMode,
          selectedServiceId,
          selectedPackageId,
          selectedCustomerPackageId,
          selectedDurationMinutes,
          selectedAddOns,
          hasChosenPlan,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    step,
    addressState,
    selectedInstructorId,
    selectedDate,
    selectedSlot,
    packageSlots,
    selectedMode,
    selectedServiceId,
    selectedPackageId,
    selectedCustomerPackageId,
    selectedDurationMinutes,
    selectedAddOns,
    hasChosenPlan,
    draftStorageKey,
  ]);

  // Pre-fill customer details when signed in as customer
  useEffect(() => {
    if (isAuthenticated && isCustomer && user) {
      const parts = String(user.name || '').trim().split(/\s+/);
      const fn = parts[0] || '';
      const ln = parts.slice(1).join(' ') || '';
      setCustomerDetails((prev) => ({
        ...prev,
        firstName: prev.firstName || fn,
        lastName: prev.lastName || ln,
        email: user.email || prev.email,
        phone: prev.phone || user.phone || '',
      }));
      setEmailConflict(null);
    }
  }, [isAuthenticated, isCustomer, user]);

  // Initial catalog & locations load
  useEffect(() => {
    let active = true;
    (async () => {
      setLoadingInitial(true);
      try {
        const [locsRes, catRes, settingsRes] = await Promise.allSettled([
          bookingService.getLocations({}, { allowMock: false }),
          bookingService.getBookingCatalog(),
          bookingService.getPublicSettings(),
        ]);
        if (!active) return;

        const locs = locsRes.status === 'fulfilled' && Array.isArray(locsRes.value) ? locsRes.value : [];
        const catalog = catRes.status === 'fulfilled' ? catRes.value : {};
        const svcs = Array.isArray(catalog?.services) ? catalog.services : [];
        const pkgs = Array.isArray(catalog?.packages) ? catalog.packages : [];
        const custPkgs = Array.isArray(catalog?.customer_packages) ? catalog.customer_packages : [];
        const settings = settingsRes.status === 'fulfilled' ? settingsRes.value : {};

        setLocations(locs);
        setServices(svcs);
        setPackages(pkgs);
        setCustomerPackages(custPkgs);
        setPublicSettings(settings);

        if (queryLocationId && (!hasHomepageAddress || !usedHomepageAddress.current)) {
          const foundLoc = locs.find((l) => String(l.id) === String(queryLocationId));
          if (foundLoc) {
            const homepageAddress = hasHomepageAddress ? String(state.homepageAddress.address || '').trim().slice(0, 255) : '';
            setAddressState({
              formattedAddress: homepageAddress || (foundLoc.test_centre_name
                ? `${foundLoc.test_centre_name}, ${foundLoc.name} SA ${foundLoc.postcode || ''}`.trim()
                : `${foundLoc.name}, SA ${foundLoc.postcode || ''}`.trim()),
              suburb: foundLoc.name,
              postcode: foundLoc.postcode || '',
              state: foundLoc.state || 'SA',
              lat: null,
              lng: null,
              locationId: String(foundLoc.id),
              matchedLocation: foundLoc,
            });
            if (hasHomepageAddress) {
              usedHomepageAddress.current = true;
              setStep(2);
            }
          } else if (hasHomepageAddress) {
            setErrorMessage('This location is unavailable. Please choose another address.');
          }
        } else if (addressState?.locationId && !addressState?.matchedLocation) {
          const foundLoc = locs.find((l) => String(l.id) === String(addressState.locationId));
          if (foundLoc) {
            setAddressState((prev) => ({ ...prev, matchedLocation: foundLoc }));
          }
        }

        const matchingServices = svcs.filter((s) => Boolean(s.is_test) === isTestMode);
        if (matchingServices.length > 0 && queryServiceId && !selectedServiceId) {
          const preferred = matchingServices.find((s) => String(s.id) === String(queryServiceId));
          if (preferred) {
            setSelectedServiceId(String(preferred.id));
            setSelectedDurationMinutes(Number(preferred.duration_minutes || 60));
            setHasChosenPlan(true);
          }
        }

        if (queryUsePackageId && custPkgs.some((cp) => String(cp.id) === String(queryUsePackageId))) {
          const cp = custPkgs.find((c) => String(c.id) === String(queryUsePackageId));
          setSelectedMode('customer_package');
          setSelectedCustomerPackageId(String(cp.id));
          setSelectedDurationMinutes(Number(cp.default_lesson_minutes || 60));
          setHasChosenPlan(true);
        } else if (queryPackageId && pkgs.some((p) => String(p.id) === String(queryPackageId))) {
          const pkg = pkgs.find((p) => String(p.id) === String(queryPackageId));
          setSelectedMode('package');
          setSelectedPackageId(String(pkg.id));
          setSelectedDurationMinutes(Number(pkg.default_first_lesson_minutes || 60));
          setHasChosenPlan(true);
        }
      } catch {
        if (active) setErrorMessage('Unable to load booking options right now. Please refresh and try again.');
      } finally {
        if (active) setLoadingInitial(false);
      }
    })();

    return () => { active = false; };
  }, [isTestMode, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !isCustomer) {
      setCustomerPackages([]);
      return;
    }
    bookingService.getBookingCatalog()
      .then((cat) => {
        if (Array.isArray(cat?.customer_packages)) {
          setCustomerPackages(cat.customer_packages);
        }
      })
      .catch(() => {});
  }, [isAuthenticated, isCustomer]);

  // Step 2: Fetch active/approved instructors serving the chosen location
  useEffect(() => {
    if (!addressState?.locationId) {
      setProviders([]);
      return;
    }
    let active = true;
    setLoadingProviders(true);
    instructorService
      .getInstructors({
        location_id: addressState.locationId,
        examiner_only: isTestMode ? 1 : 0,
      })
      .then((list) => {
        if (!active) return;
        const arr = Array.isArray(list) ? list : [];
        setProviders(arr);
        if (selectedInstructorId && !arr.some((p) => String(p.id) === String(selectedInstructorId))) {
          setSelectedInstructorId('');
          setSelectedSlot(null);
          setPackageSlots([]);
        }
      })
      .catch(() => {
        if (active) setProviders([]);
      })
      .finally(() => {
        if (active) setLoadingProviders(false);
      });

    return () => { active = false; };
  }, [addressState?.locationId, isTestMode]);

  const baseServiceForAvailability = useMemo(() => {
    const matching = services.filter((s) => Boolean(s.is_test) === isTestMode);
    return matching.find((s) => String(s.id) === String(selectedServiceId)) || matching[0] || null;
  }, [services, selectedServiceId, isTestMode]);

  const packagePlan = selectedMode === 'package' && !isTestMode;
  const packageOption = packages.find((item) => String(item.id) === String(selectedPackageId));
  const requiredMinutes = packagePlan ? Number(packageOption?.total_minutes || Math.round(Number(packageOption?.lesson_hours || 0) * 60)) : 0;
  const scheduledMinutes = packageSlots.reduce((total, slot) => total + slot.minutes, 0);
  const minutesByDate = packageSlots.reduce((dates, slot) => {
    const date = slot.start_time.slice(0, 10);
    dates[date] = (dates[date] || 0) + slot.minutes;
    return dates;
  }, {});
  const orderedPackageSlots = [...packageSlots].sort((a, b) => a.start_time.localeCompare(b.start_time));
  let scheduleOffset = 0;
  const packageHourBoxes = Array.from({ length: Math.ceil(requiredMinutes / 60) }, (_, index) => ({
    capacity: Math.min(60, requiredMinutes - index * 60),
    sessions: [],
  }));
  for (const slot of orderedPackageSlots) {
    let minutesLeft = slot.minutes;
    while (minutesLeft > 0 && packageHourBoxes[Math.floor(scheduleOffset / 60)]) {
      const box = packageHourBoxes[Math.floor(scheduleOffset / 60)];
      const minutes = Math.min(minutesLeft, box.capacity - scheduleOffset % 60);
      if (minutes <= 0) break;
      box.sessions.push({ slot, minutes, isFirst: minutesLeft === slot.minutes });
      minutesLeft -= minutes;
      scheduleOffset += minutes;
    }
  }
  const remainingMinutes = Math.max(0, requiredMinutes - scheduledMinutes);
  const nextDuration = packagePlan
    ? Math.min(remainingMinutes, selectedDurationMinutes)
    : selectedDurationMinutes;
  // Avoid leaving a remainder shorter than the minimum bookable session.
  const slotDuration = packagePlan && remainingMinutes - nextDuration > 0 && remainingMinutes - nextDuration < 15
    ? remainingMinutes
    : nextDuration;

  // Step 4: Load dates for the selected booking duration.
  useEffect(() => {
    if (step !== 4 || !selectedInstructorId || slotDuration < 15) {
      setDateAvailabilityMap({});
      setLoadingDates(false);
      return;
    }
    let active = true;
    setDateAvailabilityMap({});
    setLoadingDates(true);
    bookingService
      .getAvailableDates({
        instructor_id: selectedInstructorId,
        days: 14,
        duration_minutes: slotDuration,
      })
      .then((res) => {
        if (!active) return;
        const map = {};
        (res?.dates || []).forEach((item) => { map[item.date] = item; });
        setDateAvailabilityMap(map);
        if (res?.calendar_warning) setCalendarWarning(res.calendar_warning);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingDates(false);
      });

    return () => { active = false; };
  }, [step, selectedInstructorId, slotDuration]);

  // Step 4: Load start times that fit the selected booking duration.
  const refreshSlots = async () => {
    const request = ++slotRequest.current;
    if (!addressState?.locationId || !selectedInstructorId || !baseServiceForAvailability || !selectedDate || slotDuration < 15) {
      setSlots([]);
      setLoadingSlots(false);
      return;
    }
    setLoadingSlots(true);
    setSlots([]);
    setCalendarWarning(null);
    try {
      const res = await bookingService.searchAvailability(
        {
          service_type_id: baseServiceForAvailability.id,
          location_id: addressState.locationId,
          instructor_id: selectedInstructorId,
          date: selectedDate,
          duration_minutes: slotDuration,
        },
        { allowMock: false }
      );
      if (request !== slotRequest.current) return;
      setSlots(res?.slots || []);
      if (res?.calendarWarning) setCalendarWarning(res.calendarWarning);
    } catch (err) {
      if (request !== slotRequest.current) return;
      setSlots([]);
      setCalendarWarning(err.response?.data?.message || 'Unable to verify live Google Calendar availability right now.');
    } finally {
      if (request === slotRequest.current) setLoadingSlots(false);
    }
  };

  useEffect(() => {
    if (step !== 4) return;
    refreshSlots();
    return () => { slotRequest.current += 1; };
  }, [step, selectedInstructorId, addressState?.locationId, selectedDate, baseServiceForAvailability?.id, slotDuration]);

  // Step 6: Calculate authoritative quote from server whenever reaching Review & Payment
  useEffect(() => {
    if (step !== 6 || !selectedInstructorId || !baseServiceForAvailability) return;
    let active = true;
    setLoadingQuote(true);
    bookingService
      .calculatePrice({
        service_type_id: selectedServiceId || baseServiceForAvailability.id,
        instructor_id: selectedInstructorId,
        package_id: selectedMode === 'package' && selectedPackageId ? Number(selectedPackageId) : null,
        customer_package_id: selectedMode === 'customer_package' && selectedCustomerPackageId ? Number(selectedCustomerPackageId) : null,
        duration_minutes: selectedDurationMinutes,
        vort_add_ons: selectedMode !== 'customer_package' && !isTestMode ? selectedAddOns : [],
      })
      .then((res) => {
        if (active) setPriceQuote(res);
      })
      .catch((err) => {
        if (active) setErrorMessage(err.response?.data?.message || 'Unable to calculate booking pricing.');
      })
      .finally(() => {
        if (active) setLoadingQuote(false);
      });

    return () => { active = false; };
  }, [
    step,
    selectedInstructorId,
    selectedServiceId,
    selectedPackageId,
    selectedCustomerPackageId,
    selectedMode,
    selectedDurationMinutes,
    selectedAddOns,
    baseServiceForAvailability?.id,
  ]);

  const selectedInstructor = useMemo(
    () => providers.find((p) => String(p.id) === String(selectedInstructorId)) || null,
    [providers, selectedInstructorId]
  );

  const selectedService = useMemo(
    () => services.find((s) => String(s.id) === String(selectedServiceId)) || null,
    [services, selectedServiceId]
  );

  const selectedPackage = useMemo(
    () => packages.find((p) => String(p.id) === String(selectedPackageId)) || null,
    [packages, selectedPackageId]
  );

  const selectedCustomerPackage = useMemo(
    () => customerPackages.find((cp) => String(cp.id) === String(selectedCustomerPackageId)) || null,
    [customerPackages, selectedCustomerPackageId]
  );

  const firstPackageSlot = packageSlots.find((slot) => slot.minutes >= 60);
  const packageScheduleComplete = requiredMinutes > 0 && scheduledMinutes === requiredMinutes && Boolean(firstPackageSlot);

  const selectPackageSlot = (slot) => {
    setErrorMessage('');
    if (loadingSlots || slotDuration < 15) return;
    const end = computeEndTimeString(slot.start_time, slotDuration);
    const buffer = Number(selectedInstructor?.travel_buffer_minutes ?? 15) * 60000;
    const timestamp = (value) => Date.parse(value.replace(' ', 'T') + 'Z');
    if (packageSlots.some((item) => timestamp(slot.start_time) < timestamp(item.end_time) + buffer
      && timestamp(end) > timestamp(item.start_time) - buffer)) {
      setErrorMessage('Choose a time that does not overlap another selected lesson or its travel buffer.');
      return;
    }
    setPackageSlots((current) => [...current, { ...slot, end_time: end, minutes: slotDuration }]);
  };

  const handleCheckEmail = async (rawEmail) => {
    const clean = String(rawEmail || '').trim();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) || (isAuthenticated && isCustomer)) {
      setEmailConflict(null);
      return false;
    }
    try {
      const res = await authService.checkBookingEmail(clean);
      setEmailConflict(res);
      return Boolean(res?.exists);
    } catch {
      return false;
    }
  };

  const handleBack = () => {
    setErrorMessage('');
    setStep((prev) => Math.max(1, prev - 1));
  };

  const handleContinue = async () => {
    setErrorMessage('');

    if (step === 1) {
      if (!addressState?.locationId || !addressState?.matchedLocation) {
        setErrorMessage('Please search and select a supported South Australia street address or suburb, or use your current location.');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!selectedInstructorId || !selectedInstructor) {
        setErrorMessage(`Please select an ${isTestMode ? 'examiner' : 'instructor'} to continue.`);
        return;
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      if (selectedMode === 'package' && !selectedPackage) {
        setErrorMessage('Please select a lesson package.');
        return;
      }
      if (selectedMode === 'customer_package' && !selectedCustomerPackage) {
        setErrorMessage('Please select one of your active packages.');
        return;
      }
      if (selectedMode === 'service' && !selectedService) {
        setErrorMessage('Please select a lesson or test option.');
        return;
      }

      const effectiveDuration = selectedMode === 'service'
        ? Number(selectedService?.duration_minutes || 60)
        : Number(selectedDurationMinutes || 60);
      if (!baseServiceForAvailability || !Number.isFinite(effectiveDuration) || effectiveDuration <= 0
        || (selectedMode === 'customer_package' && effectiveDuration > Number(selectedCustomerPackage.remaining_minutes))) {
        setErrorMessage('Choose an available lesson duration before continuing.');
        return;
      }
      if (effectiveDuration !== selectedDurationMinutes) setSelectedSlot(null);
      setSelectedDurationMinutes(effectiveDuration);
      setStep(4);
      return;
    }

    if (step === 4) {
      if (packagePlan) {
        if (!packageScheduleComplete) {
          setErrorMessage('Schedule all package hours before continuing.');
          return;
        }
        setSelectedSlot(firstPackageSlot);
        setStep(5);
        return;
      }
      if (!selectedSlot || !baseServiceForAvailability) {
        setErrorMessage('Please choose an available date and start time to continue.');
        return;
      }
      setValidatingDuration(true);
      try {
        await bookingService.validateSlotDuration({
          instructor_id: Number(selectedInstructorId),
          location_id: Number(addressState.locationId),
          service_type_id: Number(baseServiceForAvailability.id),
          start_time: selectedSlot.start_time,
          duration_minutes: selectedDurationMinutes,
        });
        setStep(5);
      } catch (err) {
        const msg = err.response?.data?.message || 'This duration does not fit inside the instructor\'s open availability for the chosen start time.';
        setSelectedSlot(null);
        setErrorMessage(msg);
        refreshSlots();
      } finally {
        setValidatingDuration(false);
      }
      return;
    }

    if (step === 5) {
      if (!customerDetails.firstName.trim() || !customerDetails.lastName.trim() || !customerDetails.phone.trim()) {
        setErrorMessage('Please fill in your First Name, Last Name, and Phone Number.');
        return;
      }
      if (!(isAuthenticated && isCustomer)) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerDetails.email.trim())) {
          setErrorMessage('Please enter a valid Email Address.');
          return;
        }
        const exists = await handleCheckEmail(customerDetails.email.trim());
        if (exists) {
          setErrorMessage('Please sign in or verify your email ownership above before proceeding to payment.');
          return;
        }
      }
      if (!customerDetails.termsAccepted) {
        setErrorMessage('Please accept the Booking Terms, Cancellation Policy, and Privacy Policy.');
        return;
      }
      setStep(6);
    }
  };

  const computeEndTimeString = (startTimeStr, mins) => {
    const m = String(startTimeStr).match(/^(\d{4})-(\d{2})-(\d{2})\s(\d{2}):(\d{2}):(\d{2})$/);
    if (!m) return selectedSlot?.end_time;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]) + Number(mins), 0);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
  };

  const handleConfirmStripe = async () => {
    setErrorMessage('');
    if (packagePlan && !packageScheduleComplete) {
      setErrorMessage('Schedule all package hours before paying.');
      setStep(4);
      return;
    }
    setProcessingPayment(true);
    try {
      const first = packagePlan ? firstPackageSlot : selectedSlot;
      const minutes = packagePlan ? first.minutes : selectedDurationMinutes;
      const endTimeStr = computeEndTimeString(first.start_time, minutes);
      const payload = {
        service_type_id: Number(selectedMode === 'service' ? selectedService.id : baseServiceForAvailability.id),
        instructor_id: Number(selectedInstructorId),
        location_id: Number(addressState.locationId),
        package_id: selectedMode === 'package' && selectedPackage ? Number(selectedPackage.id) : null,
        vort_add_ons: !isTestMode ? selectedAddOns : [],
        start_time: first.start_time,
        end_time: endTimeStr,
        lesson_duration_minutes: minutes,
        ...(packagePlan ? { package_sessions: packageSlots.filter((slot) => slot !== first)
          .map(({ start_time, end_time }) => ({ start_time, end_time })) } : {}),
        pickup_address: addressState.formattedAddress || addressState.matchedLocation?.name,
        pickup_suburb: addressState.suburb || addressState.matchedLocation?.name || '',
        pickup_postcode: addressState.postcode || addressState.matchedLocation?.postcode || '',
        pickup_latitude: addressState.lat,
        pickup_longitude: addressState.lng,
        first_name: customerDetails.firstName.trim(),
        last_name: customerDetails.lastName.trim(),
        customer_name: `${customerDetails.firstName.trim()} ${customerDetails.lastName.trim()}`.trim(),
        customer_email: (isAuthenticated && isCustomer && user?.email) ? user.email : customerDetails.email.trim(),
        customer_phone: customerDetails.phone.trim(),
        terms_accepted: customerDetails.termsAccepted ? 1 : 0,
      };

      const res = await paymentService.createStripeCheckoutSession(payload);
      if (res?.checkout_url) {
        try {
          const draft = JSON.parse(sessionStorage.getItem(draftStorageKey));
          if (draft && res.booking_reference) {
            sessionStorage.setItem(draftStorageKey, JSON.stringify({
              ...draft,
              checkoutReference: res.booking_reference,
              checkoutSessionId: res.session_id,
            }));
          }
        } catch {
          // Checkout can still proceed when session storage is unavailable.
        }
        window.location.href = res.checkout_url;
      } else {
        throw new Error('Unable to create Stripe checkout session.');
      }
    } catch (err) {
      setErrorMessage(err.response?.data?.message || err.message || 'Unable to start payment. Please check slot availability.');
      setProcessingPayment(false);
    }
  };

  const handleConfirmCredits = async () => {
    setErrorMessage('');
    setProcessingPayment(true);
    try {
      const res = await bookingService.bookWithPackageCredits({
        customer_package_id: Number(selectedCustomerPackageId),
        service_type_id: Number(baseServiceForAvailability.id),
        instructor_id: Number(selectedInstructorId),
        location_id: Number(addressState.locationId),
        start_time: selectedSlot.start_time,
        duration_minutes: selectedDurationMinutes,
        pickup_address: addressState.formattedAddress || addressState.matchedLocation?.name,
        pickup_suburb: addressState.suburb || addressState.matchedLocation?.name || '',
        pickup_postcode: addressState.postcode || addressState.matchedLocation?.postcode || '',
        pickup_latitude: addressState.lat,
        pickup_longitude: addressState.lng,
      });
      setConfirmedBooking(res?.booking || res);
      setStep(7);
      sessionStorage.removeItem(draftStorageKey);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Unable to confirm package credit booking.');
    } finally {
      setProcessingPayment(false);
    }
  };

  const stepHeading = [
    '1. Choose Your Address',
    isTestMode ? '2. Choose Authorised VORT Examiner' : '2. Choose Your Driving Instructor',
    isTestMode ? '3. Choose VORT Test Service' : '3. Choose Lesson or Package',
    '4. Choose Date and Time',
    '5. Your Details',
    '6. Review and Payment',
    '7. Booking Confirmed',
  ][step - 1];

  return (
    <div className="bw-shell" id="booking-location" ref={bookingLocationRef} tabIndex={-1}>
      {/* Responsive 7-Step Progress Stepper */}
      <nav className="bw-stepper-bar" aria-label="Booking progress">
        <div className="bw-stepper-track">
          {stepsMeta.map((s, idx) => {
            const isActive = step === s.num;
            const isCompleted = step > s.num || step === 7;
            const clickable = step < 7 && s.num < step;
            return (
              <React.Fragment key={s.num}>
                <button
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && setStep(s.num)}
                  className={`bw-step-item ${isActive ? 'is-active' : ''} ${isCompleted ? 'is-completed' : ''} ${clickable ? 'is-clickable' : ''}`}
                >
                  <span className="bw-step-circle">
                    {isCompleted && !isActive ? <Check size={14} strokeWidth={2.8} /> : s.num}
                  </span>
                  <span className="bw-step-label">{s.label}</span>
                </button>
                {idx < stepsMeta.length - 1 && (
                  <span className={`bw-step-connector ${isCompleted ? 'is-completed' : ''}`} />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </nav>

      {/* Main 2-Column Workspace */}
      <div className={`bw-workspace ${step === 7 ? 'is-confirmed' : ''}`}>
        <div className="bw-main-col">
          <h2 key={step} id="vort-booking-title" className="bw-main-title">{stepHeading}</h2>

          {errorMessage && (
            <div className="bw-alert-banner" role="alert">
              <AlertCircle size={18} />
              <span>{errorMessage}</span>
            </div>
          )}

          {loadingInitial ? (
            <div className="skeleton-shimmer" style={{ height: '340px', borderRadius: '14px' }} />
          ) : (
            <>
              {step === 1 && (
                <AddressMapStep
                  locations={locations}
                  addressState={addressState}
                  isTestMode={isTestMode}
                  googleMapsApiKey={publicSettings?.google_maps_api_key || ''}
                  onChangeAddress={(next) => {
                    const locChanged = String(next.locationId || '') !== String(addressState?.locationId || '');
                    setAddressState(next);
                    if (locChanged) {
                      setSelectedInstructorId('');
                      setSelectedSlot(null);
                      setPackageSlots([]);
                    }
                  }}
                />
              )}

              {step === 2 && (
                <InstructorStep
                  providers={providers}
                  loading={loadingProviders}
                  isTestMode={isTestMode}
                  selectedLocation={addressState?.matchedLocation}
                  selectedInstructorId={selectedInstructorId}
                  onSelectInstructor={(prov) => {
                    if (String(prov.id) !== String(selectedInstructorId)) {
                      setSelectedInstructorId(String(prov.id));
                      setSelectedSlot(null);
                      setPackageSlots([]);
                    }
                  }}
                />
              )}

              {packagePlan && step >= 4 && step <= 6 && (
                <section className="bw-card bw-package-schedule" aria-label="Package lesson schedule">
                  <div className="bw-package-schedule-header">
                    <h3>Package lesson schedule</h3>
                    <p role="status">{scheduledMinutes} of {requiredMinutes} min scheduled</p>
                  </div>
                  <progress className="bw-package-progress" aria-label="Package minutes scheduled" value={scheduledMinutes} max={requiredMinutes} />
                  <ol className="bw-package-hour-grid" aria-label="Scheduled package hours">
                    {packageHourBoxes.map(({ capacity, sessions }, index) => {
                      const filled = sessions.reduce((total, item) => total + item.minutes, 0);
                      return (
                        <li key={index} className="bw-package-hour" data-filled={filled === capacity}>
                          <strong>{capacity === 60 ? `Hour ${index + 1}` : `Hour ${index + 1} · ${capacity} min`}</strong>
                          {filled === capacity && <Check className="bw-package-check" size={16} aria-label="Hour scheduled" role="img" />}
                          {sessions.length === 0 && <span>Pick a time</span>}
                          {sessions.map(({ slot, minutes, isFirst }) => (
                            <div className="bw-package-hour-session" key={slot.start_time}>
                              <span>{new Date(slot.start_time.slice(0, 10) + 'T00:00:00Z')
                                .toLocaleDateString('en-AU', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })}</span>
                              <span>{slot.display_time || slot.start_time.slice(11, 16)} · {minutes} min</span>
                              {!isFirst && <small>Same lesson</small>}
                              {step === 4 && isFirst && (
                                <button type="button" className="bw-package-remove" aria-label={`Remove lesson on ${slot.start_time}`}
                                  onClick={() => setPackageSlots((current) => current.filter((item) => item !== slot))}>
                                  Remove
                                </button>
                              )}
                            </div>
                          ))}
                          {filled > 0 && filled < capacity && <small>{capacity - filled} min to schedule</small>}
                        </li>
                      );
                    })}
                  </ol>
                  {step === 4 && remainingMinutes > 0 && <p>Choose a date and start time for your next {slotDuration}-minute lesson.</p>}
                </section>
              )}
              {step === 4 && (!packagePlan || remainingMinutes > 0) && (
                <DateTimeStep
                  dateRange={dateRange}
                  dateAvailabilityMap={dateAvailabilityMap}
                  minutesByDate={packagePlan ? minutesByDate : undefined}
                  selectedDate={selectedDate}
                  minDate={adelaideToday}
                  slots={slots}
                  loadingSlots={loadingSlots}
                  loadingDates={loadingDates}
                  calendarWarning={calendarWarning}
                  selectedSlot={packagePlan ? null : selectedSlot}
                  selectedInstructor={selectedInstructor}
                  onSelectDate={(d) => { setSelectedDate(d); setSelectedSlot(null); }}
                  onSelectSlot={packagePlan ? selectPackageSlot : setSelectedSlot}
                  onRefresh={refreshSlots}
                />
              )}

              {step === 3 && (
                <LessonPackageStep
                  isTestMode={isTestMode}
                  services={services}
                  packages={packages}
                  customerPackages={customerPackages}
                  vortAddOnsCatalog={publicSettings?.vort_add_ons || {}}
                  selectedMode={selectedMode}
                  selectedServiceId={selectedServiceId}
                  selectedPackageId={selectedPackageId}
                  selectedCustomerPackageId={selectedCustomerPackageId}
                  selectedDurationMinutes={selectedDurationMinutes}
                  selectedAddOns={selectedAddOns}
                  onSelectService={(svc) => {
                    setSelectedMode('service');
                    setSelectedServiceId(String(svc.id));
                    setSelectedDurationMinutes(Number(svc.duration_minutes || 60));
                    setHasChosenPlan(true);
                    setSelectedSlot(null);
                    setPackageSlots([]);
                  }}
                  onSelectPackage={(pkg) => {
                    setSelectedMode('package');
                    setSelectedPackageId(String(pkg.id));
                    setSelectedDurationMinutes(Number(pkg.default_first_lesson_minutes || 60));
                    setHasChosenPlan(true);
                    setSelectedSlot(null);
                    setPackageSlots([]);
                  }}
                  onSelectCustomerPackage={(cp) => {
                    setSelectedMode('customer_package');
                    setSelectedCustomerPackageId(String(cp.id));
                    setSelectedDurationMinutes(Number(cp.default_lesson_minutes || 60));
                    setHasChosenPlan(true);
                    setSelectedSlot(null);
                    setPackageSlots([]);
                  }}
                  onSelectDuration={(mins) => {
                    setSelectedDurationMinutes(mins);
                    setSelectedSlot(null);
                    setPackageSlots([]);
                  }}
                  onToggleAddOn={(key) => {
                    setSelectedAddOns((prev) =>
                      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
                    );
                  }}
                />
              )}

              {step === 5 && (
                <CustomerDetailsStep
                  customerDetails={customerDetails}
                  onChangeDetails={(patch) => setCustomerDetails((prev) => ({ ...prev, ...patch }))}
                  emailConflict={emailConflict}
                  onCheckEmail={handleCheckEmail}
                  onClearConflict={() => setEmailConflict(null)}
                />
              )}

              {step === 6 && (
                <ReviewPaymentStep
                  addressState={addressState}
                  selectedInstructor={selectedInstructor}
                  selectedDate={packagePlan ? firstPackageSlot?.start_time.slice(0, 10) : selectedDate}
                  selectedSlot={packagePlan ? firstPackageSlot : selectedSlot}
                  selectedMode={selectedMode}
                  selectedService={selectedService}
                  selectedPackage={selectedPackage}
                  selectedCustomerPackage={selectedCustomerPackage}
                  selectedDurationMinutes={packagePlan ? firstPackageSlot?.minutes : selectedDurationMinutes}
                  selectedAddOns={selectedAddOns}
                  vortAddOnsCatalog={publicSettings?.vort_add_ons || {}}
                  customerDetails={customerDetails}
                  priceQuote={priceQuote}
                  loadingQuote={loadingQuote}
                  processingPayment={processingPayment}
                  onJumpToStep={(target) => { setErrorMessage(''); setStep(target); }}
                  onConfirmStripe={handleConfirmStripe}
                  onConfirmCredits={handleConfirmCredits}
                />
              )}

              {step === 7 && confirmedBooking && (
                <div className="bw-confirmed-card">
                  <div className="bw-confirmed-badge">
                    <CheckCircle2 size={36} />
                  </div>
                  <h3>Your Lesson Is Confirmed!</h3>
                  <p>
                    Booking Reference: <strong>{confirmedBooking.booking_reference}</strong>
                  </p>
                  <div className="bw-confirmed-grid">
                    <div>
                      <span>Instructor</span>
                      <strong>{confirmedBooking.instructor?.name || displayProviderName(selectedInstructor)}</strong>
                    </div>
                    <div>
                      <span>Address</span>
                      <strong>{confirmedBooking.pickup_address || addressState?.formattedAddress}</strong>
                    </div>
                    <div>
                      <span>Date &amp; Time</span>
                      <strong>{selectedDate} &bull; {selectedSlot?.display_time} ({selectedDurationMinutes} mins)</strong>
                    </div>
                    <div>
                      <span>Payment</span>
                      <strong>Package Credits Applied ($0.00 AUD)</strong>
                    </div>
                  </div>
                  <div className="bw-confirmed-actions">
                    <Link to="/dashboard" className="button button-primary flash-sweep">
                      View Dashboard <ArrowRight size={15} />
                    </Link>
                    <Link to="/dashboard/bookings" className="button button-outline">
                      View Booking <ExternalLink size={15} />
                    </Link>
                  </div>
                </div>
              )}

              {/* Navigation Buttons (Back / Continue) */}
              {step < 6 && (
                <div className="bw-nav-footer">
                  {step > 1 ? (
                    <button type="button" className="button button-outline" onClick={handleBack}>
                      <ArrowLeft size={16} /> Back
                    </button>
                  ) : <span />}

                  <button
                    type="button"
                    className="bw-continue-btn flash-sweep"
                    disabled={validatingDuration || (step === 4 && packagePlan && !packageScheduleComplete)}
                    onClick={handleContinue}
                  >
                    {validatingDuration ? 'Validating Slot...' : 'Continue'}
                    <ArrowRight size={16} />
                  </button>
                </div>
              )}

              {step === 6 && (
                <div className="bw-nav-footer">
                  <button type="button" className="button button-outline" onClick={handleBack}>
                    <ArrowLeft size={16} /> Back to Details
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Sticky Live Booking Summary Sidebar (hidden on final confirmed view) */}
        {step < 7 && (
          <aside className="bw-sidebar" aria-label="Booking Summary">
            <div className="bw-card bw-summary-card">
              <div className="bw-summary-header">
                <h3>Booking Summary</h3>
                <span>{isTestMode ? 'VORT Test' : 'Driving Lesson'}</span>
              </div>

              <div className="bw-summary-body">
                <div className="bw-summary-item">
                  <span><MapPin size={14} /> Address</span>
                  <strong>{addressState?.matchedLocation?.name || addressState?.suburb || 'Not selected yet'}</strong>
                  {step > 1 && (
                    <button type="button" className="bw-change-inline" onClick={() => setStep(1)}>Change</button>
                  )}
                </div>

                <div className="bw-summary-item">
                  <span><User size={14} /> {isTestMode ? 'Examiner' : 'Instructor'}</span>
                  <strong>{selectedInstructor ? displayProviderName(selectedInstructor) : 'Not selected yet'}</strong>
                  {step > 2 && (
                    <button type="button" className="bw-change-inline" onClick={() => setStep(2)}>Change</button>
                  )}
                </div>

                <div className="bw-summary-item">
                  <span><Calendar size={14} /> Date &amp; Time</span>
                  {!packagePlan && <strong>{selectedSlot ? `${selectedDate} · ${selectedSlot.display_time}` : 'Not selected yet'}</strong>}
                  {packagePlan && (
                    orderedPackageSlots.length > 0 ? (
                      <ul className="bw-package-summary-sessions">
                        {orderedPackageSlots.map((slot) => (
                          <li key={slot.start_time}>
                            <strong>{new Date(slot.start_time.slice(0, 10) + 'T00:00:00Z')
                              .toLocaleDateString('en-AU', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })}</strong>
                            <span>{slot.display_time || slot.start_time.slice(11, 16)} · {slot.minutes} min</span>
                          </li>
                        ))}
                      </ul>
                    ) : <strong>Not selected yet</strong>
                  )}
                  {step > 4 && (
                    <button type="button" className="bw-change-inline" onClick={() => setStep(4)}>Change</button>
                  )}
                </div>

                {hasChosenPlan && (selectedService || selectedPackage || selectedCustomerPackage) && (
                  <div className="bw-summary-item">
                    <span><Package size={14} /> Option</span>
                    <strong>
                      {selectedMode === 'customer_package' && selectedCustomerPackage
                        ? `${selectedCustomerPackage.package_name} (Credit)`
                        : selectedMode === 'package' && selectedPackage
                          ? `${selectedPackage.name}`
                          : selectedService?.name}
                    </strong>
                    {step > 3 && (
                      <button type="button" className="bw-change-inline" onClick={() => setStep(3)}>Change</button>
                    )}
                  </div>
                )}
              </div>

              {hasChosenPlan && (selectedService || selectedPackage || selectedCustomerPackage) && (
                <div className="bw-total-row">
                  <span>Estimated Total</span>
                  <span className="bw-total-amount">
                    {selectedMode === 'customer_package'
                      ? '$0.00 AUD'
                      : selectedMode === 'package' && selectedPackage
                        ? `$${Number(selectedPackage.current_price).toFixed(2)}`
                        : selectedService
                          ? `$${Number(selectedService.price).toFixed(2)}`
                          : '—'}
                  </span>
                </div>
              )}

              <div className="bw-summary-footer">
                <div className="bw-trust-mini">
                  <ShieldCheck size={15} />
                  <span>Live Google Calendar verified &amp; Stripe encrypted checkout</span>
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
