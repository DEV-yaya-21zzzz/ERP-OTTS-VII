'use strict';

/**
 * Shared fiscal, local-calendar date, and tax calculation utilities for ERP-OTTS.
 * NOTE: Algerian Timbre Fiscal and IFU rules should always be verified with a certified accountant.
 */

function toLocalIsoDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toLocalMonthPrefix(date = new Date()) {
  return toLocalIsoDate(date).slice(0, 7);
}

/**
 * Algerian Cash Timbre Fiscal (droit de timbre de quittance) bareme helper.
 * Applies strictly to cash settlements when TTC > 300 DZD; excluded from TVA base.
 * Rates per 100 DZD slice (rounded up): 1 DA (<=30k), 1.5 DA (<=100k), 2 DA (>100k), min 5 DA.
 */
function calculateCashTimbre(ttcAmount, paymentMethod, enabled) {
  if (!enabled || paymentMethod !== 'cash') return 0;
  const ttc = Number(ttcAmount) || 0;
  if (ttc <= 300) return 0;

  const slices = Math.ceil(ttc / 100);
  let rate = 1;
  if (ttc > 100000) rate = 2;
  else if (ttc > 30000) rate = 1.5;

  const raw = Math.round(slices * rate * 100) / 100;
  return Math.max(5, raw);
}

