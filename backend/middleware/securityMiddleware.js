import path from 'path';
import { incrWithTtl } from '../services/redisStore.js';
import { SecurityEventLog } from '../models/index.js';
import { extractClientIp } from '../services/countryDetection.js';

/**
 * Extracts real visitor IP safely via verified proxy / Cloudflare CIDR chain.
 * Never blindly trusts spoofable client headers from untrusted peers or leftmost XFF entries.
 */
export function getClientIp(req) {
  return extractClientIp(req);
}

/**
 * Enterprise HTTP Security Headers (Helmet-grade defense-in-depth).
 */
export function securityHeadersMiddleware(req, res, next) {
  res.removeHeader('X-Powered-By');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');

  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';
  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }

  // Content-Security-Policy compatible with Vite SPA, SSR country bootstrap, Razorpay Checkout, Firebase FCM & Analytics Pixel
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://*.razorpay.com https://www.gstatic.com https://apis.google.com https://connect.facebook.net",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://lumberjack.razorpay.com https://*.razorpay.com https://fcm.googleapis.com https://fcmregistrations.googleapis.com https://firebaseinstallations.googleapis.com https://firebase.googleapis.com https://*.googleapis.com https://www.gstatic.com https://www.facebook.com https://connect.facebook.net",
      "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://*.razorpay.com https://www.facebook.com",
      "form-action 'self' https://api.razorpay.com https://checkout.razorpay.com https://*.razorpay.com",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
    ].join('; ')
  );

  next();
}

/**
 * Neutralizes Excel / LibreOffice CSV Formula Injection (`=`, `+`, `-`, `@`, tab, CR).
 */
export function sanitizeCsvCell(rawValue) {
  const str = String(rawValue ?? '');
  const trimmed = str.replace(/"/g, '""');
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

const CORS_WEBHOOK_EXEMPT_PATHS = new Set([
  '/api/payments/razorpay/callback',
  '/api/payments/razorpay/webhook',
  '/api/webhooks/whatsapp',
  '/api/webhooks/chatbot',
  '/api/webhooks/chatbot/lead',
]);

/**
 * Strict Origin Allowlist CORS Middleware (blocks arbitrary third-party origin credential theft).
 */
export function strictCorsMiddleware(req, res, next) {
  const isProd = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
  const defaultOrigins = isProd
    ? 'https://admafia.marketing,https://www.admafia.marketing'
    : 'http://localhost:5000,http://127.0.0.1:5000,http://localhost:5173,http://127.0.0.1:5173,http://localhost:5051,http://127.0.0.1:5051,http://localhost:5001,http://127.0.0.1:5001,http://localhost:5050,http://127.0.0.1:5050,https://admafia.marketing,https://www.admafia.marketing';
  const rawAllowed = process.env.CORS_ALLOWED_ORIGINS || defaultOrigins;
  const allowedSet = new Set(
    rawAllowed
      .split(',')
      .map((s) => s.trim().replace(/\/$/, ''))
      .filter(Boolean)
  );

  const origin = req.headers.origin ? String(req.headers.origin).trim().replace(/\/$/, '') : '';
  res.setHeader('Vary', 'Origin');

  // Normalize path strictly before checking webhook exemptions (prevents path traversal bypass)
  const rawPath = String(req.path || req.originalUrl || '').split('?')[0];
  const normalizedPath = path.posix.normalize(rawPath).replace(/\/+$/, '') || '/';

  // Allow top-level Razorpay form-POST browser callbacks & HMAC webhooks without granting cross-origin credentials
  if (CORS_WEBHOOK_EXEMPT_PATHS.has(normalizedPath)) {
    return next();
  }

  // Same-origin / server-to-server / curl / webhook requests have no Origin header
  if (!origin) {
    return next();
  }

  if (!allowedSet.has(origin)) {
    SecurityEventLog.create({
      category: 'CORS_BLOCKED',
      ipAddress: getClientIp(req),
      path: req.originalUrl || req.path,
      method: req.method,
      detail: `Blocked unauthorized Origin: ${origin}`,
    }).catch(() => {});
    return res.status(403).json({
      ok: false,
      code: 'CORS_ORIGIN_DENIED',
      error: 'Cross-origin request denied by security policy.',
    });
  }

  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Requested-With, X-Webhook-Key, x-razorpay-signature'
  );
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  return next();
}

const ALLOWED_DOTTED_QUERY_KEYS = new Set([
  'hub.mode',
  'hub.verify_token',
  'hub.challenge',
]);

/**
 * Recursive NoSQL Operator, Dotted-Path & Prototype Pollution Sanitizer (`$gt`, `$ne`, `$where`, `__proto__`, `a.b`).
 */
function sanitizeObjectInPlace(target, stats, { blockDottedKeys = true, allowedDottedKeys = null } = {}) {
  if (!target || typeof target !== 'object') return target;
  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i += 1) {
      if (target[i] && typeof target[i] === 'object') {
        sanitizeObjectInPlace(target[i], stats, { blockDottedKeys, allowedDottedKeys });
      }
    }
    return target;
  }

  for (const key of Object.keys(target)) {
    const isForbiddenDot = blockDottedKeys && key.includes('.') && !(allowedDottedKeys && allowedDottedKeys.has(key));
    if (
      key.startsWith('$') ||
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype' ||
      isForbiddenDot
    ) {
      stats.removedKeys.push(key);
      delete target[key];
      continue;
    }
    const val = target[key];
    if (val && typeof val === 'object') {
      sanitizeObjectInPlace(val, stats, { blockDottedKeys, allowedDottedKeys: null });
    }
  }
  return target;
}

