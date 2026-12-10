import { createHash } from 'crypto';
import {
  PromoCampaign,
  PromoClaimLog,
  Customer,
  Wallet,
  WalletTransaction,
  SecurityEventLog,
} from '../models/index.js';

export const DEFAULT_PROMO_SLUG = 'LAUNCH200';

function sha256Hex(input) {
  return createHash('sha256').update(String(input || '')).digest('hex');
}

function maskPhone(digits) {
  const clean = String(digits || '').replace(/\D/g, '').slice(-10);
  if (clean.length === 10) return `+91 ${clean.slice(0, 2)}••••${clean.slice(-4)}`;
  return clean ? `•••${clean.slice(-4)}` : '•••';
}

/**
 * Returns spendable promotional credit balance (strictly 0 if expired).
 * Promo credit is ALWAYS isolated from cash `availableBalance` and NEVER refundable.
 */
export function getActivePromoBalance(wallet, now = new Date()) {
  if (!wallet) return 0;
  const raw = Number(wallet.promoBalance || 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  if (wallet.promoExpiresAt) {
    const exp = new Date(wallet.promoExpiresAt);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() <= now.getTime()) {
      return 0;
    }
  }
  return Math.round((raw + Number.EPSILON) * 100) / 100;
}

/**
 * Idempotently seeds the default LAUNCH200 offer campaign (200 users × ₹550 free credit).
 */
export async function ensureDefaultPromoCampaign() {
  const existing = await PromoCampaign.findById(DEFAULT_PROMO_SLUG).lean();
  if (existing) return existing;

  const now = new Date();
  const defaultExpiresAt = new Date(now.getTime() + 72 * 60 * 60 * 1000); // 72 hours default countdown
  try {
    const created = await PromoCampaign.create({
      _id: DEFAULT_PROMO_SLUG,
      slug: DEFAULT_PROMO_SLUG,
      name: 'Launch 200 — Free ₹550 Business Trial Pass',
      status: 'active',
      maxClaims: 200,
      claimedCount: 0,
      creditAmount: 550,
      currency: 'INR',
      validityDays: 7,
      headline: '₹550',
      subheadline: '1 Free Advance Lead Day',
      badgeText: 'Business Trial Pass',
      startsAt: now,
      expiresAt: defaultExpiresAt,
      showOnHomepage: true,
      showOnWhatsappClick: true,
      requireProfileBeforeSpend: true,
      countryAllowlist: ['IN'],
      maxClaimsPerIp24h: 2,
      abusesBlockedCount: 0,
      updatedBy: 'System Bootstrap',
    });
    return created.toObject();
  } catch (err) {
    if (err.code === 11000) {
      return PromoCampaign.findById(DEFAULT_PROMO_SLUG).lean();
    }
    throw err;
  }
}

/**
 * Public read-only live offer snapshot for Homepage + WhatsApp Modal scoreboard counter.
 */
