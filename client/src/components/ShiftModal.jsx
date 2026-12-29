import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Lock, Loader2, Unlock, Wallet, X } from 'lucide-react';
import { api } from '../lib/api';
import { currency } from '../lib/format';
import {
  ALERT_ERROR_CLS,
  ALERT_SUCCESS_CLS,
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

export default function ShiftModal({ shift, onClose, onUpdated }) {
  const [openingFloat, setOpeningFloat] = useState('');
  const [openNotes, setOpenNotes] = useState('');
  const [movType, setMovType] = useState('out');
  const [movAmount, setMovAmount] = useState('');
  const [movReason, setMovReason] = useState('');
  const [countedCash, setCountedCash] = useState(
    shift ? String(shift.summary?.expectedDrawer ?? 0) : ''
  );
  const [closeNotes, setCloseNotes] = useState('');
  const [tab, setTab] = useState('summary'); // 'summary' | 'movement' | 'close'
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [closedReceipt, setClosedReceipt] = useState(null);

  const handleOpen = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.shifts.open({
        opening_float: Number(openingFloat) || 0,
        notes: openNotes,
      });
      onUpdated?.(res.shift);
      onClose?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleMovement = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.shifts.movement(shift.id, {
        type: movType,
        amount: Number(movAmount),
        reason: movReason,
      });
      setMovAmount('');
      setMovReason('');
      setCountedCash(String(res.shift.summary.expectedDrawer));
      onUpdated?.(res.shift);
      setTab('summary');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.shifts.close(shift.id, {
        closing_counted: Number(countedCash) || 0,
        notes: closeNotes,
      });
      setClosedReceipt(res.shift);
      onUpdated?.(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const expected = Number(shift?.summary?.expectedDrawer ?? 0);
  const variance = Math.round(((Number(countedCash) || 0) - expected) * 100) / 100;

  return (
    <div role="presentation" className={MODAL_OVERLAY_CLS} onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[90vh] w-full max-w-lg flex-col ${MODAL_PANEL_CLS}`}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2.5">
            {shift ? (
              <Unlock className="h-5 w-5 text-success" />
            ) : (
              <Wallet className="h-5 w-5 text-primary" />
            )}
            <h2 className="text-lg font-bold text-foreground">
              {closedReceipt
                ? 'تم إقفال الوردية'
                : shift
                  ? 'إدارة وردية الصندوق المفتوحة'
                  : 'فتح وردية صندوق جديدة'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-[var(--radius-control)] p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {error && <div className={ALERT_ERROR_CLS}>{error}</div>}

          {closedReceipt ? (
            <div className="space-y-4">
              <div className={ALERT_SUCCESS_CLS}>
                <span>تم إغلاق الوردية وتسجيل الجرد النهائي بنجاح.</span>
              </div>
              <div className={`${CARD_CLS} space-y-2 p-4 text-sm`}>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">المتوقع في الصندوق</span>
                  <span className="num-tabular font-semibold">{currency(closedReceipt.closing_expected)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">المعدود فعلياً</span>
                  <span className="num-tabular font-bold">{currency(closedReceipt.closing_counted)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2">
                  <span className="font-semibold">الفارق (عجز / فائض)</span>
                  <span
                    className={`num-tabular font-bold ${
                      closedReceipt.variance === 0
                        ? 'text-success'
                        : closedReceipt.variance > 0
                          ? 'text-primary'
                          : 'text-destructive'
                    }`}
                  >
                    {currency(closedReceipt.variance)}
                  </span>
                </div>
              </div>
              <GlowButton onClick={onClose} className="w-full">
                متابعة
              </GlowButton>
            </div>
          ) : !shift ? (
            <form onSubmit={handleOpen} className="space-y-4">
              <div>
                <label className={LABEL_CLS}>الرصيد الافتتاحي في الدرج (Fond de caisse - دج)</label>
                <input
                  autoFocus
                  type="number"
                  min="0"
                  step="50"
                  value={openingFloat}
                  onChange={(e) => setOpeningFloat(e.target.value)}
                  placeholder="مثال: 5000"
                  className={`${INPUT_CLS} num-tabular text-lg font-bold`}
                />
              </div>
              <div>
                <label className={LABEL_CLS}>ملاحظات البداية (اختياري)</label>
                <input
                  value={openNotes}
                  onChange={(e) => setOpenNotes(e.target.value)}
                  placeholder="الوردية الصباحية"
                  className={INPUT_CLS}
                />
              </div>
              <GlowButton type="submit" disabled={busy} className="w-full">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                فتح الوردية وبدء العمل
              </GlowButton>
            </form>
          ) : (
            <>
              <div className={`flex w-full ${SEGMENT_WRAP_CLS}`}>
                <button
                  type="button"
                  onClick={() => setTab('summary')}
                  className={`flex-1 text-xs ${segmentBtnCls(tab === 'summary')}`}
                >
                  الملخص
                </button>
                <button
                  type="button"
                  onClick={() => setTab('movement')}
                  className={`flex-1 text-xs ${segmentBtnCls(tab === 'movement')}`}
                >
                  سحب / إيداع
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCountedCash(String(expected));
                    setTab('close');
                  }}
                  className={`flex-1 text-xs ${segmentBtnCls(tab === 'close')}`}
                >
                  إقفال الوردية
                </button>
              </div>

              {tab === 'summary' && (
                <div className="space-y-4">
                  <div className={`${CARD_CLS} space-y-2 p-4 text-sm`}>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">رصيد الافتتاح</span>
                      <span className="num-tabular">{currency(shift.summary.openingFloat)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">مبيعات نقدية ({shift.summary.invoiceCount})</span>
                      <span className="num-tabular text-success">+{currency(shift.summary.cashSales)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">تحصيل ديون نقدي</span>
                      <span className="num-tabular text-success">+{currency(shift.summary.debtCash)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">إيداعات الصندوق</span>
                      <span className="num-tabular text-success">+{currency(shift.summary.cashIn)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">سحوبات ومرتجعات نقدية</span>
                      <span className="num-tabular text-destructive">
                        −{currency(shift.summary.cashOut + shift.summary.cashReturns)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-border pt-2">
                      <span className="font-bold">المتوقع الآن في الدرج</span>
                      <span className="num-tabular text-lg font-bold text-primary">
                        {currency(shift.summary.expectedDrawer)}
                      </span>
                    </div>
                  </div>

                  {shift.movements?.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-muted-foreground">حركات الصندوق خلال الوردية</p>
                      <div className="max-h-40 divide-y divide-border overflow-y-auto rounded-[var(--radius-control)] border border-border">
                        {shift.movements.map((m) => (
                          <div key={m.id} className="flex items-center justify-between px-3 py-2 text-xs">
                            <span className="flex items-center gap-1.5">
                              {m.type === 'in' ? (
                                <ArrowDownLeft className="h-3.5 w-3.5 text-success" />
                              ) : (
                                <ArrowUpRight className="h-3.5 w-3.5 text-destructive" />
                              )}
                              {m.reason}
                            </span>
                            <span className={`num-tabular font-bold ${m.type === 'in' ? 'text-success' : 'text-destructive'}`}>
                              {m.type === 'in' ? '+' : '−'}{currency(m.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {tab === 'movement' && (
                <form onSubmit={handleMovement} className="space-y-4">
                  <div className={`flex w-full ${SEGMENT_WRAP_CLS}`}>
                    <button
                      type="button"
                      onClick={() => setMovType('out')}
                      className={`flex-1 ${segmentBtnCls(movType === 'out')}`}
                    >
                      سحب من الصندوق (مصروف)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMovType('in')}
                      className={`flex-1 ${segmentBtnCls(movType === 'in')}`}
                    >
                      إيداع في الصندوق
                    </button>
                  </div>
                  <div>
                    <label className={LABEL_CLS}>المبلغ (دج) *</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={movAmount}
                      onChange={(e) => setMovAmount(e.target.value)}
                      className={`${INPUT_CLS} num-tabular`}
                      placeholder="1000"
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>السبب *</label>
                    <input
                      required
                      value={movReason}
                      onChange={(e) => setMovReason(e.target.value)}
                      className={INPUT_CLS}
                      placeholder="مثال: فاتورة كهرباء / تسليم لصاحب المحل"
                    />
                  </div>
                  <GlowButton type="submit" disabled={busy} className="w-full">
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    تسجيل الحركة
                  </GlowButton>
                </form>
              )}

              {tab === 'close' && (
                <form onSubmit={handleCloseShift} className="space-y-4">
                  <div className="flex items-center justify-between rounded-[var(--radius-control)] border border-border bg-transparent px-4 py-3 text-sm">
                    <span className="text-muted-foreground">الرصيد المتوقع برمجياً</span>
                    <span className="num-tabular font-bold text-primary">{currency(expected)}</span>
                  </div>
                  <div>
                    <label className={LABEL_CLS}>المبلغ المعدود فعلياً في الدرج (دج) *</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={countedCash}
                      onChange={(e) => setCountedCash(e.target.value)}
                      className={`${INPUT_CLS} num-tabular text-xl font-bold`}
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-[var(--radius-control)] border border-border px-4 py-3 text-sm">
                    <span className="text-muted-foreground">الفارق المتوقع</span>
                    <span
                      className={`num-tabular font-bold ${
                        variance === 0 ? 'text-success' : variance > 0 ? 'text-primary' : 'text-destructive'
                      }`}
                    >
                      {variance > 0 ? `+${currency(variance)}` : currency(variance)}
                    </span>
                  </div>
                  <div>
                    <label className={LABEL_CLS}>ملاحظات الإقفال (اختياري)</label>
                    <input
                      value={closeNotes}
                      onChange={(e) => setCloseNotes(e.target.value)}
                      placeholder="سبب العجز أو الفائض إن وُجد"
                      className={INPUT_CLS}
                    />
                  </div>
                  <div className="flex gap-2.5">
                    <button type="button" onClick={() => setTab('summary')} className={SECONDARY_BTN_CLS}>
                      رجوع
                    </button>
                    <GlowButton type="submit" disabled={busy} className="flex-1">
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                      تأكيد إقفال الوردية
                    </GlowButton>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
