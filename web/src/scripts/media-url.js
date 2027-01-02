// Client-side remote media URL validation and direct CORS fetch.
// Zero media bytes or target URLs ever leave the user's browser to any
// AICheck365 server or Worker route.

export const DEFAULT_MAX_IMAGE_BYTES = 50 * 1024 * 1024; // 50 MB
export const DEFAULT_MAX_DOCUMENT_BYTES = 50 * 1024 * 1024; // 50 MB
export const DEFAULT_MAX_AUDIO_BYTES = 100 * 1024 * 1024; // 100 MB
export const DEFAULT_MAX_VIDEO_BYTES = 200 * 1024 * 1024; // 200 MB
export const DEFAULT_FETCH_TIMEOUT_MS = 25 * 1000; // 25 seconds

export const SUPPORTED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/heif',
  'image/heic',
  'image/gif',
  'image/bmp',
  'image/tiff',
]);

export const SUPPORTED_DOCUMENT_MIMES = new Set(['application/pdf']);

export const SUPPORTED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/quicktime',
  'video/x-m4v',
  'video/webm',
  'video/x-msvideo',
  'video/avi',
]);

export const SUPPORTED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
]);

export const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/heif': 'heif',
  'image/heic': 'heic',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/tiff': 'tiff',
  'application/pdf': 'pdf',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/x-m4v': 'm4v',
  'video/webm': 'webm',
  'video/x-msvideo': 'avi',
  'video/avi': 'avi',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
};

export const EXT_TO_MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  heif: 'image/heif',
  heic: 'image/heic',
  gif: 'image/gif',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  webm: 'video/webm',
  avi: 'video/x-msvideo',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
};

export class MediaUrlError extends Error {
  constructor(code, message, details = {}) {
    super(message || code);
    this.name = 'MediaUrlError';
    this.code = code;
    Object.assign(this, details);
  }
}

export function isEditableElement(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    return !['file', 'checkbox', 'radio', 'button', 'submit', 'reset'].includes(type);
  }
  return Boolean(
    el.closest?.(
      '[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]',
    ),
  );
}

export function parseRemoteMediaUrl(raw) {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) {
    throw new MediaUrlError('invalid_url', 'Please enter a valid HTTPS media URL.');
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new MediaUrlError('invalid_url', 'Invalid URL format.');
  }

  if (parsed.protocol !== 'https:') {
    throw new MediaUrlError('insecure_scheme', 'Only https:// URLs are supported.', {
      protocol: parsed.protocol,
    });
  }

  if (!parsed.hostname) {
    throw new MediaUrlError('invalid_url', 'Invalid URL host.');
  }

  return parsed.href;
}

