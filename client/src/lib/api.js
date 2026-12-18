const API_BASE = window.location.protocol === 'file:' ? 'http://localhost:5050/api' : '/api';
const TOKEN_KEY = 'erp-otts:auth-token';

async function request(path, options = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/setup')) {
    window.dispatchEvent(new CustomEvent('erp:unauthorized'));
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `تعذر إتمام الطلب (${res.status})`);
  return data;
}

async function fetchPdfBlob(url) {
  const token = localStorage.getItem(TOKEN_KEY);
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (res.status === 401) {
    window.dispatchEvent(new CustomEvent('erp:unauthorized'));
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `تعذر تحميل ملف PDF (${res.status})`);
  }

  return res.blob();
}

export async function downloadAuthorizedPdf(url, fallbackFilename = 'document.pdf') {
  const blob = await fetchPdfBlob(url);
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fallbackFilename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
  put: (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) }),
  del: (path) => request(path, { method: 'DELETE' }),

  auth: {
    status: () => request('/auth/status'),
    setup: (body) => request('/auth/setup', { method: 'POST', body: JSON.stringify(body) }),
    login: (body) => request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
    me: () => request('/auth/me'),
    updateCredentials: (body) => request('/auth/credentials', { method: 'PUT', body: JSON.stringify(body) }),
  },

  settings: {
    get: () => request('/settings'),
    update: (body) => request('/settings', { method: 'PUT', body: JSON.stringify(body) }),
    updateStore: (body) => request('/settings/store', { method: 'PUT', body: JSON.stringify(body) }),
    diagnostics: () => request('/settings/diagnostics'),
    clearPrintsCache: () => request('/settings/prints-cache', { method: 'DELETE' }),
    restoreBackup: (body) => request('/settings/restore', { method: 'POST', body: JSON.stringify(body) }),
  },

  products: {
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/products${qs ? `?${qs}` : ''}`);
    },
    create: (body) => request('/products', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    remove: (id) => request(`/products/${id}`, { method: 'DELETE' }),
    freeze: (id) => request(`/products/${id}/freeze`, { method: 'POST' }),
    unfreeze: (id) => request(`/products/${id}/unfreeze`, { method: 'POST' }),
    decrement: (id) => request(`/products/${id}/decrement`, { method: 'POST' }),
  },

  invoices: {
    create: (body) => request('/invoices', { method: 'POST', body: JSON.stringify(body) }),
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/invoices${qs ? `?${qs}` : ''}`);
    },
    get: (id) => request(`/invoices/${id}`),
    report: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/invoices/report${qs ? `?${qs}` : ''}`);
    },
  },

  dashboard: {
    stats: (period = 'today') => request(`/dashboard/stats?period=${period}`),
    zreport: (date) => request(`/dashboard/zreport?date=${date}`),
  },

  customers: {
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/customers${qs ? `?${qs}` : ''}`);
    },
    create: (body) => request('/customers', { method: 'POST', body: JSON.stringify(body) }),
  },

  templates: {
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/templates${qs ? `?${qs}` : ''}`);
    },
    create: (body) => request('/templates', { method: 'POST', body: JSON.stringify(body) }),
    remove: (id) => request(`/templates/${id}`, { method: 'DELETE' }),
  },

  print: {
    printers: () => request('/print/printers'),
    getSettings: () => request('/print/settings'),
    saveSettings: (body) => request('/print/settings', { method: 'PUT', body: JSON.stringify(body) }),
    jobs: (limit = 25) => request(`/print/jobs?limit=${limit}`),
    retryJob: (id) => request(`/print/jobs/${id}/retry`, { method: 'POST' }),
    clearJobs: () => request('/print/jobs', { method: 'DELETE' }),
    printInvoices: (body) => request('/print/invoice', { method: 'POST', body: JSON.stringify(body) }),
    printZReport: (body) => request('/print/zreport', { method: 'POST', body: JSON.stringify(body) }),
    testPrint: (body = {}) => request('/print/test', { method: 'POST', body: JSON.stringify(body) }),
    invoicePdfUrl: (ids, paper = 'thermal_80', download = true) =>
      `${API_BASE}/print/pdf/invoice/${encodeURIComponent(ids[0])}?ids=${encodeURIComponent(ids.join(','))}&paper=${encodeURIComponent(paper)}&download=${download ? 1 : 0}`,
    zreportPdfUrl: (date, paper = 'thermal_80', download = true) =>
      `${API_BASE}/print/pdf/zreport?date=${encodeURIComponent(date)}&paper=${encodeURIComponent(paper)}&download=${download ? 1 : 0}`,
    jobFileUrl: (id) => `${API_BASE}/print/jobs/${encodeURIComponent(id)}/file`,
    downloadPdf: downloadAuthorizedPdf,
  },
};
