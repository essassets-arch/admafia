import React, { useState, useEffect, Suspense } from 'react';
import Swal from 'sweetalert2';
import { 
  Menu, X, ChevronRight, ChevronDown, Laptop, Shield, 
  Crown, Sparkles, Palette, Briefcase, Layers, ArrowRight, CheckCircle2,
  Mail, Phone, MessageCircle, Play
} from 'lucide-react';
import MetaAdsCalculator from './components/MetaAdsCalculator';
import WhatsAppWidget from './components/WhatsAppWidget';
import HomepageLaunchOfferStrip from './components/HomepageLaunchOfferStrip';
import WebsiteExplainerSection from './components/WebsiteExplainerSection';
import countryService, { formatDailyRate, formatDailyBudget, formatMonthlySpend, formatCurrency } from './services/countryService';
import adminAuthApi from './services/adminAuthApi';
import crmApi from './services/crmApi';
import {
  gateOrOpenWhatsApp,
  clearPendingWhatsAppRedirect,
  saveRegisterPrefill,
} from './utils/whatsappGate';
import { lazyWithRetry } from './utils/lazyWithRetry';
import './portal/portal.css';

// Route-level code splitting: Landing stays synchronous for SSR `/`, while heavy workspaces load on demand
const AuthPage = lazyWithRetry(() => import('./components/AuthPage'));
const PortalDashboard = lazyWithRetry(() => import('./portal/PortalDashboard'));
const WorkspaceSetupPage = lazyWithRetry(() => import('./portal/WorkspaceSetupPage'));
const CheckoutPage = lazyWithRetry(() => import('./portal/CheckoutPage'));
const SalesExecutiveDashboard = lazyWithRetry(() => import('./sales/SalesExecutiveDashboard'));
const MarketingLayout = lazyWithRetry(() => import('./marketing/MarketingLayout'));
const GraphicsLayout = lazyWithRetry(() => import('./graphics/GraphicsLayout'));
const SuperAdminLayout = lazyWithRetry(() => import('./superadmin/SuperAdminLayout'));
const AdminLoginPage = lazyWithRetry(() => import('./admin/AdminLoginPage'));
const LegalDocumentPage = lazyWithRetry(() => import('./components/LegalDocumentPage'));
const CustomerAuthShell = lazyWithRetry(() =>
  import('./portal/AuthPages').then((mod) => ({ default: mod?.CustomerAuthShell }))
);

function WorkspaceChunkLoader({ label = 'Loading workspace...' }) {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        background: '#0b1120',
        color: '#e2e8f0',
        fontFamily: "'Figtree', system-ui, sans-serif",
      }}
    >
      <div
        style={{
          width: 34,
          height: 34,
          borderRadius: '50%',
          border: '3px solid rgba(99, 102, 241, 0.25)',
          borderTopColor: '#6366f1',
          animation: 'spin 0.7s linear infinite',
        }}
      />
      <div style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8' }}>{label}</div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// One-time cleanup of legacy static/mock data in localStorage for strict customer isolation + JWT v4 enforcement
try {
  if (typeof window !== 'undefined' && !localStorage.getItem('growthline_clean_isolation_v3')) {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('growthline_')) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    localStorage.setItem('growthline_clean_isolation_v3', 'true');
  }
  if (typeof window !== 'undefined' && !localStorage.getItem('growthline_jwt_security_v4')) {
    const hasCustToken = Boolean(localStorage.getItem('admafia_customer_token'));
    if (!hasCustToken) {
      localStorage.removeItem('growthline_active_user');
    }
    localStorage.removeItem('growthline_registered_customers');
    localStorage.setItem('growthline_jwt_security_v4', 'true');
  }
} catch (e) {}

// ---------- CONFIG (yahan apni details daalo) ----------
const site = {
  name: 'Ad Mafia Marketing',
  url: 'https://admafia.marketing/',       // canonical (trailing slash ke saath)
  email: 'info@admafia.marketing',         // official contact email
  phone: '+91 6359 120 081',
  phoneRaw: '+916359120081',
  instagram: 'https://www.instagram.com/admafia.marketing/',
  facebook: 'https://www.facebook.com/profile.php?id=61596014007136',
  title: 'Get Qualified Leads. Grow Your Business. Increase Your Customers | Ad Mafia Marketing',
  desc: 'Stop Searching for Customers. Start Connecting With Them. Ad Mafia Marketing helps businesses connect with interested buyers and receive verified leads with transparent daily starting budgets.',
};

// ---------- CONTENT ----------
const gets = [
  ['Affordable Starting Budget', 'Get started with a minimum daily budget.'],
  ['Qualified Customer Leads', 'Connect with potential customers relevant to your business offerings.'],
  ['Customer Contact Details', 'Receive available customer information, including names and phone numbers.'],
  ['Targeted Audience Reach', 'Connect with potential customers based on your business category and preferred locations.'],
  ['Direct Customer Communication', 'Contact your leads and discuss their requirements directly.'],
  ['Business Growth Opportunities', 'Build your customer pipeline and work towards increasing sales.'],
];

const steps = [
  ['Set Your Business & Territory', 'Verify your WhatsApp in 30 seconds and pick your industry category, operating city, and daily pacing budget.'],
  ['Buyer Discovery & Qualification', 'Our lead routing engine captures high-intent commercial and B2B buyer enquiries matching your category and city.'],
  ['Instant Direct Mobile Dispatch', 'Receive unmasked +91 buyer phone numbers directly in your live CRM inbox with real-time push alerts.'],
  ['Call, WhatsApp & Close Sales', 'Connect in 1 tap via Call or WhatsApp, discuss requirements directly, and convert enquiries into customers.'],
];

const why = [
  ['Quality-Focused Lead Generation', 'Our approach focuses on connecting businesses with relevant potential customers instead of simply increasing website visits or online engagement.'],
  ['Affordable Starting Budget', 'Start generating customer enquiries with a minimum daily starting budget.'],
  ['Direct Customer Contact', 'Receive available customer contact information and communicate with potential customers directly.'],
  ['Business-Specific Lead Generation', 'Every business has different customer requirements. We consider your business category, services and preferred audience when planning lead generation.'],
  ['Location-Based Opportunities', 'Connect with potential customers in your preferred cities and service areas.'],
  ['Simple and Transparent Process', 'A straightforward process that helps you receive enquiries and manage your own customer relationships.'],
];

const industries = [
  ['Real Estate Businesses', 'Connect with potential property buyers, home seekers, investors and tenants.'],
  ['Education & Coaching Institutes', 'Generate enquiries from students and parents interested in courses, classes and educational programmes.'],
  ['Healthcare & Wellness Businesses', 'Connect with potential customers interested in eligible healthcare, wellness and related services.'],
  ['Home Service Providers', 'Find potential customers looking for cleaning, repairs, maintenance, plumbing, electrical and other home services.'],
  ['Automobile Businesses', 'Generate enquiries for vehicle sales, automobile services, dealerships and automotive solutions.'],
  ['Beauty & Salon Businesses', 'Connect with people interested in salon services, beauty treatments and appointment bookings.'],
  ['Professional Service Providers', 'Generate enquiries for consulting, legal, financial and other professional services.'],
  ['Retail & Local Businesses', 'Reach potential customers interested in your products, offers and local business services.'],
];

const faqs = [
  ['What is Ad Mafia Marketing?', 'Ad Mafia Marketing is a verified customer lead delivery platform that helps businesses connect with potential buyers by matching relevant enquiries and verified contact details by industry and territory.'],
  ['What type of leads will I receive?', 'You can receive customer enquiries relevant to your business category, products or services. The available information may include customer names, phone numbers and details submitted with their enquiry.'],
  ['What is the minimum starting price?', 'You can start with a minimum daily budget. Actual enquiry volumes depend on your business category, target territory, and market demand.'],
  ['Are the leads suitable for my business?', 'Our lead matching approach focuses on your business category, target audience and preferred location to find relevant potential customers. However, no lead delivery service can guarantee that every enquiry will become a qualified sales opportunity or paying customer.'],
  ['Can I choose the location for my leads?', 'Yes. You can specify your preferred city, area or service location when sharing your business requirements.'],
  ['Which types of businesses can use Ad Mafia Marketing?', 'Our platform supports different business categories, including real estate, education, healthcare, home services, automobile businesses, beauty services, retail and professional services, subject to applicable eligibility requirements.'],
  ['Will Ad Mafia Marketing close sales for my business?', 'No. Our primary service is delivering verified customer enquiries. You will communicate with the leads, understand their requirements, handle follow-ups and convert them into customers.'],
  ['How can I get started?', 'Simply share your business details, products or services, target audience and preferred location. Our team will help you understand the process and start receiving verified leads.'],
];

