import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import '../../styles/booking-wizard.css';
import { matchBookingLocation, matchesBookingLocationQuery } from '../../utils/matchBookingLocation';
import { MapPin, Navigation, Search, Loader2, Building2, X } from 'lucide-react';
import {
  resolveAddressSuggestion,
  searchAustralianAddresses,
  searchLocalSuburbs,
} from '../../utils/addressSearch';

// Coordinates for official SA DIT Test Hubs & key Adelaide suburbs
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
  glenelg: { lat: -34.9804, lng: 138.5150, address: 'Jetty Rd, Glenelg SA 5045' },
  norwood: { lat: -34.9211, lng: 138.6331, address: 'The Parade, Norwood SA 5067' },
  campbelltown: { lat: -34.8825, lng: 138.6594, address: 'Lower North East Rd, Campbelltown SA 5074' },
  salisbury: { lat: -34.7615, lng: 138.6421, address: 'John St, Salisbury SA 5108' },
  'gulfview heights': { lat: -34.7875, lng: 138.6656, address: 'Gulfview Heights, SA 5096' },
  'mawson lakes': { lat: -34.8124, lng: 138.6132, address: 'Mawson Lakes Blvd, Mawson Lakes SA 5095' },
  'golden grove': { lat: -34.7870, lng: 138.7259, address: 'The Golden Way, Golden Grove SA 5125' },
  'victor harbor': { lat: -35.5522, lng: 138.6213, address: 'Victor Harbor Service SA Hub, SA 5211' },
  'murray bridge': { lat: -35.1194, lng: 139.2747, address: 'Murray Bridge Service SA Hub, SA 5253' },
};

const QUICK_TEST_HUBS = [
  { label: 'Thebarton Hub', key: 'thebarton' },
  { label: 'Marion Hub', key: 'marion' },
  { label: 'Port Adelaide', key: 'port adelaide' },
  { label: 'Modbury Hub', key: 'modbury test centre' },
  { label: 'Elizabeth Hub', key: 'elizabeth' },
];

const findPresetCoords = (locationObj) => {
  if (!locationObj?.name) return ADELAIDE_COORDS.adelaide;
  const clean = locationObj.name.toLowerCase().trim();
  if (ADELAIDE_COORDS[clean]) return ADELAIDE_COORDS[clean];
  const matchedKey = Object.keys(ADELAIDE_COORDS).find((k) => clean.includes(k) || k.includes(clean));
  return matchedKey ? ADELAIDE_COORDS[matchedKey] : ADELAIDE_COORDS.adelaide;
};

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

