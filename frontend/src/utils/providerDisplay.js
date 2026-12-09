export function displayProviderName(name) {
  const value = name?.trim() || '';
  return value === value.toLowerCase()
    ? value.replace(/(^|[\s-])\p{L}/gu, (letter) => letter.toUpperCase())
    : value;
}
