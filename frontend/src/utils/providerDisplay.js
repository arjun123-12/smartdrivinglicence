export function displayProviderName(providerOrName) {
  const name = typeof providerOrName === 'string' ? providerOrName : providerOrName?.name;
  const value = typeof name === 'string' ? name.trim() : '';
  return value === value.toLowerCase()
    ? value.replace(/(^|[\s-])\p{L}/gu, (letter) => letter.toUpperCase())
    : value;
}
