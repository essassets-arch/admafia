import express from 'express';
import { createHmac, timingSafeEqual } from 'crypto';
import { Customer, OtpDeliveryLog, SecurityEventLog } from '../models/index.js';
import { resolveVisitorCountry } from '../services/countryDetection.js';
import {
  normalizeWhatsAppPhone,
  issueOtpChallenge,
  verifyOtpCode,
  consumeOtpVerificationToken,
} from '../services/whatsappOtpService.js';
import { hashPassword } from '../utils/passwordCrypto.js';
import { ciExact, getCustomerViewRowById } from '../repositories/salesViewRepo.js';
import { getClientIp, createRateLimiter } from '../middleware/securityMiddleware.js';
import { issueCustomerSession, invalidateAuthTokenCache } from '../middleware/authMiddleware.js';
import { evaluateCustomerProfileCompletion } from '../utils/profileCompletion.js';

export const otpAuthRouter = express.Router();

// SEC-11: Dedicated per-route IP rate limiters preventing enumeration & OTP credit abuse
const checkUsernameLimiter = createRateLimiter({ name: 'auth_check_user', maxRequests: 40, windowSeconds: 60 });
const otpSendRouteLimiter = createRateLimiter({ name: 'auth_otp_send_ip', maxRequests: 15, windowSeconds: 900 });
const otpVerifyRouteLimiter = createRateLimiter({ name: 'auth_otp_verify_ip', maxRequests: 25, windowSeconds: 300 });
const otpLoginRouteLimiter = createRateLimiter({ name: 'auth_otp_login_ip', maxRequests: 20, windowSeconds: 300 });
const pwdResetRouteLimiter = createRateLimiter({ name: 'auth_pwd_reset_ip', maxRequests: 10, windowSeconds: 900 });

/**
 * GET /api/auth/check-username?username=...
 * Real-time availability check for Step 2 of registration (rate-limited, zero PII).
 */
otpAuthRouter.get('/auth/check-username', checkUsernameLimiter, async (req, res) => {
  try {
    const cleanUser = String(req.query?.username || '')
      .trim()
      .replace(/^@/, '');
    if (cleanUser.length < 3 || cleanUser.length > 32 || !/^[a-zA-Z0-9_.-]+$/.test(cleanUser)) {
      return res.json({
        ok: true,
        available: false,
        reason: 'Username must be 3–32 characters (letters, numbers, underscores, dots, or hyphens).',
      });
    }
    const exists = await Customer.exists({ username: ciExact(cleanUser) });
    return res.json({
      ok: true,
      available: !exists,
      reason: exists ? `Username "@${cleanUser}" is already taken.` : null,
    });
  } catch {
    return res.status(500).json({ ok: false, available: false });
  }
});

/**
 * POST /api/auth/otp/send
 * Dispatches 6-digit Meta WhatsApp Cloud API (`v26.0`) OTP for:
 * - `register`: Pre-checks phone & username uniqueness BEFORE spending Meta WhatsApp credits.
 * - `quick_claim`: Unified passwordless WhatsApp Offer Claim & Instant Sign-In (works for both new & existing phones!).
 * - `login`: Passwordless WhatsApp OTP Sign-In for existing accounts.
 * - `password_reset`: Verifies account exists before sending OTP.
 * - `verify_phone`: Verifies unverified existing customer's WhatsApp number on first login.
 */
