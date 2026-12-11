import path from 'path';
import { createHmac, timingSafeEqual } from 'crypto';
import { Customer, SystemUser, SecurityEventLog } from '../models/index.js';

const COOKIE_NAME = 'admafia_session';
const STAFF_COOKIE_NAME = 'admafia_staff_session';
const DEFAULT_STAFF_TTL_SEC = 7 * 24 * 60 * 60; // 7 days (instantly revocable via tokenVersion on logout/block)
const DEFAULT_CUSTOMER_TTL_SEC = 7 * 24 * 60 * 60; // 7 days
const DEV_FALLBACK_JWT_SECRET = 'admafia_default_dev_jwt_secret_change_in_prod_2026';

// Short-lived in-process token-version cache (10s TTL) + instant invalidation on logout/block/password-change
const tokenStateCache = new Map();
const TOKEN_CACHE_TTL_MS = 10_000;

export function invalidateAuthTokenCache(actorType, id) {
  if (!id) return;
  tokenStateCache.delete(`${actorType}:${String(id)}`);
}

export function assertProductionSecretsConfigured() {
  if (process.env.NODE_ENV !== 'production') return;
  const jwtSecret = String(process.env.JWT_SECRET || '').trim();
  if (!jwtSecret || jwtSecret === DEV_FALLBACK_JWT_SECRET || jwtSecret.length < 32) {
    throw new Error(
      '[FATAL SECURITY] JWT_SECRET must be set to a cryptographically strong secret (>= 32 chars) in production.'
    );
  }
}

function getJwtSecret() {
  const configured = String(process.env.JWT_SECRET || '').trim();
  if (process.env.NODE_ENV === 'production') {
    if (!configured || configured === DEV_FALLBACK_JWT_SECRET || configured.length < 32) {
      throw new Error('JWT_SECRET is missing or weak in production.');
    }
    return configured;
  }
  return configured || DEV_FALLBACK_JWT_SECRET;
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const normalized = String(str || '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64').toString('utf8');
}

/**
 * Signs a compact HS256 JWT token without external dependencies.
 */
