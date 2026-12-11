/**
 * AdMafia Unified Department & Admin Authentication Service
 * Communicates with MongoDB system_users collection via HttpOnly Cookie + HS256 JWT.
 *
 * Multi-Tab / Multi-Department Isolation:
 * - Each browser tab pins its active staff session in `sessionStorage` so signing into
 *   Marketing / Graphics / Super Admin in Tab 2 NEVER kicks out Sales in Tab 1.
 * - Each department also persists its own `localStorage` slot (`admafia_dept_session_<dept>`)
 *   so reopening `/sales` or `/superadmin` in a new tab resumes immediately.
 * - Super Admin sessions seamlessly authorize all 4 department workspaces.
 */

const API_BASE = '';

const STORAGE_KEY = 'admafia_admin_user';
const TOKEN_KEY = 'admafia_admin_token';
const TAB_USER_KEY = 'admafia_tab_admin_user';
const TAB_TOKEN_KEY = 'admafia_tab_admin_token';
const DEPT_SLOT_PREFIX = 'admafia_dept_session_';

function normalizeDeptKey(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (s.includes('superadmin') || s.includes('super admin') || s === 'admin') return 'superadmin';
  if (s.includes('sales') || s.includes('telecaller')) return 'sales';
  if (s.includes('marketing') || s.includes('campaign')) return 'marketing';
  if (s.includes('graphic') || s.includes('creative') || s.includes('designer')) return 'graphics';
  return '';
}

function getDeptKeyFromUrl() {
  if (typeof window === 'undefined') return '';
  try {
    const p = (window.location.pathname || '').toLowerCase();
    const h = (window.location.hash || '').toLowerCase();
    if (p.startsWith('/sales') || h.startsWith('#sales')) return 'sales';
    if (p.startsWith('/marketing') || h.startsWith('#marketing') || h.startsWith('#/marketing')) return 'marketing';
    if (p.startsWith('/graphics') || h.startsWith('#graphics') || h.startsWith('#/graphics')) return 'graphics';
    if (
      p.startsWith('/superadmin') ||
      h.startsWith('#superadmin') ||
      h.startsWith('#/superadmin') ||
      p === '/admin' ||
      (p.startsWith('/admin/') && !p.startsWith('/admin/login'))
    ) {
      return 'superadmin';
    }
    return '';
  } catch {
    return '';
  }
}

