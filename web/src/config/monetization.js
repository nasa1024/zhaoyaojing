// TODO(owner): After Google AdSense approval, set PUBLIC_ADSENSE_CLIENT
// (ca-pub-<16 digits>) and PUBLIC_ADSENSE_SLOT_* in GitHub repository variables
// (Settings -> Secrets and variables -> Actions -> Variables), and
// ADSENSE_PUBLISHER_ID in wrangler.toml [vars] so /ads.txt goes live.
// Do NOT commit placeholder IDs as live values. While these are unset or
// malformed, no AdSense script or ad unit is rendered. See docs/seo/ad-placement.md.

// All-zero IDs are placeholders too. worker.js applies the same rule to /ads.txt.
const CLIENT_PATTERN = /^ca-pub-(?!0+$)\d{16}$/;
const SLOT_PATTERN = /^(?!0+$)\d{8,14}$/;

const SLOT_ENV_KEYS = {
  'after-detector-results': 'PUBLIC_ADSENSE_SLOT_AFTER_DETECTOR',
  'after-methodology': 'PUBLIC_ADSENSE_SLOT_AFTER_METHODOLOGY',
  'article-rail': 'PUBLIC_ADSENSE_SLOT_ARTICLE_RAIL',
  'article-inline': 'PUBLIC_ADSENSE_SLOT_ARTICLE_INLINE',
};

function matching(value, pattern) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return pattern.test(trimmed) ? trimmed : '';
}

/** Returns the validated AdSense client ID, or '' when AdSense is off. */
export function getAdsenseClient(env = import.meta.env) {
  return matching(env?.PUBLIC_ADSENSE_CLIENT, CLIENT_PATTERN);
}

/** Returns the validated ad unit ID for an AdSlot placement, or ''. */
export function getAdsenseSlot(placement, env = import.meta.env) {
  return matching(env?.[SLOT_ENV_KEYS[placement]], SLOT_PATTERN);
}
