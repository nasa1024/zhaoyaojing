// Shared object-URL preview manager with deterministic lifecycle cleanup.
// Every URL.createObjectURL call is tracked and revoked on release, sync,
// replacement, clear, or pagehide.

import { escapeHtml as defaultEscapeHtml } from './format.js';

function detectPreviewKind(file) {
  if (!file) return null;
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (mime === 'application/pdf' || /\.pdf$/i.test(name)) {
    return 'document';
  }
  if (mime.startsWith('image/') || /\.(jpe?g|png|webp|avif|heif|heic|gif|bmp|tiff?)$/i.test(name)) {
    return 'image';
  }
  if (mime.startsWith('audio/') || /\.(mp3|wav|m4a)$/i.test(name)) {
    return 'audio';
  }
  if (mime.startsWith('video/') || /\.(mp4|mov|m4v|webm|avi)$/i.test(name)) {
    return 'video';
  }
  return null;
}

export function previewFormatBadge(preview) {
  const mime = (preview?.mime || '').toLowerCase();
  const name = (preview?.name || '').toLowerCase();
  if (preview?.kind === 'document' || mime === 'application/pdf' || /\.pdf$/i.test(name)) {
    return 'PDF';
  }
  if (mime === 'image/heic' || /\.heic$/i.test(name)) return 'HEIC';
  if (mime === 'image/heif' || /\.heif$/i.test(name)) return 'HEIF';
  if (mime === 'image/avif' || /\.avif$/i.test(name)) return 'AVIF';
  if (mime === 'image/tiff' || /\.tiff?$/i.test(name)) return 'TIFF';
  return 'IMG';
}

export function bindImageFallback(root) {
  if (!root || typeof root.addEventListener !== 'function') return () => {};
  const onError = (event) => {
    const img = event?.target;
    if (!img || img.tagName !== 'IMG') return;
    const badge = img.getAttribute('data-fallback-badge');
    if (!badge || !img.parentNode) return;
    const isReport = img.classList.contains('report-preview-media');
    const doc = img.ownerDocument || (typeof document !== 'undefined' ? document : null);
    if (!doc) return;
    const el = doc.createElement(isReport ? 'div' : 'span');
    if (isReport) {
      el.className = 'report-preview-badge';
      const wrap = img.closest?.('.report-preview');
      if (wrap) wrap.setAttribute('data-preview-fallback', 'true');
    } else {
      const variant = img.getAttribute('data-thumb-variant') || 'chip';
      el.className = `media-thumb media-thumb--${variant} media-thumb--format-badge`;
    }
    const alt = img.getAttribute('alt') || '';
    if (alt) {
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', alt);
    } else {
      el.setAttribute('aria-hidden', 'true');
    }
    el.textContent = badge;
    img.replaceWith(el);
  };
  root.addEventListener('error', onError, true);
  return () => root.removeEventListener('error', onError, true);
}

export function isSafeBlobUrl(url) {
  return typeof url === 'string' && url.startsWith('blob:');
}

export function createPreviewManager({
  createObjectURL = (blob) => URL.createObjectURL(blob),
  revokeObjectURL = (url) => URL.revokeObjectURL(url),
} = {}) {
  const handles = new Map();

  function revokeEntry(entry) {
    if (entry?.url) {
      try {
        revokeObjectURL(entry.url);
      } catch {}
    }
  }

  function getOrCreate(key, file) {
    if (!key || !file) return null;
    const kind = detectPreviewKind(file);
    if (!kind) {
      release(key);
      return null;
    }

    const existing = handles.get(key);
    if (existing && existing.file === file) {
      return existing;
    }
    if (existing) {
      revokeEntry(existing);
      handles.delete(key);
    }

    const url = createObjectURL(file);
    const entry = {
      key,
      file,
      url,
      kind,
      name: file.name || '',
      mime: file.type || '',
      size: Number.isFinite(file.size) ? file.size : 0,
    };
    handles.set(key, entry);
    return entry;
  }

  function sync(items) {
    const nextKeys = new Set();
    const result = new Map();

    for (const item of items || []) {
      if (!item?.key || !item?.file) continue;
      nextKeys.add(item.key);
      const entry = getOrCreate(item.key, item.file);
      if (entry) result.set(item.key, entry);
    }

    for (const [key, entry] of handles.entries()) {
      if (!nextKeys.has(key)) {
        revokeEntry(entry);
        handles.delete(key);
      }
    }

    return result;
  }

  function release(key) {
    const entry = handles.get(key);
    if (!entry) return false;
    revokeEntry(entry);
    handles.delete(key);
    return true;
  }

  function clear() {
    for (const entry of handles.values()) {
      revokeEntry(entry);
    }
    handles.clear();
  }

  function get(key) {
    return handles.get(key) || null;
  }

  return {
    getOrCreate,
    sync,
    release,
    clear,
    get,
    get size() {
      return handles.size;
    },
  };
}

export function bindPageHideCleanup(...managers) {
  if (typeof window === 'undefined') return () => {};
  const onPageHide = () => {
    for (const manager of managers) {
      manager?.clear?.();
    }
  };
  window.addEventListener('pagehide', onPageHide);
  return () => window.removeEventListener('pagehide', onPageHide);
}

export function renderMediaThumbHtml(
  preview,
  { variant = 'chip', escapeHtml = defaultEscapeHtml, alt = '', controls = false } = {},
) {
  if (!preview || !isSafeBlobUrl(preview.url)) return '';
  const cls = `media-thumb media-thumb--${variant}`;
  if (preview.kind === 'document') {
    const badge = previewFormatBadge(preview);
    const ariaAttr = alt ? ` role="img" aria-label="${escapeHtml(alt)}"` : ' aria-hidden="true"';
    return `<span class="${cls} media-thumb--doc-badge"${ariaAttr}>${escapeHtml(badge)}</span>`;
  }
  if (preview.kind === 'audio') {
    if (controls) {
      const ariaAttr = alt ? ` aria-label="${escapeHtml(alt)}"` : ' aria-label="Audio preview"';
      return `<audio class="${cls} media-thumb--audio" src="${escapeHtml(preview.url)}" preload="metadata" controls${ariaAttr}></audio>`;
    }
    return `<span class="${cls} media-thumb--audio-badge" aria-hidden="true">&#9835;</span>`;
  }
  if (preview.kind === 'video') {
    const controlsAttr = controls ? ' controls' : '';
    const ariaAttr = alt ? ` aria-label="${escapeHtml(alt)}"` : ' aria-hidden="true"';
    return `<video class="${cls}" src="${escapeHtml(preview.url)}" preload="metadata" muted playsinline${controlsAttr}${ariaAttr}></video>`;
  }
  const fallbackBadge = previewFormatBadge(preview);
  return `<img class="${cls}" src="${escapeHtml(preview.url)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async" data-fallback-badge="${escapeHtml(fallbackBadge)}" data-thumb-variant="${escapeHtml(variant)}" />`;
}
