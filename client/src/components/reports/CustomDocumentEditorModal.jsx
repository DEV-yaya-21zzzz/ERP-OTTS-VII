import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  FileText,
  Loader2,
  PackagePlus,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { currency } from '../../lib/format';
import { calculateCashTimbre, PAYMENT_LABELS, roundMoney } from '../../lib/fiscal';
import { useSettings } from '../../context/SettingsContext';
import {
  ALERT_ERROR_CLS,
  ALERT_WARNING_CLS,
  INPUT_CLS,
  LABEL_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../../lib/ui';
import GlowButton from '../GlowButton';

const MODE_TITLES = {
  devis: 'عرض سعر جديد / دوفيز (Devis)',
  wholesale_prep: 'ورقة تجهيز شراء من الجملة',
  wholesale_client: 'فاتورة جملة باسم الزبون',
  customer_invoice: 'فاتورة مشتريات زبون (من الكتالوج)',
};

function makeEmptyLine(manual = false) {
  return {
    product_id: '',
    is_manual: manual,
    item_name: '',
    unit: 'قطعة',
    barcode_or_sku: '',
    quantity: 1,
    unit_price: 0,
    catalog_price_ref: null,
    checked: false,
    note: '',
  };
}

export default function CustomDocumentEditorModal({
  docKind, // 'devis' | 'wholesale_prep' | 'wholesale_client' | 'customer_invoice'
  existingDoc = null,
  products = [],
  customers = [],
  suppliers = [],
  templates = [],
  onClose,
  onSaved,
}) {
  const { settings } = useSettings();
  const isPrep = docKind === 'wholesale_prep';
  const isDevis = docKind === 'devis';
  const isWholesaleClient = docKind === 'wholesale_client';
  const isCustomerInvoice = docKind === 'customer_invoice';
  const allowManual = isDevis || isPrep || (isWholesaleClient && !existingDoc?.converted_invoice_id);

  const [executionMode, setExecutionMode] = useState(
    isCustomerInvoice ? 'real_sale' : 'draft' // wholesale_client toggles 'draft' (brokerage) vs 'real_sale'
  );
  const [priceTier, setPriceTier] = useState(
    isWholesaleClient ? 'wholesale' : 'retail'
  );
  const [customerId, setCustomerId] = useState(existingDoc?.customer_id || '');
  const [customerName, setCustomerName] = useState(existingDoc?.customer_name || '');
  const [customerPhone, setCustomerPhone] = useState(existingDoc?.customer_phone || '');
  const [customerAddress, setCustomerAddress] = useState(existingDoc?.customer_address || '');
  const [supplierId, setSupplierId] = useState(existingDoc?.supplier_id || '');
  const [supplierName, setSupplierName] = useState(existingDoc?.supplier_name || '');
  const [wholesaleZone, setWholesaleZone] = useState(existingDoc?.wholesale_zone || '');
  const [validUntil, setValidUntil] = useState(existingDoc?.valid_until || '');
  const [expectedBudget, setExpectedBudget] = useState(existingDoc?.expected_budget ? String(existingDoc.expected_budget) : '');
  const [docLang, setDocLang] = useState(existingDoc?.doc_lang || settings.invoiceDocLang || 'ar');
  const [templateId, setTemplateId] = useState(
    existingDoc?.template_id || settings.defaultInvoiceTemplates?.[docKind] || ''
  );
  const [showTaxFields, setShowTaxFields] = useState(
    existingDoc ? Boolean(existingDoc.show_tax_fields) : !isPrep
  );
  const [discountAmount, setDiscountAmount] = useState(
    existingDoc?.discount_amount ? String(existingDoc.discount_amount) : '0'
  );
  const [taxRate, setTaxRate] = useState(
    existingDoc?.tax_rate != null
      ? String(existingDoc.tax_rate)
      : String(settings.taxRegime === 'ifu' ? 0 : settings.taxRate || 0)
  );
  const [deliveryFee, setDeliveryFee] = useState(existingDoc?.delivery_fee ? String(existingDoc.delivery_fee) : '0');
  const [paymentMethod, setPaymentMethod] = useState(existingDoc?.payment_method || 'cash');
  const [creditPaidNow, setCreditPaidNow] = useState('0');
  const [notes, setNotes] = useState(existingDoc?.notes || '');
  const [lines, setLines] = useState(() => {
    if (existingDoc?.items?.length) {
      return existingDoc.items.map((it) => ({
        product_id: it.product_id || '',
        is_manual: Boolean(it.is_manual),
        item_name: it.item_name || '',
        unit: it.unit || 'قطعة',
        barcode_or_sku: it.barcode_or_sku || '',
        quantity: Number(it.quantity) || 1,
        unit_price: Number(it.unit_price) || 0,
        catalog_price_ref: it.catalog_price_ref ?? null,
        checked: Boolean(it.checked),
        note: it.note || '',
      }));
    }
    return [makeEmptyLine(false)];
  });
  const [busy, setBusy] = useState(false);
  const [loadingLowStock, setLoadingLowStock] = useState(false);
  const [error, setError] = useState('');

  // Auto-switch manual mode off when wholesale_client selects real sale
  useEffect(() => {
    if (executionMode === 'real_sale' && isWholesaleClient) {
      setLines((prev) => prev.filter((l) => !l.is_manual));
    }
  }, [executionMode, isWholesaleClient]);

  const pickProductPrice = (prod, tier) => {
    if (!prod) return 0;
    if (isPrep) return Number(prod.buy_price) || 0;
    if (tier === 'wholesale' && Number(prod.wholesale_price) > 0) return Number(prod.wholesale_price);
    if (tier === 'half_wholesale' && Number(prod.half_wholesale_price) > 0) return Number(prod.half_wholesale_price);
    return Number(prod.sell_price) || 0;
  };

  const applyCustomer = (id) => {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (c) {
      setCustomerName(c.name || '');
      setCustomerPhone(c.phone || '');
      setCustomerAddress([c.address, c.commune, c.wilaya].filter(Boolean).join('، '));
      if (isWholesaleClient && (c.price_tier === 'wholesale' || c.price_tier === 'half_wholesale')) {
        setPriceTier(c.price_tier);
      }
    }
  };

  const updateLine = (idx, patch) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const next = { ...l, ...patch };
        if (patch.product_id) {
          const p = products.find((x) => x.id === patch.product_id);
          if (p) {
            next.is_manual = false;
            next.item_name = p.name;
            next.unit = p.unit || 'قطعة';
            next.barcode_or_sku = p.sku || p.barcode || '';
            next.unit_price = pickProductPrice(p, priceTier);
            next.catalog_price_ref = isPrep ? Number(p.buy_price) || 0 : Number(p.sell_price) || 0;
          }
        }
        return next;
      })
    );
  };

  const reapplyTier = (nextTier) => {
    setPriceTier(nextTier);
    setLines((prev) =>
      prev.map((l) => {
        if (l.is_manual || !l.product_id) return l;
        const p = products.find((x) => x.id === l.product_id);
        return p ? { ...l, unit_price: pickProductPrice(p, nextTier) } : l;
      })
    );
  };

  const fillLowStock = async () => {
    setLoadingLowStock(true);
    setError('');
    try {
      const suggestions = await api.customDocuments.lowStockSuggestions();
      if (!suggestions.length) {
        setError('لا توجد سلع منخفضة المخزون حالياً لاقتراحها.');
        return;
      }
      const nextLines = suggestions.map((p) => ({
        product_id: p.id,
        is_manual: false,
        item_name: p.name,
        unit: p.unit || 'قطعة',
        barcode_or_sku: p.sku || p.barcode || '',
        quantity: p.suggested_qty || 1,
        unit_price: Number(p.buy_price) || 0,
        catalog_price_ref: Number(p.buy_price) || 0,
        checked: false,
        note: `مخزون حالي: ${p.stock_quantity}`,
      }));
      setLines(nextLines);
    } catch (err) {
      setError(err.message || 'تعذر تحميل اقتراحات المخزون');
    } finally {
      setLoadingLowStock(false);
    }
  };

  const totals = useMemo(() => {
    const subtotal = roundMoney(lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unit_price) || 0), 0));
    const disc = roundMoney(Math.min(subtotal, Math.max(0, Number(discountAmount) || 0)));
    const net = roundMoney(subtotal - disc);
    const effTax = showTaxFields && settings.taxRegime !== 'ifu' ? Math.max(0, Number(taxRate) || 0) : 0;
    const taxAmt = showTaxFields ? roundMoney(net * (effTax / 100)) : 0;
    const del = roundMoney(Math.max(0, Number(deliveryFee) || 0));
    const preTimbre = roundMoney(net + taxAmt + del);
    const timbre =
      showTaxFields && !isPrep ? calculateCashTimbre(preTimbre, paymentMethod, !!settings.enableTimbreFiscal) : 0;
    const grand = roundMoney(preTimbre + timbre);
    const budget = roundMoney(Math.max(0, Number(expectedBudget) || 0));
    return { subtotal, disc, taxAmt, del, timbre, grand, budget, diff: roundMoney(budget - grand) };
  }, [lines, discountAmount, showTaxFields, settings.taxRegime, settings.enableTimbreFiscal, taxRate, deliveryFee, paymentMethod, isPrep, expectedBudget]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const validLines = lines.filter((l) => (l.product_id || (allowManual && l.is_manual && l.item_name.trim())) && Number(l.quantity) > 0);
    if (validLines.length === 0) {
      setError('أضف صنفاً واحداً صالحاً على الأقل بكمية موجبة');
      return;
    }

    const isDirectRealSale = isCustomerInvoice || (isWholesaleClient && executionMode === 'real_sale');

    if (isDirectRealSale) {
      const hasManual = validLines.some((l) => !l.product_id || l.is_manual);
      if (hasManual) {
        setError('البيع الفعلي (خصم المخزون) يقبل منتجات الكتالوج فقط.');
        return;
      }
      if (paymentMethod === 'credit' && !customerId) {
        setError('يجب اختيار زبون مسجّل لتسجيل الفاتورة بالآجل (الكارني).');
        return;
      }
      const creditPart = paymentMethod === 'credit'
        ? roundMoney(Math.max(0, totals.grand - Math.min(totals.grand, Math.max(0, Number(creditPaidNow) || 0))))
        : null;

      setBusy(true);
      try {
        const createdInvoice = await api.invoices.create({
          items: validLines.map((l) => ({
            product_id: l.product_id,
            quantity: Math.round(Number(l.quantity)),
            unit_sell_price: Number(l.unit_price) || 0,
          })),
          customer_id: customerId || null,
          customer_name: customerName.trim() || null,
          customer_phone: customerPhone.trim() || null,
          shipping_address: customerAddress.trim() || null,
          delivery_fee: Number(deliveryFee) > 0 ? Number(deliveryFee) : null,
          payment_method: paymentMethod,
          discount: totals.disc,
          tax_rate: showTaxFields ? Number(taxRate) || 0 : 0,
          credit_amount: creditPart,
          notes: notes.trim(),
          invoice_type: isWholesaleClient ? 'wholesale_invoice' : 'customer_invoice',
        });
        onSaved?.({ kind: 'invoice', record: createdInvoice, templateId, docLang });
      } catch (err) {
        setError(err.message || 'تعذر اعتماد الفاتورة');
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      const payload = {
        doc_kind: docKind,
        template_id: templateId,
        doc_lang: docLang,
        show_tax_fields: showTaxFields,
        customer_id: customerId || null,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        customer_address: customerAddress.trim(),
        supplier_id: supplierId || null,
        supplier_name: supplierName.trim(),
        wholesale_zone: wholesaleZone.trim(),
        valid_until: validUntil,
        expected_budget: Number(expectedBudget) || 0,
        discount_amount: totals.disc,
        tax_rate: Number(taxRate) || 0,
        delivery_fee: Number(deliveryFee) || 0,
        payment_method: paymentMethod,
        notes: notes.trim(),
        items: validLines.map((l) => ({
          product_id: l.is_manual ? null : l.product_id,
          is_manual: l.is_manual,
          item_name: l.item_name.trim(),
          unit: l.unit || 'قطعة',
          barcode_or_sku: l.barcode_or_sku || '',
          quantity: Number(l.quantity),
          unit_price: Number(l.unit_price) || 0,
          catalog_price_ref: l.catalog_price_ref,
          checked: Boolean(l.checked),
          note: l.note || '',
        })),
      };
      const saved = existingDoc
        ? await api.customDocuments.update(existingDoc.id, payload)
        : await api.customDocuments.create(payload);
      onSaved?.({ kind: 'custom', record: saved, templateId, docLang });
    } catch (err) {
      setError(err.message || 'تعذر حفظ الوثيقة');
      setBusy(false);
    }
  };

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => !busy && onClose?.()}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[92vh] w-full max-w-4xl flex-col ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2.5">
            <FileText className="h-5 w-5 text-primary" strokeWidth={1.75} />
            <div>
              <h2 className="text-base font-bold text-foreground">
                {existingDoc ? `تعديل ${existingDoc.doc_number}` : MODE_TITLES[docKind]}
              </h2>
              <p className="text-xs text-muted-foreground">
                {isDevis
                  ? 'لا يخصم المخزون ولا يؤثر على الصندوق حتى تحويله لفاتورة بيع'
                  : isPrep
                    ? 'قائمة تحضير قبل الخروج لمنطقة الجملة — لا تعدّل المخزون قبل التوريد'
                    : isCustomerInvoice
                      ? 'من الكتالوج فقط — يخصم المخزون تلقائياً ويُسجّل كبيع فعلي'
                      : 'فاتورة جملة للزبون مع حرية اختيار وساطة خارج المخزون أو بيع فعلي'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="rounded-full p-2 text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {error && (
            <div className={ALERT_ERROR_CLS}>
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          {/* Wholesale Client Mode Switch */}
          {isWholesaleClient && !existingDoc && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-transparent p-3">
              <span className="text-xs font-semibold text-foreground">وضع اعتماد فاتورة الجملة:</span>
              <div className={SEGMENT_WRAP_CLS}>
                <button type="button" onClick={() => setExecutionMode('draft')} className={segmentBtnCls(executionMode === 'draft')}>
                  وساطة / تجهيز خارج المخزون
                </button>
                <button type="button" onClick={() => setExecutionMode('real_sale')} className={segmentBtnCls(executionMode === 'real_sale')}>
                  بيع جملة فعلي (خصم المخزون)
                </button>
              </div>
            </div>
          )}

          {/* Party Info */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {isPrep ? (
              <>
                <div>
                  <label className={LABEL_CLS}>منطقة / سوق الجملة</label>
                  <input value={wholesaleZone} onChange={(e) => setWholesaleZone(e.target.value)} placeholder="مثال: العلمة، الحميز…" className={INPUT_CLS} />
                </div>
                <div>
                  <label className={LABEL_CLS}>المورد (اختياري)</label>
                  <select
                    value={supplierId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSupplierId(id);
                      const s = suppliers.find((x) => x.id === id);
                      if (s) setSupplierName(s.name || '');
                    }}
                    className={INPUT_CLS}
                  >
                    <option value="">— مورد غير محدد —</option>
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLS}>الميزانية المتوقعة (دج)</label>
                  <input type="number" min="0" step="100" value={expectedBudget} onChange={(e) => setExpectedBudget(e.target.value)} placeholder="مثال: 100000" className={`${INPUT_CLS} num-tabular`} />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className={LABEL_CLS}>اختيار زبون مسجّل</label>
                  <select value={customerId} onChange={(e) => applyCustomer(e.target.value)} className={INPUT_CLS}>
                    <option value="">— زبون عابر / يدوي —</option>
                    {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLS}>اسم الزبون</label>
                  <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="اسم العميل أو المؤسسة" className={INPUT_CLS} />
                </div>
                <div>
                  <label className={LABEL_CLS}>رقم الهاتف</label>
                  <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="05 XX XX XX XX" className={`${INPUT_CLS} num-tabular`} />
                </div>
              </>
            )}

            <div>
              <label className={LABEL_CLS}>القالب المستخدم</label>
              <select value={templateId} onChange={(e) => setTemplateId(e.target.value)} className={INPUT_CLS}>
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>{tpl.nameAr || tpl.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className={LABEL_CLS}>لغة الطباعة</label>
              <select value={docLang} onChange={(e) => setDocLang(e.target.value)} className={INPUT_CLS}>
                <option value="ar">العربية (RTL)</option>
                <option value="fr">الفرنسية (B2B)</option>
                <option value="bilingual">ثنائي اللغة (AR / FR)</option>
              </select>
            </div>

            {isDevis && (
              <div>
                <label className={LABEL_CLS}>صالح إلى غاية</label>
                <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className={INPUT_CLS} />
              </div>
            )}
          </div>

          {/* Budget live alert for wholesale prep */}
          {isPrep && totals.budget > 0 && (
            <div className={totals.diff < 0 ? ALERT_ERROR_CLS : 'rounded-[var(--radius-control)] border border-[var(--success-border)] bg-[var(--success-soft)] px-4 py-3 text-sm text-success'}>
              <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                <span className="num-tabular">الميزانية: {currency(totals.budget)} · التقدير الحالي: {currency(totals.grand)}</span>
                <span className="num-tabular">
                  {totals.diff < 0 ? `تجاوز بـ ${currency(Math.abs(totals.diff))}` : `المتبقي: ${currency(totals.diff)}`}
                </span>
              </div>
            </div>
          )}

          {/* Price Tier + Items Controls */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-foreground">الأصناف ({lines.length})</span>
                {!isPrep && (
                  <div className={SEGMENT_WRAP_CLS}>
                    {[
                      { id: 'retail', label: 'تجزئة' },
                      { id: 'half_wholesale', label: 'نصف جملة' },
                      { id: 'wholesale', label: 'جملة' },
                    ].map((t) => (
                      <button key={t.id} type="button" onClick={() => reapplyTier(t.id)} className={`px-2.5 py-1 text-xs ${segmentBtnCls(priceTier === t.id)}`}>
                        {t.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isPrep && (
                  <button type="button" onClick={fillLowStock} disabled={loadingLowStock} className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}>
                    {loadingLowStock ? <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} /> : <Boxes className="h-3.5 w-3.5" strokeWidth={1.75} />}
                    ملء بالسلع الناقصة
                  </button>
                )}
                <button type="button" onClick={() => setLines([...lines, makeEmptyLine(false)])} className="inline-flex min-h-9 items-center gap-1 rounded-[var(--radius-control)] bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.75} /> من الكتالوج
                </button>
                {allowManual && executionMode !== 'real_sale' && (
                  <button type="button" onClick={() => setLines([...lines, makeEmptyLine(true)])} className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}>
                    <PackagePlus className="h-3.5 w-3.5" strokeWidth={1.75} /> سطر يدوي حر
                  </button>
                )}
              </div>
            </div>

            {isCustomerInvoice && (
              <div className={ALERT_WARNING_CLS}>
                <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span className="text-xs">فاتورة الزبون تقبل منتجات الكتالوج فقط وتخصم المخزون فوراً عند الاعتماد.</span>
              </div>
            )}

            <div className="space-y-2">
              {lines.map((l, idx) => (
                <div key={idx} className="grid grid-cols-12 items-center gap-2 rounded-[var(--radius-control)] border border-border bg-transparent p-2">
                  {l.is_manual ? (
                    <input
                      value={l.item_name}
                      onChange={(e) => updateLine(idx, { item_name: e.target.value })}
                      placeholder="اسم الصنف اليدوي…"
                      className={`${INPUT_CLS} col-span-12 min-h-9 text-xs sm:col-span-5`}
                    />
                  ) : (
                    <select
                      value={l.product_id}
                      onChange={(e) => updateLine(idx, { product_id: e.target.value })}
                      className={`${INPUT_CLS} col-span-12 min-h-9 text-xs sm:col-span-5`}
                    >
                      <option value="">اختر منتجاً من الكتالوج…</option>
                      {products
                        .filter((p) => !p.is_frozen && (!isPrep || (!p.is_service && !p.is_bundle)))
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (متوفر: {p.stock_quantity})
                          </option>
                        ))}
                    </select>
                  )}

                  <input
                    value={l.unit}
                    onChange={(e) => updateLine(idx, { unit: e.target.value })}
                    placeholder="وحدة"
                    className={`${INPUT_CLS} col-span-3 min-h-9 text-center text-xs sm:col-span-2`}
                  />
                  <input
                    type="number"
                    min={isCustomerInvoice || executionMode === 'real_sale' ? '1' : '0.01'}
                    step={isCustomerInvoice || executionMode === 'real_sale' ? '1' : 'any'}
                    value={l.quantity}
                    onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                    className={`${INPUT_CLS} num-tabular col-span-3 min-h-9 text-center text-xs sm:col-span-1`}
                    aria-label="الكمية"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={l.unit_price}
                    onChange={(e) => updateLine(idx, { unit_price: e.target.value })}
                    className={`${INPUT_CLS} num-tabular col-span-4 min-h-9 text-xs sm:col-span-2`}
                    aria-label="السعر"
                  />
                  <div className="num-tabular col-span-10 text-end text-xs font-semibold text-foreground sm:col-span-1">
                    {currency((Number(l.quantity) || 0) * (Number(l.unit_price) || 0))}
                  </div>
                  <button
                    type="button"
                    disabled={lines.length === 1}
                    onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                    aria-label="حذف السطر"
                    className="col-span-2 flex h-9 items-center justify-center rounded-[var(--radius-control)] text-destructive hover:bg-[var(--destructive-soft)] disabled:opacity-35 sm:col-span-1"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Tax & Payment */}
          <div className="grid grid-cols-1 gap-4 rounded-[var(--radius-control)] border border-border bg-transparent p-4 sm:grid-cols-2 lg:grid-cols-4">
            {(isDevis || isPrep) && (
              <label className="col-span-full flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
                <input
                  type="checkbox"
                  checked={showTaxFields}
                  onChange={(e) => setShowTaxFields(e.target.checked)}
                  className="size-4 accent-[var(--primary)]"
                />
                <span>إظهار الحقول الضريبية (TVA / الطابع / RC / NIF) على هذه الوثيقة</span>
              </label>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted-foreground">التخفيض (دج)</label>
              <input type="number" min="0" step="10" value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} className={`${INPUT_CLS} num-tabular min-h-9`} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted-foreground">TVA (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                disabled={!showTaxFields || settings.taxRegime === 'ifu'}
                value={showTaxFields && settings.taxRegime !== 'ifu' ? taxRate : 0}
                onChange={(e) => setTaxRate(e.target.value)}
                className={`${INPUT_CLS} num-tabular min-h-9 disabled:opacity-45`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted-foreground">رسوم التوصيل (دج)</label>
              <input type="number" min="0" step="50" value={deliveryFee} onChange={(e) => setDeliveryFee(e.target.value)} className={`${INPUT_CLS} num-tabular min-h-9`} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted-foreground">طريقة الدفع</label>
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className={`${INPUT_CLS} min-h-9`}>
                {Object.entries(PAYMENT_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>{lbl}</option>
                ))}
              </select>
            </div>
            {(isCustomerInvoice || executionMode === 'real_sale') && paymentMethod === 'credit' && (
              <div className="col-span-full sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-muted-foreground">تسبيق مدفوع الآن (اتركه 0 للدين الكامل)</label>
                <input type="number" min="0" max={totals.grand} step="50" value={creditPaidNow} onChange={(e) => setCreditPaidNow(e.target.value)} className={`${INPUT_CLS} num-tabular min-h-9`} />
              </div>
            )}
          </div>

          <div>
            <label className={LABEL_CLS}>ملاحظات / شروط</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={`${INPUT_CLS} min-h-16 resize-none`} />
          </div>
        </div>

        {/* Sticky Footer Summary */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border px-4 py-3">
          <div className="space-y-0.5 text-xs">
            <p className="num-tabular text-muted-foreground">
              الصافي: {currency(totals.subtotal - totals.disc)}
              {totals.taxAmt > 0 ? ` · TVA: ${currency(totals.taxAmt)}` : ''}
              {totals.timbre > 0 ? ` · طابع: ${currency(totals.timbre)}` : ''}
            </p>
            <p className="num-tabular text-lg font-bold text-primary">الإجمالي: {currency(totals.grand)}</p>
          </div>
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={onClose} disabled={busy} className={SECONDARY_BTN_CLS}>إلغاء</button>
            <GlowButton type="submit" disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} /> : <Save className="h-4 w-4" strokeWidth={1.75} />}
              {isCustomerInvoice || (isWholesaleClient && executionMode === 'real_sale')
                ? 'اعتماد كبيع فعلي وطباعة'
                : existingDoc
                  ? 'حفظ التعديلات'
                  : 'حفظ الوثيقة'}
            </GlowButton>
          </div>
        </div>
      </form>
    </div>
  );
}
