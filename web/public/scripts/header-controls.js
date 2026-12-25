import { createOverlayFocusController } from '/scripts/overlay-focus.js';

function initHeaderControls() {
  if (window.__AICHECK_HEADER_CONTROLS_INIT__) return;
  window.__AICHECK_HEADER_CONTROLS_INIT__ = true;

  const langBtn = document.getElementById('lang-switch');
  const langMenu = document.getElementById('lang-menu');
  const hamburger = document.getElementById('hamburger');
  const mobileMenu = document.getElementById('mobile-menu');

  let langOverlay = null;
  let mobileOverlay = null;

  if (langBtn && langMenu) {
    const closeLangMenu = () => {
      langMenu.hidden = true;
      langBtn.setAttribute('aria-expanded', 'false');
    };

    langOverlay = createOverlayFocusController({
      overlay: langMenu,
      trigger: langBtn,
      onClose: closeLangMenu,
      closeOnOutsideClick: true,
      closeOnEscape: true,
      initialFocus: (el) =>
        el.querySelector('a[aria-current="true"]') || el.querySelector('a[href]'),
    });

    langBtn.addEventListener('click', () => {
      if (langOverlay.isOpen()) {
        langOverlay.close({ restoreFocus: true });
        return;
      }
      mobileOverlay?.close({ restoreFocus: false });
      langMenu.hidden = false;
      langBtn.setAttribute('aria-expanded', 'true');
      langOverlay.open({ returnFocusTo: langBtn });
    });

    langMenu.addEventListener('click', (event) => {
      const link = event.target instanceof Element ? event.target.closest('a[lang]') : null;
      if (!link) return;
      const targetLang = link.getAttribute('lang');
      if (targetLang) {
        try {
          localStorage.setItem('lang', targetLang);
        } catch {}
      }
    });
  }

  if (hamburger && mobileMenu) {
    const closeMobileMenu = () => {
      mobileMenu.classList.remove('open');
      hamburger.classList.remove('open');
      hamburger.setAttribute('aria-expanded', 'false');
      mobileMenu.setAttribute('aria-hidden', 'true');
    };

    mobileOverlay = createOverlayFocusController({
      overlay: mobileMenu,
      trigger: hamburger,
      onClose: closeMobileMenu,
      closeOnOutsideClick: true,
      closeOnEscape: true,
    });

    hamburger.addEventListener('click', () => {
      if (mobileOverlay.isOpen()) {
        mobileOverlay.close({ restoreFocus: true });
        return;
      }
      langOverlay?.close({ restoreFocus: false });
      mobileMenu.classList.add('open');
      hamburger.classList.add('open');
      hamburger.setAttribute('aria-expanded', 'true');
      mobileMenu.setAttribute('aria-hidden', 'false');
      mobileOverlay.open({ returnFocusTo: hamburger });
    });
  }

  const themeBtn = document.getElementById('theme-toggle');
  function applyTheme(theme) {
    document.body.dataset.theme = theme;
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('theme', theme);
    } catch {}
  }

  let savedTheme = null;
  try {
    savedTheme = localStorage.getItem('theme') || localStorage.getItem('aicheck_theme');
  } catch {}
  if (!savedTheme) {
    savedTheme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  applyTheme(savedTheme);

  themeBtn?.addEventListener('click', () => {
    const current = document.documentElement.dataset.theme || document.body.dataset.theme || '';
    applyTheme(current === 'light' ? 'dark' : 'light');
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHeaderControls, { once: true });
} else {
  initHeaderControls();
}
