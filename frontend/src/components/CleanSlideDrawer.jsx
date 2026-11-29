import React, { useEffect } from 'react';
import { X } from 'lucide-react';

/**
 * CleanSlideDrawer — Stripe / Linear style slide-over inspector drawer.
 * Keeps table scroll context intact while giving full details, edits & actions in a calm right panel.
 */
export default function CleanSlideDrawer({
  isOpen,
  onClose,
  title,
  subtitle,
  badge,
  width = 500,
  headerActions,
  footer,
  children,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && typeof onClose === 'function') {
        onClose();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="saas-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === 'string' ? title : 'Detail Inspector'}
      onClick={onClose}
    >
      <div
        className="saas-drawer-panel"
        style={{ maxWidth: `${width}px` }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="saas-drawer-header">
          <div className="saas-drawer-head-left">
            {badge && <div className="saas-drawer-badge-row">{badge}</div>}
            <h3 className="saas-drawer-title">{title}</h3>
            {subtitle && <p className="saas-drawer-subtitle">{subtitle}</p>}
          </div>
          <div className="saas-drawer-head-right">
            {headerActions}
            <button
              type="button"
              className="saas-drawer-close"
              onClick={onClose}
              aria-label="Close panel"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="saas-drawer-body">{children}</div>

        {footer && <div className="saas-drawer-footer">{footer}</div>}
      </div>
    </div>
  );
}
