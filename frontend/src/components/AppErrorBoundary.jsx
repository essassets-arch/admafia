import React from 'react';
import { clearChunkReloadGuard, isChunkLoadError } from '../utils/lazyWithRetry';

export default class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, isChunkError: false };
    this.handleReload = this.handleReload.bind(this);
    this.handleGoHome = this.handleGoHome.bind(this);
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      isChunkError: isChunkLoadError(error),
    };
  }

  componentDidCatch(error, info) {
    if (typeof console !== 'undefined' && console.error) {
      console.error('[AdMafia UI ErrorBoundary]', error, info?.componentStack || '');
    }
  }

  handleReload() {
    clearChunkReloadGuard();
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }

  handleGoHome() {
    clearChunkReloadGuard();
    if (typeof window !== 'undefined') {
      window.location.assign('/');
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { isChunkError } = this.state;

    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background: '#0b1120',
          color: '#e2e8f0',
          fontFamily: "'Figtree', system-ui, -apple-system, sans-serif",
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '440px',
            background: '#111827',
            border: '1px solid rgba(148, 163, 184, 0.2)',
            borderRadius: '16px',
            padding: '28px 24px',
            textAlign: 'center',
            boxShadow: '0 20px 45px rgba(0, 0, 0, 0.45)',
          }}
        >
          <div
            style={{
              width: '48px',
              height: '48px',
              margin: '0 auto 16px',
              borderRadius: '12px',
              background: isChunkError ? 'rgba(99, 102, 241, 0.16)' : 'rgba(239, 68, 68, 0.14)',
              border: isChunkError
                ? '1px solid rgba(99, 102, 241, 0.35)'
                : '1px solid rgba(239, 68, 68, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '22px',
            }}
            aria-hidden="true"
          >
            {isChunkError ? '↻' : '!'}
          </div>

          <h1
            style={{
              margin: '0 0 8px',
              fontSize: '19px',
              fontWeight: 700,
              color: '#f8fafc',
            }}
          >
            {isChunkError ? 'New Version Available' : 'Workspace Needs a Refresh'}
          </h1>

          <p
            style={{
              margin: '0 0 22px',
              fontSize: '14px',
              lineHeight: 1.55,
              color: '#94a3b8',
            }}
          >
            {isChunkError
              ? 'Ad Mafia CRM was just updated with a newer release. Reload this tab to load the latest files.'
              : 'An unexpected display error interrupted this view. Reloading the page usually restores your session immediately.'}
          </p>

          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                padding: '10px 18px',
                borderRadius: '10px',
                border: 'none',
                background: '#4f46e5',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Reload Now
            </button>

            <button
              type="button"
              onClick={this.handleGoHome}
              style={{
                padding: '10px 18px',
                borderRadius: '10px',
                border: '1px solid rgba(148, 163, 184, 0.28)',
                background: 'transparent',
                color: '#cbd5e1',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Go to Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
