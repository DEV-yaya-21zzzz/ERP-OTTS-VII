import { useMemo } from 'react';
import { Boxes, CheckSquare, Square } from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { useAuth } from '../../context/AuthContext';
import { currency, number } from '../../lib/format';
import { PAYMENT_LABELS } from '../../lib/fiscal';
import { encodeCode128B } from '../../lib/barcode128';

const FALLBACK_CONFIG = {
  layoutVariant: 'modern-minimal',
  headerStyle: 'split',
  tableStyle: 'minimal-horizontal',
  primaryColor: '#0066cc',
  accentColor: '#f5f5f7',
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

function getTitle(doc, lang) {
  const kind = doc.doc_kind || doc.invoice_type || doc.doc_type;
  if (doc.doc_type === 'return') {
    return lang === 'fr' ? 'AVOIR / RETOUR' : lang === 'bilingual' ? 'AVOIR · إشعار مرتجع' : 'إشعار مرتجع';
  }
  if (kind === 'devis') {
    return lang === 'fr' ? 'DEVIS / PROFORMA' : lang === 'bilingual' ? 'DEVIS · عرض سعر' : 'عرض سعر (دوفيز)';
  }
  if (kind === 'wholesale_prep') {
    return lang === 'fr' ? 'LISTE PRÉPARATION GROS' : lang === 'bilingual' ? 'PREP GROS · تجهيز شراء جملة' : 'ورقة تجهيز شراء جملة';
  }
  if (kind === 'wholesale_client' || kind === 'wholesale_invoice') {
    return lang === 'fr' ? 'FACTURE DE GROS' : lang === 'bilingual' ? 'FACTURE GROS · فاتورة جملة' : 'فاتورة جملة';
  }
  if (doc.shipping_address || doc.delivery_company) {
    return lang === 'fr' ? 'BON DE LIVRAISON' : lang === 'bilingual' ? 'BON DE LIVRAISON · وصل توصيل' : 'طلبية توصيل';
  }
  return lang === 'fr' ? 'FACTURE' : lang === 'bilingual' ? 'FACTURE · فاتورة' : 'فاتورة';
}

function getLabels(lang) {
  if (lang === 'fr') {
    return {
      item: 'Désignation', sku: 'Réf', unit: 'Unité', qty: 'Qté', unitPrice: 'P.U', total: 'Total',
      client: 'Client', supplier: 'Fournisseur', zone: 'Zone gros', validUntil: 'Valable jusqu\'au',
      budget: 'Budget prévu', remaining: 'Reste', overBudget: 'Dépassement',
      subtotal: 'Total HT', discount: 'Remise', tva: 'TVA', timbre: 'Timbre Fiscal', delivery: 'Livraison',
      grandTotal: 'Total TTC', returnTotal: 'Total Avoir', paidNow: 'Payé', credit: 'Crédit',
      received: 'Reçu', change: 'Rendu', payment: 'Paiement', signature: 'Signature', stamp: 'Cachet',
      notes: 'Remarques', thankYou: 'Merci de votre confiance',
    };
  }
  if (lang === 'bilingual') {
    return {
      item: 'الصنف / Désignation', sku: 'الرمز / Réf', unit: 'الوحدة', qty: 'Qté / الكمية',
      unitPrice: 'P.U / السعر', total: 'Total / المجموع', client: 'الزبون / Client',
      supplier: 'المورد / Fournisseur', zone: 'المنطقة / Zone', validUntil: 'صالح حتى / Validité',
      budget: 'الميزانية / Budget', remaining: 'المتبقي / Reste', overBudget: 'تجاوز / Dépassement',
      subtotal: 'المجموع / Total HT', discount: 'تخفيض / Remise', tva: 'TVA', timbre: 'الطابع / Timbre',
      delivery: 'توصيل / Livraison', grandTotal: 'الإجمالي / Total TTC', returnTotal: 'المرتجع / Avoir',
      paidNow: 'مدفوع / Payé', credit: 'الآجل / Crédit', received: 'المستلم / Reçu', change: 'الباقي / Rendu',
      payment: 'الدفع / Paiement', signature: 'التوقيع / Signature', stamp: 'الختم / Cachet',
      notes: 'ملاحظات / Notes', thankYou: 'شكراً لتعاملكم — Merci',
    };
  }
  return {
    item: 'الصنف', sku: 'الرمز', unit: 'الوحدة', qty: 'الكمية', unitPrice: 'سعر الوحدة', total: 'المجموع',
    client: 'الزبون', supplier: 'المورد', zone: 'منطقة الجملة', validUntil: 'صلاحية العرض حتى',
    budget: 'الميزانية المتوقعة', remaining: 'المتبقي من الميزانية', overBudget: 'تجاوز الميزانية',
    subtotal: 'مجموع السلع', discount: 'التخفيض', tva: 'TVA', timbre: 'الطابع الجبائي',
    delivery: 'رسوم التوصيل', grandTotal: 'الإجمالي النهائي', returnTotal: 'إجمالي المرتجع',
    paidNow: 'المدفوع الآن', credit: 'المتبقي (آجل)', received: 'المبلغ المستلم', change: 'الباقي',
    payment: 'طريقة الدفع', signature: 'التوقيع والموافقة', stamp: 'ختم المؤسسة',
    notes: 'ملاحظات', thankYou: 'شكراً لزيارتكم وتعاملـكم معنا',
  };
}

function SvgBarcode128({ code, width = 160, height = 26 }) {
  const encoded = useMemo(() => encodeCode128B(code), [code]);
  const rects = useMemo(() => {
    const out = [];
    let x = 0;
    const modW = width / Math.max(1, encoded.totalModules);
    encoded.widths.forEach((w, idx) => {
      const segW = w * modW;
      if (idx % 2 === 0) out.push({ x, w: segW, key: idx });
      x += segW;
    });
    return out;
  }, [encoded, width]);

  return (
    <div className="flex flex-col items-center gap-0.5">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-label={encoded.text}>
        {rects.map((r) => (
          <rect key={r.key} x={r.x} y={0} width={r.w} height={height} fill="#0f172a" />
        ))}
      </svg>
      <span className="font-mono text-[8px] text-slate-500" dir="ltr">{encoded.text}</span>
    </div>
  );
}

/**
 * Pure React invoice/devis/wholesale template renderer mirrored with server/src/print/pdfEngine.js.
 * Always renders on an isolated crisp white paper canvas regardless of app light/dark theme.
 */
export default function InvoiceTemplateRenderer({
  invoice,
  items = [],
  template = null,
  size = 'a4',
  lang = null,
  marginsPx = { top: 28, right: 28, bottom: 28, left: 28 },
  contentScale = 1,
}) {
  const { settings } = useSettings();
  const { store } = useAuth();
  const cfg = { ...FALLBACK_CONFIG, ...template?.config };
  const thermal = size === 'thermal_80' || size === 'thermal_58';
  const isCompact = !thermal && (size === 'a6' || size === 'a5');
  const activeLang = lang || invoice.doc_lang || settings.invoiceDocLang || 'ar';
  const dir = activeLang === 'fr' ? 'ltr' : 'rtl';
  const L = getLabels(activeLang);
  const titleStr = getTitle(invoice, activeLang);

  const storeName = settings.storeName || store?.store_name || 'ERP-OTTS';
  const storeLogo = settings.storeLogo || store?.store_logo || '';
  const storePhone = settings.phone || store?.phone || '';
  const fullAddress = [
    settings.address || store?.address,
    settings.commune || store?.commune,
    settings.wilaya || store?.wilaya,
  ].filter(Boolean).join('، ');
  const showTax = invoice.show_tax_fields !== false && invoice.show_tax_fields !== 0 && cfg.showTaxBreakdown;
  const showLegal = !thermal && cfg.showLegalIds && invoice.show_tax_fields !== false && invoice.show_tax_fields !== 0;

  const legalParts = [
    showLegal && (settings.rc || store?.rc) ? `RC: ${settings.rc || store.rc}` : '',
    showLegal && (settings.taxId || store?.tax_id) ? `NIF: ${settings.taxId || store.tax_id}` : '',
    showLegal && (settings.nis || store?.nis) ? `NIS: ${settings.nis || store.nis}` : '',
    showLegal && (settings.ai || store?.ai) ? `AI: ${settings.ai || store.ai}` : '',
  ].filter(Boolean);

  const docNum = invoice.invoice_number || invoice.doc_number || '';
  const displayTitle = invoice.display_name || docNum;
  const goodsTotal = Number(invoice.subtotal ?? invoice.total_sell_amount) || 0;
  const discount = Number(invoice.discount_amount) || 0;
  const taxRate = Number(invoice.tax_rate) || 0;
  const taxAmount = Number(invoice.tax_amount) || 0;
  const timbreAmount = Number(invoice.timbre_amount) || 0;
  const deliveryFee = Number(invoice.delivery_fee) || 0;
  const creditAmount = Number(invoice.credit_amount) || 0;
  const grandTotal =
    invoice.grand_total != null
      ? Number(invoice.grand_total)
      : goodsTotal + (invoice.subtotal != null ? -discount : 0) + taxAmount + timbreAmount + deliveryFee;
  const expectedBudget = Number(invoice.expected_budget) || 0;
  const isOverBudget = expectedBudget > 0 && grandTotal > expectedBudget;
  const docKind = invoice.doc_kind || invoice.invoice_type || invoice.doc_type;
  const showChecklist = !thermal && cfg.showChecklistColumn;
  const showSku = !thermal && !isCompact && cfg.showSkuColumn;
  const showUnit = !thermal && cfg.showUnitColumn;
  const fontScale = thermal ? Math.min(1, cfg.fontScale || 1) : (cfg.fontScale || 1);

  const headerStyle = thermal ? 'thermal-compact' : cfg.headerStyle;
  const tableStyle = cfg.tableStyle || 'minimal-horizontal';

  const outerFrameStyle = {};
  if (!thermal && cfg.layoutVariant === 'official-framed') {
    outerFrameStyle.border = `2px solid ${cfg.primaryColor}`;
  } else if (thermal && cfg.layoutVariant === 'thermal-boxed') {
    outerFrameStyle.border = '1.5px solid #0f172a';
  }
  if (!thermal && cfg.layoutVariant === 'sidebar-accent') {
    outerFrameStyle.borderInlineStart = `10px solid ${cfg.primaryColor}`;
  }

  return (
    <div
      dir={dir}
      className={`relative w-full overflow-hidden bg-white text-slate-900 ${thermal ? '' : 'flex min-h-full flex-col'}`}
      style={{
        color: cfg.textColor,
        fontSize: `${fontScale * 100}%`,
        paddingTop: `${marginsPx.top}px`,
        paddingRight: `${marginsPx.right}px`,
        paddingBottom: `${marginsPx.bottom}px`,
        paddingLeft: `${marginsPx.left}px`,
        transform: contentScale !== 1 ? `scale(${contentScale})` : undefined,
        transformOrigin: 'top center',
        ...outerFrameStyle,
      }}
    >
      {/* Subtle Watermark */}
      {!thermal && cfg.watermarkText && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-[0.06]"
        >
          <span
            className="select-none whitespace-nowrap text-6xl font-black tracking-widest text-slate-900 sm:text-7xl"
            style={{ transform: 'rotate(-28deg)' }}
          >
            {cfg.watermarkText.toUpperCase()}
          </span>
        </div>
      )}

      <div className={`relative z-10 ${thermal ? 'space-y-3' : 'flex flex-1 flex-col gap-3'}`}>
        {/* Header */}
        {headerStyle === 'banner-solid' || headerStyle === 'banner-tint' ? (
          <div
            className="flex flex-wrap items-start justify-between gap-3 rounded-lg p-3.5"
            style={{
              backgroundColor: headerStyle === 'banner-solid' ? cfg.primaryColor : cfg.accentColor,
              color: headerStyle === 'banner-solid' ? cfg.headerTextColor : cfg.primaryColor,
              border: headerStyle === 'banner-tint' ? `1px solid ${cfg.borderColor}` : undefined,
            }}
          >
            <div className="flex items-start gap-2.5">
              {cfg.showLogo && storeLogo ? (
                <img src={storeLogo} alt={storeName} className="h-10 w-10 rounded bg-white/90 object-contain p-0.5" />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/20">
                  <Boxes className="h-5 w-5" strokeWidth={1.75} />
                </div>
              )}
              <div className={isCompact ? 'text-[10px]' : 'text-xs'}>
                <p className={isCompact ? 'text-sm font-bold' : 'text-lg font-bold'}>{storeName}</p>
                {fullAddress && <p className="opacity-90">{fullAddress}</p>}
                {storePhone && <p className="num-tabular opacity-90">{storePhone}</p>}
                {legalParts.length > 0 && (
                  <p className="num-tabular mt-0.5 text-[10px] opacity-85" dir="ltr">{legalParts.join(' · ')}</p>
                )}
              </div>
            </div>
            <div className="text-end">
              <p className={isCompact ? 'text-sm font-bold' : 'text-lg font-bold'}>{titleStr}</p>
              <p className="text-xs font-semibold opacity-95">{displayTitle}</p>
              <p className="num-tabular text-[11px] opacity-85">{invoice.created_at}</p>
            </div>
          </div>
        ) : headerStyle === 'centered' || thermal ? (
          <div
            className={`text-center ${thermal ? 'border-b border-slate-900 pb-2' : 'border-b-2 pb-3'}`}
            style={{ borderColor: thermal ? '#0f172a' : cfg.primaryColor }}
          >
            {cfg.showLogo && storeLogo && (
              <img
                src={storeLogo}
                alt={storeName}
                className={`mx-auto mb-1 object-contain ${thermal ? 'h-8 w-8' : 'h-12 w-12'}`}
              />
            )}
            <p className={`font-bold ${thermal ? 'text-sm' : 'text-xl'}`} style={{ color: thermal ? '#0f172a' : cfg.primaryColor }}>
              {storeName}
            </p>
            {fullAddress && <p className={thermal ? 'text-[9px] text-slate-600' : 'text-xs text-slate-600'}>{fullAddress}</p>}
            {storePhone && <p className={`num-tabular ${thermal ? 'text-[9px] text-slate-600' : 'text-xs text-slate-600'}`}>{storePhone}</p>}
            {legalParts.length > 0 && (
              <p className="num-tabular mt-0.5 text-[10px] text-slate-500" dir="ltr">{legalParts.join(' · ')}</p>
            )}
            <div className={`mt-1.5 ${thermal ? 'text-[10px]' : 'text-sm'}`}>
              <span
                className="inline-block rounded px-2 py-0.5 font-bold"
                style={{ backgroundColor: thermal ? '#f1f5f9' : cfg.badgeBg, color: thermal ? '#0f172a' : cfg.primaryColor }}
              >
                {titleStr}
              </span>
              <p className="mt-1 font-bold text-slate-900">{displayTitle}</p>
              <p className="num-tabular text-[10px] text-slate-500">{invoice.created_at}</p>
            </div>
          </div>
        ) : (
          <div
            className="flex flex-wrap items-start justify-between gap-3 border-b-2 pb-3"
            style={{ borderColor: cfg.primaryColor, borderBottomWidth: headerStyle === 'minimal-line' ? '1px' : '2px' }}
          >
            <div className="flex items-start gap-3">
              {cfg.showLogo && storeLogo ? (
                <img src={storeLogo} alt={storeName} className="h-12 w-12 object-contain" />
              ) : (
                <Boxes className="mt-0.5 h-6 w-6 shrink-0" style={{ color: cfg.primaryColor }} strokeWidth={1.75} />
              )}
              <div className={isCompact ? 'text-[10px]' : 'text-xs'}>
                <p
                  className={isCompact ? 'text-base font-bold' : 'text-xl font-bold'}
                  style={{ color: headerStyle === 'minimal-line' ? cfg.textColor : cfg.primaryColor }}
                >
                  {storeName}
                </p>
                {fullAddress && <p className="text-slate-600">{fullAddress}</p>}
                {storePhone && <p className="num-tabular text-slate-600">{storePhone}</p>}
                {legalParts.length > 0 && (
                  <p className="num-tabular mt-0.5 text-[10px] text-slate-500" dir="ltr">{legalParts.join(' · ')}</p>
                )}
              </div>
            </div>
            <div className="text-end">
              <p className={isCompact ? 'text-sm font-bold' : 'text-lg font-bold'} style={{ color: cfg.primaryColor }}>
                {titleStr}
              </p>
              <p className="text-xs font-semibold text-slate-900">{displayTitle}</p>
              <p className="num-tabular text-[11px] text-slate-500">{invoice.created_at}</p>
            </div>
          </div>
        )}

        {/* Custom header note */}
        {!thermal && cfg.customHeaderNote && (
          <div
            className="rounded-md px-3 py-1.5 text-center text-[11px] font-semibold"
            style={{ backgroundColor: cfg.badgeBg, color: cfg.primaryColor }}
          >
            {cfg.customHeaderNote}
          </div>
        )}

        {/* Validity Banner (Devis) */}
        {!thermal && cfg.showValidityBanner && invoice.valid_until && (
          <div
            className="flex items-center justify-between rounded-md border px-3 py-1.5 text-xs font-semibold"
            style={{ backgroundColor: cfg.accentColor, borderColor: cfg.borderColor, color: cfg.primaryColor }}
          >
            <span>{L.validUntil}</span>
            <span className="num-tabular">{invoice.valid_until}</span>
          </div>
        )}

        {/* Wholesale Prep Budget Bar */}
        {!thermal && (cfg.showBudgetBar || docKind === 'wholesale_prep') && expectedBudget > 0 && (
          <div
            className="rounded-md border px-3 py-2 text-xs font-semibold"
            style={{
              backgroundColor: isOverBudget ? '#fef2f2' : '#ecfdf5',
              borderColor: isOverBudget ? '#fecaca' : '#a7f3d0',
              color: isOverBudget ? '#b91c1c' : '#047857',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="num-tabular">{L.budget}: {currency(expectedBudget)}</span>
              <span className="num-tabular">
                {isOverBudget ? L.overBudget : L.remaining}: {currency(Math.abs(expectedBudget - grandTotal))}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/80">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, Math.round((grandTotal / expectedBudget) * 100))}%`,
                  backgroundColor: isOverBudget ? '#dc2626' : '#059669',
                }}
              />
            </div>
          </div>
        )}

        {/* Party Block */}
        {(invoice.customer_name || invoice.supplier_name || invoice.wholesale_zone || invoice.shipping_address) && (
          <div
            className={`rounded-md border ${thermal ? 'p-1.5 text-[10px]' : isCompact ? 'p-2 text-[11px]' : 'p-3 text-xs'}`}
            style={{ backgroundColor: cfg.accentColor, borderColor: cfg.borderColor }}
          >
            <div className="flex flex-wrap justify-between gap-2">
              <div>
                {(invoice.customer_name || invoice.supplier_name) && (
                  <p className="font-bold text-slate-900">
                    {docKind === 'wholesale_prep' ? L.supplier : L.client}:{' '}
                    {invoice.customer_name || invoice.supplier_name}
                  </p>
                )}
                {invoice.wholesale_zone && (
                  <p className="font-semibold text-slate-700">{L.zone}: {invoice.wholesale_zone}</p>
                )}
                {invoice.customer_phone && <p className="num-tabular text-slate-600">{invoice.customer_phone}</p>}
                {invoice.shipping_address && <p className="text-slate-600">{invoice.shipping_address}</p>}
              </div>
              {!thermal && cfg.showCustomerFiscal && invoice.show_tax_fields !== false && (invoice.customer_rc || invoice.customer_nif) && (
                <div className="num-tabular text-end text-[10px] text-slate-600" dir="ltr">
                  {invoice.customer_rc && <p>RC: {invoice.customer_rc}</p>}
                  {invoice.customer_nif && <p>NIF: {invoice.customer_nif}</p>}
                  {invoice.customer_nis && <p>NIS: {invoice.customer_nis}</p>}
                  {invoice.customer_ai && <p>AI: {invoice.customer_ai}</p>}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Line Items Table */}
        <table
          className={`w-full border-collapse ${thermal || isCompact ? 'text-[10px]' : tableStyle === 'grid-compact' ? 'text-[11px]' : 'text-xs'}`}
        >
          <thead>
            <tr
              style={{
                backgroundColor:
                  !thermal && tableStyle === 'header-solid'
                    ? cfg.primaryColor
                    : !thermal && (tableStyle === 'header-tint' || tableStyle === 'bordered')
                      ? cfg.accentColor
                      : undefined,
                color: !thermal && tableStyle === 'header-solid' ? cfg.headerTextColor : cfg.mutedTextColor,
                borderBottom: `1px solid ${cfg.borderColor}`,
                borderTop: tableStyle === 'bordered' ? `1px solid ${cfg.borderColor}` : undefined,
              }}
            >
              {showChecklist && <th className="w-7 px-1.5 py-1.5 text-center font-semibold">✓</th>}
              {showSku && <th className="px-2 py-1.5 text-start font-semibold">{L.sku}</th>}
              <th className="px-2 py-1.5 text-start font-semibold">{L.item}</th>
              {showUnit && <th className="px-1.5 py-1.5 text-center font-semibold">{L.unit}</th>}
              <th className="px-1.5 py-1.5 text-end font-semibold">{L.qty}</th>
              {!thermal && <th className="px-2 py-1.5 text-end font-semibold">{L.unitPrice}</th>}
              <th className="px-2 py-1.5 text-end font-semibold">{L.total}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, idx) => {
              const name = it.product_name || it.item_name || 'عنصر';
              const price = Number(it.unit_sell_price ?? it.unit_price) || 0;
              const qty = Number(it.quantity) || 0;
              const lineTotal = it.line_total != null ? Number(it.line_total) : price * qty;
              const isAlt = !thermal && tableStyle === 'striped' && idx % 2 === 1;
              return (
                <tr
                  key={it.id || idx}
                  style={{
                    backgroundColor: isAlt ? cfg.accentColor : undefined,
                    borderBottom: `1px solid ${cfg.borderColor}`,
                  }}
                >
                  {showChecklist && (
                    <td
                      className="px-1.5 py-1.5 text-center"
                      style={tableStyle === 'bordered' ? { borderInline: `1px solid ${cfg.borderColor}` } : undefined}
                    >
                      {it.checked ? (
                        <CheckSquare className="mx-auto h-3.5 w-3.5" style={{ color: cfg.primaryColor }} strokeWidth={1.75} />
                      ) : (
                        <Square className="mx-auto h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
                      )}
                    </td>
                  )}
                  {showSku && (
                    <td
                      className="num-tabular px-2 py-1.5 font-mono text-[10px] text-slate-500"
                      style={tableStyle === 'bordered' ? { borderInline: `1px solid ${cfg.borderColor}` } : undefined}
                    >
                      {it.sku || it.barcode_or_sku || '—'}
                    </td>
                  )}
                  <td
                    className={`px-2 font-medium ${tableStyle === 'grid-compact' || thermal ? 'py-1' : 'py-1.5'}`}
                    style={tableStyle === 'bordered' ? { borderInline: `1px solid ${cfg.borderColor}` } : undefined}
                  >
                    {name}
                  </td>
                  {showUnit && (
                    <td
                      className="px-1.5 py-1.5 text-center text-slate-600"
                      style={tableStyle === 'bordered' ? { borderInline: `1px solid ${cfg.borderColor}` } : undefined}
                    >
                      {it.unit || 'قطعة'}
                    </td>
                  )}
                  <td
                    className="num-tabular px-1.5 py-1.5 text-end"
                    style={tableStyle === 'bordered' ? { borderInline: `1px solid ${cfg.borderColor}` } : undefined}
                  >
                    {number(qty)}
                  </td>
                  {!thermal && (
                    <td
                      className="num-tabular px-2 py-1.5 text-end"
                      style={tableStyle === 'bordered' ? { borderInline: `1px solid ${cfg.borderColor}` } : undefined}
                    >
                      {currency(price)}
                    </td>
                  )}
                  <td
                    className="num-tabular px-2 py-1.5 text-end font-semibold"
                    style={tableStyle === 'bordered' ? { borderInline: `1px solid ${cfg.borderColor}` } : undefined}
                  >
                    {currency(lineTotal)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Totals */}
        <div className={`flex ${thermal ? 'w-full' : 'justify-end'}`}>
          <div className={`${thermal ? 'w-full text-[10px]' : isCompact ? 'w-52 text-[11px]' : 'w-64 text-xs'} space-y-1`}>
            <div className="flex justify-between">
              <span className="text-slate-600">{L.subtotal}</span>
              <span className="num-tabular">{currency(goodsTotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>{L.discount}</span>
                <span className="num-tabular">−{currency(discount)}</span>
              </div>
            )}
            {showTax && taxAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span className="num-tabular">{L.tva} ({taxRate}%)</span>
                <span className="num-tabular">{currency(taxAmount)}</span>
              </div>
            )}
            {showTax && timbreAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>{L.timbre}</span>
                <span className="num-tabular">{currency(timbreAmount)}</span>
              </div>
            )}
            {deliveryFee > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>{L.delivery}</span>
                <span className="num-tabular">{currency(deliveryFee)}</span>
              </div>
            )}
            <div
              className="mt-1 flex items-center justify-between rounded px-2 py-1.5 font-bold"
              style={{
                backgroundColor: cfg.accentColor,
                borderTop: `2px solid ${cfg.primaryColor}`,
                color: cfg.textColor,
              }}
            >
              <span>{invoice.doc_type === 'return' ? L.returnTotal : L.grandTotal}</span>
              <span className={`num-tabular ${thermal ? 'text-xs' : 'text-sm'}`} style={{ color: cfg.primaryColor }}>
                {currency(grandTotal)}
              </span>
            </div>
            {cfg.showPaymentBlock && docKind !== 'devis' && docKind !== 'wholesale_prep' && !thermal && (
              <div className="space-y-0.5 pt-1 text-[11px] text-slate-600">
                <div className="flex justify-between">
                  <span>{L.payment}</span>
                  <span className="font-semibold">{PAYMENT_LABELS[invoice.payment_method] || invoice.payment_method || 'نقداً'}</span>
                </div>
                {creditAmount > 0 && (
                  <div className="flex justify-between font-bold text-rose-700">
                    <span>{L.credit}</span>
                    <span className="num-tabular">{currency(creditAmount)}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Notes */}
        {!thermal && invoice.notes && (
          <p className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
            <strong>{L.notes}:</strong> {invoice.notes}
          </p>
        )}

        {/* Signature & Stamp Boxes */}
        {!thermal && (cfg.showSignatureBox || cfg.showStampBox) && (
          <div className="grid grid-cols-2 gap-3 pt-2">
            {cfg.showSignatureBox && (
              <div className="h-14 rounded border border-dashed p-1.5 text-center text-[10px] font-semibold text-slate-500" style={{ borderColor: cfg.borderColor }}>
                {L.signature}
              </div>
            )}
            {cfg.showStampBox && (
              <div className="h-14 rounded border border-dashed p-1.5 text-center text-[10px] font-semibold text-slate-500" style={{ borderColor: cfg.borderColor }}>
                {L.stamp}
              </div>
            )}
          </div>
        )}

        {/* Barcode + Footer */}
        <div className={`${thermal ? '' : 'mt-auto '}space-y-1.5 border-t border-slate-200 pt-2 text-center`}>
          {cfg.showBarcodeRef && docNum && (
            <SvgBarcode128 code={docNum} width={thermal ? 130 : 160} height={thermal ? 18 : 22} />
          )}
          <p className={thermal ? 'text-[9px] text-slate-500' : 'text-[11px] text-slate-600'}>
            {cfg.customFooterText || settings.receiptFooter || `${L.thankYou} — ${storeName}`}
          </p>
          {cfg.showIntegrityFooter && (
            <p className="num-tabular font-mono text-[8px] text-slate-400" dir="ltr">
              Ref: {docNum}
              {invoice.serial_code ? ` · SN: ${invoice.serial_code.slice(0, 12)}` : ''}
              {invoice.integrity_code ? ` · HMAC: ${invoice.integrity_code}` : ''}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
