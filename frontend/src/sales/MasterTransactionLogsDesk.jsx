import React, { useState, useEffect, useMemo } from 'react';
import {
  CreditCard,
  Receipt,
  CheckCircle2,
  AlertCircle,
  Clock,
  RotateCcw,
  Search,
  Download,
  RefreshCw,
  Eye,
  Phone,
  MessageSquare,
  Plus,
  Printer,
  Copy,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  Zap,
  ShieldCheck,
} from 'lucide-react';
import Swal from 'sweetalert2';
import crmApi from '../services/crmApi';
import { SmartTable } from '../components/SmartTabulator';
import CleanSlideDrawer from '../components/CleanSlideDrawer';
import { resolveCustomerIdentity, formatIndianDateTime } from './OperationalDesksViews';

const formatINR = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

const MOBILE_PAGE_SIZE = 15;

export function synthesizeMasterTransactions(txList = [], custList = [], invList = []) {
  const seenRefs = new Set();
  const seenIds = new Set();
  const list = [];

  // 1. Authoritative real transactions from MongoDB backend
  if (Array.isArray(txList)) {
    for (const t of txList) {
      if (!t) continue;
      if (String(t.id).startsWith('tx_reg_') || String(t.ref).startsWith('PAY-REG-')) continue;
      const key = t.ref || t.id;
      if (key && !seenRefs.has(key)) {
        seenRefs.add(key);
        if (t.id) seenIds.add(t.id);
        list.push(t);
      }
    }
  }

  // 2. Payment records / tax invoices (if not already represented in transactions)
  if (Array.isArray(invList) && invList.length > 0) {
    for (const inv of invList) {
      if (!inv) continue;
      const ref = inv.utr || inv.utr_reference || inv.receiptNumber || inv.receiptNo || inv.id;
      if (ref && !seenRefs.has(ref) && !seenIds.has(inv.id)) {
        seenRefs.add(ref);
        seenIds.add(inv.id);
        const isPaid =
          (inv.status || '').toLowerCase() === 'paid' ||
          (inv.status || '').toLowerCase() === 'verified';
        list.push({
          id: inv.id,
          ref,
          receiptNo:
            inv.receiptNumber ||
            inv.receiptNo ||
            inv.receipt_number ||
            inv.invoiceNumber ||
            inv.invoice_number ||
            (inv.id ? `REC-${String(inv.id).slice(-4)}` : 'REC-1001'),
          receiptNumber: inv.receiptNumber || inv.receiptNo || inv.receipt_number || 'REC-1001',
          customerId: inv.customerId || inv.customer_id,
          company: inv.company || inv.companyName || 'Client Account',
          companyName: inv.company || inv.companyName || 'Client Account',
          contact: inv.contact || inv.contactPerson || 'Authorized Lead',
          contactPerson: inv.contact || inv.contactPerson || 'Authorized Lead',
          username: (inv.username || '').replace(/^@/, ''),
          phone: inv.phone || '',
          email: inv.email || '',
          city: inv.city || 'India',
          state: inv.state || '',
          category: inv.category || 'IT & Software',
          amount: Number(inv.amount || inv.totalAmount || 0),
          gstAmount: Number(inv.gstAmount || 0),
          totalAmount: Number(inv.totalAmount || inv.amount || 0),
          balanceAfter: null,
          status: isPaid ? 'verified' : inv.status || 'verified',
          statusBadge: isPaid ? 'Settled ✓' : inv.status || 'Settled ✓',
          rawStatus: inv.status || 'paid',
          type: inv.type || 'topup',
          typeLabel:
            inv.typeLabel ||
            (inv.type === 'registration' ? 'Registration Package' : 'Marketing Ad Wallet Top-Up'),
          paymentMode: inv.paymentMode || inv.mode || 'Razorpay Gateway',
          date:
            inv.date ||
            (inv.paidAtRaw
              ? new Date(inv.paidAtRaw).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
              : new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })),
          createdAt: inv.paidAtRaw || inv.created_at || new Date(),
          description: inv.notes || 'Customer Marketing Ad Wallet Top-Up',
          failureReason: null,
        });
      }
    }
  }

  list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  return list;
}

function classifyTransaction(tx) {
  const isDebit =
    tx.type === 'daily_burn' ||
    (tx.typeLabel && tx.typeLabel.toLowerCase().includes('debit')) ||
    (tx.description && tx.description.toLowerCase().includes('auto-debit'));
  const s = (tx.status || '').toLowerCase();
  const isVerified = (s === 'verified' || s === 'paid' || s === 'settled') && !isDebit;
  const isFailed = s === 'failed';
  const isPending = s === 'pending';
  const isRefunded = s === 'refunded';
  const tone = isDebit
    ? 'debit'
    : isVerified
      ? 'verified'
      : isFailed
        ? 'failed'
        : isPending
          ? 'pending'
          : isRefunded
            ? 'refunded'
            : 'neutral';
  return { isDebit, isVerified, isFailed, isPending, isRefunded, tone };
}

function renderStatusBadge(tx) {
  const { isDebit, isVerified, isFailed, isPending } = classifyTransaction(tx);
  if (isDebit) {
    return (
      <span className="tx-status-pill is-debit">
        <Zap size={12} />
        <span>Auto-Debit</span>
      </span>
    );
  }
  if (isVerified) {
    return (
      <span className="tx-status-pill is-verified">
        <CheckCircle2 size={12} />
        <span>Verified</span>
      </span>
    );
  }
  if (isFailed) {
    return (
      <span className="tx-status-pill is-failed">
        <AlertCircle size={12} />
        <span>Failed</span>
      </span>
    );
  }
  if (isPending) {
    return (
      <span className="tx-status-pill is-pending">
        <Clock size={12} />
        <span>Pending</span>
      </span>
    );
  }
  return (
    <span className="tx-status-pill is-refunded">
      <RotateCcw size={12} />
      <span>Refunded</span>
    </span>
  );
}

