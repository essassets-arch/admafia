/**
 * AdMafia Marketing Panel - Authoritative API Client Service
 * Connects directly to backend MongoDB /api/marketing/* routes
 */

import adminAuthApi from './adminAuthApi';
import { cachedApiGet, invalidateApiCache } from './apiCache';

const BASE_URL = import.meta.env?.VITE_API_URL || '/api/marketing';
const OPS_BASE_URL = '/api';

async function opsRequest(endpoint, options = {}) {
  const url = `${OPS_BASE_URL}${endpoint}`;
  const method = String(options.method || 'GET').toUpperCase();
  const token = adminAuthApi.getToken('marketing') || adminAuthApi.getToken();

  const execFetch = async () => {
    const response = await fetch(url, {
      credentials: 'include',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok || json.ok === false) {
      throw new Error(json.error || `HTTP ${response.status}`);
    }
    return json;
  };

  if (method === 'GET' && !options.noCache) {
    return cachedApiGet(`mkt:${token.slice(-10)}:${url}`, execFetch, { ttlMs: options.ttlMs ?? 12000, force: Boolean(options.force) });
  }
  const res = await execFetch();
  invalidateApiCache();
  return res;
}

async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const method = String(options.method || 'GET').toUpperCase();
  const token = adminAuthApi.getToken('marketing') || adminAuthApi.getToken();

  const execFetch = async () => {
    const defaultHeaders = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };

    const response = await fetch(url, {
      credentials: 'include',
      ...options,
      headers: {
        ...defaultHeaders,
        ...(options.headers || {}),
      },
    });

    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      const errorMsg = json.error || `HTTP ${response.status}: ${response.statusText}`;
      throw new Error(errorMsg);
    }
    return json;
  };

  if (method === 'GET' && !options.noCache) {
    return cachedApiGet(`mkt:${token.slice(-10)}:${url}`, execFetch, { ttlMs: options.ttlMs ?? 12000, force: Boolean(options.force) });
  }
  const res = await execFetch();
  invalidateApiCache();
  return res;
}

export const marketingApi = {
  // Summary Stats
  getSummary: () => request('/summary'),

  // Customers & Wallets
  getCustomers: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        qs.append(key, val);
      }
    });
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/customers${queryStr}`);
  },

  getCustomerDetail: (id) => request(`/customers/${id}`),

  getCustomerWalletTransactions: (id) => request(`/customers/${id}/wallet-transactions`),

  updateCustomerPacing: (customerId, pacingData) =>
    request(`/customers/${customerId}/pacing`, {
      method: 'PUT',
      body: JSON.stringify(pacingData),
    }),

  // Build Ideas
  getIdeas: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        qs.append(key, val);
      }
    });
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/ideas${queryStr}`);
  },

  createIdea: (ideaData) =>
    request('/ideas', {
      method: 'POST',
      body: JSON.stringify(ideaData),
    }),

  updateIdea: (id, ideaData) =>
    request(`/ideas/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(ideaData),
    }),

  archiveIdea: (id) =>
    request(`/ideas/${id}`, {
      method: 'DELETE',
    }),

  // Create Post Ideas & Verification
  getPosts: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        qs.append(key, val);
      }
    });
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/posts${queryStr}`);
  },

  createPost: (postData) =>
    request('/posts', {
      method: 'POST',
      body: JSON.stringify(postData),
    }),

  updatePost: (id, postData) =>
    request(`/posts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(postData),
    }),

  submitPostForVerification: (id, submitter = 'Marketing Content Creator') =>
    request(`/posts/${id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ submitter }),
    }),

  reviewPost: (id, reviewData) =>
    request(`/posts/${id}/review`, {
      method: 'POST',
      body: JSON.stringify(reviewData),
    }),

  getPostHistory: (id) => request(`/posts/${id}/history`),

  // Media Creative Upload
  uploadMedia: (base64Data, filename = 'creative.jpg', contentType = 'image/jpeg') =>
    request('/media/upload', {
      method: 'POST',
      body: JSON.stringify({ base64Data, filename, contentType }),
    }),

  // Customer Marketing Control (Campaigns)
  getCampaigns: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        qs.append(key, val);
      }
    });
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/campaigns${queryStr}`);
  },

  createCampaign: (campaignData) =>
    request('/campaigns', {
      method: 'POST',
      body: JSON.stringify(campaignData),
    }),

  startCampaign: (id, actor = 'Marketing Manager', marketingCode = '') =>
    request(`/campaigns/${id}/start`, {
      method: 'POST',
      body: JSON.stringify({ actor, marketingCode }),
    }),

  startCustomerMarketing: (customerId, marketingCode = '', actor = 'Marketing Operations Manager') =>
    request(`/customers/${customerId}/start-marketing`, {
      method: 'POST',
      body: JSON.stringify({ actor, marketingCode }),
    }),

  updateCustomerMarketingCode: (customerId, code = '') =>
    request(`/customers/${customerId}/code`, {
      method: 'PATCH',
      body: JSON.stringify({ code }),
    }),

  stopCampaign: (id, actor = 'Marketing Manager', reason = '') =>
    request(`/campaigns/${id}/stop`, {
      method: 'POST',
      body: JSON.stringify({ actor, reason }),
    }),

  // Simple All-Customer Live Wallet + Start Post / Stop Post Toggle
  getPostControlList: ({ force = false } = {}) =>
    request('/post-control', { force, ttlMs: 4000 }),

  toggleCustomerPost: (customerId, action, actor = 'Marketing Operations') =>
    request(`/customers/${encodeURIComponent(customerId)}/toggle-post`, {
      method: 'POST',
      body: JSON.stringify({ action, actor }),
    }),

  updateCampaignTiming: (id, payload = {}) =>
    request(`/campaigns/${encodeURIComponent(id || 'null')}/timing`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Per-Day Service Pacing Runner
  processDailyPacing: () =>
    request('/process-daily-pacing', {
      method: 'POST',
    }),

  // Daily Active Client Schedule, Actual Ad Spend (50% Preset) & SLA Bottlenecks
  getActiveDeliverySchedule: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.append(k, v);
    });
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    return opsRequest(`/ops/active-schedule${queryStr}`);
  },

  saveDailyAdSpend: (payload) =>
    opsRequest('/ops/ad-spend', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getSlaBottlenecks: () => opsRequest('/ops/sla-bottlenecks'),

  // Chatbot #AMM01 Webhook Integration & Live Test
  getChatbotWebhookInfo: () => opsRequest('/ops/chatbot-webhook-info'),
  testChatbotLead: (payload) =>
    opsRequest('/webhooks/chatbot/lead', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export default marketingApi;

