/**
 * Centralized URL, Host, and Redirect Security Helpers
 * Defends against Host Header Injection, Open Redirects, Callback Hijacking,
 * Stored `javascript:` XSS, Protocol-Relative Redirects, and SSRF URLs.
 */

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/;
const ALLOWED_DEFAULT_PROD_HOSTS = ['admafia.marketing', 'www.admafia.marketing'];
const LOCAL_DEV_HOSTS = new Set(['localhost', '127.0.0.1']);

function isProductionEnv() {
  return String(process.env.NODE_ENV || '').toLowerCase() === 'production';
}

function parseUrlSafe(raw) {
  try {
    return new URL(String(raw || '').trim());
  } catch {
    return null;
  }
}

/**
 * Returns the strict allowlist of public hostnames permitted for redirects/callbacks.
 */
export function getAllowedPublicHosts() {
  const hosts = new Set(ALLOWED_DEFAULT_PROD_HOSTS);

  const rawEnvHosts = String(process.env.ALLOWED_PUBLIC_HOSTS || '').trim();
  if (rawEnvHosts) {
    for (const entry of rawEnvHosts.split(',')) {
      const cleaned = entry.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
      if (cleaned && /^[a-z0-9.-]+$/.test(cleaned)) {
        hosts.add(cleaned);
      }
    }
  }

  const publicAppUrl = parseUrlSafe(process.env.PUBLIC_APP_URL);
  if (publicAppUrl && publicAppUrl.hostname) {
    hosts.add(publicAppUrl.hostname.toLowerCase());
  }

  if (!isProductionEnv()) {
    hosts.add('localhost');
    hosts.add('127.0.0.1');
  }

  return hosts;
}

/**
 * Resolves the canonical, tamper-proof public origin for payment callbacks,
 * webhook URLs, and 303 browser redirects.
 * NEVER blindly trusts raw `Host` or `X-Forwarded-Host` headers.
 */
export function resolveSafePublicBaseUrl(req = null) {
  const isProd = isProductionEnv();

  // 1. Authoritative server-configured PUBLIC_APP_URL always wins
  const configured = parseUrlSafe(process.env.PUBLIC_APP_URL);
  if (configured) {
    const protoOk = isProd
      ? configured.protocol === 'https:'
      : (configured.protocol === 'https:' || configured.protocol === 'http:');
    if (protoOk && !configured.username && !configured.password) {
      return configured.origin;
    }
  }

  // 2. Fallback: validate incoming Host strictly against allowlist
  const allowedHosts = getAllowedPublicHosts();
  const rawHostHeader = String(req?.headers?.host || '').split(',')[0].trim().toLowerCase();

  if (rawHostHeader && !CONTROL_CHARS_RE.test(rawHostHeader) && !rawHostHeader.includes('@') && !rawHostHeader.includes('/')) {
    // Parse strictly as hostname[:port]
    const hostMatch = rawHostHeader.match(/^([a-z0-9.-]+)(?::(\d{1,5}))?$/);
    if (hostMatch) {
      const hostname = hostMatch[1];
      const port = hostMatch[2] ? Number(hostMatch[2]) : null;
      const portValid = port === null || (port >= 1 && port <= 65535);

      if (portValid && allowedHosts.has(hostname)) {
        if (isProd) {
          // Always force HTTPS and standard port for production allowlisted domains
          return `https://${hostname}`;
        }
        const proto = LOCAL_DEV_HOSTS.has(hostname) ? 'http' : 'https';
        return port ? `${proto}://${hostname}:${port}` : `${proto}://${hostname}`;
      }
    }
  }

  // 3. Hard-safe fallback
  return isProd ? 'https://admafia.marketing' : 'http://localhost:5173';
}

/**
 * Validates that a hostname is NOT a local/private/metadata IP (SSRF defense for external URLs).
 */
function isPrivateOrMetadataHost(hostname) {
  const h = String(hostname || '').trim().toLowerCase();
  if (!h) return true;
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '[::1]' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.startsWith('127.') ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.startsWith('169.254.') ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(h) ||
    /^100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\./.test(h)
  ) {
    return true;
  }
  return false;
}

/**
 * Validates stored media/artwork/proof URLs (prevents stored `javascript:` / `data:` XSS and open phishing links).
 * Accepts:
 *  - Safe relative upload paths: `/uploads/<safe-path>` (no traversal, no protocol-relative `//`)
 *  - Strict `https://` URLs (no credentials, no private/metadata hosts; optional `MEDIA_ALLOWED_HOSTS` restriction)
 */
