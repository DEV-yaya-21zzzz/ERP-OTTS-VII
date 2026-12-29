import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Phone,
  Receipt,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import { PAYMENT_LABELS } from '../lib/fiscal';
import {
  ALERT_ERROR_CLS,
  ALERT_SUCCESS_CLS,
  BADGE_DANGER_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_PRIMARY_CLS,
  BADGE_SUCCESS_CLS,
  CARD_CLS,
  INPUT_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import GlowButton from './GlowButton';

export default function CustomerDrawer({ customerId, onClose, onUpdated }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('invoices');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [payNote, setPayNote] = useState('');
  const [paying, setPaying] = useState(false);
  const [redeemQty, setRedeemQty] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.customers.get(customerId);
      setData(res);
      if (res.customer.balance_due > 0 && !payAmount) {
        setPayAmount(String(res.customer.balance_due));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    load();
  }, [load]);

  const submitPayment = async (e) => {
    e.preventDefault();
    setError('');
    setMsg('');
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      setError('أدخل مبلغاً صحيحاً للتسديد');
      return;
    }
    setPaying(true);
    try {
      await api.customers.recordPayment(customerId, {
        amount: amt,
        payment_method: payMethod,
        note: payNote,
      });
      setPayAmount('');
      setPayNote('');
      setMsg('تم تسجيل الدفعة وتحديث الرصيد بنجاح');
      await load();
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setPaying(false);
    }
  };

  const handleRedeem = async () => {
    const pts = Math.round(Number(redeemQty) || 0);
    if (!pts || pts <= 0) return;
    setError('');
    setMsg('');
    try {
      await api.customers.redeemPoints(customerId, { points: pts });
      setRedeemQty('');
      setMsg(`تم استبدال ${number(pts)} نقطة ولاء بنجاح`);
      await load();
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    }
  };

  const handlePdf = async () => {
    setDownloadingPdf(true);
    try {
      await api.print.downloadPdf(
        api.customers.statementPdfUrl(customerId, true),
        `statement-${customerId}.pdf`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const c = data?.customer;

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[92vh] w-full max-w-3xl flex-col ${MODAL_PANEL_CLS}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-foreground">
              {c?.name || 'ملف الزبون'}
            </h2>
            {c && (
              <p className="num-tabular mt-0.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                {c.phone && (
                  <span className="flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5" /> {c.phone}
                  </span>
                )}
                {c.nif && <span>NIF: {c.nif}</span>}
                {c.rc && <span>RC: {c.rc}</span>}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={downloadingPdf || !c}
              onClick={handlePdf}
              className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
            >
              {downloadingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              كشف الحساب PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="rounded-xl p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {loading && !c ? (
            <div className="flex h-48 items-center justify-center text-muted-foreground">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
            </div>
          ) : c ? (
            <>
              {error && <div className={ALERT_ERROR_CLS}>{error}</div>}
              {msg && (
                <div className={ALERT_SUCCESS_CLS}>
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{msg}</span>
                </div>
              )}

              {/* Financial Summary */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className={`${CARD_CLS} p-4`}>
                  <p className="text-xs text-muted-foreground">إجمالي المشتريات</p>
                  <p className="num-tabular mt-1 text-base font-bold text-foreground">
                    {currency(c.total_spent)}
                  </p>
                </div>
                <div className={`${CARD_CLS} p-4`}>
                  <p className="text-xs text-muted-foreground">إجمالي الآجل (الكارني)</p>
                  <p className="num-tabular mt-1 text-base font-bold text-foreground">
                    {currency(c.credit_total)}
                  </p>
                </div>
                <div className={`${CARD_CLS} p-4`}>
                  <p className="text-xs text-muted-foreground">المدفوع من الدين</p>
                  <p className="num-tabular mt-1 text-base font-bold text-success">
                    {currency(c.paid_total)}
                  </p>
                </div>
                <div className={`${CARD_CLS} p-4`}>
                  <p className="text-xs text-muted-foreground">الرصيد المتبقي (الدين)</p>
                  <p
                    className={`num-tabular mt-1 text-lg font-bold ${
                      c.balance_due > 0 ? 'text-destructive' : 'text-success'
                    }`}
                  >
                    {currency(c.balance_due)}
                  </p>
                </div>
              </div>

              {/* Record Debt Payment */}
              {c.balance_due > 0 && (
                <form
                  onSubmit={submitPayment}
                  className={`${CARD_CLS} space-y-3 bg-muted/30 p-4`}
                >
                  <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Wallet className="h-4 w-4 text-primary" /> تسديد دفعة من دين الزبون
                  </p>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <input
                      type="number"
                      min="1"
                      max={c.balance_due}
                      step="0.01"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      placeholder="المبلغ (دج)"
                      className={`${INPUT_CLS} num-tabular`}
                    />
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value)}
                      className={INPUT_CLS}
                    >
                      <option value="cash">نقداً (صندوق)</option>
                      <option value="baridimob">بريدي موب</option>
                      <option value="card">بطاقة بنكية</option>
                      <option value="cheque">شيك</option>
                    </select>
                    <input
                      value={payNote}
                      onChange={(e) => setPayNote(e.target.value)}
                      placeholder="ملاحظة (اختياري)"
                      className={INPUT_CLS}
                    />
                    <GlowButton type="submit" disabled={paying} className="w-full">
                      {paying && <Loader2 className="h-4 w-4 animate-spin" />}
                      تسجيل التسديد
                    </GlowButton>
                  </div>
                </form>
              )}

              {/* Loyalty */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/35 px-4 py-3">
                <div className="flex items-center gap-2.5 text-sm">
                  <Award className="h-5 w-5 text-primary" />
                  <span>نقاط الولاء:</span>
                  <span className={BADGE_PRIMARY_CLS}>{number(c.loyalty_points)} نقطة</span>
                  {c.discount_percent > 0 && (
                    <span className={BADGE_SUCCESS_CLS}>خصم VIP {c.discount_percent}%</span>
                  )}
                </div>
                {c.loyalty_points > 0 && (
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      max={c.loyalty_points}
                      value={redeemQty}
                      onChange={(e) => setRedeemQty(e.target.value)}
                      placeholder="نقاط للاستبدال"
                      className={`${INPUT_CLS} num-tabular min-h-9 w-36 py-1 text-xs`}
                    />
                    <button
                      type="button"
                      onClick={handleRedeem}
                      className={`${SECONDARY_BTN_CLS} min-h-9 px-3 py-1.5 text-xs`}
                    >
                      استبدال
                    </button>
                  </div>
                )}
              </div>

              {/* Invoices & Payments History Tabs */}
              <div className="space-y-3">
                <div className={SEGMENT_WRAP_CLS}>
                  <button
                    type="button"
                    onClick={() => setTab('invoices')}
                    className={segmentBtnCls(tab === 'invoices')}
                  >
                    <FileText className="h-4 w-4" /> الفواتير ({number(data.invoices.length)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('payments')}
                    className={segmentBtnCls(tab === 'payments')}
                  >
                    <Receipt className="h-4 w-4" /> الدفعات المستلمة ({number(data.payments.length)})
                  </button>
                </div>

                {tab === 'invoices' ? (
                  data.invoices.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                      لا توجد فواتير مسجلة لهذا الزبون بعد
                    </p>
                  ) : (
                    <div className="divide-y divide-border rounded-xl border border-border">
                      {data.invoices.map((inv) => {
                        const gross =
                          (Number(inv.total_sell_amount) || 0) +
                          (Number(inv.tax_amount) || 0) +
                          (Number(inv.timbre_amount) || 0) +
                          (Number(inv.delivery_fee) || 0);
                        return (
                          <div
                            key={inv.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                          >
                            <div>
                              <p className="num-tabular font-mono font-semibold text-foreground">
                                {inv.invoice_number}
                              </p>
                              <p className="num-tabular text-xs text-muted-foreground">
                                {inv.created_at} · {PAYMENT_LABELS[inv.payment_method] || inv.payment_method}
                              </p>
                            </div>
                            <div className="text-end">
                              <p className="num-tabular font-bold text-foreground">
                                {currency(gross)}
                              </p>
                              {inv.credit_amount > 0 ? (
                                <span className={BADGE_DANGER_CLS}>
                                  آجل: {currency(inv.credit_amount)}
                                </span>
                              ) : inv.doc_type === 'return' ? (
                                <span className={BADGE_NEUTRAL_CLS}>مرتجع</span>
                              ) : (
                                <span className={BADGE_SUCCESS_CLS}>مدفوعة</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : data.payments.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    لم يتم تسجيل أي دفعات تسديد بعد
                  </p>
                ) : (
                  <div className="divide-y divide-border rounded-xl border border-border">
                    {data.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between px-4 py-3 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-success">{currency(p.amount)}</p>
                          <p className="num-tabular text-xs text-muted-foreground">
                            {p.created_at} · {PAYMENT_LABELS[p.payment_method] || p.payment_method}
                            {p.note && ` · ${p.note}`}
                          </p>
                        </div>
                        <span className={BADGE_SUCCESS_CLS}>مسدّد</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
