import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  Search,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  X,
} from 'lucide-react';
import Swal from 'sweetalert2';
import graphicsApi from '../services/graphicsApi';
import { SmartTable } from '../components/SmartTabulator';
import { sanitizeMediaHref } from '../utils/urlSecurity';

export default function GraphicsApprovedPostsDesk({ onNavigateToDesk }) {
  const [approvedPosts, setApprovedPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 50, totalPages: 1 });

  // Fullscreen Preview Modal
  const [previewPost, setPreviewPost] = useState(null);

  const fetchApproved = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);

    try {
      const res = await graphicsApi.getApprovedPosts({
        search,
        page: pagination.page,
        limit: 50,
      });

      if (res && res.ok) {
        setApprovedPosts(res.approvedPosts || []);
        setPagination(res.pagination || { total: 0, page: 1, limit: 50, totalPages: 1 });
      }
    } catch (err) {
      console.error('[GraphicsApprovedPostsDesk] Error:', err);
      Swal.fire({
        icon: 'error',
        title: 'Failed to load approved posts',
        text: err.message,
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, pagination.page]);

  useEffect(() => {
    fetchApproved();
  }, [fetchApproved]);

  const isVideoAsset = (post) =>
    post?.mediaType === 'video' || /\.mp4(\?|$)/i.test(post?.mediaUrl || '');

  return (
    <div>
      {/* 1. Page Header */}
      <div className="graphics-page-header">
        <div>
          <h1>Approved Portfolio</h1>
          <p>
            Portfolio of artwork verified and approved by Marketing quality auditors. Approved creative versions are immediately available for deployment into live Meta Ads campaigns.
          </p>
        </div>
        <div className="graphics-header-actions">
          <button
            type="button"
            className="graphics-btn-refresh"
            onClick={() => fetchApproved(true)}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Syncing...' : 'Live Sync'}</span>
          </button>
        </div>
      </div>

      {/* 2. Controls & Search */}
      <div className="graphics-controls-card">
        <div className="graphics-search-box">
          <Search size={16} className="graphics-search-icon" />
          <input
            type="text"
            className="graphics-search-input"
            placeholder="Search approved artwork by title, customer, caption..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* 3. Empty, Loading & SmartTable Portfolio */}
      {loading ? (
        <div className="graphics-table-card" style={{ padding: 40, textAlign: 'center' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--adm-text-muted, #64748b)' }}>
            <RefreshCw size={18} className="spin" />
            <span>Loading approved artwork portfolio...</span>
          </div>
        </div>
      ) : approvedPosts.length === 0 ? (
        <div className="graphics-table-card" style={{ padding: 48, textAlign: 'center', color: 'var(--adm-text-muted, #64748b)' }}>
          <CheckCircle2 size={36} style={{ color: 'var(--adm-border-strong, #cbd5e1)', marginBottom: 8 }} />
          <h4 style={{ margin: '0 0 4px 0', color: 'var(--adm-text-primary, #0f172a)' }}>No approved artwork yet</h4>
          <p style={{ margin: 0, fontSize: '0.84rem' }}>
            When Marketing approves your submitted artwork in the verification queue, it will appear here.
          </p>
        </div>
      ) : (
        <div className="graphics-table-card">
          <SmartTable
            title="Approved Portfolio"
            exportFilename="graphics-approved-posts"
            defaultPageSize={10}
          >
            <table className="graphics-table">
              <thead>
                <tr>
                  <th style={{ width: '12%' }}>Artwork</th>
                  <th style={{ width: '22%' }}>Customer &amp; Post</th>
                  <th style={{ width: '28%' }}>Caption &amp; Copy</th>
                  <th style={{ width: '18%' }}>Auditor Decision</th>
                  <th style={{ width: '20%', textAlign: 'right' }}>Campaign Readiness</th>
                </tr>
              </thead>
              <tbody>
                {approvedPosts.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div
                        className="gfx-artwork-preview-box"
                        style={{
                          width: 58,
                          height: 58,
                          borderRadius: 8,
                          overflow: 'hidden',
                          cursor: 'pointer',
                          background: '#0f172a',
                          border: '1px solid var(--adm-border, #e2e8f0)',
                        }}
                        onClick={() => setPreviewPost(p)}
                        title="Click to inspect full creative"
                      >
                        {isVideoAsset(p) ? (
                          <video
                            src={p.mediaUrl}
                            muted
                            playsInline
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        ) : (
                          <img
                            src={p.mediaUrl}
                            alt={p.title}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        )}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 800, color: 'var(--adm-text-primary, #0f172a)' }}>{p.title}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                        {p.companyName}
                      </div>
                      <div style={{ marginTop: 4 }}>
                        <span className="gfx-pill gfx-pill-slate" style={{ fontSize: '0.66rem' }}>
                          Rev #{p.revisionNumber} • {p.creativeFormat}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div
                        style={{
                          fontSize: '0.78rem',
                          color: 'var(--adm-text-body, #475569)',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                          lineHeight: 1.4,
                        }}
                      >
                        {p.caption}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <ShieldCheck size={14} color="#10b981" />
                        <strong style={{ fontSize: '0.80rem', color: 'var(--adm-text-primary, #065f46)' }}>{p.reviewerName}</strong>
                      </div>
                      <div style={{ fontSize: '0.70rem', color: 'var(--adm-text-muted, #64748b)', marginTop: 2 }}>
                        {new Date(p.approvedAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {p.linkedCampaignStatus === 'Running' ? (
                        <span className="gfx-pill gfx-pill-emerald" style={{ fontWeight: 800 }}>
                          🚀 LIVE IN CAMPAIGN {p.linkedCampaignName ? `(${p.linkedCampaignName})` : ''}
                        </span>
                      ) : (
                        <span className="gfx-pill gfx-pill-emerald">
                          ✅ Ready for Ad Campaigns
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </SmartTable>
        </div>
      )}

      {/* 4. Fullscreen Zoom Modal */}
      {previewPost && (
        <div className="graphics-modal-backdrop" onClick={() => setPreviewPost(null)}>
          <div className="graphics-modal-card" style={{ maxWidth: 780 }} onClick={(e) => e.stopPropagation()}>
            <div className="graphics-modal-header">
              <div>
                <span className="graphics-brand-tag">Approved Artwork Preview (Rev #{previewPost.revisionNumber})</span>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '1.2rem', fontWeight: 800 }}>
                  {previewPost.title}
                </h3>
              </div>
              <button
                type="button"
                className="graphics-btn-secondary"
                style={{ padding: 6, borderRadius: '50%' }}
                onClick={() => setPreviewPost(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="graphics-modal-body" style={{ textAlign: 'center', background: '#0f172a', padding: 24 }}>
              {isVideoAsset(previewPost) ? (
                <video
                  src={previewPost.mediaUrl}
                  controls
                  playsInline
                  style={{ maxHeight: 440, maxWidth: '100%', borderRadius: 8, boxShadow: '0 4px 20px rgba(0,0,0,0.4)' }}
                />
              ) : (
                <img
                  src={previewPost.mediaUrl}
                  alt={previewPost.title}
                  style={{ maxHeight: 440, maxWidth: '100%', objectFit: 'contain', borderRadius: 8, boxShadow: '0 4px 20px rgba(0,0,0,0.4)' }}
                />
              )}
            </div>

            <div className="graphics-modal-footer" style={{ padding: '16px 22px', background: 'var(--adm-bg-subtle, #f8fafc)', borderTop: '1px solid var(--adm-border, #e2e8f0)', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <strong style={{ color: 'var(--adm-text-primary, #0f172a)' }}>{previewPost.companyName}</strong>
                  <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted, #64748b)' }}>
                    Verified by {previewPost.reviewerName} ({previewPost.reviewerRole})
                  </div>
                </div>
                {sanitizeMediaHref(previewPost.mediaUrl) ? (
                  <a
                    href={sanitizeMediaHref(previewPost.mediaUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="graphics-btn-secondary"
                    style={{ fontSize: '0.78rem' }}
                  >
                    <ExternalLink size={12} />
                    <span>Open Full-Res Asset</span>
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
