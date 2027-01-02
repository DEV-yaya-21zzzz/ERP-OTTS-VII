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

async function fetchAuthorizedBlob(url) {
  const token = localStorage.getItem(TOKEN_KEY);
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (res.status === 401) {
    window.dispatchEvent(new CustomEvent('erp:unauthorized'));
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `تعذر تحميل الملف (${res.status})`);
  }

  return res.blob();
}

export async function downloadAuthorizedFile(url, fallbackFilename = 'document.pdf') {
  const blob = await fetchAuthorizedBlob(url);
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
  patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) }),
  del: (path) => request(path, { method: 'DELETE' }),

  health: () => request('/health'),

  auth: {
    status: () => request('/auth/status'),
    setup: (body) => request('/auth/setup', { method: 'POST', body: JSON.stringify(body) }),
    login: (body) => request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
    me: () => request('/auth/me'),
    updateCredentials: (body) => request('/auth/credentials', { method: 'PUT', body: JSON.stringify(body) }),
    listUsers: () => request('/auth/users'),
    createUser: (body) => request('/auth/users', { method: 'POST', body: JSON.stringify(body) }),
    updateUser: (id, body) => request(`/auth/users/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    deleteUser: (id) => request(`/auth/users/${id}`, { method: 'DELETE' }),
  },

  settings: {
    get: () => request('/settings'),
    update: (body) => request('/settings', { method: 'PUT', body: JSON.stringify(body) }),
    updateStore: (body) => request('/settings/store', { method: 'PUT', body: JSON.stringify(body) }),
    diagnostics: () => request('/settings/diagnostics'),
    clearPrintsCache: () => request('/settings/prints-cache', { method: 'DELETE' }),
    exportBackup: () => request('/settings/backup'),
    restoreBackup: (body) => request('/settings/restore', { method: 'POST', body: JSON.stringify(body) }),
    backupNow: (body = {}) => request('/settings/backup-now', { method: 'POST', body: JSON.stringify(body) }),
    externalBackupStatus: () => request('/settings/external-backup-status'),
    downloadSqliteBackup: () =>
      downloadAuthorizedFile(
        `${API_BASE}/settings/sqlite-backup`,
        `erp-otts-database-${new Date().toISOString().slice(0, 10)}.sqlite`
      ),
  },

  products: {
    list: (params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
      });
      const str = qs.toString();
      return request(`/products${str ? `?${str}` : ''}`);
    },
    meta: () => request('/products/meta'),
    byBarcode: (barcode) => request(`/products/by-barcode/${encodeURIComponent(barcode)}`),
    get: (id) => request(`/products/${id}`),
    create: (body) => request('/products', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    approve: (id, body) => request(`/products/${id}/approve`, { method: 'POST', body: JSON.stringify(body) }),
    remove: (id) => request(`/products/${id}`, { method: 'DELETE' }),
    freeze: (id) => request(`/products/${id}/freeze`, { method: 'POST' }),
    unfreeze: (id) => request(`/products/${id}/unfreeze`, { method: 'POST' }),
    decrement: (id) => request(`/products/${id}/decrement`, { method: 'POST' }),
    adjust: (id, body) => request(`/products/${id}/adjust`, { method: 'POST', body: JSON.stringify(body) }),
    movements: (id) => request(`/products/${id}/movements`),
    generateBarcodes: (productIds = null) =>
      request('/products/generate-barcodes', { method: 'POST', body: JSON.stringify({ productIds }) }),
    parseXlsx: (fileBase64) =>
      request('/products/import/parse-xlsx', { method: 'POST', body: JSON.stringify({ fileBase64 }) }),
    importPreview: (items) =>
      request('/products/import/preview', { method: 'POST', body: JSON.stringify({ items }) }),
    importBulk: (items, onDuplicate = 'update') =>
      request('/products/import', { method: 'POST', body: JSON.stringify({ items, onDuplicate }) }),
    importTemplateCsv: () =>
      downloadAuthorizedFile(`${API_BASE}/products/import-template.csv`, 'erp-otts-import-template.csv'),
    exportCsv: () => downloadAuthorizedFile(`${API_BASE}/products/export.csv`, 'erp-otts-products.csv'),
  },

  inventory: {
    alerts: () => request('/inventory/alerts'),
    report: (scope = 'all') => request(`/inventory/report?scope=${encodeURIComponent(scope)}`),
    exportReportCsv: (scope = 'all') =>
      downloadAuthorizedFile(`${API_BASE}/inventory/report.csv?scope=${encodeURIComponent(scope)}`, `stock-report-${scope}.csv`),
    counts: () => request('/inventory/counts'),
    createCount: (body) => request('/inventory/counts', { method: 'POST', body: JSON.stringify(body) }),
    getCount: (id, params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
      });
      const str = qs.toString();
      return request(`/inventory/counts/${encodeURIComponent(id)}${str ? `?${str}` : ''}`);
    },
    scanCountItem: (id, body) =>
      request(`/inventory/counts/${encodeURIComponent(id)}/scan`, { method: 'POST', body: JSON.stringify(body) }),
    pauseCount: (id) => request(`/inventory/counts/${encodeURIComponent(id)}/pause`, { method: 'POST' }),
    resumeCount: (id) => request(`/inventory/counts/${encodeURIComponent(id)}/resume`, { method: 'POST' }),
    cancelCount: (id) => request(`/inventory/counts/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    applyCount: (id, body) =>
      request(`/inventory/counts/${encodeURIComponent(id)}/apply`, { method: 'POST', body: JSON.stringify(body) }),
    movement: (days = 30, stagnantDays = '') => {
      const qs = new URLSearchParams({ days: String(days) });
      if (stagnantDays) qs.set('stagnantDays', String(stagnantDays));
      return request(`/inventory/movement?${qs.toString()}`);
    },
    promotions: () => request('/inventory/promotions'),
    createPromotion: (body) => request('/inventory/promotions', { method: 'POST', body: JSON.stringify(body) }),
    updatePromotion: (id, body) =>
      request(`/inventory/promotions/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) }),
    deletePromotion: (id) => request(`/inventory/promotions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    reprints: (status = 'pending') => request(`/inventory/reprints?status=${encodeURIComponent(status)}`),
    markReprintsPrinted: (ids) =>
      request('/inventory/reprints/mark-printed', { method: 'POST', body: JSON.stringify({ ids }) }),
    dismissReprints: (ids) =>
      request('/inventory/reprints/dismiss', { method: 'POST', body: JSON.stringify({ ids }) }),
  },

  invoices: {
    create: (body) => request('/invoices', { method: 'POST', body: JSON.stringify(body) }),
    returnInvoice: (id, body) => request(`/invoices/${id}/return`, { method: 'POST', body: JSON.stringify(body) }),
    updateDelivery: (id, body) => request(`/invoices/${id}/delivery`, { method: 'PATCH', body: JSON.stringify(body) }),
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/invoices${qs ? `?${qs}` : ''}`);
    },
    get: (id) => request(`/invoices/${id}`),
    report: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/invoices/report${qs ? `?${qs}` : ''}`);
    },
    accountantSummary: (month) => request(`/invoices/accountant-summary${month ? `?month=${encodeURIComponent(month)}` : ''}`),
  },

  suppliers: {
    list: (params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
      });
      const str = qs.toString();
      return request(`/suppliers${str ? `?${str}` : ''}`);
    },
    get: (id) => request(`/suppliers/${encodeURIComponent(id)}`),
    history: (id, params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
      });
      const str = qs.toString();
      return request(`/suppliers/${encodeURIComponent(id)}/history${str ? `?${str}` : ''}`);
    },
    create: (body) => request('/suppliers', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/suppliers/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) }),
    remove: (id) => request(`/suppliers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    purchases: () => request('/suppliers/purchases'),
    createPurchase: (body) => request('/suppliers/purchases', { method: 'POST', body: JSON.stringify(body) }),
    settlePurchase: (id, amount, extra = {}) =>
      request(`/suppliers/purchases/${encodeURIComponent(id)}/settle`, {
        method: 'POST',
        body: JSON.stringify({ amount, ...extra }),
      }),
    recordPayment: (id, body) =>
      request(`/suppliers/${encodeURIComponent(id)}/payments`, { method: 'POST', body: JSON.stringify(body) }),
    editPayment: (id, paymentId, body) =>
      request(`/suppliers/${encodeURIComponent(id)}/payments/${encodeURIComponent(paymentId)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    voidPayment: (id, paymentId, body) =>
      request(`/suppliers/${encodeURIComponent(id)}/payments/${encodeURIComponent(paymentId)}/void`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    recordAdjustment: (id, body) =>
      request(`/suppliers/${encodeURIComponent(id)}/adjustments`, { method: 'POST', body: JSON.stringify(body) }),
    statementPdfUrl: (id, download = true, extra = {}) => {
      const qs = new URLSearchParams({ paper: extra.paper || 'a4', download: download ? '1' : '0' });
      if (extra.from) qs.set('from', extra.from);
      if (extra.to) qs.set('to', extra.to);
      return `${API_BASE}/print/pdf/supplier/${encodeURIComponent(id)}?${qs.toString()}`;
    },
    paymentReceiptPdfUrl: (paymentId, paper = 'thermal_80', download = true) =>
      `${API_BASE}/print/pdf/payment/supplier/${encodeURIComponent(paymentId)}?paper=${encodeURIComponent(paper)}&download=${download ? '1' : '0'}`,
  },

  expenses: {
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/expenses${qs ? `?${qs}` : ''}`);
    },
    create: (body) => request('/expenses', { method: 'POST', body: JSON.stringify(body) }),
    remove: (id) => request(`/expenses/${id}`, { method: 'DELETE' }),
  },

  shifts: {
    current: () => request('/shifts/current'),
    list: () => request('/shifts'),
    open: (body) => request('/shifts/open', { method: 'POST', body: JSON.stringify(body) }),
    movement: (id, body) => request(`/shifts/${id}/movement`, { method: 'POST', body: JSON.stringify(body) }),
    close: (id, body) => request(`/shifts/${id}/close`, { method: 'POST', body: JSON.stringify(body) }),
  },

  dashboard: {
    stats: (period = 'today') => request(`/dashboard/stats?period=${period}`),
    zreport: (date) => request(`/dashboard/zreport?date=${date}`),
  },

  customers: {
    list: (params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
      });
      const str = qs.toString();
      return request(`/customers${str ? `?${str}` : ''}`);
    },
    get: (id) => request(`/customers/${encodeURIComponent(id)}`),
    history: (id, params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
      });
      const str = qs.toString();
      return request(`/customers/${encodeURIComponent(id)}/history${str ? `?${str}` : ''}`);
    },
    create: (body) => request('/customers', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/customers/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) }),
    remove: (id) => request(`/customers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    recordPayment: (id, body) =>
      request(`/customers/${encodeURIComponent(id)}/payments`, { method: 'POST', body: JSON.stringify(body) }),
    editPayment: (id, paymentId, body) =>
      request(`/customers/${encodeURIComponent(id)}/payments/${encodeURIComponent(paymentId)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    voidPayment: (id, paymentId, body) =>
      request(`/customers/${encodeURIComponent(id)}/payments/${encodeURIComponent(paymentId)}/void`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    recordAdjustment: (id, body) =>
      request(`/customers/${encodeURIComponent(id)}/adjustments`, { method: 'POST', body: JSON.stringify(body) }),
    redeemPoints: (id, body) =>
      request(`/customers/${encodeURIComponent(id)}/redeem-points`, { method: 'POST', body: JSON.stringify(body) }),
    statementPdfUrl: (id, download = true, extra = {}) => {
      const qs = new URLSearchParams({ paper: extra.paper || 'a4', download: download ? '1' : '0' });
      if (extra.from) qs.set('from', extra.from);
      if (extra.to) qs.set('to', extra.to);
      return `${API_BASE}/print/pdf/customer/${encodeURIComponent(id)}?${qs.toString()}`;
    },
    paymentReceiptPdfUrl: (paymentId, paper = 'thermal_80', download = true) =>
      `${API_BASE}/print/pdf/payment/customer/${encodeURIComponent(paymentId)}?paper=${encodeURIComponent(paper)}&download=${download ? '1' : '0'}`,
  },

  templates: {
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/templates${qs ? `?${qs}` : ''}`);
    },
    create: (body) => request('/templates', { method: 'POST', body: JSON.stringify(body) }),
    remove: (id) => request(`/templates/${id}`, { method: 'DELETE' }),
  },

  invoiceTemplates: {
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/invoice-templates${qs ? `?${qs}` : ''}`);
    },
    create: (body) => request('/invoice-templates', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/invoice-templates/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) }),
    remove: (id) => request(`/invoice-templates/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    setDefaults: (body) => request('/invoice-templates/defaults', { method: 'PUT', body: JSON.stringify(body) }),
  },

  customDocuments: {
    list: (params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, v);
      });
      const str = qs.toString();
      return request(`/custom-documents${str ? `?${str}` : ''}`);
    },
    get: (id) => request(`/custom-documents/${encodeURIComponent(id)}`),
    lowStockSuggestions: () => request('/custom-documents/low-stock-suggestions'),
    create: (body) => request('/custom-documents', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/custom-documents/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) }),
    setStatus: (id, status) => request(`/custom-documents/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    toggleItemCheck: (id, itemId, checked) =>
      request(`/custom-documents/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}/check`, {
        method: 'PATCH',
        body: JSON.stringify({ checked }),
      }),
    duplicate: (id) => request(`/custom-documents/${encodeURIComponent(id)}/duplicate`, { method: 'POST' }),
    convertToInvoice: (id, body = {}) =>
      request(`/custom-documents/${encodeURIComponent(id)}/convert-to-invoice`, { method: 'POST', body: JSON.stringify(body) }),
    convertToPurchase: (id, body = {}) =>
      request(`/custom-documents/${encodeURIComponent(id)}/convert-to-purchase`, { method: 'POST', body: JSON.stringify(body) }),
    remove: (id) => request(`/custom-documents/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },

  print: {
    printers: () => request('/print/printers'),
    getSettings: () => request('/print/settings'),
    saveSettings: (body) => request('/print/settings', { method: 'PUT', body: JSON.stringify(body) }),
    jobs: (limit = 25) => request(`/print/jobs?limit=${limit}`),
    retryJob: (id) => request(`/print/jobs/${id}/retry`, { method: 'POST' }),
    clearJobs: () => request('/print/jobs', { method: 'DELETE' }),
    printInvoices: (body) => request('/print/invoice', { method: 'POST', body: JSON.stringify(body) }),
    printCustomDocument: (body) => request('/print/custom', { method: 'POST', body: JSON.stringify(body) }),
    printZReport: (body) => request('/print/zreport', { method: 'POST', body: JSON.stringify(body) }),
    printLabels: (body) => request('/print/labels', { method: 'POST', body: JSON.stringify(body) }),
    testPrint: (body = {}) => request('/print/test', { method: 'POST', body: JSON.stringify(body) }),
    previewSavePath: (params = {}) => {
      const qs = new URLSearchParams();
      if (params.ids) qs.set('ids', Array.isArray(params.ids) ? params.ids.join(',') : params.ids);
      if (params.ext) qs.set('ext', params.ext);
      if (params.format) qs.set('format', params.format);
      if (params.reportLabel) qs.set('reportLabel', params.reportLabel);
      if (params.folder !== undefined && params.folder !== null) qs.set('folder', params.folder);
      return request(`/print/save-preview?${qs.toString()}`);
    },
    previewCustomSavePath: (params = {}) => {
      const qs = new URLSearchParams();
      if (params.id) qs.set('id', params.id);
      if (params.ext) qs.set('ext', params.ext);
      if (params.format) qs.set('format', params.format);
      if (params.folder !== undefined && params.folder !== null) qs.set('folder', params.folder);
      return request(`/print/save-preview-custom?${qs.toString()}`);
    },
    exportDocument: (body) => request('/print/export', { method: 'POST', body: JSON.stringify(body) }),
    exportCustomDocument: (body) => request('/print/export-custom', { method: 'POST', body: JSON.stringify(body) }),
    invoicePdfUrl: (ids, paper = 'thermal_80', download = true, lang = '', extra = {}) => {
      const qs = new URLSearchParams();
      qs.set('ids', ids.join(','));
      qs.set('paper', paper);
      qs.set('download', download ? '1' : '0');
      if (lang) qs.set('lang', lang);
      if (extra.templateId) qs.set('templateId', extra.templateId);
      if (extra.orientation) qs.set('orientation', extra.orientation);
      if (extra.margins) qs.set('margins', JSON.stringify(extra.margins));
      if (extra.scale) qs.set('scale', JSON.stringify(extra.scale));
      if (extra.reportLabel) qs.set('reportLabel', extra.reportLabel);
      return `${API_BASE}/print/pdf/invoice/${encodeURIComponent(ids[0])}?${qs.toString()}`;
    },
    customPdfUrl: (id, paper = 'a4', download = true, lang = '', extra = {}) => {
      const qs = new URLSearchParams();
      qs.set('paper', paper);
      qs.set('download', download ? '1' : '0');
      if (lang) qs.set('lang', lang);
      if (extra.templateId) qs.set('templateId', extra.templateId);
      if (extra.orientation) qs.set('orientation', extra.orientation);
      if (extra.margins) qs.set('margins', JSON.stringify(extra.margins));
      if (extra.scale) qs.set('scale', JSON.stringify(extra.scale));
      return `${API_BASE}/print/pdf/custom/${encodeURIComponent(id)}?${qs.toString()}`;
    },
    zreportPdfUrl: (date, paper = 'thermal_80', download = true) =>
      `${API_BASE}/print/pdf/zreport?date=${encodeURIComponent(date)}&paper=${encodeURIComponent(paper)}&download=${download ? 1 : 0}`,
    labelsPdfUrl: (itemsSpec, paper = 'label_58x30', download = true, extra = {}) => {
      const qs = new URLSearchParams({
        items: itemsSpec,
        paper,
        download: download ? '1' : '0',
      });
      if (extra.widthMm) qs.set('w', String(extra.widthMm));
      if (extra.heightMm) qs.set('h', String(extra.heightMm));
      return `${API_BASE}/print/pdf/labels?${qs.toString()}`;
    },
    promoPosterPdfUrl: (params = {}, download = true) => {
      const qs = new URLSearchParams({ download: download ? '1' : '0' });
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
      });
      return `${API_BASE}/print/pdf/promo-poster?${qs.toString()}`;
    },
    stockReportPdfUrl: (scope = 'all', download = true) =>
      `${API_BASE}/print/pdf/stock-report?scope=${encodeURIComponent(scope)}&download=${download ? 1 : 0}`,
    jobFileUrl: (id) => `${API_BASE}/print/jobs/${encodeURIComponent(id)}/file`,
    downloadPdf: downloadAuthorizedFile,
  },
};
