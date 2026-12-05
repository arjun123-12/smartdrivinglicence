import { mockLocations } from '../services/mockData.js';

export const AU_STATES = {
  NSW: 'New South Wales',
  VIC: 'Victoria',
  QLD: 'Queensland',
  WA: 'Western Australia',
  SA: 'South Australia',
  TAS: 'Tasmania',
  ACT: 'Australian Capital Territory',
  NT: 'Northern Territory',
};

const AU_STATE_REVERSE = Object.entries(AU_STATES).reduce((acc, [code, full]) => {
  acc[code.toLowerCase()] = code;
  acc[full.toLowerCase()] = code;
  return acc;
}, {});

const STREET_PATTERN =
  /^(\d+[a-z]?(\/\d+)?\s+|\d+-\d+\s+)|\b(st|street|rd|road|ave|avenue|dr|drive|ct|court|pl|place|ln|lane|tce|terrace|pde|parade|cres|crescent|blvd|boulevard|way|hwy|highway|cct|circuit|cl|close|gr|grove|rise|mews|prom|promenade|esp|esplanade|row|sq|square)\b/i;

const queryCache = new Map();
const resolveCache = new Map();

function looksLikeStreet(text) {
  return STREET_PATTERN.test(String(text || '').trim());
}

export function normalizeStateCode(value) {
  const clean = String(value || '').replace(/^AU-/i, '').trim().toLowerCase();
  return AU_STATE_REVERSE[clean] || '';
}

export function parseNominatimPlace(item) {
  const lat = parseFloat(item?.lat);
  const lng = parseFloat(item?.lon);
  const addr = item?.address || {};

  const house = addr.house_number || '';
  const road = addr.road || addr.pedestrian || addr.footway || addr.cycleway || '';
  const street_address = [house, road].filter(Boolean).join(' ');
  const suburb =
    addr.suburb ||
    addr.city_district ||
    addr.town ||
    addr.village ||
    addr.hamlet ||
    addr.city ||
    '';
  const city = addr.city || addr.town || addr.municipality || addr.village || '';

  const state =
    normalizeStateCode(addr['ISO3166-2-lvl4'] || addr.state_code || addr.state) || '';
  const postcode = /^\d{4}$/.test(addr.postcode || '') ? addr.postcode : '';

  const primaryText =
    street_address ||
    addr.amenity ||
    addr.building ||
    addr.school ||
    addr.university ||
    suburb ||
    (item?.display_name ? item.display_name.split(',')[0].trim() : '');

  const locality = [
    suburb && suburb !== primaryText ? suburb : '',
    state,
    postcode,
  ]
    .filter(Boolean)
    .join(' ');

  const secondaryText =
    locality ||
    [city && city !== primaryText ? city : '', state, postcode].filter(Boolean).join(' ');

  const formatted = [primaryText, secondaryText].filter(Boolean).join(', ') ||
    (item?.display_name
      ? item.display_name.split(',').slice(0, 3).map((s) => s.trim()).join(', ')
      : !isNaN(lat) && !isNaN(lng)
      ? `Adelaide Pickup (${lat.toFixed(5)}, ${lng.toFixed(5)})`
      : '');

  return {
    id: item?.place_id || formatted,
    display_name: item?.display_name || formatted,
    formatted,
    primaryText: primaryText || formatted,
    secondaryText,
    street_address,
    suburb,
    city,
    state: state || 'SA',
    postcode,
    lat: isNaN(lat) ? null : lat,
    lng: isNaN(lng) ? null : lng,
    address: addr,
    raw: item,
  };
}

