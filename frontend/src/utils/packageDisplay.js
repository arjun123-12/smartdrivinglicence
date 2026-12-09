export function packageNeedsConfirmation(pkg) {
  const advertisedHours = pkg.name?.match(/\b(\d+(?:\.\d+)?)[\s-]*hours?\b/i);
  const isKickstarter = pkg.slug === 'kickstarter-5h' || /^kickstarter\s+5[\s-]*hours?\b/i.test(pkg.name?.trim());
  return (isKickstarter && Number(pkg.current_price) === 1)
    || Boolean(advertisedHours && Number(advertisedHours[1]) !== Number(pkg.lesson_hours));
}

export function packageDuration(pkg) {
  return `${Number(pkg.lesson_hours)} hours total (${pkg.lesson_count} lessons)`;
}
