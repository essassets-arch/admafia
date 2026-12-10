import { spawn } from 'child_process';
import { createHmac } from 'crypto';
import assert from 'assert';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = path.join(__dirname, '..');
const SERVER_PATH = path.join(BACKEND_DIR, 'server.js');

const TEST_PORT = 5068;
const BASE = `http://127.0.0.1:${TEST_PORT}`;
const TEST_DB_NAME = 'admafia_whitebox_suite_db';
const rawBaseMongo =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/admafia_crm_test?directConnection=true';
const TEST_MONGO_URI = rawBaseMongo.replace(/\/[^/?]+(\?|$)/, `/${TEST_DB_NAME}$1`);

const META_SECRET = 'whitebox_test_meta_app_secret_2026';
const RZP_SECRET = 'whitebox_test_rzp_webhook_secret_2026';

async function rawReq(method, urlPath, { body = undefined, headers = {} } = {}) {
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: {
      ...(body !== undefined && typeof body !== 'string' ? { 'Content-Type': 'application/json' } : {}),
      'X-Real-IP': headers['X-Real-IP'] || '103.21.244.50',
      ...headers,
    },
    body:
      body === undefined
        ? undefined
        : typeof body === 'string'
        ? body
        : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { _raw: text };
  }
  return { status: res.status, headers: res.headers, json, text };
}

async function waitForHealth(maxMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) {
        const j = await r.json();
        if (j?.ok && j?.db?.connected) return j;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('White-box test server failed to become healthy');
}

function getTomorrowIstIso() {
  const kNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  kNow.setDate(kNow.getDate() + 1);
  return `${kNow.getFullYear()}-${String(kNow.getMonth() + 1).padStart(2, '0')}-${String(kNow.getDate()).padStart(2, '0')}`;
}

async function quickClaimUser(phone, ip, fp, source = 'whatsapp_click') {
  const s = await rawReq('POST', '/api/auth/otp/send', {
    body: { phone, countryCode: 'IN', purpose: 'quick_claim' },
    headers: { 'X-Real-IP': ip, 'x-bypass-ratelimit-test': '1' },
  });
  assert.strictEqual(s.status, 200, `OTP send failed for ${phone}: ${JSON.stringify(s.json)}`);

  const v = await rawReq('POST', '/api/auth/otp/verify', {
    body: { phone, countryCode: 'IN', otp: '123456', purpose: 'quick_claim' },
    headers: { 'X-Real-IP': ip, 'x-bypass-ratelimit-test': '1' },
  });
  assert.strictEqual(v.status, 200, `OTP verify failed for ${phone}: ${JSON.stringify(v.json)}`);

  return rawReq('POST', '/api/auth/whatsapp-quick-claim', {
    body: {
      phone,
      countryCode: 'IN',
      otpVerificationToken: v.json.otpVerificationToken,
      purpose: 'quick_claim',
      deviceFingerprint: fp,
      source,
    },
    headers: { 'X-Real-IP': ip, 'x-bypass-ratelimit-test': '1' },
  });
}

