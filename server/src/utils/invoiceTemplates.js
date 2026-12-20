'use strict';

/**
 * Single source of truth for the 24 built-in invoice design templates,
 * default mappings per document type, and strict allowlist sanitization.
 *
 * NOTE: Keep built-in preset configs free of raw HTML/CSS; both the React
 * preview renderer and the standalone PDFKit engine consume these exact keys.
 */

const TEMPLATE_DOC_TYPES = [
  'daily',
  'pos',
  'devis',
  'wholesale_prep',
  'wholesale_client',
  'customer_invoice',
];

const TEMPLATE_CATEGORIES = ['b2b', 'modern', 'devis', 'wholesale', 'thermal'];

const PAPER_SIZES = ['a4', 'a5', 'a6', 'letter', 'thermal_80', 'thermal_58'];

const LAYOUT_VARIANTS = [
  'classic-boxed',
  'modern-minimal',
  'split-banner',
  'sidebar-accent',
  'striped-ledger',
  'compact-grid',
  'official-framed',
  'thermal-standard',
  'thermal-boxed',
];

const HEADER_STYLES = [
  'split',
  'centered',
  'banner-solid',
  'banner-tint',
  'minimal-line',
  'logo-left-title-right',
  'thermal-compact',
];

const TABLE_STYLES = [
  'bordered',
  'striped',
  'minimal-horizontal',
  'header-solid',
  'header-tint',
  'grid-compact',
];

