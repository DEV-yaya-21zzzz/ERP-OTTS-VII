import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Pencil,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api';
import { currency, number } from '../lib/format';
import { PAYMENT_LABELS } from '../lib/fiscal';
import {
  ALERT_ERROR_CLS,
  BADGE_DANGER_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_SUCCESS_CLS,
  CARD_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../lib/ui';
import GlowButton from '../components/GlowButton';
import GlowSearchInput from '../components/GlowSearchInput';
import SupplierModal from '../components/SupplierModal';
import PurchaseOrderModal from '../components/PurchaseOrderModal';
import ConfirmDialog from '../components/ConfirmDialog';

export default function Suppliers() {
  const [tab, setTab] = useState('suppliers');
  const [suppliers, setSuppliers] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [search, setSearch] = useState('');
  const [modalSupplier, setModalSupplier] = useState(null);
  const [poModal, setPoModal] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const [supList, purList] = await Promise.all([
        api.suppliers.list({ search }),
        api.suppliers.purchases(),
      ]);
      setSuppliers(Array.isArray(supList) ? supList : []);
      setPurchases(Array.isArray(purList) ? purList : []);
    } catch (err) {
      setError(err.message || 'تعذر تحميل بيانات الموردين');
    }
  }, [search]);

  useEffect(() => {
    const tmr = setTimeout(loadAll, 200);
    return () => clearTimeout(tmr);
  }, [loadAll]);

  const stats = useMemo(() => {
    const totalPurchased = suppliers.reduce((s, x) => s + (Number(x.total_purchased) || 0), 0);
    const totalDebt = suppliers.reduce((s, x) => s + (Number(x.debt_balance) || 0), 0);
    return {
      count: suppliers.length,
      purchasesCount: purchases.length,
      totalPurchased,
      totalDebt,
    };
  }, [suppliers, purchases]);

  const settleFull = async (pur) => {
    const remaining = Math.max(0, (Number(pur.total_amount) || 0) - (Number(pur.paid_amount) || 0));
    if (remaining <= 0) return;
    try {
      await api.suppliers.settlePurchase(pur.id, remaining);
      loadAll();
    } catch (err) {
      setError(err.message || 'تعذر تسديد المبلغ');
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className={`${CARD_CLS} p-4`}>
          <span className="text-xs font-medium text-muted-foreground">إجمالي الموردين</span>
          <p className="num-tabular mt-2 text-2xl font-bold text-foreground">{number(stats.count)}</p>
        </div>
        <div className={`${CARD_CLS} p-4`}>
          <span className="text-xs font-medium text-muted-foreground">فواتير الشراء</span>
          <p className="num-tabular mt-2 text-2xl font-bold text-foreground">{number(stats.purchasesCount)}</p>
        </div>
        <div className={`${CARD_CLS} p-4`}>
          <span className="text-xs font-medium text-muted-foreground">إجمالي المشتريات</span>
          <p className="num-tabular mt-2 text-2xl font-bold text-primary">{currency(stats.totalPurchased)}</p>
        </div>
        <div className={`${CARD_CLS} p-4`}>
          <span className="text-xs font-medium text-muted-foreground">ديون مستحقة للموردين</span>
          <p className="num-tabular mt-2 text-2xl font-bold text-destructive">{currency(stats.totalDebt)}</p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[220px] flex-1">
          <GlowSearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم المورد أو الهاتف أو NIF/RC…"
          />
        </div>

        <div className={SEGMENT_WRAP_CLS}>
          <button type="button" onClick={() => setTab('suppliers')} className={segmentBtnCls(tab === 'suppliers')}>
            <Building2 className="h-4 w-4" strokeWidth={1.75} /> قائمة الموردين
          </button>
          <button type="button" onClick={() => setTab('purchases')} className={segmentBtnCls(tab === 'purchases')}>
            <ShoppingBag className="h-4 w-4" strokeWidth={1.75} /> سجل المشتريات
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setPoSupplierId('');
            setPoModal(true);
          }}
          className={SECONDARY_BTN_CLS}
        >
          <ShoppingBag className="h-4 w-4" strokeWidth={1.75} /> فاتورة شراء جديدة
        </button>

        <GlowButton onClick={() => setModalSupplier({})}>
          <Plus className="h-4 w-4" strokeWidth={1.75} /> إضافة مورد
        </GlowButton>
      </div>

      {error && (
        <div className={ALERT_ERROR_CLS}>
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      {tab === 'suppliers' ? (
        suppliers.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card py-16 text-center text-muted-foreground">
            <Building2 className="mb-2 h-8 w-8" strokeWidth={1.75} />
            <p className="font-semibold text-foreground">لا يوجد موردون مسجلون بعد</p>
            <p className="mt-1 text-xs">أضف الموردين لتتبع التوريدات وأسعار الشراء ومستحقاتهم</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {suppliers.map((s) => (
              <div key={s.id} className={`${CARD_CLS} flex flex-col justify-between p-5`}>
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-foreground">{s.name}</h3>
                      <p className="num-tabular text-xs text-muted-foreground">{s.phone || 'بدون هاتف'}{s.wilaya ? ` · ${s.wilaya}` : ''}</p>
                    </div>
                    <span className={s.debt_balance > 0 ? BADGE_DANGER_CLS : BADGE_NEUTRAL_CLS}>
                      {s.debt_balance > 0 ? `دين: ${currency(s.debt_balance)}` : 'مسدّد'}
                    </span>
                  </div>
                  {(s.rc || s.nif) && (
                    <p className="mt-2 truncate font-mono text-[11px] text-muted-foreground">
                      {s.rc ? `RC: ${s.rc}` : ''} {s.nif ? `· NIF: ${s.nif}` : ''}
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                    <span>فواتير الشراء: {number(s.purchases_count)}</span>
                    <span className="num-tabular font-semibold text-foreground">الإجمالي: {currency(s.total_purchased)}</span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setPoSupplierId(s.id);
                      setPoModal(true);
                    }}
                    className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}
                  >
                    <ShoppingBag className="h-3.5 w-3.5" strokeWidth={1.75} /> توريد بضاعة
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setModalSupplier(s)}
                      className="rounded-lg border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      title="تعديل"
                    >
                      <Pencil className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(s)}
                      className="rounded-lg border border-[var(--destructive-border)] bg-[var(--destructive-soft)] p-1.5 text-destructive"
                      title="حذف"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className={`overflow-x-auto ${CARD_CLS}`}>
          <table className="w-full min-w-[780px] text-start text-sm">
            <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">رقم الفاتورة</th>
                <th className="px-4 py-3 font-semibold">المورد</th>
                <th className="px-4 py-3 font-semibold">التاريخ</th>
                <th className="px-4 py-3 font-semibold">الإجمالي</th>
                <th className="px-4 py-3 font-semibold">المدفوع</th>
                <th className="px-4 py-3 font-semibold">الحالة / الدفع</th>
                <th className="px-4 py-3 text-end font-semibold">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {purchases.map((p) => {
                const debt = Math.max(0, (Number(p.total_amount) || 0) - (Number(p.paid_amount) || 0));
                return (
                  <tr key={p.id} className="hover:bg-muted/35">
                    <td className="num-tabular px-4 py-3 font-mono text-xs font-semibold text-foreground">{p.purchase_number}</td>
                    <td className="px-4 py-3 font-medium text-foreground">{p.supplier_name || 'مورد عابر'}</td>
                    <td className="num-tabular px-4 py-3 text-xs text-muted-foreground">{p.created_at}</td>
                    <td className="num-tabular px-4 py-3 font-semibold text-foreground">{currency(p.total_amount)}</td>
                    <td className="num-tabular px-4 py-3 text-success">{currency(p.paid_amount)}</td>
                    <td className="px-4 py-3 text-xs">
                      {debt > 0.01 ? (
                        <span className={BADGE_DANGER_CLS}>متبقي {currency(debt)}</span>
                      ) : (
                        <span className={BADGE_SUCCESS_CLS}>خالصة ({PAYMENT_LABELS[p.payment_method] || p.payment_method})</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-end">
                      {debt > 0.01 && (
                        <button
                          type="button"
                          onClick={() => settleFull(p)}
                          className={`${SECONDARY_BTN_CLS} min-h-8 px-3 py-1 text-xs`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} /> تسديد المتبقي
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {purchases.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-muted-foreground">
                    لا توجد فواتير شراء مسجلة بعد
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {modalSupplier && (
        <SupplierModal
          supplier={modalSupplier.id ? modalSupplier : null}
          onClose={() => setModalSupplier(null)}
          onSaved={() => {
            setModalSupplier(null);
            loadAll();
          }}
        />
      )}

      {poModal && (
        <PurchaseOrderModal
          suppliers={suppliers}
          initialSupplierId={poSupplierId}
          onClose={() => setPoModal(false)}
          onSaved={() => {
            setPoModal(false);
            loadAll();
          }}
        />
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        danger
        title="حذف المورد"
        message={confirmDelete ? `هل تريد حذف المورد "${confirmDelete.name}"؟` : ''}
        confirmLabel="حذف"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          const target = confirmDelete;
          setConfirmDelete(null);
          if (!target) return;
          try {
            await api.suppliers.remove(target.id);
            loadAll();
          } catch (err) {
            setError(err.message || 'تعذر حذف المورد');
          }
        }}
      />
    </div>
  );
}
