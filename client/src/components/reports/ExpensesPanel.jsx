import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Plus, Trash2, Wallet } from 'lucide-react';
import { api } from '../../lib/api';
import { currency, number } from '../../lib/format';
import { PAYMENT_LABELS } from '../../lib/fiscal';
import {
  ALERT_ERROR_CLS,
  BADGE_NEUTRAL_CLS,
  CARD_CLS,
  INPUT_AUTO_CLS,
  INPUT_CLS,
  LABEL_CLS,
} from '../../lib/ui';
import GlowButton from '../GlowButton';
import ConfirmDialog from '../ConfirmDialog';

const EXPENSE_CATEGORIES = ['كراء', 'كهرباء وماء', 'رواتب', 'نقل وتوصيل', 'صيانة', 'تسويق', 'أخرى'];
const todayIso = () => new Date().toLocaleDateString('en-CA');

export default function ExpensesPanel() {
  const [from, setFrom] = useState(() => `${todayIso().slice(0, 7)}-01`);
  const [to, setTo] = useState(todayIso());
  const [data, setData] = useState({ items: [], total: 0 });
  const [form, setForm] = useState({
    category: 'كراء',
    title: '',
    amount: '',
    payment_method: 'cash',
    expense_date: todayIso(),
    notes: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await api.expenses.list({ from, to });
      setData(res || { items: [], total: 0 });
    } catch (err) {
      setError(err.message || 'تعذر تحميل المصاريف');
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const addExpense = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !(Number(form.amount) > 0)) {
      setError('أدخل وصف المصروف والمبلغ');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.expenses.create({
        ...form,
        amount: Number(form.amount),
      });
      setForm({ ...form, title: '', amount: '', notes: '' });
      await load();
    } catch (err) {
      setError(err.message || 'تعذر تسجيل المصروف');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className={`${CARD_CLS} flex items-center justify-between p-4`}>
          <div>
            <p className="text-xs font-medium text-muted-foreground">إجمالي مصاريف الفترة</p>
            <p className="num-tabular mt-1 text-2xl font-bold text-destructive">{currency(data.total || 0)}</p>
          </div>
          <Wallet className="h-6 w-6 text-destructive" strokeWidth={1.75} />
        </div>
        <div className={`${CARD_CLS} flex items-center justify-between p-4`}>
          <div>
            <p className="text-xs font-medium text-muted-foreground">عدد سندات الصرف</p>
            <p className="num-tabular mt-1 text-2xl font-bold text-foreground">{number((data.items || []).length)}</p>
          </div>
        </div>
        <div className={`${CARD_CLS} flex flex-wrap items-center gap-2 p-4`}>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${INPUT_AUTO_CLS} flex-1 text-xs`} />
          <span className="text-xs text-muted-foreground">إلى</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`${INPUT_AUTO_CLS} flex-1 text-xs`} />
        </div>
      </div>

      {error && (
        <div className={ALERT_ERROR_CLS}>
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      {/* Quick Expense Form */}
      <form onSubmit={addExpense} className={`${CARD_CLS} space-y-4 p-4`}>
        <h3 className="text-sm font-semibold text-foreground">تسجيل مصروف تشغيلي جديد</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className={LABEL_CLS}>البند / الفئة</label>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={INPUT_CLS}>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className={LABEL_CLS}>البيان / الوصف *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="مثال: فاتورة سونلغاز أو كراء المحل" className={INPUT_CLS} />
          </div>
          <div>
            <label className={LABEL_CLS}>المبلغ (دج) *</label>
            <input required type="number" min="1" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={`${INPUT_CLS} num-tabular`} />
          </div>
          <div>
            <label className={LABEL_CLS}>التاريخ</label>
            <input type="date" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} className={INPUT_CLS} />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} className={`${INPUT_AUTO_CLS} text-xs`}>
            {['cash', 'baridimob', 'card', 'cheque'].map((m) => (
              <option key={m} value={m}>{PAYMENT_LABELS[m]}</option>
            ))}
          </select>
          <GlowButton type="submit" disabled={busy}>
            <Plus className="h-4 w-4" strokeWidth={1.75} /> تسجيل المصروف
          </GlowButton>
        </div>
      </form>

      <div className={`overflow-x-auto ${CARD_CLS}`}>
        <table className="w-full min-w-[680px] text-start text-sm">
          <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-semibold">التاريخ</th>
              <th className="px-4 py-3 font-semibold">البند</th>
              <th className="px-4 py-3 font-semibold">البيان</th>
              <th className="px-4 py-3 font-semibold">طريقة الدفع</th>
              <th className="px-4 py-3 font-semibold">المبلغ</th>
              <th className="px-4 py-3 text-end font-semibold">حذف</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {(data.items || []).map((ex) => (
              <tr key={ex.id} className="hover:bg-transparent">
                <td className="num-tabular px-4 py-3 text-xs text-muted-foreground">{ex.expense_date}</td>
                <td className="px-4 py-3"><span className={BADGE_NEUTRAL_CLS}>{ex.category}</span></td>
                <td className="px-4 py-3 font-medium text-foreground">{ex.title}</td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{PAYMENT_LABELS[ex.payment_method] || ex.payment_method}</td>
                <td className="num-tabular px-4 py-3 font-semibold text-destructive">{currency(ex.amount)}</td>
                <td className="px-4 py-3 text-end">
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(ex)}
                    className="rounded-[var(--radius-control)] border border-[var(--destructive-border)] bg-[var(--destructive-soft)] p-1.5 text-destructive"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </td>
              </tr>
            ))}
            {(data.items || []).length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  لا توجد مصاريف مسجلة خلال هذه الفترة
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        danger
        title="حذف بند مصروف"
        message={deleteTarget ? `هل تريد حذف المصروف "${deleteTarget.title}"؟` : ''}
        confirmLabel="حذف"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (!target) return;
          try {
            await api.expenses.remove(target.id);
            load();
          } catch (err) {
            setError(err.message || 'تعذر الحذف');
          }
        }}
      />
    </div>
  );
}
