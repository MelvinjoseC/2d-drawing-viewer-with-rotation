// js/utils/sanitize.js
/**
 * Security & sanitization utilities for untrusted CAD metadata, filenames, and persisted storage.
 */

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

export function sanitizeFilename(name, fallback = 'cad_model') {
  if (!name || typeof name !== 'string') return fallback;
  const leaf = name.split(/[\\/]/).pop() || '';
  const base = leaf.replace(/\.[^/.]+$/, '');
  const cleaned = base
    .replace(/\.\.+/g, '_')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^[._]+|[._]+$/g, '');
  return cleaned || fallback;
}

export function sanitizeObjName(name, fallback = 'Part') {
  if (!name || typeof name !== 'string') return fallback;
  const cleaned = name.trim().replace(/\s+/g, '_').replace(/[^\w.-]/g, '_');
  return cleaned || fallback;
}

export function safeJsonParse(raw, fallback = null, validator = null) {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (typeof validator === 'function' && !validator(parsed)) {
      return fallback;
    }
    return parsed;
  } catch {
    return fallback;
  }
}