otpAuthRouter.post('/auth/otp/send', otpSendRouteLimiter, async (req, res) => {
  try {
    const {
      phone,
      mobile,
      username,
      countryCode: reqCountryCode,
      dialCode = '',
      purpose = 'register',
    } = req.body || {};

    const allowedPurposes = ['register', 'login', 'quick_claim', 'password_reset', 'verify_phone'];
    const cleanPurpose = allowedPurposes.includes(purpose) ? purpose : 'register';

    let effectiveCountry = String(reqCountryCode || '').trim().toUpperCase();
    if (!effectiveCountry) {
      const detection = await resolveVisitorCountry(req).catch(() => ({ detectedCode: 'IN' }));
      effectiveCountry = detection?.detectedCode || 'IN';
    }

    const norm = normalizeWhatsAppPhone(phone || mobile, effectiveCountry, dialCode);
    if (!norm.valid) {
      return res.status(400).json({ ok: false, error: norm.error });
    }

    let accountExists = false;

    if (cleanPurpose === 'register') {
      const existingPhone = await Customer.exists({ phone: norm.cleanPhone });
      if (existingPhone) {
        return res.status(409).json({
          ok: false,
          code: 'PHONE_ALREADY_EXISTS',
          error: 'An account with this WhatsApp number already exists. Please sign in with WhatsApp OTP instead.',
        });
      }

      const cleanUser = String(username || '').trim().replace(/^@/, '');
      if (cleanUser) {
        const existingUsername = await Customer.exists({ username: ciExact(cleanUser) });
        if (existingUsername) {
          return res.status(409).json({
            ok: false,
            code: 'USERNAME_TAKEN',
            error: `The username "${cleanUser}" is already taken. Please choose a different username.`,
          });
        }
      }
    } else if (cleanPurpose === 'quick_claim') {
      const existingCust = await Customer.findOne({ phone: norm.cleanPhone }).select('_id status').lean();
      if (existingCust) {
        accountExists = true;
        if (existingCust.status === 'suspended') {
          return res.status(403).json({
            ok: false,
            error: 'This workspace is currently suspended. Please contact support.',
          });
        }
      }
    } else if (cleanPurpose === 'login' || cleanPurpose === 'password_reset' || cleanPurpose === 'verify_phone') {
      const existingCust = await Customer.findOne({ phone: norm.cleanPhone }).select('_id status').lean();
      if (!existingCust) {
        return res.status(404).json({
          ok: false,
          error: 'No registered business account found with this WhatsApp number.',
        });
      }
      accountExists = true;
      if (existingCust.status === 'suspended') {
        return res.status(403).json({
          ok: false,
          error: 'This workspace is currently suspended. Please contact support.',
        });
      }
    }

    const ipAddress = getClientIp(req);
    const result = await issueOtpChallenge({
      rawPhone: norm.cleanPhone,
      countryCode: norm.countryCode,
      dialCode,
      purpose: cleanPurpose,
      ipAddress,
    });

    return res.json({
      ok: true,
      message: `Verification code sent via WhatsApp to ${result.maskedPhone}`,
      maskedPhone: result.maskedPhone,
      countryCode: result.countryCode,
      expiresInSeconds: result.expiresInSeconds,
      resendCooldownSeconds: result.resendCooldownSeconds,
      mode: result.mode,
      accountExists,
    });
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({
      ok: false,
      error: err.message || 'Failed to send WhatsApp verification code.',
      retryAfterSeconds: err.retryAfterSeconds || undefined,
    });
  }
});

/**
 * POST /api/auth/otp/verify
 * Verifies the 6-digit WhatsApp OTP and returns a single-use `otpVerificationToken`.
 */
otpAuthRouter.post('/auth/otp/verify', otpVerifyRouteLimiter, async (req, res) => {
  try {
    const { phone, mobile, otp, code, countryCode: reqCountryCode, purpose = 'register' } = req.body || {};
    let effectiveCountry = String(reqCountryCode || '').trim().toUpperCase();
    if (!effectiveCountry) {
      const detection = await resolveVisitorCountry(req).catch(() => ({ detectedCode: 'IN' }));
      effectiveCountry = detection?.detectedCode || 'IN';
    }

    const ipAddress = getClientIp(req);
    const verified = await verifyOtpCode({
      rawPhone: phone || mobile,
      countryCode: effectiveCountry,
      purpose,
      otpCode: otp || code,
      ipAddress,
    });

    return res.json({
      ok: true,
      verified: true,
      otpVerificationToken: verified.otpVerificationToken,
      expiresInSeconds: verified.expiresInSeconds,
    });
  } catch (err) {
    const status = err.statusCode || 400;
    return res.status(status).json({
      ok: false,
      error: err.message || 'Verification failed.',
    });
  }
});

/**
 * POST /api/auth/otp/login
 * Passwordless WhatsApp OTP Sign-In for any registered customer (zero password required!).
 */
