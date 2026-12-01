import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  Play,
  Square,
  Wallet,
} from 'lucide-react';
import Swal from 'sweetalert2';
import marketingApi from '../services/marketingApi';
import adminAuthApi from '../services/adminAuthApi';
import '../sales/sales.css';

const formatMoney = (amount, currency = 'INR') => {
  const code = String(currency || 'INR').toUpperCase();
  if (code === 'USD') {
    return `$${Number(amount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
};

export default function MarketingPostControlDesk() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingId, setTogglingId] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'running' | 'stopped'
  const [lastSyncedAt, setLastSyncedAt] = useState('');

  const loadPostControl = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await marketingApi.getPostControlList({ force: true });
      if (res?.ok && Array.isArray(res.customers)) {
        setCustomers(res.customers);
        setLastSyncedAt(
          new Date().toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
          })
        );
      }
    } catch (err) {
      console.error('[MarketingPostControlDesk] Load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Live auto-sync every 8 seconds so wallet balances & post states stay live
  useEffect(() => {
    loadPostControl(false);
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadPostControl(true);
    }, 8000);
    return () => clearInterval(timer);
  }, [loadPostControl]);

  const handleTogglePost = async (cust) => {
    if (!cust || togglingId) return;
    const nextAction = cust.isPostRunning ? 'stop' : 'start';
    const actorUser = adminAuthApi.getCurrentUser('marketing');
    const actorName = actorUser?.fullName || 'Marketing Operations';

    setTogglingId(cust.id);
    try {
      const res = await marketingApi.toggleCustomerPost(cust.id, nextAction, actorName);
      if (res?.ok) {
        setCustomers((prev) =>
          prev.map((item) =>
            item.id === cust.id
              ? {
                  ...item,
                  isPostRunning: Boolean(res.isPostRunning),
                  walletBalance:
                    res.walletBalance !== undefined ? res.walletBalance : item.walletBalance,
                  promoBalance:
                    res.promoBalance !== undefined ? res.promoBalance : item.promoBalance,
                  spendableBalance:
                    res.spendableBalance !== undefined
                      ? res.spendableBalance
                      : item.spendableBalance,
                  isDeductedToday:
                    res.isDeductedToday !== undefined ? res.isDeductedToday : item.isDeductedToday,
                  marketingCode: res.marketingCode || item.marketingCode,
                }
              : item
          )
        );

        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: res.isPostRunning ? 'Post Started' : 'Post Stopped',
          text: `${cust.name} • Wallet: ${formatMoney(res.walletBalance ?? cust.walletBalance, cust.currency)}`,
          showConfirmButton: false,
          timer: 2000,
        });
      }
    } catch (err) {
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'error',
        title: 'Cannot Start Post',
        text: err?.message || 'Could not update post status.',
        showConfirmButton: false,
        timer: 3200,
      });
    } finally {
      setTogglingId('');
    }
  };

  const runningCount = useMemo(
    () => customers.filter((c) => c.isPostRunning).length,
    [customers]
  );
  const stoppedCount = customers.length - runningCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (statusFilter === 'running' && !c.isPostRunning) return false;
      if (statusFilter === 'stopped' && c.isPostRunning) return false;
      if (!q) return true;
      return (
        (c.name && c.name.toLowerCase().includes(q)) ||
        (c.username && c.username.toLowerCase().includes(q)) ||
        (c.phone && String(c.phone).includes(q)) ||
        (c.marketingCode && c.marketingCode.toLowerCase().includes(q))
      );
    });
  }, [customers, search, statusFilter]);

  return (
    <div className="desk-page-container">
      {/* Minimal Header */}
      <div className="saas-page-head" style={{ marginBottom: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0 }}>Start / Stop Post</h1>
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
                  display: 'inline-block',
                }}
              />
              Live Wallet Balance {lastSyncedAt ? `· ${lastSyncedAt}` : ''}
            </span>
          </div>
          <p style={{ marginTop: 4 }}>
            All customers with live updated wallet balance and 1-click Start Post / Stop Post toggle.
          </p>
        </div>

        <div className="saas-page-actions">
          <button
            type="button"
            className="desk-action-btn"
            onClick={() => loadPostControl(true)}
            disabled={refreshing}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
          >
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Minimal Filter Pills & Search */}
      <div className="desk-filter-bar" style={{ marginBottom: 14 }}>
        <div className="desk-tabs">
          <button
            type="button"
            className={`desk-tab ${statusFilter === 'all' ? 'active' : ''}`}
            onClick={() => setStatusFilter('all')}
          >
            All Customers ({customers.length})
          </button>
          <button
            type="button"
            className={`desk-tab ${statusFilter === 'running' ? 'active' : ''}`}
            onClick={() => setStatusFilter('running')}
          >
            Post Running ({runningCount})
          </button>
          <button
            type="button"
            className={`desk-tab ${statusFilter === 'stopped' ? 'active' : ''}`}
            onClick={() => setStatusFilter('stopped')}
          >
            Post Stopped ({stoppedCount})
          </button>
        </div>

        <div className="desk-search-wrap">
          <Search size={15} className="desk-search-icon" />
          <input
            type="text"
            className="desk-search-input"
            placeholder="Search customer name, #AMM, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Ultra-Clean 3-Column Table: Customer Name | Live Wallet Balance | Start / Stop Post Toggle */}
      <div className="desk-table-card">
        <div style={{ overflowX: 'auto' }}>
          <table className="desk-table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Customer Name</th>
                <th>Live Wallet Balance</th>
                <th style={{ textAlign: 'right' }}>Post Toggle</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={3}
                    style={{
                      textAlign: 'center',
                      padding: '40px 20px',
                      color: 'var(--adm-text-muted, #64748b)',
                    }}
                  >
                    Loading customers &amp; live wallet balances...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={3}
                    style={{
                      textAlign: 'center',
                      padding: '40px 20px',
                      color: 'var(--adm-text-muted, #64748b)',
                    }}
                  >
                    No customers match your search.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const isBusy = togglingId === c.id;
                  const isRunning = Boolean(c.isPostRunning);
                  const hasFundsOrSettled =
                    c.isDeductedToday ||
                    c.hasFutureBooked ||
                    (c.spendableBalance || 0) >= (c.dailyBudget || 300);

                  return (
                    <tr key={c.id}>
                      {/* 1. Customer Name */}
                      <td>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span
                            style={{
                              fontWeight: 800,
                              fontSize: '0.94rem',
                              color: 'var(--adm-text-primary, #0f172a)',
                            }}
                          >
                            {c.name}
                          </span>
                          {c.marketingCode && (
                            <span
                              style={{
                                fontSize: '0.7rem',
                                fontWeight: 800,
                                fontFamily: 'monospace',
                                padding: '1px 7px',
                                borderRadius: 5,
                                background: 'var(--adm-soft-indigo-bg, #eef2ff)',
                                color: '#4f46e5',
                                border: '1px solid var(--adm-soft-indigo-border, #c7d2fe)',
                              }}
                            >
                              {c.marketingCode}
                            </span>
                          )}
                        </div>
                        <div
                          style={{
                            fontSize: '0.74rem',
                            color: 'var(--adm-text-muted, #64748b)',
                            marginTop: 2,
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                          }}
                        >
                          {c.username ? `@${c.username}` : ''}
                          {c.username && c.phone ? ' · ' : ''}
                          {c.phone ? `+91 ${c.phone}` : ''}
                        </div>
                      </td>

                      {/* 2. Live Updated Wallet Balance */}
                      <td>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            flexWrap: 'wrap',
                          }}
                        >
                          <Wallet
                            size={15}
                            color={hasFundsOrSettled ? '#059669' : '#e11d48'}
                            style={{ flexShrink: 0 }}
                          />
                          <span
                            style={{
                              fontWeight: 900,
                              fontSize: '1.04rem',
                              fontVariantNumeric: 'tabular-nums',
                              color: hasFundsOrSettled
                                ? 'var(--adm-text-primary, #0f172a)'
                                : '#e11d48',
                            }}
                          >
                            {formatMoney(c.walletBalance, c.currency)}
                          </span>
                          {(c.promoBalance || 0) > 0 && (
                            <span
                              className="desk-pill pill-emerald"
                              style={{ fontSize: '0.68rem', fontWeight: 800 }}
                            >
                              +{formatMoney(c.promoBalance, c.currency)} Promo
                            </span>
                          )}
                          {c.isDeductedToday && (
                            <span
                              className="desk-pill pill-indigo"
                              style={{ fontSize: '0.68rem', fontWeight: 700 }}
                            >
                              ✓ Paid Today
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 3. Single Toggle: Start Post / Stop Post */}
                      <td style={{ textAlign: 'right' }}>
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            gap: 12,
                          }}
                        >
                          {/* Switch Track */}
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isRunning}
                            aria-label={`${isRunning ? 'Stop Post' : 'Start Post'} for ${c.name}`}
                            disabled={isBusy}
                            onClick={() => handleTogglePost(c)}
                            style={{
                              position: 'relative',
                              width: 48,
                              height: 26,
                              borderRadius: 999,
                              border: 'none',
                              padding: 0,
                              cursor: isBusy ? 'wait' : 'pointer',
                              background: isRunning ? '#10b981' : '#94a3b8',
                              transition: 'background 0.2s ease',
                              flexShrink: 0,
                              opacity: isBusy ? 0.65 : 1,
                            }}
                          >
                            <span
                              style={{
                                position: 'absolute',
                                top: 3,
                                left: isRunning ? 25 : 3,
                                width: 20,
                                height: 20,
                                borderRadius: '50%',
                                background: '#ffffff',
                                boxShadow: '0 2px 5px rgba(0, 0, 0, 0.22)',
                                transition: 'left 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                              }}
                            />
                          </button>

                          {/* Clear Action Button Label */}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleTogglePost(c)}
                            style={{
                              minWidth: 118,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 6,
                              padding: '7px 14px',
                              borderRadius: 9,
                              fontSize: '0.8rem',
                              fontWeight: 800,
                              cursor: isBusy ? 'wait' : 'pointer',
                              border: isRunning
                                ? '1px solid rgba(225, 29, 72, 0.35)'
                                : '1px solid #059669',
                              background: isRunning
                                ? 'rgba(225, 29, 72, 0.1)'
                                : 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                              color: isRunning ? '#e11d48' : '#ffffff',
                              transition: 'all 0.16s ease',
                              opacity: isBusy ? 0.65 : 1,
                            }}
                          >
                            {isBusy ? (
                              <span>Updating...</span>
                            ) : isRunning ? (
                              <>
                                <Square size={12} fill="currentColor" />
                                <span>Stop Post</span>
                              </>
                            ) : (
                              <>
                                <Play size={12} fill="currentColor" />
                                <span>Start Post</span>
                              </>
                            )}
                          </button>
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
    </div>
  );
}
