import express from 'express';
import { randomBytes } from 'crypto';
import { Customer, Wallet, PendingVerification } from '../models/index.js';
import { withMongoTransaction } from '../repositories/tx.js';
import { getCustomerViewRowById } from '../repositories/salesViewRepo.js';
import { resolveVisitorCountry, getPricingForCountryCode } from '../services/countryDetection.js';
import { normalizeWhatsAppPhone, consumeOtpVerificationToken } from '../services/whatsappOtpService.js';
import { allocateNextMarketingCode } from '../services/marketingCodeService.js';
import { recordOutboxEvent } from '../services/outboxWorker.js';
import {
  DEFAULT_PROMO_SLUG,
  getPublicPromoOfferState,
  claimPromoCreditAtomic,
  getSuperAdminPromoTelemetry,
  updatePromoCampaignConfig,
} from '../services/promoService.js';
import { hashPassword } from '../utils/passwordCrypto.js';
import { evaluateCustomerProfileCompletion } from '../utils/profileCompletion.js';
import { issueCustomerSession } from '../middleware/authMiddleware.js';
import { createRateLimiter, getClientIp } from '../middleware/securityMiddleware.js';
import { logSuperAdminAudit } from './superadmin.js';

export const promoOfferRouter = express.Router();
export const superadminPromoRouter = express.Router();

const quickClaimLimiter = createRateLimiter({ name: 'promo_quick_claim', maxRequests: 20, windowSeconds: 600 });

/**
 * GET /api/public/launch-offer
 * Live server-authoritative remaining spots out of 200 + countdown clock for Homepage & WhatsApp Modal.
 */
promoOfferRouter.get('/public/launch-offer', async (req, res) => {
  try {
    const slug = String(req.query?.slug || DEFAULT_PROMO_SLUG).trim().toUpperCase() || DEFAULT_PROMO_SLUG;
    const offer = await getPublicPromoOfferState(slug);
    res.set({
      'Cache-Control': 'private, no-store, no-cache, must-revalidate',
      'CDN-Cache-Control': 'no-store',
    });
    return res.json({ ok: true, offer });
  } catch (err) {
    console.error('[GET /api/public/launch-offer]', err);
    return res.status(500).json({ ok: false, error: 'Failed to load launch offer state.' });
  }
});

/**
 * POST /api/auth/whatsapp-quick-claim
 * Passwordless 1-step WhatsApp OTP onboarding & atomic Launch 200 (₹300 free credit) claim.
 * - Existing account -> instant passwordless login via WhatsApp OTP!
 * - New business account -> password optional/skipped (`hasPassword: false`), creates workspace,
 *   allocates #AMM code, atomically claims 1 of 200 spots, credits ₹300 into `Wallet.promoBalance`!
 */
