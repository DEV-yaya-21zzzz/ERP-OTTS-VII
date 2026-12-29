import { useEffect, useState } from 'react';
import { AlertTriangle, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { currency } from '../lib/format';
import { PAYMENT_LABELS, roundMoney } from '../lib/fiscal';
import {
  ALERT_ERROR_CLS,
  INPUT_CLS,
  LABEL_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
} from '../lib/ui';
import GlowButton from './GlowButton';

export default function PurchaseOrderModal({ suppliers, initialSupplierId = '', onClose, onSaved }) {
  const [supplierId, setSupplierId] = useState(initialSupplierId);
  const [supplierName, setSupplierName] = useState('');
  const [products, setProducts] = useState([]);
  const [lines, setLines] = useState([{ product_id: '', quantity: 1, unit_cost: 0 }]);
  const [taxAmount, setTaxAmount] = useState('0');
  const [paidAmount, setPaidAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.products
      .list({ includeFrozen: '1' })
      .then((ps) => setProducts((ps || []).filter((p) => !p.is_service && !p.is_bundle)))
      .catch(() => setProducts([]));
  }, []);

  const updateLine = (idx, patch) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const next = { ...l, ...patch };
        if (patch.product_id) {
          const p = products.find((x) => x.id === patch.product_id);
          if (p && Number(p.buy_price) > 0) next.unit_cost = Number(p.buy_price);
        }
        return next;
      })
    );
  };

  const subtotal = roundMoney(
    lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unit_cost) || 0), 0)
  );
  const taxNum = roundMoney(Math.max(0, Number(taxAmount) || 0));
  const total = roundMoney(subtotal + taxNum);
  const effectivePaid = paidAmount === '' ? total : Math.max(0, Math.min(total, Number(paidAmount) || 0));

  const submit = async (e) => {
    e.preventDefault();
    const validLines = lines
      .filter((l) => l.product_id && Number(l.quantity) > 0)
      .map((l) => ({
        product_id: l.product_id,
        quantity: Number(l.quantity),
        unit_cost: Number(l.unit_cost) || 0,
      }));
    if (validLines.length === 0) {
      setError('أضف صنفاً واحداً على الأقل بكمية موجبة');
      return;
    }

    setBusy(true);
    setError('');
    try {
      await api.suppliers.createPurchase({
        supplier_id: supplierId || null,
        supplier_name: supplierName.trim(),
        items: validLines,
        tax_amount: taxNum,
        paid_amount: effectivePaid,
        payment_method: paymentMethod,
        notes: notes.trim(),
      });
      onSaved?.();
    } catch (err) {
      setError(err.message || 'تعذر تسجيل فاتورة الشراء');
      setBusy(false);
    }
  };

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => !busy && onClose?.()}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[90vh] w-full max-w-2xl flex-col ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-4 w-4 text-primary" strokeWidth={1.75} />
            <h2 className="text-base font-semibold text-foreground">تسجيل فاتورة شراء وتوريد مخزون</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {error && (
            <div className={ALERT_ERROR_CLS}>
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLS}>المورد المسجل</label>
              <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={INPUT_CLS}>
                <option value="">— مورد عابر —</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            {!supplierId && (
              <div>
                <label className={LABEL_CLS}>اسم المورد العابر</label>
                <input value={supplierName} onChange={(e) => setSupplierName(e.target.value)} placeholder="اسم المورد…" className={INPUT_CLS} />
              </div>
            )}
            <div>
              <label className={LABEL_CLS}>طريقة الدفع</label>
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className={INPUT_CLS}>
                {Object.entries(PAYMENT_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>{lbl}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-foreground">السلع الواردة</span>
              <button
                type="button"
                onClick={() => setLines([...lines, { product_id: '', quantity: 1, unit_cost: 0 }])}
                className="inline-flex items-center gap-1 rounded-[var(--radius-control)] bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} /> إضافة صنف
              </button>
            </div>

            <div className="space-y-2">
              {lines.map((l, idx) => (
                <div key={idx} className="grid grid-cols-12 items-center gap-2">
                  <select
                    value={l.product_id}
                    onChange={(e) => updateLine(idx, { product_id: e.target.value })}
                    className={`${INPUT_CLS} col-span-6 text-xs`}
                  >
                    <option value="">اختر منتجاً…</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({p.stock_quantity})</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={l.quantity}
                    onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                    className={`${INPUT_CLS} col-span-2 num-tabular text-center text-xs`}
                    placeholder="الكمية"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={l.unit_cost}
                    onChange={(e) => updateLine(idx, { unit_cost: e.target.value })}
                    className={`${INPUT_CLS} col-span-3 num-tabular text-xs`}
                    placeholder="التكلفة"
                  />
                  <button
                    type="button"
                    disabled={lines.length === 1}
                    onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                    className="col-span-1 flex h-10 items-center justify-center rounded-[var(--radius-control)] text-destructive hover:bg-[var(--destructive-soft)] disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className={LABEL_CLS}>TVA الشراء (إن وُجد)</label>
              <input type="number" min="0" step="0.01" value={taxAmount} onChange={(e) => setTaxAmount(e.target.value)} className={`${INPUT_CLS} num-tabular`} />
            </div>
            <div>
              <label className={LABEL_CLS}>المبلغ المدفوع الآن</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                placeholder={String(total)}
                className={`${INPUT_CLS} num-tabular`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>ملاحظات</label>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="رقم الفاتورة المرفقة" className={INPUT_CLS} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border bg-transparent px-4 py-3 text-sm">
            <span className="text-muted-foreground">الإجمالي الكلي لفاتورة الشراء:</span>
            <span className="num-tabular text-lg font-bold text-primary">{currency(total)}</span>
          </div>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-border px-4 py-3">
          <button type="button" disabled={busy} onClick={onClose} className={SECONDARY_BTN_CLS}>إلغاء</button>
          <GlowButton type="submit" disabled={busy}>
            {busy ? 'جارٍ التوريد…' : 'اعتماد الشراء وزيادة المخزون'}
          </GlowButton>
        </div>
      </form>
    </div>
  );
}