export function mongoSanitizeMiddleware(req, _res, next) {
  const stats = { removedKeys: [] };
  if (req.body && typeof req.body === 'object') {
    sanitizeObjectInPlace(req.body, stats, { blockDottedKeys: true });
  }
  if (req.query && typeof req.query === 'object') {
    sanitizeObjectInPlace(req.query, stats, { blockDottedKeys: true, allowedDottedKeys: ALLOWED_DOTTED_QUERY_KEYS });
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeObjectInPlace(req.params, stats, { blockDottedKeys: false });
  }

  if (stats.removedKeys.length > 0) {
    SecurityEventLog.create({
      category: 'NOSQL_SANITIZED',
      ipAddress: getClientIp(req),
      path: req.originalUrl || req.path,
      method: req.method,
      detail: `Stripped injected keys: ${stats.removedKeys.slice(0, 8).join(', ')}`,
    }).catch(() => {});
  }
  next();
}

/**
 * Distributed Redis-backed (with resilient in-memory fail-safe fallback) Rate Limiter.
 * Never fails open silently on Redis errors.
 */
const emergencyMemoryRateStore = new Map();

function incrEmergencyMemoryRate(key, windowSeconds) {
  const now = Date.now();
  const existing = emergencyMemoryRateStore.get(key);
  if (!existing || existing.expiresAt <= now) {
    const next = { count: 1, expiresAt: now + windowSeconds * 1000 };
    emergencyMemoryRateStore.set(key, next);
    if (emergencyMemoryRateStore.size > 15000) {
      for (const [k, v] of emergencyMemoryRateStore.entries()) {
        if (v.expiresAt <= now) emergencyMemoryRateStore.delete(k);
      }
    }
    return next.count;
  }
  existing.count += 1;
  return existing.count;
}

export function createRateLimiter({ name, maxRequests, windowSeconds, keyFn }) {
  return async (req, res, next) => {
    // Allow internal local load testing override ONLY when NODE_ENV=test and header matches
    if (process.env.NODE_ENV === 'test' && req.headers['x-bypass-ratelimit-test'] === '1') {
      return next();
    }
    const ip = getClientIp(req);
    const subject = keyFn ? keyFn(req, ip) : ip;
    const key = `rl:${name}:${subject}`;

    let count = 0;
    let retryAfterSec = windowSeconds;
    try {
      const out = await incrWithTtl(key, windowSeconds);
      count = Number(out?.count || 0);
      if (Number.isFinite(Number(out?.ttl)) && Number(out.ttl) > 0) {
        retryAfterSec = Math.max(1, Math.min(windowSeconds, Math.ceil(Number(out.ttl))));
      }
    } catch {
      // Fail-safe to in-memory counter instead of failing open!
      count = incrEmergencyMemoryRate(key, windowSeconds);
    }

    const remaining = Math.max(0, maxRequests - count);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (count > maxRequests) {
      res.setHeader('Retry-After', String(retryAfterSec));
      SecurityEventLog.create({
        category: 'RATE_LIMIT',
        ipAddress: ip,
        path: req.originalUrl || req.path,
        method: req.method,
        detail: `Limiter [${name}] tripped (${count}/${maxRequests} per ${windowSeconds}s, retry=${retryAfterSec}s)`,
      }).catch(() => {});
      return res.status(429).json({
        ok: false,
        code: 'RATE_LIMIT_EXCEEDED',
        error: `Too many requests. Please retry after ${retryAfterSec} seconds.`,
        retryAfterSeconds: retryAfterSec,
      });
    }

    return next();
  };
}

