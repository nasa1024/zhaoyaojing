import { OG_LOCALE, SUPPORTED_LANGS } from '/scripts/client-helpers.js';

// Language the server rendered this document in. Title and description are
// already localized in the HTML for that language, so they are only rewritten
// when the page is shown in a different language without a navigation.
const SERVER_LANG = typeof document !== 'undefined' ? document.documentElement.lang : '';
const LOCALIZED_TOOL_LANGS = ['en'];
const MODULE_URL = new URL(import.meta.url);

const translations = Object.create(null);
const pendingLoads = new Map();

function localeAssetUrl(lang) {
  const url = new URL(`./i18n/${lang}.json`, MODULE_URL);
  if (MODULE_URL.search) url.search = MODULE_URL.search;
  return url.toString();
}

async function loadLocale(lang) {
  if (!SUPPORTED_LANGS.includes(lang)) return null;
  if (translations[lang]) return translations[lang];
  if (pendingLoads.has(lang)) return pendingLoads.get(lang);
  if (typeof fetch !== 'function') return null;

  let settled = false;
  const request = (async () => {
    try {
      const response = await fetch(localeAssetUrl(lang));
      if (!response.ok) return null;
      const dict = await response.json();
      if (
        !dict ||
        typeof dict !== 'object' ||
        Array.isArray(dict) ||
        Object.keys(dict).length === 0
      ) {
        return null;
      }
      translations[lang] = dict;
      return dict;
    } catch {
      return null;
    } finally {
      settled = true;
      pendingLoads.delete(lang);
    }
  })();

  if (!settled) pendingLoads.set(lang, request);
  return request;
}

function langFromPathname(pathname = window.location.pathname) {
  const segment = pathname.split('/').filter(Boolean)[0];
  return SUPPORTED_LANGS.includes(segment) ? segment : null;
}

function stripLangFromPathname(pathname = window.location.pathname) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length && SUPPORTED_LANGS.includes(parts[0])) parts.shift();
  return parts.length ? `/${parts.join('/')}/` : '/';
}

function withLangInPathname(pathname, lang) {
  const cleanPath = stripLangFromPathname(pathname);
  if (cleanPath.startsWith('/tools/') && lang !== 'zh-CN' && !LOCALIZED_TOOL_LANGS.includes(lang)) {
    return `/${lang}/`;
  }
  if (lang === 'zh-CN') {
    return cleanPath;
  }
  return cleanPath === '/' ? `/${lang}/` : `/${lang}${cleanPath}`;
}

function singleLangPageLang() {
  if (typeof document === 'undefined' || document.body?.dataset.singleLang !== 'true') return null;
  const declaredLang = document.documentElement.lang;
  return SUPPORTED_LANGS.includes(declaredLang) ? declaredLang : null;
}

// ─── Language detection ──────────────────────────────────────────
function detectLang() {
  const declaredSingleLang = singleLangPageLang();
  if (declaredSingleLang) return declaredSingleLang;

  const urlLang = typeof window !== 'undefined' ? langFromPathname() : null;
  if (urlLang) return urlLang;

  // 如果 URL 里没有语言前缀，说明访问的是主站默认的简体中文页面
  // 必须强制返回默认语言 'zh-CN'，防止客户端 JS 将无前缀的根目录页面改写为其他语言而导致 Googlebot 报重定向或内容不一致错误
  return 'zh-CN';
}

let currentLang = detectLang();
let langSwitchSeq = 0;

// Load only the active locale dictionary before consumers read translations.
await loadLocale(currentLang);

function resolveTranslation(key) {
  let value = translations[currentLang]?.[key];
  if (value == null && currentLang === 'zh-TW') {
    value = translations['zh-CN']?.[key];
  }
  if (value == null && currentLang !== 'en') {
    value = translations.en?.[key];
  }
  if (value == null) return null;
  return key === 'footer.note'
    ? String(value).replaceAll('{year}', String(new Date().getFullYear()))
    : value;
}

// ─── Public API ──────────────────────────────────────────────────
export function t(key) {
  const value = resolveTranslation(key);
  return value === null ? key : value;
}

export function getCurrentLang() {
  return currentLang;
}

export function getSupportedLangs() {
  return SUPPORTED_LANGS;
}