const createBrandPinIcon = () =>
  L.divIcon({
    className: 'bw-map-custom-pin',
    html: `<div style="
      width: 34px;
      height: 34px;
      border-radius: 50% 50% 50% 0;
      background: #1B6C31;
      border: 3px solid #ffffff;
      box-shadow: 0 4px 14px rgba(13, 38, 69, 0.35);
      transform: rotate(-45deg);
      display: flex;
      align-items: center;
      justify-content: center;
    "><div style="
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #ffffff;
      transform: rotate(45deg);
    "></div></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
    popupAnchor: [0, -34],
  });

function locationSuggestionsFor(q, bookingLocations) {
  const locationSuggestions = bookingLocations
    ? bookingLocations
      .filter((location) => matchesBookingLocationQuery(location, q))
      .sort((a, b) => Number(b.id) - Number(a.id))
      .slice(0, 3)
      .map((location) => ({ ...location, suburb: location.name }))
    : searchLocalSuburbs(q, 3);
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
  const mapElRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const onSelectAddressRef = useRef(onSelectAddress);
  const skipNextFlyRef = useRef(false);
  const lastLocationIdRef = useRef(selectedLocation?.id);

  const [searchTerm, setSearchTerm] = useState(pickupAddress || '');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [resolvingPin, setResolvingPin] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [mapNotice, setMapNotice] = useState('');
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

  const reverseGeocode = async (lat, lng, fallbackText = '') => {
    setResolvingPin(true);
    setMapNotice('');
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&addressdetails=1`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) throw new Error('Geocoder unavailable');
      const data = await res.json();
      const { formatted, meta } = formatNominatimAddress(data, lat, lng);
      suppressAutoSearchRef.current = true;
      setSearchTerm(formatted);
      skipNextFlyRef.current = true;
      onSelectAddressRef.current?.(formatted, meta);
    } catch {
      const text = fallbackText || `Pinned Location (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
      suppressAutoSearchRef.current = true;
      setSearchTerm(text);
      skipNextFlyRef.current = true;
      onSelectAddressRef.current?.(
        text,
        { suburb: '', postcode: '', lat, lng }
      );
    } finally {
      setResolvingPin(false);
    }
  };

  const placePinAt = (lat, lng, zoom = 15, autoResolve = true, presetAddress = '', meta = null) => {
    const map = mapInstanceRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    marker.setLatLng([lat, lng]);
    map.flyTo([lat, lng], zoom, { duration: 0.55 });

    if (presetAddress) {
      suppressAutoSearchRef.current = true;
      setSearchTerm(presetAddress);
      skipNextFlyRef.current = true;
      onSelectAddressRef.current?.(presetAddress, meta || { suburb: '', postcode: '', lat, lng });
    } else if (autoResolve) {
      reverseGeocode(lat, lng);
    }
  };

  // Fly map when external selectedLocation dropdown changes
  useEffect(() => {
    const locId = selectedLocation?.id;
    if (!locId || locId === lastLocationIdRef.current) return;
    lastLocationIdRef.current = locId;

    if (skipNextFlyRef.current) {
      skipNextFlyRef.current = false;
      return;
    }

    const map = mapInstanceRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    const cleanName = selectedLocation.name?.toLowerCase().trim() || '';
    const known = ADELAIDE_COORDS[cleanName];
    if (known) {
      marker.setLatLng([known.lat, known.lng]);
      map.flyTo([known.lat, known.lng], 14, { duration: 0.5 });
      return;
    }

    fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
        `${selectedLocation.name} ${selectedLocation.postcode || ''} South Australia`
      )}&limit=1`
    )
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (Array.isArray(list) && list[0] && mapInstanceRef.current && markerRef.current) {
          const lat = parseFloat(list[0].lat);
          const lng = parseFloat(list[0].lon);
          if (!isNaN(lat) && !isNaN(lng)) {
            markerRef.current.setLatLng([lat, lng]);
            mapInstanceRef.current.flyTo([lat, lng], 14, { duration: 0.5 });
          }
        }
      })
      .catch(() => {});
  }, [selectedLocation?.id, selectedLocation?.name, selectedLocation?.postcode]);

  // Initialize Leaflet map
  useEffect(() => {
    if (!mapElRef.current || mapInstanceRef.current) return;

    const initial = findPresetCoords(selectedLocation);
    const map = L.map(mapElRef.current, {
      center: [initial.lat, initial.lng],
      zoom: 13,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([initial.lat, initial.lng], {
      draggable: true,
      icon: createBrandPinIcon(),
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      reverseGeocode(pos.lat, pos.lng);
    });

    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      marker.setLatLng([lat, lng]);
      reverseGeocode(lat, lng);
    });

    mapInstanceRef.current = map;
    markerRef.current = marker;

    // If user hasn't typed a pickup address yet and selectedLocation has a suburb, geocode/center nicely
    if (selectedLocation?.name) {
      const cleanName = selectedLocation.name.toLowerCase().trim();
      const known = ADELAIDE_COORDS[cleanName];
      if (!known) {
        fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
            `${selectedLocation.name} ${selectedLocation.postcode || ''} South Australia`
          )}&limit=1`
        )
          .then((r) => (r.ok ? r.json() : []))
          .then((list) => {
            if (Array.isArray(list) && list[0] && mapInstanceRef.current && markerRef.current) {
              const lat = parseFloat(list[0].lat);
              const lng = parseFloat(list[0].lon);
              if (!isNaN(lat) && !isNaN(lng)) {
                markerRef.current.setLatLng([lat, lng]);
                mapInstanceRef.current.setView([lat, lng], 14);
              }
            }
          })
          .catch(() => {});
      }
    }

    // Ensure tiles size correctly after mount animation
    setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
  }, []);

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

    const localQuick = locationSuggestionsFor(q, bookingLocations);

    setSearchResults(localQuick);

    searchDebounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setSearching(true);
      setMapNotice('');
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
    suppressAutoSearchRef.current = true;
    setSearchResults([]);
    setSearching(true);
    setMapNotice('');
    try {
      if (item.bookingLocationId != null) {
        const meta = { locationId: item.bookingLocationId, suburb: item.suburb, postcode: item.postcode };
        if (mapInstanceRef.current && markerRef.current && Number.isFinite(item.lat) && Number.isFinite(item.lng)) {
          placePinAt(item.lat, item.lng, 15, false, item.formatted, { ...meta, lat: item.lat, lng: item.lng });
        } else {
          onSelectAddressRef.current?.(item.formatted, meta);
        }
        setSearchTerm(item.formatted);
        return;
      }
      const resolved = await resolveAddressSuggestion(item);
      const latNum = Number(resolved?.lat);
      const lngNum = Number(resolved?.lng);
      if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
        setMapNotice('Could not pinpoint that exact street on the map. Try clicking your area on the map.');
        return;
      }
      const formattedLabel = resolved.formatted || item.formatted || item.display_name;
      placePinAt(latNum, lngNum, 16, false, formattedLabel, {
        suburb: resolved.suburb || item.suburb || '',
        postcode: resolved.postcode || item.postcode || '',
        lat: latNum,
        lng: lngNum,
      });
      setSearchTerm(formattedLabel);
    } catch {
      setMapNotice('Address lookup hit a network delay. Try clicking on the map to place your pin.');
    } finally {
      setSearching(false);
    }
  };

  // Search street / place via address search (manual Enter / Find button)
  const handleMapSearch = async (e) => {
    if (e) e.preventDefault();
    const q = searchTerm.trim();
    if (!q) return;

    const savedResults = bookingLocations ? locationSuggestionsFor(q, bookingLocations) : [];
    if (savedResults.length) {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      searchAbortRef.current?.abort();
      setSearching(false);
      setMapNotice('');
      setSearchResults(savedResults);
      return;
    }

    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    if (searchAbortRef.current) searchAbortRef.current.abort();

    setSearching(true);
    setMapNotice('');
    setSearchResults([]);
    try {
      const matches = await searchAustralianAddresses(q, { limit: 6, biasSouthAustralia: true });
      const results = bookingLocations
        ? matches.filter((item) => matchBookingLocation(bookingLocations, item, isTestService))
        : matches;
      if (!Array.isArray(results) || results.length === 0) {
        setMapNotice(bookingLocations
          ? 'No matching address in the saved booking suburbs.'
          : 'No matching street or place found in South Australia. Try clicking directly on the map.');
      } else if (results.length === 1) {
        await handleSelectSearchResult(results[0]);
      } else {
        setSearchResults(results);
      }
    } catch {
      setMapNotice('Address search is temporarily busy. Click anywhere on the map to pin your location.');
    } finally {
      setSearching(false);
    }
  };

  // Browser GPS geolocation
  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setMapNotice('GPS location is not supported by your browser. Click anywhere on the map instead.');
      return;
    }
    setLocatingGps(true);
    setMapNotice('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        placePinAt(latitude, longitude, 16, true);
        setLocatingGps(false);
      },
      () => {
        setMapNotice('Could not access GPS permission. Search an address or click directly on the map.');
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div ref={wrapRef} className={`bw-map-picker ${compact ? 'is-compact' : ''}`}>
      {/* Top toolbar: Search street/school + My Location button */}
      <div className="bw-map-toolbar">
        <div className="bw-map-search-box">
          <Search size={15} className="bw-map-search-icon" />
          <input
            type="text"
            className="bw-map-search-input"
            value={searchTerm}
            onFocus={() => {
              if (!searchTerm.trim() && searchResults.length === 0) {
                setSearchResults(locationSuggestionsFor('', bookingLocations));
              }
            }}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleMapSearch();
              }
            }}
            placeholder="Search street, school, or suburb on map..."
          />
          {searchTerm && (
            <button
              type="button"
              className="bw-map-clear-btn"
              aria-label="Clear search address"
              onClick={() => {
                setSearchTerm('');
                setSearchResults(locationSuggestionsFor('', bookingLocations));
              }}
            >
              <X size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={handleMapSearch}
            disabled={searching}
            className="bw-map-search-btn"
          >
            {searching ? <Loader2 size={14} className="bw-spin" /> : 'Find'}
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

      {/* Multiple Search Results Dropdown */}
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

      {/* Quick Test Hub / Selected Area Shortcut Chips */}
      {(!compact || isTestService) && (
        <div className="bw-map-hubs-row">
          {!compact && selectedLocation?.name && (
            <button
              type="button"
              className="bw-map-hub-chip is-primary"
              onClick={() => {
                const coords = findPresetCoords(selectedLocation);
                const addrText =
                  selectedLocation.test_centre_name
                    ? `${selectedLocation.test_centre_name}, ${selectedLocation.name} SA ${selectedLocation.postcode || ''}`
                    : `${selectedLocation.name}, SA ${selectedLocation.postcode || ''}`;
                placePinAt(
                  coords.lat,
                  coords.lng,
                  14,
                  !ADELAIDE_COORDS[selectedLocation.name.toLowerCase()],
                  addrText.trim(),
                  { suburb: selectedLocation.name, postcode: selectedLocation.postcode || '', lat: coords.lat, lng: coords.lng }
                );
              }}
            >
              <MapPin size={12} />
              <span>{selectedLocation.name} Center</span>
            </button>
          )}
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
                  className="bw-map-hub-chip"
                  onClick={() =>
                    placePinAt(info.lat, info.lng, 15, false, info.address, {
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

      {/* Interactive Leaflet Map Canvas */}
      <div className="bw-map-canvas-wrap">
        <div ref={mapElRef} className="bw-map-canvas" />
        {resolvingPin && (
          <div className="bw-map-resolving-pill">
            <Loader2 size={13} className="bw-spin" />
            <span>Detecting street address...</span>
          </div>
        )}
      </div>

      <div className="bw-map-footer-note">
        <span>
          <MapPin size={13} /> Click map or drag pin to auto-select your location.
        </span>
        {pickupAddress && <span className="bw-map-selected-badge">Location Selected</span>}
      </div>

      {mapNotice && <div className="bw-map-notice">{mapNotice}</div>}
    </div>
  );
}
