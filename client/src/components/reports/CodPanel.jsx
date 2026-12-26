import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, PackageCheck, RefreshCw, RotateCcw, Truck } from 'lucide-react';
import { api } from '../../lib/api';
import { currency, number } from '../../lib/format';
import {
  ALERT_ERROR_CLS,
  BADGE_DANGER_CLS,
  BADGE_NEUTRAL_CLS,
  BADGE_PRIMARY_CLS,
  BADGE_SUCCESS_CLS,
  BADGE_WARNING_CLS,
  CARD_CLS,
  SECONDARY_BTN_CLS,
  SEGMENT_WRAP_CLS,
  segmentBtnCls,
} from '../../lib/ui';
import ConfirmDialog from '../ConfirmDialog';

const STATUS_META = {
  pending: { label: 'في الانتظار', cls: BADGE_WARNING_CLS },
  shipped: { label: 'تم الشحن', cls: BADGE_PRIMARY_CLS },
  delivered: { label: 'تم التسليم', cls: BADGE_SUCCESS_CLS },
  returned_cod: { label: 'طرد مرتجع', cls: BADGE_DANGER_CLS },
};

export default function CodPanel() {
  const [filter, setFilter] = useState('all');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [returnConfirm, setReturnConfirm] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await api.invoices.list({ limit: 500, doc_type: 'sale' });
      const codOnly = (list || []).filter(
        (inv) =>
          (inv.delivery_status && inv.delivery_status !== 'none') ||
          Boolean(inv.shipping_address || inv.delivery_company || inv.tracking_number)
      );
      setRows(codOnly);
    } catch (err) {
      setError(err.message || 'تعذر تحميل طلبات التوصيل');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const updateStatus = async (inv, body) => {
    setBusyId(inv.id);
    setError('');
    try {
      await api.invoices.updateDelivery(inv.id, body);
      await load();
    } catch (err) {
      setError(err.message || 'تعذر تحديث حالة الطرد');
    } finally {
      setBusyId(null);
    }
  };

  const visible = useMemo(() => {
    if (filter === 'all') return rows;
    if (filter === 'unsettled') return rows.filter((r) => r.delivery_status === 'delivered' && !r.cod_settled_at);
    return rows.filter((r) => r.delivery_status === filter);
  }, [rows, filter]);

  const stats = useMemo(() => {
    const inFlight = rows.filter((r) => ['pending', 'shipped'].includes(r.delivery_status));
    const deliveredUnsettled = rows.filter((r) => r.delivery_status === 'delivered' && !r.cod_settled_at);
    const totalPendingAmount = inFlight.reduce(
      (s, r) => s + (Number(r.total_sell_amount) || 0) + (Number(r.tax_amount) || 0) + (Number(r.delivery_fee) || 0),
      0
    );
    const totalUnsettledAmount = deliveredUnsettled.reduce(
      (s, r) => s + (Number(r.total_sell_amount) || 0) + (Number(r.tax_amount) || 0) + (Number(r.delivery_fee) || 0),
      0
    );
    return {
      total: rows.length,
      inFlight: inFlight.length,
      totalPendingAmount,
      unsettledCount: deliveredUnsettled.length,
      totalUnsettledAmount,
    };
  }, [rows]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className={`${CARD_CLS} p-4`}>
          <p className="text-xs text-muted-foreground">إجمالي الطرود المسجلة</p>
          <p className="num-tabular mt-1.5 text-2xl font-bold text-foreground">{number(stats.total)}</p>
        </div>
        <div className={`${CARD_CLS} p-4`}>
          <p className="text-xs text-muted-foreground">قيد التجهيز / الشحن</p>
          <p className="num-tabular mt-1.5 text-2xl font-bold text-warning">{number(stats.inFlight)}</p>
          <p className="num-tabular mt-1 text-xs text-muted-foreground">{currency(stats.totalPendingAmount)}</p>
        </div>
        <div className={`${CARD_CLS} p-4`}>
          <p className="text-xs text-muted-foreground">تم تسليمها بانتظار التحصيل</p>
          <p className="num-tabular mt-1.5 text-2xl font-bold text-primary">{number(stats.unsettledCount)}</p>
          <p className="num-tabular mt-1 text-xs text-muted-foreground">{currency(stats.totalUnsettledAmount)}</p>
        </div>
        <div className={`${CARD_CLS} flex items-center justify-between p-4`}>
          <div>
            <p className="text-xs text-muted-foreground">تحديث القائمة</p>
            <p className="mt-1 text-sm font-semibold text-foreground">تزامن مع شركة التوصيل</p>
          </div>
          <button type="button" onClick={load} className={`${SECONDARY_BTN_CLS} px-3`}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      <div className={SEGMENT_WRAP_CLS}>
        {[
          { id: 'all', label: 'الكل' },
          { id: 'pending', label: 'في الانتظار' },
          { id: 'shipped', label: 'تم الشحن' },
          { id: 'delivered', label: 'تم التسليم' },
          { id: 'unsettled', label: 'بانتظار التحصيل المالي' },
          { id: 'returned_cod', label: 'مرتجع' },
        ].map((f) => (
          <button key={f.id} type="button" onClick={() => setFilter(f.id)} className={segmentBtnCls(filter === f.id)}>
            {f.label}
          </button>
        ))}
      </div>

      {error && <div className={ALERT_ERROR_CLS}>{error}</div>}

      <div className={`overflow-x-auto ${CARD_CLS}`}>
        <table className="w-full min-w-[880px] text-start text-sm">
          <thead className="border-b border-border bg-muted/60 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-semibold">الفاتورة والتتبع</th>
              <th className="px-4 py-3 font-semibold">الزبون والعنوان</th>
              <th className="px-4 py-3 font-semibold">شركة التوصيل</th>
              <th className="px-4 py-3 font-semibold">الإجمالي (TTC)</th>
              <th className="px-4 py-3 font-semibold">الحالة والتحصيل</th>
              <th className="px-4 py-3 text-end font-semibold">تحديث سريع</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {visible.map((inv) => {
              const meta = STATUS_META[inv.delivery_status] || { label: inv.delivery_status || 'قيد المتابعة', cls: BADGE_NEUTRAL_CLS };
              const grand =
                (Number(inv.total_sell_amount) || 0) +
                (Number(inv.tax_amount) || 0) +
                (Number(inv.delivery_fee) || 0);
              return (
                <tr key={inv.id} className="hover:bg-transparent">
                  <td className="num-tabular px-4 py-3 text-xs">
                    <p className="font-mono font-semibold text-foreground">{inv.invoice_number}</p>
                    {inv.tracking_number && (
                      <p className="mt-0.5 font-mono text-muted-foreground">{inv.tracking_number}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-semibold text-foreground">{inv.customer_name || 'زبون'}</p>
                    <p className="text-muted-foreground">{inv.customer_phone || ''} {inv.shipping_address ? `· ${inv.shipping_address}` : ''}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-foreground">{inv.delivery_company || '—'}</td>
                  <td className="num-tabular px-4 py-3 font-semibold text-foreground">{currency(grand)}</td>
                  <td className="px-4 py-3 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={meta.cls}>{meta.label}</span>
                      {inv.cod_settled_at && <span className={BADGE_SUCCESS_CLS}>تم التحصيل</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-end">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      {inv.delivery_status === 'pending' && (
                        <button
                          type="button"
                          disabled={busyId === inv.id}
                          onClick={() => updateStatus(inv, { delivery_status: 'shipped' })}
                          className={`${SECONDARY_BTN_CLS} min-h-8 px-2.5 py-1 text-xs`}
                        >
                          <Truck className="h-3.5 w-3.5" strokeWidth={1.75} /> شحن
                        </button>
                      )}
                      {['pending', 'shipped'].includes(inv.delivery_status) && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === inv.id}
                            onClick={() => updateStatus(inv, { delivery_status: 'delivered' })}
                            className={`${SECONDARY_BTN_CLS} min-h-8 px-2.5 py-1 text-xs`}
                          >
                            <PackageCheck className="h-3.5 w-3.5" strokeWidth={1.75} /> سُلّم
                          </button>
                          <button
                            type="button"
                            disabled={busyId === inv.id}
                            onClick={() => setReturnConfirm(inv)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-control)] border border-[var(--destructive-border)] bg-[var(--destructive-soft)] px-2.5 py-1 text-xs font-medium text-destructive"
                          >
                            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} /> راجع
                          </button>
                        </>
                      )}
                      {inv.delivery_status === 'delivered' && !inv.cod_settled_at && (
                        <button
                          type="button"
                          disabled={busyId === inv.id}
                          onClick={() => updateStatus(inv, { delivery_status: 'delivered', settled: true })}
                          className="inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-control)] bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} /> تأكيد استلام المبلغ
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  لا توجد طرود توصيل في هذه الفئة
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={!!returnConfirm}
        danger
        title="تأكيد رجوع طرد COD"
        message={
          returnConfirm
            ? `هل عاد الطرد "${returnConfirm.invoice_number}" ولم يُسلّم؟ سيتم إرجاع كمياته للمخزون تلقائياً.`
            : ''
        }
        confirmLabel="تسجيل كمرتجع وإعادة للمخزون"
        onCancel={() => setReturnConfirm(null)}
        onConfirm={() => {
          const target = returnConfirm;
          setReturnConfirm(null);
          if (target) updateStatus(target, { delivery_status: 'returned_cod', restock: true });
        }}
      />
    </div>
  );
}