export async function getPublicPromoOfferState(slug = DEFAULT_PROMO_SLUG) {
  let camp = await PromoCampaign.findById(slug).lean();
  if (!camp && slug === DEFAULT_PROMO_SLUG) {
    camp = await ensureDefaultPromoCampaign();
  }
  if (!camp) {
    return {
      active: false,
      slug,
      maxClaims: 200,
      claimedCount: 200,
      remainingSlots: 0,
      creditAmount: 550,
      currency: 'INR',
      validityDays: 7,
      showOnHomepage: false,
      showOnWhatsappClick: false,
      serverNow: new Date().toISOString(),
    };
  }

  const now = new Date();
  const maxClaims = Math.max(1, Number(camp.maxClaims || 200));
  const claimedCount = Math.max(0, Math.min(maxClaims, Number(camp.claimedCount || 0)));
  const remainingSlots = Math.max(0, maxClaims - claimedCount);
  const expiresAt = camp.expiresAt ? new Date(camp.expiresAt) : new Date(now.getTime() + 48 * 3600 * 1000);
  const isExpired = expiresAt.getTime() <= now.getTime();
  const isActive = camp.status === 'active' && remainingSlots > 0 && !isExpired;

  return {
    active: isActive,
    status: isExpired ? 'expired' : remainingSlots <= 0 ? 'exhausted' : camp.status,
    slug: camp.slug || camp._id,
    name: camp.name,
    maxClaims,
    claimedCount,
    remainingSlots,
    creditAmount: Number(camp.creditAmount || 550),
    currency: camp.currency || 'INR',
    validityDays: Number(camp.validityDays || 7),
    headline: camp.headline || `₹${Number(camp.creditAmount || 550)}`,
    subheadline: camp.subheadline || '1 Free Advance Lead Day',
    badgeText: camp.badgeText || 'Business Trial Pass',
    expiresAt: expiresAt.toISOString(),
    serverNow: now.toISOString(),
    showOnHomepage: Boolean(camp.showOnHomepage),
    showOnWhatsappClick: Boolean(camp.showOnWhatsappClick),
    requireProfileBeforeSpend: Boolean(camp.requireProfileBeforeSpend ?? true),
    countryAllowlist: Array.isArray(camp.countryAllowlist) && camp.countryAllowlist.length > 0
      ? camp.countryAllowlist
      : ['IN'],
    lastClaimedAt: camp.lastClaimedAt ? new Date(camp.lastClaimedAt).toISOString() : null,
  };
}

/**
 * Atomically claims 1 promotional slot (out of maxClaims, e.g. 200) and credits Wallet.promoBalance.
 * Enforces 4 anti-abuse shields:
 *  1. Country allowlist (India IN)
 *  2. Permanent phoneHash lock (survives account deletion)
 *  3. Device fingerprint uniqueness lock
 *  4. Per-IP 24h claim velocity cap
 *  5. Atomic MongoDB `$expr: { $lt: ['$claimedCount', '$maxClaims'] }` zero-overshoot guard
 */
