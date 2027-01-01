import { resolveAffiliateDestination } from './affiliate-links.js';
import { resolveMovedPath } from './src/data/platform-indexing.js';

const CANONICAL_HOST = 'www.aicheck365.com';
const APEX_HOST = 'aicheck365.com';

// Research pages exist only once, in English at /research/. Older client-side
// link localization produced /<lang>/research/... URLs that Google still
// crawls as 404s, so send them to the real page.
const LOCALIZED_RESEARCH_PATH = /^\/(?:zh-CN|zh-TW|en|ja|ko|de|fr|es|pt-BR)(\/research(?:\/.*)?)$/;
// The same localization turned /data/samples.json into /<lang>/data/samples.json/.
const LOCALIZED_DATA_PATH = /^\/(?:zh-CN|zh-TW|en|ja|ko|de|fr|es|pt-BR)(\/data\/[^/]+\.json)\/?$/;
// A data file requested with a trailing slash is a 404 in the asset binding.
const SLASHED_DATA_PATH = /^(\/data\/[^/]+\.json)\/$/;
const AFFILIATE_ROUTE_PREFIX = /^\/go(?:\/|$)/i;
const AFFILIATE_GO_PATH = /^\/go\/([a-z0-9-]+)\/?$/i;
// Browsers and crawlers should never retry this site over plain HTTP. Scoped
// to the host that sends it (no includeSubDomains) so other subdomains are
// unaffected.
const HSTS = 'max-age=31536000';
const STATIC_ASSET_CACHE = 'public, max-age=86400, stale-while-revalidate=604800';
const PUBLIC_CACHEABLE_ASSET =
  /^\/(?:tokens\.css|style\.css|polish\.css|scripts\/[^/]+\.js|scripts\/i18n\/[^/]+\.json|pkg\/[^/]+\.(?:js|wasm))$/;
const ADSENSE_PUBLISHER = /^(?:ca-)?(pub-(?!0+$)\d{16})$/;
// "<ad system domain>, <account>, DIRECT|RESELLER[, <certification id>]"
const ADS_TXT_RECORD =
  /^[a-z0-9-]+(?:\.[a-z0-9-]+)+\s*,\s*[\w.-]+\s*,\s*(?:DIRECT|RESELLER)(?:\s*,\s*[\w-]+)?$/i;
// Account values copied from an example, e.g. "pub-XXXXXXXXXXXXXXXX".
const ADS_TXT_PLACEHOLDER = /x{4,}|^(?:pub-)?0+$/i;
const NOINDEX_NOFOLLOW = 'noindex, nofollow';
const NO_STORE_PRIVATE = 'no-store, private';

function applyAffiliateSecurityHeaders(headers, isProductionHost) {
  headers.set('X-Robots-Tag', NOINDEX_NOFOLLOW);
  headers.set('Cache-Control', NO_STORE_PRIVATE);
  headers.set('X-Content-Type-Options', 'nosniff');
  if (isProductionHost) {
    headers.set('Strict-Transport-Security', HSTS);
  }
}

export function canonicalRedirect(request) {
  const url = new URL(request.url);
  const isProductionHost = url.hostname === APEX_HOST || url.hostname === CANONICAL_HOST;
  const needsCanonicalHost = url.hostname === APEX_HOST;
  const needsHttps = isProductionHost && url.protocol !== 'https:';
  const movedPath = isProductionHost
    ? ((url.pathname.match(LOCALIZED_RESEARCH_PATH) ??
        url.pathname.match(LOCALIZED_DATA_PATH) ??
        url.pathname.match(SLASHED_DATA_PATH))?.[1] ?? resolveMovedPath(url.pathname))
    : undefined;

  if (!needsCanonicalHost && !needsHttps && !movedPath) return null;

  url.protocol = 'https:';
  url.hostname = CANONICAL_HOST;
  url.port = '';
  if (movedPath) url.pathname = movedPath;
  return new Response(null, {
    status: 301,
    headers: { Location: url.toString(), 'Strict-Transport-Security': HSTS },
  });
}

function isAdsTxtRecord(line) {
  if (!ADS_TXT_RECORD.test(line)) return false;
  const [domain, account] = line.split(',').map((part) => part.trim());
  if (ADS_TXT_PLACEHOLDER.test(account)) return false;
  // Google identifies sellers only by "pub-" plus 16 digits.
  return !/(?:^|\.)google\.com$/i.test(domain) || /^pub-\d{16}$/.test(account);
}

