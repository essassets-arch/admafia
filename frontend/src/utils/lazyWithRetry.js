import { lazy } from 'react';

const RELOAD_STORAGE_KEY = 'admafia_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;
const RELOAD_FALLBACK_TIMEOUT_MS = 4_000;

let reloadInProgress = false;

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
  /unable to preload css/i,
  /failed to load module script/i,
  /chunkloaderror/i,
  /loading chunk [\w-]+ failed/i,
];

/**
 * Returns true when an error comes from a stale or unreachable Vite dynamic import chunk
 * (typically triggered when an already-open tab navigates after a fresh deployment).
 */
export function isChunkLoadError(error) {
  if (!error) return false;
  if (error.name === 'ChunkLoadError') return true;
  const message =
    typeof error === 'string'
      ? error
      : `${error.message || ''} ${error.cause?.message || ''}`;
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

export function isChunkReloadInProgress() {
  return reloadInProgress;
}

/**
 * Clears the reload loop guard so a user-initiated manual reload always works.
 */
export function clearChunkReloadGuard() {
  reloadInProgress = false;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(RELOAD_STORAGE_KEY);
  } catch {
    // Ignore storage restrictions
  }
}

/**
 * Triggers a single clean page reload to fetch the latest index.html and hashed asset manifest,
 * bounded by a 15-second sessionStorage cooldown so offline/404 failures never loop infinitely.
 */
export function reloadOnceForChunkError() {
  if (typeof window === 'undefined') return false;
  if (reloadInProgress) return true;

  try {
    const lastReloadRaw = window.sessionStorage.getItem(RELOAD_STORAGE_KEY);
    const lastReloadAt = lastReloadRaw ? Number(lastReloadRaw) : 0;
    const now = Date.now();

    if (Number.isFinite(lastReloadAt) && lastReloadAt > 0 && now - lastReloadAt < RELOAD_COOLDOWN_MS) {
      return false;
    }

    window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now));
  } catch {
    // If sessionStorage is unavailable (strict private mode), avoid risking an infinite reload loop
    // and let AppErrorBoundary present a one-click manual Reload button instead.
    return false;
  }

  reloadInProgress = true;
  window.location.reload();
  return true;
}

function waitForPageReload(fallbackError) {
  return new Promise((_, reject) => {
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        reloadInProgress = false;
        reject(fallbackError);
      }, RELOAD_FALLBACK_TIMEOUT_MS);
    } else {
      reject(fallbackError);
    }
  });
}

/**
 * Listens for Vite's `vite:preloadError` event (covering both JS chunks and preloaded CSS)
 * and automatically reloads once to pick up freshly deployed assets.
 */
export function installVitePreloadErrorHandler() {
  if (typeof window === 'undefined' || window.__ADMAFIA_PRELOAD_HANDLER_INSTALLED__) {
    return;
  }
  window.__ADMAFIA_PRELOAD_HANDLER_INSTALLED__ = true;

  window.addEventListener('vite:preloadError', (event) => {
    if (reloadOnceForChunkError()) {
      event.preventDefault();
    }
  });
}

/**
 * Drop-in replacement for React.lazy() that transparently recovers from stale chunk 404s
 * after deployments without flashing an uncaught runtime crash.
 */
export function lazyWithRetry(importer) {
  return lazy(() =>
    Promise.resolve()
      .then(() => importer())
      .then((mod) => {
        if (reloadInProgress) {
          return waitForPageReload(new Error('Reloading workspace to load updated assets.'));
        }
        if (!mod || typeof mod.default === 'undefined') {
          throw new Error('Failed to load dynamically imported module.');
        }
        return mod;
      })
      .catch((error) => {
        if (typeof window !== 'undefined') {
          if (reloadInProgress || (isChunkLoadError(error) && reloadOnceForChunkError())) {
            return waitForPageReload(error);
          }
        }
        throw error;
      })
  );
}