export async function claimPromoCreditAtomic({
  slug = DEFAULT_PROMO_SLUG,
  customerId,
  phone,
  countryCode = 'IN',
  ipAddress = '',
  deviceFingerprint = '',
  source = 'whatsapp_click',
  session = null,
}) {
  const now = new Date();
  let camp = await PromoCampaign.findById(slug).session(session).lean();
  if (!camp && slug === DEFAULT_PROMO_SLUG) {
    camp = await ensureDefaultPromoCampaign();
  }
  if (!camp || camp.status !== 'active') {
    return { claimed: false, reason: 'OFFER_INACTIVE' };
  }
  if (camp.expiresAt && new Date(camp.expiresAt).getTime() <= now.getTime()) {
    return { claimed: false, reason: 'OFFER_EXPIRED' };
  }

  const cc = String(countryCode || 'IN').trim().toUpperCase();
  const allowlist = Array.isArray(camp.countryAllowlist) && camp.countryAllowlist.length > 0
    ? camp.countryAllowlist.map((c) => String(c).toUpperCase())
    : ['IN'];
  if (!allowlist.includes(cc)) {
    return { claimed: false, reason: 'COUNTRY_NOT_ELIGIBLE' };
  }

  const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
  if (!cleanPhone) {
    return { claimed: false, reason: 'INVALID_PHONE' };
  }
  const phoneHash = sha256Hex(`promo_phone:${slug}:${cleanPhone}`);
  const ipHash = ipAddress ? sha256Hex(`promo_ip:${slug}:${ipAddress}`) : '';
  const cleanFp = String(deviceFingerprint || '').trim().slice(0, 128);
  const fpHash = cleanFp && cleanFp.length >= 8 ? sha256Hex(`promo_fp:${slug}:${cleanFp}`) : '';

  // Shield 1: Permanent phoneHash duplicate check (even if customer deleted account & re-registered)
  const existingPhoneClaim = await PromoClaimLog.findOne({ campaignSlug: slug, phoneHash })
    .session(session)
    .lean();
  if (existingPhoneClaim) {
    await PromoCampaign.updateOne({ _id: slug }, { $inc: { abusesBlockedCount: 1 } }).catch(() => {});
    SecurityEventLog.create({
      category: 'PROMO_ABUSE_BLOCKED',
      ipAddress,
      path: '/api/auth/whatsapp-quick-claim',
      method: 'POST',
      actorId: customerId,
      detail: `Duplicate phone promo re-claim blocked (${maskPhone(cleanPhone)})`,
    }).catch(() => {});
    return { claimed: false, reason: 'ALREADY_CLAIMED_PHONE' };
  }

  // Shield 2: Device fingerprint reuse block
  if (fpHash) {
    const existingFpClaim = await PromoClaimLog.findOne({ campaignSlug: slug, deviceFingerprintHash: fpHash })
      .session(session)
      .lean();
    if (existingFpClaim) {
      await PromoCampaign.updateOne({ _id: slug }, { $inc: { abusesBlockedCount: 1 } }).catch(() => {});
      SecurityEventLog.create({
        category: 'PROMO_ABUSE_BLOCKED',
        ipAddress,
        path: '/api/auth/whatsapp-quick-claim',
        method: 'POST',
        actorId: customerId,
        detail: `Duplicate device fingerprint promo farming blocked (${maskPhone(cleanPhone)})`,
      }).catch(() => {});
      return { claimed: false, reason: 'DEVICE_ALREADY_CLAIMED' };
    }
  }

  // Shield 3: Per-IP 24h velocity cap (blocks multi-SIM farm from same Wi-Fi/office)
  const maxPerIp = Math.max(1, Number(camp.maxClaimsPerIp24h || 2));
  if (ipHash) {
    const since24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const recentIpClaims = await PromoClaimLog.countDocuments({
      campaignSlug: slug,
      ipHash,
      claimedAt: { $gte: since24h },
    }).session(session);
    if (recentIpClaims >= maxPerIp) {
      await PromoCampaign.updateOne({ _id: slug }, { $inc: { abusesBlockedCount: 1 } }).catch(() => {});
      SecurityEventLog.create({
        category: 'PROMO_ABUSE_BLOCKED',
        ipAddress,
        path: '/api/auth/whatsapp-quick-claim',
        method: 'POST',
        actorId: customerId,
        detail: `IP 24h promo velocity cap hit (${recentIpClaims}/${maxPerIp}) for ${maskPhone(cleanPhone)}`,
      }).catch(() => {});
      return { claimed: false, reason: 'IP_LIMIT_EXCEEDED' };
    }
  }

  // Shield 4: Atomic MongoDB slot reservation (`claimedCount < maxClaims`) — zero race-condition overshoot!
  const updatedCamp = await PromoCampaign.findOneAndUpdate(
    {
      _id: slug,
      status: 'active',
      expiresAt: { $gt: now },
      $expr: { $lt: ['$claimedCount', '$maxClaims'] },
    },
    {
      $inc: { claimedCount: 1 },
      $set: { lastClaimedAt: now },
    },
    { new: true, session }
  ).lean();

  if (!updatedCamp) {
    return { claimed: false, reason: 'OFFER_EXHAUSTED' };
  }

  const slotNumber = Number(updatedCamp.claimedCount);
  const maxClaims = Number(updatedCamp.maxClaims || 200);
  const remainingSlots = Math.max(0, maxClaims - slotNumber);

  if (slotNumber >= maxClaims) {
    await PromoCampaign.updateOne(
      { _id: slug },
      { $set: { status: 'exhausted' } },
      { session }
    );
  }

  const creditAmount = Number(updatedCamp.creditAmount || 550);
  const validityDays = Math.max(1, Number(updatedCamp.validityDays || 7));
  const promoExpiresAt = new Date(now.getTime() + validityDays * 24 * 60 * 60 * 1000);
  const claimId = `pclaim_${slug}_${slotNumber}_${Date.now()}`;
  const validSources = ['whatsapp_click', 'homepage', 'register', 'admin'];
  const cleanSource = validSources.includes(source) ? source : 'whatsapp_click';

  await PromoClaimLog.create(
    [
      {
        _id: claimId,
        campaignSlug: slug,
        slotNumber,
        customerId: String(customerId),
        phoneHash,
        phoneMasked: maskPhone(cleanPhone),
        ipHash,
        deviceFingerprintHash: fpHash,
        creditAmount,
        currency: updatedCamp.currency || 'INR',
        source: cleanSource,
        status: 'credited',
        claimedAt: now,
        expiresAt: promoExpiresAt,
      },
    ],
    { session }
  );

  // Credit strictly into isolated `promoBalance` bucket — NEVER `availableBalance` or `totalLifetimePaid`!
  const updatedWallet = await Wallet.findOneAndUpdate(
    { customerId: String(customerId) },
    {
      $inc: {
        promoBalance: creditAmount,
        promoTotalIssued: creditAmount,
      },
      $set: {
        promoExpiresAt,
        promoCode: slug,
        updatedAt: now,
      },
    },
    { new: true, session }
  ).lean();

  await Customer.updateOne(
    { _id: String(customerId) },
    {
      $set: {
        promoSource: cleanSource,
        promoSlotNumber: slotNumber,
      },
    },
    { session }
  );

  // Immutable ledger audit row — status `'Promo Credit ✓'` (distinct from `'Verified ✓'` cash deposits)
  await WalletTransaction.create(
    [
      {
        _id: `tx_promo_${slug}_${slotNumber}_${Date.now()}`,
        customerId: String(customerId),
        walletId: updatedWallet?._id || `wal_${cleanPhone}`,
        txType: 'Credit',
        amount: creditAmount,
        balanceAfter: Number(updatedWallet?.availableBalance || 0) + Number(updatedWallet?.promoBalance || creditAmount),
        referenceUtr: `PROMO-${slug}-SLOT${String(slotNumber).padStart(3, '0')}-${cleanPhone.slice(-4)}`,
        description: `Launch Offer Trial Pass (#${slotNumber}/${maxClaims}) — ₹${creditAmount} Promotional Lead Credit (Non-Refundable, Valid ${validityDays}d)`,
        paymentMethod: 'Promotional Launch Credit (Non-Refundable)',
        status: 'Promo Credit ✓',
        currency: updatedCamp.currency || 'INR',
        createdAt: now,
      },
    ],
    { session }
  );

  return {
    claimed: true,
    slug,
    slotNumber,
    maxClaims,
    remainingSlots,
    creditAmount,
    validityDays,
    promoExpiresAt: promoExpiresAt.toISOString(),
  };
}

