/**
 * Shared focus-handoff helper for transient controls (such as cancel buttons)
 * that hide or disable themselves when an async operation finishes or aborts.
 *
 * Preserves sequential keyboard navigation under WCAG 2.2 SC 2.4.3 (Focus Order)
 * without introducing positive tabindex values.
 */

export function isControlFocused(control, doc = typeof document !== 'undefined' ? document : null) {
  if (!control || !doc) return false;
  const active = doc.activeElement;
  if (!active) return false;
  if (active === control) return true;
  return typeof control.contains === 'function' ? Boolean(control.contains(active)) : false;
}

export function isFocusableFallback(el, win = typeof window !== 'undefined' ? window : null) {
  if (!el || typeof el.focus !== 'function') return false;
  if ('isConnected' in el && !el.isConnected) return false;
  if (el.disabled) return false;
  if (typeof el.hasAttribute === 'function' && el.hasAttribute('disabled')) return false;
  if (el.hidden) return false;
  if (el.classList?.contains?.('hidden')) return false;
  if (typeof el.getAttribute === 'function' && el.getAttribute('aria-hidden') === 'true') {
    return false;
  }
  if (typeof el.closest === 'function') {
    if (el.closest('[hidden], [aria-hidden="true"], [inert]')) return false;
  }
  if (win && typeof win.getComputedStyle === 'function') {
    try {
      const style = win.getComputedStyle(el);
      if (style && (style.display === 'none' || style.visibility === 'hidden')) {
        return false;
      }
    } catch {
      // Ignore non-Element mocks in unit test environments.
    }
  }
  return true;
}

export function focusElementSafe(el) {
  if (!el || typeof el.focus !== 'function') return false;
  try {
    el.focus({ preventScroll: true });
    return true;
  } catch {
    try {
      el.focus();
      return true;
    } catch {
      return false;
    }
  }
}

export function focusFirstFallback(candidates = [], { win } = {}) {
  const list = Array.isArray(candidates) ? candidates : [candidates];
  for (const candidate of list) {
    const el = typeof candidate === 'function' ? candidate() : candidate;
    if (isFocusableFallback(el, win) && focusElementSafe(el)) {
      return el;
    }
  }
  return null;
}

/**
 * Runs a state-update callback that may hide or disable `control` and re-enable
 * sibling controls. If `control` (or a descendant) held focus before the update
 * and is no longer focusable afterward, moves focus to the first eligible
 * candidate in `fallbacks`.
 */
export function runWithFocusHandoff({
  control,
  fallbacks = [],
  update,
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  const hadFocus = isControlFocused(control, doc);
  const wasFocusable = hadFocus && isFocusableFallback(control, win);
  if (typeof update === 'function') {
    update();
  }
  if (!wasFocusable) return null;
  if (isFocusableFallback(control, win)) return null;
  return focusFirstFallback(fallbacks, { win });
}