function isTokenStructurallyValid(token) {
  if (!token || typeof token !== 'string' || token.includes('_direct')) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    if (payload && typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function userHasAccessToDept(user, targetDept) {
  if (!user) return false;
  const target = normalizeDeptKey(targetDept);
  if (!target) return true;

  const role = String(user.role || '').toLowerCase();
  const dept = String(user.department || '').toLowerCase();

  // Super Admin has full access across every department workspace
  if (dept === 'super admin' || dept === 'superadmin' || role === 'super admin' || role === 'superadmin' || role.startsWith('super admin')) {
    return true;
  }

  if (target === 'superadmin') {
    return false;
  }
  if (target === 'marketing') {
    return dept === 'marketing' || role.includes('marketing') || role.includes('campaign');
  }
  if (target === 'graphics') {
    return dept === 'graphics' || role.includes('graphic') || role.includes('designer');
  }
  if (target === 'sales') {
    return dept === 'sales' || role.includes('sales') || role.includes('telecaller');
  }
  return dept === target;
}

function getSafeSessionStorage() {
  try {
    if (typeof window === 'undefined' || window.__ADMAFIA_IS_SERVER_RENDER__) return null;
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

function getSafeLocalStorage() {
  try {
    if (typeof window === 'undefined' || window.__ADMAFIA_IS_SERVER_RENDER__) return null;
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function readSlot(storage, userKey, tokenKey) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(userKey);
    const token = storage.getItem(tokenKey) || '';
    if (!raw || !isTokenStructurallyValid(token)) {
      if (raw || token) {
        storage.removeItem(userKey);
        storage.removeItem(tokenKey);
      }
      return null;
    }
    const user = JSON.parse(raw);
    if (!user || typeof user !== 'object') return null;
    return { user, token };
  } catch {
    return null;
  }
}

const DEPT_SLOT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function readDeptSlot(deptKey) {
  const ls = getSafeLocalStorage();
  if (!deptKey || !ls) return null;
  try {
    const raw = ls.getItem(`${DEPT_SLOT_PREFIX}${deptKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.user || typeof parsed.user !== 'object') {
      ls.removeItem(`${DEPT_SLOT_PREFIX}${deptKey}`);
      return null;
    }
    // Scrub any legacy persisted JWT out of localStorage immediately (HttpOnly cookie handles cross-tab auth)
    if (parsed.token) {
      ls.setItem(`${DEPT_SLOT_PREFIX}${deptKey}`, JSON.stringify({ user: parsed.user, savedAt: parsed.savedAt || Date.now() }));
    }
    if (parsed.savedAt && Date.now() - Number(parsed.savedAt) > DEPT_SLOT_TTL_MS) {
      ls.removeItem(`${DEPT_SLOT_PREFIX}${deptKey}`);
      return null;
    }
    return { user: parsed.user, token: '' };
  } catch {
    return null;
  }
}

function resolveSessionForDept(targetDept = '') {
  const ss = getSafeSessionStorage();
  const ls = getSafeLocalStorage();
  if (!ss && !ls) return null;
  const effectiveDept = normalizeDeptKey(targetDept) || getDeptKeyFromUrl();

  // 1. Pinned per-tab sessionStorage ALWAYS wins if it is authorized for this department
  const tabSession = readSlot(ss, TAB_USER_KEY, TAB_TOKEN_KEY);
  if (tabSession && (!effectiveDept || userHasAccessToDept(tabSession.user, effectiveDept))) {
    return tabSession;
  }

  // 2. Department-specific metadata slot (HttpOnly cookie authenticates requests across new tabs)
  if (effectiveDept) {
    const deptSession = readDeptSlot(effectiveDept);
    if (deptSession && userHasAccessToDept(deptSession.user, effectiveDept)) {
      try {
        ss?.setItem(TAB_USER_KEY, JSON.stringify(deptSession.user));
      } catch {}
      return deptSession;
    }

    // 3. Super Admin slot authorizes every department workspace seamlessly
    const superSession = readDeptSlot('superadmin');
    if (superSession && userHasAccessToDept(superSession.user, effectiveDept)) {
      try {
        ss?.setItem(TAB_USER_KEY, JSON.stringify(superSession.user));
      } catch {}
      return superSession;
    }
  }

  // 4. Legacy global user metadata slot (purge any legacy persisted raw JWT from localStorage)
  if (ls) {
    try {
      const legacyTok = ls.getItem(TOKEN_KEY);
      if (legacyTok) ls.removeItem(TOKEN_KEY);
      const rawUser = ls.getItem(STORAGE_KEY);
      if (rawUser) {
        const user = JSON.parse(rawUser);
        if (user && typeof user === 'object' && (!effectiveDept || userHasAccessToDept(user, effectiveDept))) {
          return { user, token: '' };
        }
      }
    } catch {}
  }

  // If no specific dept requested, return tab or any valid department slot
  if (!effectiveDept) {
    if (tabSession) return tabSession;
    for (const key of ['superadmin', 'sales', 'marketing', 'graphics']) {
      const s = readDeptSlot(key);
      if (s) return s;
    }
  }

  return null;
}

export const adminAuthApi = {
  /**
   * Fetch configured departments and assigned URLs (zero plaintext passwords)
   */
  async getDepartments() {
    try {
      const res = await fetch(`${API_BASE}/api/auth/admin-departments`, {
        credentials: 'include',
      });
      const data = await res.json();
      return data;
    } catch (err) {
      console.error('[adminAuthApi.getDepartments]', err);
      return {
        ok: true,
        departments: [
          { id: 'superadmin', name: 'Super Admin Control Center', icon: '👑', path: '/superadmin', roleBadge: 'Super Admin', color: '#7c3aed', desks: [] },
          { id: 'marketing', name: 'Marketing Department', icon: '✨', path: '/marketing', roleBadge: 'Marketing Manager', color: '#ec4899', desks: [] },
          { id: 'graphics', name: 'Graphics Department', icon: '🎨', path: '/graphics', roleBadge: 'Senior Graphics Designer', color: '#06b6d4', desks: [] },
          { id: 'sales', name: 'Sales Department', icon: '💼', path: '/sales', roleBadge: 'Sales Executive', color: '#10b981', desks: [] },
        ],
      };
    }
  },

  /**
   * Dynamic Admin & Department Login against MongoDB system_users
   */
  async login({ identifier, username, password }) {
    const res = await fetch(`${API_BASE}/api/auth/admin-login`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        identifier: identifier || username,
        password,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Authentication failed. Please check your credentials.');
    }

    if (data.user) {
      this.saveSession(data.user, data.token);
    }
    return data;
  },

  /**
   * Save user session to per-tab sessionStorage + department-scoped localStorage slot + global key
   */
  saveSession(user, token) {
    try {
      if (typeof window === 'undefined') return;
      if (user) {
        sessionStorage.setItem(TAB_USER_KEY, JSON.stringify(user));
        if (token) {
          sessionStorage.setItem(TAB_TOKEN_KEY, token);
        }

        // Persist ONLY non-secret user display metadata in localStorage (NEVER store 7-day JWTs in localStorage!)
        const deptKey = normalizeDeptKey(user?.department || user?.role);
        if (deptKey) {
          localStorage.setItem(`${DEPT_SLOT_PREFIX}${deptKey}`, JSON.stringify({ user, savedAt: Date.now() }));
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
        localStorage.removeItem(TOKEN_KEY);
      }
      window.dispatchEvent(new Event('admafia_admin_session_changed'));
    } catch (e) {
      console.warn('[adminAuthApi] Could not save session', e);
    }
  },

  /**
   * Get active authenticated user for current tab or target department (requires valid non-expired JWT)
   */
  getCurrentUser(targetDept = '') {
    return resolveSessionForDept(targetDept)?.user || null;
  },

  /**
   * Get active session token for current tab or target department
   */
  getToken(targetDept = '') {
    return resolveSessionForDept(targetDept)?.token || '';
  },

  /**
   * Resolve default authorized workspace destination for an active staff/admin user
   */
  getDefaultWorkspace(userOverride = null) {
    const user = userOverride || this.getCurrentUser();
    if (!user) return null;
    const role = String(user.role || '').toLowerCase();
    const dept = String(user.department || '').toLowerCase();

    if (
      dept === 'super admin' ||
      dept === 'superadmin' ||
      role === 'super admin' ||
      role === 'superadmin'
    ) {
      return { path: '/superadmin', view: 'superadmin-portal', label: 'Super Admin HQ' };
    }
    if (dept === 'sales' || role.includes('sales') || role.includes('telecaller')) {
      return { path: '/sales', view: 'sales-portal', label: 'Sales Desk' };
    }
    if (dept === 'marketing' || role.includes('marketing') || role.includes('campaign')) {
      return { path: '/marketing', view: 'marketing-portal', label: 'Marketing Desk' };
    }
    if (dept === 'graphics' || role.includes('graphic') || role.includes('designer')) {
      return { path: '/graphics', view: 'graphics-portal', label: 'Graphics Studio' };
    }
    return { path: '/sales', view: 'sales-portal', label: 'Staff Workspace' };
  },

  /**
   * Resolve workspace respecting an optional `?dept=` query ONLY if authorized; returns null if unauthorized
   */
  resolveRequestedWorkspace(deptQuery = '') {
    const requestedKey = normalizeDeptKey(deptQuery);
    if (requestedKey) {
      const user = this.getCurrentUser(requestedKey);
      if (!user || !userHasAccessToDept(user, requestedKey)) return null;
      if (requestedKey === 'sales') return { path: '/sales', view: 'sales-portal', label: 'Sales Desk' };
      if (requestedKey === 'marketing') return { path: '/marketing', view: 'marketing-portal', label: 'Marketing Desk' };
      if (requestedKey === 'graphics') return { path: '/graphics', view: 'graphics-portal', label: 'Graphics Studio' };
      if (requestedKey === 'superadmin') return { path: '/superadmin', view: 'superadmin-portal', label: 'Super Admin HQ' };
    }
    const user = this.getCurrentUser();
    if (!user) return null;
    return this.getDefaultWorkspace(user);
  },

  /**
   * Clear current tab + scoped department session (never kills Customer Portal cookie)
   */
  logout(scopeDept = '') {
    try {
      const activeUser = this.getCurrentUser(scopeDept);
      const deptKey = normalizeDeptKey(scopeDept) || getDeptKeyFromUrl() || normalizeDeptKey(activeUser?.department || activeUser?.role);
      fetch(`${API_BASE}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'staff' }),
      }).catch(() => {});

      sessionStorage.removeItem(TAB_USER_KEY);
      sessionStorage.removeItem(TAB_TOKEN_KEY);

      if (deptKey) {
        localStorage.removeItem(`${DEPT_SLOT_PREFIX}${deptKey}`);
      }
      // Only remove global fallback if it belongs to the same department being signed out
      const globalRaw = localStorage.getItem(STORAGE_KEY);
      if (globalRaw) {
        try {
          const parsed = JSON.parse(globalRaw);
          const globalDept = normalizeDeptKey(parsed?.department || parsed?.role);
          if (!deptKey || globalDept === deptKey) {
            localStorage.removeItem(STORAGE_KEY);
            localStorage.removeItem(TOKEN_KEY);
          }
        } catch {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(TOKEN_KEY);
        }
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('admafia_admin_session_changed'));
      }
    } catch (e) {}
  },

  /**
   * Check if current tab or department slot has authorized access to `targetDept`
   */
  hasAccessTo(targetDept) {
    const user = this.getCurrentUser(targetDept);
    return userHasAccessToDept(user, targetDept);
  },
};

export default adminAuthApi;
