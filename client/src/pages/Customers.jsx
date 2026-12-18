import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import {
  ALERT_ERROR_CLS,
  BADGE_DANGER_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_SUCCESS_CLS,
  CARD_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import GlowButton from '../components/GlowButton';
import GlowSearchInput from '../components/GlowSearchInput';
import CustomerModal from '../components/CustomerModal';
import CustomerDrawer from '../components/CustomerDrawer';
import ConfirmDialog from '../components/ConfirmDialog';

const TIER_LABELS = {
  retail: 'تجزئة',
  half_wholesale: 'نصف جملة',
  wholesale: 'جملة',
};

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [filterDebt, setFilterDebt] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editModal, setEditModal] = useState(null);
  const [drawerId, setDrawerId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await api.customers.list({
        search,
        ...(filterDebt ? { hasDebt: '1' } : {}),
      });
      setCustomers(list);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, filterDebt]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await api.customers.remove(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err.message);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const totalDebt = customers.reduce((s, c) => s + (Number(c.balance_due) || 0), 0);
  const debtCustomers = customers.filter((c) => (c.balance_due || 0) > 0).length;
  const totalSpent = customers.reduce((s, c) => s + (Number(c.total_spent) || 0), 0);

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className={`${CARD_CLS} p-5`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">إجمالي الزبائن</span>
            <Users className="h-4 w-4 text-primary" />
          </div>
          <p className="num-tabular mt-2 text-2xl font-bold text-foreground">{number(customers.length)}</p>
        </div>
        <div className={`${CARD_CLS} p-5`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">الديون المستحقة (الكارني)</span>
            <Wallet className="h-4 w-4 text-destructive" />
          </div>
          <p className="num-tabular mt-2 text-2xl font-bold text-destructive">{currency(totalDebt)}</p>
        </div>
        <div className={`${CARD_CLS} p-5`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">زبائن برصيد آجل</span>
            <CheckCircle2 className="h-4 w-4 text-warning" />
          </div>
          <p className="num-tabular mt-2 text-2xl font-bold text-foreground">{number(debtCustomers)}</p>
        </div>
        <div className={`${CARD_CLS} p-5`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">إجمالي مشتريات الزبائن</span>
            <Users className="h-4 w-4 text-success" />
          </div>
          <p className="num-tabular mt-2 text-2xl font-bold text-success">{currency(totalSpent)}</p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[220px] flex-1">
          <GlowSearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث بالاسم أو الهاتف أو الولاية أو NIF/RC…"
          />
        </div>
        <div className={SEGMENT_WRAP_CLS}>
          <button
            type="button"
            onClick={() => setFilterDebt(false)}
            className={segmentBtnCls(!filterDebt)}
          >
            جميع الزبائن
          </button>
          <button
            type="button"
            onClick={() => setFilterDebt(true)}
            className={segmentBtnCls(filterDebt)}
          >
            عليهم ديون فقط ({number(debtCustomers)})
          </button>
        </div>
        <GlowButton onClick={() => setEditModal({})}>
          <Plus className="h-4 w-4" /> إضافة زبون
        </GlowButton>
      </div>

      {error && <div className={ALERT_ERROR_CLS}>{error}</div>}

      {/* Table */}
      <div className={`overflow-x-auto ${CARD_CLS}`}>
        {customers.length === 0 && !loading ? (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <Users className="mb-2 h-8 w-8" />
            <p className="font-semibold text-foreground">لا يوجد زبائن مطابقون</p>
            <p className="mt-1 text-xs">أضف زبائنك لمتابعة الكارني، الفواتير الرسمية B2B ونقاط الولاء</p>
          </div>
        ) : (
          <table className="w-full min-w-[820px] text-start text-sm">
            <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
              <tr>
                <th className="px-5 py-3.5 font-semibold">الزبون</th>
                <th className="px-5 py-3.5 font-semibold">الهاتف / الولاية</th>
                <th className="px-5 py-3.5 font-semibold">الفئة والجبائية</th>
                <th className="px-5 py-3.5 font-semibold">المشتريات</th>
                <th className="px-5 py-3.5 font-semibold">الدين المتبقي</th>
                <th className="px-5 py-3.5 font-semibold">النقاط</th>
                <th className="px-5 py-3.5 text-end font-semibold">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {customers.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => setDrawerId(c.id)}
                  className="cursor-pointer transition-colors hover:bg-muted/40"
                >
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-foreground">{c.name}</p>
                    <p className="num-tabular text-xs text-muted-foreground">{number(c.invoice_count)} فواتير</p>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-muted-foreground">
                    <p className="num-tabular">{c.phone || '—'}</p>
                    {c.wilaya && <p>{c.wilaya}{c.commune ? ` · ${c.commune}` : ''}</p>}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={BADGE_NEUTRAL_CLS}>{TIER_LABELS[c.price_tier] || 'تجزئة'}</span>
                    {c.nif && <p className="num-tabular mt-1 text-[11px] text-muted-foreground">NIF: {c.nif}</p>}
                  </td>
                  <td className="num-tabular px-5 py-3.5 font-semibold text-foreground">
                    {currency(c.total_spent)}
                  </td>
                  <td className="px-5 py-3.5">
                    {c.balance_due > 0 ? (
                      <span className={BADGE_DANGER_CLS}>{currency(c.balance_due)}</span>
                    ) : (
                      <span className={BADGE_SUCCESS_CLS}>خالٍ من الدين</span>
                    )}
                  </td>
                  <td className="num-tabular px-5 py-3.5 text-xs font-semibold text-primary">
                    {number(c.loyalty_points)} نقطة
                  </td>
                  <td className="px-5 py-3.5" onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDrawerId(c.id)}
                        title="سجل الزبون وتسديد الديون"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditModal(c)}
                        title="تعديل"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        title="حذف"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--destructive-border)] bg-[var(--destructive-soft)] text-destructive hover:opacity-90"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editModal && (
        <CustomerModal
          customer={editModal.id ? editModal : null}
          onClose={() => setEditModal(null)}
          onSaved={() => {
            setEditModal(null);
            load();
          }}
        />
      )}

      {drawerId && (
        <CustomerDrawer
          customerId={drawerId}
          onClose={() => setDrawerId(null)}
          onUpdated={load}
        />
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        danger
        busy={deleting}
        title="حذف ملف الزبون"
        message={
          deleteTarget
            ? `هل تريد حذف "${deleteTarget.name}"؟ ستُحفظ الفواتير السابقة بالاسم دون ارتباط بالملف.`
            : ''
        }
        confirmLabel="حذف الزبون"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