export function signAuthToken(claims, ttlSeconds = DEFAULT_CUSTOMER_TTL_SEC) {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = {
    ...claims,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const sig = createHmac('sha256', getJwtSecret()).update(signingInput).digest();
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

/**
 * Verifies an HS256 JWT token in constant time and checks expiration.
 */
export function verifyAuthToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const parts = rawToken.trim().split('.');
  if (parts.length !== 3) return null;

  const [encodedHeader, encodedPayload, encodedSig] = parts;
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  let expectedSig;
  try {
    expectedSig = base64UrlEncode(
      createHmac('sha256', getJwtSecret()).update(signingInput).digest()
    );
  } catch {
    return null;
  }

  const a = Buffer.from(encodedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const header = JSON.parse(base64UrlDecode(encodedHeader));
    if (header.alg !== 'HS256') return null;
    const payload = JSON.parse(base64UrlDecode(encodedPayload));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= nowSec) return null;
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

export function setAuthCookie(res, token, ttlSeconds = DEFAULT_CUSTOMER_TTL_SEC, cookieName = COOKIE_NAME) {
  const isProd = process.env.NODE_ENV === 'production';
  const parts = [
    `${cookieName}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${ttlSeconds}`,
  ];
  if (isProd) {
    parts.push('Secure');
  }
  const existing = res.getHeader('Set-Cookie');
  const cookieStr = parts.join('; ');
  if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else if (existing) {
    res.setHeader('Set-Cookie', [String(existing), cookieStr]);
  } else {
    res.setHeader('Set-Cookie', cookieStr);
  }
}

export function clearAuthCookie(res, scope = 'all') {
  const isProd = process.env.NODE_ENV === 'production';
  const suffix = `Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isProd ? '; Secure' : ''}`;
  const cookiesToClear = [];
  if (scope === 'customer' || scope === 'all') {
    cookiesToClear.push(`${COOKIE_NAME}=; ${suffix}`);
  }
  if (scope === 'staff' || scope === 'all') {
    cookiesToClear.push(`${STAFF_COOKIE_NAME}=; ${suffix}`);
  }
  if (cookiesToClear.length === 0) return;

  const existing = res.getHeader('Set-Cookie');
  const existingList = Array.isArray(existing) ? existing : existing ? [String(existing)] : [];
  res.setHeader('Set-Cookie', [...existingList, ...cookiesToClear]);
}

/**
 * Canonical closed-enum department normalizer (FAIL-CLOSED: unknown roles return null, NEVER superadmin).
 */
export function normalizeDepartmentKey(department = '', role = '') {
  const d = String(department || '').trim().toLowerCase();
  const r = String(role || '').trim().toLowerCase();

  // Exact Super Admin match only
  if (
    d === 'super admin' ||
    d === 'superadmin' ||
    r === 'super admin' ||
    r === 'superadmin'
  ) {
    return 'superadmin';
  }
  if (
    d === 'marketing' ||
    d === 'marketing & growth' ||
    d === 'marketing department' ||
    r === 'marketing' ||
    r === 'marketing manager' ||
    r === 'campaign manager'
  ) {
    return 'marketing';
  }
  if (
    d === 'graphics' ||
    d === 'graphics department' ||
    d === 'creative & graphics' ||
    r === 'graphics' ||
    r === 'senior graphics designer' ||
    r === 'graphics designer' ||
    r === 'creative designer'
  ) {
    return 'graphics';
  }
  if (
    d === 'sales' ||
    d === 'sales & onboarding' ||
    d === 'sales department' ||
    d === 'operations' ||
    r === 'sales' ||
    r === 'sales executive' ||
    r === 'sales admin' ||
    r === 'sales manager' ||
    r === 'operations manager' ||
    r === 'telecaller'
  ) {
    return 'sales';
  }
  if (
    d === 'support' ||
    d === 'customer support' ||
    r === 'support' ||
    r === 'support agent' ||
    r === 'support executive'
  ) {
    return 'support';
  }
  if (
    d === 'finance' ||
    d === 'finance & audit' ||
    r === 'finance' ||
    r === 'finance auditor' ||
    r === 'accountant'
  ) {
    return 'finance';
  }
  if (
    d === 'customer portal' ||
    d === 'client' ||
    r === 'client' ||
    r === 'client user' ||
    r === 'client admin' ||
    r === 'customer' ||
    r === 'business' ||
    r === 'business user'
  ) {
    return 'client';
  }
  return null;
}

export function issueCustomerSession(res, customer) {
  const token = signAuthToken(
    {
      sub: String(customer.id || customer._id),
      actorType: 'customer',
      customerId: String(customer.id || customer._id),
      phone: String(customer.phone || '').replace(/\D/g, '').slice(-10),
      username: String(customer.username || '').trim().toLowerCase(),
      role: 'Customer',
      department: 'Customer Portal',
      tv: Number(customer.tokenVersion ?? customer.token_version ?? 1),
    },
    DEFAULT_CUSTOMER_TTL_SEC
  );
  setAuthCookie(res, token, DEFAULT_CUSTOMER_TTL_SEC, COOKIE_NAME);
  return token;
}

export function issueStaffSession(res, staffUser) {
  const token = signAuthToken(
    {
      sub: String(staffUser.id || staffUser._id),
      actorType: 'staff',
      role: String(staffUser.role || 'Staff'),
      department: String(staffUser.department || 'Super Admin'),
      username: String(staffUser.username || '').trim().toLowerCase(),
      email: String(staffUser.email || '').trim().toLowerCase(),
      customerId: staffUser.customerId || staffUser.customer_id || null,
      tv: Number(staffUser.tokenVersion ?? staffUser.token_version ?? 1),
    },
    DEFAULT_STAFF_TTL_SEC
  );
  setAuthCookie(res, token, DEFAULT_STAFF_TTL_SEC, STAFF_COOKIE_NAME);
  return token;
}

/**
 * SEC-10B: Query-string `?token=` is STRICTLY restricted to SSE EventSource streams
 * (`/api/notifications/stream`) so tokens never leak into logs/history on general API routes.
 */
export function extractTokenFromRequest(req) {
  const authHeader = String(req.headers?.authorization || '');
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const rawPath = String(req.originalUrl || req.path || '').split('?')[0];
  const reqPath = path.posix.normalize(rawPath).replace(/\/+$/, '') || '/';
  const cookies = parseCookies(req.headers?.cookie);
  const queryScope = String(req.query?.scope || '').trim().toLowerCase();

  // SSE stream authenticates via HttpOnly cookies (no JWT in URL query strings!)
  if (reqPath === '/api/notifications/stream') {
    if (queryScope === 'staff') {
      if (cookies[STAFF_COOKIE_NAME]) return cookies[STAFF_COOKIE_NAME];
      if (cookies[COOKIE_NAME]) return cookies[COOKIE_NAME];
      return null;
    }
    if (cookies[COOKIE_NAME]) return cookies[COOKIE_NAME];
    if (cookies[STAFF_COOKIE_NAME]) return cookies[STAFF_COOKIE_NAME];
    return null;
  }

  const isStaffPath =
    reqPath.startsWith('/api/superadmin') ||
    reqPath.startsWith('/api/sales') ||
    reqPath.startsWith('/api/marketing') ||
    reqPath.startsWith('/api/graphics') ||
    reqPath.startsWith('/api/ops') ||
    reqPath.startsWith('/api/admin') ||
    reqPath === '/api/state' ||
    reqPath === '/api/auth/admin-session';

  if (isStaffPath) {
    if (cookies[STAFF_COOKIE_NAME]) return cookies[STAFF_COOKIE_NAME];
    if (cookies[COOKIE_NAME]) return cookies[COOKIE_NAME];
    return null;
  }

  if (cookies[COOKIE_NAME]) return cookies[COOKIE_NAME];
  if (cookies[STAFF_COOKIE_NAME]) return cookies[STAFF_COOKIE_NAME];
  return null;
}

/**
 * SEC-10: Verifies active account status and `tokenVersion` revocation (cached 10s in memory).
 */
async function validateLiveActorState(auth) {
  if (!auth || !auth.sub || !auth.actorType) return null;
  const cacheKey = `${auth.actorType}:${String(auth.sub)}`;
  const now = Date.now();
  const cached = tokenStateCache.get(cacheKey);
  let live = cached && cached.expiresAt > now ? cached.state : null;

  if (!live) {
    try {
      if (auth.actorType === 'customer') {
        const doc = await Customer.findById(String(auth.customerId || auth.sub))
          .select('_id status tokenVersion')
          .lean();
        live = doc
          ? { exists: true, status: doc.status || 'active', tokenVersion: Number(doc.tokenVersion || 1) }
          : { exists: false, status: 'deleted', tokenVersion: -1 };
      } else if (auth.actorType === 'staff') {
        const doc = await SystemUser.findById(String(auth.sub))
          .select('_id status tokenVersion department role fullName')
          .lean();
        live = doc
          ? {
              exists: true,
              status: doc.status || 'active',
              tokenVersion: Number(doc.tokenVersion || 1),
              department: doc.department || '',
              role: doc.role || '',
              fullName: doc.fullName || '',
            }
          : { exists: false, status: 'deleted', tokenVersion: -1 };
      } else {
        return null;
      }
      tokenStateCache.set(cacheKey, { state: live, expiresAt: now + TOKEN_CACHE_TTL_MS });
      if (tokenStateCache.size > 5000) {
        for (const [k, v] of tokenStateCache.entries()) {
          if (v.expiresAt <= now) tokenStateCache.delete(k);
        }
      }
    } catch {
      // FAIL-CLOSED: never accept potentially revoked/suspended tokens if DB verification fails
      return null;
    }
  }

  if (!live.exists || live.status === 'suspended' || live.status === 'inactive') {
    return null;
  }
  const tokenVer = Number(auth.tv ?? 1);
  if (!Number.isFinite(tokenVer) || tokenVer < live.tokenVersion) {
    return null;
  }
  if (auth.actorType === 'staff') {
    const liveDeptKey = normalizeDepartmentKey(live.department || auth.department, live.role || auth.role);
    if (!liveDeptKey || liveDeptKey === 'client') {
      return null;
    }
    return {
      ...auth,
      actorId: String(auth.sub),
      department: live.department || auth.department,
      role: live.role || auth.role,
      fullName: live.fullName || auth.fullName || auth.username || 'Staff',
      departmentKey: liveDeptKey,
    };
  }
  return {
    ...auth,
    actorId: String(auth.customerId || auth.sub),
  };
}

export async function attachOptionalAuth(req, _res, next) {
  const raw = extractTokenFromRequest(req);
  const decoded = raw ? verifyAuthToken(raw) : null;
  req.auth = decoded ? await validateLiveActorState(decoded) : null;
  next();
}

export async function requireAuth(req, res, next) {
  if (!req.auth) {
    const raw = extractTokenFromRequest(req);
    const decoded = raw ? verifyAuthToken(raw) : null;
    req.auth = decoded ? await validateLiveActorState(decoded) : null;
  }
  if (!req.auth) {
    return res.status(401).json({
      ok: false,
      code: 'AUTH_REQUIRED',
      error: 'Authentication required. Please sign in to continue.',
    });
  }
  return next();
}

/**
 * SEC-12: Strict Principle of Least Privilege — ONLY actual Super Admin role/department
 * receives `requireSuperAdmin` access (never 'operations manager' or 'finance auditor').
 */
export function isSuperAdminAuth(auth) {
  if (!auth || auth.actorType !== 'staff') return false;
  return normalizeDepartmentKey(auth.department, auth.role) === 'superadmin';
}

export function requireStaff(allowedDepartments = []) {
  const allowedKeys = new Set(
    allowedDepartments
      .map((d) => normalizeDepartmentKey(d, d))
      .filter(Boolean)
  );
  return async (req, res, next) => {
    if (!req.auth) {
      const raw = extractTokenFromRequest(req);
      const decoded = raw ? verifyAuthToken(raw) : null;
      req.auth = decoded ? await validateLiveActorState(decoded) : null;
    }
    if (!req.auth) {
      return res.status(401).json({
        ok: false,
        code: 'STAFF_AUTH_REQUIRED',
        error: 'Department staff authentication is required.',
      });
    }
    if (req.auth.actorType !== 'staff') {
      SecurityEventLog.create({
        category: 'RBAC_DENIED',
        ipAddress: req.ip || '',
        path: req.originalUrl || req.path,
        method: req.method,
        actorId: req.auth.sub,
        detail: `Customer actor attempted staff route (${req.originalUrl})`,
      }).catch(() => {});
      return res.status(403).json({
        ok: false,
        code: 'FORBIDDEN',
        error: 'Access denied: department staff privileges required.',
      });
    }

    const actorDeptKey = req.auth.departmentKey || normalizeDepartmentKey(req.auth.department, req.auth.role);
    if (!actorDeptKey || actorDeptKey === 'client') {
      return res.status(403).json({
        ok: false,
        code: 'FORBIDDEN_DEPARTMENT',
        error: 'Access denied for your account role.',
      });
    }

    if (actorDeptKey === 'superadmin' || allowedKeys.size === 0) {
      return next();
    }

    if (!allowedKeys.has(actorDeptKey)) {
      SecurityEventLog.create({
        category: 'RBAC_DENIED',
        ipAddress: req.ip || '',
        path: req.originalUrl || req.path,
        method: req.method,
        actorId: req.auth.sub,
        detail: `Staff (${actorDeptKey}) denied route requiring [${Array.from(allowedKeys).join(', ')}]`,
      }).catch(() => {});
      return res.status(403).json({
        ok: false,
        code: 'FORBIDDEN_DEPARTMENT',
        error: 'Access denied for your department role.',
      });
    }

    return next();
  };
}

export const requireSuperAdmin = async (req, res, next) => {
  if (!req.auth) {
    const raw = extractTokenFromRequest(req);
    const decoded = raw ? verifyAuthToken(raw) : null;
    req.auth = decoded ? await validateLiveActorState(decoded) : null;
  }
  if (!req.auth) {
    return res.status(401).json({
      ok: false,
      code: 'STAFF_AUTH_REQUIRED',
      error: 'Super Admin authentication is required.',
    });
  }
  if (!isSuperAdminAuth(req.auth)) {
    SecurityEventLog.create({
      category: 'RBAC_DENIED',
      ipAddress: req.ip || '',
      path: req.originalUrl || req.path,
      method: req.method,
      actorId: req.auth.sub,
      detail: `Non-SuperAdmin (${req.auth.actorType}/${req.auth.role}) denied Super Admin route`,
    }).catch(() => {});
    return res.status(403).json({
      ok: false,
      code: 'FORBIDDEN_SUPERADMIN',
      error: 'Access denied: Super Admin privileges required.',
    });
  }
  return next();
};

/**
 * Enforces strict tenant isolation: allows verified staff OR the exact owning customer.
 * Blocks horizontal IDOR (Customer A reading/modifying Customer B's workspace, leads, or wallet).
 */
export function requireCustomerSelfOrStaff(
  extractTargetFn,
  allowedStaffDepartments = ['sales', 'marketing', 'support', 'super admin']
) {
  const allowedStaffKeys = new Set(
    allowedStaffDepartments.map((d) => normalizeDepartmentKey(d, d)).filter(Boolean)
  );
  return async (req, res, next) => {
    if (!req.auth) {
      const raw = extractTokenFromRequest(req);
      const decoded = raw ? verifyAuthToken(raw) : null;
      req.auth = decoded ? await validateLiveActorState(decoded) : null;
    }
    if (!req.auth) {
      return res.status(401).json({
        ok: false,
        code: 'AUTH_REQUIRED',
        error: 'Authentication required to access workspace data.',
      });
    }
    if (req.auth.actorType === 'staff') {
      const staffKey = req.auth.departmentKey || normalizeDepartmentKey(req.auth.department, req.auth.role);
      if (staffKey === 'superadmin' || (staffKey && allowedStaffKeys.has(staffKey))) {
        return next();
      }
      SecurityEventLog.create({
        category: 'RBAC_DENIED',
        ipAddress: req.ip || '',
        path: req.originalUrl || req.path,
        method: req.method,
        actorId: req.auth.sub,
        detail: `Staff (${staffKey || 'unknown'}) denied customer-scoped route (${req.originalUrl})`,
      }).catch(() => {});
      return res.status(403).json({
        ok: false,
        code: 'FORBIDDEN_DEPARTMENT',
        error: 'Your department role is not authorized to access customer workspace data.',
      });
    }

    const rawTarget = String(extractTargetFn(req) || '').trim();
    if (!rawTarget) {
      return res.status(400).json({ ok: false, error: 'Missing customer identifier.' });
    }

    const normTargetLower = rawTarget.toLowerCase().replace(/^@/, '');
    const normTargetDigits = rawTarget.replace(/\D/g, '').slice(-10);
    const normTargetIdCore = rawTarget.replace(/^(cust_reg_|cust_|wal_)/i, '');

    const selfId = String(req.auth.customerId || req.auth.sub || '').trim();
    const selfIdCore = selfId.replace(/^(cust_reg_|cust_|wal_)/i, '');
    const selfPhone = String(req.auth.phone || '').replace(/\D/g, '').slice(-10);
    const selfUsername = String(req.auth.username || '').trim().toLowerCase().replace(/^@/, '');

    const isOwner =
      (selfId && rawTarget === selfId) ||
      (selfIdCore && normTargetIdCore && selfIdCore === normTargetIdCore) ||
      (selfPhone && normTargetDigits && normTargetDigits.length === 10 && selfPhone === normTargetDigits) ||
      (selfUsername && normTargetLower === selfUsername);

    if (!isOwner) {
      SecurityEventLog.create({
        category: 'RBAC_DENIED',
        ipAddress: req.ip || '',
        path: req.originalUrl || req.path,
        method: req.method,
        actorId: req.auth.sub,
        detail: `Blocked IDOR attempt by ${selfId} targeting ${rawTarget}`,
      }).catch(() => {});
      return res.status(403).json({
        ok: false,
        code: 'TENANT_ISOLATION_VIOLATION',
        error: 'Access denied: you can only access your own business workspace.',
      });
    }

    return next();
  };
}
