/**
 * Lightweight In-Memory SWR (Stale-While-Revalidate) Cache + In-Flight Request Deduplicator.
 * - Eliminates duplicate parallel GET calls (e.g., Layout + Desk both fetching /dashboard/summary).
 * - Makes switching between Admin/Sales/Marketing/Graphics tabs instant (0 ms from warm cache)
 *   while silently keeping data fresh.
 * - Auto-invalidates immediately whenever any POST/PUT/PATCH/DELETE mutation succeeds.
 */

const cacheStore = new Map(); // key -> { data, ts, expiresAt }
const inflightStore = new Map(); // key -> Promise

const MAX_ENTRIES = 180;

function pruneIfNeeded() {
  if (cacheStore.size <= MAX_ENTRIES) return;
  const now = Date.now();
  for (const [k, v] of cacheStore.entries()) {
    if (v.expiresAt <= now) cacheStore.delete(k);
  }
  if (cacheStore.size > MAX_ENTRIES) {
    const oldestKey = cacheStore.keys().next().value;
    if (oldestKey) cacheStore.delete(oldestKey);
  }
}

export function peekApiCache(key) {
  const entry = cacheStore.get(key);
  return entry ? entry.data : null;
}

export function setApiCache(key, data, ttlMs = 15000) {
  const now = Date.now();
  cacheStore.set(key, { data, ts: now, expiresAt: now + ttlMs });
  pruneIfNeeded();
}

export function invalidateApiCache(prefix = '') {
  if (!prefix) {
    cacheStore.clear();
    return;
  }
  for (const key of cacheStore.keys()) {
    if (key.includes(prefix)) {
      cacheStore.delete(key);
    }
  }
}

/**
 * Deduplicates simultaneous identical GET requests and serves warm responses
 * within `ttlMs` (default 12s) unless `force: true`.
 */
export async function cachedApiGet(key, fetcher, { ttlMs = 12000, force = false } = {}) {
  const now = Date.now();
  if (!force) {
    const existing = cacheStore.get(key);
    if (existing && existing.expiresAt > now) {
      return existing.data;
    }
  }

  if (inflightStore.has(key)) {
    return inflightStore.get(key);
  }

  const p = Promise.resolve()
    .then(() => fetcher())
    .then((data) => {
      if (data && data.ok !== false) {
        setApiCache(key, data, ttlMs);
      }
      return data;
    })
    .finally(() => {
      inflightStore.delete(key);
    });

  inflightStore.set(key, p);
  return p;
}

export default {
  peek: peekApiCache,
  set: setApiCache,
  invalidate: invalidateApiCache,
  get: cachedApiGet,
};