export async function setLang(lang, options = {}) {
  if (!SUPPORTED_LANGS.includes(lang)) return;

  if (options.navigate === true) {
    currentLang = lang;
    localStorage.setItem('lang', lang);
    const nextPath = withLangInPathname(window.location.pathname, lang);
    const nextUrl = `${nextPath}${window.location.search}${window.location.hash}`;
    if (nextUrl !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.location.assign(nextUrl);
      return;
    }
  }

  const seq = ++langSwitchSeq;
  const dict = await loadLocale(lang);
  if (seq !== langSwitchSeq || !dict) return;

  currentLang = lang;
  localStorage.setItem('lang', lang);
  applyI18n();
  document.dispatchEvent(new CustomEvent('langchange', { detail: { lang } }));
}

export function applyI18n() {
  const declaredSingleLang = singleLangPageLang();
  if (declaredSingleLang) {
    currentLang = declaredSingleLang;
  } else {
    const urlLang = langFromPathname();
    if (urlLang && urlLang !== currentLang) {
      currentLang = urlLang;
      localStorage.setItem('lang', urlLang);
    }
  }

  if (!translations[currentLang]) {
    const targetLang = currentLang;
    loadLocale(targetLang).then((dict) => {
      if (dict && currentLang === targetLang) applyI18n();
    });
    return;
  }

  document.documentElement.lang = currentLang;

  if (document.body?.dataset.i18nPage === 'home' && currentLang !== SERVER_LANG) {
    const title = resolveTranslation('page.title');
    if (title !== null) {
      document.title = title;
      document.querySelector('meta[property="og:title"]')?.setAttribute('content', title);
    }
    const description = resolveTranslation('page.description');
    if (description !== null) {
      document.querySelector('meta[name="description"]')?.setAttribute('content', description);
      document
        .querySelector('meta[property="og:description"]')
        ?.setAttribute('content', description);
    }
  }

  document
    .querySelector('meta[property="og:locale"]')
    ?.setAttribute('content', OG_LOCALE[currentLang] || 'en_US');

  // text content
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const value = resolveTranslation(el.dataset.i18n);
    if (value !== null) el.textContent = value;
  });
  // html content
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    const value = resolveTranslation(el.dataset.i18nHtml);
    if (value !== null) el.innerHTML = value;
  });
  // placeholder & aria-label attributes
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const value = resolveTranslation(el.dataset.i18nPlaceholder);
    if (value !== null) el.setAttribute('placeholder', value);
  });
  document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
    const value = resolveTranslation(el.dataset.i18nAriaLabel);
    if (value !== null) el.setAttribute('aria-label', value);
  });

  // sync language disclosure control
  const langBtn = document.getElementById('lang-switch');
  const langMenu = document.getElementById('lang-menu');
  if (langBtn) {
    langBtn.dataset.currentLang = currentLang;
  }
  if (langMenu) {
    let activeLabel = '';
    langMenu.querySelectorAll('a[lang]').forEach((link) => {
      const isCurrent = link.getAttribute('lang') === currentLang;
      if (isCurrent) {
        link.setAttribute('aria-current', 'true');
        activeLabel = link.textContent?.trim() || '';
      } else {
        link.removeAttribute('aria-current');
      }
    });
    const labelEl = langBtn?.querySelector('.lang-switch-label');
    if (labelEl && activeLabel) {
      labelEl.textContent = activeLabel;
    }
  }

  localizeInternalLinks();
}

function localizeInternalLinks() {
  if (singleLangPageLang()) return;
  const urlLang = langFromPathname();
  if (!urlLang) return;

  document.querySelectorAll('a[href^="/"]').forEach((anchor) => {
    const href = anchor.getAttribute('href');
    if (!href || href.startsWith('//')) return;
    if (anchor.hasAttribute('data-no-localize')) return;
    const url = new URL(href, window.location.origin);
    const cleanPath = stripLangFromPathname(url.pathname);
    if (cleanPath.startsWith('/tools/') && !LOCALIZED_TOOL_LANGS.includes(urlLang)) return;
    // Research pages are English-only; a /<lang>/research/ link would 404.
    if (cleanPath.startsWith('/research/') || cleanPath === '/research') return;
    // Files such as /data/samples.json exist once; /<lang>/data/samples.json/ would 404.
    if (/\.[a-z0-9]+$/i.test(cleanPath)) return;
    anchor.setAttribute(
      'href',
      `${withLangInPathname(url.pathname, urlLang)}${url.search}${url.hash}`,
    );
  });
}
