// Shared object-URL preview manager with deterministic lifecycle cleanup.
// Every URL.createObjectURL call is tracked and revoked on release, sync,
// replacement, clear, or pagehide.

import { escapeHtml as defaultEscapeHtml } from './format.js';

function detectPreviewKind(file) {
  if (!file) return null;
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (mime.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|tiff?)$/i.test(name)) {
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
  return `<img class="${cls}" src="${escapeHtml(preview.url)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async" />`;
}
