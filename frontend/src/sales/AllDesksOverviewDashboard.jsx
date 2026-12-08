import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  Layers,
  CreditCard,
  Wallet,
  Phone,
  MessageSquare,
  RefreshCw,
  Send,
  FileText,
  ArrowRight,
  Calendar,
} from 'lucide-react';
import crmApi from '../services/crmApi';
import { formatIndianDateTime, resolveCustomerIdentity } from './OperationalDesksViews';
import { synthesizeMasterTransactions } from './MasterTransactionLogsDesk';
import SalesRegisterCustomerModal from './SalesRegisterCustomerModal';
import SalesCustomerRemarkModal, {
  SalesRemarkInlineBadge,
  getCustomerFollowUpState,
} from './SalesCustomerRemarkModal';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(val || 0));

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

const getIstTodayKey = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

const getIstDateKey = (rawDate) => {
  if (!rawDate) return '';
  const d = rawDate instanceof Date ? rawDate : new Date(rawDate);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
};

const parseTimestampMs = (rawPrimary, fallback) => {
  for (const val of [rawPrimary, fallback]) {
    if (!val) continue;
    const d = val instanceof Date ? val : new Date(val);
    if (!Number.isNaN(d.getTime())) return d.getTime();
  }
  return 0;
};

const isTestRecord = (rec) => {
  if (!rec) return false;
  const u = String(rec.username || rec.customerUsername || '')
    .toLowerCase()
    .replace(/^@/, '')
    .trim();
  const p = String(rec.phone || rec.customerPhone || '')
    .replace(/\D/g, '')
    .slice(-10);
  const e = String(rec.email || '').toLowerCase().trim();
  const n = String(
    rec.companyName || rec.company || rec.name || rec.contactPerson || ''
  )
    .toLowerCase()
    .trim();
  const id = String(rec.id || rec.customerId || '').toLowerCase().trim();

  if (u === 'abc' || u === 'xxx') return true;
  if (p === '7383198428' || p === '1111111111') return true;
  if (e === 'aviralshukla2612@gmail.com') return true;
  if (n === 'abc' || n === 'xxx') return true;
  if (id.includes('7383198428') || id.includes('1111111111')) return true;
  return false;
};

/**
 * Clean Stripe / Linear style Sales Command Center.
 * 100% live MongoDB metrics synchronized with /sales#customers, /sales#leads,
 * /sales#transactions, and /sales#active-schedule.
 */