const DEFAULT_INVOICE_TEMPLATES = {
  daily: 'modern-apple-gallery',
  pos: 'thermal-classic-80',
  devis: 'devis-proforma-sky',
  wholesale_prep: 'wholesale-prep-checklist',
  wholesale_client: 'wholesale-b2b-orange',
  customer_invoice: 'dz-dgi-classic-blue',
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const BASE_A4_CONFIG = {
  supportedPapers: ['a4', 'a5', 'a6', 'letter'],
  defaultPaper: 'a4',
  layoutVariant: 'classic-boxed',
  headerStyle: 'split',
  tableStyle: 'bordered',
  primaryColor: '#0066cc',
  accentColor: '#eff6ff',
  headerTextColor: '#ffffff',
  borderColor: '#cbd5e1',
  badgeBg: '#e0f2fe',
  textColor: '#0f172a',
  mutedTextColor: '#475569',
  fontScale: 1,
  showLogo: true,
  showLegalIds: true,
  showCustomerFiscal: true,
  showUnitColumn: true,
  showSkuColumn: false,
  showBrandLogos: true,
  showTaxBreakdown: true,
  showAmountInWords: true,
  showPaymentBlock: true,
  showSignatureBox: true,
  showStampBox: true,
  showValidityBanner: false,
  showBudgetBar: false,
  showChecklistColumn: false,
  showBarcodeRef: true,
  showIntegrityFooter: true,
  watermarkText: '',
  customHeaderNote: '',
  customFooterText: '',
};

const BASE_THERMAL_CONFIG = {
  ...BASE_A4_CONFIG,
  supportedPapers: ['thermal_80', 'thermal_58'],
  defaultPaper: 'thermal_80',
  layoutVariant: 'thermal-standard',
  headerStyle: 'thermal-compact',
  tableStyle: 'minimal-horizontal',
  showLegalIds: false,
  showCustomerFiscal: false,
  showUnitColumn: false,
  showSkuColumn: false,
  showAmountInWords: false,
  showSignatureBox: false,
  showStampBox: false,
  showValidityBanner: false,
  showBudgetBar: false,
  showChecklistColumn: false,
  showBarcodeRef: true,
  showIntegrityFooter: true,
  fontScale: 1,
};

function makePreset(meta, overrides = {}) {
  const isThermal = meta.category === 'thermal';
  const base = isThermal ? BASE_THERMAL_CONFIG : BASE_A4_CONFIG;
  return {
    id: meta.id,
    base_preset_id: meta.id,
    name: meta.nameAr,
    nameAr: meta.nameAr,
    nameFr: meta.nameFr,
    nameEn: meta.nameEn,
    descriptionAr: meta.descriptionAr,
    category: meta.category,
    is_builtin: true,
    config: {
      ...base,
      ...overrides,
    },
  };
}

const BUILTIN_TEMPLATE_PRESETS = [
  // ── A. Official Algerian B2B / DGI (6 templates) ──────────────────────────
  makePreset(
    {
      id: 'dz-dgi-classic-blue',
      nameAr: 'الكلاسيكي الرسمي (أزرق إداري)',
      nameFr: 'Classique DGI Bleu',
      nameEn: 'Classic DGI Blue',
      descriptionAr: 'فاتورة جزائرية رسمية متكاملة مع RC/NIF/NIS/AI وTVA والمبلغ بالحروف وخانتي الختم والتوقيع.',
      category: 'b2b',
    },
    {
      layoutVariant: 'classic-boxed',
      headerStyle: 'split',
      tableStyle: 'bordered',
      primaryColor: '#1d4ed8',
      accentColor: '#eff6ff',
      borderColor: '#cbd5e1',
      badgeBg: '#dbeafe',
      showSkuColumn: false,
      showUnitColumn: true,
    }
  ),
  makePreset(
    {
      id: 'dz-dgi-navy-framed',
      nameAr: 'المؤطّر المؤسسي (كحلي)',
      nameFr: 'Cadre Officiel Marine',
      nameEn: 'Official Navy Framed',
      descriptionAr: 'إطار رسمي كامل مع ترويسة كحلية فخمة ومناسبة للشركات (SARL / EURL / SPA).',
      category: 'b2b',
    },
    {
      layoutVariant: 'official-framed',
      headerStyle: 'banner-solid',
      tableStyle: 'header-solid',
      primaryColor: '#0f2744',
      accentColor: '#f1f5f9',
      headerTextColor: '#ffffff',
      borderColor: '#94a3b8',
      badgeBg: '#e2e8f0',
      showSkuColumn: true,
    }
  ),
  makePreset(
    {
      id: 'dz-dgi-slate-bilingual',
      nameAr: 'ثنائي اللغة المزدوج (AR/FR)',
      nameFr: 'Bilingue AR/FR Ardoise',
      nameEn: 'Bilingual Slate AR/FR',
      descriptionAr: 'جدول شبكي واضح يدعم التسميات المزدوجة العربية والفرنسية للملفات المحاسبية.',
      category: 'b2b',
    },
    {
      layoutVariant: 'striped-ledger',
      headerStyle: 'logo-left-title-right',
      tableStyle: 'striped',
      primaryColor: '#334155',
      accentColor: '#f8fafc',
      borderColor: '#cbd5e1',
      badgeBg: '#e2e8f0',
      showSkuColumn: true,
    }
  ),
  makePreset(
    {
      id: 'dz-dgi-emerald-corp',
      nameAr: 'الشركات التجاري (زمردي)',
      nameFr: 'Entreprise Émeraude',
      nameEn: 'Emerald Corporate',
      descriptionAr: 'تصميم تجاري رصين باللون الزمردي مع شريط علوي هادئ ومربع توقيع واضح.',
      category: 'b2b',
    },
    {
      layoutVariant: 'split-banner',
      headerStyle: 'banner-tint',
      tableStyle: 'header-tint',
      primaryColor: '#047857',
      accentColor: '#ecfdf5',
      headerTextColor: '#065f46',
      borderColor: '#a7f3d0',
      badgeBg: '#d1fae5',
    }
  ),
  makePreset(
    {
      id: 'dz-dgi-charcoal-formal',
      nameAr: 'الرسمي الاقتصادي (فحمي)',
      nameFr: 'Formel Éco Charbon',
      nameEn: 'Formal Eco Charcoal',
      descriptionAr: 'مصمم لطباعة الليزر بالأبيض والأسود بأقل استهلاك للحبر ووضوح فائق.',
      category: 'b2b',
    },
    {
      layoutVariant: 'classic-boxed',
      headerStyle: 'minimal-line',
      tableStyle: 'bordered',
      primaryColor: '#18181b',
      accentColor: '#f4f4f5',
      headerTextColor: '#ffffff',
      borderColor: '#a1a1aa',
      badgeBg: '#e4e4e7',
    }
  ),
  makePreset(
    {
      id: 'dz-dgi-burgundy-exec',
      nameAr: 'التنفيذي الفاخر (عنّابي)',
      nameFr: 'Exécutif Bordeaux',
      nameEn: 'Executive Burgundy',
      descriptionAr: 'طابع تنفيذي متميز مع شريط عنّابي وتفاصيل جبائية مرتبة بدقة.',
      category: 'b2b',
    },
    {
      layoutVariant: 'sidebar-accent',
      headerStyle: 'split',
      tableStyle: 'header-solid',
      primaryColor: '#881337',
      accentColor: '#fff1f2',
      headerTextColor: '#ffffff',
      borderColor: '#fecdd3',
      badgeBg: '#ffe4e6',
    }
  ),

  // ── B. Modern & Minimal / Apple Gallery (6 templates) ────────────────────
  makePreset(
    {
      id: 'modern-apple-gallery',
      nameAr: 'Apple Gallery (القياسي)',
      nameFr: 'Apple Gallery Minimal',
      nameEn: 'Apple Gallery Minimal',
      descriptionAr: 'أبيض نقي مع أزرق التفاعل #0066cc وخطوط رفيعة بدون ضوضاء بصرية.',
      category: 'modern',
    },
    {
      layoutVariant: 'modern-minimal',
      headerStyle: 'minimal-line',
      tableStyle: 'minimal-horizontal',
      primaryColor: '#0066cc',
      accentColor: '#f5f5f7',
      borderColor: '#e2e8f0',
      badgeBg: '#e8f1fc',
      showStampBox: false,
      showSignatureBox: true,
    }
  ),
  makePreset(
    {
      id: 'modern-minimal-mono',
      nameAr: 'المينيمال الأحادي',
      nameFr: 'Minimaliste Monochrome',
      nameEn: 'Minimal Monochrome',
      descriptionAr: 'تصميم عصري هادئ بدرجات الرمادي والأسود مثالي للمحلات العصرية والخدمات.',
      category: 'modern',
    },
    {
      layoutVariant: 'modern-minimal',
      headerStyle: 'centered',
      tableStyle: 'minimal-horizontal',
      primaryColor: '#111827',
      accentColor: '#f9fafb',
      borderColor: '#e5e7eb',
      badgeBg: '#f3f4f6',
      showStampBox: false,
      showSignatureBox: false,
    }
  ),
  makePreset(
    {
      id: 'modern-teal-ribbon',
      nameAr: 'الشريط البترولي',
      nameFr: 'Ruban Pétrole',
      nameEn: 'Petrol Ribbon',
      descriptionAr: 'عمود جانبي ملوّن باللون البترولي يعطي هوية حديثة ومميزة للفاتورة.',
      category: 'modern',
    },
    {
      layoutVariant: 'sidebar-accent',
      headerStyle: 'split',
      tableStyle: 'striped',
      primaryColor: '#0f766e',
      accentColor: '#f0fdfa',
      borderColor: '#99f6e4',
      badgeBg: '#ccfbf1',
    }
  ),
  makePreset(
    {
      id: 'modern-indigo-card',
      nameAr: 'البطاقات الحديثة (نيلي)',
      nameFr: 'Cartes Indigo Moderne',
      nameEn: 'Modern Indigo Cards',
      descriptionAr: 'بطاقات مرتبة لمعلومات الزبون والإجماليات مع لون نيلي مريح للعين.',
      category: 'modern',
    },
    {
      layoutVariant: 'split-banner',
      headerStyle: 'banner-solid',
      tableStyle: 'header-tint',
      primaryColor: '#4338ca',
      accentColor: '#eef2ff',
      headerTextColor: '#ffffff',
      borderColor: '#c7d2fe',
      badgeBg: '#e0e7ff',
    }
  ),
  makePreset(
    {
      id: 'modern-warm-sand',
      nameAr: 'الرملي الهادئ',
      nameFr: 'Sable Chaleureux',
      nameEn: 'Warm Sand Studio',
      descriptionAr: 'ألوان دافئة متوازنة تناسب محلات الألبسة، الديكور، والعطور.',
      category: 'modern',
    },
    {
      layoutVariant: 'modern-minimal',
      headerStyle: 'centered',
      tableStyle: 'striped',
      primaryColor: '#92400e',
      accentColor: '#fffbeb',
      borderColor: '#fde68a',
      badgeBg: '#fef3c7',
      showStampBox: false,
    }
  ),
  makePreset(
    {
      id: 'modern-compact-a5',
      nameAr: 'المدمج السريع (A5 / A6)',
      nameFr: 'Compact Express A5/A6',
      nameEn: 'Compact Express A5/A6',
      descriptionAr: 'مصمم لورق نصف صفحة A5 أو A6 لطباعة سريعة وموفرة للورق.',
      category: 'modern',
    },
    {
      defaultPaper: 'a5',
      layoutVariant: 'compact-grid',
      headerStyle: 'logo-left-title-right',
      tableStyle: 'grid-compact',
      primaryColor: '#2563eb',
      accentColor: '#eff6ff',
      borderColor: '#cbd5e1',
      badgeBg: '#dbeafe',
      fontScale: 0.9,
      showStampBox: false,
      showAmountInWords: false,
    }
  ),

  // ── C. Quotes / Devis / Proforma (4 templates) ───────────────────────────
  makePreset(
    {
      id: 'devis-proforma-sky',
      nameAr: 'عرض سعر سماوي (Proforma)',
      nameFr: 'Devis Proforma Azur',
      nameEn: 'Proforma Quote Sky',
      descriptionAr: 'مخصص للدوفيز مع شارة صلاحية العرض، مقارنة الأسعار، والإجمالي الكامل بوضوح.',
      category: 'devis',
    },
    {
      layoutVariant: 'split-banner',
      headerStyle: 'banner-solid',
      tableStyle: 'header-tint',
      primaryColor: '#0284c7',
      accentColor: '#f0f9ff',
      headerTextColor: '#ffffff',
      borderColor: '#bae6fd',
      badgeBg: '#e0f2fe',
      showValidityBanner: true,
      watermarkText: 'DEVIS',
      customHeaderNote: 'عرض سعر تقديري — لا يُعد فاتورة بيع نهائية',
      showPaymentBlock: false,
    }
  ),
  makePreset(
    {
      id: 'devis-estimate-amber',
      nameAr: 'تسعيرة تقديرية ذهبية',
      nameFr: 'Estimation Ambre',
      nameEn: 'Estimate Amber',
      descriptionAr: 'تُبرز للمشتري التكلفة النهائية الكاملة (La paie complet) وشروط الدفع والتسليم.',
      category: 'devis',
    },
    {
      layoutVariant: 'classic-boxed',
      headerStyle: 'banner-tint',
      tableStyle: 'striped',
      primaryColor: '#b45309',
      accentColor: '#fffbeb',
      headerTextColor: '#92400e',
      borderColor: '#fcd34d',
      badgeBg: '#fef3c7',
      showValidityBanner: true,
      showPaymentBlock: false,
      watermarkText: 'PROFORMA',
      customFooterText: 'الأسعار قابلة للتعديل بعد انتهاء مدة صلاحية العرض.',
    }
  ),
  makePreset(
    {
      id: 'devis-technical-grid',
      nameAr: 'دوفيز تقني مفصّل',
      nameFr: 'Devis Technique Détaillé',
      nameEn: 'Detailed Technical Quote',
      descriptionAr: 'جدول مفصل مع عمود الرمز SKU والوحدة والكمية لعروض الشركات والمشاريع.',
      category: 'devis',
    },
    {
      layoutVariant: 'official-framed',
      headerStyle: 'logo-left-title-right',
      tableStyle: 'bordered',
      primaryColor: '#1e3a8a',
      accentColor: '#eff6ff',
      borderColor: '#93c5fd',
      badgeBg: '#dbeafe',
      showSkuColumn: true,
      showUnitColumn: true,
      showValidityBanner: true,
      showPaymentBlock: false,
    }
  ),
  makePreset(
    {
      id: 'devis-minimal-clean',
      nameAr: 'دوفيز عصري مختصر (واتساب)',
      nameFr: 'Devis Rapide Partage',
      nameEn: 'Clean Shareable Quote',
      descriptionAr: 'مثالي للتصدير كصورة PNG أو PDF وإرسالها مباشرة للزبون عبر الهاتف.',
      category: 'devis',
    },
    {
      defaultPaper: 'a5',
      layoutVariant: 'modern-minimal',
      headerStyle: 'minimal-line',
      tableStyle: 'minimal-horizontal',
      primaryColor: '#0369a1',
      accentColor: '#f0f9ff',
      borderColor: '#cbd5e1',
      badgeBg: '#e0f2fe',
      showLegalIds: false,
      showCustomerFiscal: false,
      showStampBox: false,
      showSignatureBox: false,
      showAmountInWords: false,
      showPaymentBlock: false,
      showValidityBanner: true,
      showIntegrityFooter: false,
    }
  ),

  // ── D. Wholesale & Prep Orders (4 templates) ─────────────────────────────
  makePreset(
    {
      id: 'wholesale-prep-checklist',
      nameAr: 'ورقة تجهيز شراء من الجملة',
      nameFr: 'Liste Préparation Gros',
      nameEn: 'Wholesale Prep Checklist',
      descriptionAr: 'تتضمن خانات مراجعة [ ] وشريط الميزانية المتوقعة والمنطقة قبل الخروج للتبضّع.',
      category: 'wholesale',
    },
    {
      layoutVariant: 'striped-ledger',
      headerStyle: 'banner-solid',
      tableStyle: 'bordered',
      primaryColor: '#4f46e5',
      accentColor: '#eef2ff',
      headerTextColor: '#ffffff',
      borderColor: '#c7d2fe',
      badgeBg: '#e0e7ff',
      showChecklistColumn: true,
      showBudgetBar: true,
      showSkuColumn: true,
      showLegalIds: false,
      showCustomerFiscal: false,
      showAmountInWords: false,
      showPaymentBlock: false,
      showStampBox: false,
      watermarkText: 'PREP GROS',
      customHeaderNote: 'قائمة تحضير مشتريات الجملة قبل الخروج للمنطقة',
    }
  ),
  makePreset(
    {
      id: 'wholesale-order-ledger',
      nameAr: 'دفتر طلبية جملة (صفوف مضغوطة)',
      nameFr: 'Registre Commande Gros',
      nameEn: 'Wholesale Order Ledger',
      descriptionAr: 'تخطيط مضغوط يستوعب عدداً كبيراً من الأصناف في صفحة واحدة للمشتريات الضخمة.',
      category: 'wholesale',
    },
    {
      layoutVariant: 'compact-grid',
      headerStyle: 'minimal-line',
      tableStyle: 'grid-compact',
      primaryColor: '#0f766e',
      accentColor: '#f0fdfa',
      borderColor: '#99f6e4',
      badgeBg: '#ccfbf1',
      fontScale: 0.9,
      showChecklistColumn: true,
      showBudgetBar: true,
      showSkuColumn: true,
      showBrandLogos: false,
      showAmountInWords: false,
      showStampBox: false,
    }
  ),
  makePreset(
    {
      id: 'wholesale-b2b-orange',
      nameAr: 'فاتورة جملة باسم الزبون',
      nameFr: 'Facture de Gros Client',
      nameEn: 'Client Wholesale Invoice',
      descriptionAr: 'فاتورة مخصصة لزبائن الجملة ونصف الجملة بلون برتقالي واضح وتفاصيل ضريبية كاملة.',
      category: 'wholesale',
    },
    {
      layoutVariant: 'classic-boxed',
      headerStyle: 'banner-solid',
      tableStyle: 'header-solid',
      primaryColor: '#c2410c',
      accentColor: '#fff7ed',
      headerTextColor: '#ffffff',
      borderColor: '#fdba74',
      badgeBg: '#ffedd5',
      showSkuColumn: true,
      showUnitColumn: true,
      watermarkText: 'GROS',
    }
  ),
  makePreset(
    {
      id: 'wholesale-dispatch-note',
      nameAr: 'وصل تسليم سلع الجملة (BL)',
      nameFr: 'Bon de Livraison Gros',
      nameEn: 'Wholesale Dispatch Note',
      descriptionAr: 'وصل تسليم وإخراج بضاعة مع خانات توقيع المجهّز والسائق والمستلم.',
      category: 'wholesale',
    },
    {
      layoutVariant: 'official-framed',
      headerStyle: 'logo-left-title-right',
      tableStyle: 'striped',
      primaryColor: '#475569',
      accentColor: '#f8fafc',
      borderColor: '#94a3b8',
      badgeBg: '#e2e8f0',
      showUnitColumn: true,
      showSignatureBox: true,
      showStampBox: true,
      customFooterText: 'تم تسليم البضاعة المذكورة أعلاه بحالة سليمة وبكامل العدد.',
    }
  ),

  // ── E. Thermal Receipts (4 templates — 80mm / 58mm) ──────────────────────
  makePreset(
    {
      id: 'thermal-classic-80',
      nameAr: 'حراري كلاسيكي 80mm',
      nameFr: 'Ticket Thermique 80mm',
      nameEn: 'Thermal Classic 80mm',
      descriptionAr: 'وصل نقطة البيع القياسي مع الشعار وجدول واضح وباركود مرجعي.',
      category: 'thermal',
    },
    {
      defaultPaper: 'thermal_80',
      layoutVariant: 'thermal-standard',
      headerStyle: 'thermal-compact',
      tableStyle: 'minimal-horizontal',
      primaryColor: '#0f172a',
      accentColor: '#f1f5f9',
      borderColor: '#cbd5e1',
    }
  ),
  makePreset(
    {
      id: 'thermal-compact-58',
      nameAr: 'حراري اقتصادي 58mm',
      nameFr: 'Ticket Compact 58mm',
      nameEn: 'Thermal Compact 58mm',
      descriptionAr: 'تصميم مضغوط للرول الصغير 58mm مع توفير أقصى في طول الورق.',
      category: 'thermal',
    },
    {
      defaultPaper: 'thermal_58',
      layoutVariant: 'thermal-standard',
      headerStyle: 'thermal-compact',
      tableStyle: 'minimal-horizontal',
      primaryColor: '#0f172a',
      accentColor: '#f8fafc',
      borderColor: '#cbd5e1',
      fontScale: 0.9,
      showBrandLogos: false,
      showBarcodeRef: false,
      showIntegrityFooter: false,
    }
  ),
  makePreset(
    {
      id: 'thermal-boxed-bold',
      nameAr: 'حراري مؤطّر واضح',
      nameFr: 'Ticket Encadré Net',
      nameEn: 'Thermal Boxed Bold',
      descriptionAr: 'فواصل مزدوجة وإطار واضح حول الإجمالي لتسهيل القراءة السريعة.',
      category: 'thermal',
    },
    {
      defaultPaper: 'thermal_80',
      layoutVariant: 'thermal-boxed',
      headerStyle: 'centered',
      tableStyle: 'bordered',
      primaryColor: '#0f172a',
      accentColor: '#e2e8f0',
      borderColor: '#334155',
      showBarcodeRef: true,
    }
  ),
  makePreset(
    {
      id: 'thermal-bilingual-pos',
      nameAr: 'حراري ثنائي اللغة AR/FR',
      nameFr: 'Ticket Bilingue POS',
      nameEn: 'Thermal Bilingual POS',
      descriptionAr: 'وصل حراري بعناوين عربية وفرنسية مدمجة وتذييل شكر أنيق.',
      category: 'thermal',
    },
    {
      defaultPaper: 'thermal_80',
      layoutVariant: 'thermal-standard',
      headerStyle: 'centered',
      tableStyle: 'minimal-horizontal',
      primaryColor: '#1e293b',
      accentColor: '#f1f5f9',
      borderColor: '#94a3b8',
      showBarcodeRef: true,
      customFooterText: 'شكراً لزيارتكم — Merci de votre visite',
    }
  ),
];

const BUILTIN_MAP = new Map(BUILTIN_TEMPLATE_PRESETS.map((p) => [p.id, p]));

function sanitizeColor(value, fallback) {
  const s = String(value || '').trim();
  return HEX_COLOR_RE.test(s) ? s.toLowerCase() : fallback;
}

function sanitizeText(value, maxLen = 180) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeTemplateConfig(raw = {}, baseConfig = BASE_A4_CONFIG) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const supportedRaw = Array.isArray(src.supportedPapers)
    ? src.supportedPapers.filter((p) => PAPER_SIZES.includes(p))
    : baseConfig.supportedPapers;
  const supportedPapers = supportedRaw.length > 0 ? [...new Set(supportedRaw)] : [...baseConfig.supportedPapers];
  const defaultPaper = supportedPapers.includes(src.defaultPaper)
    ? src.defaultPaper
    : supportedPapers[0] || baseConfig.defaultPaper;

  const fontScaleNum = Number(src.fontScale ?? baseConfig.fontScale);
  const fontScale = Number.isFinite(fontScaleNum)
    ? Math.max(0.8, Math.min(1.2, Math.round(fontScaleNum * 100) / 100))
    : baseConfig.fontScale;

  const boolField = (k) => (src[k] !== undefined ? Boolean(src[k]) : Boolean(baseConfig[k]));

  return {
    supportedPapers,
    defaultPaper,
    layoutVariant: LAYOUT_VARIANTS.includes(src.layoutVariant)
      ? src.layoutVariant
      : baseConfig.layoutVariant,
    headerStyle: HEADER_STYLES.includes(src.headerStyle)
      ? src.headerStyle
      : baseConfig.headerStyle,
    tableStyle: TABLE_STYLES.includes(src.tableStyle)
      ? src.tableStyle
      : baseConfig.tableStyle,
    primaryColor: sanitizeColor(src.primaryColor, baseConfig.primaryColor),
    accentColor: sanitizeColor(src.accentColor, baseConfig.accentColor),
    headerTextColor: sanitizeColor(src.headerTextColor, baseConfig.headerTextColor),
    borderColor: sanitizeColor(src.borderColor, baseConfig.borderColor),
    badgeBg: sanitizeColor(src.badgeBg, baseConfig.badgeBg),
    textColor: sanitizeColor(src.textColor, baseConfig.textColor),
    mutedTextColor: sanitizeColor(src.mutedTextColor, baseConfig.mutedTextColor),
    fontScale,
    showLogo: boolField('showLogo'),
    showLegalIds: boolField('showLegalIds'),
    showCustomerFiscal: boolField('showCustomerFiscal'),
    showUnitColumn: boolField('showUnitColumn'),
    showSkuColumn: boolField('showSkuColumn'),
    showBrandLogos: boolField('showBrandLogos'),
    showTaxBreakdown: boolField('showTaxBreakdown'),
    showAmountInWords: boolField('showAmountInWords'),
    showPaymentBlock: boolField('showPaymentBlock'),
    showSignatureBox: boolField('showSignatureBox'),
    showStampBox: boolField('showStampBox'),
    showValidityBanner: boolField('showValidityBanner'),
    showBudgetBar: boolField('showBudgetBar'),
    showChecklistColumn: boolField('showChecklistColumn'),
    showBarcodeRef: boolField('showBarcodeRef'),
    showIntegrityFooter: boolField('showIntegrityFooter'),
    watermarkText: sanitizeText(src.watermarkText ?? baseConfig.watermarkText, 32),
    customHeaderNote: sanitizeText(src.customHeaderNote ?? baseConfig.customHeaderNote, 180),
    customFooterText: sanitizeText(src.customFooterText ?? baseConfig.customFooterText, 220),
  };
}