otpAuthRouter.post('/auth/otp/login', otpLoginRouteLimiter, async (req, res) => {
  try {
    const { phone, mobile, countryCode = 'IN', otpVerificationToken } = req.body || {};
    const norm = normalizeWhatsAppPhone(phone || mobile, countryCode);
    if (!norm.valid) {
      return res.status(400).json({ ok: false, error: norm.error });
    }

    const consumed = await consumeOtpVerificationToken({
      token: otpVerificationToken,
      cleanPhone: norm.cleanPhone,
      purpose: 'login',
    });
    if (!consumed.valid) {
      return res.status(401).json({ ok: false, error: consumed.error });
    }

    const cust = await Customer.findOne({ phone: norm.cleanPhone }).lean();
    if (!cust) {
      return res.status(404).json({ ok: false, error: 'Account not found for this WhatsApp number.' });
    }
    if (cust.status === 'suspended') {
      return res.status(403).json({
        ok: false,
        error: 'This business account has been suspended. Please contact support.',
      });
    }

    if (!cust.phoneVerified) {
      await Customer.updateOne(
        { _id: cust._id },
        { $set: { phoneVerified: true, phoneVerifiedAt: new Date() } }
      );
    }

    const viewRow = await getCustomerViewRowById(cust._id);
    const evalProf = evaluateCustomerProfileCompletion(viewRow || cust);
    const balance = Number(viewRow?.balance ?? 0);
    const promoBalance = Number(viewRow?.promo_balance ?? 0);
    const dailyPacing = Number(viewRow?.daily_pacing ?? 550);

    const customerPayload = {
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
      currency: viewRow?.currency || cust.currency || 'INR',
      currencySymbol: (viewRow?.currency || cust.currency) === 'USD' ? '$' : '₹',
      status: cust.status || 'active',
      profileStatus: evalProf.profileStatus,
      paymentStatus: cust.paymentStatus || 'pending',
      kycPercent: evalProf.kycPercent,
      verified: evalProf.isComplete,
      phoneVerified: true,
      hasPassword: cust.hasPassword !== false,
      balance,
      walletBalance: balance,
      promoBalance,
      promoExpiresAt: viewRow?.promo_expires_at || null,
      promoCode: viewRow?.promo_code || null,
      dailyPacing,
      dailyAdSpend: dailyPacing,
      marketingCode: cust.marketingCode || viewRow?.marketing_code || null,
      tokenVersion: Number(cust.tokenVersion || 1),
    };

    const token = issueCustomerSession(res, customerPayload);
    return res.json({
      ok: true,
      token,
      customer: customerPayload,
      loginMethod: 'whatsapp_otp',
    });
  } catch (err) {
    console.error('[POST /api/auth/otp/login]', err);
    return res.status(500).json({ ok: false, error: err.message || 'WhatsApp OTP login failed.' });
  }
});

/**
 * POST /api/auth/password/reset-otp
 * Resets/sets a customer's password using a verified WhatsApp OTP token (`purpose='password_reset'`).
 * SEC-10: Increments `tokenVersion` to immediately revoke any older stolen sessions.
 */