promoOfferRouter.post('/auth/whatsapp-quick-claim', quickClaimLimiter, async (req, res) => {
  try {
    const {
      phone,
      mobile,
      countryCode: reqCountryCode,
      otpVerificationToken,
      purpose = 'quick_claim',
      companyName = '',
      contactPerson = '',
      deviceFingerprint = '',
      source = 'whatsapp_click',
      slug = DEFAULT_PROMO_SLUG,
    } = req.body || {};

    const visitorPricing = await resolveVisitorCountry(req).catch(() => ({
      detectedCode: 'IN',
      country: getPricingForCountryCode('IN'),
    }));
    const effectiveCountry = String(reqCountryCode || visitorPricing.detectedCode || 'IN').trim().toUpperCase();
    const norm = normalizeWhatsAppPhone(phone || mobile, effectiveCountry);
    if (!norm.valid) {
      return res.status(400).json({ ok: false, error: norm.error });
    }

    const allowedConsumePurposes = ['quick_claim', 'register', 'login'];
    const targetPurpose = allowedConsumePurposes.includes(purpose) ? purpose : 'quick_claim';
    const consumed = await consumeOtpVerificationToken({
      token: otpVerificationToken,
      cleanPhone: norm.cleanPhone,
      purpose: targetPurpose,
    });
    if (!consumed.valid) {
      return res.status(403).json({
        ok: false,
        code: 'WHATSAPP_OTP_REQUIRED',
        error: consumed.error,
      });
    }

    // Check if account already exists for this verified WhatsApp number -> Instant Passwordless Login!
    const existingCust = await Customer.findOne({ phone: norm.cleanPhone }).lean();
    if (existingCust) {
      if (existingCust.status === 'suspended') {
        return res.status(403).json({
          ok: false,
          error: 'This business account is currently suspended. Please contact support.',
        });
      }
      if (!existingCust.phoneVerified) {
        await Customer.updateOne(
          { _id: existingCust._id },
          { $set: { phoneVerified: true, phoneVerifiedAt: new Date() } }
        );
      }
      const viewRow = await getCustomerViewRowById(existingCust._id);
      const customerPayload = formatQuickCustomer(existingCust, viewRow);
      const token = issueCustomerSession(res, customerPayload);
      const latestOffer = await getPublicPromoOfferState(slug);
      return res.status(200).json({
        ok: true,
        isNewUser: false,
        token,
        customer: customerPayload,
        promo: {
          claimed: false,
          reason: 'EXISTING_ACCOUNT_SIGNED_IN',
          remainingSlots: latestOffer.remainingSlots,
          maxClaims: latestOffer.maxClaims,
        },
        offer: latestOffer,
      });
    }

    // Brand-new business account (Passwordless — password optional/skipped!)
    // Security: NEVER trust raw client-supplied req.body.countryCode to select billing currency/pricing!
    // Only allow India INR pricing if the user cryptographically verified an actual +91 Indian WhatsApp SIM
    // OR authoritative server-side GeoIP confirmed India; otherwise bind strictly to server-side GeoIP.
    const ipAddress = getClientIp(req);
    const verifiedE164 = String(consumed.record?.e164Phone || norm.e164Digits || '').replace(/\D/g, '');
    const isVerifiedIndianSim = /^91[6-9]\d{9}$/.test(verifiedE164);
    const billingCountryCode = isVerifiedIndianSim
      ? 'IN'
      : String(visitorPricing.detectedCode || 'US').trim().toUpperCase();
    const pricing = getPricingForCountryCode(billingCountryCode) || getPricingForCountryCode('US') || getPricingForCountryCode('IN');
    const dailyBudget = Number(pricing.daily_min_budget || 550);
    const registeredCurrency = pricing.currency_code || 'INR';
    const registeredCountryName = pricing.country_name || 'India';

    const cleanPhone = norm.cleanPhone;
    const suffix = randomBytes(2).toString('hex');
    const autoUsername = `biz_${cleanPhone.slice(-4)}_${suffix}`;
    const displayCompany = String(companyName || '').trim() || `Business ${cleanPhone.slice(-4)}`;
    const displayContact = String(contactPerson || '').trim() || displayCompany;
    const custId = `cust_reg_${cleanPhone}`;
    const walId = `wal_${cleanPhone}`;
    const pvId = `pv_${cleanPhone}`;
    // Unguessable random locked password hash (user signs in via WhatsApp OTP, or sets a password later)
    const lockedRandomHash = await hashPassword(`WA_OTP_${randomBytes(24).toString('hex')}`);
    const now = new Date();

    const evalProf = evaluateCustomerProfileCompletion({
      phone: cleanPhone,
      contactPerson: displayContact,
      companyName: displayCompany,
      email: '',
      category: '',
      city: '',
      state: '',
    });

    const txOut = await withMongoTransaction(async (session) => {
      const assignedAmmCode = await allocateNextMarketingCode(session);

      await Customer.create(
        [
          {
            _id: custId,
            username: autoUsername,
            phone: cleanPhone,
            email: '',
            passwordHash: lockedRandomHash,
            hasPassword: false,
            tokenVersion: 1,
            companyName: displayCompany,
            category: '',
            contactPerson: displayContact,
            city: '',
            state: '',
            country: registeredCountryName,
            countryCode: billingCountryCode,
            currency: registeredCurrency,
            status: 'active',
            profileStatus: evalProf.profileStatus,
            paymentStatus: 'pending',
            kycPercent: evalProf.kycPercent,
            verified: false,
            phoneVerified: true,
            phoneVerifiedAt: now,
            marketingCode: assignedAmmCode,
            registeredFrom: source === 'homepage' ? 'homepage_launch_offer' : 'whatsapp_launch_offer',
            completedAt: null,
          },
        ],
        { session }
      );

      await Wallet.updateOne(
        { customerId: custId },
        {
          $setOnInsert: {
            _id: walId,
            availableBalance: 0,
            promoBalance: 0,
            promoExpiresAt: null,
            promoCode: null,
            promoTotalIssued: 0,
            promoTotalUsed: 0,
            totalLifetimePaid: 0,
            totalAdSpent: 0,
            adCampaignActive: false,
            dailyAdSpend: dailyBudget,
            currency: registeredCurrency,
            activeDays: [],
            schedulePreset: 'custom',
            bookedDates: [],
            marketingCode: assignedAmmCode,
            lastDeductedAt: null,
            createdAt: now,
          },
          $set: { updatedAt: now },
        },
        { upsert: true, session, timestamps: false }
      );

      await PendingVerification.updateOne(
        { customerId: custId },
        {
          $set: {
            profileStatus: evalProf.profileStatus,
            queueType: 'Profile Incomplete',
          },
          $setOnInsert: {
            _id: pvId,
            companyName: displayCompany,
            contactPerson: displayContact,
            phone: cleanPhone,
            amount: 0,
            paymentStatus: 'pending',
            packageTier: 'Launch 200 Trial Pass',
            dailyRate: dailyBudget,
            utrNumber: 'Launch Promo Pass',
            submittedAt: now,
            verifiedAt: null,
          },
        },
        { upsert: true, session }
      );

      const promoResult = await claimPromoCreditAtomic({
        slug,
        customerId: custId,
        phone: cleanPhone,
        countryCode: billingCountryCode,
        ipAddress,
        deviceFingerprint,
        source,
        session,
      });

      await recordOutboxEvent(session, {
        aggregateType: 'customer',
        aggregateId: custId,
        eventType: 'NEW_CUSTOMER_REGISTERED',
        payload: {
          customerId: custId,
          companyName: displayCompany,
          contactPerson: displayContact,
          phone: cleanPhone,
          username: autoUsername,
          promoClaimed: Boolean(promoResult?.claimed),
          promoSlotNumber: promoResult?.slotNumber || null,
        },
      });

      return { custId, promoResult };
    });

    const freshCust = await Customer.findById(txOut.custId).lean();
    const viewRow = await getCustomerViewRowById(txOut.custId);
    const customerPayload = formatQuickCustomer(freshCust, viewRow);
    const token = issueCustomerSession(res, customerPayload);
    const latestOffer = await getPublicPromoOfferState(slug);

    return res.status(201).json({
      ok: true,
      isNewUser: true,
      token,
      customer: customerPayload,
      promo: txOut.promoResult,
      offer: latestOffer,
    });
  } catch (err) {
    console.error('[POST /api/auth/whatsapp-quick-claim]', err);
    if (err.code === 11000) {
      return res.status(409).json({
        ok: false,
        error: 'An account with this WhatsApp number was just created. Please sign in with WhatsApp OTP.',
      });
    }
    return res.status(err.statusCode || 500).json({
      ok: false,
      error: err.message || 'Could not complete quick WhatsApp verification.',
    });
  }
});