/**
 * Super Admin real-time Launch Offer telemetry + ROI + recent claimants list.
 */
export async function getSuperAdminPromoTelemetry(slug = DEFAULT_PROMO_SLUG) {
  let camp = await PromoCampaign.findById(slug).lean();
  if (!camp && slug === DEFAULT_PROMO_SLUG) {
    camp = await ensureDefaultPromoCampaign();
  }
  const publicState = await getPublicPromoOfferState(slug);
  const claims = await PromoClaimLog.find({ campaignSlug: slug })
    .sort({ slotNumber: -1 })
    .limit(200)
    .lean();

  const custIds = claims.map((c) => c.customerId).filter(Boolean);
  const [customers, wallets] = custIds.length
    ? await Promise.all([
        Customer.find({ _id: { $in: custIds } })
          .select('_id companyName contactPerson phone city category profileStatus paymentStatus registeredAt marketingCode hasPassword')
          .lean(),
        Wallet.find({ customerId: { $in: custIds } })
          .select('customerId availableBalance promoBalance promoExpiresAt promoTotalUsed totalLifetimePaid bookedDates')
          .lean(),
      ])
    : [[], []];

  const custMap = new Map(customers.map((c) => [String(c._id), c]));
  const walMap = new Map(wallets.map((w) => [String(w.customerId), w]));

  let totalPromoIssued = 0;
  let totalPromoUsed = 0;
  let convertedToPaidCount = 0;
  let totalPaidCashRevenue = 0;
  let profileCompletedCount = 0;

  const enrichedClaims = claims.map((cl) => {
    const c = custMap.get(String(cl.customerId));
    const w = walMap.get(String(cl.customerId));
    const paidCash = Number(w?.totalLifetimePaid || 0);
    const promoUsed = Number(w?.promoTotalUsed || 0);
    const activePromo = getActivePromoBalance(w);
    const isPaid = paidCash > 0 || c?.paymentStatus === 'paid';
    const isProfileDone = c?.profileStatus === 'complete';

    totalPromoIssued += Number(cl.creditAmount || 0);
    totalPromoUsed += promoUsed;
    if (isPaid) {
      convertedToPaidCount += 1;
      totalPaidCashRevenue += paidCash;
    }
    if (isProfileDone) profileCompletedCount += 1;

    return {
      id: cl._id,
      slotNumber: cl.slotNumber,
      customerId: cl.customerId,
      companyName: c?.companyName || 'New Business',
      contactPerson: c?.contactPerson || '',
      phone: c?.phone || cl.phoneMasked,
      city: c?.city || '',
      category: c?.category || '',
      marketingCode: c?.marketingCode || '',
      profileStatus: c?.profileStatus || 'incomplete',
      hasPassword: Boolean(c?.hasPassword),
      source: cl.source,
      creditAmount: Number(cl.creditAmount || 0),
      promoRemaining: activePromo,
      promoUsed,
      cashWalletBalance: Number(w?.availableBalance || 0),
      totalPaidCash: paidCash,
      convertedToPaid: isPaid,
      bookedDaysCount: Array.isArray(w?.bookedDates) ? w.bookedDates.length : 0,
      claimedAt: cl.claimedAt,
      expiresAt: cl.expiresAt,
    };
  });

  const claimedTotal = claims.length;
  const estAdSpend50Pct = Math.round(totalPromoUsed * 0.5);
  const paidConversionRatePct = claimedTotal > 0 ? Math.round((convertedToPaidCount / claimedTotal) * 1000) / 10 : 0;

  return {
    campaign: {
      ...publicState,
      maxClaimsPerIp24h: Number(camp?.maxClaimsPerIp24h || 2),
      abusesBlockedCount: Number(camp?.abusesBlockedCount || 0),
      updatedBy: camp?.updatedBy || 'System',
      updatedAt: camp?.updatedAt || null,
    },
    metrics: {
      maxClaims: publicState.maxClaims,
      claimedCount: publicState.claimedCount,
      remainingSlots: publicState.remainingSlots,
      totalPromoIssued,
      totalPromoUsed,
      estAdSpend50Pct,
      profileCompletedCount,
      convertedToPaidCount,
      paidConversionRatePct,
      totalPaidCashRevenue,
      roiMultiple: estAdSpend50Pct > 0 ? Math.round((totalPaidCashRevenue / estAdSpend50Pct) * 10) / 10 : 0,
      abusesBlockedCount: Number(camp?.abusesBlockedCount || 0),
    },
    claims: enrichedClaims,
  };
}

