import React, { useState, useEffect } from 'react';
import crmApi from '../services/crmApi';
import { ScoreboardCounter, useOfferCountdown } from './LaunchOfferModal';
import './launchOffer.css';

/**
 * Founder 200 Vault Ticket — Flagship Home Page Spotlight
 * Features a continuously orbiting luminous border beam, giant 3D split-flap
 * mechanical scoreboard highlighting the 200-spot drop, live vault bar, and ultra-minimal 1-field claim.
 */
export default function HomepageLaunchOfferStrip({ isAuthenticated, onOpenOfferModal }) {
  const [offer, setOffer] = useState(null);
  const [quickPhone, setQuickPhone] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await crmApi.getLaunchOffer();
        if (active && res?.offer) setOffer(res.offer);
      } catch {
        // non-fatal
      }
    };
    load();
    const timer = setInterval(load, 25000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const countdown = useOfferCountdown(offer?.expiresAt, offer?.serverNow);

  if (isAuthenticated || !offer || !offer.active || !offer.showOnHomepage) {
    return null;
  }

  const creditAmt = Number(offer.creditAmount || 550);
  const maxClaims = Number(offer.maxClaims || 200);
  const remainingSlots = Number(offer.remainingSlots ?? maxClaims);
  const claimedCount = Math.max(0, maxClaims - remainingSlots);
  const remainingPct = Math.max(4, Math.min(100, Math.round((remainingSlots / Math.max(1, maxClaims)) * 100)));
  const validityDays = Number(offer.validityDays || 7);

  const handleSubmit = (e) => {
    e.preventDefault();
    onOpenOfferModal?.({
      source: 'homepage',
      initialPhone: quickPhone.replace(/\D/g, '').slice(-10),
      initialOffer: offer,
    });
  };

  return (
    <section className="am-home-offer-section" aria-label="First 200 Businesses Free Credit Pass">
      <div className="wrap">
        <div className="am-vault-glow-wrap">
          <div className="am-beam-frame">
            <div className="am-vault-ticket">
              {/* LEFT HERO STAGE: GIANT 200 MECHANICAL SCOREBOARD */}
              <div className="am-vault-left">
                <div className="am-vault-topline">
                  <span className="am-live-drop-chip">
                    <span className="am-sb-pulse" />
                    <span>First {maxClaims} Only · Live Drop</span>
                  </span>
                  <span className="am-timer-inline">
                    <span>Ends</span>
                    <strong>{countdown}</strong>
                  </span>
                </div>

                <div className="am-vault-hero-board">
                  <ScoreboardCounter value={remainingSlots} max={maxClaims} size="xl" hideDenom />
                  <div className="am-vault-board-meta">
                    <span className="am-vault-of-200">OF {maxClaims} SPOTS</span>
                    <span className="am-vault-spots-label">Remaining Right Now</span>
                    <span className="am-vault-sub-caption">
                      Auto-locks when counter hits 000
                    </span>
                  </div>
                </div>

                <div className="am-vault-meter-wrap">
                  <div className="am-vault-meter-track">
                    <div className="am-vault-meter-fill" style={{ width: `${remainingPct}%` }} />
                  </div>
                  <div className="am-vault-meter-labels">
                    <span>{claimedCount} claimed</span>
                    <strong>{remainingSlots} / {maxClaims} open</strong>
                  </div>
                </div>
              </div>

              {/* RIGHT TICKET STUB: ULTRA-MINIMAL ₹300 CLAIM */}
              <div className="am-vault-right">
                <div className="am-vault-price-row">
                  <span className="am-vault-price">₹{creditAmt}</span>
                  <span className="am-vault-free-tag">FREE · {offer.subheadline || '1 Lead Day'}</span>
                </div>

                <p className="am-vault-tagline">
                  Test real buyer numbers free. No password.
                </p>

                <form onSubmit={handleSubmit} className="am-vault-form">
                  <div className="am-vault-input-wrap">
                    <span className="am-vault-cc">+91</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="WhatsApp number"
                      value={quickPhone}
                      onChange={(e) => setQuickPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      className="am-vault-input"
                    />
                  </div>
                  <button type="submit" className="am-vault-cta">
                    <span>Claim ₹{creditAmt} →</span>
                  </button>
                </form>

                <div className="am-vault-micro">
                  WhatsApp OTP · Valid {validityDays} days · 1 per business
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
