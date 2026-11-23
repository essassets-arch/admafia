import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import countryService, { formatDailyRate } from '../services/countryService';
import crmApi from '../services/crmApi';
import { isVisitorAuthenticated, gateOrOpenWhatsApp } from '../utils/whatsappGate';
import LaunchOfferModal from './LaunchOfferModal';

const WA_NUMBER = '916359120081'; // +91 6359 120 081

export default function WhatsAppWidget({ onOfferAuthenticated }) {
  const [mounted, setMounted] = useState(false);
  const [country, setCountry] = useState(countryService.getCurrentCountry);
  const [showTooltip, setShowTooltip] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [isAuth, setIsAuth] = useState(false);
  const [offer, setOffer] = useState(null);
  const [modalState, setModalState] = useState({
    open: false,
    source: 'whatsapp_click',
    initialPhone: '',
  });

  useEffect(() => {
    setMounted(true);
    setIsAuth(isVisitorAuthenticated());

    const syncAuth = () => setIsAuth(isVisitorAuthenticated());
    window.addEventListener('growthline_customer_registered', syncAuth);
    window.addEventListener('growthline_active_user_changed', syncAuth);
    window.addEventListener('admafia_admin_session_changed', syncAuth);
    window.addEventListener('storage', syncAuth);

    const handleOpenOfferEvent = (ev) => {
      const detail = ev?.detail || {};
      if (detail.initialOffer) setOffer(detail.initialOffer);
      setHasInteracted(true);
      setShowTooltip(false);
      setModalState({
        open: true,
        source: detail.source || 'homepage',
        initialPhone: detail.initialPhone || '',
      });
    };
    window.addEventListener('admafia:open-launch-offer', handleOpenOfferEvent);

    const unsubscribe = countryService.subscribe((c) => {
      if (c) setCountry(c);
    });

    return () => {
      unsubscribe();
      window.removeEventListener('growthline_customer_registered', syncAuth);
      window.removeEventListener('growthline_active_user_changed', syncAuth);
      window.removeEventListener('admafia_admin_session_changed', syncAuth);
      window.removeEventListener('storage', syncAuth);
      window.removeEventListener('admafia:open-launch-offer', handleOpenOfferEvent);
    };
  }, []);

  // Load live Launch Offer status (Admin-managed ON/OFF, Cap out of 200, ₹300 credit)
  useEffect(() => {
    if (!mounted || isAuth) return undefined;
    let active = true;
    const loadOffer = async () => {
      try {
        const res = await crmApi.getLaunchOffer();
        if (active && res?.offer) setOffer(res.offer);
      } catch {
        // non-fatal
      }
    };
    loadOffer();
    const t = setInterval(loadOffer, 30000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [mounted, isAuth]);

  // Delay teaser bubble (12s) so hero CTA commands first-click attention
  useEffect(() => {
    if (!mounted) return;
    const timer = setTimeout(() => {
      if (!hasInteracted) {
        setShowTooltip(true);
      }
    }, 12000);
    return () => clearTimeout(timer);
  }, [mounted, hasInteracted]);

  if (!mounted || !country) return null;

  const isIndia = String(country?.country_code || 'IN').toUpperCase() === 'IN';
  const showLaunchOfferOnClick = Boolean(
    !isAuth && isIndia && offer?.active && offer?.showOnWhatsappClick
  );

  const dailyRate = formatDailyRate(country);
  const dynamicMsg = `Hi Ad Mafia Marketing! I'm interested in receiving verified business leads from ${dailyRate} in ${country?.country_name || 'my area'}. Please guide me.`;
  const waUrl = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(dynamicMsg)}`;
  const linkHref = isAuth ? waUrl : '/register';

  const handleWhatsAppClick = (e) => {
    setHasInteracted(true);
    setShowTooltip(false);
    if (showLaunchOfferOnClick) {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      setModalState({
        open: true,
        source: 'whatsapp_click',
        initialPhone: '',
      });
      return;
    }
    gateOrOpenWhatsApp(waUrl, e);
  };

  return (
    <>
      {!modalState.open && (
        <div className="wa-widget-container">
          {/* 1. Interactive Teaser Bubble */}
          {showTooltip && (
            <a
              href={linkHref}
              target={isAuth ? '_blank' : undefined}
              rel={isAuth ? 'noopener noreferrer' : undefined}
              onClick={handleWhatsAppClick}
              className="wa-teaser-bubble"
              style={{ textDecoration: 'none', color: 'inherit' }}
            >
              <button
                type="button"
                className="wa-teaser-close"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setShowTooltip(false);
                  setHasInteracted(true);
                }}
                aria-label="Close message preview"
              >
                <X size={13} />
              </button>
              <div className="wa-teaser-content">
                <div className="wa-teaser-header">
                  <span className="wa-online-dot" />
                  <strong>Ad Mafia Growth Support</strong>
                  <VerifiedBadge size={14} />
                </div>
                <p className="wa-teaser-text">
                  {showLaunchOfferOnClick ? (
                    <>
                      Claim <strong>₹{offer.creditAmount} free trial credit</strong> ({offer.remainingSlots}/{offer.maxClaims} left) &amp; chat on WhatsApp!
                    </>
                  ) : (
                    <>
                      Receive verified buyer leads with phone numbers from <strong>{dailyRate}</strong>. Chat with us on WhatsApp!
                    </>
                  )}
                </p>
              </div>
            </a>
          )}

          {/* 2. Floating Bottom-Right WhatsApp Action Button */}
          <a
            href={linkHref}
            target={isAuth ? '_blank' : undefined}
            rel={isAuth ? 'noopener noreferrer' : undefined}
            onClick={handleWhatsAppClick}
            className="wa-floating-btn"
            aria-label="Chat with Ad Mafia Marketing on WhatsApp"
            title={
              isAuth
                ? 'Chat on WhatsApp (+91 6359 120 081)'
                : showLaunchOfferOnClick
                  ? `Claim ₹${offer.creditAmount} Free Pass (${offer.remainingSlots}/${offer.maxClaims} left) & Chat on WhatsApp`
                  : 'Register to chat with Ad Mafia Growth Support on WhatsApp'
            }
          >
            <span className="wa-btn-pulse-ring" />
            {showLaunchOfferOnClick ? (
              <span className="wa-offer-chip">₹{offer.creditAmount} FREE</span>
            ) : (
              <span className="wa-badge-dot">1</span>
            )}
            <WhatsAppIcon size={32} />
          </a>
        </div>
      )}

      {/* Option 3 Final Approved UI — Tactile Credit Pass × Native WhatsApp Modal & Mobile Sheet */}
      <LaunchOfferModal
        open={modalState.open}
        onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
        waUrl={waUrl}
        source={modalState.source}
        initialPhone={modalState.initialPhone}
        initialOffer={offer}
        onSuccessAuthenticated={(cust) => {
          setIsAuth(true);
          if (onOfferAuthenticated) {
            onOfferAuthenticated(cust);
          } else {
            window.location.href = '/app/lead#app/dashboard';
          }
        }}
      />
    </>
  );
}

// Official WhatsApp Verified Support Badge SVG
function VerifiedBadge({ size = 15 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      style={{ display: 'inline-block', flexShrink: 0 }}
      aria-label="Verified Support Badge"
    >
      <path
        fill="#25D366"
        d="m10.06 2.4.92-.93a2 2 0 0 1 2.83 0l.92.93 1.28-.27a2 2 0 0 1 2.3 1.33l.47 1.22 1.3.16a2 2 0 0 1 1.7 1.7l.17 1.3 1.22.47a2 2 0 0 1 1.33 2.3l-.27 1.28.93.92a2 2 0 0 1 0 2.83l-.93.92.27 1.28a2 2 0 0 1-1.33 2.3l-1.22.47-.16 1.3a2 2 0 0 1-1.7 1.7l-1.3.17-.47 1.22a2 2 0 0 1-2.3 1.33l-1.28-.27-.92.93a2 2 0 0 1-2.83 0l-.92-.93-1.28.27a2 2 0 0 1-2.3-1.33l-.47-1.22-1.3-.16a2 2 0 0 1-1.7-1.7l-.17-1.3-1.22-.47a2 2 0 0 1-1.33-2.3l.27-1.28-.93-.92a2 2 0 0 1 0-2.83l.93-.92-.27-1.28a2 2 0 0 1 1.33-2.3l1.22-.47.16-1.3a2 2 0 0 1 1.7-1.7l1.3-.17.47-1.22a2 2 0 0 1 2.3-1.33l1.28.27z"
      />
      <path
        fill="#ffffff"
        d="m9.5 12.5-2-2a1 1 0 0 0-1.4 1.4l2.7 2.7c.4.4 1 .4 1.4 0l6.7-6.7a1 1 0 1 0-1.4-1.4l-6 6z"
      />
    </svg>
  );
}

// Crisp official WhatsApp SVG icon
function WhatsAppIcon({ size = 28 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="#ffffff"
      aria-label="WhatsApp"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2z" />
    </svg>
  );
}
