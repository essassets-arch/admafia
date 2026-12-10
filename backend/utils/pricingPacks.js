/**
 * Single Source of Truth for Ad Mafia India (INR) Daily & Multi-Day Pack Pricing.
 *
 * - Daily Rate:       ₹550 / day (minimum wallet top-up & daily lead budget)
 * - 10-Day Pack:      ₹4,999 paid cash + ₹501 instant pack bonus = ₹5,500 spendable (exact 10 days @ ₹550/day)
 * - 1-Month (30d):    ₹13,999 paid cash + ₹2,501 instant pack bonus = ₹16,500 spendable (exact 30 days @ ₹550/day)
 *
 * Pack bonuses are stored in the non-withdrawable `promoBalance` bucket so:
 *  1) Daily pacing stays cleanly uniform at ₹550/day (zero fractional rupee dust).
 *  2) GST tax invoices match exact paid cash (₹4,999 / ₹13,999).
 *  3) Refund guards automatically prevent cashing out free pack-discount bonus credits.
 */

export const INDIA_DAILY_BUDGET = 550;
export const INDIA_MIN_TOPUP = 550;

export const INDIA_10DAY_PACK_PRICE = 4999;
export const INDIA_10DAY_PACK_DAYS = 10;
export const INDIA_10DAY_PACK_BONUS = 501; // 4999 + 501 = 5500 (10 * 550)

export const INDIA_MONTHLY_PACK_PRICE = 13999;
export const INDIA_MONTHLY_PACK_DAYS = 30;
export const INDIA_MONTHLY_PACK_BONUS = 2501; // 13999 + 2501 = 16500 (30 * 550)

export function resolveIndiaTopupPack(amount, currency = 'INR') {
  const amt = Math.round(Number(amount || 0));
  if (String(currency || 'INR').toUpperCase() !== 'INR') {
    return {
      isPack: false,
      days: Math.floor(amt / 10),
      bonusCredit: 0,
      packName: null,
      effectiveSpendable: amt,
    };
  }
  if (amt === INDIA_10DAY_PACK_PRICE) {
    return {
      isPack: true,
      days: INDIA_10DAY_PACK_DAYS,
      bonusCredit: INDIA_10DAY_PACK_BONUS,
      packName: '10-Day Value Pack (₹4,999)',
      effectiveSpendable: amt + INDIA_10DAY_PACK_BONUS,
    };
  }
  if (amt === INDIA_MONTHLY_PACK_PRICE) {
    return {
      isPack: true,
      days: INDIA_MONTHLY_PACK_DAYS,
      bonusCredit: INDIA_MONTHLY_PACK_BONUS,
      packName: '1-Month Growth Pack (₹13,999)',
      effectiveSpendable: amt + INDIA_MONTHLY_PACK_BONUS,
    };
  }
  return {
    isPack: false,
    days: Math.floor(amt / INDIA_DAILY_BUDGET),
    bonusCredit: 0,
    packName: null,
    effectiveSpendable: amt,
  };
}