const platformPages = [
  {
    title: 'Super Admin Control Center',
    path: '/superadmin',
    view: 'superadmin-portal',
    icon: Crown,
    badge: 'Founders & Ops',
    badgeClass: 'badge-gold',
    desc: 'Platform health, financial ledger, refund audits & account controls',
  },
  {
    title: 'Marketing Department',
    path: '/marketing',
    view: 'marketing-portal',
    icon: Sparkles,
    badge: 'Campaigns',
    badgeClass: 'badge-blue',
    desc: 'Campaign pacing, target segments & creative workflow',
  },
  {
    title: 'Graphics Department',
    path: '/graphics',
    view: 'graphics-portal',
    icon: Palette,
    badge: 'Creative Studio',
    badgeClass: 'badge-pink',
    desc: 'Incoming design requests queue, banner uploads & revision reviews',
  },
  {
    title: 'Sales Department',
    path: '/sales',
    view: 'sales-portal',
    icon: Briefcase,
    badge: 'Leads & Accounts',
    badgeClass: 'badge-green',
    desc: 'Inbound leads qualification, telecalling follow-ups & customer groups',
  },
  {
    title: 'Operations Gateway',
    path: '/admin/login',
    view: 'admin-login',
    icon: Shield,
    badge: 'Unified Sign-In',
    badgeClass: 'badge-purple',
    desc: 'Single authenticated gateway for all operations administrators & staff',
  },
  {
    title: 'Customer Business Portal',
    path: '/login',
    view: 'login',
    icon: Laptop,
    badge: 'Client Dashboard',
    badgeClass: 'badge-amber',
    desc: 'Real-time wallet pacing, instant recharge & live verified enquiries',
  },
];

const resolveView = () => {
  if (typeof window === 'undefined') return 'landing';
  const h = (window.location.hash || '').toLowerCase();
  const p = (window.location.pathname || '').toLowerCase().replace(/\/+$/, '') || '/';

  // 0. Public Legal & Policy Pages (/terms, /privacy, /refund-policy)
  // Always accessible directly regardless of active customer or staff session
  if (
    p === '/terms' ||
    p === '/terms-and-conditions' ||
    p === '/terms-of-service' ||
    h === '#terms' ||
    h === '#/terms'
  ) {
    return 'legal-terms';
  }
  if (
    p === '/privacy' ||
    p === '/privacy-policy' ||
    h === '#privacy' ||
    h === '#/privacy'
  ) {
    return 'legal-privacy';
  }
  if (
    p === '/refund-policy' ||
    p === '/refunds' ||
    p === '/cancellation-policy' ||
    h === '#refund-policy' ||
    h === '#/refund-policy'
  ) {
    return 'legal-refund';
  }

  // 1. Direct redirect to normal website if on /app/lead#login or any /app with #login, #signout, or #logout
  // Per User Request: "on https://admafia.marketing/app/lead#login sign out redirect to direct normal website"
  if ((p.includes('/app') || h.includes('app')) && (h.includes('login') || h.includes('signout') || h.includes('logout'))) {
    try {
      localStorage.removeItem('growthline_active_user');
      sessionStorage.clear();
      window.history.replaceState({}, '', '/');
    } catch (e) {}
    window.location.hash = '';
    window.location.href = '/';
    return 'landing';
  }

  // 2. Dedicated Department & Admin Unified Authentication (/admin/login or /superadmin/login)
  // Evaluated BEFORE generic #register/#login checks so internal staff hashes (e.g. /sales#registrations) never hijack!
  if (
    p === '/admin/login' ||
    p.startsWith('/admin/login') ||
    p === '/superadmin/login' ||
    p.startsWith('/superadmin/login') ||
    h.includes('admin/login') ||
    h.includes('superadmin/login') ||
    p === '/staff/login' ||
    h.includes('staff/login')
  ) {
    const deptParam = new URLSearchParams(window.location.search || '').get('dept') || '';
    const activeAdminWs = adminAuthApi.resolveRequestedWorkspace(deptParam);
    if (activeAdminWs) {
      try {
        window.history.replaceState({}, '', activeAdminWs.path);
      } catch (e) {}
      window.location.hash = '';
      return activeAdminWs.view;
    }
    return 'admin-login';
  }

  // 2A. Super Admin Operations Control Center (/superadmin or /admin)
  if (
    p.startsWith('/superadmin') ||
    h.startsWith('#superadmin') ||
    h.startsWith('#/superadmin') ||
    p === '/admin' ||
    p.startsWith('/admin/') ||
    h.startsWith('#admin') ||
    h.startsWith('#/admin')
  ) {
    const adminUser = adminAuthApi.getCurrentUser('superadmin');
    if (!adminUser || !adminAuthApi.hasAccessTo('Super Admin')) {
      try {
        window.history.replaceState({}, '', '/admin/login?dept=superadmin');
      } catch (e) {}
      return 'admin-login';
    }
    return 'superadmin-portal';
  }

  // 2B. Sales Operations Desks (/sales)
  if (p.startsWith('/sales') || h.startsWith('#sales')) {
    if (h === '#sales/login' || h === '#login') {
      if (adminAuthApi.hasAccessTo('Sales')) {
        try {
          window.history.replaceState({}, '', '/sales');
        } catch (e) {}
        return 'sales-portal';
      }
      try {
        window.history.replaceState({}, '', '/admin/login?dept=sales');
      } catch (e) {}
      return 'admin-login';
    }
    const adminUser = adminAuthApi.getCurrentUser('sales');
    if (!adminUser || !adminAuthApi.hasAccessTo('Sales')) {
      try {
        window.history.replaceState({}, '', '/admin/login?dept=sales');
      } catch (e) {}
      return 'admin-login';
    }
    // Canonicalize /#sales to /sales so internal hashes stay safely scoped under /sales
    if (!p.startsWith('/sales')) {
      try {
        window.history.replaceState({}, '', '/sales#dashboard');
      } catch (e) {}
    }
    return 'sales-portal';
  }

  // 2C. Marketing Department Operations Panel (/marketing)
  if (p.startsWith('/marketing') || h.startsWith('#marketing') || h.startsWith('#/marketing')) {
    const adminUser = adminAuthApi.getCurrentUser('marketing');
    if (!adminUser || !adminAuthApi.hasAccessTo('Marketing')) {
      try {
        window.history.replaceState({}, '', '/admin/login?dept=marketing');
      } catch (e) {}
      return 'admin-login';
    }
    return 'marketing-portal';
  }

  // 2D. Graphics Department Creative Ops Panel (/graphics)
  if (p.startsWith('/graphics') || h.startsWith('#graphics') || h.startsWith('#/graphics')) {
    const adminUser = adminAuthApi.getCurrentUser('graphics');
    if (!adminUser || !adminAuthApi.hasAccessTo('Graphics')) {
      try {
        window.history.replaceState({}, '', '/admin/login?dept=graphics');
      } catch (e) {}
      return 'admin-login';
    }
    return 'graphics-portal';
  }

  // 3. Explicit Register Request (#register or /register or #create-account)
  // MUST ALWAYS OPEN REGISTER FORM, NEVER DASHBOARD!
  if (
    h.includes('#register') ||
    h.includes('register') ||
    h.includes('create-account') ||
    p.startsWith('/register') ||
    p === '/register'
  ) {
    if (p.includes('/app')) {
      try { window.history.replaceState({}, '', '/#register'); } catch (e) {}
    }
    return 'register';
  }

  // 4. Explicit Customer Login Request (#login or /login)
  if (h.includes('#login') || p.startsWith('/login')) {
    if (p.includes('/app')) {
      try {
        localStorage.removeItem('growthline_active_user');
        sessionStorage.clear();
        window.history.replaceState({}, '', '/');
      } catch (e) {}
      window.location.hash = '';
      window.location.href = '/';
      return 'landing';
    }
    // If customer is already logged in, redirect directly to dashboard
    try {
      const raw = localStorage.getItem('growthline_active_user');
      if (raw) {
        const u = JSON.parse(raw);
        if (u && (u.companyName || u.name || u.phone || u.username)) {
          try {
            window.history.replaceState({}, '', '/app/lead#app/dashboard');
          } catch (e) {}
          return 'portal';
        }
      }
    } catch (e) {}
    // If Super Admin or Department Staff is already logged in, redirect straight to their workspace
    const activeAdminWs = adminAuthApi.getDefaultWorkspace();
    if (activeAdminWs) {
      try {
        window.history.replaceState({}, '', activeAdminWs.path);
      } catch (e) {}
      window.location.hash = '';
      return activeAdminWs.view;
    }
    return 'login';
  }

  // 5. Customer Portal (/app or /app/lead)
  if (h.includes('#app') || p.startsWith('/app')) {
    let activeUser = null;
    try {
      const raw = localStorage.getItem('growthline_active_user');
      if (raw) activeUser = JSON.parse(raw);
    } catch (e) {}
    if (!activeUser) {
      // Preserve payment callback status query if customer paid a direct WhatsApp Payment Link in an unauthenticated mobile browser
      const searchStr = typeof window !== 'undefined' ? window.location.search || '' : '';
      const hasPaymentCallback = searchStr.includes('payment_status=');
      const targetUrl = hasPaymentCallback ? `/${searchStr}` : '/';
      try {
        window.history.replaceState({}, '', targetUrl);
      } catch (e) {}
      if (!hasPaymentCallback) {
        window.location.hash = '';
        window.location.href = '/';
      }
      return 'landing';
    }
    return 'portal';
  }

  // 6. Dedicated Standalone Workspace Configuration Page (#workspace-setup)
  if (h.includes('#workspace-setup') || h.includes('#profile-setup') || h.includes('#setup') || p.startsWith('/workspace-setup') || p.startsWith('/profile-setup') || p.startsWith('/setup')) return 'workspace-setup';

  // 7. Commercial Package & Payment Funnel (/onboarding/checkout)
  if (h.includes('#checkout') || h.includes('#onboarding') || p.startsWith('/checkout') || p.startsWith('/onboarding')) return 'checkout';

  // 8. Auth
  if (h.includes('#auth') || p.startsWith('/auth')) {
    const activeAdminWs = adminAuthApi.getDefaultWorkspace();
    if (activeAdminWs) {
      try {
        window.history.replaceState({}, '', activeAdminWs.path);
      } catch (e) {}
      window.location.hash = '';
      return activeAdminWs.view;
    }
    return 'auth';
  }

  // 9. Root Landing / Homepage Check:
  // If the customer OR Super Admin / Staff is already logged in (and didn't explicitly click "Website" preview `?site=1`),
  // open their active dashboard immediately instead of showing Login/Create Account!
  const explicitSitePreview = new URLSearchParams(window.location.search || '').get('site') === '1';
  if (!explicitSitePreview && (p === '/' || p === '') && (!h || h === '' || h === '#')) {
    try {
      const raw = localStorage.getItem('growthline_active_user');
      if (raw) {
        const u = JSON.parse(raw);
        if (u && (u.companyName || u.name || u.phone || u.username)) {
          try {
            window.history.replaceState({}, '', '/app/lead#app/dashboard');
          } catch (e) {}
          return 'portal';
        }
      }
    } catch (e) {}

    const activeAdminWs = adminAuthApi.getDefaultWorkspace();
    if (activeAdminWs) {
      try {
        window.history.replaceState({}, '', activeAdminWs.path);
      } catch (e) {}
      return activeAdminWs.view;
    }
  }

  return 'landing';
};

