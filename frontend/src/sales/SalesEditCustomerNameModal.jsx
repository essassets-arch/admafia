import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Edit3,
  Building2,
  User,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import Swal from 'sweetalert2';
import crmApi from '../services/crmApi';

export default function SalesEditCustomerNameModal({
  customer,
  onClose,
  onSaved,
}) {
  const [companyName, setCompanyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const nameInputRef = useRef(null);
  const lastCustKeyRef = useRef('');

  useEffect(() => {
    if (!customer) {
      lastCustKeyRef.current = '';
      return;
    }
    const custKey = String(customer.id || customer.phone || customer.username || '');
    if (lastCustKeyRef.current === custKey) return;
    lastCustKeyRef.current = custKey;

    const initialCompany = String(customer.companyName || customer.name || '').trim();
    const initialContact = String(customer.contactPerson || customer.contact || initialCompany).trim();

    setCompanyName(initialCompany);
    setContactPerson(initialContact);
    setError('');
    setSaving(false);

    const timer = setTimeout(() => {
      if (nameInputRef.current) {
        nameInputRef.current.focus();
        nameInputRef.current.select();
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [customer]);

  if (!customer) return null;

  const cleanCompany = companyName.trim();
  const cleanContact = contactPerson.trim();
  const isValid = cleanCompany.length >= 2;
  const displayPhone = String(customer.phone || '').replace(/\D/g, '').slice(-10);
  const displayUsername = String(customer.username || '').replace(/^@/, '').trim();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!isValid) {
      setError('Please enter a customer / business name (at least 2 characters).');
      return;
    }

    setSaving(true);
    try {
      const targetId = customer.id || displayPhone || displayUsername;
      const updated = await crmApi.updateCustomerName(targetId, {
        companyName: cleanCompany,
        contactPerson: cleanContact || cleanCompany,
      });

      const merged = {
        ...customer,
        ...(updated || {}),
        name: updated?.name || updated?.companyName || cleanCompany,
        companyName: updated?.companyName || cleanCompany,
        contact: updated?.contact || updated?.contactPerson || cleanContact || cleanCompany,
        contactPerson: updated?.contactPerson || cleanContact || cleanCompany,
      };

      try {
        const raw = localStorage.getItem('growthline_registered_customers');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const nextList = parsed.map((item) =>
              item.id === customer.id || item.phone === customer.phone
                ? { ...item, ...merged }
                : item
            );
            localStorage.setItem('growthline_registered_customers', JSON.stringify(nextList));
          }
        }
      } catch {}

      if (typeof onSaved === 'function') {
        onSaved(merged);
      }

      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Customer Name Updated',
        text: `${cleanCompany} (+91 ${displayPhone} login unchanged)`,
        showConfirmButton: false,
        timer: 2400,
      });

      onClose();
    } catch (err) {
      setError(err?.message || 'Could not update customer name. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-cust-name-title"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10060,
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
          maxWidth: 460,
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
                id="edit-cust-name-title"
                style={{
                  margin: 0,
                  fontSize: '1.04rem',
                  fontWeight: 800,
                  color: 'var(--adm-text-primary, #0f172a)',
                }}
              >
                Edit Customer Name
              </h3>
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--adm-text-muted, #64748b)',
                  marginTop: 2,
                }}
              >
                Rename display name without changing login or data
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

        <form
          onSubmit={handleSubmit}
          style={{ padding: '18px 22px 22px', display: 'flex', flexDirection: 'column', gap: 15 }}
        >
          {/* Read-Only Login & Data Safety Banner */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
              padding: '10px 13px',
              borderRadius: 11,
              background: 'var(--adm-soft-emerald-bg, #ecfdf5)',
              border: '1px solid var(--adm-soft-emerald-border, #a7f3d0)',
              color: 'var(--adm-soft-emerald-text, #065f46)',
              fontSize: '0.79rem',
              lineHeight: 1.45,
            }}
          >
            <ShieldCheck size={16} color="#059669" style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <div style={{ fontWeight: 800 }}>
                Login Unchanged: +91 {displayPhone}
                {displayUsername ? ` · @${displayUsername}` : ''}
              </div>
              <div style={{ opacity: 0.9, marginTop: 1 }}>
                Same mobile login, password, wallet balance, leads &amp; history stay 100% intact.
              </div>
            </div>
          </div>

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

          {/* 1. Business / Customer Display Name */}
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
              <Building2 size={13} color="#4f46e5" /> Customer / Business Name *
            </label>
            <input
              ref={nameInputRef}
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Enter customer or company name"
              maxLength={120}
              required
              style={{
                width: '100%',
                padding: '10px 13px',
                borderRadius: 10,
                border: `1.5px solid ${isValid ? '#6366f1' : 'var(--adm-border, #cbd5e1)'}`,
                background: 'var(--adm-bg-input, var(--adm-bg-card, #ffffff))',
                color: 'var(--adm-text-primary, #0f172a)',
                fontSize: '0.94rem',
                fontWeight: 700,
                outline: 'none',
              }}
            />
          </div>

          {/* 2. Contact Person Name */}
          <div>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.8rem',
                fontWeight: 700,
                color: 'var(--adm-text-body, #334155)',
                marginBottom: 6,
              }}
            >
              <User size={13} /> Contact Person Name (Optional)
            </label>
            <input
              type="text"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              placeholder="Defaults to customer name above"
              maxLength={120}
              style={{
                width: '100%',
                padding: '10px 13px',
                borderRadius: 10,
                border: '1px solid var(--adm-border, #cbd5e1)',
                background: 'var(--adm-bg-input, var(--adm-bg-card, #ffffff))',
                color: 'var(--adm-text-primary, #0f172a)',
                fontSize: '0.88rem',
                fontWeight: 600,
                outline: 'none',
              }}
            />
          </div>

          {/* Footer */}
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
              disabled={saving || !isValid}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '9px 20px',
                borderRadius: 10,
                border: '1px solid #4f46e5',
                background:
                  saving || !isValid
                    ? '#94a3b8'
                    : 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                color: '#ffffff',
                fontSize: '0.85rem',
                fontWeight: 800,
                cursor: saving || !isValid ? 'not-allowed' : 'pointer',
                boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)',
              }}
            >
              {saving ? (
                <>Saving...</>
              ) : (
                <>
                  <CheckCircle2 size={15} /> Save Customer Name
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
