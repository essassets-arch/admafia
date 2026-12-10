/**
 * Single Source of Truth for Ad Mafia India (INR) Daily & Multi-Day Pack Pricing.
 * Mirrors backend/utils/pricingPacks.js:
 *  - Daily Rate:     ₹550 / day (minimum wallet top-up & daily lead budget)
 *  - 10-Day Pack:    ₹4,999 paid + ₹501 instant bonus = ₹5,500 spendable (exact 10 days)
 *  - 1-Month (30d):  ₹13,999 paid + ₹2,501 instant bonus = ₹16,500 spendable (exact 30 days)
 */

export const INDIA_DAILY_BUDGET = 550;
export const INDIA_MIN_TOPUP = 550;

export const INDIA_10DAY_PACK_PRICE = 4999;
export const INDIA_10DAY_PACK_DAYS = 10;
export const INDIA_10DAY_PACK_BONUS = 501;

export const INDIA_MONTHLY_PACK_PRICE = 13999;
export const INDIA_MONTHLY_PACK_DAYS = 30;
export const INDIA_MONTHLY_PACK_BONUS = 2501;

export const INDIA_TOPUP_PRESETS = [
  { days: 1, amount: 550, label: '1 Day', tag: 'Min', bonus: 0 },
  { days: 3, amount: 1650, label: '3 Days', tag: '', bonus: 0 },
  { days: 5, amount: 2750, label: '5 Days', tag: '', bonus: 0 },
  { days: 10, amount: 4999, label: '10 Days', tag: 'Save ₹501', bonus: 501, highlight: 'popular' },
  { days: 30, amount: 13999, label: '1 Month (30d)', tag: 'Save ₹2,501', bonus: 2501, highlight: 'best' },
];

export function computeFundedDaysForAmount(amount, dailyRate = INDIA_DAILY_BUDGET, currency = 'INR') {
  const amt = Math.round(Number(amount || 0));
  if (amt <= 0) return { days: 0, bonusCredit: 0, effectiveSpendable: 0, packLabel: '' };
  if (String(currency || 'INR').toUpperCase() === 'INR') {
    if (amt === INDIA_10DAY_PACK_PRICE) {
      return {
        days: INDIA_10DAY_PACK_DAYS,
        bonusCredit: INDIA_10DAY_PACK_BONUS,
        effectiveSpendable: amt + INDIA_10DAY_PACK_BONUS,
        packLabel: '10-Day Pack (+₹501 Bonus)',
      };
    }
    if (amt === INDIA_MONTHLY_PACK_PRICE) {
      return {
        days: INDIA_MONTHLY_PACK_DAYS,
        bonusCredit: INDIA_MONTHLY_PACK_BONUS,
        effectiveSpendable: amt + INDIA_MONTHLY_PACK_BONUS,
        packLabel: '1-Month Pack (+₹2,501 Bonus)',
      };
    }
  }
  const safeDaily = Math.max(1, Number(dailyRate || INDIA_DAILY_BUDGET));
  return {
    days: Math.floor(amt / safeDaily),
    bonusCredit: 0,
    effectiveSpendable: amt,
    packLabel: '',
  };
}