function roundMoney(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function moneyToCentimes(n) {
  return Math.round((Number(n) || 0) * 100);
}

function centimesToMoney(c) {
  return Math.round(Number(c) || 0) / 100;
}

const DEFAULT_APP_SETTINGS = {
  theme: 'light',
  palette: 'otts',
  radius: 'medium',
  fontScale: 'md',
  language: 'ar',
  currency: 'dzd-ar',
  lowStockThreshold: 5,
  expiryWarningDays: 30,
  stagnantDays: 60,
  invoicePrefix: 'INV',
  taxRegime: 'reel',
  taxRate: 0,
  enableTimbreFiscal: false,
  invoiceDocLang: 'ar',
  barcodeSound: true,
  maxDiscountPercent: 100,
  allowNegativeStock: false,
  requireOpenShift: false,
  showQuickServicesBar: true,
  enableCustomerCredit: true,
  loyaltyPointsPerDzd: 100,
  sidebarCollapsedDefault: false,
  sidebarDefaultMode: 'mini',
  sidebarMiniStyle: 'grid-dock',
  sidebarBlurLevel: 'medium',
  sidebarIconStyle: 'fill',
  showStatusIndicator: true,
  lowStockAlerts: true,
  compactCards: false,
  closeToTray: true,
  enableCustomerDisplay: true,
  enableLanAccess: false,
  autoBackupCount: 7,
  externalBackupFolder: '',
  invoicesFolder: '',
  invoicesFolderConfigured: false,
  defaultInvoiceTemplates: {
    daily: 'modern-apple-gallery',
    pos: 'thermal-classic-80',
    devis: 'devis-proforma-sky',
    wholesale_prep: 'wholesale-prep-checklist',
    wholesale_client: 'wholesale-b2b-orange',
    customer_invoice: 'dz-dgi-classic-blue',
  },
};

function sanitizeAppSettings(raw = {}, current = DEFAULT_APP_SETTINGS) {
  const merged = { ...DEFAULT_APP_SETTINGS, ...current, ...raw };
  const palette = ['otts', 'apple', 'royal', 'emerald', 'petrol'].includes(merged.palette)
    ? merged.palette
    : 'otts';
  const theme = merged.theme === 'dark' ? 'dark' : 'light';
  const radius = ['sharp', 'medium', 'pill'].includes(merged.radius) ? merged.radius : 'medium';
  const fontScale = ['sm', 'md', 'lg'].includes(merged.fontScale) ? merged.fontScale : 'md';
  const language = ['ar', 'fr', 'en'].includes(merged.language) ? merged.language : 'ar';
  const currency = merged.currency === 'dzd-code' ? 'dzd-code' : 'dzd-ar';
  const taxRegime = merged.taxRegime === 'ifu' ? 'ifu' : 'reel';
  const invoiceDocLang = ['ar', 'fr', 'bilingual'].includes(merged.invoiceDocLang)
    ? merged.invoiceDocLang
    : 'ar';

  const lowStockThreshold = Math.min(10000, Math.max(1, Math.round(Number(merged.lowStockThreshold) || 5)));
  const expiryWarningDays = Math.min(365, Math.max(1, Math.round(Number(merged.expiryWarningDays) || 30)));
  const stagnantDays = Math.min(365, Math.max(1, Math.round(Number(merged.stagnantDays) || 60)));
  const rawPrefix = String(merged.invoicePrefix || 'INV')
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 10);
  const invoicePrefix = rawPrefix || 'INV';
  const rawTax = Number(merged.taxRate);
  const taxRate =
    taxRegime === 'ifu'
      ? 0
      : Number.isFinite(rawTax)
        ? Math.min(100, Math.max(0, Math.round(rawTax * 100) / 100))
        : 0;
  const rawDiscountCap = Number(merged.maxDiscountPercent);
  const maxDiscountPercent = Number.isFinite(rawDiscountCap)
    ? Math.min(100, Math.max(0, Math.round(rawDiscountCap)))
    : 100;
  const loyaltyPointsPerDzd = Math.min(
    100000,
    Math.max(0, Math.round(Number(merged.loyaltyPointsPerDzd ?? 100) || 0))
  );
  const autoBackupCount = Math.min(30, Math.max(0, Math.round(Number(merged.autoBackupCount ?? 7) || 0)));
  const rawInvoicesFolder = typeof merged.invoicesFolder === 'string'
    ? merged.invoicesFolder.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 500)
    : '';
  const invoicesFolderConfigured = merged.invoicesFolderConfigured !== undefined
    ? !!merged.invoicesFolderConfigured
    : Boolean(rawInvoicesFolder);

  const rawTplDefaults =
    merged.defaultInvoiceTemplates && typeof merged.defaultInvoiceTemplates === 'object'
      ? merged.defaultInvoiceTemplates
      : {};
  const defaultInvoiceTemplates = {};
  for (const [k, fallbackId] of Object.entries(DEFAULT_APP_SETTINGS.defaultInvoiceTemplates)) {
    const val = typeof rawTplDefaults[k] === 'string' ? rawTplDefaults[k].trim().slice(0, 80) : '';
    defaultInvoiceTemplates[k] = val && /^[A-Za-z0-9_-]+$/.test(val) ? val : fallbackId;
  }

  return {
    theme,
    palette,
    radius,
    fontScale,
    language,
    currency,
    lowStockThreshold,
    expiryWarningDays,
    stagnantDays,
    invoicePrefix,
    taxRegime,
    taxRate,
    enableTimbreFiscal: !!merged.enableTimbreFiscal,
    invoiceDocLang,
    barcodeSound: !!merged.barcodeSound,
    maxDiscountPercent,
    allowNegativeStock: !!merged.allowNegativeStock,
    requireOpenShift: !!merged.requireOpenShift,
    showQuickServicesBar: merged.showQuickServicesBar !== false,
    enableCustomerCredit: merged.enableCustomerCredit !== false,
    loyaltyPointsPerDzd,
    sidebarCollapsedDefault: !!merged.sidebarCollapsedDefault,
    sidebarDefaultMode: ['expanded', 'mini', 'hidden'].includes(merged.sidebarDefaultMode)
      ? merged.sidebarDefaultMode
      : merged.sidebarCollapsedDefault
        ? 'hidden'
        : 'mini',
    sidebarMiniStyle: ['grid-dock', 'capsule', 'islands'].includes(merged.sidebarMiniStyle)
      ? merged.sidebarMiniStyle
      : 'grid-dock',
    sidebarBlurLevel: ['none', 'light', 'medium'].includes(merged.sidebarBlurLevel)
      ? merged.sidebarBlurLevel
      : 'medium',
    sidebarIconStyle: ['fill', 'stroke'].includes(merged.sidebarIconStyle)
      ? merged.sidebarIconStyle
      : 'fill',
    showStatusIndicator: merged.showStatusIndicator !== false,
    lowStockAlerts: !!merged.lowStockAlerts,
    compactCards: !!merged.compactCards,
    closeToTray: merged.closeToTray !== false,
    enableCustomerDisplay: merged.enableCustomerDisplay !== false,
    enableLanAccess: merged.enableLanAccess === true,
    autoBackupCount,
    externalBackupFolder: String(merged.externalBackupFolder || '').trim().slice(0, 512),
    invoicesFolder: rawInvoicesFolder,
    invoicesFolderConfigured,
    defaultInvoiceTemplates,
  };
}

module.exports = {
  DEFAULT_APP_SETTINGS,
  calculateCashTimbre,
  roundMoney,
  moneyToCentimes,
  centimesToMoney,
  sanitizeAppSettings,
  toLocalIsoDate,
  toLocalMonthPrefix,
};