/**
 * Validates binary magic bytes of uploaded Base64 media to block disguised HTML/SVG XSS,
 * polyglots, or MIME-spoofed uploads.
 */
export function validateMediaUploadMagicBytes(rawBase64, declaredMime = '', { allowPdf = true } = {}) {
  if (!rawBase64 || typeof rawBase64 !== 'string') {
    return { valid: false, error: 'Empty media upload payload.' };
  }
  const cleaned = rawBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  if (!cleaned || cleaned.length < 8) {
    return { valid: false, error: 'Uploaded file is too small or corrupted.' };
  }

  // Inspect leading 128 base64 chars (~96 binary bytes)
  const buf = Buffer.from(cleaned.slice(0, 128), 'base64');
  if (buf.length < 4) {
    return { valid: false, error: 'Uploaded file is too small or corrupted.' };
  }

  // Reject any disguised HTML/SVG/XML/script header in leading bytes
  const headAscii = buf.toString('utf8').toLowerCase().trimStart();
  if (
    headAscii.startsWith('<svg') ||
    headAscii.startsWith('<?xml') ||
    headAscii.startsWith('<!doctype') ||
    headAscii.startsWith('<html') ||
    headAscii.startsWith('<script')
  ) {
    return { valid: false, error: 'Executable HTML/SVG/XML uploads are strictly blocked.' };
  }

  let detected = null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    detected = { valid: true, detectedExt: 'png', detectedMime: 'image/png' };
  } else if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    // JPEG: FF D8 FF
    detected = { valid: true, detectedExt: 'jpg', detectedMime: 'image/jpeg' };
  } else if (
    buf.length >= 6 &&
    (buf.subarray(0, 6).toString('ascii') === 'GIF87a' || buf.subarray(0, 6).toString('ascii') === 'GIF89a')
  ) {
    // GIF: GIF87a / GIF89a
    detected = { valid: true, detectedExt: 'gif', detectedMime: 'image/gif' };
  } else if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    // WebP: "RIFF" .... "WEBP"
    detected = { valid: true, detectedExt: 'webp', detectedMime: 'image/webp' };
  } else if (buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    // MP4/MOV: .... "ftyp" at offset 4
    detected = { valid: true, detectedExt: 'mp4', detectedMime: 'video/mp4' };
  } else if (
    buf.length >= 4 &&
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  ) {
    // WebM/EBML
    detected = { valid: true, detectedExt: 'webm', detectedMime: 'video/webm' };
  } else if (
    allowPdf &&
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    // PDF: "%PDF-"
    detected = { valid: true, detectedExt: 'pdf', detectedMime: 'application/pdf' };
  }

  if (!detected) {
    return {
      valid: false,
      error: allowPdf
        ? 'Unsupported or unsafe file binary signature. Only PNG, JPEG, WebP, GIF, MP4, WebM, or PDF files are allowed.'
        : 'Unsupported or unsafe media binary signature. Only PNG, JPEG, WebP, GIF, MP4, or WebM files are allowed.',
    };
  }

  // Enforce strict declared MIME compatibility if caller declared a contentType
  const normDeclared = String(declaredMime || '').trim().toLowerCase().split(';')[0];
  if (normDeclared && normDeclared !== 'application/octet-stream') {
    const normalizedDeclared = normDeclared === 'image/jpg' ? 'image/jpeg' : normDeclared;
    const isQuicktimeMp4 = normalizedDeclared === 'video/quicktime' && detected.detectedMime === 'video/mp4';
    if (normalizedDeclared !== detected.detectedMime && !isQuicktimeMp4) {
      return {
        valid: false,
        error: `Uploaded file binary type (${detected.detectedMime}) does not match declared Content-Type (${normDeclared}).`,
      };
    }
  }

  return detected;
}

