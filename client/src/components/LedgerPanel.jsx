import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Pencil,
  Printer,
  Scale,
  Search,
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
  BADGE_WARNING_CLS,
  CARD_CLS,
  INPUT_CLS,
  LABEL_CLS,
  MODAL_OVERLAY_CLS,
  MODAL_PANEL_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import GlowButton from './GlowButton';
import ManagerConfirmModal from './products/ManagerConfirmModal';

const EVENT_LABELS = {
  sale_cash: 'بيع نقداً',
  sale_card: 'بيع بطاقة',
  sale_baridimob: 'بيع بريدي موب',
  sale_cheque: 'بيع شيك',
  sale_credit: 'بيع بالآجل',
  return: 'مرتجع',
  purchase_cash: 'توريد نقداً',
  purchase_credit: 'توريد بالآجل',
  payment: 'دفعة تسديد',
  payment_void: 'إلغاء دفعة',
  payment_edit: 'تعديل دفعة',
  adjustment_debit: 'تسوية مدينة (+)',
  adjustment_credit: 'تسوية دائنة (-)',
  profile_updated: 'تعديل الملف',
  loyalty_redeem: 'استبدال نقاط',
};

function eventBadgeCls(type) {
  if (type === 'payment' || type === 'adjustment_credit' || type === 'return') return BADGE_SUCCESS_CLS;
  if (type === 'sale_credit' || type === 'purchase_credit' || type === 'payment_void' || type === 'adjustment_debit') {
    return BADGE_DANGER_CLS;
  }
  if (type === 'payment_edit') return BADGE_WARNING_CLS;
  return BADGE_NEUTRAL_CLS;
}

function formatNetBalance(val) {
  const n = Number(val) || 0;
  if (n > 0.009) return { text: currency(n), cls: 'text-destructive', tag: 'دين' };
  if (n < -0.009) return { text: currency(Math.abs(n)), cls: 'text-success', tag: 'تسبيق' };
  return { text: currency(0), cls: 'text-muted-foreground', tag: 'مصفّى' };
}

