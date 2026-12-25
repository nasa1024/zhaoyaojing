const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export function getFocusableElements(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });
}

function resolveInitialFocus(overlay, initialFocus) {
  if (!overlay) return null;
  if (typeof initialFocus === 'function') {
    const target = initialFocus(overlay);
    if (target instanceof HTMLElement) return target;
  } else if (typeof initialFocus === 'string') {
    const target = overlay.querySelector(initialFocus);
    if (target instanceof HTMLElement) return target;
  } else if (initialFocus instanceof HTMLElement) {
    return initialFocus;
  }
  const focusables = getFocusableElements(overlay);
  return focusables[0] || overlay;
}

export function createOverlayFocusController({
  overlay,
  trigger = null,
  onClose = null,
  closeOnOutsideClick = true,
  closeOnEscape = true,
  initialFocus = null,
  restoreFocusOnClose = true,
} = {}) {
  let active = false;
  let previousFocus = null;

  function handleKeyDown(event) {
    if (!active || !closeOnEscape || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close({ restoreFocus: true });
  }

  function handleOutsideClick(event) {
    if (!active || !closeOnOutsideClick) return;
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (overlay?.contains(target) || trigger?.contains(target)) return;
    const clickedInteractive =
      target instanceof Element && Boolean(target.closest(INTERACTIVE_SELECTOR));
    close({ restoreFocus: !clickedInteractive });
  }

  function open({ returnFocusTo } = {}) {
    if (!overlay || active) return false;
    active = true;
    const activeEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    previousFocus = returnFocusTo ?? trigger ?? activeEl;

    document.addEventListener('keydown', handleKeyDown);
    if (closeOnOutsideClick) {
      document.addEventListener('click', handleOutsideClick);
    }

    const target = resolveInitialFocus(overlay, initialFocus);
    if (target) {
      if (target === overlay && !overlay.hasAttribute('tabindex')) {
        overlay.setAttribute('tabindex', '-1');
      }
      target.focus({ preventScroll: true });
    }
    return true;
  }

  function close({ restoreFocus = restoreFocusOnClose } = {}) {
    if (!active) return false;
    active = false;
    document.removeEventListener('keydown', handleKeyDown);
    document.removeEventListener('click', handleOutsideClick);

    if (typeof onClose === 'function') {
      onClose();
    }

    if (restoreFocus) {
      const target =
        trigger && trigger.isConnected
          ? trigger
          : previousFocus && previousFocus.isConnected && previousFocus !== document.body
            ? previousFocus
            : null;
      if (target && typeof target.focus === 'function') {
        target.focus({ preventScroll: true });
      }
    }

    previousFocus = null;
    return true;
  }

  function isOpen() {
    return active;
  }

  function destroy() {
    if (active) {
      active = false;
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('click', handleOutsideClick);
    }
    previousFocus = null;
  }

  return { open, close, isOpen, destroy };
}
