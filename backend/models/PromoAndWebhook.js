import mongoose from 'mongoose';

/**
 * 1. PROMO CAMPAIGN (e.g., LAUNCH200 — "Next 200 Users Get ₹550 Free")
 * Fully manageable from Super Admin without code redeploys.
 * Claim decrements execute atomically via findOneAndUpdate({ claimedCount: { $lt: maxClaims } }, { $inc: { claimedCount: 1 } }).
 */
const PromoCampaignSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true }, // e.g. 'LAUNCH200'
    slug: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, default: 'Launch 200 — Free ₹550 Lead Credit' },
    status: {
      type: String,
      enum: ['active', 'paused', 'exhausted'],
      default: 'active',
      index: true,
    },
    maxClaims: { type: Number, required: true, default: 200, min: 1, max: 100000 },
    claimedCount: { type: Number, required: true, default: 0, min: 0 },
    creditAmount: { type: Number, required: true, default: 550, min: 50, max: 50000 },
    currency: { type: String, default: 'INR' },
    validityDays: { type: Number, required: true, default: 7, min: 1, max: 90 },
    headline: { type: String, default: '₹550' },
    subheadline: { type: String, default: '1 Free Advance Lead Day' },
    badgeText: { type: String, default: 'Business Trial Pass' },
    startsAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    showOnHomepage: { type: Boolean, default: true },
    showOnWhatsappClick: { type: Boolean, default: true },
    requireProfileBeforeSpend: { type: Boolean, default: true },
    countryAllowlist: [{ type: String }],
    maxClaimsPerIp24h: { type: Number, default: 2, min: 1, max: 50 },
    abusesBlockedCount: { type: Number, default: 0, min: 0 },
    lastClaimedAt: { type: Date, default: null },
    updatedBy: { type: String, default: 'System' },
  },
  {
    collection: 'promo_campaigns',
    timestamps: true,
  }
);

export const PromoCampaign =
  mongoose.models.PromoCampaign || mongoose.model('PromoCampaign', PromoCampaignSchema);

/**
 * 2. PROMO CLAIM LOG (PERMANENT ANTI-ABUSE LEDGER)
 * Survives customer deletion so a phone number or device can NEVER re-claim the free ₹300 offer.
 */
const PromoClaimLogSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    campaignSlug: { type: String, required: true, index: true },
    slotNumber: { type: Number, required: true },
    customerId: { type: String, required: true, index: true },
    phoneHash: { type: String, required: true, index: true },
    phoneMasked: { type: String, default: '' },
    ipHash: { type: String, default: '', index: true },
    deviceFingerprintHash: { type: String, default: '', index: true },
    creditAmount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    source: {
      type: String,
      enum: ['whatsapp_click', 'homepage', 'register', 'admin'],
      default: 'whatsapp_click',
    },
    status: {
      type: String,
      enum: ['credited', 'consumed', 'expired', 'revoked'],
      default: 'credited',
      index: true,
    },
    claimedAt: { type: Date, default: Date.now, index: true },
    expiresAt: { type: Date, required: true },
  },
  {
    collection: 'promo_claim_logs',
    timestamps: true,
  }
);

// Hard database-level locks: 1 claim per phone per campaign, and unique slot numbers 1..N
PromoClaimLogSchema.index({ campaignSlug: 1, phoneHash: 1 }, { unique: true });
PromoClaimLogSchema.index({ campaignSlug: 1, slotNumber: 1 }, { unique: true });
PromoClaimLogSchema.index({ campaignSlug: 1, ipHash: 1, claimedAt: -1 });
PromoClaimLogSchema.index({ campaignSlug: 1, deviceFingerprintHash: 1 });

export const PromoClaimLog =
  mongoose.models.PromoClaimLog || mongoose.model('PromoClaimLog', PromoClaimLogSchema);

/**
 * 3. DURABLE WEBHOOK INBOX (CLOSES SEC-04 `setImmediate` PAYMENT DROP RISK)
 * Persists verified Razorpay/WhatsApp webhooks to MongoDB BEFORE sending HTTP 200 OK.
 */
const WebhookInboxSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true }, // deterministic idempotency key (e.g. rzp_evt_<sha256>)
    provider: { type: String, enum: ['razorpay', 'whatsapp', 'chatbot'], required: true, index: true },
    eventType: { type: String, default: '', index: true },
    paymentId: { type: String, default: null, index: true },
    orderId: { type: String, default: null, index: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    status: {
      type: String,
      enum: ['pending', 'processing', 'processed', 'failed'],
      default: 'pending',
      index: true,
    },
    retryCount: { type: Number, default: 0 },
    lastError: { type: String, default: null },
    receivedAt: { type: Date, default: Date.now, index: true },
    claimedAt: { type: Date, default: null },
    processedAt: { type: Date, default: null },
  },
  {
    collection: 'webhook_inbox',
    timestamps: true,
  }
);

WebhookInboxSchema.index({ status: 1, receivedAt: 1 });

export const WebhookInbox =
  mongoose.models.WebhookInbox || mongoose.model('WebhookInbox', WebhookInboxSchema);

/**
 * 4. CRON HEARTBEAT TELEMETRY (OPERATIONAL RELIABILITY MONITOR)
 */
const CronHeartbeatSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true }, // job name
    lastRunAt: { type: Date, default: null },
    lastSuccessAt: { type: Date, default: null },
    lastError: { type: String, default: null },
    consecutiveFailures: { type: Number, default: 0 },
    runsCount: { type: Number, default: 0 },
    lastSummary: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  {
    collection: 'cron_heartbeats',
    timestamps: true,
  }
);

export const CronHeartbeat =
  mongoose.models.CronHeartbeat || mongoose.model('CronHeartbeat', CronHeartbeatSchema);

export default PromoCampaign;
