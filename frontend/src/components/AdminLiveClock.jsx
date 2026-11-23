import React, { useState, useEffect } from 'react';
import { Clock } from 'lucide-react';

/**
 * Isolated 1-second IST Live Clock leaf component.
 * Keeping the 1s timer inside this tiny memoized leaf prevents the entire
 * SuperAdmin / Sales / Marketing / Graphics dashboard tree from re-rendering every second.
 */
const AdminLiveClock = React.memo(function AdminLiveClock({ variant = 'pill' }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  if (variant === 'sales') {
    return (
      <div
        className="sales-topbar-clock"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 7,
          background: 'var(--adm-bg-card, #ffffff)',
          border: '1px solid var(--adm-border-strong, #cbd5e1)',
          padding: '5px 11px',
          borderRadius: '8px',
          fontSize: '0.79rem',
          fontWeight: 700,
          color: 'var(--adm-text-primary, #0f172a)',
          boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'nowrap',
        }}
      >
        <Clock size={14} color="#6366f1" style={{ flexShrink: 0 }} />
        <span style={{ whiteSpace: 'nowrap' }}>
          {now.toLocaleDateString('en-IN', {
            weekday: 'short',
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })}{' '}
          •{' '}
          {now.toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
          })}
        </span>
        <span
          className="sales-clock-live-pill"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            fontSize: '0.66rem',
            fontWeight: 800,
            color: 'var(--adm-soft-emerald-text, #059669)',
            background: 'var(--adm-soft-emerald-bg, #ecfdf5)',
            border: '1px solid var(--adm-soft-emerald-border, #a7f3d0)',
            padding: '2px 6px',
            borderRadius: 4,
            marginLeft: 2,
            whiteSpace: 'nowrap',
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: '#10b981',
              boxShadow: '0 0 0 2px rgba(16, 185, 129, 0.25)',
            }}
          />
          LIVE
        </span>
      </div>
    );
  }

  if (variant === 'text') {
    return (
      <span>
        {now.toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })}{' '}
        IST
      </span>
    );
  }

  return (
    <div className="sa-clock-pill">
      <Clock size={14} color="var(--adm-text-muted, #64748b)" />
      <span>
        {now.toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })}{' '}
        IST
      </span>
    </div>
  );
});

export default AdminLiveClock;
