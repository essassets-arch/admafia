import React, { useState, useEffect } from 'react';
import {
  initialCustomer,
  initialLeads,
  initialFollowUps,
  initialTransactions,
  initialInvoices,
  translations,
} from './portalData';

import LeadHubOverview from './LeadHubOverview';
import LeadPipelineInbox from './LeadPipelineInbox';
import FollowUpsQueue from './FollowUpsQueue';
import MarketingWallet from './MarketingWallet';
import AccountProfileKYC from './AccountProfileKYC';
import {
  AddOfflineLeadModal,
  ScheduleFollowUpModal,
  LanguageSelectorModal,
  HelpSupportModal,
  AddFundsModal,
  SetDailyLimitModal,
  GstTaxInvoiceModal,
  RescheduleCallbackModal,
  ConfigureDomainModal,
  CompleteRegistrationModal,
  MarketingGrowthPaymentModal,
  BusinessProfileModal,
} from './PortalModals';
import crmApi from '../services/crmApi';
import NotificationBell from '../components/NotificationBell';
import AdminThemeToggle from '../components/AdminThemeToggle';
import { useAdminTheme } from '../utils/adminTheme';
import { useIsMobileViewport } from '../utils/useIsMobileViewport';
import Swal from 'sweetalert2';
import {
  evaluateCustomerProfileCompletion,
  sanitizeCustomerProfileFields,
} from '../utils/profileCompletion';
import {
  getPendingRazorpayOrder,
  reconcilePendingOrderWithBackend,
} from '../utils/razorpayCheckout';

