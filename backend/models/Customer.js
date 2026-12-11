import mongoose from 'mongoose';
import { randomBytes } from 'crypto';

const CustomerSchema = new mongoose.Schema({
  _id: { type: String, required: true }, // Preserves original customer ID (e.g. cust_179464...)
  username: { type: String, required: true, unique: true, index: true },
  phone: { type: String, required: true, unique: true, index: true },
  email: { type: String, default: '', index: true },
  personalEmail: { type: String, default: '' },
  passwordHash: { type: String, required: true, default: () => `!LOCKED_${randomBytes(24).toString('hex')}` },

  // Business Information
  companyName: { type: String, required: true },
  category: { type: String, default: '', index: true },
  industry: { type: String, default: '' },
  website: { type: String, default: '' },
  contactPerson: { type: String, required: true },

  // Headquarter & Localization
  city: { type: String, default: '' },
  state: { type: String, default: '' },
  country: { type: String, default: 'India' },
  countryCode: { type: String, default: 'IN' },
  currency: { type: String, default: 'INR' },

  // Group Memberships
  groupId: { type: String, default: null, index: true },
  groupMemberships: [{
    groupId: { type: String, required: true },
    assignedAt: { type: Date, default: Date.now }
  }],

  // Operational Flags
  status: {
    type: String,
    enum: ['active', 'suspended', 'inactive'],
    default: 'active',
    index: true
  },
  profileStatus: {
    type: String,
    enum: ['incomplete', 'complete'],
    default: 'incomplete',
    index: true
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid'],
    default: 'pending',
    index: true
  },
  kycPercent: { type: Number, min: 0, max: 100, default: 45 },
  verified: { type: Boolean, default: false },
  phoneVerified: { type: Boolean, default: false, index: true },
  phoneVerifiedAt: { type: Date, default: null },
  isSelfRegistered: { type: Boolean, default: true },
  registeredFrom: { type: String, default: 'http://localhost:5173/#register' },

  // Suspension & Status Audit History
  statusHistory: [{
    oldStatus: String,
    newStatus: String,
    reason: String,
    changedBy: String,
    changedAt: { type: Date, default: Date.now }
  }],

  // Internal Sales Executive Remarks & Follow-Up Schedule (Staff-Only)
  salesRemarks: [{
    remarkId: { type: String, required: true },
    note: { type: String, required: true },
    followUpAt: { type: Date, default: null },
    followUpStatus: { type: String, enum: ['none', 'pending', 'done'], default: 'none' },
    authorName: { type: String, default: 'Sales Executive' },
    authorRole: { type: String, default: 'sales' },
    createdAt: { type: Date, default: Date.now }
  }],
  latestSalesRemark: { type: String, default: '' },
  latestSalesRemarkAt: { type: Date, default: null },
  latestSalesRemarkBy: { type: String, default: '' },
  nextFollowUpAt: { type: Date, default: null, index: true },
  followUpStatus: { type: String, enum: ['none', 'pending', 'done'], default: 'none', index: true },

  marketingCode: { type: String, default: null },
  // Security & Passwordless Auth Fields
  tokenVersion: { type: Number, default: 1, index: true },
  hasPassword: { type: Boolean, default: true },
  promoSource: { type: String, default: null },
  promoSlotNumber: { type: Number, default: null },

  registeredAt: { type: Date, default: Date.now, index: true },
  completedAt: { type: Date, default: null },
  updatedAt: { type: Date, default: Date.now }
}, {
  collection: 'customers',
  timestamps: { createdAt: 'registeredAt', updatedAt: 'updatedAt' }
});

CustomerSchema.index({ phone: 1, status: 1 });
CustomerSchema.index({ category: 1, status: 1 });
CustomerSchema.index({ status: 1, paymentStatus: 1, registeredAt: -1 });
CustomerSchema.index({ category: 1, city: 1, status: 1 });

export const Customer = mongoose.models.Customer || mongoose.model('Customer', CustomerSchema);
export default Customer;
