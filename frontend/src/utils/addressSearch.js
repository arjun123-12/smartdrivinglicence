import { mockLocations } from '../services/mockData';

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

const queryCache = new Map();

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

  const rawCode = (addr['ISO3166-2-lvl4'] || addr.state_code || '')
    .replace(/^AU-/i, '')
    .toUpperCase();
  const state = AU_STATES[rawCode]
    ? rawCode
    : Object.keys(AU_STATES).find((k) => AU_STATES[k].toLowerCase() === String(addr.state || '').toLowerCase()) || '';
  const postcode = /^\d{4}$/.test(addr.postcode || '') ? addr.postcode : '';

  const parts = [];
  if (street_address) {
    parts.push(street_address);
  } else if (addr.amenity || addr.building || addr.school || addr.university) {
    parts.push(addr.amenity || addr.building || addr.school || addr.university);
  }
  const locality = [suburb, state, postcode].filter(Boolean).join(' ');
  if (locality) parts.push(locality);

  const formatted =
    parts.length > 0
      ? parts.join(', ')
      : item?.display_name
      ? item.display_name.split(',').slice(0, 3).map((s) => s.trim()).join(', ')
      : !isNaN(lat) && !isNaN(lng)
      ? `Adelaide Pickup (${lat.toFixed(5)}, ${lng.toFixed(5)})`
      : '';

  return {
    id: item?.place_id || formatted,
    display_name: item?.display_name || formatted,
    formatted,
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
    .map((loc) => ({
      id: `local-${loc.id}`,
      display_name: `${loc.test_centre_name ? `${loc.test_centre_name} — ` : ''}${loc.name}, ${loc.state || 'SA'} ${loc.postcode}`,
      formatted: `${loc.name}, ${loc.state || 'SA'} ${loc.postcode}`,
      street_address: '',
      suburb: loc.name,
      city: loc.name,
      state: loc.state || 'SA',
      postcode: String(loc.postcode || ''),
      lat: null,
      lng: null,
      is_test_centre: Boolean(loc.is_test_centre),
      is_local: true,
    }));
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

  const params = new URLSearchParams({
    q: clean,
    format: 'jsonv2',
    addressdetails: '1',
    countrycodes: 'au',
    limit: String(limit),
  });

  if (biasSouthAustralia) {
    // Bias results toward Greater Adelaide / South Australia without hard-excluding outside matches
    params.set('viewbox', '137.8,-35.7,139.6,-34.2');
  }

  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error('Address lookup failed.');
  }

  const raw = await response.json();
  const parsed = Array.isArray(raw) ? raw.map(parseNominatimPlace) : [];

  if (queryCache.size > 60) {
    const firstKey = queryCache.keys().next().value;
    queryCache.delete(firstKey);
  }
  queryCache.set(cacheKey, parsed);
  return parsed;
}