export default function PortalDashboard({ onSignOut, onBackToWebsite, initialTab }) {
  const { theme, isDark } = useAdminTheme();
  const isFollowHash = () => {
    if (typeof window === 'undefined') return false;
    const h = window.location.hash.toLowerCase();
    const p = window.location.pathname.toLowerCase();
    return h.includes('follow') || p.includes('follow');
  };

  const getTabFromHash = () => {
    const s = typeof window !== 'undefined' ? window.location.search.toLowerCase() : '';
    const h = typeof window !== 'undefined' ? window.location.hash.toLowerCase() : '';
    const p = typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : '';

    // If returning from payment link callback, immediately activate wallet tab
    if (s.includes('payment_status') || h.includes('payment_status')) return 'wallet';

    // Prioritize specific hash if present
    if (h.includes('dashboard')) return 'dashboard';
    if (h.includes('wallet')) return 'wallet';
    if (h.includes('profile')) return 'profile';
    if (h.includes('lead') || h.includes('enquiries') || h.includes('follow')) return 'leads';
    // Pathname fallback
    if (p.includes('wallet')) return 'wallet';
    if (p.includes('profile')) return 'profile';
    if (p.includes('lead') || p.includes('enquiries') || p.includes('follow')) return 'leads';
    if (p.includes('dashboard')) return 'dashboard';
    return initialTab === 'followups' ? 'leads' : (initialTab || 'dashboard');
  };

  const [activeTab, setActiveTab] = useState(getTabFromHash);
  const [leadsInitialFilter, setLeadsInitialFilter] = useState(() => (isFollowHash() || initialTab === 'followups' ? 'followup' : 'all'));
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [currentLang, setCurrentLang] = useState('en');
  const isMobileViewport = useIsMobileViewport(860);
  const showSidebarLabels = isMobileViewport || !isSidebarCollapsed;

  // Helper to check if an item (lead/transaction/invoice) belongs to the active customer
  const belongsToCustomer = (item, cust) => {
    if (!item || !cust) return false;
    const cId = String(cust.id || '').trim();
    const cPhone = String(cust.phone || '').replace(/\D/g, '').slice(-10);
    const cUser = String(cust.username || '').trim().toLowerCase();
    const cComp = String(cust.companyName || cust.name || '').trim().toLowerCase();

    const itemCustId = String(item.customerId || item.customer_id || '').trim();
    const itemCustPhone = String(item.customerPhone || item.phone || '').replace(/\D/g, '').slice(-10);
    const itemCustUser = String(item.customerUsername || item.username || '').trim().toLowerCase();

    const cIdDigits = cId.replace(/\D/g, '').slice(-10);
    const itemIdDigits = itemCustId.replace(/\D/g, '').slice(-10);

    // 1. Authoritative 10-digit mobile number match
    if (cPhone && (cPhone === itemCustPhone || cPhone === itemIdDigits)) return true;
    if (cIdDigits && cIdDigits.length === 10 && (cIdDigits === itemCustPhone || cIdDigits === itemIdDigits)) return true;

    // 2. Authoritative Customer ID match (exact or normalized prefix)
    const normCId = cId.replace(/^(cust_reg_|cust_)/, '');
    const normItemId = itemCustId.replace(/^(cust_reg_|cust_)/, '');
    if (normCId && normItemId && normCId === normItemId) return true;

    // Strict conflict guard: if item explicitly belongs to a different customer phone or normalized ID, reject
    if (cPhone && itemCustPhone && itemCustPhone.length === 10 && itemCustPhone !== cPhone) return false;
    if (normCId && normItemId && normCId !== normItemId) return false;
    if (itemCustUser && cUser && itemCustUser !== cUser) return false;

    // 3. Authoritative username match
    if (cUser && itemCustUser && itemCustUser === cUser) return true;

    // 4. Company Name match (only fallback when item has no conflicting customer identity)
    if (cComp && cComp.length > 2) {
      if (item.company && String(item.company).trim().toLowerCase() === cComp) return true;
      if (item.customerCompanyName && String(item.customerCompanyName).trim().toLowerCase() === cComp) return true;
      if (item.assignedCompany && String(item.assignedCompany).trim().toLowerCase() === cComp) return true;
    }

    return false;
  };

  // Customer state & entities (strictly isolated to active logged-in user)
  const [customer, setCustomer] = useState(() => {
    try {
      const activeUser = localStorage.getItem('growthline_active_user');
      if (activeUser) {
        const u = JSON.parse(activeUser);
        const clean = sanitizeCustomerProfileFields(u);
        const initEval = evaluateCustomerProfileCompletion(u);
        return {
          ...initialCustomer,
          id: u.id || '',
          companyName: u.companyName || u.name || '',
          contactPerson: u.contactPerson || u.contact || u.username || '',
          username: u.username || '',
          email: u.email || '',
          phone: u.phone || '',
          personalEmail: u.personalEmail || '',
          website: u.website || u.domain || '',
          domain: u.website || u.domain || '',
          category: clean.category,
          industry: clean.industry,
          city: clean.city,
          state: clean.state,
          country: u.country || 'India',
          countryCode: u.countryCode || u.country_code || '',
          currency: String(u.currency || 'INR').toUpperCase(),
          currencySymbol: u.currencySymbol || (String(u.currency || 'INR').toUpperCase() === 'USD' ? '$' : '₹'),
          profile_status: initEval.profileStatus,
          profileStatus: initEval.profileStatus,
          payment_status: u.paymentStatus || u.payment_status || 'pending',
          paymentStatus: u.paymentStatus || u.payment_status || 'pending',
          kycPercent: initEval.kycPercent,
          balance: typeof u.walletBalance === 'number' ? u.walletBalance : (typeof u.balance === 'number' ? u.balance : 0),
          walletBalance: typeof u.walletBalance === 'number' ? u.walletBalance : (typeof u.balance === 'number' ? u.balance : 0),
          amountPaid: typeof u.amountPaid === 'number' ? u.amountPaid : (typeof u.totalLifetimePaid === 'number' ? u.totalLifetimePaid : 0),
          totalLifetimePaid: typeof u.totalLifetimePaid === 'number' ? u.totalLifetimePaid : (typeof u.amountPaid === 'number' ? u.amountPaid : 0),
          totalAdSpent: typeof u.totalAdSpent === 'number' ? u.totalAdSpent : 0,
          dailyAdSpend: typeof u.dailyAdSpend === 'number' ? u.dailyAdSpend : (String(u.currency || 'INR').toUpperCase() === 'USD' ? 10 : 550),
          dailyPacing: typeof u.dailyPacing === 'number' ? u.dailyPacing : (typeof u.dailyAdSpend === 'number' ? u.dailyAdSpend : (String(u.currency || 'INR').toUpperCase() === 'USD' ? 10 : 550)),
          adCampaignActive: typeof u.adCampaignActive === 'boolean' ? u.adCampaignActive : Boolean(u.adCampaignActive),
          activeDays: (Array.isArray(u.activeDays) && u.activeDays.length > 0) ? u.activeDays : [['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })).getDay()]],
          bookedDates: Array.isArray(u.bookedDates) ? u.bookedDates : [],
          lockedDays: Array.isArray(u.lockedDays) ? u.lockedDays : [],
          isDeductedToday: Boolean(u.isDeductedToday),
          lastDeductedAt: u.lastDeductedAt || null,
        };
      }
    } catch (e) {}
    return { ...initialCustomer };
  });

  const [leads, setLeads] = useState(() => {
    try {
      const raw = localStorage.getItem('growthline_all_leads');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleaned = parsed
            .filter((item) => belongsToCustomer(item, customer))
            .map((item) => {
              const rawDigits = (item.phone || item.name || '').replace(/\D/g, '').slice(-10);
              return {
                ...item,
                phone: rawDigits || item.phone,
                name: rawDigits ? `+91 ${rawDigits}` : item.name,
                unmasked: true,
              };
            });
          return cleaned;
        }
      }
    } catch (e) {}
    return [];
  });
  const [followUps, setFollowUps] = useState([]);
  const [transactions, setTransactions] = useState(() => {
    try {
      const raw = localStorage.getItem('growthline_wallet_transactions');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((tx) => belongsToCustomer(tx, customer));
        }
      }
    } catch (e) {}
    return [];
  });
  const [walletBalance, setWalletBalance] = useState(() => {
    try {
      const activeUser = localStorage.getItem('growthline_active_user');
      if (activeUser) {
        const u = JSON.parse(activeUser);
        if (typeof u.walletBalance === 'number') return u.walletBalance;
        if (typeof u.balance === 'number') return u.balance;
      }
    } catch (e) {}
    return customer.walletBalance || customer.balance || 0;
  });

  // Real-time synchronization with MongoDB Backend (paginated & tenant-isolated via /api/me/workspace)
  useEffect(() => {
    const identifier = customer?.id || customer?.phone || customer?.username;
    if (identifier || crmApi.hasActiveCustomerSession()) {
      (crmApi.hasActiveCustomerSession() ? crmApi.getMyWorkspace() : crmApi.getCustomerWorkspace(identifier))
        .then((res) => {
          if (res?.customer) {
            setCustomer((prev) => {
              const rawMerged = { ...prev, ...res.customer };
              const clean = sanitizeCustomerProfileFields(rawMerged);
              const merged = {
                ...rawMerged,
                city: clean.city,
                state: clean.state,
                category: clean.category,
                industry: clean.industry,
              };
              const syncEval = evaluateCustomerProfileCompletion(merged);
              merged.profileStatus = syncEval.profileStatus;
              merged.profile_status = syncEval.profileStatus;
              merged.kycPercent = syncEval.kycPercent;
              merged.currency = String(res.customer.currency || prev.currency || 'INR').toUpperCase();
              merged.currencySymbol = res.customer.currencySymbol || (merged.currency === 'USD' ? '$' : '₹');
              merged.dailyAdSpend = Number(res.customer.dailyAdSpend || prev.dailyAdSpend || (merged.currency === 'USD' ? 10 : 550));
              merged.dailyPacing = merged.dailyAdSpend;
              try {
                localStorage.setItem('growthline_active_user', JSON.stringify(merged));
              } catch (e) {}
              return merged;
            });
            setWalletBalance(Number(res.customer.walletBalance ?? res.customer.balance ?? 0));
          }
          if (Array.isArray(res?.leads)) {
            const activeCustObj = res.customer || customer;
            setLeads((prevLeads) => {
              const backendLeads = res.leads.filter((item) => belongsToCustomer(item, activeCustObj));
              const leadMap = new Map();
              backendLeads.forEach((l) => leadMap.set(l.id || l.phone, l));
              prevLeads.forEach((l) => {
                const key = l.id || l.phone;
                if (!leadMap.has(key) && belongsToCustomer(l, activeCustObj)) {
                  leadMap.set(key, l);
                }
              });
              return Array.from(leadMap.values());
            });
          }
          if (Array.isArray(res?.transactions)) {
            const activeCustObj = res.customer || customer;
            setTransactions((prevTx) => {
              const backendTx = res.transactions.filter((tx) => belongsToCustomer(tx, activeCustObj));
              const txMap = new Map();
              backendTx.forEach((tx) => txMap.set(tx.ref || tx.id, tx));
              prevTx.forEach((tx) => {
                const key = tx.ref || tx.id;
                if (!txMap.has(key) && belongsToCustomer(tx, activeCustObj)) {
                  txMap.set(key, tx);
                }
              });
              const mergedTx = Array.from(txMap.values());
              try {
                const rawAll = localStorage.getItem('growthline_wallet_transactions');
                const allList = rawAll ? JSON.parse(rawAll) : [];
                const globalTxMap = new Map();
                allList.forEach((t) => globalTxMap.set(t.ref || t.id, t));
                mergedTx.forEach((t) => globalTxMap.set(t.ref || t.id, t));
                localStorage.setItem('growthline_wallet_transactions', JSON.stringify(Array.from(globalTxMap.values())));
              } catch (e) {}
              return mergedTx;
            });
          }
          if (Array.isArray(res?.invoices)) {
            const activeCustObj = res.customer || customer;
            setInvoices((prevInv) => {
              const backendInv = res.invoices.filter((inv) => belongsToCustomer(inv, activeCustObj));
              const invMap = new Map();
              backendInv.forEach((inv) => invMap.set(inv.invoiceNo || inv.id, inv));
              prevInv.forEach((inv) => {
                const key = inv.invoiceNo || inv.id;
                if (!invMap.has(key) && belongsToCustomer(inv, activeCustObj)) {
                  invMap.set(key, inv);
                }
              });
              const mergedInv = Array.from(invMap.values());
              try {
                const rawAll = localStorage.getItem('growthline_wallet_invoices');
                const allList = rawAll ? JSON.parse(rawAll) : [];
                const globalInvMap = new Map();
                allList.forEach((i) => globalInvMap.set(i.invoiceNo || i.id, i));
                mergedInv.forEach((i) => globalInvMap.set(i.invoiceNo || i.id, i));
                localStorage.setItem('growthline_wallet_invoices', JSON.stringify(Array.from(globalInvMap.values())));
              } catch (e) {}
              return mergedInv;
            });
          }
        })
        .catch(() => {});
    }
  }, [customer?.id, customer?.phone]);

  // Real-time synchronization when returning to browser tab or regaining focus
  useEffect(() => {
    let lastSyncTime = 0;
    const handleSync = () => {
      const now = Date.now();
      // Throttle to avoid excessive requests (minimum 5s between re-syncs)
      if (now - lastSyncTime < 5000) return;
      lastSyncTime = now;
      if (document.visibilityState === 'visible' && (customer?.id || customer?.phone)) {
        crmApi.syncStateFromPostgres().catch(() => {});
      }
    };
    window.addEventListener('focus', handleSync);
    document.addEventListener('visibilitychange', handleSync);
    return () => {
      window.removeEventListener('focus', handleSync);
      document.removeEventListener('visibilitychange', handleSync);
    };
  }, [customer?.id, customer?.phone]);

  useEffect(() => {
    const syncCustomerLeads = (activeCust) => {
      try {
        const raw = localStorage.getItem('growthline_all_leads');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setLeads(parsed.filter((item) => belongsToCustomer(item, activeCust)));
          }
        }
      } catch (err) {}
    };

    const handleLeadAdded = (e) => {
      const newLead = e?.detail;
      if (newLead && belongsToCustomer(newLead, customer)) {
        setLeads((prev) => [newLead, ...prev.filter((l) => l.id !== newLead.id)]);
      } else {
        syncCustomerLeads(customer);
      }
    };

    const handleActiveUserChange = (e) => {
      const u = e?.detail;
      if (u && (u.id === customer.id || u.phone === customer.phone || u.username === customer.username)) {
        setCustomer((prev) => ({
          ...prev,
          ...u,
          companyName: u.companyName || u.name || prev.companyName,
          name: u.companyName || u.name || prev.name,
          contactPerson: u.contactPerson || u.contact || prev.contactPerson,
          contact: u.contactPerson || u.contact || prev.contact,
          phone: u.phone || prev.phone,
          category: u.category || prev.category,
          industry: u.industry || prev.industry,
          website: u.website || u.domain || prev.website,
          domain: u.website || u.domain || prev.domain,
          city: u.city || prev.city,
          state: u.state || prev.state,
          country: u.country || prev.country,
          email: u.email || prev.email,
          personalEmail: u.personalEmail || prev.personalEmail,
          profile_status: u.profile_status || u.profileStatus || prev.profile_status,
          profileStatus: u.profile_status || u.profileStatus || prev.profileStatus,
        }));
      }
    };

    const handleStorage = (e) => {
      if (e.key === 'growthline_all_leads') {
        syncCustomerLeads(customer);
      }
    };

    window.addEventListener('growthline_lead_added', handleLeadAdded);
    window.addEventListener('growthline_active_user_changed', handleActiveUserChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('growthline_lead_added', handleLeadAdded);
      window.removeEventListener('growthline_active_user_changed', handleActiveUserChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, [customer]);

  // Sync tab with hash changes
  useEffect(() => {
    const onHashChange = () => {
      const tab = getTabFromHash();
      setLeadsInitialFilter(isFollowHash() ? 'followup' : 'all');
      setActiveTab(tab);
      setIsMobileDrawerOpen(false);
      if (tab === 'wallet') {
        setIsPaymentModalOpen(false);
        setIsAddFundsOpen(false);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleSwitchTab = (newTab) => {
    const resolvedTab = newTab === 'followups' ? 'leads' : newTab;
    setLeadsInitialFilter(newTab === 'followups' ? 'followup' : 'all');
    setActiveTab(resolvedTab);
    setIsMobileDrawerOpen(false);
    if (resolvedTab === 'wallet') {
      setIsPaymentModalOpen(false);
      setIsAddFundsOpen(false);
    }
    const slugMap = {
      dashboard: 'dashboard',
      leads: 'lead',
      followups: 'follow-ups',
      wallet: 'wallet',
      profile: 'profile',
    };
    const slug = slugMap[newTab] || 'dashboard';
    try {
      window.history.pushState({}, '', `/app/lead#app/${slug}`);
    } catch (e) {}
    window.location.hash = `#app/${slug}`;
  };

  const handleNotificationNavigate = (link) => {
    if (!link) return;
    const l = String(link).toLowerCase();
    if (l.includes('wallet')) handleSwitchTab('wallet');
    else if (l.includes('follow')) handleSwitchTab('followups');
    else if (l.includes('lead')) handleSwitchTab('leads');
    else if (l.includes('profile')) handleSwitchTab('profile');
    else handleSwitchTab('dashboard');
  };

  // Modals & Popovers
  const [isAddLeadOpen, setIsAddLeadOpen] = useState(false);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [selectedLeadForFollowUp, setSelectedLeadForFollowUp] = useState(null);
  const [isAddFundsOpen, setIsAddFundsOpen] = useState(false);
  const [isLangOpen, setIsLangOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isSetDailyLimitOpen, setIsSetDailyLimitOpen] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [isRescheduleModalOpen, setIsRescheduleModalOpen] = useState(false);
  const [selectedFollowUpForReschedule, setSelectedFollowUpForReschedule] = useState(null);
  const [isConfigureDomainOpen, setIsConfigureDomainOpen] = useState(false);
  const [isCompleteRegistrationOpen, setIsCompleteRegistrationOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(() => {
    if (typeof window !== 'undefined' && (window.location.hash.includes('wallet') || window.location.pathname.includes('wallet'))) {
      return false;
    }
    const isPaid = customer?.paymentStatus === 'paid' || customer?.payment_status === 'paid';
    return !isPaid;
  });

  useEffect(() => {
    if (activeTab === 'wallet') {
      setIsPaymentModalOpen(false);
      setIsAddFundsOpen(false);
    }
  }, [activeTab]);
  const [isBusinessProfileModalOpen, setIsBusinessProfileModalOpen] = useState(false);
  // Invoices (isolated strictly to current customer)
  const [invoices, setInvoices] = useState(() => {
    try {
      const raw = localStorage.getItem('growthline_wallet_invoices');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((inv) => belongsToCustomer(inv, customer));
        }
      }
    } catch (e) {}
    return [];
  });

  const t = translations[currentLang] || translations.en;
  const currencySymbol = customer?.currencySymbol || (customer?.currency === 'USD' ? '$' : '₹');

  // Actions
  const handleUpdateDailyLimit = (newLimit, customDays) => {
    const minLimit = customer?.currency === 'USD' ? 10 : 550;
    const safeLimit = Math.max(minLimit, Number(newLimit) || minLimit);
    const dayCodes = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    const todayDayCode = dayCodes[new Date().getDay()];

    setCustomer((prev) => {
      const existingDays = Array.isArray(customDays) && customDays.length > 0
        ? customDays
        : (Array.isArray(prev?.activeDays) && prev.activeDays.length > 0 ? prev.activeDays : [todayDayCode]);
      const finalDays = Array.from(new Set([...existingDays, todayDayCode]));
      const isCurrentlyActive = Boolean(prev?.adCampaignActive);
      const isAlreadyDeducted = Boolean(prev?.isDeductedToday);
      const updated = {
        ...prev,
        dailyAdSpend: safeLimit,
        dailyPacing: safeLimit,
        adCampaignActive: isCurrentlyActive,
        activeDays: finalDays,
        isDeductedToday: isAlreadyDeducted,
        lockedDays: isAlreadyDeducted
          ? Array.from(new Set([...(prev?.lockedDays || []), todayDayCode]))
          : (prev?.lockedDays || []),
      };
      try {
        localStorage.setItem('growthline_active_user', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    if (customer?.id || customer?.phone) {
      crmApi.patchCustomer(customer.id || customer.phone, {
        dailyAdSpend: safeLimit,
        ...(Array.isArray(customDays) ? { activeDays: customDays } : {}),
      }).catch(() => {});
    }
  };

  const handleSaveReschedule = (fupId, updates) => {
    setFollowUps((prev) =>
      prev.map((f) => (f.id === fupId ? { ...f, ...updates } : f))
    );
  };

  const handleViewInvoice = (inv) => {
    setSelectedInvoice(inv);
    setIsInvoiceModalOpen(true);
  };

  const handleUpdateLead = (leadId, updates) => {
    crmApi.updateLead(leadId, updates).catch(() => {});
    setLeads((prev) => {
      const updated = prev.map((item) => (item.id === leadId ? { ...item, ...updates } : item));
      try {
        const rawAll = localStorage.getItem('growthline_all_leads');
        const allList = rawAll ? JSON.parse(rawAll) : [];
        const syncedAll = allList.map((item) => (item.id === leadId ? { ...item, ...updates } : item));
        localStorage.setItem('growthline_all_leads', JSON.stringify(syncedAll));
        window.dispatchEvent(new CustomEvent('growthline_lead_updated', { detail: { leadId, updates } }));
        window.dispatchEvent(new Event('storage'));
      } catch (e) {}
      return updated;
    });
  };

  const handleAddLead = (newLead) => {
    const taggedLead = {
      ...newLead,
      customerId: customer?.id || '',
      customerPhone: customer?.phone || '',
      customerUsername: customer?.username || '',
      company: customer?.companyName || customer?.name || '',
    };
    crmApi.createLead(taggedLead).catch(() => {});
    setLeads((prev) => {
      const updated = [taggedLead, ...prev];
      try {
        const rawAll = localStorage.getItem('growthline_all_leads');
        const allList = rawAll ? JSON.parse(rawAll) : [];
        const syncedAll = [taggedLead, ...allList.filter((l) => l.id !== taggedLead.id)];
        localStorage.setItem('growthline_all_leads', JSON.stringify(syncedAll));
      } catch (e) {}
      return updated;
    });
  };

  const handleCompleteFollowUp = (fupId) => {
    setFollowUps((prev) =>
      prev.map((f) => (f.id === fupId ? { ...f, status: 'completed' } : f))
    );
  };

  const handleDismissFollowUp = (fupId) => {
    setFollowUps((prev) => prev.filter((f) => f.id !== fupId));
  };

  const handleScheduleFollowUp = (newFup) => {
    setFollowUps((prev) => [newFup, ...prev]);
  };

  const creditedUtrsRef = React.useRef(new Set());

  const handleTopUpWallet = (amount, utr, sourceInfo = {}) => {
    const refCode = utr || `rzp_${Date.now().toString().slice(-8)}`;
    if (utr && creditedUtrsRef.current.has(utr)) {
      if (typeof sourceInfo?.walletBalance === 'number') {
        setWalletBalance(sourceInfo.walletBalance);
      } else if (sourceInfo?.customer) {
        const syncedBal = Number(sourceInfo.customer.walletBalance ?? sourceInfo.customer.balance);
        if (Number.isFinite(syncedBal)) setWalletBalance(syncedBal);
      }
      return;
    }
    if (utr) {
      creditedUtrsRef.current.add(utr);
    }

    const payNum = Number(amount) || 0;
    const currentBal = Number(walletBalance) || 0;
    const hasBackendCredit = Boolean(sourceInfo?.customer || typeof sourceInfo?.walletBalance === 'number');
    const newBal = sourceInfo?.customer
      ? Number(sourceInfo.customer.walletBalance ?? sourceInfo.customer.balance ?? (currentBal + payNum))
      : typeof sourceInfo?.walletBalance === 'number'
        ? Number(sourceInfo.walletBalance)
        : currentBal + payNum;

    setWalletBalance(newBal);

    const nowTimeStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) + ', Today';
    const runtimeDays = Math.max(1, Math.floor(payNum / (customer?.dailyAdSpend || 550)));

    if (!hasBackendCredit) {
      crmApi
        .topUpWallet({
          customerId: customer?.id,
          phone: customer?.phone,
          username: customer?.username,
          amount: payNum,
          referenceUtr: refCode,
          paymentMethod: sourceInfo.method || 'Razorpay Secure (UPI/Card)',
          description: sourceInfo.desc || `Lead Generation & Growth Wallet Credit (₹${payNum.toLocaleString('en-IN')})`,
        })
        .then(() => crmApi.syncStateFromPostgres())
        .catch(() => {});
    }

    const newTx = {
      id: `tx_${Date.now()}`,
      customerId: customer?.id || '',
      customerPhone: customer?.phone || '',
      customerUsername: customer?.username || '',
      company: customer?.companyName || customer?.name || '',
      date: 'Today, Just now',
      ref: refCode,
      desc: sourceInfo.desc || `Lead Generation & Growth Wallet Credit (₹${payNum.toLocaleString('en-IN')})`,
      type: 'Credit',
      amount: payNum,
      balance: newBal,
      method: sourceInfo.method || 'Razorpay Secure (UPI/Card)',
      status: 'Verified ✓',
    };

    setTransactions((prev) => {
      const mergedList = [newTx, ...prev.filter((t) => (t.ref || t.id) !== refCode && t.id !== newTx.id)];
      if (Array.isArray(sourceInfo.transactions)) {
        const extra = sourceInfo.transactions.filter((t) => belongsToCustomer(t, customer));
        extra.forEach((t) => {
          if (!mergedList.some((m) => (m.ref || m.id) === (t.ref || t.id))) {
            mergedList.push(t);
          }
        });
      }
      try {
        const rawAll = localStorage.getItem('growthline_wallet_transactions');
        const allList = rawAll ? JSON.parse(rawAll) : [];
        const globalTxMap = new Map();
        allList.forEach((t) => globalTxMap.set(t.ref || t.id, t));
        mergedList.forEach((t) => globalTxMap.set(t.ref || t.id, t));
        localStorage.setItem('growthline_wallet_transactions', JSON.stringify(Array.from(globalTxMap.values())));
      } catch (e) {}
      return mergedList;
    });

    // Also create official GST invoice isolated to this customer
    const baseAmt = Math.round((payNum / 1.18) * 100) / 100;
    const gstHalf = Math.round(((payNum - baseAmt) / 2) * 100) / 100;
    const newInv = {
      customerId: customer?.id || '',
      customerPhone: customer?.phone || '',
      customerUsername: customer?.username || '',
      company: customer?.companyName || customer?.name || '',
      invoiceNo: `INV-2026-${String(invoices.length + 1).padStart(3, '0')}`,
      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      particulars: `Lead Generation & Growth Wallet Credit`,
      sacCode: '998311',
      baseAmount: baseAmt,
      cgst: gstHalf,
      sgst: gstHalf,
      totalAmount: payNum,
      status: 'Paid',
      paymentMode: `Razorpay Secure (Ref: ${refCode})`,
    };

    setInvoices((prev) => {
      const mergedInv = [newInv, ...prev.filter((inv) => (inv.invoiceNo || inv.id) !== newInv.invoiceNo)];
      if (Array.isArray(sourceInfo.invoices)) {
        const extra = sourceInfo.invoices.filter((i) => belongsToCustomer(i, customer));
        extra.forEach((i) => {
          if (!mergedInv.some((m) => (m.invoiceNo || m.id) === (i.invoiceNo || i.id))) {
            mergedInv.push(i);
          }
        });
      }
      try {
        const rawAll = localStorage.getItem('growthline_wallet_invoices');
        const allList = rawAll ? JSON.parse(rawAll) : [];
        const globalInvMap = new Map();
        allList.forEach((i) => globalInvMap.set(i.invoiceNo || i.id, i));
        mergedInv.forEach((i) => globalInvMap.set(i.invoiceNo || i.id, i));
        localStorage.setItem('growthline_wallet_invoices', JSON.stringify(Array.from(globalInvMap.values())));
      } catch (e) {}
      return mergedInv;
    });

    // Update customer in state and in localStorage
    setCustomer((prev) => {
      const baseCustomer = sourceInfo?.customer ? { ...prev, ...sourceInfo.customer } : prev;
      const updated = {
        ...baseCustomer,
        balance: newBal,
        walletBalance: newBal,
        amountPaid: (baseCustomer.amountPaid || baseCustomer.totalLifetimePaid || 0) + (sourceInfo?.customer ? 0 : payNum),
        totalLifetimePaid: (baseCustomer.totalLifetimePaid || baseCustomer.amountPaid || 0) + (sourceInfo?.customer ? 0 : payNum),
        paymentStatus: 'paid',
        payment_status: 'paid',
        adCampaignActive: Boolean(baseCustomer.adCampaignActive),
      };

      try {
        localStorage.setItem('growthline_active_user', JSON.stringify(updated));

        // 1. Sync with Desk 1 (Customer Registrations)
        const rawCusts = localStorage.getItem('growthline_registered_customers');
        if (rawCusts) {
          const parsed = JSON.parse(rawCusts);
          const synced = parsed.map((c) => {
            if (c.phone === updated.phone || c.username === updated.username || c.id === updated.id) {
              return {
                ...c,
                balance: newBal,
                walletBalance: newBal,
                amountPaid: (c.amountPaid || 0) + payNum,
                runwayDays: Math.floor(newBal / (c.dailyPacing || 550)),
                paymentStatus: 'paid',
                payment_status: 'paid',
                status: 'active',
              };
            }
            return c;
          });
          localStorage.setItem('growthline_registered_customers', JSON.stringify(synced));
        }

        // 2. Sync with Desk 2 (Pending Verification)
        const rawPV = localStorage.getItem('growthline_pending_verifications');
        if (rawPV) {
          const parsedPV = JSON.parse(rawPV);
          const syncedPV = parsedPV.map((pv) => {
            if (pv.phone === updated.phone || pv.customerId === updated.id) {
              return {
                ...pv,
                amount: (pv.amount || 0) + payNum,
                paymentStatus: 'verified',
                queueType: pv.profileStatus === 'complete' ? 'Completed' : 'Profile Only Incomplete',
              };
            }
            return pv;
          });
          localStorage.setItem('growthline_pending_verifications', JSON.stringify(syncedPV));
        }

        // 3. Record in Desk 05: Payment Collection & Top-Up Ledger (http://localhost:5173/sales#payments)
        const paymentRecord = {
          id: `pay_top_${Date.now()}`,
          customerId: updated.id || '',
          receiptNumber: `REC-2026-${Math.floor(1000 + Math.random() * 9000)}`,
          company: updated.companyName || updated.name || updated.username || 'Customer Account',
          contact: updated.contactPerson || updated.contact || updated.username || '',
          phone: updated.phone || '',
          city: updated.city || 'India',
          type: 'topup',
          typeLabel: 'Growth Wallet Top-Up',
          amount: payNum,
          gstAmount: Math.round(payNum * 0.18),
          total: payNum,
          paymentMode: sourceInfo.method || 'Razorpay UPI / Online',
          utr: refCode,
          date: nowTimeStr,
          status: 'paid',
          runwayAdded: runtimeDays,
          notes: `Wallet Credit: ₹${payNum.toLocaleString('en-IN')}`,
        };

        const rawPayments = localStorage.getItem('growthline_payment_records');
        const paymentsList = rawPayments ? JSON.parse(rawPayments) : [];
        const updatedPayments = [paymentRecord, ...paymentsList.filter((p) => p.id !== paymentRecord.id)];
        localStorage.setItem('growthline_payment_records', JSON.stringify(updatedPayments));

        window.dispatchEvent(new CustomEvent('growthline_payment_recorded', { detail: paymentRecord }));
        window.dispatchEvent(new CustomEvent('growthline_customer_registered', { detail: updated }));
        window.dispatchEvent(new CustomEvent('growthline_active_user_changed', { detail: updated }));
      } catch (err) {
        console.error('Failed to sync customer state and payment records', err);
      }

      return updated;
    });

    // Re-hydrate workspace from MongoDB so any waiting held leads unlocked by this payment appear immediately!
    crmApi
      .getMyWorkspace()
      .then((ws) => {
        if (!ws || !ws.ok) return;
        if (ws.customer) {
          setWalletBalance(Number(ws.customer.walletBalance ?? ws.customer.balance ?? 0));
          setCustomer((prev) => ({ ...prev, ...ws.customer }));
        }
        if (Array.isArray(ws.leads)) setLeads(ws.leads);
        if (Array.isArray(ws.transactions)) setTransactions(ws.transactions);
      })
      .catch(() => {});
  };

  // Automatic Mobile Return / Tab-Reload / Focus Razorpay Order Reconciler
  // Guarantees 100% capture & wallet credit when returning from GPay / PhonePe / Paytm on mobile
  useEffect(() => {
    const triggerOrderReconcile = () => {
      if (!getPendingRazorpayOrder()) return;
      reconcilePendingOrderWithBackend(crmApi);
    };

    triggerOrderReconcile();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerOrderReconcile();
      }
    };
    const onFocus = () => triggerOrderReconcile();
    const onPageShow = () => triggerOrderReconcile();

    const onOrderPaid = (e) => {
      const detail = e?.detail;
      if (!detail || detail.status !== 'paid') return;
      handleTopUpWallet(detail.amount, detail.paymentId, detail);
      if (activeTab !== 'wallet') {
        Swal.fire({
          icon: 'success',
          title: 'Payment Verified & Credited!',
          html: `<strong>₹${Number(detail.amount || 0).toLocaleString('en-IN')}</strong> has been added to your Growth Wallet.<br/><small style="color:#64748b">Ref: ${detail.paymentId || 'Verified'}</small>`,
          confirmButtonColor: '#059669',
          timer: 4000,
        });
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('admafia_razorpay_order_paid', onOrderPaid);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('admafia_razorpay_order_paid', onOrderPaid);
    };
  }, [activeTab]);

  const handlePaymentFailed = (failedTx) => {
    if (!failedTx) return;
    setTransactions((prev) => {
      const updated = [failedTx, ...prev];
      try {
        const rawAll = localStorage.getItem('growthline_wallet_transactions');
        const allList = rawAll ? JSON.parse(rawAll) : [];
        localStorage.setItem('growthline_wallet_transactions', JSON.stringify([failedTx, ...allList]));
      } catch (e) {}
      return updated;
    });

    try {
      crmApi.recordFailedTransaction({
        customerId: customer?.id,
        phone: customer?.phone,
        username: customer?.username,
        amount: failedTx.amount,
        referenceUtr: failedTx.ref,
        description: failedTx.desc,
        failureReason: failedTx.failureReason,
        paymentMethod: failedTx.method,
      }).catch((err) => console.warn('[Record failed tx non-fatal]', err));
    } catch (e) {}
  };

  const handleDeductDailyAdSpend = async (overrideSpend) => {
    const spend = overrideSpend ? Number(overrideSpend) : (customer.dailyAdSpend || 550);
    if (walletBalance >= spend) {
      // Current day code in India / local time
      const dayCodes = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
      const todayDayCode = dayCodes[new Date().getDay()];

      const currentDays = Array.isArray(customer.activeDays) && customer.activeDays.length > 0
        ? customer.activeDays
        : ['MON', 'TUE', 'WED', 'THU', 'FRI'];
      const nextActiveDays = currentDays.includes(todayDayCode)
        ? currentDays
        : [...currentDays, todayDayCode];

      let newBal = walletBalance - spend;
      let backendTx = null;

      try {
        const res = await crmApi.deductDailyAdSpend({
          customerId: customer?.id,
          phone: customer?.phone,
          username: customer?.username,
          amount: spend,
          activeDays: nextActiveDays,
          force: true,
          manual: true,
        });
        if (res && typeof res.walletBalance === 'number') {
          newBal = res.walletBalance;
        }
        if (res && res.transaction) {
          backendTx = res.transaction;
        }
      } catch (err) {
        console.warn('[DeductDailyAdSpend] server error, updating local:', err);
      }

      setWalletBalance(newBal);

      const newTx = backendTx || {
        id: `tx_${Date.now()}`,
        customerId: customer?.id || '',
        customerPhone: customer?.phone || '',
        customerUsername: customer?.username || '',
        company: customer?.companyName || customer?.name || '',
        date: 'Today, Just now',
        ref: `SYS-DAILY-${Date.now().toString().slice(-6)}`,
        desc: `Daily Lead Delivery Pacing - Per-Day Service (${todayDayCode}) (-${currencySymbol}${spend})`,
        type: 'Debit',
        amount: spend,
        balance: newBal,
        method: 'Daily Auto-Debit',
        status: 'Settled ✓',
      };

      setTransactions((prev) => {
        const updated = [newTx, ...prev.filter((t) => (t.ref || t.id) !== (newTx.ref || newTx.id))];
        try {
          const rawAll = localStorage.getItem('growthline_wallet_transactions');
          const allList = rawAll ? JSON.parse(rawAll) : [];
          localStorage.setItem('growthline_wallet_transactions', JSON.stringify([newTx, ...allList.filter((t) => (t.ref || t.id) !== (newTx.ref || newTx.id))]));
        } catch (e) {}
        return updated;
      });

      setCustomer((prev) => {
        const updated = {
          ...prev,
          balance: newBal,
          walletBalance: newBal,
          dailyAdSpend: spend,
          dailyPacing: spend,
          totalAdSpent: (Number(prev.totalAdSpent) || 0) + spend,
          adCampaignActive: true,
          activeDays: nextActiveDays,
          lastDeductedAt: new Date().toISOString(),
          isDeductedToday: true,
          lockedDays: Array.from(new Set([...(prev?.lockedDays || []), todayDayCode])),
        };
        try {
          localStorage.setItem('growthline_active_user', JSON.stringify(updated));
        } catch (e) {}
        return updated;
      });

      // Refresh workspace so any held leads unlocked by activating Today appear in My Leads immediately
      crmApi
        .getMyWorkspace()
        .then((ws) => {
          if (!ws || !ws.ok) return;
          if (ws.customer) {
            setWalletBalance(Number(ws.customer.walletBalance ?? ws.customer.balance ?? newBal));
            setCustomer((prev) => ({ ...prev, ...ws.customer }));
          }
          if (Array.isArray(ws.leads)) setLeads(ws.leads);
          if (Array.isArray(ws.transactions)) setTransactions(ws.transactions);
        })
        .catch(() => {});

      return { success: true, message: `Successfully deducted ${currencySymbol}${spend} daily pacing for today!` };
    }
    return { success: false, message: `Insufficient balance! Wallet has ${currencySymbol}${walletBalance.toFixed(0)}, needs ${currencySymbol}${spend}.` };
  };

  const handleUpdateCustomer = (updates) => {
    const targetId = customer?.id || customer?.phone || updates.id || updates.phone;
    if (targetId) {
      const hasWalletOrScheduleKeys =
        updates.activeDays !== undefined ||
        updates.scheduledDates !== undefined ||
        updates.schedulePreset !== undefined ||
        updates.dailyAdSpend !== undefined ||
        updates.adCampaignActive !== undefined;
      const hasProfileKeys =
        updates.companyName !== undefined ||
        updates.category !== undefined ||
        updates.city !== undefined ||
        updates.state !== undefined ||
        updates.email !== undefined ||
        updates.contactPerson !== undefined ||
        updates.website !== undefined ||
        updates.domain !== undefined ||
        updates.industry !== undefined;

      if (hasWalletOrScheduleKeys) {
        crmApi
          .patchCustomer(targetId, updates)
          .then((savedCust) => {
            if (savedCust && typeof savedCust === 'object') {
              const spotTxs = Array.isArray(savedCust.__spotTransactions) ? savedCust.__spotTransactions : [];
              const spotCount = Number(savedCust.__spotBookedDates || 0);
              const cleanSaved = { ...savedCust };
              delete cleanSaved.__spotTransactions;
              delete cleanSaved.__spotBookedDates;

              if (typeof cleanSaved.walletBalance === 'number' || typeof cleanSaved.balance === 'number') {
                setWalletBalance(Number(cleanSaved.walletBalance ?? cleanSaved.balance ?? 0));
              }
              if (spotTxs.length > 0) {
                setTransactions((prev) => {
                  const existingRefs = new Set(prev.map((t) => t.ref || t.id));
                  const fresh = spotTxs.filter((t) => !existingRefs.has(t.ref || t.id));
                  return [...fresh, ...prev];
                });
                Swal.fire({
                  toast: true,
                  position: 'top-end',
                  icon: 'success',
                  title: `${spotCount} Delivery Day${spotCount > 1 ? 's' : ''} Paid & Booked!`,
                  text: `New Wallet Balance: ${currencySymbol}${Number(cleanSaved.walletBalance ?? cleanSaved.balance ?? 0).toLocaleString('en-IN')}`,
                  showConfirmButton: false,
                  timer: 2800,
                });
              }

              setCustomer((prev) => {
                const merged = { ...prev, ...cleanSaved };
                try {
                  localStorage.setItem('growthline_active_user', JSON.stringify(merged));
                } catch (e) {}
                return merged;
              });

              crmApi
                .getMyWorkspace()
                .then((ws) => {
                  if (!ws || !ws.ok) return;
                  if (Array.isArray(ws.leads)) setLeads(ws.leads);
                  if (Array.isArray(ws.transactions)) setTransactions(ws.transactions);
                  if (ws.customer) {
                    setCustomer((prev) => ({ ...prev, ...ws.customer }));
                  }
                })
                .catch(() => {});
            }
          })
          .catch((err) => {
            console.warn('Backend schedule/wallet patch note:', err.message);
            Swal.fire({
              icon: 'warning',
              title: 'Could Not Book Selected Day',
              text: err.message || 'Please check your Growth Wallet balance and retry.',
              confirmButtonColor: '#4f46e5',
            });
          });
      } else if (hasProfileKeys) {
        crmApi
          .updateCustomerProfile(targetId, updates)
          .then(() => crmApi.syncStateFromPostgres().catch(() => {}))
          .catch((err) => console.warn('Backend customer profile update note:', err.message));
      } else {
        crmApi
          .patchCustomer(targetId, updates)
          .catch((err) => console.warn('Backend customer patch note:', err.message));
      }
    }

    setCustomer((prev) => {
      const rawUpdated = { ...prev, ...updates };
      const evalRes = evaluateCustomerProfileCompletion(rawUpdated);
      const updated = {
        ...rawUpdated,
        profileStatus: evalRes.profileStatus,
        profile_status: evalRes.profileStatus,
        kycPercent: evalRes.kycPercent,
      };
      try {
        localStorage.setItem('growthline_active_user', JSON.stringify(updated));
        const rawCusts = localStorage.getItem('growthline_registered_customers');
        if (rawCusts) {
          const parsed = JSON.parse(rawCusts);
          if (Array.isArray(parsed)) {
            const synced = parsed.map((c) => {
              if (c.id === updated.id || c.phone === updated.phone || c.phone === prev.phone || c.username === updated.username) {
                return {
                  ...c,
                  ...updates,
                  name: updated.companyName || updated.name || c.name,
                  companyName: updated.companyName || updated.name || c.companyName,
                  contact: updated.contactPerson || updated.contact || c.contact,
                  contactPerson: updated.contactPerson || updated.contact || c.contactPerson,
                  profileStatus: evalRes.profileStatus,
                  profile_status: evalRes.profileStatus,
                  kycPercent: evalRes.kycPercent,
                  verified: true,
                };
              }
              return c;
            });
            localStorage.setItem('growthline_registered_customers', JSON.stringify(synced));
          }
        }

        // Sync Desk 02 (Pending Verification)
        const rawPV = localStorage.getItem('growthline_pending_verifications');
        if (rawPV) {
          const parsedPV = JSON.parse(rawPV);
          if (Array.isArray(parsedPV)) {
            const syncedPV = parsedPV.map((pv) => {
              if (pv.customerId === updated.id || pv.phone === updated.phone || pv.phone === prev.phone) {
                return {
                  ...pv,
                  company: updated.companyName || pv.company,
                  contact: updated.contactPerson || pv.contact,
                  phone: updated.phone || pv.phone,
                  profileStatus: evalRes.profileStatus,
                  queueType: evalRes.isComplete && (pv.paymentStatus === 'verified' || pv.paymentStatus === 'paid') ? 'Completed' : (evalRes.isComplete ? 'Payment Pending' : 'Profile Incomplete'),
                };
              }
              return pv;
            });
            localStorage.setItem('growthline_pending_verifications', JSON.stringify(syncedPV));
          }
        }

        // Sync Desk 05 (Payment Records)
        const rawPay = localStorage.getItem('growthline_payment_records');
        if (rawPay) {
          const parsedPay = JSON.parse(rawPay);
          if (Array.isArray(parsedPay)) {
            const syncedPay = parsedPay.map((pr) => {
              if (pr.customerId === updated.id || pr.phone === updated.phone || pr.phone === prev.phone) {
                return {
                  ...pr,
                  company: updated.companyName || pr.company,
                  contact: updated.contactPerson || pr.contact,
                  phone: updated.phone || pr.phone,
                  city: updated.city || pr.city,
                };
              }
              return pr;
            });
            localStorage.setItem('growthline_payment_records', JSON.stringify(syncedPay));
          }
        }

        window.dispatchEvent(new CustomEvent('growthline_customer_registered', { detail: updated }));
        window.dispatchEvent(new CustomEvent('growthline_active_user_changed', { detail: updated }));
      } catch (e) {}
      return updated;
    });
  };

  const handleUnbookFutureDate = async (dateIso) => {
    const targetId = customer?.id || customer?.phone;
    if (!targetId || !dateIso) return false;
    try {
      const res = await crmApi.unbookFutureDate({
        customerId: customer?.id,
        phone: customer?.phone,
        dateIso,
      });
      if (res && res.ok) {
        const nextBal = Number(res.walletBalance ?? walletBalance);
        setWalletBalance(nextBal);
        setCustomer((prev) => {
          const updated = {
            ...prev,
            balance: nextBal,
            walletBalance: nextBal,
            bookedDates: Array.isArray(res.bookedDates) ? res.bookedDates : (prev.bookedDates || []).filter((d) => d !== dateIso),
            scheduledDates: Array.isArray(res.scheduledDates) ? res.scheduledDates : (prev.scheduledDates || []).filter((d) => d !== dateIso),
          };
          try {
            localStorage.setItem('growthline_active_user', JSON.stringify(updated));
          } catch (e) {}
          return updated;
        });
        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: `${currencySymbol}${res.refundedAmount} Returned to Wallet!`,
          text: `Future slot ${dateIso} cancelled.`,
          showConfirmButton: false,
          timer: 2600,
        });
        return true;
      }
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Cannot Cancel Slot',
        text: err.message || 'Unable to cancel this scheduled date.',
      });
    }
    return false;
  };

  const pendingFollowupsCount = leads.filter((l) => (l.status === 'In Follow-up' || l.status === 'Callback') && l.status !== 'Dropped').length;

  
  const handlePaymentModalPay = (amount, paymentId) => {
    const payAmount = Number(amount) || 600;
    const refCode = paymentId || `rzp_pay_${Date.now().toString().slice(-8)}`;
    
    // Top up wallet, update Growth Wallet balance, add wallet transaction, create invoice, and record in Desk 05
    handleTopUpWallet(payAmount, refCode, {
      desc: `Lead Generation & Growth Wallet Credit (₹${payAmount.toLocaleString('en-IN')})`,
      method: 'Razorpay Secure (UPI/Card)',
    });

    setIsPaymentModalOpen(false);

    // Open the complete business information submission page/modal
    setIsBusinessProfileModalOpen(true);
  };

  
  const handleSaveBusinessProfile = (profileData) => {
    const idOrPhone = customer?.id || customer?.phone || profileData.phone;
    if (idOrPhone) {
      crmApi
        .updateCustomerProfile(idOrPhone, profileData)
        .then(() => crmApi.syncStateFromPostgres())
        .catch(() => {});
    }
    setCustomer((prev) => {
      const nowStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) + ', Today';
      const cleanPrev = sanitizeCustomerProfileFields(prev);
      const draftUpdated = {
        ...prev,
        companyName: profileData.companyName || prev.companyName || '',
        name: profileData.companyName || prev.name || '',
        category: profileData.category || cleanPrev.category || '',
        industry: profileData.industry || profileData.category || cleanPrev.industry || '',
        domain: profileData.website || prev.domain || '',
        website: profileData.website || prev.website || '',
        contactPerson: profileData.contactPerson || prev.contactPerson || '',
        contact: profileData.contactPerson || prev.contact || '',
        email: profileData.email || prev.email || '',
        phone: profileData.phone || prev.phone || '',
        personalEmail: profileData.personalEmail || prev.personalEmail || '',
        city: profileData.city || cleanPrev.city || '',
        state: profileData.state || cleanPrev.state || '',
        country: profileData.country || prev.country || 'India',
        verified: true,
        completedAt: nowStr,
      };
      const evalRes = evaluateCustomerProfileCompletion({ ...draftUpdated, profileStatus: 'complete' });
      const updated = {
        ...draftUpdated,
        profile_status: evalRes.profileStatus,
        profileStatus: evalRes.profileStatus,
        kycPercent: evalRes.kycPercent,
      };

      try {
        localStorage.setItem('growthline_active_user', JSON.stringify(updated));

        // Sync with Desk 1 (Customer Registrations) and Desk 4 (Profile Completion)
        const rawCusts = localStorage.getItem('growthline_registered_customers');
        let parsed = rawCusts ? JSON.parse(rawCusts) : [];
        let matched = false;

        const synced = parsed.map((c) => {
          if (c.phone === updated.phone || c.phone === prev.phone || c.username === updated.username || c.id === updated.id) {
            matched = true;
            return {
              ...c,
              name: updated.companyName,
              companyName: updated.companyName,
              contact: updated.contactPerson,
              contactPerson: updated.contactPerson,
              phone: updated.phone,
              email: updated.email,
              personalEmail: updated.personalEmail,
              category: updated.category,
              industry: updated.industry,
              website: updated.website,
              city: updated.city,
              state: updated.state,
              country: updated.country,
              profileStatus: 'complete',
              profile_status: 'complete',
              paymentStatus: updated.paymentStatus || 'paid',
              payment_status: updated.paymentStatus || 'paid',
              balance: updated.walletBalance || 0,
              kycPercent: 100,
              verified: true,
              isSelfRegistered: true,
              completedAt: nowStr,
            };
          }
          return c;
        });

        if (!matched) {
          synced.unshift({
            id: updated.id || 'cust_reg_' + Date.now(),
            username: updated.username || '',
            name: updated.companyName,
            companyName: updated.companyName,
            contact: updated.contactPerson,
            contactPerson: updated.contactPerson,
            phone: updated.phone,
            email: updated.email,
            personalEmail: updated.personalEmail,
            category: updated.category,
            industry: updated.industry,
            website: updated.website,
            city: updated.city,
            state: updated.state,
            country: updated.country,
            profileStatus: 'complete',
            profile_status: 'complete',
            paymentStatus: updated.paymentStatus || 'paid',
            payment_status: updated.paymentStatus || 'paid',
            amountPaid: updated.totalLifetimePaid || 0,
            balance: updated.walletBalance || 0,
            runwayDays: Math.floor((updated.walletBalance || 0) / 550),
            status: 'active',
            kycPercent: 100,
            verified: true,
            isSelfRegistered: true,
            registeredAt: 'Today',
            completedAt: nowStr,
            registeredFrom: 'http://localhost:5173/#register',
          });
        }

        localStorage.setItem('growthline_registered_customers', JSON.stringify(synced));

        // Also sync Desk 02 (Pending Verification) with updated company name & profile completion
        const rawPV = localStorage.getItem('growthline_pending_verifications');
        if (rawPV) {
          const parsedPV = JSON.parse(rawPV);
          if (Array.isArray(parsedPV)) {
            const syncedPV = parsedPV.map((pv) => {
              if (pv.customerId === updated.id || pv.phone === updated.phone || pv.phone === prev.phone) {
                return {
                  ...pv,
                  company: updated.companyName || pv.company,
                  contact: updated.contactPerson || pv.contact,
                  phone: updated.phone || pv.phone,
                  profileStatus: 'complete',
                  queueType: pv.paymentStatus === 'verified' || pv.paymentStatus === 'paid' ? 'Completed' : 'Payment Pending',
                };
              }
              return pv;
            });
            localStorage.setItem('growthline_pending_verifications', JSON.stringify(syncedPV));
          }
        }

        // Also sync Desk 05 (Payment Collection Ledger) so existing payment rows show the newly configured company name
        const rawPay = localStorage.getItem('growthline_payment_records');
        if (rawPay) {
          const parsedPay = JSON.parse(rawPay);
          if (Array.isArray(parsedPay)) {
            const syncedPay = parsedPay.map((pr) => {
              if (pr.customerId === updated.id || pr.phone === updated.phone || pr.phone === prev.phone) {
                return {
                  ...pr,
                  company: updated.companyName || pr.company,
                  contact: updated.contactPerson || pr.contact,
                  phone: updated.phone || pr.phone,
                  city: updated.city || pr.city,
                };
              }
              return pr;
            });
            localStorage.setItem('growthline_payment_records', JSON.stringify(syncedPay));
          }
        }

        window.dispatchEvent(new CustomEvent('growthline_customer_registered', { detail: updated }));
        window.dispatchEvent(new CustomEvent('growthline_active_user_changed', { detail: updated }));
      } catch (err) {
        console.error('Failed to sync profile completion details', err);
      }

      return updated;
    });

    setIsBusinessProfileModalOpen(false);
    // Once payment and profile registration are done, land directly on http://localhost:5173/app/lead#app/dashboard
    handleSwitchTab('dashboard');
  };

  const handleOpenRegistrationFlow = () => {
    if (customer.paymentStatus !== 'paid' && customer.payment_status !== 'paid') {
      setIsPaymentModalOpen(true);
    } else {
      setIsBusinessProfileModalOpen(true);
    }
  };

  const handleToggleCampaign = async (forceState) => {
    const dailyLimit = Number(customer.dailyAdSpend || (customer?.currency === 'USD' ? 10 : 550));
    const nextActive = typeof forceState === 'boolean' ? forceState : !customer.adCampaignActive;

    // 1. If user clicks Start but it's ALREADY active
    if (forceState === true && customer.adCampaignActive) {
      Swal.fire({
        icon: 'info',
        title: 'Lead Delivery Already Active',
        html: `Your lead delivery schedule is currently <strong>Running (Active)</strong> and pacing at <strong>${currencySymbol}${dailyLimit.toLocaleString()}/day</strong>.<br/><br/>Verified buyer lead matching and dispatch are active.`,
        confirmButtonText: 'Understood',
        confirmButtonColor: '#059669',
      });
      return;
    }

    // 2. If user clicks Stop but it's ALREADY stopped
    if (forceState === false && !customer.adCampaignActive) {
      Swal.fire({
        icon: 'info',
        title: 'Lead Delivery Already Paused',
        html: `Your lead delivery schedule is currently <strong>Paused (Off)</strong>.<br/><br/>Click <strong>Start</strong> whenever you are ready to activate buyer lead delivery.`,
        confirmButtonText: 'Understood',
        confirmButtonColor: '#64748b',
      });
      return;
    }

    // Authoritative IST check: Was today's schedule ALREADY pre-booked in advance?
    const kolkataNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
    const todayIso = `${kolkataNow.getFullYear()}-${String(kolkataNow.getMonth() + 1).padStart(2, '0')}-${String(kolkataNow.getDate()).padStart(2, '0')}`;
    const dayCodes = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    const todayDayCode = dayCodes[kolkataNow.getDay()];
    const bookedDatesList = Array.isArray(customer.bookedDates) ? customer.bookedDates : [];
    const isTodayAlreadyPaid = Boolean(
      customer.isDeductedToday ||
      bookedDatesList.includes(todayIso) ||
      (customer.lastDeductedAt &&
        new Date(customer.lastDeductedAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) === todayIso)
    );

    // Find earliest unbooked advance date starting strictly from Tomorrow (T+1)
    let nextAdvanceIso = '';
    let nextAdvanceDayCode = dayCodes[(kolkataNow.getDay() + 1) % 7];
    let nextAdvanceLabel = 'Tomorrow';
    for (let dOff = 1; dOff <= 30; dOff += 1) {
      const cand = new Date(kolkataNow);
      cand.setDate(kolkataNow.getDate() + dOff);
      const cIso = `${cand.getFullYear()}-${String(cand.getMonth() + 1).padStart(2, '0')}-${String(cand.getDate()).padStart(2, '0')}`;
      if (!bookedDatesList.includes(cIso)) {
        nextAdvanceIso = cIso;
        nextAdvanceDayCode = dayCodes[cand.getDay()];
        const fmt = cand.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' });
        nextAdvanceLabel = dOff === 1 ? `Tomorrow (${fmt})` : fmt;
        break;
      }
    }

    // 3. Low Balance Check: ONLY block when today is NOT already paid and wallet balance < dailySpend!
    if (nextActive && !isTodayAlreadyPaid && walletBalance < dailyLimit) {
      Swal.fire({
        icon: 'warning',
        title: `Top Up ${currencySymbol}${dailyLimit.toLocaleString()} to Book ${nextAdvanceLabel}`,
        html: `Same-day activation is closed so our team can prepare your strategy &amp; creatives in advance.<br/><br/>Your Growth Wallet has <strong style="color:#ef4444;">${currencySymbol}${walletBalance.toLocaleString()}</strong> — top up <strong>${currencySymbol}${dailyLimit.toLocaleString()}</strong> to pre-book <strong>${nextAdvanceLabel}</strong>.`,
        showCancelButton: true,
        confirmButtonText: '+ Top Up Wallet Now',
        confirmButtonColor: '#4f46e5',
        cancelButtonText: 'Cancel',
      }).then((res) => {
        if (res.isConfirmed) {
          setIsAddFundsOpen(true);
        }
      });
      return;
    }

    // 4A. ADVANCE NEXT-DAY BOOKING FLOW (When Today was NOT pre-booked in advance)
    if (nextActive && !isTodayAlreadyPaid) {
      const confirmAdvance = await Swal.fire({
        icon: 'question',
        title: `Pre-Book Delivery for ${nextAdvanceLabel}?`,
        html: `
          <div style="text-align: left; background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 12px; padding: 14px; margin: 10px 0; font-family: inherit;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
              <span style="color: #64748b; font-size: 0.85rem;">Scheduled Delivery Day:</span>
              <strong style="color: #4f46e5; font-size: 0.96rem;">${nextAdvanceLabel}</strong>
            </div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
              <span style="color: #64748b; font-size: 0.85rem;">Growth Wallet Balance:</span>
              <strong style="color: #0f172a; font-size: 0.96rem;">${currencySymbol}${walletBalance.toLocaleString()}</strong>
            </div>
            <div style="border-top: 1px dashed #cbd5e1; padding-top: 6px; display: flex; justify-content: space-between;">
              <span style="color: #64748b; font-size: 0.85rem;">Advance Slot Deduction:</span>
              <span style="color: #047857; font-weight: 800; font-size: 0.88rem;">-${currencySymbol}${dailyLimit.toLocaleString()} (Settled Now ✓)</span>
            </div>
          </div>
          <p style="font-size: 0.84rem; color: #475569; margin: 0;">
            Same-day activation is closed so our team gets proper preparation time for your <strong>strategy, creatives &amp; targeting</strong> today — live buyer leads begin on <strong>${nextAdvanceLabel}</strong>!
          </p>
        `,
        showCancelButton: true,
        confirmButtonText: `📅 Book ${nextAdvanceLabel} (${currencySymbol}${dailyLimit.toLocaleString()})`,
        confirmButtonColor: '#4f46e5',
        cancelButtonText: 'Cancel',
      });

      if (!confirmAdvance.isConfirmed) return;

      const existingSched = Array.isArray(customer.scheduledDates) ? customer.scheduledDates : [];
      const mergedDates = Array.from(
        new Set([...bookedDatesList, ...existingSched.filter((d) => d > todayIso), nextAdvanceIso])
      ).sort();
      const currentCodes = Array.isArray(customer.activeDays)
        ? customer.activeDays.filter((c) => c !== todayDayCode)
        : [];
      const mergedCodes = Array.from(new Set([...currentCodes, nextAdvanceDayCode]));

      handleUpdateCustomer({
        scheduledDates: mergedDates,
        activeDays: mergedCodes,
        schedulePreset: 'custom',
        spotBook: true,
      });
      return;
    }

    // 4B. RESUMING TODAY'S ALREADY PRE-BOOKED DELIVERY (₹0 Extra Charge)
    const currentDays = Array.isArray(customer.activeDays) && customer.activeDays.length > 0
      ? customer.activeDays
      : [todayDayCode];

    const nextActiveDays = nextActive && !currentDays.includes(todayDayCode)
      ? [...currentDays, todayDayCode]
      : currentDays;

    if (nextActive) {
      const confirmStart = await Swal.fire({
        icon: 'question',
        title: "Resume Today's Paid Delivery?",
        html: `
          <div style="text-align: left; background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 12px; padding: 14px; margin: 10px 0; font-family: inherit;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
              <span style="color: #64748b; font-size: 0.85rem;">Daily Lead Delivery Pacing:</span>
              <strong style="color: #059669; font-size: 1rem;">${currencySymbol}${dailyLimit.toLocaleString()}/day</strong>
            </div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
              <span style="color: #64748b; font-size: 0.85rem;">Growth Wallet Balance:</span>
              <strong style="color: #4f46e5; font-size: 1rem;">${currencySymbol}${walletBalance.toLocaleString()}</strong>
            </div>
            <div style="border-top: 1px dashed #cbd5e1; padding-top: 6px; display: flex; justify-content: space-between;">
              <span style="color: #64748b; font-size: 0.85rem;">Today (${todayDayCode}) Charge:</span>
              <span style="color: #047857; font-weight: 800; font-size: 0.85rem;">${isTodayAlreadyPaid ? `${currencySymbol}0 — Already Paid & Booked ✓` : `Deduct ${currencySymbol}${dailyLimit.toLocaleString()}`}</span>
            </div>
          </div>
          <p style="font-size: 0.88rem; color: #475569; margin: 0;">
            ${isTodayAlreadyPaid
              ? 'Today\'s delivery was already paid earlier today. Resuming now charges <strong>' + currencySymbol + '0</strong>.'
              : 'Clicking <strong>Start</strong> will activate your verified buyer lead delivery and book today\'s schedule.'}
          </p>
        `,
        showCancelButton: true,
        confirmButtonText: isTodayAlreadyPaid
          ? `▶ Resume Delivery (${currencySymbol}0 Extra)`
          : `▶ Deduct ${currencySymbol}${dailyLimit.toLocaleString()} & Start`,
        confirmButtonColor: '#059669',
        cancelButtonText: 'Cancel',
      });

      if (!confirmStart.isConfirmed) return;

      try {
        const deductRes = await crmApi.deductDailyAdSpend({
          customerId: customer.id,
          phone: customer.phone,
          username: customer.username,
          amount: dailyLimit,
          activeDays: nextActiveDays,
        });

        if (deductRes && deductRes.ok) {
          if (deductRes.customer) {
            setCustomer(deductRes.customer);
            try {
              localStorage.setItem('growthline_active_user', JSON.stringify(deductRes.customer));
            } catch (e) {}
          }
          if (typeof deductRes.walletBalance === 'number') {
            setWalletBalance(deductRes.walletBalance);
          } else if (typeof deductRes.balance === 'number') {
            setWalletBalance(deductRes.balance);
          }
          if (deductRes.transaction) {
            setTransactions((prev) => [deductRes.transaction, ...prev]);
          }

          // Trigger state sync for fresh wallet transaction ledger
          crmApi.syncStateFromPostgres().catch(() => {});

          if (deductRes.alreadyDeducted) {
            Swal.fire({
              icon: 'success',
              title: 'Lead Delivery is LIVE!',
              html: `Today's delivery schedule was already booked &amp; paid.<br/>Lead delivery is now <strong>Running (Active)</strong> without duplicate deduction.`,
              timer: 2400,
              showConfirmButton: false,
            });
          } else {
            Swal.fire({
              icon: 'success',
              title: 'Lead Delivery Activated & Booked!',
              html: `<strong>${currencySymbol}${dailyLimit.toLocaleString()}</strong> deducted from your Growth Wallet.<br/>Today's lead delivery schedule is now <strong>🎯 BOOKED &amp; ACTIVE</strong>.<br/><br/>Remaining Wallet Balance: <strong style="color:#059669;">${currencySymbol}${(deductRes.walletBalance ?? (walletBalance - dailyLimit)).toLocaleString()}</strong>`,
              timer: 3000,
              showConfirmButton: false,
            });
          }
        } else {
          throw new Error(deductRes?.error || 'Could not deduct daily pacing');
        }
      } catch (err) {
        console.error('Failed to deduct and activate delivery:', err);
        if (err.message && (err.message.includes('Insufficient') || err.message.includes('balance'))) {
          Swal.fire({
            icon: 'warning',
            title: 'Growth Wallet Balance is Low',
            html: `${err.message}<br/><br/>Please top up your wallet to activate lead delivery.`,
            showCancelButton: true,
            confirmButtonText: '+ Top Up Wallet Now',
            confirmButtonColor: '#4f46e5',
            cancelButtonText: 'Cancel',
          }).then((res) => {
            if (res.isConfirmed) {
              setIsAddFundsOpen(true);
            }
          });
        } else {
          Swal.fire({
            icon: 'error',
            title: 'Could Not Activate Delivery',
            text: err.message || 'An error occurred while activating lead delivery. Please retry.',
            confirmButtonColor: '#059669',
          });
        }
      }
    } else {
      // Pausing Delivery
      try {
        const confirmStop = await Swal.fire({
          icon: 'warning',
          title: 'Pause Lead Delivery?',
          html: `Are you sure you want to pause your lead delivery schedule?<br/><br/>Daily wallet deductions and active buyer lead dispatch will be <strong>paused</strong>.`,
          showCancelButton: true,
          confirmButtonText: '⏹ Yes, Pause Delivery',
          confirmButtonColor: '#dc2626',
          cancelButtonText: 'Keep Running',
        });
        if (!confirmStop.isConfirmed) return;
        const patchRes = await crmApi.patchCustomer(customer.id, {
          adCampaignActive: false,
        });

        const updatedCust = patchRes?.customer || patchRes;
        if (updatedCust && typeof updatedCust === 'object') {
          setCustomer((prev) => {
            const merged = { ...prev, ...updatedCust, adCampaignActive: false };
            try {
              localStorage.setItem('growthline_active_user', JSON.stringify(merged));
            } catch (e) {}
            return merged;
          });
        } else {
          setCustomer((prev) => {
            const merged = { ...prev, adCampaignActive: false };
            try {
              localStorage.setItem('growthline_active_user', JSON.stringify(merged));
            } catch (e) {}
            return merged;
          });
        }

        Swal.fire({
          icon: 'info',
          title: 'Lead Delivery Paused (Off)',
          html: `Your delivery schedule has been paused. Daily wallet pacing will not be deducted until you start it again.`,
          timer: 2200,
          showConfirmButton: false,
        });
      } catch (err) {
        console.error('Failed to pause campaign:', err);
      }
    }
  };

  return (
    <div
      className={`portal-app-root portal-layout-container adm-theme-scope ${isSidebarCollapsed ? 'collapsed' : ''} ${isMobileDrawerOpen ? 'mobile-drawer-active' : ''}`}
      data-admin-theme={theme}
    >
      {/* Mobile Top Bar (visible on screens <= 860px) */}
      <header className="portal-mobile-top-bar">
        <div className="portal-mobile-top-left">
          <button
            type="button"
            className="btn-mobile-hamburger"
            onClick={() => setIsMobileDrawerOpen(true)}
            title="Open Navigation Menu"
            aria-label="Open Navigation Menu"
          >
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>

          <div
            className="mobile-brand-title"
            onClick={() => handleSwitchTab('dashboard')}
            style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}
          >
            <img
              src="/AdMafia-Logo.png"
              alt="Ad Mafia Marketing"
              style={{ height: '30px', width: 'auto', objectFit: 'contain', background: '#ffffff', padding: '2px 5px', borderRadius: '6px', flexShrink: 0 }}
            />
            <span className="portal-logo-text" style={{ fontSize: '0.98rem', whiteSpace: 'nowrap' }}>
              Ad <b>Mafia</b>
            </span>
          </div>
        </div>

        <div className="portal-mobile-top-actions">
          <button
            type="button"
            className="mobile-wallet-pill"
            onClick={() => handleSwitchTab('wallet')}
            title="View Wallet Balance"
          >
            <span className="dot-green"></span>
            <span>{currencySymbol}{walletBalance.toFixed(0)}</span>
          </button>

          <AdminThemeToggle compact />

          {isMobileViewport && (
            <NotificationBell
              variant={isDark ? 'dark' : 'light'}
              onNavigateLink={handleNotificationNavigate}
            />
          )}

          <button
            type="button"
            className="portal-mobile-logout-btn"
            onClick={() => onSignOut && onSignOut()}
            title="Sign Out"
            aria-label="Sign Out"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
          </button>
        </div>
      </header>

      {/* Backdrop for mobile drawer */}
      {isMobileDrawerOpen && (
        <div
          className="portal-mobile-backdrop"
          onClick={() => setIsMobileDrawerOpen(false)}
        />
      )}

      {/* SIDEBAR NAVIGATION */}
      <aside className={`portal-sidebar ${isMobileDrawerOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-top">
          <div className="portal-logo-wrap" onClick={() => handleSwitchTab('dashboard')} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <img
              src="/AdMafia-Logo.png"
              alt="Ad Mafia Marketing"
              className="portal-sidebar-logo-img"
              style={{
                height: !showSidebarLabels ? '34px' : '40px',
                width: 'auto',
                objectFit: 'contain',
                background: '#ffffff',
                padding: '4px 7px',
                borderRadius: '8px',
              }}
            />
            {showSidebarLabels && (
              <span className="portal-logo-text">
                Ad <b>Mafia</b> <span>CRM</span>
              </span>
            )}
          </div>

          <button
            type="button"
            className="btn-sidebar-collapse"
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            title="Toggle Sidebar Rail"
          >
            {isSidebarCollapsed ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            )}
          </button>

          <button
            type="button"
            className="btn-mobile-sidebar-close"
            onClick={() => setIsMobileDrawerOpen(false)}
            title="Close Menu"
            aria-label="Close Menu"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Navigation Items (Consolidated 7 ➔ 4 Focused Workspaces) */}
        <nav className="portal-nav-menu">
          <div className="nav-group-label">{showSidebarLabels && 'WORKSPACE'}</div>

          {/* 1. Overview */}
          <button
            type="button"
            className={`nav-item-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => handleSwitchTab('dashboard')}
            title="Overview (/app/dashboard)"
          >
            <span className="nav-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="9" rx="1.5" />
                <rect x="14" y="3" width="7" height="5" rx="1.5" />
                <rect x="14" y="12" width="7" height="9" rx="1.5" />
                <rect x="3" y="16" width="7" height="5" rx="1.5" />
              </svg>
            </span>
            {showSidebarLabels && <span className="nav-title">Overview</span>}
          </button>

          {/* 2. My Leads (Unified Pipeline + Follow-ups + IST Date Filters) */}
          <button
            type="button"
            className={`nav-item-btn ${activeTab === 'leads' ? 'active' : ''}`}
            onClick={() => handleSwitchTab('leads')}
            title="My Leads & Follow-ups (/app/lead)"
          >
            <span className="nav-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 12h-6l-2 3h-4l-2-3H2" />
                <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
              </svg>
            </span>
            {showSidebarLabels && (
              <>
                <span className="nav-title">My Leads</span>
                <span className="nav-badge-count">{leads.filter((l) => l.status !== 'Dropped').length}</span>
              </>
            )}
          </button>

          {/* 3. Wallet & Invoices */}
          <button
            type="button"
            className={`nav-item-btn ${activeTab === 'wallet' ? 'active' : ''}`}
            onClick={() => handleSwitchTab('wallet')}
            title="Wallet & Invoices (/app/wallet)"
          >
            <span className="nav-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <line x1="2" y1="10" x2="22" y2="10" />
              </svg>
            </span>
            {showSidebarLabels && (
              <>
                <span className="nav-title">Wallet &amp; Invoices</span>
                <span className={`nav-badge-wallet ${walletBalance <= 0 ? 'zero' : ''}`}>
                  {currencySymbol}{walletBalance.toFixed(0)}
                </span>
              </>
            )}
          </button>

          {/* 4. Business Profile (Live Completion % Encouragement Badge) */}
          <button
            type="button"
            className={`nav-item-btn ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => handleSwitchTab('profile')}
            title="Business Profile (/app/profile)"
          >
            <span className="nav-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </span>
            {showSidebarLabels && (
              <>
                <span className="nav-title">Business Profile</span>
                {evaluateCustomerProfileCompletion(customer).isComplete ? (
                  <span className="nav-badge-wallet" title="Profile 100% Verified">✓</span>
                ) : (
                  <span
                    className="nav-badge-count coral"
                    style={{ background: '#f59e0b', color: '#ffffff' }}
                    title="Complete profile to reach 100%"
                  >
                    {evaluateCustomerProfileCompletion(customer).kycPercent}%
                  </span>
                )}
              </>
            )}
          </button>
        </nav>

        {/* Sidebar Footer Actions */}
        <div className="sidebar-footer-actions">
          <button
            type="button"
            onClick={() => {
              setIsHelpOpen(true);
              setIsMobileDrawerOpen(false);
            }}
            className="sidebar-bottom-btn"
            title="Help & Support Desk"
          >
            <span className="nav-icon">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
                <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
              </svg>
            </span>
            {showSidebarLabels && <span>Help &amp; Support</span>}
          </button>

          {onBackToWebsite && (
            <button
              type="button"
              onClick={() => {
                setIsMobileDrawerOpen(false);
                onBackToWebsite();
              }}
              className="sidebar-bottom-btn"
              title="Return to Public Website (/website)"
            >
              <span className="nav-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="19" y1="12" x2="5" y2="12" />
                  <polyline points="12 19 5 12 12 5" />
                </svg>
              </span>
              {showSidebarLabels && <span>Back to Website</span>}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setIsMobileDrawerOpen(false);
              onSignOut && onSignOut();
            }}
            className="sidebar-bottom-btn logout"
            title="Sign Out"
          >
            <span className="nav-icon">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </span>
            {showSidebarLabels && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="portal-main-area">
        <div
          className="portal-subheader-bar"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 22px',
            background: '#ffffff',
            borderBottom: '1px solid #e2e8f0',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div className="portal-subheader-company-info" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', color: '#475569', flexWrap: 'wrap', minWidth: 0 }}>
            <span
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: '#10b981',
                display: 'inline-block',
                flexShrink: 0,
              }}
            />
            <strong className="portal-subheader-company-name" style={{ color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '220px' }}>
              {customer.companyName || customer.username || 'Business Workspace'}
            </strong>
            <span
              className="portal-subheader-verified-badge"
              style={{
                background: '#dcfce7',
                color: '#15803d',
                border: '1px solid #bbf7d0',
                padding: '1px 8px',
                borderRadius: '999px',
                fontSize: '0.7rem',
                fontWeight: 700,
                whiteSpace: 'nowrap',
              }}
            >
              WhatsApp Verified ✓
            </span>
          </div>

          {!isMobileViewport && (
            <div className="portal-subheader-desktop-actions" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                className="portal-subheader-wallet-btn"
                onClick={() => handleSwitchTab('wallet')}
                style={{
                  background: 'var(--adm-bg-subtle, #f8fafc)',
                  border: '1px solid var(--adm-border, #e2e8f0)',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: 'var(--adm-text-primary, #0f172a)',
                  cursor: 'pointer',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                Wallet: {currencySymbol}{walletBalance.toFixed(0)}
              </button>
              <AdminThemeToggle />
              <NotificationBell
                variant={isDark ? 'dark' : 'light'}
                onNavigateLink={handleNotificationNavigate}
              />
            </div>
          )}
        </div>
        <div className="portal-content-body">
          <div key={activeTab} className="am-fade-up">
          {activeTab === 'dashboard' && (
            <LeadHubOverview
              customer={customer}
              leads={leads}
              followUps={followUps}
              walletBalance={walletBalance}
              onNavigate={(tab) => handleSwitchTab(tab)}
              onOpenAddLead={() => setIsAddLeadOpen(true)}
              onOpenScheduleFollowUp={(lead) => {
                setSelectedLeadForFollowUp(lead || null);
                setIsScheduleOpen(true);
              }}
              onOpenAddFunds={() => setIsAddFundsOpen(true)}
              onUnbookFutureDate={handleUnbookFutureDate}
              onOpenCompleteRegistration={handleOpenRegistrationFlow}
              onOpenSetDailyLimit={() => setIsSetDailyLimitOpen(true)}
              onOpenConfigureDomain={() => setIsConfigureDomainOpen(true)}
              onToggleCampaign={handleToggleCampaign}
              onUpdateCustomer={handleUpdateCustomer}
              onUpdateLead={handleUpdateLead}
              t={t}
            />
          )}

          {activeTab === 'leads' && (
            <LeadPipelineInbox
              leads={leads}
              customer={customer}
              walletBalance={walletBalance}
              dailyAdSpend={customer.dailyAdSpend}
              initialFilter={leadsInitialFilter}
              onUpdateLead={handleUpdateLead}
              onOpenAddLead={() => setIsAddLeadOpen(true)}
              onOpenScheduleFollowUp={(lead) => {
                setSelectedLeadForFollowUp(lead || null);
                setIsScheduleOpen(true);
              }}
              onOpenAddFunds={() => setIsAddFundsOpen(true)}
              onToggleCampaign={handleToggleCampaign}
              onUnbookFutureDate={handleUnbookFutureDate}
              onOpenCompleteRegistration={handleOpenRegistrationFlow}
            />
          )}

          {activeTab === 'wallet' && (
            <MarketingWallet
              walletBalance={walletBalance}
              transactions={transactions}
              dailyAdSpend={customer.dailyAdSpend || 550}
              customer={customer}
              leadsCount={leads.length}
              onTopUpWallet={handleTopUpWallet}
              onPaymentFailed={handlePaymentFailed}
              onDeductDailyAdSpend={handleDeductDailyAdSpend}
              onToggleCampaign={handleToggleCampaign}
              onOpenSetDailyLimit={() => setIsSetDailyLimitOpen(true)}
              onViewInvoice={handleViewInvoice}
              invoices={invoices}
            />
          )}

          {activeTab === 'profile' && (
            <AccountProfileKYC
              customer={customer}
              onUpdateCustomer={handleUpdateCustomer}
              onOpenCompleteRegistration={handleOpenRegistrationFlow}
            />
          )}
          </div>
        </div>
      </div>

      {/* Global Modals */}
      
      {/* Step 1 of 2: Marketing & Growth Budget Payment Completion Modal */}
      <MarketingGrowthPaymentModal
        isOpen={isPaymentModalOpen}
        customer={customer}
        onClose={() => setIsPaymentModalOpen(false)}
        onPay={handlePaymentModalPay}
        onPaymentFailed={handlePaymentFailed}
        onGoToProfile={() => {
          setIsPaymentModalOpen(false);
          handleSwitchTab('profile');
        }}
        dailyAdSpend={customer.dailyAdSpend || (customer.currency === 'USD' ? 10 : 550)}
      />

      
      {/* Step 2 of 2: Business Profile & Contact Details Modal */}
      <BusinessProfileModal
        isOpen={isBusinessProfileModalOpen}
        onClose={() => setIsBusinessProfileModalOpen(false)}
        onSave={handleSaveBusinessProfile}
        customer={customer}
      />

      <AddOfflineLeadModal
        isOpen={isAddLeadOpen}
        onClose={() => setIsAddLeadOpen(false)}
        onAddLead={handleAddLead}
      />

      <ScheduleFollowUpModal
        isOpen={isScheduleOpen}
        onClose={() => {
          setIsScheduleOpen(false);
          setSelectedLeadForFollowUp(null);
        }}
        onSchedule={handleScheduleFollowUp}
        leads={leads}
        defaultLead={selectedLeadForFollowUp}
      />

      <AddFundsModal
        isOpen={isAddFundsOpen}
        onClose={() => setIsAddFundsOpen(false)}
        onTopUp={handleTopUpWallet}
        onPaymentFailed={handlePaymentFailed}
        transactions={transactions}
        dailyAdSpend={customer.dailyAdSpend || (customer.currency === 'USD' ? 10 : 550)}
        walletBalance={walletBalance}
        customer={customer}
      />

      <SetDailyLimitModal
        isOpen={isSetDailyLimitOpen}
        onClose={() => setIsSetDailyLimitOpen(false)}
        currentLimit={customer.dailyAdSpend || (customer.currency === 'USD' ? 10 : 550)}
        onUpdateLimit={handleUpdateDailyLimit}
        walletBalance={walletBalance}
        customer={customer}
        onUpdateCustomer={handleUpdateCustomer}
        onOpenTopUp={() => {
          setIsSetDailyLimitOpen(false);
          setIsAddFundsOpen(true);
        }}
        onDeductDailyAdSpend={handleDeductDailyAdSpend}
      />

      <GstTaxInvoiceModal
        isOpen={isInvoiceModalOpen}
        onClose={() => {
          setIsInvoiceModalOpen(false);
          setSelectedInvoice(null);
        }}
        invoice={selectedInvoice}
        customer={customer}
      />

      <RescheduleCallbackModal
        isOpen={isRescheduleModalOpen}
        onClose={() => {
          setIsRescheduleModalOpen(false);
          setSelectedFollowUpForReschedule(null);
        }}
        followUp={selectedFollowUpForReschedule}
        onSaveReschedule={handleSaveReschedule}
      />

      <HelpSupportModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
      />

      <ConfigureDomainModal
        isOpen={isConfigureDomainOpen}
        onClose={() => setIsConfigureDomainOpen(false)}
        customer={customer}
        onUpdateDomain={(domain) => setCustomer((prev) => ({ ...prev, domain }))}
      />

      <CompleteRegistrationModal
        isOpen={isCompleteRegistrationOpen}
        onClose={() => setIsCompleteRegistrationOpen(false)}
        customer={customer}
        onComplete={(data) => setCustomer((prev) => ({ ...prev, ...data }))}
      />
    </div>
  );
}
