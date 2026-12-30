// Shared live-region status announcer for #status and #tool-status.
// Implements WCAG 2.2 SC 4.1.3 (ARIA22 polite status / ARIA19 error alert)
// without moving keyboard focus, and re-inserts repeated messages so
// NVDA, JAWS, and VoiceOver announce consecutive identical actions.

const pendingFrames = new WeakMap();
const lastMessages = new WeakMap();

function resolveTarget(targetOrId) {
  if (!targetOrId || typeof document === 'undefined') return null;
  if (typeof targetOrId === 'string') {
    const selector = targetOrId.startsWith('#') ? targetOrId : `#${targetOrId}`;
    return document.querySelector(selector);
  }
  return targetOrId instanceof Element ? targetOrId : null;
}

function cancelPending(el) {
  const handle = pendingFrames.get(el);
  if (!handle) return;
  if (handle.type === 'raf' && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(handle.id);
  } else if (handle.type === 'timeout') {
    clearTimeout(handle.id);
  }
  pendingFrames.delete(el);
}

function scheduleNextFrame(el, fn) {
  cancelPending(el);
  if (typeof requestAnimationFrame === 'function') {
    const id = requestAnimationFrame(() => {
      pendingFrames.delete(el);
      fn();
    });
    pendingFrames.set(el, { type: 'raf', id });
  } else {
    const id = setTimeout(() => {
      pendingFrames.delete(el);
      fn();
    }, 16);
    pendingFrames.set(el, { type: 'timeout', id });
  }
}

/**
 * Announce a status or alert message in a live region without moving focus.
 *
 * @param {Element | string} targetOrId - Live-region element or element ID/selector (e.g. '#status', '#tool-status')
 * @param {string} message - Localized message text to announce
 * @param {object} [options]
 * @param {boolean} [options.isError=false] - Emit as an error alert (role="alert", aria-live="assertive")
 * @param {'polite' | 'assertive'} [options.politeness] - Explicit politeness override
 * @param {string} [options.retryLabel] - Optional retry button label
 * @param {Function} [options.onRetry] - Optional retry click handler
 * @param {Function} [options.canRetry] - Optional guard checked before invoking onRetry
 * @param {{ href: string, label?: string }} [options.link] - Optional safe https:// fallback link
 * @param {boolean} [options.preserveI18n=false] - Keep data-i18n attribute if true
 */
export function announceStatus(targetOrId, message, options = {}) {
  const el = resolveTarget(targetOrId);
  if (!el) return false;

  const opts = typeof options === 'boolean' ? { isError: options } : options || {};
  const isError = Boolean(opts.isError);
  const politeness = opts.politeness || (isError ? 'assertive' : 'polite');
  const text = String(message ?? '');
  const hasAction = typeof opts.onRetry === 'function';
  const hasLink = Boolean(
    opts.link && typeof opts.link.href === 'string' && /^https:\/\//i.test(opts.link.href),
  );

  if (!opts.preserveI18n && el.dataset && 'i18n' in el.dataset) {
    delete el.dataset.i18n;
  }

  // Update ARIA live-region semantics (ARIA19 for errors/assertive, ARIA22 for polite status).
  el.setAttribute('role', politeness === 'assertive' ? 'alert' : 'status');
  el.setAttribute('aria-live', politeness);
  el.setAttribute('aria-atomic', 'true');

  el.classList.toggle('muted', !isError);
  el.classList.toggle('error', isError);
  el.classList.toggle('has-action', hasAction || hasLink);

  const renderContent = () => {
    el.replaceChildren();
    const textSpan = document.createElement('span');
    textSpan.className = 'status-text';
    textSpan.textContent = text;
    el.appendChild(textSpan);

    if (hasAction) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'status-retry-btn';
      btn.textContent = opts.retryLabel || 'Retry';
      btn.addEventListener('click', () => {
        if (typeof opts.canRetry === 'function' && !opts.canRetry()) return;
        opts.onRetry();
      });
      el.appendChild(btn);
    }

    if (hasLink) {
      const a = document.createElement('a');
      a.className = 'status-link';
      a.href = opts.link.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = opts.link.label || 'Open media URL ↗';
      el.appendChild(a);
    }
  };

  const prev = lastMessages.get(el);
  const isRepeat = prev !== undefined && prev === text && el.textContent?.trim() === text.trim();
  lastMessages.set(el, text);

  if (isRepeat && text) {
    // Clear and re-insert on the next frame so screen readers re-announce identical status updates.
    el.replaceChildren();
    scheduleNextFrame(el, renderContent);
  } else {
    cancelPending(el);
    renderContent();
  }

  return true;
}

/**
 * Create a debounced live-region announcer (e.g. for filter input match counts).
 *
 * @param {Element | string} targetOrId
 * @param {number} [delayMs=250]
 */
export function createDebouncedAnnouncer(targetOrId, delayMs = 250) {
  let timer = null;

  return {
    announce(message, options = {}) {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      timer = setTimeout(() => {
        timer = null;
        announceStatus(targetOrId, message, options);
      }, delayMs);
    },
    cancel() {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
  };
}
