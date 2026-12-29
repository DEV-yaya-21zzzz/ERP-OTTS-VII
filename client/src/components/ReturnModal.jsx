import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckSquare, RotateCcw, Square, X } from 'lucide-react';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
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

/**
 * Modal for processing full or partial invoice returns / credit notes (Avoir).
 */
export default function ReturnModal({ invoice, onClose, onReturned }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quantities, setQuantities] = useState({});
  const [restock, setRestock] = useState(true);
  const [refundMethod, setRefundMethod] = useState(
    invoice?.payment_method === 'credit' ? 'credit' : 'cash'
  );
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.invoices
      .get(invoice.id)
      .then((res) => {
        if (!active) return;
        setDetail(res);
        const init = {};
        for (const it of res.items || []) {
          init[it.id] = Number(it.quantity) || 0;
        }
        setQuantities(init);
      })
      .catch((e) => {
        if (active) setError(e.message || 'تعذر تحميل تفاصيل الفاتورة');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [invoice.id]);

  const items = detail?.items || [];

  const discountRatio = useMemo(() => {
    const gross = items.reduce(
      (s, it) => s + (Number(it.unit_sell_price) || 0) * (Number(it.quantity) || 0),
      0
    );
    if (gross <= 0) return 0;
    return Math.min(1, (Number(detail?.discount_amount) || 0) / gross);
  }, [detail, items]);

  const preview = useMemo(() => {
    let net = 0;
    let selectedCount = 0;
    for (const it of items) {
      const q = Math.max(0, Math.min(Number(it.quantity) || 0, Math.round(Number(quantities[it.id]) || 0)));
      if (q > 0) {
        selectedCount += q;
        const unitEff = roundMoney((Number(it.unit_sell_price) || 0) * (1 - discountRatio));
        net = roundMoney(net + unitEff * q);
      }
    }
    const taxRate = Number(detail?.tax_rate) || 0;
    const tax = roundMoney(net * (taxRate / 100));
    return {
      selectedCount,
      net,
      tax,
      total: roundMoney(net + tax),
    };
  }, [items, quantities, discountRatio, detail]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payloadItems = items
      .map((it) => ({
        invoice_item_id: it.id,
        product_id: it.product_id,
        quantity: Math.round(Number(quantities[it.id]) || 0),
      }))
      .filter((x) => x.quantity > 0);

    if (payloadItems.length === 0) {
      setError('حدد كمية صنف واحد على الأقل للإرجاع');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const retDoc = await api.invoices.returnInvoice(invoice.id, {
        items: payloadItems,
        restock,
        refund_method: refundMethod,
        reason: reason.trim(),
      });
      onReturned?.(retDoc);
    } catch (err) {
      setError(err.message || 'تعذر تسجيل المرتجع');
    } finally {
      setBusy(false);
    }
  };

  const toggleAll = (all) => {
    const next = {};
    for (const it of items) {
      next[it.id] = all ? Number(it.quantity) || 0 : 0;
    }
    setQuantities(next);
  };

  const availableMethods = detail?.customer_id
    ? ['cash', 'baridimob', 'card', 'cheque', 'credit']
    : ['cash', 'baridimob', 'card', 'cheque'];

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={() => !busy && onClose?.()}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] text-warning">
              <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">
                مرتجع / إشعار دائن — {invoice.invoice_number}
              </h2>
              <p className="text-xs text-muted-foreground">
                {invoice.customer_name || 'زبون عابر'} · {PAYMENT_LABELS[invoice.payment_method] || 'نقداً'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-xl p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {error && (
            <div className={ALERT_ERROR_CLS}>
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">جارٍ تحميل أصناف الفاتورة…</p>
          ) : (
            <>
              {detail?.returns?.length > 0 && (
                <div className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-4 py-2.5 text-xs text-foreground">
                  يوجد {number(detail.returns.length)} مرتجع سابق على هذه الفاتورة:{' '}
                  {detail.returns.map((r) => r.invoice_number).join('، ')}
                </div>
              )}

              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-sm font-semibold text-foreground">الأصناف المطلوب إرجاعها</span>
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => toggleAll(true)}
                      className="font-medium text-primary hover:underline"
                    >
                      تحديد الكل
                    </button>
                    <span className="text-muted-foreground">·</span>
                    <button
                      type="button"
                      onClick={() => toggleAll(false)}
                      className="font-medium text-muted-foreground hover:text-foreground"
                    >
                      إلغاء الكل
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                  {items.map((it) => {
                    const maxQ = Number(it.quantity) || 0;
                    const q = Math.max(0, Math.min(maxQ, Math.round(Number(quantities[it.id]) || 0)));
                    return (
                      <div key={it.id} className="flex items-center gap-3 bg-card px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setQuantities({ ...quantities, [it.id]: q > 0 ? 0 : maxQ })}
                          className="text-primary"
                          aria-label={q > 0 ? 'إلغاء الصنف' : 'تحديد الصنف'}
                        >
                          {q > 0 ? (
                            <CheckSquare className="h-4 w-4" strokeWidth={1.75} />
                          ) : (
                            <Square className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-foreground">{it.product_name}</p>
                          <p className="num-tabular text-xs text-muted-foreground">
                            سعر الوحدة: {currency(it.unit_sell_price)} · الكمية الأصلية: {number(maxQ)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="text-xs text-muted-foreground">الكمية:</label>
                          <input
                            type="number"
                            min={0}
                            max={maxQ}
                            value={q}
                            onChange={(e) =>
                              setQuantities({
                                ...quantities,
                                [it.id]: Math.max(0, Math.min(maxQ, Math.round(Number(e.target.value) || 0))),
                              })
                            }
                            className={`${INPUT_CLS} num-tabular min-h-9 w-20 py-1 text-center text-sm`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={LABEL_CLS}>طريقة تسوية الاسترداد</label>
                  <select
                    value={refundMethod}
                    onChange={(e) => setRefundMethod(e.target.value)}
                    className={INPUT_CLS}
                  >
                    {availableMethods.map((m) => (
                      <option key={m} value={m}>
                        {m === 'credit' ? 'خصم من دين الزبون (كارني)' : PAYMENT_LABELS[m] || m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLS}>سبب الإرجاع (اختياري)</label>
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="مثال: استبدال المقاس أو تلف"
                    className={INPUT_CLS}
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-[var(--radius-control)] border border-border bg-muted/40 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-foreground">إعادة الكميات المرتجعة إلى المخزون</p>
                  <p className="text-xs text-muted-foreground">
                    قم بإلغاء التحديد إذا كانت البضاعة تالفة ولا تصلح لإعادة البيع
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={restock}
                  onChange={(e) => setRestock(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm">
                <span className="text-muted-foreground">
                  إجمالي الاسترداد المتوقع ({number(preview.selectedCount)} وحدة):
                </span>
                <span className="num-tabular text-lg font-bold text-destructive">
                  -{currency(preview.total)}
                </span>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-border px-6 py-4">
          <button type="button" disabled={busy} onClick={onClose} className={SECONDARY_BTN_CLS}>
            إلغاء
          </button>
          <GlowButton type="submit" disabled={busy || loading || preview.selectedCount === 0}>
            {busy ? 'جارٍ التنفيذ…' : 'اعتماد إشعار المرتجع'}
          </GlowButton>
        </div>
      </form>
    </div>
  );
}