export default function AllDesksOverviewDashboard({
  customers = [],
  setCustomers,
  leads: propLeads = [],
  setLeads: setPropLeads,
  verifications = [],
  setVerifications,
  invoices = [],
  setInvoices,
  allTransactions = [],
  failedTxCount = 0,
  queries = [],
  setQueries,
  navigateToDesk,
  onRefresh,
}) {
  const [localLeads, setLocalLeads] = useState(() =>
    Array.isArray(propLeads) ? propLeads : []
  );
  const [localTransactions, setLocalTransactions] = useState(() =>
    Array.isArray(allTransactions) ? allTransactions : []
  );
  const [localFailedCount, setLocalFailedCount] = useState(Number(failedTxCount || 0));
  const [scheduleSummary, setScheduleSummary] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [remarkCust, setRemarkCust] = useState(null);
  const [isRegisterUserOpen, setIsRegisterUserOpen] = useState(false);

  // Keep local state in sync when parent SalesExecutiveDashboard hydrates from /api/state
  useEffect(() => {
    if (Array.isArray(propLeads) && propLeads.length > 0) {
      setLocalLeads(propLeads);
    }
  }, [propLeads]);

  useEffect(() => {
    if (Array.isArray(allTransactions) && allTransactions.length > 0) {
      setLocalTransactions(allTransactions);
    }
  }, [allTransactions]);

  useEffect(() => {
    setLocalFailedCount(Number(failedTxCount || 0));
  }, [failedTxCount]);

  const handleOverviewRemarkUpdated = (updatedCust) => {
    if (!updatedCust) return;
    if (typeof setCustomers === 'function') {
      setCustomers((prev) =>
        prev.map((item) =>
          item.id === updatedCust.id || item.phone === updatedCust.phone
            ? { ...item, ...updatedCust }
            : item
        )
      );
    }
    setRemarkCust((prev) =>
      prev && (prev.id === updatedCust.id || prev.phone === updatedCust.phone)
        ? { ...prev, ...updatedCust }
        : prev
    );
  };

  const handleRefreshData = useCallback(
    async (silent = false) => {
      if (!silent) setIsRefreshing(true);
      try {
        const todayIst = getIstTodayKey();
        const [fresh, schedRes] = await Promise.all([
          crmApi.syncStateFromPostgres({ force: true, noCache: true }),
          crmApi.getActiveDeliverySchedule({ date: todayIst }).catch(() => null),
        ]);

        if (fresh) {
          if (Array.isArray(fresh.customers) && typeof setCustomers === 'function') {
            setCustomers(fresh.customers.filter((c) => !isTestRecord(c)));
          }
          if (Array.isArray(fresh.verifications) && typeof setVerifications === 'function') {
            setVerifications(fresh.verifications.filter((v) => !isTestRecord(v)));
          }
          if (Array.isArray(fresh.payments) && typeof setInvoices === 'function') {
            setInvoices(fresh.payments);
          }
          if (Array.isArray(fresh.leads)) {
            setLocalLeads(fresh.leads);
            if (typeof setPropLeads === 'function') setPropLeads(fresh.leads);
          }
          if (Array.isArray(fresh.allTransactions)) {
            const cleanTx = fresh.allTransactions.filter(
              (t) =>
                !String(t.id).startsWith('tx_reg_') && !String(t.ref).startsWith('PAY-REG-')
            );
            setLocalTransactions(cleanTx);
          }
          if (Array.isArray(fresh.failedTransactions)) {
            setLocalFailedCount(fresh.failedTransactions.length);
          }
          if (Array.isArray(fresh.queries) && typeof setQueries === 'function') {
            setQueries(fresh.queries);
          }
        }

        if (schedRes && schedRes.ok && schedRes.summary) {
          setScheduleSummary(schedRes.summary);
        }

        setLastSyncedAt(
          new Date().toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
          })
        );

        if (!silent && typeof onRefresh === 'function') {
          await onRefresh();
        }
      } catch (_) {
      } finally {
        if (!silent) setIsRefreshing(false);
      }
    },
    [onRefresh, setCustomers, setInvoices, setPropLeads, setQueries, setVerifications]
  );

  // Live sync on mount, 15s poll while visible, and instant refresh on focus / SSE wallet/lead updates
  useEffect(() => {
    handleRefreshData(false);

    const poll = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      handleRefreshData(true);
    }, 15000);

    const handleLiveEvent = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      handleRefreshData(true);
    };

    const handleLeadAdded = (e) => {
      const newLead = e?.detail;
      if (newLead && newLead.id) {
        setLocalLeads((prev) => [newLead, ...prev.filter((l) => l.id !== newLead.id)]);
      }
    };

    const handlePostgresSynced = (e) => {
      const state = e?.detail;
      if (!state) return;
      if (Array.isArray(state.leads)) setLocalLeads(state.leads);
      if (Array.isArray(state.allTransactions)) {
        setLocalTransactions(
          state.allTransactions.filter(
            (t) =>
              !String(t.id).startsWith('tx_reg_') && !String(t.ref).startsWith('PAY-REG-')
          )
        );
      }
      if (Array.isArray(state.failedTransactions)) {
        setLocalFailedCount(state.failedTransactions.length);
      }
    };

    window.addEventListener('focus', handleLiveEvent);
    window.addEventListener('admafia:live-wallet-update', handleLiveEvent);
    window.addEventListener('growthline_lead_added', handleLeadAdded);
    window.addEventListener('growthline_payment_recorded', handleLiveEvent);
    window.addEventListener('growthline_payment_deleted', handleLiveEvent);
    window.addEventListener('growthline_customer_registered', handleLiveEvent);
    window.addEventListener('growthline_failed_tx_updated', handleLiveEvent);
    window.addEventListener('growthline_postgres_synced', handlePostgresSynced);
    document.addEventListener('visibilitychange', handleLiveEvent);

    return () => {
      clearInterval(poll);
      window.removeEventListener('focus', handleLiveEvent);
      window.removeEventListener('admafia:live-wallet-update', handleLiveEvent);
      window.removeEventListener('growthline_lead_added', handleLeadAdded);
      window.removeEventListener('growthline_payment_recorded', handleLiveEvent);
      window.removeEventListener('growthline_payment_deleted', handleLiveEvent);
      window.removeEventListener('growthline_customer_registered', handleLiveEvent);
      window.removeEventListener('growthline_failed_tx_updated', handleLiveEvent);
      window.removeEventListener('growthline_postgres_synced', handlePostgresSynced);
      document.removeEventListener('visibilitychange', handleLiveEvent);
    };
  }, [handleRefreshData]);

  // Clean non-test collections
  const realCustomers = useMemo(
    () => (customers || []).filter((c) => !isTestRecord(c)),
    [customers]
  );

  const customerLookup = useMemo(() => {
    const byId = new Map();
    const byPhone = new Map();
    for (const c of realCustomers) {
      if (c.id) byId.set(String(c.id), c);
      const ph = String(c.phone || '').replace(/\D/g, '').slice(-10);
      if (ph) byPhone.set(ph, c);
    }
    return { byId, byPhone };
  }, [realCustomers]);

  const realLeads = useMemo(() => {
    const raw = localLeads.length > 0 ? localLeads : propLeads || [];
    return raw.filter((l) => !isTestRecord(l));
  }, [localLeads, propLeads]);

  const masterTransactions = useMemo(() => {
    const merged = synthesizeMasterTransactions(
      localTransactions.length > 0 ? localTransactions : allTransactions,
      realCustomers,
      invoices
    );
    return merged.filter((t) => !isTestRecord(t));
  }, [localTransactions, allTransactions, realCustomers, invoices]);

  // Authoritative KPI & Queue calculations (100% consistent with sibling desks)
  const stats = useMemo(() => {
    const todayIst = getIstTodayKey();

    // 1. Clients & Wallets
    const totalClients = realCustomers.length;
    let todaySignups = 0;
    let paidClients = 0;
    let incompleteProfiles = 0;
    let fundedClients = 0;
    let lowBalanceClients = 0;
    let totalWalletReserves = 0;
    let totalPromoReserves = 0;
    let overdueFollowUps = 0;
    let todayFollowUps = 0;

    for (const c of realCustomers) {
      const regKey = getIstDateKey(c.registeredAtRaw || c.registered_at || c.registeredAt);
      if (regKey === todayIst) todaySignups++;

      const isComplete =
        c.profileStatus === 'complete' ||
        c.profile_status === 'complete' ||
        Number(c.kycPercent || 0) >= 100 ||
        c.verified === true;
      if (!isComplete) incompleteProfiles++;

      const cashBal = Number(c.balance ?? c.walletBalance ?? 0);
      const promoBal = Number(c.promoBalance || 0);
      const spendable = Number(c.spendableBalance ?? cashBal + promoBal);
      const pacing = Number(c.dailyPacing || c.dailyAdSpend || 300);
      const isPaidToday = Boolean(c.isDeductedToday);

      totalWalletReserves += cashBal;
      totalPromoReserves += promoBal;

      if (c.paymentStatus === 'paid' || spendable > 0 || Number(c.amountPaid || 0) > 0) {
        paidClients++;
      }

      if (isPaidToday || spendable >= pacing) {
        fundedClients++;
      } else {
        lowBalanceClients++;
      }

      const f = getCustomerFollowUpState(c);
      if (f.urgency === 'overdue') overdueFollowUps++;
      else if (f.urgency === 'today') todayFollowUps++;
    }

    // 2. Leads (Strictly separate Delivered vs Held Line-Up)
    const deliveredLeads = [];
    let heldLeadsCount = 0;
    let todayDeliveredLeads = 0;
    let unreadLeads = 0;

    for (const l of realLeads) {
      const isHeld = Boolean(l.isHeld || l.deliveryStatus === 'held');
      if (isHeld) {
        heldLeadsCount++;
        continue;
      }
      deliveredLeads.push(l);
      const isRead = Boolean(l.read || l.is_read || l.status === 'read');
      if (!isRead) unreadLeads++;
      const lKey = getIstDateKey(l.createdAtRaw || l.created_at || l.capturedAtRaw || l.createdAt);
      if (lKey === todayIst) todayDeliveredLeads++;
    }

    // 3. Revenue Settled & Failed Recovery (Reconciled with /sales#transactions)
    let totalRevenue = 0;
    let todayRevenue = 0;
    let settledCount = 0;
    let failedFromMasterCount = 0;
    let failedVolume = 0;

    for (const t of masterTransactions) {
      const amt = Number(t.amount || 0);
      const s = String(t.status || '').toLowerCase();
      const descLower = String(t.description || '').toLowerCase();
      const typeLabelLower = String(t.typeLabel || '').toLowerCase();
      const refLower = String(t.ref || '').toLowerCase();
      const isDebit =
        t.type === 'daily_burn' ||
        typeLabelLower.includes('debit') ||
        descLower.includes('auto-debit');
      const isNonRevenueCredit =
        t.type === 'refund' ||
        descLower.includes('promo') ||
        descLower.includes('launch200') ||
        descLower.includes('free trial') ||
        descLower.includes('unbook') ||
        descLower.includes('slot cancel') ||
        descLower.includes('returned to wallet') ||
        descLower.includes('rollover') ||
        refLower.startsWith('promo-') ||
        refLower.startsWith('unbook-') ||
        refLower.startsWith('rollover-');

      if (!isDebit && !isNonRevenueCredit && (s === 'verified' || s === 'paid' || s === 'settled')) {
        totalRevenue += amt;
        settledCount++;
        const txKey = getIstDateKey(t.createdAt || t.createdAtRaw || t.date);
        if (txKey === todayIst) todayRevenue += amt;
      } else if (s === 'failed') {
        failedFromMasterCount++;
        failedVolume += amt;
      }
    }

    const effectiveFailedCount =
      localFailedCount > 0 ? localFailedCount : failedFromMasterCount;

    // 4. Support Tickets
    const openTickets = (queries || []).filter(
      (q) => q.status === 'open' || q.status === 'pending'
    ).length;

    // 5. Today / Tomorrow Delivery Schedule from /api/ops/active-schedule
    const scheduledTodayCount = scheduleSummary ? Number(scheduleSummary.scheduledClientsCount || 0) : null;
    const scheduledTomorrowCount = scheduleSummary
      ? Number(scheduleSummary.tomorrowScheduledCount || 0)
      : null;
    const scheduledTodayBudget = scheduleSummary
      ? Number(scheduleSummary.totalScheduledBudget || 0)
      : 0;
    const zeroLeadActiveClients = scheduleSummary
      ? Number(scheduleSummary.zeroLeadActiveClientsCount || 0)
      : 0;

    const effectiveHeldCount = Math.max(
      heldLeadsCount,
      Number(scheduleSummary?.totalHeldLeadsCount || 0)
    );

    return {
      totalClients,
      todaySignups,
      paidClients,
      incompleteProfiles,
      fundedClients,
      lowBalanceClients,
      totalWalletReserves,
      totalPromoReserves,
      followUpsDue: overdueFollowUps + todayFollowUps,
      overdueFollowUps,
      todayFollowUps,
      deliveredLeadsCount: deliveredLeads.length,
      todayDeliveredLeads,
      unreadLeads,
      heldLeadsCount: effectiveHeldCount,
      totalRevenue,
      todayRevenue,
      settledCount,
      failedCount: effectiveFailedCount,
      failedVolume,
      openTickets,
      scheduledTodayCount,
      scheduledTomorrowCount,
      scheduledTodayBudget,
      zeroLeadActiveClients,
    };
  }, [realCustomers, realLeads, masterTransactions, queries, localFailedCount, scheduleSummary]);

  // Top 6 Latest Delivered Leads (sorted newest-first, never held)
  const recentLeads = useMemo(() => {
    return realLeads
      .filter((l) => !(l.isHeld || l.deliveryStatus === 'held'))
      .slice()
      .sort(
        (a, b) =>
          parseTimestampMs(b.createdAtRaw || b.created_at || b.capturedAtRaw, b.createdAt) -
          parseTimestampMs(a.createdAtRaw || a.created_at || a.capturedAtRaw, a.createdAt)
      )
      .slice(0, 6);
  }, [realLeads]);

  // Top 5 Most Recently Registered Clients (explicitly sorted newest-first)
  const recentClients = useMemo(() => {
    return realCustomers
      .slice()
      .sort(
        (a, b) =>
          parseTimestampMs(b.registeredAtRaw || b.registered_at, b.registeredAt) -
          parseTimestampMs(a.registeredAtRaw || a.registered_at, a.registeredAt)
      )
      .slice(0, 5);
  }, [realCustomers]);

  const scheduleCountLabel =
    stats.scheduledTodayCount === null
      ? 'Syncing...'
      : `${stats.scheduledTodayCount} Today · ${stats.scheduledTomorrowCount ?? 0} Tmrw`;

  const scheduleDesc =
    stats.scheduledTodayCount === null
      ? 'Loading live daily schedule & client delivery budgets'
      : stats.scheduledTodayCount > 0
        ? `${formatINR(stats.scheduledTodayBudget)} scheduled today${
            stats.zeroLeadActiveClients > 0
              ? ` · ${stats.zeroLeadActiveClients} awaiting leads`
              : ' · all active clients receiving leads'
          }`
        : stats.scheduledTomorrowCount > 0
          ? `0 scheduled today · ${stats.scheduledTomorrowCount} booked for tomorrow`
          : 'No clients scheduled for today or tomorrow yet';

  const actionQueue = [
    {
      id: 'schedule',
      title: 'Today & Tomorrow Delivery Schedule',
      desc: scheduleDesc,
      countLabel: scheduleCountLabel,
      tone:
        stats.zeroLeadActiveClients > 0
          ? '#d97706'
          : (stats.scheduledTodayCount || 0) > 0
            ? '#4f46e5'
            : '#059669',
      bg:
        stats.zeroLeadActiveClients > 0
          ? 'rgba(217, 119, 6, 0.12)'
          : (stats.scheduledTodayCount || 0) > 0
            ? 'rgba(79, 70, 229, 0.1)'
            : 'rgba(5, 150, 105, 0.1)',
      onClick: () => navigateToDesk('active_schedule', '#active-schedule'),
    },
    {
      id: 'failed_recovery',
      title: 'Failed Payment Recovery',
      desc:
        stats.failedCount > 0
          ? `${formatINR(stats.failedVolume)} across declined or dropped checkouts`
          : 'No failed checkouts awaiting recovery',
      countLabel: `${stats.failedCount}`,
      tone: stats.failedCount > 0 ? '#e11d48' : '#059669',
      bg: stats.failedCount > 0 ? 'rgba(225, 29, 72, 0.1)' : 'rgba(5, 150, 105, 0.1)',
      onClick: () => navigateToDesk('transactions', '#failed-transactions'),
    },
    {
      id: 'held_leads',
      title: 'Held Leads in Line-Up',
      desc:
        stats.heldLeadsCount > 0
          ? 'Buyer enquiries parked until client tops up wallet'
          : 'No enquiries currently parked in Line-Up archive',
      countLabel: `${stats.heldLeadsCount}`,
      tone: stats.heldLeadsCount > 0 ? '#d97706' : '#059669',
      bg: stats.heldLeadsCount > 0 ? 'rgba(217, 119, 6, 0.12)' : 'rgba(5, 150, 105, 0.1)',
      onClick: () => navigateToDesk('leads', '#leads'),
    },
    {
      id: 'followups',
      title: 'Client Follow-Ups Due',
      desc:
        stats.followUpsDue > 0
          ? `${stats.overdueFollowUps} overdue · ${stats.todayFollowUps} scheduled for today`
          : 'All sales follow-up reminders are up to date',
      countLabel: `${stats.followUpsDue}`,
      tone: stats.followUpsDue > 0 ? '#d97706' : '#059669',
      bg: stats.followUpsDue > 0 ? 'rgba(217, 119, 6, 0.12)' : 'rgba(5, 150, 105, 0.1)',
      onClick: () => navigateToDesk('customers', '#customers'),
    },
    {
      id: 'low_wallets',
      title: 'Low Balance Wallets',
      desc:
        stats.lowBalanceClients > 0
          ? 'Unsettled clients below 1 day of lead budget — pitch top-up'
          : 'All active client wallets are funded or settled today',
      countLabel: `${stats.lowBalanceClients}`,
      tone: stats.lowBalanceClients > 0 ? '#e11d48' : '#059669',
      bg: stats.lowBalanceClients > 0 ? 'rgba(225, 29, 72, 0.1)' : 'rgba(5, 150, 105, 0.1)',
      onClick: () => navigateToDesk('customers', '#wallets'),
    },
    {
      id: 'incomplete',
      title: 'Incomplete Profiles',
      desc:
        stats.incompleteProfiles > 0
          ? 'Accounts below 100% profile completion before lead delivery'
          : 'Every registered client profile is 100% complete',
      countLabel: `${stats.incompleteProfiles}`,
      tone: stats.incompleteProfiles > 0 ? '#d97706' : '#059669',
      bg: stats.incompleteProfiles > 0 ? 'rgba(217, 119, 6, 0.12)' : 'rgba(5, 150, 105, 0.1)',
      onClick: () => navigateToDesk('customers', '#profiles'),
    },
    {
      id: 'tickets',
      title: 'Open Support Tickets',
      desc:
        stats.openTickets > 0
          ? 'Customer support queries waiting for a sales reply'
          : 'All customer support tickets resolved',
      countLabel: `${stats.openTickets}`,
      tone: stats.openTickets > 0 ? '#e11d48' : '#059669',
      bg: stats.openTickets > 0 ? 'rgba(225, 29, 72, 0.1)' : 'rgba(5, 150, 105, 0.1)',
      onClick: () => navigateToDesk('queries', '#queries'),
    },
  ];

  return (
    <div className="desk-page-container" style={{ paddingBottom: 48 }}>
      {/* 1. CLEAN COMMAND HEADER WITH LIVE SYNC INDICATOR */}
      <div className="saas-page-head">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1>Sales Overview</h1>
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
              Live Data {lastSyncedAt ? `· ${lastSyncedAt}` : ''}
            </span>
          </div>
          <p>
            Real-time MongoDB summary of registered clients, delivered leads, wallet reserves, settled revenue, and today&apos;s queues.
          </p>
        </div>

        <div className="saas-page-actions">
          <button
            type="button"
            className="saas-drawer-action-btn"
            onClick={() => handleRefreshData(false)}
            disabled={isRefreshing}
          >
            <RefreshCw size={14} className={isRefreshing ? 'spin' : ''} />
            <span>{isRefreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            className="saas-drawer-action-btn primary"
            onClick={() => navigateToDesk('leads', '#groups')}
          >
            <Send size={14} />
            <span>Send Leads</span>
          </button>
        </div>
      </div>

      {/* 2. 4 ACCURATE CLICKABLE KPI CARDS */}
      <div className="saas-kpi-strip">
        <button
          type="button"
          className="saas-kpi-card"
          onClick={() => navigateToDesk('customers', '#customers')}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Total Clients</span>
            <span
              className="saas-kpi-icon"
              style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}
            >
              <Users size={15} />
            </span>
          </div>
          <div className="saas-kpi-val">{stats.totalClients}</div>
          <div className="saas-kpi-meta">
            <span>
              {stats.paidClients} paid · {stats.incompleteProfiles} incomplete
              {stats.todaySignups > 0 ? ` · +${stats.todaySignups} today` : ''}
            </span>
            <ArrowRight size={13} />
          </div>
        </button>

        <button
          type="button"
          className="saas-kpi-card"
          onClick={() => navigateToDesk('leads', '#leads')}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Leads Delivered</span>
            <span
              className="saas-kpi-icon"
              style={{ background: 'rgba(2, 132, 199, 0.1)', color: '#0284c7' }}
            >
              <Layers size={15} />
            </span>
          </div>
          <div className="saas-kpi-val">{stats.deliveredLeadsCount}</div>
          <div className="saas-kpi-meta">
            <span style={{ color: stats.unreadLeads > 0 ? '#d97706' : '#059669', fontWeight: 700 }}>
              {stats.todayDeliveredLeads} today · {stats.unreadLeads} unread
              {stats.heldLeadsCount > 0 ? ` · ${stats.heldLeadsCount} held` : ''}
            </span>
            <ArrowRight size={13} />
          </div>
        </button>

        <button
          type="button"
          className="saas-kpi-card"
          onClick={() => navigateToDesk('customers', '#wallets')}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Client Wallets</span>
            <span
              className="saas-kpi-icon"
              style={{ background: 'rgba(5, 150, 105, 0.1)', color: '#059669' }}
            >
              <Wallet size={15} />
            </span>
          </div>
          <div className="saas-kpi-val">{formatINR(stats.totalWalletReserves)}</div>
          <div className="saas-kpi-meta">
            <span
              style={{
                color: stats.lowBalanceClients > 0 ? '#e11d48' : '#059669',
                fontWeight: 700,
              }}
            >
              {stats.fundedClients} funded · {stats.lowBalanceClients} low
              {stats.totalPromoReserves > 0
                ? ` · +${formatINR(stats.totalPromoReserves)} promo`
                : ''}
            </span>
            <ArrowRight size={13} />
          </div>
        </button>

        <button
          type="button"
          className="saas-kpi-card"
          onClick={() => navigateToDesk('transactions', '#transactions')}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Revenue Settled</span>
            <span
              className="saas-kpi-icon"
              style={{ background: 'rgba(37, 99, 235, 0.1)', color: '#2563eb' }}
            >
              <CreditCard size={15} />
            </span>
          </div>
          <div className="saas-kpi-val">{formatINR(stats.totalRevenue)}</div>
          <div className="saas-kpi-meta">
            <span>
              {stats.settledCount} paid receipts
              {stats.todayRevenue > 0 ? ` · +${formatINR(stats.todayRevenue)} today` : ''}
            </span>
            <ArrowRight size={13} />
          </div>
        </button>
      </div>

      {/* 3. SPLIT COMMAND CENTER: LATEST DELIVERED LEADS (LEFT) + PRIORITY ACTION QUEUE (RIGHT) */}
      <div className="saas-split-2col">
        {/* Left: Compact Latest 6 Delivered Leads */}
        <div className="saas-card">
          <div className="saas-card-head">
            <div>
              <h3>Latest Delivered Leads</h3>
              <div className="saas-card-head-sub">
                Most recent verified buyer phone numbers dispatched to clients
              </div>
            </div>
            <button
              type="button"
              className="saas-link-btn"
              onClick={() => navigateToDesk('leads', '#leads')}
            >
              View all ({stats.deliveredLeadsCount}) <ArrowRight size={13} />
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table
              className="desk-table saas-compact-table"
              style={{ width: '100%', borderCollapse: 'collapse' }}
            >
              <thead>
                <tr>
                  <th>Buyer Phone</th>
                  <th>Client</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Quick Action</th>
                </tr>
              </thead>
              <tbody>
                {recentLeads.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      style={{
                        textAlign: 'center',
                        padding: '28px 14px',
                        color: 'var(--saas-text-muted)',
                      }}
                    >
                      No delivered leads yet.
                    </td>
                  </tr>
                ) : (
                  recentLeads.map((l) => {
                    const rawDigits = String(l.phone || l.name || '')
                      .replace(/\D/g, '')
                      .slice(-10);
                    const cleanPhone =
                      rawDigits.length === 10 ? `+91 ${rawDigits}` : l.phone || l.name || '—';
                    const matchedCust =
                      (l.customerId && customerLookup.byId.get(String(l.customerId))) ||
                      (l.customerPhone &&
                        customerLookup.byPhone.get(
                          String(l.customerPhone).replace(/\D/g, '').slice(-10)
                        )) ||
                      null;
                    const assignedClient = matchedCust
                      ? resolveCustomerIdentity(matchedCust, realCustomers).displayName
                      : l.company || l.assignedCompany || l.customerCompanyName || 'Client';
                    const isRead = Boolean(l.read || l.is_read || l.status === 'read');

                    return (
                      <tr key={l.id}>
                        <td>
                          <div
                            style={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              fontSize: '0.86rem',
                              color: 'var(--saas-text)',
                            }}
                          >
                            {cleanPhone}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--saas-text-muted)' }}>
                            {l.createdAt || l.time || l.createdAtRaw
                              ? formatIndianDateTime(
                                  l.createdAt || l.time,
                                  l.createdAtRaw || l.created_at || l.capturedAtRaw
                                )
                              : '—'}
                          </div>
                        </td>
                        <td>
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: '0.84rem',
                              color: 'var(--saas-text)',
                            }}
                          >
                            {assignedClient}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--saas-text-muted)' }}>
                            {l.category || matchedCust?.category || 'General'}
                          </div>
                        </td>
                        <td>
                          <span
                            className={`desk-pill ${isRead ? 'pill-emerald' : 'pill-amber'}`}
                            style={{ fontSize: '0.7rem' }}
                          >
                            {isRead ? 'Read' : 'Unread'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {rawDigits.length === 10 ? (
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              <a
                                href={`tel:+91${rawDigits}`}
                                className="desk-action-btn"
                                style={{
                                  padding: '4px 8px',
                                  fontSize: '0.72rem',
                                  textDecoration: 'none',
                                }}
                              >
                                <Phone size={12} /> Call
                              </a>
                              <a
                                href={`https://wa.me/91${rawDigits}`}
                                target="_blank"
                                rel="noreferrer"
                                className="desk-action-btn"
                                style={{
                                  padding: '4px 8px',
                                  fontSize: '0.72rem',
                                  textDecoration: 'none',
                                  color: '#059669',
                                }}
                              >
                                <MessageSquare size={12} /> WA
                              </a>
                            </div>
                          ) : (
                            <span style={{ fontSize: '0.74rem', color: 'var(--saas-text-muted)' }}>
                              —
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Live Priority Action Queue */}
        <div className="saas-card">
          <div className="saas-card-head">
            <div>
              <h3>Needs Attention Today</h3>
              <div className="saas-card-head-sub">
                Live queue counts — click any row to jump straight there
              </div>
            </div>
            <Calendar size={15} style={{ color: 'var(--saas-text-muted)' }} />
          </div>

          <div className="saas-queue-list">
            {actionQueue.map((item) => (
              <button
                key={item.id}
                type="button"
                className="saas-queue-row"
                onClick={item.onClick}
              >
                <div className="saas-queue-left">
                  <span className="saas-queue-dot" style={{ background: item.tone }} />
                  <div style={{ minWidth: 0 }}>
                    <div className="saas-queue-title">{item.title}</div>
                    <div className="saas-queue-desc">{item.desc}</div>
                  </div>
                </div>
                <div className="saas-queue-right">
                  <span
                    className="saas-count-pill"
                    style={{ background: item.bg, color: item.tone }}
                  >
                    {item.countLabel}
                  </span>
                  <ArrowRight size={14} style={{ color: 'var(--saas-text-muted)' }} />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4. COMPACT RECENT CLIENTS STRIP (Top 5 Most Recent) */}
      <div className="saas-card">
        <div className="saas-card-head">
          <div>
            <h3>Recent Clients</h3>
            <div className="saas-card-head-sub">
              Latest 5 registered businesses with live wallet balance &amp; quick remark
            </div>
          </div>
          <button
            type="button"
            className="saas-link-btn"
            onClick={() => navigateToDesk('customers', '#customers')}
          >
            Open Clients ({stats.totalClients}) <ArrowRight size={13} />
          </button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="desk-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th>Client</th>
                <th>Phone</th>
                <th>City</th>
                <th>Live Wallet</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {recentClients.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    style={{
                      textAlign: 'center',
                      padding: '24px 14px',
                      color: 'var(--saas-text-muted)',
                    }}
                  >
                    No clients registered yet.
                  </td>
                </tr>
              ) : (
                recentClients.map((c) => {
                  const identity = resolveCustomerIdentity(c, realCustomers);
                  const cleanPhone = String(c.phone || '').replace(/\D/g, '').slice(-10);
                  const cashBal = Number(c.balance ?? c.walletBalance ?? 0);
                  const promoBal = Number(c.promoBalance || 0);
                  const spendable = Number(c.spendableBalance ?? cashBal + promoBal);
                  const pacing = Number(c.dailyPacing || c.dailyAdSpend || 300);
                  const hasFundsOrSettled = Boolean(c.isDeductedToday) || spendable >= pacing;

                  return (
                    <tr key={c.id}>
                      <td>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: '0.86rem',
                            color: 'var(--saas-text)',
                          }}
                        >
                          {identity.displayName}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--saas-text-muted)' }}>
                          {identity.username ? `@${identity.username}` : identity.contactPerson}
                          {c.registeredAt || c.registeredAtRaw
                            ? ` · ${formatIndianDateTime(
                                c.registeredAt,
                                c.registeredAtRaw || c.registered_at
                              )}`
                            : ''}
                        </div>
                        <SalesRemarkInlineBadge customer={c} onOpen={setRemarkCust} />
                      </td>
                      <td style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.82rem' }}>
                        +91 {cleanPhone || c.phone}
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--saas-text-secondary)' }}>
                        {c.city || '—'}
                      </td>
                      <td>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span
                            style={{
                              fontWeight: 800,
                              fontSize: '0.88rem',
                              fontVariantNumeric: 'tabular-nums',
                              color: hasFundsOrSettled ? '#059669' : '#e11d48',
                            }}
                          >
                            {formatMoney(cashBal, c.currency)}
                          </span>
                          {promoBal > 0 && (
                            <span
                              className="desk-pill pill-emerald"
                              style={{ fontSize: '0.66rem', padding: '1px 6px' }}
                            >
                              +{formatMoney(promoBal, c.currency)} Promo
                            </span>
                          )}
                          {c.isDeductedToday && (
                            <span
                              className="desk-pill pill-indigo"
                              style={{ fontSize: '0.66rem', padding: '1px 6px' }}
                            >
                              ✓ Paid Today
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="desk-action-btn"
                          onClick={() => setRemarkCust(c)}
                          style={{
                            padding: '4px 10px',
                            fontSize: '0.74rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <FileText size={12} /> Remark
                          {getCustomerFollowUpState(c).count > 0
                            ? ` (${getCustomerFollowUpState(c).count})`
                            : ''}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <SalesCustomerRemarkModal
        customer={remarkCust}
        onClose={() => setRemarkCust(null)}
        onCustomerUpdated={handleOverviewRemarkUpdated}
      />

      <SalesRegisterCustomerModal
        isOpen={isRegisterUserOpen}
        onClose={() => setIsRegisterUserOpen(false)}
        onCustomerCreated={(newCust) => {
          if (typeof setCustomers === 'function' && newCust) {
            setCustomers((prev) => [
              newCust,
              ...prev.filter((c) => c.id !== newCust.id && c.phone !== newCust.phone),
            ]);
          }
        }}
      />
    </div>
  );
}
