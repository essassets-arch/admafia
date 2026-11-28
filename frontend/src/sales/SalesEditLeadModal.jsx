import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Edit3,
  Phone,
  Building2,
  CheckCircle2,
  AlertTriangle,
  Search,
} from 'lucide-react';
import Swal from 'sweetalert2';
import crmApi from '../services/crmApi';

function extract10Digits(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits.slice(-10);
}

export default function SalesEditLeadModal({
  isOpen,
  lead,
  customers = [],
  onClose,
  onSaved,
}) {
  const [phone, setPhone] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const phoneInputRef = useRef(null);
  const lastLeadIdRef = useRef('');

  useEffect(() => {
    if (!isOpen || !lead) {
      lastLeadIdRef.current = '';
      return;
    }
    if (lastLeadIdRef.current === String(lead.id)) return;
    lastLeadIdRef.current = String(lead.id);

    const cleanDigits = extract10Digits(lead.phone || lead.displayPhone || lead.name);
    setPhone(cleanDigits);
    setCustomerId(String(lead.customerId || lead.customer_id || '').trim());
    setCustomerSearch('');
    setError('');
    setSaving(false);

    const timer = setTimeout(() => {
      if (phoneInputRef.current) phoneInputRef.current.focus();
    }, 60);
    return () => clearTimeout(timer);
  }, [isOpen, lead]);

  const filteredCustomers = useMemo(() => {
    const list = Array.isArray(customers) ? customers : [];
    const q = customerSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) => {
      const hay = [
        c.id,
        c.companyName,
        c.name,
        c.username,
        c.phone,
        c.category,
        c.city,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [customers, customerSearch]);

  const selectedCustomer = useMemo(() => {
    if (!customerId) return null;
    return (
      (customers || []).find(
        (c) =>
          String(c.id) === String(customerId) ||
          String(c.phone) === String(customerId) ||
          String(c.username || '').toLowerCase() === String(customerId).toLowerCase()
      ) || null
    );
  }, [customers, customerId]);

  if (!isOpen || !lead) return null;

  const cleanPhoneDigits = phone.replace(/\D/g, '').slice(0, 10);
  const isPhoneValid =
    cleanPhoneDigits.length === 10 && ['6', '7', '8', '9'].includes(cleanPhoneDigits[0]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!isPhoneValid) {
      setError('Please enter a valid 10-digit Indian buyer mobile number starting with 6–9.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        phone: cleanPhoneDigits,
        ...(customerId ? { customerId } : {}),
      };

      const updated = await crmApi.updateLead(lead.id, payload);
      const merged = {
        ...lead,
        ...(updated || {}),
        phone: updated?.phone || cleanPhoneDigits,
        displayPhone: updated?.displayPhone || `+91 ${cleanPhoneDigits}`,
        name: `+91 ${cleanPhoneDigits}`,
        unmasked: true,
      };

      try {
        const raw = localStorage.getItem('growthline_all_leads');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const nextList = parsed.map((item) =>
              item.id === lead.id ? { ...item, ...merged } : item
            );
            localStorage.setItem('growthline_all_leads', JSON.stringify(nextList));
          }
        }
        window.dispatchEvent(
          new CustomEvent('growthline_lead_updated', {
            detail: { leadId: lead.id, updates: merged },
          })
        );
      } catch {}

      if (typeof onSaved === 'function') {
        onSaved(merged);
      }

      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Lead Updated Successfully',
        text: `+91 ${cleanPhoneDigits} saved in live CRM`,
        showConfirmButton: false,
        timer: 2200,
      });

      onClose();
    } catch (err) {
      setError(err?.message || 'Could not update lead. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-lead-modal-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10050,
        background: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 480,
          maxHeight: '92dvh',
          overflowY: 'auto',
          background: 'var(--adm-bg-card, #ffffff)',
          color: 'var(--adm-text-primary, #0f172a)',
          border: '1px solid var(--adm-border, #e2e8f0)',
          borderRadius: 18,
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 22px',
            borderBottom: '1px solid var(--adm-border, #e2e8f0)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: 'var(--adm-soft-indigo-bg, #eef2ff)',
                color: '#4f46e5',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <Edit3 size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h3
                id="edit-lead-modal-title"
                style={{
                  margin: 0,
                  fontSize: '1.05rem',
                  fontWeight: 800,
                  color: 'var(--adm-text-primary, #0f172a)',
                }}
              >
                Edit Assigned Lead
              </h3>
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--adm-text-muted, #64748b)',
                  fontFamily: 'monospace',
                  marginTop: 2,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {lead.id}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              border: '1px solid var(--adm-border, #e2e8f0)',
              background: 'var(--adm-bg-muted, #f8fafc)',
              color: 'var(--adm-text-body, #475569)',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={17} />
          </button>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          style={{ padding: '18px 22px 22px', display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          {error && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#ef4444',
                fontSize: '0.82rem',
                fontWeight: 700,
              }}
            >
              <AlertTriangle size={15} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Buyer Mobile (+91) */}
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 6,
              }}
            >
              <label
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  color: 'var(--adm-text-primary, #0f172a)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Phone size={13} color="#059669" /> Buyer Mobile Number (10 Digits) *
              </label>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  color: isPhoneValid ? '#059669' : '#d97706',
                }}
              >
                {isPhoneValid ? '✓ Valid +91 Mobile' : `${cleanPhoneDigits.length}/10 digits`}
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                border: `1.5px solid ${isPhoneValid ? '#10b981' : 'var(--adm-border, #cbd5e1)'}`,
                borderRadius: 10,
                background: 'var(--adm-bg-input, var(--adm-bg-muted, #f8fafc))',
                overflow: 'hidden',
              }}
            >
              <span
                style={{
                  padding: '10px 12px',
                  fontWeight: 800,
                  fontSize: '0.92rem',
                  fontFamily: 'monospace',
                  color: '#059669',
                  borderRight: '1px solid var(--adm-border, #e2e8f0)',
                  background: 'var(--adm-soft-emerald-bg, #ecfdf5)',
                }}
              >
                +91
              </span>
              <input
                ref={phoneInputRef}
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={cleanPhoneDigits}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="9044936779"
                required
                style={{
                  flex: 1,
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  padding: '10px 13px',
                  fontSize: '1rem',
                  fontWeight: 800,
                  fontFamily: 'monospace',
                  letterSpacing: '0.04em',
                  color: 'var(--adm-text-primary, #0f172a)',
                }}
              />
            </div>
          </div>

          {/* 2. Assigned Client Account */}
          {Array.isArray(customers) && customers.length > 0 && (
            <div>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  color: 'var(--adm-text-primary, #0f172a)',
                  marginBottom: 6,
                }}
              >
                <Building2 size={13} color="#4f46e5" /> Assigned Client Account
              </label>
              {customers.length > 6 && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '6px 10px',
                    marginBottom: 6,
                    borderRadius: 8,
                    border: '1px solid var(--adm-border, #e2e8f0)',
                    background: 'var(--adm-bg-muted, #f8fafc)',
                  }}
                >
                  <Search size={13} color="#64748b" />
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Filter client by company, @username, or phone..."
                    style={{
                      flex: 1,
                      border: 'none',
                      outline: 'none',
                      background: 'transparent',
                      fontSize: '0.8rem',
                      color: 'var(--adm-text-primary, #0f172a)',
                    }}
                  />
                </div>
              )}
              <select
                value={selectedCustomer?.id || customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1px solid var(--adm-border, #cbd5e1)',
                  background: 'var(--adm-bg-input, var(--adm-bg-card, #ffffff))',
                  color: 'var(--adm-text-primary, #0f172a)',
                  fontSize: '0.86rem',
                  fontWeight: 700,
                }}
              >
                {!selectedCustomer && customerId && (
                  <option value={customerId}>
                    🏢 {lead.company || lead.assignedCompany || customerId}
                  </option>
                )}
                {filteredCustomers.map((c) => {
                  const comp = c.companyName || c.name || `@${c.username}`;
                  const ph = String(c.phone || '').replace(/\D/g, '').slice(-10);
                  const uname = String(c.username || '').replace(/^@/, '');
                  return (
                    <option key={c.id} value={c.id}>
                      🏢 {comp} {uname ? `(@${uname})` : ''} {ph ? `• +91 ${ph}` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {/* Footer Buttons */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center',
              gap: 10,
              paddingTop: 10,
              borderTop: '1px solid var(--adm-border, #e2e8f0)',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="desk-action-btn"
              style={{ padding: '9px 16px', fontSize: '0.84rem', fontWeight: 700 }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !isPhoneValid}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '9px 20px',
                borderRadius: 10,
                border: '1px solid #4f46e5',
                background:
                  saving || !isPhoneValid
                    ? '#94a3b8'
                    : 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                color: '#ffffff',
                fontSize: '0.85rem',
                fontWeight: 800,
                cursor: saving || !isPhoneValid ? 'not-allowed' : 'pointer',
                boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)',
              }}
            >
              {saving ? (
                <>Saving...</>
              ) : (
                <>
                  <CheckCircle2 size={15} /> Save Lead Changes
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
