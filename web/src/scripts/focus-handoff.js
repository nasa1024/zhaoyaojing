/**
 * Shared focus-handoff helpers for transient controls (such as cancel buttons,
 * retry actions, manual frame sampling triggers, and queue removal buttons)
 * that hide, disable, or unmount themselves during state updates or async renders.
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
  if (
    typeof el.tabIndex === 'number' &&
    el.tabIndex < 0 &&
    !el.isContentEditable &&
    !(typeof el.hasAttribute === 'function' && el.hasAttribute('tabindex'))
  ) {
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

export function focusFirstFallback(candidates = [], { doc, win } = {}) {
  const list = Array.isArray(candidates) ? candidates : [candidates];
  for (const candidate of list) {
    const el = typeof candidate === 'function' ? candidate() : candidate;
    if (isFocusableFallback(el, win) && focusElementSafe(el)) {
      if (el.nodeType === 1) {
        const activeDoc = doc || el.ownerDocument || null;
        if (activeDoc) {
          const active = activeDoc.activeElement;
          const landed =
            active === el || (typeof el.contains === 'function' && Boolean(el.contains(active)));
          if (!landed) continue;
        }
      }
      return el;
    }
  }
  return null;
}

function normalizeWatchedList(single, list) {
  const watched = [];
  if (single) watched.push(single);
  if (Array.isArray(list)) {
    for (const item of list) {
      if (item) watched.push(item);
    }
  } else if (list) {
    watched.push(list);
  }
  return watched;
}

/**
 * Runs a state-update callback that may hide, disable, or unmount one or more
 * watched controls (or descendants within watched container scopes). If the
 * active element before `update()` matched or lay inside a watched scope and is
 * no longer connected and focusable afterward, moves focus to the first
 * eligible candidate in `fallbacks`.
 */
export function runWithFocusHandoff({
  control,
  controls,
  fallbacks = [],
  update,
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  const watched = normalizeWatchedList(control, controls);
  const activeBefore = doc?.activeElement || null;
  let capturedEl = null;
  if (activeBefore) {
    for (const target of watched) {
      if (isControlFocused(target, doc)) {
        if (isFocusableFallback(activeBefore, win)) {
          capturedEl = activeBefore;
        } else if (target !== activeBefore && isFocusableFallback(target, win)) {
          capturedEl = target;
        }
        break;
      }
    }
  }

  if (typeof update === 'function') {
    update();
  }

  if (!capturedEl) return null;
  if (isFocusableFallback(capturedEl, win)) return null;
  return focusFirstFallback(fallbacks, { doc, win });
}

/**
 * Restores focus after an async DOM replacement (such as `renderReports`) only
 * when focus is still resting on a temporary anchor (such as `cancelBtn`) or
 * has fallen back to `document.body` / `document.documentElement` / a detached
 * node. Leaves focus untouched if the user moved focus elsewhere.
 */
export function restoreFocusAfterRender({
  anchor,
  anchors = [],
  targets = [],
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  if (!doc) return null;
  const active = doc.activeElement;
  const watchedAnchors = normalizeWatchedList(anchor, anchors);
  const onFallbackRoot =
    !active ||
    active === doc.body ||
    active === doc.documentElement ||
    ('isConnected' in active && !active.isConnected);
  const onWatchedAnchor =
    !onFallbackRoot && watchedAnchors.some((item) => isControlFocused(item, doc));

  if (!onFallbackRoot && !onWatchedAnchor) return null;
  return focusFirstFallback(targets, { doc, win });
}
