// Titles that must reach <title> exactly as written. Titles over 70 characters
// normally lose the " | AICheck365" suffix (normalizeMetaTitle in Base.astro
// and scripts/seo-qa.mjs); raising that limit would silently retitle every
// other 71-80 character page, so approved exceptions are listed one by one.
export const VERBATIM_META_TITLES = new Set([
  'Free AI Video Detector Online: Check if a Video Is AI (No Upload) | AICheck365',
]);
