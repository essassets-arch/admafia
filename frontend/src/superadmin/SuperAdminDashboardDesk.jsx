import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Wallet,
  RefreshCw,
  ArrowRight,
  TrendingUp,
  BellRing,
  ShieldCheck,
} from 'lucide-react';
import superadminApi from '../services/superadminApi';
import { useAdminTheme } from '../utils/adminTheme';

const formatINR = (val, decimals = 0) =>
  `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;

/**
 * Calm Stripe / Razorpay style Super Admin Executive Overview.
 * 4 clickable KPIs + 2-column (Recent Money + Approvals Queue) + compact Audit Feed.
 */
export default function SuperAdminDashboardDesk({ onNavigateToDesk, onNavigate }) {
  const { isDark } = useAdminTheme({ syncDocument: false });
  const nav = onNavigateToDesk || onNavigate;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState({
    summary: {
      totalBusinesses: 0,
      totalUsers: 0,
      activeAccounts: 0,
      blockedAccounts: 0,
      pendingQueries: 0,
      pendingRefunds: 0,
      pendingTopups: 0,
      totalWalletLiability: 0,
    },
    recentTransactions: [],
    recentAuditActions: [],
  });
  const [unitToday, setUnitToday] = useState(null);

  const loadDashboard = useCallback(async (force = false) => {
    try {
      const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      const [res, unitRes] = await Promise.all([
        superadminApi.getDashboardSummary({ force }),
        superadminApi.getUnitFinance({ from: todayIso, to: todayIso }).catch(() => null),
      ]);
      if (res && res.ok) {
        setData({
          summary: res.summary || {},
          recentTransactions: res.recentTransactions || [],
          recentAuditActions: res.recentAuditActions || [],
        });
      }
      if (unitRes && unitRes.ok) {
        setUnitToday(unitRes.summary || null);
      }
    } catch (err) {
      console.error('[SuperAdminDashboardDesk] Summary load failed:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(false);
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadDashboard(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadDashboard(true);
  };

  const { summary, recentTransactions, recentAuditActions } = data;
  const totalPendingApprovals =
    Number(summary.pendingTopups || 0) +
    Number(summary.pendingRefunds || 0) +
    Number(summary.pendingQueries || 0);

  const overSpentCount = Number(unitToday?.overSpentLossUsersCount || 0);
  const netProfitToday = Number(unitToday?.netGrossProfit || 0);

  const approvalQueue = [
    {
      id: 'topups',
      title: 'Pending Bank Top-Ups',
      desc: 'Review submitted UTR references and credit client wallets',
      count: Number(summary.pendingTopups || 0),
      desk: 'topups',
      tone: Number(summary.pendingTopups || 0) > 0 ? '#0284c7' : '#059669',
      bg: Number(summary.pendingTopups || 0) > 0 ? 'rgba(2, 132, 199, 0.12)' : 'rgba(5, 150, 105, 0.1)',
    },
    {
      id: 'refunds',
      title: 'Pending Refund Requests',
      desc: 'Approve or reject customer cash refund tickets',
      count: Number(summary.pendingRefunds || 0),
      desk: 'refunds',
      tone: Number(summary.pendingRefunds || 0) > 0 ? '#e11d48' : '#059669',
      bg: Number(summary.pendingRefunds || 0) > 0 ? 'rgba(225, 29, 72, 0.12)' : 'rgba(5, 150, 105, 0.1)',
    },
    {
      id: 'queries',
      title: 'Open Support Escalations',
      desc: 'Customer queries waiting for an admin response',
      count: Number(summary.pendingQueries || 0),
      desk: 'queries',
      tone: Number(summary.pendingQueries || 0) > 0 ? '#d97706' : '#059669',
      bg: Number(summary.pendingQueries || 0) > 0 ? 'rgba(217, 119, 6, 0.12)' : 'rgba(5, 150, 105, 0.1)',
    },
    {
      id: 'overspend',
      title: 'Over-Spend / Loss Clients Today',
      desc: overSpentCount > 0
        ? `Loss of ${formatINR(unitToday?.totalOverSpendLossAmount || 0)} — review ad spend`
        : 'All active campaigns within margin today',
      count: overSpentCount,
      desk: 'unit_finance',
      tone: overSpentCount > 0 ? '#e11d48' : '#059669',
      bg: overSpentCount > 0 ? 'rgba(225, 29, 72, 0.12)' : 'rgba(5, 150, 105, 0.1)',
    },
    {
      id: 'blocked',
      title: 'Blocked / Suspended Accounts',
      desc: 'Compliance holds and account access control',
      count: Number(summary.blockedAccounts || 0),
      desk: 'accounts',
      tone: Number(summary.blockedAccounts || 0) > 0 ? '#e11d48' : '#64748b',
      bg: Number(summary.blockedAccounts || 0) > 0 ? 'rgba(225, 29, 72, 0.12)' : 'var(--saas-muted-bg)',
    },
  ];

  const recentTxPreview = recentTransactions.slice(0, 7);
  const recentAuditPreview = recentAuditActions.slice(0, 5);

  return (
    <div className="sa-desk-content">
      {/* 1. CALM EXECUTIVE HEADER */}
      <div className="saas-page-head">
        <div>
          <h1>Executive Overview</h1>
          <p>Live profit, wallet liability, pending approvals, and recent activity across Ad Mafia.</p>
        </div>

        <div className="saas-page-actions">
          <button
            type="button"
            className="saas-drawer-action-btn"
            onClick={() => nav && nav('launch_offer')}
          >
            Launch Offer (200)
          </button>
          <button
            type="button"
            className="saas-drawer-action-btn"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'sa-spin' : ''} />
            <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* 2. 4 HIGH-SIGNAL CLICKABLE KPI CARDS */}
      <div className="saas-kpi-strip">
        <button
          type="button"
          className="saas-kpi-card"
          onClick={() => nav && nav('unit_finance')}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Today&apos;s Net Profit</span>
            <span className="saas-kpi-icon" style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#059669' }}>
              <TrendingUp size={15} />
            </span>
          </div>
          <div
            className="saas-kpi-val"
            style={{ color: netProfitToday >= 0 ? (isDark ? '#34d399' : '#059669') : '#e11d48' }}
          >
            {loading ? '...' : `${netProfitToday >= 0 ? '+' : ''}${formatINR(netProfitToday)}`}
          </div>
          <div className="saas-kpi-meta">
            <span>
              Billed {formatINR(unitToday?.clientBilledRevenueInRange || 0)} · Spend {formatINR(unitToday?.actualPlatformSpendInRange || 0)}
            </span>
            <ArrowRight size={13} />
          </div>
        </button>

        <button
          type="button"
          className="saas-kpi-card"
          onClick={() => nav && nav('finance')}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Wallet Liability</span>
            <span className="saas-kpi-icon" style={{ background: 'rgba(245, 158, 11, 0.14)', color: '#d97706' }}>
              <Wallet size={15} />
            </span>
          </div>
          <div className="saas-kpi-val">
            {loading ? '...' : formatINR(summary.totalWalletLiability || 0, 2)}
          </div>
          <div className="saas-kpi-meta">
            <span>Prepaid client balances</span>
            <ArrowRight size={13} />
          </div>
        </button>

        <button
          type="button"
          className="saas-kpi-card"
          onClick={() => nav && nav('accounts')}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Active Clients</span>
            <span className="saas-kpi-icon" style={{ background: 'rgba(79, 70, 229, 0.12)', color: '#4f46e5' }}>
              <Building2 size={15} />
            </span>
          </div>
          <div className="saas-kpi-val">
            {loading ? '...' : `${summary.activeAccounts || 0} / ${summary.totalBusinesses || 0}`}
          </div>
          <div className="saas-kpi-meta">
            <span>{summary.totalUsers || 0} staff accounts</span>
            <ArrowRight size={13} />
          </div>
        </button>

        <button
          type="button"
          className="saas-kpi-card"
          onClick={() => nav && nav(summary.pendingTopups > 0 ? 'topups' : summary.pendingRefunds > 0 ? 'refunds' : 'queries')}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Pending Approvals</span>
            <span
              className="saas-kpi-icon"
              style={{
                background: totalPendingApprovals > 0 ? 'rgba(225, 29, 72, 0.12)' : 'rgba(5, 150, 105, 0.12)',
                color: totalPendingApprovals > 0 ? '#e11d48' : '#059669',
              }}
            >
              <BellRing size={15} />
            </span>
          </div>
          <div
            className="saas-kpi-val"
            style={{ color: totalPendingApprovals > 0 ? (isDark ? '#fb7185' : '#e11d48') : 'var(--saas-text)' }}
          >
            {loading ? '...' : totalPendingApprovals}
          </div>
          <div className="saas-kpi-meta">
            <span>{totalPendingApprovals > 0 ? 'Needs review now' : 'All caught up'}</span>
            <ArrowRight size={13} />
          </div>
        </button>
      </div>

      {/* 3. 2-COLUMN COMMAND CENTER: RECENT TRANSACTIONS (LEFT) + APPROVALS QUEUE (RIGHT) */}
      <div className="saas-split-2col">
        <div className="saas-card">
          <div className="saas-card-head">
            <div>
              <h3>Recent Financial Activity</h3>
              <div className="saas-card-head-sub">Latest 7 wallet credits and deductions</div>
            </div>
            <button type="button" className="saas-link-btn" onClick={() => nav && nav('finance')}>
              Master Ledger <ArrowRight size={13} />
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="sa-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th>Business</th>
                  <th>Type</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {recentTxPreview.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: 28, color: 'var(--saas-text-muted)' }}>
                      No wallet transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  recentTxPreview.map((tx) => (
                    <tr key={tx.id}>
                      <td>
                        <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--saas-text)' }}>
                          {tx.company_name}
                        </div>
                        <div style={{ fontFamily: 'monospace', fontSize: '0.72rem', color: 'var(--saas-text-muted)' }}>
                          {tx.reference_utr || '—'}
                        </div>
                      </td>
                      <td>
                        <span className={`sa-pill ${tx.tx_type === 'Credit' ? 'sa-pill-green' : 'sa-pill-amber'}`}>
                          {tx.tx_type}
                        </span>
                      </td>
                      <td
                        style={{
                          textAlign: 'right',
                          fontWeight: 800,
                          color: tx.tx_type === 'Credit' ? (isDark ? '#34d399' : '#059669') : 'var(--saas-text)',
                        }}
                      >
                        {tx.tx_type === 'Credit' ? '+' : '-'}{formatINR(tx.amount, 2)}
                      </td>
                      <td style={{ fontSize: '0.76rem', color: 'var(--saas-text-muted)', whiteSpace: 'nowrap' }}>
                        {new Date(tx.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="saas-card">
          <div className="saas-card-head">
            <div>
              <h3>Approvals &amp; Attention Queue</h3>
              <div className="saas-card-head-sub">Jump directly to items requiring review</div>
            </div>
            <ShieldCheck size={15} style={{ color: 'var(--saas-text-muted)' }} />
          </div>

          <div className="saas-queue-list">
            {approvalQueue.map((item) => (
              <button
                key={item.id}
                type="button"
                className="saas-queue-row"
                onClick={() => nav && nav(item.desk)}
              >
                <div className="saas-queue-left">
                  <span className="saas-queue-dot" style={{ background: item.tone }} />
                  <div style={{ minWidth: 0 }}>
                    <div className="saas-queue-title">{item.title}</div>
                    <div className="saas-queue-desc">{item.desc}</div>
                  </div>
                </div>
                <div className="saas-queue-right">
                  <span className="saas-count-pill" style={{ background: item.bg, color: item.tone }}>
                    {item.count}
                  </span>
                  <ArrowRight size={14} style={{ color: 'var(--saas-text-muted)' }} />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4. COMPACT RECENT ADMIN AUDIT TRAIL (Top 5 only) */}
      <div className="saas-card">
        <div className="saas-card-head">
          <div>
            <h3>Recent Admin Actions</h3>
            <div className="saas-card-head-sub">Latest 5 traceable governance events</div>
          </div>
          <button type="button" className="saas-link-btn" onClick={() => nav && nav('accounts')}>
            Accounts &amp; Logs <ArrowRight size={13} />
          </button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="sa-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th>Action</th>
                <th>Actor</th>
                <th>Summary</th>
                <th>Time (IST)</th>
              </tr>
            </thead>
            <tbody>
              {recentAuditPreview.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: 24, color: 'var(--saas-text-muted)' }}>
                    No administrative actions logged yet.
                  </td>
                </tr>
              ) : (
                recentAuditPreview.map((log, idx) => (
                  <tr key={log.id || idx}>
                    <td>
                      <span className="sa-pill sa-pill-indigo" style={{ fontSize: '0.68rem' }}>
                        {(log.action_type || 'ADMIN_ACTION').replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--saas-text)' }}>
                      {log.actor_name || 'Super Admin'}
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--saas-text-secondary)' }}>
                      {log.reason || log.target_type || '—'}
                    </td>
                    <td style={{ fontSize: '0.75rem', color: 'var(--saas-text-muted)', whiteSpace: 'nowrap' }}>
                      {log.created_at
                        ? new Date(log.created_at).toLocaleString('en-IN', {
                            timeZone: 'Asia/Kolkata',
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true,
                          })
                        : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