// Serves /ads.txt from Worker config. Without a real publisher ID it stays a
// 404, so no ad buyer ever reads a placeholder seller.
export function adsTxtResponse(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== '/ads.txt') return null;

  const method = (request.method || 'GET').toUpperCase();
  const headers = new Headers({
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  if (url.hostname === CANONICAL_HOST) headers.set('Strict-Transport-Security', HSTS);

  if (method !== 'GET' && method !== 'HEAD') {
    headers.set('Allow', 'GET, HEAD');
    return new Response('Method Not Allowed', { status: 405, headers });
  }

  const publisher = String(env?.ADSENSE_PUBLISHER_ID ?? '')
    .trim()
    .match(ADSENSE_PUBLISHER)?.[1];
  if (!publisher) {
    return new Response(method === 'HEAD' ? null : 'Not Found', { status: 404, headers });
  }

  const extraRecords = String(env?.ADS_TXT_EXTRA_LINES ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(isAdsTxtRecord);
  const body = [`google.com, ${publisher}, DIRECT, f08c47fec0942fa0`, ...extraRecords, ''].join(
    '\n',
  );
  headers.set('Cache-Control', 'public, max-age=3600');
  headers.set('X-Robots-Tag', 'noindex');
  return new Response(method === 'HEAD' ? null : body, { status: 200, headers });
}

export function affiliateRedirect(request, env) {
  const url = new URL(request.url);
  if (!AFFILIATE_ROUTE_PREFIX.test(url.pathname)) return null;

  const isProductionHost = url.hostname === CANONICAL_HOST;
  const method = (request.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    const headers = new Headers({
      Allow: 'GET, HEAD',
      'Content-Type': 'text/plain; charset=utf-8',
    });
    applyAffiliateSecurityHeaders(headers, isProductionHost);
    return new Response('Method Not Allowed', { status: 405, headers });
  }

  const match = url.pathname.match(AFFILIATE_GO_PATH);
  const destination = match
    ? resolveAffiliateDestination(match[1], url.searchParams, env?.AFFILIATE_LINKS_JSON)
    : null;

  if (!destination) {
    const headers = new Headers({
      'Content-Type': 'text/plain; charset=utf-8',
    });
    applyAffiliateSecurityHeaders(headers, isProductionHost);
    return new Response(method === 'HEAD' ? null : 'Not Found', {
      status: 404,
      headers,
    });
  }

  const headers = new Headers({
    Location: destination,
    // Preserve HTTPS->HTTPS referrer for partner attribution while blocking
    // downgrade leaks; destinations are already validated as https:.
    'Referrer-Policy': 'no-referrer-when-downgrade',
  });
  applyAffiliateSecurityHeaders(headers, isProductionHost);
  return new Response(null, { status: 302, headers });
}

// The asset binding answers /en/foo with a temporary 307 to /en/foo/. The slash
// form is the only canonical URL, so tell crawlers and browsers it is permanent.
export function isTrailingSlashRedirect(response, url) {
  if (response.status !== 307) return false;
  const location = response.headers.get('Location');
  if (!location) return false;
  const target = new URL(location, url);
  return target.origin === url.origin && target.pathname === `${url.pathname}/`;
}

export default {
  async fetch(request, env) {
    const redirect = canonicalRedirect(request);
    if (redirect) return redirect;

    const adsTxt = adsTxtResponse(request, env);
    if (adsTxt) return adsTxt;

    const affiliate = affiliateRedirect(request, env);
    if (affiliate) return affiliate;

    const response = await env.ASSETS.fetch(request);
    const url = new URL(request.url);
    const isProductionHost = url.hostname === CANONICAL_HOST;
    const isDataFile = url.pathname.startsWith('/data/') || url.pathname.startsWith('/samples/');
    if (!isProductionHost && !isDataFile) return response;

    const tagged =
      isProductionHost && isTrailingSlashRedirect(response, url)
        ? new Response(null, { status: 301, headers: response.headers })
        : new Response(response.body, response);
    if (isProductionHost) {
      tagged.headers.set('Strict-Transport-Security', HSTS);
      tagged.headers.set('X-Content-Type-Options', 'nosniff');
      // Astro fingerprints everything under /_astro/, so a changed file always
      // gets a new URL and the old one can be cached indefinitely.
      if (response.status === 200 && url.pathname.startsWith('/_astro/')) {
        tagged.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (response.status === 200 && PUBLIC_CACHEABLE_ASSET.test(url.pathname)) {
        tagged.headers.set('Cache-Control', STATIC_ASSET_CACHE);
      }
    }
    // Raw data and sample fixture files are linked from content pages, so
    // Google crawls them and reports them as "Crawled - currently not indexed".
    // Mark them noindex; crawlers and AI agents can still fetch them.
    if (isDataFile) tagged.headers.set('X-Robots-Tag', 'noindex');
    return tagged;
  },
};
