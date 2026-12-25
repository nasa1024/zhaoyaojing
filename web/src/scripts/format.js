// ─── Shared formatting helpers ────────────────────────────────────
// Single source of truth for small string/format utilities used by
// both detect.js and history.js. (render.js lives in /public and keeps
// its own copy because it is served as a separate module graph.)

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function labelForConfidence(confidence, t) {
  const key = (() => {
    switch ((confidence || '').toLowerCase()) {
      case 'high':
        return 'high';
      case 'medium':
        return 'medium';
      case 'low':
        return 'low';
      default:
        return 'none';
    }
  })();
  const translated = typeof t === 'function' ? t(`confidence.${key}`) : null;
  if (translated && translated !== `confidence.${key}`) return translated;
  return key.toUpperCase();
}

export function timeAgo(ts, locale = 'en', t) {
  const numericTs = Number(ts);
  const diff = Number.isFinite(numericTs) ? Math.max(0, Date.now() - numericTs) : 0;
  const m = Math.floor(diff / 60000);
  if (m < 1) {
    const justNow = typeof t === 'function' ? t('history.just_now') : null;
    if (justNow && justNow !== 'history.just_now') return justNow;
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.RelativeTimeFormat === 'function') {
        return new Intl.RelativeTimeFormat(locale || 'en', { numeric: 'auto' }).format(0, 'second');
      }
    } catch {}
    return 'Just now';
  }
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.RelativeTimeFormat === 'function') {
      const rtf = new Intl.RelativeTimeFormat(locale || 'en', { numeric: 'auto' });
      if (m < 60) return rtf.format(-m, 'minute');
      if (h < 24) return rtf.format(-h, 'hour');
      return rtf.format(-d, 'day');
    }
  } catch {}
  if (m < 60) return `${m}m ago`;
  if (h < 24) return `${h}h ago`;
  return `${d}d ago`;
}