export default function App({ initialCountry = null } = {}) {
  // All Hooks declared unconditionally at the very top of component
  const [activeCountry, setActiveCountry] = useState(() => initialCountry || countryService.getCurrentCountry());
  const [formData, setFormData] = useState({
    csrf: 'csrf_admafia_marketing_token',
    website: '',
    name: '',
    phone: '',
    business: '',
    city: '',
  });
  const [errors, setErrors] = useState([]);
  const [sent, setSent] = useState(false);
  const [currentView, setCurrentView] = useState(resolveView);
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      if (typeof window === 'undefined') return null;
      const raw = localStorage.getItem('growthline_active_user');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.companyName || parsed.name || parsed.phone || parsed.username)) {
          return parsed;
        }
      }
    } catch (e) {}
    return null;
  });
  const [currentAdmin, setCurrentAdmin] = useState(() => adminAuthApi.getCurrentUser());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    return countryService.subscribe((country) => {
      setActiveCountry(country || countryService.getCurrentCountry());
    });
  }, []);

  // Show confirmation dialog when an unauthenticated mobile customer finishes paying a WhatsApp Direct Razorpay Link
  useEffect(() => {
    if (typeof window === 'undefined' || currentView !== 'landing') return;
    try {
      const params = new URLSearchParams(window.location.search || '');
      const payStatus = params.get('payment_status');
      if (!payStatus) return;
      const amt = Number(params.get('amount') || 0);
      const pid = params.get('payment_id') || '';
      const reason = params.get('reason') || 'Payment cancelled or declined';
      window.history.replaceState({}, document.title, '/');

      if (payStatus === 'success') {
        Swal.fire({
          icon: 'success',
          title: 'Payment Successful!',
          html: `<strong>₹${amt > 0 ? amt.toLocaleString('en-IN') : ''}</strong> has been verified and credited to your Ad Mafia Growth Wallet.${pid ? `<br/><small style="color:#64748b">Ref: ${pid}</small>` : ''}`,
          confirmButtonText: 'Sign In to Workspace',
          confirmButtonColor: '#059669',
        }).then((r) => {
          if (r.isConfirmed) {
            transitionView('login');
            window.history.pushState({}, '', '/#login');
          }
        });
      } else if (payStatus === 'failed') {
        Swal.fire({
          icon: 'error',
          title: 'Payment Not Completed',
          text: `${reason}. No funds were deducted.`,
          confirmButtonColor: '#4f46e5',
        });
      }
    } catch {}
  }, [currentView]);

  useEffect(() => {
    const syncUser = () => {
      try {
        if (typeof window === 'undefined') return;
        setCurrentAdmin(adminAuthApi.getCurrentUser());
        const raw = localStorage.getItem('growthline_active_user');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && (parsed.companyName || parsed.name || parsed.phone || parsed.username)) {
            setCurrentUser(parsed);
            return;
          }
        }
      } catch (e) {}
      setCurrentUser(null);
    };

    window.addEventListener('growthline_customer_registered', syncUser);
    window.addEventListener('growthline_active_user_changed', syncUser);
    window.addEventListener('admafia_admin_session_changed', syncUser);
    window.addEventListener('storage', syncUser);
    return () => {
      window.removeEventListener('growthline_customer_registered', syncUser);
      window.removeEventListener('growthline_active_user_changed', syncUser);
      window.removeEventListener('admafia_admin_session_changed', syncUser);
      window.removeEventListener('storage', syncUser);
    };
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      setCurrentView(resolveView());
      setMobileMenuOpen(false);
    };
    window.addEventListener('hashchange', handleHashChange);
    window.addEventListener('popstate', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('popstate', handleHashChange);
    };
  }, []);

  const dailyRate = activeCountry ? formatDailyRate(activeCountry) : '₹550/Day';
  const dailyRateLower = dailyRate.toLowerCase();
  const dailyBudget = activeCountry ? formatDailyBudget(activeCountry) : '₹550';
  const currencySymbol = activeCountry?.currency_symbol || '₹';

  const dynamicGets = [
    ['Affordable Starting Budget', `Get started with a minimum budget of ${dailyBudget} per day.`],
    ['Qualified Customer Leads', 'Connect with potential customers relevant to your business offerings.'],
    ['Customer Contact Details', 'Receive available customer information, including names and phone numbers.'],
    ['Targeted Audience Reach', 'Connect with potential customers based on your business category and preferred locations.'],
    ['Direct Customer Communication', 'Contact your leads and discuss their requirements directly.'],
    ['Business Growth Opportunities', 'Build your customer pipeline and work towards increasing sales.'],
  ];

  const dynamicWhy = [
    ['Quality-Focused Lead Generation', 'Our approach focuses on connecting businesses with relevant potential customers instead of simply increasing website visits or online engagement.'],
    ['Affordable Starting Budget', `Start generating customer enquiries with a minimum starting budget of ${dailyBudget} per day.`],
    ['Direct Customer Contact', 'Receive available customer contact information and communicate with potential customers directly.'],
    ['Business-Specific Lead Generation', 'Every business has different customer requirements. We consider your business category, services and preferred audience when planning lead generation.'],
    ['Location-Based Opportunities', 'Connect with potential customers in your preferred cities and service areas.'],
    ['Simple and Transparent Process', 'A straightforward process that helps you receive enquiries and manage your own customer relationships.'],
  ];

  const dynamicFaqs = [
    ['What is Ad Mafia Marketing?', 'Ad Mafia Marketing is a verified customer lead delivery platform that helps businesses connect with potential buyers by matching relevant enquiries and verified contact details by industry and territory.'],
    ['What type of leads will I receive?', 'You can receive customer enquiries relevant to your business category, products or services. The available information may include customer names, phone numbers and details submitted with their enquiry.'],
    ['What is the minimum starting price?', `You can start with a minimum budget of ${dailyBudget} per day. Actual enquiry volumes depend on your business category, target territory, and market demand.`],
    ['Are the leads suitable for my business?', 'Our lead matching approach focuses on your business category, target audience and preferred location to find relevant potential customers. However, no lead delivery service can guarantee that every enquiry will become a qualified sales opportunity or paying customer.'],
    ['Can I choose the location for my leads?', 'Yes. You can specify your preferred city, area or service location when sharing your business requirements.'],
    ['Which types of businesses can use Ad Mafia Marketing?', 'Our platform supports different business categories, including real estate, education, healthcare, home services, automobile businesses, beauty services, retail and professional services, subject to applicable eligibility requirements.'],
    ['Will Ad Mafia Marketing close sales for my business?', 'No. Our primary service is delivering verified customer enquiries. You will communicate with the leads, understand their requirements, handle follow-ups and convert them into customers.'],
    ['How can I get started?', 'Simply share your business details, products or services, target audience and preferred location. Our team will help you understand the process and start receiving verified leads.'],
  ];

  const transitionView = (nextView) => {
    if (typeof document !== 'undefined' && typeof document.startViewTransition === 'function') {
      try {
        document.startViewTransition(() => {
          setCurrentView(nextView);
        });
        return;
      } catch {}
    }
    setCurrentView(nextView);
  };

  const navigateTo = (path, targetView) => {
    try {
      window.history.pushState({}, '', path);
    } catch (e) {}
    if (path.startsWith('#')) {
      window.location.hash = path;
    }
    const protectedViews = ['superadmin-portal', 'sales-portal', 'marketing-portal', 'graphics-portal', 'portal'];
    const v = protectedViews.includes(targetView) ? resolveView() : (targetView || resolveView());
    transitionView(v);
    setMobileMenuOpen(false);

    if (path.startsWith('#') && (!targetView || targetView === 'landing')) {
      const targetId = path.replace('#', '');
      const el = document.getElementById(targetId);
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 50);
      }
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const openRegisterWizard = (e, prefillData = null) => {
    if (e) e.preventDefault();
    try {
      localStorage.removeItem('growthline_active_user');
      clearPendingWhatsAppRedirect();
      if (prefillData) {
        saveRegisterPrefill(prefillData);
      }
      window.history.pushState({}, '', '/register');
    } catch (err) {}
    setCurrentUser(null);
    transitionView('register');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    let ok = true;
    const newErrors = [];

    // honeypot (bots fill this)
    if (formData.website) {
      ok = false;
    }

    const trimmedName = formData.name.trim();
    const cleanedPhone = formData.phone.replace(/[^\d+]/g, '');

    if (!ok) newErrors.push('Session expire ho gaya, page refresh karke dobara try karein.');
    if (trimmedName.length < 2) newErrors.push('Please enter your name.');
    if (!/^\+?\d{10,13}$/.test(cleanedPhone)) newErrors.push('Please enter a valid phone number.');

    if (newErrors.length === 0) {
      setErrors([]);
      if (!currentUser && !currentAdmin) {
        openRegisterWizard(null, {
          contactPerson: trimmedName,
          mobile: cleanedPhone,
          companyName: formData.business.trim(),
          city: formData.city.trim(),
        });
        return;
      }
      setSent(true);
      const contactElement = document.getElementById('contact');
      if (contactElement) {
        contactElement.scrollIntoView({ behavior: 'smooth' });
      }
    } else {
      setErrors(newErrors);
    }
  };

  const openPublicWebsitePreview = () => {
    clearPendingWhatsAppRedirect();
    window.location.hash = '';
    try {
      window.history.pushState({}, '', '/?site=1');
    } catch (e) {}
    transitionView('landing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // View: Unified Department & Admin Login (/admin/login or /superadmin/login)
  if (currentView === 'admin-login') {
    return (
      <Suspense fallback={<WorkspaceChunkLoader label="Loading Staff Sign-In..." />}>
        <AdminLoginPage
          onLoginSuccess={(user, targetUrl) => {
            const dest = targetUrl || '/superadmin';
            try {
              window.history.pushState({}, '', dest);
            } catch (e) {}
            setCurrentAdmin(user || adminAuthApi.getCurrentUser());
            setCurrentView(resolveView());
          }}
          onBackToWebsite={openPublicWebsitePreview}
        />
      </Suspense>
    );
  }

  // View: Sales Executive Login (/sales#login)
  if (currentView === 'sales-login') {
    return (
      <Suspense fallback={<WorkspaceChunkLoader label="Loading Sales Sign-In..." />}>
        <AdminLoginPage
          requiredDept="sales"
          targetUrl="/sales"
          onLoginSuccess={(user, targetUrl) => {
            try { window.history.pushState({}, '', targetUrl || '/sales'); } catch(e) {}
            setCurrentAdmin(user || adminAuthApi.getCurrentUser('sales'));
            setCurrentView(resolveView());
          }}
          onBackToWebsite={openPublicWebsitePreview}
        />
      </Suspense>
    );
  }

  // View: Sales Executive Operations Workspace (/sales#dashboard)
  if (currentView === 'sales-portal') {
    return (
      <Suspense fallback={<WorkspaceChunkLoader label="Opening Sales Operations Desk..." />}>
        <SalesExecutiveDashboard
          onSignOut={() => {
            adminAuthApi.logout('sales');
            setCurrentAdmin(null);
            try { window.history.pushState({}, '', '/admin/login?dept=sales'); } catch (e) {}
            setCurrentView('admin-login');
          }}
          onBackToWebsite={openPublicWebsitePreview}
        />
      </Suspense>
    );
  }

  // View: Marketing Department Operations Workspace (/marketing)
  if (currentView === 'marketing-portal') {
    return (
      <Suspense fallback={<WorkspaceChunkLoader label="Opening Marketing Desk..." />}>
        <MarketingLayout
          onSignOut={() => {
            adminAuthApi.logout('marketing');
            setCurrentAdmin(null);
            try { window.history.pushState({}, '', '/admin/login?dept=marketing'); } catch (e) {}
            setCurrentView('admin-login');
          }}
          onBackToWebsite={openPublicWebsitePreview}
        />
      </Suspense>
    );
  }

  // View: Graphics Department Creative Ops Workspace (/graphics)
  if (currentView === 'graphics-portal') {
    return (
      <Suspense fallback={<WorkspaceChunkLoader label="Opening Graphics Desk..." />}>
        <GraphicsLayout
          onSignOut={() => {
            adminAuthApi.logout('graphics');
            setCurrentAdmin(null);
            try { window.history.pushState({}, '', '/admin/login?dept=graphics'); } catch (e) {}
            setCurrentView('admin-login');
          }}
          onBackToWebsite={openPublicWebsitePreview}
        />
      </Suspense>
    );
  }

  // View: Super Admin Control Center (/superadmin or /admin)
  if (currentView === 'superadmin-portal') {
    return (
      <Suspense fallback={<WorkspaceChunkLoader label="Opening Super Admin Control Center..." />}>
        <SuperAdminLayout
          onSwitchDepartment={(path, view) => navigateTo(path, view)}
          onSignOut={() => {
            adminAuthApi.logout('superadmin');
            setCurrentAdmin(null);
            try { window.history.pushState({}, '', '/admin/login?dept=superadmin'); } catch (e) {}
            setCurrentView('admin-login');
          }}
          onBackToWebsite={openPublicWebsitePreview}
        />
      </Suspense>
    );
  }

  // View: Dedicated Standalone Workspace Configuration Page (#workspace-setup)
  if (currentView === 'workspace-setup') {
    return (
      <Suspense fallback={<WorkspaceChunkLoader label="Loading Workspace Setup..." />}>
        <WorkspaceSetupPage
          onSaved={(profileData) => {
            // Success handled in WorkspaceSetupPage
          }}
          onBackToDashboard={() => {
            try { window.history.pushState({}, '', '/app/lead#app/dashboard'); } catch(e) {}
            setCurrentView('portal');
          }}
          onGoToSalesDesk={() => {
            try { window.history.pushState({}, '', '/sales#profiles'); } catch(e) {}
            setCurrentView('sales-portal');
          }}
        />
      </Suspense>
    );
  }

  // View 1: Customer Portal Dashboard (/app/)
  if (currentView === 'portal') {
    return (
      <Suspense fallback={<WorkspaceChunkLoader label="Opening Client Portal..." />}>
        <PortalDashboard
          key={currentUser?.id || currentUser?.phone || currentUser?.username || 'portal'}
          onSignOut={() => {
            crmApi.logout();
            setCurrentUser(null);
            try {
              window.history.pushState({}, '', '/');
            } catch(e) {}
            setCurrentView('landing');
          }}
          onBackToWebsite={openPublicWebsitePreview}
        />
      </Suspense>
    );
  }

  // View 2 & 3: Persistent Smooth-Sliding Customer Auth Shell (/login & /register)
  if (currentView === 'login' || currentView === 'register') {
    return (
      <Suspense fallback={<WorkspaceChunkLoader label="Loading Sign-In..." />}>
        <CustomerAuthShell
          mode={currentView}
          onLoggedIn={(user) => {
            if (user) {
              try { localStorage.setItem('growthline_active_user', JSON.stringify(user)); } catch (e) {}
              setCurrentUser(user);
            }
            try { window.history.pushState({}, '', '/app/lead#app/dashboard'); } catch (e) {}
            transitionView('portal');
          }}
          onRegistered={(newCustomer) => {
            if (newCustomer) {
              try { localStorage.setItem('growthline_active_user', JSON.stringify(newCustomer)); } catch (e) {}
              setCurrentUser(newCustomer);
            }
            try { window.history.pushState({}, '', '/app/lead#app/dashboard'); } catch (e) {}
            transitionView('portal');
          }}
          onSwitchMode={(nextMode) => {
            const targetPath = nextMode === 'login' ? '/#login' : '/register';
            try { window.history.pushState({}, '', targetPath); } catch (e) {}
            setCurrentView(nextMode);
          }}
          onBackToWebsite={openPublicWebsitePreview}
        />
      </Suspense>
    );
  }

  // View 4: Commercial Package & Payment Funnel (/onboarding/checkout)
  if (currentView === 'checkout') {
    return (
      <Suspense fallback={<WorkspaceChunkLoader label="Loading Checkout..." />}>
        <CheckoutPage
          country={activeCountry}
          onBackToWebsite={() => {
            try { window.history.pushState({}, '', '/'); } catch (e) {}
            setCurrentView('landing');
          }}
          onBackToLogin={() => {
            try { window.history.pushState({}, '', '/#login'); } catch (e) {}
            setCurrentView('login');
          }}
        />
      </Suspense>
    );
  }

  // View: Dedicated Legal & Policy Pages (/terms, /privacy, /refund-policy)
  if (currentView === 'legal-terms' || currentView === 'legal-privacy' || currentView === 'legal-refund') {
    const legalDocKey =
      currentView === 'legal-privacy'
        ? 'privacy'
        : currentView === 'legal-refund'
          ? 'refund-policy'
          : 'terms';
    return (
      <Suspense fallback={<WorkspaceChunkLoader label="Loading legal document..." />}>
        <LegalDocumentPage
          docKey={legalDocKey}
          dailyRate={dailyRate}
          onNavigateLegal={(path, key) => {
            const nextView =
              key === 'privacy'
                ? 'legal-privacy'
                : key === 'refund-policy'
                  ? 'legal-refund'
                  : 'legal-terms';
            navigateTo(path, nextView);
          }}
          onBackToHome={() => {
            if (typeof document !== 'undefined') document.title = site.title;
            openPublicWebsitePreview();
          }}
        />
      </Suspense>
    );
  }

  // View 5: Agency Leadership / Unified Customer Auth
  if (currentView === 'auth') {
    return (
      <Suspense fallback={<WorkspaceChunkLoader label="Loading Portal Auth..." />}>
        <AuthPage
          onAuthenticated={(user) => {
            if (user) {
              try { localStorage.setItem('growthline_active_user', JSON.stringify(user)); } catch (e) {}
              setCurrentUser(user);
            }
            try { window.history.pushState({}, '', '/app/lead#app/dashboard'); } catch (e) {}
            setCurrentView('portal');
          }}
          onBackToHome={() => {
            try { window.history.pushState({}, '', '/'); } catch (e) {}
            setCurrentView('landing');
          }}
        />
      </Suspense>
    );
  }

  return (
    <>
      <header className="site-header">
        <div className="wrap nav">
          <a
            className="logo"
            href={site.url}
            aria-label="Ad Mafia Marketing home"
            onClick={(e) => {
              e.preventDefault();
              navigateTo('/', 'landing');
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', textDecoration: 'none' }}
          >
            <img
              src="/AdMafia-Logo.png"
              alt="Ad Mafia Marketing"
              className="site-logo-img"
            />
          </a>

          {/* Desktop Navigation Links */}
          <nav className="desktop-nav-menu" aria-label="Main Navigation">
            <a 
              href="#pricing" 
              onClick={(e) => { e.preventDefault(); navigateTo('#pricing', 'landing'); }} 
              className="desktop-nav-link"
            >
              Budget &amp; Calculator
            </a>
            <a 
              href="#how" 
              onClick={(e) => { e.preventDefault(); navigateTo('#how', 'landing'); }} 
              className="desktop-nav-link"
            >
              How It Works
            </a>
            <a 
              href="#why" 
              onClick={(e) => { e.preventDefault(); navigateTo('#why', 'landing'); }} 
              className="desktop-nav-link"
            >
              Why Choose Us
            </a>
            <a 
              href="#industries" 
              onClick={(e) => { e.preventDefault(); navigateTo('#industries', 'landing'); }} 
              className="desktop-nav-link"
            >
              Industries
            </a>
            <a 
              href="#faq" 
              onClick={(e) => { e.preventDefault(); navigateTo('#faq', 'landing'); }} 
              className="desktop-nav-link"
            >
              FAQ
            </a>
            <a 
              href="#contact" 
              onClick={(e) => { e.preventDefault(); navigateTo('#contact', 'landing'); }} 
              className="desktop-nav-link"
            >
              Contact
            </a>
          </nav>

          <div className="nav-actions">
            {currentAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const ws = adminAuthApi.getDefaultWorkspace(currentAdmin) || { path: '/superadmin', view: 'superadmin-portal' };
                    navigateTo(ws.path, ws.view);
                  }}
                  className="nav-btn nav-btn-primary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  <span>{adminAuthApi.getDefaultWorkspace(currentAdmin)?.label || 'Admin Workspace'}</span>
                  <span style={{ fontSize: '1rem', fontWeight: 900 }}>→</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    adminAuthApi.logout();
                    setCurrentAdmin(null);
                    try { window.history.pushState({}, '', '/?site=1'); } catch (e) {}
                    window.location.hash = '';
                    setCurrentView('landing');
                    setMobileMenuOpen(false);
                  }}
                  className="nav-btn nav-btn-outline desktop-only"
                  style={{ color: '#64748b' }}
                >
                  Sign Out
                </button>
              </>
            ) : currentUser ? (
              <>
                <button 
                  type="button" 
                  onClick={() => {
                    try { window.history.pushState({}, '', '/app/lead#app/dashboard'); } catch (e) {}
                    window.location.hash = '#app/dashboard';
                    setCurrentView('portal');
                    setMobileMenuOpen(false);
                  }}
                  className="nav-btn nav-btn-primary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  <span>Dashboard</span>
                  <span style={{ fontSize: '1rem', fontWeight: 900 }}>→</span>
                </button>
                <button 
                  type="button" 
                  onClick={() => {
                    crmApi.logout();
                    try {
                      sessionStorage.clear();
                      window.history.pushState({}, '', '/?site=1');
                    } catch (e) {}
                    setCurrentUser(null);
                    window.location.hash = '';
                    setCurrentView('landing');
                    setMobileMenuOpen(false);
                  }}
                  className="nav-btn nav-btn-outline desktop-only"
                  style={{ color: '#64748b' }}
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <button 
                  type="button" 
                  onClick={() => {
                    try { window.history.pushState({}, '', '/#login'); } catch (e) {}
                    window.location.hash = '#login';
                    transitionView('login');
                    setMobileMenuOpen(false);
                  }}
                  className="nav-btn nav-btn-outline"
                >
                  Login
                </button>
                <button 
                  type="button" 
                  onClick={(e) => openRegisterWizard(e)}
                  className="nav-btn nav-btn-primary"
                >
                  Create Account
                </button>
              </>
            )}

            {/* Mobile Menu Hamburger Toggle */}
            <button
              type="button"
              className="mobile-menu-toggle"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? 'Close Menu' : 'Open Menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile Slide-down Drawer Menu */}
        {mobileMenuOpen && (
          <div className="mobile-drawer-overlay" onClick={() => setMobileMenuOpen(false)}>
            <div className="mobile-drawer-menu" onClick={(e) => e.stopPropagation()}>
              {currentAdmin ? (
                <>
                  <div className="mobile-drawer-section-title">Active Staff Session</div>
                  <div className="mobile-drawer-auth-cta-row">
                    <button
                      type="button"
                      className="nav-btn nav-btn-primary mobile-drawer-auth-btn"
                      onClick={() => {
                        const ws = adminAuthApi.getDefaultWorkspace(currentAdmin) || { path: '/superadmin', view: 'superadmin-portal' };
                        navigateTo(ws.path, ws.view);
                      }}
                    >
                      Open {adminAuthApi.getDefaultWorkspace(currentAdmin)?.label || 'Admin Workspace'} →
                    </button>
                  </div>
                  <div className="mobile-drawer-divider" />
                </>
              ) : !currentUser ? (
                <>
                  <div className="mobile-drawer-section-title">Client Portal Access</div>
                  <div className="mobile-drawer-auth-cta-row">
                    <button
                      type="button"
                      className="nav-btn nav-btn-outline mobile-drawer-auth-btn"
                      onClick={() => {
                        try { window.history.pushState({}, '', '/#login'); } catch (e) {}
                        window.location.hash = '#login';
                        setCurrentView(resolveView());
                        setMobileMenuOpen(false);
                      }}
                    >
                      Login
                    </button>
                    <button
                      type="button"
                      className="nav-btn nav-btn-primary mobile-drawer-auth-btn"
                      onClick={(e) => openRegisterWizard(e)}
                    >
                      Create Business Account →
                    </button>
                  </div>
                  <div className="mobile-drawer-divider" />
                </>
              ) : null}

              <div className="mobile-drawer-section-title">Website Sections</div>
              <div className="mobile-drawer-links">
                <a href="#pricing" onClick={(e) => { e.preventDefault(); navigateTo('#pricing', 'landing'); }} className="mobile-drawer-link">
                  <span>Starting Budget ({dailyRate})</span>
                  <ChevronRight size={16} color="#94a3b8" />
                </a>
                <a href="#how" onClick={(e) => { e.preventDefault(); navigateTo('#how', 'landing'); }} className="mobile-drawer-link">
                  <span>How It Works</span>
                  <ChevronRight size={16} color="#94a3b8" />
                </a>
                <a href="#why" onClick={(e) => { e.preventDefault(); navigateTo('#why', 'landing'); }} className="mobile-drawer-link">
                  <span>Why Choose Ad Mafia</span>
                  <ChevronRight size={16} color="#94a3b8" />
                </a>
                <a href="#industries" onClick={(e) => { e.preventDefault(); navigateTo('#industries', 'landing'); }} className="mobile-drawer-link">
                  <span>Industry Solutions</span>
                  <ChevronRight size={16} color="#94a3b8" />
                </a>
                <a href="#faq" onClick={(e) => { e.preventDefault(); navigateTo('#faq', 'landing'); }} className="mobile-drawer-link">
                  <span>Frequently Asked Questions</span>
                  <ChevronRight size={16} color="#94a3b8" />
                </a>
                <a href="#contact" onClick={(e) => { e.preventDefault(); navigateTo('#contact', 'landing'); }} className="mobile-drawer-link">
                  <span>Contact &amp; Get Leads</span>
                  <ChevronRight size={16} color="#94a3b8" />
                </a>
              </div>

              {(currentAdmin || currentUser) && (
                <>
                  <div className="mobile-drawer-divider" />
                  <div className="mobile-drawer-actions">
                    <button
                      type="button"
                      className="mobile-drawer-action-card"
                      style={{ borderColor: '#fecaca', background: '#fff5f5' }}
                      onClick={() => {
                        if (currentAdmin) {
                          adminAuthApi.logout();
                          setCurrentAdmin(null);
                        }
                        if (currentUser) {
                          crmApi.logout();
                          setCurrentUser(null);
                        }
                        try {
                          sessionStorage.clear();
                          window.history.pushState({}, '', '/?site=1');
                        } catch (e) {}
                        window.location.hash = '';
                        setCurrentView('landing');
                        setMobileMenuOpen(false);
                      }}
                    >
                      <div className="mobile-drawer-action-icon" style={{ background: '#fee2e2', color: '#b91c1c' }}>
                        <X size={18} />
                      </div>
                      <div>
                        <div className="mobile-drawer-action-title" style={{ color: '#b91c1c' }}>Sign Out</div>
                        <div className="mobile-drawer-action-sub">Disconnect active session</div>
                      </div>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main>
        {/* Section 1: Hero Section */}
        <section className="hero" aria-labelledby="h1">
          <div className="wrap">
            <div>
              <div className="hero-badge">
                <Sparkles size={16} />
                <span>Verified B2B &amp; Commercial Buyer Lead Platform</span>
              </div>
              <h1 id="h1">
                Receive Verified Buyer Enquiries Direct to Your CRM — <span>From {dailyRate}</span>
              </h1>
              <div className="hero-subhead">
                Stop searching for customers. Get unmasked buyer mobile numbers matched to your industry &amp; city.
              </div>
              <div className="row hero-cta-row">
                {currentAdmin ? (
                  <button
                    type="button"
                    className="btn btn-hero-featured"
                    onClick={() => {
                      const ws = adminAuthApi.getDefaultWorkspace(currentAdmin) || { path: '/superadmin', view: 'superadmin-portal' };
                      navigateTo(ws.path, ws.view);
                    }}
                  >
                    <span>Open {adminAuthApi.getDefaultWorkspace(currentAdmin)?.label || 'Admin Workspace'}</span>
                    <span className="btn-hero-featured-arrow" aria-hidden="true">
                      <ArrowRight size={18} strokeWidth={2.75} />
                    </span>
                  </button>
                ) : currentUser ? (
                  <button
                    type="button"
                    className="btn btn-hero-featured"
                    onClick={() => navigateTo('/app/lead#app/dashboard', 'portal')}
                  >
                    <span>Open Client Dashboard</span>
                    <span className="btn-hero-featured-arrow" aria-hidden="true">
                      <ArrowRight size={18} strokeWidth={2.75} />
                    </span>
                  </button>
                ) : (
                  <a
                    className="btn btn-hero-featured"
                    href="/register"
                    onClick={(e) => openRegisterWizard(e)}
                  >
                    <span className="btn-hero-featured-dot" aria-hidden="true" />
                    <span>Get Qualified Leads</span>
                    <span className="btn-hero-featured-arrow" aria-hidden="true">
                      <ArrowRight size={18} strokeWidth={2.75} />
                    </span>
                  </a>
                )}
                <button
                  type="button"
                  className="btn alt btn-hero-secondary"
                  onClick={() => window.dispatchEvent(new CustomEvent('admafia:play-explainer'))}
                >
                  <Play size={16} fill="currentColor" aria-hidden="true" />
                  <span>Watch 2-Min Guide</span>
                </button>
              </div>
              <div className="hero-cta-trust-strip">
                <span>
                  <CheckCircle2 size={15} /> Instant WhatsApp Verification
                </span>
                <span>
                  <CheckCircle2 size={15} /> Direct Unmasked Mobile Numbers
                </span>
                <span>
                  <CheckCircle2 size={15} /> Zero Setup Fee
                </span>
              </div>
            </div>
            <div className="stack" aria-hidden="true">
              <div className="lead-card">
                <i>91</i>
                <div>
                  <strong>+91 98•••• 4521</strong>
                  <span>Real Estate • Ahmedabad • 2m ago</span>
                </div>
                <em>Call • WA</em>
              </div>
              <div className="lead-card">
                <i>91</i>
                <div>
                  <strong>+91 99•••• 8830</strong>
                  <span>Manufacturing • Pune • 6m ago</span>
                </div>
                <em>Call • WA</em>
              </div>
              <div className="lead-card">
                <i>91</i>
                <div>
                  <strong>+91 97•••• 1207</strong>
                  <span>Commercial Services • Surat • 11m ago</span>
                </div>
                <em>Call • WA</em>
              </div>
              <div className="lead-card">
                <i>{currencySymbol}</i>
                <div>
                  <strong>Daily Wallet Pacing Control</strong>
                  <span>Pause, resume &amp; scale from {dailyRate}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Option 3 Minimal Launch Offer Business Trial Pass (200 Users × ₹300 Free + Scoreboard Counter) */}
        <HomepageLaunchOfferStrip
          isAuthenticated={Boolean(currentUser || currentAdmin)}
          onOpenOfferModal={(detail) => {
            window.dispatchEvent(new CustomEvent('admafia:open-launch-offer', { detail }));
          }}
        />

        {/* Official 2-Minute 16:9 Hinglish Walkthrough Video Section */}
        <WebsiteExplainerSection
          dailyRate={dailyRate}
          isAuthenticated={Boolean(currentUser)}
          onPrimaryAction={(e) =>
            currentUser
              ? (e?.preventDefault?.(), navigateTo('/app/lead#app/dashboard', 'portal'))
              : openRegisterWizard(e)
          }
        />

        {/* Section 2: Affordable Lead Generation Services Starting at Daily Minimum */}
        <section className="budget" id="pricing" aria-labelledby="h-budget">
          <div className="wrap">
            <div className="top">
              <div>
                <h2 id="h-budget">Flexible Daily Growth Budget Starting at {dailyRate}</h2>
                <div className="section-subhead">
                  More Buyer Enquiries for Your Business — With Full Wallet Control.
                </div>
                <p className="lead" style={{ marginTop: '12px', fontWeight: 700, color: 'var(--ink2)', fontSize: '1.08rem' }}>
                  Start from {dailyBudget}/day, choose your active delivery days, and scale anytime with zero lock-in contracts.
                </p>
              </div>
            </div>

            {(!activeCountry || activeCountry.currency_code === 'INR') && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                  gap: '16px',
                  marginTop: '28px',
                }}
              >
                {[
                  {
                    badge: 'Flexible Daily',
                    title: '1 Day Starter',
                    price: '₹550',
                    unit: '/ day',
                    detail: 'Pay per active day · Pause or resume anytime',
                    amount: 550,
                    featured: false,
                  },
                  {
                    badge: 'Most Popular · Save ₹501',
                    title: '10 Days Value Pack',
                    price: '₹4,999',
                    unit: '/ 10 days',
                    detail: 'Includes ₹501 instant pack bonus (₹5,500 value)',
                    amount: 4999,
                    featured: true,
                  },
                  {
                    badge: 'Best Value · Save ₹2,501',
                    title: '1 Month Growth Pack',
                    price: '₹13,999',
                    unit: '/ 30 days',
                    detail: 'Includes ₹2,501 instant pack bonus (₹16,500 value)',
                    amount: 13999,
                    featured: false,
                  },
                ].map((tier) => (
                  <div
                    key={tier.title}
                    style={{
                      background: tier.featured ? '#0f172a' : '#ffffff',
                      color: tier.featured ? '#ffffff' : '#0f172a',
                      border: tier.featured ? '2px solid #4f46e5' : '1px solid #e2e8f0',
                      borderRadius: '16px',
                      padding: '22px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      boxShadow: tier.featured ? '0 16px 36px rgba(79,70,229,0.18)' : '0 4px 16px rgba(15,23,42,0.04)',
                    }}
                  >
                    <div>
                      <span
                        style={{
                          display: 'inline-block',
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          letterSpacing: '0.03em',
                          textTransform: 'uppercase',
                          padding: '4px 10px',
                          borderRadius: '999px',
                          background: tier.featured ? 'rgba(99,102,241,0.22)' : '#eef2ff',
                          color: tier.featured ? '#c7d2fe' : '#4338ca',
                          marginBottom: '12px',
                        }}
                      >
                        {tier.badge}
                      </span>
                      <div style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '6px' }}>{tier.title}</div>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginBottom: '8px' }}>
                        <span style={{ fontSize: '2rem', fontWeight: 900, letterSpacing: '-0.03em' }}>{tier.price}</span>
                        <span style={{ fontSize: '0.88rem', opacity: 0.72, fontWeight: 600 }}>{tier.unit}</span>
                      </div>
                      <p style={{ fontSize: '0.84rem', margin: 0, opacity: 0.8, lineHeight: 1.45 }}>{tier.detail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) =>
                        currentUser
                          ? navigateTo('/app/lead#app/wallet', 'portal')
                          : openRegisterWizard(e, { initialBudget: tier.amount })
                      }
                      style={{
                        marginTop: '18px',
                        width: '100%',
                        padding: '11px 14px',
                        borderRadius: '10px',
                        border: 'none',
                        cursor: 'pointer',
                        fontWeight: 800,
                        fontSize: '0.88rem',
                        background: tier.featured ? '#6366f1' : '#0f172a',
                        color: '#ffffff',
                      }}
                    >
                      Choose {tier.price} →
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div style={{ marginTop: '32px', marginBottom: '44px' }}>
              <MetaAdsCalculator
                initialCountry={activeCountry}
                onStartWithBudget={(e, chosenBudget) =>
                  currentUser
                    ? navigateTo('/app/lead#app/wallet', 'portal')
                    : openRegisterWizard(e, { initialBudget: chosenBudget })
                }
              />
            </div>

            <h3 style={{ marginTop: '44px', fontSize: '1.45rem', fontWeight: 800 }}>
              What Do You Get with Ad Mafia Marketing?
            </h3>
            <ul className="gets">
              {dynamicGets.map((g, idx) => (
                <li key={idx}>
                  <b>{g[0]}</b>
                  <span>{g[1]}</span>
                </li>
              ))}
            </ul>

            <p className="tag" style={{ marginTop: '36px' }}>
              Your Business Needs Customers. We Help You Find Them.
            </p>

            <div style={{ marginTop: '24px' }}>
              {currentUser ? (
                <button
                  type="button"
                  className="btn dark"
                  onClick={() => navigateTo('/app/lead#app/dashboard', 'portal')}
                >
                  Open Client Dashboard →
                </button>
              ) : (
                <a className="btn dark" href="/register" onClick={(e) => openRegisterWizard(e)}>
                  Start Generating Leads at {dailyRate}
                </a>
              )}
            </div>

            <p className="note" style={{ marginTop: '32px' }}>
              <strong>Note:</strong> {dailyRate} is the minimum starting budget, not a guaranteed cost per lead. Lead volume and quality may vary depending on business category, audience demand, target territory, and market conditions. A lead indicates interest, not a guaranteed purchase or sale.
            </p>
          </div>
        </section>

        {/* Section 3: How Ad Mafia Marketing Works */}
        <section id="how" style={{ background: 'var(--mist)' }} aria-labelledby="h-how">
          <div className="wrap">
            <h2 id="h-how">How Ad Mafia Marketing Works</h2>
            <div className="section-subhead">
              From Finding Potential Customers to Growing Your Business.
            </div>
            <p className="lead" style={{ marginTop: '14px' }}>
              Getting new customers doesn&apos;t have to be complicated. Our simple lead generation process helps you connect with potential buyers.
            </p>
            <ol className="steps">
              {steps.map((s, idx) => (
                <li key={idx}>
                  <h3>{s[0]}</h3>
                  <p>{s[1]}</p>
                </li>
              ))}
            </ol>
            <p className="tag">
              We Bring You Opportunities. You Turn Them into Business.
            </p>
            <p style={{ marginTop: '24px' }}>
              <a
                className="btn dark"
                href={currentUser ? '/app/lead#app/dashboard' : '/register'}
                onClick={(e) => (currentUser ? (e.preventDefault(), navigateTo('/app/lead#app/dashboard', 'portal')) : openRegisterWizard(e))}
              >
                Get Started Today
              </a>
            </p>
          </div>
        </section>

        {/* Section 4: Why Choose Ad Mafia Marketing? */}
        <section className="why" id="why" aria-labelledby="h-why">
          <div className="wrap">
            <h2 id="h-why">Why Choose Ad Mafia Marketing?</h2>
            <div className="section-subhead gold">
              Your Business Growth Starts with the Right Customers.
            </div>
            <div className="grid">
              {dynamicWhy.map((w, idx) => (
                <article className="card" key={idx}>
                  <h3>{w[0]}</h3>
                  <p>{w[1]}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Section 5: Lead Generation Solutions for Every Business */}
        <section id="industries" aria-labelledby="h-ind">
          <div className="wrap">
            <h2 id="h-ind">Lead Generation Solutions for Every Business</h2>
            <div className="section-subhead">
              Whatever You Sell, We Help You Find Potential Customers.
            </div>
            <p className="lead" style={{ marginTop: '14px' }}>
              Ad Mafia Marketing helps businesses across different industries generate relevant customer enquiries.
            </p>
            <div className="chips">
              {industries.map((i, idx) => (
                <article className="chip" key={idx}>
                  <h3>{i[0]}</h3>
                  <p>{i[1]}</p>
                </article>
              ))}
            </div>
            <p style={{ marginTop: '36px' }}>
              <a
                className="btn dark"
                href={currentUser ? '/app/lead#app/dashboard' : '/register'}
                onClick={(e) => (currentUser ? (e.preventDefault(), navigateTo('/app/lead#app/dashboard', 'portal')) : openRegisterWizard(e))}
              >
                Get Leads for Your Industry
              </a>
            </p>
          </div>
        </section>

        {/* Section 6: Stop Waiting for Customers. Start Growing Your Business. */}
        <section className="band" aria-labelledby="h-band">
          <div className="wrap">
            <h2 id="h-band">Stop Waiting for Customers. Start Growing Your Business.</h2>
            <div className="band-subhead">
              Your Next Customer Could Be Waiting for the Right Opportunity to Connect.
            </div>
            <div className="band-tagline-main">
              Starting at Just {dailyRate}.
            </div>
            <div style={{ display: 'flex', gap: '14px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <a
                className="btn dark"
                href={currentUser ? '/app/lead#app/dashboard' : '/register'}
                onClick={(e) => (currentUser ? (e.preventDefault(), navigateTo('/app/lead#app/dashboard', 'portal')) : openRegisterWizard(e))}
              >
                Start Generating Leads
              </a>
              <a 
                className="btn alt" 
                href="#contact"
              >
                Contact Our Team
              </a>
            </div>
          </div>
        </section>

        {/* Section 7: Frequently Asked Questions */}
        <section id="faq" aria-labelledby="h-faq">
          <div className="wrap">
            <h2 id="h-faq">Frequently Asked Questions</h2>
            <div className="faq">
              {dynamicFaqs.map((f, idx) => (
                <details key={idx}>
                  <summary>{f[0]}</summary>
                  <p>{f[1]}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Section 8: Final CTA */}
        <section className="contact" id="contact" aria-labelledby="h-contact">
          <div className="wrap">
            <div>
              <h2 id="h-contact">More Leads. More Conversations. More Opportunities to Grow.</h2>
              <p className="lead" style={{ color: '#d9d7f5', fontSize: '1.18rem', marginTop: '18px', lineHeight: '1.5' }}>
                Your business deserves a consistent opportunity to reach new customers.
              </p>
              <p style={{ color: '#bdbbe6', fontSize: '1.05rem', lineHeight: '1.6', marginTop: '10px' }}>
                Start generating relevant customer enquiries with Ad Mafia Marketing.
              </p>
              <div style={{ marginTop: '28px', display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(255, 184, 0, 0.15)', padding: '10px 22px', borderRadius: '999px', border: '1px solid rgba(255, 184, 0, 0.45)' }}>
                <span style={{ color: '#d9d7f5', fontSize: '1rem', fontWeight: 600 }}>Starting Budget:</span>
                <strong style={{ color: '#ffb800', fontSize: '1.3rem', fontWeight: 800 }}>{dailyRate}</strong>
              </div>
            </div>
            <form onSubmit={handleSubmit} noValidate>
              {sent && (
                <div className="msg ok" role="status">
                  Thank you! Our team will contact you shortly to start generating leads.
                </div>
              )}
              {errors.map((er, idx) => (
                <div key={idx} className="msg err" role="alert">
                  {er}
                </div>
              ))}
              <input type="hidden" name="csrf" value={formData.csrf} />
              <input
                className="hp"
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={formData.website}
                onChange={handleChange}
              />
              <label htmlFor="name">Your name</label>
              <input
                id="name"
                name="name"
                required
                autoComplete="name"
                placeholder="Full Name"
                value={formData.name}
                onChange={handleChange}
              />
              <label htmlFor="phone">Phone number</label>
              <input
                id="phone"
                name="phone"
                type="tel"
                required
                autoComplete="tel"
                inputMode="tel"
                placeholder={activeCountry?.phone_code ? `${activeCountry.phone_code} mobile number` : 'Mobile number'}
                value={formData.phone}
                onChange={handleChange}
              />
              <label htmlFor="business">Business type</label>
              <input
                id="business"
                name="business"
                placeholder="e.g. Real estate, education, healthcare, salon"
                value={formData.business}
                onChange={handleChange}
              />
              <label htmlFor="city">Target city / area</label>
              <input
                id="city"
                name="city"
                placeholder="e.g. Mumbai, Delhi NCR, Ahmedabad, Pan India"
                value={formData.city}
                onChange={handleChange}
              />
              <button className="btn" type="submit" style={{ fontWeight: 700 }}>
                Get Started Now | Generate Leads for My Business
              </button>
            </form>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="wrap">
          <div className="footer-grid">
            {/* Col 1: Brand Info & Social Links */}
            <div className="footer-col footer-col-brand">
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
                <img
                  src="/AdMafia-Logo.png"
                  alt="Ad Mafia Marketing"
                  style={{ height: '40px', width: 'auto', objectFit: 'contain', background: '#ffffff', padding: '4px 8px', borderRadius: '8px' }}
                />
              </div>
              <p style={{ fontSize: '0.86rem', lineHeight: '1.6', color: '#94a3b8', margin: '0 0 16px' }}>
                Get qualified leads, grow your business, and increase your customers. Ad Mafia Marketing helps businesses connect directly with interested buyers with names and phone numbers starting from just {dailyRateLower}.
              </p>
              
              <div className="footer-social-links">
                <a
                  href={site.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-social-btn instagram"
                  title="Follow Ad Mafia on Instagram"
                  aria-label="Instagram"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
                  </svg>
                  <span>Instagram</span>
                </a>
                <a
                  href={site.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-social-btn facebook"
                  title="Connect with Ad Mafia on Facebook"
                  aria-label="Facebook"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                  </svg>
                  <span>Facebook</span>
                </a>
              </div>
            </div>

            {/* Col 2: Customer Workspace */}
            <div className="footer-col">
              <h4>{currentAdmin ? 'Active Workspace' : 'Customer Workspace'}</h4>
              <ul className="footer-links">
                {currentAdmin ? (
                  <>
                    <li>
                      <a
                        href={adminAuthApi.getDefaultWorkspace(currentAdmin)?.path || '/superadmin'}
                        onClick={(e) => {
                          e.preventDefault();
                          const ws = adminAuthApi.getDefaultWorkspace(currentAdmin) || { path: '/superadmin', view: 'superadmin-portal' };
                          navigateTo(ws.path, ws.view);
                        }}
                      >
                        <Crown size={14} color="#10b981" />
                        <span>Go to {adminAuthApi.getDefaultWorkspace(currentAdmin)?.label || 'Admin Workspace'} →</span>
                      </a>
                    </li>
                    <li>
                      <a
                        href="#signout"
                        onClick={(e) => {
                          e.preventDefault();
                          adminAuthApi.logout();
                          setCurrentAdmin(null);
                          navigateTo('/?site=1', 'landing');
                        }}
                      >
                        <span style={{ color: '#94a3b8' }}>Sign Out ({currentAdmin.fullName || currentAdmin.role || 'Admin'})</span>
                      </a>
                    </li>
                  </>
                ) : currentUser ? (
                  <>
                    <li>
                      <a href="/app/lead#app/dashboard" onClick={(e) => { e.preventDefault(); navigateTo('/app/lead#app/dashboard', 'portal'); }}>
                        <Laptop size={14} color="#10b981" />
                        <span>Go to Client Dashboard →</span>
                      </a>
                    </li>
                    <li>
                      <a href="#signout" onClick={(e) => {
                        e.preventDefault();
                        crmApi.logout();
                        try {
                          sessionStorage.clear();
                        } catch (err) {}
                        setCurrentUser(null);
                        navigateTo('/?site=1', 'landing');
                      }}>
                        <span style={{ color: '#94a3b8' }}>Sign Out ({currentUser.companyName || currentUser.name || 'Client'})</span>
                      </a>
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      <a href="/login" onClick={(e) => { e.preventDefault(); navigateTo('/login', 'login'); }}>
                        <Laptop size={14} color="#f59e0b" />
                        <span>Client Dashboard Login</span>
                      </a>
                    </li>
                    <li>
                      <a href="/register" onClick={(e) => openRegisterWizard(e)}>
                        <span>Register Business Account</span>
                      </a>
                    </li>
                  </>
                )}
                <li>
                  <a href="#pricing" onClick={(e) => { e.preventDefault(); navigateTo('#pricing', 'landing'); }}>
                    <span>Budget &amp; Calculator</span>
                  </a>
                </li>
                <li>
                  <a href="#contact" onClick={(e) => { e.preventDefault(); navigateTo('#contact', 'landing'); }}>
                    <span>Starting Budget ({dailyRate})</span>
                  </a>
                </li>
                <li>
                  <a href="#faq" onClick={(e) => { e.preventDefault(); navigateTo('#faq', 'landing'); }}>
                    <span>Client FAQ</span>
                  </a>
                </li>
              </ul>
            </div>

            {/* Col 3: Lead Solutions */}
            <div className="footer-col">
              <h4>Lead Solutions</h4>
              <ul className="footer-links">
                <li><a href="#pricing" onClick={(e) => { e.preventDefault(); navigateTo('#pricing', 'landing'); }}>Starting Budget ({dailyRate})</a></li>
                <li><a href="#how" onClick={(e) => { e.preventDefault(); navigateTo('#how', 'landing'); }}>How Ad Mafia Works</a></li>
                <li><a href="#why" onClick={(e) => { e.preventDefault(); navigateTo('#why', 'landing'); }}>Why Choose Ad Mafia</a></li>
                <li><a href="#industries" onClick={(e) => { e.preventDefault(); navigateTo('#industries', 'landing'); }}>Industry Solutions</a></li>
                <li>
                  <a
                    href={currentUser ? '/app/lead#app/dashboard' : '/register'}
                    onClick={(e) => (currentUser ? (e.preventDefault(), navigateTo('/app/lead#app/dashboard', 'portal')) : openRegisterWizard(e))}
                  >
                    Get Qualified Leads
                  </a>
                </li>
              </ul>
            </div>

            {/* Col 4: Contact & Support */}
            <div className="footer-col">
              <h4>Contact &amp; Support</h4>
              <ul className="footer-links">
                <li>
                  <a href={`mailto:${site.email}`} className="footer-contact-item">
                    <Mail size={15} color="#ffb800" />
                    <span>{site.email}</span>
                  </a>
                </li>
                <li>
                  <a href={`tel:${site.phoneRaw}`} className="footer-contact-item">
                    <Phone size={15} color="#10b981" />
                    <span>{site.phone}</span>
                  </a>
                </li>
                <li>
                  <a 
                    href={currentUser || currentAdmin ? `https://wa.me/916359120081?text=${encodeURIComponent('Hi Ad Mafia Team, I want to start receiving verified business leads.')}` : '/register'} 
                    target={currentUser || currentAdmin ? '_blank' : undefined} 
                    rel={currentUser || currentAdmin ? 'noopener noreferrer' : undefined}
                    onClick={(e) => {
                      if (!currentUser && !currentAdmin) {
                        e.preventDefault();
                        window.dispatchEvent(new CustomEvent('admafia:open-launch-offer', { detail: { source: 'whatsapp_click' } }));
                        return;
                      }
                      gateOrOpenWhatsApp(
                        `https://wa.me/916359120081?text=${encodeURIComponent('Hi Ad Mafia Team, I want to start receiving verified business leads.')}`,
                        e
                      );
                    }}
                    className="footer-contact-item"
                  >
                    <MessageCircle size={15} color="#22c55e" />
                    <span>WhatsApp Support</span>
                  </a>
                </li>
                <li>
                  <a
                    href="/terms"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo('/terms', 'legal-terms');
                    }}
                  >
                    <span>Terms &amp; Conditions</span>
                  </a>
                </li>
                <li>
                  <a
                    href="/privacy"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo('/privacy', 'legal-privacy');
                    }}
                  >
                    <span>Privacy Policy</span>
                  </a>
                </li>
                <li>
                  <a
                    href="/refund-policy"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateTo('/refund-policy', 'legal-refund');
                    }}
                  >
                    <span>Refund &amp; Cancellation Policy</span>
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <div>
              <span>&copy; {new Date().getFullYear()} {site.name}. All rights reserved.</span>
            </div>
            <nav className="footer-legal-links" aria-label="Legal & Policies">
              <a
                href="/terms"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo('/terms', 'legal-terms');
                }}
              >
                Terms &amp; Conditions
              </a>
              <span aria-hidden="true" className="footer-legal-sep">&middot;</span>
              <a
                href="/privacy"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo('/privacy', 'legal-privacy');
                }}
              >
                Privacy Policy
              </a>
              <span aria-hidden="true" className="footer-legal-sep">&middot;</span>
              <a
                href="/refund-policy"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo('/refund-policy', 'legal-refund');
                }}
              >
                Refund Policy
              </a>
            </nav>
          </div>
        </div>
      </footer>
      <WhatsAppWidget
        onOfferAuthenticated={(cust) => {
          setCurrentUser(cust);
          try {
            window.history.pushState({}, '', '/app/lead#app/dashboard');
          } catch {}
          window.location.hash = '#app/dashboard';
          setCurrentView('portal');
        }}
      />
    </>
  );
}
