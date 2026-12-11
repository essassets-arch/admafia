import geoip from 'geoip-lite';
import { isMongoConnected } from '../mongo.js';
import { listActiveCountryPricingRows } from '../repositories/countryPricingRepo.js';

// In-memory cache for country pricing master
let cachedPricing = null;
let cachedPricingExpiresAt = 0;
const CACHE_TTL_MS = 60 * 1000; // 60 seconds

// Bounded in-memory cache for secondary MaxMind IP lookups (when offline geoip-lite misses newly allocated blocks)
const remoteGeoCache = new Map();
const REMOTE_GEO_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const REMOTE_GEO_MAX_ENTRIES = 5000;

/**
 * Invalidate pricing cache when Super Admin updates rates
 */
export function invalidateCountryPricingCache() {
  cachedPricing = null;
  cachedPricingExpiresAt = 0;
}

/**
 * Helper: Determine if an IP address is a private/local/bogon/CGNAT IP
 */
export function isPrivateOrLocalIp(ip) {
  if (!ip) return true;
  const cleanIp = String(ip).trim().replace(/^::ffff:/, '');
  if (
    cleanIp === '127.0.0.1' ||
    cleanIp === '::1' ||
    cleanIp === 'localhost' ||
    cleanIp.startsWith('10.') ||
    cleanIp.startsWith('192.168.') ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(cleanIp) ||
    /^100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\./.test(cleanIp) ||
    cleanIp.startsWith('169.254.') ||
    cleanIp.startsWith('192.0.0.') ||
    cleanIp.startsWith('192.0.2.') ||
    cleanIp.startsWith('198.51.100.') ||
    cleanIp.startsWith('203.0.113.') ||
    /^198\.1[89]\./.test(cleanIp) ||
    /^(22[4-9]|23[0-9]|24[0-9]|25[0-5])\./.test(cleanIp) ||
    cleanIp.startsWith('0.') ||
    cleanIp.startsWith('fc00:') ||
    cleanIp.startsWith('fd00:') ||
    cleanIp.startsWith('fe80:') ||
    cleanIp.startsWith('::ffff:127.') ||
    cleanIp === '0.0.0.0' ||
    cleanIp === '::'
  ) {
    return true;
  }
  return false;
}

function ipToLong(ip) {
  const parts = String(ip).trim().split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => isNaN(p) || p < 0 || p > 255)) return null;
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function parseCidr(cidr) {
  const [ip, bitsStr] = cidr.split('/');
  const bits = parseInt(bitsStr, 10);
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  const subnet = (ipToLong(ip) & mask) >>> 0;
  return { mask, subnet };
}

const CLOUDFLARE_IPV4_CIDRS = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
].map(parseCidr);

const CLOUDFLARE_IPV6_PREFIXES = [
  '2400:cb00:',
  '2606:4700:',
  '2803:f800:',
  '2405:b500:',
  '2405:8100:',
  '2a06:98c0:',
  '2c0f:f248:',
];

export function isCloudflareIp(ip) {
  if (!ip) return false;
  const clean = normalizeIp(ip);
  const configured = String(process.env.CLOUDFLARE_TRUSTED_PROXY_IPS || '').split(',').map((v) => v.trim()).filter(Boolean);
  if (configured.includes(clean)) return true;

  const num = ipToLong(clean);
  if (num !== null) {
    return CLOUDFLARE_IPV4_CIDRS.some((c) => ((num & c.mask) >>> 0) === c.subnet);
  }
  const lower = clean.toLowerCase();
  return CLOUDFLARE_IPV6_PREFIXES.some((p) => lower.startsWith(p));
}

export function normalizeIp(value) { return String(value || '').trim().replace(/^::ffff:/, ''); }

export function isValidIp(value) {
  const ip = normalizeIp(value);
  return ip.length > 0 && ip.length < 46 && !/[\s,]/.test(ip) && /^[0-9a-f:.]+$/i.test(ip);
}

function isValidPublicIp(value) {
  const ip = normalizeIp(value);
  return isValidIp(ip) && !isPrivateOrLocalIp(ip);
}

/**
 * Returns true ONLY when the direct TCP socket peer is an actual trusted reverse proxy
 * (loopback/Docker private subnet, explicit TRUSTED_PROXY_IPS, or verified Cloudflare CIDR).
 * NEVER trusts arbitrary public internet peers even if TRUST_PROXY_HEADERS=true.
 */
export function isTrustedProxy(ip) {
  const trustHeaders = String(process.env.TRUST_PROXY_HEADERS || 'true').toLowerCase() !== 'false';
  if (!trustHeaders) return false;
  const clean = normalizeIp(ip);
  if (!isValidIp(clean)) return false;
  if (isPrivateOrLocalIp(clean)) return true;
  const configured = String(process.env.TRUSTED_PROXY_IPS || '').split(',').map((v) => v.trim()).filter(Boolean);
  if (configured.includes(clean)) return true;
  if (isCloudflareIp(clean)) return true;
  return false;
}