function parseCustomRow(row) {
  let parsed = {};
  try {
    parsed = row.config_json ? JSON.parse(row.config_json) : {};
  } catch {
    parsed = {};
  }
  const basePreset = BUILTIN_MAP.get(row.base_preset_id) || BUILTIN_TEMPLATE_PRESETS[0];
  return {
    id: row.id,
    base_preset_id: basePreset.id,
    name: row.name,
    nameAr: row.name,
    nameFr: row.name,
    nameEn: row.name,
    descriptionAr: basePreset.descriptionAr,
    category: TEMPLATE_CATEGORIES.includes(row.category) ? row.category : basePreset.category,
    is_builtin: false,
    config: sanitizeTemplateConfig(parsed, basePreset.config),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function listCustomTemplates(db) {
  const rows = db
    .prepare('SELECT * FROM invoice_design_templates WHERE is_builtin = 0 ORDER BY created_at DESC LIMIT 200')
    .all();
  return rows.map(parseCustomRow);
}

function readDefaultTemplateMap(db) {
  try {
    const row = db.prepare("SELECT config_json FROM app_settings WHERE id = 'default'").get();
    const cfg = row ? JSON.parse(row.config_json || '{}') : {};
    const raw = cfg.defaultInvoiceTemplates && typeof cfg.defaultInvoiceTemplates === 'object'
      ? cfg.defaultInvoiceTemplates
      : {};
    const result = { ...DEFAULT_INVOICE_TEMPLATES };
    for (const key of TEMPLATE_DOC_TYPES) {
      if (typeof raw[key] === 'string' && raw[key].trim()) {
        result[key] = raw[key].trim();
      }
    }
    return result;
  } catch {
    return { ...DEFAULT_INVOICE_TEMPLATES };
  }
}

function resolveTemplateById(db, templateId, docTypeKey = 'daily') {
  const cleanId = String(templateId || '').trim();
  if (cleanId) {
    if (BUILTIN_MAP.has(cleanId)) return BUILTIN_MAP.get(cleanId);
    const custom = db.prepare('SELECT * FROM invoice_design_templates WHERE id = ?').get(cleanId);
    if (custom) return parseCustomRow(custom);
  }

  const defaults = readDefaultTemplateMap(db);
  const fallbackId = defaults[docTypeKey] || DEFAULT_INVOICE_TEMPLATES[docTypeKey] || 'modern-apple-gallery';
  if (BUILTIN_MAP.has(fallbackId)) return BUILTIN_MAP.get(fallbackId);
  const customDefault = db.prepare('SELECT * FROM invoice_design_templates WHERE id = ?').get(fallbackId);
  if (customDefault) return parseCustomRow(customDefault);

  const ultimate = DEFAULT_INVOICE_TEMPLATES[docTypeKey] || 'modern-apple-gallery';
  return BUILTIN_MAP.get(ultimate) || BUILTIN_TEMPLATE_PRESETS[0];
}

function sanitizeDefaultTemplateMap(raw = {}, fallback = DEFAULT_INVOICE_TEMPLATES) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const result = {};
  for (const key of TEMPLATE_DOC_TYPES) {
    const val = typeof src[key] === 'string' ? src[key].trim().slice(0, 80) : '';
    result[key] = val || fallback[key] || DEFAULT_INVOICE_TEMPLATES[key];
  }
  return result;
}

module.exports = {
  BUILTIN_TEMPLATE_PRESETS,
  BUILTIN_MAP,
  DEFAULT_INVOICE_TEMPLATES,
  TEMPLATE_DOC_TYPES,
  TEMPLATE_CATEGORIES,
  PAPER_SIZES,
  LAYOUT_VARIANTS,
  HEADER_STYLES,
  TABLE_STYLES,
  sanitizeTemplateConfig,
  sanitizeDefaultTemplateMap,
  listCustomTemplates,
  readDefaultTemplateMap,
  resolveTemplateById,
  parseCustomRow,
};