export function extractClipboardUrl(clipboardData) {
  if (!clipboardData || typeof clipboardData.getData !== 'function') return null;
  const raw = (clipboardData.getData('text/plain') || '').trim();
  if (!raw || /\s/.test(raw)) return null;
  if (!/^https:\/\//i.test(raw)) return null;
  try {
    return parseRemoteMediaUrl(raw);
  } catch {
    return null;
  }
}

export function parseAcceptAttribute(accept) {
  if (!accept || typeof accept !== 'string') {
    return {
      allowedMimes: new Set([
        ...SUPPORTED_IMAGE_MIMES,
        ...SUPPORTED_DOCUMENT_MIMES,
        ...SUPPORTED_VIDEO_MIMES,
        ...SUPPORTED_AUDIO_MIMES,
      ]),
      allowedExtensions: new Set(Object.keys(EXT_TO_MIME)),
    };
  }
  const allowedMimes = new Set();
  const allowedExtensions = new Set();
  for (const token of accept.split(',')) {
    const clean = token.trim().toLowerCase();
    if (!clean) continue;
    if (clean.startsWith('.')) {
      const ext = clean.slice(1);
      allowedExtensions.add(ext);
      if (EXT_TO_MIME[ext]) allowedMimes.add(EXT_TO_MIME[ext]);
      if (ext === 'heic' || ext === 'heif') {
        allowedMimes.add('image/heif');
        allowedMimes.add('image/heic');
      }
    } else if (clean.includes('/')) {
      allowedMimes.add(clean);
      if (clean === 'image/heif' || clean === 'image/heic') {
        allowedMimes.add('image/heif');
        allowedMimes.add('image/heic');
        allowedExtensions.add('heif');
        allowedExtensions.add('heic');
      }
      if (clean === 'video/x-msvideo') allowedMimes.add('video/avi');
      if (clean === 'video/avi') allowedMimes.add('video/x-msvideo');
      if (clean === 'audio/mpeg') allowedMimes.add('audio/mp3');
      if (clean === 'audio/mp3') allowedMimes.add('audio/mpeg');
      if (clean === 'audio/wav' || clean === 'audio/x-wav' || clean === 'audio/wave') {
        allowedMimes.add('audio/wav');
        allowedMimes.add('audio/x-wav');
        allowedMimes.add('audio/wave');
      }
      if (clean === 'audio/mp4' || clean === 'audio/m4a' || clean === 'audio/x-m4a') {
        allowedMimes.add('audio/mp4');
        allowedMimes.add('audio/m4a');
        allowedMimes.add('audio/x-m4a');
      }
      const ext = MIME_TO_EXT[clean];
      if (ext) allowedExtensions.add(ext);
    }
  }
  if (!allowedMimes.size && !allowedExtensions.size) {
    return {
      allowedMimes: new Set([
        ...SUPPORTED_IMAGE_MIMES,
        ...SUPPORTED_DOCUMENT_MIMES,
        ...SUPPORTED_VIDEO_MIMES,
        ...SUPPORTED_AUDIO_MIMES,
      ]),
      allowedExtensions: new Set(Object.keys(EXT_TO_MIME)),
    };
  }
  return { allowedMimes, allowedExtensions };
}

function normalizeMime(contentType) {
  if (!contentType || typeof contentType !== 'string') return '';
  const base = contentType.split(';')[0].trim().toLowerCase();
  if (base === 'image/jpg') return 'image/jpeg';
  if (base === 'audio/mp3') return 'audio/mpeg';
  if (base === 'audio/wave') return 'audio/wav';
  return base;
}

function extensionFromName(name) {
  if (!name || typeof name !== 'string') return '';
  const base = name.split('/').pop()?.split(/[?#]/)[0] || '';
  const match = base.match(/\.([a-z0-9]{1,8})$/i);
  return match ? match[1].toLowerCase() : '';
}

function sanitizeFilename(rawName) {
  if (!rawName || typeof rawName !== 'string') return '';
  let decoded;
  try {
    decoded = decodeURIComponent(rawName);
  } catch {
    decoded = rawName;
  }
  const base = decoded.split(/[\\/]/).pop() || '';
  return base.replace(/[\r\n\0"<>|:*?]+/g, '').trim();
}

function filenameFromDisposition(disposition) {
  if (!disposition || typeof disposition !== 'string') return '';
  const starMatch = disposition.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')?([^;\s]+)/i);
  if (starMatch?.[1]) {
    return sanitizeFilename(starMatch[1].replace(/^["']|["']$/g, ''));
  }
  const plainMatch = disposition.match(/filename\s*=\s*(?:"([^"]+)"|'([^']+)'|([^;\s]+))/i);
  const candidate = plainMatch?.[1] || plainMatch?.[2] || plainMatch?.[3] || '';
  return sanitizeFilename(candidate);
}

function resolveFileName(urlHref, disposition, resolvedMime) {
  const fromDisp = filenameFromDisposition(disposition);
  if (fromDisp) return fromDisp;

  let fromPath;
  try {
    const pathname = new URL(urlHref).pathname;
    const segment = pathname.split('/').filter(Boolean).pop() || '';
    fromPath = sanitizeFilename(segment);
  } catch {
    fromPath = '';
  }

  const ext = MIME_TO_EXT[resolvedMime] || 'bin';
  if (fromPath) {
    if (/\.[a-z0-9]{1,8}$/i.test(fromPath)) return fromPath;
    return `${fromPath}.${ext}`;
  }

  const prefix =
    resolvedMime === 'application/pdf'
      ? 'remote-document'
      : resolvedMime.startsWith('audio/')
        ? 'remote-audio'
        : resolvedMime.startsWith('video/')
          ? 'remote-video'
          : 'remote-image';
  return `${prefix}.${ext}`;
}

function createAbortError(timedOut, url, timeoutMs) {
  if (timedOut) {
    return new MediaUrlError('timeout', 'Remote media request timed out.', {
      ...(url ? { url } : {}),
      ...(Number.isFinite(timeoutMs) ? { timeoutMs } : {}),
    });
  }
  return new MediaUrlError('aborted', 'Fetch aborted.', url ? { url } : {});
}

function raceWithSignal(promise, signal, makeAbortError) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(makeAbortError());
  let onAbort = null;
  const abortPromise = new Promise((_, reject) => {
    onAbort = () => reject(makeAbortError());
    signal.addEventListener('abort', onAbort, { once: true });
  });
  return Promise.race([promise, abortPromise]).finally(() => {
    if (onAbort) signal.removeEventListener('abort', onAbort);
  });
}

async function readResponseWithLimit(
  response,
  maxBytes,
  signal,
  { isTimedOut = () => false, url = '', timeoutMs } = {},
) {
  const makeAbortError = () => createAbortError(isTimedOut(), url, timeoutMs);

  if (signal?.aborted) {
    try {
      await response.body?.cancel?.();
    } catch {}
    throw makeAbortError();
  }

  const contentLengthHeader = response.headers?.get?.('content-length');
  if (contentLengthHeader) {
    const declaredBytes = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      try {
        await response.body?.cancel?.();
      } catch {}
      throw new MediaUrlError('too_large', 'Remote media exceeds size limit.', {
        maxBytes,
        actualBytes: declaredBytes,
      });
    }
  }

  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    let onAbort = null;
    const abortPromise = signal
      ? new Promise((_, reject) => {
          onAbort = () => reject(makeAbortError());
          signal.addEventListener('abort', onAbort, { once: true });
        })
      : null;
    try {
      while (true) {
        if (signal?.aborted) {
          await reader.cancel().catch(() => {});
          throw makeAbortError();
        }
        const { done, value } = await (abortPromise
          ? Promise.race([reader.read(), abortPromise])
          : reader.read());
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel().catch(() => {});
            throw new MediaUrlError('too_large', 'Remote media exceeds size limit.', {
              maxBytes,
              actualBytes: total,
            });
          }
          chunks.push(value);
        }
      }
      return new Blob(chunks);
    } catch (error) {
      if (error instanceof MediaUrlError) {
        if (error.code === 'timeout' || error.code === 'aborted') {
          await reader.cancel().catch(() => {});
        }
        throw error;
      }
      if (error?.name === 'AbortError' || signal?.aborted) {
        await reader.cancel().catch(() => {});
        throw makeAbortError();
      }
      throw error;
    } finally {
      if (signal && onAbort) {
        signal.removeEventListener('abort', onAbort);
      }
    }
  }

  try {
    const blob = await raceWithSignal(response.blob(), signal, makeAbortError);
    if (blob.size > maxBytes) {
      throw new MediaUrlError('too_large', 'Remote media exceeds size limit.', {
        maxBytes,
        actualBytes: blob.size,
      });
    }
    return blob;
  } catch (error) {
    if (error instanceof MediaUrlError) throw error;
    if (error?.name === 'AbortError' || signal?.aborted) {
      throw makeAbortError();
    }
    throw error;
  }
}

export async function fetchRemoteMedia(rawUrl, options = {}) {
  const url = parseRemoteMediaUrl(rawUrl);
  const {
    allowedMimes = new Set([
      ...SUPPORTED_IMAGE_MIMES,
      ...SUPPORTED_DOCUMENT_MIMES,
      ...SUPPORTED_VIDEO_MIMES,
      ...SUPPORTED_AUDIO_MIMES,
    ]),
    allowedExtensions = new Set(Object.keys(EXT_TO_MIME)),
    maxImageBytes = DEFAULT_MAX_IMAGE_BYTES,
    maxDocumentBytes = DEFAULT_MAX_DOCUMENT_BYTES,
    maxAudioBytes = DEFAULT_MAX_AUDIO_BYTES,
    maxVideoBytes = DEFAULT_MAX_VIDEO_BYTES,
    signal,
    timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
    fetchImpl = globalThis.fetch,
  } = options;

  if (signal?.aborted) {
    throw new MediaUrlError('aborted', 'Fetch aborted.', { url });
  }

  const internalController = new AbortController();
  let timedOut = false;
  let timerId = null;
  let onExternalAbort = null;

  if (signal) {
    onExternalAbort = () => internalController.abort();
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const hasTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0;
  if (hasTimeout) {
    timerId = setTimeout(() => {
      timedOut = true;
      internalController.abort();
    }, timeoutMs);
  }

  const makeAbortError = () => createAbortError(timedOut, url, timeoutMs);

  try {
    let response;
    try {
      const fetchPromise = Promise.resolve()
        .then(() =>
          fetchImpl(url, {
            mode: 'cors',
            credentials: 'omit',
            redirect: 'follow',
            signal: internalController.signal,
          }),
        )
        .then((res) => {
          if (internalController.signal.aborted) {
            res?.body?.cancel?.().catch?.(() => {});
          }
          return res;
        });
      response = await raceWithSignal(fetchPromise, internalController.signal, makeAbortError);
    } catch (error) {
      if (error instanceof MediaUrlError) throw error;
      if (timedOut) {
        throw new MediaUrlError('timeout', 'Remote media request timed out.', { url, timeoutMs });
      }
      if (error?.name === 'AbortError' || signal?.aborted || internalController.signal.aborted) {
        throw new MediaUrlError('aborted', 'Fetch aborted.', { url });
      }
      throw new MediaUrlError('cors_blocked', 'Remote host blocked direct browser access.', {
        url,
        cause: error,
      });
    }

    if (!response || response.type === 'opaque') {
      throw new MediaUrlError('cors_blocked', 'Remote host blocked direct browser access.', {
        url,
      });
    }

    if (!response.ok) {
      try {
        await response.body?.cancel?.();
      } catch {}
      throw new MediaUrlError('http_error', `Remote server returned HTTP ${response.status}.`, {
        url,
        status: response.status,
      });
    }

    const finalUrl = response.url && /^https:\/\//i.test(response.url) ? response.url : url;
    const headerMime = normalizeMime(response.headers?.get?.('content-type') || '');
    const disposition = response.headers?.get?.('content-disposition') || '';
    const dispName = filenameFromDisposition(disposition);
    const extFromDisp = extensionFromName(dispName);
    const extFromUrl = extensionFromName(finalUrl);
    const guessedExt = extFromDisp || extFromUrl;

    let resolvedMime = '';
    if (
      headerMime &&
      headerMime !== 'application/octet-stream' &&
      headerMime !== 'binary/octet-stream'
    ) {
      if (allowedMimes.has(headerMime)) {
        resolvedMime = headerMime;
      } else {
        try {
          await response.body?.cancel?.();
        } catch {}
        throw new MediaUrlError('unsupported_type', `Unsupported media type: ${headerMime}`, {
          url,
          mime: headerMime,
        });
      }
    } else if (guessedExt && allowedExtensions.has(guessedExt) && EXT_TO_MIME[guessedExt]) {
      const inferred = EXT_TO_MIME[guessedExt];
      if (allowedMimes.has(inferred)) {
        resolvedMime = inferred;
      }
    }

    if (!resolvedMime) {
      try {
        await response.body?.cancel?.();
      } catch {}
      throw new MediaUrlError(
        'unsupported_type',
        `Unsupported media type: ${headerMime || 'unknown'}`,
        { url, mime: headerMime || 'unknown' },
      );
    }

    const isDocument = resolvedMime === 'application/pdf';
    const isAudio = resolvedMime.startsWith('audio/');
    const isVideo = resolvedMime.startsWith('video/');
    const maxBytes = isVideo
      ? maxVideoBytes
      : isAudio
        ? maxAudioBytes
        : isDocument
          ? maxDocumentBytes
          : maxImageBytes;
    const rawBlob = await readResponseWithLimit(response, maxBytes, internalController.signal, {
      isTimedOut: () => timedOut,
      url,
      timeoutMs,
    });

    const fileName = resolveFileName(finalUrl, disposition, resolvedMime);
    const file = new File([rawBlob], fileName, {
      type: resolvedMime,
      lastModified: Date.now(),
    });

    return { file, url: finalUrl, mime: resolvedMime };
  } finally {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
    if (signal && onExternalAbort) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
}