function formatQuickCustomer(cust, viewRow) {
  const evalProf = evaluateCustomerProfileCompletion(viewRow || cust);
  const balance = Number(viewRow?.balance ?? 0);
  const promoBalance = Number(viewRow?.promo_balance ?? 0);
  const dailyPacing = Number(viewRow?.daily_pacing ?? 550);
  const currency = viewRow?.currency || cust.currency || 'INR';
  return {
    id: cust._id,
    username: cust.username,
    name: cust.companyName,
    companyName: cust.companyName,
    contact: cust.contactPerson,
    contactPerson: cust.contactPerson,
    phone: cust.phone,
    email: cust.email || '',
    category: evalProf.sanitized.category,
    city: evalProf.sanitized.city,
    state: evalProf.sanitized.state,
    country: cust.country || 'India',
    countryCode: cust.countryCode || 'IN',
    currency,
    currencySymbol: currency === 'USD' ? '$' : '₹',
    status: cust.status || 'active',
    profileStatus: evalProf.profileStatus,
    paymentStatus: cust.paymentStatus || 'pending',
    kycPercent: evalProf.kycPercent,
    missingProfileFields: evalProf.missingFields,
    verified: evalProf.isComplete,
    phoneVerified: true,
    hasPassword: cust.hasPassword !== false,
    promoSlotNumber: cust.promoSlotNumber || null,
    balance,
    walletBalance: balance,
    promoBalance,
    promoExpiresAt: viewRow?.promo_expires_at || null,
    promoCode: viewRow?.promo_code || null,
    spendableBalance: balance + promoBalance,
    dailyPacing,
    dailyAdSpend: dailyPacing,
    marketingCode: cust.marketingCode || viewRow?.marketing_code || null,
    tokenVersion: Number(cust.tokenVersion || 1),
  };
}

// =============================================================================
// SUPER ADMIN LAUNCH OFFER MANAGEMENT (/api/superadmin/launch-offer)
// =============================================================================

superadminPromoRouter.get('/', async (req, res) => {
  try {
    const slug = String(req.query?.slug || DEFAULT_PROMO_SLUG).trim().toUpperCase() || DEFAULT_PROMO_SLUG;
    const data = await getSuperAdminPromoTelemetry(slug);
    return res.json({ ok: true, ...data });
  } catch (err) {
    console.error('[GET /api/superadmin/launch-offer]', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

superadminPromoRouter.patch('/', async (req, res) => {
  try {
    const slug = String(req.body?.slug || DEFAULT_PROMO_SLUG).trim().toUpperCase() || DEFAULT_PROMO_SLUG;
    // SEC-13: Always derive actor exclusively from verified JWT req.auth!
    const actorName = req.auth?.username || req.auth?.email || 'Super Admin';
    const actorId = req.auth?.sub || 'superadmin';
    const data = await updatePromoCampaignConfig(slug, req.body || {}, actorName);

    await logSuperAdminAudit({
      actorId,
      actorName,
      actorRole: req.auth?.role || 'Super Admin',
      actionType: 'PROMO_CAMPAIGN_UPDATED',
      targetType: 'promo_campaign',
      targetId: slug,
      reason: String(req.body?.reason || 'Updated Launch Offer settings'),
      details: {
        status: data.campaign.status,
        maxClaims: data.campaign.maxClaims,
        creditAmount: data.campaign.creditAmount,
        expiresAt: data.campaign.expiresAt,
        showOnHomepage: data.campaign.showOnHomepage,
        showOnWhatsappClick: data.campaign.showOnWhatsappClick,
      },
      ipAddress: getClientIp(req),
    }).catch(() => {});

    return res.json({ ok: true, ...data });
  } catch (err) {
    console.error('[PATCH /api/superadmin/launch-offer]', err);
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

export default promoOfferRouter;