export function sanitizeMediaUrl(rawUrl, { allowEmpty = false, allowRelativeUpload = true, allowExternalHttps = true } = {}) {
  if (rawUrl === undefined || rawUrl === null) {
    return allowEmpty ? { valid: true, url: '' } : { valid: false, error: 'Media URL is required.' };
  }
  const str = String(rawUrl).trim();
  if (!str) {
    return allowEmpty ? { valid: true, url: '' } : { valid: false, error: 'Media URL cannot be empty.' };
  }
  if (str.length > 2048 || CONTROL_CHARS_RE.test(str) || str.includes('\\')) {
    return { valid: false, error: 'Media URL contains invalid characters or exceeds maximum length.' };
  }

  // 1. Safe relative `/uploads/...` path
  if (str.startsWith('/')) {
    if (!allowRelativeUpload) {
      return { valid: false, error: 'Relative media paths are not permitted on this field.' };
    }
    if (str.startsWith('//') || str.includes('..') || !/^\/uploads\/[a-zA-Z0-9._/@%-]+$/.test(str)) {
      return { valid: false, error: 'Relative media URL must point cleanly under /uploads/.' };
    }
    return { valid: true, url: str };
  }

  // 2. Strict external HTTPS URL
  if (!allowExternalHttps) {
    return { valid: false, error: 'Only internal /uploads/ media URLs are permitted.' };
  }

  const parsed = parseUrlSafe(str);
  if (!parsed) {
    return { valid: false, error: 'Malformed media URL.' };
  }

  const isProd = isProductionEnv();
  const isLocalHttp = !isProd && parsed.protocol === 'http:' && LOCAL_DEV_HOSTS.has(parsed.hostname.toLowerCase());
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    return { valid: false, error: 'Media URL must use https:// or a relative /uploads/ path.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Media URL must not embed credentials.' };
  }

  if (isProd && isPrivateOrMetadataHost(parsed.hostname)) {
    return { valid: false, error: 'Private or internal hostnames are not permitted in media URLs.' };
  }

  const rawMediaHosts = String(process.env.MEDIA_ALLOWED_HOSTS || '').trim();
  if (rawMediaHosts) {
    const allowedMediaHosts = rawMediaHosts
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const hostLower = parsed.hostname.toLowerCase();
    const matched = allowedMediaHosts.some((allowed) => hostLower === allowed || hostLower.endsWith(`.${allowed}`));
    if (!matched) {
      return { valid: false, error: 'Media URL host is not in the approved CDN/storage allowlist.' };
    }
  }

  return { valid: true, url: parsed.toString() };
}

/**
 * Validates customer business website/domain fields (optional).
 * Rejects `javascript:`, `data:`, `vbscript:`, `file:`, credentials, and control characters.
 */
export function sanitizeWebsiteUrl(rawUrl) {
  if (rawUrl === undefined || rawUrl === null) return { valid: true, url: '' };
  let str = String(rawUrl).trim();
  if (!str) return { valid: true, url: '' };
  if (str.length > 512 || CONTROL_CHARS_RE.test(str) || str.includes('\\')) {
    return { valid: false, error: 'Website URL contains invalid characters.' };
  }

  // Explicitly block dangerous schemes even with mixed casing or whitespace
  if (/^\s*(javascript|data|vbscript|file|blob):/i.test(str)) {
    return { valid: false, error: 'Unsupported URL scheme in website field.' };
  }

  // Convenience for users typing bare domains like "mybusiness.com"
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(str)) {
    if (str.includes(':') || str.startsWith('/') || !str.includes('.')) {
      return { valid: false, error: 'Please provide a valid http:// or https:// website URL.' };
    }
    str = `https://${str}`;
  }

  const parsed = parseUrlSafe(str);
  if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) {
    return { valid: false, error: 'Website must use https:// or http://.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Website URL must not include credentials.' };
  }
  if (isProductionEnv() && isPrivateOrMetadataHost(parsed.hostname)) {
    return { valid: false, error: 'Website URL cannot point to a private or internal host.' };
  }

  return { valid: true, url: parsed.toString() };
}

/**
 * Validates internal SPA deepLink / redirect paths (single leading `/`, no `//`, no protocol).
 */
export function sanitizeInternalPath(rawPath, fallback = '/') {
  const str = String(rawPath || '').trim();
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
 * Converts internal errors into safe, non-sensitive public messages for redirect query strings & 500 JSON responses.
 */
export function sanitizePublicErrorMessage(err, fallback = 'An unexpected server error occurred. Please try again.') {
  if (!err) return fallback;
  // Explicit safe client-facing errors can opt in via err.publicMessage or statusCode < 500
  if (err.publicMessage && typeof err.publicMessage === 'string') {
    return err.publicMessage.slice(0, 200);
  }
  if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500 && err.message) {
    return String(err.message).replace(CONTROL_CHARS_RE, '').slice(0, 200);
  }
  return fallback;
}
