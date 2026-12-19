import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ShieldCheck,
  FileText,
  RefreshCw,
  Mail,
  Phone,
  CheckCircle2,
  Calendar,
  Building2,
} from 'lucide-react';
import './legalPages.css';

const LAST_UPDATED = 'December 2026';

const CONTACT = {
  brand: 'Ad Mafia Marketing',
  website: 'https://admafia.marketing',
  email: 'info@admafia.marketing',
  phone: '+91 6359 120 081',
  phoneRaw: '+916359120081',
  jurisdiction: 'Gujarat, India',
};

function buildDocuments(dailyRateLabel, navigateLegal) {
  return {
    terms: {
      key: 'terms',
      path: '/terms',
      pageTitle: 'Terms & Conditions | Ad Mafia Marketing',
      eyebrow: 'Legal Agreement',
      title: 'Terms & Conditions',
      subtitle:
        'Please read these Terms & Conditions carefully before creating an account, funding your Growth Wallet, or booking lead delivery days with Ad Mafia Marketing.',
      summary: [
        'Ad Mafia Marketing connects your business with relevant buyer enquiries based on your chosen industry category and service location.',
        'All delivery days are booked at least one day in advance so campaign preparation is completed properly before leads start.',
        'You control your own daily schedule and wallet top-ups — cancelling any future scheduled day before midnight IST returns that day’s reserved balance straight to your wallet.',
        'We deliver verified buyer enquiries, while your team handles calling, WhatsApp follow-ups, pricing discussions, and closing sales.',
      ],
      sections: [
        {
          id: 'acceptance',
          title: '1. Acceptance & Business Eligibility',
          content: (
            <>
              <p>
                By accessing <strong>{CONTACT.website}</strong>, registering a business account, adding funds to your
                Growth Wallet, or using any workspace provided by <strong>{CONTACT.brand}</strong> (“Ad Mafia”, “we”,
                “our”, or “us”), you agree to be bound by these Terms &amp; Conditions and our{' '}
                <a
                  href="/privacy"
                  className="legal-inline-link"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateLegal('/privacy', 'privacy');
                  }}
                >
                  Privacy Policy
                </a>
                .
              </p>
              <p>
                Our platform is intended exclusively for lawful businesses, sole proprietors, startups, service
                providers, and authorized representatives who are at least <strong>18 years of age</strong> and legally
                eligible to enter into a binding agreement under Indian law.
              </p>
            </>
          ),
        },
        {
          id: 'services',
          title: '2. Scope of Services & Lead Delivery',
          content: (
            <>
              <p>
                Ad Mafia Marketing provides a managed business lead generation and client enquiry workspace that matches
                interested prospective buyers with your business based on your selected business category, products or
                services, and target city or territory.
              </p>
              <ul>
                <li>
                  <strong>What We Deliver:</strong> Relevant customer enquiries containing available contact details
                  (such as name, verified mobile number, and enquiry details) delivered into your Client Workspace with
                  real-time alerts.
                </li>
                <li>
                  <strong>Your Responsibility for Conversion:</strong> You are solely responsible for contacting leads
                  promptly, understanding their requirements, quoting prices, fulfilling your products or services, and
                  closing sales.
                </li>
                <li>
                  <strong>No Fixed Sales Guarantee:</strong> Actual enquiry volumes and conversion rates depend on
                  market demand, industry competitiveness, target location, your response speed, and pricing. While we
                  focus on delivering relevant enquiries, no lead delivery service can guarantee that every enquiry will
                  result in a paying sale.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: 'account',
          title: '3. Account Registration & Verification',
          content: (
            <>
              <p>
                To use the Client Workspace, you verify your active WhatsApp mobile number with a one-time verification
                code and complete your business profile (business name, contact person, category, service city, and
                preferred daily budget).
              </p>
              <ul>
                <li>You agree to provide truthful, accurate, and up-to-date business and contact information.</li>
                <li>
                  You are responsible for safeguarding access to your workspace and notifying us immediately at{' '}
                  <a href={`mailto:${CONTACT.email}`} className="legal-inline-link">
                    {CONTACT.email}
                  </a>{' '}
                  if you suspect unauthorized sign-in or misuse.
                </li>
                <li>
                  Creating duplicate accounts with multiple numbers to repeatedly claim limited launch or trial offers
                  is strictly prohibited and may result in immediate removal of promotional credits or account
                  suspension.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: 'wallet-booking',
          title: '4. Growth Wallet, Pricing & Advance Next-Day Booking',
          content: (
            <>
              <p>
                Ad Mafia operates on a transparent prepaid Growth Wallet model starting from{' '}
                <strong>{dailyRateLabel}</strong> (or the active pack displayed inside your workspace, including
                multi-day bundles). Applicable taxes (such as GST) are detailed clearly on your tax invoice.
              </p>
              <ul>
                <li>
                  <strong>Mandatory Advance Next-Day Booking:</strong> To give our team adequate preparation time for
                  audience setup and creative readiness, new lead delivery days must be booked at least{' '}
                  <strong>one calendar day in advance</strong> (starting from Tomorrow or later). Same-day starts for
                  unbooked dates are not permitted.
                </li>
                <li>
                  <strong>Spot Reservation on Booking:</strong> When you book an upcoming delivery day on your calendar,
                  your chosen daily budget is reserved immediately from your Growth Wallet for that scheduled date.
                </li>
                <li>
                  <strong>Free Future Cancellation:</strong> If your plans change, you may unbook any{' '}
                  <em>future</em> scheduled day before midnight IST, and 100% of that day’s reserved amount is returned
                  instantly to your Growth Wallet balance.
                </li>
                <li>
                  <strong>Payments:</strong> Online wallet top-ups are processed securely through authorized payment
                  partners including <strong>Razorpay</strong> (UPI, Cards, Net Banking). Offline/assisted deposits
                  confirmed by our team are reflected in your wallet ledger with a receipt reference.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: 'promotional-credits',
          title: '5. Promotional & Trial Credits',
          content: (
            <>
              <p>
                From time to time, Ad Mafia Marketing may offer promotional trial credits (such as our Launch Batch
                welcome credit) to help new eligible businesses test the platform before topping up.
              </p>
              <ul>
                <li>Limited strictly to <strong>one claim per verified business</strong>.</li>
                <li>
                  Promotional credits can only be applied toward eligible lead delivery slots within the stated validity
                  window (typically 7 days unless stated otherwise).
                </li>
                <li>
                  Promotional and bonus credits have no cash value, are non-transferable, and are{' '}
                  <strong>not eligible for bank or cash refunds</strong>.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: 'refunds-summary',
          title: '6. Refunds & Cancellations',
          content: (
            <>
              <p>
                We maintain a fair and transparent refund policy for unused prepaid cash balances. Completed or active
                lead delivery days cannot be refunded once delivery has begun, while unutilized cash wallet balances
                may be requested for refund review.
              </p>
              <p>
                Please read our complete{' '}
                <a
                  href="/refund-policy"
                  className="legal-inline-link"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateLegal('/refund-policy', 'refund-policy');
                  }}
                >
                  Refund &amp; Cancellation Policy
                </a>{' '}
                for exact eligibility rules, unfulfilled day rollover safeguards, and the 5–7 working day payout
                timeline.
              </p>
            </>
          ),
        },
        {
          id: 'acceptable-use',
          title: '7. Acceptable Use & Lead Privacy Obligations',
          content: (
            <>
              <p>When using Ad Mafia Marketing and contacting delivered customer enquiries, you agree that you will:</p>
              <ul>
                <li>
                  Contact delivered leads respectfully and solely regarding the products or services relevant to their
                  enquiry, honoring any request from a buyer not to be contacted further.
                </li>
                <li>
                  <strong>Never resell, publish, share, or distribute</strong> buyer phone numbers or contact records to
                  unrelated third parties or spam networks.
                </li>
                <li>
                  Not use our platform to promote illegal, fraudulent, deceptive, counterfeit, adult, gambling,
                  unauthorized financial schemes, or otherwise prohibited products and services under Indian law.
                </li>
                <li>
                  Not attempt to disrupt, reverse-engineer, scrape, overload, or bypass security controls on our website
                  or workspaces.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: 'ip-liability',
          title: '8. Intellectual Property & Limitation of Liability',
          content: (
            <>
              <p>
                All Ad Mafia Marketing branding, logos, interface designs, workflows, and original materials remain the
                exclusive intellectual property of {CONTACT.brand}. You retain ownership of your own business name,
                logos, and product information shared with us for lead generation.
              </p>
              <p>
                To the fullest extent permitted by law, Ad Mafia Marketing is not liable for indirect, incidental, or
                consequential damages, lost profits, or third-party telecom/payment network interruptions beyond our
                reasonable control. In any event, our maximum aggregate liability related to a disputed service period
                shall not exceed the unutilized wallet fees actually paid by you to Ad Mafia Marketing during the
                preceding 30 days.
              </p>
            </>
          ),
        },
        {
          id: 'termination-law',
          title: '9. Suspension, Changes & Governing Law',
          content: (
            <>
              <p>
                We reserve the right to pause or suspend accounts that violate these Terms, submit fraudulent payment
                claims, abuse promotional offers, or promote prohibited businesses. We may update these Terms
                periodically; the updated effective date at the top of this page reflects the latest version.
              </p>
              <p>
                These Terms &amp; Conditions are governed by the <strong>laws of India</strong>. Any disputes arising
                out of or relating to your use of Ad Mafia Marketing shall be subject to the exclusive jurisdiction of
                the competent courts in <strong>{CONTACT.jurisdiction}</strong>.
              </p>
            </>
          ),
        },
      ],
    },

    privacy: {
      key: 'privacy',
      path: '/privacy',
      pageTitle: 'Privacy Policy | Ad Mafia Marketing',
      eyebrow: 'Data Protection & Trust',
      title: 'Privacy Policy',
      subtitle:
        'Your business and customer data are sensitive. This Privacy Policy explains in plain language what information Ad Mafia Marketing collects, how we protect it, and your rights under Indian data protection law.',
      summary: [
        'We collect only the business profile, WhatsApp verification, billing, and workspace details needed to deliver verified buyer enquiries to your account.',
        'We never sell your business data or your leads to third-party data brokers, and we never store your card numbers, CVV, or UPI PINs.',
        'Payments are processed securely by Razorpay, and login verification codes are sent via official WhatsApp business messaging.',
        'You can update your profile anytime or request complete account & data deletion by emailing info@admafia.marketing.',
      ],
      sections: [
        {
          id: 'overview',
          title: '1. Who We Are & Commitment to Privacy',
          content: (
            <>
              <p>
                This Privacy Policy describes how <strong>{CONTACT.brand}</strong> (“Ad Mafia”, “we”, “us”) collects,
                uses, stores, and safeguards personal and business information when you visit{' '}
                <strong>{CONTACT.website}</strong> or use our Client Workspace.
              </p>
              <p>
                We handle personal data in compliance with applicable Indian privacy laws, including the{' '}
                <strong>Information Technology Act, 2000</strong> and the{' '}
                <strong>Digital Personal Data Protection Act, 2023 (DPDP Act)</strong>.
              </p>
            </>
          ),
        },
        {
          id: 'data-collected',
          title: '2. Information We Collect',
          content: (
            <>
              <div className="legal-table-wrap">
                <table className="legal-table">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Details Collected</th>
                      <th>Why We Need It</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>Business &amp; Account Details</strong></td>
                      <td>Full name, business/company name, WhatsApp mobile number, optional work email, business category, target city/location, and username.</td>
                      <td>Creating your workspace, verifying identity via WhatsApp OTP, and matching relevant enquiries for your territory.</td>
                    </tr>
                    <tr>
                      <td><strong>Billing &amp; Invoice Records</strong></td>
                      <td>Wallet top-up amounts, Razorpay payment reference numbers, invoice numbers, billing city/state, and optional GSTIN.</td>
                      <td>Crediting your Growth Wallet accurately, preventing duplicate charges, and issuing GST tax invoices.</td>
                    </tr>
                    <tr>
                      <td><strong>Workspace &amp; Enquiry Activity</strong></td>
                      <td>Scheduled delivery days, lead status updates (New, Contacted, Follow-up, Converted), and support requests.</td>
                      <td>Managing daily lead pacing and letting your team track enquiries inside your private lead inbox.</td>
                    </tr>
                    <tr>
                      <td><strong>Technical &amp; Preference Data</strong></td>
                      <td>Active sign-in session cookies, light/dark theme choice, optional push notification token, and approximate country/region for currency pricing.</td>
                      <td>Keeping you signed in securely, showing accurate local currency pricing, and sending instant new-lead alerts when enabled.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p>
                <strong>Payment Card &amp; UPI Security:</strong> We do <strong>not</strong> see or store your credit
                card number, debit card number, CVV, net-banking password, or UPI PIN. All payment checkout flows are
                handled directly on Razorpay’s secure checkout screens.
              </p>
            </>
          ),
        },
        {
          id: 'how-we-use',
          title: '3. How We Use Your Information',
          content: (
            <>
              <ul>
                <li>To verify your WhatsApp mobile number and let you sign in securely without friction.</li>
                <li>To prepare, schedule, and deliver relevant buyer enquiries matching your business category and target city.</li>
                <li>To send real-time alerts (in-app and optional browser/mobile push alerts) when new leads arrive.</li>
                <li>To process Growth Wallet top-ups, day bookings, cancellations, refunds, and tax invoices accurately.</li>
                <li>To prevent spam, fake accounts, duplicate trial claims, and unauthorized access.</li>
                <li>To respond promptly to your support queries via email, phone, or WhatsApp.</li>
              </ul>
            </>
          ),
        },
        {
          id: 'cookies-sessions',
          title: '4. Cookies, Sign-In Sessions & Permissions',
          content: (
            <>
              <p>
                We use essential sign-in session cookies and browser storage so you remain logged into your workspace
                smoothly and your display preferences (such as Light or Dark mode) are remembered. Signing out ends your
                active session immediately.
              </p>
              <p>
                Optional browser permissions — such as <strong>Push Notifications</strong> for instant new-lead alerts —
                are requested only when you choose to turn them on, and you can disable them at any time through your
                browser or device settings.
              </p>
            </>
          ),
        },
        {
          id: 'sharing',
          title: '5. How & When Information Is Shared',
          content: (
            <>
              <p>
                <strong>We never sell, rent, or trade your personal or business data to third-party data brokers.</strong>{' '}
                Your information is shared only when strictly necessary with trusted partners helping run the service:
              </p>
              <ul>
                <li>
                  <strong>Payment Processing:</strong> Razorpay (to verify and complete wallet top-ups and eligible
                  refunds).
                </li>
                <li>
                  <strong>Verification &amp; Alerts:</strong> Official WhatsApp messaging services (to deliver one-time
                  login verification codes) and notification delivery services (only if you enable real-time lead
                  alerts).
                </li>
                <li>
                  <strong>Legal Compliance:</strong> Statutory or regulatory authorities when required under applicable
                  Indian law, tax compliance, or lawful court orders.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: 'security-retention',
          title: '6. Data Security & Retention',
          content: (
            <>
              <p>
                We protect your account, wallet records, and business data using encrypted connections across our
                website, strict internal staff access permissions, regular encrypted backups, and continuous
                protection against unauthorized login attempts.
              </p>
              <p>
                We retain your account and workspace records for as long as your account remains active. Financial
                receipts and GST tax invoice records are retained for the statutory period required under Indian tax and
                accounting regulations.
              </p>
            </>
          ),
        },
        {
          id: 'your-rights',
          title: '7. Your Privacy Rights (India DPDP Act)',
          content: (
            <>
              <p>As a registered user, you have the right to:</p>
              <ul>
                <li>
                  <strong>Access &amp; Review:</strong> View your profile, wallet ledger, invoices, and delivered leads
                  anytime inside your Client Workspace.
                </li>
                <li>
                  <strong>Correct &amp; Update:</strong> Edit your business name, city, category, or contact details
                  directly from your Business Profile page.
                </li>
                <li>
                  <strong>Withdraw Optional Consent:</strong> Turn off browser/mobile lead notifications or opt out of
                  promotional communications at any time.
                </li>
                <li>
                  <strong>Request Deletion:</strong> Request deletion of your account and non-statutory personal data by
                  writing to{' '}
                  <a href={`mailto:${CONTACT.email}`} className="legal-inline-link">
                    {CONTACT.email}
                  </a>{' '}
                  from your registered details. We will verify your identity and complete eligible deletion requests
                  promptly.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: 'children-grievance',
          title: '8. Children’s Privacy, Updates & Grievance Contact',
          content: (
            <>
              <p>
                Ad Mafia Marketing is strictly a business platform for users aged <strong>18 and above</strong>. We do
                not knowingly collect personal information from minors.
              </p>
              <p>
                If we make material updates to this Privacy Policy, we will update the “Last Updated” date on this page.
                For any privacy question, data request, or grievance, please contact our Privacy &amp; Grievance Support
                desk at{' '}
                <a href={`mailto:${CONTACT.email}`} className="legal-inline-link">
                  {CONTACT.email}
                </a>{' '}
                or call <strong>{CONTACT.phone}</strong>. We acknowledge requests within <strong>48 hours</strong> and
                aim to resolve them within <strong>15 working days</strong>.
              </p>
            </>
          ),
        },
      ],
    },

    'refund-policy': {
      key: 'refund-policy',
      path: '/refund-policy',
      pageTitle: 'Refund & Cancellation Policy | Ad Mafia Marketing',
      eyebrow: 'Wallet & Billing Transparency',
      title: 'Refund & Cancellation Policy',
      subtitle:
        'Clear, straightforward rules for cancelling scheduled delivery days, requesting refunds on unused Growth Wallet balances, and resolving duplicate gateway payments.',
      summary: [
        'Cancel any future booked delivery day before midnight IST and receive 100% of that day’s reserved amount back into your Growth Wallet immediately.',
        'Unused prepaid cash balance in your Growth Wallet is eligible for refund review back to your original payment method within 5–7 working days.',
        'Completed or currently running delivery days and free promotional/trial credits cannot be refunded as cash.',
        'If a day you paid for experiences zero delivery due to a platform issue, we roll over or credit that day’s full amount back to your Growth Wallet.',
      ],
      sections: [
        {
          id: 'day-cancellation',
          title: '1. Cancelling a Scheduled Delivery Day',
          content: (
            <>
              <p>
                Because Ad Mafia Marketing schedules lead delivery at least one day in advance, you stay in full control
                of upcoming days:
              </p>
              <ul>
                <li>
                  <strong>Future Booked Days (Before Midnight IST):</strong> Unbooking any upcoming date from your
                  workspace calendar before <strong>11:59 PM IST</strong> the previous day automatically credits 100%
                  of that day’s reserved budget back to your available Growth Wallet balance.
                </li>
                <li>
                  <strong>Active / Same-Day Running Delivery:</strong> Once a booked delivery day begins, campaign
                  allocation and lead routing are already underway, so that active day cannot be cancelled for a refund.
                </li>
              </ul>
            </>
          ),
        },
        {
          id: 'cash-refund-eligibility',
          title: '2. Unused Cash Wallet Refund Eligibility',
          content: (
            <>
              <div className="legal-table-wrap">
                <table className="legal-table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Refund Eligibility</th>
                      <th>Timeline</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>Unutilized Cash Wallet Balance</strong></td>
                      <td>Eligible for refund to original payment source after account &amp; ledger verification.</td>
                      <td>5–7 working days after approval</td>
                    </tr>
                    <tr>
                      <td><strong>Duplicate / Failed-But-Debited UPI or Card Payment</strong></td>
                      <td>100% automatically reconciled — either credited to wallet or refunded to source bank.</td>
                      <td>5–7 working days (bank dependent)</td>
                    </tr>
                    <tr>
                      <td><strong>Unfulfilled Paid Day (Platform Downtime)</strong></td>
                      <td>Rolled over to a future date or credited 100% back into your Growth Wallet.</td>
                      <td>Within 24–48 hours</td>
                    </tr>
                    <tr>
                      <td><strong>Completed or Active Delivery Days</strong></td>
                      <td>Non-refundable once lead delivery for that date has commenced or completed.</td>
                      <td>Not applicable</td>
                    </tr>
                    <tr>
                      <td><strong>Free Promotional / Launch Trial Credits</strong></td>
                      <td>Non-refundable and non-withdrawable as cash; usable strictly for lead delivery slots.</td>
                      <td>Not applicable</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          ),
        },
        {
          id: 'how-to-request',
          title: '3. How to Request a Refund',
          content: (
            <>
              <p>
                To request a refund of your unutilized cash Growth Wallet balance, please email{' '}
                <a href={`mailto:${CONTACT.email}`} className="legal-inline-link">
                  {CONTACT.email}
                </a>{' '}
                or reach out on <strong>{CONTACT.phone}</strong> with:
              </p>
              <ul>
                <li>Your registered WhatsApp mobile number and Business Name.</li>
                <li>Your payment receipt number or Razorpay reference ID.</li>
                <li>A brief reason for the refund request.</li>
              </ul>
              <p>
                Approved refunds are always processed back to the <strong>original payment method</strong> (UPI / Card /
                Bank Account used via Razorpay) within <strong>5–7 working days</strong>. Please note that payment
                gateway convenience fees or applicable statutory taxes already remitted may be adjusted as per law.
              </p>
            </>
          ),
        },
      ],
    },
  };
}

export default function LegalDocumentPage({
  docKey = 'terms',
  dailyRate = '₹550/Day',
  onNavigateLegal,
  onBackToHome,
}) {
  const docs = buildDocuments(dailyRate, onNavigateLegal);
  const activeDoc = docs[docKey] || docs.terms;
  const [activeSectionId, setActiveSectionId] = useState(activeDoc.sections[0]?.id || '');

  useEffect(() => {
    setActiveSectionId(activeDoc.sections[0]?.id || '');
    const prevTitle = typeof document !== 'undefined' ? document.title : '';
    if (typeof document !== 'undefined') {
      document.title = activeDoc.pageTitle;
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    return () => {
      if (typeof document !== 'undefined' && prevTitle) {
        document.title = prevTitle;
      }
    };
  }, [activeDoc.key, activeDoc.pageTitle]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return undefined;
    const ids = activeDoc.sections.map((s) => s.id);
    const elements = ids.map((id) => document.getElementById(id)).filter(Boolean);
    if (!elements.length) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible?.target?.id) {
          setActiveSectionId(visible.target.id);
        }
      },
      { rootMargin: '-96px 0px -65% 0px', threshold: 0.1 }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [activeDoc.key]);

  const handleSwitchDoc = (e, path, nextKey) => {
    e.preventDefault();
    if (onNavigateLegal) onNavigateLegal(path, nextKey);
  };

  const handleBackHome = (e) => {
    e.preventDefault();
    if (onBackToHome) onBackToHome();
  };

  const DocIcon = activeDoc.key === 'privacy' ? ShieldCheck : activeDoc.key === 'refund-policy' ? RefreshCw : FileText;

  return (
    <div className="legal-page-root">
      {/* Top Bar */}
      <header className="legal-topbar">
        <div className="legal-topbar-inner">
          <a
            href="/"
            className="legal-brand-link"
            onClick={handleBackHome}
            aria-label="Ad Mafia Marketing Home"
          >
            <img
              src="/AdMafia-Logo.png"
              alt="Ad Mafia Marketing"
              className="legal-brand-logo"
            />
          </a>

          <nav className="legal-doc-tabs" aria-label="Legal Documents">
            <a
              href="/terms"
              className={`legal-doc-tab ${activeDoc.key === 'terms' ? 'active' : ''}`}
              onClick={(e) => handleSwitchDoc(e, '/terms', 'terms')}
            >
              <FileText size={14} />
              <span>Terms &amp; Conditions</span>
            </a>
            <a
              href="/privacy"
              className={`legal-doc-tab ${activeDoc.key === 'privacy' ? 'active' : ''}`}
              onClick={(e) => handleSwitchDoc(e, '/privacy', 'privacy')}
            >
              <ShieldCheck size={14} />
              <span>Privacy Policy</span>
            </a>
            <a
              href="/refund-policy"
              className={`legal-doc-tab ${activeDoc.key === 'refund-policy' ? 'active' : ''}`}
              onClick={(e) => handleSwitchDoc(e, '/refund-policy', 'refund-policy')}
            >
              <RefreshCw size={14} />
              <span>Refund Policy</span>
            </a>
          </nav>

          <a href="/" className="legal-back-btn" onClick={handleBackHome}>
            <ArrowLeft size={15} />
            <span>Back to Website</span>
          </a>
        </div>
      </header>

      {/* Hero Header */}
      <section className="legal-hero">
        <div className="legal-hero-inner">
          <div className="legal-eyebrow">
            <DocIcon size={14} />
            <span>{activeDoc.eyebrow}</span>
          </div>
          <h1>{activeDoc.title}</h1>
          <p className="legal-hero-sub">{activeDoc.subtitle}</p>
          <div className="legal-meta-strip">
            <span className="legal-meta-item">
              <Building2 size={14} />
              <span><strong>Entity:</strong> {CONTACT.brand}</span>
            </span>
            <span className="legal-meta-item">
              <Calendar size={14} />
              <span><strong>Last Updated:</strong> {LAST_UPDATED}</span>
            </span>
            <span className="legal-meta-item">
              <Mail size={14} />
              <span><strong>Support:</strong> {CONTACT.email}</span>
            </span>
          </div>
        </div>
      </section>

      {/* Main Content + Sticky Table of Contents */}
      <main className="legal-main">
        <aside className="legal-toc" aria-label="Table of Contents">
          <h2 className="legal-toc-title">On This Page</h2>
          <ul className="legal-toc-list">
            {activeDoc.sections.map((sec) => (
              <li key={sec.id}>
                <a
                  href={`#${sec.id}`}
                  className={`legal-toc-link ${activeSectionId === sec.id ? 'active' : ''}`}
                  onClick={() => setActiveSectionId(sec.id)}
                >
                  {sec.title}
                </a>
              </li>
            ))}
          </ul>

          <div className="legal-toc-help">
            Need help understanding any clause? Reach our team at{' '}
            <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a> or{' '}
            <a href={`tel:${CONTACT.phoneRaw}`}>{CONTACT.phone}</a>.
          </div>
        </aside>

        <article className="legal-content">
          {/* Plain-Language Summary */}
          <div className="legal-summary-card">
            <div className="legal-summary-title">
              <CheckCircle2 size={17} color="#1a1550" />
              <span>Key Takeaways in Plain English</span>
            </div>
            <ul className="legal-summary-list">
              {activeDoc.summary.map((point, idx) => (
                <li key={idx}>{point}</li>
              ))}
            </ul>
          </div>

          {/* Numbered Legal Clauses */}
          {activeDoc.sections.map((sec) => (
            <section key={sec.id} id={sec.id} className="legal-section">
              <h2>{sec.title}</h2>
              {sec.content}
            </section>
          ))}

          {/* Bottom Contact & Support Card */}
          <div className="legal-contact-box">
            <div>
              <h3>Questions or Privacy Requests?</h3>
              <p>
                Contact the {CONTACT.brand} team directly — we respond to support and privacy queries within 48 hours.
              </p>
            </div>
            <div className="legal-contact-actions">
              <a href={`mailto:${CONTACT.email}`} className="legal-contact-pill primary">
                <Mail size={15} />
                <span>{CONTACT.email}</span>
              </a>
              <a href={`tel:${CONTACT.phoneRaw}`} className="legal-contact-pill">
                <Phone size={15} />
                <span>{CONTACT.phone}</span>
              </a>
            </div>
          </div>
        </article>
      </main>

      {/* Matching Legal Footer */}
      <footer className="legal-footer">
        <div className="legal-footer-inner">
          <div>&copy; {new Date().getFullYear()} {CONTACT.brand}. All rights reserved.</div>
          <div className="legal-footer-links">
            <a href="/" onClick={handleBackHome}>Home</a>
            <a
              href="/terms"
              className={activeDoc.key === 'terms' ? 'active' : ''}
              onClick={(e) => handleSwitchDoc(e, '/terms', 'terms')}
            >
              Terms &amp; Conditions
            </a>
            <a
              href="/privacy"
              className={activeDoc.key === 'privacy' ? 'active' : ''}
              onClick={(e) => handleSwitchDoc(e, '/privacy', 'privacy')}
            >
              Privacy Policy
            </a>
            <a
              href="/refund-policy"
              className={activeDoc.key === 'refund-policy' ? 'active' : ''}
              onClick={(e) => handleSwitchDoc(e, '/refund-policy', 'refund-policy')}
            >
              Refund Policy
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
