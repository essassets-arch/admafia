import React, { useState, useEffect, useCallback } from 'react';
import {
  Rocket,
  Users,
  Power,
  LogOut,
  ExternalLink,
  Menu,
  X,
} from 'lucide-react';
import MarketingCustomersDesk from './MarketingCustomersDesk';
import MarketingPostControlDesk from './MarketingPostControlDesk';
import CustomerMarketingControlDesk from './CustomerMarketingControlDesk';
import marketingApi from '../services/marketingApi';
import adminAuthApi from '../services/adminAuthApi';
import NotificationBell from '../components/NotificationBell';
import { useAdminTheme } from '../utils/adminTheme';
import AdminThemeToggle from '../components/AdminThemeToggle';
import AdminLiveClock from '../components/AdminLiveClock';
import './marketing.css';

const DESK_TO_STUDIO = {
  customer_marketing: 'campaigns_hub',
  post_control: 'post_control_hub',
  customers: 'customers_hub',
};

const DEFAULT_STUDIO_SUBTAB = {
  campaigns_hub: 'customer_marketing',
  post_control_hub: 'post_control',
  customers_hub: 'customers',
};

function normalizeMarketingDeskKey(rawKey) {
  if (!rawKey) return 'customer_marketing';
  const k = String(rawKey).trim().toLowerCase().replace(/-/g, '_');

  if (k === 'campaigns_hub' || k === 'overview') return 'customer_marketing';
  if (k === 'post_control_hub' || k === 'start_stop_post' || k === 'post_toggle') return 'post_control';
  if (k === 'customers_hub' || k === 'clients' || k === 'all_customers') return 'customers';

  if (Object.prototype.hasOwnProperty.call(DESK_TO_STUDIO, k)) {
    return k;
  }
  return 'customer_marketing';
}

function isRemovedMarketingUrl() {
  try {
    const p = (window.location.pathname || '').toLowerCase();
    const h = (window.location.hash || '').toLowerCase();
    const combined = `${p} ${h}`;
    return (
      combined.includes('active-schedule') ||
      combined.includes('active_schedule') ||
      combined.includes('daily-schedule') ||
      combined.includes('create-post') ||
      combined.includes('create_posts') ||
      combined.includes('verify-posts') ||
      combined.includes('verify_posts') ||
      combined.includes('build-ideas') ||
      combined.includes('build_ideas') ||
      combined.includes('content-studio') ||
      combined.includes('content_studio')
    );
  } catch (e) {
    return false;
  }
}

function resolveDeskFromUrl() {
  try {
    const p = (window.location.pathname || '').toLowerCase();
    const h = (window.location.hash || '').toLowerCase();
    const combined = `${p} ${h}`;

    if (combined.includes('post-control') || combined.includes('post_control') || combined.includes('start-stop')) {
      return 'post_control';
    }
    if (combined.includes('/marketing/customers') || combined.includes('#marketing/customers')) return 'customers';
    if (combined.includes('customer-marketing') || combined.includes('customer_marketing')) {
      return 'customer_marketing';
    }
    return 'customer_marketing';
  } catch (e) {
    return 'customer_marketing';
  }
}

