export const DEFAULT_COUNTRY_PRICING = {
  id: 'ip_price_in',
  country_code: 'IN',
  country_name: 'India',
  currency_code: 'INR',
  currency_symbol: '₹',
  currency_position: 'before',
  decimal_precision: 0,
  daily_min_budget: 550,
  ten_day_pack_price: 4999,
  monthly_budget: 13999,
  min_wallet_topup: 550,
  tax_name: 'GST',
  tax_rate: 18,
  payment_gateway: 'razorpay',
  phone_code: '+91',
  flag_emoji: '',
  is_active: true,
  is_default: true,
  is_auto_detected: false,
  is_fallback: true,
  is_manual_override: false,
};

let currentCountry = typeof window !== 'undefined' && window.__ADMAFIA_COUNTRY__
  ? { ...window.__ADMAFIA_COUNTRY__, is_auto_detected: true, is_manual_override: false }
  : { ...DEFAULT_COUNTRY_PRICING };
let allAvailableCountries = [];
let listeners = new Set();
let isInitialized = false;
let initPromise = null;

/**
 * Format currency amount with symbol and position
 */
export function formatCurrency(amount, country = currentCountry) {
  const c = country;
  if (!c) return '';
  const num = Number(amount || 0);
  const decimals = c.decimal_precision !== undefined ? c.decimal_precision : (c.currency_code === 'INR' ? 0 : 2);
  const formattedNum = num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  if (c.currency_position === 'after') {
    return `${formattedNum} ${c.currency_symbol || c.currency_code}`;
  }
  return `${c.currency_symbol || ''}${formattedNum}`;
}

/**
 * Format daily starting rate from the server-provided pricing result.
 */
export function formatDailyRate(country = currentCountry) {
  const c = country || currentCountry;
  if (!c) return '₹550/Day';
  const symbol = c.currency_symbol || (c.currency_code === 'USD' ? '$' : '₹');
  const budget = c.daily_min_budget != null ? Number(c.daily_min_budget) : 550;
  return `${symbol}${budget.toLocaleString()}/Day`;
}

/**
 * Format daily starting budget from the server-provided pricing result.
 */
export function formatDailyBudget(country = currentCountry) {
  const c = country || currentCountry;
  if (!c) return '₹550';
  const symbol = c.currency_symbol || (c.currency_code === 'USD' ? '$' : '₹');
  const budget = c.daily_min_budget != null ? Number(c.daily_min_budget) : 550;
  return `${symbol}${budget.toLocaleString()}`;
}

/**
 * Format monthly advertising spend from the server-provided pricing result.
 */
export function formatMonthlySpend(country = currentCountry) {
  const c = country;
  if (!c) return '';
  return `${c.currency_symbol}${Number(c.monthly_budget || Number(c.daily_min_budget) * 30).toLocaleString()}`;
}

/**
 * Notify all subscribers of country change
 */
function notifyListeners() {
  listeners.forEach((listener) => {
    try {
      listener(typeof window !== 'undefined' && window.__ADMAFIA_IS_SERVER_RENDER__
        ? window.__ADMAFIA_COUNTRY__ || DEFAULT_COUNTRY_PRICING
        : (currentCountry || DEFAULT_COUNTRY_PRICING), allAvailableCountries);
    } catch (e) {
      console.error('[countryService] Listener error:', e);
    }
  });
}

export const countryService = {
  getCurrentCountry() {
    if (typeof window !== 'undefined' && window.__ADMAFIA_IS_SERVER_RENDER__) {
      return window.__ADMAFIA_COUNTRY__ || DEFAULT_COUNTRY_PRICING;
    }
    return currentCountry || DEFAULT_COUNTRY_PRICING;
  },

  getAllCountries() {
    return allAvailableCountries;
  },

  /**
   * Subscribe to country pricing updates
   */
  subscribe(listener) {
    listeners.add(listener);
    // Call immediately with current state
    listener(typeof window !== 'undefined' && window.__ADMAFIA_IS_SERVER_RENDER__
      ? window.__ADMAFIA_COUNTRY__ || DEFAULT_COUNTRY_PRICING
      : (currentCountry || DEFAULT_COUNTRY_PRICING), allAvailableCountries);
    return () => {
      listeners.delete(listener);
    };
  },

  /**
   * Initialize country detection from backend API
   */
  async init() {
    if (typeof window === 'undefined' || typeof document === 'undefined' || window.__ADMAFIA_IS_SERVER_RENDER__) {
      return currentCountry || DEFAULT_COUNTRY_PRICING;
    }
    if (initPromise) return initPromise;

    initPromise = (async () => {
      try {
        const res = await fetch('/api/public/country-detection', {
          headers: { 'Accept': 'application/json' },
          cache: 'no-store',
        });

        if (res.ok) {
          const data = await res.json();
          if (data && data.country) {
            if (Array.isArray(data.countries) && data.countries.length > 0) {
              allAvailableCountries = data.countries;
            }

            currentCountry = {
              ...data.country,
              is_auto_detected: data.isAutoDetected,
              is_fallback: data.isFallback,
              is_manual_override: false,
            };
            notifyListeners();
            isInitialized = true;
            return currentCountry;
          }
        }
      } catch (err) {
        console.warn('[countryService] Network error during country detection:', err.message);
      }

      if (!currentCountry) {
        currentCountry = { ...DEFAULT_COUNTRY_PRICING };
        notifyListeners();
      }
      isInitialized = true;
      return currentCountry;
    })();

    return initPromise;
  },

};

// Start background initialization immediately in real browsers only (skip Node SSR)
if (typeof window !== 'undefined' && typeof document !== 'undefined' && !window.__ADMAFIA_IS_SERVER_RENDER__) {
  countryService.init().catch(() => {});
}

export default countryService;