/**
 * Resolves the closest verified public hop right before our trusted internal proxy chain.
 * Walks X-Forwarded-For from right-to-left (appended by trusted proxies) so client-prepended
 * leftmost spoofed IPs are ignored.
 */
function resolveUpstreamPublicHop(req, peer) {
  const xffParts = String(req?.headers?.['x-forwarded-for'] || '')
    .split(',')
    .map((v) => normalizeIp(v))
    .filter(isValidIp);

  // Walk right-to-left skipping internal private proxies to find the true edge hop
  for (let i = xffParts.length - 1; i >= 0; i -= 1) {
    const hop = xffParts[i];
    if (!isPrivateOrLocalIp(hop)) {
      return { hop, hopIndex: i, xffParts };
    }
  }

  const xRealIp = normalizeIp(req?.headers?.['x-real-ip']);
  if (isValidPublicIp(xRealIp)) {
    return { hop: xRealIp, hopIndex: -1, xffParts };
  }

  return { hop: peer, hopIndex: -1, xffParts };
}

/**
 * Extract public client IP address from request headers & socket.
 * Strict security:
 *  - Ignores all proxy headers unless TCP socket peer is a trusted proxy or Cloudflare CIDR.
 *  - Only trusts CF-Connecting-IP / True-Client-IP when the verified upstream hop is a Cloudflare CIDR.
 *  - Reads rightmost untrusted X-Forwarded-For entry (never client-controlled leftmost entry).
 */
export function extractClientIp(req) {
  if (!req) return '127.0.0.1';
  const socketIp = req.socket?.remoteAddress || req.connection?.remoteAddress;
  const peer = normalizeIp(socketIp);

  // Direct connection from Cloudflare edge
  if (isCloudflareIp(peer)) {
    const cfIp = normalizeIp(req.headers['cf-connecting-ip'] || req.headers['true-client-ip']);
    if (isValidPublicIp(cfIp)) return cfIp;
    return peer;
  }

  // Connection via trusted local/Docker/VPS reverse proxy (Nginx)
  if (isTrustedProxy(peer)) {
    const { hop, hopIndex, xffParts } = resolveUpstreamPublicHop(req, peer);

    // If the edge hop hitting our reverse proxy is a verified Cloudflare IP, honor CF-Connecting-IP
    if (isCloudflareIp(hop)) {
      const cfIp = normalizeIp(req.headers['cf-connecting-ip'] || req.headers['true-client-ip']);
      if (isValidPublicIp(cfIp)) return cfIp;
      // Fallback: immediate client hop before Cloudflare in XFF chain
      if (hopIndex > 0 && isValidPublicIp(xffParts[hopIndex - 1])) {
        return xffParts[hopIndex - 1];
      }
      return hop;
    }

    if (isValidPublicIp(hop)) return hop;

    // Local/dev proxy fallback (e.g. Vite proxy or local Nginx)
    const xRealIp = normalizeIp(req.headers['x-real-ip']);
    if (isValidIp(xRealIp)) return xRealIp;
    if (xffParts.length > 0) return xffParts[xffParts.length - 1];
  }

  return peer || '127.0.0.1';
}

function getTrustedCloudflareCountry(req) {
  const socketIp = req?.socket?.remoteAddress || req?.connection?.remoteAddress;
  const peer = normalizeIp(socketIp);
  let upstreamPeer = peer;

  if (isTrustedProxy(peer) && !isCloudflareIp(peer)) {
    const { hop } = resolveUpstreamPublicHop(req, peer);
    upstreamPeer = hop;
  }

  // STRICT: Only trust CF-IPCountry if the verified upstream edge hop is from Cloudflare
  if (!isCloudflareIp(upstreamPeer)) return null;

  const value = String(req?.headers?.['cf-ipcountry'] || '').toUpperCase();
  return /^[A-Z]{2}$/.test(value) && !['XX', 'T1'].includes(value) ? value : null;
}

/**
 * Secondary cached MaxMind lookup via api.country.is when offline geoip-lite
 * lacks newly allocated APNIC/ISP subnets (e.g. 103.176.11.0/24).
 */