export default function MarketingLayout({ onSignOut, onBackToWebsite }) {
  const { theme } = useAdminTheme();
  const activeUser = adminAuthApi.getCurrentUser('marketing') || {
    fullName: 'Senior Marketing Director',
    role: 'Marketing Manager',
  };

  const [activeDesk, setActiveDesk] = useState(resolveDeskFromUrl);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [summary, setSummary] = useState(null);

  const activeStudio = DESK_TO_STUDIO[activeDesk] || 'campaigns_hub';

  // Redirect removed marketing URLs & sync hash/popstate
  useEffect(() => {
    const canonicalizeRemovedUrl = () => {
      if (isRemovedMarketingUrl()) {
        try {
          window.history.replaceState({}, '', '/marketing/customer-marketing');
        } catch (e) {}
      }
    };
    canonicalizeRemovedUrl();
    const handleUrlChange = () => {
      canonicalizeRemovedUrl();
      setActiveDesk(resolveDeskFromUrl());
    };
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);
    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, []);

  // Fetch summary badge counts (background refresh only; no redundant re-fetch on sub-tab click)
  const loadSummary = useCallback(async () => {
    try {
      const res = await marketingApi.getSummary();
      if (res && res.ok) {
        setSummary(res.summary);
      }
    } catch (err) {
      console.error('[MarketingLayout] Summary error', err);
    }
  }, []);

  useEffect(() => {
    loadSummary();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadSummary();
    }, 45000);
    return () => clearInterval(interval);
  }, [loadSummary]);

  const navigateToDesk = (deskOrStudioKey) => {
    const raw = String(deskOrStudioKey || '').trim().toLowerCase().replace(/-/g, '_');
    const nextDesk = Object.prototype.hasOwnProperty.call(DEFAULT_STUDIO_SUBTAB, raw)
      ? DEFAULT_STUDIO_SUBTAB[raw]
      : normalizeMarketingDeskKey(raw);

    setActiveDesk(nextDesk);
    setMobileMenuOpen(false);

    let targetPath = '/marketing/customer-marketing';
    let targetHash = '#marketing/customer-marketing';

    if (nextDesk === 'post_control') {
      targetPath = '/marketing/post-control';
      targetHash = '#marketing/post-control';
    } else if (nextDesk === 'customers') {
      targetPath = '/marketing/customers';
      targetHash = '#marketing/customers';
    }

    try {
      window.history.pushState({}, '', targetPath);
    } catch (e) {
      try {
        window.location.hash = targetHash;
      } catch (err) {}
    }
  };

  const navItems = [
    {
      id: 'campaigns_hub',
      label: 'Campaign Controls',
      icon: Rocket,
      badge: summary?.activeCampaignsCount || null,
    },
    {
      id: 'post_control_hub',
      label: 'Start / Stop Post',
      icon: Power,
      badge: summary?.activeCampaignsCount || null,
    },
    {
      id: 'customers_hub',
      label: 'Customers',
      icon: Users,
      badge: summary?.allCustomersCount || null,
    },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeStudio)?.label || 'Campaign Controls';

  return (
    <div className="marketing-layout-root adm-theme-scope" data-admin-theme={theme}>
      {/* 1. Desktop & Mobile Sidebar */}
      <aside className={`marketing-sidebar ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        <div className="marketing-sidebar-brand">
          <img src="/AdMafia-Logo.png" alt="Ad Mafia Marketing" className="marketing-sidebar-logo" />
          <div className="marketing-brand-text">
            <span className="marketing-brand-title">Ad Mafia CRM</span>
            <span className="marketing-brand-tag">Marketing Ops</span>
          </div>
          <button
            type="button"
            className="mkt-drawer-close-btn"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close Menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="marketing-sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeStudio === item.id;
            return (
              <button
                type="button"
                key={item.id}
                className={`marketing-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => navigateToDesk(item.id)}
              >
                <div className="marketing-nav-label">
                  <Icon size={18} />
                  <span>{item.label}</span>
                </div>
                {item.badge !== null && item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`marketing-nav-badge ${item.urgent ? 'urgent' : ''}`.trim()}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="marketing-sidebar-footer">
          <button
            type="button"
            className="marketing-btn-logout"
            onClick={() => {
              if (onBackToWebsite) onBackToWebsite();
              else window.location.href = '/';
            }}
          >
            <ExternalLink size={15} />
            <span>Ad Mafia Website</span>
          </button>
          <button
            type="button"
            className="marketing-btn-logout"
            onClick={() => {
              if (onSignOut) onSignOut();
              else {
                window.location.hash = '';
                window.location.href = '/';
              }
            }}
          >
            <LogOut size={15} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {mobileMenuOpen && (
        <div
          className="mkt-drawer-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* 2. Main Workspace Wrap */}
      <div className="marketing-main-wrap">
        {/* Top Bar */}
        <header className="marketing-top-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <button
              type="button"
              className="mkt-btn-table-action mkt-mobile-menu-btn"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <div className="marketing-breadcrumbs">
              <span>Marketing Department</span>
              <span>/</span>
              <strong>{activeNavLabel}</strong>
            </div>
          </div>

          <div className="marketing-top-actions">
            <AdminThemeToggle />
            <NotificationBell variant="light" adminThemeAware />
            <div className="marketing-clock-tag">
              <AdminLiveClock variant="text" />
            </div>
            <div
              className="mkt-user-pill"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--adm-bg-subtle, #f8fafc)',
                border: '1px solid var(--adm-border, #e2e8f0)',
                padding: '5px 12px',
                borderRadius: 8,
              }}
            >
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ec4899', flexShrink: 0 }} />
              <div style={{ textAlign: 'left', lineHeight: 1.2, minWidth: 0 }}>
                <div className="mkt-user-name" style={{ fontSize: 12, fontWeight: 700, color: 'var(--adm-text-primary, #0f172a)' }}>{activeUser.fullName}</div>
                <div className="mkt-user-role" style={{ fontSize: 10, fontWeight: 600, color: 'var(--adm-text-muted, #475569)' }}>{activeUser.role}</div>
              </div>
            </div>
          </div>
        </header>

        {/* Dynamic Page Views */}
        <main className="marketing-page-container">
          {activeDesk === 'customer_marketing' && (
            <CustomerMarketingControlDesk onNavigateToDesk={navigateToDesk} />
          )}

          {activeDesk === 'post_control' && (
            <MarketingPostControlDesk />
          )}

          {activeDesk === 'customers' && (
            <MarketingCustomersDesk onNavigateToDesk={navigateToDesk} />
          )}
        </main>
      </div>
    </div>
  );
}
