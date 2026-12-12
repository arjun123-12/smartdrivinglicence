export function matchesBookingLocationQuery(location, query) {
  const term = String(query ?? '').trim().toLowerCase();
  return [location?.name, location?.city, location?.postcode, location?.test_centre_name]
    .some((value) => String(value ?? '').toLowerCase().includes(term));
}

export function matchBookingLocation(locations, address, preferTestCentre = false) {
  if (address?.locationId != null) {
    return locations.find((location) => String(location.id) === String(address.locationId));
  }
  const normalize = (value) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const suburb = normalize(address?.suburb);
  const postcode = normalize(address?.postcode);
  if (!suburb) return undefined;

  const matches = locations.filter((location) =>
    (normalize(location.name) === suburb || normalize(location.test_centre_name) === suburb) &&
    (!postcode || normalize(location.postcode) === postcode)
  );

  return matches.sort((a, b) =>
    Number(Boolean(b.is_test_centre) === preferTestCentre) - Number(Boolean(a.is_test_centre) === preferTestCentre) ||
    Number(b.id) - Number(a.id)
  )[0];
}