otpAuthRouter.post('/auth/password/reset-otp', pwdResetRouteLimiter, async (req, res) => {
  try {
    const { phone, mobile, countryCode = 'IN', otpVerificationToken, newPassword } = req.body || {};
    const cleanNewPassword = String(newPassword || '').trim();
    if (cleanNewPassword.length < 8) {
      return res.status(400).json({ ok: false, error: 'New password must be at least 8 characters long.' });
    }

    const norm = normalizeWhatsAppPhone(phone || mobile, countryCode);
    if (!norm.valid) {
      return res.status(400).json({ ok: false, error: norm.error });
    }

    const consumed = await consumeOtpVerificationToken({
      token: otpVerificationToken,
      cleanPhone: norm.cleanPhone,
      purpose: 'password_reset',
    });
    if (!consumed.valid) {
      return res.status(401).json({ ok: false, error: consumed.error });
    }

    const hashed = await hashPassword(cleanNewPassword);
    const updated = await Customer.findOneAndUpdate(
      { phone: norm.cleanPhone },
      {
        $set: {
          passwordHash: hashed,
          hasPassword: true,
          phoneVerified: true,
          phoneVerifiedAt: new Date(),
        },
        $inc: { tokenVersion: 1 },
      },
      { new: true }
    ).lean();

    if (!updated) {
      return res.status(404).json({ ok: false, error: 'Account not found for this WhatsApp number.' });
    }

    invalidateAuthTokenCache('customer', updated._id);

    return res.json({
      ok: true,
      message: 'Your password has been securely updated and prior sessions revoked. You can now sign in.',
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

/**
 * POST /api/auth/verify-existing-phone
 * Completes mandatory WhatsApp verification for admin/sales-provisioned accounts on first login.
 */
otpAuthRouter.post('/auth/verify-existing-phone', otpVerifyRouteLimiter, async (req, res) => {
  try {
    const { phone, mobile, countryCode = 'IN', otpVerificationToken } = req.body || {};
    const norm = normalizeWhatsAppPhone(phone || mobile, countryCode);
    if (!norm.valid) {
      return res.status(400).json({ ok: false, error: norm.error });
    }

    const consumed = await consumeOtpVerificationToken({
      token: otpVerificationToken,
      cleanPhone: norm.cleanPhone,
      purpose: 'verify_phone',
    });
    if (!consumed.valid) {
      return res.status(401).json({ ok: false, error: consumed.error });
    }

    const updated = await Customer.findOneAndUpdate(
      { phone: norm.cleanPhone },
      {
        $set: {
          phoneVerified: true,
          phoneVerifiedAt: new Date(),
        },
      },
      { new: true }
    ).lean();

    if (!updated) {
      return res.status(404).json({ ok: false, error: 'Customer account not found.' });
    }

    return res.json({
      ok: true,
      phoneVerified: true,
      phoneVerifiedAt: updated.phoneVerifiedAt,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

/**
 * GET & POST /api/webhooks/whatsapp
 * Meta WhatsApp Cloud API webhook verification & real-time delivery status updates.
 * SEC-06: Cryptographically verifies Meta `X-Hub-Signature-256` HMAC-SHA256 header!
 */
otpAuthRouter.get('/webhooks/whatsapp', (req, res) => {
  const mode = String(req.query['hub.mode'] || '').trim();
  const token = String(req.query['hub.verify_token'] || '').trim();
  const challenge = String(req.query['hub.challenge'] || '').trim();
  const expected = String(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim();

  if (!expected || mode !== 'subscribe' || !token) {
    return res.status(403).json({ ok: false, error: 'Invalid webhook verify token' });
  }

  let tokenMatches = false;
  try {
    const a = Buffer.from(token, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    tokenMatches = a.length === b.length && timingSafeEqual(a, b);
  } catch {
    tokenMatches = false;
  }

  if (!tokenMatches) {
    return res.status(403).json({ ok: false, error: 'Invalid webhook verify token' });
  }

  // Strictly validate challenge & return text/plain to prevent Reflected XSS
  if (!/^[a-zA-Z0-9._-]{1,128}$/.test(challenge)) {
    return res.status(400).json({ ok: false, error: 'Invalid hub.challenge format' });
  }

  return res.status(200).type('text/plain; charset=utf-8').send(challenge);
});

function verifyMetaHubSignature(rawBody, signatureHeader, appSecret) {
  if (!appSecret || !signatureHeader) return false;
  const sigStr = String(signatureHeader).trim();
  if (!sigStr.startsWith('sha256=')) return false;
  const providedHex = sigStr.slice(7);
  const expectedHex = createHmac('sha256', appSecret).update(rawBody).digest('hex');
  try {
    const a = Buffer.from(providedHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

otpAuthRouter.post('/webhooks/whatsapp', async (req, res) => {
  try {
    const appSecret = String(process.env.META_APP_SECRET || process.env.WHATSAPP_APP_SECRET || '').trim();
    const signature = req.headers['x-hub-signature-256'];

    if (appSecret || process.env.NODE_ENV === 'production') {
      const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}), 'utf8');
      if (!appSecret || !verifyMetaHubSignature(rawBody, signature, appSecret)) {
        SecurityEventLog.create({
          category: 'WEBHOOK_FORGERY',
          ipAddress: getClientIp(req),
          path: '/api/webhooks/whatsapp',
          method: 'POST',
          detail: 'Rejected Meta WhatsApp webhook: invalid or missing X-Hub-Signature-256',
        }).catch(() => {});
        return res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
      }
    }

    const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const ch of changes) {
        const statuses = Array.isArray(ch?.value?.statuses) ? ch.value.statuses : [];
        for (const st of statuses) {
          if (st?.id && st?.status) {
            const mappedStatus = ['sent', 'delivered', 'read', 'failed'].includes(st.status)
              ? st.status
              : 'sent';
            const errTitle = st?.errors?.[0]?.title || st?.errors?.[0]?.message || null;
            await OtpDeliveryLog.updateOne(
              { wamid: st.id },
              {
                $set: {
                  status: mappedStatus,
                  ...(errTitle ? { errorMessage: errTitle } : {}),
                },
              }
            ).catch(() => {});
          }
        }
      }
    }
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(200).json({ ok: true });
  }
});

export default otpAuthRouter;
