export const TEMPLATE_CATEGORY_META = [
  { id: 'all', label: 'الكل' },
  { id: 'b2b', label: 'رسمي B2B / DGI' },
  { id: 'modern', label: 'عصري / Apple' },
  { id: 'devis', label: 'دوفيز (Devis)' },
  { id: 'wholesale', label: 'جملة وتجهيز' },
  { id: 'thermal', label: 'حراري 80/58mm' },
];

export const DOC_TYPE_LABELS = {
  daily: 'الفواتير اليومية / التقارير',
  pos: 'وصولات نقطة البيع (حراري)',
  devis: 'الدوفيز (عرض السعر)',
  wholesale_prep: 'ورقة تجهيز شراء من الجملة',
  wholesale_client: 'فاتورة جملة باسم الزبون',
  customer_invoice: 'فاتورة الزبون (مشتريات)',
};

export const DOC_STATUS_META = {
  draft: { label: 'مسودة', cls: 'neutral' },
  approved: { label: 'معتمدة', cls: 'primary' },
  converted: { label: 'محوّلة', cls: 'success' },
  cancelled: { label: 'ملغاة', cls: 'danger' },
};

export function buildSampleDocument(category = 'b2b') {
  const isPrep = category === 'wholesale';
  const isDevis = category === 'devis';
  return {
    id: 'sample-preview',
    invoice_number: isDevis ? 'DEV-20261220-0014' : isPrep ? 'WHP-20261220-0005' : 'INV-20261220-0042',
    display_name: isDevis ? 'Devis 14' : isPrep ? 'Wholesale Prep 05' : 'مؤسسة الأفق 42',
    doc_type: isDevis ? 'devis' : isPrep ? 'wholesale_prep' : 'sale',
    doc_kind: isDevis ? 'devis' : isPrep ? 'wholesale_prep' : 'customer_invoice',
    invoice_type: isDevis ? 'devis' : isPrep ? 'wholesale_prep' : 'customer_invoice',
    created_at: '2026-12-20 10:30:00',
    valid_until: isDevis ? '2027-01-05' : '',
    wholesale_zone: isPrep ? 'العلمة — شارع دبي' : '',
    expected_budget: isPrep ? 95000 : 0,
    show_tax_fields: true,
    customer_name: isPrep ? 'مجمع النور للاستيراد' : 'شركة الأفق للتجارة (SARL)',
    customer_phone: '0550 12 34 56',
    shipping_address: 'حي 5 جويلية، سطيف',
    customer_rc: '19/00-0124578B21',
    customer_nif: '002119012457891',
    customer_nis: '002119012450012',
    customer_ai: '19010554321',
    payment_method: 'cash',
    total_sell_amount: 42500,
    subtotal: 42500,
    discount_amount: 2500,
    tax_rate: 19,
    tax_amount: 7600,
    timbre_amount: 480,
    delivery_fee: 0,
    grand_total: 48080,
    amount_received: 50000,
    change_due: 1920,
    credit_amount: 0,
    serial_code: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
    integrity_code: 'A8F3C9D2E1B47056',
    notes: isDevis
      ? 'الأسعار تشمل الضمان لمدة 12 شهراً.'
      : isPrep
        ? 'مراجعة توفر المقاسات قبل الشراء.'
        : 'شكراً لثقتكم الدائمة.',
    items: [
      {
        id: 's1',
        product_name: 'طابعة حرارية Xprinter 80mm USB/LAN',
        unit: 'قطعة',
        sku: 'XP-80T',
        quantity: 2,
        unit_sell_price: 12500,
        unit_price: 12500,
        line_total: 25000,
        checked: true,
      },
      {
        id: 's2',
        product_name: 'قارئ باركود لاسلكي 2D',
        unit: 'قطعة',
        sku: 'SC-2DW',
        quantity: 2,
        unit_sell_price: 6500,
        unit_price: 6500,
        line_total: 13000,
        checked: false,
      },
      {
        id: 's3',
        product_name: 'رول ورق حراري 80x80 (علبة 10)',
        unit: 'علبة',
        sku: 'RL-8010',
        quantity: 3,
        unit_sell_price: 1500,
        unit_price: 1500,
        line_total: 4500,
        checked: false,
      },
    ],
  };
}
