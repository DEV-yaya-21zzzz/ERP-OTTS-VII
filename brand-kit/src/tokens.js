/**
 * ERP-OTTS Visual Identity — Single Source of Truth
 * Source: OTTS Groupe DESIGN_SYSTEM.md v1.0.0 + Selected Logo Option 03 (59.5° Slanted Monolith)
 */

export const BRAND = {
  productName: 'ERP-OTTS',
  parentName: 'OTTS Groupe',
  version: 'v1.0.0',
  website: 'ottsgroup.online',
  taglineAr: 'نظام إدارة المبيعات والمخزون المحلي بسرعة واستقرار تام',
  taglineEn: 'Offline-First Desktop ERP & POS for Algerian Commerce',
  angleDeg: 59.5,
  skewDeg: -30.5, // CSS skewX matching exact 59.5° official mark slope
};

export const COLORS = [
  {
    name: 'Forest Deep',
    roleAr: 'اللون الأساسي الداكن والدرع الأمامي للشعار',
    hex: '#0F2A1D',
    ink: '#F7F5EF',
    usage: '42%',
    ratioNote: 'الركيزة البصرية',
    wcag: 'AAA 14.8:1',
  },
  {
    name: 'Canopy Green',
    roleAr: 'الطبقة الخلفية للشعار والأزرار الرئيسية',
    hex: '#1F5A3A',
    ink: '#F7F5EF',
    usage: '18%',
    ratioNote: 'الإجراءات والعمق',
    wcag: 'AAA 7.9:1',
  },
  {
    name: 'Mist',
    roleAr: 'خلفية الوضع الفاتح والسطوح الدافئة الهادئة',
    hex: '#F7F5EF',
    ink: '#0F2A1D',
    usage: '24%',
    ratioNote: 'المساحة الفاتحة',
    wcag: 'AAA 14.8:1',
    border: true,
  },
  {
    name: 'Sand',
    roleAr: 'البطاقات الثانوية والتسميات الداعمة',
    hex: '#EFE8DA',
    ink: '#0F2A1D',
    usage: '9%',
    ratioNote: 'التفريق الطبقي',
    wcag: 'AAA 13.1:1',
    border: true,
  },
  {
    name: 'Water Teal',
    roleAr: 'إشارات التركيز والمعلومات التقنية',
    hex: '#146B6B',
    ink: '#FFFFFF',
    usage: '4%',
    ratioNote: 'حالات التركيز',
    wcag: 'AA 6.2:1',
  },
  {
    name: 'Growth Lime',
    roleAr: 'لمسة دقة حصرية على الخلفيات الداكنة فقط',
    hex: '#B6E04A',
    ink: '#0F2A1D',
    usage: '≤ 3%',
    ratioNote: 'داكن فقط!',
    wcag: 'AAA 11.4:1',
    strict: true,
  },
];

export const SURFACES = {
  light: [
    { label: 'Background (Mist)', hex: '#F7F5EF', text: '#0B0F0D' },
    { label: 'Card Surface', hex: '#FFFFFF', text: '#0B0F0D' },
    { label: 'Secondary (Sand)', hex: '#EFE8DA', text: '#0F2A1D' },
  ],
  dark: [
    { label: 'OLED Base', hex: '#09130E', text: '#F2F0E8' },
    { label: 'Card Dark', hex: '#12241C', text: '#F2F0E8' },
    { label: 'Popover Elevated', hex: '#162B22', text: '#D4DDD7' },
  ],
};

export const TYPOGRAPHY = {
  arabic: {
    family: 'Rubik',
    file: '/fonts/rubik.ttf',
    weights: '300 — 900 (Variable TTF)',
    sampleTitle: 'إدارة مبيعاتك ومخزونك بدون إنترنت',
    sampleBody: 'خط رسمي موحّد بدلاً من خط ثمانية لضمان وضوح القراءة العربية على الشاشات وفواتير PDFKIT.',
  },
  latin: {
    family: 'Archivo',
    file: '/fonts/archivo.ttf',
    weights: '300 — 900 (Variable TTF)',
    sampleTitle: '298,200.00 DZD',
    sampleBody: 'Tabular numerals · NIF / RC / TVA 19% · Facture B2B & Ticket Thermique',
  },
};

export const DEFINITIONS = [
  { term: 'الاسم الرسمي', value: 'ERP-OTTS', ltr: true },
  { term: 'المجموعة الأم', value: 'OTTS Groupe', ltr: true },
  { term: 'قاعدة البيانات', value: 'SQLite أوفلاين (24 جدولاً)', ltr: false },
  { term: 'اللغات والعملة', value: 'AR / FR / EN · DZD (د.ج)', ltr: true },
];

export const MODULES = [
  { id: 'pos', title: 'نقطة البيع POS', desc: 'سلة سريعة، باركود، 5 طرق دفع، وردية Z-Report وشاشة زبون.', stat: 'F2 · F4 · F8' },
  { id: 'products', title: 'المنتجات والمخزون', desc: 'كتالوج، أسعار ثلاثية، سجل حركة، جرد وملصقات باركود.', stat: 'EAN-13' },
  { id: 'customers', title: 'الزبائن والديون CRM', desc: 'دفتر الكارني، نقاط الولاء، معرّفات NIF/RC وكشف PDF.', stat: 'B2B / VIP' },
  { id: 'invoices', title: 'الفواتير والقوالب', desc: 'أكثر من 25 قالباً حياً للدوفيز والجملة والفواتير الحرارية.', stat: '25+ قوالب' },
  { id: 'reports', title: 'التقارير والمحاسب', desc: 'مبيعات، طرود COD، مصاريف، وتلخيص شهري جاهز للـ DGI.', stat: 'TVA / IFU' },
];

export const SPRINGS = {
  crisp: { type: 'spring', stiffness: 150, damping: 18, mass: 0.9 },
  hero: { type: 'spring', stiffness: 120, damping: 14, mass: 1 },
  micro: { type: 'spring', stiffness: 320, damping: 24 },
};

export const SLIDES_META = [
  { id: 1, key: 'logo', label: 'الشعار والهندسة', en: 'Logo & Rear Depth', durationSec: 5 },
  { id: 2, key: 'colors', label: 'الألوان والأسطح', en: 'Colors & Contrast', durationSec: 5 },
  { id: 3, key: 'identity', label: 'التعريفات والخطوط', en: 'Identity, Fonts & ERP', durationSec: 5.5 },
  { id: 4, key: 'ui', label: 'الشريط والأيقونات', en: 'Sidebar & Solid Icons', durationSec: 5 },
  { id: 5, key: 'motion', label: 'المؤثرات والإطلاق', en: 'Motion & Hero End-Card', durationSec: 5 },
];
