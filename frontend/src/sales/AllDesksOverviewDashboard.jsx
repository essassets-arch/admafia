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
  UserPlus,
  ArrowRight,
  Calendar,
} from 'lucide-react';
import crmApi from '../services/crmApi';
import { DEFAULT_DESK_LEADS, formatIndianDateTime, resolveCustomerIdentity } from './OperationalDesksViews';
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
  }).format(val || 0);

/**
 * Clean Stripe / Linear style Sales Command Center.
 * Answers 3 questions in 5 seconds: Pulse (4 clickable KPIs), Urgency (Today's Action Queue),
 * and Live Activity (Compact top 6 leads + top 5 recent clients — zero 4-table mega-dump!).
 */
export default function AllDesksOverviewDashboard({
  customers = [],
  setCustomers,
  verifications = [],
  setVerifications,
  invoices = [],
  setInvoices,
  queries = [],
  setQueries,
  navigateToDesk,
  onRefresh,
}) {
  const [leads, setLeads] = useState(() => {
    try {
      const raw = localStorage.getItem('growthline_all_leads');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return DEFAULT_DESK_LEADS || [];
  });

  const [paymentRecords, setPaymentRecords] = useState(() => {
    try {
      const raw = localStorage.getItem('growthline_payment_records');
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return [];
  });

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [remarkCust, setRemarkCust] = useState(null);
  const [isRegisterUserOpen, setIsRegisterUserOpen] = useState(false);

  const handleOverviewRemarkUpdated = (updatedCust) => {
    if (!updatedCust) return;
    if (typeof setCustomers === 'function') {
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

  const handleRefreshData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const fresh = await crmApi.syncStateFromPostgres();
      if (fresh) {
        if (Array.isArray(fresh.customers) && typeof setCustomers === 'function') {
          setCustomers(fresh.customers);
        }
        if (Array.isArray(fresh.verifications) && typeof setVerifications === 'function') {
          setVerifications(fresh.verifications);
        }
        if (Array.isArray(fresh.payments)) {
          setPaymentRecords(fresh.payments);
          if (typeof setInvoices === 'function') setInvoices(fresh.payments);
        }
        if (Array.isArray(fresh.leads)) {
          setLeads(fresh.leads);
        }
        if (Array.isArray(fresh.queries) && typeof setQueries === 'function') {
          setQueries(fresh.queries);
        }
      }
      if (typeof onRefresh === 'function') {
        await onRefresh();
      }
    } catch (_) {
    } finally {
      setIsRefreshing(false);
    }
  }, [onRefresh, setCustomers, setInvoices, setQueries, setVerifications]);

  useEffect(() => {
    const handleLeadAdded = (e) => {
      const newLead = e?.detail;
      if (newLead) setLeads((prev) => [newLead, ...prev.filter((l) => l.id !== newLead.id)]);
    };
    const handleStorage = (e) => {
      if (e.key === 'growthline_all_leads' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setLeads(parsed);
        } catch (err) {}
      }
    };
    const handlePaymentAdded = (e) => {
      const newPay = e?.detail;
      if (newPay) setPaymentRecords((prev) => [newPay, ...prev.filter((p) => p.id !== newPay.id)]);
    };
    const handlePaymentDeleted = (e) => {
      const delId = e?.detail?.id;
      const delReceipt = e?.detail?.receiptNumber;
      if (delId || delReceipt) {
        setPaymentRecords((prev) => prev.filter((p) => p.id !== delId && p.receiptNumber !== delReceipt));
      }
    };
    const handleCustomerSync = () => {
      try {
        const rawPay = localStorage.getItem('growthline_payment_records');
        if (rawPay) setPaymentRecords(JSON.parse(rawPay));
        const rawLeads = localStorage.getItem('growthline_all_leads');
        if (rawLeads) setLeads(JSON.parse(rawLeads));
      } catch (e) {}
    };
    window.addEventListener('growthline_lead_added', handleLeadAdded);
    window.addEventListener('growthline_payment_recorded', handlePaymentAdded);
    window.addEventListener('growthline_payment_deleted', handlePaymentDeleted);
    window.addEventListener('growthline_customer_registered', handleCustomerSync);
    window.addEventListener('growthline_active_user_changed', handleCustomerSync);
    window.addEventListener('growthline_postgres_synced', handleCustomerSync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('growthline_lead_added', handleLeadAdded);
      window.removeEventListener('growthline_payment_recorded', handlePaymentAdded);
      window.removeEventListener('growthline_payment_deleted', handlePaymentDeleted);
      window.removeEventListener('growthline_customer_registered', handleCustomerSync);
      window.removeEventListener('growthline_active_user_changed', handleCustomerSync);
      window.removeEventListener('growthline_postgres_synced', handleCustomerSync);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const stats = useMemo(() => {
    const totalClients = customers.length;
    const totalLeads = leads.length;
    const unreadLeads = leads.filter((l) => !Boolean(l.read || l.is_read || l.status === 'read')).length;
    const incompleteProfiles = customers.filter(
      (c) => !(c.profileStatus === 'complete' || c.profile_status === 'complete' || (c.kycPercent || 0) >= 90)
    ).length;
    const lowBalanceClients = customers.filter((c) => {
      const bal = Number(c.balance || c.walletBalance || 0);
      const pacing = Number(c.dailyPacing || c.dailyAdSpend || 300);
      return bal < pacing || bal <= 0;
    }).length;
    const followUpsDue = customers.filter((c) => {
      const f = getCustomerFollowUpState(c);
      return f.urgency === 'overdue' || f.urgency === 'today';
    }).length;
    const totalWalletReserves = customers.reduce((sum, c) => sum + Number(c.balance || c.walletBalance || 0), 0);
    const revenueSrc = paymentRecords.length > 0 ? paymentRecords : invoices;
    const totalRevenue = revenueSrc
      .filter((r) => r.status === 'paid')
      .reduce((sum, r) => sum + Number(r.amount || 0), 0);
    const openTickets = queries.filter((q) => q.status === 'open' || q.status === 'pending').length;

    return {
      totalClients,
      totalLeads,
      unreadLeads,
      incompleteProfiles,
      lowBalanceClients,
      followUpsDue,
      totalWalletReserves,
      totalRevenue,
      settledCount: revenueSrc.length,
      openTickets,
    };
  }, [customers, leads, paymentRecords, invoices, queries]);

  const recentLeads = leads.slice(0, 6);
  const recentClients = customers.slice(0, 5);

  const actionQueue = [
    {
      id: 'schedule',
      title: 'Today & Tomorrow Delivery Schedule',
      desc: 'Check active client budgets and delivery readiness',
      countLabel: 'Open',
      tone: '#4f46e5',
      bg: 'rgba(79, 70, 229, 0.1)',
      onClick: () => navigateToDesk('active_schedule', '#active-schedule'),
    },
    {
      id: 'followups',
      title: 'Client Follow-Ups Due',
      desc: 'Accounts with overdue or scheduled sales call reminders',
      countLabel: `${stats.followUpsDue}`,
      tone: stats.followUpsDue > 0 ? '#d97706' : '#059669',
      bg: stats.followUpsDue > 0 ? 'rgba(217, 119, 6, 0.12)' : 'rgba(5, 150, 105, 0.1)',
      onClick: () => navigateToDesk('customers', '#customers'),
    },
    {
      id: 'low_wallets',
      title: 'Low Balance Wallets',
      desc: 'Clients below 1 day of daily lead budget — pitch top-up',
      countLabel: `${stats.lowBalanceClients}`,
      tone: stats.lowBalanceClients > 0 ? '#e11d48' : '#059669',
      bg: stats.lowBalanceClients > 0 ? 'rgba(225, 29, 72, 0.1)' : 'rgba(5, 150, 105, 0.1)',
      onClick: () => navigateToDesk('customers', '#wallets'),
    },
    {
      id: 'incomplete',
      title: 'Incomplete Profiles',
      desc: 'Missing business category or city before lead delivery',
      countLabel: `${stats.incompleteProfiles}`,
      tone: stats.incompleteProfiles > 0 ? '#d97706' : '#059669',
      bg: stats.incompleteProfiles > 0 ? 'rgba(217, 119, 6, 0.12)' : 'rgba(5, 150, 105, 0.1)',
      onClick: () => navigateToDesk('customers', '#profiles'),
    },
    {
      id: 'tickets',
      title: 'Open Support Tickets',
      desc: 'Customer enquiries waiting for a sales reply',
      countLabel: `${stats.openTickets}`,
      tone: stats.openTickets > 0 ? '#e11d48' : '#059669',
      bg: stats.openTickets > 0 ? 'rgba(225, 29, 72, 0.1)' : 'rgba(5, 150, 105, 0.1)',
      onClick: () => navigateToDesk('queries', '#queries'),
    },
  ];

  return (
    <div className="desk-page-container" style={{ paddingBottom: 48 }}>
      {/* 1. CLEAN COMMAND HEADER */}
      <div className="saas-page-head">
        <div>
          <h1>Sales Overview</h1>
          <p>Daily summary of clients, leads sent, wallet balances, and urgent follow-ups.</p>
        </div>

        <div className="saas-page-actions">
          <button
            type="button"
            className="saas-drawer-action-btn"
            onClick={handleRefreshData}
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

      {/* 2. 4 CLICKABLE KPI CARDS */}
      <div className="saas-kpi-strip">
        <button
          type="button"
          className="saas-kpi-card"
          onClick={() => navigateToDesk('customers', '#customers')}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Total Clients</span>
            <span className="saas-kpi-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
              <Users size={15} />
            </span>
          </div>
          <div className="saas-kpi-val">{stats.totalClients}</div>
          <div className="saas-kpi-meta">
            <span>{stats.incompleteProfiles > 0 ? `${stats.incompleteProfiles} incomplete` : 'All profiles ready'}</span>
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
            <span className="saas-kpi-icon" style={{ background: 'rgba(2, 132, 199, 0.1)', color: '#0284c7' }}>
              <Layers size={15} />
            </span>
          </div>
          <div className="saas-kpi-val">{stats.totalLeads}</div>
          <div className="saas-kpi-meta">
            <span style={{ color: stats.unreadLeads > 0 ? '#d97706' : '#059669', fontWeight: 700 }}>
              {stats.unreadLeads} unread by clients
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
            <span className="saas-kpi-icon" style={{ background: 'rgba(5, 150, 105, 0.1)', color: '#059669' }}>
              <Wallet size={15} />
            </span>
          </div>
          <div className="saas-kpi-val">{formatINR(stats.totalWalletReserves)}</div>
          <div className="saas-kpi-meta">
            <span style={{ color: stats.lowBalanceClients > 0 ? '#e11d48' : '#059669', fontWeight: 700 }}>
              {stats.lowBalanceClients} low balance
            </span>
            <ArrowRight size={13} />
          </div>
        </button>

        <button
          type="button"
          className="saas-kpi-card"
          onClick={() => navigateToDesk('transactions', '#payments')}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Revenue Settled</span>
            <span className="saas-kpi-icon" style={{ background: 'rgba(37, 99, 235, 0.1)', color: '#2563eb' }}>
              <CreditCard size={15} />
            </span>
          </div>
          <div className="saas-kpi-val">{formatINR(stats.totalRevenue)}</div>
          <div className="saas-kpi-meta">
            <span>{stats.settledCount} paid receipts</span>
            <ArrowRight size={13} />
          </div>
        </button>
      </div>

      {/* 3. SPLIT COMMAND CENTER: RECENT LEADS (LEFT) + PRIORITY ACTION QUEUE (RIGHT) */}
      <div className="saas-split-2col">
        {/* Left: Compact Latest 6 Leads */}
        <div className="saas-card">
          <div className="saas-card-head">
            <div>
              <h3>Latest Delivered Leads</h3>
              <div className="saas-card-head-sub">Most recent buyer phone numbers dispatched to clients</div>
            </div>
            <button
              type="button"
              className="saas-link-btn"
              onClick={() => navigateToDesk('leads', '#leads')}
            >
              View all ({stats.totalLeads}) <ArrowRight size={13} />
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="desk-table saas-compact-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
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
                    <td colSpan={4} style={{ textAlign: 'center', padding: '28px 14px', color: 'var(--saas-text-muted)' }}>
                      No leads dispatched yet.
                    </td>
                  </tr>
                ) : (
                  recentLeads.map((l) => {
                    const rawDigits = String(l.phone || l.name || '').replace(/\D/g, '').slice(-10);
                    const cleanPhone = rawDigits.length === 10 ? `+91 ${rawDigits}` : l.phone || l.name || '—';
                    const assignedClient = l.company || l.assignedCompany || l.customerCompanyName || 'Client';
                    const isRead = Boolean(l.read || l.is_read || l.status === 'read');
                    return (
                      <tr key={l.id}>
                        <td>
                          <div style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.86rem', color: 'var(--saas-text)' }}>
                            {cleanPhone}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--saas-text-muted)' }}>
                            {l.createdAt || l.time
                              ? formatIndianDateTime(l.createdAt || l.time, l.createdAtRaw || l.created_at)
                              : '—'}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--saas-text)' }}>{assignedClient}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--saas-text-muted)' }}>{l.category || 'General'}</div>
                        </td>
                        <td>
                          <span className={`desk-pill ${isRead ? 'pill-emerald' : 'pill-amber'}`} style={{ fontSize: '0.7rem' }}>
                            {isRead ? 'Read' : 'Unread'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <a href={`tel:+91${rawDigits}`} className="desk-action-btn" style={{ padding: '4px 8px', fontSize: '0.72rem', textDecoration: 'none' }}>
                              <Phone size={12} /> Call
                            </a>
                            <a
                              href={`https://wa.me/91${rawDigits}`}
                              target="_blank"
                              rel="noreferrer"
                              className="desk-action-btn"
                              style={{ padding: '4px 8px', fontSize: '0.72rem', textDecoration: 'none', color: '#059669' }}
                            >
                              <MessageSquare size={12} /> WA
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Priority Action Queue */}
        <div className="saas-card">
          <div className="saas-card-head">
            <div>
              <h3>Needs Attention Today</h3>
              <div className="saas-card-head-sub">Click any item to jump straight to that queue</div>
            </div>
            <Calendar size={15} style={{ color: 'var(--saas-text-muted)' }} />
          </div>

          <div className="saas-queue-list">
            {actionQueue.map((item) => (
              <button key={item.id} type="button" className="saas-queue-row" onClick={item.onClick}>
                <div className="saas-queue-left">
                  <span className="saas-queue-dot" style={{ background: item.tone }} />
                  <div style={{ minWidth: 0 }}>
                    <div className="saas-queue-title">{item.title}</div>
                    <div className="saas-queue-desc">{item.desc}</div>
                  </div>
                </div>
                <div className="saas-queue-right">
                  <span className="saas-count-pill" style={{ background: item.bg, color: item.tone }}>
                    {item.countLabel}
                  </span>
                  <ArrowRight size={14} style={{ color: 'var(--saas-text-muted)' }} />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4. COMPACT RECENT CLIENTS STRIP (Top 5 ONLY — Full list lives in Clients) */}
      <div className="saas-card">
        <div className="saas-card-head">
          <div>
            <h3>Recent Clients</h3>
            <div className="saas-card-head-sub">Latest 5 registered businesses with quick remark &amp; wallet view</div>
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
                <th>Wallet</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {recentClients.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '24px 14px', color: 'var(--saas-text-muted)' }}>
                    No clients registered yet.
                  </td>
                </tr>
              ) : (
                recentClients.map((c) => {
                  const identity = resolveCustomerIdentity(c, customers);
                  const cleanPhone = String(c.phone || '').replace(/\D/g, '').slice(-10);
                  const bal = Number(c.balance || c.walletBalance || 0);
                  return (
                    <tr key={c.id}>
                      <td>
                        <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--saas-text)' }}>{identity.displayName}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--saas-text-muted)' }}>
                          {identity.username ? `@${identity.username}` : identity.contactPerson}
                        </div>
                        <SalesRemarkInlineBadge customer={c} onOpen={setRemarkCust} />
                      </td>
                      <td style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.82rem' }}>
                        +91 {cleanPhone || c.phone}
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--saas-text-secondary)' }}>
                        {c.city || 'India'}
                      </td>
                      <td style={{ fontWeight: 800, fontSize: '0.88rem', color: bal >= 300 ? '#059669' : '#e11d48' }}>
                        {formatINR(bal)}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="desk-action-btn"
                          onClick={() => setRemarkCust(c)}
                          style={{ padding: '4px 10px', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          <FileText size={12} /> Remark
                          {getCustomerFollowUpState(c).count > 0 ? ` (${getCustomerFollowUpState(c).count})` : ''}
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