/**
 * Super Admin live configuration update (Cap, Credit ₹, Countdown Timer, ON/OFF, Visibility).
 */
export async function updatePromoCampaignConfig(slug = DEFAULT_PROMO_SLUG, updates = {}, actorName = 'Super Admin') {
  let camp = await PromoCampaign.findById(slug).lean();
  if (!camp && slug === DEFAULT_PROMO_SLUG) {
    camp = await ensureDefaultPromoCampaign();
  }
  if (!camp) {
    const e = new Error(`Promo campaign "${slug}" not found.`);
    e.statusCode = 404;
    throw e;
  }

  const setFields = { updatedBy: String(actorName || 'Super Admin') };

  if (updates.status !== undefined) {
    const st = String(updates.status).toLowerCase().trim();
    if (!['active', 'paused', 'exhausted'].includes(st)) {
      const e = new Error('Status must be active, paused, or exhausted.');
      e.statusCode = 400;
      throw e;
    }
    setFields.status = st;
  }

  if (updates.maxClaims !== undefined) {
    const cap = Number.parseInt(String(updates.maxClaims), 10);
    if (!Number.isFinite(cap) || cap < 1 || cap > 100000) {
      const e = new Error('maxClaims must be between 1 and 100,000.');
      e.statusCode = 400;
      throw e;
    }
    setFields.maxClaims = cap;
    // Automatically reopen exhausted batch if Super Admin raises cap above claimedCount
    if (cap > Number(camp.claimedCount || 0) && camp.status === 'exhausted' && !setFields.status) {
      setFields.status = 'active';
    }
  }

  if (updates.creditAmount !== undefined) {
    const amt = Number(updates.creditAmount);
    if (!Number.isFinite(amt) || amt < 50 || amt > 50000) {
      const e = new Error('creditAmount must be between ₹50 and ₹50,000.');
      e.statusCode = 400;
      throw e;
    }
    setFields.creditAmount = Math.round(amt);
    if (updates.headline === undefined) {
      setFields.headline = `₹${Math.round(amt)}`;
    }
  }

  if (updates.validityDays !== undefined) {
    const days = Number.parseInt(String(updates.validityDays), 10);
    if (!Number.isFinite(days) || days < 1 || days > 90) {
      const e = new Error('validityDays must be between 1 and 90 days.');
      e.statusCode = 400;
      throw e;
    }
    setFields.validityDays = days;
  }

  if (updates.extendHours !== undefined && Number(updates.extendHours) > 0) {
    const hrs = Math.min(24 * 60, Math.max(1, Number(updates.extendHours)));
    const baseMs = Math.max(Date.now(), camp.expiresAt ? new Date(camp.expiresAt).getTime() : Date.now());
    setFields.expiresAt = new Date(baseMs + hrs * 60 * 60 * 1000);
  } else if (updates.resetHoursFromNow !== undefined && Number(updates.resetHoursFromNow) > 0) {
    const hrs = Math.min(24 * 60, Math.max(1, Number(updates.resetHoursFromNow)));
    setFields.expiresAt = new Date(Date.now() + hrs * 60 * 60 * 1000);
  } else if (updates.expiresAt !== undefined) {
    const dt = new Date(updates.expiresAt);
    if (Number.isNaN(dt.getTime())) {
      const e = new Error('Invalid expiresAt date/time.');
      e.statusCode = 400;
      throw e;
    }
    setFields.expiresAt = dt;
  }

  if (updates.headline !== undefined) setFields.headline = String(updates.headline).trim().slice(0, 60);
  if (updates.subheadline !== undefined) setFields.subheadline = String(updates.subheadline).trim().slice(0, 120);
  if (updates.badgeText !== undefined) setFields.badgeText = String(updates.badgeText).trim().slice(0, 60);
  if (updates.name !== undefined) setFields.name = String(updates.name).trim().slice(0, 120);
  if (updates.showOnHomepage !== undefined) setFields.showOnHomepage = Boolean(updates.showOnHomepage);
  if (updates.showOnWhatsappClick !== undefined) setFields.showOnWhatsappClick = Boolean(updates.showOnWhatsappClick);
  if (updates.requireProfileBeforeSpend !== undefined) {
    setFields.requireProfileBeforeSpend = Boolean(updates.requireProfileBeforeSpend);
  }
  if (updates.maxClaimsPerIp24h !== undefined) {
    const ipCap = Number.parseInt(String(updates.maxClaimsPerIp24h), 10);
    if (Number.isFinite(ipCap) && ipCap >= 1 && ipCap <= 50) {
      setFields.maxClaimsPerIp24h = ipCap;
    }
  }

  await PromoCampaign.updateOne({ _id: slug }, { $set: setFields });
  return getSuperAdminPromoTelemetry(slug);
}