export default function LedgerPanel({
  entityType = 'customer',
  entityId,
  balanceDue = 0,
  advanceBalance = 0,
  openDocs = [],
  payments = [],
  onChanged,
  initialSubTab = 'history',
}) {
  const isCust = entityType === 'customer';
  const clientApi = isCust ? api.customers : api.suppliers;
  const docNumKey = isCust ? 'invoice_number' : 'purchase_number';

  const [subTab, setSubTab] = useState(initialSubTab);

  // Payment form state
  const [amount, setAmount] = useState(balanceDue > 0 ? String(balanceDue) : '');
  const [method, setMethod] = useState('cash');
  const [targetDocId, setTargetDocId] = useState('');
  const [note, setNote] = useState('');
  const [paying, setPaying] = useState(false);
  const [lastReceipt, setLastReceipt] = useState(null);

  // History pagination & filter state
  const [histItems, setHistItems] = useState([]);
  const [histPage, setHistPage] = useState(1);
  const [histPages, setHistPages] = useState(1);
  const [histTotal, setHistTotal] = useState(0);
  const [histLoading, setHistLoading] = useState(true);
  const [histType, setHistType] = useState('');
  const [histFrom, setHistFrom] = useState('');
  const [histTo, setHistTo] = useState('');
  const [histSearch, setHistSearch] = useState('');

  // Adjustment modal
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjForm, setAdjForm] = useState({ direction: 'credit', amount: '', reason: '', note: '' });

  // Edit / Void payment modals
  const [editPay, setEditPay] = useState(null);
  const [voidPay, setVoidPay] = useState(null);
  const [voidReason, setVoidReason] = useState('');

  // Manager PIN confirmation dialog
  const [pinTask, setPinTask] = useState(null);

  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [pdfBusy, setPdfBusy] = useState('');

  const loadHistory = useCallback(async () => {
    setHistLoading(true);
    try {
      const res = await clientApi.history(entityId, {
        page: histPage,
        limit: 25,
        type: histType,
        from: histFrom,
        to: histTo,
        search: histSearch,
      });
      setHistItems(res.items || []);
      setHistTotal(res.total || 0);
      setHistPages(res.pages || 1);
    } catch (err) {
      setError(err.message || 'تعذر تحميل سجل الحركات');
    } finally {
      setHistLoading(false);
    }
  }, [clientApi, entityId, histPage, histType, histFrom, histTo, histSearch]);

  useEffect(() => {
    const t = setTimeout(loadHistory, 180);
    return () => clearTimeout(t);
  }, [loadHistory]);

  const downloadReceipt = async (paymentId, receiptNum, paper = 'thermal_80') => {
    const key = `${paymentId}-${paper}`;
    setPdfBusy(key);
    try {
      await api.print.downloadPdf(
        clientApi.paymentReceiptPdfUrl(paymentId, paper, true),
        `${receiptNum || paymentId}-${paper}.pdf`
      );
    } catch (err) {
      setError(err.message || 'تعذر تحميل الوصل');
    } finally {
      setPdfBusy('');
    }
  };

  const downloadStatement = async () => {
    setPdfBusy('statement');
    try {
      await api.print.downloadPdf(
        clientApi.statementPdfUrl(entityId, true, { from: histFrom, to: histTo }),
        `${entityType}-statement-${entityId}.pdf`
      );
    } catch (err) {
      setError(err.message || 'تعذر تحميل كشف الحساب');
    } finally {
      setPdfBusy('');
    }
  };

  const submitPayment = async (e) => {
    e.preventDefault();
    setError('');
    setMsg('');
    const numAmt = Number(amount);
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      setError('يرجى إدخال مبلغ دفع صحيح أكبر من 0');
      return;
    }
    setPaying(true);
    try {
      const payload = {
        amount: numAmt,
        payment_method: method,
        note: note.trim(),
        ...(isCust ? { invoice_id: targetDocId || null } : { purchase_id: targetDocId || null }),
      };
      const res = await clientApi.recordPayment(entityId, payload);
      setLastReceipt(res.payment);
      setAmount('');
      setNote('');
      setTargetDocId('');
      const advNote =
        res.advance_amount > 0 ? ` · فائض تسبيق/رصيد دائن: ${currency(res.advance_amount)}` : '';
      setMsg(`تم تسجيل الدفعة ${res.payment?.receipt_number || ''} بنجاح${advNote}`);
      setHistPage(1);
      await loadHistory();
      onChanged?.();
    } catch (err) {
      setError(err.message || 'تعذر تسجيل الدفعة');
    } finally {
      setPaying(false);
    }
  };

  const runPinTask = async (managerAuth) => {
    if (!pinTask) return;
    setError('');
    setMsg('');
    if (pinTask.kind === 'void') {
      await clientApi.voidPayment(entityId, pinTask.payment.id, {
        reason: pinTask.reason,
        manager_auth: managerAuth,
      });
      setVoidPay(null);
      setVoidReason('');
      setMsg(`تم إلغاء الدفعة ${pinTask.payment.receipt_number || ''} وإعادة حساب الرصيد`);
    } else if (pinTask.kind === 'edit') {
      await clientApi.editPayment(entityId, pinTask.payment.id, {
        amount: Number(pinTask.draft.amount),
        payment_method: pinTask.draft.payment_method,
        note: pinTask.draft.note,
        reason: pinTask.draft.reason,
        manager_auth: managerAuth,
      });
      setEditPay(null);
      setMsg(`تم تعديل الدفعة ${pinTask.payment.receipt_number || ''} وإعادة توزيع FIFO`);
    } else if (pinTask.kind === 'adjust') {
      await clientApi.recordAdjustment(entityId, {
        direction: pinTask.draft.direction,
        amount: Number(pinTask.draft.amount),
        reason: pinTask.draft.reason,
        note: pinTask.draft.note,
        manager_auth: managerAuth,
      });
      setAdjOpen(false);
      setAdjForm({ direction: 'credit', amount: '', reason: '', note: '' });
      setMsg('تم تسجيل التسوية اليدوية في الدفتر وسجل التدقيق');
    }
    setPinTask(null);
    await loadHistory();
    onChanged?.();
  };

  return (
    <div className="space-y-5">
      {error && <div className={ALERT_ERROR_CLS}>{error}</div>}
      {msg && (
        <div className={`${ALERT_SUCCESS_CLS} flex-wrap justify-between`}>
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            {msg}
          </span>
          {lastReceipt?.id && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadReceipt(lastReceipt.id, lastReceipt.receipt_number, 'thermal_80')}
                className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}
              >
                <Printer className="h-3.5 w-3.5" strokeWidth={1.75} /> وصل حراري 80mm
              </button>
              <button
                type="button"
                onClick={() => downloadReceipt(lastReceipt.id, lastReceipt.receipt_number, 'a4')}
                className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.75} /> وصل A4
              </button>
            </div>
          )}
        </div>
      )}

      {/* Settlement Form (always accessible for debt OR advance deposit) */}
      <form onSubmit={submitPayment} className={`${CARD_CLS} space-y-4 bg-muted/25 p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
              <Wallet className="h-4 w-4 text-primary" strokeWidth={1.75} />
              {isCust ? 'تسوية دين / إضافة تسبيق (دفعة من الزبون)' : 'تسوية دين / تسبيق (دفعة للمورد)'}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              منفصلة عن صندوق الوردية وتقرير Z · أي فائض يُحفظ تلقائياً كرصيد دائن (تسبيق)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {balanceDue > 0 && (
              <button
                type="button"
                onClick={() => setAmount(String(balanceDue))}
                className="rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-primary hover:bg-muted"
              >
                ملء كامل الدين: {currency(balanceDue)}
              </button>
            )}
            <button
              type="button"
              onClick={() => setAdjOpen(true)}
              className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}
            >
              <Scale className="h-3.5 w-3.5" strokeWidth={1.75} /> تسوية يدوية (PIN)
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">المبلغ (دج) *</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="مثال: 50000"
              className={`${INPUT_CLS} num-tabular`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">طريقة الدفع</label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className={INPUT_CLS}>
              <option value="cash">نقداً</option>
              <option value="baridimob">بريدي موب</option>
              <option value="card">بطاقة بنكية</option>
              <option value="cheque">شيك</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">توزيع الدفعة</label>
            <select value={targetDocId} onChange={(e) => setTargetDocId(e.target.value)} className={INPUT_CLS}>
              <option value="">الأقدم أولاً تلقائياً</option>
              {openDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d[docNumKey]} — متبقي {currency(d.remaining)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">ملاحظة</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="اختياري (مرجع تحويل، شيك…)"
              className={INPUT_CLS}
            />
          </div>
          <div className="flex items-end">
            <GlowButton type="submit" disabled={paying} className="w-full min-h-11">
              {paying && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />}
              تسجيل الدفعة
            </GlowButton>
          </div>
        </div>

        {advanceBalance > 0 && (
          <p className="text-xs font-semibold text-success">
            الرصيد الدائن المتاح حالياً (تسبيق): <span className="num-tabular">{currency(advanceBalance)}</span>
          </p>
        )}
      </form>

      {/* Sub-tabs: Unified History vs Payments */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={SEGMENT_WRAP_CLS}>
          <button type="button" onClick={() => setSubTab('history')} className={segmentBtnCls(subTab === 'history')}>
            سجل الدفتر والتاريخ ({number(histTotal)})
          </button>
          <button type="button" onClick={() => setSubTab('payments')} className={segmentBtnCls(subTab === 'payments')}>
            الدفعات والوصولات ({number(payments.length)})
          </button>
        </div>

        <button
          type="button"
          disabled={pdfBusy === 'statement'}
          onClick={downloadStatement}
          className={`${SECONDARY_BTN_CLS} min-h-9 px-3.5 py-1.5 text-xs`}
        >
          {pdfBusy === 'statement' ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
          ) : (
            <Download className="h-4 w-4" strokeWidth={1.75} />
          )}
          تحميل كشف الحساب PDF
        </button>
      </div>

      {subTab === 'history' ? (
        <div className="space-y-3">
          {/* Filters */}
          <div className="grid gap-2.5 sm:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.75} />
              <input
                value={histSearch}
                onChange={(e) => {
                  setHistPage(1);
                  setHistSearch(e.target.value);
                }}
                placeholder="بحث برقم الفاتورة/الوصل أو الملاحظة…"
                className={`${INPUT_CLS} min-h-9 ps-9 text-xs`}
              />
            </div>
            <select
              value={histType}
              onChange={(e) => {
                setHistPage(1);
                setHistType(e.target.value);
              }}
              className={`${INPUT_CLS} min-h-9 text-xs`}
            >
              <option value="">كل العمليات</option>
              <option value={isCust ? 'sales' : 'purchases'}>{isCust ? 'المبيعات' : 'التوريدات'}</option>
              <option value="payments">الدفعات والتعديلات</option>
              {isCust && <option value="return">المرتجعات</option>}
              <option value="adjustments">التسويات اليدوية</option>
            </select>
            <input
              type="date"
              value={histFrom}
              onChange={(e) => {
                setHistPage(1);
                setHistFrom(e.target.value);
              }}
              className={`${INPUT_CLS} min-h-9 text-xs num-tabular`}
              aria-label="من تاريخ"
            />
            <input
              type="date"
              value={histTo}
              onChange={(e) => {
                setHistPage(1);
                setHistTo(e.target.value);
              }}
              className={`${INPUT_CLS} min-h-9 text-xs num-tabular`}
              aria-label="إلى تاريخ"
            />
          </div>

          <div className={`overflow-x-auto ${CARD_CLS}`}>
            {histLoading ? (
              <div className="flex h-36 items-center justify-center text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin text-primary" strokeWidth={1.75} />
              </div>
            ) : histItems.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">لا توجد حركات مطابقة في الدفتر</p>
            ) : (
              <table className="w-full min-w-[820px] text-start text-xs">
                <thead className="border-b border-border bg-muted/60 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-semibold">التاريخ</th>
                    <th className="px-4 py-3 font-semibold">العملية</th>
                    <th className="px-4 py-3 font-semibold">المرجع</th>
                    <th className="px-4 py-3 font-semibold">مدين (+)</th>
                    <th className="px-4 py-3 font-semibold">دائن (-)</th>
                    <th className="px-4 py-3 font-semibold">الرصيد قبل</th>
                    <th className="px-4 py-3 font-semibold">الرصيد بعد</th>
                    <th className="px-4 py-3 font-semibold">ملاحظات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {histItems.map((h) => {
                    const before = formatNetBalance(h.balance_before);
                    const after = formatNetBalance(h.balance_after);
                    return (
                      <tr key={h.id} className="hover:bg-muted/30">
                        <td className="num-tabular whitespace-nowrap px-4 py-3 text-muted-foreground">
                          {String(h.created_at || '').slice(0, 16)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className={`${eventBadgeCls(h.event_type)} whitespace-nowrap`}>
                            {EVENT_LABELS[h.event_type] || h.event_type}
                          </span>
                        </td>
                        <td className="num-tabular whitespace-nowrap px-4 py-3 font-mono font-semibold text-foreground">
                          {h.ref_number || '—'}
                        </td>
                        <td className="num-tabular whitespace-nowrap px-4 py-3 font-semibold text-destructive">
                          {h.debit > 0 ? currency(h.debit) : '—'}
                        </td>
                        <td className="num-tabular whitespace-nowrap px-4 py-3 font-semibold text-success">
                          {h.credit > 0 ? currency(h.credit) : '—'}
                        </td>
                        <td className={`num-tabular whitespace-nowrap px-4 py-3 ${before.cls}`}>
                          {before.text}
                          {h.balance_before < 0 && <span className="ms-1 text-[10px]">(تسبيق)</span>}
                        </td>
                        <td className={`num-tabular whitespace-nowrap px-4 py-3 font-bold ${after.cls}`}>
                          {after.text}
                          {h.balance_after < 0 && <span className="ms-1 text-[10px]">(تسبيق)</span>}
                        </td>
                        <td className="max-w-[220px] truncate px-4 py-3 text-muted-foreground" title={h.note}>
                          {h.note || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {histPages > 1 && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="num-tabular">
                صفحة {histPage} من {histPages} ({number(histTotal)} حركة)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={histPage <= 1}
                  onClick={() => setHistPage((p) => Math.max(1, p - 1))}
                  className={`${SECONDARY_BTN_CLS} min-h-8 px-2.5 py-1 text-xs`}
                >
                  <ChevronRight className="h-4 w-4" strokeWidth={1.75} /> السابق
                </button>
                <button
                  type="button"
                  disabled={histPage >= histPages}
                  onClick={() => setHistPage((p) => Math.min(histPages, p + 1))}
                  className={`${SECONDARY_BTN_CLS} min-h-8 px-2.5 py-1 text-xs`}
                >
                  التالي <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className={`divide-y divide-border ${CARD_CLS}`}>
          {payments.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">لم يتم تسجيل أي دفعات تسديد بعد</p>
          ) : (
            payments.map((p) => {
              const isVoid = p.status === 'voided';
              const allocs = Array.isArray(p.allocations) ? p.allocations : [];
              return (
                <div key={p.id} className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm ${isVoid ? 'opacity-65' : ''}`}>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="num-tabular font-mono text-xs font-bold text-foreground">
                        {p.receipt_number || p.id.slice(0, 8)}
                      </span>
                      <span className={`num-tabular font-bold ${isVoid ? 'line-through text-muted-foreground' : 'text-success'}`}>
                        {currency(p.amount)}
                      </span>
                      <span className={isVoid ? BADGE_DANGER_CLS : BADGE_PRIMARY_CLS}>
                        {isVoid ? 'ملغاة' : PAYMENT_LABELS[p.payment_method] || p.payment_method}
                      </span>
                    </div>
                    <p className="num-tabular text-xs text-muted-foreground">
                      {p.created_at} · قبل: {currency(p.balance_before || 0)} ← بعد: {currency(Math.abs(p.balance_after || 0))}
                      {(p.balance_after || 0) < 0 ? ' (تسبيق)' : ''}
                    </p>
                    {allocs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {allocs.map((a, idx) => (
                          <span key={idx} className={BADGE_NEUTRAL_CLS}>
                            {a.invoice_number || a.purchase_number}: {currency(a.amount)}
                          </span>
                        ))}
                      </div>
                    )}
                    {p.note && <p className="text-xs text-muted-foreground">{p.note}</p>}
                    {isVoid && p.void_reason && (
                      <p className="text-xs font-medium text-destructive">سبب الإلغاء: {p.void_reason}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={pdfBusy === `${p.id}-thermal_80`}
                      onClick={() => downloadReceipt(p.id, p.receipt_number, 'thermal_80')}
                      title="وصل حراري 80mm"
                      className={`${SECONDARY_BTN_CLS} min-h-8 px-2.5 py-1 text-xs`}
                    >
                      <Printer className="h-3.5 w-3.5" strokeWidth={1.75} /> 80mm
                    </button>
                    <button
                      type="button"
                      disabled={pdfBusy === `${p.id}-a4`}
                      onClick={() => downloadReceipt(p.id, p.receipt_number, 'a4')}
                      title="وصل A4"
                      className={`${SECONDARY_BTN_CLS} min-h-8 px-2.5 py-1 text-xs`}
                    >
                      <Download className="h-3.5 w-3.5" strokeWidth={1.75} /> A4
                    </button>
                    {!isVoid && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setEditPay({
                              payment: p,
                              amount: String(p.amount),
                              payment_method: p.payment_method,
                              note: p.note || '',
                              reason: '',
                            })
                          }
                          title="تعديل الدفعة (PIN)"
                          className="rounded-lg border border-border bg-card p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <Pencil className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setVoidPay(p);
                            setVoidReason('');
                          }}
                          title="إلغاء الدفعة (PIN)"
                          className="rounded-lg border border-[var(--destructive-border)] bg-[var(--destructive-soft)] p-1.5 text-destructive hover:opacity-90"
                        >
                          <Ban className="h-4 w-4" strokeWidth={1.75} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Manual Adjustment Modal */}
      {adjOpen && (
        <div className={MODAL_OVERLAY_CLS} onClick={() => setAdjOpen(false)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!Number(adjForm.amount) || !adjForm.reason.trim()) {
                setError('يرجى إدخال المبلغ وسبب التسوية اليدوية');
                return;
              }
              setPinTask({ kind: 'adjust', draft: adjForm });
            }}
            className={`w-full max-w-md ${MODAL_PANEL_CLS}`}
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h3 className="text-base font-bold text-foreground">تسوية رصيد يدوية</h3>
              <button type="button" onClick={() => setAdjOpen(false)} className="rounded-lg p-1 text-muted-foreground hover:bg-muted">
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            <div className="space-y-4 px-6 py-5">
              <div>
                <label className={LABEL_CLS}>نوع التسوية</label>
                <select
                  value={adjForm.direction}
                  onChange={(e) => setAdjForm({ ...adjForm, direction: e.target.value })}
                  className={INPUT_CLS}
                >
                  <option value="credit">تخفيض الدين / إضافة تسبيق (-)</option>
                  <option value="debit">زيادة الدين / رصيد افتتاحي (+)</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>المبلغ (دج) *</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={adjForm.amount}
                  onChange={(e) => setAdjForm({ ...adjForm, amount: e.target.value })}
                  className={`${INPUT_CLS} num-tabular`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>السبب (مطلوب للتدقيق) *</label>
                <input
                  required
                  value={adjForm.reason}
                  onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })}
                  placeholder="مثال: رصيد افتتاحي سابق أو خصم تجاري"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>ملاحظات إضافية</label>
                <input
                  value={adjForm.note}
                  onChange={(e) => setAdjForm({ ...adjForm, note: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
              <button type="button" onClick={() => setAdjOpen(false)} className={SECONDARY_BTN_CLS}>إلغاء</button>
              <GlowButton type="submit">متابعة وتأكيد المدير</GlowButton>
            </div>
          </form>
        </div>
      )}

      {/* Edit Payment Modal */}
      {editPay && (
        <div className={MODAL_OVERLAY_CLS} onClick={() => setEditPay(null)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              setPinTask({ kind: 'edit', payment: editPay.payment, draft: editPay });
            }}
            className={`w-full max-w-md ${MODAL_PANEL_CLS}`}
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h3 className="text-base font-bold text-foreground">تعديل دفعة {editPay.payment.receipt_number}</h3>
              <button type="button" onClick={() => setEditPay(null)} className="rounded-lg p-1 text-muted-foreground hover:bg-muted">
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            <div className="space-y-4 px-6 py-5">
              <div>
                <label className={LABEL_CLS}>المبلغ الجديد (دج) *</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={editPay.amount}
                  onChange={(e) => setEditPay({ ...editPay, amount: e.target.value })}
                  className={`${INPUT_CLS} num-tabular`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>طريقة الدفع</label>
                <select
                  value={editPay.payment_method}
                  onChange={(e) => setEditPay({ ...editPay, payment_method: e.target.value })}
                  className={INPUT_CLS}
                >
                  <option value="cash">نقداً</option>
                  <option value="baridimob">بريدي موب</option>
                  <option value="card">بطاقة بنكية</option>
                  <option value="cheque">شيك</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLS}>ملاحظة الوصل</label>
                <input
                  value={editPay.note}
                  onChange={(e) => setEditPay({ ...editPay, note: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>سبب التعديل (للتدقيق) *</label>
                <input
                  required
                  value={editPay.reason}
                  onChange={(e) => setEditPay({ ...editPay, reason: e.target.value })}
                  placeholder="مثال: خطأ في كتابة المبلغ"
                  className={INPUT_CLS}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
              <button type="button" onClick={() => setEditPay(null)} className={SECONDARY_BTN_CLS}>إلغاء</button>
              <GlowButton type="submit">متابعة وتأكيد المدير</GlowButton>
            </div>
          </form>
        </div>
      )}

      {/* Void Payment Modal */}
      {voidPay && (
        <div className={MODAL_OVERLAY_CLS} onClick={() => setVoidPay(null)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              setPinTask({ kind: 'void', payment: voidPay, reason: voidReason });
            }}
            className={`w-full max-w-md ${MODAL_PANEL_CLS}`}
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h3 className="text-base font-bold text-destructive">إلغاء الدفعة {voidPay.receipt_number}</h3>
              <button type="button" onClick={() => setVoidPay(null)} className="rounded-lg p-1 text-muted-foreground hover:bg-muted">
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            <div className="space-y-4 px-6 py-5">
              <p className="text-sm text-muted-foreground">
                سيتم إلغاء دفعة بقيمة <strong className="num-tabular text-foreground">{currency(voidPay.amount)}</strong> وإعادة حساب الرصيد وتوزيع الفواتير تلقائياً.
              </p>
              <div>
                <label className={LABEL_CLS}>سبب الإلغاء *</label>
                <input
                  required
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="مثال: شيك بدون رصيد أو خطأ إدخال"
                  className={INPUT_CLS}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
              <button type="button" onClick={() => setVoidPay(null)} className={SECONDARY_BTN_CLS}>تراجع</button>
              <GlowButton type="submit">متابعة وتأكيد المدير</GlowButton>
            </div>
          </form>
        </div>
      )}

      {/* Shared Manager PIN / Password Confirmation */}
      <ManagerConfirmModal
        open={!!pinTask}
        title={
          pinTask?.kind === 'void'
            ? 'تأكيد المدير لإلغاء الدفعة'
            : pinTask?.kind === 'edit'
              ? 'تأكيد المدير لتعديل الدفعة'
              : 'تأكيد المدير للتسوية اليدوية'
        }
        message="هذه العملية المالية حساسة وتُسجَّل في سجل التدقيق (audit_logs). أدخل رمز PIN أو كلمة مرور المدير للمتابعة."
        confirmLabel="اعتماد العملية"
        onCancel={() => setPinTask(null)}
        onConfirm={runPinTask}
      />
    </div>
  );
}
