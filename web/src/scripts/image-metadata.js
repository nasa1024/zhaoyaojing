export function isPngBytes(bytes) {
  return (
    bytes?.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

export function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

export async function aggregateImageMetadata(api, bytes, mime) {
  const [exifRes, c2paRes, pngRes] = await Promise.all([
    Promise.resolve()
      .then(() => api.inspectExifXmp(bytes))
      .catch((err) => ({ warnings: [String(err?.message || err)] })),
    Promise.resolve()
      .then(() => api.verifyC2pa(bytes, mime))
      .catch((err) => ({
        state: 'invalid',
        validation_status: [{ code: 'c2pa_error', explanation: String(err?.message || err) }],
      })),
    isPngBytes(bytes)
      ? Promise.resolve()
          .then(() => api.inspectPngMetadata(bytes))
          .catch((err) => ({ warnings: [String(err?.message || err)] }))
      : Promise.resolve(null),
  ]);

  const summary = [];
  if (c2paRes?.state && c2paRes.state !== 'unsigned') summary.push(`C2PA: ${c2paRes.state}`);
  if (pngRes?.summary?.length) summary.push(...pngRes.summary);
  if (exifRes?.summary?.length) summary.push(...exifRes.summary);

  const warnings = unique([
    ...(c2paRes?.warnings || []),
    ...(pngRes?.warnings || []),
    ...(exifRes?.warnings || []),
  ]);
  const signals = [...(pngRes?.signals || []), ...(exifRes?.signals || [])];
  const fields = [...(pngRes?.fields || []), ...(exifRes?.fields || [])];
  const blobs = [...(pngRes?.blobs || []), ...(exifRes?.blobs || [])];

  return {
    tool: 'ai-image-metadata-viewer',
    parser_version: exifRes?.parser_version || pngRes?.parser_version || '0.2.0',
    mime_type: mime,
    media_type: 'image',
    supported:
      exifRes?.supported !== false ||
      pngRes?.supported !== false ||
      Boolean(c2paRes?.manifest || c2paRes?.raw_json),
    summary: unique(summary),
    warnings,
    signals,
    fields,
    blobs,
    c2pa: c2paRes,
  };
}