export function parseArcGisSuggestion(suggestion) {
  const rawText = String(suggestion?.text || '').trim();
  const magicKey = suggestion?.magicKey || '';
  if (!rawText) return null;

  const tokens = rawText
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (tokens.length > 0 && /^(aus|australia)$/i.test(tokens[tokens.length - 1])) {
    tokens.pop();
  }

  let postcode = '';
  if (tokens.length > 0 && /^\d{4}$/.test(tokens[tokens.length - 1])) {
    postcode = tokens.pop();
  }

  let state = '';
  if (tokens.length > 0) {
    const maybeState = normalizeStateCode(tokens[tokens.length - 1]);
    if (maybeState) {
      state = maybeState;
      tokens.pop();
    }
  }

  if (!postcode && tokens.length > 1 && /^\d{4}$/.test(tokens[0])) {
    postcode = tokens.shift();
  }

  let street_address = '';
  let suburb = '';
  let city = '';
  let primaryText = rawText;

  if (tokens.length === 1) {
    if (looksLikeStreet(tokens[0])) {
      street_address = tokens[0];
      primaryText = tokens[0];
    } else {
      suburb = tokens[0];
      city = tokens[0];
      primaryText = tokens[0];
    }
  } else if (tokens.length === 2) {
    if (looksLikeStreet(tokens[0])) {
      street_address = tokens[0];
      primaryText = tokens[0];
      suburb = tokens[1];
      city = tokens[1];
    } else {
      suburb = tokens[0];
      city = tokens[1];
      primaryText = tokens[0];
    }
  } else if (tokens.length >= 3) {
    if (!looksLikeStreet(tokens[0]) && looksLikeStreet(tokens[1])) {
      street_address = tokens[1];
      primaryText = `${tokens[0]}, ${tokens[1]}`;
      suburb = tokens[2];
      city = tokens[tokens.length - 1];
    } else if (looksLikeStreet(tokens[0])) {
      street_address = tokens[0];
      primaryText = tokens[0];
      suburb = tokens[1];
      city = tokens[tokens.length - 1];
    } else {
      suburb = tokens[0];
      city = tokens[tokens.length - 1];
      primaryText = tokens.slice(0, 2).join(', ');
    }
  }

  const secondaryLocality = street_address
    ? suburb
    : city && city.toLowerCase() !== suburb.toLowerCase()
    ? city
    : '';
  const secondaryText = [secondaryLocality, state || 'SA', postcode].filter(Boolean).join(' ');
  const formatted = [primaryText, secondaryText].filter(Boolean).join(', ');

  const streetMatch = street_address.match(/^(\d+[a-z]?(?:\/\d+)?)\s+(.+)$/i);

  return {
    id: `arcgis:${magicKey || rawText}`,
    magicKey,
    display_name: rawText,
    formatted,
    primaryText,
    secondaryText,
    street_address,
    suburb,
    city: city || suburb,
    state: state || 'SA',
    postcode,
    lat: null,
    lng: null,
    address: {
      house_number: streetMatch ? streetMatch[1] : '',
      road: streetMatch ? streetMatch[2] : street_address,
      suburb,
      city: city || suburb,
      state: AU_STATES[state] || state,
      state_code: state || 'SA',
      postcode,
    },
    is_arcgis: true,
    raw: suggestion,
  };
}

export function searchLocalSuburbs(query, limit = 5) {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return [];

  return mockLocations
    .filter((loc) =>
      [loc.name, loc.postcode, loc.test_centre_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    )
    .slice(0, limit)
    .map((loc) => {
      const state = loc.state || 'SA';
      const postcode = String(loc.postcode || '');
      return {
        id: `local-${loc.id}`,
        display_name: `${loc.test_centre_name ? `${loc.test_centre_name} — ` : ''}${loc.name}, ${state} ${postcode}`,
        formatted: `${loc.name}, ${state} ${postcode}`,
        primaryText: loc.name,
        secondaryText: `${loc.test_centre_name ? `${loc.test_centre_name} · ` : ''}${state} ${postcode}`.trim(),
        street_address: '',
        suburb: loc.name,
        city: loc.name,
        state,
        postcode,
        lat: null,
        lng: null,
        is_test_centre: Boolean(loc.is_test_centre),
        is_local: true,
      };
    });
}

async function searchArcGisSuggestions(
  query,
  { limit = 6, biasSouthAustralia = true, signal } = {}
) {
  const params = new URLSearchParams({
    f: 'json',
    text: query,
    countryCode: 'AUS',
    maxSuggestions: String(limit),
  });

  if (biasSouthAustralia) {
    // Adelaide CBD coordinates bias prefix matches toward Greater Adelaide & South Australia
    params.set('location', '138.6007,-34.9285');
  }

  const response = await fetch(
    `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/suggest?${params.toString()}`,
    {
      headers: { Accept: 'application/json' },
      signal,
    }
  );

  if (!response.ok) {
    throw new Error('ArcGIS address lookup failed.');
  }

  const data = await response.json();
  if (!Array.isArray(data?.suggestions)) return [];

  return data.suggestions
    .filter((item) => !item?.isCollection)
    .map(parseArcGisSuggestion)
    .filter(Boolean);
}

async function searchNominatimAddresses(
  query,
  { limit = 6, biasSouthAustralia = true, signal } = {}
) {
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    addressdetails: '1',
    countrycodes: 'au',
    limit: String(limit),
  });

  if (biasSouthAustralia) {
    params.set('viewbox', '137.8,-35.7,139.6,-34.2');
  }

  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
    {
      headers: { Accept: 'application/json' },
      signal,
    }
  );

  if (!response.ok) {
    throw new Error('Nominatim address lookup failed.');
  }

  const data = await response.json();
  return Array.isArray(data) ? data.map(parseNominatimPlace) : [];
}

