import React, { useEffect, useRef, useState } from 'react';
import {
  MapPin,
  Navigation,
  Search,
  Loader2,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  resolveAddressSuggestion,
  searchAustralianAddresses,
  searchLocalSuburbs,
} from '../../utils/addressSearch';
import { matchBookingLocation } from '../../utils/matchBookingLocation';

let googleMapsScriptPromise = null;
function loadGoogleMapsSdk(apiKey) {
  if (!apiKey) return Promise.resolve(null);
  if (window.google?.maps?.places) return Promise.resolve(window.google.maps);
  if (googleMapsScriptPromise) return googleMapsScriptPromise;

  googleMapsScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[data-sd-gmaps="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google?.maps || null));
      existing.addEventListener('error', () => resolve(null));
      return;
    }
    const script = document.createElement('script');
    script.dataset.sdGmaps = '1';
    script.async = true;
    script.defer = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places&region=AU`;
    script.onload = () => resolve(window.google?.maps || null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });

  return googleMapsScriptPromise;
}

function formatNominatimAddress(data) {
  const addr = data?.address || {};
  const house = addr.house_number || '';
  const road = addr.road || addr.pedestrian || addr.footway || '';
  const street = [house, road].filter(Boolean).join(' ');
  const suburb = addr.suburb || addr.town || addr.city_district || addr.village || addr.city || '';
  const state = addr.state_code || (addr.state === 'South Australia' ? 'SA' : addr.state) || 'SA';
  const postcode = addr.postcode || '';
  const formatted = [street, suburb, `${state} ${postcode}`.trim()].filter(Boolean).join(', ') || data?.display_name || '';

  return { formatted, suburb, state, postcode };
}

export default function AddressMapStep({
  locations = [],
  addressState,
  isTestMode = false,
  googleMapsApiKey = '',
  onChangeAddress,
}) {
  const effectiveKey = googleMapsApiKey || import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const [searchTerm, setSearchTerm] = useState(addressState?.formattedAddress || '');
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const lastSearchRef = useRef(0);

  useEffect(() => {
    if (addressState?.formattedAddress && !searchTerm) {
      setSearchTerm(addressState.formattedAddress);
    }
  }, [addressState?.formattedAddress]);

  useEffect(() => {
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const commitLocation = (payload) => {
    const matched = matchBookingLocation(
      locations,
      {
        locationId: payload.locationId || null,
        formatted: payload.formattedAddress,
        suburb: payload.suburb,
        postcode: payload.postcode,
      },
      isTestMode
    );

    const stateCode = (payload.state || 'SA').toUpperCase();
    const isOutOfSA = stateCode && stateCode !== 'SA' && stateCode !== 'SOUTH AUSTRALIA';

    onChangeAddress({
      formattedAddress: payload.formattedAddress || '',
      suburb: payload.suburb || matched?.name || '',
      postcode: payload.postcode || matched?.postcode || '',
      state: stateCode || 'SA',
      lat: payload.lat != null ? Number(payload.lat) : null,
      lng: payload.lng != null ? Number(payload.lng) : null,
      locationId: matched?.id ? String(matched.id) : '',
      matchedLocation: matched || null,
    });

    if (isOutOfSA) {
      setNotice('We currently operate only in supported South Australia service areas.');
    } else if (!matched) {
      setNotice('This address is outside our currently active suburbs. Please search a nearby South Australian suburb.');
    } else {
      setNotice('');
    }
  };

  // Attach Google Places Autocomplete silently to the input when configured
  useEffect(() => {
    let active = true;
    if (!effectiveKey || !inputRef.current) return undefined;

    loadGoogleMapsSdk(effectiveKey).then((gmaps) => {
      if (!active || !inputRef.current || !gmaps?.places?.Autocomplete) return;
      const ac = new gmaps.places.Autocomplete(inputRef.current, {
        componentRestrictions: { country: 'au' },
        fields: ['formatted_address', 'address_components', 'geometry'],
      });
      ac.addListener('place_changed', () => {
        const place = ac.getPlace();
        const loc = place?.geometry?.location;
        if (!loc) return;
        const components = place.address_components || [];
        const suburbComp = components.find((c) => c.types.includes('locality'))
          || components.find((c) => c.types.includes('sublocality'));
        const postcodeComp = components.find((c) => c.types.includes('postal_code'));
        const stateComp = components.find((c) => c.types.includes('administrative_area_level_1'));
        const formatted = place.formatted_address || inputRef.current.value;
        setSearchTerm(formatted);
        setDropdownOpen(false);
        commitLocation({
          formattedAddress: formatted,
          suburb: suburbComp?.long_name || '',
          postcode: postcodeComp?.long_name || '',
          state: stateComp?.short_name || 'SA',
          lat: loc.lat(),
          lng: loc.lng(),
        });
      });
    });

    return () => { active = false; };
  }, [effectiveKey]);

  // Live SA address + active suburb autocomplete suggestions
  useEffect(() => {
    const q = searchTerm.trim();
    if (!dropdownOpen) return;

    if (q.length < 2) {
      const localMatches = searchLocalSuburbs(locations, q, 6).map((loc) => ({
        id: `local-${loc.id}`,
        primaryText: loc.name,
        secondaryText: `SA ${loc.postcode || ''}${loc.is_test_centre ? ' · DIT Test Hub' : ''}`.trim(),
        formatted: `${loc.name}, SA ${loc.postcode || ''}`.trim(),
        suburb: loc.name,
        postcode: loc.postcode || '',
        state: loc.state || 'SA',
        locationId: String(loc.id),
      }));
      setSuggestions(localMatches);
      return;
    }

    const requestId = ++lastSearchRef.current;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const localMatches = searchLocalSuburbs(locations, q, 4).map((loc) => ({
          id: `local-${loc.id}`,
          primaryText: loc.name,
          secondaryText: `SA ${loc.postcode || ''}${loc.is_test_centre ? ' · DIT Test Hub' : ''}`.trim(),
          formatted: `${loc.name}, SA ${loc.postcode || ''}`.trim(),
          suburb: loc.name,
          postcode: loc.postcode || '',
          state: loc.state || 'SA',
          locationId: String(loc.id),
        }));

        const remote = await searchAustralianAddresses(q, { limit: 6, biasSouthAustralia: true });
        if (lastSearchRef.current !== requestId) return;

        const merged = [...localMatches];
        remote.forEach((item) => {
          const label = (item.formatted || item.display_name || '').toLowerCase();
          if (!merged.some((m) => (m.formatted || '').toLowerCase() === label)) {
            merged.push(item);
          }
        });
        setSuggestions(merged.slice(0, 7));
      } finally {
        if (lastSearchRef.current === requestId) setSearching(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [searchTerm, dropdownOpen, locations]);

  const handleSelectSuggestion = async (item) => {
    setSearching(true);
    try {
      const resolved = item.magicKey ? await resolveAddressSuggestion(item) : item;
      const formatted = resolved.formatted || resolved.display_name || resolved.primaryText || '';
      setSearchTerm(formatted);
      setDropdownOpen(false);

      commitLocation({
        formattedAddress: formatted,
        suburb: resolved.suburb || resolved.primaryText || '',
        postcode: resolved.postcode || '',
        state: resolved.state || 'SA',
        lat: resolved.lat ?? null,
        lng: resolved.lng ?? null,
        locationId: resolved.locationId,
      });
    } finally {
      setSearching(false);
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setNotice('Geolocation is not supported by your browser. Search your address above instead.');
      return;
    }
    setLocating(true);
    setNotice('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}&addressdetails=1`
          );
          const data = await res.json();
          const parsed = formatNominatimAddress(data);
          const cleanAddress = parsed.formatted || `${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}`;
          setSearchTerm(cleanAddress);
          commitLocation({
            formattedAddress: cleanAddress,
            suburb: parsed.suburb,
            postcode: parsed.postcode,
            state: parsed.state,
            lat: latitude,
            lng: longitude,
          });
        } catch {
          setNotice('Current location could not be resolved. Please search your street address or suburb above.');
        } finally {
          setLocating(false);
        }
      },
      () => {
        setNotice('Could not access GPS permission. Search for your address above.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div ref={wrapRef} className="bw-step1-address-shell">
      <div className="bw-map-toolbar">
        <div className="bw-map-search-box">
          <Search size={15} className="bw-map-search-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            className="bw-map-search-input"
            value={searchTerm}
            onFocus={() => setDropdownOpen(true)}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setDropdownOpen(true);
            }}
            placeholder={
              isTestMode
                ? 'Search South Australia VORT test centre or street address...'
                : 'Search your street address, school, or Adelaide suburb...'
            }
            aria-label="Search pickup or test address"
          />
          {searchTerm && (
            <button
              type="button"
              className="bw-map-clear-btn"
              onClick={() => {
                setSearchTerm('');
                onChangeAddress({
                  formattedAddress: '',
                  suburb: '',
                  postcode: '',
                  state: 'SA',
                  lat: null,
                  lng: null,
                  locationId: '',
                  matchedLocation: null,
                });
                setNotice('');
                setDropdownOpen(true);
              }}
              aria-label="Clear address"
            >
              <X size={14} />
            </button>
          )}
          <button
            type="button"
            className="bw-map-search-btn"
            disabled={searching}
            onClick={() => setDropdownOpen(true)}
          >
            {searching ? <Loader2 size={14} className="bw-spin" /> : 'Search'}
          </button>
        </div>

        <button
          type="button"
          className="bw-map-gps-btn"
          onClick={handleUseMyLocation}
          disabled={locating}
        >
          {locating ? <Loader2 size={15} className="bw-spin" /> : <Navigation size={15} />}
          <span>{locating ? 'Locating...' : 'Use My Current Location'}</span>
        </button>
      </div>

      {dropdownOpen && suggestions.length > 0 && (
        <div className="bw-map-results" role="listbox" aria-label="Address suggestions">
          {suggestions.map((item, idx) => (
            <button
              key={item.id || idx}
              type="button"
              className="bw-map-result-item"
              onClick={() => handleSelectSuggestion(item)}
            >
              <MapPin size={14} />
              <span className="bw-map-result-text">
                <strong>{item.primaryText || item.formatted}</strong>
                {item.secondaryText && <small>{item.secondaryText}</small>}
              </span>
            </button>
          ))}
        </div>
      )}

      {addressState?.matchedLocation && (
        <div className="bw-map-footer-note">
          <span className="bw-map-selected-badge">
            <CheckCircle2 size={14} />
            {addressState.matchedLocation.name} · SA {addressState.matchedLocation.postcode}
          </span>
        </div>
      )}

      {notice && (
        <div className="bw-map-notice" role="alert">
          <AlertTriangle size={15} />
          <span>{notice}</span>
        </div>
      )}
    </div>
  );
}
