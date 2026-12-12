import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  Navigation,
  Search,
  Loader2,
  Building2,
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

const ADELAIDE_CENTER = { lat: -34.9285, lng: 138.6007 };

const SUBURB_COORDS = {
  adelaide: { lat: -34.9285, lng: 138.6007 },
  thebarton: { lat: -34.9094, lng: 138.5742 },
  marion: { lat: -35.0124, lng: 138.5453 },
  'port adelaide': { lat: -34.8473, lng: 138.5062 },
  elizabeth: { lat: -34.7165, lng: 138.6708 },
  gawler: { lat: -34.5982, lng: 138.7450 },
  modbury: { lat: -34.8325, lng: 138.6852 },
  'noarlunga centre': { lat: -35.1419, lng: 138.4978 },
  'mount barker': { lat: -35.0688, lng: 138.8602 },
  mitcham: { lat: -34.9808, lng: 138.6203 },
  prospect: { lat: -34.8834, lng: 138.5942 },
};

const QUICK_TEST_HUBS = ['Thebarton', 'Marion', 'Port Adelaide', 'Modbury', 'Elizabeth'];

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

function createPinIcon() {
  return L.divIcon({
    className: 'bw-leaflet-pin-icon',
    html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#1B6C31;border:3px solid #ffffff;box-shadow:0 4px 12px rgba(13,38,69,0.35);transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:50%;background:#ffffff;transform:rotate(45deg);"></div></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
  });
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
  const [resolvingPin, setResolvingPin] = useState(false);
  const [usingGoogleMaps, setUsingGoogleMaps] = useState(false);
  const [notice, setNotice] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [suburbFilter, setSuburbFilter] = useState('');

  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const mapContainerRef = useRef(null);
  const leafletMapRef = useRef(null);
  const leafletMarkerRef = useRef(null);
  const gmapRef = useRef(null);
  const gmarkerRef = useRef(null);
  const lastSearchRef = useRef(0);

  // Keep input synced when returning or loading from sessionStorage
  useEffect(() => {
    if (addressState?.formattedAddress && !searchTerm) {
      setSearchTerm(addressState.formattedAddress);
    }
  }, [addressState?.formattedAddress]);

  // Outside click closes dropdown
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
      setNotice('This address is outside our currently active suburbs. Please select one of our supported South Australian areas below.');
    } else {
      setNotice('');
    }
  };

  const panMapTo = (lat, lng) => {
    if (lat == null || lng == null) return;
    if (gmapRef.current && gmarkerRef.current) {
      const pos = { lat: Number(lat), lng: Number(lng) };
      gmapRef.current.panTo(pos);
      gmapRef.current.setZoom(15);
      gmarkerRef.current.setPosition(pos);
    } else if (leafletMapRef.current && leafletMarkerRef.current) {
      leafletMapRef.current.setView([Number(lat), Number(lng)], 15, { animate: true });
      leafletMarkerRef.current.setLatLng([Number(lat), Number(lng)]);
    }
  };

  const reverseLookupCoordinates = async (lat, lng) => {
    setResolvingPin(true);
    setNotice('');
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&addressdetails=1`
      );
      const data = await res.json();
      const parsed = formatNominatimAddress(data);
      const cleanAddress = parsed.formatted || `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
      setSearchTerm(cleanAddress);
      commitLocation({
        formattedAddress: cleanAddress,
        suburb: parsed.suburb,
        postcode: parsed.postcode,
        state: parsed.state,
        lat,
        lng,
      });
    } catch {
      setNotice('Dropped pin location could not be reverse-looked up. Select a suburb or search an address.');
    } finally {
      setResolvingPin(false);
    }
  };

  // Initialize Google Maps (if API key configured) or interactive Leaflet Map fallback
  useEffect(() => {
    let active = true;
    const initLat = addressState?.lat ?? ADELAIDE_CENTER.lat;
    const initLng = addressState?.lng ?? ADELAIDE_CENTER.lng;

    const mountLeafletFallback = () => {
      if (!active || !mapContainerRef.current || leafletMapRef.current) return;
      const map = L.map(mapContainerRef.current, {
        center: [initLat, initLng],
        zoom: addressState?.lat ? 14 : 11,
        zoomControl: true,
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      const marker = L.marker([initLat, initLng], {
        draggable: true,
        icon: createPinIcon(),
      }).addTo(map);

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        reverseLookupCoordinates(pos.lat, pos.lng);
      });

      map.on('click', (ev) => {
        marker.setLatLng(ev.latlng);
        reverseLookupCoordinates(ev.latlng.lat, ev.latlng.lng);
      });

      leafletMapRef.current = map;
      leafletMarkerRef.current = marker;
      setUsingGoogleMaps(false);
    };

    if (effectiveKey) {
      loadGoogleMapsSdk(effectiveKey).then((gmaps) => {
        if (!active || !mapContainerRef.current) return;
        if (!gmaps) {
          mountLeafletFallback();
          return;
        }

        const map = new gmaps.Map(mapContainerRef.current, {
          center: { lat: initLat, lng: initLng },
          zoom: addressState?.lat ? 15 : 11,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        });

        const marker = new gmaps.Marker({
          position: { lat: initLat, lng: initLng },
          map,
          draggable: true,
          title: 'Selected pickup location',
        });

        marker.addListener('dragend', () => {
          const pos = marker.getPosition();
          if (pos) reverseLookupCoordinates(pos.lat(), pos.lng());
        });

        map.addListener('click', (ev) => {
          if (!ev.latLng) return;
          marker.setPosition(ev.latLng);
          reverseLookupCoordinates(ev.latLng.lat(), ev.latLng.lng());
        });

        if (inputRef.current && gmaps.places?.Autocomplete) {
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
            const lat = loc.lat();
            const lng = loc.lng();
            setSearchTerm(formatted);
            setDropdownOpen(false);
            panMapTo(lat, lng);
            commitLocation({
              formattedAddress: formatted,
              suburb: suburbComp?.long_name || '',
              postcode: postcodeComp?.long_name || '',
              state: stateComp?.short_name || 'SA',
              lat,
              lng,
            });
          });
        }

        gmapRef.current = map;
        gmarkerRef.current = marker;
        setUsingGoogleMaps(true);
      });
    } else {
      mountLeafletFallback();
    }

    return () => {
      active = false;
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        leafletMarkerRef.current = null;
      }
    };
  }, [effectiveKey]);

  // Live fallback SA autocomplete suggestions (works cleanly without billing keys too)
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
      const fallbackCoord = SUBURB_COORDS[(resolved.suburb || resolved.primaryText || '').toLowerCase()] || ADELAIDE_CENTER;
      const lat = resolved.lat ?? fallbackCoord.lat;
      const lng = resolved.lng ?? fallbackCoord.lng;

      setSearchTerm(formatted);
      setDropdownOpen(false);
      panMapTo(lat, lng);

      commitLocation({
        formattedAddress: formatted,
        suburb: resolved.suburb || resolved.primaryText || '',
        postcode: resolved.postcode || '',
        state: resolved.state || 'SA',
        lat,
        lng,
        locationId: resolved.locationId,
      });
    } finally {
      setSearching(false);
    }
  };

  const handleSelectActiveLocationChip = (loc) => {
    const coords = SUBURB_COORDS[(loc.name || '').toLowerCase()] || ADELAIDE_CENTER;
    const formatted = loc.test_centre_name
      ? `${loc.test_centre_name}, ${loc.name} SA ${loc.postcode || ''}`.trim()
      : `${loc.name}, SA ${loc.postcode || ''}`.trim();
    setSearchTerm(formatted);
    setDropdownOpen(false);
    panMapTo(coords.lat, coords.lng);
    commitLocation({
      formattedAddress: formatted,
      suburb: loc.name,
      postcode: loc.postcode || '',
      state: loc.state || 'SA',
      lat: coords.lat,
      lng: coords.lng,
      locationId: String(loc.id),
    });
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setNotice('Geolocation is not supported by your browser. Search or tap on the map instead.');
      return;
    }
    setLocating(true);
    setNotice('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        panMapTo(latitude, longitude);
        reverseLookupCoordinates(latitude, longitude).finally(() => setLocating(false));
      },
      () => {
        setNotice('Could not access GPS permission. Search for your address or click the map pin.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const visibleLocations = locations
    .filter((loc) => !isTestMode || Boolean(loc.is_test_centre))
    .filter((loc) => {
      if (!suburbFilter.trim()) return true;
      const q = suburbFilter.toLowerCase();
      return (loc.name || '').toLowerCase().includes(q) || (loc.postcode || '').includes(q);
    });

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
              aria-label="Clear address"
              onClick={() => {
                setSearchTerm('');
                setDropdownOpen(true);
              }}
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

      {/* Interactive Pin Map */}
      <div className="bw-map-canvas-wrap">
        <div ref={mapContainerRef} className="bw-map-canvas" />
        {resolvingPin && (
          <div className="bw-map-resolving-pill">
            <Loader2 size={14} className="bw-spin" />
            <span>Resolving exact address...</span>
          </div>
        )}
      </div>

      <div className="bw-map-footer-note">
        <span>
          <MapPin size={14} />
          Click on the map or drag the pin to fine-tune your exact pickup spot.
          {usingGoogleMaps ? ' Powered by Google Maps.' : ''}
        </span>
        {addressState?.matchedLocation && (
          <span className="bw-map-selected-badge">
            <CheckCircle2 size={13} />
            {addressState.matchedLocation.name} · SA {addressState.matchedLocation.postcode}
          </span>
        )}
      </div>

      {notice && (
        <div className="bw-map-notice" role="alert">
          <AlertTriangle size={15} />
          <span>{notice}</span>
        </div>
      )}

      {/* Supported Active Service Locations (from Admin Panel) */}
      <div className="bw-active-areas-box">
        <div className="bw-active-areas-head">
          <div>
            <strong>
              {isTestMode ? 'Active SA VORT Test Centres' : 'Supported South Australia Service Areas'}
            </strong>
            <small>Select a supported suburb below or confirm your street address above.</small>
          </div>
          {locations.length > 10 && (
            <input
              type="search"
              className="bw-area-filter-input"
              value={suburbFilter}
              onChange={(e) => setSuburbFilter(e.target.value)}
              placeholder="Filter suburb..."
              aria-label="Filter supported suburbs"
            />
          )}
        </div>

        <div className="bw-map-hubs-row">
          {visibleLocations.slice(0, 24).map((loc) => {
            const isSel = String(addressState?.locationId) === String(loc.id);
            const isQuickHub = QUICK_TEST_HUBS.some((h) => h.toLowerCase() === (loc.name || '').toLowerCase());
            return (
              <button
                key={loc.id}
                type="button"
                className={`bw-map-hub-chip ${isSel ? 'is-primary' : ''}`}
                onClick={() => handleSelectActiveLocationChip(loc)}
              >
                {(loc.is_test_centre || isQuickHub) ? <Building2 size={12} /> : <MapPin size={12} />}
                <span>{loc.name}{loc.postcode ? ` (${loc.postcode})` : ''}</span>
              </button>
            );
          })}
          {visibleLocations.length === 0 && (
            <p className="bw-empty-inline-hint">No matching active service locations found.</p>
          )}
        </div>
      </div>
    </div>
  );
}
