const DEFAULT_LANG = 'zh-CN';
const SUPPORTED_LANGS = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'pt-BR'];

export const LEGACY_REDIRECT_ROUTES = Object.freeze({
  '/en/ai-image-detector/': '/en/',
});

export const REDIRECTED_PLATFORM_ROUTES = Object.freeze({
  '/ja/platforms/ideogram/': '/ja/platforms/',
  '/ja/platforms/leonardo/': '/ja/platforms/',
  '/ja/platforms/imagen/': '/ja/platforms/gemini/',
  '/ko/platforms/ideogram/': '/ko/platforms/',
  '/ko/platforms/leonardo/': '/ko/platforms/',
  '/ko/platforms/imagen/': '/ko/platforms/',
  '/zh-TW/platforms/ideogram/': '/zh-TW/platforms/',
  '/zh-TW/platforms/leonardo/': '/zh-TW/platforms/',
  '/de/platforms/ideogram/': '/de/platforms/',
  '/de/platforms/leonardo/': '/de/platforms/',
  '/de/platforms/imagen/': '/de/platforms/',
  '/es/platforms/ideogram/': '/es/platforms/',
  '/es/platforms/leonardo/': '/es/platforms/',
  '/es/platforms/imagen/': '/es/platforms/',
  '/fr/platforms/ideogram/': '/fr/platforms/',
  '/fr/platforms/leonardo/': '/fr/platforms/',
  '/fr/platforms/imagen/': '/fr/platforms/',
  '/pt-BR/platforms/ideogram/': '/pt-BR/platforms/',
  '/pt-BR/platforms/leonardo/': '/pt-BR/platforms/',
  '/pt-BR/platforms/imagen/': '/pt-BR/platforms/',
});

// Exact set of indexable languages per platform slug (13 zh-CN + 14 en + 21 priority localized = 48 pages).
// Remaining 50 non-en/non-zh-CN shell pages stay noindex, follow and out of sitemap until rewritten.
export const INDEXABLE_PLATFORM_LANGS = Object.freeze({
  comfyui: ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'pt-BR'],
  midjourney: ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'pt-BR'],
  'stable-diffusion': ['zh-CN', 'en', 'ja', 'ko'],
  firefly: ['zh-CN', 'en', 'ja', 'ko'],
  gemini: ['zh-CN', 'en', 'ja'],
  sora: ['zh-CN', 'en', 'ja'],
  veo: ['en'],
  runway: ['zh-CN', 'en', 'de'],
  flux: ['zh-CN', 'en', 'fr'],
  imagen: ['zh-CN', 'zh-TW', 'en'],
  'dall-e': ['zh-CN', 'en'],
  kling: ['zh-CN', 'en'],
  ideogram: ['zh-CN', 'en'],
  leonardo: ['zh-CN', 'en'],
});

export function normalizeTrailingSlash(pathname = '/') {
  const parts = String(pathname).split('/').filter(Boolean);
  return parts.length ? `/${parts.join('/')}/` : '/';
}

export function resolveMovedPath(pathname) {
  const normalized = normalizeTrailingSlash(pathname);
  return REDIRECTED_PLATFORM_ROUTES[normalized] ?? LEGACY_REDIRECT_ROUTES[normalized] ?? null;
}

export function isRedirectedPlatform(lang, slug) {
  if (!lang || lang === DEFAULT_LANG || !slug) return false;
  return Boolean(REDIRECTED_PLATFORM_ROUTES[`/${lang}/platforms/${slug}/`]);
}

export function indexableLangsForPlatform(slug) {
  return INDEXABLE_PLATFORM_LANGS[slug] ?? ['zh-CN', 'en'];
}

export function isNoindexPlatform(lang, slug) {
  if (!lang || lang === DEFAULT_LANG || !slug) return false;
  if (isRedirectedPlatform(lang, slug)) return false;
  const allowed = INDEXABLE_PLATFORM_LANGS[slug];
  if (!allowed) return false;
  return !allowed.includes(lang);
}

export function isNoindexPlatformPath(pathname) {
  const parts = normalizeTrailingSlash(pathname).split('/').filter(Boolean);
  if (parts.length !== 3) return false;
  const [lang, section, slug] = parts;
  if (!SUPPORTED_LANGS.includes(lang) || lang === DEFAULT_LANG || section !== 'platforms') {
    return false;
  }
  return isNoindexPlatform(lang, slug);
}
