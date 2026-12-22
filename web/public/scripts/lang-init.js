import '/scripts/market-analytics.js';
import { applyI18n, setLang } from '/scripts/i18n.js';

applyI18n();

// Blog is a primary discovery surface, not an implementation-oriented
// "knowledge base" label. Some detector modules re-apply the legacy i18n
// dictionary after initialization, so observe these links and preserve the
// public-facing Blog label after every translation pass.
(function keepBlogNavigationLabel() {
  const labels = {
    'zh-CN': '博客',
    'zh-TW': '部落格',
    en: 'Blog',
    ja: 'ブログ',
    ko: '블로그',
    de: 'Blog',
    fr: 'Blog',
    es: 'Blog',
    'pt-BR': 'Blog',
  };
  const links = Array.from(document.querySelectorAll('[data-i18n="nav.blog"]'));
  if (!links.length) return;

  const applyLabel = () => {
    const lang = document.documentElement.lang || 'en';
    const label = labels[lang] || 'Blog';
    links.forEach((link) => {
      if (link.textContent !== label) link.textContent = label;
    });
  };

  applyLabel();
  document.addEventListener('langchange', applyLabel);

  if (typeof MutationObserver === 'function') {
    const observer = new MutationObserver(applyLabel);
    links.forEach((link) => observer.observe(link, {
      childList: true,
      characterData: true,
      subtree: true,
    }));
  }
})();

// Production HTML is rewritten at build time so crawlers receive localized
// tool links without hydration. Keep this browser-side pass as a fallback for
// `astro dev`, old cached HTML, and pages rendered outside the normal build.
(function localizeToolLinksFallback() {
  const lang = document.documentElement.lang || 'en';
  const localizedToolLangs = new Set(['zh-TW', 'ja', 'ko', 'de']);
  if (!localizedToolLangs.has(lang)) return;

  const selectors = [
    'a[href="/tools/"]',
    'a[href^="/tools/"]',
    'a[href="/en/tools/"]',
    'a[href^="/en/tools/"]',
  ].join(', ');

  document.querySelectorAll(selectors).forEach((link) => {
    const href = link.getAttribute('href');
    if (!href) return;
    const toolPath = href.startsWith('/en/tools/') ? href.slice('/en'.length) : href;
    link.setAttribute('href', `/${lang}${toolPath}`);
    link.removeAttribute('data-no-localize');
  });
})();

const langForm = document.getElementById('lang-form');
const langSwitch = document.getElementById('lang-switch');
langForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  const lang = langSwitch?.value;
  if (!lang) return;
  // Single-language pages have no localized variant of THIS path, so navigating
  // to it would 404. Store the language and send the user to that homepage.
  if (document.body?.dataset.singleLang === 'true') {
    setLang(lang, { navigate: false });
    window.location.assign(lang === 'zh-CN' ? '/' : `/${lang}/`);
    return;
  }
  setLang(lang);
});

// ─── Hamburger menu ───────────────────────────────────────────────
const hamburger = document.getElementById('hamburger');
const mobileMenu = document.getElementById('mobile-menu');

function closeMobileMenu({ restoreFocus = false } = {}) {
  if (!hamburger || !mobileMenu) return;
  const isOpen = mobileMenu.classList.contains('open') || hamburger.getAttribute('aria-expanded') === 'true';
  if (!isOpen) return;
  hamburger.setAttribute('aria-expanded', 'false');
  hamburger.classList.remove('open');
  mobileMenu.classList.remove('open');
  mobileMenu.setAttribute('aria-hidden', 'true');
  if (restoreFocus) hamburger.focus();
}

hamburger?.addEventListener('click', () => {
  const expanded = hamburger.getAttribute('aria-expanded') === 'true';
  if (expanded) {
    closeMobileMenu();
  } else {
    hamburger.setAttribute('aria-expanded', 'true');
    hamburger.classList.add('open');
    mobileMenu?.classList.add('open');
    mobileMenu?.setAttribute('aria-hidden', 'false');
  }
});

// Close menu on outside click
document.addEventListener('click', (e) => {
  if (hamburger && mobileMenu && !hamburger.contains(e.target) && !mobileMenu.contains(e.target)) {
    closeMobileMenu();
  }
});

// Close menu on Escape and restore focus to #hamburger
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && mobileMenu?.classList.contains('open')) {
    e.preventDefault();
    closeMobileMenu({ restoreFocus: true });
  }
});

// ─── Light / Dark theme toggle ────────────────────────────────────
const themeBtn = document.getElementById('theme-toggle');

function applyTheme(theme) {
  document.body.dataset.theme = theme;
  document.documentElement.dataset.theme = theme; // keep <html> (set pre-paint) in step with <body>
  // Icon visibility is driven by [data-theme] in CSS; no text swap needed.
  localStorage.setItem('theme', theme);
}

const savedTheme = localStorage.getItem('theme')
  ?? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
applyTheme(savedTheme);

themeBtn?.addEventListener('click', () => {
  applyTheme(document.body.dataset.theme === 'light' ? 'dark' : 'light');
});

// ─── ad_viewable: fire once when an active ad slot scrolls into view ──────
// Measures ad-slot viewability (spec §18). Skips empty hidden placeholders
// so GA4 is not polluted before real AdSense or partner cards populate a slot.
// Sends only a slot identifier — never file or result data.
(function trackAdViewable() {
  if (typeof IntersectionObserver !== 'function') {
    window.__AICHECK_OBSERVE_AD_SLOTS__ = () => {};
    return;
  }
  const ga = (name, params) => { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); };
  const slotName = (el) =>
    (Array.from(el.classList).find((c) => c.startsWith('ad-slot--')) || 'ad-slot').replace('ad-slot--', '') || 'ad';
  const observed = new WeakSet();
  const fired = new WeakSet();
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting && !fired.has(entry.target)) {
        if (entry.target.getAttribute('data-ad-state') === 'empty') continue;
        fired.add(entry.target);
        ga('ad_viewable', { slot: slotName(entry.target) });
        io.unobserve(entry.target);
      }
    }
  }, { threshold: 0.5 });

  function observeActiveSlots() {
    const slots = document.querySelectorAll('.ad-slot:not([data-ad-state="empty"])');
    slots.forEach((slot) => {
      if (observed.has(slot) || fired.has(slot)) return;
      observed.add(slot);
      io.observe(slot);
    });
  }

  window.__AICHECK_OBSERVE_AD_SLOTS__ = observeActiveSlots;
  observeActiveSlots();
})();