async function lookupRemoteCountryCode(clientIp) {
  if (!isValidPublicIp(clientIp)) return null;
  const now = Date.now();
  const cached = remoteGeoCache.get(clientIp);
  if (cached && now < cached.expiresAt) {
    return cached.country;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    try {
      const res = await fetch(`https://api.country.is/${encodeURIComponent(clientIp)}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (res.ok) {
        const data = await res.json();
        const code = String(data?.country || '').trim().toUpperCase();
        if (/^[A-Z]{2}$/.test(code) && !['XX', 'T1', 'ZZ'].includes(code)) {
          if (remoteGeoCache.size >= REMOTE_GEO_MAX_ENTRIES) {
            const oldestKey = remoteGeoCache.keys().next().value;
            if (oldestKey) remoteGeoCache.delete(oldestKey);
          }
          remoteGeoCache.set(clientIp, { country: code, expiresAt: now + REMOTE_GEO_TTL_MS });
          return code;
        }
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Non-fatal timeout or network hiccup; caller falls back cleanly to default IN pricing
  }
  return null;
}

/**
 * Fetch all active country pricing configurations from MongoDB
 */
export async function getActiveCountryPricingList() {
  const now = Date.now();
  if (cachedPricing && now < cachedPricingExpiresAt) {
    return cachedPricing;
  }

  try {
    if (!isMongoConnected()) {
      return cachedPricing || [];
    }
    const countries = await listActiveCountryPricingRows();

    cachedPricing = countries;
    cachedPricingExpiresAt = now + CACHE_TTL_MS;
    return countries;
  } catch (err) {
    console.error('[CountryDetection] Error querying country_pricing:', err.message);
    if (cachedPricing) return cachedPricing;
    return [];
  }
}

/**
 * Detect country code from HTTP request using Cloudflare header, geoip-lite, or simulation param
 */
export function detectCountryCode(req) {
  // Test simulation is available only outside production.
  if (process.env.NODE_ENV !== 'production') {
    const simCountry = req?.query?.simulatedCountry || req?.headers['x-simulated-country'];
    if (simCountry && /^[a-zA-Z]{2}$/.test(simCountry)) return simCountry.toUpperCase();

    const simIp = req?.query?.simulatedIp || req?.headers['x-simulated-ip'];
    if (simIp) {
      const geo = geoip.lookup(simIp);
      if (geo?.country) return geo.country.toUpperCase();
    }
  }

  const cfCountry = getTrustedCloudflareCountry(req);
  if (cfCountry) return cfCountry;

  // 2. Public IP resolution via geoip-lite database
  const clientIp = extractClientIp(req);
  if (clientIp && !isPrivateOrLocalIp(clientIp)) {
    try {
      const geo = geoip.lookup(clientIp);
      if (geo?.country && /^[a-zA-Z]{2}$/.test(geo.country)) {
        return geo.country.toUpperCase();
      }
    } catch (e) {
      console.warn('[CountryDetection] GeoIP lookup error for IP:', clientIp, e.message);
    }
  }

  // 3. Local Docker / localhost private-IP fallback ONLY when LOCAL_DEV_COUNTRY is explicitly set
  if (process.env.NODE_ENV !== 'production' && isPrivateOrLocalIp(clientIp)) {
    const devCountry = String(process.env.LOCAL_DEV_COUNTRY || '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(devCountry)) {
      return devCountry;
    }
  }

  return null;
}

/** Build one of the two supported public pricing records from an ISO country code. */
export function getPricingForCountryCode(countryCode) {
  if (!/^[A-Z]{2}$/.test(String(countryCode || '').toUpperCase())) return null;
  const code = String(countryCode).toUpperCase();
  const isIndia = code === 'IN';
  return {
    id: isIndia ? 'ip_price_in' : 'ip_price_global',
    country_code: code,
    country_name: isIndia ? 'India' : 'International',
    currency_code: isIndia ? 'INR' : 'USD',
    currency_symbol: isIndia ? String.fromCodePoint(0x20b9) : '$',
    currency_position: 'before',
    decimal_precision: 0,
    daily_min_budget: isIndia ? 550 : 10,
    monthly_budget: isIndia ? 13999 : 300,
    min_wallet_topup: isIndia ? 550 : 10,
    ten_day_pack_price: isIndia ? 4999 : null,
    ten_day_pack_bonus: isIndia ? 501 : 0,
    monthly_pack_bonus: isIndia ? 2501 : 0,
    tax_name: isIndia ? 'GST' : 'Tax',
    tax_rate: isIndia ? 18 : 0,
    payment_gateway: isIndia ? 'razorpay' : 'international',
    phone_code: isIndia ? '+91' : '',
    flag_emoji: '',
    is_active: true,
    is_default: isIndia,
    is_auto_detected: true,
    is_manual_override: false,
  };
}

/**
 * Full detection handler: returns active country pricing for visitor.
 * Priority:
 *  1) Verified Cloudflare CF-IPCountry / local geoip-lite (0ms)
 *  2) Secondary cached MaxMind lookup via api.country.is for unlisted ISP blocks (e.g. 103.176.11.x)
 *  3) Safe default fallback to India ('IN' ₹300/Day) so public visitors are never locked out with 503 / Pricing Unavailable
 */
export async function resolveVisitorCountry(req) {
  let detectedCode = detectCountryCode(req);

  if (!detectedCode) {
    const clientIp = extractClientIp(req);
    if (clientIp && !isPrivateOrLocalIp(clientIp)) {
      detectedCode = await lookupRemoteCountryCode(clientIp);
    }
  }

  const pricing = getPricingForCountryCode(detectedCode);
  if (pricing) {
    return {
      success: true,
      country: pricing,
      isAutoDetected: true,
      isFallback: false,
      detectedCode,
      defaultCountry: getPricingForCountryCode('IN'),
    };
  }

  const fallbackCountry = {
    ...getPricingForCountryCode('IN'),
    is_auto_detected: false,
    is_fallback: true,
  };
  return {
    success: true,
    country: fallbackCountry,
    isAutoDetected: false,
    isFallback: true,
    detectedCode: 'IN',
    defaultCountry: fallbackCountry,
  };
}

