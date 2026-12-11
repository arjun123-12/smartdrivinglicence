import React, { useEffect, useRef, useState } from 'react';
import '../../styles/booking-wizard.css';
import { matchBookingLocation, matchesBookingLocationQuery } from '../../utils/matchBookingLocation';
import { MapPin, Navigation, Search, Loader2, Building2, X } from 'lucide-react';
import {
  resolveAddressSuggestion,
  searchAustralianAddresses,
  searchLocalSuburbs,
} from '../../utils/addressSearch';

const ADELAIDE_COORDS = {
  adelaide: { lat: -34.9285, lng: 138.6007, address: 'Adelaide CBD, SA 5000' },
  thebarton: { lat: -34.9094, lng: 138.5742, address: 'Thebarton DIT Test Hub, Winwood St, Thebarton SA 5031' },
  marion: { lat: -35.0124, lng: 138.5453, address: 'Marion Service SA Hub, 297 Diagonal Rd, Oaklands Park SA 5046' },
  'port adelaide': { lat: -34.8473, lng: 138.5062, address: 'Port Adelaide DIT Hub, St Vincent St, Port Adelaide SA 5015' },
  elizabeth: { lat: -34.7165, lng: 138.6708, address: 'Elizabeth DIT Hub, Oxenham Dr, Elizabeth SA 5112' },
  gawler: { lat: -34.5982, lng: 138.7450, address: 'Gawler Service SA Hub, Julian Terrace, Gawler SA 5118' },
  'modbury test centre': { lat: -34.8325, lng: 138.6852, address: 'Modbury Service SA Hub, 955 North East Rd, Modbury SA 5092' },
  modbury: { lat: -34.8325, lng: 138.6852, address: 'Modbury Service SA Hub, 955 North East Rd, Modbury SA 5092' },
  'noarlunga centre': { lat: -35.1419, lng: 138.4978, address: 'Noarlunga Centre DIT Hub, Burgess Dr, Noarlunga Centre SA 5168' },
  'mount barker': { lat: -35.0688, lng: 138.8602, address: 'Mount Barker Hub, Hutchinson St, Mount Barker SA 5251' },
  'mount barker test hub': { lat: -35.0688, lng: 138.8602, address: 'Mount Barker Hub, Hutchinson St, Mount Barker SA 5251' },
  mitcham: { lat: -34.9808, lng: 138.6203, address: 'Mitcham DIT Centre, Belair Rd, Torrens Park SA 5062' },
  'mitcham test centre': { lat: -34.9808, lng: 138.6203, address: 'Mitcham DIT Centre, Belair Rd, Torrens Park SA 5062' },
  prospect: { lat: -34.8834, lng: 138.5942, address: 'Prospect Metro Hub, Prospect Rd, Prospect SA 5082' },
  'prospect test centre': { lat: -34.8834, lng: 138.5942, address: 'Prospect Metro Hub, Prospect Rd, Prospect SA 5082' },
};

const QUICK_TEST_HUBS = [
  { label: 'Thebarton Hub', key: 'thebarton' },
  { label: 'Marion Hub', key: 'marion' },
  { label: 'Port Adelaide', key: 'port adelaide' },
  { label: 'Modbury Hub', key: 'modbury test centre' },
  { label: 'Elizabeth Hub', key: 'elizabeth' },
];

const formatNominatimAddress = (data, lat, lng) => {
  const addr = data?.address || {};
  const house = addr.house_number || '';
  const road = addr.road || addr.pedestrian || addr.footway || '';
  const street = [house, road].filter(Boolean).join(' ');
  const suburb = addr.suburb || addr.town || addr.city_district || addr.village || addr.city || '';
  const state = addr.state_code || (addr.state === 'South Australia' ? 'SA' : addr.state) || 'SA';
  const postcode = addr.postcode || '';

  const parts = [];
  if (street) parts.push(street);
  else if (addr.amenity || addr.building || addr.school || addr.university) {
    parts.push(addr.amenity || addr.building || addr.school || addr.university);
  }
  const locality = [suburb, state, postcode].filter(Boolean).join(' ');
  if (locality) parts.push(locality);

  const formatted = parts.length > 0
    ? parts.join(', ')
    : data?.display_name
    ? data.display_name.split(',').slice(0, 3).map((s) => s.trim()).join(', ')
    : `Adelaide Pickup (${lat.toFixed(5)}, ${lng.toFixed(5)})`;

  return {
    formatted,
    meta: { suburb, postcode, lat, lng },
  };
};

