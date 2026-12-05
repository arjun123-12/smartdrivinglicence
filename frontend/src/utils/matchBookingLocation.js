export function matchBookingLocation(locations, address, preferTestCentre = false) {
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
