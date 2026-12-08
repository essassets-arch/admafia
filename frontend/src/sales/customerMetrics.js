/**
 * Single authoritative accuracy helper for Sales Customers, Active/Approved Members,
 * Wallets & Balances, Dashboard Overview, and Workspace Sub-Tab Badges.
 *
 * Guarantees 100% mathematical parity across:
 *   - /sales#dashboard
 *   - /sales#customers  (All Clients)
 *   - /sales#approved   (Active / Approved Members)
 *   - /sales#wallets    (Wallets & Balances)
 *   - Sidebar & Workspace Sub-Tab Badges
 */

export function getIstTodayIso() {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function formatCustomerMoney(amount, currency = 'INR') {
  const code = String(currency || 'INR').toUpperCase();
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return code === 'INR' ? '₹0' : `${code} 0`;
  if (code === 'USD') {
    return `$${num.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  }
  if (code === 'AED') {
    return `AED ${num.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  }
  if (code === 'GBP') {
    return `£${num.toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;
  }
  if (code === 'SAR') {
    return `SAR ${num.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

/**
 * Exhaustive, mutually exclusive wallet health classification for a customer:
 *   - 'healthy'  : runwayDays >= 5
 *   - 'low'      : funded today (isDeductedToday OR spendable >= dailyPacing) with runwayDays < 5
 *   - 'unfunded' : NOT deducted today AND spendable < dailyPacing (needs top-up to run)
 *
 * Invariant: healthy + low + unfunded === totalCustomers (zero gaps, zero overlap).
 */
export function getCustomerWalletState(c) {
  const currency = String(c?.currency || 'INR').toUpperCase();
  const cashBalance = Math.max(0, Number(c?.balance ?? c?.walletBalance ?? c?.wallet_balance ?? 0));
  const promoBalance = Math.max(0, Number(c?.promoBalance ?? c?.promo_balance ?? 0));
  const rawSpendable = c?.spendableBalance ?? c?.spendable_balance;
  const spendableBalance =
    rawSpendable !== undefined && rawSpendable !== null && Number.isFinite(Number(rawSpendable))
      ? Math.max(0, Number(rawSpendable))
      : cashBalance + promoBalance;
  const dailyPacing = Math.max(
    1,
    Number(c?.dailyPacing || c?.dailyAdSpend || c?.daily_pacing || (currency === 'INR' ? 300 : 10))
  );
  const amountPaid = Math.max(
    0,
    Number(c?.amountPaid ?? c?.totalLifetimePaid ?? c?.amount_paid ?? 0)
  );
  const totalAdSpent = Math.max(0, Number(c?.totalAdSpent ?? c?.total_ad_spent ?? 0));
  const todayIso = getIstTodayIso();
  const bookedDates = Array.isArray(c?.bookedDates) ? c.bookedDates : [];
  const isDeductedToday = Boolean(c?.isDeductedToday) || bookedDates.includes(todayIso);

  const runwayDays = Math.floor(spendableBalance / dailyPacing);
  const needsRecharge = !isDeductedToday && spendableBalance < dailyPacing;
  const isFundedToday = isDeductedToday || spendableBalance >= dailyPacing;

  let walletTier = 'unfunded';
  if (runwayDays >= 5) {
    walletTier = 'healthy';
  } else if (!needsRecharge) {
    walletTier = 'low';
  }

  return {
    currency,
    cashBalance,
    promoBalance,
    spendableBalance,
    dailyPacing,
    amountPaid,
    totalAdSpent,
    isDeductedToday,
    runwayDays,
    needsRecharge,
    isFundedToday,
    walletTier,
  };
}

/** True when the client has completed real cash payment / wallet funding. */
export function isCustomerPaid(c) {
  if (!c) return false;
  const w = getCustomerWalletState(c);
  const statusStr = String(c.paymentStatus || c.payment_status || '').toLowerCase();
  return statusStr === 'paid' || w.amountPaid > 0 || w.cashBalance > 0;
}

/** True when all 7 required Business Profile fields are completed (100% KYC). */
export function isCustomerProfileComplete(c) {
  if (!c) return false;
  const pStatus = String(c.profileStatus || c.profile_status || '').toLowerCase();
  const kyc = Number(c.kycPercent ?? c.kyc_percent ?? 0);
  return pStatus === 'complete' || kyc >= 100;
}

/**
 * True when an account is an Active / Approved Member:
 *   1. Account status is active (not suspended)
 *   2. Gate 1 (Payment / Funding): real cash payment OR active spendable funding (e.g. promo/paid today)
 *   3. Gate 2 (Business Profile): 100% complete
 *
 * NOTE: Never allows `c.verified === true` alone to bypass Gate 1 Payment.
 */
export function isCustomerApprovedMember(c) {
  if (!c) return false;
  if (String(c.status || 'active').toLowerCase() !== 'active') return false;
  const w = getCustomerWalletState(c);
  const gate1Passed = isCustomerPaid(c) || w.isFundedToday;
  const gate2Passed = isCustomerProfileComplete(c);
  return gate1Passed && gate2Passed;
}

/** Exact 7 checkpoints matching backend `evaluateCustomerProfileCompletion`. */
export function getCustomerProfileCheckpoints(c) {
  const missingSet = new Set(
    Array.isArray(c?.missingProfileFields)
      ? c.missingProfileFields.map((f) => String(f).toLowerCase())
      : []
  );
  const hasMissingList = Array.isArray(c?.missingProfileFields);
  const cleanPhone = String(c?.phone || '').replace(/\D/g, '');
  const company = String(c?.companyName || c?.name || '').trim();
  const contact = String(c?.contactPerson || c?.contact || '').trim();
  const email = String(c?.email || '').trim();
  const category = String(c?.category || '').trim();
  const city = String(c?.city || '').trim();
  const state = String(c?.state || '').trim();

  const checkOk = (missingLabel, fallbackOk) =>
    hasMissingList ? !missingSet.has(missingLabel.toLowerCase()) : fallbackOk;

  return [
    {
      key: 'phone',
      label: 'Verified WhatsApp Mobile',
      value: cleanPhone ? `+91 ${cleanPhone.slice(-10)}` : 'Missing',
      ok: checkOk('Verified WhatsApp Mobile', cleanPhone.length >= 7),
    },
    {
      key: 'contactPerson',
      label: 'Contact Person Name',
      value: contact || 'Pending',
      ok: checkOk('Contact Person Name', Boolean(contact)),
    },
    {
      key: 'companyName',
      label: 'Business / Company Name',
      value: company || 'Pending',
      ok: checkOk('Business / Company Name', Boolean(company)),
    },
    {
      key: 'email',
      label: 'Business Email',
      value: email || 'Pending',
      ok: checkOk('Business Email', Boolean(email && email.includes('@'))),
    },
    {
      key: 'category',
      label: 'Business Category',
      value: category || 'Pending',
      ok: checkOk('Business Category', Boolean(category && category.toLowerCase() !== 'unassigned')),
    },
    {
      key: 'city',
      label: 'Operating City',
      value: city || 'Pending',
      ok: checkOk('Operating City', Boolean(city && city.toLowerCase() !== 'india')),
    },
    {
      key: 'state',
      label: 'State / Province',
      value: state || 'Pending',
      ok: checkOk('State / Province', Boolean(state)),
    },
  ];
}