export default function MasterTransactionLogsDesk({
  customers = [],
  setCustomers,
  allTransactions: initialTx = [],
  invoices = [],
  onRefresh,
}) {
  const [transactions, setTransactions] = useState(() =>
    synthesizeMasterTransactions(initialTx, customers, invoices)
  );
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'verified' | 'debit' | 'failed' | 'pending' | 'refunded'
  const [methodFilter, setMethodFilter] = useState('all'); // 'all' | 'upi' | 'card' | 'debit' | 'bank'
  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | '7days' | '30days'
  const [mobilePage, setMobilePage] = useState(1);
  const [selectedTx, setSelectedTx] = useState(null);
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [copyFeedback, setCopyFeedback] = useState(null);

  // Sync prop changes
  useEffect(() => {
    setTransactions((prev) =>
      synthesizeMasterTransactions(initialTx.length > 0 ? initialTx : prev, customers, invoices)
    );
  }, [initialTx, customers, invoices]);

  // Reset mobile page when filters change
  useEffect(() => {
    setMobilePage(1);
  }, [search, statusFilter, methodFilter, dateFilter]);

  // Fetch latest transactions dynamically from backend
  const fetchTransactions = async (showToast = false) => {
    setLoading(true);
    try {
      const res = await crmApi.fetchAllTransactions();
      const raw = res && res.ok && Array.isArray(res.transactions) ? res.transactions : [];
      const clean = synthesizeMasterTransactions(raw, customers, invoices);
      setTransactions(clean);
      try {
        localStorage.setItem('growthline_all_transactions', JSON.stringify(clean));
      } catch (_) {}
      if (showToast) {
        Swal.fire({
          icon: 'success',
          title: 'Transactions Synchronized',
          text: `Synced ${clean.length} live transaction logs from database.`,
          timer: 1800,
          showConfirmButton: false,
        });
      }
    } catch (err) {
      console.warn('[MasterTransactionLogsDesk] Failed to load transactions:', err);
      setTransactions(synthesizeMasterTransactions(initialTx, customers, invoices));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions(false);

    const handleSynced = (e) => {
      const state = e?.detail;
      if (state && Array.isArray(state.allTransactions)) {
        setTransactions(
          synthesizeMasterTransactions(state.allTransactions, customers, state.payments || invoices)
        );
      } else {
        fetchTransactions(false);
      }
    };

    const handleRefreshEvent = () => fetchTransactions(false);

    window.addEventListener('growthline_postgres_synced', handleSynced);
    window.addEventListener('growthline_wallet_transactions_updated', handleRefreshEvent);
    window.addEventListener('growthline_payment_recorded', handleRefreshEvent);
    window.addEventListener('growthline_failed_tx_updated', handleRefreshEvent);

    return () => {
      window.removeEventListener('growthline_postgres_synced', handleSynced);
      window.removeEventListener('growthline_wallet_transactions_updated', handleRefreshEvent);
      window.removeEventListener('growthline_payment_recorded', handleRefreshEvent);
      window.removeEventListener('growthline_failed_tx_updated', handleRefreshEvent);
    };
  }, []);

  // Filtered dataset
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();

    return transactions.filter((tx) => {
      const { isDebit } = classifyTransaction(tx);

      if (statusFilter !== 'all') {
        const s = (tx.status || '').toLowerCase();
        if (statusFilter === 'verified') {
          if (isDebit || (s !== 'verified' && s !== 'paid' && s !== 'settled')) return false;
        } else if (statusFilter === 'debit') {
          if (!isDebit) return false;
        } else if (statusFilter === 'failed') {
          if (s !== 'failed') return false;
        } else if (statusFilter === 'pending') {
          if (s !== 'pending') return false;
        } else if (statusFilter === 'refunded') {
          if (s !== 'refunded') return false;
        }
      }

      if (methodFilter !== 'all') {
        const m = (tx.paymentMode || tx.method || '').toLowerCase();
        if (methodFilter === 'upi' && !m.includes('upi') && !m.includes('gpay')) return false;
        if (methodFilter === 'card' && !m.includes('card')) return false;
        if (methodFilter === 'debit' && !m.includes('debit') && !m.includes('daily') && !isDebit) {
          return false;
        }
        if (
          methodFilter === 'bank' &&
          !m.includes('bank') &&
          !m.includes('transfer') &&
          !m.includes('utr') &&
          !m.includes('sales')
        ) {
          return false;
        }
      }

      if (dateFilter !== 'all') {
        const txDate = tx.createdAt ? new Date(tx.createdAt) : null;
        if (txDate && !Number.isNaN(txDate.getTime())) {
          const diffDays = (now.getTime() - txDate.getTime()) / (1000 * 60 * 60 * 24);
          if (dateFilter === 'today' && diffDays > 1) return false;
          if (dateFilter === '7days' && diffDays > 7) return false;
          if (dateFilter === '30days' && diffDays > 30) return false;
        }
      }

      if (q) {
        const identity = resolveCustomerIdentity(tx, customers);
        const matchSearch =
          (tx.id || '').toLowerCase().includes(q) ||
          (tx.ref || '').toLowerCase().includes(q) ||
          (tx.receiptNo || tx.receiptNumber || '').toLowerCase().includes(q) ||
          (tx.phone || '').includes(q) ||
          (tx.username || '').toLowerCase().includes(q) ||
          (identity.displayName || '').toLowerCase().includes(q) ||
          (identity.contactPerson || '').toLowerCase().includes(q) ||
          (tx.description || '').toLowerCase().includes(q) ||
          (tx.paymentMode || '').toLowerCase().includes(q);
        if (!matchSearch) return false;
      }

      return true;
    });
  }, [transactions, statusFilter, methodFilter, dateFilter, search, customers]);

  const hasActiveFilters =
    statusFilter !== 'all' || methodFilter !== 'all' || dateFilter !== 'all' || search.trim() !== '';

  const resetAllFilters = () => {
    setStatusFilter('all');
    setMethodFilter('all');
    setDateFilter('all');
    setSearch('');
  };

  // Overall Statistics Metrics
  const stats = useMemo(() => {
    let totalVolume = 0;
    let verifiedCount = 0;
    let verifiedVolume = 0;
    let debitCount = 0;
    let debitVolume = 0;
    let failedCount = 0;
    let failedVolume = 0;
    let pendingCount = 0;
    let pendingVolume = 0;
    let refundedCount = 0;
    let refundedVolume = 0;

    for (const t of transactions) {
      const amt = Number(t.amount || 0);
      const { isDebit, isVerified, isFailed, isPending, isRefunded } = classifyTransaction(t);

      if (isDebit) {
        debitCount++;
        debitVolume += amt;
      } else if (isVerified) {
        verifiedCount++;
        verifiedVolume += amt;
        totalVolume += amt;
      } else if (isFailed) {
        failedCount++;
        failedVolume += amt;
      } else if (isPending) {
        pendingCount++;
        pendingVolume += amt;
      } else if (isRefunded) {
        refundedCount++;
        refundedVolume += amt;
      }
    }

    const settledTotal = verifiedCount + failedCount;
    const settlementRate = settledTotal > 0 ? Math.round((verifiedCount / settledTotal) * 100) : 100;

    return {
      totalCount: transactions.length,
      totalVolume,
      verifiedCount,
      verifiedVolume,
      debitCount,
      debitVolume,
      failedCount,
      failedVolume,
      pendingCount,
      pendingVolume,
      refundedCount,
      refundedVolume,
      settlementRate,
      settledTotal,
    };
  }, [transactions]);

  // Mobile pagination slice
  const mobileTotalPages = Math.max(1, Math.ceil(filtered.length / MOBILE_PAGE_SIZE));
  const safeMobilePage = Math.min(mobilePage, mobileTotalPages);
  const mobilePageItems = useMemo(() => {
    const start = (safeMobilePage - 1) * MOBILE_PAGE_SIZE;
    return filtered.slice(start, start + MOBILE_PAGE_SIZE);
  }, [filtered, safeMobilePage]);

  const handleCopy = (text, key, e) => {
    if (e) e.stopPropagation();
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopyFeedback(key);
    setTimeout(() => setCopyFeedback(null), 1800);
  };

  // Export Filtered Table as CSV
  const handleExportCSV = () => {
    if (!filtered.length) {
      Swal.fire({
        icon: 'info',
        title: 'No Data',
        text: 'No transaction logs to export for the current filters.',
      });
      return;
    }

    const headers = [
      'Transaction ID',
      'Receipt No',
      'Reference / UTR / Order ID',
      'Customer Workspace',
      'Username',
      'Contact Person',
      'Phone Number',
      'Amount (INR)',
      'Status',
      'Transaction Type',
      'Payment Method',
      'Date & Time (IST)',
      'Notes / Reason',
    ];

    const rows = filtered.map((tx) => {
      const identity = resolveCustomerIdentity(tx, customers);
      return [
        tx.id || '',
        tx.receiptNo || tx.receiptNumber || '',
        tx.ref || '',
        `"${(identity.displayName || '').replace(/"/g, '""')}"`,
        `"${(identity.username || '').replace(/"/g, '""')}"`,
        `"${(identity.contactPerson || '').replace(/"/g, '""')}"`,
        `"+91 ${tx.phone || ''}"`,
        tx.amount || 0,
        tx.status || 'verified',
        tx.typeLabel || tx.type || '',
        `"${(tx.paymentMode || '').replace(/"/g, '""')}"`,
        `"${(tx.date || '').replace(/"/g, '""')}"`,
        `"${(tx.description || tx.failureReason || '').replace(/"/g, '""')}"`,
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `admafia-transactions-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // One-click manual recovery / wallet credit helper
  const handleManualCredit = async (tx, e) => {
    if (e) e.stopPropagation();
    const identity = resolveCustomerIdentity(tx, customers);
    const result = await Swal.fire({
      title: 'Sales-Assisted Top-Up Recovery',
      html: `
        <div style="text-align: left; font-size: 0.90rem; color: #334155;">
          <p>Credit customer advertising wallet directly in MongoDB:</p>
          <div style="background: #f8fafc; padding: 10px 14px; border-radius: 8px; border: 1px solid #e2e8f0; margin-bottom: 12px;">
            <div>Customer: <strong>${identity.displayName}</strong> (@${identity.username})</div>
            <div>Phone: <strong>+91 ${tx.phone}</strong></div>
            <div>Failed Amount: <strong style="color: #dc2626;">₹${Number(tx.amount || 0).toLocaleString('en-IN')}</strong></div>
          </div>
          <label style="font-weight: 700; font-size: 0.85rem; display: block; margin-bottom: 4px;">Credit Amount (₹):</label>
          <input id="swal-credit-amount" type="number" class="swal2-input" value="${tx.amount || 1000}" style="margin: 0 0 10px 0; width: 100%; box-sizing: border-box;" />
          <label style="font-weight: 700; font-size: 0.85rem; display: block; margin-bottom: 4px;">Bank Settlement UTR / Ref:</label>
          <input id="swal-credit-utr" type="text" class="swal2-input" placeholder="e.g. UTR${Date.now().toString().slice(-8)}" value="REC-SALES-${Date.now().toString().slice(-6)}" style="margin: 0; width: 100%; box-sizing: border-box;" />
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Confirm & Credit Wallet',
      confirmButtonColor: '#059669',
      cancelButtonText: 'Cancel',
      preConfirm: () => {
        const amt = Number(document.getElementById('swal-credit-amount').value);
        const utr = document.getElementById('swal-credit-utr').value.trim();
        if (!amt || amt <= 0) {
          Swal.showValidationMessage('Please enter a valid credit amount');
          return false;
        }
        if (!utr) {
          Swal.showValidationMessage('Please enter a bank UTR / settlement reference');
          return false;
        }
        return { amt, utr };
      },
    });

    if (result.isConfirmed) {
      const { amt, utr } = result.value;
      try {
        const patchRes = await crmApi.salesTopUpWallet({
          customerId: tx.customerId || identity.customerId,
          phone: tx.phone,
          amount: amt,
          referenceUtr: utr,
          notes: `Assisted recovery for failed transaction ${tx.ref || tx.id}`,
          paymentMethod: 'Sales Deposit (Instant UPI / GPay Transfer)',
        });

        if (patchRes && (patchRes.ok || patchRes.success)) {
          Swal.fire({
            icon: 'success',
            title: 'Wallet Credited Successfully',
            text: `₹${amt.toLocaleString('en-IN')} has been added to ${identity.displayName}'s marketing wallet.`,
            confirmButtonColor: '#059669',
          });
          fetchTransactions(false);
          crmApi.syncStateFromPostgres();
          if (onRefresh) onRefresh();
        } else {
          Swal.fire({
            icon: 'error',
            title: 'Top-up Failed',
            text: patchRes?.error || 'Server error occurred',
          });
        }
      } catch (err) {
        Swal.fire({ icon: 'error', title: 'Network Error', text: err.message });
      }
    }
  };

  const selectedMeta = selectedTx
    ? {
        identity: resolveCustomerIdentity(selectedTx, customers),
        ...classifyTransaction(selectedTx),
        cleanPhone: String(selectedTx.phone || '').replace(/\D/g, '').slice(-10),
      }
    : null;

  return (
    <div className="desk-page-container tx-desk-root">
      {/* 1. Clean SaaS Page Header */}
      <div className="saas-page-head tx-page-head">
        <div className="tx-head-copy">
          <div className="tx-head-title-row">
            <h1>Master Transaction Logs</h1>
            <span className="desk-pill pill-indigo tx-total-pill">
              {stats.totalCount} total
            </span>
          </div>
          <p>
            Verified wallet top-ups, daily ad spend debits, refunds, and failed checkouts — click any row to inspect or print receipt.
          </p>
        </div>

        <div className="saas-page-actions tx-header-actions">
          <button
            type="button"
            className="desk-action-btn"
            onClick={() => fetchTransactions(true)}
            disabled={loading}
            title="Reload live transactions from MongoDB database"
          >
            <RefreshCw size={14} className={loading ? 'desk-spin' : ''} />
            <span>{loading ? 'Syncing...' : 'Sync Live'}</span>
          </button>

          <button
            type="button"
            className="desk-action-btn"
            onClick={handleExportCSV}
            title="Download CSV audit ledger of filtered transactions"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 2. Interactive 4-Card KPI Strip (Click to Filter) */}
      <div className="saas-kpi-strip tx-kpi-strip">
        <button
          type="button"
          className={`saas-kpi-card tx-kpi-card ${statusFilter === 'verified' ? 'is-active is-emerald' : ''}`.trim()}
          onClick={() => setStatusFilter((prev) => (prev === 'verified' ? 'all' : 'verified'))}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Credited Volume</span>
            <span className="saas-kpi-icon tx-icon-emerald">
              <CheckCircle2 size={15} />
            </span>
          </div>
          <div className="saas-kpi-val tx-val-emerald">{formatINR(stats.totalVolume)}</div>
          <div className="saas-kpi-meta">
            <span>{stats.verifiedCount} verified top-ups</span>
          </div>
        </button>

        <button
          type="button"
          className={`saas-kpi-card tx-kpi-card ${statusFilter === 'debit' ? 'is-active is-indigo' : ''}`.trim()}
          onClick={() => setStatusFilter((prev) => (prev === 'debit' ? 'all' : 'debit'))}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Daily Ad Debits</span>
            <span className="saas-kpi-icon tx-icon-indigo">
              <Zap size={15} />
            </span>
          </div>
          <div className="saas-kpi-val tx-val-indigo">{formatINR(stats.debitVolume)}</div>
          <div className="saas-kpi-meta">
            <span>{stats.debitCount} daily auto-debits</span>
          </div>
        </button>

        <button
          type="button"
          className={`saas-kpi-card tx-kpi-card ${statusFilter === 'failed' ? 'is-active is-rose' : ''}`.trim()}
          onClick={() => setStatusFilter((prev) => (prev === 'failed' ? 'all' : 'failed'))}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Failed &amp; Declined</span>
            <span className="saas-kpi-icon tx-icon-rose">
              <AlertCircle size={15} />
            </span>
          </div>
          <div className="saas-kpi-val tx-val-rose">{formatINR(stats.failedVolume)}</div>
          <div className="saas-kpi-meta">
            <span>{stats.failedCount} aborted checkouts</span>
          </div>
        </button>

        <button
          type="button"
          className={`saas-kpi-card tx-kpi-card ${statusFilter === 'all' ? 'is-active is-sky' : ''}`.trim()}
          onClick={() => setStatusFilter('all')}
        >
          <div className="saas-kpi-top">
            <span className="saas-kpi-label">Settlement Rate</span>
            <span className="saas-kpi-icon tx-icon-sky">
              <ShieldCheck size={15} />
            </span>
          </div>
          <div className="saas-kpi-val tx-val-sky">{stats.settlementRate}%</div>
          <div className="saas-kpi-meta">
            <span>
              {stats.verifiedCount} of {stats.settledTotal || stats.totalCount} cleared
            </span>
          </div>
        </button>
      </div>

      {/* 3. Responsive Filter Tabs, Selectors & Search Bar */}
      <div className="tx-filter-bar">
        <div className="tx-tabs-row" role="tablist" aria-label="Transaction Status Filters">
          <button
            type="button"
            role="tab"
            aria-selected={statusFilter === 'all'}
            className={`tx-tab-pill ${statusFilter === 'all' ? 'active' : ''}`}
            onClick={() => setStatusFilter('all')}
          >
            <span>All</span>
            <span className="tx-tab-count">{transactions.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={statusFilter === 'verified'}
            className={`tx-tab-pill is-verified ${statusFilter === 'verified' ? 'active' : ''}`}
            onClick={() => setStatusFilter('verified')}
          >
            <span>Verified</span>
            <span className="tx-tab-count">{stats.verifiedCount}</span>
          </button>

          {stats.debitCount > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === 'debit'}
              className={`tx-tab-pill is-debit ${statusFilter === 'debit' ? 'active' : ''}`}
              onClick={() => setStatusFilter('debit')}
            >
              <span>Daily Debits</span>
              <span className="tx-tab-count">{stats.debitCount}</span>
            </button>
          )}

          <button
            type="button"
            role="tab"
            aria-selected={statusFilter === 'failed'}
            className={`tx-tab-pill is-failed ${statusFilter === 'failed' ? 'active' : ''}`}
            onClick={() => setStatusFilter('failed')}
          >
            <span>Failed</span>
            <span className="tx-tab-count">{stats.failedCount}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={statusFilter === 'pending'}
            className={`tx-tab-pill is-pending ${statusFilter === 'pending' ? 'active' : ''}`}
            onClick={() => setStatusFilter('pending')}
          >
            <span>Pending</span>
            <span className="tx-tab-count">{stats.pendingCount}</span>
          </button>

          {stats.refundedCount > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={statusFilter === 'refunded'}
              className={`tx-tab-pill is-refunded ${statusFilter === 'refunded' ? 'active' : ''}`}
              onClick={() => setStatusFilter('refunded')}
            >
              <span>Refunded</span>
              <span className="tx-tab-count">{stats.refundedCount}</span>
            </button>
          )}
        </div>

        <div className="tx-controls-row">
          <div className="desk-search-wrap tx-search-wrap">
            <Search size={15} className="desk-search-icon" />
            <input
              type="text"
              className="desk-search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, @username, phone, UTR, or receipt..."
            />
            {search && (
              <button
                type="button"
                className="tx-search-clear"
                onClick={() => setSearch('')}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="tx-select-group">
            <select
              className="tx-select"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              aria-label="Filter by payment method"
            >
              <option value="all">All Methods</option>
              <option value="upi">Razorpay UPI / Gateway</option>
              <option value="card">Credit / Debit Cards</option>
              <option value="debit">Daily Ad Auto-Debit</option>
              <option value="bank">Bank / UTR Transfer</option>
            </select>

            <select
              className="tx-select"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by date range"
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="7days">Last 7 Days</option>
              <option value="30days">Last 30 Days</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                className="tx-reset-btn"
                onClick={resetAllFilters}
                title="Clear all active filters"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4A. Desktop & Tablet Clean 5-Column Table (> 768px) */}
      <div className="desk-table-card tx-table-card tx-desktop-table-wrap">
        <SmartTable
          title="Master Transaction Ledger"
          exportFilename="master-transactions"
          defaultPageSize={15}
          enableSearch={false}
        >
          <table className="desk-table tx-table">
            <thead>
              <tr>
                <th style={{ width: '23%' }}>Transaction &amp; Ref</th>
                <th style={{ width: '26%' }}>Customer</th>
                <th style={{ width: '15%' }}>Amount</th>
                <th style={{ width: '22%' }}>Status &amp; Time</th>
                <th style={{ width: '14%', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan="5" className="tx-empty-cell">
                    <Receipt size={34} className="tx-empty-icon" />
                    <div className="tx-empty-title">No Transaction Logs Found</div>
                    <div className="tx-empty-sub">
                      Try clearing your search query or switching the status filter.
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const identity = resolveCustomerIdentity(tx, customers);
                  const { isDebit, isVerified, isFailed, tone } = classifyTransaction(tx);
                  const cleanPhone = String(tx.phone || '').replace(/\D/g, '').slice(-10);
                  const primaryRef = isDebit
                    ? tx.ref && tx.ref.startsWith('SYS-')
                      ? tx.ref
                      : tx.receiptNo || 'DEB-AUTO'
                    : tx.receiptNo || tx.receiptNumber || 'RCP-2026';

                  return (
                    <tr
                      key={tx.id || tx.ref}
                      className={`tx-row tx-row-${tone}`}
                      onClick={() => setSelectedTx(tx)}
                      style={{ cursor: 'pointer' }}
                    >
                      {/* 1. Transaction & Ref */}
                      <td>
                        <div className="tx-ref-cell">
                          <div className="tx-ref-top">
                            <span className={`tx-ref-badge is-${tone}`}>{primaryRef}</span>
                            {tx.ref && !isDebit && (
                              <button
                                type="button"
                                className="tx-copy-icon-btn"
                                onClick={(e) => handleCopy(tx.ref, tx.ref, e)}
                                title={`Copy UTR / Ref: ${tx.ref}`}
                                aria-label="Copy Reference ID"
                              >
                                {copyFeedback === tx.ref ? (
                                  <Check size={12} color="#059669" />
                                ) : (
                                  <Copy size={12} />
                                )}
                              </button>
                            )}
                          </div>
                          <div className="tx-purpose-line" title={tx.paymentMode || ''}>
                            <CreditCard size={11} />
                            <span>
                              {tx.paymentMode ||
                                (isDebit ? 'Automated Daily Burn' : 'Razorpay Gateway')}
                            </span>
                          </div>
                          {tx.ref && !isDebit && tx.ref !== primaryRef && (
                            <div className="tx-utr-sub" title={tx.ref}>
                              {tx.ref}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 2. Customer */}
                      <td>
                        <div className="tx-customer-cell">
                          <div className={`tx-avatar is-${tone}`}>{identity.initials}</div>
                          <div className="tx-customer-info">
                            <div className="tx-customer-name-row">
                              <span className="tx-customer-name" title={identity.displayName}>
                                {identity.displayName}
                              </span>
                              {identity.username && (
                                <span className="tx-username-pill">@{identity.username}</span>
                              )}
                            </div>
                            <div className="tx-customer-meta">
                              <span>{identity.contactPerson}</span>
                              {cleanPhone && (
                                <span className="tx-mono-phone">+91 {cleanPhone}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 3. Amount */}
                      <td>
                        <div className="tx-amount-cell">
                          <span className={`tx-amount-val is-${tone}`}>
                            {isDebit
                              ? `- ${formatINR(tx.amount)}`
                              : isVerified
                                ? `+ ${formatINR(tx.amount)}`
                                : formatINR(tx.amount)}
                          </span>
                          {tx.balanceAfter != null && (
                            <span className="tx-bal-after">
                              Bal: {formatINR(tx.balanceAfter)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 4. Status & Time */}
                      <td>
                        <div className="tx-status-cell">
                          {renderStatusBadge(tx)}
                          <div className="tx-time-text">
                            {formatIndianDateTime(tx.date, tx.createdAt || tx.createdAtRaw)}
                          </div>
                          {isFailed && tx.failureReason && (
                            <div className="tx-failure-note" title={tx.failureReason}>
                              {tx.failureReason}
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 5. Actions */}
                      <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                        <div className="tx-row-actions">
                          <button
                            type="button"
                            className="desk-action-btn tx-icon-btn"
                            onClick={() => setSelectedTx(tx)}
                            title="Inspect full transaction details"
                            aria-label="Inspect transaction"
                          >
                            <Eye size={14} />
                          </button>

                          {isVerified && (
                            <button
                              type="button"
                              className="desk-action-btn tx-icon-btn tx-btn-emerald"
                              onClick={() => setActiveReceipt(tx)}
                              title="View & print official tax receipt"
                              aria-label="View tax receipt"
                            >
                              <Printer size={14} />
                            </button>
                          )}

                          {isFailed && (
                            <button
                              type="button"
                              className="tx-topup-btn"
                              onClick={(e) => handleManualCredit(tx, e)}
                              title="Sales assisted credit recovery"
                            >
                              <Plus size={12} />
                              <span>Top-Up</span>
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

      {/* 4B. Mobile Native Card List (<= 768px) */}
      <div className="tx-mobile-list">
        {filtered.length === 0 ? (
          <div className="tx-mobile-empty">
            <Receipt size={34} className="tx-empty-icon" />
            <div className="tx-empty-title">No Transaction Logs Found</div>
            <div className="tx-empty-sub">
              Try clearing your search query or switching the status filter.
            </div>
            {hasActiveFilters && (
              <button type="button" className="tx-reset-btn" onClick={resetAllFilters}>
                <RotateCcw size={13} />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="tx-mobile-summary">
              <span>
                Showing {(safeMobilePage - 1) * MOBILE_PAGE_SIZE + 1}–
                {Math.min(safeMobilePage * MOBILE_PAGE_SIZE, filtered.length)} of {filtered.length}
              </span>
              <span>Tap a card to inspect</span>
            </div>

            {mobilePageItems.map((tx) => {
              const identity = resolveCustomerIdentity(tx, customers);
              const { isDebit, isVerified, isFailed, tone } = classifyTransaction(tx);
              const cleanPhone = String(tx.phone || '').replace(/\D/g, '').slice(-10);
              const primaryRef = isDebit
                ? tx.ref && tx.ref.startsWith('SYS-')
                  ? tx.ref
                  : tx.receiptNo || 'DEB-AUTO'
                : tx.receiptNo || tx.receiptNumber || 'RCP-2026';

              return (
                <div
                  key={tx.id || tx.ref}
                  className={`tx-mobile-card is-${tone}`}
                  onClick={() => setSelectedTx(tx)}
                >
                  <div className="tx-mc-top">
                    <div className="tx-customer-cell">
                      <div className={`tx-avatar is-${tone}`}>{identity.initials}</div>
                      <div className="tx-customer-info">
                        <div className="tx-customer-name">{identity.displayName}</div>
                        <div className="tx-customer-meta">
                          {identity.username ? `@${identity.username}` : identity.contactPerson}
                          {cleanPhone ? ` · +91 ${cleanPhone}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="tx-mc-amount-col">
                      <span className={`tx-amount-val is-${tone}`}>
                        {isDebit
                          ? `- ${formatINR(tx.amount)}`
                          : isVerified
                            ? `+ ${formatINR(tx.amount)}`
                            : formatINR(tx.amount)}
                      </span>
                      {tx.balanceAfter != null && (
                        <span className="tx-bal-after">Bal: {formatINR(tx.balanceAfter)}</span>
                      )}
                    </div>
                  </div>

                  <div className="tx-mc-mid">
                    {renderStatusBadge(tx)}
                    <span className={`tx-ref-badge is-${tone}`}>{primaryRef}</span>
                    {tx.ref && !isDebit && (
                      <button
                        type="button"
                        className="tx-copy-icon-btn"
                        onClick={(e) => handleCopy(tx.ref, tx.ref, e)}
                        aria-label="Copy Reference ID"
                      >
                        {copyFeedback === tx.ref ? (
                          <Check size={12} color="#059669" />
                        ) : (
                          <Copy size={12} />
                        )}
                      </button>
                    )}
                  </div>

                  <div className="tx-mc-meta">
                    <span className="tx-purpose-line">
                      <CreditCard size={11} />
                      <span>
                        {tx.paymentMode || (isDebit ? 'Automated Daily Burn' : 'Razorpay Gateway')}
                      </span>
                    </span>
                    <span className="tx-time-text">
                      {formatIndianDateTime(tx.date, tx.createdAt || tx.createdAtRaw)}
                    </span>
                  </div>

                  {(tx.failureReason || tx.description) && (
                    <div className={`tx-mc-note ${isFailed ? 'is-failed' : ''}`.trim()}>
                      {tx.failureReason || tx.description}
                    </div>
                  )}

                  <div className="tx-mc-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="tx-mc-btn"
                      onClick={() => setSelectedTx(tx)}
                    >
                      <Eye size={13} />
                      <span>Details</span>
                    </button>

                    {isVerified && (
                      <button
                        type="button"
                        className="tx-mc-btn is-emerald"
                        onClick={() => setActiveReceipt(tx)}
                      >
                        <Printer size={13} />
                        <span>Receipt</span>
                      </button>
                    )}

                    {isFailed && (
                      <button
                        type="button"
                        className="tx-mc-btn is-solid-emerald"
                        onClick={(e) => handleManualCredit(tx, e)}
                      >
                        <Plus size={13} />
                        <span>Top-Up</span>
                      </button>
                    )}

                    {cleanPhone && (
                      <a
                        href={`https://wa.me/91${cleanPhone}?text=Hello%20${encodeURIComponent(identity.contactPerson)},%20Ad%20Mafia%20Financial%20Ops%20regarding%20transaction%20${encodeURIComponent(tx.ref || tx.receiptNo || 'reference')}.`}
                        target="_blank"
                        rel="noreferrer"
                        className="tx-mc-btn"
                      >
                        <MessageSquare size={13} />
                        <span>WhatsApp</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}

            {mobileTotalPages > 1 && (
              <div className="tx-mobile-pagination">
                <button
                  type="button"
                  className="desk-action-btn"
                  disabled={safeMobilePage <= 1}
                  onClick={() => setMobilePage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} />
                  <span>Prev</span>
                </button>
                <span className="tx-mobile-page-label">
                  Page {safeMobilePage} of {mobileTotalPages}
                </span>
                <button
                  type="button"
                  className="desk-action-btn"
                  disabled={safeMobilePage >= mobileTotalPages}
                  onClick={() => setMobilePage((p) => Math.min(mobileTotalPages, p + 1))}
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* 5. SLIDE-OVER 360° TRANSACTION INSPECTOR DRAWER */}
      <CleanSlideDrawer
        isOpen={Boolean(selectedTx && selectedMeta)}
        onClose={() => setSelectedTx(null)}
        title={selectedMeta ? selectedMeta.identity.displayName : ''}
        subtitle={
          selectedMeta
            ? `${selectedMeta.identity.username ? `@${selectedMeta.identity.username} · ` : ''}${selectedTx.customerId || `cust_${selectedMeta.cleanPhone}`}`
            : ''
        }
        badge={selectedTx ? renderStatusBadge(selectedTx) : null}
        width={520}
        footer={
          selectedTx && selectedMeta ? (
            <div className="tx-drawer-footer-row">
              <button
                type="button"
                className="saas-drawer-action-btn"
                onClick={() => handleCopy(JSON.stringify(selectedTx, null, 2), 'json')}
              >
                {copyFeedback === 'json' ? (
                  <Check size={14} color="#059669" />
                ) : (
                  <Copy size={14} />
                )}
                <span>{copyFeedback === 'json' ? 'Copied JSON' : 'Copy Audit JSON'}</span>
              </button>

              {selectedMeta.isVerified && (
                <button
                  type="button"
                  className="saas-drawer-action-btn primary"
                  onClick={() => {
                    setActiveReceipt(selectedTx);
                    setSelectedTx(null);
                  }}
                >
                  <Printer size={14} />
                  <span>Official Receipt</span>
                </button>
              )}

              {selectedMeta.isFailed && (
                <button
                  type="button"
                  className="saas-drawer-action-btn emerald"
                  onClick={() => {
                    const target = selectedTx;
                    setSelectedTx(null);
                    handleManualCredit(target);
                  }}
                >
                  <Plus size={14} />
                  <span>Assist Top-Up</span>
                </button>
              )}
            </div>
          ) : null
        }
      >
        {selectedTx && selectedMeta && (
          <>
            {/* Amount Hero Banner */}
            <div className={`tx-drawer-hero is-${selectedMeta.tone}`}>
              <div>
                <div className="saas-drawer-kv-label">Transaction Amount</div>
                <div className={`tx-drawer-hero-amt is-${selectedMeta.tone}`}>
                  {selectedMeta.isDebit
                    ? `- ${formatINR(selectedTx.amount)}`
                    : selectedMeta.isVerified
                      ? `+ ${formatINR(selectedTx.amount)}`
                      : formatINR(selectedTx.amount)}
                </div>
              </div>
              <div className="tx-drawer-hero-right">
                <div className="saas-drawer-kv-label">Payment Mode</div>
                <div className="tx-drawer-hero-mode">
                  {selectedTx.paymentMode ||
                    (selectedMeta.isDebit ? 'Automated Daily Wallet Burn' : 'Razorpay Gateway')}
                </div>
              </div>
            </div>

            {/* Transaction & Customer Breakdown */}
            <div className="saas-drawer-section">
              <div className="saas-drawer-section-title">Transaction Details</div>
              <div className="saas-drawer-kv-grid">
                <div>
                  <div className="saas-drawer-kv-label">Receipt / Ref Number</div>
                  <div className="saas-drawer-kv-val tx-mono-val">
                    {selectedMeta.isDebit
                      ? selectedTx.ref && selectedTx.ref.startsWith('SYS-')
                        ? selectedTx.ref
                        : selectedTx.receiptNo || 'DEB-AUTO'
                      : selectedTx.receiptNo || selectedTx.receiptNumber || 'RCP-2026-1001'}
                  </div>
                </div>

                <div>
                  <div className="saas-drawer-kv-label">UTR / Order Reference</div>
                  <div className="saas-drawer-kv-val tx-mono-val tx-copy-inline">
                    <span>{selectedTx.ref || selectedTx.id}</span>
                    <button
                      type="button"
                      className="tx-copy-icon-btn"
                      onClick={(e) => handleCopy(selectedTx.ref || selectedTx.id, 'drawer_ref', e)}
                      title="Copy Reference"
                    >
                      {copyFeedback === 'drawer_ref' ? (
                        <Check size={12} color="#059669" />
                      ) : (
                        <Copy size={12} />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="saas-drawer-kv-label">Authorized Contact</div>
                  <div className="saas-drawer-kv-val">
                    {selectedMeta.identity.contactPerson}
                    {selectedMeta.cleanPhone && (
                      <div className="tx-drawer-phone">+91 {selectedMeta.cleanPhone}</div>
                    )}
                  </div>
                </div>

                <div>
                  <div className="saas-drawer-kv-label">Timestamp (IST)</div>
                  <div className="saas-drawer-kv-val">
                    {formatIndianDateTime(
                      selectedTx.date,
                      selectedTx.createdAt || selectedTx.createdAtRaw
                    )}
                  </div>
                </div>

                <div>
                  <div className="saas-drawer-kv-label">Transaction Type</div>
                  <div className="saas-drawer-kv-val">
                    {selectedTx.typeLabel ||
                      (selectedMeta.isDebit
                        ? 'Daily Ad Spend Auto-Debit'
                        : 'Marketing Wallet Top-Up')}
                  </div>
                </div>

                {selectedTx.balanceAfter != null && (
                  <div>
                    <div className="saas-drawer-kv-label">Balance After</div>
                    <div className="saas-drawer-kv-val">{formatINR(selectedTx.balanceAfter)}</div>
                  </div>
                )}
              </div>
            </div>

            {/* Notes / Failure Reason */}
            <div className="saas-drawer-section">
              <div className="saas-drawer-section-title">Audit Trail &amp; Notes</div>
              <div
                className={`tx-drawer-notes ${selectedMeta.isFailed ? 'is-failed' : ''}`.trim()}
              >
                {selectedTx.failureReason ||
                  selectedTx.description ||
                  'Customer advertising wallet recharge'}
              </div>
            </div>

            {/* Direct Client Contact */}
            {selectedMeta.cleanPhone && (
              <div className="saas-drawer-section">
                <div className="saas-drawer-section-title">Client Follow-Up</div>
                <div className="saas-drawer-actions-grid">
                  <a href={`tel:${selectedMeta.cleanPhone}`} className="saas-drawer-action-btn">
                    <Phone size={14} color="#4f46e5" />
                    <span>Call +91 {selectedMeta.cleanPhone}</span>
                  </a>
                  <a
                    href={`https://wa.me/91${selectedMeta.cleanPhone}?text=Hello%20${encodeURIComponent(selectedMeta.identity.contactPerson)},%20Ad%20Mafia%20Financial%20Ops%20regarding%20transaction%20${encodeURIComponent(selectedTx.ref || selectedTx.receiptNo || 'reference')}%20amount%20Rs.${selectedTx.amount}.`}
                    target="_blank"
                    rel="noreferrer"
                    className="saas-drawer-action-btn"
                  >
                    <MessageSquare size={14} color="#059669" />
                    <span>WhatsApp Client</span>
                  </a>
                </div>
              </div>
            )}
          </>
        )}
      </CleanSlideDrawer>

      {/* 6. RESPONSIVE OFFICIAL TAX RECEIPT MODAL */}
      {activeReceipt && (() => {
        const rcptIdentity = resolveCustomerIdentity(activeReceipt, customers);
        const cleanPhone = String(activeReceipt.phone || '').replace(/\D/g, '').slice(-10);

        return (
          <div className="sales-modal-overlay" onClick={() => setActiveReceipt(null)}>
            <div
              className="sales-modal-card tx-receipt-card"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Receipt Header */}
              <div className="tx-receipt-head">
                <div>
                  <div className="tx-receipt-brand">AD MAFIA MARKETING</div>
                  <div className="tx-receipt-sub">
                    Official Payment Acknowledgement &amp; Tax Receipt
                  </div>
                  <div className="tx-receipt-gst">
                    GSTIN: 24AAACA9928P1Z8 • SAC: 998311 (Digital Advertising)
                  </div>
                </div>
                <div className="tx-receipt-meta">
                  <div className="tx-receipt-no">
                    {activeReceipt.receiptNo || activeReceipt.receiptNumber || 'RCP-2026-1001'}
                  </div>
                  <div className="tx-receipt-date">
                    Date: {formatIndianDateTime(activeReceipt.date, activeReceipt.createdAt)}
                  </div>
                  <span className="tx-status-pill is-verified">PAID &amp; SETTLED</span>
                </div>
              </div>

              {/* Billed To Details */}
              <div className="tx-receipt-billed">
                <div className="saas-drawer-kv-label">CUSTOMER / BILLED TO</div>
                <div className="tx-receipt-billed-name">{rcptIdentity.displayName}</div>
                <div className="tx-receipt-billed-sub">
                  Attention: <b>{rcptIdentity.contactPerson}</b> • Phone:{' '}
                  <b>+91 {cleanPhone}</b> • Location: {activeReceipt.city || 'India'}
                </div>
              </div>

              {/* Particulars Table (scroll-safe on small phones) */}
              <div className="tx-receipt-table-wrap">
                <table className="tx-receipt-table">
                  <thead>
                    <tr>
                      <th>Particulars / Service Description</th>
                      <th style={{ textAlign: 'center' }}>SAC</th>
                      <th style={{ textAlign: 'right' }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <div className="tx-receipt-item-title">
                          {activeReceipt.typeLabel ||
                            'Verified B2B Lead Generation & Growth Service'}
                        </div>
                        <div className="tx-receipt-item-sub">
                          {activeReceipt.description ||
                            'Marketing Wallet Balance & Campaign Deployment'}
                        </div>
                      </td>
                      <td className="tx-receipt-sac">998311</td>
                      <td className="tx-receipt-item-amt">{formatINR(activeReceipt.amount)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Total Summary */}
              <div className="tx-receipt-total">
                <div>
                  <div className="tx-receipt-total-label">Payment Method &amp; Reference</div>
                  <div className="tx-receipt-total-ref">
                    {activeReceipt.paymentMode} • UTR: {activeReceipt.ref}
                  </div>
                </div>
                <div className="tx-receipt-total-right">
                  <div className="tx-receipt-total-label">TOTAL SETTLED</div>
                  <div className="tx-receipt-total-amt">{formatINR(activeReceipt.amount)}</div>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="tx-receipt-actions">
                <button
                  type="button"
                  className="sales-btn-secondary"
                  onClick={() => window.print()}
                >
                  <Printer size={15} />
                  <span>Print Receipt</span>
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
        );
      })()}
    </div>
  );
}
