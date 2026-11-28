import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Users,
  ShieldCheck,
  Layers,
  CreditCard,
  Wallet,
  Headphones,
  Calendar,
  FolderTree,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Phone,
  MessageSquare,
  Plus,
  Search,
  Check,
  X,
  ExternalLink,
  RefreshCw,
  Send,
  Eye,
  Building2,
  ChevronDown,
  FileText,
  Printer,
  DollarSign,
  UserCheck,
  UserPlus,
  MapPin,
  Mail,
  Globe,
  User,
  Copy,
  Trash2,
  RotateCcw,
  Edit3,
} from 'lucide-react';
import Swal from 'sweetalert2';
import crmApi from '../services/crmApi';
import adminAuthApi from '../services/adminAuthApi';
import { SmartTable } from '../components/SmartTabulator';
import SalesAddMoneyModal from './SalesAddMoneyModal';
import SalesRegisterCustomerModal from './SalesRegisterCustomerModal';
import SalesEditLeadModal from './SalesEditLeadModal';
import SalesCustomerRemarkModal, {
  SalesRemarkInlineBadge,
  getCustomerFollowUpState,
} from './SalesCustomerRemarkModal';
import {
  buildCustomerLeadHref,
  navigateToCustomerLeadPage,
} from './customerLeadNavigation';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

export const getLiveNowFormatted = (dateInput = new Date()) => {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) {
    return new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

export const formatIndianDateTime = (val, rawVal) => {
  const target = rawVal || val;
  if (!target) return getLiveNowFormatted();

  // 1. If it's a valid Date object
  if (target instanceof Date) {
    if (isNaN(target.getTime())) return getLiveNowFormatted();
    return target.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }

  // 2. If it's a legacy string like "30 Oct, 05:57 am" or "30 Oct 2026, 05:57 am" (generated in UTC by old server build)
  if (typeof target === 'string') {
    const match = target.match(/(\d{1,2})\s+([A-Za-z]{3,9})(?:\s+(\d{4}))?(?:,\s*|\s+)(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/i);
    if (match) {
      const day = parseInt(match[1], 10);
      const monthStr = match[2].toLowerCase().slice(0, 3);
      const months = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
      const month = months[monthStr];
      if (month !== undefined) {
        const year = match[3] ? parseInt(match[3], 10) : new Date().getFullYear();
        let hours = parseInt(match[4], 10);
        const minutes = parseInt(match[5], 10);
        const meridiem = (match[6] || '').toLowerCase();
        if (meridiem === 'pm' && hours < 12) hours += 12;
        if (meridiem === 'am' && hours === 12) hours = 0;

        // Interpret strictly as UTC and format into Asia/Kolkata Indian Standard Time (IST):
        const utcDate = new Date(Date.UTC(year, month, day, hours, minutes, 0));
        if (!isNaN(utcDate.getTime())) {
          return utcDate.toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          });
        }
      }
    }
  }

  // 3. If it's a valid parseable ISO string or timestamp
  if (typeof target === 'string') {
    const d = new Date(target);
    if (!isNaN(d.getTime())) {
      return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    }
  }

  return target || getLiveNowFormatted();
};

export const isGenericBusinessName = (str) => {
  if (!str) return true;
  const s = String(str).trim().toLowerCase();
  return (
    s === 'registered business' ||
    s === 'corporate workspace' ||
    s === 'workspace' ||
    s === 'client member' ||
    s === 'account admin' ||
    s === 'authorized lead' ||
    s === 'customer' ||
    s === 'user' ||
    s === 'not set' ||
    s === 'not provided' ||
    s === 'null' ||
    s === 'undefined'
  );
};

export const resolveCustomerIdentity = (custOrObj, customers = []) => {
  if (!custOrObj) {
    return {
      displayName: 'Client Account',
      companyName: 'Client Account',
      contactPerson: 'Client Lead',
      username: '',
      cleanUsername: '',
      initials: 'CA',
    };
  }

  const cleanPhone = String(custOrObj.phone || custOrObj.mobile || '').replace(/\D/g, '').slice(-10);
  const matchedCust =
    customers && customers.length
      ? customers.find(
        (c) =>
          c.id === custOrObj.customerId ||
          c.id === custOrObj.id ||
          (cleanPhone && c.phone && String(c.phone).replace(/\D/g, '').slice(-10) === cleanPhone)
      )
      : null;

  const rawUser = String(custOrObj.username || matchedCust?.username || '').replace(/^@/, '').trim();
  const capUser = rawUser
    ? rawUser.charAt(0).toUpperCase() + rawUser.slice(1)
    : '';

  const rawCompany = String(
    custOrObj.companyName ||
    custOrObj.company ||
    custOrObj.name ||
    custOrObj.customerName ||
    matchedCust?.companyName ||
    matchedCust?.name ||
    ''
  ).trim();

  const rawContact = String(
    custOrObj.contactPerson ||
    custOrObj.contact ||
    matchedCust?.contactPerson ||
    matchedCust?.contact ||
    ''
  ).trim();

  const validCompany = !isGenericBusinessName(rawCompany) ? rawCompany : '';
  const validContact = !isGenericBusinessName(rawContact) ? rawContact : '';

  const resolvedCompany =
    validCompany ||
    capUser ||
    validContact ||
    (cleanPhone ? 'Customer ' + cleanPhone.slice(-4) : 'Client Account');

  const resolvedContact = validContact || capUser || resolvedCompany || 'Account Admin';

  const avatarBase = capUser || resolvedCompany || resolvedContact || 'AM';
  const cleanChars = avatarBase.replace(/[^a-zA-Z0-9]/g, '');
  const initials = (cleanChars.length >= 2 ? cleanChars.slice(0, 2) : (cleanChars || 'AM')).toUpperCase();

  return {
    displayName: resolvedCompany,
    companyName: resolvedCompany,
    contactPerson: resolvedContact,
    username: rawUser,
    cleanUsername: capUser,
    initials,
  };
};

export const isTestUser = (c) => {
  if (!c) return false;
  const u = String(c.username || c.user || c.customerUsername || c.customer_username || '').toLowerCase().replace(/^@/, '').trim();
  const p = String(c.phone || c.customerPhone || c.customer_phone || '').replace(/\D/g, '').slice(-10);
  const e = String(c.email || c.customerEmail || c.customer_email || '').toLowerCase().trim();
  const n = String(c.companyName || c.company_name || c.company || c.name || c.contactPerson || c.customerCompanyName || '').toLowerCase().trim();
  const id = String(c.id || c.customerId || c.customer_id || '').toLowerCase().trim();

  if (u === 'abc' || u === 'xxx') return true;
  if (p === '7383198428' || p === '1111111111') return true;
  if (e === 'aviralshukla2612@gmail.com') return true;
  if (n === 'abc' || n === 'xxx') return true;
  if (id === 'cust_reg_7383198428' || id === 'cust_reg_1111111111' || id.includes('7383198428') || id.includes('1111111111')) return true;
  return false;
};

function parseModalBulkPhones(rawInput, existingPhonesSet = new Set()) {
  const text = String(rawInput || '');
  if (!text.trim()) {
    return { validNumbers: [], invalidTokens: [], clientDuplicates: [] };
  }
  const segments = text.split(/[\r\n,;]+/);
  const tokens = [];
  for (const seg of segments) {
    const normalizedSeg = seg
      .replace(/(?:\+91|0091)[\s-]*([6-9]\d{4})[\s-]*(\d{5})/g, ' $1$2 ')
      .replace(/(?:\+91|0091)[\s-]*([6-9]\d{9})/g, ' $1 ')
      .replace(/\b([6-9]\d{4})[\s-](\d{5})\b/g, '$1$2');
    const parts = normalizedSeg.split(/[\t ]+/).map((s) => s.trim()).filter(Boolean);
    tokens.push(...parts);
  }
  const validNumbers = [];
  const invalidTokens = [];
  const clientDuplicates = [];
  const seen = new Set();

  for (const tok of tokens) {
    const digitsOnly = tok.replace(/\D/g, '');
    if (!digitsOnly && tok === '+91') continue;
    let clean = digitsOnly;
    if (clean.length === 12 && clean.startsWith('91')) clean = clean.slice(2);
    else if (clean.length === 11 && clean.startsWith('0')) clean = clean.slice(1);

    if (clean.length === 10 && ['6', '7', '8', '9'].includes(clean[0])) {
      if (seen.has(clean)) continue;
      seen.add(clean);
      validNumbers.push(clean);
      if (existingPhonesSet.has(clean)) {
        clientDuplicates.push(clean);
      }
    } else {
      invalidTokens.push(tok);
    }
  }
  return { validNumbers, invalidTokens, clientDuplicates };
}

const getModalCustomerKey = (c) => String(c?.id || c?.phone || c?.username || '');

function QuickBulkLeadDispatchModal({
  isOpen,
  onClose,
  customers = [],
  initialCustomerKey = '',
  existingLeads = [],
  onDispatched,
}) {
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerKey, setSelectedCustomerKey] = useState('');
  const [phonesInput, setPhonesInput] = useState('');
  const [multiLineMode, setMultiLineMode] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const phoneInputRef = useRef(null);
  const wasOpenRef = useRef(false);
  const lastInitialKeyRef = useRef('');

  // Reset form ONLY when modal transitions from closed -> open (or explicit target client changes on open).
  // NEVER reset on background `customers` polling updates while the operator is selecting/typing!
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      lastInitialKeyRef.current = '';
      return;
    }

    const justOpened = !wasOpenRef.current;
    const explicitTargetChanged =
      Boolean(initialCustomerKey) && String(initialCustomerKey) !== String(lastInitialKeyRef.current);

    if (justOpened || explicitTargetChanged) {
      wasOpenRef.current = true;
      lastInitialKeyRef.current = String(initialCustomerKey || '');
      setCustomerSearch('');
      setPhonesInput('');
      setMultiLineMode(false);
      setSubmitError('');
      setIsSubmitting(false);

      let resolvedKey = '';
      if (initialCustomerKey) {
        const matched = customers.find(
          (c) =>
            getModalCustomerKey(c) === String(initialCustomerKey) ||
            String(c?.id || '') === String(initialCustomerKey) ||
            String(c?.phone || '') === String(initialCustomerKey) ||
            String(c?.username || '') === String(initialCustomerKey)
        );
        resolvedKey = matched ? getModalCustomerKey(matched) : String(initialCustomerKey);
      }
      if (!resolvedKey && customers.length > 0) {
        resolvedKey = getModalCustomerKey(customers[0]);
      }
      setSelectedCustomerKey(resolvedKey);

      const t = setTimeout(() => {
        if (phoneInputRef.current) phoneInputRef.current.focus();
      }, 60);
      return () => clearTimeout(t);
    }

    // Edge case: if `customers` was empty at t=0 and finishes loading while selection is still blank
    if (!selectedCustomerKey && customers.length > 0) {
      setSelectedCustomerKey(getModalCustomerKey(customers[0]));
    }
  }, [isOpen, initialCustomerKey, customers, selectedCustomerKey]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => {
      const hay = [
        c.companyName,
        c.name,
        c.contactPerson,
        c.contact,
        c.username,
        c.phone,
        c.city,
        c.category,
        c.email,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [customers, customerSearch]);

  // Only auto-adjust selection to first match when the operator actively types a search filter
  useEffect(() => {
    if (!isOpen) return;
    if (!customerSearch.trim()) return;
    if (filteredCustomers.length === 0) return;
    const stillVisible = filteredCustomers.some(
      (c) =>
        getModalCustomerKey(c) === String(selectedCustomerKey) ||
        String(c?.id || '') === String(selectedCustomerKey) ||
        String(c?.phone || '') === String(selectedCustomerKey) ||
        String(c?.username || '') === String(selectedCustomerKey)
    );
    if (!stillVisible) {
      setSelectedCustomerKey(getModalCustomerKey(filteredCustomers[0]));
    }
  }, [customerSearch, filteredCustomers, isOpen, selectedCustomerKey]);

  const selectedCustomer = useMemo(() => {
    return (
      customers.find(
        (c) =>
          String(c.id) === String(selectedCustomerKey) ||
          String(c.phone) === String(selectedCustomerKey) ||
          String(c.username) === String(selectedCustomerKey) ||
          String(c.id || c.phone || c.username) === String(selectedCustomerKey)
      ) || null
    );
  }, [customers, selectedCustomerKey]);

  const isSelectedPaidToday = useMemo(() => {
    if (!selectedCustomer) return true;
    const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    if (selectedCustomer.isDeductedToday || selectedCustomer.adCampaignActive) return true;
    if (Array.isArray(selectedCustomer.bookedDates) && selectedCustomer.bookedDates.includes(todayIso)) {
      return true;
    }
    const bal = Number(selectedCustomer.balance ?? selectedCustomer.walletBalance ?? 0);
    const daily = Number(selectedCustomer.dailyAdSpend ?? selectedCustomer.dailyPacing ?? 300);
    return bal >= daily;
  }, [selectedCustomer]);

  const [dispatchMode, setDispatchMode] = useState('send'); // 'send' | 'hold'
  const lastModeCustKeyRef = useRef('');

  useEffect(() => {
    if (!isOpen || !selectedCustomerKey) return;
    if (lastModeCustKeyRef.current !== String(selectedCustomerKey)) {
      lastModeCustKeyRef.current = String(selectedCustomerKey);
      setDispatchMode(isSelectedPaidToday ? 'send' : 'hold');
    }
  }, [isOpen, selectedCustomerKey, isSelectedPaidToday]);

  const existingPhonesForSelected = useMemo(() => {
    const s = new Set();
    if (!selectedCustomer) return s;
    const sourceLeads =
      Array.isArray(existingLeads) && existingLeads.length > 0
        ? existingLeads
        : (() => {
            try {
              const raw = localStorage.getItem('growthline_all_leads');
              return raw ? JSON.parse(raw) : [];
            } catch (_) {
              return [];
            }
          })();

    const cId = String(selectedCustomer.id || '').trim();
    const cPhone = String(selectedCustomer.phone || '').replace(/\D/g, '').slice(-10);
    const cUser = String(selectedCustomer.username || '').toLowerCase().replace(/^@/, '').trim();

    for (const l of Array.isArray(sourceLeads) ? sourceLeads : []) {
      const lId = String(l.customerId || l.customer_id || '').trim();
      const lPhone = String(l.customerPhone || l.customer_phone || '').replace(/\D/g, '').slice(-10);
      const lUser = String(l.customerUsername || l.customer_username || '').toLowerCase().replace(/^@/, '').trim();
      if ((cId && lId === cId) || (cPhone && lPhone === cPhone) || (cUser && lUser === cUser)) {
        const d = String(l.phone || '').replace(/\D/g, '').slice(-10);
        if (d.length === 10) s.add(d);
      }
    }
    return s;
  }, [selectedCustomer, existingLeads]);

  const parsed = useMemo(
    () => parseModalBulkPhones(phonesInput, existingPhonesForSelected),
    [phonesInput, existingPhonesForSelected]
  );

  if (!isOpen) return null;

  const isSingleLine = !multiLineMode && !phonesInput.includes('\n');
  const canSubmit = Boolean(selectedCustomer) && parsed.validNumbers.length > 0 && !isSubmitting;

  const handleDispatch = async (e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    setSubmitError('');

    if (!selectedCustomer) {
      setSubmitError('Please select a target customer account.');
      return;
    }
    if (parsed.validNumbers.length === 0) {
      setSubmitError('Enter at least one valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.');
      return;
    }

    const finalCompany =
      selectedCustomer.companyName || selectedCustomer.name || `@${selectedCustomer.username || 'client'}`;

    setIsSubmitting(true);
    const holdInArchive = dispatchMode === 'hold';
    try {
      const res = await crmApi.createBulkLeads({
        customerId: selectedCustomer.id,
        customerPhone: selectedCustomer.phone || '',
        customerUsername: selectedCustomer.username || '',
        company: finalCompany,
        phones: parsed.validNumbers,
        holdInArchive,
        heldReason: holdInArchive
          ? !isSelectedPaidToday
            ? 'Client Unpaid Today — Held in Line-Up Archive'
            : 'Advance Lead Queued in Line-Up Archive'
          : '',
      });

      const createdList = (Array.isArray(res?.leads) ? res.leads : []).map((item) => {
        const rawDigits = String(item.phone || item.name || '').replace(/\D/g, '').slice(-10);
        return {
          ...item,
          phone: rawDigits || item.phone || '',
          displayPhone: rawDigits ? `+91 ${rawDigits}` : item.displayPhone || item.phone || '',
          name: rawDigits ? `+91 ${rawDigits}` : item.name || '—',
          read: Boolean(item.read || item.is_read || item.status === 'read'),
          is_read: Boolean(item.read || item.is_read || item.status === 'read'),
          unmasked: true,
        };
      });

      const addedCount = Number(res?.addedCount ?? createdList.length);
      const skippedDuplicates = Array.isArray(res?.skippedDuplicates) ? res.skippedDuplicates : [];

      if (addedCount === 0 && skippedDuplicates.length > 0) {
        setSubmitError(
          `Already assigned: ${skippedDuplicates.map((d) => `+91 ${d}`).join(', ')} ${
            skippedDuplicates.length === 1 ? 'was' : 'were'
          } already delivered to ${finalCompany}.`
        );
        return;
      }

      if (createdList.length > 0) {
        const createdIds = new Set(createdList.map((l) => l.id));
        try {
          const rawLeads = localStorage.getItem('growthline_all_leads');
          const prevLeads = rawLeads ? JSON.parse(rawLeads) : [];
          const updatedLeads = [
            ...createdList,
            ...(Array.isArray(prevLeads) ? prevLeads.filter((l) => !createdIds.has(l.id)) : []),
          ];
          localStorage.setItem('growthline_all_leads', JSON.stringify(updatedLeads));
          localStorage.setItem('growthline_latest_added_lead', JSON.stringify(createdList[0]));
          createdList.forEach((leadItem) => {
            window.dispatchEvent(new CustomEvent('growthline_lead_added', { detail: leadItem }));
          });
          window.dispatchEvent(new Event('storage'));
        } catch (_) {}
      }

      if (typeof onDispatched === 'function') {
        onDispatched({
          leads: createdList,
          addedCount,
          isHeld: holdInArchive || Boolean(res?.isHeld),
          skippedDuplicates,
          company: finalCompany,
          phone: createdList[0]?.phone || parsed.validNumbers[0] || '',
          leadId: createdList[0]?.id || '',
        });
      }
      onClose();
    } catch (err) {
      setSubmitError(err?.message || 'Failed to dispatch lead(s). Please check connection and retry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="sales-modal-overlay" onClick={() => !isSubmitting && onClose()}>
      <div className="sales-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560, width: '95%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                display: 'grid',
                placeItems: 'center',
                color: '#fff',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)',
                flexShrink: 0,
              }}
            >
              <Plus size={20} strokeWidth={2.5} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                Send Buyer Mobile Lead(s)
              </h3>
              <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted, #64748b)' }}>
                Instant +91 phone-only or bulk multi-number dispatch to client CRM
              </div>
            </div>
          </div>
          <button
            type="button"
            className="desk-close-btn"
            disabled={isSubmitting}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        {submitError && (
          <div
            style={{
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: '#ef4444',
              padding: '10px 14px',
              borderRadius: 10,
              fontSize: '0.83rem',
              fontWeight: 700,
              marginBottom: 14,
            }}
          >
            {submitError}
          </div>
        )}

        <form onSubmit={handleDispatch}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
            {/* 1. Searchable Target Customer Selector */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8, flexWrap: 'wrap' }}>
                <label className="desk-form-label" style={{ fontWeight: 800, fontSize: '0.84rem', color: 'var(--adm-text-primary, #0f172a)', margin: 0 }}>
                  Target Customer Account <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--adm-text-muted, #64748b)' }}>
                  {customerSearch.trim()
                    ? `${filteredCustomers.length} of ${customers.length} matching`
                    : `${customers.length} registered clients`}
                </span>
              </div>

              {/* Live Search Filter Input right above selector */}
              <div style={{ position: 'relative', marginBottom: 8 }}>
                <Search
                  size={14}
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--adm-text-muted, #64748b)',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  type="text"
                  className="desk-form-input"
                  placeholder="Quick filter client by company, @username, +91 phone, or city..."
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  style={{
                    padding: '8px 32px 8px 34px',
                    fontSize: '0.84rem',
                    borderRadius: 8,
                    width: '100%',
                    boxSizing: 'border-box',
                    background: 'var(--adm-bg-subtle, #f8fafc)',
                    borderColor: 'var(--adm-border-strong, #cbd5e1)',
                  }}
                />
                {customerSearch && (
                  <button
                    type="button"
                    onClick={() => setCustomerSearch('')}
                    style={{
                      position: 'absolute',
                      right: 8,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--adm-text-muted, #64748b)',
                      cursor: 'pointer',
                      fontWeight: 800,
                      fontSize: '0.8rem',
                    }}
                    title="Clear search"
                  >
                    ✕
                  </button>
                )}
              </div>

              <select
                className="desk-form-input"
                required
                value={selectedCustomerKey}
                onChange={(e) => setSelectedCustomerKey(e.target.value)}
                style={{
                  padding: '10px 12px',
                  fontSize: '0.9rem',
                  fontWeight: 700,
                  color: 'var(--adm-text-primary, #0f172a)',
                  borderColor: 'var(--adm-border-strong, #cbd5e1)',
                  borderRadius: 10,
                  width: '100%',
                  background: 'var(--adm-bg-card, #ffffff)',
                  cursor: 'pointer',
                }}
              >
                {filteredCustomers.length === 0 ? (
                  <option value="">
                    {customers.length === 0
                      ? '-- No registered customer accounts yet --'
                      : `-- No clients match "${customerSearch}" --`}
                  </option>
                ) : (
                  filteredCustomers.map((c) => {
                    const key = String(c.id || c.phone || c.username);
                    const compDisplay = c.companyName || c.name || `@${c.username}`;
                    const phoneDisplay = c.phone ? `+91 ${c.phone}` : '';
                    const paidStatus =
                      c.paymentStatus === 'paid' || Number(c.balance || c.walletBalance || 0) > 0
                        ? 'ACTIVE ✓'
                        : 'PENDING';
                    return (
                      <option key={key} value={key}>
                        🏢 {compDisplay} {phoneDisplay ? `(${phoneDisplay})` : ''} {c.username ? `• @${c.username}` : ''} [{paidStatus}]
                      </option>
                    );
                  })
                )}
              </select>

              {/* Client Payment Status + 2-Stage Delivery Mode Toggle (Line-Up Archive vs Live Send) */}
              {selectedCustomer && (
                <div
                  style={{
                    marginTop: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: isSelectedPaidToday
                      ? 'rgba(16, 185, 129, 0.08)'
                      : 'rgba(245, 158, 11, 0.12)',
                    border: `1px solid ${isSelectedPaidToday ? 'rgba(16, 185, 129, 0.35)' : 'rgba(245, 158, 11, 0.45)'}`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                    <span
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        color: isSelectedPaidToday ? '#059669' : '#b45309',
                      }}
                    >
                      {isSelectedPaidToday
                        ? `🟢 Paid / Funded Today (Bal: ₹${Number(selectedCustomer.balance ?? selectedCustomer.walletBalance ?? 0).toLocaleString('en-IN')})`
                        : `🔴 Unpaid Today (Bal: ₹${Number(selectedCustomer.balance ?? selectedCustomer.walletBalance ?? 0).toLocaleString('en-IN')}) — Hold Recommended!`}
                    </span>
                    {Number(selectedCustomer.heldLeadsCount || 0) > 0 && (
                      <span style={{ fontSize: '0.71rem', fontWeight: 800, color: '#b45309' }}>
                        📦 {selectedCustomer.heldLeadsCount} already in Line-Up
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => setDispatchMode('hold')}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        border: dispatchMode === 'hold' ? '2px solid #d97706' : '1px solid var(--adm-border-strong, #cbd5e1)',
                        background: dispatchMode === 'hold' ? '#fef3c7' : 'var(--adm-bg-card, #ffffff)',
                        color: dispatchMode === 'hold' ? '#92400e' : 'var(--adm-text-body, #475569)',
                        textAlign: 'left',
                      }}
                    >
                      <div>📦 Hold in Line-Up Archive</div>
                      <div style={{ fontSize: '0.66rem', fontWeight: 600, opacity: 0.85, marginTop: 2 }}>
                        Hidden from client • Auto-unlocks when paid
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDispatchMode('send')}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        border: dispatchMode === 'send' ? '2px solid #059669' : '1px solid var(--adm-border-strong, #cbd5e1)',
                        background: dispatchMode === 'send' ? '#ecfdf5' : 'var(--adm-bg-card, #ffffff)',
                        color: dispatchMode === 'send' ? '#065f46' : 'var(--adm-text-body, #475569)',
                        textAlign: 'left',
                      }}
                    >
                      <div>🚀 Send Live to User Now</div>
                      <div style={{ fontSize: '0.66rem', fontWeight: 600, opacity: 0.85, marginTop: 2 }}>
                        Appears immediately in client My Leads
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Phone-Only (+ Bulk Multi-Number Paste) Input */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8, flexWrap: 'wrap' }}>
                <label className="desk-form-label" style={{ fontWeight: 800, fontSize: '0.84rem', color: 'var(--adm-text-primary, #0f172a)', margin: 0 }}>
                  Buyer 10-Digit Mobile Number(s) <span style={{ color: '#ef4444' }}>*</span>
                </label>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setMultiLineMode((v) => !v)}
                    style={{
                      border: '1px solid var(--adm-border, #e2e8f0)',
                      background: 'var(--adm-bg-subtle, #f8fafc)',
                      color: 'var(--adm-text-body, #475569)',
                      borderRadius: 6,
                      padding: '2px 8px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {multiLineMode ? '📋 Multi-Line' : '⚡ Enter = Send'}
                  </button>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      color:
                        parsed.validNumbers.length > 0
                          ? 'var(--adm-soft-emerald-text, #059669)'
                          : phonesInput.trim()
                            ? 'var(--adm-soft-rose-text, #e11d48)'
                            : 'var(--adm-text-muted, #64748b)',
                      background:
                        parsed.validNumbers.length > 0
                          ? 'var(--adm-soft-emerald-bg, #ecfdf5)'
                          : phonesInput.trim()
                            ? 'var(--adm-soft-rose-bg, #fff1f2)'
                            : 'var(--adm-bg-muted, #f1f5f9)',
                      padding: '2px 9px',
                      borderRadius: 9999,
                      border: `1px solid ${
                        parsed.validNumbers.length > 0
                          ? 'var(--adm-soft-emerald-border, #a7f3d0)'
                          : phonesInput.trim()
                            ? 'var(--adm-soft-rose-border, #fecdd3)'
                            : 'var(--adm-border, #e2e8f0)'
                      }`,
                    }}
                  >
                    {parsed.validNumbers.length > 0
                      ? `✓ ${parsed.validNumbers.length} valid ${parsed.validNumbers.length === 1 ? 'number' : 'numbers'} ready`
                      : phonesInput.trim()
                        ? '0 valid numbers'
                        : '1 or bulk paste'}
                  </span>
                </div>
              </div>

              <textarea
                ref={phoneInputRef}
                rows={isSingleLine ? 2 : Math.min(6, Math.max(4, phonesInput.split('\n').length + 1))}
                className="desk-form-input"
                placeholder="Type 10-digit mobile (e.g. 9876543210) or paste multiple numbers separated by comma, space, or newline..."
                value={phonesInput}
                onChange={(e) => setPhonesInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    if ((e.ctrlKey || e.metaKey) && canSubmit) {
                      e.preventDefault();
                      handleDispatch(e);
                      return;
                    }
                    if (isSingleLine && !e.shiftKey) {
                      e.preventDefault();
                      if (canSubmit) handleDispatch(e);
                    }
                  }
                }}
                style={{
                  fontFamily: 'monospace',
                  fontSize: '1rem',
                  fontWeight: 800,
                  letterSpacing: '0.03em',
                  padding: '10px 12px',
                  width: '100%',
                  boxSizing: 'border-box',
                  resize: 'vertical',
                  borderColor:
                    parsed.validNumbers.length > 0
                      ? '#10b981'
                      : phonesInput.trim() && parsed.invalidTokens.length > 0
                        ? '#ef4444'
                        : 'var(--adm-border-strong, #cbd5e1)',
                }}
              />

              {parsed.clientDuplicates.length > 0 && (
                <div
                  style={{
                    marginTop: 6,
                    padding: '6px 10px',
                    borderRadius: 8,
                    background: 'var(--adm-soft-amber-bg, #fffbeb)',
                    border: '1px solid var(--adm-soft-amber-border, #fde68a)',
                    color: 'var(--adm-soft-amber-text, #b45309)',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <AlertTriangle size={13} style={{ flexShrink: 0 }} />
                  <span>
                    Already assigned ({parsed.clientDuplicates.length}):{' '}
                    <strong style={{ fontFamily: 'monospace' }}>
                      {parsed.clientDuplicates.slice(0, 4).map((d) => `+91 ${d}`).join(', ')}
                    </strong>{' '}
                    (will be skipped automatically)
                  </span>
                </div>
              )}

              {parsed.invalidTokens.length > 0 && (
                <div style={{ marginTop: 5, fontSize: '0.74rem', color: '#ef4444', fontWeight: 700 }}>
                  Invalid format ignored ({parsed.invalidTokens.slice(0, 3).join(', ')}) — must be 10 digits starting with 6, 7, 8, or 9.
                </div>
              )}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
              marginTop: 18,
              paddingTop: 14,
              borderTop: '1px solid var(--adm-border-subtle, #f1f5f9)',
            }}
          >
            <button
              type="button"
              className="sales-btn-secondary"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="sales-btn-primary"
              disabled={!canSubmit}
              style={{
                background: canSubmit
                  ? dispatchMode === 'hold'
                    ? 'linear-gradient(135deg, #d97706 0%, #f59e0b 100%)'
                    : 'linear-gradient(135deg, #059669 0%, #10b981 100%)'
                  : '#94a3b8',
                borderColor: canSubmit ? (dispatchMode === 'hold' ? '#d97706' : '#059669') : '#94a3b8',
                cursor: canSubmit ? 'pointer' : 'not-allowed',
                padding: '10px 22px',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Send size={15} />
              {isSubmitting
                ? dispatchMode === 'hold'
                  ? 'Saving to Line-Up...'
                  : 'Sending...'
                : dispatchMode === 'hold'
                  ? parsed.validNumbers.length > 1
                    ? `📦 Hold ${parsed.validNumbers.length} Leads in Line-Up`
                    : '📦 Hold Lead in Line-Up'
                  : parsed.validNumbers.length > 1
                    ? `+ Send ${parsed.validNumbers.length} Leads Now`
                    : '+ Send Lead(s) Now'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ==========================================================================
   DESK 1: CUSTOMER REGISTRATIONS (Real Intake from http://localhost:5173/#register)
   ========================================================================== */
export function CustomerRegistrationsDesk({ customers: propsCustomers = [], setCustomers, initialSubView = 'all' }) {
  const customers = useMemo(() => (propsCustomers || []).filter((c) => !isTestUser(c)), [propsCustomers]);
  const [filter, setFilter] = useState(initialSubView || 'all');
  const [search, setSearch] = useState('');
  const [selectedCust, setSelectedCust] = useState(null);
  const [addMoneyCust, setAddMoneyCust] = useState(null);
  const [remarkCust, setRemarkCust] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isAddLeadModalOpen, setIsAddLeadModalOpen] = useState(false);
  const [addLeadTargetKey, setAddLeadTargetKey] = useState('');
  const [leadSuccessToast, setLeadSuccessToast] = useState(null);

  useEffect(() => {
    if (initialSubView) {
      setFilter(initialSubView);
    }
  }, [initialSubView]);

  const handleToggleCustomerPassword = async () => {
    if (showPassword) {
      setShowPassword(false);
      setPasswordError('');
      return;
    }

    if (selectedCust?.password && !/^[\u2022*]+$/.test(selectedCust.password)) {
      setShowPassword(true);
      return;
    }

    setPasswordLoading(true);
    setPasswordError('');
    try {
      const token = adminAuthApi.getToken();
      if (!token) throw new Error('Your admin session has expired. Please sign in again.');
      // The backend password lookup accepts a phone number or username, not the CRM row ID.
      const identifier = encodeURIComponent(selectedCust.phone || selectedCust.username || selectedCust.id);
      const response = await fetch(`/api/admin/customer-password/${identifier}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok || !data.ok || !data.password) {
        throw new Error(data.error || 'Could not retrieve this customer password.');
      }
      const updatedCustomer = { ...selectedCust, password: data.password };
      setSelectedCust(updatedCustomer);
      setCustomers((prev) => prev.map((customer) =>
        customer.id === updatedCustomer.id ? { ...customer, password: data.password } : customer
      ));
      setShowPassword(true);
    } catch (error) {
      setPasswordError(error.message || 'Could not retrieve this customer password.');
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleOpenAddLead = (compOrCust) => {
    let matched = null;
    if (typeof compOrCust === 'object' && compOrCust !== null) {
      matched = compOrCust;
    } else if (typeof compOrCust === 'string' && compOrCust) {
      matched = customers.find(
        (c) =>
          c.id === compOrCust ||
          c.phone === compOrCust ||
          c.username === compOrCust ||
          (c.companyName && c.companyName.toLowerCase() === compOrCust.toLowerCase()) ||
          (c.name && c.name.toLowerCase() === compOrCust.toLowerCase())
      );
    }
    if (!matched && customers.length > 0) {
      matched = customers[0];
    }
    setAddLeadTargetKey(matched ? String(matched.id || matched.phone || matched.username || '') : '');
    setIsAddLeadModalOpen(true);
  };

  const [newCust, setNewCust] = useState({
    username: '',
    companyName: '',
    contactName: '',
    phone: '',
    email: '',
    city: 'Ahmedabad',
    category: 'IT & Software',
    password: 'Password123!',
    deposit: 0,
  });

  // KPI Calculations based strictly on real registered accounts
  const totalCount = customers.length;
  const paidCount = customers.filter((c) => c.paymentStatus === 'paid').length;
  const pendingPaymentCount = customers.filter((c) => c.paymentStatus !== 'paid').length;
  const profileCompleteCount = customers.filter((c) => c.profileStatus === 'complete' || (c.kycPercent || 0) >= 100 || c.verified).length;
  const profileIncompleteCount = customers.filter((c) => c.profileStatus !== 'complete' && (c.kycPercent || 0) < 100 && !c.verified).length;
  const kycCompleteCount = profileCompleteCount;
  const followUpsDueCount = customers.filter((c) => getCustomerFollowUpState(c).urgency !== 'none').length;
  const withRemarksCount = customers.filter((c) => getCustomerFollowUpState(c).hasRemark).length;

  const handleRemarkCustomerUpdated = (updatedCust) => {
    if (!updatedCust) return;
    if (setCustomers) {
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === updatedCust.id || c.phone === updatedCust.phone ? { ...c, ...updatedCust } : c
        )
      );
    }
    setRemarkCust((prev) =>
      prev && (prev.id === updatedCust.id || prev.phone === updatedCust.phone)
        ? { ...prev, ...updatedCust }
        : prev
    );
    if (selectedCust && (selectedCust.id === updatedCust.id || selectedCust.phone === updatedCust.phone)) {
      setSelectedCust((prev) => ({ ...prev, ...updatedCust }));
    }
  };

  const filtered = customers.filter((c) => {
    const q = search.toLowerCase();
    const matchSearch =
      (c.username && c.username.toLowerCase().includes(q)) ||
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.contact && c.contact.toLowerCase().includes(q)) ||
      (c.phone && c.phone.includes(q)) ||
      (c.email && c.email.toLowerCase().includes(q)) ||
      (c.city && c.city.toLowerCase().includes(q)) ||
      (c.latestSalesRemark && c.latestSalesRemark.toLowerCase().includes(q));

    if (!matchSearch) return false;
    if (filter === 'payment_pending') return c.paymentStatus !== 'paid';
    if (filter === 'payment_paid') return c.paymentStatus === 'paid';
    if (filter === 'profile_incomplete') return c.profileStatus !== 'complete' && (c.kycPercent || 0) < 100 && !c.verified;
    if (filter === 'profile_complete') return c.profileStatus === 'complete' || (c.kycPercent || 0) >= 100 || c.verified;
    if (filter === 'followup_due') return getCustomerFollowUpState(c).urgency !== 'none';
    if (filter === 'has_remarks') return getCustomerFollowUpState(c).hasRemark;
    if (filter === 'active') return c.status === 'active';
    if (filter === 'suspended') return c.status === 'suspended';
    return true;
  });

  // Handlers
  const handleToggleStatus = (id) => {
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const nextStatus = c.status === 'active' ? 'suspended' : 'active';
        return { ...c, status: nextStatus };
      })
    );
  };

  const handleToggleProfile = (id) => {
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const isComp = c.profileStatus === 'complete';
        const nextProfile = isComp ? 'incomplete' : 'complete';
        const nextKyc = isComp ? 25 : 100;
        try {
          crmApi.patchCustomer(c.id, { profileStatus: nextProfile, kycPercent: nextKyc });
        } catch (e) { }
        return { ...c, profileStatus: nextProfile, kycPercent: nextKyc, verified: nextProfile === 'complete' };
      })
    );
  };

  const handleTogglePayment = (id) => {
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const isPaid = c.paymentStatus === 'paid';
        const nextPayment = isPaid ? 'pending' : 'paid';
        const nextBal = isPaid ? 0 : (c.balance > 0 ? c.balance : 3000);
        try {
          crmApi.patchCustomer(c.id, { paymentStatus: nextPayment, balance: nextBal });
        } catch (e) { }
        return {
          ...c,
          paymentStatus: nextPayment,
          balance: nextBal,
          runwayDays: Math.floor(nextBal / 300),
          amountPaid: isPaid ? 0 : 3540,
        };
      })
    );
  };

  const handleAdvanceKyc = (id) => {
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const nextKyc = Math.min(100, (c.kycPercent || 0) + 25);
        const nextProfile = nextKyc >= 75 ? 'complete' : c.profileStatus;
        try {
          crmApi.patchCustomer(c.id, { profileStatus: nextProfile, kycPercent: nextKyc });
        } catch (e) { }
        return { ...c, kycPercent: nextKyc, profileStatus: nextProfile, verified: nextProfile === 'complete' };
      })
    );
  };

  const handleDeleteCustomer = async (cust) => {
    if (!cust) return;
    const custId = cust.id || cust.phone || cust.username;
    const displayName = cust.companyName || cust.name || cust.contact || `@${cust.username}`;
    const displayPhone = cust.phone || 'N/A';
    const displayUsername = cust.username || '';

    const confirmResult = await Swal.fire({
      title: 'Permanently Delete Customer?',
      html: `
        <div style="text-align: left; font-size: 0.90rem; line-height: 1.7; color: #334155;">
          <p style="margin-bottom: 10px; color: #dc2626; font-weight: 700;">
            ⚠️ This will permanently erase this customer and all their data:
          </p>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin-bottom: 12px;">
            <div>Account: <strong style="color: #0f172a;">@${displayUsername}</strong> (${displayName})</div>
            <div>Phone: <strong style="color: #0f172a;">+91 ${displayPhone}</strong></div>
            <div>Workspace ID: <code>${cust.id}</code></div>
          </div>
          <p style="font-size: 0.82rem; color: #64748b; margin: 0;">
            Includes: Wallet balances, transaction ledger, active campaigns, leads, invoices, and verification history. This cannot be undone.
          </p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Delete All Data',
      cancelButtonText: 'Cancel',
      focusCancel: true,
    });

    if (!confirmResult.isConfirmed) return;

    try {
      await crmApi.deleteCustomer(custId);

      setCustomers((prev) =>
        prev.filter((c) => c.id !== cust.id && c.phone !== cust.phone && c.username !== cust.username)
      );

      if (selectedCust?.id === cust.id || selectedCust?.phone === cust.phone) {
        setSelectedCust(null);
      }

      Swal.fire({
        icon: 'success',
        title: 'Customer Data Erased',
        text: `Customer @${displayUsername} and all associated records have been permanently removed.`,
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (err) {
      console.error('Delete customer error:', err);
      Swal.fire({
        icon: 'error',
        title: 'Failed to Delete',
        text: err.message || 'An error occurred while deleting customer data.',
        confirmButtonColor: '#4f46e5',
      });
    }
  };

  const handleAddCustomer = (e) => {
    e.preventDefault();
    if (!newCust.phone || !newCust.username) return;
    const added = {
      id: `cust_reg_${newCust.phone.trim()}`,
      username: newCust.username.trim(),
      name: newCust.companyName.trim() || `${newCust.username.trim()} Tech`,
      contact: newCust.contactName.trim() || newCust.username.trim(),
      phone: newCust.phone.trim(),
      email: newCust.email.trim() || `contact@${newCust.username.trim()}.example`,
      passwordMasked: '••••••••••••',
      city: newCust.city.trim() || 'Ahmedabad',
      category: newCust.category || 'IT & Software',
      status: 'active',
      profileStatus: 'incomplete',
      kycPercent: 25,
      paymentStatus: Number(newCust.deposit) > 0 ? 'paid' : 'pending',
      amountPaid: Number(newCust.deposit) || 0,
      dailyPacing: 300,
      balance: Number(newCust.deposit) || 0,
      runwayDays: Math.floor((Number(newCust.deposit) || 0) / 300),
      verified: false,
      isSelfRegistered: true,
      registeredAt: getLiveNowFormatted(),
      registeredFrom: 'https://admafia.marketing/register',
    };
    setCustomers((prev) => [added, ...prev.filter(c => c.phone !== added.phone)]);
    crmApi
      .registerCustomer({
        username: added.username,
        phone: added.phone,
        email: added.email,
        password: newCust.password || 'Password123!',
        companyName: added.name,
        contactPerson: added.contact,
        city: added.city,
        category: added.category,
        deposit: added.balance,
      })
      .then(() => crmApi.syncStateFromPostgres())
      .catch(() => { });
    setIsAddModalOpen(false);
    setNewCust({
      username: '',
      companyName: '',
      contactName: '',
      phone: '',
      email: '',
      city: 'Ahmedabad',
      category: 'IT & Software',
      password: 'Password123!',
      deposit: 0,
    });
  };

  return (
    <div className="desk-page-container">
      {/* Header */}
      <div className="desk-header">
        <div>
          <div className="desk-breadcrumb">SUB ADMIN &amp; SUPPORT OPERATIONS / DESK 01</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h1 className="desk-title">Customer Registrations</h1>
            <span className="desk-pill pill-indigo" style={{ fontWeight: 800 }}>
              Live Registered Accounts
            </span>
          </div>
          <p className="desk-subtitle">
            Live directory of verified client registrations from <code>/register</code>. Displays authoritative intake details (Username, Mobile, Work Email, Password, Profile &amp; KYC Audit Progress, and Payment Status).
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="sales-btn-primary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              fontWeight: 800,
              boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)',
            }}
            onClick={() => setIsAddModalOpen(true)}
            title="Register a new client account directly from Sales (₹0 Top-Up Required)"
          >
            <UserPlus size={16} strokeWidth={2.3} /> + Add User / Register
          </button>

          <button
            type="button"
            className="sales-btn-primary"
            style={{
              background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
              borderColor: '#059669',
              color: '#ffffff',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7
            }}
            onClick={() => handleOpenAddLead()}
          >
            <Plus size={16} strokeWidth={2.5} /> Add Lead
          </button>
        </div>
      </div>

      {/* Lead Dispatched Celebration Banner */}
      {leadSuccessToast && (
        <div style={{
          background: 'linear-gradient(135deg, #065f46 0%, #047857 100%)',
          color: '#ffffff',
          borderRadius: 14,
          padding: '16px 20px',
          marginBottom: 16,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 10px 25px rgba(5, 150, 105, 0.25)',
          border: '1px solid #10b981',
          flexWrap: 'wrap',
          gap: 12,
          animation: 'modal-pop-in 0.2s ease'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              background: 'var(--adm-soft-emerald-bg, #ecfdf5)',
              color: '#059669',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 900
            }}>
              ✓
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>
                {leadSuccessToast.addedCount > 1
                  ? `${leadSuccessToast.addedCount} Buyer Mobile Leads Dispatched!`
                  : 'Lead Dispatched Successfully!'}
              </div>
              <div style={{ fontSize: '0.84rem', color: '#d1fae5', marginTop: 2 }}>
                {leadSuccessToast.addedCount > 1 ? (
                  <>
                    <strong style={{ color: '#fff' }}>{leadSuccessToast.addedCount} verified +91 numbers</strong> have been assigned to{' '}
                    <strong style={{ color: '#fff' }}>{leadSuccessToast.company}</strong>
                    {leadSuccessToast.skippedDuplicates?.length > 0
                      ? ` (${leadSuccessToast.skippedDuplicates.length} duplicate skipped)`
                      : ''}{' '}
                    and are live in their Customer CRM.
                  </>
                ) : (
                  <>
                    Phone <strong style={{ color: '#fff' }}>+91 {leadSuccessToast.phone}</strong> has been assigned to{' '}
                    <strong style={{ color: '#fff' }}>{leadSuccessToast.company}</strong> and is live in their Customer CRM.
                  </>
                )}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <a
              href="/app/lead#app/lead"
              target="_blank"
              rel="noreferrer"
              style={{
                background: 'var(--adm-bg-card, #ffffff)',
                color: 'var(--adm-soft-emerald-text, #047857)',
                fontWeight: 800,
                fontSize: '0.86rem',
                padding: '9px 18px',
                borderRadius: 9999,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                boxShadow: '0 4px 10px rgba(0,0,0,0.1)'
              }}
            >
              <span>View in Customer CRM (/app/lead#app/lead)</span>
              <ExternalLink size={14} />
            </a>
            <button
              type="button"
              onClick={() => setLeadSuccessToast(null)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#a7f3d0',
                cursor: 'pointer',
                fontWeight: 800,
                fontSize: '1.2rem',
                padding: '4px 8px'
              }}
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* KPI Quad Grid */}
      <div className="desk-kpi-grid">
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">TOTAL REGISTERED</div>
          <div className="desk-kpi-val text-indigo">{totalCount}</div>
          <div className="desk-kpi-sub">Accounts captured from #register</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">PAYMENT DONE</div>
          <div className="desk-kpi-val text-emerald">{paidCount}</div>
          <div className="desk-kpi-sub">Commercial package funded</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">PAYMENT PENDING</div>
          <div className="desk-kpi-val text-amber">{pendingPaymentCount}</div>
          <div className="desk-kpi-sub">Awaiting checkout / bank transfer</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">PROFILE COMPLETE</div>
          <div className="desk-kpi-val text-emerald">{profileCompleteCount}</div>
          <div className="desk-kpi-sub">{profileIncompleteCount} incomplete profiles</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="desk-filter-bar">
        <div className="desk-tabs">
          <button type="button" className={`desk-tab ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
            All Registered ({totalCount})
          </button>
          <button type="button" className={`desk-tab ${filter === 'payment_pending' ? 'active' : ''}`} onClick={() => setFilter('payment_pending')}>
            ⏳ Payment Pending ({pendingPaymentCount})
          </button>
          <button type="button" className={`desk-tab ${filter === 'payment_paid' ? 'active' : ''}`} onClick={() => setFilter('payment_paid')}>
            ✓ Payment Done ({paidCount})
          </button>
          <button type="button" className={`desk-tab ${filter === 'profile_complete' ? 'active' : ''}`} onClick={() => setFilter('profile_complete')}>
            ✓ Profile Complete ({profileCompleteCount})
          </button>
          <button type="button" className={`desk-tab ${filter === 'profile_incomplete' ? 'active' : ''}`} onClick={() => setFilter('profile_incomplete')}>
            ⏳ Profile Incomplete ({profileIncompleteCount})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'followup_due' ? 'active' : ''}`}
            onClick={() => setFilter('followup_due')}
            style={
              followUpsDueCount > 0 && filter !== 'followup_due'
                ? {
                    background: 'var(--adm-soft-amber-bg, #fffbeb)',
                    color: 'var(--adm-soft-amber-text, #b45309)',
                    borderColor: 'var(--adm-soft-amber-border, #fde68a)',
                    fontWeight: 800,
                  }
                : undefined
            }
          >
            📅 Follow-ups Due ({followUpsDueCount})
          </button>
          <button type="button" className={`desk-tab ${filter === 'has_remarks' ? 'active' : ''}`} onClick={() => setFilter('has_remarks')}>
            📝 With Remarks ({withRemarksCount})
          </button>
        </div>
        <div className="desk-search-wrap">
          <Search size={16} className="desk-search-icon" />
          <input
            type="text"
            className="desk-search-input"
            placeholder="Search by username, mobile, email, city, remark..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Table */}
      <div className="desk-table-card">
        <SmartTable
          title="Customer Registrations"
          exportFilename="sales-customers"
          defaultPageSize={10}
        >
        <table className="desk-table">
          <thead>
            <tr>
              <th>Username &amp; Workspace</th>
              <th>Mobile Number (10 Digits)</th>
              <th>Work Email Address</th>
              <th>Profile Status</th>
              <th>Payment Status</th>
              <th>Wallet / Runway</th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '36px', color: 'var(--adm-text-muted, #64748b)' }}>
                  No customer registrations match your filter. Register a new user at{' '}
                  <a href="/register" style={{ color: '#4f46e5', fontWeight: 700 }}>
                    /register
                  </a>
                </td>
              </tr>
            ) : (
              filtered.map((c) => {
                const identity = resolveCustomerIdentity(c);
                return (
                  <tr key={c.id}>
                    {/* 1. Username & Workspace */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontWeight: 800, color: '#4f46e5', background: 'var(--adm-soft-indigo-bg, #eef2ff)', padding: '2px 8px', borderRadius: 6, fontSize: '0.84rem' }}>
                          @{identity.username || c.username || 'user'}
                        </span>
                        <span className="desk-pill" style={{ background: 'var(--adm-soft-emerald-bg, #ecfdf5)', color: 'var(--adm-soft-emerald-text, #065f46)', border: '1px solid var(--adm-soft-emerald-border, #a7f3d0)', fontSize: '0.68rem', fontWeight: 800, padding: '1px 6px' }}>
                          🌐 /register
                        </span>
                      </div>
                      <div style={{ fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)', marginTop: 3, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span>{identity.displayName}</span>
                        {((c.balance || 0) < (c.dailyPacing || 300) || (c.runwayDays || 0) <= 1) && (
                          <span className="desk-pill pill-rose" style={{ fontSize: '0.62rem', padding: '1px 6px', fontWeight: 800 }}>
                            ⚠️ Low Balance
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted, #64748b)' }}>
                        {c.city ? `${c.city} • ` : ''}Registered: {formatIndianDateTime(c.registeredAt, c.registeredAtRaw || c.registered_at)}
                      </div>
                      <SalesRemarkInlineBadge customer={c} onOpen={setRemarkCust} />
                    </td>

                    {/* 2. Mobile Number (10 Digits) */}
                    <td>
                      <div style={{ fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: '0.82rem', whiteSpace: 'nowrap', letterSpacing: '-0.01em' }}>
                        +91 {c.phone}
                      </div>
                      <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                        <a
                          href={`tel:${c.phone}`}
                          className="desk-action-btn"
                          style={{ padding: '2px 6px', fontSize: '0.7rem', textDecoration: 'none' }}
                          title="Direct Call"
                        >
                          <Phone size={11} /> Call
                        </a>
                        <a
                          href={`https://wa.me/91${c.phone}?text=Hello%20${encodeURIComponent(c.contact || c.username)},%20Ad%20Mafia%20Support%20here%20regarding%20your%20registered%20workspace.`}
                          target="_blank"
                          rel="noreferrer"
                          className="desk-action-btn"
                          style={{ padding: '2px 6px', fontSize: '0.7rem', textDecoration: 'none' }}
                          title="WhatsApp Direct"
                        >
                          <MessageSquare size={11} /> Chat
                        </a>
                      </div>
                    </td>

                    {/* 3. Work Email Address */}
                    <td>
                      <div style={{ fontSize: '0.84rem', color: 'var(--adm-text-body, #334155)' }}>
                        <a href={`mailto:${c.email}`} style={{ color: 'var(--adm-text-primary, #0f172a)', textDecoration: 'none', fontWeight: 600 }}>
                          {c.email}
                        </a>
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>{identity.contactPerson}</div>
                    </td>

                    {/* 4. Profile Status (Single Column - 100% Automatic) */}
                    <td>
                      {c.profileStatus === 'complete' || (c.kycPercent || 0) >= 100 || c.verified ? (
                        <div>
                          <span
                            className="desk-pill pill-emerald"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', fontSize: '0.78rem', fontWeight: 800 }}
                          >
                            ✓ Complete
                          </span>
                          <div style={{ fontSize: '0.72rem', color: '#059669', fontWeight: 700, marginTop: 3 }}>
                            100% KYC Verified
                          </div>
                        </div>
                      ) : (
                        <div>
                          <span
                            className="desk-pill pill-amber"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', fontSize: '0.78rem', fontWeight: 800 }}
                          >
                            ⏳ Incomplete
                          </span>
                          <div style={{ fontSize: '0.72rem', color: '#d97706', fontWeight: 600, marginTop: 3 }}>
                            Registration Pending
                          </div>
                        </div>
                      )}
                    </td>

                    {/* 5. Payment Status (Automatic - Zero Manual Buttons) */}
                    <td>
                      <span className={`desk-pill ${c.paymentStatus === 'paid' || (c.balance || 0) > 0 ? 'pill-emerald' : 'pill-rose'}`}>
                        {c.paymentStatus === 'paid' || (c.balance || 0) > 0 ? '✓ Paid' : '⏳ Pending'}
                      </span>
                      <div style={{ fontSize: '0.72rem', color: c.paymentStatus === 'paid' || (c.balance || 0) > 0 ? '#059669' : '#d97706', fontWeight: 700, marginTop: 3 }}>
                        {c.paymentStatus === 'paid' || (c.balance || 0) > 0 ? `Settled (${formatINR(c.amountPaid || c.balance || 0)})` : 'Awaiting Payment'}
                      </div>
                    </td>

                    {/* 8. Wallet / Runway */}
                    <td>
                      <div style={{ fontWeight: 800, color: ((c.balance || 0) >= (c.dailyPacing || 300) && (c.runwayDays || 0) > 1) ? 'var(--adm-text-primary, #0f172a)' : '#e11d48' }}>
                        {formatINR(c.balance || 0)}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: ((c.balance || 0) >= (c.dailyPacing || 300) && (c.runwayDays || 0) > 1) ? '#059669' : '#e11d48', fontWeight: 700 }}>
                        {c.runwayDays || 0} Days @ ₹{c.dailyPacing || 300}/d
                      </div>
                      {((c.balance || 0) < (c.dailyPacing || 300) || (c.runwayDays || 0) <= 1) && (
                        <div style={{ marginTop: 4 }}>
                          <span className="desk-pill pill-rose" style={{ fontSize: '0.64rem', padding: '1px 6px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <AlertTriangle size={10} /> ⚠️ Balance is Low
                          </span>
                        </div>
                      )}
                    </td>

                    {/* 9. Status */}
                    <td>
                      <span className={`desk-pill ${c.status === 'active' ? 'pill-emerald' : 'pill-rose'}`}>
                        {c.status === 'active' ? 'Active' : 'Suspended'}
                      </span>
                    </td>

                    {/* 10. Actions */}
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <a
                          href={buildCustomerLeadHref(c, 'add', 'customers')}
                          onClick={(e) => navigateToCustomerLeadPage(c, 'add', 'customers', e)}
                          className="desk-action-btn"
                          style={{
                            textDecoration: 'none',
                            background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                            borderColor: '#059669',
                            color: '#ffffff',
                            fontWeight: 800,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                          title={`Add lead directly to ${identity.displayName}`}
                        >
                          <Plus size={13} strokeWidth={2.5} /> Add Lead
                        </a>
                        <a
                          href={buildCustomerLeadHref(c, 'history', 'customers')}
                          onClick={(e) => navigateToCustomerLeadPage(c, 'history', 'customers', e)}
                          className="desk-action-btn"
                          style={{
                            textDecoration: 'none',
                            background: 'var(--adm-soft-indigo-bg, #eef2ff)',
                            borderColor: 'var(--adm-soft-indigo-border, #c7d2fe)',
                            color: 'var(--adm-soft-indigo-text, #4f46e5)',
                            fontWeight: 800,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                          title={`View all leads assigned till yet to ${identity.displayName}`}
                        >
                          <Layers size={13} /> Assigned Leads
                        </a>
                        <button
                          type="button"
                          className="desk-action-btn"
                          onClick={() => setRemarkCust(c)}
                          style={{
                            background:
                              getCustomerFollowUpState(c).urgency === 'overdue'
                                ? 'var(--adm-soft-rose-bg, #fff1f2)'
                                : getCustomerFollowUpState(c).urgency !== 'none'
                                  ? 'var(--adm-soft-amber-bg, #fffbeb)'
                                  : 'var(--adm-bg-subtle, #f8fafc)',
                            borderColor:
                              getCustomerFollowUpState(c).urgency === 'overdue'
                                ? 'var(--adm-soft-rose-border, #fecdd3)'
                                : getCustomerFollowUpState(c).urgency !== 'none'
                                  ? 'var(--adm-soft-amber-border, #fde68a)'
                                  : 'var(--adm-border-strong, #cbd5e1)',
                            color:
                              getCustomerFollowUpState(c).urgency === 'overdue'
                                ? 'var(--adm-soft-rose-text, #be123c)'
                                : getCustomerFollowUpState(c).urgency !== 'none'
                                  ? 'var(--adm-soft-amber-text, #b45309)'
                                  : 'var(--adm-text-primary, #0f172a)',
                            fontWeight: 800,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                          title={`Add follow-up remark or call reminder for ${identity.displayName}`}
                        >
                          <FileText size={13} /> Remark
                          {getCustomerFollowUpState(c).count > 0
                            ? ` (${getCustomerFollowUpState(c).count})`
                            : ''}
                        </button>
                        <button
                          type="button"
                          className="desk-action-btn"
                          onClick={() => {
                            setSelectedCust(c);
                            setShowPassword(false);
                            setPasswordError('');
                          }}
                        >
                          <Eye size={13} /> 360°
                        </button>
                        <button
                          type="button"
                          className={`desk-action-btn ${c.status === 'active' ? 'btn-warn' : 'btn-success'}`}
                          onClick={() => handleToggleStatus(c.id)}
                        >
                          {c.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        </SmartTable>
      </div>

      {/* Customer 360 Inspector Modal */}
      {selectedCust && (
        <div className="sales-modal-overlay" onClick={() => setSelectedCust(null)}>
          <div className="sales-modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
              <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                <span className="sales-dept-badge">Customer 360° Intake Profile</span>
                {(() => {
                  const selIdentity = resolveCustomerIdentity(selectedCust);
                  return (
                    <h3 style={{ margin: '4px 0 0 0', fontSize: '1.3rem', fontWeight: 800, overflowWrap: 'anywhere' }}>
                      @{selIdentity.username || selectedCust.username} • {selIdentity.displayName}
                    </h3>
                  );
                })()}
                <div style={{ fontSize: '0.82rem', color: 'var(--adm-text-muted, #64748b)', overflowWrap: 'anywhere' }}>
                  Registered Source: <code>{selectedCust.registeredFrom || 'https://admafia.marketing/register'}</code>
                </div>
              </div>
              <button type="button" className="desk-close-btn" onClick={() => setSelectedCust(null)}>
                <X size={18} />
              </button>
            </div>

            {/* Registration Credentials Box */}
            <div className="desk-modal-box" style={{ marginBottom: 14, background: 'var(--adm-soft-emerald-bg, #f0fdf4)', borderColor: 'var(--adm-soft-emerald-border, #bbf7d0)' }}>
              <div className="desk-box-label" style={{ color: 'var(--adm-soft-emerald-text, #166534)' }}>Registered Account Credentials</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 10, marginTop: 8 }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Username</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)', overflowWrap: 'anywhere' }}>@{selectedCust.username}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Mobile Number</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)', fontFamily: 'monospace' }}>+91 {selectedCust.phone}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Work Email Address</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)', overflowWrap: 'anywhere' }}>{selectedCust.email}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Password (Min 6 chars)</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.95rem', fontWeight: 800, fontFamily: 'monospace' }}>
                      {showPassword ? (selectedCust.password || '••••••••') : '••••••••••••'}
                    </span>
                    <button
                      type="button"
                      onClick={handleToggleCustomerPassword}
                      disabled={passwordLoading}
                      aria-label={showPassword ? 'Hide customer password' : 'Reveal customer password'}
                      style={{ background: 'none', border: 'none', color: '#4f46e5', fontSize: '0.72rem', cursor: 'pointer', fontWeight: 700 }}
                    >
                      {passwordLoading ? 'Loading…' : showPassword ? 'Hide' : 'Reveal'}
                    </button>
                  </div>
                  {passwordError && (
                    <div role="alert" style={{ marginTop: 4, color: 'var(--adm-soft-rose-text, #b91c1c)', fontSize: '0.72rem' }}>{passwordError}</div>
                  )}
                </div>
              </div>
            </div>

            {/* Profile & Payment Dual Gate Status */}
            {/* Profile & Payment Dual Gate Status (Pure Automatic Badges - Zero Toggles) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12, marginBottom: 14 }}>
              <div className="desk-modal-box">
                <div className="desk-box-label">Profile Status</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <span className={`desk-pill ${selectedCust.profileStatus === 'complete' || (selectedCust.kycPercent || 0) >= 100 || selectedCust.verified ? 'pill-emerald' : 'pill-amber'}`}>
                    {selectedCust.profileStatus === 'complete' || (selectedCust.kycPercent || 0) >= 100 || selectedCust.verified ? '✓ Profile Complete' : '⏳ Profile Incomplete'}
                  </span>
                </div>
                <div style={{ fontSize: '0.76rem', color: selectedCust.profileStatus === 'complete' || (selectedCust.kycPercent || 0) >= 100 ? '#059669' : 'var(--adm-text-muted, #64748b)', fontWeight: 700, marginTop: 6 }}>
                  KYC Audit Score: <b>{selectedCust.profileStatus === 'complete' ? 100 : (selectedCust.kycPercent || 25)}%</b> (Auto-Verified)
                </div>
              </div>

              <div className="desk-modal-box">
                <div className="desk-box-label">Payment Status</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <span className={`desk-pill ${selectedCust.paymentStatus === 'paid' || (selectedCust.balance || 0) > 0 ? 'pill-emerald' : 'pill-rose'}`}>
                    {selectedCust.paymentStatus === 'paid' || (selectedCust.balance || 0) > 0 ? '✓ Payment Done' : '⏳ Payment Pending'}
                  </span>
                </div>
                <div style={{ fontSize: '0.76rem', color: selectedCust.paymentStatus === 'paid' || (selectedCust.balance || 0) > 0 ? '#059669' : '#d97706', fontWeight: 700, marginTop: 6 }}>
                  Wallet Balance: {formatINR(selectedCust.balance || 0)} ({selectedCust.runwayDays || 0}d runway)
                </div>
              </div>
            </div>

            {/* Profile Verification Checkpoints */}
            <div className="desk-modal-box" style={{ marginBottom: 18 }}>
              <div className="desk-box-label">Profile Verification Checkpoints</div>
              <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
                  <CheckCircle2 size={16} color="#059669" /> Business Registration &amp; Mobile Verified (+91 {selectedCust.phone})
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
                  {selectedCust.kycPercent >= 50 ? <CheckCircle2 size={16} color="#059669" /> : <Clock size={16} color="#d97706" />}
                  Company Information &amp; Business Category
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
                  {selectedCust.kycPercent >= 75 ? <CheckCircle2 size={16} color="#059669" /> : <Clock size={16} color="#94a3b8" />}
                  Primary Contact Person &amp; Headquarters Location
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="sales-btn-secondary"
                onClick={() => setRemarkCust(selectedCust)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800 }}
              >
                <FileText size={14} /> Remarks &amp; Follow-Up
                {getCustomerFollowUpState(selectedCust).count > 0
                  ? ` (${getCustomerFollowUpState(selectedCust).count})`
                  : ''}
              </button>
              <button
                type="button"
                className="sales-btn-secondary"
                onClick={() => {
                  handleToggleStatus(selectedCust.id);
                  setSelectedCust((prev) => ({
                    ...prev,
                    status: prev.status === 'active' ? 'suspended' : 'active',
                  }));
                }}
              >
                {selectedCust.status === 'active' ? 'Suspend Workspace' : 'Activate Workspace'}
              </button>
              <button type="button" className="sales-btn-primary" onClick={() => setSelectedCust(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SALES CUSTOMER REMARK & FOLLOW-UP MODAL */}
      <SalesCustomerRemarkModal
        customer={remarkCust}
        onClose={() => setRemarkCust(null)}
        onCustomerUpdated={handleRemarkCustomerUpdated}
      />

      {/* ADD LEAD MODAL (Searchable Customer + Bulk Phone Dispatch) */}
      <QuickBulkLeadDispatchModal
        isOpen={isAddLeadModalOpen}
        onClose={() => setIsAddLeadModalOpen(false)}
        customers={customers}
        initialCustomerKey={addLeadTargetKey}
        onDispatched={(summary) => setLeadSuccessToast(summary)}
      />

      {/* SALES DIRECT CLIENT REGISTRATION MODAL (₹0 Top-Up Required) */}
      <SalesRegisterCustomerModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onCustomerCreated={(newCust) => {
          if (setCustomers && newCust) {
            setCustomers((prev) => [
              newCust,
              ...prev.filter((c) => c.id !== newCust.id && c.phone !== newCust.phone),
            ]);
          }
        }}
      />
      {/* Sales Assisted Add Money Modal */}
      {addMoneyCust && (
        <SalesAddMoneyModal
          customer={addMoneyCust}
          onClose={() => setAddMoneyCust(null)}
          onSuccess={(updatedCust) => {
            if (setCustomers && updatedCust) {
              setCustomers((prev) =>
                prev.map((item) =>
                  (item.id === updatedCust.id || item.phone === updatedCust.phone)
                    ? { ...item, ...updatedCust }
                    : item
                )
              );
            }
          }}
        />
      )}
    </div>
  );
}

/* ==========================================================================
   DESK 2: PENDING VERIFICATION (Badge: 7)
   ========================================================================== */
export function PendingVerificationDesk({ verifications: propsVerifications = [], setVerifications, onApproveSuccess, customers = [] }) {
  const verifications = useMemo(() => (propsVerifications || []).filter((v) => !isTestUser(v)), [propsVerifications]);
  const [filter, setFilter] = useState('all');
  const [selectedDetail, setSelectedDetail] = useState(null);

  const filtered = verifications.filter((v) => {
    if (filter === 'paid') return v.paymentStatus === 'paid';
    if (filter === 'awaiting') return v.paymentStatus !== 'paid';
    return true;
  });

  return (
    <div className="desk-page-container">
      {/* Header */}
      <div className="desk-header">
        <div>
          <div className="desk-breadcrumb">SUB ADMIN &amp; SUPPORT OPERATIONS / DESK 02</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h1 className="desk-title">Automated Verification &amp; Profile Intake</h1>
            <span className="desk-badge-count-alert" style={{ background: 'var(--adm-soft-emerald-bg, #ecfdf5)', color: '#059669', borderColor: 'var(--adm-soft-emerald-border, #a7f3d0)' }}>
              {verifications.length} Auto-Verified
            </span>
          </div>
          <p className="desk-subtitle">
            100% automated onboarding &amp; KYC verification: Accounts are automatically verified upon customer submission with zero manual admin approval hurdles.
          </p>
        </div>
      </div>

      {/* KPI Quad Grid */}
      <div className="desk-kpi-grid">
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">TOTAL REGISTERED ACCOUNTS</div>
          <div className="desk-kpi-val text-indigo">{verifications.length}</div>
          <div className="desk-kpi-sub">Total onboarding intake</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">100% PROFILE VERIFIED</div>
          <div className="desk-kpi-val text-emerald">{verifications.length}</div>
          <div className="desk-kpi-sub">Auto-verified on registration</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">PAYMENT SETTLED</div>
          <div className="desk-kpi-val text-emerald">{verifications.filter((v) => v.paymentStatus === 'paid').length}</div>
          <div className="desk-kpi-sub">Active ad wallet funded</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">AWAITING AD BUDGET</div>
          <div className="desk-kpi-val text-amber">{verifications.filter((v) => v.paymentStatus !== 'paid').length}</div>
          <div className="desk-kpi-sub">Self-serve wallet top-up</div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="desk-filter-bar">
        <div className="desk-tabs">
          <button type="button" className={`desk-tab ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
            All Accounts ({verifications.length})
          </button>
          <button type="button" className={`desk-tab ${filter === 'paid' ? 'active' : ''}`} onClick={() => setFilter('paid')}>
            Payment Settled ({verifications.filter((v) => v.paymentStatus === 'paid').length})
          </button>
          <button type="button" className={`desk-tab ${filter === 'awaiting' ? 'active' : ''}`} onClick={() => setFilter('awaiting')}>
            Awaiting Ad Budget ({verifications.filter((v) => v.paymentStatus !== 'paid').length})
          </button>
        </div>
      </div>

      {/* Verification Audit SmartTable */}
      <div className="desk-table-card">
        <SmartTable title="Verification Audit" defaultPageSize={10} exportFilename="verification-audit">
          <table className="desk-table">
            <thead>
              <tr>
                <th>Client &amp; Workspace</th>
                <th>Contact &amp; Phone</th>
                <th>Gate 1: Payment</th>
                <th>Gate 2: KYC &amp; Profile</th>
                <th>Deposit &amp; Runway</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--adm-text-muted, #64748b)' }}>
                    <ShieldCheck size={36} color="#059669" style={{ margin: '0 auto 10px' }} />
                    <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--adm-text-primary, #0f172a)' }}>No Verification Records Found</div>
                    <div style={{ fontSize: '0.84rem', marginTop: 4 }}>
                      No customer accounts match the selected verification filter.
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const vIdentity = resolveCustomerIdentity(item, customers);
                  const isPaid = item.paymentStatus === 'paid';
                  return (
                    <tr key={item.id}>
                      {/* 1. Client & Workspace */}
                      <td>
                        <div style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--adm-text-primary, #0f172a)' }}>
                          {vIdentity.displayName}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                          {vIdentity.username && (
                            <span
                              style={{
                                fontWeight: 700,
                                color: '#4f46e5',
                                background: 'var(--adm-soft-indigo-bg, #eef2ff)',
                                padding: '1px 6px',
                                borderRadius: 4,
                                fontSize: '0.73rem',
                              }}
                            >
                              @{vIdentity.username}
                            </span>
                          )}
                          <span style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted, #64748b)' }}>
                            Submitted: {formatIndianDateTime(item.submittedAt, item.submittedAtRaw || item.submitted_at)}
                          </span>
                        </div>
                      </td>

                      {/* 2. Contact & Phone */}
                      <td>
                        <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--adm-text-primary, #0f172a)' }}>
                          {vIdentity.contactPerson}
                        </div>
                        <div style={{ marginTop: 2 }}>
                          <a
                            href={`tel:${item.phone}`}
                            style={{
                              color: '#4f46e5',
                              fontWeight: 800,
                              fontFamily: 'monospace',
                              fontSize: '0.86rem',
                              textDecoration: 'none',
                            }}
                          >
                            +91 {item.phone}
                          </a>
                        </div>
                      </td>

                      {/* 3. Gate 1: Payment */}
                      <td>
                        <span
                          className={`desk-pill ${isPaid ? 'pill-emerald' : 'pill-amber'}`}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', fontWeight: 700 }}
                        >
                          {isPaid ? <CheckCircle2 size={13} /> : <Clock size={13} />}
                          {isPaid ? 'Settled (Online Razorpay)' : 'Awaiting Online Top-Up'}
                        </span>
                        <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 3, fontFamily: 'monospace' }}>
                          UTR / Ref: {item.utrNumber || '—'}
                        </div>
                      </td>

                      {/* 4. Gate 2: KYC & Profile */}
                      <td>
                        <span
                          className="desk-pill pill-emerald"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', fontWeight: 800 }}
                        >
                          ✓ Auto-Verified
                        </span>
                        <div style={{ fontSize: '0.74rem', color: '#059669', fontWeight: 600, marginTop: 3 }}>
                          100% Completed &amp; Auto-Verified
                        </div>
                      </td>

                      {/* 5. Deposit & Runway */}
                      <td>
                        <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                          {formatINR(item.amount)}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#059669', fontWeight: 700, marginTop: 2 }}>
                          {item.runwayDays || 0} Days @ ₹300/d
                        </div>
                      </td>

                      {/* 6. Status */}
                      <td>
                        <span className={`desk-pill ${isPaid ? 'pill-emerald' : 'pill-amber'}`} style={{ fontWeight: 800 }}>
                          {isPaid ? '✓ Paid & Live' : '⏳ Budget Pending'}
                        </span>
                      </td>

                      {/* 7. Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => setSelectedDetail(item)}
                          className="sales-btn-primary"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '6px 14px',
                            fontSize: '0.8rem',
                            borderRadius: 6,
                            cursor: 'pointer',
                            background: '#4f46e5',
                            color: '#ffffff',
                            border: 'none',
                            fontWeight: 700,
                          }}
                          title="View full payment and profile completion audit record"
                        >
                          <Eye size={14} />
                          <span>360° Audit</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </SmartTable>
      </div>

      {/* Customer 360 Detail Modal */}
      {selectedDetail && (() => {
        const cust = (customers || []).find((c) => c.phone === selectedDetail.phone || c.id === selectedDetail.customerId || c.id === selectedDetail.id) || selectedDetail;
        return (
          <div className="sales-modal-overlay" onClick={() => setSelectedDetail(null)}>
            <div className="sales-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 660, maxHeight: '90vh', overflowY: 'auto' }}>
              {/* Modal Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
                <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                  <span className="sales-dept-badge">Customer Profile &amp; Payment Audit Details</span>
                  <h3 style={{ margin: '4px 0 0 0', fontSize: '1.25rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                    {cust.companyName || cust.name || selectedDetail.company}
                  </h3>
                  <div style={{ fontSize: '0.82rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                    Contact Person: <strong style={{ color: 'var(--adm-text-primary, #0f172a)' }}>{cust.contactPerson || cust.contact || selectedDetail.contact}</strong> • Phone: <strong style={{ color: '#4f46e5' }}>+91 {selectedDetail.phone}</strong>
                  </div>
                </div>
                <button type="button" className="desk-close-btn" onClick={() => setSelectedDetail(null)}>
                  <X size={18} />
                </button>
              </div>

              {/* Section 1: Complete Profile & Onboarding Information */}
              <div className="desk-modal-box" style={{ marginBottom: 14, background: 'var(--adm-bg-subtle, #f8fafc)', borderColor: 'var(--adm-border, #e2e8f0)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  <div className="desk-box-label" style={{ color: 'var(--adm-text-primary, #0f172a)', fontWeight: 800, margin: 0 }}>
                    1. Profile &amp; KYC Verification Completion
                  </div>
                  <span className="desk-pill pill-emerald" style={{ fontSize: '0.74rem' }}>
                    ✓ 100% Profile Complete
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Company / Registered Business</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)' }}>{cust.companyName || cust.name || selectedDetail.company}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Authorized Contact Person</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)' }}>{cust.contactPerson || cust.contact || selectedDetail.contact}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Direct Indian Mobile Number</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)', fontFamily: 'monospace' }}>+91 {selectedDetail.phone}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Work Email Address</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)', wordBreak: 'break-all' }}>{cust.email || 'Registered via Web Intake'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Business Category</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)' }}>{cust.category || 'Ad Mafia Lead Generation'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Target Geography / City</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)' }}>{cust.city || 'India'}{cust.state ? `, ${cust.state}` : ''}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Intake Submission Time</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)' }}>
                      {formatIndianDateTime(selectedDetail.submittedAt || cust.registeredAt, selectedDetail.submittedAtRaw || selectedDetail.submitted_at || cust.registeredAtRaw || cust.registered_at)}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>KYC Audit Progress</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#059669' }}>100% Verified (Gate 2 Passed)</div>
                  </div>
                  {cust.website && (
                    <div style={{ gridColumn: '1 / -1' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Business Website / Landing Page</div>
                      <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#4f46e5', wordBreak: 'break-all' }}>
                        <a href={cust.website.startsWith('http') ? cust.website : `https://${cust.website}`} target="_blank" rel="noreferrer" style={{ color: '#4f46e5', textDecoration: 'none' }}>
                          {cust.website} ↗
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Section 2: Payment & Ad Wallet Details */}
              <div className="desk-modal-box" style={{ marginBottom: 14, background: 'var(--adm-bg-subtle, #f8fafc)', borderColor: 'var(--adm-border, #e2e8f0)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  <div className="desk-box-label" style={{ color: 'var(--adm-text-primary, #0f172a)', fontWeight: 800, margin: 0 }}>
                    2. Payment &amp; Ad Wallet Settlement (Gate 1)
                  </div>
                  <span className={`desk-pill ${selectedDetail.paymentStatus === 'paid' ? 'pill-emerald' : 'pill-amber'}`} style={{ fontSize: '0.74rem' }}>
                    {selectedDetail.paymentStatus === 'paid' ? '✓ Payment Settled' : '⏳ Awaiting Online Top-Up'}
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Current Available Balance</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#059669' }}>
                      {formatINR(cust.balance || selectedDetail.amount || 0)}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Daily Campaign Ad Spend</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                      {formatINR(cust.dailyPacing || selectedDetail.dailyRate || 300)} / day
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Active Funded Runway</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)' }}>
                      {cust.runwayDays || selectedDetail.runwayDays || 0} Days @ ₹300/day
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Payment Mode</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)' }}>
                      Razorpay UPI / Online Netbanking
                    </div>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Settlement / UTR Reference</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)', fontFamily: 'monospace', background: 'var(--adm-border, #e2e8f0)', padding: '4px 10px', borderRadius: 4, display: 'inline-block', marginTop: 3, wordBreak: 'break-all' }}>
                      {selectedDetail.utrNumber || 'Auto-Allocated Online Settlement'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
                <button
                  type="button"
                  className="sales-btn-secondary"
                  onClick={() => setSelectedDetail(null)}
                  style={{ padding: '8px 22px', borderRadius: 8, fontWeight: 700 }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

/* ==========================================================================
   DESK 3: LEAD MANAGEMENT
   ========================================================================== */
export const DEFAULT_DESK_LEADS = [];

export function LeadManagementDesk({ customers: propsCustomers = [] } = {}) {
  // Add & Edit Lead Modal State
  const [isAddLeadModalOpen, setIsAddLeadModalOpen] = useState(false);
  const [addLeadInitialKey, setAddLeadInitialKey] = useState('');
  const [leadSuccessToast, setLeadSuccessToast] = useState(null);
  const [editingLead, setEditingLead] = useState(null);

  const [deskCustomers, setDeskCustomers] = useState(() => {
    if (Array.isArray(propsCustomers) && propsCustomers.length > 0) return propsCustomers.filter((c) => !isTestUser(c));
    try {
      const raw = localStorage.getItem('growthline_registered_customers');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.filter((c) => !isTestUser(c));
      }
    } catch (e) { }
    return [];
  });

  useEffect(() => {
    if (Array.isArray(propsCustomers) && propsCustomers.length > 0) {
      setDeskCustomers(propsCustomers.filter((c) => !isTestUser(c)));
    }
  }, [propsCustomers]);

  const fetchAuthoritativeDeskData = () => {
    crmApi
      .syncStateFromPostgres()
      .then((state) => {
        if (Array.isArray(state?.customers) && state.customers.length > 0) {
          setDeskCustomers(state.customers.filter((c) => !isTestUser(c)));
        }
        if (Array.isArray(state?.leads) && state.leads.length > 0) {
          const cleaned = state.leads
            .filter((item) => !isTestUser(item))
            .map((item) => {
            const rawDigits = (item.phone || item.name || '').replace(/\D/g, '').slice(-10);
            const hasCustomBuyerName = Boolean(item.name && /[a-zA-Z]/.test(String(item.name)));
            return {
              ...item,
              phone: rawDigits || item.phone,
              name: hasCustomBuyerName ? item.name : (rawDigits ? `+91 ${rawDigits}` : item.name),
              read: Boolean(item.read || item.is_read || item.status === 'read'),
              is_read: Boolean(item.read || item.is_read || item.status === 'read'),
              unmasked: true,
            };
          });
          setLeads(cleaned);
        }
      })
      .catch(() => { });
  };

  const isAddLeadModalOpenRef = useRef(false);
  useEffect(() => {
    isAddLeadModalOpenRef.current = Boolean(isAddLeadModalOpen || editingLead);
  }, [isAddLeadModalOpen, editingLead]);

  useEffect(() => {
    fetchAuthoritativeDeskData();
    // Auto-poll every 6 seconds so status of "Marked as Read" synchronizes in real time,
    // while pausing during active modal entry or hidden background tabs
    const pollTimer = setInterval(() => {
      if (isAddLeadModalOpenRef.current) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchAuthoritativeDeskData();
    }, 6000);
    return () => clearInterval(pollTimer);
  }, []);

  const [leads, setLeads] = useState(() => {
    try {
      const raw = localStorage.getItem('growthline_all_leads');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleaned = parsed
            .filter((item) => !isTestUser(item))
            .map((item) => {
            const rawDigits = (item.phone || item.name || '').replace(/\D/g, '').slice(-10);
            return {
              ...item,
              phone: rawDigits || item.phone,
              name: rawDigits ? `+91 ${rawDigits}` : item.name,
              unmasked: true,
            };
          });
          const ids = new Set(cleaned.map((p) => p.id));
          return [...cleaned, ...DEFAULT_DESK_LEADS.filter((l) => !ids.has(l.id))];
        }
      }
    } catch (e) { }
    return DEFAULT_DESK_LEADS;
  });

  useEffect(() => {
    const handleLeadAdded = (e) => {
      const newLead = e?.detail;
      if (newLead) {
        setLeads((prev) => [newLead, ...prev.filter((l) => l.id !== newLead.id)]);
      }
    };
    const handleLeadUpdated = (e) => {
      const { leadId, updates } = e?.detail || {};
      if (leadId && updates) {
        setLeads((prev) =>
          prev.map((l) => (l.id === leadId ? { ...l, ...updates } : l))
        );
      }
    };
    const handleStorage = (e) => {
      if (e.key === 'growthline_all_leads' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setLeads(parsed);
        } catch (err) { }
      }
    };
    window.addEventListener('growthline_lead_added', handleLeadAdded);
    window.addEventListener('growthline_lead_updated', handleLeadUpdated);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('growthline_lead_added', handleLeadAdded);
      window.removeEventListener('growthline_lead_updated', handleLeadUpdated);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [selectedCustomerId, setSelectedCustomerId] = useState('all');

  const handleOpenAddLead = (targetCust = null) => {
    const preferred =
      targetCust ||
      (selectedCustomerId && selectedCustomerId !== 'all'
        ? deskCustomers.find(
            (c) =>
              String(c.id) === String(selectedCustomerId) ||
              String(c.phone) === String(selectedCustomerId) ||
              String(c.username) === String(selectedCustomerId)
          )
        : null) ||
      deskCustomers[0] ||
      null;
    const firstKey = preferred ? getModalCustomerKey(preferred) : '';
    setAddLeadInitialKey(firstKey);
    setIsAddLeadModalOpen(true);
  };

  // Smart Searchable Customer Dropdown State
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const customerDropdownRef = useRef(null);
  const customerSearchInputRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (customerDropdownRef.current && !customerDropdownRef.current.contains(event.target)) {
        setIsCustomerDropdownOpen(false);
      }
    };
    if (isCustomerDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      setTimeout(() => {
        if (customerSearchInputRef.current) {
          customerSearchInputRef.current.focus();
        }
      }, 50);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isCustomerDropdownOpen]);

  // Customer matching helper to link leads to authoritative registered customers
  const matchLeadToCustomer = (lead, cust) => {
    if (!lead || !cust) return false;
    const leadCustId = String(lead.customerId || lead.customer_id || '').trim();
    const custId = String(cust.id || '').trim();
    const custPhone = String(cust.phone || '').replace(/\D/g, '').slice(-10);
    const custUser = String(cust.username || '').toLowerCase().replace(/^@/, '').trim();
    const leadCustPhone = String(lead.customerPhone || lead.customer_phone || '').replace(/\D/g, '').slice(-10);
    const leadCustUser = String(lead.customerUsername || lead.customer_username || '').toLowerCase().replace(/^@/, '').trim();

    // 1. Direct ID match
    if (leadCustId && (leadCustId === custId || leadCustId === custPhone || leadCustId === custUser)) return true;

    // 2. Customer Phone match
    if (custPhone && leadCustPhone && custPhone === leadCustPhone) return true;

    // 3. Customer Username match
    if (custUser && leadCustUser && custUser === leadCustUser) return true;

    // 4. Company Name / Business Name match
    const leadComp = String(lead.company || lead.assignedCompany || lead.customerCompanyName || '').toLowerCase().trim();
    const custComp = String(cust.companyName || cust.company_name || cust.name || '').toLowerCase().trim();
    const custContact = String(cust.contactPerson || cust.contact || '').toLowerCase().trim();

    if (leadComp && custComp && (leadComp === custComp || leadComp.includes(custComp) || custComp.includes(leadComp))) return true;
    if (leadComp && custContact && (leadComp === custContact || leadComp.includes(custContact) || custContact.includes(leadComp))) return true;
    if (leadComp && custUser && (leadComp === custUser || leadComp.includes(custUser))) return true;
    if (leadComp && custPhone && leadComp.includes(custPhone)) return true;

    return false;
  };

  const resolveCustomerForLead = (lead, customersList = []) => {
    if (!lead) return null;
    const matched = customersList.find((c) => matchLeadToCustomer(lead, c));
    if (matched) return matched;

    const fallbackComp = lead.company || lead.assignedCompany || lead.customerCompanyName || 'Client Account';
    const cleanPhone = String(lead.customerPhone || '').replace(/\D/g, '').slice(-10);
    return {
      id: lead.customerId || fallbackComp,
      name: fallbackComp,
      companyName: fallbackComp,
      phone: cleanPhone,
      username: lead.customerUsername || fallbackComp.toLowerCase().replace(/[^a-z0-9]/g, ''),
      balance: 0,
      isFallback: true,
    };
  };

  // Authoritative helper to determine if a lead has been marked as read by the client
  const isLeadRead = (l) => Boolean(l.read || l.is_read || l.status === 'read');

  // Unified list of customer filter options with dynamic lead counts
  const customerFilterOptions = useMemo(() => {
    const options = [];
    const seenKeys = new Set();

    (deskCustomers || []).forEach((cust) => {
      const key = String(cust.id || cust.phone || cust.username || cust.companyName);
      if (!key || seenKeys.has(key)) return;
      seenKeys.add(key);

      const comp = cust.companyName || cust.name || `@${cust.username}`;
      const phoneDigits = String(cust.phone || '').replace(/\D/g, '').slice(-10);
      const phoneStr = phoneDigits ? `+91 ${phoneDigits}` : '';
      const leadCount = leads.filter((l) => matchLeadToCustomer(l, cust)).length;

      options.push({
        key,
        customer: cust,
        displayName: comp,
        phone: phoneStr,
        leadCount,
      });
    });

    (leads || []).forEach((l) => {
      const comp = l.company || l.assignedCompany || l.customerCompanyName;
      if (!comp) return;
      const isMatched = deskCustomers.some((c) => matchLeadToCustomer(l, c));
      if (!isMatched && !seenKeys.has(comp)) {
        seenKeys.add(comp);
        const leadCount = leads.filter((item) => {
          const itemComp = item.company || item.assignedCompany || item.customerCompanyName;
          return itemComp === comp;
        }).length;
        const phoneDigits = String(l.customerPhone || '').replace(/\D/g, '').slice(-10);
        options.push({
          key: comp,
          customer: {
            id: comp,
            companyName: comp,
            name: comp,
            phone: phoneDigits,
            username: l.customerUsername || comp.toLowerCase().replace(/[^a-z0-9]/g, ''),
            balance: 0,
            isFallback: true,
          },
          displayName: comp,
          phone: phoneDigits ? `+91 ${phoneDigits}` : '',
          leadCount,
        });
      }
    });

    return options.sort((a, b) => b.leadCount - a.leadCount);
  }, [deskCustomers, leads]);

  // Live smart-filtered customer options based on search query
  const filteredCustomerOptions = useMemo(() => {
    const q = customerSearchQuery.toLowerCase().trim();
    if (!q) return customerFilterOptions;

    return customerFilterOptions.filter((opt) => {
      const c = opt.customer || {};
      const name = String(c.companyName || c.name || opt.displayName || '').toLowerCase();
      const contact = String(c.contactPerson || c.contact || '').toLowerCase();
      const phone = String(c.phone || opt.phone || '').replace(/\D/g, '');
      const user = String(c.username || '').toLowerCase();
      const email = String(c.email || '').toLowerCase();
      const cat = String(c.category || '').toLowerCase();

      return (
        name.includes(q) ||
        contact.includes(q) ||
        phone.includes(q) ||
        user.includes(q) ||
        email.includes(q) ||
        cat.includes(q)
      );
    });
  }, [customerFilterOptions, customerSearchQuery]);

  // Active customer object (if a single customer is selected)
  const selectedCustomerObj = useMemo(() => {
    if (selectedCustomerId === 'all') return null;
    const foundOpt = customerFilterOptions.find((o) => String(o.key) === String(selectedCustomerId));
    if (foundOpt) return foundOpt.customer;
    return deskCustomers.find(
      (c) => String(c.id) === String(selectedCustomerId) || String(c.phone) === String(selectedCustomerId) || c.username === selectedCustomerId
    ) || null;
  }, [selectedCustomerId, customerFilterOptions, deskCustomers]);

  // Customer-scoped leads
  const customerLeads = useMemo(() => {
    if (selectedCustomerId === 'all' || !selectedCustomerObj) return leads;
    return leads.filter((l) => matchLeadToCustomer(l, selectedCustomerObj));
  }, [leads, selectedCustomerId, selectedCustomerObj]);

  // Dynamic KPI counts for selected scope
  const isLeadHeld = (l) => Boolean(l.isHeld || l.deliveryStatus === 'held' || l.delivery_status === 'held');
  const heldCount = customerLeads.filter(isLeadHeld).length;
  const deliveredLeads = customerLeads.filter((l) => !isLeadHeld(l));
  const totalLeadsCount = deliveredLeads.length;
  const readCount = deliveredLeads.filter(isLeadRead).length;
  const unreadCount = deliveredLeads.filter((l) => !isLeadRead(l)).length;
  const readRatePct = totalLeadsCount > 0 ? Math.round((readCount / totalLeadsCount) * 100) : 0;
  const urgentCount = deliveredLeads.filter((l) => l.priority === 'Urgent').length;
  const newCount = deliveredLeads.filter((l) => l.status === 'new').length;
  const qualifiedCount = deliveredLeads.filter((l) => l.status === 'qualified').length;
  const [releasingKey, setReleasingKey] = useState('');

  const handleReleaseHeld = async ({ leadIds = [], customerId = '', label = '' } = {}) => {
    const key = leadIds.length === 1 ? leadIds[0] : `all_${customerId || 'global'}`;
    setReleasingKey(key);
    try {
      const res = await crmApi.releaseHeldLeads({ customerId, leadIds });
      fetchAuthoritativeDeskData();
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `Released ${res.releasedCount || leadIds.length || 1} Lead(s) Live!`,
        text: label ? `Delivered to ${label}` : 'Visible in client My Leads inbox now.',
        showConfirmButton: false,
        timer: 2400,
      });
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Release Failed', text: err.message });
    } finally {
      setReleasingKey('');
    }
  };

  // Toggle read status directly from sales desk and synchronize with PostgreSQL
  const handleToggleLeadRead = async (lead) => {
    const currentlyRead = isLeadRead(lead);
    const nextRead = !currentlyRead;
    const nextStatus = nextRead
      ? (lead.status === 'new' ? 'read' : lead.status)
      : (lead.status === 'read' ? 'new' : lead.status);

    const updates = { read: nextRead, is_read: nextRead, status: nextStatus };

    setLeads((prev) =>
      prev.map((l) => (l.id === lead.id ? { ...l, ...updates } : l))
    );

    try {
      await crmApi.updateLead(lead.id, updates);
      const raw = localStorage.getItem('growthline_all_leads');
      if (raw) {
        const list = JSON.parse(raw);
        const updated = list.map((l) => (l.id === lead.id ? { ...l, ...updates } : l));
        localStorage.setItem('growthline_all_leads', JSON.stringify(updated));
      }
      window.dispatchEvent(new CustomEvent('growthline_lead_updated', { detail: { leadId: lead.id, updates } }));
      window.dispatchEvent(new Event('storage'));
    } catch (err) {
      console.warn('Failed to update lead read status:', err);
    }
  };

  const filtered = useMemo(() => {
    return customerLeads.filter((l) => {
      const q = search.toLowerCase().trim();
      if (q) {
        const matchedCust = resolveCustomerForLead(l, deskCustomers);
        const cName = String(matchedCust?.name || matchedCust?.companyName || '').toLowerCase();
        const cPhone = String(matchedCust?.phone || '').replace(/\D/g, '');
        const cUser = String(matchedCust?.username || '').toLowerCase();
        const lPhone = String(l.phone || '').replace(/\D/g, '');
        const lBuyerName = String(l.name || '').toLowerCase();
        const lComp = String(l.company || l.assignedCompany || l.customerCompanyName || '').toLowerCase();
        const lCity = String(l.city || '').toLowerCase();

        const matchSearch =
          lBuyerName.includes(q) ||
          lPhone.includes(q) ||
          lComp.includes(q) ||
          lCity.includes(q) ||
          cName.includes(q) ||
          cPhone.includes(q) ||
          cUser.includes(q);

        if (!matchSearch) return false;
      }

      if (filter === 'held') return isLeadHeld(l);
      if (filter === 'all') return true;
      if (isLeadHeld(l)) return false;
      if (filter === 'urgent') return l.priority === 'Urgent';
      if (filter === 'new') return l.status === 'new';
      if (filter === 'qualified') return l.status === 'qualified';
      if (filter === 'read') return isLeadRead(l);
      if (filter === 'unread') return !isLeadRead(l);
      return true;
    });
  }, [customerLeads, search, filter, deskCustomers]);

  return (
    <div className="desk-page-container">
      {/* Header */}
      <div className="desk-header">
        <div>
          <div className="desk-breadcrumb">SUB ADMIN &amp; SUPPORT OPERATIONS / DESK 03</div>
          <h1 className="desk-title">Lead Management</h1>
          <p className="desk-subtitle">
            Master inbound lead ingestion, 10-digit phone sanitization, SLA speed-to-lead monitoring, and senior sales handover.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="sales-btn-secondary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              fontWeight: 800,
              borderColor: 'var(--adm-soft-indigo-border, #c7d2fe)',
              color: '#6366f1',
              background: 'var(--adm-soft-indigo-bg, #eef2ff)',
            }}
            onClick={() =>
              selectedCustomerObj
                ? navigateToCustomerLeadPage(selectedCustomerObj, 'history', 'leads')
                : setFilter('accounts')
            }
          >
            <Layers size={15} /> {selectedCustomerObj ? 'Assigned Leads Page' : 'Assign by Client Account'}
          </button>
          <button
            type="button"
            className="sales-btn-primary"
            style={{
              background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
              borderColor: '#059669',
              color: '#ffffff',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              fontWeight: 700
            }}
            onClick={() =>
              selectedCustomerObj
                ? navigateToCustomerLeadPage(selectedCustomerObj, 'add', 'leads')
                : handleOpenAddLead()
            }
          >
            <Plus size={16} strokeWidth={2.5} /> Add Lead
          </button>
        </div>
      </div>

      {/* Lead Dispatched Celebration Banner */}
      {leadSuccessToast && (
        <div style={{
          background: 'linear-gradient(135deg, #065f46 0%, #047857 100%)',
          color: '#ffffff',
          borderRadius: 14,
          padding: '16px 20px',
          marginBottom: 16,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxShadow: '0 10px 25px rgba(5, 150, 105, 0.25)',
          border: '1px solid #10b981',
          flexWrap: 'wrap',
          gap: 12,
          animation: 'modal-pop-in 0.2s ease'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              background: 'var(--adm-soft-emerald-bg, #ecfdf5)',
              color: '#059669',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 900
            }}>
              ✓
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>
                {leadSuccessToast.addedCount > 1
                  ? `${leadSuccessToast.addedCount} Buyer Mobile Leads Dispatched!`
                  : 'Lead Dispatched Successfully!'}
              </div>
              <div style={{ fontSize: '0.84rem', color: '#d1fae5', marginTop: 2 }}>
                {leadSuccessToast.addedCount > 1 ? (
                  <>
                    <strong style={{ color: '#fff' }}>{leadSuccessToast.addedCount} verified +91 numbers</strong> have been assigned to{' '}
                    <strong style={{ color: '#fff' }}>{leadSuccessToast.company}</strong>
                    {leadSuccessToast.skippedDuplicates?.length > 0
                      ? ` (${leadSuccessToast.skippedDuplicates.length} duplicate skipped)`
                      : ''}{' '}
                    and are live in their Customer CRM.
                  </>
                ) : (
                  <>
                    Phone <strong style={{ color: '#fff' }}>+91 {leadSuccessToast.phone}</strong> has been assigned to{' '}
                    <strong style={{ color: '#fff' }}>{leadSuccessToast.company}</strong> and is live in their Customer CRM.
                  </>
                )}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <a
              href="/app/lead#app/lead"
              target="_blank"
              rel="noreferrer"
              style={{
                background: 'var(--adm-bg-card, #ffffff)',
                color: 'var(--adm-soft-emerald-text, #047857)',
                fontWeight: 800,
                fontSize: '0.86rem',
                padding: '9px 18px',
                borderRadius: 9999,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                boxShadow: '0 4px 10px rgba(0,0,0,0.1)'
              }}
            >
              <span>View in Customer CRM (/app/lead#app/lead)</span>
              <ExternalLink size={14} />
            </a>
            <button
              type="button"
              onClick={() => setLeadSuccessToast(null)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#a7f3d0',
                cursor: 'pointer',
                fontWeight: 800,
                fontSize: '1.2rem',
                padding: '4px 8px'
              }}
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* KPI Quad Grid (Dynamically Calculated for Selected Customer or All Customers) */}
      <div className="desk-kpi-grid">
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">
            {selectedCustomerObj ? 'CUSTOMER INBOUND LEADS' : 'TOTAL INBOUND LEADS'}
          </div>
          <div className="desk-kpi-val">{totalLeadsCount}</div>
          <div className="desk-kpi-sub">
            {selectedCustomerObj
              ? `Delivered to ${selectedCustomerObj.companyName || selectedCustomerObj.name}`
              : `Active across ${customerFilterOptions.length} client accounts`}
          </div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">READ BY CLIENT</div>
          <div className="desk-kpi-val text-emerald">{readCount}</div>
          <div className="desk-kpi-sub">
            {totalLeadsCount > 0 ? `${readRatePct}% client acknowledgment rate` : 'No leads to acknowledge'}
          </div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">UNREAD IN CRM</div>
          <div className="desk-kpi-val text-amber">{unreadCount}</div>
          <div className="desk-kpi-sub">
            {unreadCount > 0 ? 'Awaiting client response / action' : 'All leads acknowledged ✓'}
          </div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">
            {selectedCustomerObj ? 'WALLET BALANCE' : 'CLIENT READ RATE'}
          </div>
          <div className={`desk-kpi-val ${selectedCustomerObj ? (Number(selectedCustomerObj.balance || selectedCustomerObj.wallet_balance || 0) > 0 ? 'text-emerald' : 'text-rose') : 'text-indigo'}`}>
            {selectedCustomerObj
              ? `₹${Number(selectedCustomerObj.balance || selectedCustomerObj.wallet_balance || 0).toLocaleString('en-IN')}`
              : `${readRatePct}%`}
          </div>
          <div className="desk-kpi-sub">
            {selectedCustomerObj
              ? (Number(selectedCustomerObj.balance || selectedCustomerObj.wallet_balance || 0) > 0 ? 'Ad budget active & funded' : 'Wallet empty — recharge needed')
              : 'Across all active campaigns'}
          </div>
        </div>
      </div>

      {/* Dedicated Customer Profile & Delivery Intelligence KPI Card (Shown when specific customer is selected) */}
      {selectedCustomerObj && (
        <div className="desk-customer-kpi-banner">
          <div className="desk-customer-kpi-header">
            {/* Customer Details */}
            {(() => {
              const custTitle = selectedCustomerObj.companyName || selectedCustomerObj.name || 'Client Account';
              const rawUser = String(selectedCustomerObj.username || '').trim().replace(/^@/, '');
              const rawEmail = String(selectedCustomerObj.email || '').trim();
              const isEmailHandle = rawUser.toLowerCase() === rawEmail.toLowerCase() || rawUser.includes('@');
              const cleanPhone = String(selectedCustomerObj.phone || '').replace(/\D/g, '').slice(-10);
              const initialLetter = custTitle.charAt(0).toUpperCase();

              return (
                <div className="desk-customer-kpi-info">
                  <div style={{
                    width: 48,
                    height: 48,
                    minWidth: 48,
                    borderRadius: 12,
                    background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                    color: '#ffffff',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: '1.35rem',
                    fontWeight: 900,
                    boxShadow: '0 4px 14px rgba(99, 102, 241, 0.4)',
                    border: '2px solid rgba(255, 255, 255, 0.2)',
                    flexShrink: 0
                  }}>
                    {initialLetter}
                  </div>
                  <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <h2 style={{
                        margin: 0,
                        fontSize: '1.25rem',
                        fontWeight: 800,
                        color: '#ffffff',
                        wordBreak: 'break-word',
                        overflowWrap: 'anywhere',
                        lineHeight: 1.3
                      }}>
                        {custTitle}
                      </h2>
                      <span style={{
                        background: '#065f46',
                        color: '#34d399',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        padding: '3px 8px',
                        borderRadius: 6,
                        border: '1px solid #059669',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        whiteSpace: 'nowrap'
                      }}>
                        Active Customer
                      </span>
                      {selectedCustomerObj.category && (
                        <span style={{
                          background: 'rgba(255,255,255,0.1)',
                          color: '#cbd5e1',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: 6,
                          whiteSpace: 'nowrap'
                        }}>
                          {selectedCustomerObj.category}
                        </span>
                      )}
                    </div>

                    {/* Subline Details with zero email duplication */}
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      marginTop: 6,
                      flexWrap: 'wrap',
                      fontSize: '0.82rem',
                      color: '#cbd5e1'
                    }}>
                      {cleanPhone && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: 'monospace', fontWeight: 700, whiteSpace: 'nowrap' }}>
                          <Phone size={13} color="#a5b4fc" /> +91 {cleanPhone}
                        </span>
                      )}
                      {rawUser && !isEmailHandle && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#a5b4fc', fontWeight: 700, whiteSpace: 'nowrap' }}>
                          <User size={13} /> @{rawUser}
                        </span>
                      )}
                      {rawEmail && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#94a3b8', wordBreak: 'break-all' }}>
                          <Mail size={13} /> {rawEmail}
                        </span>
                      )}
                      {selectedCustomerObj.city && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#94a3b8', whiteSpace: 'nowrap' }}>
                          <MapPin size={13} /> {selectedCustomerObj.city}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Quick Actions */}
            <div className="desk-customer-kpi-actions">
              {selectedCustomerObj.phone && (
                <a
                  href={`https://wa.me/91${String(selectedCustomerObj.phone).replace(/\D/g, '').slice(-10)}?text=Hello%20${encodeURIComponent(selectedCustomerObj.companyName || selectedCustomerObj.name || 'Client')},%20this%20is%20Ad%20Mafia%20Growth%20Desk%20regarding%20your%20campaign%20leads.`}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    background: '#25D366',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '0.82rem',
                    padding: '8px 16px',
                    borderRadius: 8,
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    boxShadow: '0 4px 10px rgba(37, 211, 102, 0.25)',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <MessageSquare size={14} /> WhatsApp Customer
                </a>
              )}
              <a
                href="/app/lead#app/lead"
                target="_blank"
                rel="noreferrer"
                style={{
                  background: 'rgba(255, 255, 255, 0.12)',
                  color: '#ffffff',
                  border: '1px solid rgba(255, 255, 255, 0.25)',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  padding: '8px 16px',
                  borderRadius: 8,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  backdropFilter: 'blur(4px)',
                  whiteSpace: 'nowrap'
                }}
              >
                <span>Open Customer CRM</span>
                <ExternalLink size={13} />
              </a>
              <button
                type="button"
                onClick={() => setSelectedCustomerId('all')}
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  color: '#cbd5e1',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  padding: '8px 14px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  whiteSpace: 'nowrap'
                }}
              >
                <X size={14} /> Show All Customers
              </button>
            </div>
          </div>

          {/* Metric Tiles Grid - Fully Responsive */}
          <div className="desk-customer-kpi-metrics-grid">
            {/* Tile 1: Customer Wallet Balance */}
            <div className="desk-customer-kpi-metric-tile">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Customer Wallet Balance
                </span>
                <Wallet size={15} color="#34d399" />
              </div>
              <div style={{
                fontSize: '1.35rem',
                fontWeight: 900,
                color: (Number(selectedCustomerObj.balance || selectedCustomerObj.wallet_balance || 0) > 0 ? '#34d399' : '#f87171'),
                marginTop: 2
              }}>
                ₹{Number(selectedCustomerObj.balance || selectedCustomerObj.wallet_balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 600 }}>
                {Number(selectedCustomerObj.balance || selectedCustomerObj.wallet_balance || 0) > 0 ? '✓ Daily Ad Spend Funded' : '⚠ Recharge Needed'}
              </div>
            </div>

            {/* Tile 2: Total Leads Delivered */}
            <div className="desk-customer-kpi-metric-tile">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Total Leads Delivered
                </span>
                <Users size={15} color="#818cf8" />
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#ffffff', marginTop: 2 }}>
                {totalLeadsCount} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#cbd5e1' }}>Leads</span>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 600 }}>
                Routed to Customer CRM
              </div>
            </div>

            {/* Tile 3: Read by Client */}
            <div className="desk-customer-kpi-metric-tile">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Read by Client
                </span>
                <CheckCircle2 size={15} color="#34d399" />
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#34d399', marginTop: 2 }}>
                {readCount} <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#a7f3d0' }}>({readRatePct}%)</span>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 600 }}>
                Acknowledged in Lead Hub
              </div>
            </div>

            {/* Tile 4: Unread / Pending SLA */}
            <div className="desk-customer-kpi-metric-tile">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Unread / Pending SLA
                </span>
                <Clock size={15} color="#fbbf24" />
              </div>
              <div style={{
                fontSize: '1.35rem',
                fontWeight: 900,
                color: unreadCount > 0 ? '#fbbf24' : '#94a3b8',
                marginTop: 2
              }}>
                {unreadCount} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#cbd5e1' }}>Leads</span>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 600 }}>
                {unreadCount > 0 ? 'Awaiting Client Action' : 'All Leads Read ✓'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Customer Selector & Search Toolbar (Responsive) */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        marginBottom: 14,
        flexWrap: 'wrap',
        background: 'var(--adm-bg-card, #ffffff)',
        padding: '12px 16px',
        borderRadius: 12,
        border: '1px solid var(--adm-border, #e2e8f0)',
        boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
      }}>
        {/* Customer-Wise Smart Search Dropdown Filter */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: '1 1 340px', minWidth: 'min(260px, 100%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <Building2 size={18} style={{ color: '#4f46e5' }} />
            <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--adm-text-secondary, #1e293b)', letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>
              Customer Account:
            </span>
          </div>

          <div ref={customerDropdownRef} style={{ position: 'relative', flex: '1 1 240px', minWidth: 'min(220px, 100%)' }}>
            {/* Interactive Smart Search Trigger Button */}
            <button
              type="button"
              onClick={() => {
                setIsCustomerDropdownOpen((prev) => !prev);
                setCustomerSearchQuery('');
              }}
              style={{
                width: '100%',
                padding: '9px 14px',
                fontSize: '0.88rem',
                fontWeight: 700,
                color: selectedCustomerId !== 'all' ? 'var(--adm-text-primary, #1e1b4b)' : 'var(--adm-text-primary, #0f172a)',
                background: selectedCustomerId !== 'all' ? 'var(--adm-soft-indigo-bg, #eef2ff)' : 'var(--adm-bg-card, #ffffff)',
                border: selectedCustomerId !== 'all' ? '1.5px solid #6366f1' : '1px solid var(--adm-border-strong, #cbd5e1)',
                borderRadius: 10,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                boxShadow: selectedCustomerId !== 'all' ? '0 0 0 3px rgba(99, 102, 241, 0.15)' : 'none',
                outline: 'none',
                textAlign: 'left'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, overflow: 'hidden' }}>
                <span style={{ fontSize: '0.95rem' }}>🏢</span>
                <span style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  fontWeight: selectedCustomerId !== 'all' ? 800 : 700
                }}>
                  {selectedCustomerObj
                    ? `${selectedCustomerObj.companyName || selectedCustomerObj.name} (${customerLeads.length} leads)`
                    : `All Customers (${leads.length} total leads • ${customerFilterOptions.length} accounts)`}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                {selectedCustomerId !== 'all' && (
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedCustomerId('all');
                    }}
                    style={{
                      padding: '2px 6px',
                      borderRadius: 6,
                      background: 'rgba(99, 102, 241, 0.15)',
                      color: '#4f46e5',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center'
                    }}
                    title="Reset to All Customers"
                  >
                    ✕
                  </span>
                )}
                <ChevronDown size={16} style={{ color: 'var(--adm-text-muted, #64748b)', transform: isCustomerDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
              </div>
            </button>

            {/* Smart Search Dropdown Popup Menu */}
            {isCustomerDropdownOpen && (
              <div style={{
                position: 'absolute',
                top: 'calc(100% + 6px)',
                left: 0,
                width: '100%',
                minWidth: 'min(320px, 100%)',
                maxWidth: 'min(460px, calc(100vw - 32px))',
                background: 'var(--adm-bg-card, #ffffff)',
                borderRadius: 12,
                border: '1px solid var(--adm-border-strong, #cbd5e1)',
                boxShadow: '0 12px 30px rgba(15, 23, 42, 0.18)',
                zIndex: 100,
                padding: 8,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                animation: 'modal-pop-in 0.15s ease'
              }}>
                {/* Smart Search Input Header */}
                <div style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  background: 'var(--adm-bg-subtle, #f8fafc)',
                  borderRadius: 8,
                  border: '1.5px solid var(--adm-border-strong, #cbd5e1)',
                  padding: '2px 10px'
                }}>
                  <Search size={15} style={{ color: '#6366f1', flexShrink: 0, marginRight: 6 }} />
                  <input
                    ref={customerSearchInputRef}
                    type="text"
                    placeholder="Smart search by name, phone, email..."
                    value={customerSearchQuery}
                    onChange={(e) => setCustomerSearchQuery(e.target.value)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      padding: '8px 4px',
                      fontSize: '0.86rem',
                      fontWeight: 600,
                      width: '100%',
                      outline: 'none',
                      color: 'var(--adm-text-primary, #0f172a)'
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setIsCustomerDropdownOpen(false);
                      } else if (e.key === 'Enter' && filteredCustomerOptions.length > 0) {
                        const first = filteredCustomerOptions[0];
                        setSelectedCustomerId(first.key);
                        setIsCustomerDropdownOpen(false);
                      }
                    }}
                  />
                  {customerSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setCustomerSearchQuery('')}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#94a3b8',
                        cursor: 'pointer',
                        padding: '2px 4px',
                        fontSize: '0.85rem'
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Options List */}
                <div style={{ maxHeight: 290, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3, paddingRight: 2 }}>
                  {/* Option: All Customers */}
                  <div
                    onClick={() => {
                      setSelectedCustomerId('all');
                      setIsCustomerDropdownOpen(false);
                    }}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: selectedCustomerId === 'all' ? 'var(--adm-soft-blue-bg, #eff6ff)' : 'transparent',
                      border: selectedCustomerId === 'all' ? '1px solid var(--adm-soft-blue-border, #bfdbfe)' : '1px solid transparent',
                      transition: 'background 0.15s'
                    }}
                    onMouseEnter={(e) => {
                      if (selectedCustomerId !== 'all') e.currentTarget.style.background = 'var(--adm-bg-hover, #f8fafc)';
                    }}
                    onMouseLeave={(e) => {
                      if (selectedCustomerId !== 'all') e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                      <div style={{
                        width: 28,
                        height: 28,
                        borderRadius: 7,
                        background: 'var(--adm-soft-indigo-bg, #e0e7ff)',
                        color: 'var(--adm-soft-indigo-text, #4338ca)',
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: '0.85rem',
                        fontWeight: 800
                      }}>
                        🏢
                      </div>
                      <div>
                        <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--adm-soft-blue-text, #1e3a8a)' }}>
                          All Registered Customers
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted, #64748b)' }}>
                          {customerFilterOptions.length} active business accounts
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        color: 'var(--adm-soft-indigo-text, #4338ca)',
                        background: 'var(--adm-soft-indigo-bg, #e0e7ff)',
                        padding: '2px 8px',
                        borderRadius: 6
                      }}>
                        {leads.length} leads
                      </span>
                      {selectedCustomerId === 'all' && <Check size={15} style={{ color: '#2563eb' }} strokeWidth={2.8} />}
                    </div>
                  </div>

                  <div style={{ height: 1, background: 'var(--adm-border, #e2e8f0)', margin: '3px 0' }} />

                  {/* Filtered Customer Options */}
                  {filteredCustomerOptions.length === 0 ? (
                    <div style={{ padding: '16px 12px', textAlign: 'center', color: 'var(--adm-text-muted, #64748b)', fontSize: '0.84rem' }}>
                      No customers found matching "<strong>{customerSearchQuery}</strong>"
                    </div>
                  ) : (
                    filteredCustomerOptions.map((opt) => {
                      const cust = opt.customer || {};
                      const isSelected = String(selectedCustomerId) === String(opt.key);
                      const initial = (opt.companyName || 'C').charAt(0).toUpperCase();
                      const phoneDigits = String(cust.phone || opt.phone || '').replace(/\D/g, '').slice(-10);

                      return (
                        <div
                          key={opt.key}
                          onClick={() => {
                            setSelectedCustomerId(opt.key);
                            setIsCustomerDropdownOpen(false);
                          }}
                          style={{
                            padding: '8px 12px',
                            borderRadius: 8,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            background: isSelected ? 'var(--adm-soft-blue-bg, #eff6ff)' : 'transparent',
                            border: isSelected ? '1px solid var(--adm-soft-blue-border, #bfdbfe)' : '1px solid transparent',
                            transition: 'background 0.15s'
                          }}
                          onMouseEnter={(e) => {
                            if (!isSelected) e.currentTarget.style.background = 'var(--adm-bg-hover, #f8fafc)';
                          }}
                          onMouseLeave={(e) => {
                            if (!isSelected) e.currentTarget.style.background = 'transparent';
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                            <div style={{
                              width: 30,
                              height: 30,
                              minWidth: 30,
                              borderRadius: 8,
                              background: isSelected ? 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)' : 'var(--adm-bg-muted, #f1f5f9)',
                              color: isSelected ? '#ffffff' : 'var(--adm-text-body, #334155)',
                              display: 'grid',
                              placeItems: 'center',
                              fontSize: '0.85rem',
                              fontWeight: 800
                            }}>
                              {initial}
                            </div>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{
                                fontSize: '0.86rem',
                                fontWeight: 800,
                                color: isSelected ? 'var(--adm-soft-blue-text, #1e3a8a)' : 'var(--adm-text-primary, #0f172a)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                              }}>
                                {opt.displayName}
                              </div>
                              <div style={{
                                fontSize: '0.73rem',
                                color: 'var(--adm-text-muted, #64748b)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                flexWrap: 'wrap',
                                marginTop: 1
                              }}>
                                {phoneDigits && (
                                  <span style={{ fontFamily: 'monospace' }}>
                                    +91 {phoneDigits}
                                  </span>
                                )}
                                {cust.category && (
                                  <span>• {cust.category}</span>
                                )}
                                {cust.balance != null && (
                                  <span style={{ color: Number(cust.balance) > 0 ? '#059669' : '#94a3b8', fontWeight: 700 }}>
                                    • Bal: ₹{Number(cust.balance).toLocaleString('en-IN')}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                            <span style={{
                              fontSize: '0.75rem',
                              fontWeight: 800,
                              color: opt.leadCount > 0 ? '#059669' : '#94a3b8',
                              background: opt.leadCount > 0 ? 'var(--adm-soft-emerald-bg, #ecfdf5)' : 'var(--adm-bg-muted, #f1f5f9)',
                              border: opt.leadCount > 0 ? '1px solid var(--adm-soft-emerald-border, #a7f3d0)' : '1px solid var(--adm-border, #e2e8f0)',
                              padding: '2px 8px',
                              borderRadius: 6,
                              whiteSpace: 'nowrap'
                            }}>
                              {opt.leadCount} {opt.leadCount === 1 ? 'lead' : 'leads'}
                            </span>
                            {isSelected && <Check size={15} style={{ color: '#2563eb' }} strokeWidth={2.8} />}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {selectedCustomerId !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedCustomerId('all')}
              style={{
                background: 'var(--adm-bg-muted, #f1f5f9)',
                border: '1px solid var(--adm-border-strong, #cbd5e1)',
                borderRadius: 8,
                padding: '8px 12px',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--adm-text-body, #475569)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                whiteSpace: 'nowrap'
              }}
            >
              <X size={14} /> Clear Customer Filter
            </button>
          )}
        </div>

        {/* Search input */}
        <div className="desk-search-wrap" style={{ margin: 0, minWidth: 'min(220px, 100%)', flex: '1 1 220px' }}>
          <Search size={16} className="desk-search-icon" />
          <input
            type="text"
            className="desk-search-input"
            placeholder="Search leads, phone, company..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: '100%' }}
          />
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="desk-filter-bar" style={{ marginBottom: 14 }}>
        <div className="desk-tabs">
          <button type="button" className={`desk-tab ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
            All ({customerLeads.length})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'held' ? 'active' : ''}`}
            onClick={() => setFilter('held')}
            style={
              filter === 'held'
                ? { background: '#d97706', borderColor: '#d97706', color: '#ffffff', fontWeight: 800 }
                : { color: '#b45309', borderColor: '#fde68a', background: heldCount > 0 ? '#fffbeb' : undefined, fontWeight: 800 }
            }
          >
            📦 Line-Up / Archive ({heldCount})
          </button>
          {heldCount > 0 && (
            <button
              type="button"
              disabled={Boolean(releasingKey)}
              onClick={() =>
                handleReleaseHeld({
                  customerId: selectedCustomerObj?.id || '',
                  leadIds: selectedCustomerObj ? [] : customerLeads.filter(isLeadHeld).map((x) => x.id),
                  label: selectedCustomerObj?.companyName || selectedCustomerObj?.name || 'Active Clients',
                })
              }
              className="desk-tab"
              style={{
                background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                borderColor: '#4f46e5',
                color: '#ffffff',
                fontWeight: 800,
              }}
            >
              🚀 Release All Held ({heldCount})
            </button>
          )}
          <button
            type="button"
            className={`desk-tab ${filter === 'read' ? 'active' : ''}`}
            onClick={() => setFilter('read')}
            style={
              filter === 'read'
                ? { background: '#059669', borderColor: '#059669', color: '#ffffff', fontWeight: 800 }
                : { color: '#059669', borderColor: 'var(--adm-soft-emerald-border, #a7f3d0)', fontWeight: 700 }
            }
          >
            ✓ Read by Client ({readCount})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'unread' ? 'active' : ''}`}
            onClick={() => setFilter('unread')}
            style={
              filter === 'unread'
                ? { background: '#d97706', borderColor: '#d97706', color: '#ffffff', fontWeight: 800 }
                : { color: '#d97706', borderColor: 'var(--adm-soft-amber-border, #fde68a)', fontWeight: 700 }
            }
          >
            ⏳ Unread ({unreadCount})
          </button>
          <button type="button" className={`desk-tab ${filter === 'urgent' ? 'active' : ''}`} onClick={() => setFilter('urgent')}>
            Urgent SLA ({urgentCount})
          </button>
          <button type="button" className={`desk-tab ${filter === 'new' ? 'active' : ''}`} onClick={() => setFilter('new')}>
            New Inbound ({newCount})
          </button>
          <button type="button" className={`desk-tab ${filter === 'qualified' ? 'active' : ''}`} onClick={() => setFilter('qualified')}>
            Qualified ({qualifiedCount})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'accounts' ? 'active' : ''}`}
            onClick={() => setFilter('accounts')}
            style={
              filter === 'accounts'
                ? { background: '#4f46e5', borderColor: '#4f46e5', color: '#ffffff', fontWeight: 800 }
                : { color: '#6366f1', borderColor: 'var(--adm-soft-indigo-border, #c7d2fe)', fontWeight: 800 }
            }
          >
            🏢 Client Accounts ({customerFilterOptions.length})
          </button>
        </div>
      </div>

      {filter === 'accounts' ? (
        /* Client Accounts Direct Lead Assignment & Assigned History Table */
        <div className="desk-table-card">
          <SmartTable
            title="Client Accounts — Direct Lead Dispatch & Assigned History"
            defaultPageSize={15}
            exportFilename="sales-client-lead-accounts"
          >
            <table className="desk-table">
              <thead>
                <tr>
                  <th>Client Account &amp; Workspace</th>
                  <th>Client Contact</th>
                  <th>Wallet Balance</th>
                  <th>Leads Assigned Till Yet</th>
                  <th style={{ textAlign: 'right' }}>Direct Lead Actions</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const q = search.toLowerCase().trim();
                  const accountRows = customerFilterOptions.filter((opt) => {
                    if (selectedCustomerId !== 'all' && String(opt.key) !== String(selectedCustomerId)) return false;
                    if (!q) return true;
                    const c = opt.customer || {};
                    const hay = [
                      opt.displayName,
                      c.companyName,
                      c.name,
                      c.username,
                      c.phone,
                      c.email,
                      c.city,
                      c.category,
                    ]
                      .filter(Boolean)
                      .join(' ')
                      .toLowerCase();
                    return hay.includes(q);
                  });

                  if (accountRows.length === 0) {
                    return (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: '44px 24px', color: 'var(--adm-text-muted, #64748b)' }}>
                          No client accounts match your search filter.
                        </td>
                      </tr>
                    );
                  }

                  return accountRows.map((opt) => {
                    const cust = opt.customer || {};
                    const userHandle = String(cust.username || '').replace(/^@/, '').trim();
                    const cleanCustDigits = String(cust.phone || '').replace(/\D/g, '').slice(-10);
                    const custLeadsList = leads.filter((l) => matchLeadToCustomer(l, cust));
                    const custReadCnt = custLeadsList.filter(isLeadRead).length;
                    const custUnreadCnt = custLeadsList.length - custReadCnt;
                    const bal = Number(cust.balance ?? cust.walletBalance ?? cust.wallet_balance ?? 0);

                    return (
                      <tr key={opt.key}>
                        <td>
                          <a
                            href={buildCustomerLeadHref(cust, 'history', 'leads')}
                            onClick={(e) => navigateToCustomerLeadPage(cust, 'history', 'leads', e)}
                            style={{
                              fontWeight: 800,
                              fontSize: '0.94rem',
                              color: 'var(--adm-soft-blue-text, #1e3a8a)',
                              textDecoration: 'none',
                            }}
                          >
                            🏢 {opt.displayName}
                          </a>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                            {userHandle && (
                              <span
                                style={{
                                  fontSize: '0.73rem',
                                  fontWeight: 700,
                                  color: '#6366f1',
                                  background: 'var(--adm-soft-indigo-bg, #eef2ff)',
                                  border: '1px solid var(--adm-soft-indigo-border, #c7d2fe)',
                                  padding: '1px 6px',
                                  borderRadius: 4,
                                }}
                              >
                                @{userHandle}
                              </span>
                            )}
                            {cust.category && (
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  color: 'var(--adm-text-body, #475569)',
                                  background: 'var(--adm-bg-muted, #f1f5f9)',
                                  padding: '1px 6px',
                                  borderRadius: 4,
                                }}
                              >
                                {cust.category}
                              </span>
                            )}
                            {cust.city && (
                              <span style={{ fontSize: '0.73rem', color: 'var(--adm-text-muted, #64748b)' }}>
                                • {cust.city}
                              </span>
                            )}
                          </div>
                        </td>

                        <td>
                          {cleanCustDigits ? (
                            <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#059669', fontFamily: 'monospace' }}>
                              +91 {cleanCustDigits}
                            </div>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '0.82rem' }}>—</span>
                          )}
                          {cust.email && (
                            <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                              {cust.email}
                            </div>
                          )}
                        </td>

                        <td>
                          <div style={{ fontWeight: 800, color: bal > 0 ? '#059669' : '#e11d48', fontSize: '0.9rem' }}>
                            ₹{bal.toLocaleString('en-IN')}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>
                            {bal > 0 ? 'Funded ✓' : 'Low / Unfunded'}
                          </div>
                        </td>

                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span className="desk-pill pill-indigo" style={{ fontWeight: 800 }}>
                              {custLeadsList.length} Total Assigned
                            </span>
                            {custReadCnt > 0 && (
                              <span className="desk-pill pill-emerald" style={{ fontWeight: 800, fontSize: '0.72rem' }}>
                                ✓ {custReadCnt} Read
                              </span>
                            )}
                            {custUnreadCnt > 0 && (
                              <span className="desk-pill pill-amber" style={{ fontWeight: 800, fontSize: '0.72rem' }}>
                                ⏳ {custUnreadCnt} Unread
                              </span>
                            )}
                          </div>
                        </td>

                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                            <a
                              href={buildCustomerLeadHref(cust, 'add', 'leads')}
                              onClick={(e) => navigateToCustomerLeadPage(cust, 'add', 'leads', e)}
                              className="desk-action-btn"
                              style={{
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '6px 12px',
                                fontSize: '0.78rem',
                                fontWeight: 800,
                                background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                                color: '#ffffff',
                                borderColor: '#059669',
                              }}
                              title={`Add lead directly to ${opt.displayName} in dedicated page`}
                            >
                              <Plus size={13} strokeWidth={2.6} /> Add Lead
                            </a>
                            <a
                              href={buildCustomerLeadHref(cust, 'history', 'leads')}
                              onClick={(e) => navigateToCustomerLeadPage(cust, 'history', 'leads', e)}
                              className="desk-action-btn"
                              style={{
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '6px 12px',
                                fontSize: '0.78rem',
                                fontWeight: 800,
                                background: 'var(--adm-soft-indigo-bg, #eef2ff)',
                                color: 'var(--adm-soft-indigo-text, #4f46e5)',
                                borderColor: 'var(--adm-soft-indigo-border, #c7d2fe)',
                              }}
                              title={`See all ${custLeadsList.length} leads assigned till yet to ${opt.displayName}`}
                            >
                              <Layers size={13} /> Assigned Leads ({custLeadsList.length})
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </SmartTable>
        </div>
      ) : (
      /* Leads SmartTable */
      <div className="desk-table-card">
        <SmartTable title="Inbound Leads" defaultPageSize={15} exportFilename="sales-inbound-leads">
          <table className="desk-table">
            <thead>
              <tr>
                <th>Inbound Buyer Phone</th>
                <th>Assigned Client Account</th>
                <th>Client Contact</th>
                <th>Client Read Status</th>
                <th>Received At</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--adm-text-muted, #64748b)' }}>
                    <div
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: '50%',
                        background: 'var(--adm-bg-muted, #f1f5f9)',
                        color: 'var(--adm-text-muted, #64748b)',
                        display: 'grid',
                        placeItems: 'center',
                        margin: '0 auto 12px auto',
                      }}
                    >
                      <Search size={22} />
                    </div>
                    <h3 style={{ margin: '0 0 6px 0', fontSize: '1.05rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                      No Leads Found
                    </h3>
                    <p style={{ margin: 0, color: 'var(--adm-text-muted, #64748b)', fontSize: '0.86rem' }}>
                      {selectedCustomerId !== 'all'
                        ? `No leads match the current filters for ${selectedCustomerObj?.companyName || selectedCustomerObj?.name || 'this customer'}.`
                        : 'No inbound leads match your selected search or filter criteria.'}
                    </p>
                    {(selectedCustomerId !== 'all' || filter !== 'all' || search) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId('all');
                          setFilter('all');
                          setSearch('');
                        }}
                        className="desk-action-btn"
                        style={{ marginTop: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        <RotateCcw size={14} /> Reset All Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((lead) => {
                  const rawDigits = String(lead.phone || lead.name || '').replace(/\D/g, '').slice(-10);
                  const cleanPhone = rawDigits.length === 10 ? `+91 ${rawDigits}` : (lead.phone || lead.name || '—');
                  const callDigits = rawDigits.length === 10 ? `+91${rawDigits}` : (lead.phone || '');
                  const targetComp = lead.company || lead.assignedCompany || lead.customerCompanyName || 'Client Account';
                  const matchedCust = resolveCustomerForLead(lead, deskCustomers);
                  const customerName = matchedCust?.companyName || matchedCust?.name || targetComp;
                  const customerPhoneDigits = matchedCust?.phone
                    ? String(matchedCust.phone).replace(/\D/g, '').slice(-10)
                    : (lead.customerPhone ? String(lead.customerPhone).replace(/\D/g, '').slice(-10) : '');
                  const customerUser = String(matchedCust?.username || lead.customerUsername || '').replace(/^@/, '').trim();
                  const userAssignedCount = matchedCust
                    ? leads.filter((item) => matchLeadToCustomer(item, matchedCust)).length
                    : 1;
                  const isRead = isLeadRead(lead);
                  const rawTimestamp = lead.createdAt || lead.time || '';

                  return (
                    <tr key={lead.id}>
                      {/* 1. Inbound Buyer Phone */}
                      <td>
                        <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)', fontFamily: 'monospace' }}>
                          {cleanPhone}
                        </div>
                        {lead.name && /[a-zA-Z]/.test(String(lead.name)) && (
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--adm-text-body, #334155)', marginTop: 2 }}>
                            👤 {lead.name}
                          </div>
                        )}
                        {(lead.id || lead.category || lead.city) && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                            {lead.id && (
                              <span style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontFamily: 'monospace' }}>
                                {lead.id}
                              </span>
                            )}
                            {lead.category && (
                              <span
                                style={{
                                  fontSize: '0.70rem',
                                  fontWeight: 700,
                                  color: 'var(--adm-text-body, #475569)',
                                  background: 'var(--adm-bg-muted, #f1f5f9)',
                                  padding: '1px 6px',
                                  borderRadius: 4,
                                }}
                              >
                                {lead.category}
                              </span>
                            )}
                            {lead.city && (
                              <span
                                style={{
                                  fontSize: '0.70rem',
                                  fontWeight: 600,
                                  color: 'var(--adm-text-muted, #64748b)',
                                }}
                              >
                                📍 {lead.city}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* 2. Assigned Client Account */}
                      <td>
                        <div>
                          <a
                            href={buildCustomerLeadHref(matchedCust, 'history', 'leads')}
                            onClick={(e) => navigateToCustomerLeadPage(matchedCust, 'history', 'leads', e)}
                            style={{
                              fontWeight: 800,
                              fontSize: '0.92rem',
                              color: 'var(--adm-soft-blue-text, #1e3a8a)',
                              textDecoration: 'none',
                            }}
                            title={`View all ${userAssignedCount} leads assigned to ${customerName}`}
                          >
                            🏢 {customerName}
                          </a>
                        </div>
                        {customerUser && (
                          <div style={{ marginTop: 3 }}>
                            <span
                              style={{
                                fontSize: '0.73rem',
                                fontWeight: 700,
                                color: '#6366f1',
                                background: 'var(--adm-soft-indigo-bg, #eef2ff)',
                                border: '1px solid var(--adm-soft-indigo-border, #c7d2fe)',
                                padding: '1px 6px',
                                borderRadius: 4,
                              }}
                            >
                              @{customerUser}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* 3. Client Contact */}
                      <td>
                        {customerPhoneDigits ? (
                          <span
                            style={{
                              fontSize: '0.86rem',
                              fontWeight: 800,
                              color: '#059669',
                              fontFamily: 'monospace',
                            }}
                          >
                            +91 {customerPhoneDigits}
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '0.82rem' }}>—</span>
                        )}
                      </td>

                      {/* 4. Client Read / Line-Up Archive Status */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {isLeadHeld(lead) ? (
                            <span
                              className="desk-pill pill-amber"
                              style={{ fontWeight: 900, background: '#fef3c7', color: '#92400e', border: '1px solid #f59e0b' }}
                              title={lead.heldReason || 'Hidden from client until payment or manual release'}
                            >
                              📦 HELD IN LINE-UP
                            </span>
                          ) : isRead ? (
                            <span className="desk-pill pill-emerald" style={{ fontWeight: 800 }}>
                              ✓ Marked as Read
                            </span>
                          ) : (
                            <span className="desk-pill pill-amber" style={{ fontWeight: 800 }}>
                              ⏳ Unread by Client
                            </span>
                          )}
                          {lead.priority === 'Urgent' && !isLeadHeld(lead) && (
                            <span className="desk-pill pill-rose" style={{ fontSize: '0.68rem', fontWeight: 800 }}>
                              Urgent SLA
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 5. Received At */}
                      <td>
                        <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--adm-text-body, #334155)' }}>
                          {rawTimestamp
                            ? formatIndianDateTime(rawTimestamp, lead.createdAtRaw || lead.created_at)
                            : '—'}
                        </span>
                      </td>

                      {/* 6. Actions (Release Held + Direct User Lead Assignment + Assigned Leads History + Buyer Contact) */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                          {isLeadHeld(lead) && (
                            <button
                              type="button"
                              disabled={releasingKey === lead.id}
                              onClick={() =>
                                handleReleaseHeld({
                                  leadIds: [lead.id],
                                  customerId: lead.customerId || matchedCust?.id || '',
                                  label: customerName,
                                })
                              }
                              className="desk-action-btn"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '6px 11px',
                                fontSize: '0.76rem',
                                fontWeight: 800,
                                background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)',
                                color: '#ffffff',
                                borderColor: '#4f46e5',
                                cursor: 'pointer',
                              }}
                              title="Release this held lead immediately into the client's My Leads inbox"
                            >
                              <Send size={12} /> {releasingKey === lead.id ? 'Releasing...' : 'Release Now'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setEditingLead(lead)}
                            className="desk-action-btn"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '6px 11px',
                              fontSize: '0.76rem',
                              fontWeight: 800,
                              background: 'var(--adm-soft-amber-bg, #fffbeb)',
                              color: 'var(--adm-soft-amber-text, #b45309)',
                              borderColor: 'var(--adm-soft-amber-border, #fde68a)',
                              cursor: 'pointer',
                            }}
                            title={`Edit lead ${cleanPhone} (${lead.id})`}
                          >
                            <Edit3 size={13} /> Edit Lead
                          </button>
                          <a
                            href={buildCustomerLeadHref(matchedCust, 'add', 'leads')}
                            onClick={(e) => navigateToCustomerLeadPage(matchedCust, 'add', 'leads', e)}
                            className="desk-action-btn"
                            style={{
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '6px 11px',
                              fontSize: '0.76rem',
                              fontWeight: 800,
                              background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                              color: '#ffffff',
                              borderColor: '#059669',
                            }}
                            title={`Add lead directly to ${customerName} (opens dedicated page)`}
                          >
                            <Plus size={13} strokeWidth={2.6} /> Add Lead
                          </a>
                          <a
                            href={buildCustomerLeadHref(matchedCust, 'history', 'leads')}
                            onClick={(e) => navigateToCustomerLeadPage(matchedCust, 'history', 'leads', e)}
                            className="desk-action-btn"
                            style={{
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '6px 11px',
                              fontSize: '0.76rem',
                              fontWeight: 800,
                              background: 'var(--adm-soft-indigo-bg, #eef2ff)',
                              color: 'var(--adm-soft-indigo-text, #4f46e5)',
                              borderColor: 'var(--adm-soft-indigo-border, #c7d2fe)',
                            }}
                            title={`See all ${userAssignedCount} leads assigned till yet to ${customerName}`}
                          >
                            <Layers size={13} /> Assigned Leads ({userAssignedCount})
                          </a>
                          <a
                            href={`tel:${callDigits}`}
                            className="desk-action-btn"
                            style={{
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '6px 11px',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                            }}
                          >
                            <Phone size={13} /> Call Buyer
                          </a>
                          <a
                            href={`https://wa.me/91${rawDigits}?text=Hello,%20thank%20you%20for%20your%20inquiry%20with%20${encodeURIComponent(customerName)}.`}
                            target="_blank"
                            rel="noreferrer"
                            className="desk-action-btn"
                            style={{
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '6px 11px',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              background: 'var(--adm-soft-emerald-bg, #ecfdf5)',
                              color: 'var(--adm-soft-emerald-text, #065f46)',
                              borderColor: 'var(--adm-soft-emerald-border, #a7f3d0)',
                            }}
                          >
                            <MessageSquare size={13} color="#059669" /> WhatsApp
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </SmartTable>
      </div>
      )}

      {/* ADD LEAD MODAL IN LEAD MANAGEMENT DESK */}
      <QuickBulkLeadDispatchModal
        isOpen={isAddLeadModalOpen}
        onClose={() => setIsAddLeadModalOpen(false)}
        customers={deskCustomers}
        initialCustomerKey={addLeadInitialKey}
        existingLeads={leads}
        onDispatched={(summary) => {
          if (Array.isArray(summary.leads) && summary.leads.length > 0) {
            const addedIds = new Set(summary.leads.map((l) => l.id));
            setLeads((prev) => [...summary.leads, ...prev.filter((l) => !addedIds.has(l.id))]);
          }
          setLeadSuccessToast(summary);
        }}
      />

      {/* EDIT LEAD MODAL IN LEAD MANAGEMENT DESK */}
      <SalesEditLeadModal
        isOpen={Boolean(editingLead)}
        lead={editingLead}
        customers={deskCustomers}
        onClose={() => setEditingLead(null)}
        onSaved={(updatedLead) => {
          setLeads((prev) => prev.map((l) => (l.id === updatedLead.id ? { ...l, ...updatedLead } : l)));
          fetchAuthoritativeDeskData();
        }}
      />
    </div>
  );
}

/* ==========================================================================
   DESK 4: PROFILE COMPLETION (Complete Customer Intake Dossier Desk)
   ========================================================================== */
export function ProfileCompletionDesk({ customers = [], setCustomers }) {
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'complete' | 'incomplete'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProfileCust, setSelectedProfileCust] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);

  // Auto-sync fresh customer profiles from backend PostgreSQL on mount
  const handleSyncLatest = React.useCallback(async () => {
    setIsSyncing(true);
    try {
      const state = await crmApi.syncStateFromPostgres();
      if (state && Array.isArray(state.customers) && typeof setCustomers === 'function') {
        setCustomers(state.customers);
      }
    } catch (e) {
      console.warn('[Profile sync note]', e);
    } finally {
      setIsSyncing(false);
    }
  }, [setCustomers]);

  useEffect(() => {
    handleSyncLatest();
    const handleSyncEvent = (e) => {
      const state = e?.detail;
      if (state && Array.isArray(state.customers) && typeof setCustomers === 'function') {
        setCustomers(state.customers);
      }
    };
    window.addEventListener('growthline_postgres_synced', handleSyncEvent);
    window.addEventListener('growthline_active_user_changed', handleSyncLatest);
    return () => {
      window.removeEventListener('growthline_postgres_synced', handleSyncEvent);
      window.removeEventListener('growthline_active_user_changed', handleSyncLatest);
    };
  }, [handleSyncLatest, setCustomers]);

  const handleMarkComplete = (custId) => {
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id !== custId) return c;
        try {
          crmApi.patchCustomer(c.id, { profileStatus: 'complete', kycPercent: 100, verified: true });
        } catch (e) { }
        const updated = { ...c, kycPercent: 100, profileStatus: 'complete', verified: true };
        if (selectedProfileCust?.id === custId) {
          setSelectedProfileCust(updated);
        }
        return updated;
      })
    );
  };

  const handleCopyProfile = (cust) => {
    if (!cust) return;
    const text = `
=== AD MAFIA CUSTOMER PROFILE DOSSIER ===
Company / Name: ${cust.companyName || cust.name || 'Not Provided'}
Contact Person: ${cust.contactPerson || cust.contact || cust.username || 'Not Provided'}
Username: @${cust.username || 'user'}
Workspace ID: ${cust.id}
Mobile Phone: +91 ${cust.phone}
Work Email: ${cust.email || 'Not Provided'}
Personal / Backup Email: ${cust.personalEmail || 'Not Provided'}
Category: ${cust.category || 'General'}
Industry: ${cust.industry || 'General'}
Website: ${cust.website || cust.domain || 'Not Configured'}
Location: ${cust.city || 'Not Specified'}, ${cust.state || 'Not Specified'}, ${cust.country || 'India'}
KYC Status: ${(cust.kycPercent === 100 || cust.profileStatus === 'complete') ? '100% KYC Complete & Verified' : 'Pending KYC Audit (' + (cust.kycPercent || 25) + '%)'}
Wallet Balance: ₹${(cust.walletBalance ?? cust.balance ?? 0).toLocaleString('en-IN')}
Daily Budget Pacing: ₹${(cust.dailyAdSpend ?? cust.dailyPacing ?? 300).toLocaleString('en-IN')}/day
Total Lifetime Paid: ₹${(cust.amountPaid || cust.totalLifetimePaid || 0).toLocaleString('en-IN')}
Lead Delivery Status: ${(cust.kycPercent === 100 || cust.profileStatus === 'complete') ? 'Active & Delivering' : 'Pending Verification'}
Scheduled Active Days: ${Array.isArray(cust.activeDays) ? cust.activeDays.join(', ') : 'MON, TUE, WED, THU, FRI'}
Registration Date: ${cust.registeredAt || 'Active'}
Profile Completed At: ${cust.completedAt || 'Recently Active'}
========================================
`.trim();
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
      setCopyFeedback(true);
      setTimeout(() => setCopyFeedback(false), 2500);
    }
  };

  const completeList = customers.filter((c) => c.kycPercent === 100 || c.profileStatus === 'complete');
  const incompleteList = customers.filter((c) => (c.kycPercent || 0) < 100 && c.profileStatus !== 'complete');

  const tabFiltered = filterTab === 'complete' ? completeList : (filterTab === 'incomplete' ? incompleteList : customers);
  const displayedList = tabFiltered.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      (c.name || '').toLowerCase().includes(q) ||
      (c.companyName || '').toLowerCase().includes(q) ||
      (c.contact || '').toLowerCase().includes(q) ||
      (c.contactPerson || '').toLowerCase().includes(q) ||
      (c.username || '').toLowerCase().includes(q) ||
      (c.phone || '').includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.personalEmail || '').toLowerCase().includes(q) ||
      (c.city || '').toLowerCase().includes(q) ||
      (c.state || '').toLowerCase().includes(q) ||
      (c.country || '').toLowerCase().includes(q) ||
      (c.category || '').toLowerCase().includes(q) ||
      (c.industry || '').toLowerCase().includes(q) ||
      (c.website || '').toLowerCase().includes(q) ||
      (c.domain || '').toLowerCase().includes(q) ||
      (c.id || '').toLowerCase().includes(q)
    );
  });

  const avgCompletion = customers.length ? Math.round(customers.reduce((a, b) => a + (b.kycPercent || 0), 0) / customers.length) : 0;

  return (
    <div className="desk-page-container">
      {/* Header */}
      <div className="desk-header">
        <div>
          <div className="desk-breadcrumb">SUB ADMIN &amp; SUPPORT OPERATIONS / DESK 04</div>
          <h1 className="desk-title">Profile Completion</h1>
          <p className="desk-subtitle">
            Authoritative registry of all customer profile intake information (Company Name, Contact Person, Work &amp; Personal Email, City, State, Country, Industry, Website, and KYC Verification).
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            type="button"
            className="desk-action-btn"
            onClick={handleSyncLatest}
            disabled={isSyncing}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
          >
            <RefreshCw size={15} className={isSyncing ? 'spin-anim' : ''} />
            <span>{isSyncing ? 'Syncing...' : '↻ Sync Latest Profiles'}</span>
          </button>
        </div>
      </div>

      {/* KPI Quad Grid */}
      <div className="desk-kpi-grid">
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">COMPLETED PROFILES</div>
          <div className="desk-kpi-val text-emerald">{completeList.length}</div>
          <div className="desk-kpi-sub">100% KYC Verified &amp; Active</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">PENDING AUDIT</div>
          <div className="desk-kpi-val text-amber">{incompleteList.length}</div>
          <div className="desk-kpi-sub">Workspaces pending audit</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">AVG KYC SCORE</div>
          <div className="desk-kpi-val text-indigo">{avgCompletion}%</div>
          <div className="desk-kpi-sub">Platform compliance score</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">TOTAL PROFILES</div>
          <div className="desk-kpi-val text-indigo">{customers.length}</div>
          <div className="desk-kpi-sub">Registered Client Accounts</div>
        </div>
      </div>

      {/* Tab Filter, View Toggle & Search Row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, margin: '20px 0 16px 0' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setFilterTab('all')}
            className={`desk-preset-btn ${filterTab === 'all' ? 'active' : ''}`}
            style={{
              background: filterTab === 'all' ? 'var(--adm-btn-primary-bg, #0f172a)' : 'var(--adm-bg-subtle, #f8fafc)',
              color: filterTab === 'all' ? '#ffffff' : 'var(--adm-text-body, #334155)',
              padding: '7px 16px',
              borderRadius: 8,
              fontWeight: 700,
              fontSize: '0.86rem',
              border: '1.5px solid var(--adm-border-strong, #cbd5e1)',
              cursor: 'pointer'
            }}
          >
            All Workspaces ({customers.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('complete')}
            className={`desk-preset-btn ${filterTab === 'complete' ? 'active' : ''}`}
            style={{
              background: filterTab === 'complete' ? '#059669' : 'var(--adm-soft-emerald-bg, #ecfdf5)',
              color: filterTab === 'complete' ? '#ffffff' : 'var(--adm-soft-emerald-text, #047857)',
              padding: '7px 16px',
              borderRadius: 8,
              fontWeight: 700,
              fontSize: '0.86rem',
              border: '1.5px solid var(--adm-soft-emerald-border, #a7f3d0)',
              cursor: 'pointer'
            }}
          >
            ✓ Completed Profiles ({completeList.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('incomplete')}
            className={`desk-preset-btn ${filterTab === 'incomplete' ? 'active' : ''}`}
            style={{
              background: filterTab === 'incomplete' ? '#d97706' : 'var(--adm-soft-amber-bg, #fffbeb)',
              color: filterTab === 'incomplete' ? '#ffffff' : 'var(--adm-soft-amber-text, #b45309)',
              padding: '7px 16px',
              borderRadius: 8,
              fontWeight: 700,
              fontSize: '0.86rem',
              border: '1.5px solid var(--adm-soft-amber-border, #fde68a)',
              cursor: 'pointer'
            }}
          >
            ⏳ Pending KYC Audit ({incompleteList.length})
          </button>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', minWidth: 'min(260px, 100%)', flex: '1 1 240px' }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search company, contact, phone, email, city..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 14px 8px 36px',
                borderRadius: 8,
                border: '1.5px solid var(--adm-border-strong, #cbd5e1)',
                fontSize: '0.85rem',
                outline: 'none',
                background: 'var(--adm-bg-card, #ffffff)'
              }}
            />
          </div>
        </div>
      </div>

      {/* MASTER SMARTTABLE VIEW */}
      <div className="desk-table-card">
        <SmartTable title="Customer Profile Completion" exportFilename="sales-profiles" defaultPageSize={10}>
          <table className="desk-table">
            <thead>
              <tr>
                <th>Company &amp; Workspace</th>
                <th>Contact Person &amp; Mobile</th>
                <th>Work &amp; Backup Email</th>
                <th>Category &amp; Industry</th>
                <th>Location (City, State)</th>
                <th>Website</th>
                <th>KYC Audit Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {displayedList.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--adm-text-muted, #64748b)' }}>
                    <Building2 size={36} color="#94a3b8" style={{ margin: '0 auto 10px' }} />
                    <div style={{ fontWeight: 700, color: 'var(--adm-text-body, #334155)' }}>No Customer Profiles Found</div>
                    <div style={{ fontSize: '0.84rem' }}>Try clearing the search query or changing filter tab.</div>
                  </td>
                </tr>
              ) : (
                displayedList.map((c) => {
                  const isComplete = c.kycPercent === 100 || c.profileStatus === 'complete';
                  const identity = resolveCustomerIdentity(c, customers);
                  const companyDisplayName = identity.displayName;
                  const contactDisplayName = identity.contactPerson;
                  const cleanPhone = String(c.phone || '').replace(/\D/g, '').slice(-10);

                  return (
                    <tr key={c.id}>
                      {/* 1. Company & Workspace */}
                      <td>
                        <div style={{ fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)', fontSize: '0.94rem' }}>
                          {companyDisplayName}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700, color: '#4f46e5', background: 'var(--adm-soft-indigo-bg, #eef2ff)', padding: '1px 6px', borderRadius: 4, fontSize: '0.74rem' }}>
                            @{c.username || 'user'}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontFamily: 'monospace' }}>
                            {c.id}
                          </span>
                        </div>
                      </td>

                      {/* 2. Contact Person & Mobile */}
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)', fontSize: '0.90rem' }}>
                          {contactDisplayName}
                        </div>
                        <div style={{ fontWeight: 800, color: '#059669', fontFamily: 'monospace', fontSize: '0.88rem', marginTop: 2 }}>
                          +91 {cleanPhone || c.phone}
                        </div>
                      </td>

                      {/* 3. Work & Backup Email */}
                      <td>
                        <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)', wordBreak: 'break-all' }}>
                          {c.email ? (
                            <a href={`mailto:${c.email}`} style={{ color: '#2563eb', textDecoration: 'none' }}>
                              {c.email}
                            </a>
                          ) : (
                            <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Not Provided</span>
                          )}
                        </div>
                        {c.personalEmail && (
                          <div style={{ fontSize: '0.76rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2, wordBreak: 'break-all' }}>
                            Backup: {c.personalEmail}
                          </div>
                        )}
                      </td>

                      {/* 4. Category & Industry */}
                      <td>
                        <span
                          style={{
                            background: 'var(--adm-bg-muted, #f1f5f9)',
                            color: 'var(--adm-text-body, #334155)',
                            padding: '2px 8px',
                            borderRadius: 6,
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            display: 'inline-block'
                          }}
                        >
                          {c.category || 'General'}
                        </span>
                        <div style={{ fontSize: '0.76rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                          {c.industry || 'Standard Niche'}
                        </div>
                      </td>

                      {/* 5. Location (City, State) */}
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)', fontSize: '0.88rem' }}>
                          {[c.city, c.state].filter(Boolean).join(', ') || '—'}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--adm-text-muted, #64748b)' }}>
                          {c.country || 'India'}
                        </div>
                      </td>

                      {/* 6. Website */}
                      <td>
                        {c.website || c.domain ? (
                          <a
                            href={c.website?.startsWith('http') ? c.website : `https://${c.website || c.domain}`}
                            target="_blank"
                            rel="noreferrer"
                            style={{ color: '#2563eb', textDecoration: 'none', fontWeight: 600, fontSize: '0.84rem', display: 'inline-flex', alignItems: 'center', gap: 3, wordBreak: 'break-all' }}
                          >
                            <Globe size={13} /> {c.website || c.domain} ↗
                          </a>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '0.80rem' }}>—</span>
                        )}
                      </td>

                      {/* 7. KYC Audit Status */}
                      <td>
                        <span
                          style={{
                            background: isComplete ? 'var(--adm-soft-emerald-bg, #ecfdf5)' : 'var(--adm-soft-amber-bg, #fffbeb)',
                            color: isComplete ? 'var(--adm-soft-emerald-text, #047857)' : 'var(--adm-soft-amber-text, #b45309)',
                            border: isComplete ? '1px solid var(--adm-soft-emerald-border, #a7f3d0)' : '1px solid var(--adm-soft-amber-border, #fde68a)',
                            padding: '3px 10px',
                            borderRadius: 9999,
                            fontSize: '0.76rem',
                            fontWeight: 800,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4
                          }}
                        >
                          {isComplete ? '✓ 100% KYC Complete' : `⏳ Incomplete (${c.kycPercent || 25}%)`}
                        </span>
                      </td>

                      {/* 8. Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
                          {/* 1. Details Button */}
                          <button
                            type="button"
                            className="sales-btn-primary"
                            style={{
                              padding: '5px 12px',
                              fontSize: '0.78rem',
                              fontWeight: 800,
                              background: '#4f46e5',
                              borderColor: '#4338ca',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              boxShadow: '0 2px 6px rgba(79, 70, 229, 0.25)',
                              cursor: 'pointer'
                            }}
                            title="View Complete Profile Dossier"
                            onClick={() => setSelectedProfileCust(c)}
                          >
                            <Eye size={13} /> Details
                          </button>

                          {/* 2. Call Shortcut */}
                          <a
                            href={`tel:${cleanPhone}`}
                            className="desk-action-btn"
                            style={{ padding: '5px 9px', fontSize: '0.76rem', textDecoration: 'none', background: 'var(--adm-bg-subtle, #f8fafc)', color: 'var(--adm-text-primary, #0f172a)', borderColor: 'var(--adm-border-strong, #cbd5e1)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            title="Call Partner"
                          >
                            <Phone size={13} color="#0284c7" /> Call
                          </a>

                          {/* 3. WhatsApp Shortcut */}
                          <a
                            href={`https://wa.me/91${cleanPhone}?text=Hello%20${encodeURIComponent(contactDisplayName)},%20we%20reviewed%20your%20Ad%20Mafia%20business%20profile.`}
                            target="_blank"
                            rel="noreferrer"
                            className="desk-action-btn"
                            style={{ padding: '5px 9px', fontSize: '0.76rem', textDecoration: 'none', background: 'var(--adm-soft-emerald-bg, #ecfdf5)', color: 'var(--adm-soft-emerald-text, #065f46)', borderColor: 'var(--adm-soft-emerald-border, #a7f3d0)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            title="Open WhatsApp"
                          >
                            <MessageSquare size={13} color="#059669" /> WhatsApp
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </SmartTable>
      </div>

      {/* Comprehensive Customer Profile Details Modal (Popup) */}
      {selectedProfileCust && (
        <div className="sales-modal-overlay" onClick={() => setSelectedProfileCust(null)}>
          <div
            className="sales-modal-card"
            style={{ maxWidth: 860, width: '95%', maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', borderBottom: '1px solid var(--adm-border, #e2e8f0)', paddingBottom: 16, marginBottom: 18 }}>
              <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                  <span className="sales-dept-badge" style={{ background: 'var(--adm-soft-indigo-bg, #e0e7ff)', color: 'var(--adm-soft-indigo-text, #4338ca)', fontWeight: 800 }}>
                    Customer Profile 360° Dossier
                  </span>
                  <span
                    style={{
                      background: (selectedProfileCust.kycPercent === 100 || selectedProfileCust.profileStatus === 'complete') ? 'var(--adm-soft-emerald-bg, #ecfdf5)' : 'var(--adm-soft-amber-bg, #fffbeb)',
                      color: (selectedProfileCust.kycPercent === 100 || selectedProfileCust.profileStatus === 'complete') ? 'var(--adm-soft-emerald-text, #047857)' : 'var(--adm-soft-amber-text, #b45309)',
                      border: (selectedProfileCust.kycPercent === 100 || selectedProfileCust.profileStatus === 'complete') ? '1px solid var(--adm-soft-emerald-border, #a7f3d0)' : '1px solid var(--adm-soft-amber-border, #fde68a)',
                      padding: '3px 10px',
                      borderRadius: 9999,
                      fontSize: '0.76rem',
                      fontWeight: 800
                    }}
                  >
                    {(selectedProfileCust.kycPercent === 100 || selectedProfileCust.profileStatus === 'complete') ? '✓ 100% KYC Audit Complete' : `⏳ Incomplete Audit (${selectedProfileCust.kycPercent || 25}%)`}
                  </span>
                  <span
                    style={{
                      background: selectedProfileCust.status === 'active' ? 'var(--adm-soft-emerald-bg, #ecfdf5)' : 'var(--adm-soft-rose-bg, #fff1f2)',
                      color: selectedProfileCust.status === 'active' ? 'var(--adm-soft-emerald-text, #047857)' : 'var(--adm-soft-rose-text, #be123c)',
                      padding: '3px 8px',
                      borderRadius: 6,
                      fontSize: '0.74rem',
                      fontWeight: 700
                    }}
                  >
                    Account: {selectedProfileCust.status === 'active' ? 'Active' : 'Suspended'}
                  </span>
                </div>
                {(() => {
                  const pIdentity = resolveCustomerIdentity(selectedProfileCust, customers);
                  return (
                    <h2 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                      {pIdentity.displayName}
                    </h2>
                  );
                })()}
                <div style={{ fontSize: '0.82rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 4 }}>
                  Workspace ID: <code>{selectedProfileCust.id}</code> • Registered: {selectedProfileCust.registeredAt || 'Active'}
                </div>
              </div>
              <button
                type="button"
                className="desk-close-btn"
                onClick={() => setSelectedProfileCust(null)}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            {/* Dossier Content - 5 Structured Section Panels */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Panel 1: Business Identity & Commercial Classification */}
              <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: '16px 18px', borderRadius: 12, border: '1px solid var(--adm-border, #e2e8f0)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <Building2 size={16} color="#4f46e5" />
                  <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--adm-text-secondary, #1e293b)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    1. Business Identity &amp; Industry Classification
                  </h4>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12 }}>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Company / Brand Name</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)', marginTop: 2 }}>
                      {resolveCustomerIdentity(selectedProfileCust, customers).displayName}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Lead Generation Category</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)', marginTop: 2 }}>
                      {selectedProfileCust.category || 'IT & Software'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Primary Industry / Specialization</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)', marginTop: 2 }}>
                      {selectedProfileCust.industry || selectedProfileCust.category || 'General'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Company Website / Domain</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 700, color: '#2563eb', marginTop: 2, wordBreak: 'break-all' }}>
                      {selectedProfileCust.website || selectedProfileCust.domain ? (
                        <a
                          href={selectedProfileCust.website?.startsWith('http') ? selectedProfileCust.website : `https://${selectedProfileCust.website || selectedProfileCust.domain}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: '#2563eb', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          {selectedProfileCust.website || selectedProfileCust.domain} <ExternalLink size={12} />
                        </a>
                      ) : (
                        <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Not Provided</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Panel 2: Authorized Contacts & Administrator Communications */}
              <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: '16px 18px', borderRadius: 12, border: '1px solid var(--adm-border, #e2e8f0)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <User size={16} color="#059669" />
                  <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--adm-text-secondary, #1e293b)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    2. Authorized Administrator Contacts
                  </h4>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12 }}>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Contact Person / Representative</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)', marginTop: 2 }}>
                      {resolveCustomerIdentity(selectedProfileCust, customers).contactPerson}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Direct Phone / WhatsApp Number</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 800, color: '#059669', marginTop: 2 }}>
                      +91 {String(selectedProfileCust.phone || '').replace(/\D/g, '').slice(-10)}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Primary Business Email</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)', marginTop: 2, wordBreak: 'break-all' }}>
                      {selectedProfileCust.email ? (
                        <a href={`mailto:${selectedProfileCust.email}`} style={{ color: '#2563eb', textDecoration: 'none' }}>
                          {selectedProfileCust.email}
                        </a>
                      ) : 'Not Provided'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Personal / Backup Email</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 600, color: 'var(--adm-text-body, #334155)', marginTop: 2, wordBreak: 'break-all' }}>
                      {selectedProfileCust.personalEmail || <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>None (Optional)</span>}
                    </div>
                  </div>
                </div>
              </div>

              {/* Panel 3: Geographic Headquarters & Service Jurisdiction */}
              <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: '16px 18px', borderRadius: 12, border: '1px solid var(--adm-border, #e2e8f0)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <MapPin size={16} color="#d97706" />
                  <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--adm-text-secondary, #1e293b)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    3. Geographic Headquarters &amp; Service Location
                  </h4>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12 }}>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>City / Operational Base</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)', marginTop: 2 }}>
                      {selectedProfileCust.city || 'Not Specified'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>State / Province</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)', marginTop: 2 }}>
                      {selectedProfileCust.state || 'Not Specified'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Country</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)', marginTop: 2 }}>
                      {selectedProfileCust.country || 'India'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Panel 4: Marketing Wallet, Ad Spend & Distribution Eligibility */}
              <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: '16px 18px', borderRadius: 12, border: '1px solid var(--adm-border, #e2e8f0)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <Wallet size={16} color="#0891b2" />
                  <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--adm-text-secondary, #1e293b)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    4. Marketing Wallet, Budget &amp; Lead Dispatch
                  </h4>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12 }}>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Available Wallet Balance</div>
                    <div style={{ fontSize: '1.15rem', fontWeight: 900, color: (selectedProfileCust.walletBalance ?? selectedProfileCust.balance ?? 0) > 0 ? '#059669' : '#e11d48', marginTop: 2 }}>
                      ₹{(selectedProfileCust.walletBalance ?? selectedProfileCust.balance ?? 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Daily Ad Spend Pacing</div>
                    <div style={{ fontSize: '1.15rem', fontWeight: 900, color: 'var(--adm-text-primary, #0f172a)', marginTop: 2 }}>
                      ₹{(selectedProfileCust.dailyAdSpend ?? selectedProfileCust.dailyPacing ?? 300).toLocaleString('en-IN')}<span style={{ fontSize: '0.76rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 600 }}>/day</span>
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Total Lifetime Paid</div>
                    <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)', marginTop: 2 }}>
                      ₹{(selectedProfileCust.amountPaid || selectedProfileCust.totalLifetimePaid || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Lead Distribution Status</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 800, color: (selectedProfileCust.kycPercent === 100 || selectedProfileCust.profileStatus === 'complete') ? '#059669' : '#d97706', marginTop: 2 }}>
                      {(selectedProfileCust.kycPercent === 100 || selectedProfileCust.profileStatus === 'complete') ? '● Active & Delivering Leads' : '⏸ Verification Required'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Panel 5: Verification & Compliance Checkpoints */}
              <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: '16px 18px', borderRadius: 12, border: '1px solid var(--adm-border, #e2e8f0)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <ShieldCheck size={16} color="#059669" />
                  <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--adm-text-secondary, #1e293b)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    5. Compliance &amp; Verification Ledger
                  </h4>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', color: 'var(--adm-text-secondary, #1e293b)', fontWeight: 600 }}>
                    <CheckCircle2 size={16} color="#059669" />
                    <span>Company Name &amp; Workspace Registered</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', color: 'var(--adm-text-secondary, #1e293b)', fontWeight: 600 }}>
                    <CheckCircle2 size={16} color={(selectedProfileCust.kycPercent === 100 || selectedProfileCust.profileStatus === 'complete') ? '#059669' : '#d97706'} />
                    <span>Industry &amp; Campaign Category Allocated</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', color: 'var(--adm-text-secondary, #1e293b)', fontWeight: 600 }}>
                    <CheckCircle2 size={16} color={(selectedProfileCust.kycPercent === 100 || selectedProfileCust.profileStatus === 'complete') ? '#059669' : '#94a3b8'} />
                    <span>Administrator WhatsApp &amp; Email Contact Verified</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', color: 'var(--adm-text-secondary, #1e293b)', fontWeight: 600 }}>
                    <CheckCircle2 size={16} color={(selectedProfileCust.kycPercent === 100 || selectedProfileCust.profileStatus === 'complete') ? '#059669' : '#94a3b8'} />
                    <span>Headquarters City &amp; State Geocoded</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 22, paddingTop: 16, borderTop: '1px solid var(--adm-border, #e2e8f0)', flexWrap: 'wrap', alignItems: 'center' }}>
              {/* Copy Profile Details to Clipboard */}
              <button
                type="button"
                className="desk-action-btn"
                onClick={() => handleCopyProfile(selectedProfileCust)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 700,
                  background: copyFeedback ? 'var(--adm-soft-emerald-bg, #ecfdf5)' : 'var(--adm-bg-subtle, #f8fafc)',
                  color: copyFeedback ? 'var(--adm-soft-emerald-text, #065f46)' : 'var(--adm-text-body, #334155)',
                  borderColor: copyFeedback ? 'var(--adm-soft-emerald-border, #a7f3d0)' : 'var(--adm-border-strong, #cbd5e1)'
                }}
              >
                <Copy size={14} />
                <span>{copyFeedback ? '✓ Copied to Clipboard!' : 'Copy Dossier'}</span>
              </button>

              <a
                href={`https://wa.me/91${String(selectedProfileCust.phone || '').replace(/\D/g, '').slice(-10)}?text=Hello%20${encodeURIComponent(selectedProfileCust.contactPerson || selectedProfileCust.contact || selectedProfileCust.name || 'Partner')},%20we%20reviewed%20your%20Ad%20Mafia%20business%20profile.`}
                target="_blank"
                rel="noreferrer"
                className="desk-action-btn"
                style={{ textDecoration: 'none', background: '#25D366', color: '#ffffff', borderColor: '#22c55e', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <MessageSquare size={14} /> Open WhatsApp Chat
              </a>

              <a
                href={`tel:${String(selectedProfileCust.phone || '').replace(/\D/g, '').slice(-10)}`}
                className="desk-action-btn"
                style={{ textDecoration: 'none', background: '#0284c7', color: '#ffffff', borderColor: '#0369a1', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Phone size={14} /> Call Partner
              </a>

              {!(selectedProfileCust.kycPercent === 100 || selectedProfileCust.profileStatus === 'complete') && (
                <button
                  type="button"
                  className="sales-btn-primary"
                  onClick={() => handleMarkComplete(selectedProfileCust.id)}
                  style={{ fontWeight: 700 }}
                >
                  <Check size={14} /> Mark Profile 100% Verified
                </button>
              )}

              <button
                type="button"
                className="desk-action-btn"
                onClick={() => setSelectedProfileCust(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   DESK 5: PAYMENT COLLECTION & CLIENT TOP-UP LEDGER
   ========================================================================== */
export const INITIAL_PAYMENT_RECORDS = [];

export const isTestingPaymentRecord = (r) => {
  if (!r) return false;
  const id = String(r.id || '').toLowerCase();
  const receipt = String(r.receiptNumber || r.receiptNo || r.receipt_number || r.invoiceNumber || r.invoice_number || '').toUpperCase();
  const utr = String(r.utr || r.utr_reference || '').toLowerCase();
  const phone = String(r.phone || '').replace(/\D/g, '');
  const company = String(r.company || r.companyName || r.name || '').trim().toLowerCase();
  const contact = String(r.contact || r.contactPerson || '').trim().toLowerCase();

  // Test receipts identified by user:
  // REC_1793882500916_D467, REC_1793881526162_E051, RCP-2026-5814, RCP-2026-9969
  if (
    receipt === 'REC_1793882500916_D467' ||
    receipt === 'REC_1793881526162_E051' ||
    receipt === 'RCP-2026-5814' ||
    receipt === 'RCP-2026-9969'
  ) {
    return true;
  }

  // Test UTRs: 'aaggg', 'aa', 'pay_tvcjrvjjkphawp', 'pay_tvcfjhw56ixevu'
  if (
    utr === 'aaggg' ||
    utr === 'aa' ||
    utr === 'pay_tvcjrvjjkphawp' ||
    utr === 'pay_tvcfjhw56ixevu'
  ) {
    return true;
  }

  // Test payment IDs:
  if (
    id === 'pay_1793882500916_18d1ec' ||
    id === 'pay_1793881526162_89c397' ||
    id === 'pay_1793600155814' ||
    id === 'pay_1793600029969'
  ) {
    return true;
  }

  // Synthetic customer registration rows previously generated: id starts with 'pay_reg_'
  if (id.startsWith('pay_reg_')) {
    return true;
  }

  // Test accounts matching user's specific test entries:
  // Abc (+91 7383198428)
  if (phone.endsWith('7383198428') && (company === 'abc' || contact === 'abc' || utr === 'aa' || utr === 'aaggg')) {
    return true;
  }
  // Priyank (+91 8200792130) with test entries
  if (phone.endsWith('8200792130') && (receipt.startsWith('RCP-2026-5814') || receipt.startsWith('RCP-2026-9969') || utr.startsWith('pay_tvc'))) {
    return true;
  }

  return false;
};

export const formatPaymentRecord = (r) => {
  if (!r) return r;
  const receiptVal =
    r.receiptNumber ||
    r.receiptNo ||
    r.receipt_number ||
    r.invoiceNumber ||
    r.invoice_number ||
    r.invoiceNo ||
    (r.id ? `RCP-2026-${String(r.id).replace(/\D/g, '').slice(-4).padStart(4, '0')}` : 'RCP-2026-1001');
  return {
    ...r,
    receiptNumber: receiptVal,
    receiptNo: receiptVal,
    paymentMode: r.paymentMode || r.mode || 'Razorpay Secure (UPI/Card)',
  };
};

export function PaymentCollectionDesk({
  invoices = [],
  setInvoices,
  customers = [],
  setCustomers,
  verifications = [],
}) {
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [activeInv, setActiveInv] = useState(null);
  const [utrInput, setUtrInput] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Add Payment / Top-Up Modal State
  const [isAddPaymentModalOpen, setIsAddPaymentModalOpen] = useState(false);
  const [newPayData, setNewPayData] = useState({
    customerId: '',
    type: 'topup',
    amount: 3000,
    paymentMode: 'Razorpay UPI',
    utr: '',
    creditWallet: true,
    notes: 'Customer Marketing Ad Wallet Top-Up',
  });

  // Persistent Payment & Top-Up Ledger State (sanitized from test entries)
  const [records, setRecords] = useState(() => {
    try {
      const raw = localStorage.getItem('growthline_payment_records');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const clean = parsed.map(formatPaymentRecord).filter((r) => !isTestingPaymentRecord(r));
          localStorage.setItem('growthline_payment_records', JSON.stringify(clean));
          return clean;
        }
      }
    } catch (e) { }
    return INITIAL_PAYMENT_RECORDS;
  });

  // Fetch authoritative payments from backend (/api/payments)
  const fetchPayments = async (showToast = false) => {
    setIsRefreshing(true);
    try {
      const staffToken = adminAuthApi.getToken();
      const res = await fetch('/api/payments?t=' + Date.now(), {
        credentials: 'include',
        headers: staffToken ? { Authorization: `Bearer ${staffToken}` } : {},
      });
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.payments)) {
        const clean = data.payments
          .map(formatPaymentRecord)
          .filter((r) => !isTestingPaymentRecord(r));
        setRecords(clean);
        try {
          localStorage.setItem('growthline_payment_records', JSON.stringify(clean));
        } catch (e) { }
        if (showToast) {
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: `Synced ${clean.length} live payment records`,
            showConfirmButton: false,
            timer: 2000,
          });
        }
      }
    } catch (err) {
      console.warn('Failed to fetch payments:', err);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchPayments(false);
  }, []);

  // Listen to cross-desk storage / event updates
  useEffect(() => {
    const handleNewPayment = (e) => {
      const rec = e?.detail;
      if (rec && !isTestingPaymentRecord(rec)) {
        const formatted = formatPaymentRecord(rec);
        setRecords((prev) => [formatted, ...prev.filter((r) => r.id !== formatted.id)]);
      }
    };
    const handlePaymentDeleted = (e) => {
      const delId = e?.detail?.id;
      const delReceipt = e?.detail?.receiptNumber;
      if (delId || delReceipt) {
        setRecords((prev) => prev.filter((r) => r.id !== delId && r.receiptNumber !== delReceipt));
      }
    };
    const handlePostgresSynced = (e) => {
      const state = e?.detail;
      if (state && Array.isArray(state.payments)) {
        const clean = state.payments.map(formatPaymentRecord).filter((r) => !isTestingPaymentRecord(r));
        setRecords(clean);
        try {
          localStorage.setItem('growthline_payment_records', JSON.stringify(clean));
        } catch (err) { }
      }
    };
    const handleStorage = (e) => {
      if (e.key === 'growthline_payment_records' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            setRecords(parsed.map(formatPaymentRecord).filter((r) => !isTestingPaymentRecord(r)));
          }
        } catch (err) { }
      }
    };

    window.addEventListener('growthline_payment_recorded', handleNewPayment);
    window.addEventListener('growthline_payment_deleted', handlePaymentDeleted);
    window.addEventListener('growthline_postgres_synced', handlePostgresSynced);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('growthline_payment_recorded', handleNewPayment);
      window.removeEventListener('growthline_payment_deleted', handlePaymentDeleted);
      window.removeEventListener('growthline_postgres_synced', handlePostgresSynced);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const saveRecords = (newList) => {
    const clean = newList.filter((r) => !isTestingPaymentRecord(r));
    setRecords(clean);
    try {
      localStorage.setItem('growthline_payment_records', JSON.stringify(clean));
    } catch (e) { }
  };

  // Delete payment record from backend and local state
  const handleDeletePayment = async (r) => {
    const receiptLabel = r.receiptNumber || r.receiptNo || r.receipt_number || r.id;
    const confirm = await Swal.fire({
      title: 'Delete Payment Record?',
      html: `Are you sure you want to delete payment <b>${receiptLabel}</b> (₹${Number(r.amount || 0).toLocaleString('en-IN')})?<br/><br/><span style="font-size:0.85rem;color:#ef4444;">This will remove the payment entry from the ledger and adjust associated customer balances.</span>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Delete',
      cancelButtonText: 'Cancel',
    });

    if (!confirm.isConfirmed) return;

    try {
      const targetId = r.id || r.receiptNumber;
      const res = await crmApi.deletePayment(targetId);
      if (res && res.ok) {
        setRecords((prev) => {
          const next = prev.filter((p) => p.id !== r.id && p.receiptNumber !== r.receiptNumber);
          try {
            localStorage.setItem('growthline_payment_records', JSON.stringify(next));
          } catch (e) { }
          return next;
        });

        window.dispatchEvent(
          new CustomEvent('growthline_payment_deleted', {
            detail: { id: r.id, receiptNumber: r.receiptNumber },
          })
        );

        Swal.fire({
          icon: 'success',
          title: 'Payment Deleted',
          text: `Payment ${receiptLabel} removed successfully.`,
          timer: 2000,
          showConfirmButton: false,
        });
      } else {
        throw new Error(res?.error || 'Failed to delete payment');
      }
    } catch (err) {
      console.error('Delete payment error:', err);
      // Remove locally even if network fails or row was already gone
      setRecords((prev) => {
        const next = prev.filter((p) => p.id !== r.id && p.receiptNumber !== r.receiptNumber);
        try {
          localStorage.setItem('growthline_payment_records', JSON.stringify(next));
        } catch (e) { }
        return next;
      });
      Swal.fire({
        icon: 'info',
        title: 'Removed from View',
        text: `Record ${receiptLabel} removed from current view.`,
        timer: 1800,
        showConfirmButton: false,
      });
    }
  };

  // Open Add Modal with default pre-selection
  const handleOpenAddModal = () => {
    const defaultCust = customers[0] || { id: 'cust_default', companyName: 'CloudBytes Software Solutions' };
    setNewPayData({
      customerId: defaultCust.id,
      company: defaultCust.companyName || defaultCust.name,
      contact: defaultCust.contactPerson || defaultCust.contact,
      phone: defaultCust.phone,
      city: defaultCust.city || 'India',
      type: 'topup',
      amount: 3000,
      paymentMode: 'Razorpay UPI',
      utr: `UTR-HDFC-${Math.floor(100000 + Math.random() * 900000)}`,
      creditWallet: true,
      notes: 'Customer Marketing Ad Wallet Top-Up',
    });
    setIsAddPaymentModalOpen(true);
  };

  // Record Payment / Top-Up Action
  const handleSavePayment = (e) => {
    e.preventDefault();
    const targetCust = customers.find((c) => c.id === newPayData.customerId) || customers[0] || {};
    const compName = targetCust.companyName || targetCust.name || newPayData.company || 'Customer Account';
    const contactName = targetCust.contactPerson || targetCust.contact || newPayData.contact || 'Account Admin';
    const phoneNo = targetCust.phone || newPayData.phone || '9980820319';
    const city = targetCust.city || newPayData.city || 'India';
    const amt = Number(newPayData.amount) || 3000;
    const addedDays = Math.floor(amt / 300);

    const newRecord = {
      id: `pay_${Date.now()}`,
      receiptNumber: `REC-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      customerId: targetCust.id,
      company: compName,
      contact: contactName,
      phone: phoneNo,
      city: city,
      type: newPayData.type,
      typeLabel:
        newPayData.type === 'topup'
          ? 'Wallet Top-Up'
          : newPayData.type === 'registration'
            ? 'Registration Package'
            : 'Service Invoice Payment',
      amount: amt,
      gstAmount: Math.round(amt * 0.18),
      total: Math.round(amt * 1.18),
      paymentMode: newPayData.paymentMode,
      utr: newPayData.utr || `UTR-PAY-${Date.now().toString().slice(-6)}`,
      date: getLiveNowFormatted(),
      status: 'paid',
      runwayAdded: addedDays,
      notes: newPayData.notes || `Payment of ₹${amt.toLocaleString('en-IN')} completed for ${compName}`,
    };

    // 1. Save to payments ledger
    const updated = [newRecord, ...records];
    saveRecords(updated);

    // 2. If creditWallet is enabled, immediately credit customer's wallet and runway!
    if (newPayData.creditWallet && setCustomers) {
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id === targetCust.id || c.phone === phoneNo) {
            const newBal = (c.balance || 0) + amt;
            return {
              ...c,
              balance: newBal,
              walletBalance: newBal,
              amountPaid: (c.amountPaid || 0) + amt,
              runwayDays: (c.runwayDays || 0) + addedDays,
              paymentStatus: 'paid',
              status: 'active',
            };
          }
          return c;
        })
      );
    }

    setIsAddPaymentModalOpen(false);
    setActiveReceipt(newRecord);
  };

  // Reconcile Invoice Settlement
  const handleSettleInvoice = () => {
    if (!activeInv) return;
    const finalUtr = utrInput || `UTR-HDFC-${Math.floor(100000 + Math.random() * 900000)}`;

    // Update invoices
    if (setInvoices) {
      setInvoices((prev) =>
        prev.map((inv) => (inv.id === activeInv.id ? { ...inv, status: 'paid', utr: finalUtr, daysOverdue: 0 } : inv))
      );
    }

    // Update records ledger
    const updated = records.map((r) => {
      if (r.invoiceNumber === activeInv.invoiceNumber || r.id === activeInv.id) {
        return {
          ...r,
          status: 'paid',
          utr: finalUtr,
          receiptNumber: `REC-2026-${Math.floor(1000 + Math.random() * 9000)}`,
          daysOverdue: 0,
        };
      }
      return r;
    });
    saveRecords(updated);

    setActiveInv(null);
  };

  // KPI Calculations
  const totalCollected = records
    .filter((r) => r.status === 'paid')
    .reduce((sum, r) => sum + (r.amount || 0), 0);

  const topupTotal = records
    .filter((r) => r.type === 'topup' && r.status === 'paid')
    .reduce((sum, r) => sum + (r.amount || 0), 0);

  const registrationTotal = records
    .filter((r) => r.type === 'registration' && r.status === 'paid')
    .reduce((sum, r) => sum + (r.amount || 0), 0);

  const invoiceTotal = records
    .filter((r) => r.type === 'invoice' && r.status === 'paid')
    .reduce((sum, r) => sum + (r.amount || 0), 0);

  const overdueCount = records.filter((r) => r.status === 'overdue').length;

  // Filtered Records
  const filteredRecords = records.filter((r) => {
    if (filter === 'topup' && r.type !== 'topup') return false;
    if (filter === 'registration' && r.type !== 'registration') return false;
    if (filter === 'invoice' && r.type !== 'invoice') return false;
    if (filter === 'overdue' && r.status !== 'overdue') return false;

    if (search.trim()) {
      const q = search.toLowerCase();
      const matchComp = (r.company || '').toLowerCase().includes(q);
      const matchContact = (r.contact || '').toLowerCase().includes(q);
      const matchPhone = (r.phone || '').includes(q);
      const matchUtr = (r.utr || '').toLowerCase().includes(q);
      const matchRec = (r.receiptNumber || r.receiptNo || r.receipt_number || r.invoiceNumber || r.invoice_number || '').toLowerCase().includes(q);
      return matchComp || matchContact || matchPhone || matchUtr || matchRec;
    }
    return true;
  });

  return (
    <div className="desk-page-container">
      {/* 1. Header */}
      <div className="desk-header">
        <div>
          <div className="desk-breadcrumb">SUB ADMIN &amp; SUPPORT OPERATIONS / DESK 05</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h1 className="desk-title">Payment Collection &amp; Top-Up Ledger</h1>
            <span
              style={{
                background: 'var(--adm-soft-blue-bg, #eff6ff)',
                color: 'var(--adm-soft-blue-text, #1d4ed8)',
                border: '1px solid var(--adm-soft-blue-border, #bfdbfe)',
                fontWeight: 800,
                fontSize: '0.78rem',
                padding: '3px 10px',
                borderRadius: 9999,
              }}
            >
              {records.length} Completed Records
            </span>
          </div>
          <p className="desk-subtitle">
            Master ledger recording which customers completed registration payments, invoice settlements, and marketing wallet top-ups.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="sales-btn-secondary"
            onClick={() => fetchPayments(true)}
            disabled={isRefreshing}
            style={{
              padding: '6px 14px',
              fontSize: '0.82rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              cursor: isRefreshing ? 'wait' : 'pointer',
            }}
            title="Refresh payments from live server"
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
            {isRefreshing ? 'Syncing...' : '↻ Sync Live'}
          </button>
        </div>
      </div>

      {/* 2. KPI Quad Grid */}
      <div className="desk-kpi-grid">
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">TOTAL REVENUE COLLECTED</div>
          <div className="desk-kpi-val text-emerald">{formatINR(totalCollected)}</div>
          <div className="desk-kpi-sub">All completed customer payments</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">WALLET TOP-UPS TOTAL</div>
          <div className="desk-kpi-val text-indigo">{formatINR(topupTotal)}</div>
          <div className="desk-kpi-sub">{records.filter((r) => r.type === 'topup').length} Customer wallet recharges</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">REGISTRATION PACKAGES</div>
          <div className="desk-kpi-val text-blue">{formatINR(registrationTotal)}</div>
          <div className="desk-kpi-sub">{records.filter((r) => r.type === 'registration').length} Starter packages enrolled</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">OVERDUE RECEIVABLES</div>
          <div className="desk-kpi-val text-rose">{overdueCount} Invoices</div>
          <div className="desk-kpi-sub">Aging invoices needing collection</div>
        </div>
      </div>

      {/* 3. Search & Filters Bar */}
      <div className="desk-filter-bar">
        <div className="desk-tabs">
          <button type="button" className={`desk-tab ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
            All Payments &amp; Top-Ups ({records.length})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'topup' ? 'active' : ''}`}
            onClick={() => setFilter('topup')}
          >
            Wallet Top-Ups ({records.filter((r) => r.type === 'topup').length})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'registration' ? 'active' : ''}`}
            onClick={() => setFilter('registration')}
          >
            Registration Packages ({records.filter((r) => r.type === 'registration').length})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'invoice' ? 'active' : ''}`}
            onClick={() => setFilter('invoice')}
          >
            Invoices Settled ({records.filter((r) => r.type === 'invoice' && r.status === 'paid').length})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'overdue' ? 'active' : ''}`}
            onClick={() => setFilter('overdue')}
          >
            Overdue ({overdueCount})
          </button>
        </div>

        <div className="desk-search-wrap">
          <Search size={16} className="desk-search-icon" />
          <input
            type="text"
            className="desk-search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer, phone, UTR or receipt..."
          />
        </div>
      </div>

      {/* 4. Master Payment Records Table */}
      <div className="desk-table-card">
        <SmartTable title="Payment Collection & Billing" exportFilename="sales-payments" defaultPageSize={10}>
          <table className="desk-table">
            <thead>
              <tr>
                <th>Receipt / Ref #</th>
                <th>Customer &amp; Company</th>
                <th>Amount Paid</th>
                <th>Payment Mode &amp; UTR</th>
                <th>Date &amp; Time</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--adm-text-muted, #64748b)' }}>
                    No payment or top-up records found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r) => {
                  const isPaid = r.status === 'paid';
                  const identity = resolveCustomerIdentity(r, customers);
                  return (
                    <tr key={r.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontWeight: 800, fontFamily: 'monospace', color: 'var(--adm-text-primary, #0f172a)', fontSize: '0.85rem' }}>
                            {r.receiptNumber || r.receiptNo || r.receipt_number || r.invoiceNumber || r.invoice_number || (r.id ? `RCP-2026-${String(r.id).replace(/\D/g, '').slice(-4).padStart(4, '0')}` : 'RCP-2026-1001')}
                          </span>
                        </div>
                      </td>

                      <td>
                        <div>
                          <div style={{ fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)', fontSize: '0.9rem' }}>
                            {identity.displayName}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 1 }}>
                            👤 {identity.contactPerson} • 📞 +91 {r.phone}
                          </div>
                        </div>
                      </td>

                      <td>
                        <div>
                          <span style={{ fontWeight: 900, color: 'var(--adm-text-primary, #0f172a)', fontSize: '0.96rem' }}>
                            {formatINR(r.amount)}
                          </span>
                          {r.gstAmount > 0 && (
                            <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>
                              + {formatINR(r.gstAmount)} GST (18%)
                            </div>
                          )}
                        </div>
                      </td>

                      <td>
                        <div>
                          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--adm-text-body, #334155)' }}>
                            {r.paymentMode || 'Razorpay UPI'}
                          </div>
                          <div
                            style={{
                              fontSize: '0.73rem',
                              fontFamily: 'monospace',
                              color: 'var(--adm-text-muted, #64748b)',
                              background: 'var(--adm-bg-subtle, #f8fafc)',
                              padding: '1px 6px',
                              borderRadius: 4,
                              display: 'inline-block',
                              marginTop: 2,
                              border: '1px solid var(--adm-border, #e2e8f0)',
                              wordBreak: 'break-all',
                            }}
                          >
                            UTR: {r.utr || 'N/A'}
                          </div>
                        </div>
                      </td>

                      <td>
                        <div style={{ fontSize: '0.8rem', color: 'var(--adm-text-body, #334155)', fontWeight: 600 }}>
                          {r.date}
                        </div>
                      </td>

                      <td>
                        <span className={`desk-pill ${isPaid ? 'pill-emerald' : 'pill-rose'}`}>
                          {isPaid ? '✓ Paid & Settled' : `⚠️ Overdue (${r.daysOverdue || 5}d)`}
                        </span>
                      </td>

                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                          {isPaid ? (
                            <button
                              type="button"
                              className="sales-btn-secondary"
                              style={{
                                padding: '4px 10px',
                                fontSize: '0.74rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                              }}
                              onClick={() => setActiveReceipt(r)}
                            >
                              <FileText size={13} /> View Receipt
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="sales-btn-primary"
                              style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                              onClick={() => {
                                setActiveInv(r);
                                setUtrInput(`UTR-HDFC-${Math.floor(100000 + Math.random() * 900000)}`);
                              }}
                            >
                              Reconcile UTR
                            </button>
                          )}
                          <button
                            type="button"
                            className="sales-btn-secondary"
                            style={{
                              padding: '4px 8px',
                              fontSize: '0.74rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              color: '#ef4444',
                              borderColor: 'var(--adm-soft-rose-border, #fecaca)',
                              background: 'var(--adm-soft-rose-bg, #fef2f2)',
                            }}
                            onClick={() => handleDeletePayment(r)}
                            title="Delete payment entry"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </SmartTable>
      </div>

      {/* 5. RECORD MANUAL PAYMENT / TOP-UP MODAL */}
      {isAddPaymentModalOpen && (
        <div className="sales-modal-overlay" onClick={() => setIsAddPaymentModalOpen(false)}>
          <div className="sales-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', marginBottom: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: '1 1 200px' }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    flexShrink: 0,
                    borderRadius: 10,
                    background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                    display: 'grid',
                    placeItems: 'center',
                    color: '#fff',
                  }}
                >
                  <DollarSign size={20} strokeWidth={2.5} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <h3 style={{ margin: 0, fontSize: '1.18rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                    Record Customer Payment or Top-Up
                  </h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted, #64748b)' }}>
                    Credit marketing wallet or record customer package payment
                  </div>
                </div>
              </div>
              <button type="button" className="desk-close-btn" onClick={() => setIsAddPaymentModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSavePayment}>
              {/* Customer Selection */}
              <div style={{ marginBottom: 14 }}>
                <label className="desk-form-label">Select Customer Account *</label>
                <select
                  className="desk-form-input"
                  value={newPayData.customerId}
                  onChange={(e) => setNewPayData({ ...newPayData, customerId: e.target.value })}
                  required
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName || c.name} (+91 {c.phone}) — Bal: ₹{c.balance || 0}
                    </option>
                  ))}
                </select>
              </div>

              {/* Payment Type */}
              <div style={{ marginBottom: 14 }}>
                <label className="desk-form-label">Transaction Type *</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 130px), 1fr))', gap: 8 }}>
                  <button
                    type="button"
                    className={`desk-tab ${newPayData.type === 'topup' ? 'active' : ''}`}
                    style={{ textAlign: 'center', justifyContent: 'center' }}
                    onClick={() => setNewPayData({ ...newPayData, type: 'topup' })}
                  >
                    Wallet Top-Up
                  </button>
                  <button
                    type="button"
                    className={`desk-tab ${newPayData.type === 'registration' ? 'active' : ''}`}
                    style={{ textAlign: 'center', justifyContent: 'center' }}
                    onClick={() => setNewPayData({ ...newPayData, type: 'registration' })}
                  >
                    Registration Fee
                  </button>
                  <button
                    type="button"
                    className={`desk-tab ${newPayData.type === 'invoice' ? 'active' : ''}`}
                    style={{ textAlign: 'center', justifyContent: 'center' }}
                    onClick={() => setNewPayData({ ...newPayData, type: 'invoice' })}
                  >
                    Invoice Payment
                  </button>
                </div>
              </div>

              {/* Amount & Presets */}
              <div style={{ marginBottom: 14 }}>
                <label className="desk-form-label">Amount (INR) *</label>
                <input
                  type="number"
                  className="desk-form-input"
                  value={newPayData.amount}
                  onChange={(e) => setNewPayData({ ...newPayData, amount: Number(e.target.value) })}
                  min={300}
                  step={300}
                  required
                />
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                  {[600, 1200, 3000, 4500, 9000, 15000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setNewPayData({ ...newPayData, amount: amt })}
                      style={{
                        padding: '4px 10px',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        borderRadius: 6,
                        border: '1px solid var(--adm-border-strong, #cbd5e1)',
                        background: newPayData.amount === amt ? 'var(--adm-btn-primary-bg, #0f172a)' : 'var(--adm-bg-card, #ffffff)',
                        color: newPayData.amount === amt ? '#ffffff' : 'var(--adm-text-body, #334155)',
                        cursor: 'pointer',
                      }}
                    >
                      ₹{amt.toLocaleString('en-IN')} (+{Math.floor(amt / 300)}d)
                    </button>
                  ))}
                </div>
              </div>

              {/* Payment Mode & Bank UTR */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12, marginBottom: 14 }}>
                <div>
                  <label className="desk-form-label">Payment Mode *</label>
                  <select
                    className="desk-form-input"
                    value={newPayData.paymentMode}
                    onChange={(e) => setNewPayData({ ...newPayData, paymentMode: e.target.value })}
                  >
                    <option value="Razorpay UPI">Razorpay UPI (PhonePe / GPay)</option>
                    <option value="Bank RTGS Transfer">Bank RTGS Transfer</option>
                    <option value="Bank NEFT Transfer">Bank NEFT Transfer</option>
                    <option value="Bank IMPS Transfer">Bank IMPS Transfer</option>
                    <option value="Credit / Debit Card">Credit / Debit Card</option>
                    <option value="Direct Cash Deposit">Direct Cash Deposit</option>
                  </select>
                </div>
                <div>
                  <label className="desk-form-label">Bank UTR / Transaction Ref ID *</label>
                  <input
                    type="text"
                    className="desk-form-input"
                    value={newPayData.utr}
                    onChange={(e) => setNewPayData({ ...newPayData, utr: e.target.value })}
                    placeholder="e.g. UTR-HDFC-991823"
                    required
                  />
                </div>
              </div>

              {/* Checkbox to Credit Wallet */}
              <div
                style={{
                  background: 'var(--adm-bg-subtle, #f8fafc)',
                  border: '1px solid var(--adm-border, #e2e8f0)',
                  borderRadius: 8,
                  padding: '10px 14px',
                  marginBottom: 16,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <input
                  type="checkbox"
                  id="creditWalletCheck"
                  checked={newPayData.creditWallet}
                  onChange={(e) => setNewPayData({ ...newPayData, creditWallet: e.target.checked })}
                  style={{ width: 16, height: 16, cursor: 'pointer', flexShrink: 0 }}
                />
                <label htmlFor="creditWalletCheck" style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--adm-text-primary, #0f172a)', cursor: 'pointer' }}>
                  Immediately credit customer ad wallet (+₹{newPayData.amount.toLocaleString('en-IN')} &amp; +{Math.floor(newPayData.amount / 300)} days ad runway)
                </label>
              </div>

              {/* Modal Actions */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="sales-btn-secondary"
                  onClick={() => setIsAddPaymentModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="sales-btn-primary"
                  style={{ background: '#059669', borderColor: '#059669' }}
                >
                  Save Record &amp; Issue Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. OFFICIAL TAX RECEIPT MODAL */}
      {activeReceipt && (
        <div className="sales-modal-overlay" onClick={() => setActiveReceipt(null)}>
          <div
            className="sales-modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 600, background: 'var(--adm-bg-card, #ffffff)', border: '1px solid var(--adm-border-strong, #cbd5e1)', padding: '20px', maxHeight: '90vh', overflowY: 'auto' }}
          >
            {/* Receipt Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', borderBottom: '2px solid var(--adm-text-primary, #0f172a)', paddingBottom: 16, marginBottom: 18 }}>
              <div>
                <div style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--adm-text-primary, #0f172a)' }}>
                  AD MAFIA MARKETING
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                  Official Payment Acknowledgement &amp; Tax Receipt
                </div>
                <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                  GSTIN: 24AAACA9928P1Z8 • SAC: 998311 (Digital Advertising)
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 800, fontFamily: 'monospace', fontSize: '0.94rem', color: 'var(--adm-text-primary, #0f172a)' }}>
                  {activeReceipt.receiptNumber || activeReceipt.receiptNo || activeReceipt.receipt_number || activeReceipt.invoiceNumber || activeReceipt.invoice_number || 'RCP-2026-1001'}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted, #64748b)' }}>
                  Date: {activeReceipt.date}
                </div>
                <span
                  style={{
                    display: 'inline-block',
                    background: 'var(--adm-soft-emerald-bg, #ecfdf5)',
                    color: '#059669',
                    border: '1px solid var(--adm-soft-emerald-border, #a7f3d0)',
                    fontWeight: 800,
                    fontSize: '0.7rem',
                    padding: '2px 8px',
                    borderRadius: 9999,
                    marginTop: 4,
                  }}
                >
                  PAID &amp; SETTLED
                </span>
              </div>
            </div>

            {/* Billed To Details */}
            <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: 14, borderRadius: 10, marginBottom: 18, border: '1px solid var(--adm-border, #e2e8f0)' }}>
              <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 800, color: 'var(--adm-text-muted, #64748b)', marginBottom: 4 }}>
                CUSTOMER / BILLED TO:
              </div>
              {(() => {
                const rcptIdentity = resolveCustomerIdentity(activeReceipt, customers);
                return (
                  <>
                    <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                      {rcptIdentity.displayName}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--adm-text-body, #475569)', marginTop: 2 }}>
                      Attention: <b>{rcptIdentity.contactPerson}</b> • Phone: <b>+91 {activeReceipt.phone}</b> • Location: {activeReceipt.city || 'India'}
                    </div>
                  </>
                );
              })()}
            </div>

            {/* Particulars Table */}
            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 20 }}>
              <thead>
                <tr style={{ background: 'var(--adm-bg-muted, #f1f5f9)', borderBottom: '1px solid var(--adm-border-strong, #cbd5e1)' }}>
                  <th style={{ padding: '8px 10px', textAlign: 'left', fontSize: '0.76rem', fontWeight: 800, color: 'var(--adm-text-body, #334155)' }}>Particulars / Service Description</th>
                  <th style={{ padding: '8px 10px', textAlign: 'center', fontSize: '0.76rem', fontWeight: 800, color: 'var(--adm-text-body, #334155)' }}>SAC</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right', fontSize: '0.76rem', fontWeight: 800, color: 'var(--adm-text-body, #334155)' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ borderBottom: '1px solid var(--adm-border-subtle, #f1f5f9)' }}>
                  <td style={{ padding: '12px 10px', fontSize: '0.84rem' }}>
                    <div style={{ fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)' }}>
                      {activeReceipt.typeLabel || 'Verified B2B Lead Generation & Growth Service'}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted, #64748b)' }}>
                      {activeReceipt.notes || 'Marketing Wallet Balance & Campaign Deployment'}
                    </div>
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'center', fontSize: '0.8rem', fontFamily: 'monospace', color: 'var(--adm-text-muted, #64748b)' }}>
                    998311
                  </td>
                  <td style={{ padding: '12px 10px', textAlign: 'right', fontWeight: 800, fontSize: '0.94rem', color: 'var(--adm-text-primary, #0f172a)' }}>
                    {formatINR(activeReceipt.amount)}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Total Summary */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px', background: 'var(--adm-receipt-total-bg, #0f172a)', border: '1px solid var(--adm-border-strong, transparent)', color: '#ffffff', borderRadius: 10, marginBottom: 20 }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Payment Method &amp; Reference:</div>
                <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                  {activeReceipt.paymentMode} • UTR: {activeReceipt.utr}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>TOTAL SETTLED</div>
                <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#10b981' }}>
                  {formatINR(activeReceipt.amount)}
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="sales-btn-secondary"
                onClick={() => window.print()}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Printer size={15} /> Print Receipt
              </button>
              <button
                type="button"
                className="sales-btn-primary"
                onClick={() => setActiveReceipt(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. Settle Overdue Modal */}
      {activeInv && (
        <div className="sales-modal-overlay" onClick={() => setActiveInv(null)}>
          <div className="sales-modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>Record Offline Bank Transfer</h3>
              <button type="button" className="desk-close-btn" onClick={() => setActiveInv(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="desk-modal-box" style={{ marginBottom: 14 }}>
              <div style={{ fontWeight: 800 }}>{activeInv.company}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted, #64748b)' }}>Invoice / Receipt: {activeInv.invoiceNumber || activeInv.receiptNumber || activeInv.receiptNo || 'RCP-2026-1001'}</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)', marginTop: 4 }}>
                Total Due: {formatINR(activeInv.amount || activeInv.total)}
              </div>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label className="desk-form-label">Bank UTR / Transaction Reference Number</label>
              <input
                type="text"
                className="desk-form-input"
                value={utrInput}
                onChange={(e) => setUtrInput(e.target.value)}
                placeholder="e.g. UTR-HDFC-991823"
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="sales-btn-secondary" onClick={() => setActiveInv(null)}>
                Cancel
              </button>
              <button type="button" className="sales-btn-primary" onClick={handleSettleInvoice}>
                Mark Paid &amp; Issue Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   DESK 6: WALLETS & BALANCES (Badge: 33)
   ========================================================================== */
export function WalletsBalancesDesk({ customers: propsCustomers = [], setCustomers }) {
  const customers = useMemo(() => (propsCustomers || []).filter((c) => !isTestUser(c)), [propsCustomers]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedWalletCust, setSelectedWalletCust] = useState(null);
  const [addMoneyCust, setAddMoneyCust] = useState(null);
  const [remarkCust, setRemarkCust] = useState(null);

  const handleWalletRemarkUpdated = (updatedCust) => {
    if (!updatedCust) return;
    if (setCustomers) {
      setCustomers((prev) =>
        prev.map((item) =>
          item.id === updatedCust.id || item.phone === updatedCust.phone ? { ...item, ...updatedCust } : item
        )
      );
    }
    setRemarkCust((prev) =>
      prev && (prev.id === updatedCust.id || prev.phone === updatedCust.phone)
        ? { ...prev, ...updatedCust }
        : prev
    );
    if (selectedWalletCust && (selectedWalletCust.id === updatedCust.id || selectedWalletCust.phone === updatedCust.phone)) {
      setSelectedWalletCust((prev) => ({ ...prev, ...updatedCust }));
    }
  };

  const filtered = customers.filter((c) => {
    const q = search.toLowerCase().trim();
    const matchSearch =
      !q ||
      (c.companyName || '').toLowerCase().includes(q) ||
      (c.name || '').toLowerCase().includes(q) ||
      (c.contactPerson || '').toLowerCase().includes(q) ||
      (c.contact || '').toLowerCase().includes(q) ||
      (c.username || '').toLowerCase().includes(q) ||
      (c.phone || '').includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.personalEmail || '').toLowerCase().includes(q) ||
      (c.city || '').toLowerCase().includes(q) ||
      (c.state || '').toLowerCase().includes(q) ||
      (c.category || '').toLowerCase().includes(q) ||
      (c.industry || '').toLowerCase().includes(q) ||
      (c.id || '').toLowerCase().includes(q);

    if (!matchSearch) return false;
    const bal = c.balance ?? c.walletBalance ?? 0;
    const pacing = c.dailyPacing || c.dailyAdSpend || 300;
    const runway = c.runwayDays ?? Math.floor(bal / pacing);

    if (filter === 'healthy') return runway > 15;
    if (filter === 'low') return runway > 0 && runway <= 5;
    if (filter === 'paused') return bal <= 0 || runway === 0;
    return true;
  });

  const totalPlatformBalance = customers.reduce((sum, c) => sum + (c.balance ?? c.walletBalance ?? 0), 0);
  const healthyCount = customers.filter((c) => {
    const bal = c.balance ?? c.walletBalance ?? 0;
    const pacing = c.dailyPacing || c.dailyAdSpend || 300;
    const runway = c.runwayDays ?? Math.floor(bal / pacing);
    return runway > 15;
  }).length;
  const lowCount = customers.filter((c) => {
    const bal = c.balance ?? c.walletBalance ?? 0;
    const pacing = c.dailyPacing || c.dailyAdSpend || 300;
    const runway = c.runwayDays ?? Math.floor(bal / pacing);
    return runway > 0 && runway <= 5;
  }).length;
  const pausedCount = customers.filter((c) => (c.balance ?? c.walletBalance ?? 0) <= 0).length;



  const handleDeleteCustomer = async (cust) => {
    if (!cust) return;
    const custId = cust.id || cust.phone || cust.username;
    const displayName = cust.companyName || cust.name || cust.contactPerson || cust.contact || `@${cust.username}`;
    const displayPhone = cust.phone || 'N/A';
    const displayUsername = cust.username || '';

    const confirmResult = await Swal.fire({
      title: 'Permanently Delete Customer?',
      html: `
        <div style="text-align: left; font-size: 0.90rem; line-height: 1.7; color: #334155;">
          <p style="margin-bottom: 10px; color: #dc2626; font-weight: 700;">
            ⚠️ This will permanently erase this customer and all their data:
          </p>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin-bottom: 12px;">
            <div>Account: <strong style="color: #0f172a;">@${displayUsername}</strong> (${displayName})</div>
            <div>Phone: <strong style="color: #0f172a;">+91 ${displayPhone}</strong></div>
            <div>Workspace ID: <code>${cust.id}</code></div>
          </div>
          <p style="font-size: 0.82rem; color: #64748b; margin: 0;">
            Includes: Wallet balances, transaction ledger, active campaigns, leads, invoices, and verification history. This cannot be undone.
          </p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Delete All Data',
      cancelButtonText: 'Cancel',
      focusCancel: true,
    });

    if (!confirmResult.isConfirmed) return;

    try {
      await crmApi.deleteCustomer(custId);

      if (setCustomers) {
        setCustomers((prev) =>
          prev.filter((c) => c.id !== cust.id && c.phone !== cust.phone && c.username !== cust.username)
        );
      }

      if (selectedWalletCust?.id === cust.id || selectedWalletCust?.phone === cust.phone) {
        setSelectedWalletCust(null);
      }

      Swal.fire({
        icon: 'success',
        title: 'Customer Data Erased',
        text: `Customer @${displayUsername} and all associated records have been permanently removed.`,
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (err) {
      console.error('Delete customer error:', err);
      Swal.fire({
        icon: 'error',
        title: 'Failed to Delete',
        text: err.message || 'An error occurred while deleting customer data.',
        confirmButtonColor: '#4f46e5',
      });
    }
  };

  return (
    <div className="desk-page-container">
      {/* Header */}
      <div className="desk-header">
        <div>
          <div className="desk-breadcrumb">SUB ADMIN &amp; SUPPORT OPERATIONS / DESK 06</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 className="desk-title">Wallets &amp; Balances</h1>
            <span className="desk-pill pill-indigo" style={{ fontWeight: 800 }}>{customers.length} Accounts</span>
            <span className="desk-pill pill-emerald" style={{ fontWeight: 800 }}>Platform Funds: {formatINR(totalPlatformBalance)}</span>
          </div>
          <p className="desk-subtitle">
            Centralized client advertising ledger, daily ₹300 auto-cut deduction monitoring, and runway health alerts.
          </p>
        </div>
      </div>

      {/* KPI Quad Grid */}
      <div className="desk-kpi-grid">
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">TOTAL BILLING ACCOUNTS</div>
          <div className="desk-kpi-val text-indigo">{customers.length}</div>
          <div className="desk-kpi-sub">Managed client ad ledgers</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">TOTAL PLATFORM FUNDS</div>
          <div className="desk-kpi-val text-emerald">{formatINR(totalPlatformBalance)}</div>
          <div className="desk-kpi-sub">Total active client balances</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">HEALTHY RUNWAY (&gt;15d)</div>
          <div className="desk-kpi-val text-emerald">{healthyCount}</div>
          <div className="desk-kpi-sub">Uninterrupted ad placement</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">PAUSED (ZERO BAL)</div>
          <div className="desk-kpi-val text-rose">{pausedCount}</div>
          <div className="desk-kpi-sub">Awaiting recharge to resume</div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="desk-filter-bar">
        <div className="desk-tabs">
          <button type="button" className={`desk-tab ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
            All Accounts ({customers.length})
          </button>
          <button type="button" className={`desk-tab ${filter === 'healthy' ? 'active' : ''}`} onClick={() => setFilter('healthy')}>
            🟢 Healthy (&gt;15 Days) ({healthyCount})
          </button>
          <button type="button" className={`desk-tab ${filter === 'low' ? 'active' : ''}`} onClick={() => setFilter('low')}>
            ⚠️ Low Balance (&le;5 Days) ({lowCount})
          </button>
          <button type="button" className={`desk-tab ${filter === 'paused' ? 'active' : ''}`} onClick={() => setFilter('paused')}>
            🔴 Paused (₹0) ({pausedCount})
          </button>
        </div>
        <div className="desk-search-wrap">
          <Search size={16} className="desk-search-icon" />
          <input
            type="text"
            className="desk-search-input"
            placeholder="Search company, name, phone, city, email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Table */}
      <div className="desk-table-card">
        <SmartTable
          title="Client Wallets & Balances"
          exportFilename="sales-wallets"
          defaultPageSize={10}
        >
          <table className="desk-table">
            <thead>
              <tr>
                <th>Client Business Identity</th>
                <th>Contact &amp; Location</th>
                <th>Available Balance</th>
                <th>Daily Burn</th>
                <th>Runway</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '36px', color: 'var(--adm-text-muted, #64748b)' }}>
                    <Building2 size={32} color="#94a3b8" style={{ margin: '0 auto 8px' }} />
                    <div style={{ fontWeight: 700, color: 'var(--adm-text-body, #334155)' }}>No client wallets matching search or filter criteria</div>
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const bal = c.balance ?? c.walletBalance ?? 0;
                  const pacing = c.dailyPacing || c.dailyAdSpend || 300;
                  const runway = c.runwayDays ?? Math.floor(bal / pacing);
                  const isDepleted = bal <= 0;
                  const isLow = isDepleted || bal < pacing * 2 || runway <= 1;

                  const identity = resolveCustomerIdentity(c, customers);
                  const companyName = identity.displayName;
                  const contactPerson = identity.contactPerson;

                  return (
                    <tr key={c.id}>
                      {/* 1. Client Business Identity (Proper Name, Category, ID) */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--adm-text-primary, #0f172a)' }}>
                            {companyName}
                          </span>
                          {c.category && (
                            <span style={{ background: 'var(--adm-bg-muted, #f1f5f9)', color: 'var(--adm-text-body, #475569)', padding: '1px 7px', borderRadius: 6, fontSize: '0.70rem', fontWeight: 700 }}>
                              {c.category}
                            </span>
                          )}
                          {isDepleted ? (
                            <span className="desk-pill pill-rose" style={{ fontSize: '0.62rem', padding: '1px 6px', fontWeight: 800 }}>
                              🔴 Zero Balance
                            </span>
                          ) : isLow ? (
                            <span className="desk-pill pill-rose" style={{ fontSize: '0.62rem', padding: '1px 6px', fontWeight: 800 }}>
                              ⚠️ Low Balance
                            </span>
                          ) : null}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 3 }}>
                          Workspace ID: <code>{c.id}</code> • Registered: {c.registeredAt || 'Active'}
                        </div>
                        <SalesRemarkInlineBadge customer={c} onOpen={setRemarkCust} />
                      </td>

                      {/* 2. Contact & Location */}
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--adm-text-secondary, #1e293b)', fontSize: '0.86rem' }}>
                          {contactPerson}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#059669', fontWeight: 700 }}>
                          +91 {c.phone}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted, #64748b)', wordBreak: 'break-all' }}>
                          {c.email || 'No Email'} • {c.city ? `${c.city}, ` : ''}{c.state || c.country || 'India'}
                        </div>
                      </td>

                      {/* 3. Available Balance & Lifetime Paid */}
                      <td>
                        <span style={{ fontSize: '1.05rem', fontWeight: 900, color: !isLow ? '#059669' : '#e11d48' }}>
                          {formatINR(bal)}
                        </span>
                        <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 600, marginTop: 2 }}>
                          Total Paid: {formatINR(c.amountPaid || c.totalLifetimePaid || 0)}
                        </div>
                        {isLow && (
                          <div style={{ fontSize: '0.70rem', color: '#e11d48', fontWeight: 800, marginTop: 2, display: 'flex', alignItems: 'center', gap: 3 }}>
                            <AlertTriangle size={11} /> ⚠️ Balance is Low
                          </div>
                        )}
                      </td>

                      {/* 4. Daily Burn Rate */}
                      <td>
                        <span style={{ fontWeight: 800, color: '#4f46e5' }}>₹{pacing} / day</span>
                        <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                          {Array.isArray(c.activeDays) && c.activeDays.length > 0 ? c.activeDays.join(', ') : 'Weekdays'}
                        </div>
                      </td>

                      {/* 5. Campaign Runway */}
                      <td>
                        <span className={`desk-pill ${runway > 15 ? 'pill-emerald' : !isLow ? 'pill-amber' : 'pill-rose'}`} style={{ fontWeight: 800 }}>
                          {runway} Days
                        </span>
                      </td>

                      {/* 6. Interactive Action Buttons */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          {/* Sales Assisted Add Money Button */}
                          <button
                            type="button"
                            className="desk-action-btn"
                            style={{ background: 'var(--adm-soft-emerald-bg, #ecfdf5)', color: 'var(--adm-soft-emerald-text, #047857)', borderColor: 'var(--adm-soft-emerald-border, #a7f3d0)', fontWeight: 700 }}
                            onClick={() => setAddMoneyCust(c)}
                            title="Add Money / Credit Client Wallet"
                          >
                            <CreditCard size={13} color="#059669" /> + Add Money
                          </button>

                          {/* Remark & Follow-Up Button */}
                          <button
                            type="button"
                            className="desk-action-btn"
                            style={{ background: 'var(--adm-bg-subtle, #f8fafc)', color: 'var(--adm-text-primary, #0f172a)', borderColor: 'var(--adm-border-strong, #cbd5e1)', fontWeight: 700 }}
                            onClick={() => setRemarkCust(c)}
                            title="Add follow-up remark or call reminder"
                          >
                            <FileText size={13} /> Remark
                            {getCustomerFollowUpState(c).count > 0 ? ` (${getCustomerFollowUpState(c).count})` : ''}
                          </button>

                          {/* Details Modal Button */}
                          <button
                            type="button"
                            className="desk-action-btn"
                            style={{ background: 'var(--adm-bg-subtle, #f8fafc)', color: 'var(--adm-text-body, #334155)', borderColor: 'var(--adm-border-strong, #cbd5e1)', fontWeight: 700 }}
                            onClick={() => setSelectedWalletCust(c)}
                            title="View 360° Account Details & Ledger"
                          >
                            <Eye size={13} /> Details
                          </button>

                          {/* Direct WhatsApp Chat Action */}
                          <a
                            href={`https://wa.me/91${c.phone}?text=Hello%20${encodeURIComponent(contactPerson)},%20your%20current%20Ad%20Mafia%20wallet%20balance%20is%20${encodeURIComponent(formatINR(bal))}%20(${runway}%20days%20runway).`}
                            target="_blank"
                            rel="noreferrer"
                            className="desk-action-btn"
                            style={{ textDecoration: 'none', background: 'var(--adm-soft-emerald-bg, #ecfdf5)', color: 'var(--adm-soft-emerald-text, #065f46)', borderColor: 'var(--adm-soft-emerald-border, #a7f3d0)' }}
                            title="Open WhatsApp Chat"
                          >
                            <MessageSquare size={13} color="#059669" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </SmartTable>
      </div>

      {/* Comprehensive Customer Wallet 360° Dossier Details Modal */}
      {selectedWalletCust && (
        <div className="sales-modal-overlay" onClick={() => setSelectedWalletCust(null)}>
          <div className="sales-modal-card" style={{ maxWidth: 740, width: '95%', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', borderBottom: '1px solid var(--adm-border, #e2e8f0)', paddingBottom: 14, marginBottom: 16 }}>
              <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                  <span className="sales-dept-badge" style={{ background: 'var(--adm-soft-indigo-bg, #e0e7ff)', color: 'var(--adm-soft-indigo-text, #4338ca)', fontWeight: 800 }}>
                    Client Wallet Ledger
                  </span>
                  <span
                    style={{
                      background: (selectedWalletCust.balance ?? selectedWalletCust.walletBalance ?? 0) > 0 ? 'var(--adm-soft-emerald-bg, #ecfdf5)' : 'var(--adm-soft-rose-bg, #fff1f2)',
                      color: (selectedWalletCust.balance ?? selectedWalletCust.walletBalance ?? 0) > 0 ? 'var(--adm-soft-emerald-text, #047857)' : 'var(--adm-soft-rose-text, #be123c)',
                      padding: '2px 8px',
                      borderRadius: 9999,
                      fontSize: '0.74rem',
                      fontWeight: 800
                    }}
                  >
                    {(selectedWalletCust.balance ?? selectedWalletCust.walletBalance ?? 0) > 0 ? '● Funded & Active' : '🔴 Depleted'}
                  </span>
                </div>
                {(() => {
                  const wIdentity = resolveCustomerIdentity(selectedWalletCust, customers);
                  return (
                    <h3 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                      {wIdentity.displayName}
                    </h3>
                  );
                })()}
                <div style={{ fontSize: '0.82rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 3 }}>
                  Workspace ID: <code>{selectedWalletCust.id}</code> • Registered Phone: <strong style={{ color: 'var(--adm-text-primary, #0f172a)' }}>+91 {selectedWalletCust.phone}</strong>
                </div>
              </div>
              <button type="button" className="desk-close-btn" onClick={() => setSelectedWalletCust(null)}>
                <X size={18} />
              </button>
            </div>

            {/* Financial Overview Metrics Quad */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 10, marginBottom: 16 }}>
              <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--adm-border, #e2e8f0)' }}>
                <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Available Balance</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 900, color: (selectedWalletCust.balance ?? selectedWalletCust.walletBalance ?? 0) > 0 ? '#059669' : '#e11d48', marginTop: 2 }}>
                  {formatINR(selectedWalletCust.balance ?? selectedWalletCust.walletBalance ?? 0)}
                </div>
              </div>
              <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--adm-border, #e2e8f0)' }}>
                <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Daily Ad Burn</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#4f46e5', marginTop: 2 }}>
                  ₹{selectedWalletCust.dailyPacing || selectedWalletCust.dailyAdSpend || 300}/d
                </div>
              </div>
              <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--adm-border, #e2e8f0)' }}>
                <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Runway Health</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--adm-text-primary, #0f172a)', marginTop: 2 }}>
                  {selectedWalletCust.runwayDays ?? Math.floor((selectedWalletCust.balance ?? 0) / (selectedWalletCust.dailyPacing || 300))} Days
                </div>
              </div>
              <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--adm-border, #e2e8f0)' }}>
                <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Total Lifetime Paid</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 900, color: 'var(--adm-text-primary, #0f172a)', marginTop: 2 }}>
                  {formatINR(selectedWalletCust.amountPaid || selectedWalletCust.totalLifetimePaid || 0)}
                </div>
              </div>
            </div>

            {/* Business & Authorized Contact Details */}
            <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: '14px 16px', borderRadius: 10, border: '1px solid var(--adm-border, #e2e8f0)', marginBottom: 16 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12 }}>
                <div>
                  <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Company / Brand</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>{resolveCustomerIdentity(selectedWalletCust, customers).displayName}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Contact Person</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>{resolveCustomerIdentity(selectedWalletCust, customers).contactPerson}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Direct Phone</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#059669' }}>+91 {selectedWalletCust.phone}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Business Email</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)', wordBreak: 'break-all' }}>{selectedWalletCust.email || 'Not Provided'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Category &amp; Industry</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)' }}>{selectedWalletCust.category || 'General'} • {selectedWalletCust.industry || 'IT & Software'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Operating City &amp; State</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)' }}>{selectedWalletCust.city ? `${selectedWalletCust.city}, ` : ''}{selectedWalletCust.state || selectedWalletCust.country || 'India'}</div>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 14, borderTop: '1px solid var(--adm-border, #e2e8f0)', flexWrap: 'wrap' }}>
              <a
                href={`https://wa.me/91${selectedWalletCust.phone}?text=Hello%20${encodeURIComponent(selectedWalletCust.contactPerson || selectedWalletCust.contact || selectedWalletCust.name || 'Partner')},%20your%20current%20Ad%20Mafia%20wallet%20balance%20is%20${encodeURIComponent(formatINR(selectedWalletCust.balance ?? selectedWalletCust.walletBalance ?? 0))}.`}
                target="_blank"
                rel="noreferrer"
                className="desk-action-btn"
                style={{ textDecoration: 'none', background: '#25D366', color: '#ffffff', borderColor: '#22c55e', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <MessageSquare size={14} /> Open WhatsApp Chat
              </a>
              <button type="button" className="desk-action-btn" onClick={() => setSelectedWalletCust(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sales Assisted Add Money Modal */}
      {addMoneyCust && (
        <SalesAddMoneyModal
          customer={addMoneyCust}
          onClose={() => setAddMoneyCust(null)}
          onSuccess={(updatedCust) => {
            if (setCustomers && updatedCust) {
              setCustomers((prev) =>
                prev.map((item) =>
                  (item.id === updatedCust.id || item.phone === updatedCust.phone)
                    ? { ...item, ...updatedCust }
                    : item
                )
              );
            }
            if (selectedWalletCust && (selectedWalletCust.id === updatedCust?.id || selectedWalletCust.phone === updatedCust?.phone)) {
              setSelectedWalletCust((prev) => ({ ...prev, ...updatedCust }));
            }
          }}
        />
      )}

      <SalesCustomerRemarkModal
        customer={remarkCust}
        onClose={() => setRemarkCust(null)}
        onCustomerUpdated={handleWalletRemarkUpdated}
      />
    </div>
  );
}

/* ==========================================================================
   DESK 7: QUERY & SUPPORT
   ========================================================================== */
export function QuerySupportDesk({
  customers: initialCustomers = [],
  setCustomers,
  queries: initialQueries = [],
  setQueries,
}) {
  const [filter, setFilter] = useState('open'); // 'open' | 'resolved' | 'all' | 'none'
  const [search, setSearch] = useState('');

  // Real-time queries list
  const [queriesList, setQueriesList] = useState(() => {
    try {
      const raw = localStorage.getItem('growthline_support_queries');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) { }
    return Array.isArray(initialQueries) ? initialQueries : [];
  });

  // Safe fallback to load stored customers if not passed
  const [customersList, setCustomersList] = useState(() => {
    if (Array.isArray(initialCustomers) && initialCustomers.length > 0) return initialCustomers;
    try {
      const raw = localStorage.getItem('growthline_registered_customers');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) { }
    return [];
  });

  useEffect(() => {
    if (Array.isArray(initialCustomers) && initialCustomers.length > 0) {
      setCustomersList(initialCustomers);
    }
  }, [initialCustomers]);

  // Fetch authoritative queries from PostgreSQL backend on mount
  useEffect(() => {
    let isMounted = true;
    crmApi.getQueries()
      .then((res) => {
        if (!isMounted) return;
        if (res && res.ok && Array.isArray(res.queries)) {
          setQueriesList(res.queries);
          if (setQueries) setQueries(res.queries);
          try {
            localStorage.setItem('growthline_support_queries', JSON.stringify(res.queries));
          } catch (e) { }
        }
      })
      .catch(() => { });

    const handleSync = (e) => {
      const fresh = e?.detail;
      if (fresh && Array.isArray(fresh.queries)) {
        setQueriesList(fresh.queries);
        if (setQueries) setQueries(fresh.queries);
      }
      if (fresh && Array.isArray(fresh.customers) && fresh.customers.length > 0) {
        setCustomersList(fresh.customers);
      }
    };

    window.addEventListener('growthline_postgres_synced', handleSync);
    return () => {
      isMounted = false;
      window.removeEventListener('growthline_postgres_synced', handleSync);
    };
  }, [setQueries]);

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedCustDossier, setSelectedCustDossier] = useState(null);

  // New Query Form State
  const [newQueryForm, setNewQueryForm] = useState({
    customerId: '',
    company: '',
    contactName: '',
    contactPhone: '',
    contactEmail: '',
    category: 'Campaign Delivery & Pacing',
    priority: 'Normal',
    subject: '',
    internalNotes: '',
    status: 'open',
  });

  // Helper to match queries to a customer
  const getCustomerQueries = (c) => {
    if (!c) return [];
    const cId = c.id || c.phone;
    const cleanCPhone = String(c.phone || '').replace(/\D/g, '').slice(-10);
    const cComp = (c.companyName || c.name || '').trim().toLowerCase();

    return queriesList.filter((q) => {
      if (q.customerId && (q.customerId === cId || q.customerId === c.phone)) return true;
      if (q.customer_id && (q.customer_id === cId || q.customer_id === c.phone)) return true;
      const cleanQPhone = String(q.contactPhone || q.phone || '').replace(/\D/g, '').slice(-10);
      if (cleanCPhone && cleanQPhone && cleanCPhone === cleanQPhone) return true;
      const qComp = (q.company || q.companyName || '').trim().toLowerCase();
      if (cComp && qComp && cComp === qComp) return true;
      return false;
    });
  };

  // Open Add Modal for a specific customer
  const handleOpenAddForCustomer = (c) => {
    const compName = c.companyName || c.name || 'Client Account';
    const contact = c.contactPerson || c.contact || c.name || '';
    const phone = c.phone || '';
    const email = c.email || '';

    setNewQueryForm({
      customerId: c.id || phone,
      company: compName,
      contactName: contact,
      contactPhone: phone,
      contactEmail: email,
      category: 'Campaign Delivery & Pacing',
      priority: 'Normal',
      subject: '',
      internalNotes: '',
      status: 'open',
    });
    setIsAddModalOpen(true);
  };

  // Open Add Modal globally
  const handleOpenAddGlobal = () => {
    const defaultCust = customersList[0] || {};
    handleOpenAddForCustomer(defaultCust);
  };

  // Submit New Query
  const handleCreateQuery = async (e) => {
    e.preventDefault();
    if (!newQueryForm.subject.trim()) {
      Swal.fire({
        icon: 'warning',
        title: 'Subject Required',
        text: 'Please enter a subject or title for this query.',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    const targetCust = customersList.find(c => c.id === newQueryForm.customerId || c.phone === newQueryForm.customerId) || {};
    const compName = targetCust.companyName || targetCust.name || newQueryForm.company || 'Client Account';
    const contact = targetCust.contactPerson || targetCust.contact || newQueryForm.contactName || '';
    const phone = targetCust.phone || newQueryForm.contactPhone || '';
    const email = targetCust.email || newQueryForm.contactEmail || '';

    const payload = {
      customerId: targetCust.id || phone || newQueryForm.customerId,
      company: compName,
      companyName: compName,
      contactName: contact,
      contactPhone: phone,
      contactEmail: email,
      category: newQueryForm.category,
      priority: newQueryForm.priority,
      subject: newQueryForm.subject.trim(),
      internalNotes: newQueryForm.internalNotes.trim(),
      status: newQueryForm.status || 'open',
    };

    try {
      const res = await crmApi.createQuery(payload);
      const created = res?.query || {
        ...payload,
        id: `qry_${Date.now()}`,
        createdAt: 'Just now',
        hoursOpen: 0,
      };

      const updated = [created, ...queriesList];
      setQueriesList(updated);
      if (setQueries) setQueries(updated);
      try {
        localStorage.setItem('growthline_support_queries', JSON.stringify(updated));
      } catch (err) { }

      setIsAddModalOpen(false);
      Swal.fire({
        icon: 'success',
        title: 'Query Logged! 🎟️',
        html: `Support query created for <strong>${compName}</strong>.`,
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (err) {
      console.error('[Create Query]', err);
      // Fallback local save
      const fallback = {
        ...payload,
        id: `qry_${Date.now()}`,
        createdAt: 'Just now',
        hoursOpen: 0,
      };
      const updated = [fallback, ...queriesList];
      setQueriesList(updated);
      if (setQueries) setQueries(updated);
      try {
        localStorage.setItem('growthline_support_queries', JSON.stringify(updated));
      } catch (e) { }

      setIsAddModalOpen(false);
      Swal.fire({
        icon: 'success',
        title: 'Query Logged! 🎟️',
        html: `Support query saved for <strong>${compName}</strong>.`,
        timer: 1800,
        showConfirmButton: false,
      });
    }
  };

  // Toggle Resolve / Reopen
  const handleToggleResolve = async (q) => {
    const newStatus = q.status === 'resolved' ? 'open' : 'resolved';
    try {
      await crmApi.updateQuery(q.id, { status: newStatus });
    } catch (e) {
      console.warn('[Toggle resolve non-fatal]', e);
    }

    const updated = queriesList.map(item => item.id === q.id ? {
      ...item,
      status: newStatus,
      resolvedAt: newStatus === 'resolved' ? 'Just now' : null,
    } : item);

    setQueriesList(updated);
    if (setQueries) setQueries(updated);
    try {
      localStorage.setItem('growthline_support_queries', JSON.stringify(updated));
    } catch (e) { }

    Swal.fire({
      icon: 'success',
      title: newStatus === 'resolved' ? 'Ticket Resolved ✓' : 'Ticket Reopened ↻',
      text: `Status changed to ${newStatus.toUpperCase()}`,
      timer: 1500,
      showConfirmButton: false,
    });
  };

  // Delete Query
  const handleDeleteQuery = async (q) => {
    const confirmResult = await Swal.fire({
      title: 'Delete Support Query?',
      html: `
        <div style="text-align: left; font-size: 0.90rem; line-height: 1.7; color: #334155;">
          <div>Subject: <strong style="color: #0f172a;">${q.subject}</strong></div>
          <div>Company: <strong>${q.company || q.companyName}</strong></div>
          <div style="margin-top: 10px; padding: 10px; background: #fff1f2; border: 1px solid #fecdd3; border-radius: 8px; color: #be123c; font-size: 0.82rem;">
            ⚠️ This will permanently remove this support ticket from the platform.
          </div>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Delete',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true,
    });

    if (!confirmResult.isConfirmed) return;

    try {
      await crmApi.deleteQuery(q.id);
    } catch (e) {
      console.warn('[Delete query non-fatal]', e);
    }

    const updated = queriesList.filter(item => item.id !== q.id);
    setQueriesList(updated);
    if (setQueries) setQueries(updated);
    try {
      localStorage.setItem('growthline_support_queries', JSON.stringify(updated));
    } catch (e) { }

    Swal.fire({
      icon: 'success',
      title: 'Query Deleted',
      timer: 1500,
      showConfirmButton: false,
    });
  };

  // KPI Calculations
  const totalCustomersCount = customersList.length;
  const openQueriesCount = queriesList.filter((q) => q.status === 'open').length;
  const resolvedQueriesCount = queriesList.filter((q) => q.status === 'resolved').length;
  const clientsWithOpenCount = customersList.filter(c => getCustomerQueries(c).some(q => q.status === 'open')).length;
  const clientsWithAnyQueryCount = customersList.filter(c => getCustomerQueries(c).length > 0).length;

  // Filter & Sort Customers (Active / Open Tickets Always First!)
  const filteredCustomers = customersList
    .filter((c) => {
      const custQueries = getCustomerQueries(c);
      const hasOpen = custQueries.some((q) => q.status === 'open');
      const hasResolved = custQueries.some((q) => q.status === 'resolved');
      const hasNone = custQueries.length === 0;

      if (filter === 'open' && !hasOpen) return false;
      if (filter === 'resolved' && (hasOpen || !hasResolved)) return false;
      if (filter === 'none' && !hasNone) return false;

      if (search.trim()) {
        const q = search.toLowerCase();
        const comp = (c.companyName || c.name || '').toLowerCase();
        const contact = (c.contactPerson || c.contact || '').toLowerCase();
        const phone = String(c.phone || '');
        const city = (c.city || '').toLowerCase();
        const cat = (c.category || '').toLowerCase();
        const matchCust =
          comp.includes(q) || contact.includes(q) || phone.includes(q) || city.includes(q) || cat.includes(q);
        const matchQuery = custQueries.some(
          (item) =>
            (item.subject || '').toLowerCase().includes(q) ||
            (item.category || '').toLowerCase().includes(q) ||
            (item.internalNotes || '').toLowerCase().includes(q)
        );
        return matchCust || matchQuery;
      }

      return true;
    })
    .sort((a, b) => {
      const qa = getCustomerQueries(a);
      const qb = getCustomerQueries(b);
      const openA = qa.filter((q) => q.status === 'open').length;
      const openB = qb.filter((q) => q.status === 'open').length;
      if (openA !== openB) return openB - openA;
      return qb.length - qa.length;
    });

  return (
    <div className="desk-page-container">
      {/* Header */}
      <div className="desk-header">
        <div>
          <div className="desk-breadcrumb">SUB ADMIN &amp; SUPPORT OPERATIONS / DESK 07</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 className="desk-title">Customer Query &amp; Support</h1>
            <span className="desk-pill pill-indigo" style={{ fontWeight: 800 }}>
              {totalCustomersCount} Registered Accounts
            </span>
            <span className={`desk-pill ${openQueriesCount > 0 ? 'pill-rose' : 'pill-emerald'}`} style={{ fontWeight: 800 }}>
              {openQueriesCount} Active Tickets
            </span>
          </div>
          <p className="desk-subtitle">
            Centralized customer support desk, issue categorization, SLA resolution timers, and direct customer query logging.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="sales-btn-primary"
            onClick={handleOpenAddGlobal}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
          >
            <Plus size={16} strokeWidth={2.5} /> Log Support Query
          </button>
        </div>
      </div>

      {/* KPI Quad Grid */}
      <div className="desk-kpi-grid">
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">TOTAL REGISTERED CLIENTS</div>
          <div className="desk-kpi-val text-indigo">{totalCustomersCount}</div>
          <div className="desk-kpi-sub">{clientsWithAnyQueryCount} clients with query history</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">ACTIVE OPEN QUERIES</div>
          <div className={`desk-kpi-val ${openQueriesCount > 0 ? 'text-rose' : 'text-emerald'}`}>{openQueriesCount}</div>
          <div className="desk-kpi-sub">Across {clientsWithOpenCount} customer accounts</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">RESOLVED QUERIES</div>
          <div className="desk-kpi-val text-emerald">{resolvedQueriesCount}</div>
          <div className="desk-kpi-sub">Closed successfully</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">AVG SLA RESOLUTION</div>
          <div className="desk-kpi-val text-indigo">1.8h</div>
          <div className="desk-kpi-sub">Within 24-hour guarantee</div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="desk-filter-bar">
        <div className="desk-tabs">
          <button
            type="button"
            className={`desk-tab ${filter === 'open' ? 'active' : ''}`}
            onClick={() => setFilter('open')}
          >
            ⚠️ Open Tickets ({clientsWithOpenCount})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'resolved' ? 'active' : ''}`}
            onClick={() => setFilter('resolved')}
          >
            ✓ Resolved ({customersList.filter((c) => {
              const q = getCustomerQueries(c);
              return q.length > 0 && q.every((item) => item.status === 'resolved');
            }).length})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All Customers ({totalCustomersCount})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'none' ? 'active' : ''}`}
            onClick={() => setFilter('none')}
          >
            Zero Queries ({customersList.filter((c) => getCustomerQueries(c).length === 0).length})
          </button>
        </div>

        <div className="desk-search-wrap">
          <Search size={16} className="desk-search-icon" />
          <input
            type="text"
            className="desk-search-input"
            placeholder="Search customer, phone, company, or query..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Master Customers & Queries Table */}
      <div className="desk-table-card">
        <SmartTable title="Customer Support & Queries" exportFilename="sales-queries" defaultPageSize={10}>
          <table className="desk-table">
            <thead>
              <tr>
                <th>Customer Business &amp; Contact</th>
                <th>Support Status</th>
                <th>Queries &amp; Tickets Preview</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--adm-text-muted, #64748b)' }}>
                    <CheckCircle2 size={36} color="#059669" style={{ margin: '0 auto 10px' }} />
                    <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                      {filter === 'open' ? 'All Clear — 0 Open Support Tickets!' : 'No Customers Matching Filter'}
                    </h4>
                    <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem' }}>
                      {filter === 'open'
                        ? 'Every active customer ticket has been resolved, or click below to view all client accounts.'
                        : 'Try selecting a different filter tab or search query.'}
                    </p>
                    {filter === 'open' && totalCustomersCount > 0 && (
                      <button
                        type="button"
                        className="desk-action-btn"
                        onClick={() => setFilter('all')}
                        style={{ marginTop: 12, fontWeight: 700 }}
                      >
                        View All Customers ({totalCustomersCount})
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((c) => {
                  const custQueries = getCustomerQueries(c);
                  const openQ = custQueries.filter((q) => q.status === 'open');
                  const resolvedQ = custQueries.filter((q) => q.status === 'resolved');
                  const cleanPhone = String(c.phone || '').replace(/\D/g, '').slice(-10);
                  const compName = c.companyName || c.name || 'Client Account';
                  const contactPerson = c.contactPerson || c.contact || c.name || 'Account Admin';
                  const latestQuery = custQueries[0];

                  return (
                    <tr key={c.id || cleanPhone}>
                      {/* 1. Customer & Business */}
                      <td style={{ minWidth: 'min(240px, 100%)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)', fontSize: '0.94rem' }}>
                            {compName}
                          </span>
                          {c.category && (
                            <span style={{ background: 'var(--adm-bg-muted, #f1f5f9)', color: 'var(--adm-text-body, #475569)', padding: '1px 7px', borderRadius: 6, fontSize: '0.70rem', fontWeight: 700 }}>
                              {c.category}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 3 }}>
                          👤 {contactPerson} • <span style={{ fontFamily: 'monospace', color: '#059669', fontWeight: 700 }}>📞 +91 {cleanPhone}</span>
                        </div>
                        <div style={{ fontSize: '0.73rem', color: '#94a3b8', marginTop: 1 }}>
                          📍 {c.city || 'India'}{c.state ? `, ${c.state}` : ''}
                        </div>
                      </td>

                      {/* 2. Support Status */}
                      <td style={{ minWidth: 'min(150px, 100%)' }}>
                        {openQ.length > 0 ? (
                          <div>
                            <span className="desk-pill pill-rose" style={{ fontWeight: 800, fontSize: '0.76rem' }}>
                              ⚠️ {openQ.length} Open Ticket{openQ.length > 1 ? 's' : ''}
                            </span>
                            <div style={{ fontSize: '0.70rem', color: '#dc2626', marginTop: 2, fontWeight: 600 }}>
                              Requires Support Attention
                            </div>
                          </div>
                        ) : resolvedQ.length > 0 ? (
                          <div>
                            <span className="desk-pill pill-emerald" style={{ fontWeight: 800, fontSize: '0.76rem' }}>
                              ✓ {resolvedQ.length} Resolved
                            </span>
                            <div style={{ fontSize: '0.70rem', color: '#059669', marginTop: 2 }}>
                              All Inquiries Closed
                            </div>
                          </div>
                        ) : (
                          <div>
                            <span className="desk-pill" style={{ background: 'var(--adm-bg-muted, #f1f5f9)', color: 'var(--adm-text-muted, #64748b)', fontSize: '0.74rem' }}>
                              No Queries Logged
                            </span>
                          </div>
                        )}
                      </td>

                      {/* 3. Queries Preview */}
                      <td style={{ minWidth: 'min(280px, 100%)' }}>
                        {latestQuery ? (
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span
                                className={`desk-pill ${latestQuery.priority === 'Urgent'
                                  ? 'pill-rose'
                                  : latestQuery.priority === 'High'
                                    ? 'pill-amber'
                                    : 'pill-indigo'
                                  }`}
                                style={{ fontSize: '0.68rem', padding: '1px 6px', fontWeight: 800 }}
                              >
                                {latestQuery.priority}
                              </span>
                              <span style={{ fontSize: '0.74rem', background: 'var(--adm-bg-muted, #f1f5f9)', color: 'var(--adm-text-body, #334155)', padding: '1px 6px', borderRadius: 4, fontWeight: 700 }}>
                                {latestQuery.category}
                              </span>
                              <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                                ⏱️ {latestQuery.createdAt}
                              </span>
                            </div>
                            <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--adm-text-primary, #0f172a)', marginTop: 4 }}>
                              {latestQuery.subject}
                            </div>
                            {latestQuery.internalNotes && (
                              <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted, #64748b)', fontStyle: 'italic', marginTop: 2 }}>
                                &ldquo;{latestQuery.internalNotes.slice(0, 80)}{latestQuery.internalNotes.length > 80 ? '...' : ''}&rdquo;
                              </div>
                            )}
                            {custQueries.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setSelectedCustDossier(c)}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: '#4f46e5',
                                  fontWeight: 700,
                                  fontSize: '0.74rem',
                                  padding: 0,
                                  marginTop: 4,
                                  cursor: 'pointer',
                                  textDecoration: 'underline',
                                }}
                              >
                                + View {custQueries.length - 1} more ticket{custQueries.length - 1 > 1 ? 's' : ''}
                              </button>
                            )}
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.80rem', color: '#94a3b8' }}>
                            No tickets logged yet. Click &ldquo;+ Add Query&rdquo; to create one.
                          </div>
                        )}
                      </td>

                      {/* 4. Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          {/* Add Query for this Customer Button */}
                          <button
                            type="button"
                            className="sales-btn-primary"
                            style={{
                              padding: '5px 10px',
                              fontSize: '0.75rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                            onClick={() => handleOpenAddForCustomer(c)}
                            title={`Add Query for ${compName}`}
                          >
                            <Plus size={13} strokeWidth={2.5} /> Add Query
                          </button>

                          {/* Manage Customer Queries Dossier */}
                          {custQueries.length > 0 && (
                            <button
                              type="button"
                              className="desk-action-btn"
                              style={{
                                padding: '5px 10px',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                              }}
                              onClick={() => setSelectedCustDossier(c)}
                              title={`Manage ${custQueries.length} tickets for ${compName}`}
                            >
                              <Eye size={13} /> Tickets ({custQueries.length})
                            </button>
                          )}

                          {/* WhatsApp Customer Action */}
                          {cleanPhone && (
                            <a
                              href={`https://wa.me/91${cleanPhone}?text=Hello%20${encodeURIComponent(contactPerson)},%20this%20is%20Ad%20Mafia%20Growth%20Support%20regarding%20${encodeURIComponent(compName)}.%20How%20may%20our%20team%20assist%20you%20today?`}
                              target="_blank"
                              rel="noreferrer"
                              className="desk-action-btn"
                              style={{
                                textDecoration: 'none',
                                background: '#25D366',
                                color: '#ffffff',
                                borderColor: '#22c55e',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                padding: '5px 8px',
                              }}
                              title="WhatsApp Customer"
                            >
                              <MessageSquare size={13} />
                            </a>
                          )}

                          {/* Call Customer Action */}
                          {cleanPhone && (
                            <a
                              href={`tel:+91${cleanPhone}`}
                              className="desk-action-btn"
                              style={{
                                textDecoration: 'none',
                                background: 'var(--adm-bg-subtle, #f8fafc)',
                                color: 'var(--adm-text-primary, #0f172a)',
                                fontWeight: 700,
                                padding: '5px 8px',
                              }}
                              title={`Call +91 ${cleanPhone}`}
                            >
                              <Phone size={13} color="#059669" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </SmartTable>
      </div>

      {/* 5. ADD NEW QUERY MODAL */}
      {isAddModalOpen && (
        <div className="sales-modal-overlay" onClick={() => setIsAddModalOpen(false)}>
          <div className="sales-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580, width: '95%', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: '1 1 200px' }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    flexShrink: 0,
                    borderRadius: 10,
                    background: 'linear-gradient(135deg, #4f46e5 0%, #3b82f6 100%)',
                    display: 'grid',
                    placeItems: 'center',
                    color: '#fff',
                  }}
                >
                  <Headphones size={20} strokeWidth={2.2} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                    Log Support Ticket
                  </h3>
                  <div style={{ fontSize: '0.76rem', color: 'var(--adm-text-muted, #64748b)' }}>
                    Record inquiry and dispatch to customer account history
                  </div>
                </div>
              </div>
              <button type="button" className="desk-close-btn" onClick={() => setIsAddModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateQuery}>
              {/* Customer Selector */}
              <div style={{ marginBottom: 14 }}>
                <label className="desk-form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>
                  Select Customer Account *
                </label>
                <select
                  className="desk-form-input"
                  style={{ fontWeight: 600 }}
                  value={newQueryForm.customerId}
                  onChange={(e) => {
                    const selId = e.target.value;
                    const cust = customersList.find(c => c.id === selId || c.phone === selId) || {};
                    setNewQueryForm(prev => ({
                      ...prev,
                      customerId: selId,
                      company: cust.companyName || cust.name || '',
                      contactName: cust.contactPerson || cust.contact || cust.name || '',
                      contactPhone: cust.phone || '',
                      contactEmail: cust.email || '',
                    }));
                  }}
                  required
                >
                  {customersList.map((c) => (
                    <option key={c.id || c.phone} value={c.id || c.phone}>
                      {c.companyName || c.name} — {c.contactPerson || c.contact} (+91 {c.phone})
                    </option>
                  ))}
                </select>
              </div>

              {/* Category & Priority Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 12, marginBottom: 14 }}>
                <div>
                  <label className="desk-form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>
                    Issue Category *
                  </label>
                  <select
                    className="desk-form-input"
                    value={newQueryForm.category}
                    onChange={(e) => setNewQueryForm({ ...newQueryForm, category: e.target.value })}
                  >
                    <option value="Campaign Delivery & Pacing">Campaign Delivery &amp; Pacing</option>
                    <option value="Wallet Balance & Top-Up">Wallet Balance &amp; Top-Up</option>
                    <option value="Lead Quality & Distribution">Lead Quality &amp; Distribution</option>
                    <option value="KYC & Document Verification">KYC &amp; Verification</option>
                    <option value="Billing & Tax Invoices">Billing &amp; Tax Invoices</option>
                    <option value="Creative & Ad Artwork">Creative &amp; Ad Artwork</option>
                    <option value="Technical Issue & Other">Technical Issue &amp; Other</option>
                  </select>
                </div>

                <div>
                  <label className="desk-form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>
                    Priority Level *
                  </label>
                  <select
                    className="desk-form-input"
                    value={newQueryForm.priority}
                    onChange={(e) => setNewQueryForm({ ...newQueryForm, priority: e.target.value })}
                  >
                    <option value="Normal">Normal (Standard)</option>
                    <option value="High">High Priority</option>
                    <option value="Urgent">🔥 Urgent (SLA &lt; 2h)</option>
                  </select>
                </div>
              </div>

              {/* Subject */}
              <div style={{ marginBottom: 14 }}>
                <label className="desk-form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>
                  Query Subject / Summary *
                </label>
                <input
                  type="text"
                  className="desk-form-input"
                  placeholder="e.g. Requesting daily ad burn pacing adjustment to ₹600/day"
                  value={newQueryForm.subject}
                  onChange={(e) => setNewQueryForm({ ...newQueryForm, subject: e.target.value })}
                  required
                />
              </div>

              {/* Internal Notes / Details */}
              <div style={{ marginBottom: 18 }}>
                <label className="desk-form-label" style={{ fontWeight: 700, fontSize: '0.82rem' }}>
                  Inquiry Description &amp; Resolution Notes
                </label>
                <textarea
                  className="desk-form-input"
                  rows={3}
                  placeholder="Enter full details of customer query, phone call outcome, or proposed action..."
                  value={newQueryForm.internalNotes}
                  onChange={(e) => setNewQueryForm({ ...newQueryForm, internalNotes: e.target.value })}
                  style={{ resize: 'vertical' }}
                />
              </div>

              {/* Form Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="sales-btn-secondary"
                  onClick={() => setIsAddModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="sales-btn-primary"
                  style={{ fontWeight: 800 }}
                >
                  <Plus size={15} strokeWidth={2.5} /> Log &amp; Save Query
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. CUSTOMER QUERY DOSSIER MODAL */}
      {selectedCustDossier && (
        <div className="sales-modal-overlay" onClick={() => setSelectedCustDossier(null)}>
          <div className="sales-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 920, width: '95%', maxHeight: '90vh', overflowY: 'auto' }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', borderBottom: '1px solid var(--adm-border, #e2e8f0)', paddingBottom: 14, marginBottom: 16 }}>
              <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                <span className="sales-dept-badge" style={{ background: 'var(--adm-soft-indigo-bg, #e0e7ff)', color: 'var(--adm-soft-indigo-text, #4338ca)', fontWeight: 800 }}>
                  Customer Support Dossier
                </span>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '1.25rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                  {selectedCustDossier.companyName || selectedCustDossier.name}
                </h3>
                <div style={{ fontSize: '0.80rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                  👤 {selectedCustDossier.contactPerson || selectedCustDossier.contact} • 📞 +91 {selectedCustDossier.phone}
                </div>
              </div>

              <button type="button" className="desk-close-btn" onClick={() => setSelectedCustDossier(null)}>
                <X size={18} />
              </button>
            </div>

            {/* Queries SmartTable */}
            <div className="desk-table-card" style={{ marginBottom: 16 }}>
              <SmartTable title="Customer Queries" defaultPageSize={8} exportFilename="customer-queries">
                <table className="desk-table">
                  <thead>
                    <tr>
                      <th>Subject &amp; Notes</th>
                      <th>Category</th>
                      <th>Priority</th>
                      <th>Created At</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {getCustomerQueries(selectedCustDossier).length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--adm-text-muted, #64748b)' }}>
                          No queries logged yet for this customer.
                        </td>
                      </tr>
                    ) : (
                      getCustomerQueries(selectedCustDossier).map((q) => {
                        const isOpen = q.status === 'open';
                        return (
                          <tr key={q.id}>
                            {/* 1. Subject & Notes */}
                            <td style={{ whiteSpace: 'normal', maxWidth: 280 }}>
                              <div style={{ fontSize: '0.90rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                                {q.subject || 'General Inquiry'}
                              </div>
                              {q.internalNotes && (
                                <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-body, #475569)', marginTop: 4, lineHeight: 1.35 }}>
                                  {q.internalNotes}
                                </div>
                              )}
                            </td>

                            {/* 2. Category */}
                            <td>
                              <span
                                style={{
                                  fontSize: '0.74rem',
                                  background: 'var(--adm-bg-muted, #f1f5f9)',
                                  color: 'var(--adm-text-body, #334155)',
                                  padding: '2px 8px',
                                  borderRadius: 6,
                                  fontWeight: 700,
                                }}
                              >
                                {q.category || 'General'}
                              </span>
                            </td>

                            {/* 3. Priority */}
                            <td>
                              <span
                                className={`desk-pill ${
                                  q.priority === 'Urgent'
                                    ? 'pill-rose'
                                    : q.priority === 'High'
                                      ? 'pill-amber'
                                      : 'pill-indigo'
                                }`}
                                style={{ fontSize: '0.72rem', fontWeight: 800 }}
                              >
                                {q.priority || 'Normal'}
                              </span>
                            </td>

                            {/* 4. Created At */}
                            <td>
                              <span style={{ fontSize: '0.80rem', color: 'var(--adm-text-body, #475569)', fontWeight: 600 }}>
                                {q.createdAt || '—'}
                              </span>
                            </td>

                            {/* 5. Status */}
                            <td>
                              <span
                                className={`desk-pill ${isOpen ? 'pill-amber' : 'pill-emerald'}`}
                                style={{ fontSize: '0.74rem', fontWeight: 800 }}
                              >
                                {isOpen ? '⏳ Open' : '✓ Resolved'}
                              </span>
                            </td>

                            {/* 6. Actions */}
                            <td style={{ textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                                <button
                                  type="button"
                                  className="desk-action-btn"
                                  style={{
                                    background: isOpen ? 'var(--adm-soft-emerald-bg, #ecfdf5)' : 'var(--adm-soft-blue-bg, #eff6ff)',
                                    color: isOpen ? '#059669' : '#2563eb',
                                    borderColor: isOpen ? 'var(--adm-soft-emerald-border, #a7f3d0)' : 'var(--adm-soft-blue-border, #bfdbfe)',
                                    fontWeight: 700,
                                    fontSize: '0.74rem',
                                    padding: '4px 10px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                  }}
                                  onClick={() => handleToggleResolve(q)}
                                  title={isOpen ? 'Mark Ticket as Resolved' : 'Reopen Ticket'}
                                >
                                  {isOpen ? (
                                    <>
                                      <Check size={13} /> Resolve
                                    </>
                                  ) : (
                                    <>
                                      <RotateCcw size={13} /> Reopen
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  className="desk-action-btn"
                                  style={{
                                    background: 'var(--adm-soft-rose-bg, #fff1f2)',
                                    color: '#dc2626',
                                    borderColor: 'var(--adm-soft-rose-border, #fecdd3)',
                                    fontWeight: 700,
                                    fontSize: '0.74rem',
                                    padding: '4px 8px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                  }}
                                  onClick={() => handleDeleteQuery(q)}
                                  title="Delete this query"
                                >
                                  <Trash2 size={13} /> Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </SmartTable>
            </div>

            {/* Modal Footer Controls */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 14, borderTop: '1px solid var(--adm-border, #e2e8f0)', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="sales-btn-primary"
                style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                onClick={() => {
                  const target = selectedCustDossier;
                  setSelectedCustDossier(null);
                  handleOpenAddForCustomer(target);
                }}
              >
                <Plus size={14} /> Add Another Query
              </button>

              <button
                type="button"
                className="desk-action-btn"
                onClick={() => setSelectedCustDossier(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   DESK 8: FOLLOW-UP & TASKS (Badge: 3)
   ========================================================================== */
export function FollowupTasksDesk({ tasks, setTasks }) {
  const [tab, setTab] = useState('today');

  const filtered = tasks.filter((t) => {
    if (tab === 'today') return t.dueStatus === 'today';
    if (tab === 'overdue') return t.dueStatus === 'overdue';
    if (tab === 'upcoming') return t.dueStatus === 'upcoming';
    if (tab === 'completed') return t.status === 'completed';
    return true;
  });

  const handleCompleteTask = (id) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status: 'completed' } : t))
    );
    alert('Task completed and outcome logged in audit history!');
  };

  const todayCount = tasks.filter((t) => t.dueStatus === 'today' && t.status !== 'completed').length;

  return (
    <div className="desk-page-container">
      {/* Header */}
      <div className="desk-header">
        <div>
          <div className="desk-breadcrumb">SUB ADMIN &amp; SUPPORT OPERATIONS / DESK 08</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 className="desk-title">Follow-up &amp; Tasks</h1>
            <span className="desk-badge-count-green">{todayCount} Due Today</span>
          </div>
          <p className="desk-subtitle">
            Scheduled outbound client reminders, profile completion cadences, and operational task logging.
          </p>
        </div>
      </div>

      {/* KPI Quad Grid */}
      <div className="desk-kpi-grid">
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">SCHEDULED TODAY</div>
          <div className="desk-kpi-val text-emerald">{todayCount}</div>
          <div className="desk-kpi-sub">Priority follow-up cadence</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">OVERDUE TASKS</div>
          <div className="desk-kpi-val text-rose">{tasks.filter((t) => t.dueStatus === 'overdue').length}</div>
          <div className="desk-kpi-sub">Requires immediate callback</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">UPCOMING</div>
          <div className="desk-kpi-val text-indigo">{tasks.filter((t) => t.dueStatus === 'upcoming').length}</div>
          <div className="desk-kpi-sub">Next 48 hours</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">COMPLETED MTD</div>
          <div className="desk-kpi-val text-emerald">{tasks.filter((t) => t.status === 'completed').length}</div>
          <div className="desk-kpi-sub">Successfully resolved cadences</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="desk-filter-bar">
        <div className="desk-tabs">
          <button type="button" className={`desk-tab ${tab === 'today' ? 'active' : ''}`} onClick={() => setTab('today')}>
            Today ({todayCount})
          </button>
          <button type="button" className={`desk-tab ${tab === 'overdue' ? 'active' : ''}`} onClick={() => setTab('overdue')}>
            Overdue ({tasks.filter((t) => t.dueStatus === 'overdue').length})
          </button>
          <button type="button" className={`desk-tab ${tab === 'upcoming' ? 'active' : ''}`} onClick={() => setTab('upcoming')}>
            Upcoming ({tasks.filter((t) => t.dueStatus === 'upcoming').length})
          </button>
          <button type="button" className={`desk-tab ${tab === 'completed' ? 'active' : ''}`} onClick={() => setTab('completed')}>
            Completed
          </button>
        </div>
      </div>

      {/* Tasks SmartTable */}
      <div className="desk-table-card">
        <SmartTable title="Follow-up Tasks" defaultPageSize={12} exportFilename="followup-tasks">
          <table className="desk-table">
            <thead>
              <tr>
                <th>Task Type &amp; Notes</th>
                <th>Client &amp; Contact</th>
                <th>Priority</th>
                <th>Due Schedule</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--adm-text-muted, #64748b)' }}>
                    <Calendar size={34} color="#94a3b8" style={{ margin: '0 auto 10px' }} />
                    <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--adm-text-primary, #0f172a)' }}>No Follow-up Tasks Found</div>
                    <div style={{ fontSize: '0.84rem', marginTop: 4 }}>
                      No scheduled follow-up tasks match the selected cadence filter.
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((t) => {
                  const cleanPhone = String(t.phone || '').replace(/\D/g, '').slice(-10);
                  const isCompleted = t.status === 'completed';
                  return (
                    <tr key={t.id}>
                      {/* 1. Task Type & Notes */}
                      <td style={{ whiteSpace: 'normal', maxWidth: 320 }}>
                        <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--adm-text-primary, #0f172a)' }}>
                          {t.type || 'Client Follow-up'}
                        </div>
                        {t.notes && (
                          <div style={{ fontSize: '0.80rem', color: 'var(--adm-text-body, #475569)', marginTop: 3, lineHeight: 1.35 }}>
                            {t.notes}
                          </div>
                        )}
                      </td>

                      {/* 2. Client & Contact */}
                      <td>
                        <div style={{ fontWeight: 800, fontSize: '0.90rem', color: 'var(--adm-text-primary, #0f172a)' }}>
                          {t.company || 'Client Workspace'}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                          {t.contact || 'Account Contact'}
                          {t.phone ? (
                            <>
                              {' • '}
                              <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#059669' }}>
                                +91 {cleanPhone || t.phone}
                              </span>
                            </>
                          ) : null}
                        </div>
                      </td>

                      {/* 3. Priority */}
                      <td>
                        <span
                          className={`desk-pill ${t.priority === 'Urgent' ? 'pill-rose' : 'pill-amber'}`}
                          style={{ fontWeight: 800 }}
                        >
                          {t.priority || 'High'}
                        </span>
                      </td>

                      {/* 4. Due Schedule */}
                      <td>
                        <span style={{ fontWeight: 700, fontSize: '0.86rem', color: '#4f46e5' }}>
                          {t.dueTime || 'Scheduled'}
                        </span>
                      </td>

                      {/* 5. Status */}
                      <td>
                        <span
                          className={`desk-pill ${isCompleted ? 'pill-emerald' : 'pill-amber'}`}
                          style={{ fontWeight: 800 }}
                        >
                          {isCompleted ? 'Completed' : 'Pending'}
                        </span>
                      </td>

                      {/* 6. Actions */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <a
                            href={`tel:${cleanPhone || t.phone}`}
                            className="desk-action-btn"
                            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 10px', fontSize: '0.78rem' }}
                          >
                            <Phone size={13} /> Call
                          </a>
                          <a
                            href={`https://wa.me/91${cleanPhone || t.phone}?text=Hello%20${encodeURIComponent(t.contact || '')},%20Ad%20Mafia%20Support%20follow-up%20regarding%20${encodeURIComponent(t.type || 'your account')}.`}
                            target="_blank"
                            rel="noreferrer"
                            className="desk-action-btn"
                            style={{
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '5px 10px',
                              fontSize: '0.78rem',
                              background: 'var(--adm-soft-emerald-bg, #ecfdf5)',
                              color: 'var(--adm-soft-emerald-text, #065f46)',
                              borderColor: 'var(--adm-soft-emerald-border, #a7f3d0)',
                            }}
                          >
                            <MessageSquare size={13} color="#059669" /> WhatsApp
                          </a>
                          {!isCompleted && (
                            <button
                              type="button"
                              className="sales-btn-primary"
                              style={{ padding: '5px 12px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              onClick={() => handleCompleteTask(t.id)}
                            >
                              <Check size={13} /> Mark Complete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </SmartTable>
      </div>
    </div>
  );
}

/* ==========================================================================
   DESK 08: CUSTOMER GROUPS & CATEGORY-BASED LEAD DISTRIBUTION
   ========================================================================== */
export { default as CustomerGroupsDesk } from './CustomerGroupsDesk';
export { default as MasterTransactionLogsDesk } from './MasterTransactionLogsDesk';

/* ==========================================================================
   APPROVED MEMBERS DESK: Customers who completed Payment & Profile KYC
   ========================================================================== */
export function ApprovedMembersDesk({ customers = [], setCustomers, navigateToDesk, onRefresh }) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [balanceFilter, setBalanceFilter] = useState('all'); // 'all' | 'healthy' | 'low' | 'zero'
  const [selectedMember, setSelectedMember] = useState(null);
  const [remarkCust, setRemarkCust] = useState(null);
  const [isRefreshingMembers, setIsRefreshingMembers] = useState(false);

  const handleApprovedRemarkUpdated = (updatedCust) => {
    if (!updatedCust) return;
    if (setCustomers) {
      setCustomers((prev) =>
        prev.map((item) =>
          item.id === updatedCust.id || item.phone === updatedCust.phone ? { ...item, ...updatedCust } : item
        )
      );
    }
    setRemarkCust((prev) =>
      prev && (prev.id === updatedCust.id || prev.phone === updatedCust.phone)
        ? { ...prev, ...updatedCust }
        : prev
    );
    if (selectedMember && (selectedMember.id === updatedCust.id || selectedMember.phone === updatedCust.phone)) {
      setSelectedMember((prev) => ({ ...prev, ...updatedCust }));
    }
  };

  const handleRefreshMembers = async () => {
    setIsRefreshingMembers(true);
    try {
      const fresh = await crmApi.syncStateFromPostgres();
      if (fresh && Array.isArray(fresh.customers) && typeof setCustomers === 'function') {
        setCustomers(fresh.customers);
      }
      if (typeof onRefresh === 'function') {
        await onRefresh();
      }
    } catch (_) {
    } finally {
      setIsRefreshingMembers(false);
    }
  };

  // Criteria: Member who has completed both Gate 1 Payment and Gate 2 Profile Submission
  const isApproved = (c) => {
    const isPaymentDone =
      c.paymentStatus === 'paid' ||
      c.payment_status === 'paid' ||
      Number(c.amountPaid || 0) > 0 ||
      Number(c.balance || c.walletBalance || 0) > 0;
    const isProfileDone =
      c.profileStatus === 'complete' ||
      c.profile_status === 'complete' ||
      Number(c.kycPercent || c.kyc_percent || 0) >= 100;
    return (isPaymentDone && isProfileDone) || c.verified === true;
  };

  const approvedList = customers.filter(isApproved);

  // Extract unique categories
  const categories = Array.from(
    new Set(approvedList.map((c) => c.category).filter(Boolean))
  );

  // Filtered members based on search, category and balance filters
  const filtered = approvedList.filter((c) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      (c.companyName || c.name || '').toLowerCase().includes(q) ||
      (c.contactPerson || c.contact || '').toLowerCase().includes(q) ||
      (c.phone || '').includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.city || '').toLowerCase().includes(q) ||
      (c.category || '').toLowerCase().includes(q);

    if (!matchSearch) return false;

    if (categoryFilter !== 'all' && (c.category || 'Other') !== categoryFilter) {
      return false;
    }

    const bal = Number(c.balance || c.walletBalance || 0);
    const runway = Number(c.runwayDays ?? Math.floor(bal / 300));
    if (balanceFilter === 'healthy') return runway > 3;
    if (balanceFilter === 'low') return runway > 0 && runway <= 3;
    if (balanceFilter === 'zero') return runway === 0 || bal === 0;

    return true;
  });

  // KPI Calculations
  const totalApproved = approvedList.length;
  const totalReserves = approvedList.reduce(
    (sum, c) => sum + Number(c.balance || c.walletBalance || 0),
    0
  );
  const totalDailyBurn = totalApproved * 300;
  const avgRunwayDays = totalApproved > 0 ? Math.round(totalReserves / (totalApproved * 300)) : 0;
  const healthyCount = approvedList.filter((c) => (c.runwayDays || Math.floor((c.balance || 0) / 300)) > 3).length;
  const lowCount = approvedList.filter((c) => {
    const r = c.runwayDays || Math.floor((c.balance || 0) / 300);
    return r > 0 && r <= 3;
  }).length;
  const zeroCount = approvedList.filter((c) => (c.balance || 0) <= 0).length;

  return (
    <div className="desk-page-container appr-desk-container">
      {/* Desk Header */}
      <div className="desk-header">
        <div>
          <div className="desk-breadcrumb">SUB ADMIN OPERATIONS / CLIENT COMPLIANCE &amp; ACCOUNTS</div>
          <h1 className="desk-title" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span>Approved Client Members</span>
            <span className="appr-badge-verified">
              <span className="sales-pulse-dot" style={{ width: 7, height: 7 }} /> Gate 1 (Payment) &amp; Gate 2 (Profile) Complete
            </span>
          </h1>
          <p className="desk-subtitle">
            Authoritative registry of verified client members who have completed full business profile KYC and active wallet payment settlements. Monitor live wallet balances and campaign runway pacing in real time.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="sales-btn-secondary"
            onClick={handleRefreshMembers}
            disabled={isRefreshingMembers}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem' }}
          >
            <RefreshCw size={14} className={isRefreshingMembers ? 'spin' : ''} />{' '}
            {isRefreshingMembers ? 'Syncing...' : 'Refresh Members'}
          </button>
          {navigateToDesk && (
            <button
              type="button"
              className="sales-btn-primary"
              onClick={() => navigateToDesk('groups', '#groups')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem' }}
            >
              <FolderTree size={14} /> Distribute Leads to Members →
            </button>
          )}
        </div>
      </div>

      {/* KPI Ribbon */}
      <div className="appr-kpi-grid">
        <div className="appr-kpi-card">
          <div className="appr-kpi-header">
            <span className="appr-kpi-label">TOTAL APPROVED MEMBERS</span>
            <div className="appr-kpi-icon-wrap emerald">
              <UserCheck size={18} />
            </div>
          </div>
          <div className="appr-kpi-val text-emerald">{totalApproved}</div>
          <div className="appr-kpi-sub">
            <span className="text-emerald" style={{ fontWeight: 700 }}>100% KYC &amp; Payment Passed</span>
          </div>
        </div>

        <div className="appr-kpi-card">
          <div className="appr-kpi-header">
            <span className="appr-kpi-label">COLLECTIVE LIVE RESERVES</span>
            <div className="appr-kpi-icon-wrap indigo">
              <Wallet size={18} />
            </div>
          </div>
          <div className="appr-kpi-val text-indigo">{formatINR(totalReserves)}</div>
          <div className="appr-kpi-sub">
            <span className="text-indigo" style={{ fontWeight: 700 }}>Live Real-Time Wallet Balance</span>
          </div>
        </div>

        <div className="appr-kpi-card">
          <div className="appr-kpi-header">
            <span className="appr-kpi-label">DAILY AD SPEND PACING</span>
            <div className="appr-kpi-icon-wrap cyan">
              <Clock size={18} />
            </div>
          </div>
          <div className="appr-kpi-val text-cyan">{formatINR(totalDailyBurn)}/day</div>
          <div className="appr-kpi-sub">
            <span>₹300/day pacing across all active accounts</span>
          </div>
        </div>

        <div className="appr-kpi-card">
          <div className="appr-kpi-header">
            <span className="appr-kpi-label">AVERAGE RUNWAY HEALTH</span>
            <div className="appr-kpi-icon-wrap emerald">
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div className="appr-kpi-val text-emerald">{avgRunwayDays} Days</div>
          <div className="appr-kpi-sub">
            <span>{healthyCount} Healthy • {lowCount} Low Alert • {zeroCount} Depleted</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="appr-filter-bar">
        {/* Search Input */}
        <div className="appr-search-wrap">
          <Search size={16} className="appr-search-icon" />
          <input
            type="text"
            placeholder="Search by company, contact person, phone, city..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="appr-search-input"
          />
          {search && (
            <button
              type="button"
              className="appr-search-clear"
              onClick={() => setSearch('')}
              title="Clear search"
            >
              ✕
            </button>
          )}
        </div>

        {/* Filters Group */}
        <div className="appr-filters-group">
          {/* Category Dropdown */}
          <div className="appr-select-wrap">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="appr-select-input"
            >
              <option value="all">All Categories ({categories.length})</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Runway Filter Tabs */}
          <div className="appr-tabs-wrap">
            <button
              type="button"
              className={`appr-tab-btn ${balanceFilter === 'all' ? 'active' : ''}`}
              onClick={() => setBalanceFilter('all')}
            >
              All <span className="appr-tab-count">{totalApproved}</span>
            </button>
            <button
              type="button"
              className={`appr-tab-btn tab-healthy ${balanceFilter === 'healthy' ? 'active' : ''}`}
              onClick={() => setBalanceFilter('healthy')}
            >
              Healthy <span className="appr-tab-count">{healthyCount}</span>
            </button>
            <button
              type="button"
              className={`appr-tab-btn tab-low ${balanceFilter === 'low' ? 'active' : ''}`}
              onClick={() => setBalanceFilter('low')}
            >
              Low Alert <span className="appr-tab-count">{lowCount}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Approved Members List Table */}
      <div className="appr-table-card">
        <SmartTable title="Approved Client Members" exportFilename="sales-approved-members" defaultPageSize={10}>
          <table className="desk-table">
            <thead>
              <tr>
                <th style={{ width: '30%' }}>Approved Client &amp; Entity</th>
                <th style={{ width: '24%' }}>Verification &amp; Compliance</th>
                <th style={{ width: '26%' }}>Live Wallet Balance &amp; Burn Pacing</th>
                <th style={{ width: '20%', textAlign: 'right' }}>Direct Operations Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--adm-text-muted, #64748b)' }}>
                    <UserCheck size={36} color="#cbd5e1" style={{ marginBottom: 12 }} />
                    <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--adm-text-secondary, #1e293b)' }}>No Approved Members Found</div>
                    <div style={{ fontSize: '0.84rem', marginTop: 4 }}>
                      Approved members require both Gate 1 Payment and Gate 2 Profile KYC completion.
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((m) => {
                  const bal = Number(m.balance || m.walletBalance || 0);
                  const pacing = Number(m.dailyPacing || m.dailyAdSpend || 300);
                  const runway = Number(m.runwayDays ?? Math.floor(bal / Math.max(pacing, 1)));
                  const isHealthy = runway > 3;
                  const isLowBalance = bal < pacing || bal <= 0 || runway <= 1;
                  const cleanPhone = (m.phone || '').trim();

                  const proper = resolveCustomerIdentity(m, customers);
                  return (
                    <tr key={m.id || m.phone}>
                      {/* 1. Client & Entity Details */}
                      <td>
                        <div className="appr-client-cell">
                          <div className="appr-client-avatar">
                            {proper.initials}
                          </div>
                          <div className="appr-client-info">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3, flexWrap: 'wrap' }}>
                              {proper.username && (
                                <span style={{ fontWeight: 800, color: '#4f46e5', background: 'var(--adm-soft-indigo-bg, #eef2ff)', padding: '2px 8px', borderRadius: 6, fontSize: '0.80rem' }}>
                                  @{proper.username}
                                </span>
                              )}
                              <span className="desk-pill" style={{ background: 'var(--adm-soft-emerald-bg, #ecfdf5)', color: 'var(--adm-soft-emerald-text, #065f46)', border: '1px solid var(--adm-soft-emerald-border, #a7f3d0)', fontSize: '0.66rem', fontWeight: 800, padding: '1px 6px' }}>
                                ✓ Approved Member
                              </span>
                            </div>
                            <div className="appr-client-name-row">
                              <span className="appr-client-name" style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                                {proper.displayName}
                              </span>
                              {isLowBalance && (
                                <span className="desk-pill pill-rose appr-low-pill">
                                  ⚠️ Low Balance
                                </span>
                              )}
                            </div>
                            <div className="appr-client-lead">
                              👤 <b>{m.contactPerson || m.contact || 'Authorized Lead'}</b> • +91{' '}
                              <span className="appr-phone">{cleanPhone}</span>
                            </div>
                            <div className="appr-client-meta">
                              ✉️ {m.email || 'Registered via Web Portal'} • 📍 {m.city || 'India'}
                            </div>
                            <SalesRemarkInlineBadge customer={m} onOpen={setRemarkCust} />
                          </div>
                        </div>
                      </td>

                      {/* 2. Verification Badges */}
                      <td>
                        <div className="appr-compliance-stack">
                          <div className="appr-badge-row">
                            <span className="desk-pill pill-emerald">
                              <CheckCircle2 size={12} /> Gate 1: Paid (₹{Number(m.amountPaid || bal).toLocaleString('en-IN')})
                            </span>
                            <span className="desk-pill pill-indigo">
                              <ShieldCheck size={12} /> Gate 2: 100% KYC Complete
                            </span>
                          </div>
                          <div className="appr-category-line">
                            Category: <b>{m.category || 'Ad Mafia Lead Generation'}</b>
                          </div>
                          <div className="appr-timestamp">
                            Approved: {formatIndianDateTime(m.completedAt || m.registeredAt, m.completedAt || m.registeredAtRaw || m.registered_at)}
                          </div>
                        </div>
                      </td>

                      {/* 3. Live Wallet Balance */}
                      <td>
                        <div className={`appr-wallet-card ${isLowBalance ? 'is-low' : 'is-healthy'}`}>
                          <div className="appr-wallet-header">
                            <span className="appr-wallet-tag">Live Ad Balance</span>
                            <span className={`appr-status-badge ${!isLowBalance ? 'badge-live' : 'badge-low'}`}>
                              <span className="sales-pulse-dot" style={{ width: 6, height: 6, background: !isLowBalance ? '#059669' : '#e11d48' }} />
                              {!isLowBalance ? 'LIVE' : 'LOW BALANCE'}
                            </span>
                          </div>

                          <div className={`appr-wallet-amount ${!isLowBalance ? 'text-emerald' : 'text-rose'}`}>
                            {formatINR(bal)}
                          </div>

                          <div className="appr-wallet-footer">
                            <span className="appr-daily-rate">
                              Daily: <b>₹{pacing}/day</b>
                            </span>
                            <span className={`desk-pill ${isHealthy ? 'pill-emerald' : !isLowBalance ? 'pill-amber' : 'pill-rose'}`}>
                              {runway} Days Runway
                            </span>
                          </div>
                          {isLowBalance && (
                            <div className="appr-wallet-alert">
                              <AlertTriangle size={11} /> ⚠️ Low Balance - Replenish Soon
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 4. Operations Actions (Top-Up Removed) */}
                      <td className="appr-actions-cell">
                        <div className="appr-actions-wrap">
                          <a
                            href={buildCustomerLeadHref(m, 'add', 'approved')}
                            onClick={(e) => navigateToCustomerLeadPage(m, 'add', 'approved', e)}
                            className="appr-action-btn"
                            style={{
                              background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                              color: '#ffffff',
                              borderColor: '#059669',
                              fontWeight: 800,
                              textDecoration: 'none',
                            }}
                            title="Add lead directly to this approved member"
                          >
                            <Plus size={13} strokeWidth={2.5} />
                            <span>Add Lead</span>
                          </a>
                          <a
                            href={buildCustomerLeadHref(m, 'history', 'approved')}
                            onClick={(e) => navigateToCustomerLeadPage(m, 'history', 'approved', e)}
                            className="appr-action-btn appr-action-profile"
                            style={{ textDecoration: 'none' }}
                            title="View all leads assigned till yet to this member"
                          >
                            <Layers size={13} />
                            <span>Assigned Leads</span>
                          </a>
                          <a
                            href={`tel:${cleanPhone}`}
                            className="appr-action-btn appr-action-call"
                            title="Direct phone call"
                          >
                            <Phone size={13} />
                            <span>Call</span>
                          </a>
                          <a
                            href={`https://wa.me/91${cleanPhone}?text=Hello%20${encodeURIComponent(m.contactPerson || m.name)},%20this%20is%20Ad%20Mafia%20Marketing%20Operations.%20Your%20active%20campaign%20wallet%20balance%20is%20%E2%82%B9${bal.toLocaleString('en-IN')}%20(${runway}%20days%20runway%20remaining).`}
                            target="_blank"
                            rel="noreferrer"
                            className="appr-action-btn appr-action-wa"
                            title="Open WhatsApp chat"
                          >
                            <MessageSquare size={13} />
                            <span>WhatsApp</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => setRemarkCust(m)}
                            className="appr-action-btn appr-action-profile"
                            title="Add follow-up remark or call reminder"
                          >
                            <FileText size={13} />
                            <span>
                              Remark{getCustomerFollowUpState(m).count > 0 ? ` (${getCustomerFollowUpState(m).count})` : ''}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedMember(m)}
                            className="appr-action-btn appr-action-profile"
                            title="View verified business profile"
                          >
                            <Eye size={13} />
                            <span>Profile</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </SmartTable>
      </div>

      {/* MODAL: Full Business Profile Viewer */}
      {selectedMember && (
        <div className="sales-modal-overlay" onClick={() => setSelectedMember(null)}>
          <div className="sales-modal-card" style={{ maxWidth: 620, maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div className="desk-modal-header" style={{ marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
              <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                {(() => {
                  const selProper = resolveCustomerIdentity(selectedMember, customers);
                  return (
                    <div>
                      <div className="desk-modal-tag" style={{ color: '#059669', marginBottom: 4 }}>
                        ✓ 100% KYC &amp; PAYMENT VERIFIED MEMBER
                      </div>
                      {selProper.username && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <span style={{ fontWeight: 800, color: '#4f46e5', background: 'var(--adm-soft-indigo-bg, #eef2ff)', padding: '2px 8px', borderRadius: 6, fontSize: '0.80rem' }}>
                            @{selProper.username}
                          </span>
                        </div>
                      )}
                      <h3 className="desk-modal-title" style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                        {selProper.displayName}
                      </h3>
                    </div>
                  );
                })()}
              </div>
              <button type="button" className="desk-close-btn" onClick={() => setSelectedMember(null)}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 14, marginBottom: 22 }}>
              <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: '14px 16px', borderRadius: 12, border: '1px solid var(--adm-border, #e2e8f0)' }}>
                <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', textTransform: 'uppercase', fontWeight: 800 }}>Authorized Contact</div>
                <div style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--adm-text-primary, #0f172a)', marginTop: 3 }}>{resolveCustomerIdentity(selectedMember, customers).contactPerson}</div>
                <div style={{ fontSize: '0.80rem', color: 'var(--adm-text-body, #475569)', marginTop: 2 }}>+91 {selectedMember.phone}</div>
              </div>

              <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: '14px 16px', borderRadius: 12, border: '1px solid var(--adm-border, #e2e8f0)' }}>
                <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', textTransform: 'uppercase', fontWeight: 800 }}>Business Category</div>
                <div style={{ fontWeight: 800, fontSize: '0.94rem', color: '#4f46e5', marginTop: 3 }}>{selectedMember.category || 'Ad Mafia Lead Gen'}</div>
                <div style={{ fontSize: '0.80rem', color: 'var(--adm-text-body, #475569)', marginTop: 2 }}>{selectedMember.industry || 'Digital Lead Acquisition'}</div>
              </div>

              <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: '14px 16px', borderRadius: 12, border: '1px solid var(--adm-border, #e2e8f0)' }}>
                <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', textTransform: 'uppercase', fontWeight: 800 }}>Live Wallet Reserves</div>
                <div style={{ fontWeight: 900, fontSize: '1.25rem', color: '#059669', marginTop: 3 }}>{formatINR(selectedMember.balance || selectedMember.walletBalance || 0)}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-body, #475569)', marginTop: 2 }}>Burn: ₹300/day • {selectedMember.runwayDays || Math.floor((selectedMember.balance || 0) / 300)} Days Left</div>
              </div>

              <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', padding: '14px 16px', borderRadius: 12, border: '1px solid var(--adm-border, #e2e8f0)' }}>
                <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', textTransform: 'uppercase', fontWeight: 800 }}>Target Geography</div>
                <div style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--adm-text-primary, #0f172a)', marginTop: 3 }}>{selectedMember.city || 'India'}</div>
                <div style={{ fontSize: '0.80rem', color: 'var(--adm-text-body, #475569)', marginTop: 2 }}>{selectedMember.state ? `${selectedMember.state}, ` : ''}India</div>
              </div>

              <div style={{ gridColumn: '1 / -1', background: 'var(--adm-bg-subtle, #f8fafc)', padding: '14px 16px', borderRadius: 12, border: '1px solid var(--adm-border, #e2e8f0)' }}>
                <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', textTransform: 'uppercase', fontWeight: 800 }}>Registered Work Email &amp; Web Domain</div>
                <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--adm-text-primary, #0f172a)', marginTop: 3, wordBreak: 'break-all' }}>✉️ {selectedMember.email || 'Registered via Web Portal'}</div>
                {selectedMember.website && (
                  <div style={{ fontSize: '0.82rem', color: '#4f46e5', marginTop: 4, wordBreak: 'break-all' }}>
                    🌐 <a href={selectedMember.website.startsWith('http') ? selectedMember.website : `https://${selectedMember.website}`} target="_blank" rel="noreferrer" style={{ color: '#4f46e5', textDecoration: 'none', fontWeight: 600 }}>{selectedMember.website} ↗</a>
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', paddingTop: 14, borderTop: '1px solid var(--adm-border, #e2e8f0)' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted, #64748b)' }}>
                Approved Member since: {formatIndianDateTime(selectedMember.completedAt || selectedMember.registeredAt)}
              </span>
              <button
                type="button"
                className="sales-btn-primary"
                onClick={() => setSelectedMember(null)}
                style={{ padding: '8px 18px', borderRadius: 10, fontSize: '0.84rem' }}
              >
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}

      <SalesCustomerRemarkModal
        customer={remarkCust}
        onClose={() => setRemarkCust(null)}
        onCustomerUpdated={handleApprovedRemarkUpdated}
      />
    </div>
  );
}

/* ==========================================================================
   DESK 11: ALL FAILED TRANSACTIONS (Recovery & Reconnection Desk)
   ========================================================================== */
export function FailedTransactionsDesk({ customers = [], setCustomers, allTransactions = [], onRefresh }) {
  const [filter, setFilter] = useState('all'); // 'all' | 'high' | 'upi' | 'card' | 'deleted'
  const [search, setSearch] = useState('');
  const [failedList, setFailedList] = useState(() => {
    try {
      const raw = localStorage.getItem('growthline_failed_transactions');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) { }
    return [];
  });
  const [loading, setLoading] = useState(true);
  const [selectedFailTx, setSelectedFailTx] = useState(null);
  const [topupCust, setTopupCust] = useState(null);
  const [remarkCust, setRemarkCust] = useState(null);
  const [sendingLinkId, setSendingLinkId] = useState(null);

  const handleFailedRemarkUpdated = (updatedCust) => {
    if (!updatedCust) return;
    if (setCustomers) {
      setCustomers((prev) =>
        prev.map((item) =>
          item.id === updatedCust.id || item.phone === updatedCust.phone ? { ...item, ...updatedCust } : item
        )
      );
    }
    setRemarkCust((prev) =>
      prev && (prev.id === updatedCust.id || prev.phone === updatedCust.phone)
        ? { ...prev, ...updatedCust }
        : prev
    );
  };

  // Deleted history archive state (dynamically fetched from PostgreSQL & synced)
  const [deletedHistoryList, setDeletedHistoryList] = useState(() => {
    try {
      const raw = localStorage.getItem('growthline_deleted_failed_transactions');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) { }
    return [];
  });

  const loadFailedTransactions = React.useCallback(async (showToast = false) => {
    setLoading(true);
    try {
      const res = await crmApi.getFailedTransactions();
      if (res && res.ok && Array.isArray(res.failedTransactions)) {
        setFailedList(res.failedTransactions);
        try {
          localStorage.setItem('growthline_failed_transactions', JSON.stringify(res.failedTransactions));
        } catch (e) { }
        setLoading(false);
        if (showToast) {
          Swal.fire({
            icon: 'success',
            title: 'Failed Transactions Synced',
            text: `Successfully synced ${res.failedTransactions.length} records from database.`,
            timer: 1600,
            showConfirmButton: false,
          });
        }
        return;
      }
    } catch (e) {
      console.warn('[Failed transactions API fallback]', e);
    }

    try {
      const raw = localStorage.getItem('growthline_failed_transactions');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setFailedList(parsed);
        }
      }
    } catch (e) { }
    setLoading(false);
  }, []);

  const loadDeletedHistory = React.useCallback(async () => {
    try {
      const res = await crmApi.getFailedTransactionsHistory();
      if (res && res.ok && Array.isArray(res.history)) {
        setDeletedHistoryList(res.history);
        try {
          localStorage.setItem('growthline_deleted_failed_transactions', JSON.stringify(res.history));
        } catch (e) { }
        return;
      }
    } catch (e) {
      console.warn('[Load deleted history fallback]', e);
    }

    try {
      const raw = localStorage.getItem('growthline_deleted_failed_transactions');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setDeletedHistoryList(parsed);
        }
      }
    } catch (e) { }
  }, []);

  useEffect(() => {
    loadFailedTransactions();
    loadDeletedHistory();

    const handleSync = (e) => {
      const fresh = e?.detail;
      if (fresh) {
        if (Array.isArray(fresh.failedTransactions)) {
          setFailedList(fresh.failedTransactions);
        }
        if (Array.isArray(fresh.deletedFailedTransactions)) {
          setDeletedHistoryList(fresh.deletedFailedTransactions);
        }
      }
    };

    const handleFailedTxChange = () => {
      loadFailedTransactions();
      loadDeletedHistory();
    };

    window.addEventListener('growthline_postgres_synced', handleSync);
    window.addEventListener('growthline_failed_tx_updated', handleFailedTxChange);

    return () => {
      window.removeEventListener('growthline_postgres_synced', handleSync);
      window.removeEventListener('growthline_failed_tx_updated', handleFailedTxChange);
    };
  }, [loadFailedTransactions, loadDeletedHistory]);

  const filtered = failedList.filter((item) => {
    const q = search.toLowerCase().trim();
    const matchSearch =
      !q ||
      (item.customerName || '').toLowerCase().includes(q) ||
      (item.contactPerson || '').toLowerCase().includes(q) ||
      (item.phone || '').includes(q) ||
      (item.email || '').toLowerCase().includes(q) ||
      (item.city || '').toLowerCase().includes(q) ||
      (item.ref || '').toLowerCase().includes(q) ||
      (item.desc || '').toLowerCase().includes(q) ||
      (item.failureReason || '').toLowerCase().includes(q);

    if (!matchSearch) return false;
    const isUnpaidReg = Boolean(item.isRegistrationDrop || String(item.ref || '').startsWith('FAIL-REG-'));
    if (filter === 'gateway') return !isUnpaidReg;
    if (filter === 'unpaid') return isUnpaidReg;
    if (filter === 'high') return (Number(item.amount) || 0) >= 2000;
    if (filter === 'upi') return (item.method || '').toLowerCase().includes('upi') || (item.desc || '').toLowerCase().includes('upi');
    if (filter === 'card') return (item.method || '').toLowerCase().includes('card') || (item.method || '').toLowerCase().includes('gateway');
    return true;
  });

  const filteredHistory = deletedHistoryList.filter((item) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      (item.customerName || '').toLowerCase().includes(q) ||
      (item.companyName || '').toLowerCase().includes(q) ||
      (item.contactPerson || '').toLowerCase().includes(q) ||
      (item.phone || '').includes(q) ||
      (item.email || '').toLowerCase().includes(q) ||
      (item.city || '').toLowerCase().includes(q) ||
      (item.ref || '').toLowerCase().includes(q) ||
      (item.desc || '').toLowerCase().includes(q) ||
      (item.failureReason || '').toLowerCase().includes(q)
    );
  });

  const gatewayDropsCount = failedList.filter(
    (item) => !(item.isRegistrationDrop || String(item.ref || '').startsWith('FAIL-REG-'))
  ).length;
  const unpaidSignupsCount = failedList.length - gatewayDropsCount;
  const totalAtRisk = failedList.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const avgFailedAmount = failedList.length ? Math.round(totalAtRisk / failedList.length) : 0;
  const totalDeletedAmount = deletedHistoryList.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const handleSendDirectPaymentLink = async (tx, contactTitle) => {
    const cleanPhone = String(tx.phone || '').replace(/\D/g, '').slice(-10);
    const amountNum = Math.max(300, Math.round(Number(tx.amount || 300)));
    const rowKey = tx.id || tx.ref;
    setSendingLinkId(rowKey);
    try {
      const linkRes = await crmApi.createRazorpayPaymentLink({
        customerId: tx.customerId,
        phone: cleanPhone || tx.phone,
        username: tx.username,
        amount: amountNum,
      });
      const payUrl = linkRes?.paymentUrl || linkRes?.short_url;
      if (!payUrl) {
        throw new Error(linkRes?.error || 'Could not generate Razorpay payment link.');
      }
      try {
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(payUrl);
        }
      } catch {}

      const msg = `Hello ${contactTitle || 'Partner'}, here is your direct Ad Mafia Growth Wallet instant UPI / Card payment link for ₹${amountNum.toLocaleString('en-IN')}: ${payUrl} — Tap to pay directly via Google Pay, PhonePe, Paytm, or Card and your wallet will credit automatically.`;
      const waUrl = cleanPhone ? `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(msg)}` : null;

      await Swal.fire({
        icon: 'success',
        title: 'Direct UPI Payment Link Ready!',
        html: `
          <div style="text-align:left;font-size:0.88rem;line-height:1.6;">
            <div>Amount: <strong>₹${amountNum.toLocaleString('en-IN')}</strong></div>
            <div style="margin:8px 0;padding:8px 10px;background:#f1f5f9;border-radius:8px;word-break:break-all;font-family:monospace;color:#0f172a;">${payUrl}</div>
            <div style="font-size:0.78rem;color:#059669;">✓ Link copied to clipboard. Works 100% natively on mobile GPay / PhonePe / Paytm.</div>
          </div>
        `,
        showCancelButton: Boolean(waUrl),
        confirmButtonText: waUrl ? '📲 Send on WhatsApp Now' : 'Done',
        cancelButtonText: 'Close',
        confirmButtonColor: '#25D366',
      }).then((r) => {
        if (r.isConfirmed && waUrl) {
          window.open(waUrl, '_blank', 'noopener,noreferrer');
        }
      });
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Could Not Create Payment Link',
        text: err.message || 'Please check Razorpay configuration and retry.',
        confirmButtonColor: '#dc2626',
      });
    } finally {
      setSendingLinkId(null);
    }
  };

  const handleOpenRecoveryTopup = (tx, fallbackCompany, fallbackContact, fallbackPhone) => {
    const cleanPhone = String(fallbackPhone || tx?.phone || '').replace(/\D/g, '').slice(-10);
    const matchedCust =
      customers.find(
        (c) =>
          (tx?.customerId && String(c.id) === String(tx.customerId)) ||
          (cleanPhone && String(c.phone || '').replace(/\D/g, '').slice(-10) === cleanPhone)
      ) || null;

    const resolvedCompany =
      fallbackCompany ||
      tx?.companyName ||
      tx?.customerName ||
      matchedCust?.companyName ||
      matchedCust?.name ||
      'Client Account';
    const resolvedContact =
      fallbackContact ||
      tx?.contactPerson ||
      matchedCust?.contactPerson ||
      matchedCust?.contact ||
      resolvedCompany;
    const attemptedAmt = Math.max(300, Math.round(Number(tx?.amount || 1500)));
    const refStr = tx?.ref || tx?.id || '';

    setTopupCust({
      ...(matchedCust || {}),
      id: matchedCust?.id || tx?.customerId || cleanPhone,
      phone: cleanPhone || matchedCust?.phone || tx?.phone || '',
      companyName: resolvedCompany,
      name: resolvedCompany,
      contactPerson: resolvedContact,
      balance: matchedCust?.balance ?? matchedCust?.walletBalance ?? 0,
      dailyPacing: matchedCust?.dailyPacing || matchedCust?.dailyAdSpend || 300,
      recoveryTx: tx,
      recoveryAmount: attemptedAmt,
      recoveryNotes: `Recovered failed payment${refStr ? ` (${refStr})` : ''} of ₹${attemptedAmt}`,
    });
  };

  const handleDeleteFailedTx = async (tx) => {
    const confirmResult = await Swal.fire({
      title: 'Remove Failed Transaction?',
      html: `
        <div style="text-align: left; font-size: 0.90rem; line-height: 1.7; color: #334155;">
          <div style="margin-bottom: 6px;">Client / Business: <strong style="color: #0f172a;">${tx.companyName || tx.customerName || 'Customer'}</strong></div>
          <div style="margin-bottom: 6px;">Failed Amount: <strong style="color: #dc2626; font-size: 1.05rem;">₹${Number(tx.amount || 0).toLocaleString('en-IN')}</strong></div>
          <div style="margin-bottom: 6px;">Transaction Ref: <code style="font-family: monospace; background: #f1f5f9; padding: 2px 6px; border-radius: 4px; color: #475569;">${tx.ref || tx.id}</code></div>
          <div style="margin-top: 10px; padding: 10px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; color: #15803d; font-size: 0.82rem;">
            ℹ️ This record will be archived into the <strong>Deleted History</strong> tab and can be reviewed or restored anytime.
          </div>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Delete Record',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true,
    });

    if (!confirmResult.isConfirmed) return;

    const targetId = tx.id || tx.ref;
    try {
      await crmApi.deleteFailedTransaction(targetId, tx);
    } catch (e) {
      console.warn('[Delete failed tx non-fatal]', e);
    }

    const nowStr = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    const archivedItem = {
      ...tx,
      originalId: tx.id || tx.ref,
      id: `del_${tx.id || tx.ref}_${Date.now()}`,
      deletedAt: nowStr,
      deletedBy: 'Sales Admin',
      status: 'Deleted Record',
    };

    setDeletedHistoryList((prev) => {
      const updated = [archivedItem, ...prev.filter(item => item.ref !== tx.ref && item.id !== tx.id)];
      try {
        localStorage.setItem('growthline_deleted_failed_transactions', JSON.stringify(updated));
      } catch (err) { }
      return updated;
    });

    try {
      const raw = localStorage.getItem('growthline_wallet_transactions');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const updated = parsed.filter(t => t.id !== tx.id && t.reference_utr !== tx.ref && t.ref !== tx.ref);
          localStorage.setItem('growthline_wallet_transactions', JSON.stringify(updated));
        }
      }
    } catch (e) { }

    setFailedList((prev) => {
      const updated = prev.filter((t) => t.id !== tx.id && t.ref !== tx.ref);
      try {
        localStorage.setItem('growthline_failed_transactions', JSON.stringify(updated));
      } catch (e) { }
      return updated;
    });
    if (selectedFailTx && (selectedFailTx.id === tx.id || selectedFailTx.ref === tx.ref)) {
      setSelectedFailTx(null);
    }

    try {
      window.dispatchEvent(new CustomEvent('growthline_failed_tx_updated'));
    } catch (e) { }

    Swal.fire({
      icon: 'success',
      title: 'Archived to Deleted History',
      html: `Transaction moved to <strong>Deleted History</strong> tab.`,
      timer: 1600,
      showConfirmButton: false,
    });
  };

  const handleClearAllFailed = async () => {
    const confirmResult = await Swal.fire({
      title: 'Clear All Failed Records?',
      html: `
        <div style="text-align: left; font-size: 0.90rem; line-height: 1.7; color: #334155;">
          <p>You are about to clear all <strong>${failedList.length} declined transaction records</strong> totalling <strong>${formatINR(totalAtRisk)}</strong>.</p>
          <div style="margin-top: 10px; padding: 10px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; color: #15803d; font-size: 0.82rem;">
            ℹ️ All records will be preserved in the <strong>Deleted History</strong> tab for auditing and restoration.
          </div>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Clear All',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true,
    });

    if (!confirmResult.isConfirmed) return;

    try {
      await crmApi.clearAllFailedTransactions(failedList);
    } catch (e) {
      console.warn('[Clear all failed tx non-fatal]', e);
    }

    const nowStr = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    const archivedBatch = failedList.map((tx) => ({
      ...tx,
      originalId: tx.id || tx.ref,
      id: `del_${tx.id || tx.ref}_${Date.now()}`,
      deletedAt: nowStr,
      deletedBy: 'Sales Admin',
      status: 'Deleted Record',
    }));

    setDeletedHistoryList((prev) => {
      const updated = [...archivedBatch, ...prev];
      try {
        localStorage.setItem('growthline_deleted_failed_transactions', JSON.stringify(updated));
      } catch (err) { }
      return updated;
    });

    try {
      const raw = localStorage.getItem('growthline_wallet_transactions');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const updated = parsed.filter(
            (t) =>
              !String(t.status || '').toLowerCase().includes('fail') &&
              !String(t.type || '').toLowerCase().includes('fail') &&
              !String(t.ref || t.reference_utr || '').startsWith('DISMISS-')
          );
          localStorage.setItem('growthline_wallet_transactions', JSON.stringify(updated));
        }
      }
    } catch (e) { }

    setFailedList([]);
    try {
      localStorage.setItem('growthline_failed_transactions', JSON.stringify([]));
    } catch (e) { }
    setSelectedFailTx(null);

    try {
      window.dispatchEvent(new CustomEvent('growthline_failed_tx_updated'));
    } catch (e) { }

    Swal.fire({
      icon: 'success',
      title: 'Records Moved to History',
      text: 'All failed transaction records have been safely archived in Deleted History.',
      timer: 1600,
      showConfirmButton: false,
    });
  };

  const handleRestoreHistory = async (item) => {
    const confirmResult = await Swal.fire({
      title: 'Restore Failed Transaction?',
      html: `
        <div style="text-align: left; font-size: 0.90rem; line-height: 1.7; color: #334155;">
          <div>Customer: <strong style="color: #0f172a;">${item.companyName || item.customerName}</strong></div>
          <div>Amount: <strong style="color: #dc2626;">₹${Number(item.amount || 0).toLocaleString('en-IN')}</strong></div>
          <div>Ref: <code>${item.ref || item.id}</code></div>
          <div style="margin-top: 10px; padding: 10px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; color: #1e40af; font-size: 0.82rem;">
            This will return the declined transaction back to the active Failed Transactions table.
          </div>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Restore Record',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
    });

    if (!confirmResult.isConfirmed) return;

    try {
      await crmApi.restoreFailedTransaction(item.id || item.ref);
    } catch (e) {
      console.warn('[Restore history non-fatal]', e);
    }

    setDeletedHistoryList((prev) => {
      const updated = prev.filter(t => t.id !== item.id && t.ref !== item.ref);
      try {
        localStorage.setItem('growthline_deleted_failed_transactions', JSON.stringify(updated));
      } catch (err) { }
      return updated;
    });

    const restoredItem = {
      ...item,
      id: item.originalId || item.id,
      status: 'Failed ✕',
      date: item.originalDate || item.date || 'Recently Failed',
    };
    setFailedList((prev) => {
      const updated = [restoredItem, ...prev.filter(t => t.id !== restoredItem.id && t.ref !== restoredItem.ref)];
      try {
        localStorage.setItem('growthline_failed_transactions', JSON.stringify(updated));
      } catch (e) { }
      return updated;
    });

    try {
      window.dispatchEvent(new CustomEvent('growthline_failed_tx_updated'));
    } catch (e) { }

    Swal.fire({
      icon: 'success',
      title: 'Transaction Restored!',
      text: 'The record is now back in your active Failed Transactions ledger.',
      timer: 1600,
      showConfirmButton: false,
    });
  };

  const handlePurgeHistory = async (item) => {
    const confirmResult = await Swal.fire({
      title: 'Permanently Purge Record?',
      html: `
        <div style="text-align: left; font-size: 0.90rem; line-height: 1.7; color: #334155;">
          <div>Customer: <strong style="color: #0f172a;">${item.companyName || item.customerName}</strong></div>
          <div>Amount: <strong style="color: #dc2626;">₹${Number(item.amount || 0).toLocaleString('en-IN')}</strong></div>
          <div>Ref: <code>${item.ref || item.id}</code></div>
          <div style="margin-top: 10px; padding: 10px; background: #fff1f2; border: 1px solid #fecdd3; border-radius: 8px; color: #be123c; font-size: 0.82rem;">
            ⚠️ This will permanently erase this record from history and cannot be recovered.
          </div>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Purge Permanently',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true,
    });

    if (!confirmResult.isConfirmed) return;

    try {
      await crmApi.deleteFailedTransactionHistory(item.id || item.ref);
    } catch (e) {
      console.warn('[Purge history non-fatal]', e);
    }

    setDeletedHistoryList((prev) => {
      const updated = prev.filter(t => t.id !== item.id && t.ref !== item.ref);
      try {
        localStorage.setItem('growthline_deleted_failed_transactions', JSON.stringify(updated));
      } catch (err) { }
      return updated;
    });

    try {
      window.dispatchEvent(new CustomEvent('growthline_failed_tx_updated'));
    } catch (e) { }

    Swal.fire({
      icon: 'success',
      title: 'Permanently Purged',
      text: 'The record has been permanently wiped from history.',
      timer: 1500,
      showConfirmButton: false,
    });
  };

  const handleClearAllHistory = async () => {
    const confirmResult = await Swal.fire({
      title: 'Purge Entire Deleted History?',
      html: `
        <div style="text-align: left; font-size: 0.90rem; line-height: 1.7; color: #334155;">
          <p>You are about to permanently purge all <strong>${deletedHistoryList.length} deleted transaction history records</strong>.</p>
          <div style="margin-top: 10px; padding: 10px; background: #fff1f2; border: 1px solid #fecdd3; border-radius: 8px; color: #be123c; font-size: 0.82rem;">
            ⚠️ This action is irreversible. All historical deleted records will be permanently erased.
          </div>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Purge All History',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true,
    });

    if (!confirmResult.isConfirmed) return;

    try {
      await crmApi.clearAllFailedTransactionHistory();
    } catch (e) {
      console.warn('[Clear all history non-fatal]', e);
    }

    setDeletedHistoryList([]);
    try {
      localStorage.removeItem('growthline_deleted_failed_transactions');
    } catch (err) { }

    try {
      window.dispatchEvent(new CustomEvent('growthline_failed_tx_updated'));
    } catch (e) { }

    Swal.fire({
      icon: 'success',
      title: 'History Cleared',
      text: 'All historical deleted records have been permanently wiped.',
      timer: 1600,
      showConfirmButton: false,
    });
  };

  return (
    <div className="desk-page-container">
      {/* Header */}
      <div className="desk-header">
        <div>
          <div className="desk-breadcrumb">SUB ADMIN &amp; SALES OPERATIONS / DESK 11</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 className="desk-title">All Failed Transactions</h1>
            <button
              type="button"
              className="sales-btn-secondary"
              style={{
                padding: '4px 12px',
                fontSize: '0.76rem',
                fontWeight: 700,
                color: 'var(--adm-soft-indigo-text, #4338ca)',
                borderColor: 'var(--adm-soft-indigo-border, #c7d2fe)',
                background: 'var(--adm-soft-indigo-bg, #eef2ff)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                cursor: 'pointer',
                borderRadius: 6,
              }}
              onClick={() => {
                loadFailedTransactions(true);
                loadDeletedHistory();
                if (onRefresh) onRefresh();
              }}
              title="Synchronize live failed transaction logs from database"
            >
              <RefreshCw size={13} className={loading ? 'spinner-rotate' : ''} /> Sync Live
            </button>
            {filter === 'deleted' ? (
              <>
                <span className="desk-pill" style={{ background: 'var(--adm-soft-rose-bg, #fee2e2)', color: 'var(--adm-soft-rose-text, #b91c1c)', fontWeight: 800 }}>
                  🗑️ {deletedHistoryList.length} Archived in Deleted History
                </span>
                <span className="desk-pill pill-indigo" style={{ fontWeight: 800 }}>
                  Archived Volume: {formatINR(totalDeletedAmount)}
                </span>
                {deletedHistoryList.length > 0 && (
                  <button
                    type="button"
                    className="sales-btn-secondary"
                    style={{
                      padding: '4px 12px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      color: '#dc2626',
                      borderColor: 'var(--adm-soft-rose-border, #fecdd3)',
                      background: 'var(--adm-soft-rose-bg, #fff1f2)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      cursor: 'pointer',
                      borderRadius: 6,
                    }}
                    onClick={handleClearAllHistory}
                    title="Permanently purge all records in deleted history"
                  >
                    <Trash2 size={13} /> Purge All History
                  </button>
                )}
              </>
            ) : (
              <>
                <span className="desk-pill pill-rose" style={{ fontWeight: 800 }}>
                  {failedList.length} Declined Attempts
                </span>
                <span className="desk-pill pill-amber" style={{ fontWeight: 800 }}>
                  Capital at Risk: {formatINR(totalAtRisk)}
                </span>
                {failedList.length > 0 && (
                  <button
                    type="button"
                    className="sales-btn-secondary"
                    style={{
                      padding: '4px 12px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      color: '#dc2626',
                      borderColor: 'var(--adm-soft-rose-border, #fecdd3)',
                      background: 'var(--adm-soft-rose-bg, #fff1f2)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      cursor: 'pointer',
                      borderRadius: 6,
                    }}
                    onClick={handleClearAllFailed}
                    title="Clear all failed transaction records"
                  >
                    <Trash2 size={13} /> Clear All Records
                  </button>
                )}
              </>
            )}
          </div>
          <p className="desk-subtitle">
            Comprehensive audit log of all declined client wallet payments, bank gateway rejections, customer contact details, and instant sales recovery WhatsApp actions.
          </p>
        </div>
      </div>

      {/* KPI Quad Grid */}
      <div className="desk-kpi-grid">
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">GATEWAY DROPS / UNPAID</div>
          <div className="desk-kpi-val text-rose">{gatewayDropsCount} <span style={{ fontSize: '0.95rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700 }}>/ {unpaidSignupsCount} unpaid</span></div>
          <div className="desk-kpi-sub">{gatewayDropsCount} checkout drops • {unpaidSignupsCount} awaiting 1st top-up</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">LOST CAPITAL AT RISK</div>
          <div className="desk-kpi-val text-rose">{formatINR(totalAtRisk)}</div>
          <div className="desk-kpi-sub">Uncollected customer ad spend</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">AVG FAILED ORDER VALUE</div>
          <div className="desk-kpi-val text-indigo">{formatINR(avgFailedAmount)}</div>
          <div className="desk-kpi-sub">Average recharge amount</div>
        </div>
        <div className="desk-kpi-card">
          <div className="desk-kpi-label">SALES RECOVERY ACTION</div>
          <div className="desk-kpi-val text-emerald">100% Ready</div>
          <div className="desk-kpi-sub">Direct WhatsApp sales assistance</div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="desk-filter-bar">
        <div className="desk-tabs">
          <button
            type="button"
            className={`desk-tab ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All ({failedList.length})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'gateway' ? 'active' : ''}`}
            onClick={() => setFilter('gateway')}
          >
            ⚠️ Gateway &amp; Checkout Drops ({gatewayDropsCount})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'unpaid' ? 'active' : ''}`}
            onClick={() => setFilter('unpaid')}
          >
            ⏳ Unpaid Signups ({unpaidSignupsCount})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'high' ? 'active' : ''}`}
            onClick={() => setFilter('high')}
          >
            🔥 High Value (&ge; ₹2,000)
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'upi' ? 'active' : ''}`}
            onClick={() => setFilter('upi')}
          >
            📱 UPI &amp; Netbanking
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'deleted' ? 'active' : ''}`}
            onClick={() => setFilter('deleted')}
            style={
              filter === 'deleted'
                ? {
                  background: 'var(--adm-soft-rose-bg, #fee2e2)',
                  color: 'var(--adm-soft-rose-text, #b91c1c)',
                  borderColor: 'var(--adm-soft-rose-border, #fca5a5)',
                  fontWeight: 800,
                }
                : {
                  color: 'var(--adm-text-muted, #64748b)',
                  fontWeight: 700,
                }
            }
          >
            🗑️ Deleted History ({deletedHistoryList.length})
          </button>
        </div>
        <div className="desk-search-wrap">
          <Search size={16} className="desk-search-icon" />
          <input
            type="text"
            className="desk-search-input"
            placeholder={
              filter === 'deleted'
                ? 'Search deleted history by customer, phone, UTR...'
                : 'Search by customer name, phone, UTR, decline reason...'
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Table */}
      <div className="desk-table-card">
        <SmartTable
          key={filter === 'deleted' ? 'deleted' : 'active'}
          title={filter === 'deleted' ? 'Deleted Failed Transactions Archive' : 'Failed Transactions Ledger'}
          exportFilename={filter === 'deleted' ? 'sales-deleted-failed-tx' : 'sales-failed-transactions'}
          defaultPageSize={10}
        >
        <table className="desk-table">
          <thead>
            {filter === 'deleted' ? (
              <tr>
                <th>Customer Business &amp; Contact Number</th>
                <th>Failed Amount</th>
                <th>Declined Date &amp; Time</th>
                <th>Deleted Date &amp; Info</th>
                <th>Decline Reason &amp; Gateway Data</th>
                <th style={{ textAlign: 'right' }}>History Actions</th>
              </tr>
            ) : (
              <tr>
                <th>Customer Business &amp; Contact Number</th>
                <th>Failed Amount</th>
                <th>Date &amp; Time</th>
                <th>Payment Gateway &amp; UTR</th>
                <th>Decline Reason &amp; Error Data</th>
                <th style={{ textAlign: 'right' }}>Recovery Actions</th>
              </tr>
            )}
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '36px', color: 'var(--adm-text-muted, #64748b)' }}>
                  <RefreshCw size={24} className="spinner-rotate" style={{ margin: '0 auto 8px' }} />
                  <div>Loading failed transactions log...</div>
                </td>
              </tr>
            ) : filter === 'deleted' ? (
              filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--adm-text-muted, #64748b)' }}>
                    <CheckCircle2 size={36} color="#059669" style={{ margin: '0 auto 10px' }} />
                    <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                      Deleted History is Clean
                    </h4>
                    <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem' }}>
                      No deleted failed transaction records found in the archive.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredHistory.map((item) => {
                  const cleanPhone = String(item.phone || '').replace(/\D/g, '').slice(-10);
                  return (
                    <tr key={item.id || item.ref} style={{ background: 'var(--adm-row-failed-bg, #fff9f9)' }}>
                      {/* 1. Customer Business & Contact */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--adm-text-primary, #0f172a)' }}>
                            {item.companyName || item.customerName || 'Customer'}
                          </span>
                          {item.category && (
                            <span style={{ background: 'var(--adm-bg-muted, #f1f5f9)', color: 'var(--adm-text-body, #475569)', padding: '1px 6px', borderRadius: 6, fontSize: '0.70rem', fontWeight: 700 }}>
                              {item.category}
                            </span>
                          )}
                        </div>
                        <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontWeight: 800, color: '#059669', fontSize: '0.92rem', fontFamily: 'monospace' }}>
                            📞 +91 {cleanPhone || 'No Phone'}
                          </span>
                          <span style={{ fontSize: '0.80rem', fontWeight: 700, color: 'var(--adm-soft-indigo-text, #4338ca)' }}>
                            ({item.contactPerson || 'Customer'})
                          </span>
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                          {[item.city, item.state].filter(Boolean).join(', ') || '—'}
                        </div>
                      </td>

                      {/* 2. Failed Amount */}
                      <td>
                        <span style={{ fontSize: '1.15rem', fontWeight: 900, color: '#dc2626', textDecoration: 'line-through' }}>
                          {formatINR(item.amount)}
                        </span>
                        <div style={{ marginTop: 3 }}>
                          <span
                            className="desk-pill"
                            style={{ fontSize: '0.66rem', padding: '2px 7px', fontWeight: 800, background: 'var(--adm-soft-rose-bg, #fee2e2)', color: 'var(--adm-soft-rose-text, #b91c1c)' }}
                          >
                            🗑️ Archived in Trash
                          </span>
                        </div>
                      </td>

                      {/* 3. Declined Date & Time */}
                      <td>
                        <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--adm-text-secondary, #1e293b)' }}>
                          {item.originalDate || item.date || 'Previous Session'}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                          Original Ref: <code>{item.ref || item.id}</code>
                        </div>
                      </td>

                      {/* 4. Deleted Date & Info */}
                      <td>
                        <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--adm-soft-rose-text, #b91c1c)' }}>
                          🗑️ {item.deletedAt || 'Recently Deleted'}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                          By: <span style={{ fontWeight: 700, color: 'var(--adm-text-body, #334155)' }}>{item.deletedBy || 'Sales Admin'}</span>
                        </div>
                      </td>

                      {/* 5. Decline Reason & Gateway */}
                      <td style={{ maxWidth: 280 }}>
                        <div
                          style={{
                            background: 'var(--adm-soft-rose-bg, #fff1f2)',
                            color: 'var(--adm-soft-rose-text, #be123c)',
                            border: '1px solid var(--adm-soft-rose-border, #fecdd3)',
                            padding: '6px 10px',
                            borderRadius: 8,
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            lineHeight: 1.3
                          }}
                        >
                          ⚠️ {item.failureReason || item.desc || 'Bank transaction declined'}
                        </div>
                        <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 4 }}>
                          Gateway: {item.method || 'Razorpay Gateway'}
                        </div>
                      </td>

                      {/* 6. Actions: Restore & Purge */}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                          {/* Restore Button */}
                          <button
                            type="button"
                            className="desk-action-btn"
                            style={{
                              background: 'var(--adm-soft-blue-bg, #eff6ff)',
                              color: '#2563eb',
                              borderColor: 'var(--adm-soft-blue-border, #bfdbfe)',
                              fontWeight: 800,
                              padding: '5px 10px',
                              fontSize: '0.78rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                            }}
                            onClick={() => handleRestoreHistory(item)}
                            title="Restore back to active failed transactions"
                          >
                            <RotateCcw size={13} /> Restore
                          </button>

                          {/* WhatsApp Direct Action */}
                          {cleanPhone && (
                            <a
                              href={`https://wa.me/91${cleanPhone}?text=Hello%20${encodeURIComponent(item.contactPerson || '')},%20we%20are%20following%20up%20on%20your%20Ad%20Mafia%20recharge%20attempt%20of%20${encodeURIComponent(formatINR(item.amount))}.`}
                              target="_blank"
                              rel="noreferrer"
                              className="desk-action-btn"
                              style={{
                                textDecoration: 'none',
                                background: '#25D366',
                                color: '#ffffff',
                                borderColor: '#22c55e',
                                fontWeight: 800,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '5px 8px',
                                fontSize: '0.78rem'
                              }}
                              title="Chat with customer on WhatsApp"
                            >
                              <MessageSquare size={13} />
                            </a>
                          )}

                          {/* Purge Button */}
                          <button
                            type="button"
                            className="desk-action-btn"
                            style={{
                              background: 'var(--adm-soft-rose-bg, #fff1f2)',
                              color: '#dc2626',
                              borderColor: 'var(--adm-soft-rose-border, #fecdd3)',
                              fontWeight: 700,
                              padding: '5px 8px',
                            }}
                            onClick={() => handlePurgeHistory(item)}
                            title="Permanently erase from history"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--adm-text-muted, #64748b)' }}>
                  <CheckCircle2 size={36} color="#059669" style={{ margin: '0 auto 10px' }} />
                  <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                    Zero Failed Transactions
                  </h4>
                  <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem' }}>
                    All customer wallet recharge payments and auto-debits have succeeded without bank rejection errors.
                  </p>
                </td>
              </tr>
            ) : (
              filtered.map((tx) => {
                const cleanPhone = String(tx.phone || '').replace(/\D/g, '').slice(-10);
                const matchedCust = customers.find(c => c.id === tx.customerId || (cleanPhone && c.phone && String(c.phone).includes(cleanPhone)));
                const rawUser = tx.username || matchedCust?.username || '';
                const capUser = rawUser ? rawUser.charAt(0).toUpperCase() + rawUser.slice(1) : '';

                let contactTitle = tx.contactPerson || matchedCust?.contactPerson || matchedCust?.name || '';
                if (!contactTitle || contactTitle.toLowerCase() === 'registered business' || contactTitle.toLowerCase() === 'account admin') {
                  contactTitle = capUser || (cleanPhone ? `Customer ${cleanPhone.slice(-4)}` : 'Client Admin');
                }

                let companyTitle = tx.companyName || tx.customerName || matchedCust?.companyName || '';
                if (!companyTitle || companyTitle.toLowerCase() === 'registered business' || companyTitle.toLowerCase() === 'corporate workspace') {
                  companyTitle = capUser ? `${capUser} Enterprises` : contactTitle;
                }
                const failReason = tx.failureReason || tx.desc || 'Payment declined by bank or user cancelled';

                return (
                  <tr key={tx.id || tx.ref} style={{ background: 'var(--adm-row-failed-bg, #fffcfc)' }}>
                    {/* 1. Customer Business & Phone Number */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--adm-text-primary, #0f172a)' }}>
                          {companyTitle}
                        </span>
                        {(tx.category || matchedCust?.category) && (
                          <span style={{ background: 'var(--adm-bg-muted, #f1f5f9)', color: 'var(--adm-text-body, #475569)', padding: '1px 6px', borderRadius: 6, fontSize: '0.70rem', fontWeight: 700 }}>
                            {tx.category || matchedCust?.category}
                          </span>
                        )}
                      </div>
                      <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 800, color: '#059669', fontSize: '0.92rem', fontFamily: 'monospace' }}>
                          📞 +91 {cleanPhone || 'No Phone'}
                        </span>
                        <span style={{ fontSize: '0.80rem', fontWeight: 700, color: 'var(--adm-soft-indigo-text, #4338ca)' }}>
                          ({contactTitle})
                        </span>
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                        {(tx.email || matchedCust?.email) && <span>{tx.email || matchedCust?.email} • </span>}
                        {[tx.city || matchedCust?.city, tx.state || matchedCust?.state].filter(Boolean).join(', ') || '—'}
                      </div>
                      {matchedCust && <SalesRemarkInlineBadge customer={matchedCust} onOpen={setRemarkCust} />}
                    </td>

                    {/* 2. Failed / Pending Amount */}
                    <td>
                      <span
                        style={{
                          fontSize: '1.15rem',
                          fontWeight: 900,
                          color: tx.isRegistrationDrop ? '#d97706' : '#dc2626',
                          textDecoration: tx.isRegistrationDrop ? 'none' : 'line-through',
                        }}
                      >
                        {formatINR(tx.amount)}
                      </span>
                      <div style={{ marginTop: 3 }}>
                        {tx.isRegistrationDrop ? (
                          <span
                            className="desk-pill pill-amber"
                            style={{ fontSize: '0.66rem', padding: '2px 7px', fontWeight: 800 }}
                          >
                            ⏳ Pending 1st Top-Up
                          </span>
                        ) : (
                          <span
                            className="desk-pill pill-rose"
                            style={{ fontSize: '0.66rem', padding: '2px 7px', fontWeight: 800 }}
                          >
                            ✕ Payment Declined
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 3. Date & Time */}
                    <td>
                      <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--adm-text-secondary, #1e293b)' }}>
                        {tx.date}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                        Transaction Ref: <code>{tx.ref || tx.id}</code>
                      </div>
                    </td>

                    {/* 4. Payment Gateway & Method */}
                    <td>
                      <div style={{ fontWeight: 700, fontSize: '0.86rem', color: '#4f46e5' }}>
                        {tx.method || 'Razorpay Secure (Failed)'}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                        Ref UTR: <code>{tx.ref}</code>
                      </div>
                    </td>

                    {/* 5. Decline Reason & Error Data */}
                    <td style={{ maxWidth: 280 }}>
                      <div
                        style={{
                          background: tx.isRegistrationDrop
                            ? 'var(--adm-soft-amber-bg, #fffbeb)'
                            : 'var(--adm-soft-rose-bg, #fff1f2)',
                          color: tx.isRegistrationDrop
                            ? 'var(--adm-soft-amber-text, #b45309)'
                            : 'var(--adm-soft-rose-text, #be123c)',
                          border: tx.isRegistrationDrop
                            ? '1px solid var(--adm-soft-amber-border, #fde68a)'
                            : '1px solid var(--adm-soft-rose-border, #fecdd3)',
                          padding: '6px 10px',
                          borderRadius: 8,
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          lineHeight: 1.3
                        }}
                      >
                        {tx.isRegistrationDrop ? '⏳' : '⚠️'} {failReason}
                      </div>
                    </td>

                    {/* 6. Recovery Actions */}
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {/* 1-Click Direct Razorpay UPI Link Generator */}
                        <button
                          type="button"
                          className="desk-action-btn"
                          disabled={sendingLinkId === (tx.id || tx.ref)}
                          style={{
                            background: 'var(--adm-soft-indigo-bg, #eef2ff)',
                            color: 'var(--adm-soft-indigo-text, #4338ca)',
                            borderColor: 'var(--adm-soft-indigo-border, #c7d2fe)',
                            fontWeight: 800,
                            padding: '5px 10px',
                            fontSize: '0.78rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            cursor: 'pointer',
                          }}
                          onClick={() => handleSendDirectPaymentLink(tx, contactTitle)}
                          title="Generate a 100% mobile-native Razorpay UPI link & send via WhatsApp"
                        >
                          ⚡ {sendingLinkId === (tx.id || tx.ref) ? 'Creating...' : 'Pay Link'}
                        </button>

                        {/* WhatsApp Customer Action */}
                        {cleanPhone ? (
                          <a
                            href={`https://wa.me/91${cleanPhone}?text=Hello%20${encodeURIComponent(contactTitle)},%20we%20noticed%20your%20recent%20wallet%20recharge%20attempt%20of%20${encodeURIComponent(formatINR(tx.amount))}%20on%20Ad%20Mafia%20was%20declined%20by%20the%20bank.%20Would%20you%20like%20our%20team%20to%20assist%20you%20with%20activating%20your%20campaign?`}
                            target="_blank"
                            rel="noreferrer"
                            className="desk-action-btn"
                            style={{
                              textDecoration: 'none',
                              background: '#25D366',
                              color: '#ffffff',
                              borderColor: '#22c55e',
                              fontWeight: 800,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '5px 10px',
                              fontSize: '0.78rem'
                            }}
                            title="Chat with customer on WhatsApp"
                          >
                            <MessageSquare size={13} /> WhatsApp
                          </a>
                        ) : null}

                        {/* Direct Call Button */}
                        {cleanPhone ? (
                          <a
                            href={`tel:+91${cleanPhone}`}
                            className="desk-action-btn"
                            style={{ textDecoration: 'none', background: 'var(--adm-bg-subtle, #f8fafc)', color: 'var(--adm-text-primary, #0f172a)', fontWeight: 700, padding: '5px 8px' }}
                            title={`Call +91 ${cleanPhone}`}
                          >
                            <Phone size={13} color="#059669" />
                          </a>
                        ) : null}

                        {/* Direct 1-Click Recovery Credit Button */}
                        <button
                          type="button"
                          className="desk-action-btn"
                          style={{
                            background: 'var(--adm-soft-emerald-bg, #ecfdf5)',
                            color: 'var(--adm-soft-emerald-text, #047857)',
                            borderColor: 'var(--adm-soft-emerald-border, #a7f3d0)',
                            fontWeight: 800,
                            padding: '5px 10px',
                            fontSize: '0.78rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                          }}
                          onClick={() => handleOpenRecoveryTopup(tx, companyTitle, contactTitle, cleanPhone || tx.phone)}
                          title="Credit client wallet & recover transaction"
                        >
                          <Plus size={13} /> Credit Wallet
                        </button>

                        {/* Remark & Follow-Up Button (when registered customer exists) */}
                        {matchedCust && (
                          <button
                            type="button"
                            className="desk-action-btn"
                            style={{ background: 'var(--adm-bg-subtle, #f8fafc)', color: 'var(--adm-text-primary, #0f172a)', fontWeight: 700, padding: '5px 8px' }}
                            onClick={() => setRemarkCust(matchedCust)}
                            title="Add follow-up remark or call reminder for this customer"
                          >
                            <FileText size={13} /> Remark
                            {getCustomerFollowUpState(matchedCust).count > 0
                              ? ` (${getCustomerFollowUpState(matchedCust).count})`
                              : ''}
                          </button>
                        )}

                        {/* Details Modal */}
                        <button
                          type="button"
                          className="desk-action-btn"
                          style={{ background: 'var(--adm-bg-subtle, #f8fafc)', color: 'var(--adm-text-body, #334155)', fontWeight: 700, padding: '5px 8px' }}
                          onClick={() => setSelectedFailTx(tx)}
                          title="View Failed Transaction Dossier"
                        >
                          <Eye size={13} /> Details
                        </button>

                        {/* Remove / Delete Failed Transaction */}
                        <button
                          type="button"
                          className="desk-action-btn"
                          style={{
                            background: 'var(--adm-soft-rose-bg, #fff1f2)',
                            color: '#dc2626',
                            borderColor: 'var(--adm-soft-rose-border, #fecdd3)',
                            fontWeight: 700,
                            padding: '5px 8px',
                          }}
                          onClick={() => handleDeleteFailedTx(tx)}
                          title="Remove this failed transaction record"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        </SmartTable>
      </div>

      {/* Failed Transaction Dossier Modal */}
      {selectedFailTx && (
        <div className="sales-modal-overlay" onClick={() => setSelectedFailTx(null)}>
          <div className="sales-modal-card" style={{ maxWidth: 640, width: '95%', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', borderBottom: '1px solid var(--adm-border, #e2e8f0)', paddingBottom: 14, marginBottom: 16 }}>
              <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                  <span className="sales-dept-badge" style={{ background: 'var(--adm-soft-rose-bg, #fee2e2)', color: 'var(--adm-soft-rose-text, #b91c1c)', fontWeight: 800 }}>
                    ✕ Failed Payment Dossier
                  </span>
                  <span
                    style={{
                      background: 'var(--adm-soft-rose-bg, #fff1f2)',
                      color: 'var(--adm-soft-rose-text, #be123c)',
                      border: '1px solid var(--adm-soft-rose-border, #fecdd3)',
                      padding: '2px 8px',
                      borderRadius: 9999,
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      wordBreak: 'break-all'
                    }}
                  >
                    Decline Ref: {selectedFailTx.ref || selectedFailTx.id}
                  </span>
                </div>
                <h3 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>
                  {selectedFailTx.companyName || selectedFailTx.customerName || 'Corporate Workspace'}
                </h3>
                <div style={{ fontSize: '0.82rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 3 }}>
                  Registered Phone: <strong style={{ color: '#059669' }}>+91 {selectedFailTx.phone}</strong> • Contact: {selectedFailTx.contactPerson}
                </div>
              </div>
              <button type="button" className="desk-close-btn" onClick={() => setSelectedFailTx(null)}>
                <X size={18} />
              </button>
            </div>

            {/* Error & Financial Box */}
            <div style={{ background: 'var(--adm-soft-rose-bg, #fff1f2)', border: '1.5px solid var(--adm-soft-rose-border, #fecdd3)', padding: '16px', borderRadius: 12, marginBottom: 16 }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--adm-soft-rose-text, #9f1239)', fontWeight: 800, textTransform: 'uppercase' }}>
                Bank Gateway Decline Reason
              </div>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--adm-soft-rose-text, #be123c)', marginTop: 3 }}>
                ⚠️ {selectedFailTx.failureReason || selectedFailTx.desc || 'Transaction declined by bank'}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 12, paddingTop: 10, borderTop: '1px dashed var(--adm-soft-rose-border, #fecdd3)' }}>
                <div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Attempted Amount:</span>
                  <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#dc2626' }}>
                    {formatINR(selectedFailTx.amount)}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>Failure Timestamp:</span>
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)' }}>
                    {selectedFailTx.date}
                  </div>
                </div>
              </div>
            </div>

            {/* Customer Details Box */}
            <div style={{ background: 'var(--adm-bg-subtle, #f8fafc)', border: '1px solid var(--adm-border, #e2e8f0)', padding: '14px 16px', borderRadius: 12, marginBottom: 16 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: 10 }}>
                <div>
                  <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Company / Client</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>{selectedFailTx.companyName}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Representative</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>{selectedFailTx.contactPerson}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Direct Phone</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#059669' }}>+91 {selectedFailTx.phone}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', fontWeight: 700, textTransform: 'uppercase' }}>Email</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)', wordBreak: 'break-all' }}>{selectedFailTx.email || 'Not Provided'}</div>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 14, borderTop: '1px solid var(--adm-border, #e2e8f0)', flexWrap: 'wrap' }}>
              <a
                href={`https://wa.me/91${String(selectedFailTx.phone || '').replace(/\D/g, '').slice(-10)}?text=Hello%20${encodeURIComponent(selectedFailTx.contactPerson || 'Partner')},%20we%20noticed%20your%20recent%20wallet%20recharge%20attempt%20of%20${encodeURIComponent(formatINR(selectedFailTx.amount))}%20on%20Ad%20Mafia%20was%20declined%20by%20the%20bank.%20Would%20you%20like%20our%20team%20to%20assist%20you%20with%20activating%20your%20campaign?`}
                target="_blank"
                rel="noreferrer"
                className="desk-action-btn"
                style={{ textDecoration: 'none', background: '#25D366', color: '#ffffff', borderColor: '#22c55e', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <MessageSquare size={14} /> Open WhatsApp Chat
              </a>
              <button
                type="button"
                className="sales-btn-primary"
                onClick={() => {
                  const txSnapshot = selectedFailTx;
                  setSelectedFailTx(null);
                  handleOpenRecoveryTopup(
                    txSnapshot,
                    txSnapshot.companyName || txSnapshot.customerName,
                    txSnapshot.contactPerson,
                    txSnapshot.phone
                  );
                }}
                style={{ fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Plus size={14} /> Credit Wallet Manually
              </button>
              <button
                type="button"
                className="sales-btn-secondary"
                style={{
                  color: '#dc2626',
                  borderColor: 'var(--adm-soft-rose-border, #fecdd3)',
                  background: 'var(--adm-soft-rose-bg, #fff1f2)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontWeight: 700,
                }}
                onClick={() => handleDeleteFailedTx(selectedFailTx)}
                title="Delete this record"
              >
                <Trash2 size={14} /> Remove Record
              </button>
              <button type="button" className="desk-action-btn" onClick={() => setSelectedFailTx(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top-Up Recovery Modal (Authoritative SalesAddMoneyModal with Mandatory UTR & Error Handling) */}
      {topupCust && (
        <SalesAddMoneyModal
          customer={topupCust}
          initialAmount={topupCust.recoveryAmount}
          initialNotes={topupCust.recoveryNotes}
          onClose={() => setTopupCust(null)}
          onSuccess={async (updatedCust) => {
            if (setCustomers && updatedCust) {
              setCustomers((prev) =>
                prev.map((c) =>
                  c.id === updatedCust.id || c.phone === updatedCust.phone
                    ? {
                        ...c,
                        ...updatedCust,
                        status: 'active',
                        paymentStatus: 'paid',
                        payment_status: 'paid',
                      }
                    : c
                )
              );
            }

            const recTx = topupCust.recoveryTx;
            const targetId = recTx?.id || recTx?.ref || topupCust.ref;
            if (targetId) {
              await crmApi
                .deleteFailedTransaction(targetId, {
                  ...(recTx || topupCust),
                  status: 'Recovered & Settled ✓',
                  failureReason: 'Recovered via Sales Assisted Wallet Credit',
                })
                .catch(() => {});
            }

            setFailedList((prev) =>
              prev.filter(
                (t) =>
                  (targetId ? t.id !== targetId && t.ref !== targetId : true) &&
                  !(recTx?.isRegistrationDrop && t.customerId && t.customerId === updatedCust?.id)
              )
            );

            try {
              await crmApi.syncStateFromPostgres();
              window.dispatchEvent(new CustomEvent('growthline_failed_tx_updated'));
              window.dispatchEvent(new CustomEvent('growthline_wallet_transactions_updated'));
              window.dispatchEvent(new CustomEvent('growthline_payment_recorded'));
              if (typeof onRefresh === 'function') onRefresh();
            } catch (_) {}

            setTopupCust(null);
          }}
        />
      )}

      <SalesCustomerRemarkModal
        customer={remarkCust}
        onClose={() => setRemarkCust(null)}
        onCustomerUpdated={handleFailedRemarkUpdated}
      />
    </div>
  );
}
