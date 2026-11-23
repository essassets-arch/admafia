import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, ArrowRight, CheckCircle2, RefreshCw } from 'lucide-react';
import crmApi from '../services/crmApi';
import './launchOffer.css';

const WA_NUMBER = '916359120081';

/**
 * Generates a privacy-safe stable browser fingerprint token (stored in localStorage)
 * used strictly to block multi-SIM promo farming from the exact same browser.
 */
export function getOrCreateDeviceFingerprint() {
  if (typeof window === 'undefined') return '';
  try {
    const KEY = 'admafia_device_fp_v1';
    let fp = localStorage.getItem(KEY);
    if (!fp) {
      const entropy = [
        navigator.userAgent || '',
        navigator.language || '',
        screen?.width || '',
        screen?.height || '',
        Intl.DateTimeFormat().resolvedOptions().timeZone || '',
        Math.random().toString(36).slice(2, 12),
        Date.now().toString(36),
      ].join('|');
      let h = 2166136261;
      for (let i = 0; i < entropy.length; i += 1) {
        h ^= entropy.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      fp = `fp_${(h >>> 0).toString(16)}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(KEY, fp);
    }
    return fp;
  } catch {
    return '';
  }
}

/**
 * Mechanical Scoreboard Rolling Digit Counter (e.g. `1` `8` `7` / 200 left).
 * Rolls vertically through 0..9 like a stadium/airport split-flap scoreboard on mount & live decrements!
 */
export function ScoreboardCounter({ value = 200, max = 200, size = 'sm', suffix = 'left', hideDenom = false }) {
  const safeMax = Math.max(1, Number(max || 200));
  const targetVal = Math.max(0, Math.min(safeMax, Number(value ?? safeMax)));
  const digitCount = Math.max(String(safeMax).length, 3);

  // Start slightly above target on first mount so the user sees the tactile scoreboard cascade settle into place!
  const [displayVal, setDisplayVal] = useState(() => Math.min(safeMax, targetVal + 3));
  const [flashing, setFlashing] = useState(false);
  const prevTargetRef = useRef(targetVal);

  useEffect(() => {
    const settleTimer = setTimeout(() => {
      setDisplayVal(targetVal);
    }, 140);
    return () => clearTimeout(settleTimer);
  }, [targetVal]);

  useEffect(() => {
    if (prevTargetRef.current !== targetVal) {
      prevTargetRef.current = targetVal;
      setFlashing(true);
      const t = setTimeout(() => setFlashing(false), 900);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [targetVal]);

  const padded = String(displayVal).padStart(digitCount, '0');
  const isHero = size === 'xl' || size === 'md';
  const sizeClass = size === 'sm' ? '' : `is-${size}`;

  return (
    <span
      className={`am-scoreboard-pill ${isHero ? 'is-hero' : ''}`}
      aria-label={`${targetVal} of ${safeMax} spots ${suffix}`}
    >
      {!isHero && <span className="am-sb-pulse" />}
      <span className="am-sb-digits">
        {padded.split('').map((ch, idx) => {
          const digit = Number.parseInt(ch, 10) || 0;
          return (
            <span
              key={idx}
              className={`am-sb-tile ${sizeClass} ${flashing ? 'is-flash' : ''}`}
            >
              <span
                className="am-sb-reel"
                style={{ transform: `translateY(-${digit * 10}%)` }}
              >
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                  <span key={n} className="am-sb-num">
                    {n}
                  </span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
      {!hideDenom && (
        <span className={`am-sb-denom ${size === 'lg' ? 'is-lg' : ''}`}>
          / {safeMax} {suffix}
        </span>
      )}
    </span>
  );
}

/**
 * Live Server-Synced Countdown Hook (`HH:MM:SS` or `DDd HH:MM:SS`).
 */
export function useOfferCountdown(expiresAtIso, serverNowIso) {
  const skewMs = useMemo(() => {
    if (!serverNowIso) return 0;
    const srv = new Date(serverNowIso).getTime();
    return Number.isFinite(srv) ? srv - Date.now() : 0;
  }, [serverNowIso]);

  const computeLeft = () => {
    if (!expiresAtIso) return 0;
    const endMs = new Date(expiresAtIso).getTime();
    if (!Number.isFinite(endMs)) return 0;
    return Math.max(0, Math.floor((endMs - (Date.now() + skewMs)) / 1000));
  };

  const [secLeft, setSecLeft] = useState(computeLeft);

  useEffect(() => {
    setSecLeft(computeLeft());
    const t = setInterval(() => {
      setSecLeft(computeLeft());
    }, 1000);
    return () => clearInterval(t);
  }, [expiresAtIso, skewMs]);

  const days = Math.floor(secLeft / 86400);
  const hours = Math.floor((secLeft % 86400) / 3600);
  const mins = Math.floor((secLeft % 3600) / 60);
  const secs = secLeft % 60;
  const pad = (n) => String(n).padStart(2, '0');

  if (days >= 1) {
    return `${pad(days)}d : ${pad(hours)}h : ${pad(mins)}m : ${pad(secs)}s`;
  }
  return `${pad(hours)} : ${pad(mins)} : ${pad(secs)}`;
}

/**
 * Option 3 Final Approved UI — Tactile Credit Pass × Native WhatsApp Modal & Mobile Bottom Sheet.
 * Passwordless 1-step WhatsApp OTP -> Atomic 200-slot claim -> Live -1 scoreboard animation -> Instant WhatsApp/Dashboard!
 */
export default function LaunchOfferModal({
  open,
  onClose,
  waUrl = '',
  source = 'whatsapp_click',
  initialPhone = '',
  initialOffer = null,
  onSuccessAuthenticated,
}) {
  const [offer, setOffer] = useState(initialOffer);
  const [step, setStep] = useState('phone'); // 'phone' | 'otp' | 'success'
  const [phone, setPhone] = useState(initialPhone || '');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [maskedPhone, setMaskedPhone] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [accountExists, setAccountExists] = useState(false);
  const [sandboxMode, setSandboxMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [claimOutcome, setClaimOutcome] = useState(null);
  const otpRefs = useRef([]);

  useEffect(() => {
    if (initialOffer) setOffer(initialOffer);
  }, [initialOffer]);

  useEffect(() => {
    if (initialPhone) {
      setPhone(String(initialPhone).replace(/\D/g, '').slice(-10));
    }
  }, [initialPhone, open]);

  // Live poll remaining slots every 15s while modal is open so scoreboard animates in real time!
  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const res = await crmApi.getLaunchOffer();
        if (active && res?.offer) setOffer(res.offer);
      } catch {
        // non-fatal
      }
    };
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [open]);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const t = setInterval(() => setResendCooldown((p) => (p > 0 ? p - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  // Reset state cleanly when closed
  useEffect(() => {
    if (!open) {
      setStep('phone');
      setOtpDigits(['', '', '', '', '', '']);
      setError('');
      setBusy(false);
      setClaimOutcome(null);
    }
  }, [open]);

  const countdownText = useOfferCountdown(offer?.expiresAt, offer?.serverNow);

  if (!open) return null;

  const creditAmt = Number(offer?.creditAmount || 300);
  const maxClaims = Number(offer?.maxClaims || 200);
  const remainingSlots = Number(offer?.remainingSlots ?? maxClaims);
  const validityDays = Number(offer?.validityDays || 7);
  const badgeText = offer?.badgeText || 'Business Trial Pass';
  const subheadline = offer?.subheadline || '1 Free Advance Lead Day';
  const cleanDigits = String(phone || '').replace(/\D/g, '').slice(-10);
  const isPhoneValid = /^[6-9]\d{9}$/.test(cleanDigits);

  const fallbackWaUrl =
    waUrl ||
    `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(
      `Hi Ad Mafia! I just unlocked my ₹${creditAmt} Business Trial Pass. Please help me schedule my first advance lead day.`
    )}`;

  const openWhatsAppDirect = () => {
    try {
      const opened = window.open(fallbackWaUrl, '_blank', 'noopener,noreferrer');
      if (!opened) window.location.href = fallbackWaUrl;
    } catch {
      window.location.href = fallbackWaUrl;
    }
  };

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    if (!isPhoneValid) {
      setError('Enter a valid 10-digit Indian WhatsApp mobile number.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await crmApi.sendWhatsAppOtp({
        phone: cleanDigits,
        countryCode: 'IN',
        purpose: 'quick_claim',
      });
      setMaskedPhone(res.maskedPhone || `+91 ${cleanDigits}`);
      setAccountExists(Boolean(res.accountExists));
      setSandboxMode(res.mode === 'sandbox');
      setResendCooldown(Number(res.resendCooldownSeconds || 60));
      setOtpDigits(['', '', '', '', '', '']);
      setStep('otp');
      setTimeout(() => otpRefs.current[0]?.focus(), 80);
    } catch (err) {
      setError(err.message || 'Could not send WhatsApp OTP. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleOtpInputChange = (idx, rawVal) => {
    const digits = String(rawVal || '').replace(/\D/g, '');
    if (!digits) {
      const next = [...otpDigits];
      next[idx] = '';
      setOtpDigits(next);
      return;
    }
    // Support pasting 6 digits directly
    if (digits.length > 1) {
      const next = ['', '', '', '', '', ''];
      digits.slice(0, 6).split('').forEach((d, i) => {
        next[i] = d;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(5, digits.length - 1);
      otpRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[idx] = digits[0];
    setOtpDigits(next);
    if (idx < 5) otpRefs.current[idx + 1]?.focus();
  };

  const handleOtpKeyDown = (idx, e) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    }
  };

  const handleVerifyAndClaim = async (e) => {
    if (e) e.preventDefault();
    const code = otpDigits.join('');
    if (code.length !== 6) {
      setError('Enter the 6-digit verification code sent to your WhatsApp.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const verifyRes = await crmApi.verifyWhatsAppOtp({
        phone: cleanDigits,
        countryCode: 'IN',
        otp: code,
        purpose: 'quick_claim',
      });

      const claimRes = await crmApi.whatsappQuickClaim({
        phone: cleanDigits,
        countryCode: 'IN',
        otpVerificationToken: verifyRes.otpVerificationToken,
        purpose: 'quick_claim',
        deviceFingerprint: getOrCreateDeviceFingerprint(),
        source,
      });

      if (claimRes?.offer) {
        setOffer(claimRes.offer);
      }
      if (claimRes?.token) {
        crmApi.saveCustomerToken(claimRes.token);
      }
      if (claimRes?.customer) {
        try {
          localStorage.setItem('growthline_active_user', JSON.stringify(claimRes.customer));
          window.dispatchEvent(new CustomEvent('growthline_customer_registered', { detail: claimRes.customer }));
          window.dispatchEvent(new CustomEvent('growthline_active_user_changed', { detail: claimRes.customer }));
        } catch {}
      }

      setClaimOutcome(claimRes);
      setStep('success');
    } catch (err) {
      setError(err.message || 'Verification failed. Please check the 6-digit OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoDashboard = () => {
    const cust = claimOutcome?.customer;
    onClose?.();
    if (onSuccessAuthenticated && cust) {
      onSuccessAuthenticated(cust);
    } else {
      window.location.href = '/app/lead#app/dashboard';
    }
  };

  const remainingPct = Math.max(4, Math.min(100, Math.round((remainingSlots / Math.max(1, maxClaims)) * 100)));

  return (
    <div
      className="am-offer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Ad Mafia First 200 Free Credit Pass"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="am-modal-beam-wrap">
        <div className="am-beam-frame">
          <div className="am-pass-modal">
            <div className="am-sheet-handle" />

            {/* Official Verified WhatsApp Header */}
            <div className="am-pm-bar">
              <div className="am-pm-id">
                <div className="am-pm-avatar">
                  <img src="/AdMafia-Logo.png" alt="Ad Mafia" />
                </div>
                <div>
                  <div className="am-pm-name">
                    <span>Ad Mafia</span>
                    <span className="am-pm-verified" title="Official Verified Business">✓</span>
                  </div>
                  <div className="am-pm-sub">First {maxClaims} Free Credit Drop</div>
                </div>
              </div>
              <button type="button" className="am-pm-close" onClick={onClose} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            {/* Highlighted 200 Mechanical Scoreboard + ₹300 Vault Box */}
            <div className="am-modal-vault-box">
              <div className="am-modal-vault-top">
                <div>
                  <div className="am-modal-amount">₹{creditAmt} FREE</div>
                  <div className="am-modal-amount-sub">{subheadline} · Valid {validityDays}d</div>
                </div>
                <div className="am-modal-clock">
                  <div className="am-modal-clock-lbl">Ends In</div>
                  <div className="am-modal-clock-val">{countdownText}</div>
                </div>
              </div>

              <div className="am-modal-board-row">
                <ScoreboardCounter value={remainingSlots} max={maxClaims} size="md" hideDenom />
                <div className="am-modal-board-copy">
                  <strong>OF {maxClaims} LEFT</strong>
                  <span>Live server counter</span>
                </div>
              </div>

              <div className="am-vault-meter-track">
                <div className="am-vault-meter-fill" style={{ width: `${remainingPct}%` }} />
              </div>
            </div>

            {error && <div className="am-pm-error">{error}</div>}

            {/* STEP 1: Enter WhatsApp Number (Minimal, Passwordless!) */}
            {step === 'phone' && (
              <form onSubmit={handleSendOtp} noValidate>
                <p className="am-pm-prompt">
                  Verify on WhatsApp to claim <strong>₹{creditAmt}</strong> — no password needed.
                </p>

                <div className="am-vault-input-wrap">
                  <span className="am-vault-cc">+91</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    autoFocus
                    maxLength={10}
                    placeholder="10-digit WhatsApp number"
                    value={phone}
                    onChange={(e) => {
                      setError('');
                      setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                    }}
                    className="am-vault-input"
                  />
                </div>

                <button type="submit" className="am-pm-btn" disabled={busy || !isPhoneValid}>
                  <span>{busy ? 'Sending OTP...' : `Unlock ₹${creditAmt} Free →`}</span>
                </button>

                <button
                  type="button"
                  className="am-pm-skip-btn"
                  onClick={() => {
                    onClose?.();
                    openWhatsAppDirect();
                  }}
                >
                  Skip &amp; chat on WhatsApp →
                </button>
              </form>
            )}

            {/* STEP 2: 6-Digit WhatsApp OTP */}
            {step === 'otp' && (
              <form onSubmit={handleVerifyAndClaim} noValidate>
                <p className="am-pm-prompt">
                  Enter the 6-digit code sent to <strong>{maskedPhone}</strong>
                </p>
                {sandboxMode && (
                  <div style={{ fontSize: 11.5, color: '#bae6fd', background: 'rgba(14,165,233,0.16)', border: '1px solid rgba(56,189,248,0.35)', padding: '6px 10px', borderRadius: 9, marginBottom: 8, fontWeight: 600 }}>
                    Local Sandbox OTP: <strong>123456</strong>
                  </div>
                )}

                <div className="am-otp-grid">
                  {otpDigits.map((d, idx) => (
                    <input
                      key={idx}
                      ref={(el) => { otpRefs.current[idx] = el; }}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={d}
                      onChange={(e) => handleOtpInputChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      className="am-otp-box"
                      aria-label={`OTP digit ${idx + 1}`}
                    />
                  ))}
                </div>

                <button type="submit" className="am-pm-btn" disabled={busy || otpDigits.join('').length !== 6}>
                  <span>{busy ? 'Verifying...' : accountExists ? 'Verify & Sign In →' : `Verify & Claim ₹${creditAmt}`}</span>
                </button>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#94a3b8' }}>
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', color: '#cbd5e1', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                    onClick={() => { setStep('phone'); setError(''); }}
                  >
                    ← Change number
                  </button>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || busy}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: resendCooldown > 0 ? '#64748b' : '#4ade80',
                      fontWeight: 700,
                      cursor: resendCooldown > 0 ? 'default' : 'pointer',
                      padding: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                    onClick={handleSendOtp}
                  >
                    <RefreshCw size={12} />
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )}

            {/* STEP 3: Unlocked Celebration + Live -1 Scoreboard Drop */}
            {step === 'success' && (
              <div>
                <div className="am-pm-success-badge">
                  <CheckCircle2 size={13} />
                  {claimOutcome?.promo?.claimed
                    ? `Spot #${claimOutcome.promo.slotNumber} / ${maxClaims} Claimed`
                    : 'WhatsApp Verified'}
                </div>

                <div className="am-pm-success-title">
                  {claimOutcome?.promo?.claimed
                    ? `₹${claimOutcome.promo.creditAmount} Unlocked!`
                    : claimOutcome?.isNewUser
                      ? 'Workspace Active'
                      : 'Welcome Back!'}
                </div>

                <p className="am-pm-success-sub">
                  {claimOutcome?.promo?.claimed
                    ? `Complete your profile to book Tomorrow's advance lead day with your free ₹${claimOutcome.promo.creditAmount} credit.`
                    : 'Signed in securely with WhatsApp OTP — no password needed.'}
                </p>

                <button type="button" className="am-pm-btn" onClick={handleGoDashboard}>
                  <span>Open Dashboard</span>
                  <ArrowRight size={16} />
                </button>

                <button
                  type="button"
                  className="am-pm-btn am-pm-btn-outline"
                  style={{ marginTop: 0, marginBottom: 2 }}
                  onClick={() => {
                    openWhatsAppDirect();
                    handleGoDashboard();
                  }}
                >
                  <span>Continue to WhatsApp Chat</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