export async function searchAustralianAddresses(
  query,
  { limit = 6, biasSouthAustralia = true, signal } = {}
) {
  const clean = String(query || '').trim();
  if (clean.length < 2) return [];

  const cacheKey = `${biasSouthAustralia ? 'sa' : 'au'}:${limit}:${clean.toLowerCase()}`;
  if (queryCache.has(cacheKey)) {
    return queryCache.get(cacheKey);
  }

  let parsed = [];
  try {
    parsed = await searchArcGisSuggestions(clean, { limit, biasSouthAustralia, signal });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
  }

  if (parsed.length === 0 && !signal?.aborted) {
    parsed = await searchNominatimAddresses(clean, { limit, biasSouthAustralia, signal });
  }

  if (queryCache.size > 150) {
    queryCache.clear();
  }
  queryCache.set(cacheKey, parsed);
  return parsed;
}

export async function resolveAddressSuggestion(item, { signal } = {}) {
  if (!item) return null;

  const existingLat = Number(item.lat);
  const existingLng = Number(item.lng);
  if (
    item.lat != null &&
    item.lng != null &&
    Number.isFinite(existingLat) &&
    Number.isFinite(existingLng)
  ) {
    return { ...item, lat: existingLat, lng: existingLng };
  }

  if (!item.magicKey) {
    return item;
  }

  if (resolveCache.has(item.magicKey)) {
    return resolveCache.get(item.magicKey);
  }

  const params = new URLSearchParams({
    f: 'json',
    magicKey: item.magicKey,
    outFields: 'StAddr,Nbrhd,District,City,Subregion,Region,RegionAbbr,Postal',
  });

  try {
    const response = await fetch(
      `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?${params.toString()}`,
      {
        headers: { Accept: 'application/json' },
        signal,
      }
    );

    if (!response.ok) return item;
    const data = await response.json();
    const candidate = data?.candidates?.[0];
    if (!candidate) return item;

    const attrs = candidate.attributes || {};
    const lat = Number(candidate.location?.y);
    const lng = Number(candidate.location?.x);

    const street_address = attrs.StAddr || item.street_address || '';
    const suburb = attrs.Nbrhd || attrs.District || attrs.City || item.suburb || '';
    const city = attrs.City || attrs.Subregion || item.city || suburb || '';
    const state =
      normalizeStateCode(attrs.RegionAbbr || attrs.Region) || item.state || 'SA';
    const postcode = /^\d{4}$/.test(attrs.Postal || '')
      ? attrs.Postal
      : item.postcode || '';

    const primaryText = street_address || item.primaryText || suburb || item.formatted;
    const secondaryLocality = street_address
      ? suburb
      : city && city.toLowerCase() !== suburb.toLowerCase()
      ? city
      : '';
    const secondaryText =
      [secondaryLocality, state, postcode].filter(Boolean).join(' ') ||
      item.secondaryText ||
      '';
    const formatted =
      [primaryText, secondaryText].filter(Boolean).join(', ') || item.formatted;

    const streetMatch = street_address.match(/^(\d+[a-z]?(?:\/\d+)?)\s+(.+)$/i);

    const resolved = {
      ...item,
      formatted,
      primaryText,
      secondaryText,
      street_address,
      suburb,
      city,
      state,
      postcode,
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
      address: {
        house_number: streetMatch ? streetMatch[1] : item.address?.house_number || '',
        road: streetMatch ? streetMatch[2] : street_address || item.address?.road || '',
        suburb,
        city,
        state: AU_STATES[state] || state,
        state_code: state,
        postcode,
      },
    };

    if (resolveCache.size > 150) {
      resolveCache.clear();
    }
    resolveCache.set(item.magicKey, resolved);
    return resolved;
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    return item;
  }
}
