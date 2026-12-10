import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, PauseCircle, PlayCircle, ShieldAlert, Save, Clock, CheckCircle2 } from 'lucide-react';
import superadminApi from '../services/superadminApi';
import { ScoreboardCounter, useOfferCountdown } from '../components/LaunchOfferModal';

export default function SuperAdminLaunchOfferDesk() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    status: 'active',
    maxClaims: 200,
    creditAmount: 550,
    validityDays: 7,
    headline: '₹550',
    subheadline: '1 Free Advance Lead Day',
    badgeText: 'Business Trial Pass',
    showOnHomepage: true,
    showOnWhatsappClick: true,
    requireProfileBeforeSpend: true,
    maxClaimsPerIp24h: 2,
    expiresAtLocal: '',
  });

  const toLocalDateTimeInput = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await superadminApi.getLaunchOffer();
      setData(res);
      const c = res?.campaign;
      if (c) {
        setForm({
          status: c.status === 'paused' ? 'paused' : 'active',
          maxClaims: Number(c.maxClaims || 200),
          creditAmount: Number(c.creditAmount || 550),
          validityDays: Number(c.validityDays || 7),
          headline: c.headline || `₹${c.creditAmount || 550}`,
          subheadline: c.subheadline || '1 Free Advance Lead Day',
          badgeText: c.badgeText || 'Business Trial Pass',
          showOnHomepage: Boolean(c.showOnHomepage),
          showOnWhatsappClick: Boolean(c.showOnWhatsappClick),
          requireProfileBeforeSpend: Boolean(c.requireProfileBeforeSpend ?? true),
          maxClaimsPerIp24h: Number(c.maxClaimsPerIp24h || 2),
          expiresAtLocal: toLocalDateTimeInput(c.expiresAt),
        });
      }
    } catch (err) {
      setError(err.message || 'Failed to load Launch Offer configuration.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const campaign = data?.campaign;
  const metrics = data?.metrics || {};
  const claims = Array.isArray(data?.claims) ? data.claims : [];
  const countdownText = useOfferCountdown(campaign?.expiresAt, campaign?.serverNow);

  const handleSave = async (overrides = {}) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        status: overrides.status ?? form.status,
        maxClaims: Number(overrides.maxClaims ?? form.maxClaims),
        creditAmount: Number(overrides.creditAmount ?? form.creditAmount),
        validityDays: Number(overrides.validityDays ?? form.validityDays),
        headline: overrides.headline ?? form.headline,
        subheadline: overrides.subheadline ?? form.subheadline,
        badgeText: overrides.badgeText ?? form.badgeText,
        showOnHomepage: overrides.showOnHomepage ?? form.showOnHomepage,
        showOnWhatsappClick: overrides.showOnWhatsappClick ?? form.showOnWhatsappClick,
        requireProfileBeforeSpend: overrides.requireProfileBeforeSpend ?? form.requireProfileBeforeSpend,
        maxClaimsPerIp24h: Number(overrides.maxClaimsPerIp24h ?? form.maxClaimsPerIp24h),
        ...(overrides.extendHours ? { extendHours: overrides.extendHours } : {}),
        ...(overrides.resetHoursFromNow ? { resetHoursFromNow: overrides.resetHoursFromNow } : {}),
        ...(!overrides.extendHours && !overrides.resetHoursFromNow && form.expiresAtLocal
          ? { expiresAt: new Date(form.expiresAtLocal).toISOString() }
          : {}),
      };
      const res = await superadminApi.updateLaunchOffer(payload);
      setData(res);
      if (res?.campaign) {
        setForm((prev) => ({
          ...prev,
          status: res.campaign.status === 'paused' ? 'paused' : 'active',
          maxClaims: Number(res.campaign.maxClaims || prev.maxClaims),
          creditAmount: Number(res.campaign.creditAmount || prev.creditAmount),
          expiresAtLocal: toLocalDateTimeInput(res.campaign.expiresAt),
        }));
      }
      setNotice('Launch Offer configuration saved live and logged in audit trail.');
    } catch (err) {
      setError(err.message || 'Could not update Launch Offer.');
    } finally {
      setSaving(false);
    }
  };

  const isLive = campaign?.active;
  const isPaused = campaign?.status === 'paused';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header Control Bar */}
      <div
        className="sa-card"
        style={{
          padding: '20px 22px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
            <h2 style={{ margin: 0, fontSize: '1.18rem', fontWeight: 800 }}>
              Launch Offer Control — Business Trial Pass (LAUNCH200)
            </h2>
            <span
              style={{
                padding: '3px 10px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 800,
                background: isLive ? 'rgba(34,197,94,0.16)' : 'rgba(239,68,68,0.16)',
                color: isLive ? '#16a34a' : '#dc2626',
                border: `1px solid ${isLive ? 'rgba(34,197,94,0.4)' : 'rgba(239,68,68,0.4)'}`,
              }}
            >
              {isLive ? '● LIVE ON WEBSITE & WHATSAPP' : isPaused ? '⏸ PAUSED BY ADMIN' : String(campaign?.status || 'INACTIVE').toUpperCase()}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', fontSize: 13, color: 'var(--adm-text-muted, #64748b)' }}>
            <ScoreboardCounter value={metrics.remainingSlots ?? 200} max={metrics.maxClaims ?? 200} size="sm" suffix="left" />
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: 'monospace', fontWeight: 700 }}>
              <Clock size={14} /> Timer: {countdownText}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="sa-btn"
            onClick={loadData}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave({ status: isPaused ? 'active' : 'paused' })}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              padding: '9px 16px',
              borderRadius: 10,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 800,
              fontSize: 13,
              background: isPaused ? '#16a34a' : '#dc2626',
              color: '#ffffff',
            }}
          >
            {isPaused ? <PlayCircle size={16} /> : <PauseCircle size={16} />}
            <span>{isPaused ? 'Resume Offer Now' : 'Pause Offer Immediately'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '10px 14px', borderRadius: 10, fontWeight: 600, fontSize: 13 }}>
          {error}
        </div>
      )}
      {notice && (
        <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', padding: '10px 14px', borderRadius: 10, fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', gap: 7 }}>
          <CheckCircle2 size={15} /> {notice}
        </div>
      )}

      {/* 5 Live ROI & Fraud Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
        <div className="sa-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--adm-text-muted, #64748b)', textTransform: 'uppercase' }}>Live Remaining Cap</div>
          <div style={{ fontSize: 26, fontWeight: 900, marginTop: 6 }}>
            {metrics.remainingSlots ?? 200} <span style={{ fontSize: 14, opacity: 0.65 }}>/ {metrics.maxClaims ?? 200}</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--adm-text-muted, #64748b)', marginTop: 4 }}>
            {metrics.claimedCount ?? 0} claimed · {metrics.profileCompletedCount ?? 0} profiles complete
          </div>
        </div>

        <div className="sa-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--adm-text-muted, #64748b)', textTransform: 'uppercase' }}>Promo Credit Issued</div>
          <div style={{ fontSize: 26, fontWeight: 900, marginTop: 6, color: '#f59e0b' }}>
            ₹{Number(metrics.totalPromoIssued || 0).toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: 12, color: 'var(--adm-text-muted, #64748b)', marginTop: 4 }}>
            Used: ₹{Number(metrics.totalPromoUsed || 0).toLocaleString('en-IN')} (Est. 50% Ad Cost: ₹{Number(metrics.estAdSpend50Pct || 0).toLocaleString('en-IN')})
          </div>
        </div>

        <div className="sa-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--adm-text-muted, #64748b)', textTransform: 'uppercase' }}>Converted to Paid Cash</div>
          <div style={{ fontSize: 26, fontWeight: 900, marginTop: 6, color: '#16a34a' }}>
            {metrics.convertedToPaidCount ?? 0} <span style={{ fontSize: 14 }}>({metrics.paidConversionRatePct ?? 0}%)</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--adm-text-muted, #64748b)', marginTop: 4 }}>
            Claimants who topped up via Razorpay/Cash
          </div>
        </div>

        <div className="sa-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--adm-text-muted, #64748b)', textTransform: 'uppercase' }}>Paid Cash Revenue</div>
          <div style={{ fontSize: 26, fontWeight: 900, marginTop: 6, color: '#3b82f6' }}>
            ₹{Number(metrics.totalPaidCashRevenue || 0).toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: 12, color: 'var(--adm-text-muted, #64748b)', marginTop: 4 }}>
            {metrics.roiMultiple ? `${metrics.roiMultiple}× return on used promo spend` : 'Tracking live top-up ROI'}
          </div>
        </div>

        <div className="sa-card" style={{ padding: 16, borderColor: 'rgba(239,68,68,0.35)' }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: '#ef4444', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 5 }}>
            <ShieldAlert size={13} /> Fraud / Abuse Blocked
          </div>
          <div style={{ fontSize: 26, fontWeight: 900, marginTop: 6, color: '#ef4444' }}>
            {metrics.abusesBlockedCount ?? 0}
          </div>
          <div style={{ fontSize: 12, color: 'var(--adm-text-muted, #64748b)', marginTop: 4 }}>
            Dup phone / device / IP velocity blocks
          </div>
        </div>
      </div>

      {/* Live Editable Settings Form */}
      <div className="sa-card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>Live Campaign Settings (Changes Apply Instantly)</h3>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--adm-text-muted, #64748b)' }}>
              Adjust user cap, free credit ₹, countdown deadline, visibility &amp; anti-abuse locks without touching code.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="sa-btn" disabled={saving} onClick={() => handleSave({ extendHours: 24 })}>+24h Timer</button>
            <button type="button" className="sa-btn" disabled={saving} onClick={() => handleSave({ extendHours: 72 })}>+72h Timer</button>
            <button type="button" className="sa-btn" disabled={saving} onClick={() => handleSave({ resetHoursFromNow: 72 })}>Reset to 72h</button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, fontWeight: 700 }}>
            <span>Max User Cap (Default: 200)</span>
            <input
              type="number"
              min={1}
              max={100000}
              value={form.maxClaims}
              onChange={(e) => setForm({ ...form, maxClaims: e.target.value })}
              className="sa-input"
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, fontWeight: 700 }}>
            <span>Free Credit Amount (₹)</span>
            <input
              type="number"
              min={50}
              max={50000}
              value={form.creditAmount}
              onChange={(e) => setForm({ ...form, creditAmount: e.target.value })}
              className="sa-input"
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, fontWeight: 700 }}>
            <span>Promo Validity (Days)</span>
            <input
              type="number"
              min={1}
              max={90}
              value={form.validityDays}
              onChange={(e) => setForm({ ...form, validityDays: e.target.value })}
              className="sa-input"
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, fontWeight: 700 }}>
            <span>Max Claims / IP (24h Anti-Farm)</span>
            <input
              type="number"
              min={1}
              max={50}
              value={form.maxClaimsPerIp24h}
              onChange={(e) => setForm({ ...form, maxClaimsPerIp24h: e.target.value })}
              className="sa-input"
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, fontWeight: 700 }}>
            <span>Offer Countdown Ends At</span>
            <input
              type="datetime-local"
              value={form.expiresAtLocal}
              onChange={(e) => setForm({ ...form, expiresAtLocal: e.target.value })}
              className="sa-input"
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, fontWeight: 700 }}>
            <span>Pass Badge Label</span>
            <input
              type="text"
              value={form.badgeText}
              onChange={(e) => setForm({ ...form, badgeText: e.target.value })}
              className="sa-input"
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, fontWeight: 700 }}>
            <span>Pass Subheadline</span>
            <input
              type="text"
              value={form.subheadline}
              onChange={(e) => setForm({ ...form, subheadline: e.target.value })}
              className="sa-input"
            />
          </label>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--adm-border, #e2e8f0)' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.showOnWhatsappClick}
              onChange={(e) => setForm({ ...form, showOnWhatsappClick: e.target.checked })}
            />
            <span>Open Offer on WhatsApp Click</span>
          </label>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.showOnHomepage}
              onChange={(e) => setForm({ ...form, showOnHomepage: e.target.checked })}
            />
            <span>Show Trial Pass on Home Page</span>
          </label>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.requireProfileBeforeSpend}
              onChange={(e) => setForm({ ...form, requireProfileBeforeSpend: e.target.checked })}
            />
            <span>Require 100% Business Profile Before Spending Promo Credit</span>
          </label>
        </div>

        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              padding: '10px 20px',
              borderRadius: 10,
              border: 'none',
              background: '#4f46e5',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: 13.5,
              cursor: 'pointer',
            }}
          >
            <Save size={15} />
            <span>{saving ? 'Saving Changes...' : 'Save Live Launch Offer Settings'}</span>
          </button>
        </div>
      </div>

      {/* Live Claimants & Paid Conversion Table */}
      <div className="sa-card" style={{ padding: 20 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '1rem', fontWeight: 800 }}>
          Live Claimants &amp; Paid Top-Up Conversion ({claims.length})
        </h3>
        {claims.length === 0 ? (
          <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--adm-text-muted, #64748b)', fontSize: 13 }}>
            No claims yet in Batch #1. As soon as businesses claim their ₹{form.creditAmount} Trial Pass via WhatsApp or the Home Page, they appear here in real time.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--adm-border, #e2e8f0)', color: 'var(--adm-text-muted, #64748b)' }}>
                  <th style={{ padding: '8px 10px' }}>Slot</th>
                  <th style={{ padding: '8px 10px' }}>Business / Phone</th>
                  <th style={{ padding: '8px 10px' }}>Source</th>
                  <th style={{ padding: '8px 10px' }}>Profile</th>
                  <th style={{ padding: '8px 10px' }}>Promo Used / Left</th>
                  <th style={{ padding: '8px 10px' }}>Cash Top-Up</th>
                  <th style={{ padding: '8px 10px' }}>Claimed At</th>
                </tr>
              </thead>
              <tbody>
                {claims.map((cl) => (
                  <tr key={cl.id} style={{ borderBottom: '1px solid var(--adm-border, #e2e8f0)' }}>
                    <td style={{ padding: '9px 10px', fontWeight: 800 }}>#{cl.slotNumber}</td>
                    <td style={{ padding: '9px 10px' }}>
                      <div style={{ fontWeight: 700 }}>{cl.companyName} {cl.marketingCode ? `(${cl.marketingCode})` : ''}</div>
                      <div style={{ fontSize: 11.5, opacity: 0.7 }}>{cl.phone} {cl.city ? `• ${cl.city}` : ''}</div>
                    </td>
                    <td style={{ padding: '9px 10px', textTransform: 'capitalize' }}>{String(cl.source || '').replace(/_/g, ' ')}</td>
                    <td style={{ padding: '9px 10px' }}>
                      <span style={{ fontWeight: 700, color: cl.profileStatus === 'complete' ? '#16a34a' : '#d97706' }}>
                        {cl.profileStatus === 'complete' ? '100% Complete' : 'Incomplete'}
                      </span>
                    </td>
                    <td style={{ padding: '9px 10px' }}>
                      ₹{cl.promoUsed} used / <strong>₹{cl.promoRemaining} left</strong>
                    </td>
                    <td style={{ padding: '9px 10px' }}>
                      {cl.convertedToPaid ? (
                        <span style={{ color: '#16a34a', fontWeight: 800 }}>₹{cl.totalPaidCash.toLocaleString('en-IN')} Paid ✓</span>
                      ) : (
                        <span style={{ opacity: 0.6 }}>₹0 (Trial)</span>
                      )}
                    </td>
                    <td style={{ padding: '9px 10px', opacity: 0.75 }}>
                      {cl.claimedAt ? new Date(cl.claimedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