async function main() {
  console.log('======================================================================');
  console.log('  AD MAFIA — FULL WHITE-BOX SECURITY, PROMO 200 & CONCURRENCY SUITE   ');
  console.log('======================================================================');

  let passed = 0;
  const check = (id, desc, cond, detail = '') => {
    if (!cond) {
      throw new Error(`FAILURE [${id} - ${desc}]: ${detail}`);
    }
    passed += 1;
    console.log(`  ✅ [${id}] ${desc}`);
  };

  // -------------------------------------------------------------------------
  // SEC-01: Production Fail-Closed Secret Boot Guard
  // -------------------------------------------------------------------------
  const prodExitCode = await new Promise((resolve) => {
    const p = spawn(process.execPath, [SERVER_PATH], {
      cwd: BACKEND_DIR,
      env: { ...process.env, NODE_ENV: 'production', JWT_SECRET: 'weak', PORT: '5069' },
      stdio: 'ignore',
    });
    const t = setTimeout(() => { p.kill('SIGKILL'); resolve(0); }, 4000);
    p.on('exit', (code) => { clearTimeout(t); resolve(code); });
  });
  check('SEC-01', 'Production mode refuses to boot with weak/missing JWT_SECRET (fail-closed)', prodExitCode !== 0, `exitCode=${prodExitCode}`);

  // Clean isolated MongoDB database
  const conn = await mongoose.createConnection(TEST_MONGO_URI).asPromise();
  assert.strictEqual(conn.name, TEST_DB_NAME);
  await conn.dropDatabase();

  const env = {
    ...process.env,
    PORT: String(TEST_PORT),
    MONGO_URI: TEST_MONGO_URI,
    JWT_SECRET: 'admafia_whitebox_jwt_secret_hs256_production_grade_2026_strong',
    OTP_HMAC_SECRET: 'admafia_whitebox_otp_hmac_secret_2026_strong',
    META_APP_SECRET: META_SECRET,
    RAZORPAY_KEY_ID: 'rzp_test_whitebox',
    RAZORPAY_KEY_SECRET: RZP_SECRET,
    RAZORPAY_WEBHOOK_SECRET: RZP_SECRET,
    OTP_MODE: 'sandbox',
    TRUST_PROXY_HEADERS: 'true',
    NODE_ENV: 'test',
  };

  const proc = spawn(process.execPath, [SERVER_PATH], {
    cwd: BACKEND_DIR,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverStderr = '';
  proc.stderr.on('data', (d) => { serverStderr += d.toString(); });

  try {
    await waitForHealth();
    await new Promise((r) => setTimeout(r, 1200));

    // -------------------------------------------------------------------------
    // SMOKE-01 & SEC-15: Minimal Public /api/health (Zero Count/Host Leakage)
    // -------------------------------------------------------------------------
    const pubHealth = await rawReq('GET', '/api/health');
    check(
      'SMOKE-01/SEC-15',
      'Public /api/health is minimal & hides live customer/payment counts and DB host',
      pubHealth.status === 200 && pubHealth.json.ok === true && pubHealth.json.counts === undefined && !pubHealth.text.includes('27017'),
      JSON.stringify(pubHealth.json)
    );

    // Log in as seeded Super Admin
    const saLogin = await rawReq('POST', '/api/auth/admin-login', {
      body: { identifier: 'superadmin', password: process.env.SEED_SUPERADMIN_PASSWORD || 'SuperAdmin@2026!' },
      headers: { 'X-Real-IP': '103.21.244.11' },
    });
    assert.strictEqual(saLogin.status, 200, `Super Admin login failed: ${JSON.stringify(saLogin.json)}`);
    const saToken = saLogin.json.token;

    const staffHealth = await rawReq('GET', '/api/health', {
      headers: { Authorization: `Bearer ${saToken}` },
    });
    check(
      'SMOKE-02',
      'Authenticated staff /api/health still receives full operational telemetry',
      staffHealth.status === 200 && typeof staffHealth.json?.counts?.customers_count === 'number',
      JSON.stringify(staffHealth.json)
    );

    // -------------------------------------------------------------------------
    // PROMO-01: Launch 200 Public State + Passwordless WhatsApp Quick Claim
    // -------------------------------------------------------------------------
    const initOffer = await rawReq('GET', '/api/public/launch-offer');
    check(
      'PROMO-00',
      'GET /api/public/launch-offer returns active LAUNCH200 (200/200 left, ₹550 credit)',
      initOffer.status === 200 && initOffer.json?.offer?.maxClaims === 200 && initOffer.json?.offer?.remainingSlots === 200 && initOffer.json?.offer?.creditAmount === 550,
      JSON.stringify(initOffer.json)
    );

    const claim1 = await quickClaimUser('9811100001', '103.21.244.61', 'fp_device_alpha_001', 'whatsapp_click');
    check(
      'PROMO-01',
      'Passwordless WhatsApp quick-claim creates account (hasPassword=false), credits ₹550 promoBalance, decrements 200 -> 199',
      claim1.status === 201 &&
        claim1.json.customer.hasPassword === false &&
        claim1.json.customer.promoBalance === 550 &&
        claim1.json.customer.balance === 0 &&
        claim1.json.promo.claimed === true &&
        claim1.json.promo.slotNumber === 1 &&
        claim1.json.offer.remainingSlots === 199,
      JSON.stringify(claim1.json)
    );
    const custA = claim1.json.customer;
    const tokenA = claim1.json.token;

    // -------------------------------------------------------------------------
    // PROMO-02: Passwordless WhatsApp OTP Login Anytime
    // -------------------------------------------------------------------------
    const otpLoginSend = await rawReq('POST', '/api/auth/otp/send', {
      body: { phone: '9811100001', countryCode: 'IN', purpose: 'login' },
      headers: { 'X-Real-IP': '103.21.244.61', 'x-bypass-ratelimit-test': '1' },
    });
    const otpLoginVer = await rawReq('POST', '/api/auth/otp/verify', {
      body: { phone: '9811100001', countryCode: 'IN', otp: '123456', purpose: 'login' },
      headers: { 'X-Real-IP': '103.21.244.61', 'x-bypass-ratelimit-test': '1' },
    });
    const otpLoginRes = await rawReq('POST', '/api/auth/otp/login', {
      body: { phone: '9811100001', countryCode: 'IN', otpVerificationToken: otpLoginVer.json.otpVerificationToken },
      headers: { 'X-Real-IP': '103.21.244.61' },
    });
    check(
      'PROMO-02',
      'Passwordless user logs in anytime via WhatsApp OTP (/api/auth/otp/login) without password',
      otpLoginSend.status === 200 && otpLoginRes.status === 200 && Boolean(otpLoginRes.json.token) && otpLoginRes.json.customer.id === custA.id,
      JSON.stringify(otpLoginRes.json)
    );

    // -------------------------------------------------------------------------
    // PROMO-04: Zero Refund Loophole on Free ₹550 Promo Credit
    // -------------------------------------------------------------------------
    const refundPromoAttempt = await rawReq('POST', '/api/superadmin/refunds', {
      headers: { Authorization: `Bearer ${saToken}` },
      body: { customerId: custA.id, amount: 550, reason: 'Try cashing out promo' },
    });
    check(
      'PROMO-04',
      'Super Admin Refund Desk BLOCKS refunding free ₹550 promo credit into cash (400)',
      refundPromoAttempt.status === 400,
      JSON.stringify(refundPromoAttempt.json)
    );

    // -------------------------------------------------------------------------
    // PROMO-03 & SEC-03: Profile Gate on Promo Spend + spotBook:false Bypass Lock
    // -------------------------------------------------------------------------
    const tmrwIso = getTomorrowIstIso();
    const bookIncomplete = await rawReq('PATCH', `/api/customers/${custA.id}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
      body: { scheduledDates: [tmrwIso] },
    });
    check(
      'PROMO-03A',
      'Incomplete business profile blocked from spending free ₹550 promo credit (400)',
      bookIncomplete.status === 400 && /profile/i.test(bookIncomplete.json?.error || ''),
      JSON.stringify(bookIncomplete.json)
    );

    // Attempt SEC-03 spotBook:false bypass while incomplete/unfunded!
    const spotBypass = await rawReq('PATCH', `/api/customers/${custA.id}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
      body: {
        companyName: '=CMD|/C calc',
        contactPerson: 'Aarav Shah',
        category: 'Real Estate',
        city: 'Surat',
        state: 'Gujarat',
        scheduledDates: [tmrwIso, '2026-12-28'],
        spotBook: false, // attacker tries to bypass deduction!
      },
    });
    check(
      'SEC-03',
      'Customer passing spotBook:false CANNOT bypass atomic wallet deduction (400 insufficient for 2 days)',
      spotBypass.status === 400 && /Insufficient/i.test(spotBypass.json?.error || ''),
      JSON.stringify(spotBypass.json)
    );

    // Complete profile & book Tomorrow legitimately using the ₹550 free promoBalance!
    const bookWithPromo = await rawReq('PATCH', `/api/customers/${custA.id}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
      body: {
        companyName: '=CMD|/C calc',
        contactPerson: 'Aarav Shah',
        email: 'aarav@realty.in',
        category: 'Real Estate',
        city: 'Surat',
        state: 'Gujarat',
        scheduledDates: [tmrwIso],
      },
    });
    check(
      'PROMO-03B',
      'Complete profile books Tomorrow using ₹550 promoBalance (promoBalance 550 -> 0, cash remains 0, Tomorrow booked)',
      bookWithPromo.status === 200 &&
        bookWithPromo.json.customer.promoBalance === 0 &&
        bookWithPromo.json.customer.balance === 0 &&
        Array.isArray(bookWithPromo.json.customer.bookedDates) &&
        bookWithPromo.json.customer.bookedDates.includes(tmrwIso),
      JSON.stringify(bookWithPromo.json)
    );

    // -------------------------------------------------------------------------
    // SEC-14: CSV Formula Injection Neutralization on Finance Export
    // -------------------------------------------------------------------------
    const csvExport = await rawReq('GET', '/api/superadmin/finance/export', {
      headers: { Authorization: `Bearer ${saToken}` },
    });
    check(
      'SEC-14',
      'Finance CSV export neutralizes formula injection (=CMD... prefixed with single quote)',
      csvExport.status === 200 && csvExport.text.includes("'=CMD|/C calc"),
      csvExport.text.slice(0, 400)
    );

    // -------------------------------------------------------------------------
    // SEC-07 & SEC-08 & SEC-10B: IDOR Failed-Tx, Customer Lead Injection, ?token= Restriction
    // -------------------------------------------------------------------------
    const claim2 = await quickClaimUser('9811100002', '103.21.244.62', 'fp_device_bravo_002', 'homepage');
    assert.strictEqual(claim2.status, 201);
    const custB = claim2.json.customer;

    const idorFailTx = await rawReq('POST', '/api/wallets/failed-transaction', {
      headers: { Authorization: `Bearer ${tokenA}` },
      body: { customerId: custB.id, amount: 9999, reason: 'Cross-tenant spoof' },
    });
    const custBTxs = await conn.collection('wallet_transactions').countDocuments({ customerId: custB.id, amount: 9999 });
    check(
      'SEC-07',
      'Customer A cannot inject failed transactions into Customer B ledger (scoped strictly to self)',
      idorFailTx.status === 200 && custBTxs === 0,
      `custBTxs=${custBTxs}`
    );

    const bflaLead = await rawReq('POST', '/api/leads', {
      headers: { Authorization: `Bearer ${tokenA}` },
      body: { phone: '9899988877', fullName: 'Fake Self Lead' },
    });
    check(
      'SEC-08',
      'Customer blocked from self-injecting leads via POST /api/leads (403 FORBIDDEN)',
      bflaLead.status === 403,
      `status=${bflaLead.status}`
    );

    const queryTokApi = await rawReq('GET', `/api/me/workspace?token=${encodeURIComponent(tokenA)}`);
    check(
      'SEC-10B',
      'Query-string ?token= rejected on general API routes (401; restricted strictly to SSE stream)',
      queryTokApi.status === 401,
      `status=${queryTokApi.status}`
    );

    // -------------------------------------------------------------------------
    // SEC-09 & SEC-10: Password Re-Auth Guard + Instant JWT tokenVersion Revocation
    // -------------------------------------------------------------------------
    // First-time password setup on passwordless account (allowed, increments tokenVersion)
    const setFirstPwd = await rawReq('PATCH', `/api/customers/${custA.id}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
      body: { password: 'MyFirstPassword@2026' },
    });
    check(
      'SEC-09A',
      'Passwordless user can optionally set a strong 8+ char password later',
      setFirstPwd.status === 200,
      JSON.stringify(setFirstPwd.json)
    );

    // Old tokenA MUST NOW BE REVOKED immediately due to tokenVersion increment!
    const revokedOldTok = await rawReq('GET', '/api/me/workspace', {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    check(
      'SEC-10',
      'Old JWT is immediately revoked after password change via tokenVersion check (401)',
      revokedOldTok.status === 401,
      `status=${revokedOldTok.status}`
    );

    // Re-login with new password to get fresh tokenA2
    const relog = await rawReq('POST', '/api/auth/login', {
      body: { identifier: '9811100001', password: 'MyFirstPassword@2026' },
      headers: { 'X-Real-IP': '103.21.244.61' },
    });
    assert.strictEqual(relog.status, 200);
    const tokenA2 = relog.json.token;

    // Now changing password WITHOUT currentPassword MUST FAIL (400)
    const silentPwdTakeover = await rawReq('PATCH', `/api/customers/${custA.id}`, {
      headers: { Authorization: `Bearer ${tokenA2}` },
      body: { password: 'HijackedPassword@2026' },
    });
    check(
      'SEC-09B',
      'Silent password change without currentPassword strictly blocked (400 CURRENT_PASSWORD_REQUIRED)',
      silentPwdTakeover.status === 400 && silentPwdTakeover.json.code === 'CURRENT_PASSWORD_REQUIRED',
      JSON.stringify(silentPwdTakeover.json)
    );

    // -------------------------------------------------------------------------
    // SEC-04, SEC-05, SEC-06: Durable Webhook Inbox + Payment-Link Auth + Meta HMAC
    // -------------------------------------------------------------------------
    const anonPlink = await rawReq('POST', '/api/payments/razorpay/payment-link', {
      body: { phone: '9811100001', amount: 550 },
    });
    check(
      'SEC-05',
      'Unauthenticated POST /api/payments/razorpay/payment-link blocked with 401',
      anonPlink.status === 401,
      `status=${anonPlink.status}`
    );

    const forgedWa = await rawReq('POST', '/api/webhooks/whatsapp', {
      body: { entry: [] },
      headers: { 'x-hub-signature-256': 'sha256=deadbeef' },
    });
    check(
      'SEC-06A',
      'Forged Meta WhatsApp webhook rejected with 401',
      forgedWa.status === 401,
      `status=${forgedWa.status}`
    );

    const validWaBody = JSON.stringify({ entry: [] });
    const validWaSig = 'sha256=' + createHmac('sha256', META_SECRET).update(validWaBody).digest('hex');
    const okWa = await rawReq('POST', '/api/webhooks/whatsapp', {
      body: validWaBody,
      headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': validWaSig },
    });
    check(
      'SEC-06B',
      'Validly HMAC-signed Meta WhatsApp webhook accepted with 200',
      okWa.status === 200,
      `status=${okWa.status}`
    );

    const rzpBody = JSON.stringify({
      event: 'payment.failed',
      payload: { payment: { entity: { id: 'pay_wb_001', amount: 55000, error_description: 'Test bank decline', notes: { customer_id: custA.id } } } },
    });
    const rzpSig = createHmac('sha256', RZP_SECRET).update(rzpBody).digest('hex');
    const okRzp = await rawReq('POST', '/api/payments/razorpay/webhook', {
      body: rzpBody,
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': rzpSig, 'x-razorpay-event-id': 'evt_wb_001' },
    });
    const inboxDoc = await conn.collection('webhook_inbox').findOne({ _id: 'rzp_evt_evt_wb_001' });
    check(
      'SEC-04',
      'Verified Razorpay webhook durably persisted to webhook_inbox BEFORE HTTP 200 OK',
      okRzp.status === 200 && okRzp.json.status === 'persisted' && Boolean(inboxDoc),
      JSON.stringify(okRzp.json)
    );

    // -------------------------------------------------------------------------
    // SEC-12 & SEC-13: Least-Privilege SuperAdmin + Tamper-Proof Audit Actor
    // -------------------------------------------------------------------------
    const salesLogin = await rawReq('POST', '/api/auth/admin-login', {
      body: { identifier: 'sales', password: process.env.SEED_SALES_PASSWORD || 'Sales@2026!' },
      headers: { 'X-Real-IP': '103.21.244.12' },
    });
    const salesToken = salesLogin.json.token;
    const salesOnPromo = await rawReq('GET', '/api/superadmin/launch-offer', {
      headers: { Authorization: `Bearer ${salesToken}` },
    });
    check(
      'SEC-12',
      'Non-SuperAdmin staff denied access to /api/superadmin/launch-offer (403)',
      salesOnPromo.status === 403,
      `status=${salesOnPromo.status}`
    );

    const adminPatchSpoof = await rawReq('PATCH', '/api/superadmin/launch-offer', {
      headers: { Authorization: `Bearer ${saToken}` },
      body: { maxClaims: 6, maxClaimsPerIp24h: 50, adminName: 'SpoofedAttacker', adminId: 'fake_id' },
    });
    const latestAudit = await conn.collection('superadmin_audit_logs').findOne(
      { actionType: 'PROMO_CAMPAIGN_UPDATED' },
      { sort: { createdAt: -1 } }
    );
    check(
      'SEC-13',
      'SuperAdmin audit log ignores req.body adminName spoof and records verified JWT actor',
      adminPatchSpoof.status === 200 && latestAudit && latestAudit.actorName !== 'SpoofedAttacker',
      JSON.stringify(latestAudit)
    );

    // -------------------------------------------------------------------------
    // PROMO-05: Anti-Abuse Duplicate Device Fingerprint Block
    // -------------------------------------------------------------------------
    const dupDeviceClaim = await quickClaimUser('9811100003', '103.21.244.63', 'fp_device_alpha_001', 'whatsapp_click');
    check(
      'PROMO-05',
      'Same device fingerprint claiming second phone is BLOCKED from free ₹550 (DEVICE_ALREADY_CLAIMED)',
      dupDeviceClaim.status === 201 && dupDeviceClaim.json.promo.claimed === false && dupDeviceClaim.json.promo.reason === 'DEVICE_ALREADY_CLAIMED',
      JSON.stringify(dupDeviceClaim.json.promo)
    );

    // -------------------------------------------------------------------------
    // PROMO-06: CONCURRENCY / RACE STRESS TEST ON REMAINING CAP (4 spots left, 10 simultaneous hits!)
    // Currently claimedCount = 2 (custA, custB), maxClaims = 6 -> EXACTLY 4 spots left!
    // -------------------------------------------------------------------------
    const burstPromises = [];
    for (let i = 0; i < 10; i += 1) {
      const ph = `98222000${String(10 + i)}`;
      const ip = `103.22.10.${10 + i}`;
      const fp = `fp_burst_unique_${i}_${Date.now()}`;
      burstPromises.push(quickClaimUser(ph, ip, fp, 'whatsapp_click'));
    }
    const burstResults = await Promise.all(burstPromises);
    const winners = burstResults.filter((r) => r.status === 201 && r.json?.promo?.claimed === true);
    const postOffer = await rawReq('GET', '/api/public/launch-offer');
    check(
      'PROMO-06 (CONCURRENCY STRESS)',
      '10 concurrent claims racing for final 4 slots -> EXACTLY 4 win, ZERO overshoot (6/6 exhausted)',
      winners.length === 4 && postOffer.json.offer.claimedCount === 6 && postOffer.json.offer.remainingSlots === 0 && postOffer.json.offer.active === false,
      `winners=${winners.length}, offer=${JSON.stringify(postOffer.json.offer)}`
    );

    // Admin re-opens with cap 200 & pauses instantly
    const pauseRes = await rawReq('PATCH', '/api/superadmin/launch-offer', {
      headers: { Authorization: `Bearer ${saToken}` },
      body: { maxClaims: 200, status: 'paused' },
    });
    check(
      'PROMO-07 (ADMIN KILL-SWITCH)',
      'Super Admin can edit cap back to 200 and Pause offer instantly',
      pauseRes.status === 200 && pauseRes.json.campaign.maxClaims === 200 && pauseRes.json.campaign.active === false,
      JSON.stringify(pauseRes.json.campaign)
    );

    // -------------------------------------------------------------------------
    // PACK-01, PACK-02, PACK-03: Updated Pricing (₹550/day, ₹4,999 10d, ₹13,999 30d)
    // -------------------------------------------------------------------------
    const belowMinTopup = await rawReq('POST', '/api/sales/wallet/topup', {
      headers: { Authorization: `Bearer ${saToken}` },
      body: { customerId: custA.id, amount: 300, referenceUtr: 'UTR_BELOW_MIN_300', paymentMethod: 'UPI' },
    });
    check(
      'PACK-00 (MIN ₹550)',
      'Wallet top-up below ₹550 (₹300) is strictly rejected with 400',
      belowMinTopup.status === 400,
      JSON.stringify(belowMinTopup.json)
    );

    const pack10d = await rawReq('POST', '/api/sales/wallet/topup', {
      headers: { Authorization: `Bearer ${saToken}` },
      body: { customerId: custA.id, amount: 4999, referenceUtr: 'UTR_PACK_10D_4999', paymentMethod: 'UPI' },
    });
    const walAfter10d = await conn.collection('wallets').findOne({ customerId: custA.id });
    check(
      'PACK-01 (10-DAY ₹4,999)',
      '₹4,999 top-up atomically credits ₹4,999 cash + ₹501 non-withdrawable pack bonus = ₹5,500 (exact 10 days @ ₹550/day)',
      pack10d.status === 200 &&
        Number(walAfter10d?.availableBalance) === 4999 &&
        Number(walAfter10d?.promoBalance) === 501 &&
        Math.floor((Number(walAfter10d?.availableBalance) + Number(walAfter10d?.promoBalance)) / 550) === 10,
      JSON.stringify({ status: pack10d.status, wal: walAfter10d })
    );

    // Refund guard MUST block cashing out the ₹501 pack bonus!
    const refundPackBonusAttempt = await rawReq('POST', '/api/superadmin/refunds', {
      headers: { Authorization: `Bearer ${saToken}` },
      body: { customerId: custA.id, amount: 5500, reason: 'Try cashing out pack bonus' },
    });
    check(
      'PACK-02 (NO BONUS CASHOUT)',
      'Super Admin Refund Desk BLOCKS refunding ₹501 pack bonus into cash (only ₹4,999 cash eligible)',
      refundPackBonusAttempt.status === 400,
      JSON.stringify(refundPackBonusAttempt.json)
    );

    // Monthly pack ₹13,999 via signed Razorpay webhook on fresh custB (zero cash, reset promo first)
    await conn.collection('wallets').updateOne({ customerId: custB.id }, { $set: { availableBalance: 0, promoBalance: 0 } });
    const monthlyWhBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_pack_30d_13999',
            amount: 1399900,
            currency: 'INR',
            status: 'captured',
            method: 'upi',
            notes: { customer_id: custB.id },
          },
        },
      },
    });
    const monthlyWhSig = createHmac('sha256', RZP_SECRET).update(monthlyWhBody).digest('hex');
    const monthlyWhRes = await rawReq('POST', '/api/payments/razorpay/webhook', {
      body: monthlyWhBody,
      headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': monthlyWhSig, 'x-razorpay-event-id': 'evt_pack_30d' },
    });
    await new Promise((r) => setTimeout(r, 700));
    const walAfter30d = await conn.collection('wallets').findOne({ customerId: custB.id });
    check(
      'PACK-03 (1-MONTH ₹13,999)',
      '₹13,999 Razorpay webhook credits ₹13,999 cash + ₹2,501 pack bonus = ₹16,500 (exact 30 days @ ₹550/day)',
      monthlyWhRes.status === 200 &&
        Number(walAfter30d?.availableBalance) === 13999 &&
        Number(walAfter30d?.promoBalance) === 2501 &&
        Math.floor((Number(walAfter30d?.availableBalance) + Number(walAfter30d?.promoBalance)) / 550) === 30,
      JSON.stringify({ status: monthlyWhRes.status, wal: walAfter30d })
    );

    console.log('======================================================================');
    console.log(`  🛡️  ALL ${passed}/${passed} WHITE-BOX SECURITY, PROMO 200 & CONCURRENCY CHECKS PASSED!`);
    console.log('======================================================================');
  } finally {
    proc.kill('SIGTERM');
    await conn.dropDatabase().catch(() => {});
    await conn.close().catch(() => {});
    if (serverStderr && passed === 0) {
      console.error('[Server stderr]:', serverStderr);
    }
  }
}

main().catch((err) => {
  console.error('\n❌ WHITE-BOX SUITE FAILED:', err.message);
  process.exit(1);
});