function locationSuggestionsFor(q, bookingLocations, limit = 5) {
  const locationSuggestions = bookingLocations
    ? bookingLocations
      .filter((location) => matchesBookingLocationQuery(location, q))
      .sort((a, b) => Number(b.id) - Number(a.id))
      .slice(0, limit)
      .map((location) => ({ ...location, suburb: location.name }))
    : searchLocalSuburbs(q, limit);
  return locationSuggestions.map((loc) => {
    const preset = ADELAIDE_COORDS[loc.suburb.toLowerCase()];
    if (bookingLocations) {
      const locality = [loc.suburb, loc.city && loc.city !== loc.suburb ? loc.city : null,
        [loc.state, loc.postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
      return {
        id: `booking-${loc.id}`,
        bookingLocationId: loc.id,
        primaryText: loc.suburb,
        secondaryText: locality,
        formatted: locality,
        suburb: loc.suburb,
        postcode: loc.postcode,
        lat: preset?.lat,
        lng: preset?.lng,
      };
    }
    return preset
      ? {
          id: loc.id,
          place_id: loc.id,
          display_name: preset.address,
          primaryText: loc.suburb,
          secondaryText: `${loc.test_centre_name ? `${loc.test_centre_name} · ` : ''}SA ${loc.postcode}`,
          formatted: preset.address,
          lat: preset.lat,
          lng: preset.lng,
          suburb: loc.suburb,
          postcode: loc.postcode,
          address: { suburb: loc.suburb, postcode: loc.postcode, state_code: 'SA' },
        }
      : null;
  }).filter(Boolean);
}

export default function LocationPickerMap({
  selectedLocation,
  bookingLocations,
  pickupAddress,
  onSelectAddress,
  isTestService = false,
  compact = false,
}) {
  const onSelectAddressRef = useRef(onSelectAddress);
  const [searchTerm, setSearchTerm] = useState(pickupAddress || '');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [notice, setNotice] = useState('');
  const wrapRef = useRef(null);
  const suppressAutoSearchRef = useRef(false);
  const searchAbortRef = useRef(null);
  const searchDebounceRef = useRef(null);

  useEffect(() => {
    onSelectAddressRef.current = onSelectAddress;
  }, [onSelectAddress]);

  useEffect(() => {
    if (typeof pickupAddress === 'string') {
      suppressAutoSearchRef.current = true;
      setSearchTerm(pickupAddress);
    }
  }, [pickupAddress]);

  useEffect(() => {
    const onDocClick = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setSearchResults([]);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const applySelectedAddress = (formatted, meta = null) => {
    suppressAutoSearchRef.current = true;
    setSearchTerm(formatted);
    onSelectAddressRef.current?.(formatted, meta || { suburb: '', postcode: '' });
  };

  // Live debounced address autocomplete when user types 2+ characters
  useEffect(() => {
    const q = searchTerm.trim();
    if (suppressAutoSearchRef.current) {
      suppressAutoSearchRef.current = false;
      return;
    }

    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    if (searchAbortRef.current) searchAbortRef.current.abort();

    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    const localQuick = locationSuggestionsFor(q, bookingLocations, 3);
    setSearchResults(localQuick);

    searchDebounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setSearching(true);
      setNotice('');
      try {
        const remote = await searchAustralianAddresses(q, {
          limit: 6,
          biasSouthAustralia: true,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        const merged = bookingLocations
          ? remote.filter((item) => matchBookingLocation(bookingLocations, item, isTestService))
          : [...remote];
        const results = [...localQuick];
        const seen = new Set(results.map((m) => (m.formatted || m.display_name || '').toLowerCase()));
        for (const loc of merged) {
          const key = (loc.formatted || loc.display_name || '').toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            results.push(loc);
          }
        }
        setSearchResults(results.slice(0, 6));
      } catch (err) {
        if (err?.name !== 'AbortError' && localQuick.length === 0) {
          setSearchResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 180);

    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      if (searchAbortRef.current) searchAbortRef.current.abort();
    };
  }, [searchTerm, bookingLocations, isTestService]);

  const handleSelectSearchResult = async (item) => {
    setSearchResults([]);
    setNotice('');
    if (item.bookingLocationId != null) {
      applySelectedAddress(item.formatted, {
        locationId: item.bookingLocationId,
        suburb: item.suburb,
        postcode: item.postcode,
      });
      return;
    }
    setSearching(true);
    try {
      const resolved = await resolveAddressSuggestion(item);
      const formattedLabel = resolved?.formatted || item.formatted || item.display_name;
      applySelectedAddress(formattedLabel, {
        suburb: resolved?.suburb || item.suburb || '',
        postcode: resolved?.postcode || item.postcode || '',
        lat: resolved?.lat,
        lng: resolved?.lng,
      });
    } catch {
      applySelectedAddress(item.formatted || item.display_name, {
        suburb: item.suburb || '',
        postcode: item.postcode || '',
      });
    } finally {
      setSearching(false);
    }
  };

  const handleAddressSearch = async (e) => {
    if (e) e.preventDefault();
    const q = searchTerm.trim();
    if (!q) {
      setSearchResults(locationSuggestionsFor('', bookingLocations, 5));
      return;
    }

    const savedResults = bookingLocations ? locationSuggestionsFor(q, bookingLocations, 5) : [];
    if (savedResults.length === 1) {
      await handleSelectSearchResult(savedResults[0]);
      return;
    }
    if (savedResults.length > 1) {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      searchAbortRef.current?.abort();
      setSearching(false);
      setNotice('');
      setSearchResults(savedResults);
      return;
    }

    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    if (searchAbortRef.current) searchAbortRef.current.abort();

    setSearching(true);
    setNotice('');
    setSearchResults([]);
    try {
      const matches = await searchAustralianAddresses(q, { limit: 6, biasSouthAustralia: true });
      const results = bookingLocations
        ? matches.filter((item) => matchBookingLocation(bookingLocations, item, isTestService))
        : matches;
      if (!Array.isArray(results) || results.length === 0) {
        setNotice(bookingLocations
          ? 'No matching address in the saved booking suburbs.'
          : 'No matching street or place found in South Australia.');
      } else if (results.length === 1) {
        await handleSelectSearchResult(results[0]);
      } else {
        setSearchResults(results);
      }
    } catch {
      setNotice('Address search is temporarily busy. Try choosing a suburb from the list.');
    } finally {
      setSearching(false);
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setNotice('GPS location is not supported by your browser. Search your suburb instead.');
      return;
    }
    setLocatingGps(true);
    setNotice('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}&addressdetails=1`,
            { headers: { Accept: 'application/json' } }
          );
          if (!res.ok) throw new Error('Geocoder unavailable');
          const data = await res.json();
          const { formatted, meta } = formatNominatimAddress(data, latitude, longitude);
          applySelectedAddress(formatted, meta);
        } catch {
          setNotice('Could not look up your street address. Search your suburb from the list.');
        } finally {
          setLocatingGps(false);
        }
      },
      () => {
        setNotice('Could not access GPS permission. Search for your suburb or address above.');
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div ref={wrapRef} className={`bw-map-picker ${compact ? 'is-compact' : ''}`}>
      <div className="bw-map-toolbar">
        <div className="bw-map-search-box">
          <Search size={15} className="bw-map-search-icon" />
          <input
            type="text"
            className="bw-map-search-input"
            value={searchTerm}
            onFocus={() => {
              if (!searchTerm.trim() && searchResults.length === 0) {
                setSearchResults(locationSuggestionsFor('', bookingLocations, 5));
              }
            }}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddressSearch();
              }
            }}
            placeholder="Search street, school, or suburb..."
          />
          {searchTerm && (
            <button
              type="button"
              className="bw-map-clear-btn"
              aria-label="Clear search address"
              onClick={() => {
                setSearchTerm('');
                setSearchResults(locationSuggestionsFor('', bookingLocations, 5));
              }}
            >
              <X size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={handleAddressSearch}
            disabled={searching}
            className="bw-map-search-btn"
          >
            {searching ? <Loader2 size={14} className="bw-spin" /> : 'Search'}
          </button>
        </div>

        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={locatingGps}
          className="bw-map-gps-btn"
          title="Use my current location"
        >
          {locatingGps ? <Loader2 size={14} className="bw-spin" /> : <Navigation size={14} />}
          <span>{compact ? 'GPS' : 'Use My Location'}</span>
        </button>
      </div>

      {searchResults.length > 0 && (
        <div className="bw-map-results">
          {searchResults.map((item, idx) => {
            const mainLabel = item.primaryText || item.formatted || item.display_name;
            const subLabel = item.secondaryText || '';
            return (
              <button
                key={item.id || item.place_id || idx}
                type="button"
                className="bw-map-result-item"
                onClick={() => handleSelectSearchResult(item)}
              >
                <MapPin size={14} />
                <span className="bw-map-result-text">
                  <strong style={{ color: '#0D2645', fontWeight: 650 }}>{mainLabel}</strong>
                  {subLabel ? (
                    <span style={{ color: '#64748b', marginLeft: '6px', fontSize: '0.8rem' }}>{subLabel}</span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {(!compact || isTestService) && (
        <div className="bw-map-hubs-row">
          {isTestService &&
            QUICK_TEST_HUBS.map((hub) => {
              const info = ADELAIDE_COORDS[hub.key];
              const suburb = hub.label.replace(' Hub', '');
              if (bookingLocations && !bookingLocations.some((location) =>
                [suburb.toLowerCase(), hub.key].includes(location.name?.trim().toLowerCase())
              )) return null;
              if (!info) return null;
              return (
                <button
                  key={hub.key}
                  type="button"
                  className={`bw-map-hub-chip ${selectedLocation?.name?.trim().toLowerCase() === suburb.toLowerCase() ? 'is-primary' : ''}`}
                  onClick={() =>
                    applySelectedAddress(info.address, {
                      suburb: bookingLocations?.find((location) => location.name?.trim().toLowerCase() === hub.key)?.name || suburb,
                      postcode: '',
                      lat: info.lat,
                      lng: info.lng,
                    })
                  }
                >
                  <Building2 size={12} />
                  <span>{hub.label}</span>
                </button>
              );
            })}
        </div>
      )}

      {notice && <div className="bw-map-notice">{notice}</div>}
    </div>
  );
}
