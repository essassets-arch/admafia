/**
 * Centralized Frontend URL, Redirect & Link Security Helpers
 * Defends against Open Redirects, Service Worker Hijacking, Stored `javascript:` XSS,
 * Payment Redirect Hijacking, and Reverse Tabnabbing.
 */

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/;

/**
 * Sanitizes internal SPA routes / notification deepLinks / post-login redirect targets.
 * Enforces a single leading `/` same-origin relative path (rejects `//evil.com`, `https://evil.com`, `javascript:`, backslashes).
 */
export function sanitizeInternalRoute(rawUrl, fallback = '/portal') {
  const str = String(rawUrl || '').trim();
  if (!str || str.length > 512 || CONTROL_CHARS_RE.test(str) || str.includes('\\')) {
    return fallback;
  }
  if (!/^\/(?!\/)/.test(str)) {
    return fallback;
  }
  if (/^\s*(javascript|data|vbscript):/i.test(str)) {
    return fallback;
  }
  return str;
}

/**
 * Sanitizes creative media / proof URLs before rendering into `<a href>` or `<img src>`.
 * Permits ONLY relative `/uploads/...` paths or strict `https://` URLs (plus `http://localhost` in dev).
 */
export function sanitizeMediaHref(rawUrl) {
  const str = String(rawUrl || '').trim();
  if (!str || str.length > 2048 || CONTROL_CHARS_RE.test(str) || str.includes('\\')) {
    return '';
  }
  if (str.startsWith('/')) {
    if (str.startsWith('//') || str.includes('..') || !/^\/uploads\/[a-zA-Z0-9._/@%-]+$/.test(str)) {
      return '';
    }
    return str;
  }
  try {
    const parsed = new URL(str);
    const isDevLocal =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isDevLocal) {
      return '';
    }
    if (parsed.username || parsed.password) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Strictly verifies that a hosted Razorpay payment redirect URL belongs to official Razorpay domains.
 */
export function isTrustedRazorpayUrl(rawUrl) {
  const str = String(rawUrl || '').trim();
  if (!str || CONTROL_CHARS_RE.test(str)) return false;
  try {
    const parsed = new URL(str);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'rzp.io' ||
      host.endsWith('.rzp.io') ||
      host === 'razorpay.com' ||
      host.endsWith('.razorpay.com')
    );
  } catch {
    return false;
  }
}

/**
 * Opens a new browser tab safely with `noopener,noreferrer` to prevent reverse tabnabbing.
 */
export function safeOpenNewTab(url) {
  if (typeof window === 'undefined') return null;
  const win = window.open(url, '_blank', 'noopener,noreferrer');
  if (win) {
    try {
      win.opener = null;
    } catch {
      // Ignore cross-origin opener lock errors
    }
  }
  return win;
}
