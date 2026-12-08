import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  CheckCircle2,
  Clock,
  Phone,
  Mail,
  MapPin,
  Globe,
  Lock,
  Copy,
  Check,
  FileText,
  Layers,
  Wallet,
} from 'lucide-react';
import crmApi from '../services/crmApi';
import marketingApi from '../services/marketingApi';
import { SmartTable } from '../components/SmartTabulator';
import CleanSlideDrawer from '../components/CleanSlideDrawer';
import { normalizeDisplayAmmCode } from '../utils/marketingAdCopy';
import '../sales/sales.css';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

const formatMoney = (val, currency = 'INR') => {
  const code = String(currency || 'INR').toUpperCase();
  const num = Number(val || 0);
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
  return formatINR(num);
};

const formatIndianDateTime = (val, rawVal) => {
  const target = rawVal || val;
  if (!target) return '—';
  if (target instanceof Date && !Number.isNaN(target.getTime())) {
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
  if (typeof target === 'string') {
    const d = new Date(target);
    if (!Number.isNaN(d.getTime())) {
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
    return target;
  }
  return '—';
};

const isGenericBusinessName = (str) => {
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

const resolveCustomerIdentity = (cust) => {
  if (!cust) {
    return {
      displayName: 'Client Account',
      companyName: 'Client Account',
      contactPerson: 'Account Admin',
      username: '',
    };
  }
  const rawUser = String(cust.username || '').replace(/^@/, '').trim();
  const capUser = rawUser ? rawUser.charAt(0).toUpperCase() + rawUser.slice(1) : '';
  const cleanPhone = String(cust.phone || '').replace(/\D/g, '').slice(-10);
  const rawCompany = String(cust.companyName || cust.company || cust.name || '').trim();
  const rawContact = String(cust.contactPerson || cust.contact || '').trim();
  const validCompany = !isGenericBusinessName(rawCompany) ? rawCompany : '';
  const validContact = !isGenericBusinessName(rawContact) ? rawContact : '';
  const resolvedCompany =
    validCompany ||
    capUser ||
    validContact ||
    (cleanPhone ? `Customer ${cleanPhone.slice(-4)}` : 'Client Account');
  const resolvedContact = validContact || capUser || resolvedCompany || 'Account Admin';

  return {
    displayName: resolvedCompany,
    companyName: resolvedCompany,
    contactPerson: resolvedContact,
    username: rawUser,
  };
};

const isTestUser = (c) => {
  if (!c) return false;
  const u = String(c.username || '').toLowerCase().replace(/^@/, '').trim();
  const p = String(c.phone || '').replace(/\D/g, '').slice(-10);
  const e = String(c.email || '').toLowerCase().trim();
  const n = String(c.companyName || c.name || c.contactPerson || '').toLowerCase().trim();
  const id = String(c.id || '').toLowerCase().trim();

  if (u === 'abc' || u === 'xxx') return true;
  if (p === '7383198428' || p === '1111111111') return true;
  if (e === 'aviralshukla2612@gmail.com') return true;
  if (n === 'abc' || n === 'xxx') return true;
  if (id.includes('7383198428') || id.includes('1111111111')) return true;
  return false;
};

const getCustomerFollowUpState = (cust) => {
  if (!cust) return { urgency: 'none', hasRemark: false, count: 0, latestNote: '', followUpDate: null };
  const remarks = Array.isArray(cust.salesRemarks) ? cust.salesRemarks : [];
  const latestNote = String(cust.latestSalesRemark || remarks[0]?.note || '').trim();
  const hasRemark = Boolean(latestNote || remarks.length > 0);
  const status = String(cust.followUpStatus || remarks[0]?.followUpStatus || 'none');
  const rawDate = cust.nextFollowUpAt || (status === 'pending' ? remarks[0]?.followUpAt : null);

  if (status !== 'pending' || !rawDate) {
    return {
      urgency: 'none',
      hasRemark,
      latestNote,
      latestBy: cust.latestSalesRemarkBy || remarks[0]?.authorName || '',
      count: remarks.length || (latestNote ? 1 : 0),
      followUpDate: null,
    };
  }

  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) {
    return {
      urgency: 'none',
      hasRemark,
      latestNote,
      latestBy: cust.latestSalesRemarkBy || remarks[0]?.authorName || '',
      count: remarks.length || (latestNote ? 1 : 0),
      followUpDate: null,
    };
  }

  const now = new Date();
  const istToday = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const istTarget = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  let urgency = 'upcoming';
  if (d.getTime() < now.getTime()) urgency = 'overdue';
  else if (istTarget === istToday) urgency = 'today';

  return {
    urgency,
    hasRemark,
    latestNote,
    latestBy: cust.latestSalesRemarkBy || remarks[0]?.authorName || '',
    count: remarks.length || (latestNote ? 1 : 0),
    followUpDate: d,
  };
};

const formatIstShort = (dateVal) => {
  if (!dateVal) return '';
  const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

export default function MarketingCustomersDesk() {
  const [rawCustomers, setRawCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedCust, setSelectedCust] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');

  // Read-only supplementary details inside Slide-Over Drawer
  const [drawerLeads, setDrawerLeads] = useState([]);
  const [drawerTxs, setDrawerTxs] = useState([]);
  const [drawerLoadingExtra, setDrawerLoadingExtra] = useState(false);

  const loadAllCustomers = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const list = await crmApi.getAllCustomers({ force: true, noCache: true });
      if (Array.isArray(list)) {
        setRawCustomers(list);
        setLastSyncedAt(
          new Date().toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
          })
        );
        setSelectedCust((prev) => {
          if (!prev) return null;
          const fresh = list.find((c) => c.id === prev.id || c.phone === prev.phone);
          return fresh ? { ...prev, ...fresh } : prev;
        });
      }
    } catch (err) {
      console.error('[MarketingCustomersDesk] Failed to load customers:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Real-time live wallet sync: 5s visible poll + instant focus/visibility/SSE triggers
  useEffect(() => {
    loadAllCustomers(false);
    const poll = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadAllCustomers(true);
    }, 5000);
    const handleLiveRefresh = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadAllCustomers(true);
    };
    window.addEventListener('focus', handleLiveRefresh);
    window.addEventListener('admafia:live-wallet-update', handleLiveRefresh);
    document.addEventListener('visibilitychange', handleLiveRefresh);
    return () => {
      clearInterval(poll);
      window.removeEventListener('focus', handleLiveRefresh);
      window.removeEventListener('admafia:live-wallet-update', handleLiveRefresh);
      document.removeEventListener('visibilitychange', handleLiveRefresh);
    };
  }, [loadAllCustomers]);

  const handleOpenDetails = useCallback(async (cust) => {
    setSelectedCust(cust);
    setDrawerLeads([]);
    setDrawerTxs([]);
    if (!cust?.id) return;
    setDrawerLoadingExtra(true);
    try {
      const [leadsList, txRes] = await Promise.all([
        crmApi.getLeads({ customerId: cust.id }).catch(() => []),
        marketingApi.getCustomerWalletTransactions(cust.id).catch(() => null),
      ]);
      setDrawerLeads(Array.isArray(leadsList) ? leadsList : []);
      setDrawerTxs(Array.isArray(txRes?.transactions) ? txRes.transactions : []);
    } finally {
      setDrawerLoadingExtra(false);
    }
  }, []);

  const copyValue = (text, key) => {
    if (!text) return;
    try {
      navigator.clipboard.writeText(String(text));
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {}
  };

  const customers = useMemo(
    () => (rawCustomers || []).filter((c) => !isTestUser(c)),
    [rawCustomers]
  );

  // Exact same KPI calculations as /sales#customers
  const totalCount = customers.length;
  const paidCount = customers.filter((c) => c.paymentStatus === 'paid').length;
  const pendingPaymentCount = customers.filter((c) => c.paymentStatus !== 'paid').length;
  const profileCompleteCount = customers.filter(
    (c) => c.profileStatus === 'complete' || (c.kycPercent || 0) >= 100 || c.verified
  ).length;
  const profileIncompleteCount = customers.filter(
    (c) => c.profileStatus !== 'complete' && (c.kycPercent || 0) < 100 && !c.verified
  ).length;
  const followUpsDueCount = customers.filter(
    (c) => getCustomerFollowUpState(c).urgency !== 'none'
  ).length;
  const withRemarksCount = customers.filter(
    (c) => getCustomerFollowUpState(c).hasRemark
  ).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (q) {
        const identity = resolveCustomerIdentity(c);
        const amm = normalizeDisplayAmmCode(c) || '';
        const matchSearch =
          (c.username && c.username.toLowerCase().includes(q)) ||
          (identity.displayName && identity.displayName.toLowerCase().includes(q)) ||
          (identity.contactPerson && identity.contactPerson.toLowerCase().includes(q)) ||
          (c.phone && String(c.phone).includes(q)) ||
          (c.email && c.email.toLowerCase().includes(q)) ||
          (c.city && c.city.toLowerCase().includes(q)) ||
          (c.category && c.category.toLowerCase().includes(q)) ||
          (amm && amm.toLowerCase().includes(q)) ||
          (c.latestSalesRemark && c.latestSalesRemark.toLowerCase().includes(q));
        if (!matchSearch) return false;
      }

      if (filter === 'payment_pending') return c.paymentStatus !== 'paid';
      if (filter === 'payment_paid') return c.paymentStatus === 'paid';
      if (filter === 'profile_incomplete') {
        return c.profileStatus !== 'complete' && (c.kycPercent || 0) < 100 && !c.verified;
      }
      if (filter === 'profile_complete') {
        return c.profileStatus === 'complete' || (c.kycPercent || 0) >= 100 || c.verified;
      }
      if (filter === 'followup_due') return getCustomerFollowUpState(c).urgency !== 'none';
      if (filter === 'has_remarks') return getCustomerFollowUpState(c).hasRemark;
      return true;
    });
  }, [customers, search, filter]);

  return (
    <div className="desk-page-container">
      {/* Clean Stripe Header — Identical to /sales#customers, Read-Only */}
      <div className="saas-page-head" style={{ marginBottom: 18 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0 }}>Customers</h1>
            <span
              className="desk-pill pill-emerald"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.72rem',
                fontWeight: 800,
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: '#10b981',
                  boxShadow: '0 0 0 3px rgba(16, 185, 129, 0.22)',
                }}
              />
              Live Wallet Balance {lastSyncedAt ? `· ${lastSyncedAt}` : ''}
            </span>
            <span
              className="desk-pill pill-indigo"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: '0.72rem',
                fontWeight: 800,
              }}
            >
              <Lock size={11} /> Read-Only Directory
            </span>
          </div>
          <p style={{ marginTop: 4 }}>
            Complete view of all registered customers with live wallet balances — click any row to inspect profile, transactions, leads, and Sales remarks (read-only).
          </p>
        </div>
        <div className="saas-page-actions">
          <button
            type="button"
            className="desk-action-btn"
            onClick={() => loadAllCustomers(true)}
            disabled={refreshing}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
          >
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Clickable 4-KPI Strip (Identical to /sales#customers) */}
      <div className="saas-kpi-strip" style={{ marginBottom: 18 }}>
        <button type="button" className="saas-kpi-card" onClick={() => setFilter('all')}>
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Total Clients</span>
          </div>
          <div className="saas-kpi-val">{totalCount}</div>
          <div className="saas-kpi-meta">
            <span>All registered accounts</span>
          </div>
        </button>

        <button type="button" className="saas-kpi-card" onClick={() => setFilter('payment_paid')}>
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Paid Accounts</span>
          </div>
          <div className="saas-kpi-val" style={{ color: '#059669' }}>
            {paidCount}
          </div>
          <div className="saas-kpi-meta">
            <span>Wallet funded</span>
          </div>
        </button>

        <button
          type="button"
          className="saas-kpi-card"
          onClick={() => setFilter('payment_pending')}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Payment Pending</span>
          </div>
          <div
            className="saas-kpi-val"
            style={{ color: pendingPaymentCount > 0 ? '#d97706' : 'var(--saas-text)' }}
          >
            {pendingPaymentCount}
          </div>
          <div className="saas-kpi-meta">
            <span>Needs top-up follow-up</span>
          </div>
        </button>

        <button
          type="button"
          className="saas-kpi-card"
          onClick={() => setFilter('profile_complete')}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Complete Profiles</span>
          </div>
          <div className="saas-kpi-val" style={{ color: '#059669' }}>
            {profileCompleteCount}
          </div>
          <div className="saas-kpi-meta">
            <span>{profileIncompleteCount} incomplete</span>
          </div>
        </button>
      </div>

      {/* Filter Tabs & Search Bar (Identical to /sales#customers) */}
      <div className="desk-filter-bar">
        <div className="desk-tabs">
          <button
            type="button"
            className={`desk-tab ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All ({totalCount})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'payment_pending' ? 'active' : ''}`}
            onClick={() => setFilter('payment_pending')}
          >
            Unpaid ({pendingPaymentCount})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'payment_paid' ? 'active' : ''}`}
            onClick={() => setFilter('payment_paid')}
          >
            Paid ({paidCount})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'profile_incomplete' ? 'active' : ''}`}
            onClick={() => setFilter('profile_incomplete')}
          >
            Incomplete ({profileIncompleteCount})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'followup_due' ? 'active' : ''}`}
            onClick={() => setFilter('followup_due')}
          >
            Follow-Ups Due ({followUpsDueCount})
          </button>
          <button
            type="button"
            className={`desk-tab ${filter === 'has_remarks' ? 'active' : ''}`}
            onClick={() => setFilter('has_remarks')}
          >
            Remarks ({withRemarksCount})
          </button>
        </div>
        <div className="desk-search-wrap">
          <Search size={15} className="desk-search-icon" />
          <input
            type="text"
            className="desk-search-input"
            placeholder="Search client, phone, #AMM, city, remark..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* 5-Column Clients Table (Identical to /sales#customers, Strictly Read-Only) */}
      <div className="desk-table-card">
        <SmartTable
          title="Customers"
          exportFilename="marketing-all-customers"
          defaultPageSize={10}
        >
          <table className="desk-table">
            <thead>
              <tr>
                <th>Client</th>
                <th>Contact</th>
                <th>Readiness</th>
                <th>Live Wallet Balance</th>
                <th style={{ textAlign: 'right' }}>Details</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={5}
                    style={{
                      textAlign: 'center',
                      padding: '36px',
                      color: 'var(--adm-text-muted, #64748b)',
                    }}
                  >
                    Loading customers...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    style={{
                      textAlign: 'center',
                      padding: '36px',
                      color: 'var(--adm-text-muted, #64748b)',
                    }}
                  >
                    No customers match your filter.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const identity = resolveCustomerIdentity(c);
                  const isProfileDone =
                    c.profileStatus === 'complete' || (c.kycPercent || 0) >= 100 || c.verified;
                  const cashBalance = Number(c.balance ?? c.walletBalance ?? 0);
                  const promoBalance = Number(c.promoBalance || 0);
                  const spendableBalance = Number(c.spendableBalance ?? (cashBalance + promoBalance));
                  const dailyBudget = Number(c.dailyPacing || c.dailyAdSpend || 300);
                  const runwayDays = Number(
                    c.runwayDays ?? Math.floor(spendableBalance / Math.max(dailyBudget, 1))
                  );
                  const isPaidToday = Boolean(c.isDeductedToday);
                  const hasFundsOrSettled = isPaidToday || spendableBalance >= dailyBudget;
                  const isPaid = c.paymentStatus === 'paid' || spendableBalance > 0;
                  const isLowBal = !hasFundsOrSettled;
                  const fState = getCustomerFollowUpState(c);
                  const ammCode = normalizeDisplayAmmCode(c);

                  return (
                    <tr
                      key={c.id}
                      onClick={() => handleOpenDetails(c)}
                      style={{ cursor: 'pointer' }}
                    >
                      {/* 1. Client Identity */}
                      <td>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: '0.88rem',
                            color: 'var(--adm-text-primary, #0f172a)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span>{identity.displayName}</span>
                          {ammCode && (
                            <span
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 800,
                                fontFamily: 'monospace',
                                padding: '1px 6px',
                                borderRadius: 5,
                                background: 'var(--adm-soft-indigo-bg, #eef2ff)',
                                color: '#4f46e5',
                                border: '1px solid var(--adm-soft-indigo-border, #c7d2fe)',
                              }}
                            >
                              {ammCode}
                            </span>
                          )}
                          {c.status !== 'active' && (
                            <span
                              className="desk-pill pill-rose"
                              style={{ fontSize: '0.65rem', padding: '1px 6px' }}
                            >
                              Suspended
                            </span>
                          )}
                        </div>
                        <div
                          style={{
                            fontSize: '0.74rem',
                            color: 'var(--adm-text-muted, #64748b)',
                            marginTop: 2,
                          }}
                        >
                          @{identity.username || c.username || 'user'}
                          {c.category ? ` · ${c.category}` : ''}
                          {c.city ? ` · ${c.city}` : ''}
                          {' · '}
                          {formatIndianDateTime(
                            c.registeredAt,
                            c.registeredAtRaw || c.registered_at
                          )}
                        </div>
                        {(fState.hasRemark || fState.urgency !== 'none') && (
                          <div
                            style={{
                              marginTop: 5,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              flexWrap: 'wrap',
                            }}
                          >
                            {fState.urgency !== 'none' && fState.followUpDate && (
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  fontWeight: 800,
                                  padding: '1px 7px',
                                  borderRadius: 999,
                                  background:
                                    fState.urgency === 'overdue'
                                      ? 'rgba(239, 68, 68, 0.12)'
                                      : fState.urgency === 'today'
                                        ? 'rgba(245, 158, 11, 0.14)'
                                        : 'rgba(99, 102, 241, 0.12)',
                                  color:
                                    fState.urgency === 'overdue'
                                      ? '#ef4444'
                                      : fState.urgency === 'today'
                                        ? '#d97706'
                                        : '#6366f1',
                                }}
                              >
                                📅 {formatIstShort(fState.followUpDate)}
                              </span>
                            )}
                            {fState.latestNote && (
                              <span
                                style={{
                                  fontSize: '0.72rem',
                                  color: 'var(--adm-text-body, #475569)',
                                  maxWidth: 280,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                                title={fState.latestNote}
                              >
                                📝 {fState.latestNote}
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* 2. Contact */}
                      <td>
                        <div
                          style={{
                            fontWeight: 700,
                            color: 'var(--adm-text-primary, #0f172a)',
                            fontFamily:
                              'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                            fontSize: '0.82rem',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          +91 {c.phone}
                        </div>
                        {c.email && (
                          <div
                            style={{
                              fontSize: '0.73rem',
                              color: 'var(--adm-text-muted, #64748b)',
                              marginTop: 2,
                              maxWidth: 200,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={c.email}
                          >
                            {c.email}
                          </div>
                        )}
                      </td>

                      {/* 3. Readiness */}
                      <td>
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                            alignItems: 'flex-start',
                          }}
                        >
                          <span
                            className={`desk-pill ${isProfileDone ? 'pill-emerald' : 'pill-amber'}`}
                            style={{ fontSize: '0.71rem' }}
                          >
                            {isProfileDone ? 'Profile Ready' : 'Profile Incomplete'}
                          </span>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              color: isPaid ? '#059669' : '#d97706',
                            }}
                          >
                            {isPaid
                              ? `Paid (${formatMoney(c.amountPaid || spendableBalance || 0, c.currency)})`
                              : 'Payment Pending'}
                          </span>
                        </div>
                      </td>

                      {/* 4. Live Wallet Balance */}
                      <td>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            flexWrap: 'wrap',
                          }}
                        >
                          <Wallet
                            size={14}
                            color={hasFundsOrSettled ? '#059669' : '#e11d48'}
                            style={{ flexShrink: 0 }}
                          />
                          <span
                            style={{
                              fontWeight: 900,
                              fontSize: '0.96rem',
                              fontVariantNumeric: 'tabular-nums',
                              color: isLowBal
                                ? '#e11d48'
                                : cashBalance > 0
                                  ? '#059669'
                                  : 'var(--adm-text-primary, #0f172a)',
                            }}
                          >
                            {formatMoney(cashBalance, c.currency)}
                          </span>
                          {promoBalance > 0 && (
                            <span
                              className="desk-pill pill-emerald"
                              style={{ fontSize: '0.66rem', fontWeight: 800, padding: '1px 6px' }}
                            >
                              +{formatMoney(promoBalance, c.currency)} Promo
                            </span>
                          )}
                          {isPaidToday && (
                            <span
                              className="desk-pill pill-indigo"
                              style={{ fontSize: '0.66rem', fontWeight: 700, padding: '1px 6px' }}
                            >
                              ✓ Paid Today
                            </span>
                          )}
                        </div>
                        <div
                          style={{
                            fontSize: '0.72rem',
                            color: isLowBal ? '#e11d48' : 'var(--adm-text-muted, #64748b)',
                            fontWeight: 600,
                            marginTop: 2,
                          }}
                        >
                          {runwayDays}d @ {formatMoney(dailyBudget, c.currency)}/d
                          {(c.totalLeadsDispatched || 0) > 0
                            ? ` · ${c.totalLeadsDispatched} leads`
                            : ''}
                        </div>
                      </td>

                      {/* 5. Read-Only Inspect Action */}
                      <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="desk-action-btn"
                          onClick={() => handleOpenDetails(c)}
                        >
                          Details →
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

      {/* Read-Only Slide-Over Client Inspector Drawer (All Customer Details, Zero Edit Actions) */}
      <CleanSlideDrawer
        isOpen={Boolean(selectedCust)}
        onClose={() => setSelectedCust(null)}
        title={selectedCust ? resolveCustomerIdentity(selectedCust).displayName : ''}
        subtitle={
          selectedCust
            ? `@${resolveCustomerIdentity(selectedCust).username || selectedCust.username || 'user'} · +91 ${selectedCust.phone}${selectedCust.city ? ` · ${selectedCust.city}` : ''}`
            : ''
        }
        badge={
          selectedCust && (
            <>
              <span
                className={`desk-pill ${selectedCust.status === 'active' ? 'pill-emerald' : 'pill-rose'}`}
              >
                {selectedCust.status === 'active' ? 'Active' : 'Suspended'}
              </span>
              <span
                className={`desk-pill ${selectedCust.profileStatus === 'complete' || (selectedCust.kycPercent || 0) >= 100 ? 'pill-emerald' : 'pill-amber'}`}
              >
                Profile{' '}
                {selectedCust.profileStatus === 'complete'
                  ? '100%'
                  : `${selectedCust.kycPercent || 25}%`}
              </span>
              {normalizeDisplayAmmCode(selectedCust) && (
                <span className="desk-pill pill-indigo" style={{ fontFamily: 'monospace' }}>
                  {normalizeDisplayAmmCode(selectedCust)}
                </span>
              )}
              <span
                className="desk-pill"
                style={{
                  background: 'var(--adm-bg-muted, #f1f5f9)',
                  color: 'var(--adm-text-muted, #64748b)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <Lock size={10} /> Read-Only
              </span>
            </>
          )
        }
        footer={
          <button
            type="button"
            className="saas-drawer-action-btn primary"
            onClick={() => setSelectedCust(null)}
          >
            Close
          </button>
        }
      >
        {selectedCust && (
          <>
            {/* 1. Wallet & Billing Summary */}
            <div className="saas-drawer-section">
              <div className="saas-drawer-section-title">Wallet &amp; Billing</div>
              <div className="saas-drawer-kv-grid">
                <div>
                  <div className="saas-drawer-kv-label">Live Wallet Balance</div>
                  <div
                    className="saas-drawer-kv-val"
                    style={{
                      fontSize: '1.1rem',
                      fontVariantNumeric: 'tabular-nums',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      flexWrap: 'wrap',
                      color:
                        selectedCust.isDeductedToday ||
                        Number(selectedCust.spendableBalance ?? selectedCust.balance ?? 0) >=
                          Number(selectedCust.dailyPacing || 300)
                          ? '#059669'
                          : '#e11d48',
                    }}
                  >
                    <span>{formatMoney(selectedCust.balance || 0, selectedCust.currency)}</span>
                    {selectedCust.isDeductedToday && (
                      <span
                        className="desk-pill pill-indigo"
                        style={{ fontSize: '0.66rem', fontWeight: 700, padding: '1px 6px' }}
                      >
                        ✓ Paid Today
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="saas-drawer-kv-label">Daily Budget / Runway</div>
                  <div className="saas-drawer-kv-val">
                    {formatMoney(selectedCust.dailyPacing || 300, selectedCust.currency)}/day ({selectedCust.runwayDays || 0} days)
                  </div>
                </div>
                <div>
                  <div className="saas-drawer-kv-label">Total Settled</div>
                  <div className="saas-drawer-kv-val">
                    {formatMoney(selectedCust.amountPaid || selectedCust.balance || 0, selectedCust.currency)}
                  </div>
                </div>
                <div>
                  <div className="saas-drawer-kv-label">Payment Status</div>
                  <div className="saas-drawer-kv-val">
                    {selectedCust.paymentStatus === 'paid' ||
                    Number(selectedCust.spendableBalance ?? selectedCust.balance ?? 0) > 0
                      ? 'Paid'
                      : 'Pending'}
                  </div>
                </div>
                {(selectedCust.promoBalance || 0) > 0 && (
                  <div>
                    <div className="saas-drawer-kv-label">Promotional Credit (Live)</div>
                    <div className="saas-drawer-kv-val" style={{ color: '#059669' }}>
                      +{formatMoney(selectedCust.promoBalance, selectedCust.currency)}
                      {' · '}
                      Total Spendable:{' '}
                      {formatMoney(
                        selectedCust.spendableBalance ??
                          Number(selectedCust.balance || 0) + Number(selectedCust.promoBalance || 0),
                        selectedCust.currency
                      )}
                    </div>
                  </div>
                )}
                <div>
                  <div className="saas-drawer-kv-label">Leads Dispatched</div>
                  <div className="saas-drawer-kv-val">
                    {selectedCust.totalLeadsDispatched ?? drawerLeads.length ?? 0} delivered
                    {(selectedCust.heldLeadsCount || 0) > 0
                      ? ` (${selectedCust.heldLeadsCount} held)`
                      : ''}
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Account & Complete Business Profile Details */}
            <div className="saas-drawer-section">
              <div className="saas-drawer-section-title">Account &amp; Business Details</div>
              <div className="saas-drawer-kv-grid">
                <div>
                  <div className="saas-drawer-kv-label">Customer / Business Name</div>
                  <div className="saas-drawer-kv-val">
                    {resolveCustomerIdentity(selectedCust).displayName}
                  </div>
                </div>
                <div>
                  <div className="saas-drawer-kv-label">Contact Person</div>
                  <div className="saas-drawer-kv-val">
                    {resolveCustomerIdentity(selectedCust).contactPerson}
                  </div>
                </div>
                <div>
                  <div className="saas-drawer-kv-label">Username</div>
                  <div className="saas-drawer-kv-val">@{selectedCust.username || '—'}</div>
                </div>
                <div>
                  <div className="saas-drawer-kv-label">Mobile</div>
                  <div
                    className="saas-drawer-kv-val"
                    style={{
                      fontFamily: 'monospace',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <Phone size={12} color="#059669" />
                    <span>+91 {selectedCust.phone}</span>
                    <button
                      type="button"
                      onClick={() => copyValue(selectedCust.phone, 'phone')}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                        padding: 2,
                        color: 'var(--adm-text-muted, #64748b)',
                      }}
                      title="Copy mobile number"
                    >
                      {copiedKey === 'phone' ? (
                        <Check size={12} color="#059669" />
                      ) : (
                        <Copy size={12} />
                      )}
                    </button>
                  </div>
                </div>
                <div>
                  <div className="saas-drawer-kv-label">Work Email</div>
                  <div
                    className="saas-drawer-kv-val"
                    style={{ wordBreak: 'break-all', display: 'flex', alignItems: 'center', gap: 5 }}
                  >
                    <Mail size={12} />
                    <span>{selectedCust.email || '—'}</span>
                  </div>
                </div>
                <div>
                  <div className="saas-drawer-kv-label">Marketing Code</div>
                  <div
                    className="saas-drawer-kv-val"
                    style={{
                      fontFamily: 'monospace',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <span>{normalizeDisplayAmmCode(selectedCust) || '—'}</span>
                    {normalizeDisplayAmmCode(selectedCust) && (
                      <button
                        type="button"
                        onClick={() =>
                          copyValue(normalizeDisplayAmmCode(selectedCust), 'amm')
                        }
                        style={{
                          border: 'none',
                          background: 'transparent',
                          cursor: 'pointer',
                          padding: 2,
                          color: 'var(--adm-text-muted, #64748b)',
                        }}
                        title="Copy #AMM code"
                      >
                        {copiedKey === 'amm' ? (
                          <Check size={12} color="#059669" />
                        ) : (
                          <Copy size={12} />
                        )}
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <div className="saas-drawer-kv-label">Business Category</div>
                  <div className="saas-drawer-kv-val">{selectedCust.category || '—'}</div>
                </div>
                <div>
                  <div className="saas-drawer-kv-label">Industry</div>
                  <div className="saas-drawer-kv-val">{selectedCust.industry || '—'}</div>
                </div>
                <div>
                  <div className="saas-drawer-kv-label">Location (City / State)</div>
                  <div
                    className="saas-drawer-kv-val"
                    style={{ display: 'flex', alignItems: 'center', gap: 5 }}
                  >
                    <MapPin size={12} />
                    <span>
                      {[selectedCust.city, selectedCust.state, selectedCust.country]
                        .filter(Boolean)
                        .join(', ') || '—'}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="saas-drawer-kv-label">Website</div>
                  <div
                    className="saas-drawer-kv-val"
                    style={{ wordBreak: 'break-all', display: 'flex', alignItems: 'center', gap: 5 }}
                  >
                    <Globe size={12} />
                    <span>{selectedCust.website || '—'}</span>
                  </div>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <div className="saas-drawer-kv-label">Registered At (IST)</div>
                  <div className="saas-drawer-kv-val">
                    {formatIndianDateTime(
                      selectedCust.registeredAt,
                      selectedCust.registeredAtRaw || selectedCust.registered_at
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Profile Verification Checkpoints (Identical to /sales#customers) */}
            <div className="saas-drawer-section">
              <div className="saas-drawer-section-title">Profile Verification</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
                  <CheckCircle2 size={15} color="#059669" /> Mobile Verified (+91{' '}
                  {selectedCust.phone})
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
                  {(selectedCust.kycPercent || 0) >= 50 ? (
                    <CheckCircle2 size={15} color="#059669" />
                  ) : (
                    <Clock size={15} color="#d97706" />
                  )}
                  Business Name &amp; Category ({selectedCust.category || 'Pending'})
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
                  {(selectedCust.kycPercent || 0) >= 75 ? (
                    <CheckCircle2 size={15} color="#059669" />
                  ) : (
                    <Clock size={15} color="#94a3b8" />
                  )}
                  City &amp; Contact Location ({selectedCust.city || 'Pending'})
                </div>
              </div>
            </div>

            {/* 4. Sales Remarks & Follow-Up Notes (Read-Only) */}
            <div className="saas-drawer-section">
              <div
                className="saas-drawer-section-title"
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <FileText size={13} /> Sales Remarks &amp; Follow-Ups (
                {Array.isArray(selectedCust.salesRemarks) ? selectedCust.salesRemarks.length : 0})
              </div>
              {Array.isArray(selectedCust.salesRemarks) &&
              selectedCust.salesRemarks.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {selectedCust.salesRemarks.slice(0, 6).map((rem, idx) => (
                    <div
                      key={rem.remarkId || idx}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 10,
                        border: '1px solid var(--adm-border, #e2e8f0)',
                        background: 'var(--adm-bg-muted, #f8fafc)',
                        fontSize: '0.8rem',
                      }}
                    >
                      <div
                        style={{
                          fontWeight: 600,
                          color: 'var(--adm-text-primary, #0f172a)',
                          lineHeight: 1.45,
                        }}
                      >
                        {rem.note}
                      </div>
                      <div
                        style={{
                          marginTop: 5,
                          fontSize: '0.71rem',
                          color: 'var(--adm-text-muted, #64748b)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 6,
                        }}
                      >
                        <span>By {rem.authorName || 'Sales'}</span>
                        <span>{formatIndianDateTime(rem.createdAt)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted, #64748b)' }}>
                  No Sales remarks logged yet.
                </div>
              )}
            </div>

            {/* 5. Recent Assigned Leads & Wallet Ledger Preview (Read-Only) */}
            <div className="saas-drawer-section">
              <div
                className="saas-drawer-section-title"
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <Layers size={13} /> Recent Assigned Leads ({drawerLeads.length})
              </div>
              {drawerLoadingExtra ? (
                <div style={{ fontSize: '0.79rem', color: 'var(--adm-text-muted, #64748b)' }}>
                  Loading leads...
                </div>
              ) : drawerLeads.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {drawerLeads.slice(0, 5).map((ld) => (
                    <div
                      key={ld.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '7px 10px',
                        borderRadius: 8,
                        border: '1px solid var(--adm-border, #e2e8f0)',
                        fontSize: '0.79rem',
                      }}
                    >
                      <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>
                        {ld.displayPhone || `+91 ${ld.phone}`}
                      </span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted, #64748b)' }}>
                        {formatIndianDateTime(ld.createdAt, ld.createdAtRaw)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted, #64748b)' }}>
                  No leads dispatched to this client yet.
                </div>
              )}
            </div>

            {drawerTxs.length > 0 && (
              <div className="saas-drawer-section">
                <div
                  className="saas-drawer-section-title"
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <Wallet size={13} /> Recent Wallet Activity ({drawerTxs.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {drawerTxs.slice(0, 5).map((tx) => (
                    <div
                      key={tx.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        padding: '7px 10px',
                        borderRadius: 8,
                        border: '1px solid var(--adm-border, #e2e8f0)',
                        fontSize: '0.78rem',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 700,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {tx.description || tx.method || tx.type}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--adm-text-muted, #64748b)' }}>
                          {formatIndianDateTime(tx.createdAt)}
                        </div>
                      </div>
                      <span
                        style={{
                          fontWeight: 800,
                          color: String(tx.type).toLowerCase() === 'debit' ? '#e11d48' : '#059669',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {String(tx.type).toLowerCase() === 'debit' ? '-' : '+'}
                        {formatMoney(tx.amount, selectedCust.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </CleanSlideDrawer>
    </div>
  );
}
